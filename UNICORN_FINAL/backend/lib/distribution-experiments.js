'use strict';

/**
 * WP-103 — Self-Innovation Loop for Distribution (SIL-DIST/1.0).
 *
 * Converts verified frontier-radar findings (including adjacent substitutes)
 * into registered distribution/marketing experiments with:
 *   - written hypothesis
 *   - free-channels-only cost cap ($0.00)
 *   - fixed measurement window (start/end ISO dates)
 *   - ledger-computed verdict (pending_data | adopt | iterate | drop)
 *
 * Adopted patterns (approved by Finch) feed WP-102 queue multipliers and
 * WP-100 outreach weights. Dropped patterns are blocked from blind retry.
 *
 * Pure and side-effect-free on require(). Zero fabricated metrics.
 * Antigravity proposes experiments; Finch approves adoption.
 */

const fs = require('fs');
const path = require('path');
const { CHANNELS } = require('./marketing-learning-ledger');
const jsonlStore = require('./jsonl-store');

const PROTOCOL = 'SIL-DIST/1.0';
const VERDICTS = Object.freeze(['pending_data', 'adopt', 'iterate', 'drop']);

const SEED_EXPERIMENTS = Object.freeze([
  Object.freeze({
    id: 'EXP-001',
    title: 'Active-Demand Marketplace Proof-Before-Pay Gigs (Fiverr/Upwork #1–#5)',
    channel: 'marketplace_fiverr_upwork',
    radarSource: 'docs/agents/WORK_PLAN.md#WP-070 + docs/agents/MARKETPLACE_LAUNCH_PACKS_2026-12-29.md (demand pass 2026-12-26)',
    adjacentSubstitute: 'Fiverr/Upwork manual GEO/AEO implementation gigs ($150–$500, 3–10 days) and agency retainers ($35–$55/hr)',
    hypothesis: 'Listing fixed-price automated audit/fix/CLI kits ($19–$499) with public proof-before-pay samples and zero-password delivery inside active-demand marketplaces will outperform cold email (0/141 replies, 4 bounces) on qualified replies and first paid order within 14 days.',
    costCapUsd: 0,
    freeChannelsOnly: true,
    windowDays: 14,
    windowStart: '2026-12-30T00:00:00Z',
    windowEnd: '2027-01-13T23:59:59Z',
    primaryMetric: 'paid_orders_or_qualified_replies',
    minSampleSize: 1,
    adoptThreshold: Object.freeze({ minPaidOrders: 1, minReplies: 2 }),
    dropThreshold: Object.freeze({ maxReplies: 0, maxPaidOrders: 0, minTouchpointsForDrop: 10 }),
    actionPattern: 'marketplace_gig_proof_before_pay',
    status: 'proposed',
    finchApproved: false,
    priorityMultiplier: 1.25,
    ownerProposer: 'antigravity',
    approver: 'finch',
  }),
  Object.freeze({
    id: 'EXP-002',
    title: 'Free-Tool Entry Funnel (Scanners -> Proof-Before-Pay Fix Kit)',
    channel: 'organic_scan',
    radarSource: 'docs/agents/WORK_PLAN.md#WP-095 (radar 2026-12-28: AISEOgic, Blazly, spyc.ai, MIK Group)',
    adjacentSubstitute: 'Free no-signup AI/SEO audit checkers feeding $29/mo SaaS or CHF 1,250–2,750/mo agency retainers',
    hypothesis: 'Because standalone AI audits are commoditized free by 4+ new entrants, routing free scanner users (/ai-skill-safety, /scam-shield, /accessibility-audit, /security-audit) directly to SHA-256 deliverable manifests and fixed-price fix kits ($79–$99 / $499 bundle) will generate inbound scans and at least 1 paid order without cold outbound.',
    costCapUsd: 0,
    freeChannelsOnly: true,
    windowDays: 21,
    windowStart: '2026-12-30T00:00:00Z',
    windowEnd: '2027-01-20T23:59:59Z',
    primaryMetric: 'inbound_scans_and_paid_orders',
    minSampleSize: 20,
    adoptThreshold: Object.freeze({ minPaidOrders: 1, minScans: 50 }),
    dropThreshold: Object.freeze({ maxPaidOrders: 0, minScansForDrop: 100 }),
    actionPattern: 'free_scanner_to_manifest_cta',
    status: 'proposed',
    finchApproved: false,
    priorityMultiplier: 1.15,
    ownerProposer: 'antigravity',
    approver: 'finch',
  }),
  Object.freeze({
    id: 'EXP-003',
    title: 'Verified MCP Reliability Proof & Directory Inbound (Stepthrough + Registry)',
    channel: 'directory',
    radarSource: 'docs/agents/WORK_PLAN.md#WP-097 (radar 2026-12-28: 105,594 MCP servers, 89.7% uptime, AgentSEO listed)',
    adjacentSubstitute: 'Single-server MCP tools differentiating on uptime/reliability instead of raw tool count',
    hypothesis: 'Submitting ZeusAI (28 annotated tools, 85 SKUs, live /api/mcp/health-proof) to free MCP directories (Stepthrough, Glama, Registry-synced indexes) will generate verifiable agent-originated scans/events (WP-099) at $0 cost and 0% spam/bounce risk.',
    costCapUsd: 0,
    freeChannelsOnly: true,
    windowDays: 28,
    windowStart: '2026-12-30T00:00:00Z',
    windowEnd: '2027-01-27T23:59:59Z',
    primaryMetric: 'agent_events_and_scans',
    minSampleSize: 5,
    adoptThreshold: Object.freeze({ minPaidOrders: 1, minInboundEvents: 15 }),
    dropThreshold: Object.freeze({ maxPaidOrders: 0, minInboundEventsForDrop: 0, requireWindowClosed: true }),
    actionPattern: 'mcp_reliability_directory_listing',
    status: 'proposed',
    finchApproved: false,
    priorityMultiplier: 1.2,
    ownerProposer: 'antigravity',
    approver: 'finch',
  }),
]);

