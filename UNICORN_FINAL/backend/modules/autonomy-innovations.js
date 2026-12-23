'use strict';

/**
 * autonomy-innovations — PR-B guardrailed autonomy systems.
 *
 * 1. Autonomous Revenue Guardian: evaluates funnel/KPI/order inputs with
 *    baseline + minimum-sample guards. Rules: traffic-no-checkout,
 *    conversion-collapse, paid-undelivered, stuck-payment, refund-spike.
 *    Each evaluation becomes a canonical attestation (sha256 over canonical
 *    JSON), Ed25519-signed via the existing witness signer when available,
 *    appended to a hash-chained log. Public status is redacted; detail is
 *    owner-token only. Alerts go through the existing ZAC channel, are
 *    env-gated (ZEUS_GUARDIAN_ALERTS=1) and deduped.
 * 2. Self-Healing Proof receipts: incident record with before/after
 *    evidence hashes; signed ONLY if the after-probe passes, otherwise an
 *    unsigned failure record. Verify function + route included.
 * 3. Dead-man owner heartbeat: signed daily attestation (health, guardian,
 *    kill-switch states, backup-marker age when available, chain head),
 *    public redacted endpoint. NOTE: a heartbeat served by the same host
 *    cannot detect that host's death — an EXTERNAL checker must poll it
 *    and alert when it is stale/missing (see autonomy-innovations.md).
 * 4. Unified autonomy registry / kill-switch status: subsystems armed or
 *    paused from env/flags; owner pause flag file/env honoured by the
 *    guardian loop.
 *
 * HARD LIMITS (by design, enforced by absence of code + tests):
 * this module NEVER auto-spends, contacts customers, merges code, changes
 * payout addresses or prices. It observes, attests, alerts the owner via
 * the pre-configured ZAC channel, and records proofs. Nothing else.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FORBIDDEN_ACTIONS = Object.freeze([
  'auto_spend', 'contact_customers', 'merge_code',
  'change_payout', 'change_prices', 'issue_refunds',
]);

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

function truthy(v) {
  return ['1', 'true', 'yes', 'on'].includes(String(v || '').trim().toLowerCase());
}

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

function sha256(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function evidenceHash(evidence) {
  return sha256(canonical(evidence == null ? null : evidence));
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : (fallback || 0);
}

// ---------------------------------------------------------------------------
// Injectable dependencies (tests) + lazy real ones
// ---------------------------------------------------------------------------

let _deps = {};
function _setDeps(deps) { _deps = deps || {}; }

function signer() {
  if (_deps.signer) return _deps.signer;
  try { return require('./witness/signer'); } catch (_) { return null; }
}

function alertChannel() {
  if (_deps.alertChannel) return _deps.alertChannel;
  try { return require('./zacAlertChannel'); } catch (_) { return null; }
}

function autonomyGuard() {
  if (_deps.autonomyGuard) return _deps.autonomyGuard;
  try { return require('./autonomy-guard'); } catch (_) { return null; }
}

function nowIso(opts) {
  return (opts && opts.now ? new Date(opts.now) : new Date()).toISOString();
}

/** Sign a payload with the witness signer; null (unsigned) if unavailable. */
function trySign(payload) {
  const s = signer();
  if (!s || typeof s.signContract !== 'function') return null;
  try {
    const signed = s.signContract(payload);
    if (!signed || !signed.signature || !signed.pubkey) return null;
    return signed;
  } catch (_) { return null; }
}

function verifySigned(signed) {
  const s = signer();
  if (!s || typeof s.verifyContract !== 'function' || !signed) return false;
  try { return s.verifyContract(signed) === true; } catch (_) { return false; }
}

// ---------------------------------------------------------------------------
// State dir + hash-chained append log
// ---------------------------------------------------------------------------

function stateDir(env) {
  const e = env || process.env;
  return e.ZEUS_AUTONOMY_STATE_DIR
    || (e.ZEUS_STATE_DIR ? path.join(e.ZEUS_STATE_DIR, 'autonomy') : null)
    || '/opt/zeusai/state/autonomy';
}

function chainFile(env) { return path.join(stateDir(env), 'guardian-chain.jsonl'); }

function readChain(env) {
  try {
    return fs.readFileSync(chainFile(env), 'utf8')
      .split('\n').filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
      .filter(Boolean);
  } catch (_) { return []; }
}

function chainHead(env) {
  const entries = readChain(env);
  return entries.length ? entries[entries.length - 1].hash : 'genesis';
}

/** Append an entry; hash = sha256(prev + canonical(entry-without-hash)). */
function appendChain(entry, env) {
  const prev = chainHead(env);
  const body = { ...entry, prev };
  body.hash = sha256(prev + canonical(body));
  try {
    fs.mkdirSync(stateDir(env), { recursive: true });
    fs.appendFileSync(chainFile(env), JSON.stringify(body) + '\n');
  } catch (_) { /* attestation still returned; persistence is best-effort */ }
  return body;
}

/** Recompute every link; returns {ok, entries, brokenAt?}. Tamper-evident. */
function verifyChain(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let prev = 'genesis';
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || e.prev !== prev || typeof e.hash !== 'string') {
      return { ok: false, entries: list.length, brokenAt: i };
    }
    const { hash, ...rest } = e;
    if (sha256(prev + canonical(rest)) !== hash) {
      return { ok: false, entries: list.length, brokenAt: i };
    }
    prev = hash;
  }
  return { ok: true, entries: list.length, head: prev };
}

// ---------------------------------------------------------------------------
// 4. Unified autonomy registry / kill-switch status + owner pause
// ---------------------------------------------------------------------------

