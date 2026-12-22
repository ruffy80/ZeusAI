// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: KPIOS/1.0 — Autonomous 5-KPI Revenue & Conversion Command Ledger
//
// Tracks the exact 5 bot-filtered human business KPIs in bounded daily rollups
// (last 90 days, <40 KB on disk forever):
//   1. Human Unique Visitors (privacy-safe daily salted hash, strict bot filter)
//   2. Free Audits Run (AI-Readiness & free tool executions by real humans)
//   3. Emails / Leads Captured (opt-in audit reports, leads, academy, MCP keys)
//   4. Checkout Opens & Payment Rail Selections
//   5. Settled Revenue (USD) & Paid Orders + Top Traffic Sources & Top SKUs
//
// Automatically emails a Monday Weekly Executive 5-KPI Digest to OWNER_EMAIL
// via Resend + Telegram (strictly deduplicated per ISO week).
// =====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'KPIOS/1.0';
const APP_URL = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const STATE_DIR = process.env.ZEUS_STATE_DIR
  || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(__dirname, '..', '..', 'data', 'kpi'));
const DEFAULT_KPI_FILE = path.join(STATE_DIR, 'daily-kpi-rollup.json');
const DEFAULT_DIGEST_FILE = path.join(STATE_DIR, 'weekly-digest-state.json');

const MAX_DAYS_RETAINED = 90;
const MAX_DAILY_HASHES = 15000;

const BOT_UA_RE = /bot\b|crawl|spider|slurp|curl\/|wget\/|python-requests|python-urllib|go-http-client|headless|playwright|puppeteer|selenium|uptimerobot|pingdom|lighthouse|gtmetrix|ahrefs|semrush|mj12|bytespider|gptbot|claudebot|anthropic-ai|perplexitybot|bingpreview|facebookexternalhit|meta-webindexer|feedfetcher|mirendilbot|unicornorchestrator|github-hookshot|zapier|yandex|petalbot|dataforseo|node-fetch|axios|undici|monitor|checker|healthcheck|smoke/i;

// In-memory write-through buffer so page hits never stall the event loop
const _memCache = new Map(); // filePath -> { data, dirty, lastFlushMs }

function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isLikelyBot(ua) {
  const s = String(ua || '').trim();
  if (!s || s === '-' || s.length < 10) return true;
  if (BOT_UA_RE.test(s)) return true;
  // Filter bare truncated scanner UA strings (e.g. "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
  if (/^Mozilla\/5\.0 \([^)]+\) AppleWebKit\/537\.36$/i.test(s)) return true;
  return false;
}

function dayKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function isoWeekKey(nowMs = Date.now()) {
  const d = new Date(Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate()
  ));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function _emptyDay() {
  return {
    humanUniqueVisitors: 0,
    humanPageViews: 0,
    botRequestsFiltered: 0,
    freeAuditsRun: 0,
    leadsCaptured: 0,
    checkoutOpens: 0,
    paidOrders: 0,
    settledRevenueUsd: 0,
    rails: {},
    sources: {},
    skus: {},
    campaigns: {},
    _seenHashes: [],
  };
}

function _loadStore(kpiFile = DEFAULT_KPI_FILE) {
  const cached = _memCache.get(kpiFile);
  if (cached) return cached;
  let data = { protocol: PROTOCOL, updatedAt: null, days: {} };
  try {
    if (fs.existsSync(kpiFile)) {
      const parsed = JSON.parse(fs.readFileSync(kpiFile, 'utf8'));
      if (parsed && parsed.days && typeof parsed.days === 'object') {
        data = parsed;
      }
    }
  } catch (_) {}
  const entry = { data, dirty: false, lastFlushMs: Date.now() };
  _memCache.set(kpiFile, entry);
  return entry;
}

