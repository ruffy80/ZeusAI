'use strict';

/**
 * WP-098 — Marketing Learning Ledger (MLL/1.0).
 *
 * Unifies per-channel attribution events across:
 *   - organic / free scans
 *   - public dossier views (/audit/<domain>)
 *   - agent-channel events (MCP, A2A, ARP — ingests WP-099 JSONL idempotently)
 *   - outreach sends / replies / bounces / opt-outs
 *   - orders & confirmed paid orders
 *
 * Zero side effects on require(). Zero fabricated metrics. Append-only JSONL
 * under MARKETING_LEDGER_DATA_DIR -> ZEUS_STATE_DIR/marketing-ledger ->
 * UNICORN_FINAL/data/marketing-ledger/events.jsonl.
 *
 * Never auto-sends messages, never alters pricing or payout destinations, and
 * always reports exact denominators and real zeros honestly.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const jsonlStore = require('./jsonl-store');

const PROTOCOL = 'MLL/1.0';

const CHANNELS = Object.freeze([
  'mcp',
  'a2a',
  'arp',
  'organic_scan',
  'dossier_view',
  'outreach_email',
  'marketplace_fiverr_upwork',
  'directory',
  'social_meta',
  'direct',
]);

const EVENT_TYPES = Object.freeze([
  'scan',
  'dossier_view',
  'agent_event',
  'outreach_send',
  'outreach_reply',
  'outreach_bounce',
  'outreach_opt_out',
  'order',
  'order_paid',
]);

function defaultDataDir() {
  return process.env.MARKETING_LEDGER_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'marketing-ledger') : null)
    || path.join(path.resolve(__dirname, '..', '..'), 'data', 'marketing-ledger');
}

function ledgerFilePath(dataDir) {
  return path.join(dataDir || defaultDataDir(), 'events.jsonl');
}

function defaultMcpAttributionPath() {
  const dir = process.env.MESH_ATTRIBUTION_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'mcp-attribution') : null)
    || path.join(path.resolve(__dirname, '..', '..'), 'data', 'mcp-attribution');
  return path.join(dir, 'attribution-events.jsonl');
}

function cleanStr(v, maxLen) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen || 160);
  return s || null;
}

function round4(n) {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : null;
}

function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('event_object_required');
  const channel = String(raw.channel || '').trim().toLowerCase();
  if (!CHANNELS.includes(channel)) {
    throw new Error('invalid_channel:' + channel);
  }
  const type = String(raw.type || '').trim().toLowerCase();
  if (!EVENT_TYPES.includes(type)) {
    throw new Error('invalid_event_type:' + type);
  }
  const at = typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at))
    ? new Date(raw.at).toISOString()
    : new Date().toISOString();
  const amountUsd = raw.amountUsd != null && Number.isFinite(Number(raw.amountUsd)) && Number(raw.amountUsd) >= 0
    ? Math.round(Number(raw.amountUsd) * 100) / 100
    : 0;
  const basis = raw.basis === 'documented_aggregate_wp088' ? 'documented_aggregate_wp088' : 'observed_event';
  const count = raw.count != null && Number.isFinite(Number(raw.count)) && Number(raw.count) >= 1
    ? Math.floor(Number(raw.count))
    : 1;

  const event = {
    protocol: PROTOCOL,
    at,
    channel,
    type,
    count,
    basis,
    amountUsd: type === 'order_paid' || type === 'order' ? amountUsd : 0,
    domain: cleanStr(raw.domain, 120),
    serviceId: cleanStr(raw.serviceId, 100),
    campaignId: cleanStr(raw.campaignId, 100),
    vertical: cleanStr(raw.vertical, 60),
    gapType: cleanStr(raw.gapType, 60),
    subjectPattern: cleanStr(raw.subjectPattern, 80),
    sourceRef: cleanStr(raw.sourceRef, 160),
  };

  if (raw.dedupKey) {
    event.dedupKey = cleanStr(raw.dedupKey, 128);
  } else {
    const seed = JSON.stringify({
      at: event.at,
      channel: event.channel,
      type: event.type,
      domain: event.domain,
      serviceId: event.serviceId,
      campaignId: event.campaignId,
      sourceRef: event.sourceRef,
      amountUsd: event.amountUsd,
    });
    event.id = 'mll_' + crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
  }
  if (!event.id) {
    event.id = 'mll_' + crypto.createHash('sha256').update(event.dedupKey).digest('hex').slice(0, 16);
  }
  return event;
}

function _parseEventLine(line) {
  const t = line.trim();
  if (!t) return undefined;
  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj === 'object' && obj.channel && obj.type) return obj;
  } catch (_) {
    // Skip corrupted lines without crashing analytics reads.
  }
  return undefined;
}

function readEvents(filePath) {
  const fp = filePath || ledgerFilePath();
  // WP-105: incremental offset-cached read (jsonl-store) — only bytes
  // appended since the previous call are read and parsed; the previous
  // whole-file sync scan on every call blocked the event loop as the
  // ledger grew. Row set and order are identical to the old full read.
  return jsonlStore.readParsedCached(fp, 'mll-events', _parseEventLine);
}

async function readEventsAsync(filePath) {
  const fp = filePath || ledgerFilePath();
  return jsonlStore.readParsedCachedAsync(fp, 'mll-events', _parseEventLine);
}

function recordEvent(raw, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || ledgerFilePath(o.dataDir);
  const event = normalizeEvent(raw);
  if (o.deduplicate && event.dedupKey) {
    const existing = readEvents(fp);
    if (existing.some((e) => e.dedupKey === event.dedupKey)) {
      return { recorded: false, duplicate: true, event };
    }
  }
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.appendFileSync(fp, JSON.stringify(event) + '\n', 'utf8');
  return { recorded: true, duplicate: false, event };
}

/**
 * Idempotently ingests WP-099 MCP attribution JSONL events into MLL/1.0.
 * Never invents events; returns exact counts of ingested vs skipped rows.
 */