function defaultDataDir() {
  return process.env.DISTRIBUTION_EXPERIMENTS_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'distribution-experiments') : null)
    || path.join(path.resolve(__dirname, '..', '..'), 'data', 'distribution-experiments');
}

function experimentsFilePath(dataDir) {
  return path.join(dataDir || defaultDataDir(), 'experiments.json');
}

function validateExperiment(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('experiment_object_required');
  const id = String(raw.id || '').trim();
  if (!/^EXP-\d{3,}$/.test(id)) throw new Error('invalid_experiment_id:' + id);
  const channel = String(raw.channel || '').trim().toLowerCase();
  if (!CHANNELS.includes(channel)) throw new Error('invalid_channel:' + channel);
  const title = String(raw.title || '').trim();
  if (!title) throw new Error('experiment_title_required');
  const hypothesis = String(raw.hypothesis || '').trim();
  if (hypothesis.length < 20) throw new Error('experiment_hypothesis_too_short');
  const radarSource = String(raw.radarSource || '').trim();
  if (!radarSource) throw new Error('experiment_radar_source_required');
  const costCapUsd = Number(raw.costCapUsd);
  if (!Number.isFinite(costCapUsd) || costCapUsd !== 0) {
    throw new Error('free_channels_only_cost_cap_must_be_zero');
  }
  if (raw.freeChannelsOnly === false) {
    throw new Error('paid_channels_blocked_by_wp103_cost_cap');
  }
  const windowDays = Math.floor(Number(raw.windowDays));
  if (!Number.isFinite(windowDays) || windowDays < 1 || windowDays > 90) {
    throw new Error('invalid_window_days:' + raw.windowDays);
  }
  const startMs = Date.parse(raw.windowStart);
  const endMs = Date.parse(raw.windowEnd);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    throw new Error('invalid_measurement_window');
  }
  const minSampleSize = Math.max(1, Math.floor(Number(raw.minSampleSize) || 1));
  const mult = Number(raw.priorityMultiplier);
  const priorityMultiplier = Number.isFinite(mult) && mult >= 0.5 && mult <= 2.0 ? mult : 1.0;

  return {
    id,
    title,
    channel,
    radarSource,
    adjacentSubstitute: String(raw.adjacentSubstitute || '').trim() || null,
    hypothesis,
    costCapUsd: 0,
    freeChannelsOnly: true,
    windowDays,
    windowStart: new Date(startMs).toISOString(),
    windowEnd: new Date(endMs).toISOString(),
    primaryMetric: String(raw.primaryMetric || 'paid_orders_or_replies').trim(),
    minSampleSize,
    adoptThreshold: raw.adoptThreshold && typeof raw.adoptThreshold === 'object' ? { ...raw.adoptThreshold } : { minPaidOrders: 1 },
    dropThreshold: raw.dropThreshold && typeof raw.dropThreshold === 'object' ? { ...raw.dropThreshold } : {},
    actionPattern: String(raw.actionPattern || id.toLowerCase()).trim(),
    campaignId: raw.campaignId ? String(raw.campaignId).trim() : null,
    status: String(raw.status || 'proposed').trim().toLowerCase(),
    finchApproved: raw.finchApproved === true,
    priorityMultiplier,
    ownerProposer: String(raw.ownerProposer || 'antigravity').trim(),
    approver: 'finch',
  };
}