function flush(kpiFile = DEFAULT_KPI_FILE) {
  const entry = _memCache.get(kpiFile);
  if (!entry || !entry.dirty) return;
  try {
    const keys = Object.keys(entry.data.days || {}).sort();
    if (keys.length > MAX_DAYS_RETAINED) {
      for (const old of keys.slice(0, keys.length - MAX_DAYS_RETAINED)) {
        delete entry.data.days[old];
      }
    }
    // Strip _seenHashes from days older than yesterday to keep file tiny (<40 KB)
    const today = dayKey();
    const yesterday = dayKey(Date.now() - 86400000);
    for (const k of Object.keys(entry.data.days)) {
      if (k !== today && k !== yesterday && entry.data.days[k] && entry.data.days[k]._seenHashes) {
        delete entry.data.days[k]._seenHashes;
      }
    }
    entry.data.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(kpiFile), { recursive: true });
    const tmp = kpiFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(entry.data, null, 2));
    fs.renameSync(tmp, kpiFile);
    entry.dirty = false;
    entry.lastFlushMs = Date.now();
  } catch (_) {}
}

function _getDay(entry, nowMs) {
  const k = dayKey(nowMs);
  if (!entry.data.days[k]) entry.data.days[k] = _emptyDay();
  return entry.data.days[k];
}

function _incMap(obj, key, maxKeys = 40) {
  const clean = String(key || '').trim().toLowerCase().slice(0, 64);
  if (!clean) return;
  obj[clean] = (Number(obj[clean]) || 0) + 1;
  const keys = Object.keys(obj);
  if (keys.length > maxKeys) {
    keys.sort((a, b) => (obj[b] || 0) - (obj[a] || 0));
    for (const k of keys.slice(maxKeys)) delete obj[k];
  }
}

function _extractSource({ utmSource, ref, referer }) {
  const explicit = String(utmSource || ref || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 48);
  if (explicit) return explicit;
  if (referer) {
    try {
      const host = new URL(String(referer)).hostname.toLowerCase().replace(/^www\./, '');
      if (host && host !== 'zeusai.pro') return host;
    } catch (_) {}
  }
  return 'direct';
}

function _maybeFlush(entry, kpiFile, force) {
  entry.dirty = true;
  if (force || process.env.NODE_ENV === 'test' || (Date.now() - entry.lastFlushMs) > 15000) {
    flush(kpiFile);
  }
}

function _incCampaign(dayObj, campaign, field) {
  const clean = String(campaign || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 64);
  if (!clean) return;
  if (!dayObj.campaigns || typeof dayObj.campaigns !== 'object') dayObj.campaigns = {};
  if (!dayObj.campaigns[clean]) dayObj.campaigns[clean] = { visits: 0, checkouts: 0, paidOrders: 0 };
  dayObj.campaigns[clean][field] = Number(dayObj.campaigns[clean][field] || 0) + 1;
  const keys = Object.keys(dayObj.campaigns);
  if (keys.length > 50) {
    keys.sort((a, b) => ((dayObj.campaigns[b].visits || 0) + (dayObj.campaigns[b].paidOrders || 0) * 50)
      - ((dayObj.campaigns[a].visits || 0) + (dayObj.campaigns[a].paidOrders || 0) * 50));
    for (const old of keys.slice(50)) delete dayObj.campaigns[old];
  }
}

function recordVisit({ ip, ua, path: reqPath, referer, utmSource, utmCampaign, ref, nowMs } = {}, opts = {}) {
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const ts = Number(nowMs || Date.now());
  const d = _getDay(entry, ts);
  if (isLikelyBot(ua)) {
    d.botRequestsFiltered += 1;
    _maybeFlush(entry, kpiFile, false);
    return { ok: true, bot: true };
  }
  d.humanPageViews += 1;
  if (utmCampaign) _incCampaign(d, utmCampaign, 'visits');
  const salt = dayKey(ts) + '|' + String(process.env.KPI_HASH_SALT || 'zeusai-kpi');
  const visitorHash = crypto.createHash('sha256').update(`${salt}|${ip || ''}|${ua || ''}`).digest('hex').slice(0, 14);
  if (!Array.isArray(d._seenHashes)) d._seenHashes = [];
  if (!d._seenHashes.includes(visitorHash)) {
    if (d._seenHashes.length < MAX_DAILY_HASHES) d._seenHashes.push(visitorHash);
    d.humanUniqueVisitors += 1;
    _incMap(d.sources, _extractSource({ utmSource, ref, referer }));
  }
  if (reqPath && /^\/(cert\/|audit\/|tools\/ai-readiness)/.test(String(reqPath))) {
    d.freeAuditsRun += 1;
  }
  _maybeFlush(entry, kpiFile, false);
  return { ok: true, bot: false };
}