function _parseAttributionLine(line) {
  const t = line.trim();
  if (!t) return undefined;
  let src;
  try {
    src = JSON.parse(t);
  } catch (_) {
    return { malformed: true };
  }
  if (!src || typeof src !== 'object') return { malformed: true };
  const dedupKey = 'mcp_attr:' + crypto.createHash('sha256').update(t).digest('hex').slice(0, 32);
  return { malformed: false, dedupKey, src };
}

function _planIngest(sourceRows, existingEvents) {
  const seen = new Set(existingEvents.map((e) => e.dedupKey).filter(Boolean));
  let readCount = 0;
  let ingested = 0;
  let duplicates = 0;
  let malformed = 0;
  const toAppend = [];

  for (const row of sourceRows) {
    readCount += 1;
    if (row.malformed) {
      malformed += 1;
      continue;
    }
    const src = row.src;
    const dedupKey = row.dedupKey;
    if (seen.has(dedupKey)) {
      duplicates += 1;
      continue;
    }
    const isScan = src.type === 'free_scan';
    const event = normalizeEvent({
      at: src.at,
      channel: 'mcp',
      type: isScan ? 'scan' : 'agent_event',
      domain: src.domain || null,
      sourceRef: cleanStr(
        [
          src.tool || src.type || 'mcp',
          src.client && src.client.name ? src.client.name : null,
          src.attributionBasis || null,
        ].filter(Boolean).join('|'),
        160
      ),
      dedupKey,
      basis: 'observed_event',
    });
    seen.add(dedupKey);
    toAppend.push(event);
    ingested += 1;
  }
  return { readCount, ingested, duplicates, malformed, toAppend };
}

function ingestMcpAttributionEvents(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sourcePath = o.sourcePath || defaultMcpAttributionPath();
  const targetPath = o.filePath || ledgerFilePath(o.dataDir);
  if (!fs.existsSync(sourcePath)) {
    return { ok: true, sourcePath, found: false, read: 0, ingested: 0, duplicates: 0, malformed: 0 };
  }

  // WP-105: both stores are read through the incremental offset cache —
  // only newly appended lines are parsed on repeat ingests, never a
  // whole-file sync scan. Counts keep their whole-history semantics
  // because the cache retains every previously parsed row.
  const existing = readEvents(targetPath);
  const sourceRows = jsonlStore.readParsedCached(sourcePath, 'mll-ingest-source', _parseAttributionLine);
  const plan = _planIngest(sourceRows, existing);

  if (plan.toAppend.length > 0) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.appendFileSync(targetPath, plan.toAppend.map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8');
  }
  return {
    ok: true,
    sourcePath,
    targetPath,
    found: true,
    read: plan.readCount,
    ingested: plan.ingested,
    duplicates: plan.duplicates,
    malformed: plan.malformed,
  };
}

async function ingestMcpAttributionEventsAsync(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sourcePath = o.sourcePath || defaultMcpAttributionPath();
  const targetPath = o.filePath || ledgerFilePath(o.dataDir);
  try {
    await fs.promises.stat(sourcePath);
  } catch (_) {
    return { ok: true, sourcePath, found: false, read: 0, ingested: 0, duplicates: 0, malformed: 0 };
  }

  const existing = await readEventsAsync(targetPath);
  const sourceRows = await jsonlStore.readParsedCachedAsync(sourcePath, 'mll-ingest-source', _parseAttributionLine);
  const plan = _planIngest(sourceRows, existing);

  if (plan.toAppend.length > 0) {
    await jsonlStore.appendLineQueued(targetPath, plan.toAppend.map((e) => JSON.stringify(e)).join('\n') + '\n');
  }
  return {
    ok: true,
    sourcePath,
    targetPath,
    found: true,
    read: plan.readCount,
    ingested: plan.ingested,
    duplicates: plan.duplicates,
    malformed: plan.malformed,
  };
}

function emptyBucket(channel) {
  return {
    channel,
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
    observedRows: 0,
    documentedAggregateRows: 0,
  };
}

function buildChannelSummary(events, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sinceMs = o.since ? Date.parse(o.since) : null;
  const untilMs = o.until ? Date.parse(o.until) : null;
  const byChannel = {};

  for (const ch of CHANNELS) byChannel[ch] = emptyBucket(ch);

  let included = 0;
  for (const e of Array.isArray(events) ? events : []) {
    if (!e || !CHANNELS.includes(e.channel) || !EVENT_TYPES.includes(e.type)) continue;
    const ms = Date.parse(e.at);
    if (sinceMs != null && Number.isFinite(sinceMs) && (!Number.isFinite(ms) || ms < sinceMs)) continue;
    if (untilMs != null && Number.isFinite(untilMs) && (!Number.isFinite(ms) || ms > untilMs)) continue;
    const b = byChannel[e.channel];
    const n = Number.isFinite(Number(e.count)) && Number(e.count) >= 1 ? Math.floor(Number(e.count)) : 1;
    included += 1;
    if (e.basis === 'documented_aggregate_wp088') b.documentedAggregateRows += 1;
    else b.observedRows += 1;

    switch (e.type) {
      case 'scan': b.scans += n; break;
      case 'dossier_view': b.dossierViews += n; break;
      case 'agent_event': b.agentEvents += n; break;
      case 'outreach_send': b.sends += n; break;
      case 'outreach_reply': b.replies += n; break;
      case 'outreach_bounce': b.bounces += n; break;
      case 'outreach_opt_out': b.optOuts += n; break;
      case 'order': b.orders += n; break;
      case 'order_paid':
        b.paidOrders += n;
        b.revenueUsd = Math.round((b.revenueUsd + (Number(e.amountUsd) || 0)) * 100) / 100;
        break;
      default: break;
    }
  }

  const rows = CHANNELS.map((ch) => {
    const b = byChannel[ch];
    const touchpoints = b.scans + b.dossierViews + b.agentEvents + b.sends;
    return {
      ...b,
      touchpoints,
      replyRate: b.sends > 0 ? round4(b.replies / b.sends) : null,
      bounceRate: b.sends > 0 ? round4(b.bounces / b.sends) : null,
      optOutRate: b.sends > 0 ? round4(b.optOuts / b.sends) : null,
      paidConversionRate: touchpoints > 0 ? round4(b.paidOrders / touchpoints) : null,
      revenuePerSendUsd: b.sends > 0 ? round4(b.revenueUsd / b.sends) : null,
    };
  });

  const totals = rows.reduce((acc, r) => {
    acc.scans += r.scans;
    acc.dossierViews += r.dossierViews;
    acc.agentEvents += r.agentEvents;
    acc.sends += r.sends;
    acc.replies += r.replies;
    acc.bounces += r.bounces;
    acc.optOuts += r.optOuts;
    acc.orders += r.orders;
    acc.paidOrders += r.paidOrders;
    acc.revenueUsd = Math.round((acc.revenueUsd + r.revenueUsd) * 100) / 100;
    return acc;
  }, {
    eventsIncluded: included,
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
  });

  return {
    protocol: PROTOCOL,
    window: { since: o.since || null, until: o.until || null },
    totals,
    channels: rows,
  };
}