function _experimentsFromText(text) {
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.experiments) ? parsed.experiments : []);
  return list.map((e) => validateExperiment(e));
}

function loadExperiments(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || experimentsFilePath(o.dataDir);
  // WP-105: stat-invalidated text cache — the experiments file is small and
  // static between registrations; the old code re-read and re-parsed it
  // synchronously on every DA-QUEUE cycle.
  const text = jsonlStore.readTextCached(fp);
  if (text === null) {
    return SEED_EXPERIMENTS.map((e) => validateExperiment(e));
  }
  return _experimentsFromText(text);
}

async function loadExperimentsAsync(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || experimentsFilePath(o.dataDir);
  const text = await jsonlStore.readTextCachedAsync(fp);
  if (text === null) {
    return SEED_EXPERIMENTS.map((e) => validateExperiment(e));
  }
  return _experimentsFromText(text);
}

function registerExperiment(raw, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || experimentsFilePath(o.dataDir);
  const exp = validateExperiment(raw);
  const current = loadExperiments({ filePath: fp });
  const existingIdx = current.findIndex((e) => e.id === exp.id);
  if (existingIdx >= 0) {
    throw new Error('experiment_id_already_exists:' + exp.id);
  }
  const next = [...current, exp];
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify({ protocol: PROTOCOL, updatedAt: new Date().toISOString(), experiments: next }, null, 2) + '\n', 'utf8');
  jsonlStore.invalidate(fp);
  return exp;
}

/**
 * Computes an experiment's verdict strictly from real MLL/1.0 events inside
 * its fixed measurement window. Prep-only rows (`wp102_queue_prep`) are ignored.
 */