const SUBSYSTEMS = [
  { id: 'revenue_guardian', label: 'Autonomous Revenue Guardian', disableEnv: 'ZEUS_GUARDIAN_DISABLED' },
  { id: 'self_healing_proof', label: 'Self-Healing Proof receipts', disableEnv: 'ZEUS_HEALING_PROOF_DISABLED' },
  { id: 'deadman_heartbeat', label: 'Dead-man owner heartbeat', disableEnv: 'ZEUS_HEARTBEAT_DISABLED' },
  { id: 'billing_crons', label: 'Billing crons', disableEnv: 'BILLING_CRONS_DISABLED' },
  { id: 'ops_watchdog', label: 'Ops watchdog', disableEnv: 'WATCHDOG_DISABLED' },
  { id: 'all_crons', label: 'All background crons', disableEnv: 'ZEUS_CRONS_DISABLED' },
];

function pauseFlagFile(env) {
  const e = env || process.env;
  return e.ZEUS_AUTONOMY_PAUSE_FILE || path.join(stateDir(e), 'PAUSED');
}

/** Owner pause: env ZEUS_AUTONOMY_PAUSED=1 or the pause flag file exists. */
function isOwnerPaused(env) {
  const e = env || process.env;
  if (truthy(e.ZEUS_AUTONOMY_PAUSED)) return { paused: true, reason: 'ZEUS_AUTONOMY_PAUSED' };
  try {
    if (fs.existsSync(pauseFlagFile(e))) return { paused: true, reason: 'pause_flag_file' };
  } catch (_) {}
  return { paused: false, reason: null };
}

function setOwnerPaused(paused, env) {
  const file = pauseFlagFile(env);
  try {
    if (paused) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, new Date().toISOString() + '\n');
    } else if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
    return { ok: true, paused: !!paused };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

function autonomyRegistry(env) {
  const e = env || process.env;
  const ownerPause = isOwnerPaused(e);
  const subsystems = SUBSYSTEMS.map((s) => {
    let state = 'armed';
    let reason = null;
    if (truthy(e[s.disableEnv])) { state = 'paused'; reason = s.disableEnv; }
    if (s.id === 'revenue_guardian' && ownerPause.paused) {
      state = 'paused'; reason = 'owner_pause:' + ownerPause.reason;
    }
    if (truthy(e.ZEUS_CRONS_DISABLED) && s.id !== 'all_crons'
        && ['revenue_guardian', 'billing_crons', 'ops_watchdog'].includes(s.id)) {
      state = 'paused'; reason = 'ZEUS_CRONS_DISABLED';
    }
    return { id: s.id, label: s.label, state, reason, disableEnv: s.disableEnv };
  });
  return {
    ownerPaused: ownerPause.paused,
    ownerPauseReason: ownerPause.reason,
    subsystems,
    forbiddenActions: FORBIDDEN_ACTIONS.slice(),
    note: 'Observes, attests and alerts only. Never auto-spends, contacts '
      + 'customers, merges code, or changes payout/prices.',
  };
}

// ---------------------------------------------------------------------------
// 1. Autonomous Revenue Guardian
// ---------------------------------------------------------------------------

const GUARDIAN_DEFAULTS = {
  minSessions: 100,          // below this, funnel rules stay silent
  minPaidOrders: 10,         // below this, refund-rate rules stay silent
  minBaselineSessions: 100,  // baseline must itself be a real sample
  conversionCollapseRatio: 0.4,
  paidUndeliveredSlaHours: 24,
  stuckPaymentHours: 6,
  stuckPaymentMaxAgeHours: 168, // unpaid checkouts older than 7d are abandoned, not an eternal alert
  refundSpikeMinCount: 3,
  refundSpikeRateFloor: 0.2,
  refundSpikeBaselineMultiple: 3,
};

/**
 * evaluateGuardian(input, opts) — pure rule evaluation, no I/O.
 * input: { windowHours, sessions, checkoutsStarted, ordersPaid,
 *          ordersDelivered, refunds,
 *          baseline: { sessions, conversionRate, refundRate },
 *          orders: [{ id, status, paidAt, deliveredAt }] }
 * Returns { status: 'ok'|'alert'|'insufficient_data', findings, metrics,
 *           guards } where findings carry redacted evidence (counts/rates;
 * order ids only in `detail`, stripped from public views).
 */