/**
 * Computes a deterministic, evidence-bounded weekly reallocation report.
 * Channels with zero paid conversions and zero substantial replies never get
 * fabricated ROI scores; bounce-heavy cold channels (>=10%) are flagged
 * `pause_and_clean`.
 */
function buildWeeklyReallocationReport(events, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const generatedAt = o.generatedAt || new Date().toISOString();
  const summary = buildChannelSummary(events, o);
  const recommendations = summary.channels.map((c) => {
    let action = 'insufficient_data_keep_small_test';
    let rationale = 'No observed events yet; run a bounded test before allocating effort.';
    let priorityScore = 0.25;

    if (c.paidOrders > 0) {
      action = 'scale_verified_winner';
      priorityScore = Math.min(1.0, 0.7 + Math.min(0.3, c.paidOrders * 0.05));
      rationale = `${c.paidOrders} paid order(s), $${c.revenueUsd.toFixed(2)} collected.`;
    } else if (c.bounceRate != null && c.bounceRate >= 0.1) {
      action = 'pause_and_clean';
      priorityScore = 0.05;
      rationale = `Bounce rate ${(c.bounceRate * 100).toFixed(1)}% (${c.bounces}/${c.sends}) exceeds 10% domain-reputation threshold.`;
    } else if (c.sends >= 20 && c.replies === 0 && c.paidOrders === 0) {
      action = 'reduce_and_retarget';
      priorityScore = 0.12;
      rationale = `0 substantial replies and 0 paid orders across ${c.sends} sends — stop broad cold volume; narrow offer & segment.`;
    } else if (c.replies > 0 && c.paidOrders === 0) {
      action = 'optimize_conversion_closing';
      priorityScore = 0.6;
      rationale = `${c.replies} reply/replies on ${c.sends} sends, 0 paid orders yet — tighten 24h follow-up and cheapest-sufficient offer.`;
    } else if (c.channel === 'marketplace_fiverr_upwork' && c.touchpoints === 0) {
      action = 'prioritize_active_demand_test';
      priorityScore = 0.75;
      rationale = 'Active-demand marketplace channel not yet measured; highest-signal next test while cold email is at 0 orders.';
    } else if ((c.channel === 'mcp' || c.channel === 'directory') && (c.agentEvents > 0 || c.scans > 0)) {
      action = 'maintain_measured_inbound';
      priorityScore = 0.55;
      rationale = `${c.agentEvents} agent event(s) and ${c.scans} scan(s) observed with $0 outbound spam risk.`;
    } else if (c.scans > 0 || c.dossierViews > 0) {
      action = 'strengthen_proof_before_pay_cta';
      priorityScore = 0.5;
      rationale = `${c.scans} scan(s) and ${c.dossierViews} dossier view(s) with 0 paid orders — improve paid fix-delivery CTA.`;
    }

    return {
      channel: c.channel,
      action,
      priorityScore: round4(priorityScore),
      rationale,
      metrics: {
        scans: c.scans,
        dossierViews: c.dossierViews,
        agentEvents: c.agentEvents,
        sends: c.sends,
        replies: c.replies,
        bounces: c.bounces,
        optOuts: c.optOuts,
        paidOrders: c.paidOrders,
        revenueUsd: c.revenueUsd,
        replyRate: c.replyRate,
        bounceRate: c.bounceRate,
      },
    };
  }).sort((a, b) => b.priorityScore - a.priorityScore || a.channel.localeCompare(b.channel));

  const serviceChannelMatrix = buildServiceChannelMatrix(events, o);
  const serviceChannelPlanMatrix = buildServiceChannelPlanMatrix(events, o);
  const rankedServicePlans = buildRankedServicePlans(events, { ...o, planMatrix: serviceChannelPlanMatrix });

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-098',
    generatedAt,
    window: summary.window,
    totals: summary.totals,
    recommendations,
    serviceChannelMatrix,
    serviceChannelPlanMatrix,
    rankedServicePlans,
    honesty: {
      worldFirstClaimed: false,
      autoSends: false,
      zeroFabricatedMetrics: true,
      note: 'Zeros mean zero observed revenue/replies/orders — never inferred potential. Documented WP-088 aggregates are explicitly separated from raw observed events.',
    },
  };
}

