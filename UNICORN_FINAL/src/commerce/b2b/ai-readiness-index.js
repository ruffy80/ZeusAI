'use strict';

/** Compare an explicit cohort of previously scanned domains without crawling client URLs. */
const { cached, csv, digest, readJson } = require('./public-source');

const source = 'https://zeusai.pro/api/aiwi/index?scannedOnly=1&limit=1000';
const guide = 'Enter hosts as a JSON list of distinct public domain names from https://zeusai.pro/index/ai-readiness, with no paths or protocols. Entry requires 10 domains in one category, Core 25 across up to two, Enterprise 50 across up to five. Only scans with 12 checks from the last 30 days qualify. Preview shows coverage and up to three examples.';
const sample = { hosts: ['hubspot.com', 'obsidian.md', 'frase.io', 'moz.com', 'slack.com',
  'strapi.io', 'salesloft.com', 'builder.io', 'canva.com', 'webflow.com'] };

function eligible(row, now) {
  const age = now - Date.parse(row.scannedAt);
  return row.status === 'scanned' && row.checksTotal === 12 &&
    age >= 0 && age <= 30 * 86400000 &&
    Number.isFinite(row.score) && row.score >= 0 && row.score <= 100 &&
    Number.isInteger(row.passedCount) && row.passedCount >= 0 && row.passedCount <= 12 &&
    Array.isArray(row.gapIds) && row.gapIds.length === 12 - row.passedCount &&
    new Set(row.gapIds).size === row.gapIds.length &&
    row.gapIds.every(id => typeof id === 'string' && /^[\w.-]{1,80}$/.test(id)) &&
    typeof row.category === 'string' && /^[a-z0-9_-]+$/.test(row.category);
}

function selection(input, tier) {
  const sizes = new Map([['entry', [10, 1]], ['core', [25, 2]], ['enterprise', [50, 5]]]);
  if (!sizes.has(tier)) throw new Error('Unknown report tier.');
  const [size, segments] = sizes.get(tier);
  if (!Array.isArray(input?.hosts) || input.hosts.length !== size) throw new Error('Provide exactly ' + size + ' domains.');
  const hosts = input.hosts.map(host => {
    if (typeof host !== 'string' || host.length > 253 ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host.trim())) {
      throw new Error('Use bare public domain names, without paths or protocols.');
    }
    return host.trim().toLowerCase();
  });
  if (new Set(hosts).size !== size) throw new Error('Replace duplicate domains.');
  return { hosts, size, segments };
}

// Use the backend's public projection when site and API share scan state.
// Never let a user select a file path, fetch target or alternative scoring method.
function localFeed(hosts) {
  if (!process.env.AIWI_DATA_DIR && !process.env.ACME_DATA_DIR && !process.env.ZEUS_STATE_DIR) return null;
  try {
    const data = require('../../../backend/modules/ai-readiness-world-index')
      .getLeaderboard({ scannedOnly: true, limit: 1000 });
    const entries = new Map(data.entries.map(row => [row.host, row]));
    const now = Date.now();
    if (data.protocol === 'AIWI/1.0' && hosts.every(h => entries.has(h) && eligible(entries.get(h), now)))
      return { entries, at: data.generatedAt, origin: 'shared-index' };
  } catch { /* Fall back to the fixed public URL if shared state is unavailable. */ }
  return null;
}

async function run(input, { tier = 'entry', preview = true } = {}) {
  const { hosts, size, segments } = selection(input, tier);
  const feed = localFeed(hosts) || await cached(source, 300000, async signal => {
    const data = await readJson(source, signal);
    if (!data.ok || data.protocol !== 'AIWI/1.0' || !Array.isArray(data.entries) ||
        !Number.isFinite(Date.parse(data.generatedAt))) throw new Error('Index format unavailable.');
    return { at: data.generatedAt, entries: new Map(data.entries.map(row => [row?.host, row])) };
  });
  const now = Date.now();
  const matches = hosts.map(host => feed.entries.get(host));
  const missing = hosts.filter((_, n) => !matches[n] || !eligible(matches[n], now));
  if (missing.length) throw new Error('Replace domains without a comparable recent scan: ' + missing.join(', '));
  if (new Set(matches.map(row => row.category)).size > segments) throw new Error('This selection exceeds your category limit of ' + segments + '.');
  const scores = matches.map(row => row.score).sort((a, b) => a - b);
  const mid = Math.floor(size / 2);
  const median = (scores[mid] + scores[Math.floor((size - 1) / 2)]) / 2;
  const gaps = new Map();
  const rows = matches.map(({ host, category, score, passedCount, checksTotal, scannedAt, gapIds }) => {
    for (const gap of gapIds) gaps.set(gap, 1 + (gaps.get(gap) || 0));
    return { host, category, score, deltaPoints: score - median, scannedAt, passedCount, checksTotal, gapIds: [...gapIds] };
  });
  const reportId = digest(rows);
  const coverage = rows.map(({ host, category, scannedAt }) => ({ host, category, scannedAt }));
  const common = { source, origin: feed.origin || 'public-api', method: 'AIWI/1.0', generatedAt: feed.at, exportedAt: new Date(now).toISOString(),
    reportId, preview, coverage, count: size, note: 'Technical checks for the selected cohort only. No ranking or traffic predictions.' };
  if (preview) return { ...common, rows: rows.slice(0, 3).map(({ host, category, score, scannedAt }) =>
    ({ host, category, score, scannedAt })) };
  return { ...common, median, rows, csv: csv(rows),
    priorities: Array.from(gaps, ([check, affected]) => ({ check, affected, share: affected / size }))
      .sort((a, b) => b.affected - a.affected || a.check.localeCompare(b.check)) };
}

module.exports = { sample, guide, run, selection };
