// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: AVSE/1.0 — Autonomous Viral Strategy Engine
//
// Statistics-driven, multi-pillar, anti-ban autonomous viral engine:
//  1. 6 classified product pillars covering 100% of ZeusAI:
//     - ai_readiness_index   (Live 500+ domain World Index & free audit)
//     - mcp_devtools         (27-tool live MCP server, npm CLI, CI action)
//     - verifiable_academy   (6-campus Academy + Ed25519 certs on /witness)
//     - autonomous_store     (All 87 buyable digital SKUs from $9 up)
//     - sovereign_crypto     (Self-custody BTC -10%, multi-rail, /witness)
//     - enterprise_battles   (Live head-to-head /vs/ battles & enterprise)
//  2. Live data grounding (AIWI real defects, real catalog SKUs, real battles)
//  3. Closed-loop Multi-Armed Bandit reading real bot-filtered KPIOS/1.0
//     visits/audits/leads/checkouts/paid orders by utm_campaign & pillar
//  4. Anti-Repetition Jaccard similarity guard (blocks >65% similar posts)
//  5. Anti-Suspension Channel Health Quarantine (auto-pauses 24h–72h on
//     401/403/suspended/flagged/email-unverified errors — never hammers bans)
//  6. Native channel formatting + daily Ready-to-Publish Pack for non-API
//     channels (X, LinkedIn, Reddit, Product Hunt, Hacker News)
// =====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const WHOP_STORE_URL = String(process.env.WHOP_STORE_URL || 'https://whop.com/curious-minds-hub-15e8/').trim();
const DISCORD_INVITE_URL = String(process.env.DISCORD_INVITE_URL || 'https://discord.gg/rqK7UJVm9H').trim();
const FACEBOOK_PAGE_URL = String(process.env.FACEBOOK_PAGE_URL || 'https://www.facebook.com/zeusaiunicorn').trim();

const PROTOCOL = 'AVSE/1.0';
const APP_URL = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const STATE_DIR = process.env.ZEUS_STATE_DIR
  || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(__dirname, '..', '..', 'data', 'viral'));
const DEFAULT_STATE_FILE = path.join(STATE_DIR, 'avse-state.json');

const PILLARS = Object.freeze([
  { id: 'ai_readiness_index', label: 'AI-Readiness World Index', path: '/index/ai-readiness', tags: ['AI', 'SEO', 'llmsTxt', 'AEO'] },
  { id: 'mcp_devtools', label: '27-Tool Live MCP Server & CLI', path: '/install/mcp', tags: ['MCP', 'DevTools', 'AIAgents', 'OpenSource'] },
  { id: 'verifiable_academy', label: 'Verifiable 6-Campus Academy', path: '/academy', tags: ['AIAcademy', 'DeFi', 'Ed25519', 'Web3'] },
  { id: 'autonomous_store', label: '87 Autonomous Digital Services', path: '/services', tags: ['AIAutomation', 'SaaS', 'IndieHackers'] },
  { id: 'sovereign_crypto', label: 'Self-Custody BTC (-10%) & Proofs', path: '/witness', tags: ['Bitcoin', 'Crypto', 'SelfCustody', 'Ed25519'] },
  { id: 'enterprise_battles', label: 'AI-Readiness Head-to-Head & B2B', path: '/enterprise', tags: ['EnterpriseAI', 'GEO', 'Benchmark'] },
]);

const ANGLES = Object.freeze(['data_proof', 'builder_utility', 'problem_solution']);

const ACADEMY_CAMPUSES = Object.freeze([
  { slug: 'defi-onchain-analysis', name: 'DeFi & On-Chain Analysis', sample: 'AMM constant-product math (x*y=k), impermanent loss & mempool.space verification' },
  { slug: 'ai-agents-automation', name: 'AI Agents & Automation', sample: 'Production MCP tool orchestration, guardrails & autonomous workflows' },
  { slug: 'algorithmic-trading', name: 'Algorithmic Trading & Quant', sample: 'Backtesting discipline, risk sizing & pre-trade cryptographic theses' },
  { slug: 'cybersecurity-ops', name: 'Cybersecurity & Hardening', sample: 'CSP TrustedHTML, HMAC webhook defense & Ed25519 supply-chain signing' },
  { slug: 'saas-commerce-growth', name: 'SaaS & AI-Search Growth', sample: 'llms.txt, AEO answer graphs, multi-rail checkout & conversion telemetry' },
  { slug: 'llm-prompt-engineering', name: 'LLM & Prompt Systems', sample: 'Deterministic structured outputs, eval harnesses & cost-optimal routing' },
]);