function formatReportMarkdown(report) {
  const r = report || buildWeeklyReallocationReport([]);
  const lines = [
    `# Weekly Marketing Reallocation Report (${r.protocol} · ${r.workPlanItem})`,
    '',
    `- **Generated at:** \`${r.generatedAt}\``,
    `- **Totals:** scans=\`${r.totals.scans}\` · dossierViews=\`${r.totals.dossierViews}\` · agentEvents=\`${r.totals.agentEvents}\` · sends=\`${r.totals.sends}\` · replies=\`${r.totals.replies}\` · bounces=\`${r.totals.bounces}\` · optOuts=\`${r.totals.optOuts}\` · paidOrders=\`${r.totals.paidOrders}\` · revenue=\`$${r.totals.revenueUsd.toFixed(2)}\``,
    '',
    '| Channel | Action | Priority | Scans | Sends | Replies | Bounces | Paid Orders | Revenue | Rationale |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
  ];
  for (const row of r.recommendations) {
    const m = row.metrics;
    lines.push(
      `| \`${row.channel}\` | \`${row.action}\` | ${row.priorityScore.toFixed(2)} | ${m.scans} | ${m.sends} | ${m.replies} | ${m.bounces} | ${m.paidOrders} | $${m.revenueUsd.toFixed(2)} | ${row.rationale} |`
    );
  }
  if (r.serviceChannelMatrix && Array.isArray(r.serviceChannelMatrix.rows) && r.serviceChannelMatrix.rows.length > 0) {
    lines.push(
      '',
      '## Service × Channel Matrix (WP-162)',
      '',
      '| Service | Channel | Action | Priority | Sends | Replies | Bounces | Paid Orders | Revenue |',
      '|---|---|---|---:|---:|---:|---:|---:|---:|'
    );
    for (const mr of r.serviceChannelMatrix.rows) {
      lines.push(
        `| \`${mr.serviceId}\` | \`${mr.channel}\` | \`${mr.action}\` | ${mr.priorityScore.toFixed(2)} | ${mr.sends} | ${mr.replies} | ${mr.bounces} | ${mr.paidOrders} | $${mr.revenueUsd.toFixed(2)} |`
      );
    }
  }
  if (r.serviceChannelPlanMatrix && Array.isArray(r.serviceChannelPlanMatrix.cells)) {
    const fmtNum = (v) => (v == null ? 'no data' : String(v));
    const fmtMoney = (v) => (v == null ? 'no data' : `$${Number(v).toFixed(2)}`);
    const fmtRate = (v) => (v == null ? 'no data' : Number(v).toFixed(4));
    lines.push(
      '',
      '### Atlas plan matrix — every service × its planned channels (WP-162)',
      '',
      'Cells with no store rows render `no data` — never a measured-looking zero.',
      '',
      '| Service | Channel | Attempts | Views | Replies | Interviews | Hires | Orders | Paid orders | Revenue | Response rate | Kill threshold |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|'
    );
    for (const c of r.serviceChannelPlanMatrix.cells) {
      const kill = c.killThresholdCrossed
        ? 'CROSSED'
        : (c.killThreshold ? `≥${c.killThreshold.attempts}` : '—');
      lines.push(
        `| \`${c.serviceId}\` | \`${c.channel}\` | ${fmtNum(c.attempts)} | ${fmtNum(c.views)} | ${fmtNum(c.replies)} | ${fmtNum(c.interviews)} | ${fmtNum(c.hires)} | ${fmtNum(c.orders)} | ${fmtNum(c.paidOrders)} | ${fmtMoney(c.revenueUsd)} | ${fmtRate(c.responseRate)} | ${kill} |`
      );
    }
    if (Array.isArray(r.serviceChannelPlanMatrix.settlementCells) && r.serviceChannelPlanMatrix.settlementCells.length > 0) {
      lines.push(
        '',
        '### Platform settlements — observed, not planned (WP-162)',
        '',
        '| Service | Platform | Orders | Settled | Delivered | Revoked | Amount |',
        '|---|---|---:|---:|---:|---:|---:|'
      );
      for (const s of r.serviceChannelPlanMatrix.settlementCells) {
        lines.push(
          `| \`${s.serviceId}\` | \`${s.channel}\` | ${s.orders} | ${s.settled} | ${s.delivered} | ${s.revoked} | ${fmtMoney(s.amountUsd)} |`
        );
      }
    }
    if (r.rankedServicePlans && Array.isArray(r.rankedServicePlans.plans)) {
      lines.push(
        '',
        '### Ranked plan — top channel per service (WP-162)',
        '',
        '| Service | Top channel | Evidence tier | Killed channels |',
        '|---|---|---:|---|'
      );
      for (const p of r.rankedServicePlans.plans) {
        const killed = p.rankedChannels.filter((c) => c.killThresholdCrossed).length;
        lines.push(
          `| \`${p.serviceId}\` | \`${p.topChannel || '—'}\` | ${p.rankedChannels.length > 0 ? p.rankedChannels[0].evidenceTier : 0} | ${killed} |`
        );
      }
    }
  }
  lines.push('', `> ${r.honesty.note}`);
  return lines.join('\n') + '\n';
}

function _loadServiceAtlas() {
  try {
    return require('../../src/commerce/service-client-atlas');
  } catch (_) {
    return null;
  }
}