function recordAudit({ ua, host, source, nowMs } = {}, opts = {}) {
  if (ua && isLikelyBot(ua)) return { ok: true, bot: true };
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const d = _getDay(entry, Number(nowMs || Date.now()));
  d.freeAuditsRun += 1;
  if (source) _incMap(d.sources, source);
  _maybeFlush(entry, kpiFile, false);
  return { ok: true, host: host || null };
}

function recordLead({ ua, source, email, nowMs } = {}, opts = {}) {
  if (ua && isLikelyBot(ua)) return { ok: true, bot: true };
  const em = String(email || '').trim().toLowerCase();
  if (em && /@(example\.(com|org|net)|localhost|invalid|zeusai\.test)$/i.test(em)) {
    return { ok: true, syntheticIgnored: true };
  }
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const d = _getDay(entry, Number(nowMs || Date.now()));
  d.leadsCaptured += 1;
  if (source) _incMap(d.sources, source);
  _maybeFlush(entry, kpiFile, true);
  return { ok: true };
}

function recordCheckout({ ua, sku, rail, source, utmCampaign, nowMs } = {}, opts = {}) {
  if (ua && isLikelyBot(ua)) return { ok: true, bot: true };
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const d = _getDay(entry, Number(nowMs || Date.now()));
  d.checkoutOpens += 1;
  if (rail) _incMap(d.rails, rail, 16);
  if (sku) _incMap(d.skus, sku, 40);
  if (source) _incMap(d.sources, source);
  if (utmCampaign) _incCampaign(d, utmCampaign, 'checkouts');
  _maybeFlush(entry, kpiFile, true);
  return { ok: true };
}

function recordPaidOrder({ sku, rail, amountUsd, source, utmCampaign, email, nowMs } = {}, opts = {}) {
  const em = String(email || '').trim().toLowerCase();
  if (em && /@(example\.(com|org|net)|localhost|invalid|zeusai\.test)$/i.test(em)) {
    return { ok: true, syntheticIgnored: true };
  }
  const usd = Number(amountUsd || 0);
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const d = _getDay(entry, Number(nowMs || Date.now()));
  d.paidOrders += 1;
  if (Number.isFinite(usd) && usd > 0) {
    d.settledRevenueUsd = Number((Number(d.settledRevenueUsd || 0) + usd).toFixed(2));
  }
  if (rail) _incMap(d.rails, 'paid_' + rail, 16);
  if (sku) _incMap(d.skus, sku, 40);
  if (source) _incMap(d.sources, source);
  if (utmCampaign) _incCampaign(d, utmCampaign, 'paidOrders');
  _maybeFlush(entry, kpiFile, true);
  return { ok: true };
}