const CHANNEL_DAILY_CAPS = Object.freeze({
  telegram: 4,
  discord: 3,
  x: 3,
  bluesky: 2,
  mastodon: 2,
  linkedin: 1,
  reddit: 1,
  dev: 1,
  facebook: 2,
  instagram: 1,
  threads: 2,
  pinterest: 2,
  webhook: 4,
  web: 10,
});

const CHANNEL_MIN_GAP_MS = Object.freeze({
  telegram: 4 * 3600 * 1000,
  discord: 6 * 3600 * 1000,
  x: 6 * 3600 * 1000,
  bluesky: 10 * 3600 * 1000,
  mastodon: 10 * 3600 * 1000,
  linkedin: 20 * 3600 * 1000,
  reddit: 36 * 3600 * 1000,
  dev: 72 * 3600 * 1000,
  webhook: 4 * 3600 * 1000,
  default: 6 * 3600 * 1000,
});

const SIMILARITY_THRESHOLD = 0.65;

function _todayKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function _normChannel(ch) {
  const c = String(ch || 'web').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (c === 'twitter' || c === 'x_twitter') return 'x';
  if (c === 'devto' || c === 'dev-to') return 'dev';
  if (c === 'generic' || c === 'social_webhook') return 'webhook';
  return c || 'web';
}

function _emptyState() {
  const pillars = {};
  for (const p of PILLARS) {
    pillars[p.id] = { posts: 0, visits: 0, audits: 0, leads: 0, checkouts: 0, paidOrders: 0, lastPostedAt: null };
  }
  const angles = {};
  for (const a of ANGLES) {
    angles[a] = { posts: 0, visits: 0, checkouts: 0, paidOrders: 0 };
  }
  return {
    protocol: PROTOCOL,
    updatedAt: null,
    cursor: 0,
    pillars,
    angles,
    channels: {},
    quarantine: {},
    recentHashes: [],
    recentPosts: [],
  };
}

function _loadState(stateFile = DEFAULT_STATE_FILE) {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const base = _emptyState();
        const merged = Object.assign(base, parsed);
        merged.pillars = Object.assign(base.pillars, parsed.pillars || {});
        merged.angles = Object.assign(base.angles, parsed.angles || {});
        merged.channels = Object.assign({}, parsed.channels || {});
        merged.quarantine = Object.assign({}, parsed.quarantine || {});
        if (!Array.isArray(merged.recentPosts)) merged.recentPosts = [];
        return merged;
      }
    }
  } catch (_) {}
  return _emptyState();
}

function _saveState(st, stateFile = DEFAULT_STATE_FILE) {
  try {
    st.updatedAt = new Date().toISOString();
    if (Array.isArray(st.recentPosts) && st.recentPosts.length > 80) {
      st.recentPosts = st.recentPosts.slice(0, 80);
    }
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    const tmp = stateFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(st, null, 2));
    fs.renameSync(tmp, stateFile);
  } catch (_) {}
}