function _scoreBucketAction(b, channel) {
  let action = 'insufficient_data_keep_small_test';
  let rationale = 'No observed events yet; run a bounded test before allocating effort.';
  let priorityScore = 0.25;

  if (b.paidOrders > 0) {
    action = 'scale_verified_winner';
    priorityScore = Math.min(1.0, 0.7 + Math.min(0.3, b.paidOrders * 0.05));
    rationale = `${b.paidOrders} paid order(s), $${b.revenueUsd.toFixed(2)} collected.`;
  } else if (b.bounceRate != null && b.bounceRate >= 0.1) {
    action = 'pause_and_clean';
    priorityScore = 0.05;
    rationale = `Bounce rate ${(b.bounceRate * 100).toFixed(1)}% (${b.bounces}/${b.sends}) exceeds 10% domain-reputation threshold.`;
  } else if (b.sends >= 20 && b.replies === 0 && b.paidOrders === 0) {
    action = 'reduce_and_retarget';
    priorityScore = 0.12;
    rationale = `0 substantial replies and 0 paid orders across ${b.sends} sends — stop broad cold volume; narrow offer & segment.`;
  } else if (b.replies > 0 && b.paidOrders === 0) {
    action = 'optimize_conversion_closing';
    priorityScore = 0.6;
    rationale = `${b.replies} reply/replies on ${b.sends} sends, 0 paid orders yet — tighten 24h follow-up and cheapest-sufficient offer.`;
  } else if (channel === 'marketplace_fiverr_upwork' && b.touchpoints === 0) {
    action = 'prioritize_active_demand_test';
    priorityScore = 0.75;
    rationale = 'Active-demand marketplace channel not yet measured; highest-signal next test while cold email is at 0 orders.';
  } else if ((channel === 'mcp' || channel === 'directory') && (b.agentEvents > 0 || b.scans > 0)) {
    action = 'maintain_measured_inbound';
    priorityScore = 0.55;
    rationale = `${b.agentEvents} agent event(s) and ${b.scans} scan(s) observed with $0 outbound spam risk.`;
  } else if (b.scans > 0 || b.dossierViews > 0) {
    action = 'strengthen_proof_before_pay_cta';
    priorityScore = 0.5;
    rationale = `${b.scans} scan(s) and ${b.dossierViews} dossier view(s) with 0 paid orders — improve paid fix-delivery CTA.`;
  }
  return { action, priorityScore: round4(priorityScore), rationale };
}

/**
 * WP-162 (Atlas F-2): per-(serviceId × channel) matrix with kill thresholds
 * applied strictly per service so one service's dead channel never poisons
 * another service's plan.
 */
function buildServiceChannelMatrix(events, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sinceMs = o.since ? Date.parse(o.since) : null;
  const untilMs = o.until ? Date.parse(o.until) : null;
  const buckets = new Map();

  for (const e of Array.isArray(events) ? events : []) {
    if (!e || !CHANNELS.includes(e.channel) || !EVENT_TYPES.includes(e.type)) continue;
    const serviceId = cleanStr(e.serviceId, 100);
    if (!serviceId) continue;
    const ms = Date.parse(e.at);
    if (sinceMs != null && Number.isFinite(sinceMs) && (!Number.isFinite(ms) || ms < sinceMs)) continue;
    if (untilMs != null && Number.isFinite(untilMs) && (!Number.isFinite(ms) || ms > untilMs)) continue;

    const key = `${serviceId}\0${e.channel}`;
    if (!buckets.has(key)) {
      buckets.set(key, { serviceId, ...emptyBucket(e.channel) });
    }
    const b = buckets.get(key);
    const n = Number.isFinite(Number(e.count)) && Number(e.count) >= 1 ? Math.floor(Number(e.count)) : 1;
    if (e.basis === 'documented_aggregate_wp088') b.documentedAggregateRows += 1;
    else b.observedRows += 1;

    switch (e.type) {
      case 'scan': b.scans += n; break;
      case 'dossier_view': b.dossierViews += n; break;
      case 'agent_event': b.agentEvents += n; break;
      case 'outreach_send': b.sends += n; break;
      case 'outreach_reply': b.replies += n; break;
      case 'outreach_bounce': b.bounces += n; break;
      case 'outreach_opt_out': b.optOuts += n; break;
      case 'order': b.orders += n; break;
      case 'order_paid':
        b.paidOrders += n;
        b.revenueUsd = Math.round((b.revenueUsd + (Number(e.amountUsd) || 0)) * 100) / 100;
        break;
      default: break;
    }
  }

  const rows = [...buckets.values()].map((b) => {
    const touchpoints = b.scans + b.dossierViews + b.agentEvents + b.sends;
    const enriched = {
      ...b,
      touchpoints,
      replyRate: b.sends > 0 ? round4(b.replies / b.sends) : null,
      bounceRate: b.sends > 0 ? round4(b.bounces / b.sends) : null,
      optOutRate: b.sends > 0 ? round4(b.optOuts / b.sends) : null,
      paidConversionRate: touchpoints > 0 ? round4(b.paidOrders / touchpoints) : null,
      revenuePerSendUsd: b.sends > 0 ? round4(b.revenueUsd / b.sends) : null,
    };
    const rec = _scoreBucketAction(enriched, b.channel);
    return {
      serviceId: b.serviceId,
      channel: b.channel,
      action: rec.action,
      priorityScore: rec.priorityScore,
      rationale: rec.rationale,
      touchpoints,
      scans: b.scans,
      dossierViews: b.dossierViews,
      agentEvents: b.agentEvents,
      sends: b.sends,
      replies: b.replies,
      bounces: b.bounces,
      optOuts: b.optOuts,
      orders: b.orders,
      paidOrders: b.paidOrders,
      revenueUsd: b.revenueUsd,
      replyRate: enriched.replyRate,
      bounceRate: enriched.bounceRate,
      optOutRate: enriched.optOutRate,
      paidConversionRate: enriched.paidConversionRate,
    };
  }).sort((a, b) => a.serviceId.localeCompare(b.serviceId) || (b.priorityScore - a.priorityScore) || a.channel.localeCompare(b.channel));

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-162',
    serviceCountWithEvents: new Set(rows.map((r) => r.serviceId)).size,
    rows,
  };
}