function _aggregateRange(daysObj, startOffsetDays, endOffsetDays, nowMs) {
  const agg = {
    humanUniqueVisitors: 0,
    humanPageViews: 0,
    botRequestsFiltered: 0,
    freeAuditsRun: 0,
    leadsCaptured: 0,
    checkoutOpens: 0,
    paidOrders: 0,
    settledRevenueUsd: 0,
    rails: {},
    sources: {},
    skus: {},
    campaigns: {},
  };
  for (let i = startOffsetDays; i < endOffsetDays; i++) {
    const k = dayKey(nowMs - i * 86400000);
    const d = daysObj[k];
    if (!d) continue;
    agg.humanUniqueVisitors += Number(d.humanUniqueVisitors || 0);
    agg.humanPageViews += Number(d.humanPageViews || 0);
    agg.botRequestsFiltered += Number(d.botRequestsFiltered || 0);
    agg.freeAuditsRun += Number(d.freeAuditsRun || 0);
    agg.leadsCaptured += Number(d.leadsCaptured || 0);
    agg.checkoutOpens += Number(d.checkoutOpens || 0);
    agg.paidOrders += Number(d.paidOrders || 0);
    agg.settledRevenueUsd = Number((agg.settledRevenueUsd + Number(d.settledRevenueUsd || 0)).toFixed(2));
    for (const [rk, rv] of Object.entries(d.rails || {})) agg.rails[rk] = (agg.rails[rk] || 0) + Number(rv || 0);
    for (const [sk, sv] of Object.entries(d.sources || {})) agg.sources[sk] = (agg.sources[sk] || 0) + Number(sv || 0);
    for (const [pk, pv] of Object.entries(d.skus || {})) agg.skus[pk] = (agg.skus[pk] || 0) + Number(pv || 0);
    for (const [ck, cv] of Object.entries(d.campaigns || {})) {
      if (!agg.campaigns[ck]) agg.campaigns[ck] = { visits: 0, checkouts: 0, paidOrders: 0 };
      agg.campaigns[ck].visits += Number((cv && cv.visits) || 0);
      agg.campaigns[ck].checkouts += Number((cv && cv.checkouts) || 0);
      agg.campaigns[ck].paidOrders += Number((cv && cv.paidOrders) || 0);
    }
  }
  const pct = (num, den) => (den > 0 ? Number(((num / den) * 100).toFixed(2)) : 0);
  const topN = (map, n = 5) => Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
  return {
    kpis: {
      humanUniqueVisitors: agg.humanUniqueVisitors,
      freeAuditsRun: agg.freeAuditsRun,
      leadsCaptured: agg.leadsCaptured,
      checkoutOpens: agg.checkoutOpens,
      paidOrders: agg.paidOrders,
      settledRevenueUsd: agg.settledRevenueUsd,
    },
    humanPageViews: agg.humanPageViews,
    botRequestsFiltered: agg.botRequestsFiltered,
    conversion: {
      visitorToAuditPct: pct(agg.freeAuditsRun, agg.humanUniqueVisitors),
      auditToLeadPct: pct(agg.leadsCaptured, agg.freeAuditsRun),
      leadToCheckoutPct: pct(agg.checkoutOpens, agg.leadsCaptured),
      checkoutToPaidPct: pct(agg.paidOrders, agg.checkoutOpens),
      visitorToPaidPct: pct(agg.paidOrders, agg.humanUniqueVisitors),
    },
    rails: agg.rails,
    campaigns: agg.campaigns,
    topSources: topN(agg.sources, 5),
    topSkus: topN(agg.skus, 5),
  };
}