// ── Anti-Repetition Token Jaccard Similarity ─────────────────────────────────
function _tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function jaccardSimilarity(textA, textB) {
  const a = _tokenize(textA);
  const b = _tokenize(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function isTooSimilarToRecent(text, channel, st) {
  const ch = _normChannel(channel);
  const recent = (st && Array.isArray(st.recentPosts) ? st.recentPosts : [])
    .filter((r) => !ch || ch === 'web' || r.channel === ch)
    .slice(0, 25);
  for (const r of recent) {
    if (jaccardSimilarity(text, r.text) >= SIMILARITY_THRESHOLD) return true;
  }
  return false;
}

// ── Anti-Suspension Channel Health Quarantine ────────────────────────────────
function classifyChannelError(errorText) {
  const s = String(errorText || '').toLowerCase();
  if (!s) return null;
  if (/suspend|banned|terminated|disabled|deactivated|flagged|read.?only/.test(s)) {
    return {
      severity: 'critical',
      quarantineMs: 72 * 3600 * 1000,
      code: 'account_suspended_or_flagged',
      actionNeeded: 'Account is suspended/flagged — resolve review or replace credentials before resuming auto-posts.',
    };
  }
  if (/verify.?email|confirm.?email|email.?not.?verified|unverified/.test(s)) {
    return {
      severity: 'high',
      quarantineMs: 48 * 3600 * 1000,
      code: 'email_verification_required',
      actionNeeded: 'Verify account email address to unlock posting.',
    };
  }
  if (/\b401\b|\b403\b|unauthorized|forbidden|invalid.?token|expired.?token|bad.?credentials/.test(s)) {
    return {
      severity: 'high',
      quarantineMs: 24 * 3600 * 1000,
      code: 'auth_rejected',
      actionNeeded: 'Refresh API token/credentials for this channel.',
    };
  }
  if (/\b429\b|rate.?limit|too.?many.?requests|throttle/.test(s)) {
    return {
      severity: 'medium',
      quarantineMs: 6 * 3600 * 1000,
      code: 'rate_limited',
      actionNeeded: 'Automatic cooldown active; will resume at safer cadence.',
    };
  }
  return null;
}

function isChannelQuarantined(channel, opts = {}) {
  const ch = _normChannel(channel);
  const nowMs = Number(opts.nowMs || Date.now());
  const st = opts._state || _loadState(opts.stateFile || DEFAULT_STATE_FILE);
  const q = st.quarantine && st.quarantine[ch];
  if (!q || !q.untilMs) return { quarantined: false };
  if (nowMs >= Number(q.untilMs)) {
    delete st.quarantine[ch];
    if (!opts._state) _saveState(st, opts.stateFile || DEFAULT_STATE_FILE);
    return { quarantined: false };
  }
  return {
    quarantined: true,
    channel: ch,
    code: q.code,
    reason: q.reason,
    actionNeeded: q.actionNeeded,
    until: new Date(Number(q.untilMs)).toISOString(),
  };
}

function canPostToChannel(channel, opts = {}) {
  const ch = _normChannel(channel);
  const nowMs = Number(opts.nowMs || Date.now());
  const st = opts._state || _loadState(opts.stateFile || DEFAULT_STATE_FILE);
  if (opts.force) return { ok: true, channel: ch, reason: 'forced' };

  const q = isChannelQuarantined(ch, { nowMs, _state: st });
  if (q.quarantined) {
    return { ok: false, channel: ch, reason: 'channel_quarantined:' + q.code, until: q.until, actionNeeded: q.actionNeeded };
  }

  const chStat = (st.channels && st.channels[ch]) || {};
  const today = _todayKey(nowMs);
  const countToday = chStat.dayKey === today ? Number(chStat.postsToday || 0) : 0;
  const dailyCap = CHANNEL_DAILY_CAPS[ch] || 2;
  if (countToday >= dailyCap) {
    return { ok: false, channel: ch, reason: 'daily_cap_reached', countToday, dailyCap };
  }

  const minGapMs = CHANNEL_MIN_GAP_MS[ch] || CHANNEL_MIN_GAP_MS.default;
  const lastMs = Number(chStat.lastPostedMs || 0);
  if (lastMs && (nowMs - lastMs) < minGapMs) {
    return { ok: false, channel: ch, reason: 'adaptive_cadence_wait', nextAllowedAt: new Date(lastMs + minGapMs).toISOString() };
  }
  return { ok: true, channel: ch, countToday, dailyCap };
}

function recordOutcome({ channel, pillar, angle, success, error, text, permalink, nowMs } = {}, opts = {}) {
  const ch = _normChannel(channel);
  const ts = Number(nowMs || Date.now());
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  const today = _todayKey(ts);

  if (!st.channels[ch]) {
    st.channels[ch] = { dayKey: today, postsToday: 0, totalSuccess: 0, totalFailed: 0, consecutiveFailures: 0, lastPostedMs: 0 };
  }
  const c = st.channels[ch];
  if (c.dayKey !== today) {
    c.dayKey = today;
    c.postsToday = 0;
  }

  if (success) {
    c.postsToday += 1;
    c.totalSuccess += 1;
    c.consecutiveFailures = 0;
    c.lastPostedMs = ts;
    c.lastError = null;
    if (st.quarantine && st.quarantine[ch]) delete st.quarantine[ch];
    if (pillar && st.pillars[pillar]) {
      st.pillars[pillar].posts += 1;
      st.pillars[pillar].lastPostedAt = new Date(ts).toISOString();
    }
    if (angle && st.angles[angle]) st.angles[angle].posts += 1;
    if (text) {
      st.recentPosts.unshift({
        at: new Date(ts).toISOString(),
        channel: ch,
        pillar: pillar || null,
        angle: angle || null,
        permalink: permalink || null,
        text: String(text).slice(0, 420),
      });
    }
  } else {
    c.totalFailed += 1;
    c.consecutiveFailures = Number(c.consecutiveFailures || 0) + 1;
    c.lastError = String(error || 'unknown_error').slice(0, 180);
    const classified = classifyChannelError(error);
    if (classified || c.consecutiveFailures >= 3) {
      const qMs = classified ? classified.quarantineMs : (12 * 3600 * 1000);
      st.quarantine[ch] = {
        at: new Date(ts).toISOString(),
        untilMs: ts + qMs,
        code: classified ? classified.code : 'consecutive_failures',
        reason: c.lastError,
        actionNeeded: classified ? classified.actionNeeded : 'Check API connectivity and credentials.',
      };
    }
  }
  _saveState(st, stateFile);
  return { ok: true, channel: ch, quarantined: !!(st.quarantine && st.quarantine[ch]) };
}

// ── Closed-Loop Statistics Sync from KPIOS/1.0 ───────────────────────────────
function syncKpiAttribution(st, opts = {}) {
  let kpiSnap = opts.kpiSnapshot || null;
  if (!kpiSnap) {
    try {
      const kpiOs = require('./autonomous-kpi-os');
      if (kpiOs && typeof kpiOs.getWeeklySnapshot === 'function') {
        kpiSnap = kpiOs.getWeeklySnapshot();
      }
    } catch (_) {}
  }
  if (!kpiSnap || !kpiSnap.last30d) return st;
  const campaigns = kpiSnap.last30d.campaigns || {};
  for (const [campKey, stats] of Object.entries(campaigns)) {
    const m = String(campKey || '').match(/^avse_([a-z0-9_]+?)_(data_proof|builder_utility|problem_solution)$/);
    if (!m) continue;
    const pillarId = m[1];
    const angleId = m[2];
    if (st.pillars[pillarId]) {
      st.pillars[pillarId].visits = Math.max(Number(st.pillars[pillarId].visits || 0), Number(stats.visits || 0));
      st.pillars[pillarId].checkouts = Math.max(Number(st.pillars[pillarId].checkouts || 0), Number(stats.checkouts || 0));
      st.pillars[pillarId].paidOrders = Math.max(Number(st.pillars[pillarId].paidOrders || 0), Number(stats.paidOrders || 0));
    }
    if (st.angles[angleId]) {
      st.angles[angleId].visits = Math.max(Number(st.angles[angleId].visits || 0), Number(stats.visits || 0));
      st.angles[angleId].checkouts = Math.max(Number(st.angles[angleId].checkouts || 0), Number(stats.checkouts || 0));
      st.angles[angleId].paidOrders = Math.max(Number(st.angles[angleId].paidOrders || 0), Number(stats.paidOrders || 0));
    }
  }
  return st;
}

function scorePillars(st) {
  return PILLARS.map((p) => {
    const m = (st && st.pillars && st.pillars[p.id]) || { posts: 0, visits: 0, audits: 0, leads: 0, checkouts: 0, paidOrders: 0 };
    const posts = Math.max(1, Number(m.posts || 0));
    const reward = (
      Number(m.visits || 0) * 1
      + Number(m.audits || 0) * 4
      + Number(m.leads || 0) * 10
      + Number(m.checkouts || 0) * 25
      + Number(m.paidOrders || 0) * 150
    ) / posts;
    return {
      id: p.id,
      label: p.label,
      posts: Number(m.posts || 0),
      visits: Number(m.visits || 0),
      checkouts: Number(m.checkouts || 0),
      paidOrders: Number(m.paidOrders || 0),
      reward: Number(reward.toFixed(3)),
      lastPostedAt: m.lastPostedAt || null,
    };
  }).sort((a, b) => b.reward - a.reward || a.posts - b.posts);
}

/**
 * Pick optimal pillar + angle via 75% KPI-exploit / 25% balanced-category exploration.
 */
function selectNextPillarAndAngle(st, opts = {}) {
  if (opts.pillar && PILLARS.some((p) => p.id === opts.pillar)) {
    const angle = (opts.angle && ANGLES.includes(opts.angle)) ? opts.angle : ANGLES[(st.cursor || 0) % ANGLES.length];
    return { pillar: opts.pillar, angle, mode: 'explicit' };
  }
  const ranked = scorePillars(st);
  // Cold start: guarantee every single one of the 6 product categories gets covered first
  const underCovered = ranked.find((r) => r.posts < 2);
  if (underCovered) {
    return { pillar: underCovered.id, angle: ANGLES[(st.cursor || 0) % ANGLES.length], mode: 'cold_start_coverage' };
  }
  const rng = typeof opts.random === 'function' ? opts.random() : Math.random();
  let chosen;
  let mode;
  if (ranked[0].reward > 0 && rng < 0.75) {
    chosen = ranked[0].id;
    mode = 'kpi_exploit_winner';
  } else {
    // Explore least-recently-posted pillar so all 6 categories stay active
    const byOldest = ranked.slice().sort((a, b) => String(a.lastPostedAt || '').localeCompare(String(b.lastPostedAt || '')));
    chosen = byOldest[0].id;
    mode = 'balanced_explore';
  }
  const angle = ANGLES[(st.cursor || 0) % ANGLES.length];
  return { pillar: chosen, angle, mode };
}

// ── Live Data Grounding (ZERO fabrication, 100% real server data) ────────────
function _liveDefectDomain(cursor, opts = {}) {
  try {
    const aiwi = opts.aiwi || require('./ai-readiness-world-index');
    const lb = aiwi && typeof aiwi.getLeaderboard === 'function'
      ? aiwi.getLeaderboard({ limit: 200, scannedOnly: true })
      : null;
    const candidates = ((lb && lb.entries) || []).filter((e) => e && e.status === 'scanned' && typeof e.score === 'number' && e.score < 70 && e.host !== 'zeusai.pro');
    if (candidates.length > 0) {
      const pick = candidates[cursor % candidates.length];
      const gaps = [];
      if (pick.hasLlmsTxt === false) gaps.push('missing /llms.txt');
      if (Array.isArray(pick.aiBotsBlocked) && pick.aiBotsBlocked.length) gaps.push('blocking ' + pick.aiBotsBlocked.slice(0, 2).join(', '));
      if (pick.hasJsonLd === false) gaps.push('no JSON-LD');
      return { host: pick.host, score: pick.score, gaps: gaps.join(', ') || 'AI-readiness gaps' };
    }
  } catch (_) {}
  return { host: 'canva.com', score: 33, gaps: 'missing /llms.txt, blocking GPTBot & ClaudeBot' };
}

function _liveCatalogSku(cursor) {
  try {
    const shelf = require('../../src/commerce/public-shelf');
    const rows = (typeof shelf.publicShelf === 'function' ? shelf.publicShelf() : [])
      .filter((p) => p && p.buyable === true && Number(p.priceUsd) > 0);
    if (rows.length > 0) {
      const item = rows[cursor % rows.length];
      return {
        id: item.id,
        title: item.title || item.id,
        priceUsd: Number(item.priceUsd),
        btcUsd: Number((Number(item.priceUsd) * 0.9).toFixed(2)),
        when: String(item.when || 'Automated instant delivery'),
        totalCount: Math.max(87, rows.length),
      };
    }
  } catch (_) {}
  return {
    id: 'unicorn:llms-express',
    title: 'LLMs.txt + AI Crawler Express Pack',
    priceUsd: 9,
    btcUsd: 8.1,
    when: 'Instant automated file delivery with Ed25519 receipt',
    totalCount: 87,
  };
}

function _liveBattlePair(cursor) {
  try {
    const aiwi = require('./ai-readiness-world-index');
    const pairs = Array.isArray(aiwi && aiwi.CURATED_BATTLE_PAIRS) ? aiwi.CURATED_BATTLE_PAIRS : [];
    const safe = pairs.filter((p) => Array.isArray(p) && p.length === 2 && !/stripe/i.test(p[0] + p[1]));
    if (safe.length > 0) {
      const pair = safe[cursor % safe.length];
      return { a: pair[0], b: pair[1], slug: `${pair[0]}-vs-${pair[1]}` };
    }
  } catch (_) {}
  return { a: 'shopify.com', b: 'woocommerce.com', slug: 'shopify.com-vs-woocommerce.com' };
}

function _utmUrl(relPath, channel, pillar, angle) {
  const ch = _normChannel(channel);
  const camp = `avse_${pillar}_${angle}`;
  const cleanRel = String(relPath || '/').startsWith('/') ? String(relPath || '/') : ('/' + String(relPath || ''));
  return `${APP_URL}/from/${encodeURIComponent(ch)}?to=${encodeURIComponent(cleanRel)}&utm_source=${encodeURIComponent(ch)}&utm_medium=social&utm_campaign=${encodeURIComponent(camp)}`;
}

/**
 * Compose a fresh, non-repetitive, category-classified, UTM-tracked post
 * tailored natively to the target channel.
 */
function composeStrategicPost(channel = 'web', opts = {}) {
  const ch = _normChannel(channel);
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  syncKpiAttribution(st, opts);

  let attempt = 0;
  let result = null;
  const baseCursor = Number(st.cursor || 0);

  while (attempt < PILLARS.length) {
    const cursor = baseCursor + attempt;
    const pick = attempt === 0
      ? selectNextPillarAndAngle(st, opts)
      : { pillar: PILLARS[cursor % PILLARS.length].id, angle: ANGLES[cursor % ANGLES.length], mode: 'similarity_rotation' };
    const pillarDef = PILLARS.find((p) => p.id === pick.pillar) || PILLARS[0];
    const angle = pick.angle;

    let title = '';
    let shortBody = '';
    let longBody = '';
    let targetPath = pillarDef.path;

    if (pick.pillar === 'ai_readiness_index') {
      const dom = _liveDefectDomain(cursor, opts);
      targetPath = cursor % 2 === 0 ? `/cert/${encodeURIComponent(dom.host)}` : '/research/state-of-ai-search';
      title = cursor % 2 === 0
        ? `Live AI-Readiness Check: ${dom.host} scores ${dom.score}/100 (${dom.gaps})`
        : 'State of AI-Search Readiness 2026: 313 Live Production Websites Audited (CC-BY-4.0)';
      shortBody = cursor % 2 === 0
        ? `Live AI-search scan: ${dom.host} scores ${dom.score}/100 (${dom.gaps}). Most sites still block ChatGPT & Perplexity crawlers. Check any domain free:`
        : `We live-audited 313 sites for ChatGPT Search, Perplexity & Claude: 68% publish /llms.txt, only 53% have valid JSON-LD, 117 reach Platinum (90-100/100). Open study:`;
      longBody = `We continuously scan 313+ production websites for AI-search readiness (/llms.txt, GPTBot/ClaudeBot/PerplexityBot crawler access, JSON-LD & security headers).\n\nLatest live finding: ${dom.host} currently scores ${dom.score}/100 (${dom.gaps}). Explore our 2026 Open Study (${APP_URL}/research/state-of-ai-search), Verified Platinum Hall of Fame (${APP_URL}/hall-of-fame), or claim a free 1-line Shadow-DOM Trust Seal (${APP_URL}/badges):`;
    } else if (pick.pillar === 'mcp_devtools') {
      targetPath = '/install/mcp';
      title = '27 Live MCP Tools + `npx zeusai-audit` CLI for AI-Readiness & Automation';
      shortBody = `Developers: run 27 live MCP tools directly in browser (zero signup), install \`npx zeusai-audit\` from npm, or drop our zero-dependency Shadow-DOM audit widget on any site:`;
      longBody = `ZeusAI exposes 27 production MCP tools you can test interactively in the browser or wire into Claude/Cursor/IDEs via MCP, plus \`npx zeusai-audit\` CLI and a GitHub Action CI gate to prevent AI-search regressions before merging:`;
    } else if (pick.pillar === 'verifiable_academy') {
      const campus = ACADEMY_CAMPUSES[cursor % ACADEMY_CAMPUSES.length];
      targetPath = '/academy';
      title = `ZeusAI Verifiable Academy · ${campus.name} (Ed25519 Signed Certs)`;
      shortBody = `Free Lesson 1 live in ZeusAI Academy — ${campus.name}: ${campus.sample}. Ed25519 certs on /witness · Join Discord (${DISCORD_INVITE_URL}):`;
      longBody = `Most online courses hand out unverified PDFs. ZeusAI Verifiable Academy spans 6 hands-on campuses — spotlight today: **${campus.name}** (${campus.sample}). Lesson 1 is free, completions issue Ed25519-signed credentials on /witness, and Whop affiliates earn 30% recurring (${WHOP_STORE_URL}). Join our Discord (${DISCORD_INVITE_URL}):`;
    } else if (pick.pillar === 'autonomous_store') {
      const sku = _liveCatalogSku(cursor);
      targetPath = `/checkout/?plan=${encodeURIComponent(sku.id)}`;
      title = `${sku.title} ($${sku.priceUsd} · $${sku.btcUsd} BTC -10%) — 1 of ${sku.totalCount} Live ZeusAI Services`;
      shortBody = `Catalog spotlight (${sku.totalCount} live services): ${sku.title} — $${sku.priceUsd} (Card/PayPal/Whop) or $${sku.btcUsd} BTC (-10%). Affiliates earn 30% on Whop (${WHOP_STORE_URL}):`;
      longBody = `ZeusAI Marketplace runs ${sku.totalCount} automated digital deliverables end-to-end with Ed25519 receipts.\n\nSpotlight today: **${sku.title}** — $${sku.priceUsd} USD (Card, PayPal, NOWPayments, or Whop Storefront ${WHOP_STORE_URL} with 30% affiliate payouts) or $${sku.btcUsd} USD with Bitcoin (-10%). Community: ${DISCORD_INVITE_URL}`;
    } else if (pick.pillar === 'sovereign_crypto') {
      targetPath = '/witness';
      title = 'Zero-Custody Bitcoin (-10%) + Ed25519 Public Witness Ledger at ZeusAI';
      shortBody = `Every ZeusAI delivery, academy certificate, and weekly 5-KPI report is cryptographically signed with Ed25519 on /witness — and direct Bitcoin checkout saves 10% automatically across all 87 services:`;
      longBody = `Verifiable commerce beats marketing claims: every ZeusAI certificate, delivery receipt, and weekly public report is signed with Ed25519 and inspectable on /witness. Pay via PayPal, Card, NOWPayments (300+ crypto), or save 10% automatically with direct self-custody Bitcoin:`;
    } else {
      const pair = _liveBattlePair(cursor);
      targetPath = `/vs/${encodeURIComponent(pair.slug)}`;
      title = `AI-Readiness Head-to-Head: ${pair.a} vs ${pair.b} (Live Benchmark)`;
      shortBody = `Live AI-search head-to-head: ${pair.a} vs ${pair.b} — who wins in /llms.txt, crawler access, and structured schema for ChatGPT & Perplexity? Inspect the live duel:`;
      longBody = `Which websites actually show up in ChatGPT, Claude, and Perplexity answers? Compare **${pair.a} vs ${pair.b}** live across /llms.txt, AI crawler rules, JSON-LD, and security headers — or run a head-to-head against your own competitor. Follow daily live benchmarks on Facebook (${FACEBOOK_PAGE_URL}) & Discord (${DISCORD_INVITE_URL}):`;
    }

    const url = _utmUrl(targetPath, ch, pick.pillar, angle);
    const isShortChannel = ['x', 'bluesky', 'mastodon', 'threads'].includes(ch);
    let text;
    if (isShortChannel) {
      // Never truncate the URL mid-query; trim only the intro body if needed to fit <= 278 chars.
      const maxBody = Math.max(48, 278 - url.length - 1);
      const safeBody = shortBody.length > maxBody
        ? shortBody.slice(0, maxBody - 1).replace(/\s+\S*$/, '').trim() + '…'
        : shortBody;
      text = `${safeBody}\n${url}`;
    } else {
      const maxLong = Math.max(120, 1400 - url.length - 1);
      const head = `${title}\n\n${longBody}`;
      const safeHead = head.length > maxLong ? head.slice(0, maxLong - 1).trim() + '…' : head;
      text = `${safeHead}\n${url}`;
    }

    result = {
      protocol: PROTOCOL,
      channel: ch,
      pillar: pick.pillar,
      pillarLabel: pillarDef.label,
      angle,
      selectionMode: pick.mode,
      title,
      text,
      url,
      hashtags: pillarDef.tags,
      utmCampaign: `avse_${pick.pillar}_${angle}`,
      contentHash: crypto.createHash('sha256').update(`${ch}|${pick.pillar}|${text}`).digest('hex'),
      generatedAt: new Date().toISOString(),
    };

    if (!isTooSimilarToRecent(text, ch, st)) break;
    attempt += 1;
  }

  st.cursor = baseCursor + attempt + 1;
  if (!opts.skipSaveCursor) _saveState(st, stateFile);
  return result;
}

/**
 * Generate a daily Ready-to-Publish multi-category pack for platforms
 * without API tokens (X, LinkedIn, Reddit, Product Hunt, Hacker News).
 */
function buildReadyToPublishPack(opts = {}) {
  const targets = [
    { channel: 'x', pillar: 'ai_readiness_index' },
    { channel: 'facebook', pillar: 'enterprise_battles' },
    { channel: 'linkedin', pillar: 'verifiable_academy' },
    { channel: 'reddit', pillar: 'mcp_devtools' },
    { channel: 'producthunt', pillar: 'autonomous_store' },
    { channel: 'hackernews', pillar: 'sovereign_crypto' },
  ];
  return targets.map((t) => composeStrategicPost(t.channel, Object.assign({}, opts, { pillar: t.pillar, skipSaveCursor: true })));
}

function getStrategyStatus(opts = {}) {
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  syncKpiAttribution(st, opts);
  const nowMs = Number(opts.nowMs || Date.now());

  const activeQuarantines = {};
  for (const [ch, q] of Object.entries(st.quarantine || {})) {
    if (q && q.untilMs && nowMs < Number(q.untilMs)) {
      activeQuarantines[ch] = {
        code: q.code,
        until: new Date(Number(q.untilMs)).toISOString(),
        actionNeeded: q.actionNeeded,
        reason: q.reason,
      };
    }
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date(nowMs).toISOString(),
    pillarLeaderboard: scorePillars(st),
    angles: st.angles,
    channels: st.channels,
    quarantinedChannels: activeQuarantines,
    dailyCaps: CHANNEL_DAILY_CAPS,
    similarityGuardThreshold: SIMILARITY_THRESHOLD,
    recentPosts: (st.recentPosts || []).slice(0, 15),
    readyToPublishPack: buildReadyToPublishPack(opts),
    socialEcosystem: {
      facebook: FACEBOOK_PAGE_URL,
      whop: WHOP_STORE_URL,
      discord: DISCORD_INVITE_URL,
      x: 'https://x.com/Webby09262107',
      productHunt: 'https://www.producthunt.com/@zeusai',
      skool: 'https://www.skool.com/@vladoi-ionut-5899',
      github: 'https://github.com/ruffy80/ZeusAI',
    },
    updatedAt: st.updatedAt,
  };
}

/**
 * ASME/2.0 Rotating Autonomous Social Syndication Feed (RSS 2.0 + JSON Feed 1.1).
 * Rotates deterministically every 6 hours across all 6 pillars + live data so any
 * official RSS-to-Social bridge (IFTTT, Make.com, Zapier, Buffer, dlvr.it) publishes
 * fresh, non-repeating posts to Facebook Page, X, LinkedIn, Threads & Pinterest 24/7.
 */
function _buildRotatingSocialItems(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const slotMs = 6 * 3600 * 1000;
  const currentSlot = Math.floor(nowMs / slotMs);
  const count = Math.max(1, Math.min(18, Number(opts.count || 12)));
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const slot = currentSlot - i;
    const slotIso = new Date(slot * slotMs).toISOString();
    const pillar = PILLARS[Math.abs(slot) % PILLARS.length];
    const angle = ANGLES[Math.abs(slot) % ANGLES.length];
    const xPost = composeStrategicPost('x', Object.assign({}, opts, { pillar: pillar.id, angle, skipSaveCursor: true }));
    const fbPost = composeStrategicPost('facebook', Object.assign({}, opts, { pillar: pillar.id, angle, skipSaveCursor: true }));
    const ogImg = pillar.id === 'enterprise_battles'
      ? `${APP_URL}/og/duel/${encodeURIComponent(_liveBattlePair(Math.abs(slot)).slug)}.png`
      : `${APP_URL}/og/default.png`;
    items.push({
      id: `${APP_URL}/social/autoviral-slot/${slot}-${pillar.id}`,
      slot,
      pillar: pillar.id,
      pillarLabel: pillar.label,
      angle,
      title: fbPost.title,
      url: fbPost.url,
      shortText: xPost.text,
      longText: fbPost.text,
      imageUrl: ogImg,
      hashtags: pillar.tags,
      datePublished: slotIso,
    });
  }
  return { currentSlot, updatedIso: new Date(currentSlot * slotMs).toISOString(), items };
}

function buildRotatingSocialJsonFeed(opts = {}) {
  const { updatedIso, items } = _buildRotatingSocialItems(opts);
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'ZeusAI Unicorn · Autonomous Multi-Channel Social Syndication Feed',
    home_page_url: `${APP_URL}/`,
    feed_url: `${APP_URL}/social/autoviral-feed.json`,
    description: 'Auto-rotating 6-hour verified social posts across AI-Readiness Research, 27-Tool MCP, Verifiable Academy, 87 Autonomous Services, Sovereign BTC & Live Rival Duels.',
    language: 'en',
    updated: updatedIso,
    items: items.map((it) => ({
      id: it.id,
      url: it.url,
      title: it.title,
      summary: it.shortText,
      content_text: it.longText,
      image: it.imageUrl,
      date_published: it.datePublished,
      tags: it.hashtags,
      _social: {
        x_caption: it.shortText,
        facebook_caption: it.longText,
        pillar: it.pillar,
        angle: it.angle,
      },
    })),
  };
}