function evaluateGuardian(input, opts) {
  const o = { ...GUARDIAN_DEFAULTS, ...(opts || {}) };
  const now = opts && opts.now ? new Date(opts.now).getTime() : Date.now();
  const inp = input || {};
  const sessions = num(inp.sessions);
  const checkouts = num(inp.checkoutsStarted);
  const paid = num(inp.ordersPaid);
  const delivered = num(inp.ordersDelivered);
  const refunds = num(inp.refunds);
  const baseline = inp.baseline || {};
  const baseSessions = num(baseline.sessions);
  const baseConv = num(baseline.conversionRate, NaN);
  const baseRefund = num(baseline.refundRate, NaN);
  const conversionRate = sessions > 0 ? paid / sessions : 0;
  const refundRate = paid > 0 ? refunds / paid : 0;

  const guards = {
    sessionsSampleOk: sessions >= o.minSessions,
    baselineSampleOk: baseSessions >= o.minBaselineSessions
      && Number.isFinite(baseConv) && baseConv > 0,
    paidSampleOk: paid >= o.minPaidOrders,
  };
  const findings = [];
  const add = (rule, severity, evidence, detail) =>
    findings.push({ rule, severity, evidence, detail: detail || null });

  // traffic, but nobody reaches checkout (only with a real sample)
  if (guards.sessionsSampleOk && checkouts === 0) {
    const expected = guards.baselineSampleOk ? sessions * baseConv : null;
    add('traffic_no_checkout', 'high',
      { sessions, checkoutsStarted: 0, expectedOrdersAtBaseline: expected });
  }

  // conversion collapse vs baseline (both samples must be real)
  if (guards.sessionsSampleOk && guards.baselineSampleOk
      && conversionRate < baseConv * o.conversionCollapseRatio) {
    add('conversion_collapse', 'high', {
      sessions, ordersPaid: paid,
      conversionRate: +conversionRate.toFixed(6),
      baselineConversionRate: baseConv,
      ratio: +(conversionRate / baseConv).toFixed(3),
    });
  }

  // order-level rules: money already taken — no minimum sample, ever.
  const orders = Array.isArray(inp.orders) ? inp.orders : [];
  const undelivered = [];
  const stuck = [];
  let abandonedUnpaid = 0;
  for (const ord of orders) {
    if (!ord) continue;
    const status = String(ord.status || '').toLowerCase();
    const paidAt = ord.paidAt ? Date.parse(ord.paidAt) : NaN;
    const createdAt = ord.createdAt ? Date.parse(ord.createdAt) : NaN;
    if ((status === 'paid' || status === 'paid_undelivered')
        && !ord.deliveredAt && Number.isFinite(paidAt)
        && now - paidAt > o.paidUndeliveredSlaHours * 3600e3) {
      undelivered.push({ id: ord.id || null, ageHours: +((now - paidAt) / 3600e3).toFixed(1) });
    }
    if (['pending', 'processing', 'awaiting_payment'].includes(status)) {
      const since = Number.isFinite(createdAt) ? createdAt : paidAt;
      if (Number.isFinite(since) && now - since > o.stuckPaymentHours * 3600e3) {
        const ageHours = +((now - since) / 3600e3).toFixed(1);
        // Money evidence (paidAt set) is stuck at any age. A purely unpaid
        // checkout older than the actionable window is abandoned: the ledger
        // has no expiry transition, so without this bound one abandoned
        // checkout pins the guardian at alert forever and masks new issues.
        if (Number.isFinite(paidAt) || ageHours <= o.stuckPaymentMaxAgeHours) {
          stuck.push({ id: ord.id || null, status, ageHours });
        } else {
          abandonedUnpaid += 1;
        }
      }
    }
  }
  if (undelivered.length) {
    add('paid_undelivered', 'critical',
      { count: undelivered.length, slaHours: o.paidUndeliveredSlaHours },
      { orders: undelivered });
  }
  if (stuck.length) {
    add('stuck_payment', 'medium',
      { count: stuck.length, thresholdHours: o.stuckPaymentHours,
        maxAgeHours: o.stuckPaymentMaxAgeHours, abandonedUnpaidCount: abandonedUnpaid },
      { orders: stuck });
  }

  // refund spike (rate rules need a real paid sample)
  if (guards.paidSampleOk && refunds >= o.refundSpikeMinCount) {
    const baselineBar = Number.isFinite(baseRefund)
      ? baseRefund * o.refundSpikeBaselineMultiple : 0;
    if (refundRate > Math.max(o.refundSpikeRateFloor, baselineBar)) {
      add('refund_spike', 'high', {
        refunds, ordersPaid: paid, refundRate: +refundRate.toFixed(4),
        baselineRefundRate: Number.isFinite(baseRefund) ? baseRefund : null,
      });
    }
  }

  const anySample = guards.sessionsSampleOk || guards.paidSampleOk || orders.length > 0;
  const status = findings.length ? 'alert' : (anySample ? 'ok' : 'insufficient_data');
  // insufficient_data only when data is truly missing/below sample —
  // always with explicit machine-readable reasons.
  const reasons = [];
  if (status === 'insufficient_data') {
    if (!guards.sessionsSampleOk) {
      reasons.push(sessions > 0 ? 'sessions_sample_below_minimum' : 'sessions_not_measured');
    }
    if (!guards.baselineSampleOk) reasons.push('baseline_not_measured');
    if (!guards.paidSampleOk) {
      reasons.push(paid > 0 ? 'paid_sample_below_minimum' : 'no_paid_orders_in_window');
    }
    if (!orders.length) reasons.push('no_order_ledger_rows');
  }
  return {
    status,
    reasons,
    findings,
    guards,
    metrics: {
      windowHours: num(inp.windowHours, null),
      sessions, checkoutsStarted: checkouts, ordersPaid: paid,
      ordersDelivered: delivered, refunds, abandonedUnpaidCount: abandonedUnpaid,
      conversionRate: +conversionRate.toFixed(6),
      refundRate: +refundRate.toFixed(4),
    },
  };
}

const _alertDedupe = new Map(); // rule -> last alerted dedupe key

/**
 * runGuardian(input, opts) — evaluate, attest (canonical hash + Ed25519
 * when the witness signer is available), hash-chain append, and alert via
 * ZAC only when ZEUS_GUARDIAN_ALERTS=1, not owner-paused, and not a dupe.
 */