function getWeeklySnapshot(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const kpiFile = opts.kpiFile || DEFAULT_KPI_FILE;
  const entry = _loadStore(kpiFile);
  const days = (entry.data && entry.data.days) || {};

  const today = _aggregateRange(days, 0, 1, nowMs);
  const last7d = _aggregateRange(days, 0, 7, nowMs);
  const prev7d = _aggregateRange(days, 7, 14, nowMs);
  const last30d = _aggregateRange(days, 0, 30, nowMs);

  const delta = {
    humanUniqueVisitors: last7d.kpis.humanUniqueVisitors - prev7d.kpis.humanUniqueVisitors,
    freeAuditsRun: last7d.kpis.freeAuditsRun - prev7d.kpis.freeAuditsRun,
    leadsCaptured: last7d.kpis.leadsCaptured - prev7d.kpis.leadsCaptured,
    checkoutOpens: last7d.kpis.checkoutOpens - prev7d.kpis.checkoutOpens,
    settledRevenueUsd: Number((last7d.kpis.settledRevenueUsd - prev7d.kpis.settledRevenueUsd).toFixed(2)),
  };

  let paymentRails = null;
  try { paymentRails = require('../../src/commerce/alt-rails-os').getStatus(); } catch (_) {}
  let outreach = null;
  try { outreach = require('./surgical-audit-outreach').getStatus(); } catch (_) {}
  let recovery = null;
  try { recovery = require('./abandoned-checkout-recovery').getStatus(); } catch (_) {}

  return {
    ok: true,
    protocol: PROTOCOL,
    isoWeek: isoWeekKey(nowMs),
    generatedAt: new Date(nowMs).toISOString(),
    today,
    last7d,
    prev7d,
    deltaVsPrevWeek: delta,
    last30d,
    paymentRails,
    outreach: outreach ? {
      paused: outreach.paused,
      sentToday: outreach.sentToday,
      dailyCap: outreach.dailyCap,
      totals: outreach.totals,
      banditLeader: outreach.bandit && outreach.bandit.leader,
      dnsVerified: !!(outreach.dns && outreach.dns.allVerified),
    } : null,
    recovery: recovery ? {
      stage1Sent: recovery.metrics && recovery.metrics.stage1Sent,
      stage2Sent: recovery.metrics && recovery.metrics.stage2Sent,
      recoveredPaidCount: recovery.metrics && recovery.metrics.recoveredPaidCount,
    } : null,
    decisionRule: 'Only ship new code if it measurably lifts one of these 5 real human KPIs.',
  };
}

