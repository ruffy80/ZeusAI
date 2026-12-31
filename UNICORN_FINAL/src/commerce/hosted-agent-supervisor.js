'use strict';

/**
 * Hosted Agent Supervisor — HAGENT/1.0
 *
 * Removes the operator from Hosted Agent Runtime supervision
 * (instant-hosted-agent-starter / -growth / -scale):
 *
 *   1. Real $/run measurement. Every run is recorded with provider,
 *      model and tokens; its USD cost is computed by the existing
 *      ai-cost-ledger price table (estimateCost) — the same numbers
 *      the ledger itself would book — and also written into the
 *      ledger under the task tag "hosted-agent:<workspaceId>" so the
 *      platform-wide cost reporting sees it. Before this module the
 *      $/run cost was not measured anywhere (economic audit risk on
 *      the Scale tier: 10,000 runs/month at an unknown $/run).
 *   2. Automated supervision. A periodic sweep aggregates the current
 *      month per workspace and raises persisted alerts:
 *        - runs_cap_warning   runs >= 80% of the tier monthly cap
 *        - runs_cap_reached   runs >= 100% of the cap
 *        - margin_watch       month cost >= 50% of the tier price
 *        - margin_critical    month cost >= 80% of the tier price
 *        - projected_loss     avg $/run x tier cap > tier price
 *          (at full allowed usage the tier would lose money — raised
 *          from the first measured runs, not after the loss happens)
 *      Alerts are appended to alerts.jsonl, returned by the tick, and
 *      emailed to the owner alert address when ZEUS_OWNER_ALERT_EMAIL
 *      is configured; without it they are recorded as not_emailed —
 *      never silently dropped, never sent to the buyer (margin data
 *      is not the buyer's).
 *
 * Provisioning was already automatic at payment (ASPE); configuration
 * comes from the order inputs, so no operator config step remains.
 *
 * Billing — BILLSEM/1.0 (subscription_monthly archetype): a workspace
 * is a PREPAID 30-day term, never a perpetual activation. The
 * workspace record carries the MONBILL billing truth (paidThrough,
 * payments folded by orderId, renewal = a repeat purchase of the
 * same workspace), and admissionStatus() is the gate: the run
 * admission point must ask it before executing a run, and a
 * workspace past its 7-day grace without a renewal payment admits
 * nothing (paused_unpaid). recordRun() stays pure accounting for
 * runs that already executed — it is deliberately NOT the gate.
 * The admission call site itself lives in the ASPE/runtime path
 * outside this repo; this module owns the paid-through truth it
 * must consult (BILLSEM declaration EXTERNAL_EXECUTION).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'HAGENT/1.0';
const money = require('./money-services');
const SUPPORTED = money.HOSTED_AGENT_TIERS;
const MARGIN_WATCH = 0.5;
const MARGIN_CRITICAL = 0.8;
const CAP_WARNING = 0.8;

/* BILLSEM/1.0 subscription_monthly term parameters (mirror of the
 * registry TERM_PARAMS and the MONBILL machine defaults). */
const DAY_MS = 24 * 3600 * 1000;
const TERM_MS = 30 * DAY_MS;
const RENEWAL_REMIND_MS = 7 * DAY_MS;
const GRACE_MS = 7 * DAY_MS;
const BILLING_PROTOCOL = 'MONBILL/1.0';

function storeDir() {
  const dir = process.env.HOSTED_AGENT_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'hosted-agent') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'hosted-agent') : null)
    || path.join(__dirname, '..', '..', 'data', 'hosted-agent');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'workspaces.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }
function alertsFile() { return path.join(storeDir(), 'alerts.jsonl'); }

function workspaceIdFor(serviceId, orderId, agentName) {
  return 'agent_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + String(orderId) + '|' + String(agentName || 'hosted-agent'))
    .digest('hex').slice(0, 16);
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.workspaces)) return parsed;
  } catch (_) { /* missing/corrupt -> empty */ }
  return { protocol: PROTOCOL, workspaces: [] };
}

