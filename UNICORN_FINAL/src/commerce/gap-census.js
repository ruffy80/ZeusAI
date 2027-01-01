'use strict';

/**
 * GAP-CENSUS/1.0 — Open, reproducible gap prevalence dataset (Atlas I-4).
 *
 * Computes real gap rates strictly from persisted audit records with exact
 * denominators. Never invents sample counts or percentages: when fewer than
 * `minSample` unique domains exist, emits status='insufficient_sample' and
 * empty/null rates.
 */

const PROTOCOL = 'GAP-CENSUS/1.0';
const DEFAULT_MIN_SAMPLE = 5;
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function _normalizeHost(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  try {
    const u = s.includes('://') ? new URL(s) : new URL('https://' + s);
    return u.hostname.replace(/^www\./, '');
  } catch (_) {
    return s.replace(/^www\./, '').split('/')[0];
  }
}

function _failedGapsOf(audit) {
  const ids = new Set();
  if (!audit || typeof audit !== 'object') return ids;
  if (Array.isArray(audit.checks)) {
    for (const c of audit.checks) {
      if (c && c.pass === false && c.id) ids.add(String(c.id));
    }
  }
  if (Array.isArray(audit.gaps)) {
    for (const g of audit.gaps) {
      const id = typeof g === 'string' ? g : (g && (g.gapId || g.id));
      if (id) ids.add(String(id));
    }
  }
  return ids;
}

function buildGapCensus(audits, opts = {}) {
  const minSample = Math.max(1, Number(opts.minSample) || DEFAULT_MIN_SAMPLE);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const rows = Array.isArray(audits) ? audits : [];

  // Deduplicate by normalized host keeping the newest dated scan.
  const latestByHost = new Map();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const host = _normalizeHost(row.host || row.domain || row.url);
    if (!host) continue;
    const ts = String(row.scannedAt || '');
    const prev = latestByHost.get(host);
    if (!prev || ts > String(prev.scannedAt || '')) {
      latestByHost.set(host, row);
    }
  }

  const uniqueAudits = Array.from(latestByHost.values());
  const totalDomains = uniqueAudits.length;
  const dates = uniqueAudits
    .map((a) => String(a.scannedAt || ''))
    .filter(Boolean)
    .sort();

  if (totalDomains < minSample) {
    return {
      ok: true,
      protocol: PROTOCOL,
      status: 'insufficient_sample',
      generatedAt: new Date(nowMs).toISOString(),
      methodology: 'Deduplicated by normalized hostname (newest dated scan per domain). No percentages emitted below minimum sample.',
      minSample,
      totalDomains,
      dateRange: {
        earliest: dates[0] || null,
        latest: dates[dates.length - 1] || null,
      },
      gaps: [],
      freeScanUrl: `${PUBLIC_ORIGIN}/services`,
    };
  }

  const counts = new Map();
  let scoreSum = 0;
  let scoreCount = 0;
  for (const a of uniqueAudits) {
    const sc = Number(a.score);
    if (Number.isFinite(sc)) { scoreSum += sc; scoreCount += 1; }
    for (const gapId of _failedGapsOf(a)) {
      counts.set(gapId, (counts.get(gapId) || 0) + 1);
    }
  }

  const gaps = Array.from(counts.entries())
    .map(([gapId, affected]) => ({
      gapId,
      affected,
      total: totalDomains,
      sharePct: Math.round((affected / totalDomains) * 1000) / 10,
    }))
    .sort((a, b) => (b.affected - a.affected) || a.gapId.localeCompare(b.gapId));

  return {
    ok: true,
    protocol: PROTOCOL,
    status: 'published',
    generatedAt: new Date(nowMs).toISOString(),
    methodology: 'Deduplicated by normalized hostname (newest dated scan per domain). Every percentage carries its exact denominator.',
    minSample,
    totalDomains,
    meanScore: scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 10) / 10 : null,
    dateRange: {
      earliest: dates[0] || null,
      latest: dates[dates.length - 1] || null,
    },
    gaps,
    freeScanUrl: `${PUBLIC_ORIGIN}/services`,
  };
}

function renderGapCensusMarkdown(census) {
  const c = census && typeof census === 'object' ? census : buildGapCensus([]);
  const lines = [
    `# ZeusAI Public Gap Census (${PROTOCOL})`,
    '',
    `- Generated: ${c.generatedAt}`,
    `- Unique domains measured: **${c.totalDomains}**`,
    `- Status: **${c.status}**`,
    `- Date range: ${c.dateRange && c.dateRange.earliest ? `${c.dateRange.earliest.slice(0, 10)} → ${c.dateRange.latest.slice(0, 10)}` : 'none yet'}`,
  ];
  if (c.status !== 'published') {
    lines.push('', `Not enough measured domains yet (minimum required: ${c.minSample}). Zero percentages are published before then.`);
  } else {
    if (c.meanScore != null) lines.push(`- Mean observed score: **${c.meanScore}/100**`);
    lines.push('', '| Gap ID | Affected | Denominator | Share |', '|---|---:|---:|---:|');
    for (const g of c.gaps) {
      lines.push(`| \`${g.gapId}\` | ${g.affected} | ${g.total} | ${g.sharePct}% |`);
    }
  }
  lines.push('', `Reproduce on your own domain (free): ${c.freeScanUrl}`);
  return lines.join('\n') + '\n';
}

function readFromClientMagnet(opts = {}) {
  try {
    const magnet = require('../../backend/modules/autonomous-client-magnet');
    const audits = typeof magnet.listPersistedAudits === 'function'
      ? magnet.listPersistedAudits({ limit: opts.limit || 500, sort: 'recent' })
      : [];
    return buildGapCensus(audits, opts);
  } catch (_) {
    return buildGapCensus([], opts);
  }
}

module.exports = {
  PROTOCOL,
  DEFAULT_MIN_SAMPLE,
  buildGapCensus,
  renderGapCensusMarkdown,
  readFromClientMagnet,
};