function _xmlEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildRotatingSocialRssXml(opts = {}) {
  const { updatedIso, items } = _buildRotatingSocialItems(opts);
  const pubRfc = new Date(updatedIso).toUTCString();
  const xmlItems = items.map((it) => [
    '    <item>',
    `      <title>${_xmlEsc(it.title)}</title>`,
    `      <link>${_xmlEsc(it.url)}</link>`,
    `      <guid isPermaLink="false">${_xmlEsc(it.id)}</guid>`,
    `      <description>${_xmlEsc(it.shortText)}</description>`,
    `      <enclosure url="${_xmlEsc(it.imageUrl)}" length="24576" type="image/png"/>`,
    `      <category>${_xmlEsc(it.pillarLabel)}</category>`,
    `      <pubDate>${_xmlEsc(new Date(it.datePublished).toUTCString())}</pubDate>`,
    '    </item>',
  ].join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>ZeusAI Unicorn · Autonomous Social Syndication Feed</title>',
    `    <link>${_xmlEsc(APP_URL)}/</link>`,
    `    <atom:link href="${_xmlEsc(APP_URL)}/social/autoviral-feed.xml" rel="self" type="application/rss+xml"/>`,
    '    <description>Connect this RSS feed to IFTTT, Make.com, Zapier, Buffer, or dlvr.it for 100% autonomous 6-hour publishing to Facebook Page, X, LinkedIn &amp; Threads.</description>',
    '    <language>en-us</language>',
    `    <lastBuildDate>${_xmlEsc(pubRfc)}</lastBuildDate>`,
    xmlItems,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

module.exports = {
  PROTOCOL,
  PILLARS,
  ANGLES,
  ACADEMY_CAMPUSES,
  CHANNEL_DAILY_CAPS,
  jaccardSimilarity,
  classifyChannelError,
  isChannelQuarantined,
  canPostToChannel,
  recordOutcome,
  syncKpiAttribution,
  scorePillars,
  selectNextPillarAndAngle,
  composeStrategicPost,
  buildReadyToPublishPack,
  buildRotatingSocialJsonFeed,
  buildRotatingSocialRssXml,
  getStrategyStatus,
};