async function runGuardian(input, opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const at = nowIso(o);
  const evaluation = evaluateGuardian(input, o);
  const payload = {
    type: 'zeus.revenue_guardian.attestation',
    version: 1,
    at,
    status: evaluation.status,
    reasons: evaluation.reasons || [],
    metrics: evaluation.metrics,
    guards: evaluation.guards,
    findings: evaluation.findings.map((f) => ({
      rule: f.rule, severity: f.severity, evidence: f.evidence,
    })),
    prevHash: chainHead(env),
  };
  const attestationHash = sha256(canonical(payload));
  const signed = trySign({ ...payload, attestationHash });
  const entry = appendChain({
    at,
    kind: 'revenue_guardian',
    status: evaluation.status,
    rules: evaluation.findings.map((f) => f.rule),
    reasons: evaluation.reasons || [],
    attestationHash,
    signed: !!signed,
    signature: signed ? signed.signature : null,
    pubkey: signed ? signed.pubkey : null,
    kid: signed ? signed.kid : null,
  }, env);

  let alert = { sent: false, reason: 'no_findings' };
  if (evaluation.findings.length) {
    if (!truthy(env.ZEUS_GUARDIAN_ALERTS)) {
      alert = { sent: false, reason: 'alerts_env_gated_off' };
    } else if (isOwnerPaused(env).paused) {
      alert = { sent: false, reason: 'owner_paused' };
    } else {
      const day = at.slice(0, 10);
      const fresh = evaluation.findings.filter((f) => {
        const key = f.rule + ':' + day + ':' + sha256(canonical(f.evidence)).slice(0, 12);
        if (_alertDedupe.get(f.rule) === key) return false;
        _alertDedupe.set(f.rule, key);
        return true;
      });
      if (!fresh.length) {
        alert = { sent: false, reason: 'deduped' };
      } else {
        const channel = alertChannel();
        if (!channel || typeof channel.notifyAlert !== 'function') {
          alert = { sent: false, reason: 'no_alert_channel' };
        } else {
          try {
            await channel.notifyAlert({
              kind: 'revenue_guardian:' + fresh.map((f) => f.rule).join(','),
              target: 'zeusai.pro',
              error: 'status=' + evaluation.status + ' chain=' + entry.hash.slice(0, 12),
            });
            alert = { sent: true, rules: fresh.map((f) => f.rule) };
          } catch (_) { alert = { sent: false, reason: 'alert_channel_error' }; }
        }
      }
    }
  }

  return { at, evaluation, attestationHash, signed: !!signed, chain: entry, alert };
}

/**
 * Backup marker wiring — honest, never fabricated.
 * Sources checked in order: ZEUS_BACKUP_MARKER_FILE env, state dir
 * marker, app backups/.last-backup-marker (written by create-backup.sh).
 * Public view carries status/age/remediation only, never a full path.
 */
function backupMarkerStatus(env, now) {
  const e = env || process.env;
  const candidates = [];
  if (e.ZEUS_BACKUP_MARKER_FILE) candidates.push({ source: 'env', file: e.ZEUS_BACKUP_MARKER_FILE });
  candidates.push({ source: 'state_dir', file: path.join(stateDir(e), 'backup-marker') });
  candidates.push({ source: 'app_backups', file: path.join(__dirname, '..', '..', 'backups', '.last-backup-marker') });
  const t = now ? new Date(now).getTime() : Date.now();
  for (const c of candidates) {
    try {
      const st = fs.statSync(c.file);
      const ageHours = +(((t - st.mtimeMs) / 3600e3)).toFixed(2);
      const stale = ageHours > 48;
      return {
        configured: true, present: true, source: c.source,
        ageHours, status: stale ? 'stale' : 'ok',
        reason: stale ? 'backup_marker_older_than_48h' : null,
        remediation: stale
          ? 'Run a fresh backup (scripts/create-backup.sh) and verify offsite copy retention >=7 days.'
          : null,
      };
    } catch (_) { /* try next candidate */ }
  }
  return {
    configured: !!e.ZEUS_BACKUP_MARKER_FILE, present: false, source: 'none',
    ageHours: null, status: 'missing',
    reason: e.ZEUS_BACKUP_MARKER_FILE ? 'backup_marker_file_not_found' : 'backup_marker_not_configured',
    remediation: 'Run scripts/create-backup.sh (writes backups/.last-backup-marker) '
      + 'or set ZEUS_BACKUP_MARKER_FILE to the marker your backup job touches; '
      + 'keep an offsite copy with >=7 days retention. Age is reported null until a real marker exists.',
  };
}

/** Public redacted guardian status: no metrics detail, no order ids. */
function guardianPublicStatus(env) {
  const entries = readChain(env).filter((e) => e.kind === 'revenue_guardian');
  const last = entries[entries.length - 1] || null;
  const status = last ? last.status : 'insufficient_data';
  const attestedMs = last ? Date.parse(last.at) : NaN;
  const ageHours = Number.isFinite(attestedMs)
    ? +(((Date.now() - attestedMs) / 3600e3)).toFixed(2) : null;
  return {
    service: 'zeus.revenue_guardian',
    status,
    reasons: last
      ? (Array.isArray(last.reasons) ? last.reasons : [])
      : ['no_guardian_attestation_yet'],
    remediation: last ? null
      : 'Guardian loop has not attested yet on this host; check ZEUS_GUARDIAN_DISABLED / owner pause and the hourly loop.',
    rulesFired: last ? last.rules : [],
    attestedAt: last ? last.at : null,
    attestationAgeHours: ageHours,
    attestationStale: ageHours != null && ageHours > 2,
    signed: last ? !!last.signed : false,
    chainHead: chainHead(env),
    chainEntries: entries.length,
    backupMarker: backupMarkerStatus(env),
    endpoints: {
      public: '/api/autonomy/guardian',
      status: '/api/autonomy/guardian/status',
      heartbeat: '/api/autonomy/heartbeat',
      registry: '/api/autonomy/registry',
      dashboard: '/api/autonomy/dashboard',
    },
    note: 'Redacted public view. Detail requires the owner token.',
  };
}