/**
 * Council kill thresholds for ONE service x channel cell (WP-104-111
 * plan; thresholds frozen in the WP-103 experiment register and in
 * this report's own channel rules — no new numbers are invented
 * here). A cell is flagged only when its attempts reach the channel
 * threshold with ZERO qualified responses and ZERO orders/hires.
 * Flag only: budget reallocation stays with the WP-100 weights
 * mechanism; this module never moves budgets.
 */
const SERVICE_CHANNEL_KILL_THRESHOLDS = Object.freeze({
  // Council experiment E1: kill at 0 responses after 20 proposals.
  marketplace_fiverr_upwork: Object.freeze({ attempts: 20, source: 'council E1 (WP-103 register): 0 responses after 20 proposals' }),
  // Council experiment E2: cold-email variants are judged at n=50
  // (below 0.5% replies at n=50 kills the variant).
  outreach_email: Object.freeze({ attempts: 50, source: 'council E2 (WP-103 register): kill at n=50 with <0.5% replies' }),
  // Lifecycle offers follow the council WP-103 first-step rule:
  // 0 orders after 20 offers.
  direct: Object.freeze({ attempts: 20, source: 'council WP-103 first-step rule: 0 orders after 20 offers' }),
});

function killThresholdFor(channel) {
  return SERVICE_CHANNEL_KILL_THRESHOLDS[channel] || null;
}

// Hunter marketplace tags (WP-161 outcome summary) that fold into the
// MLL marketplace channel; any other tag stays its own observed cell.
const HUNTER_MARKETPLACE_TAGS = Object.freeze({ upwork: 'marketplace_fiverr_upwork', fiverr: 'marketplace_fiverr_upwork' });

function _indexHunterSummary(outcomeSummary) {
  const byCell = new Map();
  const extraCells = [];
  const rows = outcomeSummary && Array.isArray(outcomeSummary.rows) ? outcomeSummary.rows : [];
  for (const r of rows) {
    if (!r || !r.serviceId || !r.channel) continue;
    const mapped = HUNTER_MARKETPLACE_TAGS[String(r.channel).toLowerCase()] || null;
    if (mapped) {
      byCell.set(`${r.serviceId}\0${mapped}`, r);
    } else {
      extraCells.push({
        serviceId: r.serviceId,
        channel: String(r.channel),
        planCell: false,
        source: 'upwork_hunter',
        submitted: r.submitted || 0,
        viewed: r.viewed || 0,
        replied: r.replied || 0,
        interviews: r.interviews || 0,
        hired: r.hired || 0,
        declined: r.declined || 0,
        expired: r.expired || 0,
      });
    }
  }
  return { byCell, extraCells };
}

function _signalOffersByService(records) {
  const byService = new Map();
  for (const rec of Array.isArray(records) ? records : []) {
    if (!rec || rec.state !== 'sent' || !Array.isArray(rec.offers)) continue;
    for (const offer of rec.offers) {
      const serviceId = offer && offer.serviceId ? cleanStr(offer.serviceId, 100) : null;
      if (!serviceId) continue;
      const cur = byService.get(serviceId) || { offersSent: 0, signalsSent: 0 };
      cur.offersSent += 1;
      cur.signalsSent += 1;
      byService.set(serviceId, cur);
    }
  }
  return byService;
}