function evaluateExperimentVerdict(rawExp, ledgerEvents, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const exp = validateExperiment(rawExp);
  const nowMs = o.now ? Date.parse(o.now) : Date.now();
  const startMs = Date.parse(exp.windowStart);
  const endMs = Date.parse(exp.windowEnd);
  const windowClosed = Number.isFinite(nowMs) && nowMs > endMs;

  const obs = {
    scans: 0,
    dossierViews: 0,
    agentEvents: 0,
    sends: 0,
    replies: 0,
    bounces: 0,
    optOuts: 0,
    orders: 0,
    paidOrders: 0,
    revenueUsd: 0,
  };

  for (const e of Array.isArray(ledgerEvents) ? ledgerEvents : []) {
    if (!e || e.channel !== exp.channel) continue;
    if (e.campaignId === 'wp102_queue_prep') continue;
    if (exp.campaignId && e.campaignId !== exp.campaignId) continue;
    const ms = Date.parse(e.at);
    if (!Number.isFinite(ms) || ms < startMs || ms > endMs) continue;
    const n = Number.isFinite(Number(e.count)) && Number(e.count) >= 1 ? Math.floor(Number(e.count)) : 1;
    switch (e.type) {
      case 'scan': obs.scans += n; break;
      case 'dossier_view': obs.dossierViews += n; break;
      case 'agent_event': obs.agentEvents += n; break;
      case 'outreach_send': obs.sends += n; break;
      case 'outreach_reply': obs.replies += n; break;
      case 'outreach_bounce': obs.bounces += n; break;
      case 'outreach_opt_out': obs.optOuts += n; break;
      case 'order': obs.orders += n; break;
      case 'order_paid':
        obs.paidOrders += n;
        obs.revenueUsd = Math.round((obs.revenueUsd + (Number(e.amountUsd) || 0)) * 100) / 100;
        break;
      default: break;
    }
  }

  const touchpoints = obs.scans + obs.dossierViews + obs.agentEvents + obs.sends;
  const inboundEvents = obs.scans + obs.dossierViews + obs.agentEvents;
  const bounceRate = obs.sends > 0 ? obs.bounces / obs.sends : null;
  const optOutRate = obs.sends > 0 ? obs.optOuts / obs.sends : null;

  const at = exp.adoptThreshold || {};
  const dt = exp.dropThreshold || {};

  let verdict = 'pending_data';
  let rationale = 'Insufficient observed MLL/1.0 events inside the measurement window yet (zero fabricated metrics).';

  if (obs.sends >= 5 && bounceRate != null && bounceRate >= 0.1) {
    verdict = 'drop';
    rationale = `Bounce rate ${(bounceRate * 100).toFixed(1)}% (${obs.bounces}/${obs.sends}) breached 10% safety limit.`;
  } else if (obs.sends >= 5 && optOutRate != null && optOutRate >= 0.05) {
    verdict = 'drop';
    rationale = `Opt-out rate ${(optOutRate * 100).toFixed(1)}% (${obs.optOuts}/${obs.sends}) breached 5% trust limit.`;
  } else if (at.minPaidOrders != null && obs.paidOrders >= at.minPaidOrders) {
    verdict = 'adopt';
    rationale = `Observed ${obs.paidOrders} paid order(s) ($${obs.revenueUsd.toFixed(2)}) inside window.`;
  } else if (touchpoints < exp.minSampleSize && !windowClosed) {
    verdict = 'pending_data';
    rationale = `Observed ${touchpoints}/${exp.minSampleSize} minimum events inside open window (${exp.windowStart.slice(0, 10)}..${exp.windowEnd.slice(0, 10)}).`;
  } else if (
    // Check explicit drop thresholds before secondary non-revenue volume thresholds
    // so e.g. 100 scans with 0 paid orders drops rather than falsely adopting.
    (dt.minTouchpointsForDrop != null && touchpoints >= dt.minTouchpointsForDrop && obs.paidOrders <= (dt.maxPaidOrders ?? 0) && obs.replies <= (dt.maxReplies ?? 0))
    || (dt.minScansForDrop != null && obs.scans >= dt.minScansForDrop && obs.paidOrders <= (dt.maxPaidOrders ?? 0))
    || (dt.requireWindowClosed && windowClosed && obs.paidOrders <= (dt.maxPaidOrders ?? 0) && inboundEvents <= (dt.minInboundEventsForDrop ?? 0))
    || (windowClosed && obs.paidOrders === 0 && obs.replies === 0 && touchpoints === 0)
  ) {
    verdict = 'drop';
    rationale = `Window/sample threshold reached with 0 qualifying conversions (touchpoints=${touchpoints}, paidOrders=${obs.paidOrders}, replies=${obs.replies}). Do not retry blindly.`;
  } else if (at.minReplies != null && obs.replies >= at.minReplies) {
    verdict = 'adopt';
    rationale = `Observed ${obs.replies} qualified reply/replies (>= ${at.minReplies}) inside window.`;
  } else if (at.minScans != null && obs.scans >= at.minScans) {
    verdict = 'adopt';
    rationale = `Observed ${obs.scans} inbound scan(s) (>= ${at.minScans}) inside window.`;
  } else if (at.minInboundEvents != null && inboundEvents >= at.minInboundEvents) {
    verdict = 'adopt';
    rationale = `Observed ${inboundEvents} inbound event(s) (>= ${at.minInboundEvents}) inside window.`;
  } else {
    verdict = 'iterate';
    rationale = `Sample observed (touchpoints=${touchpoints}, scans=${obs.scans}, replies=${obs.replies}, paidOrders=${obs.paidOrders}) below adopt threshold — tighten message/CTA before closing window.`;
  }

  return {
    protocol: PROTOCOL,
    experimentId: exp.id,
    title: exp.title,
    channel: exp.channel,
    actionPattern: exp.actionPattern,
    costCapUsd: exp.costCapUsd,
    freeChannelsOnly: exp.freeChannelsOnly,
    window: { start: exp.windowStart, end: exp.windowEnd, days: exp.windowDays, closed: windowClosed },
    finchApproved: exp.finchApproved,
    effectiveAdoption: verdict === 'adopt' && exp.finchApproved,
    verdict,
    observed: {
      ...obs,
      touchpoints,
      inboundEvents,
      bounceRate: bounceRate != null ? Math.round(bounceRate * 10000) / 10000 : null,
      optOutRate: optOutRate != null ? Math.round(optOutRate * 10000) / 10000 : null,
    },
    rationale,
    priorityMultiplier: exp.priorityMultiplier,
    honesty: {
      zeroFabricatedMetrics: true,
      requiresFinchApprovalToAdopt: true,
      worldFirstClaimed: false,
    },
  };
}