/**
 * Guardian loop: primary-instance + kill-switch guarded (autonomy-guard),
 * owner pause honoured on every tick. `collect` supplies KPI/order input;
 * default collector reads ZEUS_GUARDIAN_INPUT_FILE (JSON) when configured,
 * otherwise the real customer-portal order ledger; unmeasured funnel
 * inputs stay absent so those rules report insufficient_data honestly.
 */
function collectRealOrders() {
  // Real order source: the same SQLite customer-portal ledger the owner
  // revenue dashboard reads. Funnel sessions/checkouts are NOT measured
  // here, so they stay absent and funnel rules report insufficient_data
  // honestly instead of inventing traffic numbers.
  try {
    const portal = require('../../src/commerce/customer-portal');
    if (!portal || typeof portal._listOrders !== 'function') return null;
    const orders = portal._listOrders({ limit: 10000 }) || [];
    const paid = orders.filter((o) => o.status === 'paid' || o.status === 'delivered');
    return {
      source: 'customer-portal-ledger',
      ordersPaid: paid.length,
      ordersDelivered: orders.filter((o) => o.status === 'delivered').length,
      refunds: orders.filter((o) => o.status === 'refunded').length,
      orders: orders.map((o) => ({
        id: o.id || null, status: o.status || null,
        priceUSD: Number.isFinite(Number(o.priceUSD)) ? Number(o.priceUSD) : null,
        paidAt: o.paidAt || null, deliveredAt: o.deliveredAt || null,
        createdAt: o.createdAt || null,
      })),
    };
  } catch (_) { return null; }
}

function defaultCollect(env) {
  const file = (env || process.env).ZEUS_GUARDIAN_INPUT_FILE;
  if (file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { /* fall through to real ledger */ }
  }
  return collectRealOrders();
}

function startGuardianLoop(opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const guard = autonomyGuard();
  if (guard && typeof guard.shouldScheduleCron === 'function') {
    const gate = guard.shouldScheduleCron('revenue-guardian', {
      disableEnv: 'ZEUS_GUARDIAN_DISABLED', env,
    });
    if (!gate.ok) return { started: false, reason: gate.reason };
  } else if (env.NODE_ENV === 'test' || truthy(env.ZEUS_GUARDIAN_DISABLED)) {
    return { started: false, reason: 'disabled' };
  }
  const intervalMs = Math.max(60e3, num(o.intervalMs, 3600e3));
  const collect = typeof o.collect === 'function' ? o.collect : () => defaultCollect(env);
  const tick = async () => {
    if (isOwnerPaused(env).paused) return { skipped: 'owner_paused' };
    const input = await collect();
    return runGuardian(input || {}, { env });
  };
  const timer = setInterval(() => { tick().catch(() => {}); }, intervalMs);
  if (timer.unref) timer.unref();
  // Attest shortly after (re)start instead of leaving the public status
  // stale/absent for a full interval after every deploy. The short delay
  // keeps loop construction itself read-only (public GETs must not mutate
  // the attestation chain) and lets the host finish booting first.
  const firstTickDelayMs = Math.max(0, num(o.firstTickDelayMs, 30e3));
  const firstTimer = setTimeout(() => { tick().catch(() => {}); }, firstTickDelayMs);
  if (firstTimer.unref) firstTimer.unref();
  return {
    started: true, intervalMs, tick,
    stop: () => { clearInterval(timer); clearTimeout(firstTimer); },
  };
}

// ---------------------------------------------------------------------------
// 2. Self-Healing Proof receipts
// ---------------------------------------------------------------------------

/**
 * buildHealingReceipt({ id, service, before, after, probeBefore, probeAfter })
 * Signed ONLY when probeAfter.ok === true. A failed heal yields an unsigned
 * failure record — it can never be presented as proof of recovery.
 */
function buildHealingReceipt(input, opts) {
  const inp = input || {};
  const at = nowIso(opts);
  const probeAfter = inp.probeAfter || {};
  const healed = probeAfter.ok === true;
  const payload = {
    type: 'zeus.self_healing_proof',
    version: 1,
    id: String(inp.id || ('heal_' + sha256(at + canonical(inp.before || null)).slice(0, 16))),
    service: String(inp.service || 'unknown'),
    at,
    outcome: healed ? 'healed' : 'heal_failed',
    beforeHash: evidenceHash(inp.before),
    afterHash: evidenceHash(inp.after),
    probeBefore: { ok: !!(inp.probeBefore && inp.probeBefore.ok) },
    probeAfter: { ok: healed },
  };
  const receiptHash = sha256(canonical(payload));
  if (!healed) {
    return { ...payload, receiptHash, signed: false, signature: null, pubkey: null, kid: null };
  }
  const signed = trySign({ ...payload, receiptHash });
  if (!signed) {
    return { ...payload, receiptHash, signed: false, signature: null, pubkey: null, kid: null,
      unsignedReason: 'signer_unavailable' };
  }
  return { ...payload, receiptHash, signed: true,
    signature: signed.signature, pubkey: signed.pubkey, kid: signed.kid,
    signed_at: signed.signed_at };
}