function buildWeeklyDigestMessage(snap) {
  const k = snap.last7d.kpis;
  const d = snap.deltaVsPrevWeek;
  const fmtDelta = (v) => (v > 0 ? `+${v}` : String(v));
  const topSrc = (snap.last7d.topSources || []).slice(0, 3).map((x) => `${x.name} (${x.count})`).join(', ') || 'none yet';
  const topSku = (snap.last7d.topSkus || []).slice(0, 3).map((x) => `${x.name} (${x.count})`).join(', ') || 'none yet';
  const subject = `ZeusAI Weekly 5-KPI Report (${snap.isoWeek}) · $${k.settledRevenueUsd.toFixed(2)} rev · ${k.humanUniqueVisitors} humans`;

  const text = [
    `ZeusAI Weekly Executive 5-KPI Report (${snap.isoWeek})`,
    `================================================`,
    `1. Human Unique Visitors (7d): ${k.humanUniqueVisitors} (${fmtDelta(d.humanUniqueVisitors)} vs prev wk)`,
    `2. Free Audits Run (7d):       ${k.freeAuditsRun} (${fmtDelta(d.freeAuditsRun)})`,
    `3. Emails / Leads Captured:    ${k.leadsCaptured} (${fmtDelta(d.leadsCaptured)})`,
    `4. Checkout Opens (7d):        ${k.checkoutOpens} (${fmtDelta(d.checkoutOpens)})`,
    `5. Settled Revenue (7d):       $${k.settledRevenueUsd.toFixed(2)} USD (${k.paidOrders} paid orders)`,
    ``,
    `Bots Filtered (7d): ${snap.last7d.botRequestsFiltered}`,
    `Top 3 Sources:      ${topSrc}`,
    `Top 3 SKUs:         ${topSku}`,
    snap.paymentRails ? `Smart Card Order:   ${(snap.paymentRails.smartCardOrder || []).join(' → ') || 'btc only'}` : '',
    snap.outreach ? `Outreach Health:    paused=${snap.outreach.paused} | sentToday=${snap.outreach.sentToday}/${snap.outreach.dailyCap} | banditLeader=${snap.outreach.banditLeader || 'A'}` : '',
    ``,
    `Live Dashboard: ${APP_URL}/report`,
    `API Snapshot:   ${APP_URL}/api/kpi/weekly`,
  ].filter(Boolean).join('\n');

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #1d2a44">`
    + `<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3;font-weight:800">ZeusAI · Weekly 5-KPI Command Report · ${_esc(snap.isoWeek)}</div>`
    + `<h2 style="margin:8px 0 16px;color:#fff">Real Human Funnel (Last 7 Days)</h2>`
    + `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px">`
    + `<tr><td style="padding:8px;border-bottom:1px solid #1d2a44;color:#94a3b8">1. Human Unique Visitors</td><td style="padding:8px;border-bottom:1px solid #1d2a44;text-align:right;font-weight:700">${k.humanUniqueVisitors} <span style="color:#64748b">(${_esc(fmtDelta(d.humanUniqueVisitors))})</span></td></tr>`
    + `<tr><td style="padding:8px;border-bottom:1px solid #1d2a44;color:#94a3b8">2. Free Audits Run</td><td style="padding:8px;border-bottom:1px solid #1d2a44;text-align:right;font-weight:700">${k.freeAuditsRun} <span style="color:#64748b">(${_esc(fmtDelta(d.freeAuditsRun))})</span></td></tr>`
    + `<tr><td style="padding:8px;border-bottom:1px solid #1d2a44;color:#94a3b8">3. Leads / Emails Captured</td><td style="padding:8px;border-bottom:1px solid #1d2a44;text-align:right;font-weight:700">${k.leadsCaptured} <span style="color:#64748b">(${_esc(fmtDelta(d.leadsCaptured))})</span></td></tr>`
    + `<tr><td style="padding:8px;border-bottom:1px solid #1d2a44;color:#94a3b8">4. Checkout Opens</td><td style="padding:8px;border-bottom:1px solid #1d2a44;text-align:right;font-weight:700">${k.checkoutOpens} <span style="color:#64748b">(${_esc(fmtDelta(d.checkoutOpens))})</span></td></tr>`
    + `<tr><td style="padding:8px;border-bottom:1px solid #1d2a44;color:#94a3b8">5. Settled Revenue</td><td style="padding:8px;border-bottom:1px solid #1d2a44;text-align:right;font-weight:800;color:#00ffa3">$${k.settledRevenueUsd.toFixed(2)} USD (${k.paidOrders} paid)</td></tr>`
    + `</table>`
    + `<p style="font-size:13px;color:#cbd5e1;margin:0 0 8px"><strong>Top Sources:</strong> ${_esc(topSrc)}<br><strong>Top SKUs:</strong> ${_esc(topSku)}<br><strong>Bots Filtered:</strong> ${snap.last7d.botRequestsFiltered}</p>`
    + `<p style="margin:16px 0 0"><a href="${_esc(APP_URL)}/report" style="display:inline-block;background:#00ffa3;color:#041018;padding:10px 16px;border-radius:8px;font-weight:800;text-decoration:none">Open Live Report →</a></p>`
    + `</div>`;

  const telegramText = [
    `📊 *ZeusAI Weekly 5-KPI Report (${snap.isoWeek})*`,
    `1. Humans (7d): *${k.humanUniqueVisitors}* (${fmtDelta(d.humanUniqueVisitors)})`,
    `2. Free Audits: *${k.freeAuditsRun}*`,
    `3. Leads: *${k.leadsCaptured}*`,
    `4. Checkouts: *${k.checkoutOpens}*`,
    `5. Revenue: *$${k.settledRevenueUsd.toFixed(2)}* (${k.paidOrders} paid)`,
    `Top Sources: ${topSrc}`,
    `${APP_URL}/report`,
  ].join('\n');

  return { subject, text, html, telegramText };
}

function _loadDigestState(digestFile = DEFAULT_DIGEST_FILE) {
  try {
    if (fs.existsSync(digestFile)) return JSON.parse(fs.readFileSync(digestFile, 'utf8')) || {};
  } catch (_) {}
  return { lastSentWeek: null, lastSentAt: null, history: [] };
}

function _saveDigestState(st, digestFile = DEFAULT_DIGEST_FILE) {
  try {
    fs.mkdirSync(path.dirname(digestFile), { recursive: true });
    fs.writeFileSync(digestFile, JSON.stringify(st, null, 2));
  } catch (_) {}
}