function evaluateAllExperiments(ledgerEvents, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const experiments = Array.isArray(o.experiments) ? o.experiments : loadExperiments(o);
  return experiments.map((exp) => evaluateExperimentVerdict(exp, ledgerEvents, o));
}

/**
 * Produces queue priority multipliers (only for Finch-approved adopted
 * experiments) and blocked action patterns (for dropped experiments so they
 * are never retried blindly).
 */
function buildExperimentModifiers(ledgerEvents, opts) {
  const evaluations = evaluateAllExperiments(ledgerEvents, opts);
  const channelMultipliers = {};
  const blockedPatterns = [];
  const adoptedIds = [];
  const droppedIds = [];

  for (const ev of evaluations) {
    if (ev.verdict === 'drop') {
      droppedIds.push(ev.experimentId);
      if (ev.actionPattern && !blockedPatterns.includes(ev.actionPattern)) {
        blockedPatterns.push(ev.actionPattern);
      }
    } else if (ev.effectiveAdoption) {
      adoptedIds.push(ev.experimentId);
      const prev = channelMultipliers[ev.channel] || 1.0;
      channelMultipliers[ev.channel] = Math.round(Math.max(prev, ev.priorityMultiplier) * 1000) / 1000;
    }
  }

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-103',
    channelMultipliers,
    blockedPatterns,
    adoptedIds,
    droppedIds,
    evaluations,
  };
}

function formatExperimentsMarkdown(evaluations, generatedAt) {
  const list = Array.isArray(evaluations) ? evaluations : [];
  const ts = generatedAt || new Date().toISOString();
  const lines = [
    `# DISTRIBUTION_EXPERIMENTS_WP103 — Self-Innovation Loop Register (${PROTOCOL})`,
    '',
    `- **Generated at:** \`${ts}\``,
    '- **Policy:** Free channels only (`costCapUsd = $0.00`). Verdicts computed strictly from `MLL/1.0` (`WP-098`) ledger data — zero fabricated metrics. **Antigravity proposes; Finch approves adoption.**',
    '',
    '| ID | Channel | Cost Cap | Window | Finch Approved | Verdict | Observed (`touch / scan / reply / paid`) | Hypothesis Summary |',
    '|---|---|---:|---|---|---|---|---|',
  ];
  for (const ev of list) {
    const o = ev.observed;
    lines.push(
      `| \`${ev.experimentId}\` | \`${ev.channel}\` | $${ev.costCapUsd.toFixed(2)} | \`${ev.window.start.slice(0, 10)}\` → \`${ev.window.end.slice(0, 10)}\` | \`${ev.finchApproved}\` | \`${ev.verdict}\` | \`${o.touchpoints} / ${o.scans} / ${o.replies} / ${o.paidOrders}\` | ${ev.title} |`
    );
  }
  lines.push('');
  for (const ev of list) {
    lines.push(`### ${ev.experimentId} — ${ev.title}`);
    lines.push(`- **Channel:** \`${ev.channel}\` · **Pattern:** \`${ev.actionPattern}\` · **Verdict:** \`${ev.verdict}\` · **Finch approved:** \`${ev.finchApproved}\``);
    lines.push(`- **Rationale:** ${ev.rationale}`);
    lines.push('');
  }
  return lines.join('\n') + '\n';
}

module.exports = {
  PROTOCOL,
  VERDICTS,
  SEED_EXPERIMENTS,
  experimentsFilePath,
  validateExperiment,
  loadExperiments,
  loadExperimentsAsync,
  registerExperiment,
  evaluateExperimentVerdict,
  evaluateAllExperiments,
  buildExperimentModifiers,
  formatExperimentsMarkdown,
};