/** Verify a healing receipt: hash integrity + Ed25519 + healed outcome. */
function verifyHealingReceipt(receipt) {
  if (!receipt || receipt.type !== 'zeus.self_healing_proof') {
    return { ok: false, reason: 'not_a_healing_receipt' };
  }
  const { receiptHash, signed, signature, pubkey, kid, signed_at, unsignedReason, ...payload } = receipt;
  if (sha256(canonical(payload)) !== receiptHash) {
    return { ok: false, reason: 'hash_mismatch_tampered' };
  }
  if (receipt.outcome !== 'healed' || !(receipt.probeAfter && receipt.probeAfter.ok)) {
    return { ok: false, reason: 'heal_not_proven', signed: false };
  }
  if (!signed || !signature || !pubkey) return { ok: false, reason: 'unsigned' };
  const ok = verifySigned({
    payload: { ...payload, receiptHash }, signature, pubkey, kid, signed_at,
  });
  return { ok, reason: ok ? 'verified' : 'signature_invalid', signed: true };
}

// ---------------------------------------------------------------------------
// 3. Dead-man owner heartbeat
// ---------------------------------------------------------------------------

function backupMarkerAgeHours(env, now) {
  return backupMarkerStatus(env, now).ageHours;
}

/**
 * buildHeartbeat({ health, guardian, env, now }) — signed daily attestation
 * structure. Public view is redacted; the signed payload stays owner-side
 * except for status/chain head/kid.
 */
function buildHeartbeat(input, opts) {
  const inp = input || {};
  const o = opts || {};
  const env = o.env || process.env;
  const at = nowIso(o);
  const registry = autonomyRegistry(env);
  const payload = {
    type: 'zeus.deadman_heartbeat',
    version: 1,
    day: at.slice(0, 10),
    at,
    health: inp.health || { ok: null, note: 'not_supplied' },
    guardian: inp.guardian || guardianPublicStatus(env),
    killSwitches: registry.subsystems.map((s) => ({ id: s.id, state: s.state })),
    ownerPaused: registry.ownerPaused,
    backupMarkerAgeHours: backupMarkerAgeHours(env, o.now),
    backupMarker: backupMarkerStatus(env, o.now),
    chainHead: chainHead(env),
  };
  const heartbeatHash = sha256(canonical(payload));
  const signed = trySign({ ...payload, heartbeatHash });
  return {
    payload, heartbeatHash,
    signed: !!signed,
    signature: signed ? signed.signature : null,
    pubkey: signed ? signed.pubkey : null,
    kid: signed ? signed.kid : null,
    signed_at: signed ? signed.signed_at : null,
  };
}

let _heartbeatCache = null; // { day, builtAtMs, value }

/** Public redacted heartbeat, rebuilt at most hourly (signing is not free). */
function publicHeartbeat(opts) {
  const o = opts || {};
  const nowMs = o.now ? new Date(o.now).getTime() : Date.now();
  if (!_heartbeatCache || nowMs - _heartbeatCache.builtAtMs > 3600e3) {
    _heartbeatCache = { builtAtMs: nowMs, value: buildHeartbeat({}, o) };
  }
  const hb = _heartbeatCache.value;
  const guardian = hb.payload.guardian || {};
  const anyPaused = hb.payload.killSwitches.some((k) => k.state === 'paused');
  return {
    service: 'zeus.deadman_heartbeat',
    day: hb.payload.day,
    attestedAt: hb.payload.at,
    ageSeconds: Math.max(0, Math.round((nowMs - Date.parse(hb.payload.at)) / 1000)),
    status: guardian.status === 'alert' ? 'alert' : 'alive',
    guardianStatus: guardian.status || 'insufficient_data',
    ownerPaused: hb.payload.ownerPaused,
    anyKillSwitchPaused: anyPaused,
    backupMarkerAgeHours: hb.payload.backupMarkerAgeHours,
    backupMarker: hb.payload.backupMarker || backupMarkerStatus(o.env, o.now),
    chainHead: hb.payload.chainHead,
    heartbeatHash: hb.heartbeatHash,
    signed: hb.signed,
    kid: hb.kid,
    externalChecker: 'Required: an external host must poll this endpoint '
      + 'and alert the owner if it is missing or attestedAt is stale '
      + '(>26h). This endpoint alone cannot report its own host death.',
  };
}

// ---------------------------------------------------------------------------
// 7. Finch unified oversight dashboard (FINCH-OVERSIGHT/1.0)
// ---------------------------------------------------------------------------
// One read-only surface combining the REAL sources above: the customer-portal
// order ledger (revenue), the guardian attestation chain + registry + backup
// marker + dead-man heartbeat (technical health), the self-heal audit log and
// the signed chain (evolution progress). Nothing is invented: any source that
// cannot be read reports status 'insufficient_data' with the reason, exactly
// like the guardian itself. No order ids, no amounts per order, no paths.

const INSUFFICIENT = 'insufficient_data';

function finchRevenueSection(collect) {
  let data = null;
  try { data = typeof collect === 'function' ? collect() : collectRealOrders(); } catch (_) { data = null; }
  if (!data || !Array.isArray(data.orders)) {
    return {
      status: INSUFFICIENT, source: null,
      reason: 'order_ledger_unavailable',
      ordersPaid: null, ordersDelivered: null, refunds: null, collectedUsd: null,
    };
  }
  const paid = data.orders.filter((o) => o.status === 'paid' || o.status === 'delivered');
  let collected = 0;
  let amountsComplete = true;
  for (const o of paid) {
    const v = (o.priceUSD === null || o.priceUSD === undefined || o.priceUSD === '')
      ? NaN : Number(o.priceUSD);
    if (!Number.isFinite(v) || v < 0) { amountsComplete = false; break; }
    collected += v;
  }
  return {
    status: amountsComplete ? 'ok' : INSUFFICIENT,
    source: data.source || 'customer-portal-ledger',
    reason: amountsComplete ? null : 'paid_order_amount_missing',
    ordersPaid: paid.length,
    ordersDelivered: data.orders.filter((o) => o.status === 'delivered').length,
    refunds: data.orders.filter((o) => o.status === 'refunded').length,
    collectedUsd: amountsComplete ? +collected.toFixed(2) : null,
    currency: 'USD',
    note: 'Collected = sum of ledger priceUSD over paid+delivered orders only. '
      + 'Funnel sessions/checkouts are not measured here and are never invented.',
  };
}