async function sendWeeklyExecutiveDigest(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const digestFile = opts.digestFile || DEFAULT_DIGEST_FILE;
  const dst = _loadDigestState(digestFile);
  const snap = getWeeklySnapshot({ nowMs, kpiFile: opts.kpiFile });
  const msg = buildWeeklyDigestMessage(snap);
  const ownerEmail = String(opts.to || process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || '').trim();
  const dryRun = opts.dryRun === true || (process.env.NODE_ENV === 'test' && !opts.mailer && !opts.telegramFn);

  if (dryRun) {
    return { ok: true, dryRun: true, isoWeek: snap.isoWeek, to: ownerEmail || null, subject: msg.subject, snapshot: snap };
  }

  let emailResult = { ok: false, reason: 'no_owner_email' };
  if (ownerEmail) {
    try {
      const mailer = opts.mailer || require('../../src/commerce/transactional-email');
      const sendFn = mailer && (mailer.sendRaw || mailer.sendEmail);
      if (sendFn) {
        emailResult = await sendFn.call(mailer, {
          to: ownerEmail,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          direct: true,
          type: 'weekly_5kpi_executive_digest',
        });
      }
    } catch (e) {
      emailResult = { ok: false, error: String((e && e.message) || e).slice(0, 140) };
    }
  }

  let telegramResult = { ok: false, reason: 'not_configured' };
  try {
    if (typeof opts.telegramFn === 'function') {
      telegramResult = await opts.telegramFn(msg.telegramText);
    } else {
      const zac = require('./zacAlertChannel');
      if (zac && typeof zac.sendTelegram === 'function') {
        const r = await zac.sendTelegram(msg.telegramText);
        telegramResult = { ok: !!(r && r.ok !== false) };
      }
    }
  } catch (e) {
    telegramResult = { ok: false, error: String((e && e.message) || e).slice(0, 140) };
  }

  if (emailResult.ok || telegramResult.ok) {
    dst.lastSentWeek = snap.isoWeek;
    dst.lastSentAt = new Date(nowMs).toISOString();
    dst.history = [{ isoWeek: snap.isoWeek, at: dst.lastSentAt, emailOk: !!emailResult.ok, telegramOk: !!telegramResult.ok }]
      .concat(Array.isArray(dst.history) ? dst.history : [])
      .slice(0, 52);
    _saveDigestState(dst, digestFile);
  }
  return { ok: !!(emailResult.ok || telegramResult.ok), isoWeek: snap.isoWeek, email: emailResult, telegram: telegramResult };
}

/**
 * Autonomous weekly scheduler hook (called from BALOS tick):
 * Automatically dispatches the Weekly Executive 5-KPI Digest once per ISO week
 * (Mondays UTC >= 07:00, or if a week was missed), strictly deduplicated.
 */
async function maybeSendWeeklyDigest(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const week = isoWeekKey(nowMs);
  const digestFile = opts.digestFile || DEFAULT_DIGEST_FILE;
  const dst = _loadDigestState(digestFile);
  if (dst.lastSentWeek === week) {
    return { ok: true, skipped: true, reason: 'already_sent_this_week', isoWeek: week };
  }
  const d = new Date(nowMs);
  const isMondayMorningOrLater = d.getUTCDay() !== 1 || d.getUTCHours() >= 7;
  if (!opts.force && !isMondayMorningOrLater) {
    return { ok: true, skipped: true, reason: 'before_monday_07_utc', isoWeek: week };
  }
  return await sendWeeklyExecutiveDigest(opts);
}

function _resetCacheForTests() {
  _memCache.clear();
}

module.exports = {
  PROTOCOL,
  isLikelyBot,
  dayKey,
  isoWeekKey,
  recordVisit,
  recordAudit,
  recordLead,
  recordCheckout,
  recordPaidOrder,
  flush,
  getWeeklySnapshot,
  buildWeeklyDigestMessage,
  sendWeeklyExecutiveDigest,
  maybeSendWeeklyDigest,
  _resetCacheForTests,
};