function saveState(state) {
  const file = stateFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function appendJsonl(file, record) {
  try { fs.appendFileSync(file, JSON.stringify(record) + '\n', 'utf8'); } catch (_) { /* best effort */ }
}

function readRuns() {
  try {
    return fs.readFileSync(runsFile(), 'utf8').split('\n').filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
  } catch (_) { return []; }
}

/** Billing object for a freshly paid term starting at startMs —
 *  the MONBILL shape, so every prepaid-term family reads the same. */
function newBilling(orderId, startMs) {
  const paidThrough = new Date(startMs + TERM_MS).toISOString();
  return {
    protocol: BILLING_PROTOCOL,
    model: 'prepaid_term',
    status: 'current', // current | grace | paused_unpaid | cancelled
    termStartedAt: new Date(startMs).toISOString(),
    paidThrough,
    payments: [{ orderId: String(orderId), at: new Date(startMs).toISOString(), paidThrough }],
  };
}

/**
 * Backfill billing for workspaces created before BILLSEM/1.0: the
 * original payment bought one term from the enrollment date. Never
 * fabricates a payment beyond that single recorded order.
 */
function ensureBilling(ws) {
  if (ws.billing && ws.billing.paidThrough) return ws.billing;
  const startMs = Date.parse(ws.enrolledAt || '') || Date.now();
  ws.billing = newBilling(ws.orderId, startMs);
  if (ws.status === 'cancelled') ws.billing.status = 'cancelled';
  return ws.billing;
}

/** Pure phase lookup: billing phase of a workspace at nowMs. */
function billingStatusAt(ws, nowMs) {
  if (!ws || ws.status === 'cancelled') return 'cancelled';
  const billing = ws.billing && ws.billing.paidThrough ? ws.billing : ensureBilling(ws);
  const paidThroughMs = Date.parse(billing.paidThrough);
  if (nowMs <= paidThroughMs) {
    return (paidThroughMs - nowMs <= RENEWAL_REMIND_MS) ? 'due_soon' : 'current';
  }
  if (nowMs <= paidThroughMs + GRACE_MS) return 'grace';
  return 'paused_unpaid';
}

/**
 * Apply a renewal payment inside an already-loaded state (no save).
 * Idempotent per orderId. Extends from the later of the current
 * paidThrough and the payment time — MONBILL semantics: early
 * renewal stacks, grace days are never billed retroactively.
 */
function applyRenewalBilling(ws, payment) {
  const billing = ensureBilling(ws);
  const orderId = String((payment && payment.orderId) || '');
  if (!orderId) return null;
  if (billing.payments.some((p) => p.orderId === orderId)) return null;
  const atMs = Number((payment && payment.atMs) || Date.now());
  const base = Math.max(Date.parse(billing.paidThrough) || 0, atMs);
  const paidThrough = new Date(base + TERM_MS).toISOString();
  const record = { orderId, at: new Date(atMs).toISOString(), paidThrough };
  billing.payments.push(record);
  billing.paidThrough = paidThrough;
  billing.status = 'current';
  return record;
}

function findWorkspace(state, key) {
  return state.workspaces.find((w) => w.workspaceId === String(key || ''))
    || state.workspaces.find((w) => w.orderId === String(key || ''));
}

/** Record a renewal payment against a workspace (by workspaceId or
 *  orderId). Returns the payment record, or null when the workspace
 *  is unknown or the orderId was already recorded. */
function recordRenewalPayment(workspaceKey, payment) {
  const state = loadState();
  const ws = findWorkspace(state, workspaceKey);
  if (!ws) return null;
  const applied = applyRenewalBilling(ws, payment || {});
  if (applied) saveState(state);
  return applied;
}

/**
 * THE ADMISSION GATE (BILLSEM/1.0). The run-admission point must
 * call this before executing a hosted-agent run: admit is true only
 * while the workspace term is paid (current / due_soon) or inside
 * the 7-day grace; a paused_unpaid or cancelled workspace admits
 * nothing. Unknown workspace -> admit false (fail-closed).
 */
function admissionStatus(workspaceKey, nowMs) {
  const state = loadState();
  const ws = findWorkspace(state, workspaceKey);
  if (!ws) return { admit: false, status: 'unknown_workspace', workspaceId: null, paidThrough: null };
  const at = Number(nowMs || Date.now());
  const status = billingStatusAt(ws, at);
  const admit = status === 'current' || status === 'due_soon' || status === 'grace';
  return {
    admit,
    status,
    workspaceId: ws.workspaceId,
    paidThrough: ws.billing && ws.billing.paidThrough ? ws.billing.paidThrough : null,
  };
}

function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const tier = SUPPORTED[serviceId];
  if (!tier) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const agentName = String(opts.agentName || 'hosted-agent').slice(0, 80);
  const workspaceId = workspaceIdFor(serviceId, orderId, agentName);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const existing = state.workspaces.find((w) => w.workspaceId === workspaceId);
  if (existing) {
    // Idempotent per order: the same purchase never double-enrolls.
    // A RENEWAL is a new order addressed to this workspace and lands
    // through recordRenewalPayment(), never as a silent extension.
    if (!existing.billing) { ensureBilling(existing); saveState(state); }
    return existing;
  }
  const record = {
    workspaceId,
    serviceId,
    orderId,
    email: opts.email ? String(opts.email) : null,
    agentName,
    limits: { agents: tier.agents, runsPerMonth: tier.runsPerMonth },
    priceUSD: tier.priceUSD,
    status: 'active',
    enrolledAt: new Date(nowMs).toISOString(),
    billing: newBilling(orderId, nowMs),
    alertedKeys: [],
  };
  state.workspaces.push(record);
  saveState(state);
  return record;
}