function _settlementCells(orders) {
  const byKey = new Map();
  for (const o of Array.isArray(orders) ? orders : []) {
    if (!o || !o.sku || !o.platform) continue;
    const key = `${o.sku}\0${o.platform}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        serviceId: String(o.sku),
        channel: String(o.platform),
        planCell: false,
        source: 'platform_intake',
        orders: 0,
        settled: 0,
        delivered: 0,
        revoked: 0,
        amountUsd: 0,
      });
    }
    const cell = byKey.get(key);
    cell.orders += 1;
    if (o.state === 'settled') cell.settled += 1;
    else if (o.state === 'delivered') cell.delivered += 1;
    else if (o.state === 'revoked') cell.revoked += 1;
    if ((o.state === 'settled' || o.state === 'delivered') && Number.isFinite(Number(o.amount))) {
      cell.amountUsd = Math.round((cell.amountUsd + Number(o.amount)) * 100) / 100;
    }
  }
  return [...byKey.values()].sort((a, b) => a.serviceId.localeCompare(b.serviceId) || a.channel.localeCompare(b.channel));
}

/**
 * WP-162 (Atlas F-2): the FULL plan matrix — one cell per
 * (service x planned channel) from the SERVICE-CLIENT ATLAS, with the
 * measured funnel merged from every store that already carries
 * serviceId+channel: MLL events (orders/revenue/sends), the WP-161
 * hunter outcome summary (submitted/viewed/replied/interviews/hired
 * on the marketplace cell), CLIENT-SIGNAL offers (lifecycle cell) and
 * PLATFORM-INTAKE settlements (their own observed cells — platforms
 * are not atlas channels and are never forced into one). A cell with
 * no store rows is no-data: every metric is null, never a zero that
 * looks measured. ARP redemptions carry no serviceId, so referral
 * outcomes enter only as MLL arp-channel events keyed by serviceId.
 */
function buildServiceChannelPlanMatrix(events, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const atlas = o.atlas || _loadServiceAtlas();
  const observed = buildServiceChannelMatrix(events, o);
  const obsByCell = new Map(observed.rows.map((r) => [`${r.serviceId}\0${r.channel}`, r]));
  const hunter = _indexHunterSummary(o.outcomeSummary);
  const signals = _signalOffersByService(o.clientSignals);
  const settlementCells = _settlementCells(o.settlements);

  const cells = [];
  const atlasRows = atlas ? atlas.ATLAS_ROWS : [];
  for (const ar of atlasRows) {
    const byChannel = new Map();
    for (const code of ar.channels || []) {
      const entry = atlas.CHANNEL_CODES[code];
      if (!entry) continue;
      if (!byChannel.has(entry.mllChannel)) byChannel.set(entry.mllChannel, []);
      byChannel.get(entry.mllChannel).push(code);
    }
    for (const [channel, codes] of byChannel) {
      const key = `${ar.serviceId}\0${channel}`;
      const obs = obsByCell.get(key) || null;
      const hunt = hunter.byCell.get(key) || null;
      const sig = channel === 'direct' ? (signals.get(ar.serviceId) || null) : null;
      const hasData = Boolean(obs || hunt || sig);

      const attempts = channel === 'marketplace_fiverr_upwork'
        ? (hunt ? hunt.submitted : null)
        : channel === 'outreach_email'
          ? (obs ? obs.sends : null)
          : channel === 'direct'
            ? (sig ? sig.offersSent : null)
            : null;
      const views = hunt ? hunt.viewed : null;
      const interviews = hunt ? hunt.interviews : null;
      const hires = hunt ? hunt.hired : null;
      const replies = hunt ? hunt.replied : (obs ? obs.replies : null);
      const responses = channel === 'marketplace_fiverr_upwork'
        ? (hunt ? hunt.replied + hunt.interviews : (obs ? obs.replies : null))
        : (obs ? obs.replies : null);
      const orders = obs ? obs.orders : null;
      const paidOrders = obs ? obs.paidOrders : null;
      const revenueUsd = obs ? obs.revenueUsd : null;
      const offersSent = sig ? sig.offersSent : null;

      const threshold = killThresholdFor(channel);
      const killThresholdCrossed = Boolean(
        threshold
        && attempts != null
        && attempts >= threshold.attempts
        && (paidOrders || 0) === 0
        && (hires || 0) === 0
        && (responses || 0) === 0
      );

      const sources = ['atlas_plan'];
      if (obs) sources.push('mll');
      if (hunt) sources.push('upwork_hunter');
      if (sig) sources.push('client_signal');

      cells.push({
        serviceId: ar.serviceId,
        channel,
        atlasChannels: codes,
        planCell: true,
        hasData,
        attempts,
        views,
        replies,
        interviews,
        hires,
        orders,
        paidOrders,
        revenueUsd,
        offersSent,
        responses,
        viewRate: attempts > 0 && views != null ? round4(views / attempts) : null,
        replyRate: attempts > 0 && replies != null ? round4(replies / attempts) : null,
        hireRate: attempts > 0 && hires != null ? round4(hires / attempts) : null,
        responseRate: attempts > 0 && responses != null ? round4(responses / attempts) : null,
        paidConversionRate: obs ? obs.paidConversionRate : null,
        action: obs ? obs.action : 'insufficient_data_keep_small_test',
        priorityScore: obs ? obs.priorityScore : 0.25,
        killThreshold: threshold,
        killThresholdCrossed,
        sources,
      });
    }
  }
  cells.sort((a, b) => a.serviceId.localeCompare(b.serviceId) || a.channel.localeCompare(b.channel));

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-162',
    atlasVersion: atlas ? atlas.ATLAS_VERSION : null,
    killThresholds: SERVICE_CHANNEL_KILL_THRESHOLDS,
    cellCount: cells.length,
    cells,
    settlementCells,
    hunterExtraCells: hunter.extraCells,
    sources: {
      plan: 'SERVICE-CLIENT ATLAS/1.0 rows (serviceId x planned channels)',
      funnel: 'MLL/1.0 events + WP-161 hunter outcome summary + CLIENT-SIGNAL/1.0 offers + PLATFORM-INTAKE/1.0 settlements, each consumed as provided by the caller',
      arp: 'ARP/1.0 redemptions carry no serviceId; referral outcomes enter only as MLL arp-channel events keyed by serviceId',
      noData: 'a cell with no store rows carries null metrics (no data), never measured-looking zeros',
    },
  };
}

function _evidenceTier(cell, obs) {
  const paidOrders = obs ? obs.paidOrders : 0;
  const hires = cell ? cell.hires : null;
  const responses = cell ? cell.responses : null;
  const replies = obs ? obs.replies : 0;
  if (paidOrders > 0 || (hires || 0) > 0) return 3;
  if ((responses || 0) > 0 || replies > 0) return 2;
  if (cell && cell.hasData) return 1;
  return 0;
}

/**
 * WP-162 (Atlas F-2): machine-readable ranked channel plan per service,
 * joining ATLAS-CORE/1.0 channel codes with observed per-service ledger rows.
 */
function buildRankedServicePlans(events, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const atlas = o.atlas || _loadServiceAtlas();
  const matrix = buildServiceChannelMatrix(events, o);
  const byService = new Map();
  for (const r of matrix.rows) {
    if (!byService.has(r.serviceId)) byService.set(r.serviceId, new Map());
    byService.get(r.serviceId).set(r.channel, r);
  }
  const planMatrix = o.planMatrix || buildServiceChannelPlanMatrix(events, o);
  const planCellByKey = new Map(
    (planMatrix.cells || []).map((c) => [`${c.serviceId}\0${c.channel}`, c])
  );

  const plans = [];
  const atlasRows = atlas ? atlas.ATLAS_ROWS : [];
  for (const ar of atlasRows) {
    const observed = byService.get(ar.serviceId) || new Map();
    const rankedChannels = ar.channels.map((code, idx) => {
      const mllChannel = atlas.CHANNEL_CODES[code].mllChannel;
      const obs = observed.get(mllChannel) || null;
      const cell = planCellByKey.get(`${ar.serviceId}\0${mllChannel}`) || null;
      const score = obs ? obs.priorityScore : round4(0.35 - idx * 0.03);
      return {
        atlasChannel: code,
        mllChannel,
        rank: 0,
        evidenceBacked: Boolean(obs),
        action: obs ? obs.action : 'atlas_default_order',
        priorityScore: score,
        sends: obs ? obs.sends : 0,
        replies: obs ? obs.replies : 0,
        bounces: obs ? obs.bounces : 0,
        paidOrders: obs ? obs.paidOrders : 0,
        revenueUsd: obs ? obs.revenueUsd : 0,
        hasData: cell ? cell.hasData : false,
        evidenceTier: _evidenceTier(cell, obs),
        funnelAttempts: cell ? cell.attempts : null,
        funnelViews: cell ? cell.views : null,
        funnelReplies: cell ? cell.replies : null,
        funnelInterviews: cell ? cell.interviews : null,
        funnelHires: cell ? cell.hires : null,
        offersSent: cell ? cell.offersSent : null,
        killThreshold: cell && cell.killThreshold ? cell.killThreshold.attempts : null,
        killThresholdCrossed: cell ? cell.killThresholdCrossed : false,
        _atlasIdx: idx,
      };
    }).sort((a, b) =>
      ((a.killThresholdCrossed ? 1 : 0) - (b.killThresholdCrossed ? 1 : 0))
      || (b.evidenceTier - a.evidenceTier)
      || (b.priorityScore - a.priorityScore)
      || (a.evidenceBacked === b.evidenceBacked ? 0 : (a.evidenceBacked ? -1 : 1))
      || (a._atlasIdx - b._atlasIdx));
    rankedChannels.forEach((c, i) => { c.rank = i + 1; delete c._atlasIdx; });

    plans.push({
      serviceId: ar.serviceId,
      family: ar.family,
      readiness: ar.readiness,
      coldOutreachAllowed: ar.coldOutreachAllowed,
      atlasPlanVersion: atlas.ATLAS_VERSION,
      topChannel: rankedChannels[0] ? rankedChannels[0].atlasChannel : null,
      topMllChannel: rankedChannels[0] ? rankedChannels[0].mllChannel : null,
      rankedChannels,
    });
  }

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-162',
    atlasVersion: atlas ? atlas.ATLAS_VERSION : null,
    planCount: plans.length,
    plans,
  };
}

/**
 * WP-162 (Atlas F-2): the machine-readable ranked-plan artifact —
 * the same service x channel matrix + ranked plans the human weekly
 * report renders, as one JSON document DA-QUEUE can consume per
 * service in WP-163. Built purely from a computed report object, so
 * the JSON and the markdown can never disagree cell-for-cell.
 */
function buildRankedPlanArtifact(report) {
  const r = report && typeof report === 'object' ? report : {};
  const matrix = r.serviceChannelPlanMatrix || null;
  return {
    protocol: PROTOCOL,
    artifact: 'WP-162-RANKED-PLAN/1.0',
    workPlanItem: 'WP-162',
    generatedAt: r.generatedAt || null,
    atlasVersion: matrix ? matrix.atlasVersion : null,
    killThresholds: SERVICE_CHANNEL_KILL_THRESHOLDS,
    matrix,
    plans: r.rankedServicePlans || null,
    honesty: {
      zeroFabricatedMetrics: true,
      noDataMeansNoStoreRows: true,
      killFlagOnly: 'a crossed kill threshold flags the cell and demotes the channel inside that service only; budget reallocation stays with the WP-100 weights mechanism',
    },
  };
}

/**
 * Emits the weekly report's two artifacts side by side at the MLL
 * data dir (the report's existing output location, next to the
 * ledger itself): the human markdown and the WP-162 ranked-plan
 * JSON. Returns both paths; never sends anything anywhere.
 */
function writeWeeklyReportArtifacts(report, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const dir = o.dataDir || defaultDataDir();
  fs.mkdirSync(dir, { recursive: true });
  const markdownPath = path.join(dir, 'weekly-reallocation-report.md');
  const jsonPath = path.join(dir, 'weekly-reallocation-report.ranked-plan.json');
  fs.writeFileSync(markdownPath, formatReportMarkdown(report), 'utf8');
  fs.writeFileSync(jsonPath, JSON.stringify(buildRankedPlanArtifact(report), null, 2) + '\n', 'utf8');
  return { markdownPath, jsonPath };
}

function getStatus(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || ledgerFilePath(o.dataDir);
  const events = readEvents(fp);
  const summary = buildChannelSummary(events, o);
  return {
    ok: true,
    protocol: PROTOCOL,
    workPlanItem: 'WP-098',
    eventCount: events.length,
    totals: summary.totals,
    honesty: {
      worldFirstClaimed: false,
      autoSends: false,
      zeroFabricatedMetrics: true,
    },
  };
}

async function getStatusAsync(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const fp = o.filePath || ledgerFilePath(o.dataDir);
  const events = await readEventsAsync(fp);
  const summary = buildChannelSummary(events, o);
  return {
    ok: true,
    protocol: PROTOCOL,
    workPlanItem: 'WP-098',
    eventCount: events.length,
    totals: summary.totals,
    honesty: {
      worldFirstClaimed: false,
      autoSends: false,
      zeroFabricatedMetrics: true,
    },
  };
}

module.exports = {
  PROTOCOL,
  CHANNELS,
  EVENT_TYPES,
  ledgerFilePath,
  defaultMcpAttributionPath,
  normalizeEvent,
  readEvents,
  readEventsAsync,
  recordEvent,
  ingestMcpAttributionEvents,
  ingestMcpAttributionEventsAsync,
  buildChannelSummary,
  buildServiceChannelMatrix,
  buildServiceChannelPlanMatrix,
  buildRankedServicePlans,
  buildRankedPlanArtifact,
  writeWeeklyReportArtifacts,
  SERVICE_CHANNEL_KILL_THRESHOLDS,
  killThresholdFor,
  buildWeeklyReallocationReport,
  formatReportMarkdown,
  getStatus,
  getStatusAsync,
};