function selfHealStatus(env, now) {
  const e = env || process.env;
  const file = e.ZEUS_SELFHEAL_AUDIT_LOG || '/var/log/zeus-selfheal-audit.log';
  const t = now ? new Date(now).getTime() : Date.now();
  let tail = null;
  try {
    const st = fs.statSync(file);
    const fd = fs.openSync(file, 'r');
    try {
      const len = Math.min(st.size, 65536);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, st.size - len);
      tail = buf.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch (_) { tail = null; }
  if (!tail) {
    return { status: INSUFFICIENT, reason: 'selfheal_log_unreadable', lastRunAt: null, ageHours: null, modulesAudited: null };
  }
  const lines = tail.split('\n').filter((l) => l.includes('[zeus-selfheal-audit]'));
  const last = lines[lines.length - 1] || '';
  const m = last.match(/\[zeus-selfheal-audit\]\s+(\S+)\s+audit\s+(\w+)(?:.*?\bmodules=(\d+))?/);
  if (!m || !Number.isFinite(Date.parse(m[1]))) {
    return { status: INSUFFICIENT, reason: 'selfheal_log_unparseable', lastRunAt: null, ageHours: null, modulesAudited: null };
  }
  const ageHours = +(((t - Date.parse(m[1])) / 3600e3)).toFixed(2);
  const okRun = m[2] === 'OK';
  return {
    status: !okRun ? 'alert' : (ageHours > 1 ? 'stale' : 'ok'),
    reason: !okRun ? 'last_audit_not_ok' : (ageHours > 1 ? 'selfheal_audit_older_than_1h' : null),
    lastRunAt: new Date(m[1]).toISOString(),
    ageHours,
    modulesAudited: m[3] ? Number(m[3]) : null,
    cadence: 'every 15 minutes (cron, read-only audit)',
  };
}

function finchDashboard(env, opts) {
  const e = env || process.env;
  const o = opts || {};
  const now = o.now || new Date().toISOString();
  const guardian = guardianPublicStatus(e);
  const registry = autonomyRegistry(e);
  const entries = readChain(e);
  const byKind = {};
  for (const en of entries) byKind[en.kind] = (byKind[en.kind] || 0) + 1;
  const lastEntry = entries[entries.length - 1] || null;
  let heartbeat = null;
  try {
    const hb = publicHeartbeat({ env: e, now });
    heartbeat = {
      status: hb.status, attestedAt: hb.attestedAt, ageSeconds: hb.ageSeconds,
      signed: hb.signed, externalCheckerRole: 'finch-oversight',
    };
  } catch (_) { heartbeat = { status: INSUFFICIENT, reason: 'heartbeat_unavailable' }; }
  const armed = registry.subsystems.filter((s) => s.state === 'armed').length;
  return {
    service: 'zeus.finch_oversight',
    protocol: 'FINCH-OVERSIGHT/1.0',
    generatedAt: new Date(now).toISOString(),
    cadence: 'daily oversight review by Finch; this endpoint is computed live on every read',
    revenue: finchRevenueSection(o.collect),
    health: {
      guardian: {
        status: guardian.status, attestedAt: guardian.attestedAt,
        attestationStale: guardian.attestationStale, signed: guardian.signed,
        chainEntries: guardian.chainEntries, rulesFired: guardian.rulesFired,
      },
      registry: {
        ownerPaused: registry.ownerPaused,
        armed, total: registry.subsystems.length,
        subsystems: registry.subsystems.map((s) => ({ id: s.id, state: s.state })),
      },
      backupMarker: guardian.backupMarker,
      heartbeat,
      selfHeal: selfHealStatus(e, now),
    },
    evolution: {
      mode: 'PROTECT',
      proposals: 'propose-only: auto-evolve/* branches with mandatory [needs-review] trailer; nothing auto-merges',
      chain: {
        entries: entries.length, byKind,
        lastKind: lastEntry ? lastEntry.kind : null,
        lastAt: lastEntry ? lastEntry.at : null,
        verified: verifyChain(entries).ok,
      },
      reviews: {
        status: INSUFFICIENT,
        reason: 'proposal_review_counts_live_on_github',
        source: 'GitHub PRs on auto-evolve/* branches and [agent-task] issues; not mirrored into this endpoint',
      },
    },
    oversight: {
      role: 'finch-oversight',
      externalChecker: 'Finch polls guardian status, heartbeat and this dashboard and reports to the owner in chat',
      neverDoes: ['spend', 'contact_customers', 'merge_code_unreviewed', 'change_payout', 'change_prices', 'issue_refunds', 'bypass_kill_switch'],
    },
    note: 'Read-only combined view of existing attested sources. A section with '
      + 'status insufficient_data means the source is genuinely unmeasured or '
      + 'unreadable from this host — it is reported, never filled in.',
  };
}

// ---------------------------------------------------------------------------
// Routes (handleSite-compatible with witness/routes + express mount)
// ---------------------------------------------------------------------------

function ownerAuthorized(req, env) {
  const e = env || process.env;
  const token = String(e.ZEUS_OWNER_TOKEN || e.ZEUS_AUTONOMY_TOKEN || '');
  if (!token) return { ok: false, status: 503, error: 'owner_token_not_configured' };
  const header = String((req.headers && req.headers.authorization) || '');
  const given = header.startsWith('Bearer ')
    ? header.slice(7)
    : String((req.headers && req.headers['x-owner-token']) || '');
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  const ok = a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  return ok ? { ok: true } : { ok: false, status: 401, error: 'unauthorized' };
}

function sendJson(res, status, body) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(status);
    if (typeof res.set === 'function') res.set('Cache-Control', 'no-store');
    return res.json(body);
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
  return true;
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 262144) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (_) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