function enrollFromReceipt(receipt, serviceId) {
  try {
    if (!receipt || !SUPPORTED[String(serviceId || '')]) return null;
    const bags = [receipt.inputs, receipt.meta && receipt.meta.inputs, receipt.buyer && receipt.buyer.inputs]
      .filter((b) => b && typeof b === 'object');
    const pick = (keys) => {
      for (const bag of bags) for (const k of keys) if (bag[k]) return bag[k];
      return '';
    };
    return enroll({
      serviceId,
      orderId: receipt.id || receipt.orderId,
      email: receipt.customerEmail || receipt.email || (receipt.meta && receipt.meta.email) || null,
      agentName: pick(['agentName']) || 'hosted-agent',
    });
  } catch (_) { return null; }
}

function listWorkspaces() { return loadState().workspaces; }

function ledger() { return require('../../backend/modules/ai-cost-ledger'); }

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  if (!d.estimateCost) d.estimateCost = (model, tokens) => ledger().estimateCost(model, tokens);
  if (!d.ledgerRecord) d.ledgerRecord = (entry) => ledger().record(entry);
  if (!d.ledgerSummary) d.ledgerSummary = (opts) => ledger().summary(opts);
  if (!d.sendMail) {
    d.sendMail = async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'owner_alert', userId: String(to), orderId: 'hosted-agent-supervisor' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'owner_alert', userId: String(to), orderId: 'hosted-agent-supervisor' });
    };
  }
  return d;
}