/** Returns true when the path was handled. */
function handleSite(req, res, urlPath) {
  const method = String(req.method || 'GET').toUpperCase();
  const env = process.env;

  if ((urlPath === '/api/autonomy/guardian' || urlPath === '/api/autonomy/guardian/status') && method === 'GET') {
    sendJson(res, 200, guardianPublicStatus(env));
    return true;
  }
  if (urlPath === '/api/autonomy/heartbeat' && method === 'GET') {
    sendJson(res, 200, publicHeartbeat({ env }));
    return true;
  }
  if (urlPath === '/api/autonomy/dashboard' && method === 'GET') {
    sendJson(res, 200, finchDashboard(env));
    return true;
  }
  if (urlPath === '/api/autonomy/registry' && method === 'GET') {
    const r = autonomyRegistry(env);
    sendJson(res, 200, {
      ownerPaused: r.ownerPaused,
      subsystems: r.subsystems.map((s) => ({ id: s.id, state: s.state })),
      forbiddenActions: r.forbiddenActions,
      note: r.note,
    });
    return true;
  }
  if (urlPath === '/witness/self-healing/verify' && method === 'GET') {
    sendJson(res, 200, {
      service: 'zeus.self_healing_proof',
      verify: 'POST /witness/self-healing/verify with the receipt JSON '
        + '(or { "receipt": { ... } }). Signed only when the after-probe '
        + 'passed; failed heals are unsigned and never verify as proof.',
    });
    return true;
  }
  if (urlPath === '/witness/self-healing/verify' && method === 'POST') {
    readJsonBody(req).then((body) => {
      const receipt = body && body.receipt ? body.receipt : body;
      sendJson(res, 200, verifyHealingReceipt(receipt));
    });
    return true;
  }

  // Owner-token-only surfaces below.
  const ownerPaths = [
    '/api/autonomy/guardian/detail',
    '/api/autonomy/guardian/evaluate',
    '/api/autonomy/pause',
    '/api/autonomy/resume',
    '/api/autonomy/heartbeat/detail',
  ];
  if (ownerPaths.includes(urlPath)) {
    const auth = ownerAuthorized(req, env);
    if (!auth.ok) { sendJson(res, auth.status, { error: auth.error }); return true; }
    if (urlPath === '/api/autonomy/guardian/detail' && method === 'GET') {
      const entries = readChain(env);
      sendJson(res, 200, {
        registry: autonomyRegistry(env),
        chain: verifyChain(entries),
        recent: entries.slice(-20),
      });
      return true;
    }
    if (urlPath === '/api/autonomy/heartbeat/detail' && method === 'GET') {
      sendJson(res, 200, buildHeartbeat({}, { env }));
      return true;
    }
    if (urlPath === '/api/autonomy/pause' && method === 'POST') {
      sendJson(res, 200, setOwnerPaused(true, env));
      return true;
    }
    if (urlPath === '/api/autonomy/resume' && method === 'POST') {
      sendJson(res, 200, setOwnerPaused(false, env));
      return true;
    }
    if (urlPath === '/api/autonomy/guardian/evaluate' && method === 'POST') {
      readJsonBody(req).then(async (body) => {
        if (!body) { sendJson(res, 400, { error: 'invalid_json' }); return; }
        const result = await runGuardian(body.input || body, { env });
        sendJson(res, 200, result);
      }).catch(() => sendJson(res, 500, { error: 'guardian_failed' }));
      return true;
    }
    sendJson(res, 405, { error: 'method_not_allowed' });
    return true;
  }
  return false;
}

function mount(app) {
  const paths = [
    '/api/autonomy/guardian', '/api/autonomy/guardian/status', '/api/autonomy/guardian/detail',
    '/api/autonomy/guardian/evaluate', '/api/autonomy/heartbeat',
    '/api/autonomy/heartbeat/detail', '/api/autonomy/registry',
    '/api/autonomy/dashboard',
    '/api/autonomy/pause', '/api/autonomy/resume',
    '/witness/self-healing/verify',
  ];
  for (const p of paths) {
    app.all(p, (req, res) => handleSite(req, res, p));
  }
  return app;
}

module.exports = {
  FORBIDDEN_ACTIONS,
  canonical, sha256, evidenceHash,
  stateDir, readChain, chainHead, appendChain, verifyChain,
  autonomyRegistry, isOwnerPaused, setOwnerPaused, pauseFlagFile,
  evaluateGuardian, runGuardian, guardianPublicStatus,
  startGuardianLoop, defaultCollect, collectRealOrders, GUARDIAN_DEFAULTS,
  buildHealingReceipt, verifyHealingReceipt,
  buildHeartbeat, publicHeartbeat, backupMarkerAgeHours, backupMarkerStatus,
  finchDashboard, finchRevenueSection, selfHealStatus,
  ownerAuthorized, handleSite, mount,
  _setDeps,
};