function monthKeyOf(ts) {
  const d = new Date(ts);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

/**
 * Record one hosted-agent run with its real measured cost.
 * costUsd comes from the ai-cost-ledger price table unless the caller
 * supplies a provider-billed costUsd (then that exact figure is used).
 */
function recordRun(input, depsInjected) {
  const opts = input || {};
  const deps = resolveDeps(depsInjected);
  const state = loadState();
  const ws = state.workspaces.find((w) => w.workspaceId === String(opts.workspaceId || ''))
    || state.workspaces.find((w) => w.orderId === String(opts.orderId || ''));
  if (!ws) return null;
  const tokens = Math.max(0, parseInt(opts.tokens, 10) || 0);
  const model = String(opts.model || 'unknown');
  const costUsd = (typeof opts.costUsd === 'number' && opts.costUsd >= 0)
    ? +opts.costUsd.toFixed(8)
    : deps.estimateCost(model, tokens).costUsd;
  const ts = Number.isFinite(opts.ts) ? Number(opts.ts) : Date.now();
  const run = {
    runId: 'run_' + crypto.randomBytes(6).toString('hex'),
    workspaceId: ws.workspaceId,
    orderId: ws.orderId,
    serviceId: ws.serviceId,
    agentName: String(opts.agentName || ws.agentName).slice(0, 80),
    provider: String(opts.provider || 'unknown'),
    model,
    tokens,
    costUsd,
    status: String(opts.status || 'done'),
    ts,
    at: new Date(ts).toISOString(),
    monthKey: monthKeyOf(ts),
  };
  appendJsonl(runsFile(), run);
  try {
    deps.ledgerRecord({
      provider: run.provider, model, task: 'hosted-agent:' + ws.workspaceId,
      tokens, costUsd, ts,
    });
  } catch (_) { /* ledger write is best-effort; the run record above is authoritative for supervision */ }
  return run;
}

/** Aggregate one workspace's current-month runs. */
function monthStats(workspaceId, nowMs, runs) {
  const key = monthKeyOf(nowMs);
  const mine = (runs || readRuns()).filter((r) => r.workspaceId === workspaceId && r.monthKey === key);
  const totalCostUsd = +mine.reduce((a, r) => a + (Number(r.costUsd) || 0), 0).toFixed(8);
  const totalTokens = mine.reduce((a, r) => a + (Number(r.tokens) || 0), 0);
  return {
    monthKey: key,
    runs: mine.length,
    totalCostUsd,
    totalTokens,
    avgCostPerRun: mine.length ? +(totalCostUsd / mine.length).toFixed(8) : 0,
  };
}

/**
 * Measure real $/run for a workspace from the platform ai-cost-ledger
 * (entries tagged hosted-agent:<workspaceId>) over a window. Returns
 * nulls — never estimates — when the ledger has no entries.
 */
function measureFromLedger(workspaceId, options, depsInjected) {
  const opts = options || {};
  const deps = resolveDeps(depsInjected);
  const nowMs = Number(opts.nowMs || Date.now());
  const sinceMs = Number.isFinite(opts.sinceMs) ? opts.sinceMs : Date.UTC(new Date(nowMs).getUTCFullYear(), new Date(nowMs).getUTCMonth(), 1);
  const summary = deps.ledgerSummary({ sinceMs, untilMs: nowMs });
  const row = summary && summary.byTask ? summary.byTask['hosted-agent:' + workspaceId] : null;
  if (!row || !row.calls) {
    return { workspaceId, measured: false, calls: 0, totalCostUsd: 0, avgCostPerRun: null };
  }
  return {
    workspaceId, measured: true, calls: row.calls, tokens: row.tokens,
    totalCostUsd: row.costUsd, avgCostPerRun: +(row.costUsd / row.calls).toFixed(8),
  };
}

/**
 * Supervision sweep: per active workspace, aggregate the month and
 * raise each alert once per workspace+type+month.
 */
async function supervise(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const runs = readRuns();
  const raised = [];
  for (const ws of state.workspaces) {
    if (ws.status !== 'active') continue;
    const stats = monthStats(ws.workspaceId, nowMs, runs);
    const candidates = [];
    // BILLSEM/1.0: an unpaid workspace past grace is paused — the
    // owner hears about it once a month until a renewal lands.
    const phase = billingStatusAt(ws, nowMs);
    if (ws.billing && phase !== 'cancelled') ws.billing.status = phase;
    if (phase === 'paused_unpaid') {
      candidates.push({ type: 'billing_paused_unpaid', severity: 'critical' });
    }
    const capRatio = ws.limits.runsPerMonth > 0 ? stats.runs / ws.limits.runsPerMonth : 0;
    if (capRatio >= 1) candidates.push({ type: 'runs_cap_reached', severity: 'critical' });
    else if (capRatio >= CAP_WARNING) candidates.push({ type: 'runs_cap_warning', severity: 'warning' });
    if (ws.priceUSD > 0 && stats.totalCostUsd >= MARGIN_CRITICAL * ws.priceUSD) {
      candidates.push({ type: 'margin_critical', severity: 'critical' });
    } else if (ws.priceUSD > 0 && stats.totalCostUsd >= MARGIN_WATCH * ws.priceUSD) {
      candidates.push({ type: 'margin_watch', severity: 'warning' });
    }
    if (stats.runs > 0 && stats.avgCostPerRun * ws.limits.runsPerMonth > ws.priceUSD) {
      candidates.push({ type: 'projected_loss', severity: 'critical' });
    }
    for (const c of candidates) {
      const key = ws.workspaceId + '|' + c.type + '|' + stats.monthKey;
      if (ws.alertedKeys.includes(key)) continue;
      ws.alertedKeys.push(key);
      const alert = {
        protocol: PROTOCOL,
        key,
        type: c.type,
        severity: c.severity,
        workspaceId: ws.workspaceId,
        orderId: ws.orderId,
        serviceId: ws.serviceId,
        monthKey: stats.monthKey,
        stats,
        priceUSD: ws.priceUSD,
        runsCap: ws.limits.runsPerMonth,
        at: new Date(nowMs).toISOString(),
        emailed: 'not_configured',
      };
      const ownerEmail = process.env.ZEUS_OWNER_ALERT_EMAIL || opts.ownerEmail || '';
      if (ownerEmail) {
        try {
          const mail = await deps.sendMail({
            to: ownerEmail,
            subject: 'ZeusAI hosted-agent alert: ' + c.type + ' — ' + ws.workspaceId,
            text: JSON.stringify(alert, null, 2),
          });
          alert.emailed = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        } catch (err) {
          alert.emailed = 'failed:' + String(err && err.message || err).slice(0, 80);
        }
      }
      appendJsonl(alertsFile(), alert);
      raised.push(alert);
    }
  }
  saveState(state);
  return raised;
}

module.exports = {
  PROTOCOL, SUPPORTED, MARGIN_WATCH, MARGIN_CRITICAL, CAP_WARNING,
  TERM_MS, RENEWAL_REMIND_MS, GRACE_MS, BILLING_PROTOCOL,
  enroll, enrollFromReceipt, listWorkspaces, recordRun, monthStats,
  measureFromLedger, supervise, workspaceIdFor, monthKeyOf,
  ensureBilling, billingStatusAt, recordRenewalPayment, admissionStatus,
  _loadState: loadState, _readRuns: readRuns,
};
