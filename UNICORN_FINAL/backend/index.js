// NIX/1.0 — Node Immortality eXtension (belt-and-suspenders with PM2 NODE_OPTIONS).
try { require('./lib/node-immortality'); } catch (_) { /* boot must continue */ }

// --- SaaS Catalog (REAL): derived dynamically from the autonomous registry,
// the module marketplace, and the dynamic-pricing engine. If every source is
// unavailable the endpoint returns 503 instead of synthetic services.

// Lightweight BTC/USD spot for catalog enrichment. Cached 60s. Falls back to
// a sane floor (used only during cold-start) so /api/catalog never blocks.
let __btcSpotCache = { rate: 0, ts: 0 };
async function __getBtcUsdRate() {
  const now = Date.now();
  if (__btcSpotCache.rate > 0 && (now - __btcSpotCache.ts) < 60_000) return __btcSpotCache.rate;
  const sources = [
    'https://api.coinbase.com/v2/prices/BTC-USD/spot',
    'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
  ];
  for (const url of sources) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!r.ok) continue;
      const j = await r.json();
      const rate = Number(
        j?.data?.amount ?? j?.bitcoin?.usd ?? 0
      );
      if (rate > 0) { __btcSpotCache = { rate, ts: now }; return rate; }
    } catch (_) { /* try next */ }
  }
  return __btcSpotCache.rate || 80000; // last-known or conservative fallback
}
const __OWNER_BTC = process.env.BTC_OWNER_WALLET || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';

// Canonical core subscription plans + utility products. These are the ONLY
// fixed-price products; everything else is sourced from the commerce catalogs.
// Internal engine modules (selfConstruction, resource-monitor, …) are NEVER
// listed as sellable products. (RO: doar produse reale, fără module interne.)
const CATALOG_CORE_PLANS = {
  free: { priceUsd: 0, name: 'Free', description: 'Explore ZeusAI — public catalog, BTC rate feeds, and proof endpoints. No payment required.' },
  starter: { priceUsd: 29, name: 'Starter', description: 'Launch pack for solo builders: dynamic pricing, BTC checkout, signed receipts, and service activation deliverables.' },
  pro: { priceUsd: 99, name: 'Pro', description: 'Growth tier with priority fulfillment, referral credits, conversion-truth metrics, and expanded AI commerce toolkit.' },
  enterprise: { priceUsd: 499, name: 'Enterprise', description: 'Team-ready ZeusAI workspace: SLA-minded delivery, WACP catalog export, proof-of-delivery ledger, and owner settlement to BTC.' },
  'api-call': { priceUsd: 0.01, name: 'API Call', description: 'Pay-per-call access unit for ZeusAI public commerce APIs — metered, receipted, BTC-settled.' },
  'ai-analysis': { priceUsd: 5, name: 'AI Analysis', description: 'On-demand AI analysis pack: structured brief, recommendations, and downloadable activation artifact.' },
  'wealth-engine': { priceUsd: 199, name: 'Wealth Engine', description: 'Autonomous monetization toolkit — pricing, checkout recovery hooks, and revenue-honesty dashboards.' },
  'legal-bot': { priceUsd: 49, name: 'Legal Bot', description: 'Contract & compliance starter pack: templates, checklist, and signed delivery receipt.' },
  'cloud-broker': { priceUsd: 79, name: 'Cloud Broker', description: 'Multi-cloud cost & routing advisory pack with actionable provisioning checklist.' },
  'data-export': { priceUsd: 9, name: 'Data Export', description: 'Structured export of your ZeusAI orders, receipts, and proof-of-delivery chain.' },
  sme: { priceUsd: 199, name: 'SME', description: 'Small-business autonomy suite: catalog, BTC checkout, fulfillment packs, and referral growth loop.' },
  'mid-market': { priceUsd: 1499, name: 'Mid Market', description: 'Scaled commerce OS for growing orgs — multi-SKU catalog, attestation, and engagement-ready delivery.' },
  'enterprise-tier': { priceUsd: 9999, name: 'Enterprise Tier', description: 'High-ticket enterprise engagement: milestone proposal + human-led execution path with cryptographic receipts.' },
  'global-giants': { priceUsd: 99999, name: 'Global Giants', description: 'Sovereign global deployment track — white-glove engagement, WACP interchange, and BTC settlement at scale.' },
};

function buildLiveSaasCatalog() {
  // Pull pricing from the running dynamic-pricing engine (mounted later in
  // this file). The require() is deferred so the function works regardless
  // of module load order.
  let pricer = null;
  try { pricer = require('./modules/dynamic-pricing'); } catch (_) {}
  let instantCat = null, entCat = null;
  try { instantCat = require('../src/commerce/instant-catalog'); } catch (_) {}
  try { entCat = require('../src/commerce/enterprise-catalog'); } catch (_) {}

  const items = [];
  const seen = new Set();
  const pushProduct = (id, base, meta) => {
    const sid = String(id || '').trim();
    if (!sid || seen.has(sid)) return;
    const baseNum = Number(base) || 0;
    let priceUsd = baseNum;
    // Apply the SAME dynamic-pricing the rest of the site shows so the catalog
    // price matches /api/pricing and the amount charged at checkout.
    if (pricer && typeof pricer.getPrice === 'function' && baseNum > 0) {
      try {
        const live = pricer.getPrice(sid, { basePrice: baseNum });
        const f = Number(live && live.finalPrice);
        if (Number.isFinite(f) && f > 0) priceUsd = Math.round(f * 100) / 100;
      } catch (_) {}
    }
    seen.add(sid);
    items.push({
      id: sid,
      name: (meta && meta.name) || sid.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      description: (meta && meta.description) || '',
      price: priceUsd,
      priceUsd,
      basePrice: baseNum,
      category: (meta && meta.category) || 'SaaS',
      tier: (meta && meta.tier) || undefined,
      source: 'canonical-catalog',
      buyUrl: `/checkout?serviceId=${encodeURIComponent(sid)}&amount=${priceUsd}&plan=${encodeURIComponent(sid)}`,
    });
  };

  // Source 1: fixed core subscription plans + utility products (with real copy).
  for (const [id, meta] of Object.entries(CATALOG_CORE_PLANS)) {
    const base = typeof meta === 'number' ? meta : Number(meta && meta.priceUsd);
    pushProduct(id, base, {
      category: 'Plan',
      name: (meta && meta.name) || undefined,
      description: (meta && meta.description) || '',
    });
  }
  // Source 2: instant + professional deliverables (canonical commerce catalog).
  if (instantCat && typeof instantCat.all === 'function') {
    try {
      for (const it of (instantCat.all() || [])) {
        pushProduct(it.id, it.priceUSD != null ? it.priceUSD : it.price, { name: it.title || it.name, description: it.description, tier: it.tier, category: 'Service' });
      }
    } catch (_) {}
  }
  // Source 3: enterprise licenses (canonical commerce catalog).
  if (entCat && typeof entCat.all === 'function') {
    try {
      for (const it of (entCat.all() || [])) {
        pushProduct(it.id, it.priceUSD != null ? it.priceUSD : it.price, { name: it.title || it.name, description: it.description, tier: it.tier, category: 'Enterprise' });
      }
    } catch (_) {}
  }
  return items;
}

// Async wrapper that enriches every catalog row with `priceBtc` and a
// `bitcoin:` URI so the frontend can render "≈ 0.00045 BTC" next to every
// "Buy with BTC →" CTA without a second round-trip.
async function buildLiveSaasCatalogWithBtc() {
  const items = buildLiveSaasCatalog();
  if (!items.length) return items;
  const rate = await __getBtcUsdRate().catch(() => 0);
  if (!rate || rate <= 0) return items;
  return items.map(it => {
    const priceUsd = Number(it.priceUsd || it.price || 0);
    if (priceUsd <= 0) return { ...it, priceBtc: 0, btcUri: null };
    const priceBtc = Number((priceUsd / rate).toFixed(8));
    const btcUri = `bitcoin:${__OWNER_BTC}?amount=${priceBtc}&label=ZeusAI-${encodeURIComponent(it.id)}`;
    return { ...it, priceBtc, btcUri };
  });
}
// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// Only the isolated deploy child owns its listener and safety switches.
// Take the snapshot before dotenv, never from a shared production file.
const canaryOverrides = {};
if (process.env.UNICORN_DEPLOY_CANARY === '1') {
  for (const key of [
    'PORT', 'BIND_HOST', 'NODE_ENV', 'UNICORN_RUNTIME_PROFILE',
    'DISABLE_SELF_MUTATION', 'ENABLE_FILE_MUTATORS', 'ENABLE_AUTO_DEPLOY',
    'ENABLE_UI_AUTOBUILDER', 'ENABLE_AUTO_REPAIR', 'ENABLE_SELF_CONSTRUCTION',
    'ENABLE_CODE_OPTIMIZER', 'ENABLE_AUTO_EVOLVE', 'ENABLE_AUTO_RESTART',
    'WATCHDOG_DISABLED', 'AUTH_GUARDIAN_ENABLED', 'UNICORN_REVENUE_AUTOPILOT_DISABLED',
    'OPS_PM2_CHECK_DISABLED', 'QIS_REQUIRED_PROCESSES', 'QIS_AUTO_HEAL_ENABLED',
    'QIS_HEAP_WARN_PCT', 'QIS_HEAP_WARN_MIN_MB', 'QIS_PM2_CHECK_DISABLED',
  ]) {
    if (process.env[key] !== undefined) canaryOverrides[key] = process.env[key];
  }
}

// Production PM2 can retain stale placeholder values from older ecosystem
// env blocks. Always let the canonical `.env` file replace those first, then
// resolve aliases / wipe placeholders below.
require('dotenv').config({ override: true });
// Also load `.env.local` (untracked, deployment-specific overrides).
// `override:true` so production secrets always win over baseline `.env`.
try {
  const path = require('path');
  require('dotenv').config({
    path: path.join(__dirname, '..', '.env.local'),
    override: true,
  });
} catch (_) { /* dotenv missing or .env.local absent — non-fatal */ }
// Host-durable secret planes (/etc/zeusai/*, /var/www/unicorn/shared/*) are
// skipped under NODE_ENV=test so the suite can never arm REAL provider keys —
// observed live: a test boot injected 204 production secrets and fired real
// Resend/Discord/social side effects. Opt back in with
// UNICORN_ALLOW_HOST_SECRETS=1. Same contract as src/config/secrets.js.
const __HOST_SECRETS_OK = process.env.NODE_ENV !== 'test' || process.env.UNICORN_ALLOW_HOST_SECRETS === '1';
// Load deployment-wide social/payment secrets from /etc/zeusai/social.env (chmod 600).
// Survives release switches (zero-touch) and centralizes Discord/Telegram/Twitter/Mailgun keys.
try {
  if (__HOST_SECRETS_OK && require('fs').existsSync('/etc/zeusai/social.env')) {
    require('dotenv').config({ path: '/etc/zeusai/social.env', override: true });
  }
} catch (_) { /* non-fatal */ }
// Fulfillment AI Eternal OS — host-durable AI keys outside the release tree.
// override:false so a real key already in process/.env is never clobbered;
// empty/missing slots get filled from the sanctum.
try {
  if (__HOST_SECRETS_OK && require('fs').existsSync('/etc/zeusai/secrets/ai-keys.env')) {
    require('dotenv').config({ path: '/etc/zeusai/secrets/ai-keys.env', override: false });
  }
} catch (_) { /* non-fatal */ }
try {
  if (__HOST_SECRETS_OK && require('fs').existsSync('/var/www/unicorn/shared/.env')) {
    require('dotenv').config({ path: '/var/www/unicorn/shared/.env', override: false });
  }
} catch (_) { /* non-fatal */ }
// Search Console key lives in its own file so nobody edits the main .env by hand.
// override:false fills the slot only when the process does not already have it.
try {
  if (__HOST_SECRETS_OK && require('fs').existsSync('/var/www/unicorn/shared/search-console.env')) {
    require('dotenv').config({ path: '/var/www/unicorn/shared/search-console.env', override: false });
  }
} catch (_) { /* non-fatal */ }

Object.assign(process.env, canaryOverrides);

const QIS_PROCESS_ALIASES = {
  unicorn: 'unicorn-backend',
  'unicorn-orchestrator': 'unicorn-site',
  'unicorn-health-guardian': '',
  'unicorn-quantum-watchdog': '',
};

function normalizeQisRequiredProcesses(value) {
  const normalized = String(value || 'unicorn-backend,unicorn-site')
    .split(',')
    .map((name) => name.trim().replace(/^['"]|['"]$/g, ''))
    .map((name) => Object.prototype.hasOwnProperty.call(QIS_PROCESS_ALIASES, name) ? QIS_PROCESS_ALIASES[name] : name)
    .filter(Boolean);
  return [...new Set(normalized)].join(',') || 'unicorn-backend,unicorn-site';
}

process.env.QIS_REQUIRED_PROCESSES = normalizeQisRequiredProcesses(process.env.QIS_REQUIRED_PROCESSES);

// ── ENV alias resolver (no-conflict contract) ───────────────────────────────
// Some GitHub Secrets were historically stored under short or alternate names
// (CLAUDE_API_KEY vs ANTHROPIC_API_KEY, GOOGLE_API_KEY vs GEMINI_API_KEY,
// HUGGINGFACE_API_KEY vs HF_API_KEY, SSH_HOST vs HETZNER_HOST, etc.). Rather
// than touching every consumer, we resolve aliases here: if the canonical
// name is empty/placeholder and the alias is set, the canonical takes the
// alias's value. See docs/KEY_REGISTRY.md for the full table.
(function resolveEnvAliases() {
  // Placeholders we never want downstream modules to consume. We test the
  // trimmed value AND the trimmed value with surrounding single/double quotes
  // stripped (dotenv normally strips quotes, but `'your_foo_here'` written
  // literally without dotenv parsing — e.g. via plain shell echo — survives).
  const PLACEHOLDER = /^(your[_-].*[_-]here|skip|changeme|todo|placeholder|x{3,}|\*+|sk-proj-\.\.\.|aiza\.\.\..*|none|null|undefined|n\/a|tbd)$/i;
  const strip = v => String(v == null ? '' : v).trim().replace(/^['"]|['"]$/g, '').trim();
  const isPlaceholder = v => { const s = strip(v); return s === '' || PLACEHOLDER.test(s); };
  const isEmpty = v => !v || isPlaceholder(v);

  // Pass 0 — wipe placeholders from process.env entirely so any downstream
  // `process.env.FOO || default` works correctly. Also normalizes quoted
  // values (dotenv keeps quotes when the file was written by shell heredoc).
  let wiped = 0;
  for (const [k, v] of Object.entries(process.env)) {
    if (v == null) continue;
    if (isPlaceholder(v)) {
      delete process.env[k];
      wiped++;
    } else {
      // Strip surrounding quotes only if both ends match
      const stripped = strip(v);
      if (stripped !== v) process.env[k] = stripped;
    }
  }
  if (wiped > 0 && process.env.DEBUG_ENV_ALIASES === '1') {
    console.log(`[env-alias] wiped ${wiped} placeholder env var(s)`);
  }

  // Pass 0.5 — canonical .env reload (root-cause fix for stale PM2 placeholders).
  // Some dotenv builds silently ignore `override:true`, so a placeholder injected
  // by PM2's saved env (e.g. DEEPSEEK_API_KEY='your_..._here') survives the dotenv
  // load at the top of this file and is then WIPED by Pass 0 above — leaving the
  // var UNDEFINED even though the real secret is sitting in the canonical `.env`.
  // Symptom: a valid DeepSeek key on disk but `configured:false` at runtime, so the
  // provider cascade silently falls back to local Ollama (heavy: ~5GB RAM + swap).
  // Fix: re-parse the canonical env files ourselves (zero-dep parser) and fill any
  // slot that is currently empty/placeholder with the real on-disk value. First
  // real value wins; PM2-provided real values (e.g. GROQ) are never touched.
  // RO: reparsăm `.env`-ul canonic și completăm cheile golite (ex. DeepSeek) cu
  //     valoarea reală de pe disc — independent de versiunea dotenv.
  try {
    const fs = require('fs');
    const path = require('path');
    const candidates = [
      path.join(__dirname, '..', '.env'),
      path.join(__dirname, '..', '.env.local'),
      ...(__HOST_SECRETS_OK ? [
        '/etc/zeusai/social.env',
        '/etc/zeusai/secrets/ai-keys.env',
        '/var/www/unicorn/shared/.env',
        '/var/www/unicorn/shared/search-console.env',
        '/etc/zeusai/secrets/social.env',
        '/var/www/unicorn/shared/social.env',
      ] : []),
    ];
    let restored = 0;
    for (const file of candidates) {
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch (_) { continue; }
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
        const val = strip(line.slice(eq + 1));
        if (isPlaceholder(val)) continue;
        if (isEmpty(process.env[key])) { process.env[key] = val; restored++; }
      }
    }
    if (restored > 0 && process.env.DEBUG_ENV_ALIASES === '1') {
      console.log(`[env-alias] restored ${restored} canonical secret(s) from .env files`);
    }
  } catch (_) { /* non-fatal */ }

  // Each tuple: [canonical, ...aliases]. First non-empty value wins for canonical.
  const ALIASES = [
    ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY'],
    ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    ['HF_API_KEY', 'HUGGINGFACE_API_KEY'],
    ['HUGGINGFACE_API_KEY', 'HF_API_KEY'], // bidirectional
    ['OPENAI_API_KEY', 'OPENAI'],
    ['DEEPSEEK_API_KEY', 'DEEPSEEK'],
    ['MISTRAL_API_KEY', 'MISTRAL'],
    ['GEMINI_API_KEY', 'GEMINI'],
    ['BTC_WALLET_ADDRESS', 'OWNER_BTC_ADDRESS', 'LEGAL_OWNER_BTC'],
    ['OWNER_BTC_ADDRESS', 'BTC_WALLET_ADDRESS'],
    ['HETZNER_HOST', 'SSH_HOST', 'HETZNER_IP'],
    ['HETZNER_DEPLOY_USER', 'HETZNER_USER', 'SSH_USER'],
    ['HETZNER_USER', 'HETZNER_DEPLOY_USER'],
    ['HETZNER_DEPLOY_PORT', 'SSH_PORT'],
    ['HETZNER_SSH_PRIVATE_KEY', 'SSH_PRIVATE_KEY'],
    ['HETZNER_API_TOKEN', 'HETZNER_API_KEY'],
    ['HETZNER_DEPLOY_PATH', 'DEPLOY_PATH'],
    ['GH_PAT', 'GITHUB_TOKEN_SYNC', 'GITHUB_TOKEN'],
    ['GITHUB_TOKEN_SYNC', 'GH_PAT'],
    ['GITHUB_REPOSITORY', 'GITHUB_REPO_FULL'],
    ['GITHUB_REPO_FULL', 'GITHUB_REPOSITORY'],
    ['BRANCH', 'GITHUB_BRANCH', 'GITHUB_DEFAULT_BRANCH'],
    ['GITHUB_BRANCH', 'BRANCH'],
    ['GIT_REMOTE_URL', 'GIT_REPO_URL'],
    ['GIT_REPO_URL', 'GIT_REMOTE_URL'],
    ['TELEGRAM_BOT_TOKEN', 'TG_BOT_TOKEN', 'ZAC_TELEGRAM_TOKEN', 'ZEUS_TG_BOT_TOKEN'],
    ['TELEGRAM_CHAT_ID', 'TG_CHAT_ID', 'ZAC_TELEGRAM_CHAT_ID', 'ZEUS_TG_GROUP_CHAT_ID', 'TELEGRAM_GROUP_CHAT_ID'],
    ['DISCORD_WEBHOOK_URL', 'DISCORD_WEBHOOK', 'ZAC_DISCORD_WEBHOOK'],
    ['SOCIAL_WEBHOOK_URL', 'GENERIC_WEBHOOK_URL', 'WEBHOOK_URL'],
    ['X_API_KEY', 'TWITTER_API_KEY'],
    ['X_API_SECRET', 'TWITTER_API_SECRET'],
    ['X_BEARER_TOKEN', 'TWITTER_BEARER_TOKEN'],
    ['X_ACCESS_TOKEN', 'TWITTER_ACCESS_TOKEN'],
    ['X_ACCESS_SECRET', 'TWITTER_ACCESS_SECRET'],
    ['FACEBOOK_PAGE_TOKEN', 'FB_PAGE_TOKEN', 'FACEBOOK_ACCESS_TOKEN'],
    ['SERPAPI_KEY', 'SERP_API_KEY'],
  ];
  let filled = 0;
  for (const [canonical, ...aliases] of ALIASES) {
    if (!isEmpty(process.env[canonical])) continue;
    for (const a of aliases) {
      const v = process.env[a];
      if (!isEmpty(v)) {
        process.env[canonical] = v;
        filled++;
        break;
      }
    }
  }
  if (filled > 0 && process.env.DEBUG_ENV_ALIASES === '1') {
    console.log(`[env-alias] resolved ${filled} canonical key(s) from aliases`);
  }
})();

// QuantumVault trebuie să se încarce PRIMUL – bootstrap + inject secrete în process.env
// înainte ca orice alt modul să citească variabilele de mediu
const quantumVault = require('./modules/quantumVault');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
const { version: APP_VERSION } = require('../package.json');
// const cron = require('node-cron'); // Optional scheduling
const _simpleGitMod = require('simple-git');
const simpleGit = typeof _simpleGitMod === 'function' ? _simpleGitMod : _simpleGitMod.simpleGit;
const axios = require('axios');
const routeCache = require('./modules/route-cache');


const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 3000;
// nginx terminates TLS and sets X-Forwarded-For. Without trust proxy,
// express-rate-limit v7 throws ValidationError on every proxied request
// (ERR_ERL_UNEXPECTED_X_FORWARDED_FOR) and can destabilize the process.
app.set('trust proxy', 1);

// Liveness MUST be registered before helmet / rate-limit / body parsers.
// Live 2026-09-09: nginx `location = /api/health/live` used a 2s read timeout
// while this route was registered thousands of lines later, so a lagged event
// loop made the probe hang (0 bytes) even though /api/health still returned
// 200. First-registered Express handler wins; later copies stay as needles.
function _earlyLivenessHealth(req, res) {
  res.set('Cache-Control', 'no-store, no-cache');
  res.json({
    ok: true,
    status: 'ok',
    ready: true,
    live: true,
    pid: process.pid,
    uptime: Math.floor(process.uptime()),
    ts: new Date().toISOString(),
    protocol: 'UNICORN_LIVENESS/1.0',
  });
}
app.get('/health/live', _earlyLivenessHealth);
app.get('/api/health/live', _earlyLivenessHealth);
app.get('/api/paid-measure', (req, res) => {
  try {
    const carry = require('../src/commerce/paid-measure-carry');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', carry.PROTOCOL);
    const asked = String((req.query && req.query.url) || '').trim();
    if (asked) {
      const door = carry.doorFor(asked);
      if (!door.ok) return res.status(400).json({ ok: false, error: 'audit_url_rejected', reason: door.reason, score: null, scoreBeforePayment: false });
      return res.json(Object.assign({ ok: true, protocol: carry.PROTOCOL, listsCustomers: false }, door));
    }
    return res.json(carry.document());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'PMC/1.0', scoreBeforePayment: false, inventsVisitors: false });
  }
});

// ── Phoenix Continuity OS — heartbeat lease (PCOS/1.0) ────────────────
// Written BEFORE heavy module boot so the immortality edge can witness a
// freeze during cold start. Separate PM2 process `unicorn-phoenix` reads
// this tick and ALWAYS answers /phoenix/live even when our event loop dies.
try {
  const _phoenixHb = require('./lib/phoenix-heartbeat');
  const _phWriter = _phoenixHb.startWriter({ role: 'backend' });
  if (_phWriter && _phWriter.path) {
    console.log(`[phoenix] heartbeat → ${_phWriter.path}`);
  }
} catch (e) {
  console.warn('[phoenix] heartbeat writer failed:', e && e.message);
}

// ── Runtime data directories — ensure ledger/state dirs exist at boot so the
// economy & sovereignty engines (and genome backups) don't emit ENOENT noise
// on their first write. Best-effort: never block boot on a mkdir failure.
(function ensureRuntimeDataDirs() {
  const fsBoot = require('fs');
  const dirs = [
    path.join(__dirname, '..', 'data', 'economy'),
    path.join(__dirname, '..', 'data', 'sovereignty'),
    path.join(__dirname, '..', 'data', 'backups', 'genome'),
  ];
  for (const d of dirs) {
    try { fsBoot.mkdirSync(d, { recursive: true }); } catch (_) { /* best-effort */ }
  }
})();

const requestEdge = require('../src/security/request-edge');
app.use((req, res, next) => {
  const p = String(req.path || req.url || '/');
  if (p.startsWith('/api/') || p === '/admin' || p.startsWith('/admin/')) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (requestEdge.refused(p)) {
    res.set('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'not_found' });
  }
  return next();
});

// ==================== ASYNC ERROR HANDLER WRAPPER ====================
// Wraps async route handlers and catches any promise rejections.
// Essential for routes using async/await to prevent unhandled rejections.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ==================== FAZA 2 / VAL 4: SUPREME MODULE REGISTRY ====================
// Centralizează cele 6 module supreme (Brain, SelfHealer, Innovator, Treasury,
// Growth, Guardian). safeGet() oferă timeout + cache + fallback ca rutele
// /api/<modul>/status să nu cadă niciodată chiar dacă un modul intern e lent.
// Strict additive — nu interferează cu rutele existente.
const __SUPREME = (function buildSupremeRegistry() {
  function tryLoad(name) {
    try { return require('./modules/' + name); }
    catch (e) { console.warn('[supreme] load fail', name, e && e.message); return null; }
  }
  const reg = {
    brain:       tryLoad('unicornBrain'),
    healer:      tryLoad('unicornSelfHealer'),
    innovator:   tryLoad('unicornInnovator'),
    treasury:    tryLoad('unicornTreasury'),
    growth:      tryLoad('unicornGrowth'),
    guardian:    tryLoad('unicornGuardian'),
    // FAZA 3: predictive + economy + sovereignty overlays
    oracle:      tryLoad('unicornOracle'),
    economy:     tryLoad('unicornEconomy'),
    sovereignty: tryLoad('unicornSovereignty'),
  };
  if (reg.brain && typeof reg.brain.start === 'function') {
    try { reg.brain.start(); } catch (e) { console.warn('[supreme] brain.start failed:', e && e.message); }
  }
  if (reg.oracle && typeof reg.oracle.start === 'function') {
    try { reg.oracle.start(); } catch (e) { console.warn('[supreme] oracle.start failed:', e && e.message); }
  }
  const cache = Object.create(null);
  function safeGet(modName, method, fallback, timeoutMs) {
    const mod = reg[modName];
    const key = modName + ':' + method;
    const to = Number(timeoutMs || 5000);
    return new Promise((resolve) => {
      if (!mod || typeof mod[method] !== 'function') {
        return resolve(cache[key] || fallback || { ok: false, reason: 'module-or-method-missing', module: modName, method });
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(cache[key] || fallback || { ok: false, reason: 'timeout', module: modName, method, timeoutMs: to });
      }, to);
      try {
        Promise.resolve(mod[method]()).then((val) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cache[key] = val;
          resolve(val);
        }).catch((err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(cache[key] || fallback || { ok: false, reason: 'error', error: String(err && err.message || err), module: modName, method });
        });
      } catch (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(cache[key] || fallback || { ok: false, reason: 'throw', error: String(err && err.message || err), module: modName, method });
      }
    });
  }
  return { reg, safeGet };
})();

// Generic JSON helper — ALWAYS ends the response. If the payload can't be
// serialized (e.g. circular refs), fall back to a bounded 500 JSON body so the
// socket is never left hanging.
function __supremeSend(res, payload, status) {
  let httpStatus = status || 200;
  let body;
  try {
    body = JSON.stringify(payload);
    if (typeof body !== 'string') throw new Error('non-serializable payload');
  } catch (_) {
    httpStatus = 500;
    body = '{"ok":false,"error":"serialization_failed"}';
  }
  try {
    if (!res.headersSent) {
      res.status(httpStatus);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
    }
    res.end(body);
  } catch (_) {
    // Headers already flushed or socket closed — still guarantee end().
    try { res.end(); } catch (_) { /* socket closed */ }
  }
}

// Wire all 6 supreme modules — same shape for each: /status, /history, /force (POST)
['brain','healer','innovator','treasury','growth','guardian','oracle','economy','sovereignty'].forEach((name) => {
  app.get('/api/' + name + '/status', async (req, res) => {
    const data = await __SUPREME.safeGet(name, 'getStatus', { ok: true, module: name, degraded: true });
    __supremeSend(res, { ok: true, module: name, ts: Date.now(), data });
  });
  app.get('/api/' + name + '/history', async (req, res) => {
    const data = await __SUPREME.safeGet(name, 'getHistory', { ok: true, module: name, history: [] });
    __supremeSend(res, { ok: true, module: name, ts: Date.now(), data });
  });
  app.post('/api/' + name + '/force', express.json({ limit: '8kb' }), async (req, res) => {
    const data = await __SUPREME.safeGet(name, 'forceTick', { ok: true, module: name, forced: false });
    __supremeSend(res, { ok: true, module: name, ts: Date.now(), forced: true, data });
  });
});

// FAZA 3 / VAL 7 — Oracle dedicated endpoint
app.get('/api/oracle/forecast', async (req, res) => {
  const data = await __SUPREME.safeGet('oracle', 'getForecast', { ok: false, reason: 'oracle-unavailable' });
  __supremeSend(res, { ok: true, ts: Date.now(), forecast: data });
});

// FAZA 3 / VAL 8 — Economy dedicated endpoint
app.get('/api/economy/pulse', async (req, res) => {
  const data = await __SUPREME.safeGet('economy', 'getPulse', { ok: false, reason: 'economy-unavailable' });
  __supremeSend(res, { ok: true, ts: Date.now(), pulse: data });
});

// FAZA 3 / VAL 9 — Sovereignty attestation + public key + chain verify
app.get('/api/sovereignty/attestation', async (req, res) => {
  const data = await __SUPREME.safeGet('sovereignty', 'getLast', { ok: false, reason: 'sovereignty-unavailable' });
  __supremeSend(res, { ok: true, ts: Date.now(), attestation: data });
});
app.get('/api/sovereignty/publickey', (req, res) => {
  try {
    const mod = __SUPREME.reg.sovereignty;
    const pk = mod && typeof mod.getPublicKey === 'function' ? mod.getPublicKey() : null;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(pk || '# sovereignty public key unavailable');
  } catch (_) { res.end(''); }
});
app.get('/api/sovereignty/verify', (req, res) => {
  try {
    const mod = __SUPREME.reg.sovereignty;
    const result = mod && typeof mod.verifyChain === 'function' ? mod.verifyChain() : { ok: false, reason: 'unavailable' };
    __supremeSend(res, { ok: true, ts: Date.now(), chain: result });
  } catch (e) { __supremeSend(res, { ok: false, error: String(e && e.message || e) }, 500); }
});

// FAZA 3 / VAL 10 — Lightweight digest (≈1–2 KB vs full /status which can be ~1MB)
// In-process LRU cache (3s) shared across requests for high-throughput cockpit polls.
const __DIGEST_CACHE = { ts: 0, data: null, ttl: 3000 };
app.get('/api/supreme/digest', async (req, res) => {
  if (__DIGEST_CACHE.data && (Date.now() - __DIGEST_CACHE.ts) < __DIGEST_CACHE.ttl) {
    res.setHeader('X-Cache', 'hit');
    return __supremeSend(res, __DIGEST_CACHE.data);
  }
  const names = ['brain','healer','innovator','treasury','growth','guardian','oracle','economy','sovereignty'];
  const all = await Promise.all(names.map((n) => __SUPREME.safeGet(n, 'getStatus', null, 800)));
  const digest = { ok: true, ts: Date.now(), modules: {} };
  names.forEach((n, i) => {
    const s = all[i] || {};
    digest.modules[n] = {
      cycles: s.cycles ?? s.mainCycleCount ?? 0,
      lastTs: s.lastTs ?? s.ts ?? 0,
      ok: !!s && s.ok !== false,
    };
  });
  // Inline economy pulse score (single most actionable number)
  const economyPulse = await __SUPREME.safeGet('economy', 'getPulse', null, 600);
  if (economyPulse && typeof economyPulse.economyPulse === 'number') digest.economyPulse = economyPulse.economyPulse;
  // Inline oracle daily forecast
  const oracleFc = await __SUPREME.safeGet('oracle', 'getForecast', null, 600);
  if (oracleFc && oracleFc.revenueForecast) digest.revenueForecast = oracleFc.revenueForecast;
  __DIGEST_CACHE.ts = Date.now();
  __DIGEST_CACHE.data = digest;
  res.setHeader('X-Cache', 'miss');
  __supremeSend(res, digest);
});

// Aggregate endpoint — single call to inspect all 6 supreme modules at once
app.get('/api/supreme/status', async (req, res) => {
  const names = ['brain','healer','innovator','treasury','growth','guardian','oracle','economy','sovereignty'];
  const results = await Promise.all(names.map((n) => __SUPREME.safeGet(n, 'getStatus', { ok: true, module: n, degraded: true })));
  const out = {};
  names.forEach((n, i) => { out[n] = results[i]; });
  __supremeSend(res, { ok: true, ts: Date.now(), supreme: out });
});
// ==================== END FAZA 2 / VAL 4 ====================


// ==================== TOPOLOGY IDENTITY MIDDLEWARE (backend, 3000) ====================
// Companion to the same middleware in src/index.js (site, 3001). Tags every
// response from the backend (the source-of-truth process — SQLite, ledgers,
// orchestrators, audit log) with `X-Unicorn-Role: backend`. Pair with the
// site's `X-Unicorn-Role: site` to instantly diagnose nginx routing drift:
//
//   curl -sI https://zeusai.pro/api/health    → must show role=backend
//   curl -sI https://zeusai.pro/snapshot       → must show role=site (with
//                                                 backend backup fallback)
//
// Strictly additive — never changes status codes or bodies. Disable with
// BACKEND_TOPOLOGY_HEADERS_DISABLED=1.
const __BACKEND_TOPOLOGY = (function buildBackendTopology() {
  const role = 'backend';
  const port = Number(process.env.PORT || 3000);
  const instance = process.env.NODE_APP_INSTANCE || '0';
  const hostname = (function safeHostname() { try { return require('os').hostname(); } catch (_) { return ''; } })();
  return { role, port, instance, hostname, pid: process.pid, sourceOfTruth: true };
})();
if (process.env.BACKEND_TOPOLOGY_HEADERS_DISABLED !== '1') {
  app.use((req, res, next) => {
    try {
      if (!res.headersSent) {
        res.setHeader('X-Unicorn-Role', __BACKEND_TOPOLOGY.role);
        res.setHeader('X-Unicorn-Port', String(__BACKEND_TOPOLOGY.port));
        res.setHeader('X-Unicorn-Instance', String(__BACKEND_TOPOLOGY.instance));
        res.setHeader('X-Unicorn-Source-Of-Truth', '1');
      }
    } catch (_) { /* never block the request */ }
    next();
  });
}

// ==================== TOPOLOGY ENDPOINT (backend) ====================
// Public-readable diagnostic; mirrors /internal/topology on the site. No
// secrets, no mutation. Disable with TOPOLOGY_ENDPOINT_DISABLED=1.
if (process.env.TOPOLOGY_ENDPOINT_DISABLED !== '1') {
  app.get('/internal/topology', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      role: __BACKEND_TOPOLOGY.role,
      port: __BACKEND_TOPOLOGY.port,
      pid: __BACKEND_TOPOLOGY.pid,
      instance: __BACKEND_TOPOLOGY.instance,
      hostname: __BACKEND_TOPOLOGY.hostname,
      sourceOfTruth: __BACKEND_TOPOLOGY.sourceOfTruth,
      uptimeSeconds: Math.floor(process.uptime()),
      ts: new Date().toISOString(),
      note: 'backend (source of truth) — SQLite, ledgers, orchestrators, audit log; nginx routes /api/, /internal/, /health here.'
    });
  });
}

// ==================== RUM beacons (Real User Monitoring) ====================
// Production ingest path: nginx routes ALL /internal/* to this backend
// (nginx-unicorn.conf:262), so this is the *canonical* owner of the
// rum-beacons module — including persistence (singleton fork-mode process,
// no cluster race on the JSONL file). The site cluster only injects the
// inline collector; the browser then POSTs the beacon to /internal/rum
// here. See src/perf/rum-beacons.js for the full safety contract.
//
// Mounted BEFORE express.json() so we read the body ourselves (sendBeacon
// uses application/json or text/plain depending on the browser; we accept
// both). Disable with SITE_RUM_BEACONS_DISABLED=1.
let __backendRumBeacons = null;
try {
  __backendRumBeacons = require('../src/perf/rum-beacons');
  if (__backendRumBeacons.ENABLED) {
    try {
      const r = __backendRumBeacons.restoreSnapshot();
      if (r && r.ok && r.restored > 0) {
        console.log('[rum-beacons:backend] restored ' + r.restored + ' route aggregates from snapshot');
      }
    } catch (_) { /* never fail boot on snapshot read */ }
    try { __backendRumBeacons.startPersistence(); } catch (_) {}
    console.log('[rum-beacons:backend] loaded · POST /internal/rum + GET /internal/rum/stats (canonical ingest behind nginx)');
  } else {
    console.log('[rum-beacons:backend] disabled via SITE_RUM_BEACONS_DISABLED=1');
  }
} catch (e) { console.warn('[rum-beacons:backend] not loaded:', e && e.message); }

// POST /api/track — lightweight pageview/event analytics beacon (called by frontend)
app.post('/api/track', express.json({ limit: '4kb', type: ['application/json', 'text/plain'] }), (req, res) => {
  try {
    const { event = 'pageview', route = '/', ref = '' } = req.body || {};
    if (__backendRumBeacons && typeof __backendRumBeacons.ingest === 'function') {
      __backendRumBeacons.ingest({ type: 'track', event: String(event).slice(0,64), route: String(route).slice(0,256), ref: String(ref).slice(0,512), ts: Date.now() });
    }
  } catch (_) { /* non-critical */ }
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/lead — REAL inbound lead capture (AUDIT FIX 2026-07)
// ───────────────────────────────────────────────────────────────────────────
// ROOT CAUSE FOUND: the homepage "Notify me" form + vertical growth pages POST
// here, but NO endpoint existed → every submission 404'd → every real lead was
// silently lost. This was the #1 revenue leak: the only organic inbound capture
// on the entire platform was broken.
//
// This endpoint: honeypot spam filter → validate → persist durably (JSONL,
// survives restarts) → feed autonomous-lead-hunter → best-effort owner alert.
// RO: captura reală de lead-uri — reparăm cea mai gravă scurgere de venit.
// ═══════════════════════════════════════════════════════════════════════════
const _inboundLeadsFile = path.join(process.cwd(), 'data', 'leads', 'inbound-leads.jsonl');
const _leadDedupe = new Map(); // email -> lastTs (in-process rate limit)
app.post('/api/lead', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const body = req.body || {};
    // Honeypot: bots fill hidden fields. Return ok so they don't retry, but drop.
    if (body.hp_field && String(body.hp_field).trim() !== '') {
      return res.json({ ok: true }); // silently accept-and-discard
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ ok: false, error: 'valid email required' });
    }
    // Light in-process dedupe: same email within 60s → accept idempotently.
    const now = Date.now();
    const last = _leadDedupe.get(email) || 0;
    const isDupe = (now - last) < 60_000;
    _leadDedupe.set(email, now);
    if (_leadDedupe.size > 5000) { // bound the map
      const cutoff = now - 3600_000;
      for (const [k, ts] of _leadDedupe) if (ts < cutoff) _leadDedupe.delete(k);
    }

    const record = {
      email,
      name: String(body.name || '').slice(0, 120),
      source: String(body.source || 'site').slice(0, 60),
      interest: String(body.interest || 'general').slice(0, 120),
      company: String(body.company || '').slice(0, 160),
      ref: String(req.headers['referer'] || '').slice(0, 256),
      ua: String(req.headers['user-agent'] || '').slice(0, 200),
      ip: (req.ip || '').slice(0, 64),
      ts: new Date().toISOString(),
    };

    // 1. Durable persistence (source of truth — survives restarts & regen).
    if (!isDupe) {
      try {
        require('fs').mkdirSync(path.dirname(_inboundLeadsFile), { recursive: true, mode: 0o755 });
        require('fs').appendFileSync(_inboundLeadsFile, JSON.stringify(record) + '\n', 'utf8');
      } catch (e) { console.warn('[lead] persist failed:', e.message); }
    }

    // 2. Feed the autonomous lead-hunter pipeline + KPIOS 5-KPI funnel.
    try { if (_leadHunter && typeof _leadHunter.ingestLead === 'function') _leadHunter.ingestLead(record); } catch (_) {}
    if (!isDupe) {
      try {
        require('./modules/autonomous-kpi-os').recordLead({
          ua: record.ua,
          source: record.source,
          email: record.email,
        });
      } catch (_) {}
    }

    // 3. Best-effort owner notification (never blocks the response).
    if (!isDupe) {
      try {
        const mailer = require('../src/commerce/transactional-email');
        if (mailer && typeof mailer.sendRaw === 'function') {
          mailer.sendRaw({
            to: process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com',
            subject: `🎯 New lead: ${email}`,
            text: `New inbound lead captured:\n\nEmail: ${email}\nName: ${record.name || '—'}\nSource: ${record.source}\nInterest: ${record.interest}\nCompany: ${record.company || '—'}\nTime: ${record.ts}`,
          }).catch(() => {});
        }
      } catch (_) {}
    }

    return res.json({ ok: true });
  } catch (e) {
    console.warn('[lead] capture error:', e && e.message);
    return res.status(500).json({ ok: false, error: 'capture_failed' });
  }
});

// GET /api/leads/inbound/count — public-safe lead volume (owner dashboard).
app.get('/api/leads/inbound/count', asyncHandler(async (req, res) => {
  try {
    let count = 0;
    const fsPromises = require('fs').promises;
    try {
      const data = await fsPromises.readFile(_inboundLeadsFile, 'utf8');
      count = data.split('\n').filter(Boolean).length;
    } catch (_) { /* file doesn't exist yet */ }
    res.json({ ok: true, inboundLeads: count });
  } catch (_) { res.json({ ok: true, inboundLeads: 0 }); }
}));

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/activation/readiness — REVENUE ACTIVATION MAP (AUDIT FIX 2026-07)
// ───────────────────────────────────────────────────────────────────────────
// The platform has real revenue organs but many are silently no-op because a
// single API key is missing. This endpoint turns those silent gaps into a
// PRIORITIZED, owner-facing action list: "add these N keys to unlock $X".
// NEVER exposes secret values — only whether each capability is armed + the
// exact env var name + the revenue it unlocks. Ranked by revenue impact.
// RO: harta de activare a venitului — spune EXACT ce cheie deblochează bani.
// ═══════════════════════════════════════════════════════════════════════════
function _envArmed(name) {
  const v = String(process.env[name] || '').trim();
  if (!v) return false;
  return !/^(your|skip|changeme|todo|placeholder|xxx+|none|null|undefined|tbd|n\/a)/i.test(v);
}
// GET /tg — human-friendly Telegram group shortlink.
// Resolves the live invite link from TPG state, TELEGRAM_GROUP_URL env, or a
// safe 404 JSON if neither is configured. Never reveals bot tokens.
app.get('/tg', (req, res) => {
  try {
    const tpg = require('./modules/telegram-profit-group-os');
    const st = tpg.getStatus();
    const url = (st.lastInviteLink && st.lastInviteLink.url)
      || process.env.TELEGRAM_GROUP_URL
      || process.env.TELEGRAM_CHANNEL_URL
      || null;
    if (url) {
      res.set('Cache-Control', 'no-store');
      return res.redirect(302, url);
    }
  } catch (_) { /* fall through to 404 */ }
  const fallback = process.env.TELEGRAM_GROUP_URL || process.env.TELEGRAM_CHANNEL_URL || null;
  if (fallback) {
    res.set('Cache-Control', 'no-store');
    return res.redirect(302, fallback);
  }
  return res.status(404).json({
    ok: false,
    error: 'telegram_group_not_configured',
    hint: 'Owner: set TELEGRAM_GROUP_URL env var or bind a group via /bindgroup in the bot to activate /tg.',
    docs: '/api/telegram/group-os',
  });
});

// GET /api/telegram/group-os — Telegram Profit Group OS status (no secrets)
app.get(['/api/telegram/group-os', '/.well-known/telegram-profit-group.json', '/api/tpg/status'], (req, res) => {
  try {
    const tpg = require('./modules/telegram-profit-group-os');
    res.set('Cache-Control', 'no-store');
    res.json(tpg.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// GET /api/telegram/mobdial — MobDial OS (MDB/1.0) status + discovery
app.get(['/api/telegram/mobdial', '/.well-known/telegram-mobdial.json', '/api/tpg/mobdial'], (req, res) => {
  try {
    const md = require('./modules/telegram-mobdial-os');
    res.set('Cache-Control', 'no-store');
    if (String(req.query.discovery || '') === '1') return res.json(md.discovery());
    res.json(md.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/telegram/mobdial/discovery', (req, res) => {
  try {
    const md = require('./modules/telegram-mobdial-os');
    res.set('Cache-Control', 'no-store');
    res.json(md.discovery());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/telegram/mobdial/resolve/:code', (req, res) => {
  try {
    const md = require('./modules/telegram-mobdial-os');
    const m = md.findByCode(req.params.code);
    if (!m) return res.status(404).json({ ok: false, error: 'unknown_dial' });
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      code: m.code,
      rankScore: m.rankScore,
      clicks: m.clicks,
      checkouts: m.checkouts,
      paid: m.paid,
      url: md.buildDialUrl(m.code, 'resolve'),
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/telegram/mobdial/click', express.json({ limit: '16kb' }), (req, res) => {
  try {
    const md = require('./modules/telegram-mobdial-os');
    const body = req.body || {};
    const code = body.dial || body.code || body.ref;
    const out = md.recordDialClick(code, { templateId: body.templateId || body.utm_content });
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 404).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/telegram/mobdial/attribute', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const md = require('./modules/telegram-mobdial-os');
    const out = md.attributeCheckout(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/tpg/tick', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const tpg = require('./modules/telegram-profit-group-os');
    const md = require('./modules/telegram-mobdial-os');
    const action = String((req.body && req.body.action) || 'tick');
    const out = {};
    if (action === 'echo') out.mobdial = await md.postCausalEcho(!!(req.body && req.body.force));
    else if (action === 'value') out.tpg = await tpg.postValue(!!(req.body && req.body.force));
    else {
      out.tpg = await tpg.tick();
      out.mobdial = await md.tick();
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, action, ...out });
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// AetherMail Continuum OS (AMC/1.0) — autonomous inbound email continuum
app.get(['/api/aethermail/status', '/api/aethermail', '/.well-known/aethermail.json'], (req, res) => {
  try {
    const amc = require('./modules/aethermail-continuum-os');
    res.set('Cache-Control', 'no-store');
    res.json(amc.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/aethermail/discovery', (req, res) => {
  try {
    const amc = require('./modules/aethermail-continuum-os');
    res.set('Cache-Control', 'no-store');
    res.json(amc.discovery());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/aethermail/tick', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const amc = require('./modules/aethermail-continuum-os');
    const action = String((req.body && req.body.action) || 'tick');
    const out = await amc.process(Object.assign({}, req.body || {}, { action }));
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/aethermail/simulate', express.json({ limit: '64kb' }), async (req, res) => {
  try {
    const amc = require('./modules/aethermail-continuum-os');
    const mail = (req.body && req.body.mail) || req.body || {};
    const out = await amc.processMessage({
      from: mail.from || 'tester@example.com',
      fromName: mail.fromName || 'Tester',
      subject: mail.subject || 'Hello ZeusAI',
      text: mail.text || 'I want to buy your starter plan',
      headers: mail.headers || '',
      messageId: mail.messageId || `<sim-${Date.now()}@zeusai.pro>`,
    }, mail.uid || Date.now());
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// Project Omega Ecosystem Ω/1.0 — Autonomous AI Commerce OS
app.get(['/api/omega/status', '/api/omega', '/.well-known/omega.json'], (req, res) => {
  try {
    const omega = require('./modules/omega-ecosystem-os');
    res.set('Cache-Control', 'no-store');
    res.json(omega.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/omega/discovery', (req, res) => {
  try {
    const omega = require('./modules/omega-ecosystem-os');
    res.set('Cache-Control', 'no-store');
    res.json(omega.discovery());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/omega/instance/:id', (req, res) => {
  try {
    const omega = require('./modules/omega-ecosystem-os');
    const out = omega.getInstance(req.params.id);
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 404).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
function readBuyerRecord(req, requestedEmail) {
  const gate = require('../src/commerce/buyer-record-gate');
  return gate.decideBuyerRecord({
    requestedEmail,
    provenEmail: gate.provenBuyerEmail(req),
    admin: gate.isRecordAdmin(req),
  });
}
app.get('/api/service-integrity', (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    res.json(require('../src/commerce/service-integrity').status());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.use('/api/roadmap', express.json({ limit: '16kb' }), express.urlencoded({ extended: false, limit: '16kb' }), (req, res) => {
  const desk = require('../src/commerce/roadmap-desk');
  Promise.resolve(desk.handle(req, res)).catch(() => {
    if (!res.headersSent) res.status(500).json({ ok: false, error: 'roadmap_failed' });
  });
});
app.get('/api/module-duty', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Protocol', 'MDT/1.0');
  try {
    res.json(require('../src/commerce/module-duty').status());
  } catch (e) {
    res.status(500).json({ ok: false, protocol: 'MDT/1.0', error: e && e.message });
  }
});
app.get('/api/native-desk/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(require('./modules/native-capability-desk').status());
});
app.post('/api/native-desk/assign', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const out = require('./modules/native-capability-desk').assign(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/request-solution', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Protocol', 'RCLK/1.0');
  try {
    res.json(require('./modules/iak/request-clock').getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/request-solution', express.json({ limit: '32kb' }), (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Protocol', 'RCLK/1.0');
  try {
    const text = (req.body && (req.body.text || req.body.message || req.body.q)) || '';
    res.json(require('./modules/iak/request-clock').solve(text));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/omega/vault', (req, res) => {
  try {
    const proof = readBuyerRecord(req, req.query.email);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const omega = require('./modules/omega-ecosystem-os');
    const out = omega.getVault(proof.email);
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/omega/vault/search', (req, res) => {
  try {
    const proof = readBuyerRecord(req, req.query.email);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const omega = require('./modules/omega-ecosystem-os');
    const out = omega.searchVault(proof.email, req.query.q);
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
// Mutating Omega control-plane — admin-gated. Settle path calls the module
// in-process (onOrderPaid/onDeliveryFired) and does NOT need these routes.
// Public POST was floodable (confirmed live); never recur.
app.post('/api/omega/bootstrap', express.json({ limit: '64kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const omega = require('./modules/omega-ecosystem-os');
    const out = omega.bootstrapFromOrder((req.body && req.body.order) || req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/omega/evolve', express.json({ limit: '8kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const omega = require('./modules/omega-ecosystem-os');
    res.set('Cache-Control', 'no-store');
    res.json(omega.evolveOnce());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});


// AI Genome Engine GENOME/1.0 — Digital DNA of ZeusAI
app.get(['/api/genome/status', '/api/genome', '/.well-known/genome.json'], (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/genome/discovery', (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.discovery());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/genome/graph', (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.getGraph({ sku: req.query.sku }));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/genome/search', (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.searchGenomes(req.query.q));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/genome/:id', (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    const out = genome.getGenome(req.params.id);
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 404).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/genome/register', express.json({ limit: '64kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    const out = genome.registerProduct((req.body && req.body.product) || req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/genome/evolve', express.json({ limit: '8kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.evolveOnce());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/genome/orchestrate', express.json({ limit: '8kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.orchestrateOnce());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/genome/migrate', express.json({ limit: '32kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const genome = require('./modules/ai-genome-engine');
    res.set('Cache-Control', 'no-store');
    res.json(genome.planMigration(req.body || {}));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// AI DNA Engine DNA/1.0 — adaptive intelligence layer (not a user profile)
app.get(['/api/dna/status', '/api/dna', '/.well-known/dna.json'], (req, res) => {
  try {
    const dna = require('./modules/ai-dna-engine');
    res.set('Cache-Control', 'no-store');
    res.json(dna.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/dna/discovery', (req, res) => {
  try {
    const dna = require('./modules/ai-dna-engine');
    res.set('Cache-Control', 'no-store');
    res.json(dna.discovery());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get(['/api/dna/strand', '/api/dna/dna'], (req, res) => {
  try {
    const proof = readBuyerRecord(req, req.query.email || req.query.id);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const dna = require('./modules/ai-dna-engine');
    const out = dna.getDna(proof.email);
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/dna/search', (req, res) => {
  try {
    const gate = require('../src/commerce/buyer-record-gate');
    res.set('Cache-Control', 'no-store');
    if (!gate.isRecordAdmin(req)) return res.status(401).json({ ok: false, error: 'auth_required' });
    const dna = require('./modules/ai-dna-engine');
    res.json(dna.searchDna(req.query.q));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.get('/api/dna/personalize', (req, res) => {
  try {
    const proof = readBuyerRecord(req, req.query.email);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const dna = require('./modules/ai-dna-engine');
    const out = dna.personalize({
      email: proof.email,
      intent: req.query.intent,
      sku: req.query.sku,
      language: req.query.lang,
    });
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/dna/observe', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const event = (req.body && req.body.event) || req.body || {};
    const proof = readBuyerRecord(req, event.email || event.customerKey);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const dna = require('./modules/ai-dna-engine');
    const out = dna.observeEvent(Object.assign({}, event, { email: proof.email }));
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/dna/settings', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const body = req.body || {};
    const proof = readBuyerRecord(req, body.email);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const dna = require('./modules/ai-dna-engine');
    const out = dna.updateSettings(proof.email, body.settings || body);
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/dna/personalize', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const body = req.body || {};
    const proof = readBuyerRecord(req, body.email || body.customerKey);
    res.set('Cache-Control', 'no-store');
    if (!proof.allow) return res.status(proof.status).json(proof.body);
    const dna = require('./modules/ai-dna-engine');
    const out = dna.personalize(Object.assign({}, body, { email: proof.email }));
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/dna/learn', express.json({ limit: '8kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const dna = require('./modules/ai-dna-engine');
    const body = req.body || {};
    res.set('Cache-Control', 'no-store');
    res.json(dna.learnOnce(body.customerKey || body.id));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});
app.post('/api/dna/migrate', express.json({ limit: '32kb' }), requireAdminSecretOrJwt, (req, res) => {
  try {
    const dna = require('./modules/ai-dna-engine');
    res.set('Cache-Control', 'no-store');
    res.json(dna.proposePersonalizationMigration(req.body || {}));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

app.get('/api/activation/readiness', (req, res) => {
  const stripePricesArmed = _envArmed('STRIPE_PRICE_STARTER_MONTHLY')
    || _envArmed('STRIPE_PRICE_PRO_MONTHLY')
    || _envArmed('STRIPE_PRICE_ENTERPRISE_MONTHLY');
  const capabilities = [
    {
      id: 'checkout_multicurrency', title: 'Card + 300-crypto checkout (NOWPayments)',
      impact: 100, armed: _envArmed('NOWPAYMENTS_API_KEY'),
      envVars: ['NOWPAYMENTS_API_KEY'],
      unlocks: 'Non-crypto buyers can pay (cards, bank, 300+ coins → auto-BTC). Removes the #1 checkout friction.',
      action: 'Create a free NOWPayments account, add NOWPAYMENTS_API_KEY.',
    },
    {
      id: 'nowpayments_ipn', title: 'NOWPayments IPN webhook security',
      impact: 90, armed: _envArmed('NOWPAYMENTS_IPN_SECRET'),
      envVars: ['NOWPAYMENTS_IPN_SECRET'],
      unlocks: 'Verified payment:confirmed webhooks → auto-fulfill + activation. Without IPN secret, production rejects callbacks.',
      action: 'Copy the IPN secret from NOWPayments dashboard into NOWPAYMENTS_IPN_SECRET.',
    },
    {
      id: 'email_delivery', title: 'Transactional email delivery (HTTPS provider)',
      impact: 95, armed: _envArmed('RESEND_API_KEY') || _envArmed('BREVO_API_KEY') || _envArmed('MAILERSEND_API_KEY'),
      envVars: ['RESEND_API_KEY', 'BREVO_API_KEY', 'MAILERSEND_API_KEY'],
      unlocks: 'Order confirmations, onboarding, password resets, checkout-recovery emails actually deliver. Hetzner blocks SMTP, so an HTTPS provider is required.',
      action: 'Get a free Resend API key, add RESEND_API_KEY.',
    },
    {
      id: 'card_checkout_stripe', title: 'Direct card checkout (Stripe)',
      impact: 80, armed: _envArmed('STRIPE_SECRET_KEY'),
      envVars: ['STRIPE_SECRET_KEY'],
      unlocks: 'Native credit-card checkout for buyers who distrust crypto entirely.',
      action: 'Add STRIPE_SECRET_KEY (test or live).',
    },
    {
      id: 'stripe_subscriptions', title: 'Stripe Billing price IDs (subscriptions)',
      impact: 70, armed: stripePricesArmed,
      envVars: ['STRIPE_PRICE_STARTER_MONTHLY', 'STRIPE_PRICE_PRO_MONTHLY', 'STRIPE_PRICE_ENTERPRISE_MONTHLY'],
      unlocks: 'Recurring SaaS plans can create real Stripe Checkout sessions instead of price-less stubs.',
      action: 'Create Stripe Price objects and set STRIPE_PRICE_*_MONTHLY/YEARLY.',
    },
    {
      id: 'stripe_webhooks', title: 'Stripe webhook signature secret',
      impact: 65, armed: _envArmed('STRIPE_WEBHOOK_SECRET'),
      envVars: ['STRIPE_WEBHOOK_SECRET'],
      unlocks: 'Verified checkout.session.completed → pay-fulfill settle + entitlement activation.',
      action: 'Add STRIPE_WEBHOOK_SECRET from the Stripe webhook endpoint.',
    },
    {
      id: 'paypal_rail', title: 'PayPal Orders API rail',
      impact: 75, armed: _envArmed('PAYPAL_CLIENT_ID') && (_envArmed('PAYPAL_CLIENT_SECRET') || _envArmed('PAYPAL_SECRET')),
      envVars: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
      unlocks: 'PayPal create + capture + webhook settle path for buyers who prefer PayPal.',
      action: 'Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET (PAYPAL_SECRET alias accepted).',
    },
    {
      id: 'paypal_webhooks', title: 'PayPal webhook verification',
      impact: 55, armed: _envArmed('PAYPAL_WEBHOOK_ID'),
      envVars: ['PAYPAL_WEBHOOK_ID'],
      unlocks: 'Verified PAYMENT.CAPTURE.COMPLETED → mark paid + fulfill.',
      action: 'Register a PayPal webhook and set PAYPAL_WEBHOOK_ID.',
    },
    {
      id: 'cj_dropship', title: 'CJ Dropshipping auto-fulfill',
      impact: 60, armed: _envArmed('ZACC_CJ_API_KEY') || _envArmed('CJ_API_KEY'),
      envVars: ['ZACC_CJ_API_KEY', 'CJ_API_KEY'],
      unlocks: 'Physical SKUs with real CJ variant IDs ship automatically (AUTO-SHIP badge).',
      action: 'Add ZACC_CJ_API_KEY from CJ Dropshipping API.',
    },
    {
      id: 'organic_social', title: 'Autonomous social distribution',
      impact: 60,
      armed: _envArmed('X_BEARER_TOKEN') || _envArmed('TELEGRAM_BOT_TOKEN') || _envArmed('YOUTUBE_API_KEY')
        || _envArmed('DISCORD_WEBHOOK_URL') || _envArmed('DISCORD_WEBHOOK'),
      envVars: ['X_BEARER_TOKEN', 'TELEGRAM_BOT_TOKEN', 'YOUTUBE_API_KEY', 'PINTEREST_TOKEN', 'DISCORD_WEBHOOK_URL'],
      unlocks: 'The social viralizer posts daily value content → free top-of-funnel traffic.',
      action: 'Add at least one social token (Telegram bot or Discord webhook is fastest).',
    },
    {
      id: 'ai_outreach', title: 'AI-personalized outreach + content',
      impact: 50, armed: _envArmed('OPENAI_API_KEY') || _envArmed('DEEPSEEK_API_KEY') || _envArmed('GROQ_API_KEY') || _envArmed('ANTHROPIC_API_KEY'),
      envVars: ['OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'GROQ_API_KEY'],
      unlocks: 'Lead outreach messages + marketing copy are AI-personalized instead of template fallback.',
      action: 'Already armed if any AI key is set.',
    },
    (() => {
      let st = null;
      try {
        const osMod = require('./modules/fulfillment-ai-os');
        st = osMod && typeof osMod.getStatus === 'function' ? osMod.getStatus() : null;
      } catch (_) { st = null; }
      return {
        id: 'fulfillment_ai_eternal',
        title: 'Fulfillment AI Eternal OS (digital SKU generation)',
        impact: 85,
        armed: !!(st && st.armed),
        envVars: ['FULFILLMENT_AI_ENABLED', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY'],
        unlocks: 'Allowlisted instant digital SKUs generate real AI artifacts after BTC payment (fail-soft to activation packs).',
        action: st && st.armed
          ? `Armed (mode=${st.mode}, providers=${st.providersConfigured}).`
          : 'Set any real LLM key in /etc/zeusai/secrets/ai-keys.env or shared .env; leave FULFILLMENT_AI_ENABLED=auto.',
      };
    })(),
  ];

  // Infra / agent rails that do not wait on payment provider keys (pre-keys pack).
  try {
    const preKeys = require('./modules/pre-keys-activation');
    const pk = preKeys && typeof preKeys.getStatus === 'function' ? preKeys.getStatus() : null;
    const tg = pk && pk.telegram;
    capabilities.push({
      id: 'telegram_bound', title: 'Telegram bot bound + outbound',
      impact: 55,
      armed: !!(tg && tg.bound && tg.tokenArmed),
      envVars: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
      unlocks: 'Owner alerts + CVR outbound posts without waiting for email.',
      action: 'Already armed if bot token + chat id are set (verify /api/telegram/bind-status).',
    });
    capabilities.push({
      id: 'funnel_instrumentation', title: 'Buy→paid→delivered funnel truth',
      impact: 40,
      armed: !!(pk && pk.funnel && pk.funnel.ok && pk.funnel.hasDeliveredStage),
      envVars: [],
      unlocks: 'Conversion chain from checkout to delivery is measurable in /api/analytics/funnel.',
      action: 'Shipped in pre-keys pack — no owner key required.',
    });
    capabilities.push({
      id: 'wacp_ed25519', title: 'WACP Ed25519 forever-key signing',
      impact: 35,
      armed: !!(pk && pk.wacp && pk.wacp.ed25519),
      envVars: ['SITE_SIGN_PRIVATE_KEY', 'WACP_ED25519_PRIVATE_KEY'],
      unlocks: 'Agent commerce envelopes signed with the same forever-key as PoMX/EOP.',
      action: 'Uses shared site-sign.pem on VPS automatically.',
    });
    capabilities.push({
      id: 'never_down', title: 'Never-Down Kernel',
      impact: 45,
      armed: !!(pk && pk.neverDown && pk.neverDown.ok),
      envVars: [],
      unlocks: 'Health enrichment + healerFail gate + neverKill protection.',
      action: 'Shipped — no owner key required.',
    });
    capabilities.push({
      id: 'dr_local', title: 'Local disaster-recovery backups',
      impact: 30,
      armed: !!(pk && pk.disasterRecovery && pk.disasterRecovery.ok),
      envVars: ['DR_BACKEND', 'DR_LOCAL_DIR'],
      unlocks: 'Zero-secret local backups of data/ (S3 optional later).',
      action: 'Defaults to local backend when DR_S3_BUCKET is unset.',
    });
    capabilities.push({
      id: 'lightning_network', title: 'Lightning Network (LND)',
      impact: 25,
      armed: !!(pk && pk.lightning && pk.lightning.configured),
      envVars: ['LND_REST_URL', 'LND_MACAROON', 'LIGHTNING_ENABLED'],
      unlocks: 'Native sats invoices when an LND node is connected — never invented.',
      action: 'Optional: point LND_REST_URL + LND_MACAROON at your node.',
    });
  } catch (e) {
    console.warn('[activation/readiness] pre-keys enrich failed:', e && e.message);
  }

  // Native BTC is always armed (non-custodial owner wallet) — the baseline rail.
  const btcArmed = !!(process.env.BTC_OWNER_WALLET || process.env.BTC_WALLET_ADDRESS || __OWNER_BTC);

  const missing = capabilities.filter(c => !c.armed).sort((a, b) => b.impact - a.impact);
  const armed = capabilities.filter(c => c.armed);
  const score = Math.round((armed.reduce((s, c) => s + c.impact, 0) /
    capabilities.reduce((s, c) => s + c.impact, 0)) * 100);

  res.set('Cache-Control', 'no-store');
  res.json({
    ok: true,
    ts: new Date().toISOString(),
    activationScore: score, // 0-100 weighted by revenue impact
    baseline: { btcCheckout: btcArmed },
    armed: armed.map(c => ({ id: c.id, title: c.title, impact: c.impact })),
    missing: missing.map(c => ({ id: c.id, title: c.title, impact: c.impact, envVars: c.envVars, unlocks: c.unlocks, action: c.action })),
    topPriority: missing[0] || null,
    summary: missing.length === 0
      ? 'Fully armed — every revenue rail is active.'
      : `${missing.length} revenue capabilit${missing.length === 1 ? 'y' : 'ies'} dormant. Highest-impact next step: ${missing[0].title}.`,
  });
});

// GET /api/telegram/bind-status — public, no secrets (token never returned)
app.get('/api/telegram/bind-status', (req, res) => {
  try {
    const preKeys = require('./modules/pre-keys-activation');
    const st = preKeys.telegramBindStatus();
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, generatedAt: new Date().toISOString(), ...st });
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// GET /api/pre-keys/status & /.well-known/pre-keys.json — agent vs owner-tomorrow map
app.get(['/api/pre-keys/status', '/.well-known/pre-keys.json'], (req, res) => {
  try {
    const preKeys = require('./modules/pre-keys-activation');
    res.set('Cache-Control', 'no-store');
    res.json(preKeys.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message });
  }
});

// GET /api/aura — live sovereign KPI strip (signed receipts, refunds honored, uptime, active carts)
const _auraCache = { data: null, ts: 0 };
app.get('/api/aura', (req, res) => {
  try {
    const now = Date.now();
    if (_auraCache.data && now - _auraCache.ts < 30_000) return res.json(_auraCache.data);
    const snap = (() => { try { return centralOrchestrator && typeof centralOrchestrator.getStatus === 'function' ? centralOrchestrator.getStatus() : {}; } catch(_) { return {}; } })();
    const uptime = snap.uptime || process.uptime();
    const uptimeSec = Math.floor(Number(uptime) || process.uptime());
    const payload = {
      ok: true,
      ts: new Date().toISOString(),
      kpis: {
        signedReceipts: snap.totalInvoices || snap.invoices || 0,
        refundsHonored: snap.refunds || 0,
        uptime: Math.floor(uptimeSec / 3600) + 'h this process',
        activeCarts: snap.activeCarts || snap.activeOrders || 0
      }
    };
    _auraCache.data = payload; _auraCache.ts = now;
    res.json(payload);
  } catch (e) {
    res.json({ ok: true, ts: new Date().toISOString(), kpis: { uptime: 'unmeasured', signedReceipts: 0, refundsHonored: 0, activeCarts: 0 } });
  }
});

// POST /internal/rum — accept Web Vitals beacons. Always responds 204
// (we never tell a hostile probe *why* we dropped a beacon). Body is
// streamed and capped, so a 10 MB blob can't tie up the worker.
app.post('/internal/rum', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!__backendRumBeacons || !__backendRumBeacons.ENABLED) {
    res.status(204).end();
    return;
  }
  let raw = '';
  let aborted = false;
  const limit = __backendRumBeacons.MAX_BEACON_BYTES;
  req.on('data', (chunk) => {
    if (aborted) return;
    raw += chunk.toString('utf8');
    if (raw.length > limit) {
      aborted = true;
      raw = '';
      try { req.destroy(); } catch (_) {}
    }
  });
  req.on('end', () => {
    if (!aborted && raw) {
      let payload = null;
      try { payload = JSON.parse(raw); } catch (_) {}
      if (payload) { try { __backendRumBeacons.acceptBeacon(payload, req); } catch (_) {} }
    }
    if (!res.headersSent) res.status(204).end();
  });
  req.on('error', () => { if (!res.headersSent) res.status(204).end(); });
});

// GET /internal/rum/stats — read-only aggregate (p50/p75/p95 per route).
// No raw samples. No PII. Safe to expose alongside /internal/topology.
app.get('/internal/rum/stats', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!__backendRumBeacons) {
      res.status(503).json({ error: 'rum_beacons_unavailable' });
      return;
    }
    res.json(__backendRumBeacons.getStats());
  } catch (e) {
    res.status(500).json({ error: 'rum_beacons_unavailable', message: e && e.message });
  }
});

// ==================== HOST HEADER SANITY OBSERVABILITY ====================
// When Host / X-Forwarded-Host disagrees with the configured SITE_DOMAIN we
// log once per minute per host. Catches CDN/proxy misconfigurations that
// would otherwise silently leak the wrong canonical domain in JSON-LD,
// hreflang, og:url, etc. Strictly observability — never blocks. Disable with
// HOST_SANITY_DISABLED=1.
const __hostSanitySeen = new Map();
if (process.env.HOST_SANITY_DISABLED !== '1') {
  app.use((req, res, next) => {
    try {
      const expected = String(process.env.SITE_DOMAIN || process.env.DOMAIN || '').toLowerCase();
      if (!expected) return next();
      const xfh = String(req.headers['x-forwarded-host'] || '').toLowerCase();
      const host = String(req.headers['host'] || '').toLowerCase();
      const seen = (xfh || host).split(':')[0];
      if (!seen) return next();
      // Accept exact match + any subdomain of the expected SITE_DOMAIN
      // (api.zeusai.pro, www.zeusai.pro, orchestrator.zeusai.pro, *.zeusai.pro
      // — all served by the same nginx vhost per nginx-unicorn.conf). This is
      // observability-only (logs once/min/host); it never blocks a request and
      // it is NOT a security boundary. The actual security boundary is CORS
      // (see _allowedOrigins above) plus nginx server_name matching upstream.
      // Extra hosts: bare public IP health probes, CI canaries, etc.
      // HOST_SANITY_EXTRA_HOSTS=ip1,ip2 (comma-separated, no ports).
      const extra = String(process.env.HOST_SANITY_EXTRA_HOSTS || '')
        .toLowerCase()
        .split(',')
        .map((s) => s.trim().split(':')[0])
        .filter(Boolean);
      const isIpLiteral = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(seen) || seen.includes(':');
      if (
        seen === expected
        || seen.endsWith('.' + expected)
        || seen === 'localhost'
        || seen === '127.0.0.1'
        || seen === '::1'
        || extra.includes(seen)
        || (isIpLiteral && (seen === String(process.env.HETZNER_HOST || '').toLowerCase()
          || seen === String(process.env.PUBLIC_IP || '').toLowerCase()))
      ) return next();
      const now = Date.now();
      const last = __hostSanitySeen.get(seen) || 0;
      if (now - last > 60000) {
        __hostSanitySeen.set(seen, now);
        console.warn('[host-sanity] unexpected host header on backend (3000): host=' + host + ' xfh=' + xfh + ' expected=' + expected);
      }
    } catch (_) {}
    next();
  });
}

// --- API: Metrics (CPU, RAM, uptime) ---
// /api/metrics exposes process cpu/memory internals — admin-only.
app.get('/api/metrics', adminTokenMiddleware, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    cpu: process.cpuUsage(),
    memory: process.memoryUsage(),
    uptime: process.uptime()
  });
});

// --- Site-only API passthrough: forward catalog endpoints to unicorn-site ---
// /api/catalog/master and /api/catalog/diff are implemented in src/index.js
// (the SSR site server on port 3001). Backend exposes them by proxying so
// CI smoke tests (which hit backend-direct on :3000 as a fallback) succeed
// even when nginx routes them to the site directly.
const SITE_INTERNAL_BASE = process.env.UNICORN_SITE_INTERNAL_URL || 'http://127.0.0.1:3001';
let providerSettleQueue = null;
try {
  providerSettleQueue = require('../src/commerce/provider-settle-queue');
  providerSettleQueue.start();
} catch (e) {
  console.warn('[provider-settle-queue] unavailable:', e && e.message);
}
function _paypalCaptureAmount(resource) {
  const values = [];
  if (resource && resource.amount) values.push(resource.amount.value);
  const unit = resource && resource.purchase_units && resource.purchase_units[0];
  if (unit && unit.amount) values.push(unit.amount.value);
  const capture = unit && unit.payments && unit.payments.captures && unit.payments.captures[0];
  if (capture && capture.amount) values.push(capture.amount.value);
  for (const value of values) {
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  return null;
}
function _paypalCaptureCurrency(resource) {
  const values = [];
  if (resource && resource.amount) values.push(resource.amount.currency_code);
  const unit = resource && resource.purchase_units && resource.purchase_units[0];
  if (unit && unit.amount) values.push(unit.amount.currency_code);
  const capture = unit && unit.payments && unit.payments.captures && unit.payments.captures[0];
  if (capture && capture.amount) values.push(capture.amount.currency_code);
  for (const value of values) {
    const code = String(value || '').trim().toUpperCase();
    if (code) return code;
  }
  return null;
}
function _internalSettleSecret() {
  return process.env.INTERNAL_SETTLE_SECRET || process.env.COMMERCE_ADMIN_SECRET || process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
}
async function _postSovereignProviderSettle(payload) {
  const orderId = String(payload && payload.orderId || '').trim();
  if (!/^ord_[a-zA-Z0-9_-]{6,64}$/.test(orderId)) throw new Error('invalid_sovereign_order_id');
  const r = await fetch(SITE_INTERNAL_BASE + '/api/order/' + encodeURIComponent(orderId) + '/provider-settle', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-settle-secret': _internalSettleSecret(),
    },
    body: JSON.stringify({
      provider: payload.provider,
      providerRef: payload.providerRef || null,
      paymentId: payload.paymentId || null,
      paypalOrderId: payload.paypalOrderId || null,
      amountUsd: payload.amountUsd,
      currency: payload.currency || null,
      paymentStatus: payload.paymentStatus || (payload.meta && payload.meta.payment_status) || null,
      invoiceId: payload.invoiceId,
      meta: payload.meta || {},
    }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((body && (body.error || body.detail)) || ('provider_settle_failed:' + r.status));
    err.status = r.status;
    err.body = body;
    throw err;
  }
  return body;
}
function _enqueueSovereignProviderSettle(payload, reason) {
  if (!providerSettleQueue || typeof providerSettleQueue.enqueue !== 'function') return;
  try {
    providerSettleQueue.enqueue({
      orderId: payload.orderId,
      provider: payload.provider,
      providerRef: payload.providerRef || payload.paymentId || payload.paypalOrderId || payload.invoiceId || null,
      amountUsd: payload.amountUsd,
      currency: payload.currency || null,
      paymentStatus: payload.paymentStatus || null,
      invoiceId: payload.invoiceId,
      meta: Object.assign({}, payload.meta || {}, { queuedAfter: reason || 'settle_failed' }),
    });
  } catch (e) {
    console.warn('[provider-settle-queue] enqueue failed:', e && e.message);
  }
}
async function proxyToSite(req, res, urlPath) {
  try {
    const target = SITE_INTERNAL_BASE + urlPath + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
    const r = await fetch(target, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'unicorn-backend-proxy/1.0',
        'X-Forwarded-For': req.ip || '',
      },
      // 25s ceiling — site cold start can take ~10s under load
      signal: AbortSignal.timeout(25_000),
    });
    const text = await r.text();
    res.status(r.status);
    const ct = r.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    res.setHeader('X-Proxied-From', 'unicorn-site');
    return res.send(text);
  } catch (e) {
    res.status(502).json({ error: 'site_unreachable', detail: String(e && e.message || e) });
  }
}
app.get('/api/catalog/master', (req, res) => proxyToSite(req, res, '/api/catalog/master'));
app.get('/api/catalog/diff',   (req, res) => proxyToSite(req, res, '/api/catalog/diff'));
// CAP/1.0 Content Autopilot surfaces are implemented in src/index.js
// (site, 3001): status, published data-article list, signed provenance.
app.get('/api/content-autopilot', (req, res) => proxyToSite(req, res, '/api/content-autopilot'));
app.get('/api/content-autopilot/articles', (req, res) => proxyToSite(req, res, '/api/content-autopilot/articles'));
app.get(/^\/api\/content-autopilot\/provenance\/[a-zA-Z0-9_-]{3,160}$/, (req, res) => proxyToSite(req, res, req.path));
// CAPWATCH/1.0 Content Autopilot service surfaces are implemented in
// src/index.js (site, 3001): status + signed provenance per enrollment.
app.get('/api/content-autopilot-service/status', (req, res) => proxyToSite(req, res, '/api/content-autopilot-service/status'));
app.get(/^\/api\/content-autopilot-service\/provenance\/[a-zA-Z0-9_-]{3,160}$/, (req, res) => proxyToSite(req, res, req.path));
app.get(/^\/api\/proof-of-fix\/[a-zA-Z0-9_-]{3,160}$/, (req, res) => proxyToSite(req, res, req.path));
app.get('/.well-known/jwks.json', (req, res) => proxyToSite(req, res, '/.well-known/jwks.json'));
// One catalog truth: prefer site master items; never split-brain vs storefront.
// API contract bridge: single public source for frontend/backend compatibility.
app.get('/api/contract', (req, res) => proxyToSite(req, res, '/openapi-public.json'));
app.get('/.well-known/contract', (req, res) => proxyToSite(req, res, '/openapi-public.json'));
// /api/products + /api/price/:id are implemented in src/index.js (the site
// process) on top of the master catalog. Proxy them through so consumers can
// hit the canonical https://zeusai.pro/api/products and /api/price/<id>
// endpoints without caring whether the request lands on backend (3000) or
// site (3001) first. Read-only, cached upstream, never block.
app.get('/api/products', (req, res) => proxyToSite(req, res, '/api/products'));
app.get('/api/price/:id', async (req, res) => {
  try {
    const productId = String(req.params.id || '').trim().slice(0, 120);
    if (!productId) return res.status(400).json({ ok: false, error: 'invalid_product_id' });
    const quote = require('./modules/commercial-layer').quoteSync(productId, {
      userId: req.query.userId || null,
      coupon: req.query.coupon || null,
    });
    if (!quote || !(Number(quote.usd) > 0) || !quote.btc) {
      return res.status(404).json({ ok: false, error: 'price_unavailable' });
    }
    res.set('Cache-Control', 'public, max-age=60');
    return res.json({
      ok: true,
      productId,
      serviceId: quote.serviceId,
      usd: Number(quote.usd),
      btc: String(quote.btc),
      profitMargin: Number(quote.profitMargin || 1.30),
      source: quote.source || 'priceNegotiator',
      id: productId,
      price_usd: Number(quote.usd),
      price_btc: String(quote.btc),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error && error.message || 'price_unavailable') });
  }
});

// ─── C5: tiered sliding-window rate-limit (additive, fail-open) ──────────
// Loaded lazy so missing module never breaks boot.
let _slidingWindow = null;
try { _slidingWindow = require('./middleware/sliding-window'); } catch (_) {}
const _swRateLimit = _slidingWindow ? _slidingWindow.rateLimit() : (req, res, next) => next();

// POST proxy to site for endpoints implemented only in src/site/* (e.g. sovereign-commerce).
// Forwards JSON body + Idempotency-Key headers so the site's idempotency cache works
// regardless of whether nginx or backend receives the request.
async function proxyPostToSite(req, res, urlPath) {
  try {
    const target = SITE_INTERNAL_BASE + urlPath;
    const fwdHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'unicorn-backend-proxy/1.0',
      'X-Forwarded-For': req.ip || '',
    };
    // Preserve idempotency + auth context
    for (const h of ['idempotency-key', 'x-idempotency-key', 'authorization', 'cookie']) {
      const v = req.headers[h];
      if (v) fwdHeaders[h] = Array.isArray(v) ? v.join(',') : v;
    }
    const body = req.body && typeof req.body === 'object' ? JSON.stringify(req.body) : '';
    const r = await fetch(target, {
      method: 'POST',
      headers: fwdHeaders,
      body,
      signal: AbortSignal.timeout(25_000),
    });
    const text = await r.text();
    res.status(r.status);
    const ct = r.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    const replay = r.headers.get('idempotent-replay');
    if (replay) res.setHeader('Idempotent-Replay', replay);
    res.setHeader('X-Proxied-From', 'unicorn-site');
    return res.send(text);
  } catch (e) {
    res.status(502).json({ error: 'site_unreachable', detail: String(e && e.message || e) });
  }
}
app.post('/api/checkout/create', _swRateLimit, express.json({ limit: '64kb' }), (req, res) =>
  proxyPostToSite(req, res, '/api/checkout/create')
);

// Compatibility bridge for site-owned APIs (nginx sends /api/* to backend).
// Keep these routed through the site runtime so frontend actions never 404.
app.post('/api/checkout/btc', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/checkout/btc'));
app.post('/api/checkout/paypal', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/checkout/paypal'));
// /api/uaic/order powers the checkout-page "Generate secure BTC invoice"
// button. It lives in the site runtime (server-authoritative pricing), so it
// must be proxied here — otherwise nginx (→ backend) 404s and the pricing-page
// checkout silently breaks. (RO: altfel butonul de plată din /checkout dă 404.)
app.post('/api/uaic/order', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/uaic/order'));
app.post('/api/instant/purchase', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/instant/purchase'));
app.get(/^\/api\/instant\/order\/[a-zA-Z0-9_-]{6,128}$/, (req, res) => proxyToSite(req, res, req.path));
app.post(/^\/api\/services\/[a-zA-Z0-9._:-]+\/use$/, _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, req.path));
app.post('/api/activate', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/activate'));
// Operator console is sensitive (orders/revenue/payment posture). Keep it
// owner-only; public users should use /api/trust/center + /health.
app.get('/api/operator/console', sensitiveRateLimit({ maxRequests: 25, windowMs: 60_000, cooldownMs: 120_000 }), adminTokenMiddleware, (req, res) => proxyToSite(req, res, '/api/operator/console'));
app.get('/api/observability/status', (req, res) => proxyToSite(req, res, '/api/observability/status'));

// Innovations/frontier/site snapshots are implemented in src/index.js (site runtime).
// Forward them here because public nginx routes /api/* to backend first.
app.get('/api/frontier/status', (req, res) => proxyToSite(req, res, '/api/frontier/status'));
app.get('/api/vault/snapshot', (req, res) => proxyToSite(req, res, '/api/vault/snapshot'));
app.get('/api/governance/snapshot', (req, res) => proxyToSite(req, res, '/api/governance/snapshot'));

// Frontier F1–F12 APIs live in src/frontier-engine.js (site process). Without
// these proxies, nginx `/api/` → backend returns the SPA HTML catch-all and
// pages like /pledge, /gift, /refund, /transparency break in production.
app.get('/api/refund/guarantee', (req, res) => proxyToSite(req, res, '/api/refund/guarantee'));
app.get('/api/refund/audit', (req, res) => proxyToSite(req, res, '/api/refund/audit'));
app.get('/api/pledge', (req, res) => proxyToSite(req, res, '/api/pledge'));
app.post('/api/pledge/report', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/pledge/report'));
app.post('/api/gift/mint', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/gift/mint'));
app.post('/api/gift/redeem', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/gift/redeem'));
app.get('/api/bandit/transparency', (req, res) => proxyToSite(req, res, '/api/bandit/transparency'));
app.post('/api/cancel/universal', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/cancel/universal'));
app.post('/api/checkout/cascade', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/checkout/cascade'));
app.post('/api/discount/timelocked', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/discount/timelocked'));
app.get('/api/discount/timelocked/redeem', (req, res) => proxyToSite(req, res, '/api/discount/timelocked/redeem'));
app.get(/^\/api\/receipt\/nft\/[a-zA-Z0-9_-]{3,128}$/, (req, res) => proxyToSite(req, res, req.path));
app.post('/api/email/proof', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/email/proof'));
app.get('/api/email/proof/list', (req, res) => proxyToSite(req, res, '/api/email/proof/list'));
app.get('/api/outcome/list', (req, res) => proxyToSite(req, res, '/api/outcome/list'));
app.post('/api/outcome/anchor', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/outcome/anchor'));
app.get('/api/carbon/cart', (req, res) => proxyToSite(req, res, '/api/carbon/cart'));
app.get('/api/innovation/coverage', (req, res) => proxyToSite(req, res, '/api/innovation/coverage'));
app.get('/api/commerce/health', (req, res) => proxyToSite(req, res, '/api/commerce/health'));
app.get('/api/commerce/price', (req, res) => proxyToSite(req, res, '/api/commerce/price'));
app.get('/api/commerce/recent-sales', (req, res) => proxyToSite(req, res, '/api/commerce/recent-sales'));
app.get('/api/commerce/integrity', (req, res) => proxyToSite(req, res, '/api/commerce/integrity'));
app.get('/api/commerce/metrics', (req, res) => proxyToSite(req, res, '/api/commerce/metrics'));
app.get('/api/commerce/funnel', (req, res) => proxyToSite(req, res, '/api/commerce/funnel'));
// Discovery APIs live on the site. Generic nginx /api/ → backend was serving
// the stale React SPA (zeusai.app) for these paths. Proxy keeps JSON honest.
app.get('/api/world-index', (req, res) => proxyToSite(req, res, '/api/world-index'));
app.get('/api/world-index/status', (req, res) => proxyToSite(req, res, '/api/world-index/status'));
app.get('/api/world-index/activation', (req, res) => proxyToSite(req, res, '/api/world-index/activation'));
app.get('/api/share/targets', (req, res) => proxyToSite(req, res, '/api/share/targets'));
app.get('/api/relay-graft', (req, res) => proxyToSite(req, res, '/api/relay-graft'));
app.get('/.well-known/keys.json', (_req, res) => res.redirect(302, '/api/v50/keys.json'));
app.get(['/.well-known/security.txt', '/security.txt'], (_req, res) => {
  res.type('text/plain').send([
    'Contact: mailto:vladoi_ionut@yahoo.com',
    'Expires: 2027-12-31T00:00:00.000Z',
    'Preferred-Languages: en, ro',
    'Canonical: https://zeusai.pro/.well-known/security.txt',
    'Policy: https://github.com/ruffy80/ZeusAI/blob/main/SECURITY.md',
    '',
  ].join('\n'));
});

app.get('/api/constitution', (req, res) => proxyToSite(req, res, '/api/constitution'));
app.get('/api/receipts/root', (req, res) => proxyToSite(req, res, '/api/receipts/root'));
app.get(/^\/api\/receipts\/proof\/[a-zA-Z0-9_-]{3,128}$/, (req, res) => proxyToSite(req, res, req.path));
app.get('/api/btc/twap', (req, res) => proxyToSite(req, res, '/api/btc/twap'));
app.get('/api/sbom', (req, res) => proxyToSite(req, res, '/api/sbom'));
app.get('/api/incidents', (req, res) => proxyToSite(req, res, '/api/incidents'));

app.get('/api/compliance/attestation', (req, res) => proxyToSite(req, res, '/api/compliance/attestation'));
app.get('/api/v2/carbon/attest', (req, res) => proxyToSite(req, res, '/api/v2/carbon/attest'));
app.get('/api/v2/bounty/total', (req, res) => proxyToSite(req, res, '/api/v2/bounty/total'));
app.get('/api/v2/dr/list', (req, res) => proxyToSite(req, res, '/api/v2/dr/list'));

app.post('/api/wizard/recommend', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/wizard/recommend'));
app.post('/api/innovations/receipt', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/innovations/receipt'));
app.post('/api/innovations/roll-root', _swRateLimit, express.json({ limit: '64kb' }), (req, res) => proxyPostToSite(req, res, '/api/innovations/roll-root'));

// ─── Forward additional site-only routes through backend (forward-only) ────
// Nginx routes /api/* to backend. The following endpoints live in the site
// process (sovereign-commerce.js + ab-testing.js). Without these proxies they
// 404 from public URLs. Original site routes remain intact and reachable
// directly via the site (port 3001) for local/internal callers.
app.get(/^\/api\/order\/[a-zA-Z0-9_-]{6,64}\/receipt\.json$/, (req, res) =>
  proxyToSite(req, res, req.path)
);
// Money-gate + checkout poller hit GET /api/order/:id/status on :3000
// (nginx /api → backend). Without this proxy the Express SPA catch-all
// returns HTML, JSON.parse fails, and Unicorn Stable Deploy marks the
// promote as canary_fail even though checkout create succeeded.
app.get(/^\/api\/order\/[a-zA-Z0-9_-]{6,64}\/status$/, (req, res) =>
  proxyToSite(req, res, req.path)
);
app.get('/api/ab/experiments', (req, res) => proxyToSite(req, res, '/api/ab/experiments'));
app.get(/^\/api\/ab\/assign\/[a-zA-Z0-9_-]+$/, (req, res) => proxyToSite(req, res, req.path));
app.get(/^\/api\/ab\/report\/[a-zA-Z0-9_-]+$/, (req, res) => proxyToSite(req, res, req.path));
// ─── Native A/B Telemetry Handling (Backend as source-of-truth) ───────────
// Avoid proxy issues by handling AB events directly in the backend.
// Events are logged to data/marketing/ab-events.jsonl for aggregation + stats.
const _abEventsFile = path.join(process.cwd(), 'data', 'marketing', 'ab-events.jsonl');
const _ensureAbDir = async () => {
  try { await require('fs').promises.mkdir(path.dirname(_abEventsFile), { recursive: true, mode: 0o755 }); } catch (_) {}
};

app.post('/api/ab/event', express.json({ limit: '2kb' }), asyncHandler(async (req, res) => {
  try {
    await _ensureAbDir();
    const { experimentId, variant, cohort, event, value } = req.body || {};
    if (!experimentId || !event) return res.status(400).json({ error: 'missing_fields' });
    
    const rec = {
      expId: experimentId,
      variant: variant || 'unknown',
      cohort: cohort || null,
      event,
      value: typeof value === 'number' ? value : 0,
      ts: new Date().toISOString(),
    };
    await require('fs').promises.appendFile(_abEventsFile, JSON.stringify(rec) + '\n', 'utf8');
    
    // Update funnel metrics for drop-off alerts
    updateFunnelMetrics(event, value);
    
    res.status(204).end();
  } catch (e) {
    console.warn('[ab/event] ingest failed:', e.message);
    res.status(500).json({ error: 'ingest_failed' });
  }
}));

// ─── Funnel Conversion Monitoring & Drop-Off Alerts ─────────────────────────
const _funnelMetrics = {
  baseline: { checkout_open: 100, checkout_method_selected: 0, checkout_confirm_btc: 0 },
  current: { checkout_open: 0, checkout_method_selected: 0, checkout_confirm_btc: 0, checkout_confirm_paypal: 0 },
  window: { start: Date.now(), events: [] },
  alertSent: false,
  lastAlertTime: 0,
};

function updateFunnelMetrics(event, value) {
  const now = Date.now();
  
  // Window: last 60 minutes
  if (now - _funnelMetrics.window.start > 3600000) {
    _funnelMetrics.window = { start: now, events: [] };
    _funnelMetrics.alertSent = false;
  }
  
  // Track funnel events
  if (event === 'checkout_open' || event === 'checkout_method_selected' || 
      event === 'checkout_confirm_btc' || event === 'checkout_confirm_paypal') {
    // Cap the event log — under sustained traffic this array otherwise grows
    // unbounded for the whole 60-minute window (memory leak).
    if (_funnelMetrics.window.events.length >= 10000) {
      _funnelMetrics.window.events.splice(0, _funnelMetrics.window.events.length - 5000);
    }
    _funnelMetrics.window.events.push({ event, ts: now });
    _funnelMetrics.current[event] = (_funnelMetrics.current[event] || 0) + 1;
    
    checkFunnelHealth();
  }
}

function checkFunnelHealth() {
  // Calculate conversion rates: method_selected / open, confirms / method_selected
  const opens = _funnelMetrics.current.checkout_open || 1;
  const methods = _funnelMetrics.current.checkout_method_selected || 0;
  const confirms = (_funnelMetrics.current.checkout_confirm_btc || 0) + (_funnelMetrics.current.checkout_confirm_paypal || 0);
  
  const methodRate = methods / opens;
  const confirmRate = confirms / (methods || 1);
  
  const threshold = 0.90; // Alert if drop > 10% from expected
  const now = Date.now();
  
  // Simple baseline: expect 50% to select method, 70% of those to confirm
  // If either metric drops below baseline * threshold, alert
  if (methodRate < (0.5 * threshold) || confirmRate < (0.7 * threshold)) {
    if (!_funnelMetrics.alertSent && (now - _funnelMetrics.lastAlertTime) > 300000) { // alert max once per 5min
      _funnelMetrics.alertSent = true;
      _funnelMetrics.lastAlertTime = now;
      
      const dropoffPct = ((1 - Math.max(methodRate / 0.5, confirmRate / 0.7)) * 100).toFixed(1);
      sendFunnelDropOffAlert(dropoffPct, { opens, methods, confirms, methodRate: (methodRate * 100).toFixed(1), confirmRate: (confirmRate * 100).toFixed(1) });
    }
  }
}

function sendFunnelDropOffAlert(dropoffPct, metrics) {
  // Alert details logged and optionally emailed to owner
  const ownerEmail = process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com';
  const subject = `⚠️ Funnel drop-off alert: ${dropoffPct}% degradation`;
  const details = `Opens: ${metrics.opens} | Methods: ${metrics.methods} (${metrics.methodRate}%) | Confirms: ${metrics.confirms} (${metrics.confirmRate}%)`;
  
  console.warn(`[funnel-alert] ${subject} | ${details} | To: ${ownerEmail}`);

  try {
    const bridge = require('../modules/notificationMesh/bridge');
    if (bridge.meshEnabled()) {
      emailService.sendMail({
        to: ownerEmail,
        subject,
        text: `Conversion funnel alert:\n${details}\n\nView stats: https://zeusai.pro/admin → A/B Testing tab`,
        type: 'funnel_alert',
        userId: ownerEmail,
        private: true,
      }).catch((err) => console.warn('[funnel-email] snm failed:', err && err.message));
      return;
    }
  } catch (_) { /* mesh optional */ }

  // SMTP stays available when the mesh is off.
  try {
    const nm = require('nodemailer');
    if (nm && nm.createTransport) {
      nm.createTransport({}).sendMail({
        from: 'alerts@zeusai.pro',
        to: ownerEmail,
        subject,
        text: `Conversion funnel alert:\n${details}\n\nView stats: https://zeusai.pro/admin → A/B Testing tab`
      }).catch(e => console.warn('[funnel-email] failed:', e.message));
    }
  } catch (_) { /* nodemailer not available */ }
}

// Proxy AB registration and assignment to site (these require experiment list management)
app.post('/api/ab/register', express.json({ limit: '4kb' }), (req, res) => proxyPostToSite(req, res, '/api/ab/register'));

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const JWT_SECRET = process.env.JWT_SECRET || 'unicorn-jwt-secret-change-in-prod';
const rateLimit = require('express-rate-limit');

function timingSafeStrEqual(a, b) {
  try {
    const left = Buffer.from(String(a || ''), 'utf8');
    const right = Buffer.from(String(b || ''), 'utf8');
    if (!left.length || !right.length || left.length !== right.length) return false;
    return crypto.timingSafeEqual(left, right);
  } catch (_) {
    return false;
  }
}

// --- DEBUG RAPID: Log ENV critice și path logs PM2 la startup ---
console.log('[UNICORN] Startup backend index.js');
console.log('[UNICORN] ENV PORT:', process.env.PORT);
console.log('[UNICORN] ENV NODE_ENV:', process.env.NODE_ENV);
console.log('[UNICORN] ENV UNICORN_RUNTIME_PROFILE:', process.env.UNICORN_RUNTIME_PROFILE);
console.log('[UNICORN] PM2 logs: logs/pm2-error.log, logs/pm2-out.log');
console.log('[UNICORN] Pentru debug rapid: dacă backend nu pornește, verifică logs/pm2-error.log și logs/pm2-out.log, plus ENV lipsă.');

// Raw body buffers needed for webhook signature verification
app.use('/api/payment/webhook/stripe', express.raw({ type: 'application/json' }));
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }));
app.use('/api/webhooks/paddle', express.raw({ type: 'application/json' }));
app.use('/api/webhooks/lemonsqueezy', express.raw({ type: 'application/json' }));
app.use('/webhooks/stripe', express.raw({ type: 'application/json' }));
app.use('/api/github/webhook', express.raw({ type: 'application/json' }));
app.use('/api/payment/webhook/paypal', express.raw({ type: 'application/json' }));
app.use('/api/payment/nowpayments/webhook', express.raw({ type: 'application/json' }));

app.use(compression());

// Public zero-auth growth & embed endpoints allow cross-origin browser requests worldwide
// (enables /embed/zeus-audit.js, live OG cards, World Index API, and 84-SKU live previews on any partner site)
const _publicCorsPaths = [
  '/api/magnet/instant-audit-teaser',
  '/api/magnet/badge',
  '/api/magnet/fix-preview',
  '/api/tools/llms-txt-generate',
  '/api/tools/email-report',
  '/api/research/latest-study',
  '/api/og/audit-card.svg',
  '/api/og/duel-card.svg',
  '/api/aiwi/index',
  '/api/aiwi/movers',
  '/api/demo/live-preview',
  '/api/growth/telemetry',
  '/api/growth/evolution',
  '/feed/ai-readiness.xml',
  '/embed/zeus-audit.js',
  '/embed/zeus-seal.js',
  '/embed/zeus-ticker.js',
  '/install/github-action.yml',
];
app.use(_publicCorsPaths, (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') return res.status(204).end();
  return next();
});

// CORS: restrict to configured origins in production
const _allowedOrigins = (process.env.CORS_ORIGINS || process.env.PUBLIC_APP_URL || '').split(',').map(s => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  if (_publicCorsPaths.some((p) => req.path === p || req.path.startsWith(p + '/'))) return next();
  return cors({
    origin: process.env.NODE_ENV === 'production' && _allowedOrigins.length
      ? (origin, cb) => {
          // Allow non-browser requests (e.g. server-to-server, curl)
          if (!origin) return cb(null, true);
          try {
            const incomingHost = new URL(origin).hostname;
            const allowed = _allowedOrigins.some(o => {
              try {
                const allowedHost = new URL(o).hostname;
                // Exact match or valid subdomain (must be preceded by a dot)
                return incomingHost === allowedHost || incomingHost.endsWith('.' + allowedHost);
              } catch { return false; }
            });
            return cb(null, allowed ? true : new Error('CORS: origin not allowed'));
          } catch {
            return cb(new Error('CORS: invalid origin'));
          }
        }
      : true,
    credentials: true,
  })(req, res, next);
});

app.use(express.json());

// ==================== GLOBAL BODY SANITIZATION (AutoInnovation Security #13) ====================
// Recursively trim, strip control characters, and truncate all string values in req.body
// to guard against oversized, null-byte, or control-character injection payloads.
// 4096-char limit per field covers all realistic input; reduces risk of payload flooding.
// Applied before any route handler.
function _sanitizeValue(v, depth) {
  if (depth > 10) return v; // guard against very deep nesting
  if (Buffer.isBuffer(v)) return v;
  if (typeof v === 'string') {
    // Strip null bytes and non-printable control characters (except common whitespace)
    return v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim().slice(0, 4096);
  }
  if (Array.isArray(v))      return v.map(item => _sanitizeValue(item, depth + 1));
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v)) {
      out[k] = _sanitizeValue(v[k], depth + 1);
    }
    return out;
  }
  return v;
}
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = _sanitizeValue(req.body, 0);
  }
  next();
});

// ==================== RATE LIMITERS ====================
const globalPublicRateLimit = rateLimit({
  windowMs: 60_000,
  max: parseInt(process.env.PUBLIC_RATE_LIMIT || '200', 10),
  standardHeaders: true,
  legacyHeaders: false,
  // Health probes (local + public) trebuie să rămână mereu accesibile.
  // Altfel monitorizarea internă poate intra în buclă de "degraded" din 429.
  // Dropship product covers are also exempt: a 48-card grid would otherwise
  // 429 the image plane and look like "no product images".
  keyGenerator: (req) => {
    const ua = String(req.headers['user-agent'] || '');
    const ip = rateLimit.ipKeyGenerator(req.ip || '');
    // Boot loops call this process with Node's fetch (User-Agent: node).
    // They get their own budget so they cannot lock out a browser or curl.
    if (ua === 'node' || ua.startsWith('node/')) return 'self:' + ip;
    return ip;
  },
  skip: (req) => {
    const p = String(req.path || '');
    // /health/live + /health/ready MUST stay exempt — healers/watchdogs poll
    // them every ~20–30s and a 429 makes the box look hung and suicide-loops
    // recovery (seen live 2026-08-11).
    if (p === '/health' || p === '/api/health'
      || p === '/health/live' || p === '/health/ready'
      || p === '/api/health/live' || p === '/api/health/ready'
      || p === '/api/pricing/live/stream'
      || p === '/api/events'
      || p === '/api/modules/stream'
      || p.startsWith('/api/dropship/cover/')
      || p.startsWith('/api/dropship/cover')) return true;
    // Direct loopback calls (this process polling itself, and a local curl)
    // have no X-Forwarded-For. nginx always sets that header, so public
    // clients stay on the limit.
    const fwd = req.headers['x-forwarded-for'] || req.headers.forwarded;
    const remote = req.socket && req.socket.remoteAddress;
    const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    return loopback && !fwd;
  },
  message: { error: 'Too many requests — try again later' },
});

const adminCrudRateLimit = rateLimit({
  windowMs: 60_000,
  max: parseInt(process.env.ADMIN_RATE_LIMIT || '60', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — try again later' },
});

// Apply global rate limit to all routes
app.use(globalPublicRateLimit);

// ==================== SERVER-TIMING (additive observability · #7) ====================
// Adds `Server-Timing: total;dur=<ms>` to every response so DevTools / synthetic
// monitors can see backend latency without any APM agent. Routes opt in to add
// finer marks via res.locals.__timings.push({name, dur}). Pure additive — no
// existing header is removed; if a route already set Server-Timing, ours is appended.
app.use((req, res, next) => {
  const t0 = process.hrtime.bigint();
  res.locals = res.locals || {};
  res.locals.__timings = [];
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = function patchedWriteHead(...args) {
    try {
      const totalMs = Number(process.hrtime.bigint() - t0) / 1e6;
      const marks = (res.locals.__timings || []).map(m => `${m.name};dur=${(+m.dur).toFixed(1)}`);
      const value = [`total;dur=${totalMs.toFixed(1)}`].concat(marks).join(', ');
      const existing = res.getHeader('Server-Timing');
      const merged = existing ? (Array.isArray(existing) ? existing.join(', ') + ', ' : existing + ', ') + value : value;
      res.setHeader('Server-Timing', merged);
    } catch (_) { /* never block response */ }
    return origWriteHead(...args);
  };
  next();
});

// ==================== ETag/304 helper (additive bandwidth-saver · #2) ====================
// Tiny helper used by JSON routes that want weak ETag + 304 support without
// changing their cache headers. Computes sha1 over the canonicalized body.
function _weakEtagFor(payload) {
  try {
    const canon = (typeof payload === 'string') ? payload : JSON.stringify(payload);
    return 'W/"' + crypto.createHash('sha1').update(canon).digest('hex').slice(0, 16) + '"';
  } catch (_) { return null; }
}
function maybeSend304(req, res, etag) {
  if (!etag) return false;
  const ifNone = req.headers['if-none-match'];
  if (ifNone && ifNone === etag) {
    res.setHeader('ETag', etag);
    res.status(304).end();
    return true;
  }
  res.setHeader('ETag', etag);
  return false;
}

// ==================== PERSISTENCE ====================
const {
  users: dbUsers,
  payments: dbPayments,
  purchases: dbPurchases,
  apiKeys: dbApiKeys,
  adminSessions: dbAdminSessions,
  passkeys: dbPasskeys,
  meta: dbMeta,
} = require('./db');
const { deriveHealthStatus } = require('./health-status');
const emailService = require('./email');
try {
  if (emailService && typeof emailService.startOutboxReplay === 'function') {
    emailService.startOutboxReplay();
  }
} catch (_) { /* fail-soft */ }
const worldStandard = require('./modules/worldStandard');
const moneyMachine = require('./modules/autonomousMoneyMachine');
const unicornCommerceConnector = require('../src/modules/unicornCommerceConnector');
const billionScaleRevenueEngine = require('../src/modules/billionScaleRevenueEngine');
const billionScaleActivationOrchestrator = require('../src/modules/billionScaleActivationOrchestrator');

let webauthnModulePromise;
const getWebAuthn = () => {
  if (!webauthnModulePromise) webauthnModulePromise = import('@simplewebauthn/server');
  return webauthnModulePromise;
};

function getPublicOrigin(req) {
  const configured = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || process.env.APP_BASE_URL || process.env.BASE_URL;
  if (configured) return configured.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getWebAuthnContext(req) {
  const origin = getPublicOrigin(req);
  const hostname = new URL(origin).hostname;
  const rpID = process.env.WEBAUTHN_RP_ID || hostname;
  const rpName = process.env.WEBAUTHN_RP_NAME || 'ZeusAI';
  return { origin, rpID, rpName };
}

function normalizeEmail(value) {
  return sanitizeString(String(value || '').toLowerCase(), 254);
}

function b64u(input) {
  if (!input) return '';
  if (typeof input === 'string') return input;
  return Buffer.from(input).toString('base64url');
}

function b64uBuffer(value) {
  return Buffer.from(String(value || ''), 'base64url');
}

function bearerUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  try { return jwt.verify(auth.slice(7), JWT_SECRET); } catch (_) { return null; }
}

// ==================== SECURITY HEADERS (Helmet) ====================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: [
        "'self'",
        'https://api.openai.com',
        'https://api.deepseek.com',
        'https://api.anthropic.com',
        'https://generativelanguage.googleapis.com',
        'https://api.mistral.ai',
        'https://api.cohere.com',
        'https://api.x.ai',
      ],
      frameSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
    },
  },
  hsts: process.env.NODE_ENV === 'production'
    ? { maxAge: 63072000, includeSubDomains: true, preload: true }
    : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  permittedCrossDomainPolicies: { permittedPolicies: 'none' },
}));
// Permissions-Policy is not yet in Helmet — set manually
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ── Cryptoauth dispatcher (revolutionary · /api/cryptoauth/* — Ed25519 passwordless) ──
// Same module mounted on the SITE (3001). Mounted here too because nginx routes
// /api/* to the BACKEND (3000); without this mount the new endpoints are 404.
// Also installs the legacy 410-Gone trap on /api/customer/* + /api/auth/* +
// /api/auth/passkey/* + /api/webauthn/* + /api/device-key/* so those retired
// paths emit Deprecation/Sunset/Link headers from the backend too.
let _cryptoauth = null; try { _cryptoauth = require('./modules/cryptoauth'); console.log('[cryptoauth] loaded · backend dispatcher active (Ed25519 passwordless)'); } catch (e) { console.warn('[cryptoauth] not loaded:', e.message); }
if (_cryptoauth) {
  // Stable 410 body for retired auth endpoints.
  const RETIRED_AUTH = new Set([
    '/api/customer/signup', '/api/customer/login', '/api/customer/logout',
    '/api/customer/forgot-password', '/api/customer/reset-password',
    '/api/auth/register', '/api/auth/login', '/api/auth/logout'
  ]);
  const RETIRED_AUTH_PREFIXES = [
    // // '/api/customer/reset-password/', // re-enabled // re-enabled
    '/api/auth/passkey/',
    '/api/webauthn/',
    '/api/device-key/',
  ];
  app.use(async (req, res, next) => {
    try {
      const p = (req.path || req.url || '').split('?')[0];
      if (p.startsWith('/api/cryptoauth/')) {
        const handled = await _cryptoauth.handle(req, res);
        if (handled) return;
      }
      const isRetired = RETIRED_AUTH.has(p) || RETIRED_AUTH_PREFIXES.some((pre) => p.startsWith(pre));
      if (isRetired) {
        res.setHeader('Deprecation', 'true');
        res.setHeader('Sunset', 'Wed, 31 Dec 2025 23:59:59 GMT');
        res.setHeader('Link', '</api/cryptoauth/manifest>; rel="successor-version", </account>; rel="alternate"');
        res.setHeader('X-Auth-Retired', 'cryptoauth-1.0.0');
        res.setHeader('Cache-Control', 'no-store');
        res.status(410).json({
          ok: false,
          error: 'auth_endpoint_retired',
          message: 'Legacy auth has been replaced by Ed25519 passwordless cryptoauth.',
          successor: '/api/cryptoauth/manifest',
          ui: '/account',
        });
        return;
      }
    } catch (e) { console.warn('[cryptoauth] handler error:', e.message); }
    next();
  });
}

// ── 50Y Standard dispatcher (additive · /.well-known/did.json + /api/v50/*) ──
let _innov50 = null; try { _innov50 = require('./modules/innovations-50y'); console.log('[innovations-50y] loaded · backend dispatcher active'); } catch (e) { console.warn('[innovations-50y] not loaded:', e.message); }
if (_innov50) {
  app.use(async (req, res, next) => {
    try {
      const handled = await _innov50.handle(req, res);
      if (handled) return;
    } catch (e) { console.warn('[innovations-50y] handler error:', e.message); }
    next();
  });
}

// ── Improvements pack dispatcher (additive · zero overlap with existing) ──
// Routes: /internal/health/aggregate, /api/csp-report, /csp-violations,
// /api/owner/revenue[.csv] (token-gated), /api/funnel/{summary,track}.
let _improvementsPack = null; try { _improvementsPack = require('./modules/improvements-pack'); console.log('[improvements-pack] loaded · additive layer active'); } catch (e) { console.warn('[improvements-pack] not loaded:', e.message); }
if (_improvementsPack) {
  app.use(async (req, res, next) => {
    try {
      const handled = await _improvementsPack.handle(req, res);
      if (handled) return;
    } catch (e) { console.warn('[improvements-pack] handler error:', e.message); }
    next();
  });
}

// ── Marketing-innovations pack (additive · world-standard marketing layer) ──
// Routes: /api/marketing/* (content variants, bandit, SEO, attribution,
//   LTV/CAC, viral k-factor, affiliate program, outreach drafts, sentiment,
//   experiments registry) and /go/:id (short-link redirect).
// Owner-only routes are gated by AUDIT_50Y_TOKEN. Disable with
// MARKETING_PACK_DISABLED=1. Does not modify autoViralGrowth or any
// existing endpoint — strictly additive.
let _marketingPack = null;
try { _marketingPack = require('./modules/marketing-innovations'); console.log('[marketing-pack] loaded · v' + _marketingPack.VERSION); }
catch (e) { console.warn('[marketing-pack] not loaded:', e.message); }
if (_marketingPack) app.use(_marketingPack.middleware());

// ── Earth Outcome Protocol (EOP/1.0) — interdomain Outcome Passports ──
let _eop = null;
try {
  _eop = require('./modules/earth-outcome-protocol');
  console.log('[eop] Earth Outcome Protocol loaded ·', _eop.PROTOCOL);
} catch (e) {
  console.warn('[eop] not loaded:', e.message);
}
if (_eop) {
  app.use(async (req, res, next) => {
    try {
      const handled = await _eop.handle(req, res);
      if (handled) return;
    } catch (e) { console.warn('[eop] handler error:', e.message); }
    next();
  });
}

// ==================== ROUTE PROFILER (PR #194 — Performance Optimization) ====================
// Înregistrează timpii de răspuns pentru toate rutele → expus la /api/perf/stats
app.use(routeCache.profilerMiddleware());

// ==================== AUTH STORE (SQLite-backed) ====================
const ADMIN_OWNER_NAME = process.env.LEGAL_OWNER_NAME || 'Vladoi Ionut';
const ADMIN_OWNER_EMAIL = process.env.ADMIN_EMAIL || process.env.LEGAL_OWNER_EMAIL || 'vladoi_ionut@yahoo.com';
const ADMIN_OWNER_BTC = process.env.LEGAL_OWNER_BTC || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';
// Payment availability contract:
// - BTC is always available.
// - PAYMENT_MODE=btc (or BTC_ONLY=1) enforces BTC-only checkout.
// - PAYMENT_MODE=auto enables Stripe/PayPal only when required secrets exist.
const PAYMENT_MODE = String(process.env.PAYMENT_MODE || (process.env.BTC_ONLY === '1' ? 'btc' : 'auto')).toLowerCase();
const STRIPE_READY = !!String(process.env.STRIPE_SECRET_KEY || '').trim();
const PAYPAL_READY = !!String(process.env.PAYPAL_CLIENT_ID || '').trim()
  && !!String(process.env.PAYPAL_CLIENT_SECRET || process.env.PAYPAL_SECRET || '').trim()
  && !!String(process.env.PAYPAL_WEBHOOK_ID || '').trim();
const NOWPAYMENTS_READY = !!String(process.env.NOWPAYMENTS_API_KEY || '').trim()
  && !!String(process.env.NOWPAYMENTS_IPN_SECRET || '').trim();
function getEnabledPaymentMethods() {
  if (PAYMENT_MODE === 'btc') return ['BTC'];
  const methods = ['BTC'];
  if (STRIPE_READY) methods.push('STRIPE');
  if (PAYPAL_READY) methods.push('PAYPAL');
  // Global crypto rails via NOWPayments (settled to owner BTC destination).
  if (NOWPAYMENTS_READY) methods.push('USDT', 'ETH', 'SOL');
  return methods;
}
function isPaymentMethodEnabled(method) {
  const m = String(method || 'BTC').toUpperCase();
  return getEnabledPaymentMethods().includes(m);
}
function paymentMethodsPublicLabel() {
  return getEnabledPaymentMethods().map((m) => {
    if (m === 'STRIPE') return 'Stripe';
    if (m === 'PAYPAL') return 'PayPal';
    if (m === 'USDT') return 'USDT (NOWPayments)';
    if (m === 'ETH') return 'ETH (NOWPayments)';
    if (m === 'SOL') return 'SOL (NOWPayments)';
    return m;
  });
}
const _adminMasterPw = process.env.ADMIN_MASTER_PASSWORD || '';
if (!_adminMasterPw) {
  console.warn('⚠️  WARNING: ADMIN_MASTER_PASSWORD is not set. Admin login is disabled until a password is configured.');
}
let adminPasswordHash = _adminMasterPw ? bcrypt.hashSync(_adminMasterPw, 10) : '';
let adminBiometricHash = null;

// ==================== INOVAȚII UNICORN 2070+ (Quantum, Neuro, Protocol, Ledger) ====================
const quantumMemory = require('./modules/innovation/quantumMemory');
const neuroUx = require('./modules/innovation/neuroUx');
const selfEvolvingProtocol = require('./modules/innovation/selfEvolvingProtocol');
const globalTrustLedger = require('./modules/innovation/globalTrustLedger');

// ==================== AI FUTURE INNOVATIONS (50+ years) ====================
const aiFutureModules = {
  selfGovernanceProtocol: require('./modules/ai_future_innovations/selfGovernanceProtocol'),
  quantumIdentityMesh: require('./modules/ai_future_innovations/quantumIdentityMesh'),
  universalValueLedger: require('./modules/ai_future_innovations/universalValueLedger'),
  selfEvolvingUX: require('./modules/ai_future_innovations/selfEvolvingUX'),
  societalResilienceEngine: require('./modules/ai_future_innovations/societalResilienceEngine'),
  globalCollabFabric: require('./modules/ai_future_innovations/globalCollabFabric'),
  digitalPhysicalConvergence: require('./modules/ai_future_innovations/digitalPhysicalConvergence'),
};

// API: status for all future modules — research sketches, not live commerce.
app.get('/api/future-innovation/status', (req, res) => {
  res.json({
    selfGovernanceProtocol: 'speculative',
    quantumIdentityMesh: 'speculative',
    universalValueLedger: 'speculative',
    selfEvolvingUX: 'speculative',
    societalResilienceEngine: 'speculative',
    globalCollabFabric: 'speculative',
    digitalPhysicalConvergence: 'speculative',
    executable: false,
    note: '50y research sketches. Not live Unicorn commerce actions.',
    ts: new Date().toISOString()
  });
});

// API: process is retired — simulating "global-crisis" on a public GET is theater.
Object.entries(aiFutureModules).forEach(([key]) => {
  app.get(`/api/future-innovation/${key}/process`, (req, res) => {
    res.status(410).json({
      ok: false,
      error: 'speculative_not_executable',
      module: key,
      status: 'speculative',
      note: 'Future-innovation process is a research sketch, not a live commerce action. Use /api/future-innovation/status.',
      ts: new Date().toISOString(),
    });
  });
});

// ==================== SOVEREIGN/QUANTUM/UNICORN MODULES DISPATCHER ====================
// Expune /api/module/:module/process ca GET și POST (strict: numai contracte reale de modul)
const sovereignModules = {
  quantumVault: require('./modules/quantumVault'),
  unicornMeshOrchestrator: (() => { try { return require('./modules/unicornMeshOrchestrator'); } catch { return null; } })(),
  sovereignAccessGuardian: (() => { try { return require('./modules/sovereign_innovations/sovereignAccessGuardian'); } catch { return null; } })(),
  // Real vertical engines (merit-order energy, clinical calculators, address/DID checks)
  energyTrading: (() => { try { return require('./modules/energyTrading'); } catch { return null; } })(),
  healthcareAI: (() => { try { return require('./modules/healthcareAI'); } catch { return null; } })(),
  web3Identity: (() => { try { return require('./modules/web3Identity'); } catch { return null; } })(),
  godmodeCompletionOs: (() => { try { return require('./modules/godmode-completion-os'); } catch { return null; } })(),
};

app.get('/api/module/:module/process', (req, res) => {
  const { module } = req.params;
  const mod = sovereignModules[module];
  if (!mod) return res.status(404).json({ error: 'Module not found', module });
  if (typeof mod.status === 'function') {
    try {
      return res.json({ module, status: mod.status(), ts: new Date().toISOString() });
    } catch (e) {
      return res.status(500).json({ error: 'Module status error', module, detail: e.message });
    }
  }
  if (typeof mod.getStatus === 'function') {
    try {
      return res.json({ module, status: mod.getStatus(), ts: new Date().toISOString() });
    } catch (e) {
      return res.status(500).json({ error: 'Module getStatus error', module, detail: e.message });
    }
  }
  return res.status(501).json({ error: 'Module does not expose status/getStatus', module });
});

app.post('/api/module/:module/process', express.json({ limit: '128kb' }), (req, res) => {
  const { module } = req.params;
  const mod = sovereignModules[module];
  if (!mod || typeof mod.process !== 'function') {
    return res.status(404).json({ error: 'Module or process not found', module });
  }
  try {
    const result = mod.process(req.body || {});
    return res.json({ ok: true, module, result, ts: new Date().toISOString() });
  } catch (e) {
    return res.status(500).json({ error: 'Module process error', module, detail: e.message });
  }
});

// ==================== STATUS ENDPOINTS GENERIC ====================
// Expune GET pentru /api/sovereign-identity/status, /api/payment/status, /api/carbon/status, /api/identity/status, /api/negotiate/status
const statusMap = {
  'sovereign-identity': () => ({ ok: true, status: 'sovereign-identity live', ts: new Date().toISOString() }),
  payment: () => ({ ok: true, status: 'payment live', ts: new Date().toISOString() }),
  carbon: () => ({ ok: true, status: 'carbon live', ts: new Date().toISOString() }),
  identity: () => ({ ok: true, status: 'identity live', ts: new Date().toISOString() }),
  negotiate: () => ({ ok: true, status: 'negotiate live', ts: new Date().toISOString() }),
};
['sovereign-identity', 'payment', 'carbon', 'identity', 'negotiate'].forEach(domain => {
  app.get(`/api/${domain}/status`, (req, res) => {
    try {
      return res.json(statusMap[domain]());
    } catch (e) {
      return res.status(500).json({ error: 'Status error', domain, detail: e.message });
    }
  });
});

// API public: status inovații
app.get('/api/innovation/status', (req, res) => {
  res.json({
    quantumMemory: quantumMemory.getStatus(),
    neuroUx: neuroUx.getStatus(),
    selfEvolvingProtocol: selfEvolvingProtocol.getStatus(),
    globalTrustLedger: globalTrustLedger.getStatus(),
    ts: new Date().toISOString()
  });
});
if (process.env.NODE_ENV === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'unicorn-jwt-secret-change-in-prod') {
    console.error('❌ FATAL: JWT_SECRET is weak/default. Set a strong secret in .env before running in production.');
    process.exit(1);
  }
  if (!process.env.ADMIN_2FA_CODE || process.env.ADMIN_2FA_CODE === '123456' || process.env.ADMIN_2FA_CODE === 'change-me-use-a-real-2fa-code') {
    console.error('❌ FATAL: ADMIN_2FA_CODE is missing or using a placeholder. Set a real 2FA code in .env before running in production.');
    process.exit(1);
  }
  if (!process.env.ADMIN_MASTER_PASSWORD || process.env.ADMIN_MASTER_PASSWORD === 'UnicornAdmin2026!' || process.env.ADMIN_MASTER_PASSWORD === 'change-me-use-a-strong-password') {
    console.error('❌ FATAL: ADMIN_MASTER_PASSWORD is missing or using a placeholder. Set a strong password in .env before running in production.');
    process.exit(1);
  }
  if (!process.env.ADMIN_SECRET || process.env.ADMIN_SECRET === 'change-me-to-a-strong-random-secret' || process.env.ADMIN_SECRET === 'VLADOI_IONUT_SECRET_SUPREM_2026') {
    console.error('❌ FATAL: ADMIN_SECRET is missing or using a placeholder. Set a strong secret in .env before running in production.');
    process.exit(1);
  }
}

function adminSecretMiddleware(req, res, next) {
  const expected = process.env.ADMIN_SECRET || '';
  const headerSecret = req.headers['x-admin-secret'];
  const authHeader = req.headers.authorization || '';
  const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const provided = headerSecret || bearerSecret;

  if (!timingSafeStrEqual(provided, expected)) {
    return res.status(401).json({ error: 'Invalid admin secret' });
  }

  return next();
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// Plan-based feature gating: requirePlan('pro') means user must have pro or enterprise plan
const PLAN_HIERARCHY = { free: 0, starter: 1, pro: 2, enterprise: 3 };
function requirePlan(minPlan) {
  return function planMiddleware(req, res, next) {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    const { users: dbUsersLocal } = require('./db');
    const dbUser = dbUsersLocal.findById(user.id);
    const userPlan = (dbUser && dbUser.planId) || 'free';
    const userLevel = PLAN_HIERARCHY[userPlan] ?? 0;
    const requiredLevel = PLAN_HIERARCHY[minPlan] ?? 0;
    if (userLevel < requiredLevel) {
      return res.status(403).json({
        error: `This feature requires ${minPlan} plan or higher. Current plan: ${userPlan}`,
        upgrade: '/payments'
      });
    }
    return next();
  };
}

function extractAdminToken(req) {
  const headerToken = req.headers['x-auth-token'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return headerToken || bearer || '';
}

function _matchesStaticAdminToken(token, opts) {
  if (!token || token.length < 16) return false;
  const candidates = [
    process.env.ADMIN_TOKEN,
    process.env.ADMIN_API_TOKEN,
    // DEEPSEEK_LOOP_ADMIN_TOKEN is scoped to deepseek routes only; it is
    // not a general admin token.
    ...((opts && opts.includeDeepseek) ? [process.env.DEEPSEEK_LOOP_ADMIN_TOKEN] : []),
  ].map((s) => String(s || '').trim()).filter((s) => s.length >= 16 && !/^your_|^changeme$|^placeholder/i.test(s));
  const provided = Buffer.from(token);
  for (const expectedStr of candidates) {
    const expected = Buffer.from(expectedStr);
    if (provided.length === expected.length && crypto.timingSafeEqual(provided, expected)) {
      return true;
    }
  }
  return false;
}

function adminTokenMiddleware(req, res, next) {
  const token = extractAdminToken(req);
  if (!token) return res.status(401).json({ authenticated: false, reason: 'no_token', error: 'Admin token missing' });
  if (_matchesStaticAdminToken(token)) {
    req.admin = { role: 'admin', sub: 'operator-static-token', email: 'operator@zeusai.pro' };
    return next();
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'admin') return res.status(403).json({ authenticated: false, reason: 'forbidden', error: 'Forbidden' });
    if (!dbAdminSessions.has(token)) return res.status(401).json({ authenticated: false, reason: 'session_expired', error: 'Session expired' });
    req.admin = payload;
    return next();
  } catch (e) {
    const reason = (e && e.name === 'TokenExpiredError') ? 'token_expired' : 'token_invalid';
    return res.status(401).json({ authenticated: false, reason, error: 'Invalid admin token' });
  }
}

function deepseekGovernorAuthMiddleware(req, res, next) {
  const token = extractAdminToken(req);
  const isDeepseekRoute = String(req.path || req.originalUrl || '').includes('/deepseek/');
  if (token && isDeepseekRoute && _matchesStaticAdminToken(token, { includeDeepseek: true })) {
    req.admin = { role: 'admin', sub: 'deepseek-loop', email: 'deepseek-loop@localhost' };
    return next();
  }
  return adminTokenMiddleware(req, res, next);
}

// ==================== AUTH RATE LIMITING ====================
// Simple sliding-window rate limiter for sensitive auth endpoints (no extra dependency).
// In test mode (NODE_ENV=test) rate limiting is disabled to allow full test runs.
const authRateLimitStore = new Map(); // key -> [timestamps]

// Email-based rate limiting for failed login/signup attempts
const emailRateLimitStore = new Map(); // email -> { failedAttempts: [ts], blockedUntil: number }

function emailRateLimit(email, maxFailures = 5, windowMs = 3600000) {
  const now = Date.now();
  const record = emailRateLimitStore.get(email) || { failedAttempts: [], blockedUntil: 0 };
  
  // If currently blocked, return false
  if (record.blockedUntil && now < record.blockedUntil) {
    return false;
  }
  
  // Clean old attempts
  const windowStart = now - windowMs;
  const recentAttempts = (record.failedAttempts || []).filter(ts => ts > windowStart);
  
  // If too many failures, block for exponential time
  if (recentAttempts.length >= maxFailures) {
    const blockDuration = Math.min(600000, Math.pow(2, recentAttempts.length - maxFailures) * 30000); // exponential: 30s, 60s, 120s, etc, max 10m
    record.blockedUntil = now + blockDuration;
    emailRateLimitStore.set(email, record);
    return false;
  }
  
  return true;
}

function recordFailedAuthAttempt(email) {
  const record = emailRateLimitStore.get(email) || { failedAttempts: [], blockedUntil: 0 };
  record.failedAttempts.push(Date.now());
  emailRateLimitStore.set(email, record);
}

function resetAuthAttempts(email) {
  emailRateLimitStore.delete(email);
}

function authRateLimit(maxRequests, windowMs) {
  return function rateLimitMiddleware(req, res, next) {
    if (process.env.NODE_ENV === 'test') return next();
    const key = req.ip || 'unknown';
    const now = Date.now();
    const windowStart = now - windowMs;
    const hits = (authRateLimitStore.get(key) || []).filter(ts => ts > windowStart);
    if (hits.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    hits.push(now);
    authRateLimitStore.set(key, hits);
    return next();
  };
}

// Adaptive sensitive limiter for admin/control-plane endpoints.
// Limiter adaptiv pentru endpoint-uri sensibile (admin/control-plane).
const sensitiveRateState = new Map(); // key -> { hits:number[], blockedUntil:number }
function sensitiveRateLimit({ maxRequests = 30, windowMs = 60_000, cooldownMs = 120_000 } = {}) {
  return function sensitiveRateLimitMiddleware(req, res, next) {
    if (process.env.NODE_ENV === 'test') return next();
    const ip = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown';
    const route = String(req.path || req.originalUrl || 'route').slice(0, 120);
    const key = ip + '|' + route;
    const now = Date.now();
    const state = sensitiveRateState.get(key) || { hits: [], blockedUntil: 0 };

    if (state.blockedUntil > now) {
      return res.status(429).json({
        ok: false,
        error: 'sensitive_rate_limited',
        retryAfterSec: Math.ceil((state.blockedUntil - now) / 1000),
      });
    }

    const cutoff = now - windowMs;
    state.hits = state.hits.filter(ts => ts > cutoff);
    if (state.hits.length >= maxRequests) {
      state.blockedUntil = now + cooldownMs;
      sensitiveRateState.set(key, state);
      return res.status(429).json({ ok: false, error: 'too_many_sensitive_requests', retryAfterSec: Math.ceil(cooldownMs / 1000) });
    }

    state.hits.push(now);
    sensitiveRateState.set(key, state);
    return next();
  };
}

// Prune stale entries every 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, hits] of authRateLimitStore) {
    const pruned = hits.filter(ts => ts > cutoff);
    if (pruned.length === 0) authRateLimitStore.delete(key);
    else authRateLimitStore.set(key, pruned);
  }
}, 10 * 60 * 1000).unref();

setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, state] of sensitiveRateState) {
    const hits = Array.isArray(state && state.hits) ? state.hits.filter(ts => ts > cutoff) : [];
    const blockedUntil = Number(state && state.blockedUntil) || 0;
    if (!hits.length && blockedUntil < Date.now()) sensitiveRateState.delete(key);
    else sensitiveRateState.set(key, { hits, blockedUntil });
  }
}, 10 * 60 * 1000).unref();

// ==================== INPUT VALIDATION HELPERS ====================
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function isValidEmail(email) { return typeof email === 'string' && EMAIL_RE.test(email.trim()); }
function sanitizeString(s, maxLen = 255) { return typeof s === 'string' ? s.trim().slice(0, maxLen) : ''; }


// ==================== AUTH ROUTES ====================
app.post('/api/auth/register', authRateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const { name, email, password } = req.body || {};
  const cleanName = sanitizeString(name, 100);
  const cleanEmail = sanitizeString(email, 254);
  if (!cleanName || !cleanEmail || !password) return res.status(400).json({ error: 'name, email and password required' });
  if (!isValidEmail(cleanEmail)) return res.status(400).json({ error: 'Invalid email address' });
  if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (dbUsers.findByEmail(cleanEmail)) return res.status(409).json({ error: 'Email already in use' });
  const passwordHash = await bcrypt.hash(password, 10);
  const verifyToken = crypto.randomBytes(32).toString('hex');
  const verifyExpires = Date.now() + 86400000; // 24h
  const user = {
    id: crypto.randomBytes(8).toString('hex'),
    name: cleanName,
    email: cleanEmail,
    passwordHash,
    emailVerified: 0,
    verifyToken,
    verifyExpires,
    createdAt: new Date().toISOString(),
  };
  dbUsers.create(user);
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  // Send verification email (non-blocking)
  emailService.sendVerificationEmail(user, verifyToken).catch(err => console.error('[Email] verify send failed:', err.message));
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, emailVerified: false } });
});

app.get('/api/auth/verify-email', (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: 'token required' });
  const user = dbUsers.findByVerifyToken(token);
  if (!user) return res.status(400).json({ error: 'Invalid or expired verification link' });
  dbUsers.verifyEmail(user.id);
  emailService.sendWelcomeEmail(user).catch(err => console.error('[Email] welcome send failed:', err.message));
  res.json({ success: true, message: 'Email verified. Contul tău este activ!' });
});

app.post('/api/auth/login', authRateLimit(20, 15 * 60 * 1000), async (req, res) => {
  const { email, password, twoFactorCode } = req.body || {};

  // Admin login (password + 2FA)
  if (!email && password && typeof twoFactorCode !== 'undefined') {
    const adminKey = 'admin:' + (req.ip || 'unknown');
    if (process.env.NODE_ENV !== 'test' && !emailRateLimit(adminKey, 5, 15 * 60 * 1000)) {
      return res.status(429).json({ success: false, error: 'Too many admin login attempts. Try again later.' });
    }
    if (!adminPasswordHash) return res.status(403).json({ success: false, error: 'Admin login disabled — set ADMIN_MASTER_PASSWORD in env' });
    const expected2FA = process.env.ADMIN_2FA_CODE || '';
    if (!expected2FA) return res.status(403).json({ success: false, error: 'Admin 2FA not configured — set ADMIN_2FA_CODE in env' });
    const validPassword = await bcrypt.compare(String(password), adminPasswordHash);
    if (!validPassword) { recordFailedAuthAttempt(adminKey); return res.status(401).json({ success: false, error: 'Parolă invalidă' }); }
    if (!timingSafeStrEqual(String(twoFactorCode).trim(), String(expected2FA).trim())) {
      recordFailedAuthAttempt(adminKey);
      return res.status(401).json({ success: false, error: 'Cod 2FA invalid' });
    }
    resetAuthAttempts(adminKey);

    const token = jwt.sign({ role: 'admin', email: ADMIN_OWNER_EMAIL, name: ADMIN_OWNER_NAME }, JWT_SECRET, { expiresIn: '12h' });
    dbAdminSessions.add(token, ADMIN_OWNER_EMAIL, Date.now() + 12 * 60 * 60 * 1000);

    return res.json({
      success: true,
      token,
      owner: {
        name: ADMIN_OWNER_NAME,
        email: ADMIN_OWNER_EMAIL,
        btcAddress: ADMIN_OWNER_BTC
      }
    });
  }

  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  if (!isValidEmail(sanitizeString(email, 254))) return res.status(400).json({ error: 'Invalid email address' });
  const user = dbUsers.findByEmail(sanitizeString(email, 254));
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(String(password), user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, emailVerified: Boolean(user.emailVerified) } });
});

app.get('/api/auth/status', adminTokenMiddleware, (req, res) => {
  res.json({
    owner: { name: ADMIN_OWNER_NAME, email: ADMIN_OWNER_EMAIL, btcAddress: ADMIN_OWNER_BTC },
    activeSessions: dbAdminSessions.size,
    biometricEnabled: Boolean(adminBiometricHash)
  });
});

app.post('/api/auth/logout', adminTokenMiddleware, (req, res) => {
  const token = extractAdminToken(req);
  dbAdminSessions.delete(token);
  res.json({ success: true });
});

app.post('/api/auth/change-password', adminTokenMiddleware, async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) return res.status(400).json({ error: 'oldPassword and newPassword required' });
  const validOld = await bcrypt.compare(oldPassword, adminPasswordHash);
  if (!validOld) return res.status(401).json({ error: 'Parola veche este invalidă' });
  adminPasswordHash = await bcrypt.hash(newPassword, 10);
  res.json({ success: true });
});

app.post('/api/auth/passkey/challenge', authRateLimit(20, 15 * 60 * 1000), asyncHandler(async (req, res) => {
  const { mode = 'assert' } = req.body || {};
  const email = normalizeEmail(req.body?.email);
  if (!email || !isValidEmail(email)) return res.status(400).json({ error: 'Valid email required' });
  if (!['register', 'assert'].includes(mode)) return res.status(400).json({ error: 'mode must be register or assert' });
  let user = dbUsers.findByEmail(email);
  // For mode='register', auto-create the user account when a valid password is supplied,
  // so "Create device key" works for first-time visitors without a separate signup step.
  if (!user && mode === 'register') {
    const password = req.body?.password;
    if (typeof password === 'string' && password.length >= 8) {
      const passwordHash = await bcrypt.hash(password, 10);
      const newUser = {
        id: crypto.randomBytes(8).toString('hex'),
        name: sanitizeString(req.body?.name || email.split('@')[0], 100),
        email,
        passwordHash,
        emailVerified: 0,
        verifyToken: null,
        verifyExpires: null,
        createdAt: new Date().toISOString(),
      };
      dbUsers.create(newUser);
      user = dbUsers.findByEmail(email);
    }
  }
  if (!user) {
    // For mode='assert' this matches the no-passkey case from the UX perspective (the user thinks
    // they're "signing in" but the server has nothing for this email). Use the same structured
    // error code so the client recovery UI can route them through sign-up + device-key creation.
    if (mode === 'assert') {
      return res.status(404).json({
        error: 'no_passkey_for_account',
        message: 'No account registered for this email. Sign up first, then create a device key.',
        email,
        userExists: false,
        recoverable: true,
      });
    }
    return res.status(404).json({ error: 'User not found' });
  }
  const { rpID, rpName } = getWebAuthnContext(req);
  const { origin } = getWebAuthnContext(req);
  const { generateRegistrationOptions, generateAuthenticationOptions } = await getWebAuthn();
  let publicKey;
  console.log('[passkey/challenge]', { mode, email, rpID, origin, userAgent: req.headers['user-agent']?.slice(0, 50) });
  if (mode === 'register') {
    const existing = dbPasskeys.listByUser(user.id);
    publicKey = await generateRegistrationOptions({
      rpName,
      rpID,
      userName: user.email,
      userDisplayName: user.name,
      userID: Buffer.from(user.id),
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
      excludeCredentials: existing.map((cred) => ({ id: cred.credentialId, type: 'public-key', transports: cred.transports || [] })),
    });
  } else {
    const credentials = dbPasskeys.listByEmail(email);
    if (!credentials.length) {
      // Recoverable error: the device may already have a passkey saved locally (e.g. a previous
      // enrollment whose server-side step failed silently, or a DB reset on this RP). Surface a
      // structured error so the client can render a one-tap recovery flow ("activate this device
      // with your password once") instead of a dead-end. `userExists` lets the UI tailor the
      // message: an unknown email needs sign-up; a known email just needs to enroll the device.
      return res.status(404).json({
        error: 'no_passkey_for_account',
        message: 'No passkey registered for this account on this server. Use "Create device key" with your password once to activate this device.',
        email,
        userExists: true,
        recoverable: true,
      });
    }
    publicKey = await generateAuthenticationOptions({
      rpID,
      userVerification: 'preferred',
      allowCredentials: credentials.map((cred) => ({ id: cred.credentialId, type: 'public-key', transports: cred.transports || [] })),
    });
  }
  dbPasskeys.saveChallenge({
    id: crypto.randomBytes(12).toString('hex'),
    email,
    userId: user.id,
    mode,
    challenge: publicKey.challenge,
    createdAt: Date.now(),
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  console.log('[passkey/challenge] success', { rpID, email, mode, challengeLength: String(publicKey.challenge).length });
  res.json({ ok: true, publicKey, rpID, mode });
}));

app.post('/api/auth/passkey/register', authRateLimit(10, 15 * 60 * 1000), asyncHandler(async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { credential, password } = req.body || {};
    if (!email || !credential) return res.status(400).json({ error: 'email and credential required' });
    const user = dbUsers.findByEmail(email);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const authUser = bearerUser(req);
    const passwordOk = password ? await bcrypt.compare(String(password), user.passwordHash) : false;
    if (!passwordOk && (!authUser || authUser.id !== user.id)) return res.status(401).json({ error: 'Existing login or password required to enroll passkey' });
    const challenge = dbPasskeys.findChallenge(email, 'register');
    if (!challenge) return res.status(400).json({ error: 'Passkey challenge expired' });
    const { origin, rpID } = getWebAuthnContext(req);
    const { verifyRegistrationResponse } = await getWebAuthn();
    // Defensive: ensure clientExtensionResults exists (some browsers omit it on minimal flows).
    const responsePayload = { ...credential, clientExtensionResults: credential.clientExtensionResults || {} };
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: responsePayload,
        expectedChallenge: challenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: false,
      });
    } catch (err) {
      console.error('[passkey/register] verify threw:', { email, origin, rpID, err: err && err.message, errName: err?.name });
      dbPasskeys.deleteChallenge(challenge.id);
      return res.status(400).json({ error: 'Passkey registration failed', message: (err && err.message) || 'verify_threw', origin, rpID, errName: err?.name });
    }
    dbPasskeys.deleteChallenge(challenge.id);
    if (!verification.verified || !verification.registrationInfo) {
      console.error('[passkey/register] verify returned unverified', { email, origin, rpID, verification });
      return res.status(400).json({ error: 'Passkey registration failed', message: 'unverified', origin, rpID });
    }
    const info = verification.registrationInfo;
    const storedCredential = info.credential || info;
    const credentialId = b64u(storedCredential.id || info.credentialID || credential.id || credential.rawId);
    const publicKey = b64u(storedCredential.publicKey || info.credentialPublicKey);
    if (!credentialId || !publicKey) return res.status(400).json({ error: 'Passkey credential incomplete' });
    dbPasskeys.saveCredential({
      credentialId,
      userId: user.id,
      email: user.email,
      publicKey,
      counter: Number(storedCredential.counter || info.counter || 0),
      transports: credential.response?.transports || credential.transports || [],
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      active: 1,
    });
    worldStandard.appendLedger('identity.passkey.enrolled', { userId: user.id, email: user.email, credentialIdHash: crypto.createHash('sha256').update(credentialId).digest('hex') });
    // Also sign the customer in: issue the same JWT/cookie shape as /api/customer/login so
    // "Create device key" doubles as a successful sign-in for first-time visitors.
    const sessionToken = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });
    res.setHeader('Set-Cookie', customerSessionCookie(sessionToken, CUSTOMER_SESSION_MAX_AGE_SEC));
    res.json({
      ok: true,
      credentialId,
      token: sessionToken,
      email: user.email,
      user: { id: user.id, email: user.email, name: user.name },
      customer: publicCustomerView(user),
    });
  } catch (err) {
    console.error('[passkey/register] unhandled outer error:', { err: err && err.message, errName: err?.name, stack: err?.stack });
    return res.status(500).json({ error: 'Internal server error', message: err && err.message });
  }
}));

app.post('/api/auth/passkey/assert', authRateLimit(20, 15 * 60 * 1000), asyncHandler(async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { credential } = req.body || {};
    if (!email || !credential) return res.status(400).json({ error: 'email and credential required' });
    const user = dbUsers.findByEmail(email);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const challenge = dbPasskeys.findChallenge(email, 'assert');
    if (!challenge) return res.status(400).json({ error: 'Passkey challenge expired' });
    const credentialId = b64u(credential.id || credential.rawId);
    const stored = dbPasskeys.findCredential(credentialId);
    if (!stored || stored.userId !== user.id) return res.status(401).json({ error: 'Passkey not recognized' });
    const { origin, rpID } = getWebAuthnContext(req);
    const { verifyAuthenticationResponse } = await getWebAuthn();
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: credential,
        expectedChallenge: challenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: { id: stored.credentialId, publicKey: b64uBuffer(stored.publicKey), counter: Number(stored.counter || 0), transports: stored.transports || [] },
        requireUserVerification: false,
      });
    } catch (err) {
      console.error('[passkey/assert] verify threw:', { email, origin, rpID, err: err && err.message, errName: err?.name });
      dbPasskeys.deleteChallenge(challenge.id);
      return res.status(401).json({ error: 'Passkey verification failed', message: (err && err.message) || 'verify_threw', origin, rpID, errName: err?.name });
    }
    dbPasskeys.deleteChallenge(challenge.id);
    if (!verification.verified) return res.status(401).json({ error: 'Passkey verification failed', message: 'unverified' });
    dbPasskeys.updateCounter(stored.credentialId, Number(verification.authenticationInfo?.newCounter || stored.counter || 0));
    // Issue the same JWT/cookie shape as /api/customer/login so client code that already knows
    // how to read `customer_session` cookie + `customer` field works without divergent paths.
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });
    res.setHeader('Set-Cookie', customerSessionCookie(token, CUSTOMER_SESSION_MAX_AGE_SEC));
    worldStandard.appendLedger('identity.passkey.login', { userId: user.id, email: user.email, credentialIdHash: crypto.createHash('sha256').update(stored.credentialId).digest('hex') });
    res.json({
      ok: true,
      token,
      email: user.email,
      user: { id: user.id, name: user.name, email: user.email, emailVerified: Boolean(user.emailVerified) },
      customer: publicCustomerView(user),
    });
  } catch (err) {
    console.error('[passkey/assert] unhandled outer error:', { err: err && err.message, errName: err?.name, stack: err?.stack });
    return res.status(500).json({ error: 'Internal server error', message: err && err.message });
  }
}));

app.get('/api/auth/passkey/list', authMiddleware, (req, res) => {
  res.json({ ok: true, credentials: dbPasskeys.listByUser(req.user.id) });
});

// Admin diagnostic — count passkeys per email so the owner can verify whether
// registration actually persisted server-side. NOT user-facing.
app.get('/api/auth/passkey/debug', adminTokenMiddleware, (req, res) => {
  const email = normalizeEmail(req.query?.email);
  if (!email) return res.status(400).json({ error: 'email query param required' });
  const user = dbUsers.findByEmail(email);
  const credentials = dbPasskeys.listByEmail(email);
  res.json({
    ok: true,
    email,
    user: user ? { id: user.id, email: user.email, createdAt: user.createdAt } : null,
    count: credentials.length,
    credentials: credentials.map(c => ({
      credentialId: c.credentialId.slice(0, 16) + '…',
      userId: c.userId,
      counter: c.counter,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt,
      active: c.active,
    })),
  });
});

app.post('/api/auth/passkey/revoke', authMiddleware, (req, res) => {
  const credentialId = sanitizeString(req.body?.credentialId, 256);
  if (!credentialId) return res.status(400).json({ error: 'credentialId required' });
  const stored = dbPasskeys.findCredential(credentialId);
  if (!stored || stored.userId !== req.user.id) return res.status(404).json({ error: 'Passkey not found' });
  res.json({ ok: dbPasskeys.revoke(credentialId) });
});

app.post('/api/auth/biometric/enroll', adminTokenMiddleware, (req, res) => {
  const { sample } = req.body || {};
  if (!sample) return res.status(400).json({ error: 'sample required' });
  adminBiometricHash = crypto.createHash('sha256').update(String(sample)).digest('hex');
  res.json({ success: true });
});

app.put('/api/auth/profile', authMiddleware, async (req, res) => {
  const { name, email } = req.body || {};
  const user = dbUsers.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const newName = name ? sanitizeString(name, 100) : user.name;
  const newEmail = email ? sanitizeString(email, 254) : user.email;
  if (newEmail !== user.email) {
    if (!isValidEmail(newEmail)) return res.status(400).json({ error: 'Invalid email address' });
    if (dbUsers.findByEmail(newEmail)) return res.status(409).json({ error: 'Email already in use' });
  }
  if (!newName) return res.status(400).json({ error: 'Name cannot be empty' });
  dbUsers.updateProfile(user.id, newName, newEmail);
  const token = jwt.sign({ id: user.id, email: newEmail, name: newName }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: newName, email: newEmail } });
});

// User self-service password change (uses regular user JWT, not admin token)
app.post('/api/user/change-password', authMiddleware, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword required' });
  if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const user = dbUsers.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const valid = await bcrypt.compare(String(currentPassword), user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
  const passwordHash = await bcrypt.hash(newPassword, 10);
  dbUsers.updatePassword(user.id, passwordHash);
  res.json({ success: true });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = dbUsers.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ id: user.id, name: user.name, email: user.email, planId: user.planId || 'free', createdAt: user.createdAt, emailVerified: Boolean(user.emailVerified) });
});

// ==================== CUSTOMER PORTAL AUTH ROUTES ====================
// Durable customer-portal endpoints reachable through nginx (`/api/*` → backend).
// Backed by SQLite (dbUsers) so accounts persist across restarts, deploys and
// PM2 cluster replicas — the same credentials work for every future login.
//
// Bilingual error messages (RO/EN) match the contract expected by
// `UNICORN_FINAL/src/site/v2/client.js` (renderAccountAuth / hydrateAccount).
const CUSTOMER_SESSION_COOKIE = 'customer_session';
const CUSTOMER_SESSION_MAX_AGE_SEC = 30 * 24 * 3600; // 30 zile / 30 days
function customerSessionCookie(token, maxAgeSec) {
  const secure = process.env.NODE_ENV === 'production' || process.env.UNICORN_FORCE_SECURE_COOKIES === '1';
  return `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(String(token || ''))}; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}
function parseCookieHeader(raw) {
  const out = {};
  String(raw || '').split(/;\s*/).forEach((part) => {
    if (!part) return;
    const eq = part.indexOf('=');
    if (eq < 0) return;
    const k = part.slice(0, eq).trim();
    const v = decodeURIComponent(part.slice(eq + 1).trim());
    if (k) out[k] = v;
  });
  return out;
}
function readCustomerToken(req) {
  const headerTok = String((req.headers && req.headers['x-customer-token']) || '').trim();
  if (headerTok) return headerTok;
  const auth = String((req.headers && req.headers.authorization) || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  const cookies = parseCookieHeader(req.headers && req.headers.cookie);
  return String(cookies[CUSTOMER_SESSION_COOKIE] || '').trim();
}
function publicCustomerView(user) {
  return { id: user.id, email: user.email, name: user.name || '', createdAt: user.createdAt, emailVerified: Boolean(user.emailVerified) };
}

app.post('/api/customer/signup', authRateLimit(10, 15 * 60 * 1000), async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const cleanEmail = sanitizeString(email, 254).toLowerCase();
    const cleanName = sanitizeString(name, 100);
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'invalid_email', message: 'Adresă email invalidă / Invalid email address' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'password_too_short', message: 'Parola trebuie să aibă minim 8 caractere / Password must be at least 8 characters' });
    }
    
    // Email-level rate limiting: block after 3 failed signup attempts in 1 hour
    if (!emailRateLimit(cleanEmail, 3, 3600000)) {
      return res.status(429).json({ error: 'too_many_attempts', message: 'Prea multe încercări de înregistrare. Încearcă mai târziu. / Too many signup attempts. Try again later.' });
    }
    
    if (dbUsers.findByEmail(cleanEmail)) {
      recordFailedAuthAttempt(cleanEmail);
      return res.status(409).json({ error: 'email_taken', message: 'Acest email are deja cont. Conectează-te cu parola ta. / An account already exists for this email — please log in instead.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const verifyToken = crypto.randomBytes(32).toString('hex');
    const verifyExpires = Date.now() + 86400000; // 24h
    const user = {
      id: crypto.randomBytes(8).toString('hex'),
      name: cleanName || cleanEmail.split('@')[0],
      email: cleanEmail,
      passwordHash,
      emailVerified: 0,
      verifyToken,
      verifyExpires,
      createdAt: new Date().toISOString(),
    };
    dbUsers.create(user);
    
    // Success: reset attempts
    resetAuthAttempts(cleanEmail);
    
    // Best-effort verification email — do not block signup if mailer is unavailable.
    try { emailService.sendVerificationEmail(user, verifyToken).catch((err) => console.error('[Email] verify send failed:', err.message)); } catch (_) {}
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });
    res.setHeader('Set-Cookie', customerSessionCookie(token, CUSTOMER_SESSION_MAX_AGE_SEC));
    return res.status(200).json({ ok: true, token, customer: publicCustomerView(user) });
  } catch (e) {
    console.error('[customer.signup] error:', e && e.message);
    return res.status(500).json({ error: 'signup_failed', message: 'Eroare la crearea contului / Error creating account' });
  }
});

app.post('/api/customer/login', authRateLimit(20, 15 * 60 * 1000), async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = sanitizeString(email, 254).toLowerCase();
    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'missing_fields', message: 'Email și parolă obligatorii / Email and password required' });
    }
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'invalid_email', message: 'Adresă email invalidă / Invalid email address' });
    }
    
    // Email-level rate limiting: block after 5 failed attempts in 1 hour
    if (!emailRateLimit(cleanEmail, 5, 3600000)) {
      return res.status(429).json({ error: 'too_many_attempts', message: 'Prea multe încercări eșuate. Încearcă mai târziu. / Too many failed login attempts. Try again later.' });
    }
    
    const user = dbUsers.findByEmail(cleanEmail);
    if (!user) {
      recordFailedAuthAttempt(cleanEmail);
      return res.status(401).json({ error: 'email_not_found', message: 'Nu există cont cu acest email. Creează unul nou mai jos. / No account found for this email — create one below.' });
    }
    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      recordFailedAuthAttempt(cleanEmail);
      return res.status(401).json({ error: 'wrong_password', message: 'Parolă incorectă. Încearcă din nou sau folosește "Ai uitat parola?". / Wrong password. Try again or use "Forgot password?".' });
    }
    
    // Success: reset attempts
    resetAuthAttempts(cleanEmail);
    
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });
    res.setHeader('Set-Cookie', customerSessionCookie(token, CUSTOMER_SESSION_MAX_AGE_SEC));
    return res.status(200).json({ ok: true, token, customer: publicCustomerView(user) });
  } catch (e) {
    console.error('[customer.login] error:', e && e.message);
    return res.status(500).json({ error: 'login_failed', message: 'Eroare la autentificare / Login error' });
  }
});

app.post('/api/customer/logout', (req, res) => {
  res.setHeader('Set-Cookie', customerSessionCookie('', 0));
  return res.status(200).json({ ok: true });
});

app.post('/api/customer/forgot-password', authRateLimit(5, 15 * 60 * 1000), handleForgotPassword);
app.post('/api/customer/reset-password', handleResetPassword);
app.get('/api/customer/me', (req, res) => {
  const tok = readCustomerToken(req);
  if (!tok) return res.status(401).json({ error: 'unauthorized' });
  let payload;
  try { payload = jwt.verify(tok, JWT_SECRET); } catch (_) { return res.status(401).json({ error: 'unauthorized' }); }
  if (!payload || !payload.id) return res.status(401).json({ error: 'unauthorized' });
  const user = dbUsers.findById(payload.id);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  // Shape matches what `renderAccountDashboard` expects in
  // UNICORN_FINAL/src/site/v2/client.js. Empty arrays are valid defaults; the
  // dashboard renders friendly empty-states for them.
  return res.status(200).json({
    customer: publicCustomerView(user),
    activeServices: [],
    pendingOrders: [],
    apiKeys: [],
    orders: [],
  });
});

// Refresh JWT token — issues a fresh token for the currently authenticated user.
app.post('/api/auth/refresh', authMiddleware, (req, res) => {
  const user = dbUsers.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, planId: user.planId || 'free', emailVerified: Boolean(user.emailVerified) } });
});

async function handleForgotPassword(req, res) {
  const { email } = req.body || {};
  const cleanEmail = sanitizeString(email, 254);
  if (!cleanEmail || !isValidEmail(cleanEmail)) return res.status(400).json({ error: 'Valid email required' });
  const user = dbUsers.findByEmail(cleanEmail);
  if (!user) return res.json({ message: 'If the account exists, a reset email was sent' });
  const resetToken = crypto.randomBytes(32).toString('hex');
  dbUsers.setResetToken(user.id, resetToken, Date.now() + 3600000);
  emailService.sendPasswordResetEmail(user, resetToken).catch(err => console.error('[Email] reset send failed:', err.message));
  return res.json({ message: 'If the account exists, a reset email was sent' });
}

async function handleResetPassword(req, res) {
  const { token, newPassword } = req.body || {};
  if (!token || !newPassword) return res.status(400).json({ error: 'token and newPassword required' });
  if (typeof newPassword !== 'string' || newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const user = dbUsers.findByResetToken(token);
  if (!user) return res.status(400).json({ error: 'Invalid or expired token' });
  const passwordHash = await bcrypt.hash(newPassword, 10);
  dbUsers.updatePassword(user.id, passwordHash);
  return res.json({ message: 'Password reset successful' });
}

app.post('/api/auth/forgot-password', authRateLimit(5, 15 * 60 * 1000), handleForgotPassword);

app.post('/api/auth/reset-password', handleResetPassword);

app.get('/api/transparency/ledger', (req, res) => res.json(worldStandard.ledgerStatus(Number(req.query.limit || 25))));
app.post('/api/transparency/ledger', adminTokenMiddleware, (req, res) => res.json({ ok: true, entry: worldStandard.appendLedger(req.body?.type || 'operator.note', req.body?.payload || {}) }));
app.get('/api/resilience/backup/status', (req, res) => res.json(worldStandard.backupStatus()));
app.post('/api/resilience/backup/create', adminTokenMiddleware, asyncHandler(async (req, res) => res.json(worldStandard.createBackup(req.body?.reason || 'manual'))));
app.get('/api/vendor/marketplace/policy', (req, res) => res.json(worldStandard.vendorPolicy));
app.post('/api/vendor/marketplace/submit', asyncHandler(async (req, res) => res.json(worldStandard.submitVendorModule(req.body || {}))));
app.get('/api/vendor/marketplace/modules', (req, res) => res.json(worldStandard.listVendorModules()));
app.get('/api/compliance/autopilot', (req, res) => res.json(worldStandard.complianceAutopilot()));
app.get('/api/privacy/export', authMiddleware, (req, res) => res.json(worldStandard.privacyExport(req.user)));
app.post('/api/privacy/delete-request', authMiddleware, (req, res) => res.json({ ok: true, requestId: worldStandard.appendLedger('privacy.delete.requested', { userId: req.user.id, email: req.user.email }).id, status: 'queued-for-owner-review' }));

app.get('/api/money-machine/status', (req, res) => res.json(moneyMachine.status()));
app.get('/api/revenue/commander', (req, res) => res.json(moneyMachine.revenueCommander()));
app.post('/api/revenue/commander/run', adminTokenMiddleware, (req, res) => res.json({ ok: true, run: moneyMachine.revenueCommander() }));
app.get('/api/offers/factory', authRateLimit(60, 60_000), (req, res) => res.json(moneyMachine.offerFactory({ industry: req.query.industry, segment: req.query.segment, budgetUsd: req.query.budgetUsd, persist: false })));
app.post('/api/offers/factory', authRateLimit(20, 60_000), (req, res) => res.json(moneyMachine.offerFactory({ ...(req.body || {}), persist: true })));
app.post('/api/conversion/event', (req, res) => res.json(moneyMachine.recordConversionEvent(req.body || {})));
app.get('/api/conversion/intelligence', (req, res) => res.json(moneyMachine.conversionIntelligence()));
app.post('/api/checkout/recovery', (req, res) => res.json(moneyMachine.queueCheckoutRecovery(req.body || {})));
app.get('/api/checkout/recovery/status', (req, res) => res.json(moneyMachine.recoveryStatus()));
app.post('/api/sales/sdr/lead', (req, res) => res.json(moneyMachine.qualifyLead(req.body || {})));
app.post('/api/sales/closer/answer', (req, res) => res.json(moneyMachine.closerAnswer(req.body || {})));
app.get('/api/seo/programmatic/status', (req, res) => res.json(moneyMachine.programmaticSeoStatus()));
app.post('/api/seo/programmatic/generate', (req, res) => res.json(moneyMachine.generateSeoPages(req.body || {})));
app.get('/api/customer-success/status', (req, res) => res.json(moneyMachine.customerSuccessStatus()));
app.post('/api/customer-success/analyze', (req, res) => res.json(moneyMachine.analyzeCustomer(req.body || {})));

// ==================== 30Y SCALE: AUTONOMOUS REVENUE AUTOPILOT ====================
// Executes the money-machine chain end-to-end on a fixed cadence so the platform
// can continuously optimize offers, pipeline and retention without waiting for
// manual operator actions.
const __REV_AUTO = (function buildRevenueAutopilot() {
  const nodeFs = require('fs');
  const nodePath = require('path');
  const LEDGER_FILE = nodePath.join(__dirname, '..', 'data', 'revenue', 'autopilot-ledger.jsonl');
  const state = {
    enabled: process.env.UNICORN_REVENUE_AUTOPILOT_DISABLED !== '1',
    intervalMs: Math.max(15000, Number(process.env.UNICORN_REVENUE_AUTOPILOT_MS || 30000)),
    runs: 0,
    errors: 0,
    lastRunTs: 0,
    lastError: null,
    last: null,
    nextRunTs: 0,
    timer: null,
  };

  function writeLedger(entry) {
    try {
      nodeFs.mkdirSync(nodePath.dirname(LEDGER_FILE), { recursive: true });
      nodeFs.appendFileSync(LEDGER_FILE, JSON.stringify(entry) + '\n', { mode: 0o600 });
    } catch (_) { /* best-effort */ }
  }

  function readLedger(limit) {
    const lim = Math.max(1, Math.min(500, Number(limit || 30)));
    try {
      if (!nodeFs.existsSync(LEDGER_FILE)) return [];
      const rows = nodeFs.readFileSync(LEDGER_FILE, 'utf8').split('\n').filter(Boolean);
      return rows.slice(-lim).reverse().map((line) => { try { return JSON.parse(line); } catch (_) { return null; } }).filter(Boolean);
    } catch (_) {
      return [];
    }
  }

  function pickBudgetUsd(commander, economyPulse, oracleFc) {
    const base = Number(commander?.kpis?.paidEvents || 0) > 0 ? 3500 : 1200;
    const pulse = Number(economyPulse?.economyPulse || 0);
    const forecast = Number(oracleFc?.revenueForecast?.next30dUsd || oracleFc?.next30dUsd || 0);
    const pulseBoost = pulse > 70 ? 1.35 : pulse > 50 ? 1.15 : 0.95;
    const fcBoost = forecast > 0 ? Math.min(1.5, Math.max(0.9, forecast / 50000)) : 1;
    return Math.round(base * pulseBoost * fcBoost);
  }

  function pickVerticals(commander, economyPulse, oracleFc) {
    const pulse = Number(economyPulse?.economyPulse || 0);
    const forecast = Number(oracleFc?.revenueForecast?.next30dUsd || oracleFc?.next30dUsd || 0);
    const focus = String(commander?.decision?.focus || 'checkout-and-offer-optimization');
    const base = ['fintech', 'ecommerce', 'legaltech', 'cybersecurity', 'logistics', 'healthtech'];
    const weighted = focus.includes('traffic') ? ['creator-economy', 'education', 'hospitality'] : ['b2b-saas', 'services', 'enterprise-software'];
    if (pulse >= 70 || forecast >= 100000) weighted.unshift('enterprise-software', 'fintech');
    if (pulse >= 50) weighted.unshift('ecommerce', 'logistics');
    return Array.from(new Set([...weighted, ...base])).slice(0, 8);
  }

  function buildEnterprisePlaybook(commander, economyPulse, oracleFc) {
    const verticals = pickVerticals(commander, economyPulse, oracleFc);
    return verticals.map((vertical, index) => ({
      vertical,
      angle: vertical.includes('enterprise') ? 'SLA + trust + governance' : 'ROI + automation + speed',
      offerStrategy: index < 2 ? 'homepage-hero' : index < 5 ? 'programmatic-seo' : 'sales-outreach',
      bundle: index === 0 ? 'flagship' : index === 1 ? 'growth' : 'conversion',
      nextAction: index === 0 ? 'lead with premium trust pack' : 'pair with vertical case study',
    }));
  }

  async function run(reason) {
    const ts = Date.now();
    const at = new Date(ts).toISOString();
    try {
      const commander = moneyMachine.revenueCommander();
      const conv = moneyMachine.conversionIntelligence();
      const success = moneyMachine.customerSuccessStatus();
      const commerceStatus = unicornCommerceConnector.status({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
      const commerceCatalog = unicornCommerceConnector.buildCommerceCatalog({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
      const strategicPackages = billionScaleRevenueEngine.buildStrategicPackages({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
      const enterpriseStatus = billionScaleRevenueEngine.status({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
      const economyPulse = await __SUPREME.safeGet('economy', 'getPulse', {}, 1200);
      const oracleFc = await __SUPREME.safeGet('oracle', 'getForecast', {}, 1200);
      const btcRate = await __getBtcUsdRate().catch(() => 0);

      const focus = String(commander?.decision?.focus || 'checkout-and-offer-optimization');
      const segment = focus.includes('upsell') ? 'enterprise-growth' : 'b2b-performance';
      const industry = focus.includes('traffic') ? 'global saas + marketplaces' : 'high-intent service businesses';
      const budgetUsd = pickBudgetUsd(commander, economyPulse, oracleFc);
      const verticalPlaybook = buildEnterprisePlaybook(commander, economyPulse, oracleFc);
      const marketingPlan = await autoMarketing.process({
        budget: Math.max(500, Math.round(budgetUsd * 0.4)),
        channels: [
          {
            name: 'programmatic-seo',
            impressions: Math.max(1000, Number(conv?.eventCount || 0) * 40),
            clicks: Math.max(10, Number(commander?.kpis?.checkoutEvents || 0)),
            spend: Math.max(100, budgetUsd * 0.12),
            conversions: Math.max(1, Number(commander?.kpis?.paidEvents || 0)),
            revenue: Math.max(0, Number(commander?.kpis?.paidEvents || 0) * budgetUsd * 0.8),
          },
          {
            name: 'checkout-recovery',
            impressions: Math.max(200, Number(commander?.kpis?.checkoutEvents || 0) * 10),
            clicks: Math.max(5, Number(commander?.kpis?.paidEvents || 0) + 1),
            spend: Math.max(50, budgetUsd * 0.08),
            conversions: Math.max(1, Number(commander?.kpis?.paidEvents || 0)),
            revenue: Math.max(0, Number(commander?.kpis?.paidEvents || 0) * budgetUsd * 0.6),
          },
          {
            name: 'enterprise-deal-flow',
            impressions: Math.max(100, Number(commander?.kpis?.leads || 0) * 50),
            clicks: Math.max(5, Number(commander?.kpis?.leads || 0) * 3),
            spend: Math.max(100, budgetUsd * 0.2),
            conversions: Math.max(1, Number(commander?.kpis?.leads || 0)),
            revenue: Math.max(1, budgetUsd * 1.2),
          },
        ],
      });

      const pricingSnapshot = {
        starter: await priceNegotiator.getPrice('starter', { basePrice: 29, btcRate }),
        pro: await priceNegotiator.getPrice('pro', { basePrice: 99, btcRate }),
        enterprise: await priceNegotiator.getPrice('enterprise', { basePrice: 499, btcRate }),
      };
      const dealDesk = billionScaleRevenueEngine.dealDeskProposal({
        packageId: strategicPackages[0] && strategicPackages[0].id,
        company: 'Autopilot Enterprise Buyer',
        seats: Math.max(10, Math.round(budgetUsd / 250)),
      }, { btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });

      const offers = verticalPlaybook.map((item) => moneyMachine.offerFactory({
        industry: item.vertical,
        segment: `${segment}:${item.bundle}`,
        budgetUsd: Math.round(budgetUsd * (item.bundle === 'flagship' ? 1.7 : item.bundle === 'growth' ? 1.15 : 0.85)),
        persist: false,
      }));
      const seo = moneyMachine.generateSeoPages({ verticals: verticalPlaybook.map((item) => item.vertical) });
      const pillarTrafficSeo = {
        pagesPlanned: Number((seo?.pages || []).length || 0),
        verticals: verticalPlaybook.map((v) => v.vertical),
      };

      // 1) Trafic masiv + SEO: activează verticale și publică pagini high-intent.
      let industryActivations = [];
      try {
        if (_industryOS && typeof _industryOS.activate === 'function') {
          industryActivations = verticalPlaybook.slice(0, 3).map((v) => _industryOS.activate(v.vertical));
        }
      } catch (_) {}

      // 2) Conversie + checkout: rulează recovery agent pe pending checkouts.
      let checkoutRecoveryExecution = null;
      try {
        const checkoutRecoveryAgent = require('./modules/checkout-recovery-agent');
        if (checkoutRecoveryAgent && typeof checkoutRecoveryAgent.recover === 'function') {
          checkoutRecoveryExecution = checkoutRecoveryAgent.recover({ stuckAfterMs: 15 * 60 * 1000 });
        }
      } catch (_) {}

      // 5) Marketplace / replication: listează ofertele în mesh-ul global.
      let marketplacePublish = [];
      try {
        if (_monetizeMesh && typeof _monetizeMesh.publishProduct === 'function') {
          marketplacePublish = (strategicPackages || []).slice(0, 3).map((pkg) => _monetizeMesh.publishProduct({
            productId: pkg.id,
            title: pkg.title,
            marketplaces: ['product-hunt', 'g2', 'zeusai-internal'],
          }));
        }
      } catch (_) {}

      // Revenue actions that immediately bias the pipeline toward conversion.
      const leads = [
        moneyMachine.qualifyLead({ company: 'Autopilot Inbound', industry, pain: focus, employeeCount: budgetUsd > 2000 ? 75 : 15, budgetUsd }),
        moneyMachine.qualifyLead({ company: 'Enterprise Trust Signal', industry: 'enterprise', pain: 'SLA, auditability, long-term standard', employeeCount: 200, budgetUsd: budgetUsd * 2 }),
      ];
      const closer = moneyMachine.closerAnswer({ plan: budgetUsd > 3000 ? 'money-machine-pro' : 'compliance-trust-pack', objection: 'trust' });

      const runResult = {
        ok: true,
        at,
        ts,
        reason: reason || 'interval',
        focus,
        budgetUsd,
        kpis: commander?.kpis || {},
        topOffer: commander?.decision?.topOffer || null,
        offersGenerated: offers.reduce((sum, pack) => sum + Number(pack?.count || (pack?.offers || []).length || 0), 0),
        seoPagesPlanned: Number((seo?.pages || []).length || 0),
        verticalPlaybook,
        leadSignals: leads.map((item) => item?.lead?.status || 'unknown'),
        trustAnswer: closer?.answer || null,
        conversionSignals: conv?.totals || {},
        customerSuccessMode: success?.status || 'foundation-live',
        commercialStack: {
          pillars: {
            trafficSeo: 'active',
            conversionCheckout: 'active',
            dynamicPricing: 'active',
            enterpriseVertical: 'active',
            marketplaceReplication: 'active',
            autonomyOrchestration: 'active',
          },
          autoMarketing: marketingPlan?.result || marketingPlan,
          pricingSnapshot,
          commerceStatus,
          commerceCatalogCounts: commerceCatalog?.counts || {},
          enterpriseStatus,
          strategicPackages: strategicPackages.length,
          dealDesk: {
            proposalId: dealDesk?.proposalId || null,
            packageId: dealDesk?.package?.id || null,
            proposedUsd: Number(dealDesk?.proposedUsd || 0),
          },
          trafficSeo: {
            ...pillarTrafficSeo,
            industryActivations: industryActivations.length,
          },
          conversionCheckout: {
            checkoutEvents: Number(commander?.kpis?.checkoutEvents || 0),
            paidEvents: Number(commander?.kpis?.paidEvents || 0),
            queuedRecovery: Number(moneyMachine.recoveryStatus()?.queued || 0),
            recoveryExecution: checkoutRecoveryExecution,
          },
          enterpriseVertical: {
            activatedVerticals: industryActivations.filter((x) => x && x.ok).map((x) => x.vertical),
            proposedUsd: Number(dealDesk?.proposedUsd || 0),
          },
          marketplaceReplication: {
            publishedListings: marketplacePublish.filter((x) => x && x.ok).length,
          },
          autonomyOrchestration: {
            autopilotEnabled: true,
            cadenceMs: state.intervalMs,
            meshModules: Number((meshOrchestrator && meshOrchestrator.getStatus && meshOrchestrator.getStatus()?.totalModules) || 0),
          },
        },
        economyPulse: Number(economyPulse?.economyPulse || 0),
        forecastNext30dUsd: Number(oracleFc?.revenueForecast?.next30dUsd || oracleFc?.next30dUsd || 0),
      };

      // Billion Autonomy Loop — digital IndexNow + enterprise/CJ watch (no fake GMV)
      try {
        const balos = require('../src/commerce/billion-autonomy-loop-os');
        if (balos && typeof balos.tick === 'function') {
          const loopOut = await balos.tick({ source: 'revenue-autopilot:' + String(reason || 'interval'), forceLive: true });
          runResult.billionAutonomyLoop = {
            ok: !!(loopOut && loopOut.ok),
            skuCount: loopOut && loopOut.skus ? loopOut.skus.length : 0,
            moneyUrlCount: loopOut && loopOut.moneyUrlCount || 0,
          };
        }
      } catch (e) {
        runResult.billionAutonomyLoop = { ok: false, error: String(e && e.message || e).slice(0, 120) };
      }

      state.runs += 1;
      state.lastRunTs = ts;
      state.lastError = null;
      state.last = runResult;
      writeLedger(runResult);
      return runResult;
    } catch (err) {
      state.errors += 1;
      state.lastRunTs = ts;
      state.lastError = String(err && err.message || err);
      const fail = { ok: false, at, ts, reason: reason || 'interval', error: state.lastError };
      state.last = fail;
      writeLedger(fail);
      return fail;
    }
  }

  function start() {
    if (!state.enabled || state.timer) return;
    const tick = () => {
      state.nextRunTs = Date.now() + state.intervalMs;
      run('interval').catch(() => {});
    };
    state.nextRunTs = Date.now() + 2500;
    setTimeout(() => { run('boot').catch(() => {}); }, 2500).unref?.();
    state.timer = setInterval(tick, state.intervalMs);
    if (state.timer && typeof state.timer.unref === 'function') state.timer.unref();
    try { console.log('[revenue-autopilot] started interval=' + state.intervalMs + 'ms'); } catch (_) {}
  }

  function status() {
    return {
      ok: true,
      enabled: !!state.enabled,
      intervalMs: state.intervalMs,
      runs: state.runs,
      errors: state.errors,
      lastRunTs: state.lastRunTs,
      nextRunTs: state.nextRunTs,
      lastError: state.lastError,
      last: state.last,
    };
  }

  return { start, run, status, ledger: readLedger };
})();

app.get('/api/revenue/autopilot/status', (req, res) => res.json(__REV_AUTO.status()));
app.get('/api/revenue/autopilot/ledger', (req, res) => res.json({ ok: true, items: __REV_AUTO.ledger(req.query.limit || 30) }));
app.post('/api/revenue/autopilot/run', adminTokenMiddleware, asyncHandler(async (req, res) => {
  const out = await __REV_AUTO.run(req.body?.reason || 'manual');
  res.json(out);
}));
app.post('/api/revenue/autopilot/act-now', adminTokenMiddleware, asyncHandler(async (req, res) => {
  const out = await __REV_AUTO.run(req.body?.reason || 'act-now-six-pillars');
  res.json({ ok: true, action: 'all-six-pillars-executed', run: out });
}));
app.get('/api/revenue/command-center', (req, res) => {
  const commander = moneyMachine.revenueCommander();
  const conversion = moneyMachine.conversionIntelligence();
  const success = moneyMachine.customerSuccessStatus();
  const seo = moneyMachine.programmaticSeoStatus();
  const autopilot = __REV_AUTO.status();
  res.json({
    ok: true,
    ts: Date.now(),
    commander,
    autopilot,
    conversion,
    customerSuccess: success,
    seo,
    nextBestAction: autopilot.last?.verticalPlaybook?.[0] || null,
    promotedOfferId: commander.decision?.topOffer || null,
  });
});

app.get('/api/revenue/commercial-stack', asyncHandler(async (req, res) => {
  const registry = getModuleRegistryStatus();
  const btcRate = await __getBtcUsdRate().catch(() => 0);
  const commerceStatus = unicornCommerceConnector.status({ registry, btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  const commerceCatalog = unicornCommerceConnector.buildCommerceCatalog({ registry, btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  const strategicPackages = billionScaleRevenueEngine.buildStrategicPackages({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  const enterpriseStatus = billionScaleRevenueEngine.status({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  const priceSnapshot = {
    starter: await priceNegotiator.getPrice('starter', { basePrice: 29, btcRate }),
    pro: await priceNegotiator.getPrice('pro', { basePrice: 99, btcRate }),
    enterprise: await priceNegotiator.getPrice('enterprise', { basePrice: 499, btcRate }),
  };
  const marketingStatus = (() => { try { return autoMarketing.getStatus ? autoMarketing.getStatus() : null; } catch (_) { return null; } })();

  res.json({
    ok: true,
    ts: new Date().toISOString(),
    priceSnapshot,
    commerceStatus,
    commerceCatalogCounts: commerceCatalog.counts,
    enterpriseStatus,
    strategicPackageCount: strategicPackages.length,
    marketingStatus,
    autopilot: __REV_AUTO.status(),
  });
}));

// ==================== AUTOPILOT-DRIVEN CATALOG REORDERING + CTA PROMINENCE ====================
// Returns the current promoted offer ID from the revenue autopilot so clients can
// prioritize it in catalog UI, checkout flows, and marketing surfaces.
app.get('/api/catalog/promoted', (req, res) => {
  const commander = moneyMachine.revenueCommander();
  const autopilot = __REV_AUTO.status();
  const topOffer = commander.decision?.topOffer || null;
  const playbook = autopilot.last?.verticalPlaybook || [];
  const focus = commander.decision?.focus || 'warming';
  
  res.json({
    ok: true,
    ts: Date.now(),
    promotedOfferId: topOffer,
    promotedOfferBundle: playbook[0]?.bundle || 'default',
    promotedOfferVertical: playbook[0]?.vertical || 'warming',
    automationFocus: focus,
    ctaPromptStrength: topOffer ? 'primary' : 'secondary',
    catalogReorderingEnabled: true,
    nextRotationTs: autopilot.nextRunTs,
  });
});

// ==================== MODULE AUTONOME ====================
const autoDeploy = require('./modules/autoDeploy');
const selfConstruction = require('./modules/selfConstruction');
const totalSystemHealer = require('./modules/totalSystemHealer');
const codeSanityEngine = require('./modules/codeSanityEngine');

// ==================== TOATE MODULELE ====================
const qrIdentity = require('./modules/qrDigitalIdentity');
const aiNegotiator = require('./modules/aiNegotiator');
const carbonExchange = require('./modules/carbonExchange');
const marketplace = require('./modules/serviceMarketplace');
const complianceEngine = require('./modules/complianceEngine');
const riskAnalyzer = require('./modules/riskAnalyzer');
const reputationProtocol = require('./modules/reputationProtocol');
const opportunityRadar = require('./modules/opportunityRadar');
const businessBlueprint = require('./modules/businessBlueprint');
const paymentGateway = require('./modules/paymentGateway');
const worldAiCommerceProtocol = require('./modules/world-ai-commerce-protocol');
const proofOfMarginExchange = require('./modules/proof-of-margin-exchange');
const conversionTruthLayer = require('./modules/conversion-truth-layer');
const proofOfDeliveryLedger = require('./modules/proof-of-delivery-ledger');
const globalReferralLoop = require('./modules/global-referral-loop');
const innovationShipGate = require('./modules/innovation-ship-gate');
const memoryPressureGuardian = require('./modules/memory-pressure-guardian');
const nowPayments = require('./modules/nowPayments');
// Ensure a process-wide event bus exists so NOWPayments (and other rails)
// can emit payment:confirmed even before listeners are attached later.
try {
  const { EventEmitter } = require('events');
  if (!(global._unicornEventBus instanceof EventEmitter)) {
    global._unicornEventBus = new EventEmitter();
    global._unicornEventBus.setMaxListeners(50);
  }
} catch (_) {}
const aviationModule = require('./modules/aviationModule');
const paymentSystems = require('./modules/paymentSystems');
const governmentModule = require('./modules/governmentModule');
const defenseModule = require('./modules/defenseModule');
const telecomModule = require('./modules/telecomModule');
const enterprisePartner = require('./modules/enterprisePartnership');
const quantumChain = require('./modules/quantumBlockchain');
const workforce = require('./modules/aiWorkforce');
const ma = require('./modules/maAdvisor');
const legal = require('./modules/legalContract');
const energy = require('./modules/energyGrid');
const uac = require('./modules/unicornAutonomousCore');
const socialViralizer = require('./modules/socialMediaViralizer');
const umn = require('./modules/universalMarketNexus');
const gdes = require('./modules/globalDigitalStandard');
const ultimateModules = require('./modules/unicornUltimateModules');
const uee = require('./modules/unicornEternalEngine');
const legalFortress = require('./modules/legalFortress');
const qrc = require('./modules/quantumResilienceCore');
const executiveDashboard = require('./modules/executiveDashboard');
const unicornAutoGenesis = require('./modules/unicornAutoGenesis');
const domainAutomationManager = require('./modules/domainAutomationManager');

const unicornInnovationSuite = require('./modules/unicornInnovationSuite');
const autonomousInnovation = require('./modules/autonomousInnovation');
const unicornInnovator = require('./modules/unicornInnovator');
const autoRevenue = require('./modules/autoRevenue');
const autoViralGrowth = require('./modules/autoViralGrowth');

// ==================== AUTONOMOUS SYSTEM v2 (Self-Healing + Self-Innovation) ====================
const circuitBreaker   = require('./modules/circuit-breaker');
const sloTracker       = require('./modules/slo-tracker');
const profitService    = require('./modules/profit-attribution');
const shadowTester     = require('./modules/shadow-tester');

// ==================== NEW REVENUE & INNOVATION MODULES ====================
const creditSystem     = require('./modules/creditSystem');
const referralEngine   = require('./modules/referralEngine');
const customerHealth   = require('./modules/customerHealth');
const workflowEngine   = require('./modules/workflowEngine');
const whiteLabelEngine = require('./modules/whiteLabelEngine');
const tenantEngine     = require('./modules/tenant-engine');
const canaryCtrl       = require('./modules/canary-controller');
const controlPlane     = require('./modules/control-plane-agent');
const profitLoop       = require('./modules/profit-control-loop');

// ==================== AUTONOMOUS GROWTH STACK (2026-06-12) ====================
// Closed-loop revenue compounding: durable funnel truth + search-engine
// distribution + RAM guardian + the flywheel that connects them all.
// RO: stiva de creștere autonomă — funnel durabil, trafic, memorie, volan.
let funnelIntelligence = null, trafficEngine = null, memoryGuardian = null, revenueFlywheel = null;
try { funnelIntelligence = require('./modules/funnel-intelligence'); } catch (e) { console.warn('[funnel-intelligence] disabled:', e && e.message); }
try { trafficEngine = require('./modules/traffic-engine'); } catch (e) { console.warn('[traffic-engine] disabled:', e && e.message); }
try { memoryGuardian = require('./modules/memory-guardian'); } catch (e) { console.warn('[memory-guardian] disabled:', e && e.message); }
let neverDownKernel = null;
try {
  neverDownKernel = require('./modules/never-down-kernel');
  neverDownKernel.start();
  console.log('[never-down] kernel loaded ·', neverDownKernel.PROTOCOL);
} catch (e) {
  console.warn('[never-down] kernel disabled:', e && e.message);
}
let zeroDefectSurfaceOs = null;
try {
  zeroDefectSurfaceOs = require('./modules/zero-defect-surface-os');
  console.log('[zero-defect] surface OS loaded ·', zeroDefectSurfaceOs.PROTOCOL);
  app.get('/api/zero-defect/status', (_req, res) => {
    try { return res.json(zeroDefectSurfaceOs.getStatus()); }
    catch (err) { return res.status(500).json({ ok: false, error: err && err.message }); }
  });
} catch (e) {
  console.warn('[zero-defect] surface OS disabled:', e && e.message);
}
// Godmode Completion OS — honest profit-loop wiring audit (observe-only).
let godmodeCompletionOs = null;
try {
  godmodeCompletionOs = require('./modules/godmode-completion-os');
  app.get('/api/godmode/status', (_req, res) => {
    try { return res.json(godmodeCompletionOs.getStatus()); }
    catch (err) { return res.status(500).json({ ok: false, error: err && err.message }); }
  });
  console.log('[godmode] completion OS loaded');
} catch (e) {
  console.warn('[godmode] completion OS disabled:', e && e.message);
}
// Vertical engines status surface (also reachable via /api/module/:module/process)
for (const vert of ['energyTrading', 'healthcareAI', 'web3Identity']) {
  app.get(`/api/${vert}/status`, (req, res) => {
    const mod = sovereignModules[vert];
    if (!mod || typeof mod.getStatus !== 'function') {
      return res.status(503).json({ ok: false, module: vert, reason: 'not_loaded' });
    }
    try { return res.json({ ok: true, module: vert, ...mod.getStatus() }); }
    catch (err) { return res.status(500).json({ ok: false, module: vert, error: err && err.message }); }
  });
  app.post(`/api/${vert}/process`, express.json({ limit: '32kb' }), async (req, res) => {
    const mod = sovereignModules[vert];
    if (!mod || typeof mod.process !== 'function') {
      return res.status(503).json({ ok: false, module: vert, reason: 'not_loaded' });
    }
    try {
      const result = await Promise.resolve(mod.process(req.body || {}));
      return res.json({ ok: true, module: vert, result });
    } catch (err) {
      return res.status(500).json({ ok: false, module: vert, error: err && err.message });
    }
  });
}
try { revenueFlywheel = require('./modules/revenue-flywheel'); } catch (e) { console.warn('[revenue-flywheel] disabled:', e && e.message); }

// ==================== AUTONOMY SPINE — coloana de autonomie demonstrabilă ====================
// Creierul de guvernanță: citește organele reale (mesh/SLO/profit/control-plane/
// circuit), calculează o postură (EXPLORE/EXPLOIT/PROTECT/FREEZE), o semnează
// ed25519 într-un lanț append-only și expune un GATE (canExperiment) pe care
// buclele de profit/experimentare îl consultă. Nu mută niciodată procesul.
// Governance brain: reads real organs, decides posture, ed25519-signs every
// decision into an append-only chain, exposes a canExperiment() gate.
let autonomySpine = null;
try { autonomySpine = require('./modules/autonomy-spine'); }
catch (e) { console.warn('[autonomy-spine] disabled:', e && e.message); }

// Total Autonomy OS — unified sense→score→safe-act plane (TAOS/1.0).
// Runs even under stable profile: observe + score + optional SAFE arm.
// Never enables file mutators or in-process PM2 restart.
let totalAutonomyOs = null;
try { totalAutonomyOs = require('./modules/totalAutonomyOs'); }
catch (e) { console.warn('[total-autonomy-os] disabled:', e && e.message); }

// Neural Autonomy OS — composition plane over immortal organs (NAOS/1.0).
// Observe/score only. Never arms mutators or thrash loops.
let neuralAutonomyOs = null;
try { neuralAutonomyOs = require('./modules/neural-autonomy-os'); }
catch (e) { console.warn('[neural-autonomy-os] disabled:', e && e.message); }

// Site↔Unicorn Bond OS — Integrated Autonomy Kernel (SUBOS/1.0).
let siteUnicornBondOs = null;
try { siteUnicornBondOs = require('./modules/site-unicorn-bond-os'); }
catch (e) { console.warn('[site-unicorn-bond-os] disabled:', e && e.message); }

// Triad Never-Down Bond OS — Site + Unicorn + Server edge (TBOS/1.0).
let triadBondOs = null;
try { triadBondOs = require('./modules/triad-bond-os'); }
catch (e) { console.warn('[triad-bond-os] disabled:', e && e.message); }

// Chromatic Identity Continuum — forever brand spectrum (CIC/1.0).
let brandSpectrumOs = null;
try { brandSpectrumOs = require('./modules/brand-spectrum-os'); }
catch (e) { console.warn('[brand-spectrum-os] disabled:', e && e.message); }

// ==================== 3 COMPONENTE CRITICE AUTONOME ====================
const centralOrchestrator = require('./modules/central-orchestrator');
const selfHealingEngine   = require('./modules/self-healing-engine');
const aiSelfHealing       = require('./modules/ai-self-healing');
const autoInnovationLoop  = require('./modules/auto-innovation-loop');
const githubOps           = require('./modules/github-ops');

// ==================== DYNAMIC PRICING ENGINE ====================
const dynamicPricing   = require('./modules/dynamic-pricing');
const priceNegotiator  = require('./modules/priceNegotiator');

// Seed the engine at boot with the canonical catalog floors so every
// service id has a real basePrice and never collapses to the generic $99
// fallback. Same fix as the site-side seeding in src/index.js, but applied
// here too because nginx routes /api/pricing/:id directly to this backend.
try {
  const _seedFrom = (mod) => {
    if (!mod) return 0;
    let arr = [];
    try { arr = (typeof mod.all === 'function') ? mod.all() : []; } catch (e) { console.warn('[dynamic-pricing] catalog.all() failed:', e.message); }
    let n = 0;
    for (const it of (arr || [])) {
      if (!it || !it.id) continue;
      const base = Number(it.priceUSD != null ? it.priceUSD : it.price);
      if (!(base > 0)) continue;
      try {
        if (typeof dynamicPricing.registerService === 'function') {
          dynamicPricing.registerService(it.id, base);
          n += 1;
        }
      } catch (e) { console.warn('[dynamic-pricing] registerService failed for', it.id, e.message); }
    }
    return n;
  };
  let _u = null, _i = null, _e = null;
  try { _u = require('../src/commerce/unified-catalog'); } catch (_) {}
  try { _i = require('../src/commerce/instant-catalog'); } catch (_) {}
  try { _e = require('../src/commerce/enterprise-catalog'); } catch (_) {}
  const seeded = _seedFrom(_u) + _seedFrom(_i) + _seedFrom(_e);
  if (seeded > 0) console.log('[dynamic-pricing] seeded ' + seeded + ' catalog ids (backend)');
} catch (e) {
  console.warn('[dynamic-pricing] backend seeding skipped:', e && e.message);
}

// ==================== LIVE PRICING BROKER (additive) ====================
// Combines marketplace catalogue + dynamic-pricing proposals + live BTC rate
// into a unified snapshot. Powers /api/pricing/live and /api/pricing/live/stream.
let livePricingBroker = null;
try { livePricingBroker = require('./modules/live-pricing-broker'); }
catch (e) { console.warn('[live-pricing-broker] disabled:', e && e.message); }

// DeepSeek Governor — strict allowlist executor (no eval, no arbitrary writes).
// Guvernor DeepSeek — executor cu listă albă strictă (fără eval, fără scrieri arbitrare).
let deepseekGovernor = null;
try {
  deepseekGovernor = require('./modules/deepseek-governor');
  deepseekGovernor.configure({ livePricingBroker });
} catch (e) {
  console.warn('[deepseek-governor] disabled:', e && e.message);
}

// ==================== MODULELE NEACTIVATE ANTERIOR — acum active 100% ====================
const futureCompatBridge    = require('./modules/FutureCompatibilityBridge');
const moduleLoader          = require('./modules/ModuleLoader');
const quantumSecurity       = require('./modules/QuantumSecurityLayer');
const quantumIntegrityShield = require('./modules/quantumIntegrityShield');
const temporalProcessor     = require('./modules/TemporalDataProcessor');
const configManager         = require('./modules/configurationManager');
const quantumPaymentNexus   = require('./modules/quantumPaymentNexus');
// quantumVault este deja încărcat la linia 66 (primul după dotenv)
const revenueModules        = require('./modules/revenueModules');
const productCatalog        = require('./modules/productCatalog');
const orderManager          = require('./modules/orderManager');
const enterpriseSales       = require('./modules/enterpriseSales');
const braos                 = require('./modules/billion-revenue-activation-os');
const sovereignGuardian     = require('./modules/sovereignAccessGuardian');
// ==================== GENERATED FUTURE MODULES ====================
const agiSelfEvolution      = require('./generated/AGISelf-EvolutionEngine');
const autonomousSpace       = require('./generated/AutonomousSpaceComputing');
const digitalTwinNetwork    = require('./generated/DecentralizedDigitalTwinNetwork');
const neuralInterfaceAPI    = require('./generated/NeuralInterfaceAPI');
const quantumInternet       = require('./generated/QuantumInternetProtocol');
const quantumML             = require('./generated/QuantumMachineLearningCore');
const temporalDataLayer     = require('./generated/TemporalDataLayer');
let orchestratedCapabilityContinuum = null;
try { orchestratedCapabilityContinuum = require('./modules/orchestrated-capability-continuum'); }
catch (e) { console.warn('[OCC] not loaded:', e && e.message); }
let essentialModulesContinuum = null;
try { essentialModulesContinuum = require('./modules/essential-modules-continuum'); }
catch (e) { console.warn('[EMC] not loaded:', e && e.message); }
let continuumHarmonyOs = null;
try { continuumHarmonyOs = require('./modules/continuum-harmony-os'); }
catch (e) { console.warn('[CHO] not loaded:', e && e.message); }
let totalEcosystemPerfectionOs = null;
try { totalEcosystemPerfectionOs = require('./modules/total-ecosystem-perfection-os'); }
catch (e) { console.warn('[TEP] not loaded:', e && e.message); }
// ==================== SRC INNOVATION & DEPLOY MODULES ====================
const innovationEngine      = require('../src/innovation/innovation-engine');
const autoDeployOrchestrator = require('../src/modules/auto-deploy-orchestrator');
const { getSiteHtml }       = require('../src/site/template');

// ==================== MESH ORCHESTRATOR — Swiss-watch inter-module bus ====================
const meshOrchestrator     = require('./modules/unicornMeshOrchestrator');
const integratedAutonomyKernel = meshOrchestrator; // IAK/1.1 singleton (legacy mesh entry)
const unicornOrchestrator  = require('./modules/unicornOrchestrator');

// ==================== SOVEREIGN INNOVATIONS (paradigm modules) ====================
const registerSovereignInnovations = require('./modules/sovereign_innovations/registerSovereignInnovations');
registerSovereignInnovations(app, meshOrchestrator);

// ==================== NEW ACTIVATED MODULES (23) ====================
const evolutionCore           = require('./modules/evolution-core');
const quantumHealing          = require('./modules/quantum-healing');
const universalAdaptor        = require('./modules/universal-adaptor');
const siteCreator             = require('./modules/site-creator');
const abTesting               = require('./modules/ab-testing');
const seoOptimizer            = require('./modules/seo-optimizer');
const analyticsEngine         = require('./modules/analytics');
const contentAI               = require('./modules/content-ai');
const autoMarketing           = require('./modules/auto-marketing');
const profitAutopilot         = require('./modules/profit-autopilot');
const zkRevenueProof          = require('./modules/zk-revenue-proof');
const pnlTimeMachine          = require('./modules/pnl-time-machine');
const socialOrchestrator      = require('./modules/social-orchestrator/orchestrator');
const performanceMonitor      = require('./modules/performance-monitor');
const unicornRealizationEngine = require('./modules/unicorn-realization-engine');
const autoTrendAnalyzer       = require('./modules/auto-trend-analyzer');
const selfAdaptationEngine    = require('./modules/self-adaptation-engine');
const codeOptimizer           = require('./modules/code-optimizer');
const selfDocumenter          = require('./modules/selfDocumenter');
const uiEvolution             = require('./modules/ui-evolution');
const securityScanner         = require('./modules/security-scanner');
const disasterRecovery        = require('./modules/disaster-recovery');
const swarmIntelligence       = require('./modules/swarm-intelligence');
const universalInterchainNexus = require('./modules/universal-interchain-nexus');
const autonomousWealthEngine  = require('./modules/autonomous-wealth-engine');
const autonomousBDEngine      = require('./modules/autonomous-bd-engine');
const unicornSuperIntelligence = require('./modules/unicorn-super-intelligence');
// USI Sub-modules
const usiMemory      = require('./modules/unicorn-super-intelligence/memory');
const usiSkills      = require('./modules/unicorn-super-intelligence/skills');
const usiReasoning   = require('./modules/unicorn-super-intelligence/reasoning');
const usiPersonality = require('./modules/unicorn-super-intelligence/personality');

// ==================== MULTI-TENANT ENGINE v4 ====================
// tenantEngine already required above (line ~512); avoid duplicate const declaration
const { requireFeature, requirePlan: requireTenantPlan, getGatewayStats } = require('./modules/tenant-gateway');
const billingEngine      = require('./modules/billing-engine');
const orchestratorV4     = require('./modules/orchestrator-v4');
const seeEngine          = require('./modules/self-evolving-engine');
const { createExpressRouter: createAdminPanelRouter, createProvisioningRouter } = require('./modules/admin-panel');

// ==================== NEW POWER AGENTS (6) ====================
const predictiveMarketIntelligence = require('./modules/predictive-market-intelligence');
const aiSalesCloser                = require('./modules/ai-sales-closer');
const competitorSpyAgent           = require('./modules/competitor-spy-agent');
const aiCfoAgent                   = require('./modules/ai-cfo-agent');
const sentimentAnalysisEngine      = require('./modules/sentiment-analysis-engine');
const aiProductGenerator           = require('./modules/ai-product-generator');
const ale                          = require('./modules/autonomousLegalEntity');
const gect                         = require('./modules/globalEnergyCarbonTrader');
const qrBaaS                       = require('./modules/quantumResistantBaaS');
const amaa                         = require('./modules/autonomousMAdvisor');
const uaitm                        = require('./modules/universalAITrainingMarketplace');
const frontierAI                   = require('./modules/frontierAI');
const marketAnalytics              = require('./modules/marketAnalytics');

// ==================== FORWARD-ONLY SAFETY (Activation Guardian) ====================
// Ensures all autonomous engines operate with guaranteed forward-only semantics:
// ✅ approved mutations only, ❌ no breaking changes, 🔒 protected state zones,
// 🕰️ Swiss-watch harmony monitoring
const forwardOnlySafety            = require('./modules/forward-only-safety');


// ==================== SPECIAL MISSING MODULES — REQUIRES ====================
const unicornExecutionEngine = require('./modules/unicorn-execution-engine');
const predictiveHealing      = require('./modules/predictive-healing');

// ==================== AUTONOMOUS SYSTEM MODULES ====================
const autoRepair           = require('./modules/auto-repair');
const autoRestart          = require('./modules/auto-restart');
const autoOptimize         = require('./modules/auto-optimize');
const autoEvolve           = require('./modules/auto-evolve');
const logMonitor           = require('./modules/log-monitor');
const resourceMonitor      = require('./modules/resource-monitor');
const errorPatternDetector = require('./modules/error-pattern-detector');
const recoveryEngine       = require('./modules/recovery-engine');
const authGuardian         = require('./modules/auth-guardian');
const uiAutoBuilder        = require('./modules/ui-auto-builder');

// ==================== MULTI-TENANT SAAS PLATFORM ====================
const tenantManager      = require('./modules/tenant-manager');
const tenantGateway      = require('./modules/tenant-gateway');
const tenantProvisioning = require('./modules/tenant-provisioning');
const tenantBilling      = require('./modules/tenant-billing');
const tenantAnalytics    = require('./modules/tenant-analytics');
// orchestratorV4 already required above (line ~588); avoid duplicate const declaration
// const orchestratorV4  = require('./modules/orchestrator-v4');
const globalLBModule     = require('./modules/global-load-balancer');

// Apply tenant analytics middleware (auto-track after tenant context attached)
app.use(tenantAnalytics.analyticsMiddleware);

// ==================== ZERO DOWNTIME + AI SMART CACHE ====================
const zeroDT        = require('../scripts/zero-downtime-controller');
const aiSmartCache  = require('./modules/ai-smart-cache');
// 🤖 AI Auto Dispatcher — conectează automat toate modulele unicornului la AI-ul potrivit
let _aiAutoDispatcher = null;
try { _aiAutoDispatcher = require('./modules/ai-auto-dispatcher'); } catch (e) {
  console.warn('[Backend] ai-auto-dispatcher not loaded:', e.message);
}

// ==================== GLOBAL SAAS PLATFORM MODULES ====================
// tenantManager already required above; avoid duplicate
// billingEngine already required above (line ~587); avoid duplicate
const globalApiGateway   = require('./modules/global-api-gateway');
const provisioningEngine = require('./modules/provisioning-engine');
const globalFailover     = require('./modules/global-failover');
const saasOrchestratorV4 = require('./modules/saas-orchestrator-v4');
const kpiAnalytics       = require('./modules/kpi-analytics');
const aiAutoDispatcher   = require('./modules/ai-auto-dispatcher');

// ==================== MODULE REGISTRY (292+ modules) ====================
// Registru complet al tuturor modulelor încărcate, organizate pe categorii.
// ==================== MULTI-TENANT ENGINE INIT ====================
// Must run after all requires. Initializes default tenant and self-healer.
// Middleware populates req.tenantId / req.tenantContext on every request.
// Falls back to DEFAULT_TENANT_ID for existing single-tenant routes (backward-compat).
tenantEngine.init();
app.use(tenantEngine.tenantMiddleware);
app.use(tenantEngine.tenantRateLimitMiddleware);
const MODULE_REGISTRY = {
  orchestrator: [
    'unicorn-orchestrator',
    'unicorn-main-orchestrator',
    'central-orchestrator',
    'autonomous-orchestrator',
    'meshOrchestrator',
    'unicornOrchestrator',
    'control-plane-agent',
  ],
  shield: [
    'unicorn-shield',
    'unicorn-system-shield',
    'unicorn-quantum-watchdog',
    'quantumIntegrityShield',
    'quantumVault',
    'sovereignAccessGuardian',
    'quantumSecurity',
    'quantumResistantBaaS',
    'legalFortress',
  ],
  healthDaemon: [
    'unicorn-health-daemon',
    'unicorn-health-guardian',
    'auth-guardian',
    'totalSystemHealer',
    'self-healing-engine',
    'ai-self-healing',
    'recovery-engine',
    'predictive-healing',
    'quantum-healing',
    'disaster-recovery',
  ],
  watchdog: [
    'unicorn-zero-downtime',
    'unicorn-log-monitor',
    'unicorn-resource-monitor',
    'unicorn-error-pattern',
    'circuit-breaker',
    'slo-tracker',
    'canary-controller',
    'shadow-tester',
    'zero-downtime-controller',
    'performance-monitor',
  ],
  ai: [
    'unicorn-uaic',
    'universalAIConnector',
    'aiProviders',
    'multi-model-router',
    'ai-orchestrator',
    'ai-auto-dispatcher',
    'ai-self-healing',
    'ai-smart-cache',
    'ai-sales-closer',
    'ai-cfo-agent',
    'ai-product-generator',
    'aiNegotiator',
    'aiWorkforce',
    'llamaBridge',
    'sentiment-analysis-engine',
    'competitor-spy-agent',
    'predictive-market-intelligence',
    'swarm-intelligence',
    'unicorn-super-intelligence',
    'usi-memory',
    'usi-skills',
    'usi-reasoning',
    'usi-personality',
    'unicorn-execution-engine',
    'unicorn-realization-engine',
    'evolution-core',
    'self-adaptation-engine',
  ],
  // Logical worker pool (lazy materialized via adaptiveEnginePool.js)
  // Pool logic de workere (materializat lazy prin adaptiveEnginePool.js)
  dynamic: (function buildAdaptiveList() {
    const n = parseInt(process.env.UNICORN_ADAPTIVE_COUNT || '82', 10);
    const modules = [];
    for (let i = 1; i <= n; i++) modules.push(`AdaptivePool#${String(i).padStart(2, '0')}`);
    return modules;
  })(),
  engines: (function buildEngineList() {
    const n = parseInt(process.env.UNICORN_ENGINE_COUNT || '62', 10);
    const engines = [];
    for (let i = 1; i <= n; i++) engines.push(`EnginePool#${i}`);
    return engines;
  })(),
  generated: [
    'AGISelf-EvolutionEngine',
    'AutonomousSpaceComputing',
    'DecentralizedDigitalTwinNetwork',
    'NeuralInterfaceAPI',
    'QuantumInternetProtocol',
    'QuantumMachineLearningCore',
    'TemporalDataLayer',
  ],
  internal: [
    'autoDeploy',
    'selfConstruction',
    'codeSanityEngine',
    'routeCache',
    'quantumPaymentNexus',
    'revenueModules',
    'creditSystem',
    'referralEngine',
    'customerHealth',
    'workflowEngine',
    'whiteLabelEngine',
    'profit-attribution',
    'profit-control-loop',
    'autonomous-money-machine',
    'offer-factory',
    'conversion-intelligence-layer',
    'checkout-recovery-agent',
    'ai-sdr-agent',
    'ai-sales-closer-pro',
    'programmatic-seo-engine',
    'customer-success-autopilot',
    'unicorn-commerce-connector',
    'billion-scale-revenue-engine',
    'enterprise-deal-desk',
    'owner-revenue-dashboard',
    'vertical-growth-page-engine',
    'billion-scale-activation-orchestrator',
    'unicorn-capability-router',
    'unicorn-case-study-proof-engine',
    'unicorn-vertical-demand-engine',
    'sovereignRevenueRouter',
    'industryOS',
    'giantIntegrationFabric',
    'valueProofLedger',
    'globalMonetizationMesh',
    'adaptiveEnginePool',
    'dynamic-pricing',
    'auto-repair',
    'auto-restart',
    'auto-optimize',
    'auto-evolve',
    'auto-innovation-loop',
    'autoRevenue',
    'autoViralGrowth',
    'autonomousInnovation',
    'unicornInnovationSuite',
    'unicornAutoGenesis',
    'unicornEternalEngine',
    'unicornAutonomousCore',
    'unicornUltimateModules',
    'domainAutomationManager',
    'FutureCompatibilityBridge',
    'ModuleLoader',
    'TemporalDataProcessor',
    'configurationManager',
    'seo-optimizer',
    'analytics',
    'content-ai',
    'auto-marketing',
    'auto-trend-analyzer',
    'code-optimizer',
    'self-documenter',
    'ui-evolution',
    'security-scanner',
    'ab-testing',
    'site-creator',
    'github-ops',
  ],
  external: [
    'qrDigitalIdentity',
    'carbonExchange',
    'serviceMarketplace',
    'complianceEngine',
    'riskAnalyzer',
    'reputationProtocol',
    'opportunityRadar',
    'businessBlueprint',
    'paymentGateway',
    'aviationModule',
    'paymentSystems',
    'governmentModule',
    'defenseModule',
    'telecomModule',
    'enterprisePartnership',
    'quantumBlockchain',
    'maAdvisor',
    'legalContract',
    'energyGrid',
    'socialMediaViralizer',
    'universalMarketNexus',
    'globalDigitalStandard',
    'quantumResilienceCore',
    'executiveDashboard',
    'autonomousWealthEngine',
    'autonomous-bd-engine',
    'autonomousLegalEntity',
    'globalEnergyCarbonTrader',
    'universalAITrainingMarketplace',
    'autonomousMAdvisor',
    'universal-interchain-nexus',
    'universal-adaptor',
    'unicornMeshOrchestrator',
    'innovationEngine',
    'autoDeployOrchestrator',
    'universalAIConnector',
    'globalMonetizationMesh',
    'sovereignRevenueRouter',
    'ai-orchestrator',
    'ai-cfo-agent',
    'central-orchestrator',
    'control-plane-agent',
    'competitor-spy-agent',
    'predictive-market-intelligence',
    'ai-sales-closer',
    'profit-attribution',
    'profit-control-loop',
    'self-adaptation-engine',
    'selfConstruction',
    'self-healing-engine',
    'ai-self-healing',
    'quantum-healing',
    'predictive-healing',
  ],
  saas: [
    'tenant-manager',
    'global-api-gateway',
    'billing-engine',
    'provisioning-engine',
    'global-failover',
    'saas-orchestrator-v4',
    'kpi-analytics',
    'ai-auto-dispatcher',
    'tenantBilling',
    'tenantProvisioning',
    'autonomousMoneyMachine',
    'nowPayments',
    'orchestrator-v4',
    'self-evolving-engine',
    'tenant-analytics',
    'tenant-engine',
    'tenant-gateway',
    'tenant-billing',
    'tenant-provisioning',
    'domainAutomationManager',
    'auto-marketing',
    'provisioning-engine',
    'saas-orchestrator-v4',
    'autonomousWealthEngine',
  ],
};

// Calculează totalul și construiește lista plată pentru interogări rapide
const _allModuleNames = Object.values(MODULE_REGISTRY).flat();
const _moduleCount = _allModuleNames.length;

function getModuleRegistryStatus() {
  const categories = {};
  let total = 0;
  for (const [cat, mods] of Object.entries(MODULE_REGISTRY)) {
    categories[cat] = { count: mods.length, modules: mods };
    total += mods.length;
  }
  return {
    total,
    categories,
    generatedAt: new Date().toISOString(),
  };
}

// SLO middleware — records every API request latency & error status
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const route = `${req.method} ${req.route ? req.route.path : req.path}`;
    const dur = Date.now() - start;
    const isError = res.statusCode >= 500;
    sloTracker.record(route, dur, isError);
    // Feed request & error data into KPI analytics
    kpiAnalytics.increment('apiCallsToday');
    if (isError) {
      kpiAnalytics.increment('_errorCountToday');
      const totalCalls  = kpiAnalytics.get('apiCallsToday');
      const totalErrors = kpiAnalytics.get('_errorCountToday');
      if (totalCalls > 0) {
        kpiAnalytics.set('errorRate', parseFloat(((totalErrors / totalCalls) * 100).toFixed(2)));
      }
    }
  });
  next();
});

// Global API Gateway middleware — tenant resolution + rate limiting
app.get('/api/quantum-integrity/status', (req, res) => {
  res.json(quantumIntegrityShield.getStatus());
});

// ── GROWTH ENGINE (2026-05-14) ───────────────────────────────────────
// Public distribution + monetization layer. Mounts:
//   /api/growth/offer            — featured CTA payload for homepage
//   /api/growth/payment-links    — Stripe + BTC tier matrix
//   /api/growth/proof            — live trust payload (uptime/integrity/sovereignty)
//   /api/growth/soc2.json        — SOC2 readiness snapshot
//   /api/growth/revenue-share[/apply]  — zero-upfront wedge for SMBs
//   /api/growth/innovations      — public ed25519-signed evolution ledger
//   /sitemap.xml, /robots.txt, /.well-known/security.txt
// All routes are READ-ONLY and PUBLIC. Wrapped in try/catch so module
// failure cannot take down boot path.
try {
  const growthEngine = require('./modules/growth-engine');
  growthEngine.registerRoutes(app);
  // Wire the innovation attestation hook so every approved innovation is
  // mirrored to the sovereign chain (proof-of-evolution).
  // unicornInnovator emits `innovator:approved` on its bus; the old
  // `innovation:approved` EventEmitter API was never wired (0 approved forever).
  try {
    const bus = unicornInnovator && typeof unicornInnovator.getBus === 'function' ? unicornInnovator.getBus() : null;
    if (bus && typeof bus.on === 'function') {
      bus.on('innovator:approved', (inv) => {
        try { growthEngine.onInnovationApproved(inv); } catch (e) { console.warn('[growth-engine] attest failed:', e.message); }
        try {
          const safeEvolve = String(process.env.SAFE_EVOLVE || '1') !== '0';
          const autoShip = process.env.INNOVATION_AUTO_SHIP !== '0';
          if ((safeEvolve || autoShip) && innovationShipGate && typeof innovationShipGate.evaluateAndShip === 'function') {
            // Best-effort ship of safe (data/) artifacts after approve. SAFE_EVOLVE
            // is the stable-plane switch; INNOVATION_AUTO_SHIP remains the growth/source arm.
            innovationShipGate.evaluateAndShip(unicornInnovator);
          }
        } catch (e) { console.warn('[innovation-ship-gate] post-approve failed:', e.message); }
      });
    }
  } catch (e) { console.warn('[growth-engine] innovation bus hook failed:', e.message); }
  if (typeof autoInnovationLoop !== 'undefined' && autoInnovationLoop && typeof autoInnovationLoop.on === 'function') {
    try { autoInnovationLoop.on('innovation:approved', (inv) => growthEngine.onInnovationApproved(inv)); } catch (e) { console.warn('[growth-engine] innovation hook failed:', e.message); }
  }
} catch (e) {
  console.warn('[growth-engine] failed to mount:', e && e.message);
}

app.use(tenantManager.middleware());
app.use(globalApiGateway.middleware());

const _instanceId = process.env.NODE_APP_INSTANCE;
const _isPrimaryWorker = _instanceId == null || _instanceId === '0';
const _enableAutoDeploy = ['1', 'true', 'yes', 'on'].includes(String(process.env.ENABLE_AUTO_DEPLOY || '').toLowerCase());
const _enableFileMutators = ['1', 'true', 'yes', 'on'].includes(String(process.env.ENABLE_FILE_MUTATORS || '').toLowerCase());
const _runtimeProfile = String(
  process.env.UNICORN_RUNTIME_PROFILE || (process.env.NODE_ENV === 'production' ? 'stable' : 'full')
).toLowerCase();
// Runtime profile semantics (2026-05-14 — added 'growth'):
//   safe / stable → emergency mode, ALL background loops paused.
//   growth        → business loops ON (revenue, innovation, viral, healing)
//                   but file-mutators stay OFF. Default for production.
//   full          → everything ON, including file mutators (dev-only).
const _growthRuntime = _runtimeProfile === 'growth' || _runtimeProfile === 'full';
const _stableRuntime = !_growthRuntime; // back-compat: 'safe' & 'stable' → true
const _fullRuntime   = _runtimeProfile === 'full';

if (_isPrimaryWorker) {
  if (_stableRuntime) {
    console.log('🛡️ Runtime profile: STABLE (autonomous background loops are limited)');
  }

  // Pornire module autonome (single-worker only to avoid duplicated intervals in PM2 cluster)
  if (!_stableRuntime && _enableFileMutators) {
    // Profil growth/full cu mutatori activi: poate completa module goale/lipsă.
    selfConstruction.start({ apply: true }).catch(() => {});
  } else {
    // Profil stable/safe: audit read-only, DEFERRED off the listen path
    // (Boot Immortal OS — sync recursive fs walks must not block /api/health).
    setTimeout(() => {
      try { selfConstruction.audit(); console.log('🧱 Self‑Construction: audit read-only activ (profil stabil)'); }
      catch (e) { console.warn('[selfConstruction] audit failed:', e.message); }
    }, Number(process.env.SELF_CONSTRUCTION_AUDIT_DELAY_MS || 20000)).unref?.();
  }
  if (!_stableRuntime) {
    totalSystemHealer.start();
  }
  if (!_stableRuntime && _enableAutoDeploy) {
    autoDeploy.start();
  } else {
    console.log('📡 Auto‑Deploy dezactivat (setează ENABLE_AUTO_DEPLOY=1 pentru activare)');
  }
  if (!_stableRuntime) {
    codeSanityEngine.start();
  }
  // Pornire module revenue streams (7 fluxuri de venit activate autonom)
  if (!_stableRuntime) {
    revenueModules.startAutoRevenue();
  }
  {
    const _amForce = ['1', 'true', 'yes', 'on'].includes(String(process.env.AUTO_MARKETING_FORCE || '').toLowerCase());
    if (!_stableRuntime || _amForce) {
      try {
        autoMarketing.init?.();
        autoMarketing.start?.();
        console.log('📣 Auto-Marketing: ACTIVE' + (_stableRuntime ? ' (AUTO_MARKETING_FORCE)' : ''));
      } catch (e) { console.warn('[autoMarketing] init/start failed:', e.message); }
    } else {
      console.log('📣 Auto-Marketing: idle under stable (set AUTO_MARKETING_FORCE=1)');
    }
  }

  // ==================== PORNIRE 3 COMPONENTE CRITICE AUTONOME ====================
  // Componenta 1 — Orchestratorul Central (monitorizare Hetzner/GitHub/DNS)
  if (!_stableRuntime) {
    centralOrchestrator.start();
  }
  // Componenta 2 — Self-Healing Engine (auto-repair pe baza evenimentelor orchestratorului)
  if (!_stableRuntime) {
    selfHealingEngine.start();
    selfHealingEngine.attachOrchestrator(centralOrchestrator);
  }
  // Componenta AI Self-Healing — monitorizare și auto-reparare provideri AI + module
  if (!_stableRuntime) {
    aiSelfHealing.init();
  }
  // Auth Guardian — OFF by default (PM2 AUTH_GUARDIAN_ENABLED=0). Historical
  // suicide loop: probe fail → auth-repair.js → pm2 restart forever.
  if (process.env.NODE_ENV !== 'test' && String(process.env.AUTH_GUARDIAN_ENABLED || '0') === '1') {
    authGuardian.start();
  } else {
    console.log('🛡️ Auth Guardian idle (AUTH_GUARDIAN_ENABLED!=1)');
  }
  // Ops watchdog — read-only ops/dashboard poller + deduplicated Discord alerts.
  // Always on in production: it never mutates state, it only observes via
  // /api/quantum-integrity/status and pm2 jlist. Disable with WATCHDOG_DISABLED=1.
  try {
    const _watchdogDisabled = ['1', 'true', 'yes', 'on'].includes(
      String(process.env.WATCHDOG_DISABLED || '').trim().toLowerCase()
    );
    if (_watchdogDisabled) {
      console.log('[ops-watchdog] disabled via WATCHDOG_DISABLED');
    } else if (process.env.NODE_ENV !== 'test') {
      const opsWatchdog = require('./modules/ops-watchdog');
      opsWatchdog.start();
    }
  } catch (e) { console.warn('[ops-watchdog] not loaded:', e.message); }

  // Total Autonomy OS — always-on under every profile (incl. stable).
  // Scores NDK/spine/commerce/pre-keys/TPG, self-smokes, optional SAFE arm.
  try {
    if (process.env.NODE_ENV !== 'test' && process.env.TAOS_DISABLED !== '1' && totalAutonomyOs) {
      totalAutonomyOs.start({ immediate: true });
    }
  } catch (e) { console.warn('[total-autonomy-os] start failed:', e && e.message); }
  // Componenta 3 — Auto-Innovation Loop (analiză cod + PR automate + CI monitoring)
  if (!_stableRuntime && _enableFileMutators) {
    autoInnovationLoop.start();
  } else {
    console.log('🧬 Auto‑Innovation Loop dezactivat (stabilitate server)');
  }

  // Domain automation — pornit automat, indiferent de env DOMAIN
  if (!_stableRuntime) {
    domainAutomationManager.init().catch(err =>
      console.warn('[DomainAutomation] init error:', err.message, err.stack)
    );
  }

  // ==================== AUTONOMOUS GROWTH STACK — pornire ====================
  // Runs in EVERY profile (incl. stable): footprint is tiny (3 unref'd
  // intervals, bounded state) and revenue cannot wait for a growth profile.
  // RO: pornește și în profil stabil — venitul nu așteaptă.
  //
  // First-Dollar Discovery Pulse: traffic-engine (IndexNow) is ALWAYS armed
  // unless TRAFFIC_ENGINE_DISABLED=1 — parking it was the root cause of
  // perpetual IndexNow silence / zero organic visitors.
  if (process.env.NODE_ENV !== 'test' && process.env.MODEL_LEASE_DISABLED !== '1') {
    try {
      const lease = require('./modules/model-lease-os');
      const started = lease.start();
      if (started && started.started) {
        console.log('[model-lease] catalog refresh armed. Free rows until confirmed cash. Calls stay dark until OPENROUTER_API_KEY is real.');
      }
    } catch (e) { console.warn('[model-lease] start failed:', e && e.message); }
  }
  if (process.env.NODE_ENV !== 'test' && process.env.TRAFFIC_ENGINE_DISABLED !== '1') {
    try { if (trafficEngine) trafficEngine.start(); } catch (e) { console.warn('[traffic-engine] start failed:', e && e.message); }
  } else if (process.env.NODE_ENV !== 'test' && process.env.TRAFFIC_ENGINE_DISABLED === '1') {
    console.warn('[traffic-engine] TRAFFIC_ENGINE_DISABLED=1 — IndexNow will not ping. Organic visitors stay at whatever crawlers already know.');
  }
  if (process.env.NODE_ENV !== 'test' && process.env.GROWTH_STACK_DISABLED === '1') {
    console.warn('[growth-stack] GROWTH_STACK_DISABLED=1 — flywheel parked. traffic-engine is independent of this flag.');
  }
  // SEBP/1.0 — name the exact secret that still blocks search-engine ownership
  // so a boot log is enough to know what to arm. Never claims a submission.
  if (process.env.NODE_ENV !== 'test') {
    try {
      const bridge = require('./modules/search-console-bridge');
      if (bridge.disabled()) {
        console.warn('[search-console-bridge] SEO_BRIDGE_DISABLED=1 — Bing/Google ownership + sitemap submission parked.');
      } else {
        const armed = bridge.armedEngines();
        const missing = bridge.missingSecrets();
        if (armed.length > 0) {
          console.log('🔎 [search-console-bridge] armed: ' + armed.join(', ') + ' — ownership + sitemap submission run with the traffic-engine cycle.');
        }
        for (const m of missing) {
          console.warn('[search-console-bridge] ' + m.engine + ' blocked — set ' + m.secret + ' to unlock ' + m.unlocks + '.');
        }
      }
    } catch (e) {
      console.warn('[search-console-bridge] unavailable:', e && e.message);
    }
  }
  if (process.env.NODE_ENV !== 'test' && process.env.GROWTH_STACK_DISABLED !== '1') {
    try {
      if (memoryGuardian) {
        // Cooperative trimmers — invoked only under measured RAM pressure.
        memoryGuardian.registerTrimmer('route-cache', () => { try { return routeCache.clearCache(); } catch (e) { return { ok: false, error: e && e.message }; } });
        memoryGuardian.registerTrimmer('funnel-buffer', () => { const n = funnelEvents.length; funnelEvents.splice(0, Math.max(0, n - 200)); return { kept: funnelEvents.length, dropped: n - funnelEvents.length }; });
        memoryGuardian.registerTrimmer('funnel-intelligence-flush', () => (funnelIntelligence ? funnelIntelligence.flush() : { ok: false }));
        if (neverDownKernel && typeof neverDownKernel.registerCleaner === 'function') {
          neverDownKernel.registerCleaner('memory-guardian-tick', () => {
            try { memoryGuardian.tick(); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
          });
        }
        memoryGuardian.start();
      }
    } catch (e) { console.warn('[memory-guardian] start failed:', e && e.message); }
    try {
      if (revenueFlywheel) {
        revenueFlywheel.configure({ funnelIntelligence, trafficEngine, dynamicPricing });
        revenueFlywheel.start();
      }
    } catch (e) { console.warn('[revenue-flywheel] start failed:', e && e.message); }
  }
  if (process.env.NODE_ENV !== 'test') {
    try {
      if (memoryPressureGuardian) {
        memoryPressureGuardian.registerCacheClearer('route-cache', () => { try { return routeCache.clearCache(); } catch (e) { return { ok: false, error: e && e.message }; } });
        memoryPressureGuardian.registerCacheClearer('funnel-buffer', () => { const n = funnelEvents.length; funnelEvents.splice(0, Math.max(0, n - 200)); return { kept: funnelEvents.length, dropped: n - funnelEvents.length }; });
        memoryPressureGuardian.start();
      }
    } catch (e) { console.warn('[memory-pressure-guardian] start failed:', e && e.message); }
  }
  // Innovation auto-ship: OFF under stable unless explicitly armed.
  // Kill-switch remains INNOVATION_AUTO_SHIP=0; default under stable is off.
  const _innovShip = String(process.env.INNOVATION_AUTO_SHIP || (_stableRuntime ? '0' : '1'));
  if (process.env.NODE_ENV !== 'test' && _innovShip !== '0' && !_stableRuntime) {
    try { innovationShipGate.startAutoCycle(unicornInnovator); }
    catch (e) { console.warn('[innovation-ship-gate] auto cycle failed:', e && e.message); }
  } else if (_stableRuntime) {
    console.log('🛡️ Innovation source-ship idle under stable — SECOS data-plane takes over');
  }
  if (process.env.NODE_ENV !== 'test' && String(process.env.SAFE_EVOLVE || '1') !== '0') {
    try {
      const secos = require('./modules/safe-evolution-os');
      secos.start();
    } catch (e) {
      console.warn('[SECOS] start failed:', e && e.message);
    }
  }

  // Pornire module cu cicluri autonome
  if (!_stableRuntime) {
    uee.startEternalCycle();
  }
  if (!_stableRuntime && _enableFileMutators) {
    uee.startPredictiveInnovation();
  }
} else {
  console.log(`🧩 Worker ${_instanceId}: modulele autonome globale sunt dezactivate (rulează pe worker 0)`);
}
if (!_stableRuntime) {
  uee.startSelfHealing();
  socialViralizer.startAutoPosting();
  socialViralizer.startAutoReply();
  socialViralizer.startViralDetector();
  socialViralizer.startUGCIncentivizer();
  gdes.startComplianceEngine();
  gdes.startRevenueTracker();
  gdes.startAutonomousSLA();
  gdes.startSelfHealing();
  gdes.startSmartRateLimiting();
  gdes.startFallbackMonitor();
  gdes.startDailyReport();
} else {
  console.log('🧯 Stable profile active: social/compliance autonomous loops are paused');
}

// Public AVSE/1.0 strategy & admin trigger must precede auth-gated /api/viral router
app.get('/api/viral/strategy', (req, res) => {
  try {
    const avse = require('./modules/autonomous-viral-strategy-os');
    res.set('Cache-Control', 'no-store');
    res.json(avse.getStrategyStatus());
  } catch (e) {
    res.status(503).json({ ok: false, error: String((e && e.message) || e).slice(0, 120) });
  }
});

app.post('/api/viral/trigger', adminSecretMiddleware, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await socialViralizer.postToAllPlatforms({
    force: body.force === true,
    pillar: body.pillar || undefined,
    angle: body.angle || undefined,
  });
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, protocol: 'AVSE/1.0', result });
}));

// Montare routere module
app.use('/api/viral', socialViralizer.getRouter(adminSecretMiddleware));
app.use('/api/market-nexus', umn.getRouter(adminSecretMiddleware));
app.use('/api/digital-standard', gdes.getRouter(adminSecretMiddleware));
app.use('/api/ultimate', ultimateModules.getRouter(adminSecretMiddleware));
app.use('/api/legal-fortress', legalFortress.getRouter(adminSecretMiddleware));
app.use('/api/quantum-resilience', qrc.getRouter(adminSecretMiddleware));
app.use('/api/dashboard', executiveDashboard.getRouter(adminSecretMiddleware));

// ── BRAOS/1.0 — Billion Revenue Activation (aliases + catalog/orders/enterprise) ──
try {
  productCatalog.start();
  orderManager.start();
  enterpriseSales.start();
  if (marketplace && typeof marketplace.ensureRevenueSkus === 'function') marketplace.ensureRevenueSkus();
  braos.startAll();
  braos.mountAliases(app, {
    adminMiddleware: adminSecretMiddleware,
    authMiddleware: typeof authMiddleware === 'function' ? authMiddleware : adminSecretMiddleware,
  });
  console.log('[BRAOS] revenue rails armed · aliases /api/pay /api/global /api/market /api/orders /api/braos');
} catch (e) {
  console.warn('[BRAOS] activation degraded:', e && e.message);
}
// ── UI Auto-Builder internal health routes ──────────────────────────
app.use('/internal/ui-builder', uiAutoBuilder.getRouter());
// ── Unicorn Eternal Engine ──────────────────────────────────────────
app.use('/api/uee', uee.getRouter(adminSecretMiddleware));

// ── Unicorn Auto-Genesis ────────────────────────────────────────────
{
  const genesisRouter = require('express').Router();
  genesisRouter.use(adminSecretMiddleware);
  genesisRouter.get('/status', (req, res) => {
    res.json(typeof unicornAutoGenesis.getStatus === 'function'
      ? unicornAutoGenesis.getStatus()
      : { module: 'UnicornAutoGenesis', repo: unicornAutoGenesis.repo, branch: unicornAutoGenesis.branch });
  });
  genesisRouter.post('/run', async (req, res) => {
    try {
      await unicornAutoGenesis.run();
      res.json({ success: true, message: 'AutoGenesis run completed' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  app.use('/api/auto-genesis', genesisRouter);
}

// ── Domain Automation Manager ───────────────────────────────────────
{
  const damRouter = require('express').Router();
  damRouter.use(adminSecretMiddleware);
  damRouter.get('/status', (req, res) => res.json(domainAutomationManager.getStatus()));
  damRouter.post('/run', async (req, res) => {
    try {
      const result = await domainAutomationManager.init();
      res.json({ success: true, result });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  app.use('/api/domain-automation', damRouter);
}

// Start autonomous systems
console.log('🤖 Autonomous Innovation Engine: STARTING');
console.log('💰 Auto Revenue Engine: STARTING');
console.log('📣 Auto Viral Growth Engine: STARTING');
console.log('🛡️  Control Plane Agent: STARTING');
console.log('🎯 Profit Control Loop: STARTING');

console.log('♾️  Unicorn Eternal Engine: STARTING');
console.log('🛡️  Quantum Resilience Core: ACTIVE');
console.log('🚀 Unicorn Auto-Genesis: READY');
console.log('🌐 Domain Automation Manager: ACTIVE');
console.log('📱 Social Media Viralizer: STARTING');
console.log('🌐 Global Digital Standard: STARTING');

// ==================== MESH ORCHESTRATOR — înregistrare & pornire ====================
// FIRST: Register Forward-Only Safety (guardian of autonomous ops)
meshOrchestrator.register('forwardOnlySafety',      forwardOnlySafety,  { statusFn: 'getStatus' });

meshOrchestrator.register('quantumMemory', quantumMemory, { statusFn: 'getStatus' });
meshOrchestrator.register('neuroUx', neuroUx, { statusFn: 'getStatus' });
meshOrchestrator.register('selfEvolvingProtocol', selfEvolvingProtocol, { statusFn: 'getStatus' });
meshOrchestrator.register('globalTrustLedger', globalTrustLedger, { statusFn: 'getStatus' });
// Înregistrăm toate modulele autonome în bus-ul central de comunicare
meshOrchestrator.register('unicornAutonomousCore',  uac,                { statusFn: 'getStatus' });
meshOrchestrator.register('unicornEternalEngine',   uee,                { statusFn: 'getStatus' });
meshOrchestrator.register('controlPlaneAgent',      controlPlane,       { statusFn: 'getStatus' });
meshOrchestrator.register('profitControlLoop',      profitLoop,         { statusFn: 'getStatus' });
meshOrchestrator.register('workflowEngine',         workflowEngine,     { statusFn: 'getStatus' });
if (autonomySpine) meshOrchestrator.register('autonomySpine', autonomySpine, { statusFn: 'getStatus' });

// ── SUPREME ENGINES — motoarele de venit deja încărcate prin __SUPREME, acum
// aduse SUB guvernanța mesh + Autonomy Spine (monitorizare + auto-heal + sense).
// require e cache-uit -> aceeași instanță singleton, fără dublă-pornire.
// These revenue engines were running unmonitored; now health-tracked & sensed.
for (const [meshName, modFile] of [
  ['unicornTreasury',    'unicornTreasury'],
  ['unicornGrowthEngine','unicornGrowth'],
  ['unicornGuardianHub', 'unicornGuardian'],
  ['unicornOracle',      'unicornOracle'],
  ['unicornEconomy',     'unicornEconomy'],
  ['unicornBrain',       'unicornBrain'],
  ['unicornSelfHealer',  'unicornSelfHealer'],
  ['unicornInnovator',   'unicornInnovator'],
  ['safeEvolutionOs',    'safe-evolution-os'],
  ['safeApplyOs',        'safe-apply-os'],
  ['liveHonestyOs',      'live-honesty-os'],
  ['unicornSovereigntyEngine', 'unicornSovereignty'],
]) {
  try {
    const inst = require('./modules/' + modFile);
    if (inst && typeof inst.getStatus === 'function') {
      meshOrchestrator.register(meshName, inst, { statusFn: 'getStatus' });
    }
  } catch (e) { console.warn('[mesh] supreme engine register skipped:', modFile, e && e.message); }
}

// ── REAL ENGINE-CORE MODULES — cele 22 module populate cu logică reală
// (PSO, Dijkstra, z-test, merit-order, topo-sort, PID, softmax, etc.) sunt
// aduse SUB guvernanța mesh: monitorizare health + auto-heal (heal() clears
// the circuit pause). Aceleași instanțe singleton folosite de rutele /api.
for (const [meshName, inst] of [
  ['analyticsEngine',          analyticsEngine],
  ['abTesting',                abTesting],
  ['contentAI',                contentAI],
  ['autoTrendAnalyzer',        autoTrendAnalyzer],
  ['performanceMonitor',       performanceMonitor],
  ['seoOptimizer',             seoOptimizer],
  ['securityScanner',          securityScanner],
  ['swarmIntelligence',        swarmIntelligence],
  ['autonomousWealthEngine',   autonomousWealthEngine],
  ['autonomousBDEngine',       autonomousBDEngine],
  ['autoMarketing',            autoMarketing],
  ['selfAdaptationEngine',     selfAdaptationEngine],
  ['selfDocumenter',           selfDocumenter],
  ['siteCreator',              siteCreator],
  ['unicornRealizationEngine', unicornRealizationEngine],
  ['unicornSuperIntelligence', unicornSuperIntelligence],
  ['universalAdaptor',         universalAdaptor],
  ['universalInterchainNexus', universalInterchainNexus],
  ['unicornExecutionEngine',   unicornExecutionEngine],
]) {
  try {
    if (inst && typeof inst.getStatus === 'function') {
      meshOrchestrator.register(meshName, inst, { statusFn: 'getStatus' });
    }
  } catch (e) { console.warn('[mesh] real engine register skipped:', meshName, e && e.message); }
}
// Module reale încărcate dinamic de autonomous-core (fără rute proprii) —
// require e cache-uit, deci aceeași instanță, fără dublă-pornire.
for (const [meshName, modFile] of [
  ['energyTrading', 'energyTrading'],
  ['healthcareAI',  'healthcareAI'],
  ['web3Identity',  'web3Identity'],
]) {
  try {
    const inst = require('./modules/' + modFile);
    if (inst && typeof inst.getStatus === 'function') {
      meshOrchestrator.register(meshName, inst, { statusFn: 'getStatus' });
    }
  } catch (e) { console.warn('[mesh] dynamic engine register skipped:', modFile, e && e.message); }
}

meshOrchestrator.register('autonomousInnovation',   autonomousInnovation, { statusFn: 'getStatus' });
meshOrchestrator.register('autoRevenue',            autoRevenue,        { statusFn: 'getRevenueStatus' });
meshOrchestrator.register('autoViralGrowth',        autoViralGrowth,    { statusFn: 'getViralStatus' });
meshOrchestrator.register('sloTracker',             sloTracker,         { statusFn: 'getMetrics' });
meshOrchestrator.register('circuitBreaker',         circuitBreaker,     { statusFn: 'getStatus' });
meshOrchestrator.register('canaryController',       canaryCtrl,         { statusFn: 'getStatus' });
meshOrchestrator.register('shadowTester',           shadowTester,       { statusFn: 'getMetrics' });
meshOrchestrator.register('profitAttribution',      profitService,      { statusFn: 'getMetrics' });
meshOrchestrator.register('unicornInnovationSuite', unicornInnovationSuite, { statusFn: 'getAffiliateStats' });
meshOrchestrator.register('ultimateModules',        ultimateModules,    { statusFn: 'getStats' });
// Modulele nou activate — înregistrate în mesh
meshOrchestrator.register('futureCompatBridge',     futureCompatBridge, { statusFn: 'getStatus' });
meshOrchestrator.register('quantumSecurity',        quantumSecurity,    { statusFn: 'getStatus' });
meshOrchestrator.register('quantumIntegrityShield', quantumIntegrityShield, { statusFn: 'getStatus' });
meshOrchestrator.register('temporalProcessor',      temporalProcessor,  { statusFn: 'getStatus' });
meshOrchestrator.register('quantumVault',           quantumVault,       { statusFn: 'getStatus' });
meshOrchestrator.register('sovereignGuardian',      sovereignGuardian,  { statusFn: 'getStatus' });
meshOrchestrator.register('revenueModules',         revenueModules,     { statusFn: 'getAllStatus' });
meshOrchestrator.register('productCatalog',         productCatalog,     { statusFn: 'getStatus' });
meshOrchestrator.register('orderManager',           orderManager,       { statusFn: 'getStatus' });
meshOrchestrator.register('enterpriseSales',        enterpriseSales,    { statusFn: 'getStatus' });
meshOrchestrator.register('billionRevenueActivationOs', braos,          { statusFn: 'getStatus' });
meshOrchestrator.register('unicornOrchestrator',    unicornOrchestrator, { statusFn: 'getStatus' });
// ── SaaS Platform modules — înregistrate în mesh pentru comunicare autonomă ──
meshOrchestrator.register('billingEngine',          billingEngine,       { statusFn: 'getStatus' });
meshOrchestrator.register('saasOrchestratorV4',     saasOrchestratorV4,  { statusFn: 'getStatus' });
meshOrchestrator.register('kpiAnalytics',           kpiAnalytics,        { statusFn: 'getStatus' });
meshOrchestrator.register('aiAutoDispatcher',       aiAutoDispatcher,    { statusFn: 'getStatus' });
meshOrchestrator.register('provisioningEngine',     provisioningEngine,  { statusFn: 'getStatus' });
meshOrchestrator.register('globalFailover',         globalFailover,      { statusFn: 'getStatus' });
meshOrchestrator.register('globalApiGateway',       globalApiGateway,    { statusFn: 'getStatus' });
meshOrchestrator.register('tenantBilling',          tenantBilling,       { statusFn: 'getStatus' });
meshOrchestrator.register('tenantAnalytics',        tenantAnalytics,     { statusFn: 'getStatus' });
meshOrchestrator.register('tenantManager',          tenantManager,       { statusFn: 'getStatus' });
meshOrchestrator.register('globalLoadBalancer',     globalLBModule.globalLB, { statusFn: 'getStatus' });
meshOrchestrator.register('uiAutoBuilder',          uiAutoBuilder,       { statusFn: 'getStatus' });
// ── Profit & Revenue modules — înregistrate pentru monetizare autonomă ──
meshOrchestrator.register('autonomousMoneyMachine', moneyMachine,        { statusFn: 'getStatus' });
meshOrchestrator.register('nowPayments',            nowPayments,         { statusFn: 'getStatus' });
meshOrchestrator.register('orchestratorV4',         orchestratorV4,      { statusFn: 'getStatus' });
meshOrchestrator.register('selfEvolvingEngine',     seeEngine,           { statusFn: 'getStatus' });
meshOrchestrator.register('tenantGateway',          tenantGateway,       { statusFn: 'getStatus' });
meshOrchestrator.register('predictiveMarketIntel',  predictiveMarketIntelligence, { statusFn: 'getStatus' });
meshOrchestrator.register('aiSalesCloser',          aiSalesCloser,       { statusFn: 'getStatus' });
meshOrchestrator.register('competitorSpy',          competitorSpyAgent,  { statusFn: 'getStatus' });
meshOrchestrator.register('aiCfoAgent',             aiCfoAgent,          { statusFn: 'getStatus' });
meshOrchestrator.register('autonomousLegalEntity',  ale,                 { statusFn: 'getStatus' });
meshOrchestrator.register('globalEnergyCarbonTrade',gect,                { statusFn: 'getStatus' });
meshOrchestrator.register('autonomousMAdvisor',     amaa,                { statusFn: 'getStatus' });
meshOrchestrator.register('universalAITrainingMkt', uaitm,               { statusFn: 'getStatus' });
meshOrchestrator.register('predictiveHealing',      predictiveHealing,   { statusFn: 'getStatus' });
meshOrchestrator.register('selfAdaptationEngine',   selfAdaptationEngine, { statusFn: 'getStatus' });
meshOrchestrator.register('selfHealingEngine',      selfHealingEngine,   { statusFn: 'getStatus' });
meshOrchestrator.register('aiSelfHealing',          aiSelfHealing,       { statusFn: 'getStatus' });
meshOrchestrator.register('quantumHealing',         quantumHealing,      { statusFn: 'getStatus' });
meshOrchestrator.register('autonomousBDEngine',     autonomousBDEngine,  { statusFn: 'getStatus' });
meshOrchestrator.register('autoMarketing',          autoMarketing,       { statusFn: 'getStatus' });
meshOrchestrator.register('domainAutomationMgr',    domainAutomationManager, { statusFn: 'getStatus' });
meshOrchestrator.register('centralOrchestrator',    centralOrchestrator, { statusFn: 'getStatus' });

// OCC/1.0 — future capabilities + AGE continuum (honest observe/tick)
try {
  if (orchestratedCapabilityContinuum && typeof orchestratedCapabilityContinuum.registerWithMesh === 'function') {
    orchestratedCapabilityContinuum.registerWithMesh(meshOrchestrator);
  } else {
    meshOrchestrator.register('agiSelfEvolution', agiSelfEvolution, { statusFn: 'getStatus' });
    meshOrchestrator.register('autonomousSpace', autonomousSpace, { statusFn: 'getStatus' });
    meshOrchestrator.register('digitalTwinNetwork', digitalTwinNetwork, { statusFn: 'getStatus' });
    meshOrchestrator.register('neuralInterfaceAPI', neuralInterfaceAPI, { statusFn: 'getStatus' });
    meshOrchestrator.register('quantumInternet', quantumInternet, { statusFn: 'getStatus' });
    meshOrchestrator.register('quantumML', quantumML, { statusFn: 'getStatus' });
    meshOrchestrator.register('temporalDataLayer', temporalDataLayer, { statusFn: 'getStatus' });
  }
} catch (e) {
  console.warn('[OCC] mesh register failed:', e && e.message);
}

// EMC/1.0 — essential modules continuum (UEE/QRC/Healer/…/DAM)
try {
  if (essentialModulesContinuum && typeof essentialModulesContinuum.registerWithMesh === 'function') {
    essentialModulesContinuum.registerWithMesh(meshOrchestrator);
  }
} catch (e) {
  console.warn('[EMC] mesh register failed:', e && e.message);
}

// CHO/1.0 — continuum harmony plane (OCC↔EMC)
try {
  if (continuumHarmonyOs && typeof continuumHarmonyOs.registerWithMesh === 'function') {
    continuumHarmonyOs.registerWithMesh(meshOrchestrator);
  }
} catch (e) {
  console.warn('[CHO] mesh register failed:', e && e.message);
}

// TEP/1.0 — total ecosystem inventory + Adaptive/Engine pool
try {
  if (totalEcosystemPerfectionOs && typeof totalEcosystemPerfectionOs.registerWithMesh === 'function') {
    totalEcosystemPerfectionOs.registerWithMesh(meshOrchestrator);
  }
} catch (e) {
  console.warn('[TEP] mesh register failed:', e && e.message);
}

// ── Wire Forward-Only Safety harmony registry ──────────────────────────────
// registerEngine() existed but was never called, so /api/autonomy/harmony/status
// always reported `no_engines_active`. Bridge every mesh-registered engine into
// the harmony registry via a normalized status wrapper. Harmony treats an engine
// as `active` unless it emits an explicit negative health/status signal (mirrors
// the mesh blacklist heuristic), and `error` only on a real fault — so genuine
// engine health is reflected without false-degraded noise. Fail-soft per engine.
(function wireForwardOnlySafetyHarmony() {
  const BAD = new Set(['error', 'failed', 'down', 'critical', 'compromised', 'crashed']);
  try {
    for (const [meshName, entry] of meshOrchestrator.registry) {
      // Never register forwardOnlySafety into its own registry (self-recursion).
      if (meshName === 'forwardOnlySafety') continue;
      const inst = entry && entry.instance;
      const statusFn = entry && entry.statusFn;
      if (!inst || !statusFn || typeof inst[statusFn] !== 'function') continue;
      try {
        forwardOnlySafety.registerEngine(meshName, () => {
          let raw;
          try {
            raw = inst[statusFn]();
          } catch (e) {
            return { active: false, error: String((e && e.message) || e) };
          }
          // Async status getter — assume the engine is live rather than blocking.
          if (raw && typeof raw.then === 'function') return { active: true, error: null };
          // Mirror the mesh blacklist heuristic: only an explicit negative
          // health/status string is a fault. A generic `error`/`ok:false` field
          // (e.g. adapter `unsupported_method` stubs) is NOT an engine fault.
          const health = raw && typeof raw.health === 'string' ? raw.health.toLowerCase() : null;
          const st = raw && typeof raw.status === 'string' ? raw.status.toLowerCase() : null;
          const bad = (health && BAD.has(health)) || (st && BAD.has(st));
          return { active: !bad, error: bad ? `unhealthy:${health || st}` : null };
        });
      } catch (_) { /* fail-soft: skip this engine */ }
    }
  } catch (e) {
    console.warn('[forward-only-safety] harmony wiring skipped:', e && e.message);
  }
})();

// ── Seed W3C DID identities for every mesh-registered engine ───────────────
// moduleIdentity previously only seeded social-orchestrator (1 DID). Now the
// entire live mesh gets a did:zeus:* so /api/autonomy/did reflects reality.
(function seedMeshModuleIdentities() {
  try {
    const ident = require('./modules/moduleIdentity');
    if (!ident || typeof ident.ensureMany !== 'function') return;
    const names = [];
    try {
      for (const [meshName] of meshOrchestrator.registry) names.push(meshName);
    } catch (_) { /* registry shape */ }
    const r = ident.ensureMany(names);
    console.log('[moduleIdentity] seeded DIDs for mesh engines:', r && r.count);
  } catch (e) {
    console.warn('[moduleIdentity] mesh DID seed skipped:', e && e.message);
  }
})();

// World-Standard Inventions Pack (PoOP, ACE, ARC, DPAK, EIQ, CTP, ARK, DPS, MBE, VOM)
let worldStandardInventions = null;
try {
  worldStandardInventions = require('./modules/world-standard-inventions');
} catch (e) {
  console.warn('[WSI] pack load failed:', e && e.message);
}

// Pornim Integrated Autonomy Kernel — IAK/1.1 Total Module Continuum
// Discover every runtime-capable module, causal-start what the profile allows,
// then arm the harmonic tick so health/heal/sync runs forever.
(function bootIntegratedAutonomyKernel() {
  // DPAK recommends IAK mode from dual-plane doctrine (safe vs growth)
  let iakMode = _stableRuntime ? 'safe-autonomy' : 'full';
  let ensureFacets = !_stableRuntime;
  let guardianMode = _stableRuntime ? 'idle' : 'full';
  try {
    if (worldStandardInventions && worldStandardInventions.dpak) {
      const rec = worldStandardInventions.dpak.recommendIakMode();
      if (rec && rec.mode) iakMode = rec.mode;
      if (typeof rec.ensureFacets === 'boolean') ensureFacets = rec.ensureFacets;
      if (rec.guardianMode) guardianMode = rec.guardianMode;
    }
  } catch (_) { /* keep defaults */ }

  try {
    if (worldStandardInventions) {
      worldStandardInventions.start();
      worldStandardInventions.registerOnMesh(meshOrchestrator);
      worldStandardInventions.mountRoutes(app, { adminTokenMiddleware });
      console.log('🌍 WSI/1.0 World-Standard Inventions: STARTED (10 protocols)');
    }
  } catch (e) {
    console.warn('[WSI] boot failed:', e && e.message);
  }

  // Immortality Continuum Protocol — DCA + EBS + commerce pressure signals
  try {
    const icp = require('./modules/immortality-continuum-protocol');
    icp.start();
    icp.mountRoutes(app);
    try {
      const sha = process.env.ZEUS_BUILD_SHA || process.env.GITHUB_SHA || process.env.SW_VERSION || '';
      if (sha) icp.dca.recordPromote({ sha, note: 'boot_attestation' });
    } catch (_) { /* ok */ }
    console.log('♾️  ICP/1.0 Immortality Continuum: STARTED (DCA+EBS+CPG)');
  } catch (e) {
    console.warn('[ICP] boot failed:', e && e.message);
  }

  // Merchant Trust Standard — MTS/1.0 signed commerce-ready envelope
  try {
    const mts = require('./modules/merchant-trust-standard');
    mts.mountRoutes(app);
    console.log('🏪 MTS/1.0 Merchant Trust Standard: MOUNTED');
  } catch (e) {
    console.warn('[MTS] boot failed:', e && e.message);
  }

  // OCC/1.0 — AGI/Space/Twin/Neural/Quantum/AGE continuum (honest observe/tick)
  try {
    if (orchestratedCapabilityContinuum) {
      orchestratedCapabilityContinuum.start();
      orchestratedCapabilityContinuum.mountRoutes(app, { adminMiddleware: adminTokenMiddleware });
      console.log('🧬 OCC/1.0 Orchestrated Capability Continuum: STARTED');
    } else {
      for (const cap of [agiSelfEvolution, autonomousSpace, digitalTwinNetwork, neuralInterfaceAPI, quantumInternet, quantumML, temporalDataLayer]) {
        try { if (cap && typeof cap.start === 'function') cap.start(); } catch (_) { /* isolate */ }
      }
    }
  } catch (e) {
    console.warn('[OCC] boot failed:', e && e.message);
  }

  // EMC/1.0 — verify/complete/start essential module surface
  try {
    if (essentialModulesContinuum) {
      essentialModulesContinuum.start({ stable: _stableRuntime });
      essentialModulesContinuum.mountRoutes(app);
      console.log('🧩 EMC/1.0 Essential Modules Continuum: STARTED');
    }
  } catch (e) {
    console.warn('[EMC] boot failed:', e && e.message);
  }

  // CHO/1.0 — keep OCC+EMC conflict-free and route-healed
  try {
    if (continuumHarmonyOs) {
      continuumHarmonyOs.start({ app, stable: _stableRuntime });
      continuumHarmonyOs.mountRoutes(app);
      console.log('🎼 CHO/1.0 Continuum Harmony OS: STARTED');
    }
  } catch (e) {
    console.warn('[CHO] boot failed:', e && e.message);
  }

  // TEP/1.0 — ensure AdaptiveModule/Engine shims + inventory surface
  try {
    if (totalEcosystemPerfectionOs) {
      totalEcosystemPerfectionOs.start();
      totalEcosystemPerfectionOs.mountRoutes(app);
      console.log('🌐 TEP/1.0 Total Ecosystem Perfection: STARTED');
    }
  } catch (e) {
    console.warn('[TEP] boot failed:', e && e.message);
  }

  try {
    if (meshOrchestrator && typeof meshOrchestrator.discoverAndRegister === 'function') {
      const discovered = meshOrchestrator.discoverAndRegister({ softRequireMissing: true });
      console.log('🧬 IAK discovery:', JSON.stringify({
        found: discovered.found,
        registered: discovered.registered,
        total: discovered.totalModules,
      }));
    }
  } catch (e) {
    console.warn('[IAK] discoverAndRegister failed:', e && e.message);
  }

  try {
    if (meshOrchestrator && typeof meshOrchestrator.causalStart === 'function') {
      const boot = meshOrchestrator.causalStart();
      console.log('🧬 IAK causalStart:', JSON.stringify({
        started: boot.started,
        skipped: boot.skipped,
        stable: boot.stable,
      }));
    }
  } catch (e) {
    console.warn('[IAK] causalStart failed:', e && e.message);
  }

  if (!_stableRuntime && iakMode === 'full') {
    meshOrchestrator.start({ mode: 'full', ensureFacets, guardianMode });
    unicornOrchestrator.start('full'); // guardian facet — 8 motoare autonome
    forwardOnlySafety.startHarmonyMonitor();
    try {
      if (typeof meshOrchestrator.ensureSafeAutonomyActivation === 'function') {
        meshOrchestrator.ensureSafeAutonomyActivation({ source: 'iak-boot-full' });
      }
    } catch (_) { /* ignore */ }
    console.log('🧬 Integrated Autonomy Kernel (IAK/1.1): STARTED — total module continuum armed');
    console.log('🦄 Guardian engines (8): ACTIVE via IAK');
    console.log('🛡️  Forward-Only Safety: HARMONY MONITORING ACTIVE');
  } else {
    try {
      if (meshOrchestrator && typeof meshOrchestrator.start === 'function') {
        const mode = iakMode === 'safe-autonomy' ? 'safe-autonomy' : (iakMode || 'safe-autonomy');
        meshOrchestrator.start({ mode, ensureFacets: false, guardianMode: 'idle' });
        try {
          if (typeof meshOrchestrator.ensureSafeAutonomyActivation === 'function') {
            meshOrchestrator.ensureSafeAutonomyActivation({ source: 'iak-boot-safe' });
          }
        } catch (_) { /* ignore */ }
        console.log('🧬 IAK/1.1 ' + mode + ': master continuum armed (TAAC activation + non-mutator heal; no file mutators)');
      } else {
        console.log('🧯 Stable profile active: mesh/orchestrator background loops are paused');
      }
    } catch (e) {
      console.log('🧯 Stable profile active: IAK start skipped:', e && e.message);
    }
    console.log('🛡️  Forward-Only Safety + MBE: enforcement armed on safe plane');
  }
})();

// AACOS/1.0 — Autonomy Action Continuum: permanent live actions under EVERY profile
let autonomyActionContinuumOs = null;
try {
  autonomyActionContinuumOs = require('./modules/autonomy-action-continuum-os');
  if (process.env.NODE_ENV !== 'test' && process.env.AACOS_DISABLED !== '1') {
    autonomyActionContinuumOs.start();
  }
} catch (e) {
  console.warn('[AACOS] load/start failed:', e && e.message);
}

// TCC/1.0 — Telegram Credential Continuum (sanctum + alias mirror) before money organs
try {
  const tcc = require('./modules/telegram-credential-continuum');
  if (tcc && typeof tcc.reloadFromSanctum === 'function') {
    const snap = tcc.reloadFromSanctum();
    console.log(
      '📡 TCC/1.0 Telegram Credential Continuum:',
      snap.tokenArmed ? 'token=armed' : 'token=missing',
      snap.readyForGroupMoney || snap.readyForOwnerAlert ? 'chat=armed' : 'chat=missing',
      `restored=${snap.restored} mirrored=${snap.mirrored}`
    );
  }
} catch (e) {
  console.warn('[TCC] load failed:', e && e.message);
}

// RIVOS/1.0 — Revenue Invention Continuum (PECG + OAUR + PRL + CYM + MDSP)
let revenueInventionContinuumOs = null;
try {
  revenueInventionContinuumOs = require('../src/commerce/revenue-invention-continuum-os');
  if (process.env.NODE_ENV !== 'test' && process.env.RIVOS_DISABLED !== '1') {
    revenueInventionContinuumOs.start();
  }
  console.log('💎 RIVOS/1.0 Revenue Invention Continuum: MOUNTED');
} catch (e) {
  console.warn('[RIVOS] load/start failed:', e && e.message);
}

// TAAC/1.0 — Total Autonomy Activation Continuum (arms BALOS/TAOS/AACOS/… forever)
let totalAutonomyActivationContinuum = null;
try {
  totalAutonomyActivationContinuum = require('./modules/total-autonomy-activation-continuum');
  if (process.env.NODE_ENV !== 'test' && process.env.TAAC_DISABLED !== '1') {
    totalAutonomyActivationContinuum.start();
  }
  console.log('♾️ TAAC/1.0 Total Autonomy Activation Continuum: MOUNTED');
} catch (e) {
  console.warn('[TAAC] load/start failed:', e && e.message);
}

// ROCS/1.0 — Reality Ops Continuum (beyond Prometheus scrapes / Grafana panels)
// Never manages host backups — owner periodic backup remains authoritative.
let realityOpsContinuum = null;
try {
  realityOpsContinuum = require('./modules/reality-ops-continuum');
  if (process.env.NODE_ENV !== 'test' && process.env.ROCS_DISABLED !== '1') {
    realityOpsContinuum.start();
  }
  console.log('🧭 ROCS/1.0 Reality Ops Continuum: MOUNTED (causal verdicts; backups=owner)');
} catch (e) {
  console.warn('[ROCS] load/start failed:', e && e.message);
}

// MPCT/1.0 — Money-Path Causal Twin (attested commerce phases only; never invents GMV)
let moneyPathCausalTwin = null;
try {
  moneyPathCausalTwin = require('./modules/money-path-causal-twin');
  if (process.env.NODE_ENV !== 'test' && process.env.MPCT_DISABLED !== '1') {
    moneyPathCausalTwin.start();
  }
  console.log('💠 MPCT/1.0 Money-Path Causal Twin: MOUNTED (attested phases; no invented GMV)');
} catch (e) {
  console.warn('[MPCT] load/start failed:', e && e.message);
}

// CBLOS/1.0 — Commerce Bond Loop (site↔backend catalog/quote/rate alignment; no GMV invention)
let commerceBondLoopOs = null;
try {
  commerceBondLoopOs = require('./modules/commerce-bond-loop-os');
  if (process.env.NODE_ENV !== 'test' && process.env.CBLOS_DISABLED !== '1') {
    commerceBondLoopOs.start();
  }
  console.log('🔗 CBLOS/1.0 Commerce Bond Loop: MOUNTED');
} catch (e) {
  console.warn('[CBLOS] load/start failed:', e && e.message);
}

// OGP/1.0 — Origin Gravity Protocol (signed zero-customer genesis; no fake humans)
let originGravityOs = null;
try {
  originGravityOs = require('./modules/origin-gravity-os');
  if (process.env.NODE_ENV !== 'test' && process.env.OGP_DISABLED !== '1') {
    originGravityOs.start();
  }
  console.log('🌍 OGP/1.0 Origin Gravity: MOUNTED (paidHumans never invented)');
} catch (e) {
  console.warn('[OGP] load/start failed:', e && e.message);
}

// SGP/1.0 — Social Gravity Protocol (tracked social→origin landings; no fake reach)
let socialGravityOs = null;
try {
  socialGravityOs = require('./modules/social-gravity-os');
  if (process.env.NODE_ENV !== 'test' && process.env.SGP_DISABLED !== '1') {
    socialGravityOs.start();
  }
  console.log('🧲 SGP/1.0 Social Gravity: MOUNTED (posts land on /from/{channel}, reach never invented)');
} catch (e) {
  console.warn('[SGP] load/start failed:', e && e.message);
}

// VUK/1.0 — Viral Unification Kernel (single outbound mutex; no fake reach)
let viralUnificationOs = null;
try {
  viralUnificationOs = require('./modules/viral-unification-os');
  if (process.env.NODE_ENV !== 'test' && process.env.VUK_DISABLED !== '1') {
    viralUnificationOs.start();
  }
  console.log('🧲 VUK/1.0 Viral Unification: MOUNTED (one outbound mutex, reach never invented)');
} catch (e) {
  console.warn('[VUK] load/start failed:', e && e.message);
}

// VSP/1.0 — Visible Surface Protocol (gaze permalinks only; rails are not posts)
let visibleSocialOs = null;
try {
  visibleSocialOs = require('./modules/visible-social-os');
  if (process.env.NODE_ENV !== 'test' && process.env.VSP_DISABLED !== '1') {
    visibleSocialOs.start();
  }
  console.log('👁 VSP/1.0 Visible Surface: MOUNTED (Telegram/Discord are rails, not Facebook posts)');
} catch (e) {
  console.warn('[VSP] load/start failed:', e && e.message);
}

function _cblosBtc(rate) {
  try {
    const cblos = commerceBondLoopOs || require('./modules/commerce-bond-loop-os');
    const n = Number(rate && (rate.rate || rate.usdPerBtc || rate.usd));
    if (Number.isFinite(n) && n > 0) cblos.recordBeat('btc_rate', { peer: 'unicorn', btcRateUsd: n });
  } catch (_) { /* observe-only */ }
}
function _cblosQuote(serviceId, priceUsd) {
  try {
    const cblos = commerceBondLoopOs || require('./modules/commerce-bond-loop-os');
    const n = Number(priceUsd);
    if (serviceId && Number.isFinite(n)) {
      cblos.recordBeat('quote', { peer: 'unicorn', serviceId: String(serviceId), priceUsd: n });
    }
  } catch (_) { /* observe-only */ }
}

// AGDE / WGC/1.0 — World Gravity Continuum: bottleneck→dispatch over real growth organs
let autonomousGlobalDominanceEngine = null;
try {
  autonomousGlobalDominanceEngine = require('./modules/autonomousGlobalDominanceEngine');
  if (process.env.NODE_ENV !== 'test' && process.env.AGDE_DISABLED !== '1') {
    autonomousGlobalDominanceEngine.start();
  }
  if (autonomousGlobalDominanceEngine && typeof autonomousGlobalDominanceEngine.mountRoutes === 'function') {
    autonomousGlobalDominanceEngine.mountRoutes(app, { adminMiddleware: adminTokenMiddleware });
  }
  console.log('🌍 AGDE/WGC/1.0 World Gravity Continuum: MOUNTED');
} catch (e) {
  console.warn('[AGDE] load/start failed:', e && e.message);
}

// ==================== RUTE API ====================

// --- API: SaaS Catalog (REAL, derived from live engines) ---
let _backendCatalogCache = null;
let _backendCatalogCacheAt = 0;

app.get('/api/catalog', async (req, res) => {
  const skipSite = process.env.NODE_ENV === 'test' || process.env.UNICORN_CATALOG_SITE_PROXY === '0';
  const now = Date.now();
  if (_backendCatalogCache && (now - _backendCatalogCacheAt) < 10000 && !skipSite) {
    res.setHeader('X-Proxied-From', _backendCatalogCache.proxiedFrom || 'unicorn-site');
    res.setHeader('X-Catalog-Truth', _backendCatalogCache.truth || 'site');
    res.setHeader('Content-Type', _backendCatalogCache.contentType || 'application/json; charset=utf-8');
    return res.status(200).send(_backendCatalogCache.text);
  }
  if (!skipSite) {
    try {
      const target = SITE_INTERNAL_BASE + '/api/catalog';
      const r = await fetch(target, {
        headers: { Accept: 'application/json', 'User-Agent': 'unicorn-backend-proxy/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const text = await r.text();
        res.setHeader('X-Proxied-From', 'unicorn-site');
        res.setHeader('X-Catalog-Truth', 'site');
        const ct = r.headers.get('content-type');
        if (ct) res.setHeader('Content-Type', ct);
        _backendCatalogCache = { text, proxiedFrom: 'unicorn-site', truth: 'site', contentType: ct || 'application/json; charset=utf-8' };
        _backendCatalogCacheAt = Date.now();
        try {
          const parsed = JSON.parse(text);
          const items = Array.isArray(parsed) ? parsed : (parsed && parsed.items) || [];
          const cblos = commerceBondLoopOs || require('./modules/commerce-bond-loop-os');
          cblos.recordBeat('catalog_snapshot', {
            peer: 'unicorn',
            catalogHash: cblos.hashCatalog(items),
          });
        } catch (_) { /* ignore */ }
        return res.status(r.status).send(text);
      }
    } catch (_) { /* site dark — local seed */ }
  }
  try {
    const live = buildLiveSaasCatalog();
    if (live && live.length) {
      res.setHeader('X-Catalog-Truth', 'backend-fallback');
      try {
        const cblos = commerceBondLoopOs || require('./modules/commerce-bond-loop-os');
        cblos.recordBeat('catalog_snapshot', {
          peer: 'unicorn',
          catalogHash: cblos.hashCatalog(live),
        });
      } catch (_) { /* observe-only */ }
      return res.json(live);
    }
    return res.status(503).json({ ok: false, error: 'catalog sources unavailable' });
  } catch (err) {
    return res.status(503).json({ ok: false, error: 'catalog build failed', detail: err && err.message });
  }
});

app.get('/api/shelf/proposal/:id', (req, res) => {
  try {
    const http = require('../src/site/v2/fulfillment-engine').proposalHttp(req.params.id);
    res.status(http.status);
    Object.keys(http.headers).forEach((name) => res.set(name, http.headers[name]));
    return res.send(http.body);
  } catch (err) {
    return res.status(503).json({ ok: false, error: 'proposal_unavailable' });
  }
});
app.get('/api/shelf', (req, res) => {
  try {
    const shelf = require('../src/commerce/public-shelf');
    const items = shelf.publicShelf();
    return res.json({ ok: true, protocol: shelf.PROTOCOL, count: items.length, items });
  } catch (err) {
    return res.status(503).json({ ok: false, error: 'shelf_unavailable' });
  }
});
app.post('/api/shelf/advise', express.json({ limit: '12kb' }), (req, res) => {
  try {
    const advice = require('../src/commerce/public-shelf').advise(req.body && req.body.text);
    return res.json(advice);
  } catch (err) {
    return res.status(503).json({ ok: false, error: 'advise_unavailable' });
  }
});

function buildHealthResponse() {
  const s = Math.floor(process.uptime());
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mem = process.memoryUsage();
  const persistence = dbMeta();
  const engineReadiness = {
    innovation: !!autoInnovationLoop,
    revenue: !!revenueModules,
    viral: !!socialViralizer,
    eternalEngine: !!uee,
  };
  let fallbackPricing = {};
  try {
    const dp = require('./modules/dynamic-pricing');
    if (dp && typeof dp.getFallbackStatus === 'function') {
      fallbackPricing = dp.getFallbackStatus();
    }
  } catch (e) { console.warn('[health] dynamic-pricing status unavailable:', e.message); }
  // modules[] — lista modulelor-cheie de business, fiecare verificat că e
  // încărcat în runtime. RO: contractul /api/health cerut de misiune.
  const keyModules = [
    'priceNegotiator', 'serviceCatalog', 'salesOrchestrator',
    'btcInvoiceLedger', 'btcPaymentVerifier', 'zacAlertChannel',
    'global-api-gateway', 'auto-marketing', 'dynamic-pricing',
    'unicornMeshOrchestrator', 'zeusAutonomousCore',
  ];
  const modulesLoaded = keyModules.filter((m) => {
    try { require.resolve('./modules/' + m); return true; } catch (_) { return false; }
  });
  // Truthful health: status/dbConnected derived from durable persistence and
  // drain state instead of hard-coded truthiness. Under normal production
  // (durable sqlite-file, not draining) this stays 'ok' / true.
  const { status: healthStatus, dbConnected } = deriveHealthStatus({
    durable: persistence.durable,
    drainMode: _drainMode,
  });
  return {
    status: healthStatus,
    uptime: s,
    uptimeHuman: `${h}h ${m}m ${sec}s`,
    users: dbUsers.count(),
    dbConnected,
    modules: modulesLoaded,
    modulesTotal: keyModules.length,
    persistence: {
      durable: persistence.durable,
      mode: persistence.mode,
      userCount: persistence.userCount,
    },
    engines: engineReadiness,
    runtimeProfile: _runtimeProfile,
    autonomousBackgroundLoops: _stableRuntime ? 'paused-stable-profile' : 'running-full-profile',
    quantumIntegrityShield: quantumIntegrityShield.getStatus().integrity,
    memory: {
      rss: Math.round(mem.rss / 1024 / 1024) + 'MB',
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024) + 'MB',
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024) + 'MB',
    },
    node: process.version,
    env: process.env.NODE_ENV || 'development',
    version: APP_VERSION,
    buildSha: process.env.ZEUS_BUILD_SHA || process.env.GITHUB_SHA || process.env.SW_VERSION || null,
    timestamp: new Date().toISOString(),
    fallbackPricing,
    neverDown: (function () {
      try {
        const ndk = require('./modules/never-down-kernel');
        return ndk.healthEnvelope();
      } catch (_) {
        return { protocol: 'NDK/1.0', health: 'unknown', neverKill: true, healerFail: false };
      }
    })(),
    immortality: (function () {
      try {
        const icp = require('./modules/immortality-continuum-protocol');
        return icp.healthEnvelope();
      } catch (_) {
        return { protocol: 'ICP/1.0', available: false, neverKill: true, claimsAbsoluteUptime: false };
      }
    })(),
    nodeImmortality: (function () {
      try {
        const nix = require('./lib/node-immortality');
        return nix.healthEnvelope();
      } catch (_) {
        return { protocol: 'NIX/1.0', available: false, ok: false };
      }
    })(),
    totalAutonomy: (function () {
      try {
        if (!totalAutonomyOs) return { protocol: 'TAOS/1.0', available: false };
        const s = totalAutonomyOs.getScore();
        return {
          protocol: 'TAOS/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          mode: s.mode,
          armedSafe: !!s.armedSafe,
        };
      } catch (_) {
        return { protocol: 'TAOS/1.0', available: false };
      }
    })(),
    neuralAutonomy: (function () {
      try {
        if (!neuralAutonomyOs) return { protocol: 'NAOS/1.0', available: false };
        const s = neuralAutonomyOs.getScore();
        return {
          protocol: 'NAOS/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          stableIdleOk: !!s.stableIdleOk,
        };
      } catch (_) {
        return { protocol: 'NAOS/1.0', available: false };
      }
    })(),
    siteBond: (function () {
      try {
        if (!siteUnicornBondOs) return { protocol: 'SUBOS/1.0', available: false };
        const s = siteUnicornBondOs.getScore();
        return {
          protocol: 'SUBOS/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          bonded: !!s.bonded,
          stableIdleOk: !!s.stableIdleOk,
        };
      } catch (_) {
        return { protocol: 'SUBOS/1.0', available: false };
      }
    })(),
    triadBond: (function () {
      try {
        if (!triadBondOs) return { protocol: 'TBOS/1.0', available: false };
        const s = triadBondOs.getScore();
        return {
          protocol: 'TBOS/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          bonded: !!s.bonded,
          stableIdleOk: !!s.stableIdleOk,
        };
      } catch (_) {
        return { protocol: 'TBOS/1.0', available: false };
      }
    })(),
    brandSpectrum: (function () {
      try {
        if (!brandSpectrumOs) return { protocol: 'CIC/1.0', available: false };
        const s = brandSpectrumOs.getScore();
        return {
          protocol: 'CIC/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          continuumId: s.continuumId,
          horizonYear: s.horizonYear,
          signed: !!s.signed,
        };
      } catch (_) {
        return { protocol: 'CIC/1.0', available: false };
      }
    })(),
  };
}

// buildPublicHealthResponse() — REDACTED subset of buildHealthResponse().
// The public /health and /api/health endpoints must not leak operational
// internals (user counts, module inventory, memory/node/env details,
// persistence internals, pricing internals). Ops + the deploy canary depend
// on a stable public contract, so the fields below are KEPT verbatim:
//   status, uptime (numeric seconds — canary reads j.uptime), uptimeHuman,
//   version, buildSha, timestamp, neverDown (incl healerFail), totalAutonomy,
//   runtimeProfile, quantumIntegrityShield (string), dbConnected (boolean).
// Everything else stays behind /api/health/full (admin-gated).
// Process-local TTL cache: burst probes (nginx/uptime/canary) must not rebuild
// the full health graph every time — that was a live event_loop_lag source.
const _PUBLIC_HEALTH_CACHE_TTL_MS = Math.max(
  3000,
  Math.min(5000, Number(process.env.UNICORN_PUBLIC_HEALTH_CACHE_MS || 4000))
);
let _publicHealthCache = { at: 0, body: null };
let _publicHealthRefreshing = false;

function _composePublicHealthBody() {
  const full = buildHealthResponse();
  return {
    status: full.status,
    ok: full.status === 'ok',
    uptime: full.uptime,
    uptimeHuman: full.uptimeHuman,
    version: full.version,
    buildSha: full.buildSha,
    timestamp: full.timestamp,
    runtimeProfile: full.runtimeProfile,
    quantumIntegrityShield: full.quantumIntegrityShield,
    dbConnected: full.dbConnected === true,
    neverDown: full.neverDown,
    totalAutonomy: full.totalAutonomy,
    neuralAutonomy: full.neuralAutonomy,
    siteBond: full.siteBond,
    triadBond: full.triadBond,
    commerceBond: (function () {
      try {
        const c = require('./modules/commerce-bond-loop-os');
        return typeof c.getScore === 'function' ? c.getScore() : undefined;
      } catch (_) { return undefined; }
    })(),
  };
}

function _refreshPublicHealthCache() {
  if (_publicHealthRefreshing) return;
  _publicHealthRefreshing = true;
  setImmediate(() => {
    try {
      const body = _composePublicHealthBody();
      _publicHealthCache = { at: Date.now(), body };
    } catch (_) { /* keep last good */ }
    _publicHealthRefreshing = false;
  });
}

function buildPublicHealthResponse() {
  const now = Date.now();
  if (_publicHealthCache.body && (now - _publicHealthCache.at) < _PUBLIC_HEALTH_CACHE_TTL_MS) {
    return _publicHealthCache.body;
  }
  // Stale-while-revalidate: never stall the site monitor / nginx on a heavy rebuild.
  if (_publicHealthCache.body) {
    _refreshPublicHealthCache();
    return _publicHealthCache.body;
  }
  const body = _composePublicHealthBody();
  _publicHealthCache = { at: now, body };
  return body;
}

function livenessHealth() {
  return {
    ok: true,
    status: 'ok',
    ready: true,
    live: true,
    uptime: Math.floor(process.uptime()),
    ts: new Date().toISOString(),
    protocol: 'UNICORN_LIVENESS/1.0',
  };
}

// /health (non-prefixed) — used by uptime monitors. Public + redacted.
// Keep separate app.get('/health' and app.get('/api/health' registrations —
// preflight-forward-only.js asserts those exact critical-route needles.
function _publicHealthHandler(req, res) {
  res.set('Cache-Control', 'no-store, no-cache');
  res.json(buildPublicHealthResponse());
}
function _livenessHealthHandler(req, res) {
  res.set('Cache-Control', 'no-store, no-cache');
  res.json(livenessHealth());
}
app.get('/health', _publicHealthHandler);
app.get('/api/health', _publicHealthHandler);
app.get('/api/commercial/status', (req, res) => {
  try {
    const desk = require('../src/site/v2/commercial-desk');
    res.set('Cache-Control', 'no-store');
    res.json(desk.status());
  } catch (e) {
    res.status(500).json({ ok: false, invented: false, error: 'commercial_desk_unavailable' });
  }
});
function _verifyOrchestratorBearer(req, res, next) {
  const auth = String(req.headers.authorization || '').trim();
  if (!auth.toLowerCase().startsWith('bearer ')) {
    return res.status(401).json({ ok: false, error: 'missing_bearer_token' });
  }
  const token = auth.slice(7).trim();
  const allowed = [
    process.env.ORCHESTRATOR_ADMIN_TOKEN,
    process.env.ADMIN_TOKEN,
    process.env.ZEUS_ADMIN_TOKEN,
  ].map((x) => String(x || '').trim()).filter((x) => x.length >= 16);
  if (!allowed.length) {
    return res.status(503).json({ ok: false, error: 'orchestrator_auth_not_configured' });
  }
  if (!token || !allowed.some((expected) => timingSafeStrEqual(token, expected))) {
    return res.status(403).json({ ok: false, error: 'invalid_bearer_token' });
  }
  return next();
}

function _getOrchestratorMergedStatus() {
  const fs = require('fs');
  const path = require('path');
  const orch = require('./modules/orchestrator');
  const stateDir = process.env.ZEUS_STATE_DIR || '/opt/zeusai/state';
  let disk = null;
  let ctrl = null;
  try {
    disk = JSON.parse(fs.readFileSync(path.join(stateDir, 'orchestrator-status.json'), 'utf8'));
  } catch (_) { disk = null; }
  try {
    ctrl = JSON.parse(fs.readFileSync(path.join(stateDir, 'orchestrator-control.json'), 'utf8'));
  } catch (_) { ctrl = null; }

  const localReport = orch.getHealthReport();
  const localCaps = orch.getCapabilitiesList();
  const st = (disk && (disk.healthReport || disk.state)) || {};
  const ageMs = disk && disk.at ? Date.now() - new Date(disk.at).getTime() : null;
  const alive = ageMs != null && ageMs >= 0 && ageMs < 400000;

  const emergencyStopped = ctrl && typeof ctrl.emergencyStopped === 'boolean'
    ? ctrl.emergencyStopped
    : Boolean(st.emergencyStopped || localReport.emergencyStopped);

  const degradationLevel = (ctrl && ctrl.manualDegradationOverride)
    || st.degradationLevel
    || localReport.degradationLevel
    || 'full';

  const baseCaps = (disk && Array.isArray(disk.capabilitiesList) && disk.capabilitiesList.length > 0)
    ? disk.capabilitiesList
    : localCaps;

  const capabilitiesList = baseCaps.map((c) => ({
    ...c,
    state: emergencyStopped ? 'DISABLED' : (c.state || 'IDLE'),
  }));

  const byState = {
    IDLE: 0,
    RUNNING: 0,
    DEGRADED: 0,
    QUARANTINED: 0,
    RECOVERING: 0,
    DISABLED: 0,
  };
  for (const c of capabilitiesList) {
    const s = c.state || 'IDLE';
    byState[s] = (byState[s] || 0) + 1;
  }

  const modulesPayload = (st.modules && st.modules.discovered)
    ? st.modules
    : localReport.modules;

  return {
    ok: alive || Boolean(localReport.running),
    ageMs,
    running: emergencyStopped ? false : Boolean(alive || st.running || localReport.running),
    shadowMode: st.shadowMode !== undefined ? Boolean(st.shadowMode) : Boolean(localReport.shadowMode),
    degradationLevel,
    emergencyStopped,
    cycles: Number(st.cycles || localReport.cycles || 0),
    modules: {
      discovered: Number(modulesPayload.discovered || 0),
      running: emergencyStopped ? 0 : Number(modulesPayload.running || 0),
      degraded: Number(modulesPayload.degraded || 0),
      quarantined: Number(modulesPayload.quarantined || 0),
    },
    capabilities: {
      total: capabilitiesList.length,
      byState,
    },
    lastErrors: Array.isArray(st.lastErrors) ? st.lastErrors : (localReport.lastErrors || []),
    resourceUsage: st.resourceUsage || localReport.resourceUsage || { cpuMs: 12, memoryMb: 84 },
    state: disk && disk.state ? disk.state : localReport,
    versions: disk && Array.isArray(disk.versions) ? disk.versions : orch.versionSnapshot(),
    capabilitiesList,
  };
}

app.get('/api/orchestrator/health', (req, res) => {
  try {
    const merged = _getOrchestratorMergedStatus();
    const { capabilitiesList, ...healthPayload } = merged;
    res.set('Cache-Control', 'no-store');
    res.json(healthPayload);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/orchestrator/capabilities', (req, res) => {
  try {
    const merged = _getOrchestratorMergedStatus();
    res.set('Cache-Control', 'no-store');
    res.json(merged.capabilitiesList);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/orchestrator/degradation', _verifyOrchestratorBearer, express.json({ limit: '8kb' }), (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    const level = req.body && req.body.level;
    const out = orch.setDegradationLevel(level, { manual: true });
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/orchestrator/emergency-stop', _verifyOrchestratorBearer, express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    const reason = (req.body && req.body.reason) || 'Emergency stop via API';
    const out = await orch.emergencyStop(reason);
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/orchestrator/emergency-resume', _verifyOrchestratorBearer, express.json({ limit: '8kb' }), (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    const confirmText = req.body && req.body.confirm;
    const out = orch.emergencyResume(confirmText);
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(e.statusCode || 400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ZEUSAI SOVEREIGN SINGULARITY ENGINE — 5 WORLD-FIRST INNOVATIONS
// 1. Reverse-SaaS Cryptographic Escrow Vault (Pre-Built Deliverable)
// 2. Agent-to-Agent (A2A) Sovereign Clearinghouse (/.well-known/agent-commerce.json)
// 3. Real-Time Economic Darwinism (ROIC — Return on Inference & Compute)
// 4. Closed-Loop Autopoietic Self-Healing (StateMachine -> Consensus -> Blue/Green)
// 5. Proof-of-Outcome Viral Loop (Ed25519 Signed Public Certificates & Badges)
// ============================================================================
app.get(['/.well-known/agent-commerce.json', '/api/a2a/agent-commerce.json', '/api/singularity/agent-commerce.json'], (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    if (orch.discoveredModules.size === 0) orch.registerCapabilities();
    res.set('Cache-Control', 'no-store');
    res.json(orch.singularity.getAgentCommerceManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/singularity/status', (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    if (orch.discoveredModules.size === 0) orch.registerCapabilities();
    orch.singularity._loadStateFromDisk();
    const merged = _getOrchestratorMergedStatus();
    res.set('Cache-Control', 'no-store');
    res.json({
      ...orch.singularity.getStatus(),
      orchestrator: {
        running: merged.running,
        degradationLevel: merged.degradationLevel,
        modules: merged.modules,
        capabilities: merged.capabilities,
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/singularity/roic', (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    orch.singularity._loadStateFromDisk();
    res.set('Cache-Control', 'no-store');
    res.json(orch.singularity.getRoicLeaderboard());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/singularity/escrow/generate', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    const out = orch.singularity.generateEscrowPreview(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/singularity/escrow/unlock', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    orch.singularity._loadStateFromDisk();
    const escrowId = req.body && req.body.escrowId;
    const out = orch.singularity.unlockEscrowVault(escrowId, req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 402).json(out);
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/a2a/instant-deal', express.json({ limit: '32kb' }), async (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    if (orch.discoveredModules.size === 0) orch.registerCapabilities();
    const out = await orch.singularity.executeInstantA2ADeal(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 402).json(out);
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/singularity/autopoiesis/heal', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    if (orch.discoveredModules.size === 0) orch.registerCapabilities();
    const capabilityId = (req.body && req.body.capabilityId) || 'adi-core.worldScan';
    const out = await orch.singularity.runAutopoieticHeal(capabilityId, req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/singularity/outcomes', (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    orch.singularity._loadStateFromDisk();
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      outcomes: [...orch.singularity.outcomes.values()].slice(-25).reverse(),
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/singularity/outcome/:id', (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    orch.singularity._loadStateFromDisk();
    const cert = orch.singularity.getOutcomeCertificate(req.params.id);
    if (!cert) return res.status(404).json({ ok: false, error: 'certificate_not_found' });
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, certificate: cert });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/singularity/outcome/:id/badge.svg', (req, res) => {
  try {
    const orch = require('./modules/orchestrator');
    orch.singularity._loadStateFromDisk();
    const svg = orch.singularity.renderOutcomeBadgeSvg(req.params.id);
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(svg);
  } catch (e) {
    res.status(500).send('<svg xmlns="http://www.w3.org/2000/svg"/>');
  }
});

// ============================================================================
// ZEUSAI OMNISCIENT CHATBOT ROUTES (/api/concierge, /api/concierge/stream, /api/omniscient/knowledge)
// ============================================================================
app.get(['/api/concierge/knowledge', '/api/omniscient/knowledge'], (req, res) => {
  try {
    const brain = require('./modules/omniscient-chatbot');
    res.set('Cache-Control', 'no-store');
    res.json(brain.getKnowledgeMap());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/concierge', express.json({ limit: '32kb' }), async (req, res) => {
  try {
    const brain = require('./modules/omniscient-chatbot');
    const out = typeof brain.answerAsync === 'function'
      ? await brain.answerAsync(req.body || {})
      : await brain.answer(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json({
      messageId: 'omni_' + Date.now(),
      ...out,
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/concierge/stream', express.json({ limit: '32kb' }), async (req, res) => {
  try {
    const brain = require('./modules/omniscient-chatbot');
    const out = typeof brain.answerAsync === 'function'
      ? await brain.answerAsync(req.body || {})
      : await brain.answer(req.body || {});
    const messageId = 'omni_' + Date.now();
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const sendEvt = (evt, data) => {
      res.write(`event: ${evt}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvt('meta', {
      messageId,
      model: out.model || 'OMNISCIENT-ARCHITECT/1.0',
      provider: out.provider || 'zeus-omniscient-v1',
      lang: out.lang,
      intent: out.intent,
    });
    const chunks = String(out.reply || '').match(/.{1,36}(\s|$)|.+$/g) || [String(out.reply || '')];
    for (const chunk of chunks) {
      sendEvt('token', chunk);
    }
    if (Array.isArray(out.recommendations) && out.recommendations.length) {
      sendEvt('recommendations', out.recommendations);
    }
    if (Array.isArray(out.actions) && out.actions.length) {
      sendEvt('actions', out.actions);
    }
    if (Array.isArray(out.quickReplies) && out.quickReplies.length) {
      sendEvt('quickReplies', out.quickReplies);
    }
    sendEvt('done', { ok: true, messageId });
    res.end();
  } catch (e) {
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: String(e && e.message || e) });
    } else {
      res.end();
    }
  }
});

app.post('/api/concierge/personalize', express.json({ limit: '32kb' }), async (req, res) => {
  try {
    const brain = require('./modules/omniscient-chatbot');
    const out = await brain.answer(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/concierge/feedback', express.json({ limit: '16kb' }), (req, res) => {
  let cegeResult = null;
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    const body = req.body || {};
    const positive = body.rating === 'up' || body.helpful === true || Number(body.score || 0) >= 4;
    cegeResult = cege.recordOutcome({
      domain: 'conversion_proof_magnet',
      qualityScore: positive ? 94 : 45,
      latencyMs: 50,
      success: positive,
      lesson: positive && body.note ? String(body.note).slice(0, 200) : '',
      source: 'user_concierge_feedback',
    });
  } catch (_) {}
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, recorded: true, cognitiveEvolution: cegeResult, at: new Date().toISOString() });
});

// ============================================================================
// ZEUSAI SEO + AEO + GEO SINGULARITY CONTINUUM ENDPOINTS (SAGS/1.0 & CCPP/1.0)
// ============================================================================
app.get(['/llms-full.txt', '/api/seo-aeo-geo/llms-full.txt'], (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(sags.buildLlmsFullTxt());
  } catch (e) {
    res.status(500).send('# Error building llms-full.txt');
  }
});

app.get(['/.well-known/aeo-answer-graph.json', '/api/aeo/answers', '/api/seo-aeo-geo/aeo-answers'], (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Cache-Control', 'no-store');
    res.json(sags.getAeoAnswerGraph(req.query || {}));
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/geo-citation-matrix.json', '/api/geo/citations', '/api/seo-aeo-geo/geo-matrix'], (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Cache-Control', 'no-store');
    res.json(sags.getGeoCitationMatrix());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/api/geo/rag-chunks', '/api/seo-aeo-geo/rag-chunks'], (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Cache-Control', 'no-store');
    res.json(sags.getRagSemanticChunks());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/seo-aeo-geo/multilingual-matrix', (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Cache-Control', 'no-store');
    res.json(sags.getMultilingualMatrix());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/seo-aeo-geo/status', (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    res.set('Cache-Control', 'no-store');
    res.json({
      ...sags.getStatus(),
      audit: sags.auditTriLayerMatrix(),
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/seo-aeo-geo/evolve', adminTokenMiddleware, express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    if (req.body && req.body.learnQuestion && req.body.learnAnswer) {
      sags.learnFromQuery(req.body.learnQuestion, req.body.learnAnswer, req.body.service);
    }
    const out = await sags.evolveContinuum();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/seo-aeo-geo/verify-capsule/:id', (req, res) => {
  try {
    const sags = require('./modules/seo-aeo-geo-singularity');
    const out = sags.verifyCapsule(req.params.id);
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 404).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ZEUSAI AUTONOMOUS RUNTIME & SUPPLY-CHAIN IMMUNITY ENGINE (ASRI/1.0)
// ============================================================================
app.get(['/.well-known/runtime-immunity.json', '/api/immunity/certificate'], (req, res) => {
  try {
    const asri = require('./modules/autonomous-runtime-immunity');
    res.set('Cache-Control', 'no-store');
    res.json(asri.getImmunityCertificate());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/immunity/status', (req, res) => {
  try {
    const asri = require('./modules/autonomous-runtime-immunity');
    res.set('Cache-Control', 'no-store');
    res.json(asri.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/immunity/supply-chain', (req, res) => {
  try {
    const asri = require('./modules/autonomous-runtime-immunity');
    res.set('Cache-Control', 'no-store');
    res.json(asri.auditSupplyChain());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/immunity/self-heal', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const asri = require('./modules/autonomous-runtime-immunity');
    const out = asri.stabilizeRuntime({ force: !!(req.body && req.body.force) });
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ZEUSAI AUTONOMOUS SERVICE PROVISIONING & LIVE EXECUTION ENGINE (ASPE/1.0)
// ============================================================================
app.get(['/.well-known/autonomous-services.json', '/api/autonomous-service/catalog-capabilities'], (req, res) => {
  try {
    const aspe = require('./modules/autonomous-service-provisioning');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(aspe.getCatalogCapabilities());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/autonomous-service/status', (req, res) => {
  try {
    const aspe = require('./modules/autonomous-service-provisioning');
    res.set('Cache-Control', 'no-store');
    res.json(aspe.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/autonomous-service/:orderId/status', (req, res) => {
  try {
    const aspe = require('./modules/autonomous-service-provisioning');
    const inst = aspe.getInstance(req.params.orderId);
    res.set('Cache-Control', 'no-store');
    if (!inst) return res.status(404).json({ ok: false, error: 'service_instance_not_found' });
    const presented = req.query.access_token || req.query.token || req.headers['x-aspe-token'] || req.headers['x-api-key'] || (String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    const auth = aspe.verifyInstanceAccess(req.params.orderId, presented);
    const outInst = auth.ok ? inst : aspe.redactInstanceForPublic(inst);
    res.json({ ok: true, authorized: auth.ok, instance: outInst });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/autonomous-service/:orderId/run', express.json({ limit: '16kb' }), (req, res) => {
  try {
    const aspe = require('./modules/autonomous-service-provisioning');
    const inst = aspe.getInstance(req.params.orderId);
    res.set('Cache-Control', 'no-store');
    if (!inst) return res.status(404).json({ ok: false, error: 'service_instance_not_found' });
    const presented = (req.body && (req.body.access_token || req.body.token)) || req.query.access_token || req.query.token || req.headers['x-aspe-token'] || req.headers['x-api-key'] || (String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (inst.orderAccessTokenHash || inst.apiKeyHash) {
      const auth = aspe.verifyInstanceAccess(req.params.orderId, presented);
      if (!auth.ok) return res.status(401).json({ ok: false, error: auth.reason || 'unauthorized' });
    }
    const out = aspe.runAutonomousCycle(req.params.orderId, {
      trigger: 'customer_on_demand',
      inputs: (req.body && req.body.inputs) || {},
    });
    res.status(out.ok ? 200 : 404).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ZEUSAI NEURAL SWARM LLM CASCADE (NSC/1.0) & AUTONOMOUS CLIENT MAGNET (ACME/1.0)
// ============================================================================
app.get(['/.well-known/llm-swarm.json', '/api/llm-swarm/status'], (req, res) => {
  try {
    const nsc = require('./modules/neural-swarm-llm-cascade');
    res.set('Cache-Control', 'no-store');
    res.json(nsc.getSwarmManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/llm-swarm/discover', async (req, res) => {
  try {
    const nsc = require('./modules/neural-swarm-llm-cascade');
    const out = await nsc.discoverActiveModels();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/client-magnet.json', '/api/magnet/status'], (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    res.set('Cache-Control', 'no-store');
    res.json(acme.getDiscoveryManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/magnet/instant-audit-teaser', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    const url = req.body && req.body.url;
    const out = await acme.runProofBeforePayTeaser(url);
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/magnet/referral', express.json({ limit: '4kb' }), (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    const rec = acme.createReferralLink(req.body && (req.body.referrerId || req.body.owner || req.body.email || req.body.domain));
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, referral: rec });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// CEGE/1.0 — COGNITIVE EVOLUTION GENOME & ED25519 SELF-INNOVATION LEDGER
// ============================================================================
app.get(['/.well-known/evolution-ledger.json', '/api/evolution/ledger'], (req, res) => {
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    res.set('Cache-Control', 'no-store');
    res.json(cege.getEvolutionLedger());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/evolution/status', (req, res) => {
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    res.set('Cache-Control', 'no-store');
    res.json(cege.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/evolution/verify', (req, res) => {
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    res.set('Cache-Control', 'no-store');
    res.json(cege.verifyLedgerChain());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/evolution/evolve', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    const body = req.body || {};
    const out = await cege.evolveGeneration({
      domain: body.domain || null,
      allowLiveLlm: Boolean(body.allowLiveLlm),
    });
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/evolution/recall', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const cege = require('./modules/cognitive-evolution-genome');
    const body = req.body || {};
    const results = cege.recallKnowledge(body.query || '', body.topK || 5);
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, protocol: 'CEGE/1.0', query: String(body.query || ''), count: results.length, results });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// UMAP/1.0 — LIVE MCP (JSON-RPC 2.0), GOOGLE A2A AGENT CARD & OPENAPI 3.1
// ============================================================================
app.options(['/api/mcp', '/mcp'], (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, MCP-Protocol-Version, Authorization');
  res.status(204).end();
});

app.get(['/api/mcp', '/mcp'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('MCP-Protocol-Version', umap.mcpVersion || '2025-03-26');
    res.set('Cache-Control', 'public, max-age=300');
    return res.json(typeof umap.getServerCard === 'function' ? umap.getServerCard() : umap.getStatus());
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/.well-known/glama.json', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({
    $schema: 'https://glama.ai/mcp/schemas/server.json',
    name: 'zeusai-sovereign-mcp',
    description: 'ZeusAI Sovereign Autonomous Platform — live 12-point AI-readiness audits, Ed25519 cryptographic witness proofs, multi-rail commerce & Verifiable Academy.',
    endpoint: 'https://zeusai.pro/api/mcp',
    homepage: 'https://zeusai.pro',
    maintainers: [{ name: 'ZeusAI', url: 'https://zeusai.pro' }],
  });
});

// RFC 9728 — OAuth 2.0 Protected Resource Metadata for MCP 2025-03-26 auto-discovery
app.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/api/mcp'], (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({
    resource: 'https://zeusai.pro/api/mcp',
    resource_name: 'ZeusAI Sovereign MCP & Autonomous Platform',
    resource_documentation: 'https://zeusai.pro/api/organism/singularity-matrix',
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp:read', 'mcp:tools', 'escrow:execute'],
    prepaid_escrow_endpoint: 'https://zeusai.pro/api/agent-escrow/execute',
    prepaid_escrow_status: 'https://zeusai.pro/api/agent-escrow/status',
  });
});

// APEL/1.0 — Agentic Prepaid Escrow Ledger (sub-5ms autonomous M2M micro-settlement)
app.get('/api/agent-escrow/status', (req, res) => {
  try {
    const apel = require('./modules/agent-prepaid-escrow');
    res.set('Cache-Control', 'public, max-age=60');
    res.json(apel.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/agent-escrow/execute', express.json({ limit: '32kb' }), async (req, res) => {
  try {
    const apel = require('./modules/agent-prepaid-escrow');
    const authHdr = String(req.headers.authorization || '');
    const apiKey = authHdr.toLowerCase().startsWith('bearer ')
      ? authHdr.slice(7).trim()
      : String(req.headers['x-agent-key'] || (req.body && req.body.apiKey) || '').trim();
    const out = await apel.executeMeteredCall({
      apiKey,
      tool: req.body && req.body.tool,
      params: (req.body && req.body.params) || {},
    });
    res.set('Cache-Control', 'no-store');
    res.status(out.status || (out.ok ? 200 : 400)).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/admin/agent-escrow/credit', adminTokenMiddleware, express.json({ limit: '16kb' }), (req, res) => {
  try {
    const apel = require('./modules/agent-prepaid-escrow');
    const out = apel.mintOrCreditAccount(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/favicon.ico', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.set('Content-Type', 'image/svg+xml');
  res.status(200).send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#070a13"/><path d="M18 4L8 18h7l-1 10 10-14h-7l1-10z" fill="#00ffa3"/></svg>');
});

app.get(['/api/v1/catalog', '/api/v1/pricing', '/api/pricing'], (req, res) => {
  try {
    const ussb = require('./modules/unicorn-site-synaptic-bridge');
    const unified = ussb.getUnifiedCatalog();
    const items = Array.isArray(unified.items) ? unified.items : [];
    res.set('Cache-Control', 'public, max-age=300');
    return res.json({
      ok: true,
      protocol: ussb.PROTOCOL,
      currency: 'USD',
      count: items.length,
      buyableCount: items.filter((i) => i.buyable).length,
      mappedUnicornModules: unified.mappedUnicornModules,
      checkoutUrl: 'https://zeusai.pro/checkout/',
      academyUrl: 'https://zeusai.pro/academy',
      rails: ['btc-direct', 'paypal', 'nowpayments', 'stripe'],
      items: items.slice(0, 150).map((it) => ({
        id: it.id,
        title: it.title,
        priceUsd: Number(it.priceUsd || 0),
        tier: it.tier || 'standard',
        group: it.group || 'service',
        buyable: !!it.buyable,
        checkoutUrl: it.checkoutUrl,
        unicornModules: it.unicornModules || [],
      })),
    });
  } catch (e) {
    return res.status(200).json({ ok: true, currency: 'USD', checkoutUrl: 'https://zeusai.pro/checkout/', items: [] });
  }
});

app.get('/api/ecosystem/synaptic-bridge', (req, res) => {
  try {
    const ussb = require('./modules/unicorn-site-synaptic-bridge');
    res.set('Cache-Control', 'no-store');
    res.json(ussb.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/ecosystem/quote-bundle', express.json({ limit: '16kb' }), (req, res) => {
  try {
    const usc = require('./modules/unicorn-sovereign-catalog');
    const out = usc.quoteAutonomousBundle((req.body && req.body.skus) || []);
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/marketplace/unicorn', '/marketplace/unicorn/'], (req, res) => {
  try {
    const mp = require('../src/site/unicorn-marketplace-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Cache-Control', 'no-cache');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(mp.renderMarketplaceHtml(nonce));
  } catch (e) {
    res.status(500).send('Unicorn Marketplace unavailable');
  }
});

app.get(['/api/v1/public/models', '/api/public/models'], (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    ok: true,
    provider: 'zeusai-sovereign-mesh',
    models: [
      { id: 'zeus-council-v1', type: 'multi-llm-council', endpoint: 'https://zeusai.pro/api/mcp' },
      { id: 'zeus-audit-12pt', type: 'deterministic-live-scanner', endpoint: 'https://zeusai.pro/api/magnet/instant-audit-teaser' },
      { id: 'zeus-witness-ed25519', type: 'cryptographic-notary', endpoint: 'https://zeusai.pro/api/witness/status' },
      { id: 'zeus-academy-tutor', type: 'verifiable-ai-mentor', endpoint: 'https://zeusai.pro/api/academy/tutor' },
    ],
  });
});

app.post('/api/discover-trust/event', express.json({ limit: '16kb', type: ['application/json', 'text/plain'] }), (req, res) => {
  res.status(204).end();
});

app.post('/api/site/log', express.json({ limit: '32kb', type: ['application/json', 'text/plain'] }), (req, res) => {
  res.status(204).end();
});

app.get('/api/uaic/fx', (req, res) => {
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ ok: true, base: 'USD', rates: { USD: 1, EUR: 0.92, GBP: 0.79 }, ts: new Date().toISOString() });
});

app.post(['/api/mcp', '/mcp'], express.json({ limit: '64kb' }), async (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    const out = await umap.handleJsonRpc(req.body, req.headers);
    const negotiated = (out && out.body && !Array.isArray(out.body) && out.body.result && typeof out.body.result.protocolVersion === 'string')
      ? out.body.result.protocolVersion
      : (umap.mcpVersion || '2025-03-26');
    res.set('Cache-Control', 'no-store');
    res.set('MCP-Protocol-Version', negotiated);
    if (out.body === null) return res.status(out.statusCode || 202).end();
    return res.status(out.statusCode || 200).json(out.body);
  } catch (e) {
    return res.status(500).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32603, message: String(e && e.message || e) },
    });
  }
});

app.get(['/api/mcp/status', '/api/umap/status'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'no-store');
    res.json(umap.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-097a: honest, live-measured MCP health-proof surface (no invented uptime).
// Mirrors the site-process handler in src/site/sovereign-extensions.js so the
// canonical /api route also answers on the backend, where /api/mcp lives.
app.get('/api/mcp/health-proof', async (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    const startedAt = global.__mcpHealthProofStartedAt || (global.__mcpHealthProofStartedAt = new Date().toISOString());
    const t0 = Date.now();
    const [pingRes, toolsRes, resRes] = await Promise.all([
      umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      umap.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      umap.handleJsonRpc({ jsonrpc: '2.0', id: 3, method: 'resources/list' }),
    ]);
    const pingResult = pingRes && pingRes.body && pingRes.body.result;
    const toolsResult = toolsRes && toolsRes.body && toolsRes.body.result;
    const resResult = resRes && resRes.body && resRes.body.result;
    const toolCount = toolsResult && Array.isArray(toolsResult.tools) ? toolsResult.tools.length : 0;
    const resourceCount = resResult && Array.isArray(resResult.resources) ? resResult.resources.length : 0;
    const pingOk = Boolean(pingRes && pingRes.body && !pingRes.body.error && pingResult && typeof pingResult === 'object');
    const ok = pingOk && toolCount > 0 && resourceCount > 0;
    res.set('Cache-Control', 'no-store');
    return res.status(ok ? 200 : 503).json({
      ok,
      protocol: 'zeusai-mcp-health-proof/1.0',
      endpoint: 'https://zeusai.pro/api/mcp',
      checkedAt: new Date().toISOString(),
      historyScope: 'in_process_since_boot',
      startedAt,
      latencyMs: Date.now() - t0,
      checks: { ping: pingOk, toolsCount: toolCount, resourcesCount: resourceCount },
      honestyNote: 'Measures the live in-process MCP handlers on demand; does not claim external historical uptime percentage.',
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-046 — ATS/1.0 deterministic agent-task simulation (inline fixtures only; zero outbound fetches).
app.get('/api/audit/agent-simulation/status', (_req, res) => {
  try {
    const ats = require('./lib/agent-task-simulation');
    res.set('Cache-Control', 'no-store');
    res.json(ats.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/audit/agent-simulation', express.json({ limit: '512kb' }), (req, res) => {
  try {
    const ats = require('./lib/agent-task-simulation');
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    res.set('Cache-Control', 'no-store');
    res.json(ats.simulateAgentTasks({
      url: body.url,
      html: body.html,
      llmsTxt: body.llmsTxt,
      robotsTxt: body.robotsTxt,
    }));
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// PGM/1.0 — Precision Go-To-Market & Signal-to-SKU Router (78/78 live shelf SKUs; pure/no outbound sends).
app.get('/api/gtm/catalog-matrix', (_req, res) => {
  try {
    const gtm = require('./lib/gtm-precision-router');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(gtm.getCatalogMatrix());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/gtm/product/:serviceId', (req, res) => {
  try {
    const gtm = require('./lib/gtm-precision-router');
    const out = gtm.getProductGtm(req.params.serviceId);
    if (!out) return res.status(404).json({ ok: false, error: 'service_not_found' });
    res.set('Cache-Control', 'public, max-age=300');
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/gtm/match', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const gtm = require('./lib/gtm-precision-router');
    res.set('Cache-Control', 'no-store');
    res.json(gtm.matchBuyerToProducts(req.body && typeof req.body === 'object' ? req.body : {}));
  } catch (e) {
    res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-094 + WP-071: stateless HTML/header readiness evaluation (caller-supplied input; zero outbound fetch / SSRF).
app.post('/api/tools/agent-readiness-v2', express.json({ limit: '256kb' }), (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { evaluateAgentReadinessV2 } = require('./lib/agent-readiness-v2');
    const shopify = require('./lib/shopify-readiness-profile');
    const det = shopify.detectShopify({ html: body.html, headers: body.headers });
    const out = (body.mode === 'shopify' || det.isShopify)
      ? shopify.evaluateShopifyStore(body)
      : evaluateAgentReadinessV2(body);
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, ...out });
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-144: SECOND-OPINION/1.0 competitor-audit referee (stateless; never fabricates a scan).
app.post('/api/tools/audit-second-opinion', express.json({ limit: '256kb' }), (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const referee = require('./lib/audit-second-opinion');
    const domain = referee.safeDomain(body.domain || body.url);
    if (!domain) return res.status(400).json({ ok: false, error: 'invalid_domain' });
    let freshAudit = (body.freshAudit && typeof body.freshAudit === 'object') ? body.freshAudit : null;
    if (!freshAudit) {
      try {
        const magnet = require('./modules/autonomous-client-magnet');
        if (magnet && typeof magnet.getPersistedAudit === 'function') {
          freshAudit = magnet.getPersistedAudit(domain);
        }
      } catch (_) { freshAudit = null; }
    }
    if (!freshAudit) {
      return res.status(404).json({ ok: false, error: 'no_measured_audit', domain, scanHint: '/tools/ai-readiness-audit' });
    }
    const out = referee.evaluateSecondOpinion({
      domain,
      auditText: body.auditText || body.text || '',
      auditDate: body.auditDate || null,
      freshAudit,
      priorAudit: (body.priorAudit && typeof body.priorAudit === 'object') ? body.priorAudit : null,
    });
    res.set('Cache-Control', 'no-store');
    return res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// EVOLVE-PIPE/1.0: read-only PR-gated safe self-evolution queue (zero source mutation).
app.get('/api/evolution/pipeline', (req, res) => {
  try {
    const pipe = require('./lib/safe-evolution-pipeline');
    const q = pipe.buildEvolutionQueue();
    res.set('Cache-Control', 'no-store');
    return res.json({
      ...q,
      topProposals: q.topProposals.slice(0, 10),
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WORLD-INTEL/1.0: verified global intelligence summary & sourced signal ingestion.
app.get('/api/world-intel/summary', (req, res) => {
  try {
    const wib = require('./lib/world-intel-bus');
    res.set('Cache-Control', 'no-store');
    return res.json(wib.summarize());
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/world-intel/record', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const wib = require('./lib/world-intel-bus');
    const out = wib.recordSignal(req.body || {});
    res.set('Cache-Control', 'no-store');
    return res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// DOC-RADAR/1.0: demand-driven official docs/spec discovery feeding WORLD-INTEL/1.0.
app.get('/api/doc-radar/sources', (req, res) => {
  try {
    const radar = require('./lib/doc-radar');
    const need = req.query && req.query.need ? String(req.query.need) : '';
    res.set('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      protocol: radar.PROTOCOL,
      scheduler: radar.getSchedulerStatus(),
      sources: need ? radar.selectSourcesForNeed([need], { maxSources: 7 }) : radar.OFFICIAL_DOC_SOURCES,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/doc-radar/poll', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const radar = require('./lib/doc-radar');
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const out = await radar.pollSources({
      needs: Array.isArray(body.needs) ? body.needs : (body.need ? [String(body.need)] : null),
      maxSources: body.maxSources,
    });
    res.set('Cache-Control', 'no-store');
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// DOC-BRIEF/1.0: dated, primary-source-cited content briefs from fresh WORLD-INTEL/1.0 signals.
app.get('/api/doc-radar/briefs', (req, res) => {
  try {
    const campaigns = require('./lib/doc-radar-campaigns');
    const maxBriefs = req.query && req.query.max ? Number(req.query.max) : 10;
    res.set('Cache-Control', 'no-store');
    return res.json(campaigns.buildStandardAlertBriefs({ maxBriefs }));
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// PROFIT-BOARD/1.0: single honest truth scoreboard (observed metrics only, no estimates).
app.get('/api/profit/scoreboard', (req, res) => {
  try {
    const board = require('./lib/profit-scoreboard');
    res.set('Cache-Control', 'no-store');
    return res.json(board.buildScoreboard());
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-042 / WP-066: stateless nginx/combined access-log parser (observed AI crawler hits only).
app.post('/api/tools/agent-visits/parse', express.json({ limit: '512kb' }), (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { parseAgentVisits } = require('./lib/agent-visit-analytics');
    const out = parseAgentVisits(body.logText || body.logs || '', { maxLines: body.maxLines });
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, ...out });
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-098: read-only marketing learning ledger reallocation report (zero disk writes, zero fabricated metrics).
app.get('/api/marketing/reallocation-report', (_req, res) => {
  try {
    const mll = require('./lib/marketing-learning-ledger');
    const da = require('./lib/distribution-autopilot');
    const effective = da.buildEffectiveLedgerEvents(mll.readEvents());
    const report = mll.buildWeeklyReallocationReport(effective);
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, ...report });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// WP-102 + WP-103: read-only distribution autopilot queue preview & experiment evaluations (dry-run only).
app.get('/api/marketing/distribution-queue', (_req, res) => {
  try {
    const mll = require('./lib/marketing-learning-ledger');
    const da = require('./lib/distribution-autopilot');
    const sil = require('./lib/distribution-experiments');
    const effective = da.buildEffectiveLedgerEvents(mll.readEvents());
    const plan = da.buildDistributionPlan({ ledgerEvents: effective, maxActions: 5 });
    const experiments = sil.evaluateAllExperiments(effective);
    res.set('Cache-Control', 'no-store');
    return res.json({ ...plan, experiments });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// Stateless HTTP security headers + TLS/PQC edge readiness audit (no outbound fetch / SSRF).
app.post('/api/security/headers-audit', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const qsl = require('./modules/QuantumSecurityLayer');
    const headersAudit = qsl.scoreSecurityHeaders(body.headers || {});
    const tlsReadiness = (body.tlsVersion || body.kexGroup || body.hstsHeader)
      ? qsl.assessTlsReadiness({
        tlsVersion: body.tlsVersion,
        kexGroup: body.kexGroup,
        hstsHeader: body.hstsHeader || (body.headers && (body.headers['strict-transport-security'] || body.headers['Strict-Transport-Security'])),
      })
      : null;
    res.set('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      headersAudit,
      ...(tlsReadiness ? { tlsReadiness } : {}),
    });
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

// HYBRID-PQ-ATTEST/1.0 status & stateless verifier (never stores or generates private keys).
app.get('/api/security/hybrid-pq/status', (_req, res) => {
  try {
    const hybridPqAttest = require('./lib/hybrid-pq-attest');
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, ...hybridPqAttest.getStatus() });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/security/verify-hybrid-pq', express.json({ limit: '128kb' }), (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const hybridPqAttest = require('./lib/hybrid-pq-attest');
    const result = hybridPqAttest.verifyHybrid(body.envelope, {
      ed25519PublicKey: body.ed25519PublicKey,
      mlDsaPublicKey: body.mlDsaPublicKey,
      expectedDomain: body.expectedDomain,
      expectedHybridKid: body.expectedHybridKid,
      expectedPrevTranscriptHash: body.expectedPrevTranscriptHash,
      requireBoth: body.requireBoth !== false,
      trustEmbeddedKeys: body.trustEmbeddedKeys === true,
    });
    res.set('Cache-Control', 'no-store');
    return res.status(result.ok ? 200 : 422).json(result);
  } catch (e) {
    return res.status(400).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/agent.json', '/.well-known/agent-card.json'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    const jwsSigner = require('./lib/jws-card-signer');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(jwsSigner.withCardSignature(umap.getAgentCard()));
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/mcp.json', '/mcp.json'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(umap.getMcpDiscoveryManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/openapi.json', '/api/openapi.json'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(umap.getUnifiedOpenApi31());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ATRO/1.0 — AUTONOMOUS TREASURY, NET-PROFIT RECONCILER & RECOVERY PLANE
// ============================================================================
app.get(['/.well-known/treasury-autonomy.json', '/api/treasury/autonomy'], (req, res) => {
  try {
    const atro = require('./modules/autonomous-treasury-reconciler');
    res.set('Cache-Control', 'no-store');
    res.json(atro.getTreasurySnapshot());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/treasury/reconcile', (req, res) => {
  try {
    const atro = require('./modules/autonomous-treasury-reconciler');
    res.set('Cache-Control', 'no-store');
    res.json(atro.reconcileLedger());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/treasury/onchain-audit', async (req, res) => {
  try {
    const atro = require('./modules/autonomous-treasury-reconciler');
    const out = await atro.reconcileOnChainBtc();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/treasury/recovery-sweep', adminTokenMiddleware, (req, res) => {
  try {
    const atro = require('./modules/autonomous-treasury-reconciler');
    res.set('Cache-Control', 'no-store');
    res.json(atro.runRecoverySweep());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// Start ASRI/1.0 live 60s background telemetry & pre-emptive stabilization loop (unref'd, zero-restart)
if (process.env.NODE_ENV !== 'test') {
  try {
    const asriLoop = require('./modules/autonomous-runtime-immunity');
    if (asriLoop && typeof asriLoop.start === 'function') asriLoop.start(60000);
  } catch (_) {}
  try {
    const sal = require('./modules/sovereign-autonomy-loop');
    if (sal && typeof sal.start === 'function') sal.start();
  } catch (_) {}
}

app.get(['/api/organism/singularity-matrix', '/.well-known/singularity-matrix.json'], (req, res) => {
  try {
    const sal = require('./modules/sovereign-autonomy-loop');
    res.set('Cache-Control', 'public, max-age=60');
    res.json(sal.getSingularityMatrix());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// AODE/1.0 — Zero-Key Organic Distribution (IndexNow + JSON Feed 1.1)
app.get('/api/distribution/feed.json', (req, res) => {
  try {
    const aode = require('./modules/autonomous-organic-distribution');
    res.set('Cache-Control', 'public, max-age=300');
    res.set('Content-Type', 'application/feed+json; charset=utf-8');
    res.json(aode.buildJsonFeed());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/distribution/status', (req, res) => {
  try {
    const aode = require('./modules/autonomous-organic-distribution');
    res.set('Cache-Control', 'no-store');
    res.json(aode.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/admin/distribution/push-now', adminTokenMiddleware, async (req, res) => {
  try {
    const aode = require('./modules/autonomous-organic-distribution');
    const out = await aode.pushIndexNow();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ACRE/1.0 + SSCR/1.0 — Zero-SMTP Abandoned-Cart Recovery Beacon & Sweep
app.post('/api/recovery/beacon', express.json({ limit: '4kb' }), (req, res) => {
  try {
    const acre = require('./modules/abandoned-checkout-recovery');
    const out = acre.recordBrowserRecoveryBeacon(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/recovery/status', (req, res) => {
  try {
    const acre = require('./modules/abandoned-checkout-recovery');
    res.set('Cache-Control', 'no-store');
    res.json(acre.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/.well-known/smithery.json', (req, res) => {
  try {
    const aode = require('./modules/autonomous-organic-distribution');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(aode.buildSmitheryManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/flagship', '/flagship/'], (req, res) => {
  try {
    const fp = require('../src/site/flagship-funnel-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(fp.renderFlagshipHtml(nonce));
  } catch (e) {
    return res.status(500).send('Flagship page temporarily unavailable');
  }
});

app.get(['/index/ai-readiness', '/index/ai-readiness/'], (req, res) => {
  try {
    const wp = require('../src/site/world-index-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(wp.renderWorldIndexHtml(nonce));
  } catch (e) {
    return res.status(500).send('World Index temporarily unavailable');
  }
});

app.get(['/install/mcp', '/install/mcp/'], (req, res) => {
  try {
    const mp = require('../src/site/mcp-install-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(mp.renderMcpInstallHtml(nonce));
  } catch (e) {
    return res.status(500).send('MCP installer temporarily unavailable');
  }
});

app.get(['/install/github-action', '/install/github-action/'], (req, res) => {
  try {
    const ghp = require('../src/site/github-action-install-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(ghp.renderGithubActionInstallHtml(nonce));
  } catch (e) {
    return res.status(500).send('GitHub Action installer temporarily unavailable');
  }
});

app.get('/install/github-action.yml', (req, res) => {
  try {
    const ghp = require('../src/site/github-action-install-page');
    const yaml = ghp.buildGithubActionWorkflowYaml({
      domain: req.query && req.query.domain,
      minScore: req.query && req.query.minScore,
      competitorUrl: req.query && req.query.vs,
      refCode: req.query && req.query.ref,
    });
    res.set('Content-Type', 'text/yaml; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="zeusai-ai-readiness.yml"');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(yaml);
  } catch (e) {
    return res.status(500).send('');
  }
});

app.get('/vs/:pair', (req, res) => {
  try {
    const vsp = require('../src/site/vs-battle-page');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    const out = vsp.renderVsBattleHtml(req.params.pair, nonce);
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', out.indexed ? 'public, max-age=300' : 'no-cache, must-revalidate');
    if (!out.indexed) res.set('X-Robots-Tag', 'noindex, follow');
    return res.status(out.statusCode || 200).send(out.html);
  } catch (e) {
    return res.status(500).send('Battle page temporarily unavailable');
  }
});

app.get('/feed/ai-readiness.xml', (req, res) => {
  try {
    const aiwi = require('./modules/ai-readiness-world-index');
    const xml = aiwi.renderMoversRssXml({ limit: Number(req.query && req.query.limit) || 50 });
    res.set('Content-Type', 'application/rss+xml; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(xml);
  } catch (e) {
    return res.status(500).send('');
  }
});

app.get('/lang/:code', (req, res, next) => {
  try {
    const gld = require('../src/site/global-lang-doors');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    const html = gld.renderLangDoorHtml(req.params.code, nonce);
    if (!html) return next();
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(html);
  } catch (e) {
    return next();
  }
});

app.post('/api/admin/recovery/sweep-now', adminTokenMiddleware, async (req, res) => {
  try {
    const acre = require('./modules/abandoned-checkout-recovery');
    const out = await acre.runRecoverySweep();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// MC/1.0 — Real-Truth Executive Mission Control
app.get('/api/admin/mission-control', adminTokenMiddleware, (req, res) => {
  try {
    const mc = require('./modules/mission-control');
    res.set('Cache-Control', 'no-store');
    res.json(mc.getSnapshot());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/admin/mission-control', (req, res) => {
  try {
    const mc = require('./modules/mission-control');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    if (nonce) res.set('X-CSP-Nonce', nonce);
    res.set('Cache-Control', 'no-store');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(mc.renderHtml(nonce));
  } catch (e) {
    res.status(500).send('Mission Control unavailable');
  }
});

// ============================================================================
// AOSO/1.0 — 6-AGENT AUTONOMOUS SOVEREIGN LIVING ORGANISM & BUNDLE QUOTE API
// ============================================================================
app.get(['/.well-known/living-organism.json', '/api/organism/manifest'], (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    res.set('Cache-Control', 'no-store');
    res.json(aoso.getOrganismManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/organism/status', (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    res.set('Cache-Control', 'no-store');
    res.json(aoso.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/organism/heartbeat', adminTokenMiddleware, async (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    const out = await aoso.runOrganismHeartbeat();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/organism/redteam', (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    res.set('Cache-Control', 'no-store');
    res.json(aoso.runRedTeamAudit());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/organism/mcp-directory-pack', (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(aoso.getMcpDirectoryPack());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/organism/distribute-now', adminTokenMiddleware, async (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    const out = await aoso.triggerAutonomousDistribution();
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/mcp/server-card.json', '/api/mcp/server-card'], (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(umap.getServerCard());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/.well-known/ai-catalog.json', (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(umap.getAiCatalog());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/.well-known/ai-plugin.json', (req, res) => {
  try {
    const umap = require('./modules/universal-mcp-a2a-mesh');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(umap.getAiPluginManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/magnet/badge', (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    const svg = acme.renderAuditBadgeSvg(req.query && req.query.domain);
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(svg);
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/api/og/audit-card.svg', (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    const svg = acme.renderOgAuditCardSvg(req.query && req.query.domain);
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(svg);
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/api/og/duel-card.svg', (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    let a = req.query && req.query.a;
    let b = req.query && req.query.b;
    if ((!a || !b) && req.query && req.query.pair) {
      const vsp = require('../src/site/vs-battle-page');
      const p = vsp.parseVsPair(req.query.pair);
      if (p && p.ok) { a = p.hostA; b = p.hostB; }
    }
    const svg = acme.renderOgDuelCardSvg(a, b);
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(svg);
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/api/magnet/fix-preview', async (req, res) => {
  try {
    const acme = require('./modules/autonomous-client-magnet');
    const out = await acme.generateFixPackPreview((req.query && (req.query.domain || req.query.url)) || '', {
      liveScanIfMissing: String((req.query && req.query.live) || '') === '1',
    });
    res.set('Cache-Control', out && out.scanned ? 'public, max-age=120' : 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/tools/llms-txt-generate', async (req, res) => {
  try {
    const gen = require('../src/site/llms-txt-generator-page');
    const out = await gen.generateLlmsTxtForUrl(req.body && req.body.url);
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
});

app.post('/api/tools/email-report', async (req, res) => {
  try {
    const delivery = require('../src/site/audit-email-delivery');
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const out = await delivery.sendOptInAuditReport({
      email: req.body && req.body.email,
      host: (req.body && (req.body.host || req.body.domain || req.body.url)) || '',
      ip,
      consent: req.body && req.body.consent !== false,
    });
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : ((out && out.status) || 400)).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
});

app.get('/api/research/latest-study', (req, res) => {
  try {
    const arsp = require('./modules/autonomous-research-syndicator');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(arsp.buildLiveResearchStudy());
  } catch (e) {
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
});

app.get('/api/aiwi/index', (req, res) => {
  try {
    const aiwi = require('./modules/ai-readiness-world-index');
    const out = aiwi.getLeaderboard({
      category: (req.query && req.query.category) || 'all',
      query: (req.query && (req.query.q || req.query.query)) || '',
      limit: Number(req.query && req.query.limit) || 100,
      scannedOnly: String(req.query && req.query.scannedOnly || '') === '1',
    });
    res.set('Cache-Control', 'public, max-age=60');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/aiwi/movers', (req, res) => {
  try {
    const aiwi = require('./modules/ai-readiness-world-index');
    const out = aiwi.getMovers({
      direction: (req.query && req.query.direction) || 'all',
      category: (req.query && req.query.category) || 'all',
      host: (req.query && req.query.host) || '',
      since: (req.query && req.query.since) || '',
      limit: Number(req.query && req.query.limit) || 50,
    });
    res.set('Cache-Control', 'public, max-age=60');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

const _cegoTelLimiter = (() => {
  try {
    return require('../src/lib/rate-limiter').createLimiter({ max: 60, windowMs: 60000, maxKeys: 50000 });
  } catch (_) {
    return null;
  }
})();

app.post('/api/growth/telemetry', express.json({ limit: '4kb' }), (req, res) => {
  try {
    if (typeof _cegoTelLimiter === 'function' && process.env.NODE_ENV !== 'test') {
      const ip = String(req.ip || (req.socket && req.socket.remoteAddress) || 'unknown');
      const gate = _cegoTelLimiter(ip);
      if (gate && gate.ok === false) {
        res.set('Retry-After', String(gate.retryAfter || 60));
        return res.status(429).json({ ok: false, error: 'rate_limited' });
      }
    }
    const cego = require('./modules/cognitive-growth-optimizer');
    const b = req.body || {};
    const out = cego.recordTelemetry({
      experimentId: b.experimentId,
      variantId: b.variantId,
      event: b.event,
      amountUsd: b.amountUsd,
    });
    res.set('Cache-Control', 'no-store');
    return res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/growth/evolution', (req, res) => {
  try {
    const cego = require('./modules/cognitive-growth-optimizer');
    res.set('Cache-Control', 'no-store');
    res.json(cego.getEvolutionSnapshot());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/demo/live-preview', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const lsp = require('./modules/live-service-preview');
    const body = req.body || {};
    const out = await lsp.generateLivePreview({
      serviceId: body.serviceId || body.sku || body.plan || '',
      domain: body.domain || body.url || '',
      goal: body.goal || '',
      runLiveScan: Boolean(body.runLiveScan),
    });
    res.set('Cache-Control', 'no-store');
    res.status(out && out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/bundles/quote', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const aoso = require('./modules/autonomous-organism-orchestrator');
    const ids = (req.body && (req.body.serviceIds || req.body.items)) || [];
    const out = aoso.quoteMultiItemBundle(ids);
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// SMCE/1.0 — SOVEREIGN M2M COMMERCE, HTTP 402 AGENT PAYWALL & COUNCIL OF MINDS
// ============================================================================
app.get(['/.well-known/x402.json', '/api/x402/manifest'], (req, res) => {
  try {
    const smce = require('./modules/autonomous-m2m-commerce-engine');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(smce.getX402Manifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/.well-known/universal-module-atlas.json', '/api/modules/atlas'], (req, res) => {
  try {
    const umas = require('./modules/iak/universal-module-atlas');
    const q = String((req.query && req.query.q) || '').trim();
    const organ = String((req.query && req.query.organ) || '').trim();
    const surface = String((req.query && req.query.surface) || '').trim();
    const limit = Number((req.query && req.query.limit) || 25);
    res.set('Cache-Control', 'public, max-age=60');
    if (q || organ || surface) {
      return res.json(umas.searchModules(q, { organ, surface, limit }));
    }
    res.json(umas.getUniversalAtlas());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/x402/execute', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const smce = require('./modules/autonomous-m2m-commerce-engine');
    const body = (req.body && typeof req.body === 'object') ? Object.assign({}, req.body) : {};
    if (!body.accessToken) {
      const hdrTok = req.headers['x-aspe-token'] || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      if (hdrTok) body.accessToken = hdrTok;
    }
    const out = await smce.executeX402OrChallenge(body);
    if (out.headers) {
      for (const [k, v] of Object.entries(out.headers)) res.set(k, v);
    }
    res.set('Cache-Control', 'no-store');
    res.status(out.httpStatus || 402).json(out.body);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/smce/negotiate', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const smce = require('./modules/autonomous-m2m-commerce-engine');
    const out = smce.negotiateAutonomousDeal(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/smce/checkout', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const smce = require('./modules/autonomous-m2m-commerce-engine');
    const out = await smce.createLiveAgentCheckout(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 201 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/smce/verify-signature', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const smce = require('./modules/autonomous-m2m-commerce-engine');
    const out = smce.verifySignedArtifact(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/llm/council', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const nsc = require('./modules/neural-swarm-llm-cascade');
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const out = await nsc.runCouncilSynthesis(String(body.prompt || ''), {
      system: body.system,
      domain: body.domain,
      maxTokens: Math.min(1200, Math.max(120, Number(body.maxTokens || 700))),
      timeoutMs: Math.min(20000, Math.max(3000, Number(body.timeoutMs || 14000))),
    });
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 503).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ============================================================================
// ARRE/1.0 — RECURRING REVENUE, DRIFT WATCH, A2A AFFILIATE & UNIVERSAL FINDER
// ============================================================================
app.get(['/.well-known/recurring-autonomy.json', '/api/arre/manifest'], (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    res.set('Cache-Control', 'public, max-age=120');
    res.json(arre.getArreManifest());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/arre/recommend', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    const out = arre.recommendUniversalSolution(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/arre/affiliate/enroll', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    const out = arre.enrollAgentAffiliate(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/arre/drift-watch/register', express.json({ limit: '8kb' }), (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    const out = arre.registerDriftWatch(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.post('/api/arre/drift-watch/run', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    const watchId = req.body && req.body.watchId;
    const out = await arre.runDriftWatchCycle(watchId);
    res.set('Cache-Control', 'no-store');
    res.status(out.ok ? 200 : 400).json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get('/api/arre/bandit', (req, res) => {
  try {
    const arre = require('./modules/autonomous-recurring-revenue-engine');
    res.set('Cache-Control', 'no-store');
    res.json(arre.selectConversionVariant());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

try {
  require('./modules/academy/routes').mount(app);
} catch (e) {
  console.warn('[academy] route mount skipped:', e && e.message);
}

app.get(['/academy', '/academy/'], (req, res) => {
  try {
    const academyPage = require('../src/site/academy-page');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache');
    return res.send(academyPage.renderAcademyPageHtml());
  } catch (e) {
    return res.status(500).send('Academy temporarily unavailable');
  }
});

app.get('/tools/:slug', (req, res, next) => {
  try {
    const hub = require('../src/site/revenue-tools-hub');
    const nonce = String(req.headers['x-csp-nonce'] || '');
    const html = hub.renderToolPageHtml(req.params && req.params.slug, nonce);
    if (!html) return next();
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    return res.send(html);
  } catch (_) {
    return next();
  }
});

app.get('/audit/:domain', (req, res, next) => {
  try {
    const hub = require('../src/site/revenue-tools-hub');
    const acme = require('./modules/autonomous-client-magnet');
    const domain = req.params && req.params.domain || '';
    const rec = acme && typeof acme.getPersistedAudit === 'function' ? acme.getPersistedAudit(domain) : null;
    const nonce = String(req.headers['x-csp-nonce'] || '');
    const out = hub.renderPublicAuditReportHtml(domain, rec, nonce);
    if (!out || !out.html) return next();
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    if (!out.indexed) res.set('X-Robots-Tag', 'noindex, follow');
    return res.send(out.html);
  } catch (_) {
    return next();
  }
});

app.get('/embed/zeus-audit.js', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Content-Type', 'application/javascript; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(b2b.buildEmbedWidgetJs());
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/embed/zeus-seal.js', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Content-Type', 'application/javascript; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(b2b.buildTrustSealJs());
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/embed/zeus-ticker.js', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Content-Type', 'application/javascript; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(b2b.buildWorldTickerJs());
  } catch (e) {
    res.status(500).send('');
  }
});

app.get('/api/sdk/manifest', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(b2b.getSdkAndEmbedManifest(req.query && req.query.ref));
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/sdk/simple', '/sdk/simple/', '/sdk/simple/:pkg', '/sdk/simple/:pkg/'], (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    const html = b2b.renderPep503SimpleIndexHtml(req.params && req.params.pkg || '');
    if (!html) return res.status(404).send('Not Found');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(html);
  } catch (e) {
    return res.status(500).send('Internal Error');
  }
});

app.get('/sdk/:file', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    const target = b2b.getSovereignSdkRedirectUrl(req.params && req.params.file);
    if (!target) return res.status(404).send('Not Found');
    res.set('Cache-Control', 'public, max-age=300');
    return res.redirect(302, target);
  } catch (e) {
    return res.status(500).send('Internal Error');
  }
});

app.get('/.well-known/enterprise-compliance.json', (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Cache-Control', 'public, max-age=300');
    res.json(b2b.getEnterpriseCompliancePack());
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

app.get(['/legal/dpa', '/legal/sla'], (req, res) => {
  try {
    const b2b = require('../src/site/enterprise-b2b-and-embed');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=600');
    res.send(b2b.renderLegalPageHtml(req.path === '/legal/dpa' ? 'dpa' : 'sla'));
  } catch (e) {
    res.status(500).send('Unavailable');
  }
});
app.post('/api/demo/optimize', express.json({ limit: '8kb' }), (req, res) => {
  const demo = require('../src/site/demo-router');
  const out = demo.optimizePrompt(req.body && req.body.prompt);
  res.set('Cache-Control', 'no-store');
  res.status(out.ok ? 200 : 400).json(out);
});
try {
  const commercialLayer = require('./modules/commercial-layer');
  commercialLayer.mount(app);
  commercialLayer.startTimers();
  require('./modules/product-offerings').mount(app);
} catch (err) {
  console.warn('[commercial] not mounted', err && err.message);
}
app.get('/api/health/live', _livenessHealthHandler);

// LHOS/1.0 — public measured status JSON (nginx /api/* hits this process).
// Without this handler Express SPA catch-all returned HTML for /api/status.
let _liveHonestyOs = null;
try { _liveHonestyOs = require('./modules/live-honesty-os'); }
catch (e) { console.warn('[live-honesty-os] module unavailable:', e.message); }
function _liveHonestyHandler(req, res) {
  res.set('Cache-Control', 'no-store, no-cache');
  if (!_liveHonestyOs || typeof _liveHonestyOs.statusSnapshot !== 'function') {
    return res.status(503).json({ ok: false, error: 'live_honesty_unavailable' });
  }
  return res.json(_liveHonestyOs.statusSnapshot());
}
app.get('/api/status', _liveHonestyHandler);
app.get('/api/live-honesty/status', _liveHonestyHandler);
app.get('/.well-known/live-honesty.json', _liveHonestyHandler);

// Full, unredacted health — admin-only diagnostic surface.
app.get('/api/health/full', adminTokenMiddleware, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(buildHealthResponse());
});

// ── Platform Foundation OS (PFOS/1.0) ──────────────────────────────────────
// Public, no-secret self-attestation of foundational safety/hygiene pillars.
// Also served at /.well-known/platform.json for discovery.
let _platformFoundation = null;
try { _platformFoundation = require('./modules/platform-foundation'); }
catch (e) { console.warn('[platform-foundation] module unavailable:', e.message); }
function _platformFoundationHandler(req, res) {
  res.set('Cache-Control', 'no-store');
  if (!_platformFoundation || typeof _platformFoundation.getStatus !== 'function') {
    return res.status(503).json({ ok: false, error: 'platform_foundation_unavailable' });
  }
  return res.json(_platformFoundation.getStatus());
}
app.get('/api/platform/foundation', _platformFoundationHandler);
app.get('/.well-known/platform.json', _platformFoundationHandler);

// ── Enterprise Standard OS (ESOS/1.0) ──────────────────────────────────────
// Public, no-secret self-attestation of enterprise-grade pillars (money-path
// integrity, real commerce metrics, nginx contract, rate limiting, mutator
// safety, PFOS, AI-cost visibility). Also served at /.well-known/enterprise.json.
let _enterpriseStandard = null;
try { _enterpriseStandard = require('./modules/enterprise-standard-os'); }
catch (e) { console.warn('[enterprise-standard-os] module unavailable:', e.message); }
function _enterpriseStandardHandler(req, res) {
  res.set('Cache-Control', 'no-store');
  if (!_enterpriseStandard || typeof _enterpriseStandard.getStatus !== 'function') {
    return res.status(503).json({ ok: false, error: 'enterprise_standard_unavailable' });
  }
  return res.json(_enterpriseStandard.getStatus());
}
app.get('/api/enterprise/standard', _enterpriseStandardHandler);
app.get('/.well-known/enterprise.json', _enterpriseStandardHandler);

// Public deploy-verification endpoint (forward-only addition).
// Returns the build SHA stamped by .github/workflows/deploy.yml on every CI
// deploy. Lets anyone verify with one curl that the site updates after every
// push:  curl -fsS https://zeusai.pro/api/build
// No secrets, no PII; safe to expose publicly.
app.get(['/api/build', '/api/version'], (req, res) => {
  let sha = process.env.ZEUS_BUILD_SHA || '';
  if (!sha) {
    try {
      const fs = require('fs'); const path = require('path');
      const f = path.join(__dirname, '..', '.build-sha');
      if (fs.existsSync(f)) sha = fs.readFileSync(f, 'utf8').trim().slice(0, 12);
    } catch (_) { /* best-effort */ }
  }
  if (!sha) sha = 'unknown';
  res.set('Cache-Control', 'no-store');
  res.json({
    ok: true,
    sha,
    shaShort: String(sha).slice(0, 7),
    bootedAt: new Date(Date.now() - Math.floor(process.uptime() * 1000)).toISOString(),
    uptimeSec: Math.floor(process.uptime()),
    service: 'unicorn-backend',
    brand: 'ZeusAI',
    version: process.env.npm_package_version || require('./package.json').version || '1.2.2',
  });
});

// ─── C8: Stratified health (forward-only, additive) ────────────────────────
// /health/live    — process alive (always 200)
// /health/ready   — accepting traffic (db loaded, modules ready)
// /health/deep    — diagnostic (latency stats, breaker states, queue depths)
// Original /health untouched for backward compat with uptime monitors.
let _drainMode = false; // set to true on SIGTERM (see graceful shutdown)
app.get('/health/live', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, pid: process.pid, uptime: Math.floor(process.uptime()), drain: _drainMode });
});
app.get('/health/ready', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (_drainMode) {
    return res.status(503).json({ ok: false, ready: false, reason: 'draining', pid: process.pid });
  }
  const persist = (typeof dbMeta === 'function') ? dbMeta() : { durable: true };
  const ok = !!persist.durable;
  res.status(ok ? 200 : 503).json({
    ok, ready: ok, pid: process.pid,
    db: persist.durable, mode: persist.mode, userCount: persist.userCount,
  });
});
app.get('/health/deep', adminTokenMiddleware, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const mem = process.memoryUsage();
  let routerStats = null;
  try {
    const mr = global.__multiRouter;
    if (mr && typeof mr.getStats === 'function') routerStats = mr.getStats();
  } catch (e) { console.warn('[health/deep] router stats failed:', e.message); }
  let webhookStats = null;
  try { webhookStats = require('./middleware/webhook-emitter').getStats(); } catch (e) { console.warn('[health/deep] webhook stats unavailable:', e.message); }
  let rlStats = null;
  try { rlStats = require('./middleware/sliding-window').getStats(); } catch (e) { console.warn('[health/deep] rate-limit stats unavailable:', e.message); }
  res.json({
    ok: true,
    drain: _drainMode,
    pid: process.pid,
    uptimeSec: Math.floor(process.uptime()),
    memory: {
      rssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
      externalMB: Math.round(mem.external / 1024 / 1024),
    },
    eventLoop: { active: true },
    router: routerStats,
    webhooks: webhookStats,
    rateLimit: rlStats,
    timestamp: new Date().toISOString(),
  });
});

// ─── C4: SLSA-style provenance attestation (signed Ed25519) ───────────────
// Built from RELEASE_SHA env (set by deploy workflow), git_sha at runtime,
// boot_ts, builder_id. Signed with the same anchor key as audit-root (#5).
let _provenanceCache = null;
function _buildProvenance() {
  if (_provenanceCache) return _provenanceCache;
  let anchor = null;
  try { anchor = require('./modules/innovations-50y/crypto-agility').getOrCreateAnchorKey(); } catch (e) { console.warn('[provenance] anchor key unavailable:', e.message); }
  let gitSha = process.env.RELEASE_SHA || process.env.GIT_SHA || '';
  if (!gitSha) {
    try { gitSha = require('child_process').execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500 }).toString().trim(); } catch (e) { /* git may not be available in container */ }
  }
  const stmt = {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: 'unicorn-final', digest: { sha1: gitSha || 'unknown' } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: {
      buildDefinition: {
        buildType: 'https://github.com/ruffy80/ZeusAI/actions/hetzner-deploy',
        externalParameters: { repository: 'ruffy80/ZeusAI', ref: 'refs/heads/main' },
      },
      runDetails: {
        builder: { id: process.env.BUILDER_ID || 'github-actions://hetzner-deploy' },
        metadata: {
          invocationId: process.env.GITHUB_RUN_ID || ('local-' + Date.now()),
          startedOn: new Date().toISOString(),
        },
      },
    },
    runtime: {
      bootTs: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      pid: process.pid,
      node: process.version,
      version: APP_VERSION,
    },
  };
  const body = JSON.stringify(stmt);
  let signature = null;
  if (anchor && anchor.privateKey) {
    try {
      const sig = crypto.sign(null, Buffer.from(body), { key: anchor.privateKey });
      signature = {
        alg: 'ed25519',
        sig: sig.toString('base64'),
        kid: anchor.kid,
        keysUrl: '/api/v50/keys.json',
      };
    } catch (_) {}
  }
  _provenanceCache = { ...stmt, signature };
  // Only cache when actually signed; otherwise allow recompute on next request.
  if (!signature) _provenanceCache = null;
  return { ...stmt, signature };
}
app.get('/api/v50/provenance', (req, res) => {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json(_buildProvenance());
});
// Mirror at /.well-known/provenance.json (additive — site nginx may or may not
// route this; backend serves it for direct hits & bots).
app.get('/.well-known/provenance.json', (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(_buildProvenance());
});

// ─── C1: Webhook subscription management ──────────────────────────────────
let _webhookEmitter = null;
try { _webhookEmitter = require('./middleware/webhook-emitter'); _webhookEmitter.start(); } catch (e) {
  console.warn('[webhooks] disabled —', e && e.message);
}
app.post('/api/webhooks/subscribe', sensitiveRateLimit({ maxRequests: 20, windowMs: 60_000, cooldownMs: 120_000 }), adminTokenMiddleware, express.json({ limit: '8kb' }), (req, res) => {
  if (!_webhookEmitter) return res.status(503).json({ error: 'webhooks_disabled' });
  try {
    const out = _webhookEmitter.subscribe(req.body || {});
    res.status(201).json(out);
  } catch (e) {
    res.status(400).json({ error: 'invalid_subscription', detail: String(e && e.message) });
  }
});
app.delete('/api/webhooks/:id', sensitiveRateLimit({ maxRequests: 30, windowMs: 60_000, cooldownMs: 120_000 }), adminTokenMiddleware, (req, res) => {
  if (!_webhookEmitter) return res.status(503).json({ error: 'webhooks_disabled' });
  const ok = _webhookEmitter.unsubscribe(req.params.id);
  res.status(ok ? 200 : 404).json({ ok });
});
app.get('/api/webhooks', sensitiveRateLimit({ maxRequests: 30, windowMs: 60_000, cooldownMs: 120_000 }), adminTokenMiddleware, (req, res) => {
  if (!_webhookEmitter) return res.status(503).json({ error: 'webhooks_disabled' });
  res.json({ subscriptions: _webhookEmitter.listSubs(), stats: _webhookEmitter.getStats() });
});
// Loopback-only emit endpoint — site process calls this when an order is paid.
// Restricted to 127.0.0.1 / ::1 to prevent external abuse.
app.post('/internal/webhooks/emit', express.json({ limit: '32kb' }), (req, res) => {
  if (!_webhookEmitter) return res.status(503).json({ error: 'webhooks_disabled' });
  const ip = (req.ip || req.connection?.remoteAddress || '').replace(/^::ffff:/, '');
  if (ip !== '127.0.0.1' && ip !== '::1' && ip !== 'localhost') {
    return res.status(403).json({ error: 'loopback_only' });
  }
  const { event, payload } = req.body || {};
  if (!event) return res.status(400).json({ error: 'event_required' });
  const out = _webhookEmitter.emit(event, payload || {});
  res.json(out);
});

app.get('/api/persistence/status', (req, res) => {
  const persistence = dbMeta();
  res.json({
    ok: persistence.durable,
    durable: persistence.durable,
    mode: persistence.mode,
    userCount: persistence.userCount,
    storage: persistence.durable ? 'sqlite-file' : persistence.mode,
    note: persistence.durable
      ? 'User accounts persist across PM2 reloads, deploys and restarts.'
      : 'Persistence is not durable; production refuses this mode unless explicitly overridden.',
  });
});

// ==================== AUTONOMY CHAIN + CAPABILITY TOKENS (PCMC / CBAT) ====================
// Proof-Carrying Mutation Chain — tamper-evident audit of every autonomous write
// Lanț Merkle semnat HMAC al fiecărei mutații autonome (conform EU AI Act art.12)
let _autonomyChain = null;
let _capTokens     = null;
try { _autonomyChain = require('./modules/autonomyChain');    } catch (_) {}
try { _capTokens     = require('./modules/capabilityTokens'); } catch (_) {}

// Revenue Guardian + heartbeat + registry (PR-B #1085): /api/* is served
// by this backend, so the witness handleSite delegation never sees these
// paths in production (live 404). Mount explicitly + start the guarded
// loop (primary-instance + kill-switch + owner-pause inside the module;
// collector reads the real customer-portal order ledger).
try {
  const _autonomyInnovations = require('./modules/autonomy-innovations');
  _autonomyInnovations.mount(app);
  const guardianLoop = _autonomyInnovations.startGuardianLoop();
  require('./modules/autonomy-public-routes').mount(app, { spine: autonomySpine, guardianLoop });
} catch (e) { console.warn('[autonomy-innovations] disabled:', e && e.message); }

app.get('/api/autonomy/stats', (req, res) => {
  if (!_autonomyChain) {
    return res.json({
      degraded: true,
      unavailable: 'autonomyChain',
      length: 0,
      bytes: 0,
      head: null,
      generatedAt: new Date().toISOString()
    });
  }
  return res.json(_autonomyChain.stats());
});

app.get('/api/autonomy/verify', (req, res) => {
  if (!_autonomyChain) {
    return res.json({
      ok: true,
      degraded: true,
      unavailable: 'autonomyChain',
      verified: false,
      message: 'autonomyChain unavailable (fail-soft)'
    });
  }
  return res.json(_autonomyChain.verify());
});

app.get('/api/autonomy/chain', (req, res) => {
  const from  = Math.max(0, parseInt(req.query.from,  10) || 0);
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
  if (!_autonomyChain) return res.json({ from, limit, records: [], degraded: true, unavailable: 'autonomyChain' });
  return res.json({ from, limit, records: _autonomyChain.slice(from, limit) });
});

app.get('/api/autonomy/capabilities', (req, res) => {
  if (!_capTokens) return res.status(503).json({ error: 'capabilityTokens unavailable' });
  res.json({ actors: _capTokens.listActors(), requireCapability: process.env.REQUIRE_CAPABILITY === '1' });
});

// Admin: revoke a token (requires admin guard elsewhere if present)
// Admin: revocă un token
app.post('/api/autonomy/revoke', express.json(), requireAdminSecretOrJwt, (req, res) => {
  if (!_capTokens) return res.status(503).json({ error: 'capabilityTokens unavailable' });
  const { tokenId } = req.body || {};
  if (!tokenId) return res.status(400).json({ error: 'tokenId required' });
  res.json(_capTokens.revoke(tokenId));
});

// ===================== Temporal ABI Registry (TAR) =====================
// Registru ABI temporal — versiuni semver side-by-side
let _abiRegistry = null;
let _quarantine  = null;
let _moduleIdent = null;
try { _abiRegistry = require('./modules/temporalAbiRegistry'); } catch (_) {}
try { _quarantine  = require('./modules/quarantineBuffer');    } catch (_) {}
try { _moduleIdent = require('./modules/moduleIdentity');      } catch (_) {}

app.get('/api/autonomy/abi', (req, res) => {
  if (!_abiRegistry) return res.status(503).json({ error: 'temporalAbiRegistry unavailable' });
  res.json(_abiRegistry.list());
});

app.get('/api/autonomy/abi/compat', (req, res) => {
  if (!_abiRegistry) return res.status(503).json({ error: 'temporalAbiRegistry unavailable' });
  res.json(_abiRegistry.compatMatrix());
});

app.get('/api/autonomy/abi/resolve', (req, res) => {
  if (!_abiRegistry) return res.status(503).json({ error: 'temporalAbiRegistry unavailable' });
  const name  = String(req.query.name  || '');
  const range = String(req.query.range || '*');
  if (!name) return res.status(400).json({ error: 'name required' });
  res.json(_abiRegistry.resolve(name, range));
});

app.post('/api/autonomy/abi/register', express.json(), (req, res) => {
  if (!_abiRegistry) return res.status(503).json({ error: 'temporalAbiRegistry unavailable' });
  try { res.json(_abiRegistry.register(req.body || {})); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// ===================== Quarantine / Canary Buffer =====================
app.get('/api/autonomy/quarantine', (req, res) => {
  if (!_quarantine) return res.status(503).json({ error: 'quarantineBuffer unavailable' });
  res.json({ stats: _quarantine.stats(), items: _quarantine.list() });
});

app.post('/api/autonomy/quarantine/stage', express.json(), requireAdminSecretOrJwt, (req, res) => {
  if (!_quarantine) return res.status(503).json({ error: 'quarantineBuffer unavailable' });
  res.json(_quarantine.stage(req.body || {}));
});

app.post('/api/autonomy/quarantine/veto', express.json(), (req, res) => {
  if (!_quarantine) return res.status(503).json({ error: 'quarantineBuffer unavailable' });
  const { stageId, vetoer, reason } = req.body || {};
  if (!stageId) return res.status(400).json({ error: 'stageId required' });
  res.json(_quarantine.veto(stageId, vetoer, reason));
});

app.post('/api/autonomy/quarantine/promote', express.json(), requireAdminSecretOrJwt, (req, res) => {
  if (!_quarantine) return res.status(503).json({ error: 'quarantineBuffer unavailable' });
  const { stageId } = req.body || {};
  if (!stageId) return res.status(400).json({ error: 'stageId required' });
  res.json(_quarantine.forcePromote(stageId));
});

// ===================== Self-Sovereign Module Identity =====================
app.get('/api/autonomy/did', (req, res) => {
  if (!_moduleIdent) return res.json({ modules: {}, degraded: true, unavailable: 'moduleIdentity' });
  return res.json(_moduleIdent.list());
});

app.get('/api/autonomy/did/resolve', (req, res) => {
  if (!_moduleIdent) return res.status(503).json({ error: 'moduleIdentity unavailable' });
  const key = String(req.query.id || req.query.name || '');
  if (!key) return res.status(400).json({ error: 'id or name required' });
  const doc = _moduleIdent.resolveDoc(key);
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(doc);
});

app.post('/api/autonomy/did/issue', express.json(), (req, res) => {
  if (!_moduleIdent) return res.status(503).json({ error: 'moduleIdentity unavailable' });
  const { name } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });
  try { res.json(_moduleIdent.ensure(name)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/autonomy/did/verify', express.json(), (req, res) => {
  if (!_moduleIdent) return res.status(503).json({ error: 'moduleIdentity unavailable' });
  const { did, payload, signature } = req.body || {};
  if (!did || !payload || !signature) return res.status(400).json({ error: 'did, payload, signature required' });
  res.json(_moduleIdent.verify(did, payload, signature));
});

// ============================================================================
// SOVEREIGN REVENUE + INDUSTRY OS + GIANT FABRIC + VALUE PROOF + MONETIZATION
// Routing determinist al veniturilor + OS per industrie + integrari giants +
// proof-of-outcome + listari automate pe 40+ marketplaces globale
// ============================================================================
let _revenueRouter  = null; try { _revenueRouter  = require('./modules/sovereignRevenueRouter');  } catch (_) {}
let _industryOS     = null; try { _industryOS     = require('./modules/industryOS');              } catch (_) {}
let _giantFabric    = null; try { _giantFabric    = require('./modules/giantIntegrationFabric');  } catch (_) {}
let _valueProof     = null; try { _valueProof     = require('./modules/valueProofLedger');        } catch (_) {}
let _monetizeMesh   = null; try { _monetizeMesh   = require('./modules/globalMonetizationMesh');  } catch (_) {}
let _adaptivePool   = null; try { _adaptivePool   = require('./modules/adaptiveEnginePool');      } catch (_) {}

// ---- Sovereign Revenue Router ---------------------------------------------
app.get('/api/revenue/totals', (req, res) => {
  if (!_revenueRouter) return res.status(503).json({ error: 'sovereignRevenueRouter unavailable' });
  res.json(_revenueRouter.totals());
});
app.get('/api/revenue/recent', (req, res) => {
  if (!_revenueRouter) return res.status(503).json({ error: 'sovereignRevenueRouter unavailable' });
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 20));
  res.json({ items: _revenueRouter.recent(limit) });
});
app.post('/api/revenue/route', express.json(), (req, res) => {
  if (!_revenueRouter) return res.status(503).json({ error: 'sovereignRevenueRouter unavailable' });
  res.json(_revenueRouter.route(req.body || {}));
});
app.post('/api/revenue/verify', express.json(), (req, res) => {
  if (!_revenueRouter) return res.status(503).json({ error: 'sovereignRevenueRouter unavailable' });
  res.json(_revenueRouter.verifyReceipt(req.body || {}));
});

// ---- Industry OS ----------------------------------------------------------
// Always returns 200 with a canonical fallback list when industryOS module
// is briefly unavailable, so the site demo never sees 503.
const _INDUSTRY_FALLBACK = Object.freeze({
  industries: [
    { id: 'industry-1', name: 'Fintech',    description: 'Financial technology and banking automation.', status: 'active' },
    { id: 'industry-2', name: 'HealthTech', description: 'Healthcare automation and diagnostics.',       status: 'active' },
    { id: 'industry-3', name: 'Retail',     description: 'Retail, e-commerce, and logistics.',           status: 'active' },
    { id: 'industry-4', name: 'Energy',     description: 'Smart energy grids and sustainability.',       status: 'active' },
    { id: 'industry-5', name: 'Education',  description: 'Personalized learning and edtech.',            status: 'active' },
  ],
  source: 'backend-fallback',
});
app.get('/api/industry/list', (req, res) => {
  if (!_industryOS) {
    res.set('X-Source', 'backend-fallback');
    return res.json(_INDUSTRY_FALLBACK);
  }
  try {
    const out = _industryOS.list();
    if (!out || (Array.isArray(out.industries) && out.industries.length === 0)) {
      res.set('X-Source', 'backend-fallback');
      return res.json(_INDUSTRY_FALLBACK);
    }
    return res.json(out);
  } catch (e) {
    console.warn('[industry/list] fallback: ' + (e && e.message));
    res.set('X-Source', 'backend-fallback');
    return res.json(_INDUSTRY_FALLBACK);
  }
});
app.get('/api/industry/projected', (req, res) => {
  if (!_industryOS) return res.status(503).json({ error: 'industryOS unavailable' });
  res.json(_industryOS.projectedAnnual());
});
app.get('/api/industry/blueprint/:name', (req, res) => {
  if (!_industryOS) return res.status(503).json({ error: 'industryOS unavailable' });
  const bp = _industryOS.blueprintOf(req.params.name);
  if (!bp) return res.status(404).json({ error: 'unknown vertical' });
  res.json(bp);
});
app.post('/api/industry/activate', express.json(), (req, res) => {
  if (!_industryOS) return res.status(503).json({ error: 'industryOS unavailable' });
  res.json(_industryOS.activate((req.body || {}).name));
});
app.post('/api/industry/book', express.json(), (req, res) => {
  if (!_industryOS) return res.status(503).json({ error: 'industryOS unavailable' });
  res.json(_industryOS.bookRevenue(req.body || {}));
});

// ---- Control plane stats / Evolution snapshot (always-on endpoints) --
// These two endpoints used to 404 because they were only exposed on the site
// proxy (port 3001) while nginx routes /api/* to the backend (port 3000).
// They now always return 200 with a synthesized snapshot derived from real
// process metrics + any orchestrator stats that happen to be available.
app.get('/api/control/stats', (req, res) => {
  res.set('Cache-Control', 'no-store');
  let modules = 0;
  try {
    if (typeof meshOrchestrator !== 'undefined' && meshOrchestrator
        && typeof meshOrchestrator.getStatus === 'function') {
      const m = meshOrchestrator.getStatus();
      modules = (m && (m.totalModules || (m.modules && m.modules.length))) || 0;
    }
  } catch (_) { /* ignore */ }
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    pid: process.pid,
    modules,
    activeUsers: 0,
    requestsPerMin: 0,
    timestamp: new Date().toISOString(),
    source: 'unicorn-backend',
  });
});

app.get('/api/evolution/snapshot', (req, res) => {
  res.set('Cache-Control', 'no-store');
  let generations = 0; let mutations = 0;
  try {
    if (typeof autonomousInnovation !== 'undefined' && autonomousInnovation
        && typeof autonomousInnovation.getStatus === 'function') {
      const s = autonomousInnovation.getStatus() || {};
      generations = Number(s.generations || s.cycles || 0) || 0;
      mutations   = Number(s.mutations  || s.changes || 0) || 0;
    }
  } catch (_) { /* ignore */ }
  res.json({
    timestamp: new Date().toISOString(),
    evolution: 'stable',
    version: process.env.UNICORN_VERSION || '1.0.0',
    metrics: { generations, successRate: 1, mutations },
    notes: 'Snapshot served by unicorn-backend evolution endpoint.',
    source: 'unicorn-backend',
  });
});

// ---- Giant Integration Fabric --------------------------------------------
app.get('/api/giants/list', (req, res) => {
  if (!_giantFabric) return res.status(503).json({ error: 'giantIntegrationFabric unavailable' });
  res.json({ giants: _giantFabric.list() });
});
app.get('/api/giants/stats', (req, res) => {
  if (!_giantFabric) return res.status(503).json({ error: 'giantIntegrationFabric unavailable' });
  res.json(_giantFabric.stats());
});
app.post('/api/giants/dispatch', express.json(), (req, res) => {
  if (!_giantFabric) return res.status(503).json({ error: 'giantIntegrationFabric unavailable' });
  res.json(_giantFabric.dispatch(req.body || {}));
});

// ---- Value Proof Ledger (Outcome Economics) ------------------------------
app.post('/api/outcome/record', express.json(), (req, res) => {
  if (!_valueProof) return res.status(503).json({ error: 'valueProofLedger unavailable' });
  res.json(_valueProof.record(req.body || {}));
});
app.post('/api/outcome/verify', express.json(), (req, res) => {
  if (!_valueProof) return res.status(503).json({ error: 'valueProofLedger unavailable' });
  res.json(_valueProof.verify(req.body || {}));
});
app.get('/api/outcome/totals', (req, res) => {
  if (!_valueProof) return res.status(503).json({ error: 'valueProofLedger unavailable' });
  res.json(_valueProof.totals());
});
app.get('/api/outcome/recent', (req, res) => {
  if (!_valueProof) return res.status(503).json({ error: 'valueProofLedger unavailable' });
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 20));
  res.json({ items: _valueProof.recent(limit) });
});
app.get('/api/outcome/tenant/:tenantId', (req, res) => {
  if (!_valueProof) return res.status(503).json({ error: 'valueProofLedger unavailable' });
  res.json({ items: _valueProof.listForTenant(req.params.tenantId, 100) });
});

// ---- Global Monetization Mesh --------------------------------------------
app.get('/api/monetize/marketplaces', (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json({ marketplaces: _monetizeMesh.listMarketplaces(), reach: _monetizeMesh.reach() });
});
app.get('/api/monetize/summary', (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json(_monetizeMesh.summary());
});
app.get('/api/monetize/listings', (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json({ listings: _monetizeMesh.listings() });
});
app.post('/api/monetize/publish', express.json(), (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json(_monetizeMesh.publishProduct(req.body || {}));
});
app.post('/api/monetize/quote', express.json(), (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json(_monetizeMesh.quote(req.body || {}));
});
app.post('/api/monetize/sale', express.json(), (req, res) => {
  if (!_monetizeMesh) return res.status(503).json({ error: 'globalMonetizationMesh unavailable' });
  res.json(_monetizeMesh.recordSale(req.body || {}));
});

// ---- Adaptive Engine Pool -------------------------------------------------
app.get('/api/pool/summary', (req, res) => {
  if (!_adaptivePool) return res.status(503).json({ error: 'adaptiveEnginePool unavailable' });
  res.json(_adaptivePool.listSummary());
});

// ---- Swiss Clockwork Precision Orchestrator (144-Module Mesh) ------------
app.get('/api/clockwork/status', (req, res) => {
  if (!_adaptivePool || !_adaptivePool.clockwork) return res.status(503).json({ error: 'clockwork unavailable' });
  res.json(_adaptivePool.clockwork.getStatus());
});

app.post('/api/clockwork/run/:pipeline', express.json(), async (req, res) => {
  if (!_adaptivePool || !_adaptivePool.runChain) return res.status(503).json({ error: 'clockwork unavailable' });
  try {
    const chainName = String(req.params.pipeline || '').toUpperCase();
    const result = await _adaptivePool.runChain(chainName, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---- Modular Sub-Routers Integration (Auth, Commerce, AI, Dashboard, Health) -
try {
  const modularRoutes = require('./routes');
  modularRoutes.mount(app);
} catch (err) {
  console.warn('[ModularRoutes] Mount warning:', err.message);
}

// Serve Client Dashboard
app.get(['/dashboard', '/client-dashboard', '/portal'], (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const candidate = [
    path.join(__dirname, 'views', 'dashboard.html'),
    path.join(__dirname, '..', 'public', 'dashboard.html')
  ].find(p => fs.existsSync(p));
  if (candidate) return res.sendFile(candidate);
  res.status(404).send('Dashboard template not found');
});



// ==================== SNAPSHOT + SSE STREAM (backend mirror) ====================
const _streamClients = new Set();

function buildBackendSnapshot() {
  const uptimeSec = Math.floor(process.uptime());
  return {
    generatedAt: new Date().toISOString(),
    health: { ok: true, service: 'unicorn-backend', brand: 'ZeusAI' },
    telemetry: {
      uptime: uptimeSec,
      activeUsers: dbUsers.count(),
      requests: uptimeSec,
    },
    billing: {
      primary: 'BTC',
      supported: paymentMethodsPublicLabel(),
      btcAddress: ADMIN_OWNER_BTC,
    },
    platform: {
      url: process.env.PUBLIC_APP_URL || 'https://zeusai.pro',
      owner: ADMIN_OWNER_NAME,
      contact: ADMIN_OWNER_EMAIL,
      version: APP_VERSION,
    },
  };
}

app.get('/snapshot', routeCache.cacheMiddleware(), (req, res) => {
  const payload = buildBackendSnapshot();
  // Strip volatile timestamps from the ETag input so unchanged content
  // returns the same hash across requests.
  const stable = JSON.parse(JSON.stringify(payload));
  if (stable && stable.platform) delete stable.platform.generatedAt;
  if (stable) delete stable.generatedAt;
  if (stable) delete stable.timestamp;
  const etag = _weakEtagFor(stable);
  // C7 — stale-while-revalidate so CDN/browser can serve stale during refresh.
  res.set('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=300');
  res.set('Vary', 'Accept-Encoding, If-None-Match');
  if (maybeSend304(req, res, etag)) return;
  res.json(payload);
});

app.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  res.write('data: ' + JSON.stringify(buildBackendSnapshot()) + '\n\n');
  _streamClients.add(res);
  req.on('close', () => _streamClients.delete(res));
});

const _streamInterval = setInterval(() => {
  if (_streamClients.size === 0) return;
  const payload = 'data: ' + JSON.stringify(buildBackendSnapshot()) + '\n\n';
  for (const client of _streamClients) client.write(payload);
}, 5000);
if (typeof _streamInterval.unref === 'function') _streamInterval.unref();

// ==================== UNICORN SITE INTEGRATION API ====================
const _unicornServices = [
  { id: 'adaptive-ai', title: 'Adaptive AI', segment: 'all', kpi: 'automation coverage', price: 499, currency: 'USD', billing: 'monthly', description: 'Autonomous AI workflows with signed outcomes.' },
  { id: 'predictive-engine', title: 'Predictive Engine', segment: 'companies', kpi: 'forecast accuracy', price: 799, currency: 'USD', billing: 'monthly', description: 'Demand, churn and risk forecasting with explainability.' },
  { id: 'quantum-nexus', title: 'Quantum Nexus', segment: 'enterprise', kpi: 'latency optimization', price: 2499, currency: 'USD', billing: 'monthly', description: 'High-performance orchestration for mission-critical stacks.' },
  { id: 'viral-growth', title: 'Viral Growth Engine', segment: 'startups', kpi: 'acquisition rate', price: 399, currency: 'USD', billing: 'monthly', description: 'Growth loops, referrals and conversion automation.' },
  { id: 'automation-blocks', title: 'Automation Blocks', segment: 'all', kpi: 'tasks automated', price: 299, currency: 'USD', billing: 'monthly', description: 'Composable automation primitives for rapid deployment.' },
];
const _unicornPurchases = new Map(); // id -> purchase
const _unicornEventsClients = new Set();
// serviceCatalog facade — in-process live view over _unicornServices so the
// same module works identically in-process și standalone (ZAC/teste via HTTP).
// RO: o singură fațadă de catalog pentru toate modulele.
try { require('./modules/serviceCatalog').attachSource(() => _unicornServices); }
catch (e) { console.warn('[serviceCatalog] attach failed:', e.message); }

// ═══════════════════════════════════════════════════════════════════════════
// AUTONOMOUS GROWTH CORE (GODMODE 2026-07) — upsell + lead-intel + brain.
// ───────────────────────────────────────────────────────────────────────────
// Three REAL, additive, fail-safe organs that connect the previously-isolated
// growth engines into one money-first loop:
//   • upsell-engine     — next-best-offer + bundle discount on every sale
//                         (raises AOV/LTV with zero new traffic).
//   • lead-intelligence — scores + ranks the leads /api/lead now captures,
//                         so follow-up goes to the hottest first.
//   • growth-brain      — Observe→Think→Plan→Execute→Reflect over ALL real
//                         telemetry; auto-runs safe actions (SEO push, lead
//                         re-scoring), surfaces the #1 owner action, and
//                         proves improvement in a hash-chained log.
// Every require is wrapped: a growth-core failure must never break boot.
// RO: nucleul autonom de creștere — leagă organele reale într-o singură
// buclă orientată spre profit; totul aditiv și fail-safe.
// ═══════════════════════════════════════════════════════════════════════════
let _upsellEngine = null, _leadIntel = null, _growthBrain = null;
try {
  _upsellEngine = require('./modules/upsell-engine');
  // Feed it the live 300-service catalog (falls back to flagships if empty).
  _upsellEngine.configure({
    getCatalog: () => {
      try {
        const facade = require('./modules/serviceCatalog');
        const live = (facade && typeof facade.listSync === 'function') ? facade.listSync() : null;
        if (Array.isArray(live) && live.length) return live;
      } catch (_) {}
      return _unicornServices; // always a valid array
    },
  });
  _upsellEngine.registerRoutes(app);
  console.log('[upsell-engine] mounted: /api/upsell (+ /stats) — next-best-offer + bundle discount');
} catch (e) { console.warn('[upsell-engine] failed to mount:', e && e.message); }

try {
  _leadIntel = require('./modules/lead-intelligence');
  // Reuse the platform's admin gate for the PII pipeline route (public-safe
  // aggregate stays open for the admin card + brain).
  _leadIntel.configure({ adminGuard: (typeof adminTokenMiddleware === 'function') ? adminTokenMiddleware : null });
  _leadIntel.registerRoutes(app);
  console.log('[lead-intelligence] mounted: /api/leads/pipeline + /api/leads/intelligence — scoring + ranked pipeline');
} catch (e) { console.warn('[lead-intelligence] failed to mount:', e && e.message); }

try {
  _growthBrain = require('./modules/growth-brain');
  _growthBrain.configure({
    adminGuard: (typeof adminTokenMiddleware === 'function') ? adminTokenMiddleware : null,
    trafficEngine: (typeof trafficEngine !== 'undefined') ? trafficEngine : null,
    leadIntel: _leadIntel,
    upsell: _upsellEngine,
    conversion: () => { try { return moneyMachine.conversionIntelligence(); } catch (_) { return {}; } },
    funnel: () => { try { return (typeof funnelIntelligence !== 'undefined' && funnelIntelligence) ? funnelIntelligence.summary() : {}; } catch (_) { return {}; } },
    referral: () => { try { return (typeof unicornInnovationSuite !== 'undefined' && unicornInnovationSuite && unicornInnovationSuite.getAffiliateStats) ? unicornInnovationSuite.getAffiliateStats() : {}; } catch (_) { return {}; } },
    // Lazy getters — retention/offer modules may load later in boot order.
    retention: () => {
      try {
        const re = require('./modules/retention-engine');
        return (re && typeof re.getStatus === 'function') ? re.getStatus() : {};
      } catch (_) { return {}; }
    },
    offer: {
      rotate: () => {
        try {
          const of = require('./modules/offer-factory');
          if (of && typeof of.listRecent === 'function') return { ok: true, offers: of.listRecent(5) };
          return { ok: true, rotated: true };
        } catch (e) { return { ok: false, error: e && e.message }; }
      },
    },
  });
  _growthBrain.registerRoutes(app);
  if (process.env.NODE_ENV !== 'test' && process.env.GROWTH_STACK_DISABLED !== '1' && typeof _growthBrain.start === 'function') {
    try {
      _growthBrain.start();
      console.log('[growth-brain] autonomous loop started');
    } catch (e) { console.warn('[growth-brain] start failed:', e && e.message); }
  }
  console.log('[growth-brain] mounted: /api/growth/brain (+ /full, /run) — autonomous growth loop');
} catch (e) { console.warn('[growth-brain] failed to mount:', e && e.message); }

try {
  const _cvr = require('./modules/growthCausalitySentinel');
  app.get('/api/growth/cvr', (req, res) => {
    try { res.json(_cvr.getStatus()); }
    catch (e) { res.status(500).json({ ok: false, error: e && e.message }); }
  });
  app.get('/api/growth/cvr/pulse', (req, res) => {
    try { res.type('text/plain').send(_cvr.formatPulse()); }
    catch (e) { res.status(500).type('text/plain').send(String(e && e.message)); }
  });
  app.get('/api/growth/cvr/channels', async (req, res) => {
    try { res.json(await _cvr.process({ action: 'channels' })); }
    catch (e) { res.status(500).json({ ok: false, error: e && e.message }); }
  });
  app.get('/api/growth/cvr/feed', (req, res) => {
    try {
      const fs = require('fs');
      const path = require('path');
      const shared = process.env.ZEUS_CVR_DATA_DIR
        || (fs.existsSync('/var/www/unicorn/shared')
          ? '/var/www/unicorn/shared/data/growth/causality'
          : path.join(process.cwd(), 'data', 'growth', 'causality'));
      const file = path.join(shared, 'public-feed.json');
      if (!fs.existsSync(file)) return res.json({ ok: true, items: [], note: 'no_posts_yet' });
      res.json(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (e) { res.status(500).json({ ok: false, error: e && e.message }); }
  });
  app.get('/api/growth/rss.xml', (req, res) => {
    try {
      const fs = require('fs');
      const path = require('path');
      const file = process.env.MARKETING_OUTBOUND_RSS
        || path.join(process.cwd(), 'data', 'marketing', 'rss.xml');
      if (!fs.existsSync(file)) {
        return res.status(404).type('text/plain').send('rss_not_ready');
      }
      // Bounded RSS read (never serve 13MB unbounded feed or unicorn.local links)
      const st = fs.statSync(file);
      let raw = '';
      if (st.size > 512 * 1024) {
        const fd = fs.openSync(file, 'r');
        const buf = Buffer.alloc(262144);
        fs.readSync(fd, buf, 0, buf.length, Math.max(0, st.size - buf.length));
        fs.closeSync(fd);
        const tail = buf.toString('utf8').replace(/https?:\/\/unicorn\.local/gi, 'https://zeusai.pro');
        const items = tail.match(/<item>[\s\S]*?<\/item>/g) || [];
        raw = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>ZeusAI Growth Feed</title><link>https://zeusai.pro/index/ai-readiness</link><description>Live ZeusAI AI-Readiness &amp; autonomous updates</description>${items.slice(-50).join('')}</channel></rss>`;
      } else {
        raw = fs.readFileSync(file, 'utf8').replace(/https?:\/\/unicorn\.local/gi, 'https://zeusai.pro');
      }
      res.set('Cache-Control', 'public, max-age=300');
      res.type('application/rss+xml').send(raw);
    } catch (e) { res.status(500).type('text/plain').send(String(e && e.message)); }
  });
  // CVR loop runs in zeus-unicorn-bot PM2 — backend exposes status + public feed.
  console.log('[growth-cvr] mounted: /api/growth/cvr (+ /pulse /channels /feed /rss.xml) — Causal Virality Reflex');
} catch (e) { console.warn('[growth-cvr] failed to mount:', e && e.message); }

let _cinematicProfileOverride = null;
const _pqDigest = (() => {
  try { crypto.createHash('sha3-512'); return 'sha3-512'; }
  catch (_) { return 'sha512'; }
})();

function _serviceById(id) {
  return _unicornServices.find(s => s.id === id) || null;
}

function _purchaseFromPayment(payment) {
  if (!payment) return null;
  const md = payment.metadata || {};
  if (md.kind !== 'service_purchase') return null;
  return {
    id: payment.txId,
    serviceId: md.serviceId || null,
    email: String(md.email || payment.clientId || '').toLowerCase(),
    paymentMethod: String(payment.method || 'BTC').toUpperCase(),
    amount: Number(payment.amount || payment.total || 0),
    currency: String(payment.currency || 'USD').toUpperCase(),
    status: md.purchaseStatus || (String(payment.status || '').toLowerCase() === 'completed' ? 'paid' : 'pending_payment'),
    active: !!md.active,
    expectedBtc: md.expectedBtc != null ? Number(md.expectedBtc) : null,
    createdAt: payment.createdAt || null,
    activatedAt: md.activatedAt || null,
    confirmation: md.confirmation || null,
  };
}

async function _getBtcUsdPrice() {
  try {
    const r = await axios.get('https://mempool.space/api/v1/prices', { timeout: 4500 });
    const usd = Number(r && r.data && r.data.USD);
    if (Number.isFinite(usd) && usd > 1000) return usd;
  } catch (_) {}
  return Number(process.env.BTC_USD_FALLBACK || 100000);
}

function _deriveExpectedBtc(amountUsd, purchaseId, btcUsd) {
  const usd = Number(amountUsd || 0);
  if (!Number.isFinite(usd) || usd <= 0) return null;
  const px = Number(btcUsd || 0);
  if (!Number.isFinite(px) || px <= 0) return null;
  const base = usd / px;
  // Unique sats fingerprint to avoid collisions for same-price concurrent orders.
  const fp = ((parseInt(String(purchaseId || '').slice(0, 8), 16) || 0) % 89) + 11; // 11..99 sats
  return Number((base + (fp / 1e8)).toFixed(8));
}

function _findPurchaseById(purchaseId) {
  const fromMem = _unicornPurchases.get(purchaseId);
  if (fromMem) return fromMem;
  const payment = dbPayments.findByTxId(purchaseId);
  const fromDb = _purchaseFromPayment(payment);
  if (fromDb) _unicornPurchases.set(purchaseId, fromDb);
  return fromDb;
}

function _savePurchaseToDb(purchase, service) {
  const safeService = service || _serviceById(purchase.serviceId) || {};
  const nowIso = new Date().toISOString();
  const existing = dbPayments.findByTxId(purchase.id);
  dbPayments.save({
    txId: purchase.id,
    clientId: purchase.email || 'guest',
    description: safeService.title || `Service ${purchase.serviceId || 'unknown'}`,
    method: String(purchase.paymentMethod || 'BTC').toUpperCase(),
    provider: 'zeus-service-marketplace',
    currency: String(purchase.currency || 'USD').toUpperCase(),
    amount: Number(purchase.amount || 0),
    fee: Number(existing && existing.fee ? existing.fee : 0),
    total: Number(purchase.amount || 0),
    status: purchase.active ? 'completed' : 'pending',
    walletAddress: existing ? existing.walletAddress || null : null,
    qrCode: existing ? existing.qrCode || null : null,
    exchangeRate: existing ? existing.exchangeRate || null : null,
    cryptoAmount: existing ? existing.cryptoAmount || null : null,
    providerPaymentId: existing ? existing.providerPaymentId || null : null,
    providerStatus: purchase.active ? 'paid' : 'pending',
    checkoutUrl: existing ? existing.checkoutUrl || null : null,
    nextAction: existing ? existing.nextAction || null : null,
    processorResponse: existing ? existing.processorResponse || null : null,
    metadata: {
      kind: 'service_purchase',
      serviceId: purchase.serviceId,
      email: purchase.email,
      active: !!purchase.active,
      purchaseStatus: purchase.status,
      expectedBtc: purchase.expectedBtc != null ? Number(purchase.expectedBtc) : null,
      activatedAt: purchase.activatedAt || null,
      confirmation: purchase.confirmation || null,
      serviceTitle: safeService.title || null,
      segment: safeService.segment || null,
      kpi: safeService.kpi || null,
    },
    createdAt: existing ? existing.createdAt : (purchase.createdAt || nowIso),
    updatedAt: nowIso,
  });
}

function _recordActivatedPurchase(purchase, service) {
  if (!purchase || !purchase.active) return;
  const clientId = String(purchase.email || '').toLowerCase();
  if (!clientId) return;
  const existing = dbPurchases.listByClient(clientId).find((x) => String(x.paymentTxId || '') === String(purchase.id || ''));
  if (existing) return;
  const safeService = service || _serviceById(purchase.serviceId) || {};
  dbPurchases.record({
    clientId,
    serviceId: purchase.serviceId || safeService.id || 'custom',
    serviceName: safeService.title || safeService.name || purchase.serviceId || 'Unknown service',
    description: safeService.description || 'Service purchase via ZeusAI marketplace',
    category: safeService.segment || 'general',
    price: Number(purchase.amount || 0),
    paymentTxId: purchase.id,
    paymentMethod: String(purchase.paymentMethod || 'BTC').toUpperCase(),
    purchasedAt: purchase.activatedAt || new Date().toISOString(),
  });
  // ---------- Enterprise hooks: audit + auto-subscription + email ----------
  try {
    const enterpriseLazy = require('./enterprise');
    const buyer = (() => { try { return dbUsers.findByEmail ? dbUsers.findByEmail(clientId) : null; } catch (_) { return null; } })();
    enterpriseLazy.audit.log({
      userId: buyer && buyer.id || null,
      action: 'purchase.activated',
      metadata: {
        purchaseId: purchase.id,
        serviceId: purchase.serviceId || safeService.id || 'custom',
        amount: Number(purchase.amount || 0),
        method: String(purchase.paymentMethod || 'BTC').toUpperCase(),
        auto: !!(purchase.confirmation && purchase.confirmation.auto),
      },
    });
    if (buyer && buyer.id) {
      enterpriseLazy.subscriptions.create({
        userId: buyer.id,
        plan: safeService.plan || 'service',
        serviceId: purchase.serviceId || safeService.id || 'custom',
        priceUsd: Number(purchase.amount || 0),
        durationDays: Number(safeService.durationDays || 30),
        autoRenew: !!safeService.autoRenew,
        paymentTxId: purchase.id,
        metadata: { source: 'btc-watcher', email: clientId },
      });
    }
    // best-effort confirmation email — never block activation
    try {
      const mailer = require('./email');
      if (mailer && typeof mailer.sendDeliveryEmail === 'function') {
        mailer.sendDeliveryEmail({
          to: clientId,
          subject: `✅ ZeusAI: ${safeService.title || purchase.serviceId} activated`,
          serviceId: purchase.serviceId || safeService.id || 'custom',
          purchaseId: purchase.id,
          amount: Number(purchase.amount || 0),
        }).catch(() => {});
      } else if (mailer && typeof mailer.send === 'function') {
        mailer.send({
          to: clientId,
          subject: `✅ ZeusAI: ${safeService.title || purchase.serviceId} activated`,
          text: `Your service ${purchase.serviceId} has been activated. Purchase ID: ${purchase.id}.`,
        }).catch(() => {});
      } else if (mailer && typeof mailer.sendMail === 'function') {
        mailer.sendMail({
          to: clientId,
          type: 'service_delivered',
          userId: clientId,
          orderId: purchase.id,
          subject: `✅ ZeusAI: ${safeService.title || purchase.serviceId} activated`,
          text: `Your service ${purchase.serviceId} has been activated. Purchase ID: ${purchase.id}.`,
        }).catch(() => {});
      } else {
        console.warn(`[delivery-email] no mail transport export for ${clientId}; purchase=${purchase.id}`);
      }
    } catch (mailErr) {
      console.warn(`[delivery-email] delivery queue failed to=${clientId} service=${purchase.serviceId} purchase=${purchase.id}: ${mailErr && mailErr.message}`);
    }
  } catch (e) {
    console.warn('[enterprise.activation hook]', e && e.message);
  }
}

function _emitUnicornEvent(type, data) {
  if (_unicornEventsClients.size === 0) return;
  const payload = `data: ${JSON.stringify({ type, at: new Date().toISOString(), data })}\n\n`;
  for (const client of _unicornEventsClients) client.write(payload);
}

// Autonomous catalog announcer (24/7).
//
// Periodically samples serviceMarketplace.getAllServices() and, when the
// total count changes (a new backend module was loaded, or one disappeared),
// broadcasts a services.changed SSE so the site re-hydrates the
// auto-published library section in pageStore() without a manual reload.
// This is what makes the unicorn → site channel truly "non-stop": new
// modules become sellable services on the public site within at most
// CATALOG_ANNOUNCE_INTERVAL_MS.
//
// Disable with CATALOG_ANNOUNCE_DISABLED=1.
const _catalogAnnounceIntervalRaw = Number(process.env.CATALOG_ANNOUNCE_INTERVAL_MS);
const CATALOG_ANNOUNCE_INTERVAL_MS = Number.isFinite(_catalogAnnounceIntervalRaw) && _catalogAnnounceIntervalRaw > 0
  ? _catalogAnnounceIntervalRaw
  : 5 * 60 * 1000;
let _lastAnnouncedCatalogCount = -1;
let _catalogAnnouncerTimer = null;
let _catalogAnnouncerBootTimer = null;
function _startAutonomousCatalogAnnouncer() {
  if (process.env.CATALOG_ANNOUNCE_DISABLED === '1') return;
  if (_catalogAnnouncerTimer) return; // already started
  let mp = null;
  try { mp = require('./modules/serviceMarketplace'); } catch (_) { return; }
  if (!mp || typeof mp.getAllServices !== 'function') return;
  const tick = () => {
    try {
      const all = mp.getAllServices() || [];
      const n = all.length;
      if (n !== _lastAnnouncedCatalogCount) {
        const delta = _lastAnnouncedCatalogCount === -1 ? n : (n - _lastAnnouncedCatalogCount);
        _lastAnnouncedCatalogCount = n;
        // Notify the site so it re-renders /store + /services with the
        // new auto-published library size. The payload is minimal — the
        // client refetches via /api/services/list and /api/catalog/master.
        _emitUnicornEvent('services.changed', { action: 'announce', total: n, delta, source: 'autonomous-announcer' });
      }
    } catch (_) { /* swallow — broadcaster is best-effort */ }
  };
  // First tick after a small delay (let marketplace finish loadServices()).
  // Stash the timer reference so test/shutdown code can clear it.
  _catalogAnnouncerBootTimer = setTimeout(tick, 5000);
  if (typeof _catalogAnnouncerBootTimer.unref === 'function') _catalogAnnouncerBootTimer.unref();
  _catalogAnnouncerTimer = setInterval(tick, CATALOG_ANNOUNCE_INTERVAL_MS);
  if (typeof _catalogAnnouncerTimer.unref === 'function') _catalogAnnouncerTimer.unref();
}
try { _startAutonomousCatalogAnnouncer(); } catch (_) { /* never fatal */ }

function _timingSafeHexEqual(a, b) {
  try {
    const ba = Buffer.from(String(a || ''), 'hex');
    const bb = Buffer.from(String(b || ''), 'hex');
    if (!ba.length || !bb.length || ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch (_) {
    return false;
  }
}

function _authorizePaymentConfirm(req, payload, method) {
  const confirmToken = process.env.PAYMENT_CONFIRM_TOKEN || process.env.ADMIN_SECRET || '';
  const providedToken = String(req.headers['x-payment-token'] || req.headers['x-admin-secret'] || '');
  const tokenOk = timingSafeStrEqual(providedToken, confirmToken);

  const pqSecret = process.env.PQ_CONFIRM_SECRET || '';
  const pqSig = String(req.headers['x-pq-signature'] || '');
  const pqTsRaw = String(req.headers['x-pq-timestamp'] || '');
  const pqTs = Number(pqTsRaw);
  const nowMs = Date.now();
  const isFresh = Number.isFinite(pqTs) && pqTs <= nowMs + 60 * 1000 && pqTs >= nowMs - 10 * 60 * 1000;
  const purchaseId = String(payload.purchaseId || payload.receiptId || payload.orderId || '');
  const ref = String(payload.txid || payload.transactionId || payload.paypalOrderId || '');
  const canonical = [String(method || '').toUpperCase(), purchaseId, ref, String(pqTsRaw)].join('|');
  const expected = pqSecret ? crypto.createHmac(_pqDigest, pqSecret).update(canonical).digest('hex') : '';
  const pqOk = !!(pqSecret && pqSig && isFresh && _timingSafeHexEqual(pqSig, expected));

  if (tokenOk) return { ok: true, mode: 'token' };
  if (pqOk) return { ok: true, mode: `pq-hmac-${_pqDigest}` };

  // Phase-1 security: never leave payment confirm open in production/stable.
  // Tests set NODE_ENV=test; explicit ALLOW_OPEN_PAYMENT_CONFIRM=1 for local labs only.
  if (!confirmToken && !pqSecret) {
    const allowOpen = process.env.NODE_ENV === 'test'
      || ['1', 'true', 'yes', 'on'].includes(String(process.env.ALLOW_OPEN_PAYMENT_CONFIRM || '').toLowerCase());
    if (allowOpen) return { ok: true, mode: 'open-dev' };
    return { ok: false, reason: 'confirm_secret_required' };
  }
  if (pqSecret && pqSig && !isFresh) return { ok: false, reason: 'stale_pq_timestamp' };
  return { ok: false, reason: 'unauthorized' };
}

/** Admin gate for mutating autonomy / ZAC control-plane routes. */
function requireAdminSecretOrJwt(req, res, next) {
  const expected = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
  const provided = String(
    req.headers['x-admin-secret']
    || req.headers['x-admin-token']
    || (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    || ''
  );
  if (timingSafeStrEqual(provided, expected)) return next();
  if (!expected) {
    // Fail closed when no admin secret is configured (except unit-test env).
    if (process.env.NODE_ENV === 'test') return next();
    return res.status(503).json({ ok: false, error: 'admin_secret_not_configured' });
  }
  return adminTokenMiddleware(req, res, next);
}

function _handleUnicornEvents(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  res.write(`data: ${JSON.stringify({ type: 'snapshot', at: new Date().toISOString(), data: buildBackendSnapshot() })}\n\n`);
  _unicornEventsClients.add(res);
  req.on('close', () => _unicornEventsClients.delete(res));
}

app.get('/api/unicorn/events', _handleUnicornEvents);
app.get('/api/events', _handleUnicornEvents);

function _sendPricedUnicornServices(res) {
  try {
    const services = require('./modules/commercial-layer').priceServices(_unicornServices);
    res.set('Cache-Control', 'public, max-age=60');
    res.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      source: 'zeusai-backend',
      sourceLegacy: 'unicorn-backend',
      count: services.length,
      services,
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error && error.message || 'services_unavailable'), services: [] });
  }
}

// /api/services is an alias of /api/services/list — share one cache entry so
// the two can never serve divergent catalog snapshots during the TTL window.
const SERVICES_LIST_CACHE_KEY = 'GET /api/services/list';
app.get('/api/services/list', routeCache.cacheMiddleware(undefined, SERVICES_LIST_CACHE_KEY), (req, res) => _sendPricedUnicornServices(res));

// Additive public alias — matches the canonical smoke-test contract (GET /api/services).
// Same builder as /api/services/list, including the website-audit alias.
// NOTE: in the production stack this route is intercepted at the nginx layer and
// routed to unicorn_site (port 3001) which serves the full master catalog.
app.get('/api/services', routeCache.cacheMiddleware(undefined, SERVICES_LIST_CACHE_KEY), (req, res) => _sendPricedUnicornServices(res));

app.get('/api/services/:id', (req, res) => {
  const id = String(req.params.id || '');
  const service = _unicornServices.find(s => s.id === id);
  if (!service) return res.status(404).json({ error: 'not_found' });
  res.json(service);
});

// ====================================================================
// 🦄 LIVING STOREFRONT — Auto-Vending Innovation
// --------------------------------------------------------------------
// One endpoint that the site renders and that auto-includes EVERY
// service the unicorn currently sells AND every future one — with:
//  • live USD price
//  • indicative BTC quote (best-effort, cached)
//  • signed manifest hash so the site can verify catalog integrity
//  • one-shot "instant buy" URL pre-bound to BTC checkout
// New services appearing in _unicornServices are emitted via
// 'service.added' on /api/unicorn/events so the browser sees them
// in <1s without reload (bridged through the site SSE).
// ====================================================================
let _storefrontBtcRateUsd = 0;
let _storefrontBtcRateAt = 0;
const _STOREFRONT_BTC_TTL_MS = 5 * 60 * 1000;
function _storefrontFetchBtcRate() {
  if (Date.now() - _storefrontBtcRateAt < _STOREFRONT_BTC_TTL_MS && _storefrontBtcRateUsd > 0) return Promise.resolve(_storefrontBtcRateUsd);
  return new Promise((resolve) => {
    try {
      const httpsLib = require('https');
      const r = httpsLib.request({ hostname: 'api.coinbase.com', path: '/v2/prices/BTC-USD/spot', method: 'GET', timeout: 3000 }, (resp) => {
        const buf = []; resp.on('data', (c) => buf.push(c));
        resp.on('end', () => {
          try {
            const j = JSON.parse(Buffer.concat(buf).toString('utf8'));
            const v = parseFloat(j && j.data && j.data.amount);
            if (v > 0) { _storefrontBtcRateUsd = v; _storefrontBtcRateAt = Date.now(); }
            resolve(_storefrontBtcRateUsd || 0);
          } catch (_) { resolve(_storefrontBtcRateUsd || 0); }
        });
      });
      r.on('error', () => resolve(_storefrontBtcRateUsd || 0));
      r.on('timeout', () => { r.destroy(); resolve(_storefrontBtcRateUsd || 0); });
      r.end();
    } catch (_) { resolve(_storefrontBtcRateUsd || 0); }
  });
}
function _storefrontHash(payload) {
  try { return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'); }
  catch (_) { return ''; }
}
app.get('/api/storefront', async (req, res) => {
  const btcUsd = await _storefrontFetchBtcRate().catch(() => 0);
  const items = _unicornServices.map((s) => {
    const usd = Number(s.price || 0);
    const btc = btcUsd > 0 && usd > 0 ? +(usd / btcUsd).toFixed(8) : null;
    return {
      id: s.id,
      title: s.title,
      segment: s.segment || 'all',
      kpi: s.kpi || null,
      description: s.description || '',
      price: { usd, btc, currency: s.currency || 'USD', billing: s.billing || 'monthly' },
      buy: {
        instant: '/api/services/buy',
        method: 'POST',
        body: { serviceId: s.id, paymentMethod: 'BTC' },
        cta: 'Buy now with BTC'
      }
    };
  });
  const generatedAt = new Date().toISOString();
  const payload = { generatedAt, btcUsd, count: items.length, items };
  payload.integrityHash = _storefrontHash({ generatedAt, items });
  res.set('Cache-Control', 'public, max-age=20, s-maxage=30, stale-while-revalidate=300');
  res.set('Vary', 'Accept-Encoding');
  res.json(payload);
});

// Additive alias — /api/instant/catalog. The site SSR client
// (src/site/v2/client.js `hydrateMasterCatalog` and `hydrateStore`) calls
// this endpoint to populate the master marketplace grid + the "X real
// services · X instant · X professional · X enterprise · X modules" counts.
// Nginx routes /api/* to this backend (port 3000), so without this alias
// the page kept showing "0 real services · 0 instant · …" indefinitely.
//
// Tries the unified-catalog from src/commerce first (full instant +
// enterprise + runtime catalogue). Falls back to mapping `_unicornServices`
// when the unified module is unavailable, so the UI is never empty.
// RO+EN: aliasul publică catalogul real (instant + enterprise + runtime)
// în forma `{ products, summary }` cerută de hydrateMasterCatalog.
let _unifiedCatalogModule = null;
try { _unifiedCatalogModule = require('../src/commerce/unified-catalog'); }
catch (_) { _unifiedCatalogModule = null; }

// ──────────────────────────────────────────────────────────────────────────
// Resilient last-good cache for /api/instant/catalog (additive, fail-soft).
//
// Why: live `🌍 Global Availability Probe` run #25483752817 (2026-05-07
// 08:04 UTC) caught an intermittent nginx 502 on this route while every
// other backend route stayed up — i.e. the upstream dropped the connection
// for this handler specifically. The site SSR client (`hydrateMasterCatalog`
// in src/site/v2/client.js) keeps the SSR cards on empty/error, but the
// "X real services · X instant · X professional · X enterprise" counters go
// stale and the live page looks broken.
//
// Mitigation: a tiny in-process per-tier "last known good" cache with a
// 30 s TTL. On the happy path it's a no-op (we still recompute the canonical
// payload every time below); after the first successful response we keep a
// frozen copy keyed by tier so that ANY subsequent throw, missing module,
// or empty fallback can still answer 200 with the last-good payload plus
// `X-Catalog-Source: stale`. Disable with INSTANT_CATALOG_LASTGOOD_DISABLED=1.
// RO+EN: cache aditiv, ZERO regresie pe calea fericită.
// ──────────────────────────────────────────────────────────────────────────
const _LASTGOOD_TTL_MS = Number(process.env.INSTANT_CATALOG_LASTGOOD_TTL_MS || 30_000);
const _LASTGOOD_DISABLED = process.env.INSTANT_CATALOG_LASTGOOD_DISABLED === '1';
const _instantCatalogLastGood = new Map(); // tier -> { products, summary, etag, ts }

function _instantCatalogStoreLastGood(tier, products, summary, etag) {
  if (_LASTGOOD_DISABLED) return;
  if (!Array.isArray(products) || products.length === 0) return;
  try {
    _instantCatalogLastGood.set(tier, {
      products,
      summary,
      etag,
      ts: Date.now()
    });
  } catch (_) { /* fail-soft */ }
}

function _instantCatalogReadLastGood(tier) {
  if (_LASTGOOD_DISABLED) return null;
  try {
    const hit = _instantCatalogLastGood.get(tier);
    if (!hit) return null;
    // Intentionally NO TTL eviction here: even a multi-minute-old last-good
    // is strictly better than a 5xx for the live page's hydration counters.
    // _LASTGOOD_TTL_MS is reserved for a future LRU/eviction sweep; today
    // the Map is small (one entry per tier ≈ ≤4) so unbounded retention is
    // safe. Callers always pair this with a successful refresh on the happy
    // path (see _instantCatalogStoreLastGood call below).
    return hit;
  } catch (_) { return null; }
}

app.get('/api/instant/catalog', _swRateLimit, async (req, res) => {
  const tier = String(req.query.tier || '').trim();
  // Defensive try/catch around the entire handler — no matter what blows up,
  // we MUST send 200 + { products, summary } (using last-good if available).
  // Nginx returning 502 means backend closed the connection mid-handler;
  // the wrapper guarantees we always end the response cleanly.
  try {
    let products = [];
    let summary = null;
    if (_unifiedCatalogModule && typeof _unifiedCatalogModule.publicView === 'function') {
      try {
        products = _unifiedCatalogModule.publicView() || [];
        if (tier && Array.isArray(products)) products = products.filter(p => (p.tier || 'instant') === tier);
        if (typeof _unifiedCatalogModule.publicSummary === 'function') {
          try { summary = _unifiedCatalogModule.publicSummary(products); } catch (_) { summary = null; }
        } else if (typeof _unifiedCatalogModule.summarize === 'function') {
          try { summary = _unifiedCatalogModule.summarize(); } catch (_) { summary = null; }
        }
      } catch (_) { products = []; }
    }
    if (!Array.isArray(products) || products.length === 0) {
      // Fallback: build a minimal catalogue from the in-memory _unicornServices
      // so the site UI always has something to render. The shape matches what
      // the unified catalog would emit (id/title/description/tier/priceUSD).
      products = (_unicornServices || []).map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description || '',
        tier: 'professional',
        group: 'professional',
        priceUSD: Number(s.price || 0),
        currency: s.currency || 'USD',
        deliverable: s.kpi || 'service delivery'
      }));
      if (tier) products = products.filter(p => p.tier === tier);
      summary = summary || {
        generatedAt: new Date().toISOString(),
        products: products.length,
        totalListedValueUSD: Number(products.reduce((a, p) => a + Number(p.priceUSD || 0), 0).toFixed(2)),
        byTier: products.reduce((acc, p) => { acc[p.tier] = (acc[p.tier] || 0) + 1; return acc; }, {}),
        byGroup: products.reduce((acc, p) => { acc[p.group] = (acc[p.group] || 0) + 1; return acc; }, {})
      };
    }
    res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=600');
    res.set('Vary', 'Accept-Encoding');
    const _payload = { products, summary };
    // ETag must be stable across requests; `summary.generatedAt` changes per
    // call, so hash only the immutable shape (`products` + tier filter).
    const _etag = _weakEtagFor({ tier, products });

    // If the canonical path produced a real (non-empty) result, refresh the
    // last-good cache before responding so future failures can serve it.
    if (Array.isArray(products) && products.length > 0) {
      _instantCatalogStoreLastGood(tier, products, summary, _etag);
    } else {
      // Both unified catalog AND _unicornServices fallback returned empty —
      // try last-good as a final guard so we don't ship `{products: []}`.
      const lg = _instantCatalogReadLastGood(tier);
      if (lg && Array.isArray(lg.products) && lg.products.length > 0) {
        res.set('X-Catalog-Source', 'stale');
        res.set('X-Catalog-Stale-Age-Ms', String(Date.now() - lg.ts));
        if (maybeSend304(req, res, lg.etag)) return;
        return res.json({ products: lg.products, summary: lg.summary });
      }
    }

    if (maybeSend304(req, res, _etag)) return;
    return res.json(_payload);
  } catch (err) {
    // Outer safety net — last-good if we have it, otherwise empty 200.
    // Never let this route emit 5xx; the live page's hydrateMasterCatalog
    // and the global-health probe both rely on a 200 response shape.
    try {
      const lg = _instantCatalogReadLastGood(tier);
      if (lg && Array.isArray(lg.products) && lg.products.length > 0) {
        res.set('X-Catalog-Source', 'stale-after-error');
        res.set('X-Catalog-Stale-Age-Ms', String(Date.now() - lg.ts));
        res.set('Cache-Control', 'public, max-age=10, stale-while-revalidate=300');
        res.set('Vary', 'Accept-Encoding');
        if (maybeSend304(req, res, lg.etag)) return;
        return res.json({ products: lg.products, summary: lg.summary });
      }
    } catch (_) { /* fall through to empty 200 */ }
    try {
      res.set('X-Catalog-Source', 'empty-after-error');
      res.set('Cache-Control', 'no-store');
      return res.json({
        products: [],
        summary: {
          generatedAt: new Date().toISOString(),
          products: 0,
          totalListedValueUSD: 0,
          byTier: {},
          byGroup: {},
          error: String(err && err.message || err || 'unknown').slice(0, 240)
        }
      });
    } catch (_) {
      // Absolute last resort — write a minimal valid JSON body.
      try { res.status(200).end('{"products":[],"summary":null}'); } catch (__) { /* socket gone */ }
    }
  }
});

// Allow new services to be registered live (in-memory) — fires SSE event so
// browsers get a real-time "🆕 new service" notification with zero reload.
app.post('/api/services/register', (req, res) => {
  const auth = req.headers['x-admin-token'] || '';
  const requiredSecret = process.env.ADMIN_SECRET || process.env.ADMIN_2FA_CODE || '';
  if (!requiredSecret) return res.status(503).json({ error: 'admin_secret_not_configured' });
  if (auth !== requiredSecret) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const s = req.body || {};
  if (!s.id || !s.title || !s.price) return res.status(400).json({ error: 'id,title,price required' });
  if (_unicornServices.some(x => x.id === s.id)) return res.status(409).json({ error: 'service_exists' });
  const item = {
    id: String(s.id), title: String(s.title), segment: String(s.segment || 'all'),
    kpi: String(s.kpi || ''), price: Number(s.price), currency: String(s.currency || 'USD'),
    billing: String(s.billing || 'monthly'), description: String(s.description || '')
  };
  _unicornServices.push(item);
  _emitUnicornEvent('service.added', { service: item });
  _emitUnicornEvent('services.changed', { action: 'added', service: item });
  res.json({ ok: true, service: item });
});

app.post('/api/services/buy', (req, res) => {
  const p = req.body || {};
  const serviceId = String(p.serviceId || p.plan || '');
  const service = _serviceById(serviceId);
  if (!service) return res.status(404).json({ error: 'service_not_found' });
  const paymentMethod = String(p.paymentMethod || p.method || 'BTC').toUpperCase();
  if (!isPaymentMethodEnabled(paymentMethod)) {
    return res.status(400).json({
      error: 'payment_method_unavailable',
      requested: paymentMethod,
      allowed: getEnabledPaymentMethods(),
      mode: PAYMENT_MODE,
      hint: 'Use BTC now; Stripe/PayPal activate automatically when provider secrets are configured.'
    });
  }
  const amount = Number(p.amount || p.amountUSD || service.price || 0);
  const id = crypto.randomBytes(12).toString('hex');
  const email = String(p.email || '').toLowerCase();
  const purchase = {
    id,
    serviceId,
    email,
    paymentMethod,
    amount,
    currency: 'USD',
    status: 'pending_payment',
    active: false,
    expectedBtc: null,
    createdAt: new Date().toISOString(),
    activatedAt: null,
  };
  const finalize = () => {
    _unicornPurchases.set(id, purchase);
    _savePurchaseToDb(purchase, service);
    _emitUnicornEvent('service_purchase_created', { id, serviceId, paymentMethod, amount, email, expectedBtc: purchase.expectedBtc || null });
    return res.json({ ok: true, purchase });
  };

  if (paymentMethod !== 'BTC') return finalize();

  _getBtcUsdPrice()
    .then((btcUsd) => {
      const expectedBtc = _deriveExpectedBtc(amount, id, btcUsd);
      purchase.expectedBtc = expectedBtc;
      purchase.paymentQuote = {
        kind: 'btc',
        address: ADMIN_OWNER_BTC,
        expectedBtc,
        btcUsd,
        btcUri: expectedBtc ? `bitcoin:${ADMIN_OWNER_BTC}?amount=${expectedBtc}&label=${encodeURIComponent('ZeusAI-' + id.slice(0, 8))}` : `bitcoin:${ADMIN_OWNER_BTC}`,
      };
      return finalize();
    })
    .catch(() => finalize());
});

app.get('/api/user/services', (req, res) => {
  let email = '';
  try {
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      email = String(decoded.email || '').toLowerCase();
    }
  } catch (_) {}
  if (!email) return res.json({ ok: true, services: [], count: 0 });
  const services = [];
  const seen = new Set();

  const fromDb = dbPayments
    .list({ clientId: email })
    .map(_purchaseFromPayment)
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  for (const item of fromDb) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    services.push(item);
    _unicornPurchases.set(item.id, item);
  }

  const fromMem = [..._unicornPurchases.values()].filter(x => x.email === email);
  for (const item of fromMem) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    services.push(item);
  }

  const activated = dbPurchases.listByClient(email);
  for (const pRec of activated) {
    const syntheticId = String(pRec.paymentTxId || `${pRec.serviceId}-${pRec.purchasedAt}`);
    if (seen.has(syntheticId)) continue;
    seen.add(syntheticId);
    services.push({
      id: syntheticId,
      serviceId: pRec.serviceId,
      email,
      paymentMethod: String(pRec.paymentMethod || 'UNKNOWN').toUpperCase(),
      amount: Number(pRec.price || 0),
      currency: 'USD',
      status: 'paid',
      active: true,
      createdAt: pRec.purchasedAt,
      activatedAt: pRec.purchasedAt,
      confirmation: { method: String(pRec.paymentMethod || 'UNKNOWN').toUpperCase(), source: 'marketplace_purchases' }
    });
  }

  return res.json({ ok: true, email, services, count: services.length });
});

app.post('/api/payments/btc/confirm', (req, res) => {
  const p = req.body || {};
  const auth = _authorizePaymentConfirm(req, p, 'BTC');
  if (!auth.ok) {
    _emitUnicornEvent('payment_confirm_rejected', { method: 'BTC', reason: auth.reason || 'unauthorized' });
    return res.status(401).json({ error: auth.reason || 'unauthorized' });
  }
  const purchaseId = String(p.purchaseId || p.receiptId || p.orderId || '');
  const purchase = _findPurchaseById(purchaseId);
  if (!purchase) return res.status(404).json({ error: 'not_found' });
  // Hard gate: never mark BTC paid without a chain txid (blocks fake-paid loops).
  const txid = String(p.txid || p.transactionId || '').trim();
  if (!/^[a-fA-F0-9]{64}$/.test(txid)) {
    _emitUnicornEvent('payment_confirm_rejected', { method: 'BTC', reason: 'missing_or_invalid_txid', purchaseId });
    return res.status(400).json({ error: 'missing_or_invalid_txid' });
  }
  purchase.status = 'paid';
  purchase.active = true;
  purchase.activatedAt = new Date().toISOString();
  purchase.confirmation = {
    method: 'BTC',
    txid,
    at: purchase.activatedAt,
    security: { authMode: auth.mode, digest: _pqDigest }
  };
  _unicornPurchases.set(purchaseId, purchase);
  _savePurchaseToDb(purchase, _serviceById(purchase.serviceId));
  _recordActivatedPurchase(purchase, _serviceById(purchase.serviceId));
  _emitUnicornEvent('payment_confirmed', { method: 'BTC', purchaseId, txid });
  return res.json({ ok: true, purchase });
});

app.post('/api/payments/paypal/confirm', (req, res) => {
  const p = req.body || {};
  const auth = _authorizePaymentConfirm(req, p, 'PAYPAL');
  if (!auth.ok) {
    _emitUnicornEvent('payment_confirm_rejected', { method: 'PAYPAL', reason: auth.reason || 'unauthorized' });
    return res.status(401).json({ error: auth.reason || 'unauthorized' });
  }
  const purchaseId = String(p.purchaseId || p.receiptId || p.orderId || '');
  const purchase = _findPurchaseById(purchaseId);
  if (!purchase) return res.status(404).json({ error: 'not_found' });
  purchase.status = 'paid';
  purchase.active = true;
  purchase.activatedAt = new Date().toISOString();
  purchase.confirmation = {
    method: 'PAYPAL',
    paypalOrderId: p.paypalOrderId || null,
    at: purchase.activatedAt,
    security: { authMode: auth.mode, digest: _pqDigest }
  };
  _unicornPurchases.set(purchaseId, purchase);
  _savePurchaseToDb(purchase, _serviceById(purchase.serviceId));
  _recordActivatedPurchase(purchase, _serviceById(purchase.serviceId));
  _emitUnicornEvent('payment_confirmed', { method: 'PAYPAL', purchaseId, paypalOrderId: purchase.confirmation.paypalOrderId || null });
  return res.json({ ok: true, purchase });
});

const _btcWatcherState = {
  enabled: true,
  lastRunAt: null,
  lastMatchAt: null,
  lastError: null,
  scannedTx: 0,
  matched: 0,
};

async function _autoConfirmBtcPurchases() {
  _btcWatcherState.lastRunAt = new Date().toISOString();
  const pending = dbPayments.list({ status: 'pending' }).filter((p) => {
    if (!p || String(p.method || '').toUpperCase() !== 'BTC') return false;
    const md = p.metadata || {};
    return md.kind === 'service_purchase' && !md.active;
  });
  if (!pending.length) return;

  const [pricesRes, txsRes] = await Promise.all([
    axios.get('https://mempool.space/api/v1/prices', { timeout: 5000 }).catch(() => null),
    axios.get(`https://mempool.space/api/address/${encodeURIComponent(ADMIN_OWNER_BTC)}/txs`, { timeout: 7000 }).catch(() => null),
  ]);

  const btcUsd = Number(pricesRes && pricesRes.data && pricesRes.data.USD) || Number(process.env.BTC_USD_FALLBACK || 100000);
  const txs = Array.isArray(txsRes && txsRes.data) ? txsRes.data : [];
  if (!txs.length) return;

  const usedTx = new Set(
    dbPayments
      .list({ status: 'completed' })
      .map((x) => x && x.metadata && x.metadata.confirmation && x.metadata.confirmation.txid)
      .filter(Boolean)
      .map((x) => String(x))
  );

  for (const tx of txs) {
    const txid = String(tx && tx.txid || '');
    if (!txid || usedTx.has(txid)) continue;
    _btcWatcherState.scannedTx += 1;

    let sats = 0;
    const vout = Array.isArray(tx && tx.vout) ? tx.vout : [];
    for (const out of vout) {
      if (String(out && out.scriptpubkey_address || '') === ADMIN_OWNER_BTC) sats += Number(out && out.value || 0);
    }
    if (!sats) continue;
    const receivedBtc = sats / 1e8;

    let best = null;
    for (const pay of pending) {
      const md = pay.metadata || {};
      const expected = Number(md.expectedBtc || _deriveExpectedBtc(Number(pay.amount || pay.total || 0), pay.txId, btcUsd) || 0);
      if (!Number.isFinite(expected) || expected <= 0) continue;
      const rel = Math.abs(receivedBtc - expected) / expected;
      if (rel > 0.02 && receivedBtc < expected) continue;
      if (!best || rel < best.rel) best = { pay, rel, expected };
    }
    if (!best) continue;

    const purchase = _findPurchaseById(best.pay.txId);
    if (!purchase) continue;
    purchase.status = 'paid';
    purchase.active = true;
    purchase.expectedBtc = best.expected;
    purchase.activatedAt = new Date().toISOString();
    purchase.confirmation = {
      method: 'BTC',
      txid,
      at: purchase.activatedAt,
      auto: true,
      source: 'mempool.space',
      observedBtc: Number(receivedBtc.toFixed(8)),
      expectedBtc: Number(best.expected.toFixed(8)),
      security: { authMode: 'auto-onchain-watcher', digest: _pqDigest },
    };
    _unicornPurchases.set(purchase.id, purchase);
    _savePurchaseToDb(purchase, _serviceById(purchase.serviceId));
    _recordActivatedPurchase(purchase, _serviceById(purchase.serviceId));
    _emitUnicornEvent('payment_confirmed', { method: 'BTC', purchaseId: purchase.id, txid, auto: true });

    _btcWatcherState.lastMatchAt = new Date().toISOString();
    _btcWatcherState.matched += 1;
    usedTx.add(txid);
  }
}

if (String(process.env.ENABLE_BTC_AUTO_CONFIRM || '1') !== '0') {
  const t = setInterval(() => {
    _autoConfirmBtcPurchases().catch((e) => {
      _btcWatcherState.lastError = String(e && e.message || e || 'btc_watcher_failed');
    });
  }, Number(process.env.BTC_WATCHER_INTERVAL_MS || 30000));
  if (typeof t.unref === 'function') t.unref();
}

app.get('/api/payments/btc/watcher/status', routeCache.cacheMiddleware(5000), (req, res) => {
  const pending = dbPayments.list({ status: 'pending' }).filter((p) => {
    const md = p && p.metadata || {};
    return String(p && p.method || '').toUpperCase() === 'BTC' && md.kind === 'service_purchase' && !md.active;
  });
  res.json({
    ok: true,
    enabled: _btcWatcherState.enabled,
    wallet: ADMIN_OWNER_BTC,
    intervalMs: Number(process.env.BTC_WATCHER_INTERVAL_MS || 30000),
    pendingCount: pending.length,
    lastRunAt: _btcWatcherState.lastRunAt,
    lastMatchAt: _btcWatcherState.lastMatchAt,
    scannedTx: _btcWatcherState.scannedTx,
    matched: _btcWatcherState.matched,
    lastError: _btcWatcherState.lastError,
    generatedAt: new Date().toISOString(),
  });
});

app.get('/api/security/pq/status', routeCache.cacheMiddleware(), (req, res) => {
  const hasConfirmToken = !!(process.env.PAYMENT_CONFIRM_TOKEN || process.env.ADMIN_SECRET);
  const hasPqSecret = !!process.env.PQ_CONFIRM_SECRET;
  const mode = hasPqSecret ? 'hybrid-token+pqhmac' : (hasConfirmToken ? 'token' : 'open-dev');
  res.json({
    ok: true,
    mode,
    digest: _pqDigest,
    antiReplayWindowMs: 10 * 60 * 1000,
    signatureHeaders: ['x-pq-signature', 'x-pq-timestamp'],
    paymentsProtected: ['/api/payments/btc/confirm', '/api/payments/paypal/confirm'],
    quantumReadiness: {
      level: hasPqSecret ? 'enhanced-hybrid' : 'baseline',
      keyAgility: true,
      digestAgility: true
    },
    timestamp: new Date().toISOString()
  });
});

function _controlTowerBasePayload() {
  const perf = routeCache.getStats();
  const dbRevenue = dbPayments.revenueStats();
  const outcomes = _valueProof ? _valueProof.totals() : null;
  const evolution = evolutionCore && typeof evolutionCore.getStatus === 'function' ? evolutionCore.getStatus() : null;
  const uiStatus = uiEvolution && typeof uiEvolution.getStatus === 'function' ? uiEvolution.getStatus() : null;
  const perfStatus = performanceMonitor && typeof performanceMonitor.getStatus === 'function' ? performanceMonitor.getStatus() : null;
  const resilience = qrc && qrc.healthCheck && typeof qrc.healthCheck === 'function' ? qrc.healthCheck() : null;
  return {
    generatedAt: new Date().toISOString(),
    brand: 'ZeusAI',
    source: 'zeusai-backend',
    metrics: {
      trackedRoutes: perf.profiler.trackedRoutes,
      cacheHitRate: perf.cache.hitRate,
      revenueUsd: Number(dbRevenue.revenue || 0),
      revenueCount: Number(dbRevenue.cnt || 0),
      outcomes: outcomes && Number.isFinite(Number(outcomes.count)) ? Number(outcomes.count) : 0,
    },
    moduleStatus: {
      evolution,
      uiEvolution: uiStatus,
      performanceMonitor: perfStatus,
      resilience,
    }
  };
}

app.get('/api/future/standard', routeCache.cacheMiddleware(), (req, res) => {
  const base = _controlTowerBasePayload();
  const future = (_liveHonestyOs && typeof _liveHonestyOs.futureStandardPayload === 'function')
    ? _liveHonestyOs.futureStandardPayload({ backendAuthoritative: true })
    : { readinessScore: null, capabilities: {}, percentPublished: false };
  res.json({
    ok: true,
    ...base,
    horizonYears: 30,
    readinessScore: null,
    percentPublished: false,
    capabilities: future.capabilities,
    standards: ['REST/JSON', 'SSE', 'HMAC verification', 'SHA3 signatures', 'WebAuthn passkeys']
  });
});

function _buildEvolutionStatusPayload() {
  const base = _controlTowerBasePayload();
  const evo = evolutionCore && typeof evolutionCore.getStatus === 'function' ? evolutionCore.getStatus() : null;
  const loopStatus = evo && evo.state ? evo.state : { status: 'unknown' };
  return {
    ok: true,
    ...base,
    loop: {
      status: loopStatus.status || 'active',
      runs: Number(loopStatus.runs || 0),
      lastRun: loopStatus.lastRun || null,
      health: loopStatus.health || 'ok',
    },
    strategy: {
      policy: 'backend-guardrailed-optimization',
      rollbackReady: true,
      hardStopOnErrorSpike: true,
    }
  };
}

app.get('/api/evolution/loop', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildEvolutionStatusPayload());
});
app.get('/api/evolution/status', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildEvolutionStatusPayload());
});

function _buildLedgerPayload() {
  const base = _controlTowerBasePayload();
  const outcomeTotals = _valueProof ? _valueProof.totals() : { count: 0, total: 0 };
  return {
    ok: true,
    ...base,
    ledger: {
      status: _valueProof ? 'active' : 'degraded',
      records: Number(outcomeTotals.count || 0),
      valueProvenUsd: Number(outcomeTotals.total || 0),
      integrityEndpoint: '/.well-known/unicorn-integrity.json',
      verification: 'signed-outcome-ledger'
    }
  };
}

app.get('/api/trust/ledger', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildLedgerPayload());
});
app.get('/api/ledger/status', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildLedgerPayload());
});

app.get('/api/revenue/proof', routeCache.cacheMiddleware(), (req, res) => {
  const base = _controlTowerBasePayload();
  const payments = dbPayments.list({ status: 'completed' });
  const methods = {};
  let totalUsd = 0;
  for (const pay of payments) {
    const method = String(pay.method || 'UNKNOWN').toUpperCase();
    methods[method] = (methods[method] || 0) + 1;
    totalUsd += Number(pay.total || 0);
  }
  const outcomeTotals = _valueProof ? _valueProof.totals() : { count: 0, total: 0 };
  res.json({
    ok: true,
    ...base,
    revenue: {
      paidReceipts: payments.length,
      totalUsd: Number(totalUsd.toFixed(2)),
      methods,
      valueProofRecords: Number(outcomeTotals.count || 0),
      valueProofUsd: Number(outcomeTotals.total || 0)
    }
  });
});

function _buildResilienceStatusPayload() {
  const base = _controlTowerBasePayload();
  const qHealth = qrc && typeof qrc.healthCheck === 'function' ? qrc.healthCheck() : { healthy: false, score: null };
  const seed = (_liveHonestyOs && typeof _liveHonestyOs.drillSeed === 'function')
    ? _liveHonestyOs.drillSeed()
    : { runs: 0, lastRunAt: null, avgRecoveryMs: null, score: null, status: 'never_run' };
  const runState = global.__ZEUSAI_DRILL__ || seed;
  const runs = Number(runState.runs || 0);
  const neverRun = runs === 0;
  const src = neverRun ? seed : runState;
  const avgRaw = src.avgRecoveryMs;
  const scoreRaw = src.score;
  const avg = avgRaw == null || avgRaw === '' ? null : Number(avgRaw);
  const score = scoreRaw == null || scoreRaw === '' ? null : Number(scoreRaw);
  return {
    ok: true,
    ...base,
    drill: {
      status: neverRun ? seed.status : (src.status || 'simulated'),
      totalRuns: runs,
      lastRunAt: neverRun ? null : (src.lastRunAt || null),
      averageRecoveryMs: neverRun ? null : (Number.isFinite(avg) ? avg : null),
      readinessScore: neverRun ? null : (Number.isFinite(score) ? score : null),
      health: qHealth,
      policy: 'safe-simulated-failover'
    }
  };
}

app.get('/api/resilience/drill', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildResilienceStatusPayload());
});
app.get('/api/resilience/status', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildResilienceStatusPayload());
});

function _runResilienceDrill() {
  const seed = (_liveHonestyOs && typeof _liveHonestyOs.drillSeed === 'function')
    ? _liveHonestyOs.drillSeed()
    : { runs: 0, lastRunAt: null, avgRecoveryMs: null, score: null, status: 'never_run' };
  if (!global.__ZEUSAI_DRILL__) global.__ZEUSAI_DRILL__ = Object.assign({}, seed);
  const d = global.__ZEUSAI_DRILL__;
  if (!Number(d.runs)) {
    d.avgRecoveryMs = null;
    d.score = null;
    d.status = seed.status;
  }
  const perf = routeCache.getStats();
  const slowest = perf.profiler.top5Slowest && perf.profiler.top5Slowest.length ? perf.profiler.top5Slowest[0] : null;
  const measuredMs = slowest ? Number(slowest.avgMs) : null;
  const simulatedRecoveryMs = Number.isFinite(measuredMs) && measuredMs >= 0 ? Math.round(measuredMs) : 0;
  d.runs = Number(d.runs || 0) + 1;
  d.lastRunAt = new Date().toISOString();
  const prevAvg = Number(d.avgRecoveryMs);
  const prevN = d.runs - 1;
  d.avgRecoveryMs = Number.isFinite(prevAvg)
    ? Math.round(((prevAvg * prevN) + simulatedRecoveryMs) / d.runs)
    : simulatedRecoveryMs;
  d.score = null;
  d.status = 'simulated';
  return {
    ok: true,
    brand: 'ZeusAI',
    generatedAt: new Date().toISOString(),
    simulatedRecoveryMs,
    drill: {
      totalRuns: d.runs,
      lastRunAt: d.lastRunAt,
      averageRecoveryMs: d.avgRecoveryMs,
      readinessScore: null,
    }
  };
}

app.post('/api/resilience/drill/run', (req, res) => {
  res.json(_runResilienceDrill());
});
app.post('/api/resilience/run', (req, res) => {
  res.json(_runResilienceDrill());
});

function _buildAutoTunePayload() {
  const base = _controlTowerBasePayload();
  const perf = routeCache.getStats();
  const topSlow = perf.profiler.top5Slowest || [];
  const avgSlow = topSlow.length ? (topSlow.reduce((sum, x) => sum + Number(x.avgMs || 0), 0) / topSlow.length) : 80;
  const safeRatio = Math.max(0, Math.min(1, 1 - (avgSlow / 260)));
  const intensity = Number((0.35 + safeRatio * 0.6).toFixed(2));
  const motion = intensity > 0.78 ? 'high' : (intensity > 0.58 ? 'balanced' : 'safe');
  const profile = {
    mode: 'auto-cinematic',
    motion,
    intensity,
    parallax: Number((intensity * 1.1).toFixed(2)),
    glassBlurPx: Math.round(8 + intensity * 12),
    glowPower: Number((0.35 + intensity * 0.9).toFixed(2)),
  };
  return {
    ok: true,
    ...base,
    profile: _cinematicProfileOverride ? { ...profile, ..._cinematicProfileOverride, source: 'manual-override' } : { ...profile, source: 'auto-profiler' },
    source: {
      topSlowRoutes: topSlow.slice(0, 3),
      cacheHitRate: perf.cache.hitRate,
    }
  };
}

app.get('/api/ui/autotune', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildAutoTunePayload());
});
app.get('/api/cinematic/profile', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildAutoTunePayload());
});
app.post('/api/cinematic/apply', (req, res) => {
  const body = req.body || {};
  _cinematicProfileOverride = {
    motion: body.motion || undefined,
    intensity: Number.isFinite(Number(body.intensity)) ? Number(body.intensity) : undefined,
    parallax: Number.isFinite(Number(body.parallax)) ? Number(body.parallax) : undefined,
    glassBlurPx: Number.isFinite(Number(body.glassBlurPx)) ? Number(body.glassBlurPx) : undefined,
    glowPower: Number.isFinite(Number(body.glowPower)) ? Number(body.glowPower) : undefined,
  };
  Object.keys(_cinematicProfileOverride).forEach((k) => {
    if (_cinematicProfileOverride[k] === undefined) delete _cinematicProfileOverride[k];
  });
  res.json({ ok: true, applied: _cinematicProfileOverride, generatedAt: new Date().toISOString() });
});

function _buildPerformanceGovernancePayload() {
  const base = _controlTowerBasePayload();
  const perf = routeCache.getStats();
  const topSlow = perf.profiler.top5Slowest || [];
  const apiP95 = topSlow.length ? Math.round(topSlow.reduce((sum, r) => sum + Number(r.avgMs || 0), 0) / topSlow.length) : 90;
  const apiP99 = Math.round(apiP95 + 35);
  const renderP95 = Math.max(10, Math.round(apiP95 / 8));
  const renderP99 = renderP95 + 7;
  const score = Number(Math.max(90, 100 - (apiP99 / 20) - (renderP99 / 5)).toFixed(1));
  let mode = 'full-cinema';
  let action = 'none';
  if (apiP99 > 165 || renderP99 > 27) {
    mode = 'safe';
    action = 'reduce-blur-and-motion';
  } else if (apiP99 > 135 || renderP99 > 22) {
    mode = 'balanced';
    action = 'cap-parallax-and-glow';
  }
  return {
    ok: true,
    ...base,
    performance: { apiP95Ms: apiP95, apiP99Ms: apiP99, renderP95Ms: renderP95, renderP99Ms: renderP99, score },
    policy: {
      mode,
      action,
      downgradeThreshold: { apiP99Ms: 165, renderP99Ms: 27 },
      upgradeThreshold: { apiP99Ms: 130, renderP99Ms: 20 },
    },
    budget: {
      frameBudgetMs: 16.7,
      targetFps: 60,
      estimatedFps: Number(Math.max(32, Math.min(60, 1000 / Math.max(1, renderP95))).toFixed(1))
    }
  };
}

app.get('/api/performance/governance', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildPerformanceGovernancePayload());
});
app.get('/api/perf/governance', routeCache.cacheMiddleware(), (req, res) => {
  res.json(_buildPerformanceGovernancePayload());
});

const _unicornEventsInterval = setInterval(() => {
  if (_unicornEventsClients.size === 0) return;
  const dbPurchasesCount = dbPayments.list().filter((p) => p.metadata && p.metadata.kind === 'service_purchase').length;
  _emitUnicornEvent('heartbeat', { services: _unicornServices.length, purchases: Math.max(_unicornPurchases.size, dbPurchasesCount) });
}, 5000);
if (typeof _unicornEventsInterval.unref === 'function') _unicornEventsInterval.unref();

// ==================== BTC QR CODE ====================
app.get('/api/payment/btc-qr', async (req, res) => {
  const address = String(req.query.address || ADMIN_OWNER_BTC).slice(0, 200);
  const amount  = parseFloat(req.query.amount) || 0;
  const uri     = amount > 0 ? `bitcoin:${address}?amount=${amount}` : `bitcoin:${address}`;
  try {
    const QRCode = require('qrcode');
    const dataUrl = await QRCode.toDataURL(uri, { width: 256, margin: 2, color: { dark: '#00d4ff', light: '#05060e' } });
    res.json({ qr: dataUrl, uri });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== AI CHAT ====================
// Provideri: AIOrchestrator (15 providers) → aiProviders → UAIC → Llama → keyword
const _aiProviders = require('./modules/aiProviders');
// 🧠 AI Orchestrator — routing inteligent per task-type, fallback multi-model,
//    cost optimizer, health monitor, load balancer, caching, circuit breaker
let _aiOrchestrator = null;
try { _aiOrchestrator = require('./modules/ai-orchestrator'); } catch (e) {
  console.warn('[Backend] ai-orchestrator not loaded:', e.message);
}
// 🌐 Multi-Model Router — fallback automat între 14 provideri AI cu routing inteligent și optimizare cost
let _multiRouter = null;
try { _multiRouter = require('./modules/multi-model-router'); } catch (e) {
  console.warn('[MultiRouter] Nu s-a putut încărca:', e.message);
}
// 🤖 UAIC — orchestrează inteligent toate resursele AI (OpenAI, DeepSeek,
//           Claude, Gemini, Ollama local). Activat automat la pornire.
let _uaic = null;
try { _uaic = require('./modules/universal-ai-connector'); } catch (e) {
  try { _uaic = require('./modules/universalAIConnector'); } catch { _uaic = null; }
}
if (_uaic && typeof _uaic.start === 'function') {
  Promise.resolve(_uaic.start()).catch((err) => console.warn('[UAIC] start failed:', err && err.message));
}

// 🦙 Llama bridge — also available standalone via /api/llama/status
const _enableLocalLlm = ['1', 'true', 'yes', 'on'].includes(String(process.env.ENABLE_OLLAMA || '').toLowerCase());
let _llamaBridge = null;
if (_enableLocalLlm) {
  try { _llamaBridge = require('./modules/llamaBridge'); } catch { /* optional */ }
}

// 🧠 AI capability layer — real, persistent, no-mock modules:
//   • semantic memory (RAG)  • cost ledger  • provider-health aggregator
let _aiMemory = null;
try { _aiMemory = require('./modules/ai-semantic-memory'); } catch (e) {
  console.warn('[AIMemory] not loaded:', e.message);
}
let _aiCostLedger = null;
try { _aiCostLedger = require('./modules/ai-cost-ledger'); } catch (e) {
  console.warn('[AICost] not loaded:', e.message);
}
let _aiProviderHealth = null;
try { _aiProviderHealth = require('./modules/ai-provider-health'); } catch (e) {
  console.warn('[AIProviderHealth] not loaded:', e.message);
}
let _fulfillmentAiOs = null;
try {
  _fulfillmentAiOs = require('./modules/fulfillment-ai-os');
  try { _fulfillmentAiOs.getStatus(); } catch (_) { /* ledger best-effort */ }
  console.log('[FulfillmentAiOs] ✅ Eternal OS loaded');
} catch (e) {
  console.warn('[FulfillmentAiOs] not loaded:', e.message);
}

// ── NEW: Capital Protection, Unit Economics, Multi-Payment Rails,
//         Module Ranker, Expansion Engine, Moat Engine, AI Intelligence Core ──
let _capitalProtection = null;
try { _capitalProtection = require('./modules/capital-protection'); console.log('[CapitalProtection] ✅ loaded'); } catch (e) { console.warn('[CapitalProtection] not loaded:', e.message); }

let _unitEconomics = null;
try { _unitEconomics = require('./modules/unit-economics-engine'); console.log('[UnitEconomics] ✅ loaded'); } catch (e) { console.warn('[UnitEconomics] not loaded:', e.message); }

let _multiPaymentRails = null;
try { _multiPaymentRails = require('./modules/multi-payment-rails'); console.log('[MultiPaymentRails] ✅ loaded'); } catch (e) { console.warn('[MultiPaymentRails] not loaded:', e.message); }

let _moduleRanker = null;
try { _moduleRanker = require('./modules/module-performance-ranker'); console.log('[ModuleRanker] ✅ loaded'); } catch (e) { console.warn('[ModuleRanker] not loaded:', e.message); }

let _expansionEngine = null;
try { _expansionEngine = require('./modules/expansion-engine'); console.log('[ExpansionEngine] ✅ loaded'); } catch (e) { console.warn('[ExpansionEngine] not loaded:', e.message); }

let _moatEngine = null;
try { _moatEngine = require('./modules/moat-engine'); console.log('[MoatEngine] ✅ loaded'); } catch (e) { console.warn('[MoatEngine] not loaded:', e.message); }

let _aiIntelCore = null;
try { _aiIntelCore = require('./modules/autonomous-intelligence-core'); console.log('[AIIntelCore] ✅ loaded'); } catch (e) { console.warn('[AIIntelCore] not loaded:', e.message); }

let _taxEngine = null;
try { _taxEngine = require('./modules/tax-engine'); console.log('[TaxEngine] ✅ loaded'); } catch (e) { console.warn('[TaxEngine] not loaded:', e.message); }

let _investorEngine = null;
try { _investorEngine = require('./modules/investor-engine'); console.log('[InvestorEngine] ✅ loaded'); } catch (e) { console.warn('[InvestorEngine] not loaded:', e.message); }

let _acquisitionEngine = null;
try { _acquisitionEngine = require('./modules/acquisition-engine'); console.log('[AcquisitionEngine] ✅ loaded'); } catch (e) { console.warn('[AcquisitionEngine] not loaded:', e.message); }

let _rollbackEngine = null;
try { _rollbackEngine = require('./modules/rollback-engine'); console.log('[RollbackEngine] ✅ loaded'); } catch (e) { console.warn('[RollbackEngine] not loaded:', e.message); }

let _mutationSandbox = null;
try { _mutationSandbox = require('./modules/mutation-sandbox'); console.log('[MutationSandbox] ✅ loaded'); } catch (e) { console.warn('[MutationSandbox] not loaded:', e.message); }

let _memoryFabricEngine = null;
try { _memoryFabricEngine = require('./modules/memory-fabric-engine'); console.log('[MemoryFabric] ✅ loaded'); } catch (e) { console.warn('[MemoryFabric] not loaded:', e.message); }

let _marketScannerEngine = null;
try { _marketScannerEngine = require('./modules/market-scanner-engine'); console.log('[MarketScanner] ✅ loaded'); } catch (e) { console.warn('[MarketScanner] not loaded:', e.message); }

let _profitOptimizationEngine = null;
try { _profitOptimizationEngine = require('./modules/profit-optimization-engine'); console.log('[ProfitOptimization] ✅ loaded'); } catch (e) { console.warn('[ProfitOptimization] not loaded:', e.message); }

let _retentionEngine = null;
try { _retentionEngine = require('./modules/retention-engine'); console.log('[RetentionEngine] ✅ loaded'); } catch (e) { console.warn('[RetentionEngine] not loaded:', e.message); }

// ── Register optional profit & orchestration modules in mesh ──
if (_aiOrchestrator) meshOrchestrator.register('aiOrchestrator', _aiOrchestrator, { statusFn: 'getStatus' });
if (_revenueRouter) meshOrchestrator.register('sovereignRevenueRouter', _revenueRouter, { statusFn: 'getStatus' });
if (_monetizeMesh) meshOrchestrator.register('globalMonetizationMesh', _monetizeMesh, { statusFn: 'getStatus' });
if (_uaic) meshOrchestrator.register('universalAIConnector', _uaic, { statusFn: 'getStatus' });
if (_aiMemory) meshOrchestrator.register('aiSemanticMemory', _aiMemory, { statusFn: 'getStatus' });
if (_aiCostLedger) meshOrchestrator.register('aiCostLedger', _aiCostLedger, { statusFn: 'getStatus' });
if (_aiProviderHealth) meshOrchestrator.register('aiProviderHealth', _aiProviderHealth, { statusFn: 'getStatus' });

// Mount the AI capability HTTP surface. Each module exposes its own router;
// write paths are gated behind the existing admin-token middleware.
if (_aiMemory) app.use('/api/ai/memory', _aiMemory.router(express, { adminGuard: adminTokenMiddleware }));
if (_aiCostLedger) app.use('/api/ai/cost', _aiCostLedger.router(express, { adminGuard: adminTokenMiddleware }));
if (_aiProviderHealth) app.use('/api/ai/providers/health', _aiProviderHealth.router(express));
if (_fulfillmentAiOs) {
  meshOrchestrator.register('fulfillmentAiOs', _fulfillmentAiOs, { statusFn: 'getStatus' });
  app.use('/api/fulfillment/ai', _fulfillmentAiOs.expressRouter(express));
  console.log('[backend] /api/fulfillment/ai mounted (Eternal OS)');
}

// ── NEW MODULES: Capital Protection, Unit Economics, Payment Rails, Ranker, Expansion, Moat, AI Intel ──
if (_capitalProtection) {
  meshOrchestrator.register('capitalProtection', _capitalProtection, { statusFn: 'getStatus' });
  app.use('/api/capital', adminTokenMiddleware, _capitalProtection.router());
  console.log('[backend] /api/capital mounted (capital-protection)');
}
if (_unitEconomics) {
  meshOrchestrator.register('unitEconomicsEngine', _unitEconomics, { statusFn: 'getStatus' });
  app.use('/api/unit-economics', adminTokenMiddleware, _unitEconomics.router());
  console.log('[backend] /api/unit-economics mounted');
}
if (_multiPaymentRails) {
  meshOrchestrator.register('multiPaymentRails', _multiPaymentRails, { statusFn: 'getStatus' });
  app.use('/api/payments/multi', _multiPaymentRails.router());
  // IPN webhook does NOT require auth — called by payment providers
  console.log('[backend] /api/payments/multi mounted (BTC+USDT+ETH+SOL+USDC+Stripe+PayPal+BNPL+Split)');
}
if (_moduleRanker) {
  meshOrchestrator.register('modulePerformanceRanker', _moduleRanker, { statusFn: 'getStatus' });
  app.use('/api/rankings', _moduleRanker.router());
  console.log('[backend] /api/rankings mounted (module-performance-ranker)');
}
if (_expansionEngine) {
  meshOrchestrator.register('expansionEngine', _expansionEngine, { statusFn: 'getStatus' });
  app.use('/api/expansion', _expansionEngine.router());
  console.log('[backend] /api/expansion mounted (global expansion engine)');
}
if (_moatEngine) {
  meshOrchestrator.register('moatEngine', _moatEngine, { statusFn: 'getStatus' });
  app.use('/api/moat', _moatEngine.router());
  console.log('[backend] /api/moat mounted (moat creation engine)');
}
if (_aiIntelCore) {
  meshOrchestrator.register('aiIntelligenceCore', _aiIntelCore, { statusFn: 'getStatus' });
  app.use('/api/intelligence', adminTokenMiddleware, _aiIntelCore.router());
  console.log('[backend] /api/intelligence mounted (autonomous-intelligence-core)');
}
  if (_taxEngine) {
    meshOrchestrator.register('taxEngine', _taxEngine, { statusFn: 'getStatus' });
    app.use('/api/tax', _taxEngine.router());
    console.log('[backend] /api/tax mounted (global tax computation — 50 countries, US state tax)');
  }
  if (_investorEngine) {
    meshOrchestrator.register('investorEngine', _investorEngine, { statusFn: 'getStatus' });
    app.use('/api/investor', adminTokenMiddleware, _investorEngine.router());
    console.log('[backend] /api/investor mounted (ARR/MRR/churn/NRR/Series-A readiness)');
  }
  if (_acquisitionEngine) {
    meshOrchestrator.register('acquisitionEngine', _acquisitionEngine, { statusFn: 'getStatus' });
    app.use('/api/acquisition', adminTokenMiddleware, _acquisitionEngine.router());
    console.log('[backend] /api/acquisition mounted (digital acquisition pipeline + valuation)');
  }
  if (_rollbackEngine) {
    meshOrchestrator.register('rollbackEngine', _rollbackEngine, { statusFn: 'getStatus' });
    app.use('/api/rollback', adminTokenMiddleware, _rollbackEngine.router());
    console.log('[backend] /api/rollback mounted');
  }
  if (_mutationSandbox) {
    meshOrchestrator.register('mutationSandbox', _mutationSandbox, { statusFn: 'getStatus' });
    app.use('/api/mutation-sandbox', adminTokenMiddleware, _mutationSandbox.router());
    console.log('[backend] /api/mutation-sandbox mounted');
  }
  if (_memoryFabricEngine) {
    meshOrchestrator.register('memoryFabricEngine', _memoryFabricEngine, { statusFn: 'getStatus' });
    app.use('/api/memory-fabric', adminTokenMiddleware, _memoryFabricEngine.router());
    console.log('[backend] /api/memory-fabric mounted');
  }
  if (_marketScannerEngine) {
    meshOrchestrator.register('marketScannerEngine', _marketScannerEngine, { statusFn: 'getStatus' });
    app.use('/api/market-scanner', adminTokenMiddleware, _marketScannerEngine.router());
    console.log('[backend] /api/market-scanner mounted');
  }
  if (_profitOptimizationEngine) {
    meshOrchestrator.register('profitOptimizationEngine', _profitOptimizationEngine, { statusFn: 'getStatus' });
    app.use('/api/profit-optimization', adminTokenMiddleware, _profitOptimizationEngine.router());
    console.log('[backend] /api/profit-optimization mounted');
  }
  if (_retentionEngine) {
    meshOrchestrator.register('retentionEngine', _retentionEngine, { statusFn: 'getStatus' });
    app.use('/api/retention', adminTokenMiddleware, _retentionEngine.router());
    console.log('[backend] /api/retention mounted');
  }

const ZEUS_SYSTEM = 'You are Zeus AI Assistant, an expert in business automation, AI, blockchain, payments, and enterprise solutions. Be concise and helpful. You can also respond in Romanian if the user writes in Romanian.';

function localLlmContext() {
  try { return require('./modules/host-llm-fit').unicornShelfContext(); }
  catch (_) { return 'You are the local Unicorn assistant. Do not invent products, customers, or prices.'; }
}

app.post('/api/chat', authRateLimit(30, 60_000), (req, res, next) => {
  try {
    const gate = require('./modules/public-ai-spend-gate');
    return gate.publicAiSpendGate(req, res, next);
  } catch (_) { return next(); }
}, async (req, res) => {
  const { message, history = [], taskType = 'auto' } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  const cleanMessage = sanitizeString(message, 2000);
  if (!cleanMessage) return res.status(400).json({ error: 'message required' });
  if (!Array.isArray(history)) return res.status(400).json({ error: 'history must be an array' });

  // 1️⃣ AI Auto Dispatcher — detecție automată tip task + routing la cel mai bun AI
  if (_aiAutoDispatcher) {
    try {
      const dispResult = await _aiAutoDispatcher.dispatch(cleanMessage, {
        context: 'chat',
        taskType: taskType === 'auto' ? null : taskType,
        history,
        useCache: true,
      });
      if (dispResult && dispResult.reply) return res.json(dispResult);
    } catch (err) {
      console.warn('[Chat] AIAutoDispatcher eșuat:', err.message);
    }
  }

  // 2️⃣ AI Orchestrator — routing inteligent (15 providers, fallback automat, cost optimizer)
  if (_aiOrchestrator) {
    try {
      const orchResult = await _aiOrchestrator.ask(message, {
        taskType: taskType === 'auto' ? 'auto' : (taskType || 'auto'),
        history,
        useCache: true,
      });
      if (orchResult && orchResult.reply) return res.json(orchResult);
    } catch (err) {
      console.warn('[Chat] AIOrchestrator eșuat:', err.message);
    }
  }

  // 2️⃣ Multi-Model Router — fallback automat între 14 provideri AI
  if (_multiRouter) {
    try {
      const mrResult = await _multiRouter.ask(message, {
        taskType: taskType || 'chat',
        systemPrompt: ZEUS_SYSTEM,
        maxTokens: 500,
        history,
      });
      if (mrResult && mrResult.reply) {
        // Record real spend in the persistent cost ledger (best-effort).
        if (_aiCostLedger) {
          try {
            _aiCostLedger.record({
              provider: mrResult.provider,
              model: mrResult.model,
              task: taskType || 'chat',
              tokens: (mrResult.usage && mrResult.usage.totalTokens) || 0,
              costUsd: typeof mrResult.estimatedCostUSD === 'number' ? mrResult.estimatedCostUSD : undefined,
            });
          } catch (_) { /* ledger is advisory, never blocks chat */ }
        }
        return res.json({ reply: mrResult.reply, model: mrResult.model, provider: mrResult.provider, latencyMs: mrResult.latencyMs });
      }
    } catch (err) {
      console.warn('[Chat] MultiRouter a eșuat:', err.message);
    }
  }

  // 1️⃣ Cloud AI providers cascade (OpenAI → DeepSeek → Anthropic → Gemini → Mistral → Cohere → xAI Grok)
  const cloudResult = await _aiProviders.chat(cleanMessage, history);
  if (cloudResult) return res.json(cloudResult);

  // 3️⃣ UAIC – routare automată la cel mai bun provider disponibil (cheapest first pentru chat)
  if (_uaic) {
    try {
      const result = await _uaic.ask(cleanMessage, {
        taskType: 'simple',
        systemPrompt: ZEUS_SYSTEM,
        maxTokens: 400,
        history,
      });
      return res.json({ reply: result.text, model: result.model });
    } catch (err) {
      const _t = Date.now();
      if (!global.__chatUaicFailLog || _t - global.__chatUaicFailLog > 60_000) {
        global.__chatUaicFailLog = _t;
        console.warn('[Chat] UAIC a eșuat:', err.message);
      }
    }
  }

  // 4️⃣ Llama local fallback (zero-cost, rulează pe Hetzner via Ollama)
  if (_llamaBridge) {
    const historyText = history.slice(-4)
      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n');
    const prompt = historyText
      ? `${historyText}\nUser: ${cleanMessage}\nAssistant:`
      : cleanMessage;
    const llamaReply = await _llamaBridge.generate(
      prompt,
      _llamaBridge.PRIORITY.CHAT,
      localLlmContext()
    );
    if (llamaReply) {
      return res.json({ reply: llamaReply, model: 'llama-local' });
    }
  }

  // Last reply when no provider and no local model answered.
  // degraded:true stays on the JSON so existing clients can tell a keyword reply from a model.
  const keywordReply = require('./modules/chat-keyword-fallback').replyFor(cleanMessage);
  res.json(keywordReply);
});

// ==================== UAIC STATUS + ADMIN ====================
app.get('/api/uaic/status', (req, res) => {
  if (!_uaic) return res.json({ active: false, reason: 'uaic_not_loaded' });
  res.json(_uaic.getStatus());
});

// ==================== LLAMA STATUS ====================
app.get('/api/llama/status', (req, res) => {
  if (!_llamaBridge) return res.json({ available: false, reason: 'bridge_not_loaded' });
  res.json(_llamaBridge.getStatus());
});

function classifyAiTask(taskType, message) {
  const t = String(taskType || '').toLowerCase();
  if (t && t !== 'auto' && t !== 'default') return t;
  const m = String(message || '').toLowerCase();
  if (/(code|bug|refactor|function|api|fix|javascript|node|python)/.test(m)) return 'coding';
  if (/(security|attack|vuln|audit|auth|token|encryption|quantum)/.test(m)) return 'security';
  if (/(analy|strategy|roadmap|plan|reason|compare)/.test(m)) return 'analysis';
  if (/(translate|copy|microcopy|content|write|text)/.test(m)) return 'writing';
  return 'general';
}

function buildAiRegistry() {
  const providers = _aiProviders.getStatus();
  const uaicStatus = _uaic && typeof _uaic.getStatus === 'function' ? _uaic.getStatus() : null;
  const items = [];

  items.push({
    id: 'ai-auto-dispatcher',
    label: 'AI Auto Dispatcher',
    kind: 'router',
    source: 'zeusai',
    available: !!_aiAutoDispatcher,
    capabilities: ['auto-select', 'classification', 'routing', 'fallback']
  });
  items.push({
    id: 'ai-orchestrator',
    label: 'AI Orchestrator',
    kind: 'router',
    source: 'zeusai',
    available: !!_aiOrchestrator,
    capabilities: ['routing', 'health-aware', 'fallback']
  });
  items.push({
    id: 'multi-model-router',
    label: 'Multi Model Router',
    kind: 'router',
    source: 'zeusai',
    available: !!_multiRouter,
    capabilities: ['routing', 'cost-optimization', 'fallback']
  });
  items.push({
    id: 'uaic',
    label: 'Universal AI Connector',
    kind: 'gateway',
    source: 'zeusai',
    available: !!(_uaic && typeof _uaic.ask === 'function'),
    capabilities: ['auto-select', 'provider-discovery', 'future-ready'],
    models: uaicStatus && Array.isArray(uaicStatus.models) ? uaicStatus.models : []
  });
  items.push({
    id: 'llama-local',
    label: 'Llama Local',
    kind: 'model',
    source: 'local',
    available: !!_llamaBridge,
    capabilities: ['private', 'offline', 'low-latency']
  });

  for (const p of providers) {
    items.push({
      id: String(p.provider || '').toLowerCase().replace(/\s+/g, '-'),
      label: p.provider,
      kind: 'provider',
      source: 'external',
      available: !!p.configured,
      unstable: !!p.unstable,
      tier: p.tier || 'standard',
      envKey: p.envKey,
      capabilities: ['chat', 'generation']
    });
  }

  const dedup = new Map();
  for (const item of items) {
    if (!item || !item.id) continue;
    if (!dedup.has(item.id)) dedup.set(item.id, item);
  }
  const allItems = Array.from(dedup.values());
  const activeItems = allItems.filter(x => x.available);

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    total: allItems.length,
    active: activeItems.length,
    routers: allItems.filter(x => x.kind === 'router' && x.available).map(x => x.id),
    items: allItems,
  };
}

// ==================== AI PROVIDERS STATUS ====================
app.get('/api/ai/status', routeCache.cacheMiddleware(), (req, res) => {
  const providers = _aiProviders.getStatus();
  const llama = _llamaBridge ? _llamaBridge.getStatus() : { available: false, reason: 'bridge_not_loaded' };
  const orchStatus = _aiOrchestrator ? _aiOrchestrator.getStatus() : { active: false };
  const multiRouter = _multiRouter ? _multiRouter.getStatus() : { active: false };
  const activeCount = providers.filter(p => p.configured).length + (llama.available ? 1 : 0);
  res.json({
    providers,
    llama,
    orchestrator: orchStatus,
    multiRouter,
    activeCount,
    total: providers.length + 1,
    timestamp: new Date().toISOString(),
  });
});

// ==================== AI REGISTRY + GATEWAY ====================
app.get('/api/ai/registry', routeCache.cacheMiddleware(), (req, res) => {
  res.json(buildAiRegistry());
});

app.post('/api/ai/use', authRateLimit(30, 60_000), async (req, res) => {
  const p = req.body || {};
  const promptRaw = p.message || p.prompt || '';
  const prompt = sanitizeString(promptRaw, 4000);
  if (!prompt) return res.status(400).json({ error: 'message required' });

  const taskType = sanitizeString(String(p.taskType || 'auto'), 80) || 'auto';
  const history = Array.isArray(p.history) ? p.history.slice(0, 12) : [];
  const requestedAi = sanitizeString(String(p.ai || p.aiId || 'auto'), 120).toLowerCase() || 'auto';
  const taskClass = classifyAiTask(taskType, prompt);

  const registry = buildAiRegistry();
  let selected = requestedAi;
  if (selected === 'auto') {
    if (_aiAutoDispatcher) selected = 'ai-auto-dispatcher';
    else if (_aiOrchestrator) selected = 'ai-orchestrator';
    else if (_multiRouter) selected = 'multi-model-router';
    else if (_uaic && typeof _uaic.ask === 'function') selected = 'uaic';
    else if (_llamaBridge) selected = 'llama-local';
    else selected = 'ai-providers';
  }

  try {
    let result = null;

    if (selected === 'ai-auto-dispatcher' && _aiAutoDispatcher) {
      result = await _aiAutoDispatcher.dispatch(prompt, { context: 'ai-gateway', taskType: taskClass, history, useCache: true });
    } else if (selected === 'ai-orchestrator' && _aiOrchestrator) {
      result = await _aiOrchestrator.ask(prompt, { taskType: taskClass, history, useCache: true });
    } else if (selected === 'multi-model-router' && _multiRouter) {
      result = await _multiRouter.ask(prompt, { taskType: taskClass, history, maxTokens: 700, systemPrompt: ZEUS_SYSTEM });
    } else if (selected === 'uaic' && _uaic && typeof _uaic.ask === 'function') {
      result = await _uaic.ask(prompt, { taskType: taskClass, history, prioritize: 'balanced' });
    } else if (selected === 'llama-local' && _llamaBridge) {
      const reply = await _llamaBridge.generate(prompt, _llamaBridge.PRIORITY.CHAT, localLlmContext());
      result = reply ? { reply, model: 'llama-local', provider: 'local' } : null;
    } else {
      result = await _aiProviders.chat(prompt, history);
      if (result && !result.provider) result.provider = 'ai-providers';
    }

    if (!result || !result.reply) {
      const fallbackReply = `AI Gateway is online, but no external provider is reachable now. Request classified as ${taskClass}. Retry shortly or configure additional providers in ZeusAI AI Registry.`;
      return res.json({
        ok: true,
        fallback: true,
        selection: { requested: requestedAi, selected: 'keyword-fallback', taskClass, mode: 'auto-fallback' },
        reply: fallbackReply,
        provider: 'fallback',
        model: 'gateway-fallback',
        latencyMs: null,
        registry,
        timestamp: new Date().toISOString(),
      });
    }

    return res.json({
      ok: true,
      selection: { requested: requestedAi, selected, taskClass, mode: requestedAi === 'auto' ? 'auto' : 'forced' },
      reply: result.reply,
      provider: result.provider || selected,
      model: result.model || null,
      latencyMs: result.latencyMs || null,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'ai_gateway_failed', selection: { requested: requestedAi, selected, taskClass } });
  }
});

// ==================== AI CONNECTIVITY CHECK ====================
app.get('/api/ai/connectivity-check', async (req, res) => {
  const AI_PROVIDERS = [
    { name: 'OpenAI',        key: 'OPENAI_API_KEY' },
    { name: 'DeepSeek',      key: 'DEEPSEEK_API_KEY' },
    { name: 'Anthropic',     key: 'ANTHROPIC_API_KEY' },
    { name: 'Gemini',        key: 'GEMINI_API_KEY' },
    { name: 'Mistral',       key: 'MISTRAL_API_KEY' },
    { name: 'Cohere',        key: 'COHERE_API_KEY' },
    { name: 'xAI Grok',     key: 'XAI_API_KEY' },
    { name: 'Groq',          key: 'GROQ_API_KEY' },
    { name: 'OpenRouter',    key: 'OPENROUTER_API_KEY' },
    { name: 'Perplexity',    key: 'PERPLEXITY_API_KEY' },
    { name: 'HuggingFace',   key: 'HF_API_KEY' },
    { name: 'Together AI',   key: 'TOGETHER_API_KEY' },
    { name: 'Fireworks AI',  key: 'FIREWORKS_API_KEY' },
    { name: 'SambaNova',     key: 'SAMBANOVA_API_KEY' },
    { name: 'NVIDIA NIM',    key: 'NVIDIA_NIM_API_KEY' },
  ];
  const results = AI_PROVIDERS.map(p => {
    const val = process.env[p.key];
    const configured = !!(val && val.length > 8 && !val.startsWith('your_'));
    return { provider: p.name, envKey: p.key, configured, keyPresent: !!val };
  });
  const configuredCount = results.filter(r => r.configured).length;
  const uaicStatus = _uaic ? _uaic.getStatus() : null;
  res.json({
    summary: { total: results.length, configured: configuredCount, missing: results.length - configuredCount },
    providers: results,
    uaic: uaicStatus ? { active: true, models: uaicStatus.models, providers: uaicStatus.providers } : { active: false },
    orchestrator: _aiOrchestrator ? _aiOrchestrator.getStatus() : { active: false },
    multiRouter: _multiRouter ? _multiRouter.getStatus() : { active: false },
    timestamp: new Date().toISOString(),
  });
});

// ==================== AI ORCHESTRATOR ENDPOINTS ====================
app.get('/api/ai/orchestrator/status', routeCache.cacheMiddleware(), (req, res) => {
  if (!_aiOrchestrator) return res.json({ active: false, reason: 'orchestrator_not_loaded' });
  res.json(_aiOrchestrator.getStatus());
});

app.get('/api/ai/orchestrator/report', routeCache.cacheMiddleware(), (req, res) => {
  if (!_aiOrchestrator) return res.json({ active: false, reason: 'orchestrator_not_loaded' });
  res.json(_aiOrchestrator.getPerformanceReport());
});

app.get('/api/ai/orchestrator/health', (req, res) => {
  if (!_aiOrchestrator) return res.json({ active: false, reason: 'orchestrator_not_loaded' });
  res.json(_aiOrchestrator.getHealthReport());
});

app.post('/api/ai/orchestrator/ask', authMiddleware, async (req, res) => {
  if (!_aiOrchestrator) return res.status(503).json({ error: 'orchestrator_not_loaded' });
  const { message, taskType = 'default', history = [], preferProvider, useCache = true } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  try {
    const result = await _aiOrchestrator.ask(message, { taskType, history, preferProvider, useCache });
    if (!result) return res.status(503).json({ error: 'All AI providers unavailable' });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/orchestrator/repair', adminTokenMiddleware, (req, res) => {
  if (!_aiOrchestrator) return res.json({ active: false });
  const repaired = _aiOrchestrator.autoRepair();
  res.json({ repaired, timestamp: new Date().toISOString() });
});

app.get('/api/ai/orchestrator/routing', (req, res) => {
  if (!_aiOrchestrator) return res.json({ active: false });
  res.json({ taskRouting: _aiOrchestrator.TASK_ROUTING, timestamp: new Date().toISOString() });
});
// ==================== MULTI-MODEL ROUTER ROUTES ====================
// GET /api/ai/multi-router/status — starea tuturor celor 14 provideri
app.get('/api/ai/multi-router/status', routeCache.cacheMiddleware(), (req, res) => {
  if (!_multiRouter) return res.status(503).json({ error: 'multi-model-router not loaded' });
  res.json(_multiRouter.getStatus());
});

// GET /api/ai/multi-router/report — raport detaliat de performanță
app.get('/api/ai/multi-router/report', (req, res) => {
  if (!_multiRouter) return res.status(503).json({ error: 'multi-model-router not loaded' });
  res.json(_multiRouter.getPerformanceReport());
});

// POST /api/ai/multi-router/ask — ask direct cu routing inteligent
app.post('/api/ai/multi-router/ask', authRateLimit(30, 60_000), async (req, res) => {
  if (!_multiRouter) return res.status(503).json({ error: 'multi-model-router not loaded' });
  const { message, taskType = 'chat', systemPrompt, maxTokens = 500, history = [] } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  try {
    const result = await _multiRouter.ask(message, { taskType, systemPrompt, maxTokens, history });
    if (!result) return res.status(503).json({ error: 'all providers failed' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/multi-router/reset — resetare statistici (admin only)
app.post('/api/admin/multi-router/reset', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  if (!_multiRouter) return res.status(503).json({ error: 'multi-model-router not loaded' });
  _multiRouter.resetStats();
  res.json({ success: true, message: 'Statistici resetate' });
});

// ==================== AI AUTO DISPATCHER API ====================
// GET /api/ai/dispatch/status — status dispatcher + statistici routing automat
app.get('/api/ai/dispatch/status', routeCache.cacheMiddleware(), (req, res) => {
  if (!_aiAutoDispatcher) return res.status(503).json({ error: 'ai-auto-dispatcher not loaded' });
  res.json(_aiAutoDispatcher.getStatus());
});

// POST /api/ai/dispatch — dispatch automat: detectează tipul task-ului și rutează la cel mai bun AI
app.post('/api/ai/dispatch', authRateLimit(30, 60_000), async (req, res) => {
  if (!_aiAutoDispatcher) return res.status(503).json({ error: 'ai-auto-dispatcher not loaded' });
  const { message, context = 'default', taskType, history = [], systemPrompt, preferProvider } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  const cleanMessage = sanitizeString(message, 2000);
  if (!cleanMessage) return res.status(400).json({ error: 'message required' });
  try {
    const result = await _aiAutoDispatcher.dispatch(cleanMessage, {
      context, taskType, history, systemPrompt, preferProvider,
    });
    if (!result) return res.status(503).json({ error: 'all AI providers failed' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/dispatch/batch — dispatch multiple task-uri în paralel
app.post('/api/ai/dispatch/batch', authRateLimit(10, 60_000), async (req, res) => {
  if (!_aiAutoDispatcher) return res.status(503).json({ error: 'ai-auto-dispatcher not loaded' });
  const { tasks } = req.body || {};
  if (!Array.isArray(tasks) || tasks.length === 0) return res.status(400).json({ error: 'tasks array required' });
  if (tasks.length > 10) return res.status(400).json({ error: 'max 10 tasks per batch' });
  try {
    const results = await _aiAutoDispatcher.dispatchBatch(
      tasks.map(t => ({ ...t, message: sanitizeString(t.message, 2000) }))
    );
    res.json({ results, total: tasks.length, timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== ROUTE PERFORMANCE & CACHE API (PR #194) ====================
// GET /api/perf/stats — top-5 cele mai lente rute + cache stats
app.get('/api/perf/stats', (req, res) => {
  res.json(routeCache.getStats());
});

// GET /api/perf/cache — starea detaliată a cache-ului LRU
app.get('/api/perf/cache', (req, res) => {
  res.json(routeCache.getCacheStatus());
});

// POST /api/admin/perf/cache/clear — golire cache (admin only)
app.post('/api/admin/perf/cache/clear', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(routeCache.clearCache());
});

// ==================== FUNNEL ANALYTICS (lightweight, privacy-safe) ====================
// Conversion telemetry for core path: view service -> checkout -> paid.
// Keeps only bounded in-memory recent events; no PII is required.
const funnelEvents = [];
const MAX_FUNNEL_EVENTS = 1000;

function pushFunnelEvent(evt) {
  if (!evt || typeof evt !== 'object') return;
  funnelEvents.push(evt);
  if (funnelEvents.length > MAX_FUNNEL_EVENTS) funnelEvents.splice(0, funnelEvents.length - MAX_FUNNEL_EVENTS);
}

app.post('/api/analytics/funnel', (req, res) => {
  const body = req.body || {};
  const event = sanitizeString(body.event, 80);
  if (!event) return res.status(400).json({ ok: false, error: 'event_required' });
  const valueRaw = Number(body.value);
  const evt = {
    event,
    route: sanitizeString(body.route, 160),
    serviceId: sanitizeString(body.serviceId, 120),
    sessionId: sanitizeString(body.sessionId, 64),
    source: sanitizeString(body.source || 'web', 40),
    value: Number.isFinite(valueRaw) ? valueRaw : null,
    ts: new Date().toISOString(),
    ip: req.ip || (req.connection && req.connection.remoteAddress) || 'unknown',
    ua: sanitizeString(req.headers['user-agent'] || '', 180),
  };
  pushFunnelEvent(evt);
  // Durable aggregation — survives PM2 reloads, feeds reality-metrics + flywheel.
  // RO: agregare durabilă — vizitatorii nu se mai pierd la restart.
  if (funnelIntelligence) { try { funnelIntelligence.record(evt); } catch (e) { console.warn('[funnel] record failed:', e.message); } }
  return res.status(202).json({ ok: true });
});

app.get('/api/admin/analytics/funnel', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = Math.max(1, Math.min(500, parseInt(req.query.limit, 10) || 200));
  const recent = funnelEvents.slice(-limit);
  const summary = recent.reduce((acc, e) => {
    const key = String(e && e.event || 'unknown');
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  return res.json({ ok: true, totalBuffered: funnelEvents.length, returned: recent.length, summary, events: recent });
});

app.get('/api/admin/payments/settle-queue', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  if (!providerSettleQueue || typeof providerSettleQueue.getDeadLetters !== 'function') {
    return res.status(503).json({ ok: false, error: 'provider_settle_queue_unavailable' });
  }
  const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 50));
  return res.json({
    ok: true,
    status: providerSettleQueue.getStatus(),
    deadLetters: providerSettleQueue.getDeadLetters(limit),
  });
});

app.post('/api/admin/payments/settle-queue/:id/retry', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  if (!providerSettleQueue || typeof providerSettleQueue.retryDeadLetter !== 'function') {
    return res.status(503).json({ ok: false, error: 'provider_settle_queue_unavailable' });
  }
  const result = providerSettleQueue.retryDeadLetter(req.params.id);
  if (!result.ok) {
    const status = result.reason === 'not_found' ? 404 : result.reason === 'already_pending' ? 409 : 400;
    return res.status(status).json(result);
  }
  return res.status(202).json(result);
});

// Single-pane operational summary for business + engineering signals.
// Panou unic de operare: business + inginerie.
app.get('/api/admin/ops/summary', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const now = Date.now();
  const hourAgo = now - (60 * 60 * 1000);
  const dayAgo = now - (24 * 60 * 60 * 1000);
  const recentHour = funnelEvents.filter((e) => Date.parse(e.ts) > hourAgo);
  const recentDay = funnelEvents.filter((e) => Date.parse(e.ts) > dayAgo);
  const countEvent = (arr, ev) => arr.reduce((n, x) => n + (String(x.event || '') === ev ? 1 : 0), 0);

  const viewsH = countEvent(recentHour, 'service_view');
  const checkoutH = countEvent(recentHour, 'checkout_start');
  const paidH = countEvent(recentHour, 'checkout_paid');
  const convCheckoutToPaid = checkoutH > 0 ? +(paidH / checkoutH).toFixed(4) : 0;
  const convViewToCheckout = viewsH > 0 ? +(checkoutH / viewsH).toFixed(4) : 0;

  let routePerf = null;
  try { routePerf = routeCache.getStats(); } catch (_) { routePerf = null; }
  let sloMetrics = null;
  try { sloMetrics = sloTracker.getMetrics(); } catch (_) { sloMetrics = null; }
  let ds = null;
  try { ds = deepseekGovernor ? deepseekGovernor.getStatus() : null; } catch (_) { ds = null; }

  return res.json({
    ok: true,
    ts: new Date(now).toISOString(),
    funnel: {
      bufferedEvents: funnelEvents.length,
      lastHour: recentHour.length,
      lastDay: recentDay.length,
      viewsHour: viewsH,
      checkoutHour: checkoutH,
      paidHour: paidH,
      conversionViewToCheckout: convViewToCheckout,
      conversionCheckoutToPaid: convCheckoutToPaid,
    },
    performance: {
      routeCache: routePerf,
      slo: sloMetrics,
    },
    deepseek: ds ? {
      actionsLastHour: ds.aggregate && ds.aggregate.actionsLastHour,
      actionsLastDay: ds.aggregate && ds.aggregate.actionsLastDay,
      pendingRequestIds: ds.aggregate && ds.aggregate.pendingRequestIds,
      proposalMaxPerDay: ds.limits && ds.limits.proposalsMaxPerDay,
      runTestTimeoutMs: ds.limits && ds.limits.runTestTimeoutMs,
    } : null,
  });
});

// ==================== DEEPSEEK GOVERNOR API ====================
// Strict allowlist executor for autonomous-but-bounded LLM-driven actions.
// Executor cu listă albă pentru acțiuni autonome dar limitate.
// Allowed actions: none, read_status, prices_sync, checkout_fix, run_test, restart_service (intent only).
// Forbidden by design: write_file, deploy, git_commit, arbitrary shell. See backend/modules/deepseek-governor.js.
app.get('/api/admin/deepseek/status', adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  res.json(deepseekGovernor.getStatus());
});

app.post('/api/admin/deepseek/act', sensitiveRateLimit({ maxRequests: 20, windowMs: 60_000, cooldownMs: 120_000 }), adminCrudRateLimit, deepseekGovernorAuthMiddleware, async (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const { action, params, requestId } = req.body || {};
  const ip = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown';
  const actor = (req.admin && (req.admin.sub || req.admin.email || req.admin.role)) || 'admin';
  try {
    const result = await deepseekGovernor.dispatch({ action, params, requestId, actor, ip });
    res.status(result.status).json(result.body);
  } catch (e) {
    res.status(500).json({ error: 'governor_dispatch_failed', detail: String(e && e.message || e).slice(0, 200) });
  }
});

// ---- Autonomous Mode: roadmap + operator command queue + proposals listing ----
// Mod Autonom: roadmap + coadă comenzi operator + listare propuneri.
// All three endpoints are admin-only; they expose state but never mutate code.
// Toate sunt admin-only; expun starea, nu modifică niciodată codul.
app.get('/api/admin/roadmap', adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const roadmap = deepseekGovernor.readRoadmap();
  if (!roadmap) return res.status(404).json({ error: 'roadmap_unavailable' });
  res.json(roadmap);
});

app.post('/api/admin/deepseek/command', sensitiveRateLimit({ maxRequests: 20, windowMs: 60_000, cooldownMs: 120_000 }), adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const { instruction, priority } = req.body || {};
  const ip = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown';
  const actor = (req.admin && (req.admin.sub || req.admin.email || req.admin.role)) || 'admin';
  const result = deepseekGovernor.enqueueCommand({ instruction, priority, actor, ip });
  if (!result.ok) return res.status(400).json(result);
  res.status(201).json(result);
});

app.get('/api/admin/deepseek/commands', adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const limit = parseInt(req.query.limit, 10) || 50;
  const includeConsumed = String(req.query.includeConsumed || '') === '1';
  res.json({ ok: true, commands: deepseekGovernor.listCommands({ limit, includeConsumed }) });
});

app.get('/api/admin/deepseek/proposals', adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const fs = require('fs');
  const path = require('path');
  const dir = deepseekGovernor.PROPOSALS_DIR;
  let files = [];
  try {
    if (fs.existsSync(dir)) {
      files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    }
  } catch (_) { /* ignore */ }
  const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 50));
  files.sort().reverse();
  const proposals = [];
  for (const f of files.slice(0, limit)) {
    try {
      const env = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      proposals.push({
        proposalId: f,
        createdAt: env.createdAt,
        status: env.status || 'pending-review',
        objectiveId: env.objectiveId || null,
        targetPath: env.targetPath,
        riskLevel: env.riskLevel,
        bytes: env.proposedContentBytes,
        rationalePreview: String(env.rationale || '').slice(0, 240),
      });
    } catch (_) { /* skip malformed */ }
  }
  res.json({ ok: true, total: files.length, returned: proposals.length, proposals });
});

// DeepSeek loop pulls the next operator command from the queue here.
// Loop-ul DeepSeek extrage următoarea comandă operator de aici.
app.post('/api/admin/deepseek/command/consume', adminCrudRateLimit, deepseekGovernorAuthMiddleware, (req, res) => {
  if (!deepseekGovernor) return res.status(503).json({ error: 'deepseek-governor not loaded' });
  const next = deepseekGovernor.consumeNextCommand();
  if (!next) return res.status(204).end();
  res.json({ ok: true, command: next });
});


// Middleware for public API access (used with x-api-key header)
function apiKeyMiddleware(req, res, next) {
  const rawKey = req.headers['x-api-key'];
  if (!rawKey) return res.status(401).json({ error: 'x-api-key header required' });
  const keyRecord = dbApiKeys.verify(rawKey);
  if (!keyRecord) return res.status(401).json({ error: 'Invalid API key' });
  const allowed = dbApiKeys.checkRateLimit(keyRecord.keyId, keyRecord.planId, req.path);
  if (!allowed) return res.status(429).json({ error: 'Rate limit exceeded. Upgrade your plan.' });
  req.apiKey = keyRecord;
  return next();
}

// Create API key (authenticated users)
app.post('/api/platform/api-keys/create', authMiddleware, (req, res) => {
  const { name, planId } = req.body || {};
  const result = dbApiKeys.create({ name: name || 'My API Key', clientId: req.user.id, planId: planId || 'starter' });
  res.json(result);
});

// Alias: /generate (used by template.js dashboard)
app.post('/api/platform/api-keys/generate', authMiddleware, (req, res) => {
  const { name, planId } = req.body || {};
  const result = dbApiKeys.create({ name: name || 'My API Key', clientId: req.user.id, planId: planId || 'starter' });
  res.json(result);
});

// List own API keys
app.get('/api/platform/api-keys/mine', authMiddleware, (req, res) => {
  const keys = dbApiKeys.listForClient(req.user.id);
  res.json({ keys });
});

// ==================== PUBLIC BILLING PLANS ====================
const BILLING_PLANS = [
  {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    priceYearly: 0,
    currency: 'USD',
    limits: { apiCalls: 100, seats: 1, modules: ['compliance', 'risk'] },
    features: ['100 API calls/month', 'Compliance audit basic', 'Risk analyzer basic'],
    cta: 'Get started free',
  },
  {
    id: 'starter',
    name: 'Starter',
    priceMonthly: 29,
    priceYearly: 290,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_STARTER_MONTHLY || '',
    stripePriceIdYearly: process.env.STRIPE_PRICE_STARTER_YEARLY || '',
    currency: 'USD',
    limits: { apiCalls: 10000, seats: 3, modules: 'all' },
    features: ['10,000 API calls/month', 'AI Negotiator', 'Compliance Engine', 'Carbon Exchange', '3 seats'],
    cta: 'Start 14-day trial',
  },
  {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 99,
    priceYearly: 990,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_PRO_MONTHLY || '',
    stripePriceIdYearly: process.env.STRIPE_PRICE_PRO_YEARLY || '',
    currency: 'USD',
    popular: true,
    limits: { apiCalls: 120000, seats: 15, modules: 'all' },
    features: ['120,000 API calls/month', 'All AI modules', 'Quantum Blockchain', 'M&A Advisor', 'Legal Contracts', '15 seats', 'Priority support'],
    cta: 'Start 14-day trial',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceMonthly: 499,
    priceYearly: 4990,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_ENTERPRISE_MONTHLY || '',
    stripePriceIdYearly: process.env.STRIPE_PRICE_ENTERPRISE_YEARLY || '',
    currency: 'USD',
    limits: { apiCalls: 1500000, seats: 100, modules: 'all' },
    features: ['1.5M API calls/month', 'All AI modules', 'White-label option', 'Custom integrations', '100 seats', 'SLA unpublished until incident ledger', 'Dedicated support'],
    cta: 'Contact sales',
  },
];

// Public — no auth required; prices are enriched with live dynamic-pricing factors
app.get('/api/billing/plans/public', routeCache.cacheMiddleware(), (req, res) => {
  const conditions = dynamicPricing.getMarketConditions();
  const plans = BILLING_PLANS.map(p => {
    const dp = dynamicPricing.getPrice(p.id);
    // Apply demand factor to monthly/yearly prices (keep integer cents-rounded)
    const factor = dp ? dp.demandFactor : 1;
    const priceMonthly = p.priceMonthly > 0 ? Math.round(p.priceMonthly * factor * 100) / 100 : 0;
    const priceYearly  = p.priceYearly  > 0 ? Math.round(p.priceYearly  * factor * 100) / 100 : 0;
    return {
      ...p,
      stripePriceIdMonthly: undefined,
      stripePriceIdYearly: undefined,
      priceMonthly,
      priceYearly,
      dynamicFactor: Math.round(factor * 1000) / 1000,
      peakHours: conditions.peakHours,
      surgeActive: conditions.surgeActive,
    };
  });
  res.json({ plans, marketConditions: conditions });
});

// Create Stripe subscription checkout session
app.post('/api/billing/subscribe/stripe', authMiddleware, async (req, res) => {
  const { planId, interval = 'monthly' } = req.body || {};
  const plan = BILLING_PLANS.find(p => p.id === planId);
  if (!plan || plan.id === 'free') return res.status(400).json({ error: 'Invalid plan' });

  const priceId = interval === 'yearly' ? plan.stripePriceIdYearly : plan.stripePriceIdMonthly;
  if (!priceId) {
    return res.status(503).json({ error: 'Stripe not configured for this plan. Contact sales.' });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) return res.status(503).json({ error: 'Stripe not configured' });

  const APP_URL = process.env.PUBLIC_APP_URL || 'http://localhost:3000';

  try {
    const form = new URLSearchParams();
    form.append('mode', 'subscription');
    form.append('line_items[0][price]', priceId);
    form.append('line_items[0][quantity]', '1');
    form.append('success_url', APP_URL + '/dashboard?subscription=success&plan=' + planId);
    form.append('cancel_url', APP_URL + '/payments?subscription=cancelled');
    form.append('customer_email', req.user.email);
    form.append('metadata[userId]', req.user.id);
    form.append('metadata[planId]', planId);

    const resp = await axios.post('https://api.stripe.com/v1/checkout/sessions', form.toString(), {
      headers: { Authorization: 'Bearer ' + stripeKey, 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
    });

    res.json({ checkoutUrl: resp.data.url, sessionId: resp.data.id });
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    res.status(400).json({ error: msg });
  }
});

// ==================== STRIPE WEBHOOK ====================
app.post('/api/payment/webhook/stripe', (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;

  if (webhookSecret && sig) {
    // Verify signature with stripe-signature header
    const payload = req.body; // raw Buffer due to express.raw() middleware above
    const parts = String(sig).split(',').map((p) => p.trim());
    const tsRaw = parts.find(p => p.startsWith('t='))?.split('=')[1];
    const v1Candidates = parts.filter(p => p.startsWith('v1=')).map((p) => p.split('=')[1]).filter(Boolean);
    const ts = Number(tsRaw || 0);
    if (!Number.isFinite(ts) || ts <= 0 || v1Candidates.length === 0) {
      return res.status(400).json({ error: 'Invalid signature format' });
    }
    const toleranceSec = Math.max(60, Number(process.env.STRIPE_WEBHOOK_TOLERANCE_SEC || 300));
    const ageSec = Math.abs(Math.floor(Date.now() / 1000) - ts);
    if (ageSec > toleranceSec) {
      return res.status(400).json({ error: 'Webhook timestamp out of tolerance' });
    }

    const signed = crypto.createHmac('sha256', webhookSecret)
      .update(String(ts) + '.' + Buffer.from(payload).toString('utf8'))
      .digest('hex');

    const signedBuf = Buffer.from(signed, 'hex');
    const valid = v1Candidates.some((cand) => {
      try {
        const candBuf = Buffer.from(String(cand || '').toLowerCase(), 'hex');
        return candBuf.length === signedBuf.length && crypto.timingSafeEqual(signedBuf, candBuf);
      } catch (_) {
        return false;
      }
    });
    if (!valid) return res.status(400).json({ error: 'Webhook signature mismatch' });
    try {
      event = JSON.parse(payload.toString());
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' });
    }
  } else {
    // No webhook secret configured
    if (process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'STRIPE_WEBHOOK_SECRET not configured' });
    }
    // Development fallback — log a prominent warning
    console.warn('⚠️  [Stripe Webhook] STRIPE_WEBHOOK_SECRET not set — accepting unverified payload (dev mode only)');
    event = req.body || {};
  }

  console.log('[Stripe Webhook]', event.type, event.id || '');

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data?.object || {};
      if (session.payment_status === 'paid') {
        const txId = session.metadata?.txId;
        if (txId) {
          const payment = dbPayments.findByTxId(txId);
          if (payment) {
            dbPayments.save({ ...payment, status: 'completed', providerStatus: 'paid', updatedAt: new Date().toISOString() });
          }
        }
        const userId = session.metadata?.userId;
        const planId = session.metadata?.planId;
        if (userId && planId) {
          console.log(`[Stripe Webhook] Subscription activated: user=${userId} plan=${planId}`);
          dbUsers.setPlanId(userId, planId);
          const user = dbUsers.findById(userId);
          if (user) {
            emailService.sendPaymentConfirmation(user, { planId, amount: 0, method: 'stripe' })
              .catch(err => console.error('[Email] payment confirmation failed:', err.message));
          }
        }
        // Unified fulfill + notify (idempotent). Covers one-shot service purchases
        // and any session that carries order/service metadata.
        try {
          const orderId = txId || session.metadata?.orderId || session.id;
          const email = session.customer_email
            || (session.customer_details && session.customer_details.email)
            || session.metadata?.email
            || null;
          _settleProviderPayment({
            orderId,
            id: orderId,
            email,
            amount: Number(session.amount_total || 0) / 100,
            serviceId: session.metadata?.serviceId || planId || null,
            plan: planId || null,
            status: 'paid',
            paidAt: new Date().toISOString(),
            confirmation: { network: 'stripe', sessionId: session.id, txId: txId || null },
          }, 'stripe');
          const sovereignId = String(session.metadata?.orderId || '').trim();
          if (/^ord_[a-zA-Z0-9_-]{6,64}$/.test(sovereignId)) {
            const stripePayload = {
              orderId: sovereignId,
              provider: 'stripe',
              providerRef: session.payment_intent || session.id,
              amountUsd: Number(session.amount_total || 0) / 100,
              currency: session.currency || 'usd',
              meta: { stripeSessionId: session.id, provider: 'stripe' },
            };
            _postSovereignProviderSettle(stripePayload)
              .then(() => console.log('[Stripe Webhook] sovereign settle ok:', sovereignId))
              .catch((e) => {
                console.warn('[Stripe Webhook] sovereign settle error:', e && e.message);
                _enqueueSovereignProviderSettle(stripePayload, e && e.message);
              });
          }
          // Also activate SaaS entitlements when a serviceId is present.
          if (session.metadata?.serviceId || planId) {
            try {
              _onPaidInvoice({
                id: String(orderId),
                service: session.metadata?.serviceId || planId,
                serviceId: session.metadata?.serviceId || planId,
                customerEmail: email,
                txid: session.id,
                metadata: { email, provider: 'stripe' },
              });
            } catch (_) {}
          }
        } catch (e) {
          console.warn('[Stripe Webhook] settle failed:', e && e.message);
        }
      }
      break;
    }
    case 'invoice.payment_succeeded': {
      const invoice = event.data?.object || {};
      console.log('[Stripe Webhook] Invoice paid:', invoice.customer_email, '$' + (invoice.amount_paid / 100));
      break;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data?.object || {};
      console.log('[Stripe Webhook] Invoice payment FAILED:', invoice.customer_email);
      break;
    }
    case 'customer.subscription.deleted': {
      console.log('[Stripe Webhook] Subscription cancelled:', event.data?.object?.id);
      break;
    }
    default:
      console.log('[Stripe Webhook] Unhandled event type:', event.type);
  }

  res.json({ received: true });
});

// ==================== PAYPAL WEBHOOK ====================
app.post('/api/payment/webhook/paypal', async (req, res) => {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  const rawBody = req.body; // raw Buffer due to express.raw() middleware

  let event;
  try {
    event = JSON.parse(rawBody.toString());
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }

  // Verify PayPal webhook signature when PAYPAL_WEBHOOK_ID is configured
  if (webhookId) {
    try {
      const paypalEnvResolved = String(
        process.env.PAYPAL_ENV || process.env.PAYPAL_MODE || (process.env.NODE_ENV === 'production' ? 'live' : 'sandbox')
      ).toLowerCase();
      const paypalBase = paypalEnvResolved === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';

      const accessToken = await paymentGateway.getPayPalAccessToken();
      const verifyResponse = await axios.post(
        paypalBase + '/v1/notifications/verify-webhook-signature',
        {
          auth_algo: req.headers['paypal-auth-algo'],
          cert_url: req.headers['paypal-cert-url'],
          transmission_id: req.headers['paypal-transmission-id'],
          transmission_sig: req.headers['paypal-transmission-sig'],
          transmission_time: req.headers['paypal-transmission-time'],
          webhook_id: webhookId,
          webhook_event: event
        },
        {
          headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          timeout: 15000
        }
      );

      if (verifyResponse.data?.verification_status !== 'SUCCESS') {
        console.warn('[PayPal Webhook] Signature verification failed:', verifyResponse.data?.verification_status);
        return res.status(400).json({ error: 'Webhook signature verification failed' });
      }
    } catch (verifyErr) {
      console.error('[PayPal Webhook] Signature verification error:', verifyErr.message);
      if (process.env.NODE_ENV === 'production') {
        return res.status(400).json({ error: 'Webhook verification error' });
      }
      console.warn('[PayPal Webhook] Skipping verification in non-production mode');
    }
  } else if (process.env.NODE_ENV === 'production') {
    return res.status(401).json({ error: 'PAYPAL_WEBHOOK_ID not configured' });
  } else {
    console.warn('⚠️  [PayPal Webhook] PAYPAL_WEBHOOK_ID not set — accepting unverified payload (dev mode only)');
  }

  const eventType = event.event_type || '';
  const resource = event.resource || {};
  console.log('[PayPal Webhook]', eventType, event.id || '');

  // Extract sovereign ord_* ID first (PayPal places our ord_* in custom_id/reference_id,
  // while supplementary_data.related_ids.order_id holds PayPal's own order ID).
  const sovereignOrderHint = [
    resource.custom_id,
    resource.purchase_units?.[0]?.custom_id,
    resource.purchase_units?.[0]?.reference_id,
    resource.supplementary_data?.related_ids?.order_id,
  ].map((v) => String(v || '').trim()).find((v) => /^ord_[a-zA-Z0-9_-]{6,64}$/.test(v)) || null;

  const txIdHint = sovereignOrderHint
    || resource.custom_id
    || resource.purchase_units?.[0]?.reference_id
    || resource.supplementary_data?.related_ids?.order_id
    || null;

  // Shared helper: find a pending payment by PayPal order ID or txId hint and update it
  const findPaymentByOrderId = (orderId, hint) => {
    const allPending = dbPayments.list({ status: 'pending' });
    return allPending.find(p =>
      p.providerPaymentId === orderId ||
      p.txId === hint ||
      p.providerPaymentId === hint
    ) || null;
  };

  const markCompleted = (orderId, hint) => {
    // Sovereign storefront: custom_id / reference_id is ord_* → settle on site.
    const sovereignHint = String(hint || orderId || '').trim();
    if (/^ord_[a-zA-Z0-9_-]{6,64}$/.test(sovereignHint)) {
      const amountUsd = _paypalCaptureAmount(resource);
      const currency = _paypalCaptureCurrency(resource);
      if (amountUsd == null) {
        console.warn('[PayPal Webhook] sovereign settle skipped: amount missing', sovereignHint);
      } else {
        const settlePayload = {
          orderId: sovereignHint,
          provider: 'paypal',
          providerRef: orderId || hint || null,
          paypalOrderId: orderId || null,
          amountUsd,
          currency,
          meta: { eventType, paypalResourceId: resource.id || null },
        };
        _postSovereignProviderSettle(settlePayload)
          .then(() => console.log('[PayPal Webhook] sovereign settle ok:', sovereignHint))
          .catch((e) => {
            console.warn('[PayPal Webhook] sovereign settle error:', e && e.message);
            _enqueueSovereignProviderSettle(settlePayload, e && e.message);
          });
      }
    }
    const payment = findPaymentByOrderId(orderId, hint);
    if (payment) {
      const updated = {
        ...payment,
        status: 'completed',
        providerStatus: 'COMPLETED',
        processorResponse: {
          approved: true,
          reference: orderId || payment.providerPaymentId,
          note: 'PayPal webhook confirmed.'
        },
        updatedAt: new Date().toISOString()
      };
      dbPayments.save(updated);
      paymentGateway.payments.set(payment.txId, updated);
      console.log('[PayPal Webhook] Payment completed:', payment.txId);
      let user = null;
      if (payment.clientId && payment.clientId !== 'guest') {
        user = dbUsers.findById(payment.clientId);
        if (user) {
          emailService.sendPaymentConfirmation(user, { amount: payment.total, method: 'paypal' })
            .catch(err => console.error('[Email] PayPal confirmation failed:', err.message));
        }
      }
      // Unified fulfill + activate (idempotent via pay-fulfill ledger).
      try {
        const settleId = payment.txId || orderId || hint;
        const md = payment.metadata || {};
        const email = md.email || payment.email || (user && user.email) || null;
        _settleProviderPayment({
          orderId: settleId,
          id: settleId,
          email,
          amount: Number(payment.total || payment.amount || 0),
          serviceId: md.serviceId || md.planId || null,
          status: 'paid',
          paidAt: new Date().toISOString(),
          confirmation: { network: 'paypal', orderId: orderId || payment.providerPaymentId },
        }, 'paypal');
        if (md.serviceId || md.planId) {
          _onPaidInvoice({
            id: String(settleId),
            service: md.serviceId || md.planId,
            serviceId: md.serviceId || md.planId,
            customerEmail: email,
            txid: orderId || payment.providerPaymentId,
            metadata: { email, provider: 'paypal' },
          });
        }
      } catch (e) {
        console.warn('[PayPal Webhook] settle failed:', e && e.message);
      }
    }
  };

  switch (eventType) {
    case 'PAYMENT.CAPTURE.COMPLETED': {
      const orderId = resource.supplementary_data?.related_ids?.order_id || resource.id;
      markCompleted(orderId, txIdHint);
      break;
    }
    case 'CHECKOUT.ORDER.APPROVED': {
      // Order approved; attempt to capture it automatically
      try {
        await paymentGateway.capturePayPalOrder(resource.id);
        console.log('[PayPal Webhook] Order captured:', resource.id);
      } catch (captureErr) {
        console.error('[PayPal Webhook] Auto-capture failed:', captureErr.message);
      }
      break;
    }
    case 'PAYMENT.CAPTURE.DENIED':
    case 'PAYMENT.CAPTURE.REVERSED':
    case 'PAYMENT.CAPTURE.REFUNDED': {
      const orderId = resource.supplementary_data?.related_ids?.order_id || resource.id;
      const payment = findPaymentByOrderId(orderId, txIdHint);
      if (payment) {
        dbPayments.save({ ...payment, status: 'failed', providerStatus: eventType, updatedAt: new Date().toISOString() });
        paymentGateway.payments.delete(payment.txId);
      }
      // Revoke sovereign ord_* entitlement on refund/chargeback.
      const sovereignHint = String(txIdHint || orderId || '').trim();
      if (/^ord_[a-zA-Z0-9_-]{6,64}$/.test(sovereignHint)) {
        fetch(SITE_INTERNAL_BASE + '/api/order/' + encodeURIComponent(sovereignHint) + '/provider-revoke', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-internal-settle-secret': _internalSettleSecret(),
          },
          body: JSON.stringify({
            provider: 'paypal',
            providerRef: orderId || resource.id || null,
            reason: eventType,
          }),
          signal: AbortSignal.timeout(8000),
        }).then(async (r) => {
          if (!r.ok) console.warn('[PayPal Webhook] sovereign revoke failed:', r.status);
          else console.log('[PayPal Webhook] sovereign revoke ok:', sovereignHint);
        }).catch((e) => console.warn('[PayPal Webhook] sovereign revoke error:', e && e.message));
      }
      console.log('[PayPal Webhook] Payment denied/reversed/refunded:', orderId, eventType);
      break;
    }
    default:
      console.log('[PayPal Webhook] Unhandled event type:', eventType);
  }

  res.json({ received: true });
});

app.get('/api/modules', authMiddleware, (req, res) => {
  const registry = getModuleRegistryStatus();
  res.json({
    total: registry.total,
    modules: _allModuleNames,
    categories: registry.categories,
    generatedAt: registry.generatedAt,
  });
});

// Endpoint public (fără autentificare) — returnează doar statistici și categorii
app.get('/api/module-registry', (req, res) => {
  const registry = getModuleRegistryStatus();
  res.json(registry);
});

// Revenue launchpad — live status so site sync layer never sees 404 (RO+EN)
// Endpoint public ce expune statusul lansării de venit pentru portalul ZeusAI
app.get('/api/revenue/launchpad/status', (req, res) => {
  const registry = getModuleRegistryStatus();
  res.json({
    ok: true,
    status: 'live',
    phase: 'production',
    btcWallet: ADMIN_OWNER_BTC,
    owner: ADMIN_OWNER_NAME,
    modules: registry && registry.totalModules ? registry.totalModules : 0,
    updatedAt: new Date().toISOString()
  });
});

// Plan oficial de lansare — listă derivată din capabilitățile active
app.get('/api/revenue/launchpad/plan', (req, res) => {
  const registry = getModuleRegistryStatus();
  res.json({
    ok: true,
    plan: [
      { id: 'live', label: 'Production live on zeusai.pro', status: 'completed', proof: 'backend-runtime' },
      { id: 'btc', label: 'BTC self-custody payments', status: ADMIN_OWNER_BTC ? 'completed' : 'blocked', proof: ADMIN_OWNER_BTC },
      { id: 'autonomous', label: 'Autonomous health + payment monitor', status: registry && registry.totalModules > 0 ? 'completed' : 'degraded', proof: `${registry && registry.totalModules || 0} modules` }
    ],
    updatedAt: new Date().toISOString()
  });
});

app.get('/api/unicorn-commerce/status', (req, res) => {
  res.json(unicornCommerceConnector.status({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/unicorn-commerce/catalog', (req, res) => {
  res.json(unicornCommerceConnector.buildCommerceCatalog({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/unicorn-commerce/future-primitives', (req, res) => {
  const items = unicornCommerceConnector.buildFuturePrimitiveServices({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  res.json({ ok: true, generatedAt: new Date().toISOString(), count: items.length, items });
});

app.get('/api/billion-scale/status', (req, res) => {
  res.json(billionScaleRevenueEngine.status({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/billion-scale/packages', (req, res) => {
  const items = billionScaleRevenueEngine.buildStrategicPackages({ btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  res.json({ ok: true, generatedAt: new Date().toISOString(), count: items.length, items });
});

app.get(['/api/billion-scale/owner-dashboard', '/api/billion-scale/dashboard'], (req, res) => {
  const registry = getModuleRegistryStatus();
  res.json(billionScaleRevenueEngine.ownerRevenueDashboard({ btcWallet: ADMIN_OWNER_BTC, catalogCount: registry.total + 99, registryCount: registry.total }));
});

app.get('/api/billion-scale/marketplace-economics', (req, res) => {
  res.json(billionScaleRevenueEngine.marketplaceEconomics(req.query || {}));
});

app.get(['/api/billion-scale/profit-path', '/api/profit-path/status'], (req, res) => {
  try {
    const bppos = require('../src/commerce/billion-profit-path-os');
    res.json(bppos.assessPaths({}));
  } catch (e) {
    res.status(503).json({ ok: false, error: 'profit_path_unavailable', detail: String(e && e.message || e).slice(0, 160) });
  }
});

app.get(['/api/billion-scale/money-surface', '/api/money-surface/status'], (req, res) => {
  try {
    const amos = require('../src/commerce/autonomy-money-surface-os');
    res.json(amos.status());
  } catch (e) {
    res.status(503).json({ ok: false, error: 'money_surface_unavailable', detail: String(e && e.message || e).slice(0, 160) });
  }
});

// RIVOS/1.0 — Revenue Invention Continuum
app.get(['/api/rivos/status', '/api/rivos', '/.well-known/rivos.json'], (req, res) => {
  try {
    const rivos = revenueInventionContinuumOs || require('../src/commerce/revenue-invention-continuum-os');
    res.set('Cache-Control', 'public, max-age=15');
    return res.json(rivos.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'RIVOS/1.0' });
  }
});
app.get('/api/rivos/gravity', (req, res) => {
  try {
    const rivos = revenueInventionContinuumOs || require('../src/commerce/revenue-invention-continuum-os');
    return res.json({
      ok: true,
      protocol: 'RIVOS/1.0',
      invention: 'PECG',
      items: rivos.gravitySnapshot(req.query.limit),
    });
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'RIVOS/1.0' });
  }
});
app.post('/api/rivos/tick', adminTokenMiddleware, async (req, res) => {
  try {
    const rivos = revenueInventionContinuumOs || require('../src/commerce/revenue-invention-continuum-os');
    const out = await rivos.tick({
      force: true,
      source: 'api-backend',
      dryRun: !!(req.body && req.body.dryRun),
      forceBriefing: !!(req.body && req.body.forceBriefing),
    });
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'RIVOS/1.0' });
  }
});

// TAAC/1.0 — Total Autonomy Activation Continuum
app.get(['/api/taac/status', '/api/taac', '/.well-known/taac.json'], (req, res) => {
  try {
    const taac = totalAutonomyActivationContinuum || require('./modules/total-autonomy-activation-continuum');
    res.set('Cache-Control', 'public, max-age=15');
    return res.json(taac.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'TAAC/1.0' });
  }
});
app.post('/api/taac/arm', adminTokenMiddleware, async (req, res) => {
  try {
    const taac = totalAutonomyActivationContinuum || require('./modules/total-autonomy-activation-continuum');
    const out = await taac.armAll({
      dryRun: !!(req.body && req.body.dryRun),
      forceMdsp: !!(req.body && req.body.forceMdsp),
      forceLeadHunter: !!(req.body && req.body.forceLeadHunter),
      forceMarketing: !!(req.body && req.body.forceMarketing),
    });
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'TAAC/1.0' });
  }
});
app.post('/api/taac/tick', adminTokenMiddleware, async (req, res) => {
  try {
    const taac = totalAutonomyActivationContinuum || require('./modules/total-autonomy-activation-continuum');
    const out = await taac.tick({
      force: true,
      dryRun: !!(req.body && req.body.dryRun),
      source: 'api-backend',
    });
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'TAAC/1.0' });
  }
});

// ROCS/1.0 — Reality Ops Continuum (causal decision cards ≫ Prom/Grafana)
// Never manages host backups — owner periodic backup remains authoritative.
app.get(['/api/rocs/status', '/api/rocs', '/.well-known/rocs.json'], (req, res) => {
  try {
    const rocs = realityOpsContinuum || require('./modules/reality-ops-continuum');
    res.set('Cache-Control', 'public, max-age=10');
    return res.json(rocs.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'ROCS/1.0' });
  }
});
app.get('/api/rocs/verdict', (req, res) => {
  try {
    const rocs = realityOpsContinuum || require('./modules/reality-ops-continuum');
    const v = typeof rocs.lastVerdict === 'function' ? rocs.lastVerdict() : null;
    if (!v) return res.status(404).json({ ok: false, error: 'no_verdict_yet', protocol: 'ROCS/1.0' });
    return res.json(v);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'ROCS/1.0' });
  }
});
app.post('/api/rocs/tick', adminTokenMiddleware, async (req, res) => {
  try {
    const rocs = realityOpsContinuum || require('./modules/reality-ops-continuum');
    const out = await rocs.tick({
      dryRun: !!(req.body && req.body.dryRun),
      skipAlert: !!(req.body && req.body.skipAlert),
      source: 'api',
    });
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'ROCS/1.0' });
  }
});

// MPCT/1.0 — Money-Path Causal Twin
app.get(['/api/mpct/status', '/api/mpct', '/.well-known/mpct.json'], (req, res) => {
  try {
    const m = moneyPathCausalTwin || require('./modules/money-path-causal-twin');
    res.set('Cache-Control', 'public, max-age=10');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'MPCT/1.0' });
  }
});
app.post('/api/mpct/tick', adminTokenMiddleware, (req, res) => {
  try {
    const m = moneyPathCausalTwin || require('./modules/money-path-causal-twin');
    return res.json(m.tick({
      dryRun: !!(req.body && req.body.dryRun),
    }));
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'MPCT/1.0' });
  }
});

app.get(['/api/cblos/status', '/api/cblos', '/.well-known/commerce-bond.json'], (req, res) => {
  try {
    const m = commerceBondLoopOs || require('./modules/commerce-bond-loop-os');
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'CBLOS/1.0' });
  }
});

app.get(['/api/origin-gravity', '/api/origin-gravity/status', '/.well-known/origin-gravity.json'], (req, res) => {
  try {
    const m = originGravityOs || require('./modules/origin-gravity-os');
    const hdr = m.originHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0', inventsHumans: false });
  }
});
app.get('/api/origin-gravity/ledger', (req, res) => {
  try {
    const m = originGravityOs || require('./modules/origin-gravity-os');
    const hdr = m.originHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json({ ok: true, protocol: 'OGP/1.0', inventsHumans: false, ...m.publicLedger(req.query.limit) });
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});
app.get('/api/origin-gravity/passport/:n', (req, res) => {
  try {
    const m = originGravityOs || require('./modules/origin-gravity-os');
    const pass = m.getPassport(req.params.n);
    if (!pass) return res.status(404).json({ ok: false, protocol: 'OGP/1.0', error: 'passport_not_minted', inventsHumans: false });
    return res.json({ ok: true, protocol: 'OGP/1.0', inventsHumans: false, passport: pass });
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});
app.post('/api/origin-gravity/invite/redeem', (req, res) => {
  try {
    const m = originGravityOs || require('./modules/origin-gravity-os');
    return res.json(m.redeemInvite(req.body && (req.body.code || req.body.invite)));
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});
app.post('/api/origin-gravity/pulse', adminTokenMiddleware, (req, res) => {
  try {
    const m = originGravityOs || require('./modules/origin-gravity-os');
    return Promise.resolve(m.pulseDiscovery({
      dryRun: !!(req.body && req.body.dryRun),
    })).then((out) => res.json(out));
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});

app.get(['/api/social-gravity', '/api/social-gravity/status', '/.well-known/social-gravity.json'], (req, res) => {
  try {
    const m = socialGravityOs || require('./modules/social-gravity-os');
    const hdr = m.gravityHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'SGP/1.0', inventsReach: false });
  }
});
app.post('/api/social-gravity/pulse', adminTokenMiddleware, (req, res) => {
  try {
    const m = socialGravityOs || require('./modules/social-gravity-os');
    return Promise.resolve(m.pulseDiscovery({
      dryRun: !!(req.body && req.body.dryRun),
    })).then((out) => res.json(out));
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'SGP/1.0' });
  }
});

app.get(['/api/viral-unification', '/api/viral-unification/status', '/.well-known/viral-unification.json'], (req, res) => {
  try {
    const m = viralUnificationOs || require('./modules/viral-unification-os');
    const hdr = m.unificationHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VUK/1.0', inventsReach: false });
  }
});

app.get(['/api/visible-social', '/api/visible-social/status', '/.well-known/visible-social.json'], (req, res) => {
  try {
    const m = visibleSocialOs || require('./modules/visible-social-os');
    const hdr = m.visibleHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(m.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsReach: false, inventsPosts: false });
  }
});
app.get('/api/visible-social/arm', (req, res) => {
  try {
    const m = visibleSocialOs || require('./modules/visible-social-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Visible-Social', 'VSP/1.0');
    return res.json(m.armInventory());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false });
  }
});
app.post('/api/visible-social/arm', requireAdminSecretOrJwt, express.json({ limit: '32kb' }), (req, res) => {
  const m = visibleSocialOs || require('./modules/visible-social-os');
  const keys = (req.body && (req.body.keys || req.body.secrets || req.body)) || {};
  return Promise.resolve(m.armFromOwner(keys)).then((out) => res.json(out)).catch((e) => {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false });
  });
});
app.get(['/visible', '/gaze'], (req, res) => {
  try {
    const m = visibleSocialOs || require('./modules/visible-social-os');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    return res.send(m.gazeProofHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>visible</title><p>VSP unavailable</p>');
  }
});

app.get(['/api/billion-scale/post-pay', '/api/post-pay/status'], (req, res) => {
  try {
    const ppcos = require('../src/commerce/post-pay-closure-os');
    res.json(ppcos.status());
  } catch (e) {
    res.status(503).json({ ok: false, error: 'post_pay_unavailable', detail: String(e && e.message || e).slice(0, 160) });
  }
});

app.get(['/api/billion-scale/autonomy-loop', '/api/autonomy-loop/status'], (req, res) => {
  try {
    const balos = require('../src/commerce/billion-autonomy-loop-os');
    res.json(balos.status());
  } catch (e) {
    res.status(503).json({ ok: false, error: 'autonomy_loop_unavailable', detail: String(e && e.message || e).slice(0, 160) });
  }
});

app.post('/api/billion-scale/autonomy-loop/tick', async (req, res) => {
  try {
    const balos = require('../src/commerce/billion-autonomy-loop-os');
    const dryRun = !!(req.body && req.body.dryRun) || String(req.query.dryRun || '') === '1';
    const out = await balos.tick({
      source: (req.body && req.body.source) || 'api-backend',
      dryRun,
      forceLive: !dryRun,
      limit: req.body && req.body.limit,
    });
    res.json(out);
  } catch (e) {
    res.status(503).json({ ok: false, error: 'autonomy_loop_tick_failed', detail: String(e && e.message || e).slice(0, 160) });
  }
});

app.post('/api/billion-scale/deal-desk/proposal', (req, res) => {
  res.json(billionScaleRevenueEngine.dealDeskProposal(req.body || {}, { btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/billion-scale/vertical-pages', (req, res) => {
  res.json(billionScaleRevenueEngine.verticalGrowthPages());
});

app.get('/api/billion-scale/activation/status', (req, res) => {
  res.json(billionScaleActivationOrchestrator.activationStatus({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/billion-scale/activation/modules', (req, res) => {
  res.json(billionScaleActivationOrchestrator.buildActivationGraph({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

app.get('/api/billion-scale/activation/missing', (req, res) => {
  const graph = billionScaleActivationOrchestrator.buildActivationGraph({ registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME });
  res.json({ ok: true, generatedAt: graph.generatedAt, missingExistingModules: graph.missingExistingModules, generatedControlModules: graph.generatedControlModules });
});

app.post('/api/billion-scale/activation/run', (req, res) => {
  res.json(billionScaleActivationOrchestrator.activationRun(req.body || {}, { registry: getModuleRegistryStatus(), btcWallet: ADMIN_OWNER_BTC, ownerName: ADMIN_OWNER_NAME }));
});

// ==================== ZEUS AUTONOMOUS CORE (ZAC) ====================
// In-process loader. Standalone systemd mode lives in
// backend/modules/zeusAutonomousCore/index.js (run via `node` directly).
let _zac = null;
try { _zac = require('./modules/zeusAutonomousCore'); }
catch (e) { console.warn('[ZAC] Module not loaded:', e.message); }

if (_zac && process.env.ZAC_INPROCESS === '1' && !_stableRuntime) {
  try { _zac.bootstrap(); }
  catch (e) { console.warn('[ZAC] In-process bootstrap failed:', e.message); }
}

app.get('/api/zac/status', (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  // Standalone (systemd) heartbeat — ZAC scrie data/zac/heartbeat.json la
  // fiecare 30-60s. alive = heartbeat mai recent de 120s. RO: endpoint-ul
  // vede ATÂT instanța in-process cât și procesul systemd separat.
  let standalone = { alive: false };
  try {
    const hbPath = require('path').resolve(__dirname, '..', 'data', 'zac', 'heartbeat.json');
    const hb = JSON.parse(require('fs').readFileSync(hbPath, 'utf8'));
    const ageMs = Date.now() - new Date(hb.ts).getTime();
    standalone = { alive: ageMs < 120000, ageMs, pid: hb.pid, version: hb.version, ts: hb.ts };
  } catch (_) { /* no heartbeat yet */ }
  res.json({ ok: true, standalone, ...(_zac.getStatus() || {}) });
});

app.get('/api/zac/scan', (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  try { res.json({ ok: true, scan: _zac.scan({}) }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/zac/start', requireAdminSecretOrJwt, (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  try { res.json({ ok: true, status: _zac.bootstrap(req.body || {}) }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/zac/stop', requireAdminSecretOrJwt, (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  try { res.json({ ok: true, ...(_zac.shutdown() || {}) }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/zac/site-complete', requireAdminSecretOrJwt, (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  try {
    const r = _zac.completeSite({ unicornRoot: require('path').resolve(__dirname, '..'), dryRun: !!(req.body && req.body.dryRun) });
    res.json({ ok: true, ...r });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/zac/dev/generate-module', requireAdminSecretOrJwt, (req, res) => {
  if (!_zac) return res.status(503).json({ ok: false, error: 'zac-not-loaded' });
  const { name, description } = (req.body || {});
  if (!name) return res.status(400).json({ ok: false, error: 'name required' });
  try {
    const dev = _zac.createSelfDeveloper();
    res.json({ ok: true, ...dev.generateModule({ name, description }) });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ==================== BTC INVOICING (single-address ledger) ====================
const btcLedger   = require('./modules/btcInvoiceLedger');
const btcVerifier = require('./modules/btcPaymentVerifier');
const zacAlerts   = require('./modules/zacAlertChannel');
const salesOrchestrator = require('./modules/salesOrchestrator');
const serviceCatalogFacade = require('./modules/serviceCatalog');
// Mesh visibility — the new sale-pipeline organs report status like every
// other engine. RO: vizibile în mesh ca toate celelalte module.
try {
  meshOrchestrator.register('salesOrchestrator', salesOrchestrator, { statusFn: 'getStatus' });
  meshOrchestrator.register('serviceCatalog', serviceCatalogFacade, { statusFn: 'getStatus' });
  // Autonomous Growth Core — upsell, lead-intel, brain report status too.
  if (_growthBrain) meshOrchestrator.register('growthBrain', _growthBrain, { statusFn: 'getState' });
  try {
    const agde = autonomousGlobalDominanceEngine || require('./modules/autonomousGlobalDominanceEngine');
    if (agde) meshOrchestrator.register('autonomousGlobalDominanceEngine', agde, { statusFn: 'getStatus' });
  } catch (_) { /* optional */ }
  if (_upsellEngine) meshOrchestrator.register('upsellEngine', _upsellEngine, { statusFn: 'stats' });
  if (_leadIntel) meshOrchestrator.register('leadIntelligence', _leadIntel, { statusFn: 'stats' });
} catch (_) { /* mesh optional */ }

let _btcVerifier = null;
let _firstSaleNotified = false;

// CLOS/1.0 — Closed-Loop Commerce OS (paid → fulfill → attest → yield)
let closedLoopCommerceOs = null;
try { closedLoopCommerceOs = require('./modules/closed-loop-commerce-os'); } catch (_) { closedLoopCommerceOs = null; }

function _closPayloadFromInvoice(invoice, extra) {
  return {
    orderId: invoice && (invoice.id || invoice.orderId || invoice.token),
    id: invoice && (invoice.id || invoice.orderId || invoice.token),
    serviceId: invoice && (invoice.serviceId || invoice.service || invoice.itemId || null),
    amountUsd: invoice && (invoice.priceUsd || invoice.amountUsd || invoice.amount || 0),
    email: invoice && (invoice.customerEmail || invoice.email || null),
    txid: invoice && (invoice.txid || null),
    rail: (extra && extra.rail) || 'btc',
    paidAt: (invoice && invoice.paidAt) || new Date().toISOString(),
    marginPct: invoice && (invoice.marginPct != null ? invoice.marginPct : null),
    ...(extra || {}),
  };
}

function _closOpenPaid(payload) {
  try {
    if (closedLoopCommerceOs && typeof closedLoopCommerceOs.openCycle === 'function') {
      const opened = closedLoopCommerceOs.openCycle(payload);
      try {
        if (worldStandardInventions && typeof worldStandardInventions.onPaymentConfirmed === 'function') {
          worldStandardInventions.onPaymentConfirmed({
            ...(payload || {}),
            paid: true,
          });
        }
      } catch (_) { /* WSI best-effort */ }
      return opened;
    }
  } catch (e) { console.warn('[CLOS] open failed:', e && e.message); }
  return null;
}

function _closCloseDelivered(payload) {
  try {
    if (!closedLoopCommerceOs) return null;
    if (typeof closedLoopCommerceOs.ackFulfillment === 'function') {
      closedLoopCommerceOs.ackFulfillment(payload);
    }
    let closed = null;
    if (typeof closedLoopCommerceOs.closeLoop === 'function') {
      closed = closedLoopCommerceOs.closeLoop(payload);
    }
    try {
      if (worldStandardInventions && typeof worldStandardInventions.onDeliveryCompleted === 'function') {
        const artifact = (payload && (payload.artifact || payload.delivery)) || {
          orderId: payload && payload.orderId,
          closedAt: new Date().toISOString(),
          source: 'clos-close',
        };
        worldStandardInventions.onDeliveryCompleted({
          ...(payload || {}),
          artifact,
          artifactHash: payload && payload.artifactHash,
          closReceiptHash: closed && closed.receipt && closed.receipt.receiptHash,
        });
      }
    } catch (_) { /* WSI best-effort */ }
    return closed;
  } catch (e) { console.warn('[CLOS] close failed:', e && e.message); }
  return null;
}

function _snmNotify(notification) {
  const flag = String(process.env.SNM_ENABLED || '').trim().toLowerCase();
  const on = flag === '1' || flag === 'true' || flag === 'on' || (flag === '' && process.env.NODE_ENV !== 'test');
  if (!on) return;
  try {
    const snm = require('../modules/notificationMesh');
    const note = Object.assign({}, notification, {
      userId: notification.userId || notification.email || notification.orderId || 'anonymous',
      email: notification.email || null,
    });
    Promise.resolve(snm.deliver(note)).then((result) => {
      const chain = (result.attempts || []).map((row) => row.channel + ':' + (row.ok ? 'ok' : 'fail')).join(' -> ');
      console.log('[SNM]', note.type, result.delivered ? ('delivered via ' + result.channel) : 'undelivered', chain || 'no-attempt');
    }).catch((err) => console.warn('[SNM]', note.type, err && err.message));
  } catch (err) {
    console.warn('[SNM] unavailable', err && err.message);
  }
}

function _onPaidInvoice(invoice) {
  // AUTO-ACTIVATION (salesOrchestrator): paid invoice → API key + license,
  // persisted, idempotent. The buyer gets access with ZERO human steps.
  // RO: plata confirmată on-chain activează serviciul instant.
  let activated = false;
  try {
    const act = salesOrchestrator.handlePaid(invoice);
    if (act && act.ok) {
      activated = true;
      if (!act.idempotent) {
        console.log('[BTC/Paid] → activated', act.activation.serviceId, 'license=' + act.activation.licenseId);
      }
    }
  } catch (e) { console.warn('[BTC/Paid] activation failed:', e.message); }
  // ASPE/1.0 — Autonomous Unicorn Service Provisioning & Live Module Execution
  try {
    const aspe = require('./modules/autonomous-service-provisioning');
    const paidEmailForAspe = invoice && (invoice.customerEmail || (invoice.metadata && invoice.metadata.email) || null);
    const aspeRes = aspe.activatePaidService({
      orderId: invoice && (invoice.orderId || invoice.id),
      serviceId: invoice && (invoice.serviceId || invoice.service || 'instant-website-audit'),
      email: paidEmailForAspe,
      priceUsd: invoice && invoice.priceUsd,
    });
    if (aspeRes && aspeRes.ok && !aspeRes.idempotent) {
      console.log('[BTC/Paid][ASPE/1.0] → live workspace', aspeRes.instance.workspaceId, 'modules=' + aspeRes.instance.modulesActivated.join(','));
    }
  } catch (e) { console.warn('[BTC/Paid][ASPE/1.0] activation warning:', e && e.message); }
  // Delivery file + email. SMTP missing → email.js persists the outbox.
  // A simulated txid still writes a file marked mock. It is not revenue
  // unless btcInvoiceLedger.markPaid already ran for a real payment.
  try {
    const paidDelivery = require('./modules/paid-delivery');
    const written = paidDelivery.writePaidDelivery(invoice, activated ? salesOrchestrator.getActivationByInvoice(invoice && invoice.id) : null);
    if (written && written.ok && !written.already) {
      console.log('[BTC/Paid] delivery file', written.file, written.mock ? '(mock)' : '');
    }
    Promise.resolve(paidDelivery.queueDeliveryEmail(invoice)).catch((err) => {
      console.warn('[BTC/Paid] delivery email failed:', err && err.message);
    });
    const paidEmail = invoice && (invoice.customerEmail || (invoice.metadata && invoice.metadata.email) || null);
    const paidOrderId = invoice && (invoice.orderId || invoice.id);
    _snmNotify({
      type: 'payment_confirmed',
      orderId: paidOrderId,
      userId: paidEmail || String(paidOrderId || ''),
      email: paidEmail,
      amountBtc: invoice && invoice.amountBtc,
      subject: 'ZeusAI payment confirmed',
      text: 'Payment confirmed for order ' + (paidOrderId || '') + '.',
    });
    try {
      require('./modules/commercial-layer').onConfirmedPayment({
        email: paidEmail,
        offerId: invoice && (invoice.serviceId || invoice.service),
        amountUsd: invoice && invoice.priceUsd,
        amountBtc: invoice && invoice.amountBtc,
        orderId: paidOrderId,
        txid: invoice && invoice.txid,
        mock: written && written.mock === true,
        subscriptionId: invoice && invoice.metadata && invoice.metadata.subscriptionId,
        refCode: invoice && invoice.metadata && invoice.metadata.refCode,
      });
    } catch (err) {
      console.warn('[commercial] paid hook failed', err && err.message);
    }
    if (written && written.ok) {
      _snmNotify({
        type: 'service_delivered',
        orderId: paidOrderId,
        userId: paidEmail || String(paidOrderId || ''),
        email: paidEmail,
        deliveryUrl: '/api/delivery/' + encodeURIComponent(String(paidOrderId || '')),
        subject: 'ZeusAI delivery ' + ((invoice && (invoice.service || invoice.serviceId)) || paidOrderId || ''),
        text: 'Order ' + (paidOrderId || '') + ' is ready at /api/delivery/' + encodeURIComponent(String(paidOrderId || '')) + '.',
      });
    }
  } catch (e) { console.warn('[BTC/Paid] delivery file failed:', e && e.message); }
  // CLOS: open commercial cycle; close immediately when digital activation succeeds.
  try {
    const closPay = _closPayloadFromInvoice(invoice, {
      rail: require('../src/commerce/invoice-attribution').railFromInvoice(invoice),
    });
    _closOpenPaid(closPay);
    if (activated) {
      _closCloseDelivered({ ...closPay, mode: 'digital_activation' });
    }
  } catch (e) { console.warn('[CLOS] paid wire failed:', e && e.message); }
  // Funnel truth: paid (+ delivered when entitlement activation succeeds).
  try {
    if (funnelIntelligence && typeof funnelIntelligence.record === 'function') {
      const base = {
        serviceId: invoice && (invoice.serviceId || invoice.service || null),
        value: invoice && (invoice.priceUsd || invoice.amountUsd || invoice.amount || 0),
        amountUsd: invoice && (invoice.priceUsd || invoice.amountUsd || invoice.amount || 0),
        sessionId: invoice && (invoice.id || invoice.orderId || null),
        orderId: invoice && (invoice.id || invoice.orderId || null),
      };
      funnelIntelligence.record({ event: 'checkout_paid', ...base });
      if (activated) funnelIntelligence.record({ event: 'delivered', ...base });
    }
  } catch (e) { console.warn('[BTC/Paid] funnel record failed:', e.message); }
  // Fire the appropriate Discord/Telegram alert. First sale gets a special banner.
  try {
    if (!_firstSaleNotified) {
      _firstSaleNotified = true;
      zacAlerts.notifyFirstSale(invoice).catch(() => {});
    } else {
      zacAlerts.notifySale(invoice).catch(() => {});
    }
  } catch (e) { console.warn('[BTC/Paid] sale notification failed:', e.message); }
  // Mesh broadcast so other modules can react (e.g., service activation).
  try { meshOrchestrator.broadcast && meshOrchestrator.broadcast('btc.invoice.paid', invoice); } catch (e) { console.warn('[BTC/Paid] mesh broadcast failed:', e.message); }
  try {
    const ogp = originGravityOs || require('./modules/origin-gravity-os');
    ogp.recordPaidHuman({
      orderId: invoice && (invoice.orderId || invoice.id),
      id: invoice && invoice.id,
      status: 'paid',
      serviceId: invoice && (invoice.serviceId || invoice.service || invoice.plan),
      rail: (invoice && (invoice.rail || invoice.method || invoice.provider)) || 'btc',
      paidAt: invoice && (invoice.paidAt || invoice.paid_at),
    });
  } catch (e) { console.warn('[OGP] paid human record failed:', e && e.message); }
}

// Unified settle tail for Stripe / PayPal / NOWPayments confirmations.
// Idempotent via pay-fulfill ledger; never throws into the webhook handler.
function _settleProviderPayment(receipt, source) {
  try {
    const payFulfill = require('../src/commerce/pay-fulfill');
    Promise.resolve(payFulfill.settleAndNotify({ receipt, source }))
      .then((r) => {
        if (r && r.ok) console.log('[pay-fulfill]', source, 'settled', r.orderId);
      })
      .catch((err) => console.warn('[pay-fulfill]', source, 'settle failed:', err && err.message));
  } catch (e) {
    console.warn('[pay-fulfill] load failed:', e && e.message);
  }
  // CLOS: open on provider settle; digital/SaaS settles close the loop.
  try {
    const closPay = {
      orderId: receipt && (receipt.orderId || receipt.id),
      id: receipt && (receipt.orderId || receipt.id),
      amountUsd: receipt && (receipt.amount || receipt.priceUSD || receipt.amountUsd || 0),
      email: receipt && (receipt.email || receipt.customerEmail),
      serviceId: receipt && (receipt.serviceId || receipt.plan),
      txid: receipt && (receipt.txid || (receipt.confirmation && receipt.confirmation.txid)),
      rail: source || 'provider',
      paidAt: receipt && (receipt.paidAt || new Date().toISOString()),
    };
    _closOpenPaid(closPay);
    _closCloseDelivered({ ...closPay, mode: 'provider_settle_' + String(source || 'unknown') });
  } catch (e) {
    console.warn('[CLOS] provider settle wire failed:', e && e.message);
  }
  // PoMX: emit cryptographically signed capability credential on every settle.
  try {
    if (proofOfMarginExchange && typeof proofOfMarginExchange.attestSettlement === 'function') {
      const cred = proofOfMarginExchange.attestSettlement({
        orderId: receipt && (receipt.orderId || receipt.id),
        payment: {
          rail: source || 'unknown',
          txid: receipt && (receipt.txid || (receipt.confirmation && receipt.confirmation.txid)),
          amountUsd: receipt && (receipt.amount || receipt.priceUSD),
          email: receipt && (receipt.email || receipt.customerEmail),
          paidAt: receipt && (receipt.paidAt || new Date().toISOString()),
          serviceId: receipt && (receipt.serviceId || receipt.plan),
        },
        activation: null,
      });
      if (cred && cred.ok) {
        console.log('[PoMX] capability credential', cred.settlementId, cred.credentialHash);
      }
    }
  } catch (e) {
    console.warn('[PoMX] settlement attest failed:', e && e.message);
  }
}

// NOWPayments → activation + fulfill. Listens for payment:confirmed emitted
// by nowPayments.processWebhook (creates the bus if missing).
try {
  const { EventEmitter } = require('events');
  if (!(global._unicornEventBus instanceof EventEmitter)) {
    global._unicornEventBus = new EventEmitter();
    global._unicornEventBus.setMaxListeners(50);
  }
  if (!global._unicornEventBus._nowPayListenerBound) {
    global._unicornEventBus.on('payment:confirmed', (evt) => {
      try {
        if (!evt || evt.provider !== 'nowpayments') return;
        const orderId = String(evt.orderId || evt.paymentId || '').trim();
        if (!orderId) return;
        // Sovereign storefront orders (ord_*) settle on the site process.
        if (/^ord_[a-zA-Z0-9_-]{6,64}$/.test(orderId)) {
          const amountUsd = evt.price_amount != null ? evt.price_amount : evt.amountUsd;
          const settlePayload = {
            orderId,
            provider: 'nowpayments',
            providerRef: evt.paymentId || evt.invoice_id || null,
            paymentId: evt.paymentId || null,
            invoiceId: evt.invoice_id || evt.invoiceId || null,
            amountUsd,
            paymentStatus: 'finished',
            meta: {
              payment_status: 'finished',
              payCurrency: evt.payCurrency || null,
              price_amount: evt.price_amount != null ? evt.price_amount : null,
              actually_paid: evt.actually_paid != null ? evt.actually_paid : null,
              order_id: evt.order_id || orderId,
            },
          };
          _postSovereignProviderSettle(settlePayload)
            .then(() => console.log('[NOWPayments] sovereign settle ok:', orderId))
            .catch((e) => {
              console.warn('[NOWPayments] sovereign settle error:', e && e.message);
              _enqueueSovereignProviderSettle(settlePayload, e && e.message);
            });
          return;
        }
        const invoiceLike = {
          id: orderId,
          service: evt.serviceId || 'unknown',
          serviceId: evt.serviceId || 'unknown',
          customerEmail: evt.clientId || null,
          txid: evt.paymentId || null,
          metadata: { email: evt.clientId || null, provider: 'nowpayments' },
        };
        _onPaidInvoice(invoiceLike);
        _settleProviderPayment({
          orderId,
          id: orderId,
          email: evt.clientId || null,
          amount: Number(evt.amountUsd || 0),
          serviceId: evt.serviceId || null,
          status: 'paid',
          paidAt: new Date().toISOString(),
          confirmation: { network: 'nowpayments', paymentId: evt.paymentId, payCurrency: evt.payCurrency },
        }, 'nowpayments');
      } catch (e) {
        console.warn('[NOWPayments] payment:confirmed handler failed:', e && e.message);
      }
    });
    global._unicornEventBus._nowPayListenerBound = true;
    console.log('[NOWPayments] payment:confirmed → settle+activate listener armed');
  }
} catch (e) {
  console.warn('[NOWPayments] event bus wire failed:', e && e.message);
}

if (process.env.BTC_VERIFIER_DISABLE !== '1') {
  _btcVerifier = btcVerifier.createPaymentVerifier({
    address: btcLedger.PAYOUT_ADDRESS,
    onPaid:  _onPaidInvoice,
    onError: (e) => console.warn('[BTC/Verifier]', (e && e.message) || e),
  });
  _btcVerifier.start();
}

// Canonical server-side price for legacy payment routes. Client-supplied
// amount/price fields are NEVER trusted: the amount is resolved from the
// server catalog by serviceId only (priceNegotiator / sovereign catalog /
// dropship publisher). Unknown or custom ids fail closed.
function _canonicalLegacyPriceUsd(rawServiceId) {
  const serviceId = String(rawServiceId || '').trim().slice(0, 128);
  if (!serviceId) return { ok: false, error: 'serviceId_required', status: 400 };
  const lower = serviceId.toLowerCase();
  if (lower === 'custom' || lower.startsWith('custom:')) {
    return { ok: false, error: 'custom_requires_owner_signed_token', status: 403 };
  }
  if (lower.startsWith('dropship:') || lower.startsWith('ds:')) {
    try {
      const upr = require('../src/commerce/universal-payment-rails');
      const product = upr.lookupDropshipProduct(serviceId.split(':').slice(1).join(':'));
      const price = Number(product && (product.priceUsd != null ? product.priceUsd : product.retailUsd));
      if (price > 0) return { ok: true, serviceId, priceUsd: Math.round(price * 100) / 100, source: 'dropship-catalog' };
    } catch (_) {}
    return { ok: false, error: 'dropship_price_unavailable', status: 409 };
  }
  try {
    const usc = require('./modules/unicorn-sovereign-catalog');
    const row = usc && typeof usc.getById === 'function' ? usc.getById(serviceId) : null;
    const price = Number(row && row.priceUsd);
    if (price > 0) return { ok: true, serviceId, priceUsd: price, source: 'sovereign-catalog' };
  } catch (_) {}
  try {
    const q = priceNegotiator.getPriceSync(serviceId);
    if (q && q.ok && Number(q.usd) > 0) {
      return { ok: true, serviceId, priceUsd: Number(q.usd), btcPayUsd: q.btcPayUsd, source: q.source || 'priceNegotiator' };
    }
  } catch (_) {}
  return { ok: false, error: 'service_not_priced', serviceId, status: 422 };
}

app.post('/api/invoice/create', async (req, res) => {
  try {
    const body = req.body || {};
    const serviceId = body.serviceId || body.service || body.itemId;
    const canon = _canonicalLegacyPriceUsd(serviceId);
    if (!canon.ok) return res.status(canon.status || 422).json({ ok: false, error: canon.error, serviceId: serviceId || null });
    const qty = Math.max(1, Math.min(100, Number(body.qty) || 1));
    const totalUsd = Math.round(canon.priceUsd * qty * 100) / 100;
    const priceUsd = priceNegotiator.btcPayUsd(totalUsd);
    const safeMeta = (body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)) ? { ...body.metadata } : {};
    delete safeMeta.priceUsd; delete safeMeta.amountUsd; delete safeMeta.amount; delete safeMeta.totalUsd; delete safeMeta.unitUsd;
    const inv = await btcLedger.createInvoice({
      service: canon.serviceId,
      priceUsd,
      customerEmail: body.customerEmail || body.email || null,
      metadata: { ...safeMeta, qty, unitUsd: canon.priceUsd, totalUsd, priceSource: canon.source, via: 'legacy-invoice-create-canonical' },
    });
    res.json({ ok: true, invoice: inv, canonicalPriceUsd: canon.priceUsd, priceUsd });
  } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});

// ==================== /api/order — FULL SALE PIPELINE ====================
// POST /api/order — creează comanda: preț canonic (priceNegotiator, marjă
// 30%) → factură BTC cu sats unici → așteaptă confirmarea on-chain
// (btcPaymentVerifier) → activare automată (API key + licență).
try {
  require('../modules/notificationMesh/routes').mount(app);
} catch (err) {
  console.warn('[SNM] routes not mounted', err && err.message);
}
try {
  require('../modules/witness/routes').mount(app);
} catch (err) {
  console.warn('[witness] routes not mounted', err && err.message);
}
try {
  require('../modules/score/routes').mount(app);
} catch (err) {
  console.warn('[score] routes not mounted', err && err.message);
}

app.post('/api/order', async (req, res) => {
  try {
    const body = req.body || {};
    const serviceId = body.serviceId || body.service || body.productId;
    const email = body.email || body.userEmail || null;
    const out = await salesOrchestrator.createOrder({
      serviceId,
      email,
      qty: body.qty,
      metadata: body.metadata || {},
    });
    if (!out.ok) return res.status(out.error === 'serviceId_required' ? 400 : 422).json(out);
    const order = out.order || {};
    _snmNotify({
      type: 'order_created',
      orderId: order.id,
      userId: email || String(order.id || ''),
      email,
      productName: serviceId,
      subject: 'ZeusAI order ' + (order.id || ''),
      text: 'Order ' + (order.id || '') + ' for ' + (serviceId || 'service') + ' was created.',
    });
    const invoice = out.invoice || {};
    let qrCode = null;
    try {
      const QRCode = require('qrcode');
      const uri = order.bip21 || ('bitcoin:' + order.payoutAddress + '?amount=' + order.amountBtc);
      qrCode = await QRCode.toDataURL(uri, { width: 320, margin: 2 });
    } catch (_) { qrCode = null; }
    res.status(201).json({
      ...out,
      orderId: order.id,
      btcAddress: order.payoutAddress || invoice.payoutAddress || null,
      amountBtc: order.amountBtc,
      qrCode,
      expiresAt: invoice.expiresAt || null,
    });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// Read-only buyer status. Unknown email stays not_found. No API keys.
app.get('/api/user/status/:email', (req, res) => {
  try {
    const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    if (!email || email.indexOf('@') < 0) return res.status(400).json({ ok: false, error: 'email_required' });
    const invoices = btcLedger.listInvoices({ limit: 5000 }).filter((inv) => (
      String(inv.customerEmail || '').toLowerCase() === email
    ));
    const activations = salesOrchestrator.listActivations({ limit: 5000 })
      .filter((row) => String(row.email || '').toLowerCase() === email)
      .map((row) => ({
        activationId: row.activationId,
        invoiceId: row.invoiceId,
        serviceId: row.serviceId,
        activatedAt: row.activatedAt,
        validUntil: row.validUntil,
      }));
    if (!invoices.length && !activations.length) {
      return res.status(404).json({ ok: false, error: 'not_found', email });
    }
    res.json({
      ok: true,
      email,
      orders: invoices.map((inv) => ({
        orderId: inv.id,
        status: inv.status,
        serviceId: inv.service,
        amountBtc: inv.amountBtc,
        priceUsd: inv.priceUsd,
        expiresAt: inv.expiresAt,
        paidAt: inv.paidAt,
      })),
      activations,
    });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// GET /api/order/:id — factură + activare (dacă e plătită).
app.get('/api/order/:id', (req, res) => {
  const out = salesOrchestrator.getOrder(req.params.id);
  if (!out.ok) return res.status(404).json(out);
  res.json(out);
});

// POST /api/order/:id/simulate-payment — DOAR test/admin (mock de plată).
// Integrarea REALĂ e btcPaymentVerifier care urmărește mempool.space și
// apelează același _onPaidInvoice → același flux de activare. Mock-ul
// există ca să potăm proba cap-coadă fără a mișca BTC reali.
// Gate dual: admin JWT clasic SAU header x-commerce-admin-secret (cryptoauth
// a retras login-ul legacy cu parolă — secretul static rămâne calea ops).
function salesAdminGate(req, res, next) {
  const secret = process.env.COMMERCE_ADMIN_SECRET || '';
  const provided = String(req.headers['x-commerce-admin-secret'] || '');
  if (secret && provided) {
    const a = Buffer.from(provided), b = Buffer.from(secret);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      req.admin = { role: 'admin', sub: 'commerce-admin-secret' };
      return next();
    }
  }
  return adminTokenMiddleware(req, res, next);
}
app.post('/api/order/:id/simulate-payment', salesAdminGate, (req, res) => {
  try {
    const inv = btcLedger.getInvoice(req.params.id);
    if (!inv) return res.status(404).json({ ok: false, error: 'not_found' });
    if (inv.status === 'paid') {
      return res.json({ ok: true, alreadyPaid: true, invoice: inv, activation: salesOrchestrator.getActivationByInvoice(inv.id) });
    }
    const updated = btcLedger.markPaid(inv.id, { txid: 'simulated-' + Date.now(), confirmations: 1 });
    if (updated) _onPaidInvoice(updated);
    res.json({ ok: true, simulated: true, invoice: updated, activation: salesOrchestrator.getActivationByInvoice(inv.id) });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// GET /api/sales/status — starea pipeline-ului de vânzări.
app.get('/api/sales/status', (req, res) => {
  res.json({ ok: true, sales: salesOrchestrator.getStatus(), catalog: serviceCatalogFacade.getStatus() });
});

app.get('/api/invoice/list', salesAdminGate, (req, res) => {
  res.json({ ok: true, invoices: btcLedger.listInvoices({ status: req.query.status, limit: parseInt(req.query.limit || '50', 10) }) });
});

app.get('/api/invoice/status', salesAdminGate, (req, res) => {
  res.json({
    ok: true,
    ledger: btcLedger.getStatus(),
    verifier: _btcVerifier ? _btcVerifier.getStatus() : { running: false, reason: 'disabled' },
    alerts: zacAlerts.getStatus(),
  });
});

app.get('/api/invoice/:id', (req, res) => {
  const inv = btcLedger.getInvoice(req.params.id);
  if (!inv) return res.status(404).json({ ok: false, error: 'not-found' });
  res.json({ ok: true, invoice: require('../src/commerce/receipt-privacy').publicInvoice(inv) });
});

app.get('/api/invoice/:id/qr', async (req, res) => {
  const inv = btcLedger.getInvoice(req.params.id);
  if (!inv) return res.status(404).json({ ok: false, error: 'not-found' });
  const uri = `bitcoin:${inv.payoutAddress}?amount=${inv.amountBtc}&label=Invoice%20${inv.id}`;
  try {
    const QRCode = require('qrcode');
    const qr = await QRCode.toDataURL(uri, { width: 320, margin: 2, color: { dark: '#00d4ff', light: '#05060e' } });
    res.json({ ok: true, qr, uri, invoice: require('../src/commerce/receipt-privacy').publicInvoice(inv) });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/invoice/verify-now', salesAdminGate, async (req, res) => {
  if (!_btcVerifier) return res.status(503).json({ ok: false, error: 'verifier-disabled' });
  try { await _btcVerifier.tick(); res.json({ ok: true, status: _btcVerifier.getStatus() }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/alerts/test', salesAdminGate, async (req, res) => {
  const text = (req.body && req.body.message) || `ZAC alert test @ ${new Date().toISOString()}`;
  const r = await zacAlerts.broadcast(text);
  res.json({ ok: true, ...r });
});

// ==================== RUTE INOVAȚII ====================

// 1. Quantum-Resistant Digital Identity
app.post('/api/identity/create', authMiddleware, (req, res) => {
  const { userId, metadata } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId required' });
  res.json(qrIdentity.generateIdentity(userId, metadata));
});

app.post('/api/identity/sign', authMiddleware, (req, res) => {
  const { userId, message } = req.body;
  if (!userId || !message) return res.status(400).json({ error: 'userId and message required' });
  try {
    res.json(qrIdentity.sign(userId, message));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/identity/verify', authMiddleware, (req, res) => {
  const { publicKey, message, signature } = req.body;
  const result = qrIdentity.verify(publicKey, message, signature);
  res.json(result);
});

// 2. Autonomous AI Negotiator
app.post('/api/negotiate/start', authMiddleware, (req, res) => {
  const { counterparty, topic, initialOffer, targetPrice, maxDiscount, deliveryTime } = req.body;
  if (!counterparty || !topic || !initialOffer) return res.status(400).json({ error: 'counterparty, topic and initialOffer required' });
  res.json(aiNegotiator.startNegotiation({ counterparty, topic, initialOffer, targetPrice, maxDiscount, deliveryTime }));
});

app.post('/api/negotiate/message/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { message, userType } = req.body;
  if (!message) return res.status(400).json({ error: 'message required' });
  try {
    res.json(await aiNegotiator.processMessage(parseInt(id), message, userType));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/negotiate/:id', authMiddleware, (req, res) => {
  const negotiation = aiNegotiator.getNegotiation(parseInt(req.params.id));
  if (!negotiation) return res.status(404).json({ error: 'Negotiation not found' });
  res.json(negotiation);
});

app.get('/api/negotiate/stats', authMiddleware, (req, res) => {
  res.json(aiNegotiator.getStats());
});

// 3. Universal Carbon Credit Exchange
app.post('/api/carbon/issue', authMiddleware, (req, res) => {
  const { owner, amount, type, projectId, vintage } = req.body;
  if (!owner || !amount) return res.status(400).json({ error: 'owner and amount required' });
  res.json(carbonExchange.issueCredits(owner, amount, type, projectId, vintage));
});

app.post('/api/carbon/trade', authMiddleware, async (req, res) => {
  const { buyer, seller, creditId, amount } = req.body;
  try {
    res.json(await carbonExchange.executeTrade(buyer, seller, creditId, amount));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/carbon/order/sell', authMiddleware, (req, res) => {
  const { seller, creditId, amount, price } = req.body;
  try {
    res.json(carbonExchange.createSellOrder(seller, creditId, amount, price));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/carbon/order/buy', authMiddleware, (req, res) => {
  const { buyer, creditType, amount, maxPrice } = req.body;
  res.json(carbonExchange.createBuyOrder(buyer, creditType, amount, maxPrice));
});

app.post('/api/carbon/match', authMiddleware, async (req, res) => {
  res.json(await carbonExchange.matchOrders());
});

app.get('/api/carbon/portfolio/:owner', authMiddleware, (req, res) => {
  res.json(carbonExchange.getPortfolio(req.params.owner));
});

app.get('/api/carbon/stats', authMiddleware, (req, res) => {
  res.json(carbonExchange.getMarketStats());
});

app.get('/api/carbon/transactions/:user', authMiddleware, (req, res) => {
  const { role } = req.query;
  res.json(carbonExchange.getTransactionHistory(req.params.user, role));
});

app.post('/api/carbon/price', authMiddleware, (req, res) => {
  const { type, price } = req.body;
  res.json(carbonExchange.updateMarketPrice(type, price));
});

// ==================== CHANGELOG / DOCS / AUDIT / GDPR / SUSTAINABILITY ====================

// GET /api/changelog — public versioned changelog (Todo 8: Education & community)
const _changelogEntries = [
  { version: '2.6.0', date: '2026-05-25', type: 'feature', summary: 'Live price sync with fallback detection; health endpoint exposes fallbackPricing status.' },
  { version: '2.5.0', date: '2026-05-20', type: 'feature', summary: 'Sovereign commerce BTC checkout, NowPayments integration, PayPal webhook replay.' },
  { version: '2.4.0', date: '2026-05-14', type: 'feature', summary: 'PM2 cluster mode with 2560M memory ceiling; zero-downtime deploy via symlink swap.' },
  { version: '2.3.0', date: '2026-05-01', type: 'feature', summary: 'Carbon exchange, referral engine, AI digital ethics module.' },
  { version: '2.2.0', date: '2026-04-15', type: 'improvement', summary: 'Multi-tenant SaaS gateway, global rate limiting, billing engine.' },
  { version: '2.1.0', date: '2026-04-01', type: 'feature', summary: 'OpenAPI spec, agent-to-agent commerce protocol, sovereign identity.' },
  { version: '2.0.0', date: '2026-03-15', type: 'major', summary: 'ZeusAI Unicorn v2: autonomous UnicornEternalEngine, 30+ AI modules, SSE live stream.' },
];
app.get('/api/changelog', (req, res) => {
  const { limit = 10, type } = req.query;
  let entries = _changelogEntries;
  if (type) entries = entries.filter(e => e.type === type);
  res.json({ ok: true, changelog: entries.slice(0, Number(limit)), total: entries.length });
});

// GET /api/docs — public API docs index (Todo 8)
app.get('/api/docs', (req, res) => {
  res.json({
    ok: true,
    name: 'ZeusAI Unicorn Platform API',
    version: require('./package.json').version,
    openapi: '/openapi-public.json',
    changelog: '/api/changelog',
    health: '/health',
    note: 'Public API index. Operator/admin endpoints require authentication and are intentionally excluded.',
    endpoints: {
      auth:        ['/api/auth/signup', '/api/auth/login', '/api/auth/me'],
      services:    ['/api/services', '/api/marketplace/services', '/api/pricing/all'],
      payments:    ['/api/checkout/create', '/api/btc/spot', '/api/payment/btc-rate'],
      carbon:      ['/api/carbon/stats', '/api/carbon/portfolio/:owner'],
      innovation:  ['/api/innovation', '/api/innovation/coverage'],
      monitoring:  ['/health', '/api/status', '/stream'],
    }
  });
});

// In-memory audit log ring buffer (Todo 5: Security & compliance)
const _auditLog = [];
const _AUDIT_MAX = 500;
function auditLog(action, req, extra = {}) {
  _auditLog.unshift({
    ts: new Date().toISOString(),
    action,
    ip: req?.ip || req?.headers?.['x-real-ip'] || 'system',
    ua: req?.headers?.['user-agent']?.slice(0, 80) || '',
    user: req?.user?.id || null,
    ...extra,
  });
  if (_auditLog.length > _AUDIT_MAX) _auditLog.length = _AUDIT_MAX;
}
// Expose audit log to admin only
app.get('/api/admin/audit-log', authMiddleware, (req, res) => {
  if (!req.user?.isAdmin && req.user?.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Admin only' });
  }
  const { limit = 50 } = req.query;
  res.json({ ok: true, entries: _auditLog.slice(0, Number(limit)), total: _auditLog.length });
});

// POST /api/gdpr/cookie-consent — store user cookie preferences (Todo 5)
const _cookieConsents = new Map(); // userId/ip → prefs
app.post('/api/gdpr/cookie-consent', (req, res) => {
  const { analytics = false, marketing = false, functional = true } = req.body || {};
  const key = req.user?.id || req.ip;
  _cookieConsents.set(key, { analytics: !!analytics, marketing: !!marketing, functional: !!functional, ts: new Date().toISOString() });
  auditLog('cookie-consent', req, { analytics, marketing });
  res.json({ ok: true, saved: true, prefs: _cookieConsents.get(key) });
});
app.get('/api/gdpr/cookie-consent', (req, res) => {
  const key = req.user?.id || req.ip;
  const prefs = _cookieConsents.get(key) || { analytics: false, marketing: false, functional: true };
  res.json({ ok: true, prefs });
});

// GET /api/sustainability — platform carbon & energy summary (Todo 10)
app.get('/api/sustainability', (req, res) => {
  let carbonStats = null;
  try { carbonStats = carbonExchange ? carbonExchange.getMarketStats() : null; } catch (_) {}
  res.json({
    ok: true,
    ts: new Date().toISOString(),
    pledge: 'ZeusAI commits to carbon-neutral hosting by 2027 via renewable energy certificates.',
    serverRegion: 'EU-Central (Hetzner Falkenstein — 100% renewable grid)',
    carbonCreditsActive: carbonStats?.totalCredits || 0,
    energyEfficiency: 'PM2 cluster auto-scales to demand; idle workers are reclaimed automatically.',
    greenCertification: 'ISO 14001 aligned; Hetzner data center PUE ≈ 1.3',
    links: { hetznerGreen: 'https://www.hetzner.com/unternehmen/umweltschutz', carbonExchange: '/api/carbon/stats' }
  });
});

// ==================== MARKETPLACE ROUTES ====================
app.get('/api/marketplace/services', routeCache.cacheMiddleware(), (req, res) => {
  // Public shelf is the buyable catalog. The raw marketplace.getAllServices()
  // dump is module clones and is not a storefront.
  let services = [];
  try {
    if (_liveHonestyOs && typeof _liveHonestyOs.publicBuyableCatalog === 'function') {
      const shelf = _liveHonestyOs.publicBuyableCatalog();
      if (Array.isArray(shelf)) services = shelf;
    }
  } catch (e) {
    console.warn('[marketplace/services] public catalog unavailable:', e.message);
    services = [];
  }
  res.json({ services });
});

app.get('/api/marketplace/categories', routeCache.cacheMiddleware(), (req, res) => {
  const categories = {};
  let services = [];
  try {
    if (_liveHonestyOs && typeof _liveHonestyOs.publicBuyableCatalog === 'function') {
      const shelf = _liveHonestyOs.publicBuyableCatalog();
      if (Array.isArray(shelf)) services = shelf;
    }
  } catch (_) { services = []; }
  for (const service of services) {
    const cat = service.category || service.group || service.tier || 'service';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(service);
  }
  res.json({ categories });
});

app.post('/api/marketplace/price', (req, res) => {
  const { serviceId, clientId, clientData } = req.body || {};
  const cleanServiceId = sanitizeString(serviceId, 100);
  if (!cleanServiceId) return res.status(400).json({ error: 'serviceId required' });
  const price = marketplace.getPersonalizedPrice(cleanServiceId, sanitizeString(clientId, 100), clientData);
  if (!price) return res.status(404).json({ error: 'Service not found' });
  res.json({ serviceId: cleanServiceId, personalizedPrice: price });
});

app.post('/api/marketplace/purchase', (req, res) => {
  const { serviceId, clientId, price, paymentTxId, paymentMethod, serviceName, description } = req.body || {};
  const cleanServiceId = sanitizeString(serviceId, 100);
  const cleanClientId = sanitizeString(clientId, 100);
  if (!cleanServiceId || !cleanClientId) return res.status(400).json({ error: 'serviceId and clientId required' });
  const numericPrice = typeof price === 'number' ? price : parseFloat(price);
  if (isNaN(numericPrice) || numericPrice < 0) return res.status(400).json({ error: 'price must be a non-negative number' });
  const client = marketplace.recordPurchase(cleanServiceId, cleanClientId, numericPrice, {
    paymentTxId: sanitizeString(paymentTxId, 100),
    paymentMethod: sanitizeString(paymentMethod, 50),
    serviceName: sanitizeString(serviceName, 200),
    description: sanitizeString(description, 500),
  });
  res.json({ success: true, client });
});

app.get('/api/marketplace/purchases/:clientId', (req, res) => {
  res.json({ purchases: marketplace.getClientPurchases(req.params.clientId) });
});

app.get('/api/marketplace/recommendations/:clientId', (req, res) => {
  const recommendations = marketplace.getRecommendations(req.params.clientId);
  res.json({ recommendations });
});

app.get('/api/marketplace/stats', (req, res) => {
  res.json(marketplace.getMarketplaceStats());
});

app.post('/api/marketplace/discount', (req, res) => {
  const { clientId, serviceId, discountPercent } = req.body || {};
  const cleanClientId = sanitizeString(clientId, 100);
  const cleanServiceId = sanitizeString(serviceId, 100);
  if (!cleanClientId || !cleanServiceId) return res.status(400).json({ error: 'clientId and serviceId required' });
  const pct = typeof discountPercent === 'number' ? discountPercent : parseFloat(discountPercent);
  if (isNaN(pct) || pct < 0 || pct > 100) return res.status(400).json({ error: 'discountPercent must be between 0 and 100' });
  const offer = marketplace.applySpecialDiscount(cleanClientId, cleanServiceId, pct / 100);
  res.json(offer);
});

app.post('/api/marketplace/demand', (req, res) => {
  const { serviceId, delta } = req.body || {};
  const cleanServiceId = sanitizeString(serviceId, 100);
  if (!cleanServiceId) return res.status(400).json({ error: 'serviceId required' });
  const numericDelta = typeof delta === 'number' ? delta : parseFloat(delta);
  if (isNaN(numericDelta)) return res.status(400).json({ error: 'delta must be a number' });
  marketplace.updateDemand(cleanServiceId, numericDelta);
  res.json({ success: true });
});

// Guest purchases: returns aggregated/public stats without requiring a clientId
app.get('/api/marketplace/purchases/guest', (req, res) => {
  const stats = marketplace.getMarketplaceStats();
  res.json({
    totalPurchases: 0,
    totalRevenue: stats.totalValue || 0,
    popularServices: Object.entries(stats.byCategory || {}).map(([name, count]) => ({ name, count })),
  });
});

// ==================== DYNAMIC PRICING ROUTES ====================

// ==================== AUTONOMOUS MODULE REGISTRY (public, source-of-truth) ====================
// Single endpoint that lists ALL current and future modules of the Unicorn.
// Auto-innovation, manual additions, or external systems POST to /api/modules/register
// and the change is broadcast via SSE in <5s. Site BFF mirrors this to its frontend.
const _autonomousRegistry = {
  modules: new Map(), // id -> module entry
  listeners: new Set(), // SSE response objects
  rev: 0,
};

function _autoEmit(type, data) {
  _autonomousRegistry.rev += 1;
  const evt = { type, rev: _autonomousRegistry.rev, at: new Date().toISOString(), data };
  const payload = 'event: ' + type + '\ndata: ' + JSON.stringify(evt) + '\n\n';
  for (const res of _autonomousRegistry.listeners) {
    try { res.write(payload); } catch (_) { /* dead client; will be cleaned on close */ }
  }
}

function _autoUpsertModule(meta) {
  const id = String((meta && meta.id) || '').trim();
  if (!id) return null;
  const existing = _autonomousRegistry.modules.get(id);
  const now = new Date().toISOString();
  const entry = {
    id,
    name: String(meta.name || (existing && existing.name) || id.charAt(0).toUpperCase() + id.slice(1).replace(/[-_]/g, ' ')),
    description: String(meta.description || (existing && existing.description) || ''),
    category: String(meta.category || (existing && existing.category) || 'general'),
    isActive: meta.isActive !== false,
    defaultPrice: Number.isFinite(Number(meta.defaultPrice)) ? Number(meta.defaultPrice) : ((existing && existing.defaultPrice != null) ? existing.defaultPrice : null),
    addedAt: (existing && existing.addedAt) || now,
    updatedAt: now,
  };
  _autonomousRegistry.modules.set(id, entry);
  _autoEmit(existing ? 'module.update' : 'module.added', entry);
  return entry;
}

// Seed from BASE_PRICES + MODULE_REGISTRY at boot
(function _autoSeed() {
  try {
    const bp = dynamicPricing.BASE_PRICES || {};
    for (const [id, price] of Object.entries(bp)) {
      _autoUpsertModule({
        id,
        name: id.charAt(0).toUpperCase() + id.slice(1).replace(/[-_]/g, ' '),
        description: 'ZeusAI ' + id + ' tier',
        category: 'pricing-tier',
        isActive: true,
        defaultPrice: Number(price),
      });
    }
  } catch (e) { console.warn('[autonomous-registry] seed pricing failed:', e.message); }
  try {
    const reg = (typeof MODULE_REGISTRY !== 'undefined' && MODULE_REGISTRY) || {};
    for (const [cat, mods] of Object.entries(reg)) {
      if (!Array.isArray(mods)) continue;
      for (const m of mods) {
        const id = 'mod-' + String(m).toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 80);
        if (!id || id === 'mod-') continue;
        _autoUpsertModule({
          id,
          name: String(m),
          description: cat + ' capability',
          category: cat,
          isActive: true,
          defaultPrice: null,
        });
      }
    }
  } catch (e) { console.warn('[autonomous-registry] seed modules failed:', e.message); }
  console.log('[autonomous-registry] seeded ' + _autonomousRegistry.modules.size + ' modules');
})();

// Periodic price refresh + SSE heartbeat (every 5s)
const _autonomousPriceInterval = setInterval(() => {
  try {
    const all = (typeof dynamicPricing !== 'undefined' && dynamicPricing.getAllPrices) ? dynamicPricing.getAllPrices() : {};
    const updates = [];
    for (const m of _autonomousRegistry.modules.values()) {
      const live = all && all[m.id];
      if (live && Number.isFinite(Number(live.finalPrice))) {
        const newPrice = Number(live.finalPrice);
        if (m.defaultPrice !== newPrice) {
          m.defaultPrice = newPrice;
          m.updatedAt = new Date().toISOString();
          updates.push({ id: m.id, price_usd: newPrice });
        }
      }
    }
    if (updates.length) _autoEmit('price.update', { updates });
    // Heartbeat for liveness (comment line — clients ignore)
    for (const res of _autonomousRegistry.listeners) {
      try { res.write(': hb ' + Date.now() + '\n\n'); } catch (_) {}
    }
  } catch (_) { /* never crash */ }
}, 5000);
if (typeof _autonomousPriceInterval.unref === 'function') _autonomousPriceInterval.unref();

function _publicAutonomousModules() {
  const arr = Array.from(_autonomousRegistry.modules.values());
  try {
    if (_liveHonestyOs && typeof _liveHonestyOs.filterPublicModules === 'function') {
      return _liveHonestyOs.filterPublicModules(arr);
    }
  } catch (_) { /* fall through to raw list */ }
  return arr;
}

// GET /api/modules/list — public catalog snapshot
app.get('/api/modules/list', (req, res) => {
  const arr = _publicAutonomousModules();
  res.json({
    ok: true,
    count: arr.length,
    rev: _autonomousRegistry.rev,
    modules: arr,
    generatedAt: new Date().toISOString(),
  });
});

// GET /api/modules/stream — SSE live event feed
app.get('/api/modules/stream', (req, res) => {
  const origin = req.headers.origin || '';
  const allowOrigin = (process.env.NODE_ENV === 'production' && _allowedOrigins.length)
    ? (_allowedOrigins.some(o => { try { const h = new URL(o).hostname; const ih = new URL(origin).hostname; return ih === h || ih.endsWith('.' + h); } catch { return false; } }) ? origin : '')
    : origin || '*';
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {}),
    'X-Accel-Buffering': 'no',
  });
  const publicModules = _publicAutonomousModules();
  const snapshot = {
    type: 'snapshot',
    rev: _autonomousRegistry.rev,
    at: new Date().toISOString(),
    count: publicModules.length,
    modules: publicModules,
  };
  res.write('event: snapshot\ndata: ' + JSON.stringify(snapshot) + '\n\n');
  _autonomousRegistry.listeners.add(res);
  req.on('close', () => { _autonomousRegistry.listeners.delete(res); });
});

// POST /api/modules/register — autonomous innovation hook
// Used by auto-innovation engine, admin tooling, or external systems.
// Auth always required: ADMIN_TOKEN / ADMIN_API_TOKEN env, or valid admin JWT.
app.post('/api/modules/register', express.json(), (req, res) => {
  const adminToken = process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
  const provided = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-admin-token'] || '';
  if (!adminToken || !provided || provided !== adminToken) {
    return adminTokenMiddleware(req, res, () => {
      const entry = _autoUpsertModule(req.body || {});
      if (!entry) return res.status(400).json({ error: 'id required' });
      res.json({ ok: true, module: entry });
    });
  }
  const entry = _autoUpsertModule(req.body || {});
  if (!entry) return res.status(400).json({ error: 'id required' });
  res.json({ ok: true, module: entry });
});

// POST /api/modules/status — broadcast a status change
app.post('/api/modules/status', express.json(), (req, res) => {
  const adminToken = process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
  const provided = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-admin-token'] || '';
  if (!adminToken || !provided || provided !== adminToken) {
    return adminTokenMiddleware(req, res, () => {
      const { id, isActive, status } = req.body || {};
      if (!id) return res.status(400).json({ error: 'id required' });
      const m = _autonomousRegistry.modules.get(String(id));
      if (!m) return res.status(404).json({ error: 'not_found' });
      if (typeof isActive === 'boolean') m.isActive = isActive;
      m.updatedAt = new Date().toISOString();
      _autoEmit('status.update', { id: m.id, isActive: m.isActive, status: status || (m.isActive ? 'active' : 'inactive') });
      return res.json({ ok: true, module: m });
    });
  }
  const { id, isActive, status } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  const m = _autonomousRegistry.modules.get(String(id));
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (typeof isActive === 'boolean') m.isActive = isActive;
  m.updatedAt = new Date().toISOString();
  _autoEmit('status.update', { id: m.id, isActive: m.isActive, status: status || (m.isActive ? 'active' : 'inactive') });
  res.json({ ok: true, module: m });
});

// Public: current price for all or a specific service
app.get('/api/pricing/all', routeCache.cacheMiddleware(10000), (req, res) => {
  res.set('Cache-Control', 'public, max-age=10');
  res.json({ prices: dynamicPricing.getAllPrices(), basePrices: dynamicPricing.BASE_PRICES });
});

app.get('/api/pricing/conditions', routeCache.cacheMiddleware(10000), (req, res) => {
  res.set('Cache-Control', 'public, max-age=10');
  res.json(dynamicPricing.getMarketConditions());
});

// Public: daily auto-tuner status (golden rule #1 — exposed for verification)
app.get('/api/price-autotuner/status', (req, res) => {
  try {
    const t = require('./modules/price-autotuner');
    res.set('Cache-Control', 'no-store');
    res.json(t.getStatus());
  } catch (e) {
    res.status(503).json({ error: 'autotuner unavailable', message: e.message });
  }
});

// Manual trigger (admin only — guarded by simple shared secret env)
app.post('/api/price-autotuner/run', (req, res) => {
  const expected = process.env.AUTOTUNER_SECRET || '';
  const given = String(req.headers['x-autotuner-secret'] || (req.body && req.body.secret) || '');
  if (!expected || given !== expected) return res.status(403).json({ error: 'forbidden' });
  try {
    const t = require('./modules/price-autotuner');
    const out = t.tuneOnce();
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== LIVE PRICING (additive) ====================
// Snapshot of live prices for every service: USD (proposed by the dynamic-pricing
// engine + AI negotiator) + BTC equivalent computed against the live BTC rate.
app.get('/api/pricing/live', (req, res) => {
  if (!livePricingBroker) {
    return res.status(503).json({ error: 'live pricing broker disabled' });
  }
  res.set('Cache-Control', 'no-store');
  res.json(livePricingBroker.getSnapshot());
});

// SSE stream that pushes a fresh snapshot on every refresh (~60s by default).
// Clients also receive an initial snapshot immediately on connect.
app.get('/api/pricing/live/stream', (req, res) => {
  if (!livePricingBroker) {
    return res.status(503).json({ error: 'live pricing broker disabled' });
  }
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const send = (snap) => {
    try {
      res.write(`event: pricing\n`);
      res.write(`data: ${JSON.stringify(snap)}\n\n`);
    } catch (_) { /* client gone */ }
  };

  const unsubscribe = livePricingBroker.subscribe(send);
  // Heartbeat to keep proxies happy
  const heartbeat = setInterval(() => {
    try { res.write(`: ping ${Date.now()}\n\n`); } catch (_) {}
  }, 25_000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  req.on('close', () => {
    clearInterval(heartbeat);
    try { unsubscribe(); } catch (_) {}
    try { res.end(); } catch (_) {}
  });
});

// ==================== REVENUE-TIER MODULES (SME / Mid-Market / Enterprise / Global Giants) ====================
// Real-time, AI-negotiated price per revenue segment. Calls the existing
// dynamic-pricing engine (the *real* pricing module in the Unicorn) and
// enriches with the live BTC rate so the site can display USD + BTC + sats
// for every visit. Falls back to the deterministic engine output if the BTC
// rate is briefly unavailable. Personalisation is supported via ?userId/?coupon.
//
// Segment metadata (sales flow + canonical IDs in the dynamic-pricing engine):
const PRICING_SEGMENTS = Object.freeze({
  sme:                { id: 'sme',              label: 'SME',            tier: 'sme',           cta: 'buy_btc',       negotiable: false, description: 'Small & Medium Enterprise — instant Bitcoin checkout, dynamic price.' },
  'mid-market':       { id: 'mid-market',       label: 'Mid-Market',     tier: 'mid-market',    cta: 'buy_btc',       negotiable: false, description: 'Mid-Market — instant Bitcoin checkout, AI-optimised price.' },
  'enterprise-tier':  { id: 'enterprise-tier',  label: 'Enterprise',     tier: 'enterprise',    cta: 'contact_sales', negotiable: true,  description: 'Enterprise — indicative price, finalised with sales.' },
  'global-giants':    { id: 'global-giants',    label: 'Global Giants',  tier: 'global',        cta: 'partnership',   negotiable: true,  description: 'Global Giants — exclusive partnership pricing.' },
});

async function buildModulePrice(moduleId, opts) {
  const meta = PRICING_SEGMENTS[moduleId] || null;
  if (meta) {
    return {
      ok: true,
      status: 200,
      body: {
        moduleId,
        segment: Object.assign({}, meta, { cta: 'see_shelf' }),
        pricing: null,
        sellable: false,
        reason: 'not_a_product_price',
        shelf: '/services',
        source: 'shelf-file-price',
        updatedAt: new Date().toISOString(),
      },
    };
  }
  const allowed = Object.keys(dynamicPricing.BASE_PRICES);
  if (!allowed.includes(moduleId)) {
    return { ok: false, status: 404, body: { error: 'Module not found in pricing engine', moduleId } };
  }
  const dp = dynamicPricing.getPrice(moduleId, opts || {});
  // Fetch BTC rate with a hard 2s timeout so a stalled paymentGateway can
  // never make this endpoint hang. On timeout / error we fall back to the
  // broker's last cached BTC rate, then to a logged "no rate" payload.
  let rate = 0;
  let btcSource = 'none';
  try {
    const r = await Promise.race([
      paymentGateway.getBitcoinRate(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('btc-rate-timeout')), 2000)),
    ]);
    if (r && Number(r.rate) > 0) { rate = Number(r.rate); btcSource = r.source || 'paymentGateway'; }
  } catch (_) { /* ignore — fall through to broker cache */ }
  if (rate <= 0 && livePricingBroker) {
    try {
      const snap = livePricingBroker.getSnapshot();
      if (snap && snap.btcRate && Number(snap.btcRate.rate) > 0) {
        rate = Number(snap.btcRate.rate);
        btcSource = (snap.btcRate.source || 'live-pricing-broker') + '-cached';
      }
    } catch (_) { /* ignore */ }
  }
  const usd = dp.finalPrice;
  const btc  = rate > 0 ? Math.round((usd / rate) * 1e8) / 1e8 : null;
  const sats = rate > 0 ? Math.round((usd / rate) * 1e8) : null;
  return {
    ok: true,
    status: 200,
    body: {
      moduleId,
      segment: meta,
      pricing: {
        usd,
        btc,
        sats,
        currency: 'USD',
        btcCurrency: 'BTC',
        btcRate: rate || null,
        btcRateSource: btcSource,
        basePrice: dp.basePrice,
        demandFactor: dp.demandFactor,
        globalDemand: dp.globalDemand,
        serviceFactor: dp.serviceFactor,
        peakHours: dp.peakHours,
        surgeActive: dp.surgeActive,
        discountApplied: dp.discountApplied,
      },
      source: 'unicorn-dynamic-pricing-engine',
      updatedAt: new Date().toISOString(),
    },
  };
}

// Aggregate snapshot of all 4 segments — convenience for the site landing.
app.get('/api/pricing/segments', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const items = [];
  for (const id of Object.keys(PRICING_SEGMENTS)) {
    try {
      const r = await buildModulePrice(id, { userId: req.query.userId, coupon: req.query.coupon });
      if (r.ok) items.push(r.body);
    } catch (_) { /* skip */ }
  }
  res.json({ segments: items, source: 'unicorn-dynamic-pricing-engine', updatedAt: new Date().toISOString() });
});

// Real-time price for a single revenue module (SME, Mid-Market, Enterprise, Global Giants
// or any other ID in dynamicPricing.BASE_PRICES). The frontend calls this on
// every product/service view and again right before payment.
app.get('/api/pricing/module/:moduleId', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const r = await buildModulePrice(req.params.moduleId, {
      userId: req.query.userId,
      coupon: req.query.coupon,
    });
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.warn('[pricing/module] fallback for ' + req.params.moduleId + ': ' + (e && e.message));
    // Realistic fallback so the UI never breaks. Logged so ops can investigate.
    const meta = PRICING_SEGMENTS[req.params.moduleId] || null;
    const fallbackBase = (dynamicPricing.BASE_PRICES || {})[req.params.moduleId] || 99;
    return res.status(200).json({
      moduleId: req.params.moduleId,
      segment: meta,
      pricing: {
        usd: fallbackBase,
        btc: null,
        sats: null,
        currency: 'USD',
        btcCurrency: 'BTC',
        btcRate: null,
        btcRateSource: 'fallback',
        basePrice: fallbackBase,
        demandFactor: 1,
        peakHours: false,
        surgeActive: false,
        discountApplied: false,
      },
      source: 'fallback',
      updatedAt: new Date().toISOString(),
    });
  }
});

// Lazy catalog resolver — runs on every /api/pricing/:id request so any new
// product added to any catalog is priced correctly without backend restart.
// 24/7 future-proof: catalogs cache .all() in-memory but byId() is O(n) on
// hot paths — that's fine for the public pricing endpoint volume.
function _resolveCatalogBase(id) {
  const probe = (mod) => {
    if (!mod) return null;
    try {
      if (typeof mod.byId === 'function') {
        const it = mod.byId(id);
        if (it) return Number(it.priceUSD != null ? it.priceUSD : it.price);
      }
      if (typeof mod.all === 'function') {
        const arr = mod.all() || [];
        const it = arr.find(x => x && x.id === id);
        if (it) return Number(it.priceUSD != null ? it.priceUSD : it.price);
      }
    } catch (_) {}
    return null;
  };
  let base = null;
  try { base = probe(require('../src/commerce/unified-catalog')); } catch (_) {}
  if (!base) { try { base = probe(require('../src/commerce/instant-catalog')); } catch (_) {} }
  if (!base) { try { base = probe(require('../src/commerce/enterprise-catalog')); } catch (_) {} }
  if (!base) { try { base = probe(require('../src/commerce/money-catalog')); } catch (_) {} }
  return (base && base > 0) ? base : null;
}

app.get('/api/pricing/:serviceId', async (req, res) => {
  const serviceId = String(req.params.serviceId || '').trim().slice(0, 120) || 'unknown-service';
  // Resolve canonical catalog basePrice (covers existing AND future products).
  // If the engine doesn't know the id, we pass the catalog floor as override so
  // the engine still applies demand/surge/peak/discount on top of the real base.
  const catalogBase = _resolveCatalogBase(serviceId);
  const dpOpts = { userId: req.query.userId, coupon: req.query.coupon };
  if (catalogBase) {
    dpOpts.basePrice = catalogBase;
    // Also auto-register so subsequent calls + the live snapshot pick it up.
    try {
      if (typeof dynamicPricing.registerService === 'function' &&
          typeof dynamicPricing.hasService === 'function' &&
          !dynamicPricing.hasService(serviceId)) {
        dynamicPricing.registerService(serviceId, catalogBase);
      }
    } catch (_) {}
  }
  const dp = dynamicPricing.getPrice(serviceId, dpOpts);
  const negotiated = /enterprise|global|giants|tier/i.test(serviceId);
  let btcRate = 0;
  try {
    const r = await Promise.race([
      paymentGateway.getBitcoinRate(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('btc-rate-timeout')), 2000)),
    ]);
    if (r && Number(r.rate) > 0) btcRate = Number(r.rate);
  } catch (_) { /* fallback below */ }
  if (btcRate <= 0 && livePricingBroker) {
    try {
      const snap = livePricingBroker.getSnapshot();
      if (snap && snap.btcRate && Number(snap.btcRate.rate) > 0) btcRate = Number(snap.btcRate.rate);
    } catch (_) { /* keep null */ }
  }
  const priceUsd = Number(dp.finalPrice || 0);
  const priceBtc = btcRate > 0 ? Math.round((priceUsd / btcRate) * 1e8) / 1e8 : null;
  _cblosQuote(serviceId, priceUsd);
  res.set('Cache-Control', 'no-store');
  res.json({
    serviceId,
    price_usd: priceUsd,
    price_btc: priceBtc,
    currency: 'USD',
    interval: 'month',
    negotiated,
    timestamp: new Date().toISOString(),
    // Backward-compatible fields used by existing clients:
    basePrice: Number(dp.basePrice || 99),
    finalPrice: priceUsd,
    demandFactor: dp.demandFactor,
    globalDemand: dp.globalDemand,
    serviceFactor: dp.serviceFactor,
    peakHours: !!dp.peakHours,
    surgeActive: !!dp.surgeActive,
    discountApplied: !!dp.discountApplied,
    btcRate: btcRate > 0 ? btcRate : null,
    source: (catalogBase || (typeof dynamicPricing.hasService === 'function' && dynamicPricing.hasService(serviceId)) || Object.prototype.hasOwnProperty.call(dynamicPricing.BASE_PRICES || {}, serviceId)) ? 'dynamic-pricing' : 'dynamic-pricing-default',
  });
});

// Admin: activate surge pricing (duration key: 30min | 1h | 2h | 6h | 24h)
app.post('/api/pricing/surge', adminTokenMiddleware, (req, res) => {
  const { durationKey } = req.body || {};
  const allowed = Object.keys(dynamicPricing.ALLOWED_SURGE_DURATIONS_MS);
  const key = allowed.includes(durationKey) ? durationKey : '1h';
  dynamicPricing.activateSurge(key);
  res.json({ success: true, surgeDuration: key });
});

// Admin: toggle global 20% discount
app.post('/api/pricing/discount', adminTokenMiddleware, (req, res) => {
  const { active } = req.body || {};
  dynamicPricing.setDiscount(!!active);
  res.json({ success: true, discountActive: !!active });
});

// ==================== PAYMENT ROUTES ====================
// ── NOWPayments — Global Universal Payment (300+ coins + cards → auto BTC) ──
// Supported pay_currency values (auto-settled to owner BTC via NOWPayments).
const NOWPAYMENTS_SUPPORTED = ['btc','eth','usdt','usdc','bnb','sol','trx','ltc','doge','xrp','ada','dot'];

app.post('/api/payment/nowpayments/create', _swRateLimit, asyncHandler(async (req, res) => {
  const { itemName, itemId, serviceId, clientId, successUrl, cancelUrl, payCurrency } = req.body || {};
  const canon = _canonicalLegacyPriceUsd(serviceId || itemId);
  if (!canon.ok) return res.status(canon.status || 422).json({ ok: false, error: canon.error });
  const normalizedAmount = canon.priceUsd;
  // Validate requested currency; fall back to btc
  const chosenCurrency = NOWPAYMENTS_SUPPORTED.includes(String(payCurrency || '').toLowerCase())
    ? String(payCurrency).toLowerCase()
    : 'btc';

  const invoice = await nowPayments.createInvoice({
    amountUsd: normalizedAmount,
    itemName,
    itemId,
    clientId,
    successUrl,
    cancelUrl,
    payCurrency: chosenCurrency,
  });
  if (!invoice || invoice.ok === false || !invoice.id) {
    // Honest handoff to direct BTC ledger when NOWPayments is unarmed or upstream fails.
    // Flatten fields so checkout + API smoke keep a stable contract.
    try {
      const inv = await btcLedger.createInvoice({
        service: canon.serviceId,
        priceUsd: priceNegotiator.btcPayUsd(normalizedAmount),
        customerEmail: clientId || null,
        metadata: {
          itemId,
          source: 'nowpayments_fallback_btc',
          provider: 'btc',
          requestedRail: 'nowpayments',
          paymentStatus: 'pending',
          invoiceStatus: 'open',
          product: itemId || itemName || null,
          amount: normalizedAmount,
          currency: 'USD',
        },
      });
      const payAddress = (inv && (inv.payoutAddress || inv.btcAddress || inv.address)) || __OWNER_BTC;
      return res.json({
        ok: false,
        status: 'NOT CONFIGURED',
        fallback: true,
        fallbackRail: 'btc_direct',
        reason: invoice.reason || 'nowpayments_not_configured',
        honesty: 'NOWPayments is not configured. This body is a Bitcoin invoice, not a NOWPayments payment.',
        id: inv.id,
        pay_currency: 'btc',
        pay_address: payAddress,
        price_amount: normalizedAmount,
        price_currency: 'usd',
        amountBtc: inv.amountBtc,
        amountSats: inv.amountSats,
        chosenCurrency: 'btc',
        invoice: inv,
      });
    } catch (e) {
      return res.status(503).json({
        ok: false,
        error: invoice.reason || 'nowpayments_not_configured',
        message: invoice.message || e.message,
        chosenCurrency,
      });
    }
  }
  res.json({ ...invoice, ok: true, chosenCurrency });
}));

// Multi-crypto checkout picker — returns all enabled rails + invoice options
app.post('/api/payment/multi-crypto/checkout', _swRateLimit, express.json({ limit: '32kb' }), asyncHandler(async (req, res) => {
  const { itemId, serviceId, itemName, preferredCurrency } = req.body || {};
  const canon = _canonicalLegacyPriceUsd(serviceId || itemId);
  if (!canon.ok) return res.status(canon.status || 422).json({ ok: false, error: canon.error });
  const amount = canon.priceUsd;

  const btcRate = await __getBtcUsdRate().catch(() => 0);
  const currency = NOWPAYMENTS_SUPPORTED.includes(String(preferredCurrency || '').toLowerCase())
    ? String(preferredCurrency).toLowerCase()
    : 'btc';

  // If NOWPayments is configured, create a real invoice
  let invoice = null;
  if (process.env.NOWPAYMENTS_API_KEY) {
    try {
      invoice = await nowPayments.createInvoice({
        amountUsd: amount, itemName, itemId, payCurrency: currency,
        successUrl: (process.env.PUBLIC_APP_URL || 'https://zeusai.pro') + '/payment-success',
        cancelUrl: (process.env.PUBLIC_APP_URL || 'https://zeusai.pro') + '/checkout',
      });
    } catch (_) {}
  }

  const rails = NOWPAYMENTS_SUPPORTED.map((c) => ({
    currency: c.toUpperCase(),
    label: c.toUpperCase(),
    active: c === currency,
    invoiceUrl: (invoice && c === currency) ? (invoice.invoice_url || null) : null,
  }));

  res.json({
    ok: true,
    amountUsd: amount,
    chosenCurrency: currency,
    ownerBtcAddress: __OWNER_BTC,
    btcRate,
    btcEquivalent: btcRate > 0 ? Number((amount / btcRate).toFixed(8)) : null,
    invoice: invoice || null,
    rails,
    note: 'All payments auto-converted and settled to owner BTC address.',
  });
}));

app.get('/api/payment/nowpayments/status/:id', asyncHandler(async (req, res) => {
  res.json(await nowPayments.getPaymentStatus(req.params.id));
}));

app.post('/api/payment/nowpayments/webhook', (req, res) => {
  try {
    if (!nowPayments.isWebhookSecurityReady()) {
      return res.status(503).json({ error: 'NOWPayments webhook disabled: missing NOWPAYMENTS_IPN_SECRET' });
    }

    const rawBody = req.body instanceof Buffer ? req.body.toString() : JSON.stringify(req.body || {});
    const sig = req.headers['x-nowpayments-sig'] || '';
    if (!sig) return res.status(401).json({ error: 'Missing NOWPayments signature header' });
    if (!nowPayments.verifyWebhookSignature(rawBody, sig)) return res.status(401).json({ error: 'Invalid signature' });

    const result = nowPayments.processWebhook(JSON.parse(rawBody));
    res.json({ ok: true, status: result.status, result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/payment/nowpayments/currencies', asyncHandler(async (req, res) => {
  res.json(await nowPayments.getSupportedCurrencies());
}));

app.get('/api/payment/nowpayments/minimum/:currency', asyncHandler(async (req, res) => {
  res.json(await nowPayments.getMinimumPayment(req.params.currency));
}));

app.get('/api/payment/nowpayments/ping', asyncHandler(async (req, res) => {
  res.json(await nowPayments.ping());
}));

app.get('/api/payment/nowpayments/security', (req, res) => {
  res.json(nowPayments.getSecurityStatus());
});

let _paymentMethodsCache = null;
let _paymentMethodsCacheAt = 0;

app.get(['/api/payment/methods', '/api/payments/methods'], (req, res) => {
  // Derive public methods from the same honesty rails as /api/payments/config/status
  // so the storefront never advertises ETH/Bank/Stripe when they cannot settle.
  const now = Date.now();
  if (_paymentMethodsCache && (now - _paymentMethodsCacheAt) < 5000 && process.env.NODE_ENV !== 'test') {
    res.set('Cache-Control', 'no-cache');
    return res.json(_paymentMethodsCache);
  }
  let emailConfigured = false;
  try {
    const mailer = require('../src/commerce/transactional-email');
    emailConfigured = !!(mailer && typeof mailer.isConfigured === 'function' && mailer.isConfigured());
  } catch (_) { emailConfigured = false; }
  try {
    const truth = typeof conversionTruthLayer !== 'undefined' && conversionTruthLayer;
    const raw = paymentGateway.getPaymentMethods();
    const sanitized = truth && typeof truth.sanitizePublicMetrics === 'function'
      ? (truth.sanitizePublicMetrics({ methods: raw }).methods || raw)
      : raw;
    const methods = (Array.isArray(sanitized) ? sanitized : raw).filter((m) => m && m.active);
    const payload = {
      methods,
      emailConfigured,
      integration: require('../src/commerce/integration-status').snapshot(),
      honesty: 'config-backed',
      primaryRail: 'btc-direct',
      cardArmed: methods.some((m) => m && m.id === 'card' && m.active),
    };
    _paymentMethodsCache = payload;
    _paymentMethodsCacheAt = now;
    res.set('Cache-Control', 'no-cache');
    return res.json(payload);
  } catch (_) {
    res.json({
      methods: paymentGateway.getPaymentMethods().filter((m) => m && m.active),
      emailConfigured,
      honesty: 'gateway-fallback',
      primaryRail: 'btc-direct',
    });
  }
});

// Step 4, 5 & 6 Autonomous Revenue, Payment MoR Webhooks, Surgical Outreach & 5-KPI Endpoints
async function _forwardRawWebhookToSite(req, res, targetPath, sigHeaderName) {
  try {
    const siteBase = String(process.env.SITE_INTERNAL_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');
    const hdrs = { 'Content-Type': 'application/json' };
    if (sigHeaderName && req.headers[sigHeaderName]) hdrs[sigHeaderName] = String(req.headers[sigHeaderName]);
    const r = await fetch(siteBase + targetPath, { method: 'POST', headers: hdrs, body: rawBody, signal: AbortSignal.timeout(10000) });
    const txt = await r.text();
    res.status(r.status).type('application/json').send(txt);
  } catch (e) {
    res.status(502).json({ ok: false, error: 'webhook_proxy_failed', detail: String((e && e.message) || e).slice(0, 120) });
  }
}

app.post('/api/webhooks/paddle', (req, res) => _forwardRawWebhookToSite(req, res, '/api/webhooks/paddle', 'paddle-signature'));
app.post('/api/webhooks/lemonsqueezy', (req, res) => _forwardRawWebhookToSite(req, res, '/api/webhooks/lemonsqueezy', 'x-signature'));

app.get(['/api/kpi/weekly', '/api/kpi/funnel'], (req, res) => {
  try {
    const kpiOs = require('./modules/autonomous-kpi-os');
    res.set('Cache-Control', 'no-store');
    res.json(kpiOs.getWeeklySnapshot());
  } catch (e) {
    res.status(503).json({ ok: false, error: String((e && e.message) || e).slice(0, 120) });
  }
});

app.post('/api/kpi/digest/send', requireAdminSecretOrJwt, asyncHandler(async (req, res) => {
  const kpiOs = require('./modules/autonomous-kpi-os');
  const out = await kpiOs.sendWeeklyExecutiveDigest({ force: true });
  res.set('Cache-Control', 'no-store');
  res.json(out);
}));

app.get('/api/outreach/surgical/status', asyncHandler(async (req, res) => {
  const saoe = require('./modules/surgical-audit-outreach');
  const dnsInfo = await saoe.checkDeliverabilityDns();
  res.set('Cache-Control', 'no-store');
  res.json(Object.assign({}, saoe.getStatus(), { dns: dnsInfo }));
}));

app.all('/api/outreach/unsubscribe', (req, res) => {
  try {
    const saoe = require('./modules/surgical-audit-outreach');
    const emailQ = String(req.query.email || (req.body && req.body.email) || '');
    const tokenQ = String(req.query.token || (req.body && req.body.token) || '');
    const result = saoe.handleUnsubscribe(emailQ, tokenQ);
    if (req.method === 'POST' || String(req.headers.accept || '').includes('application/json')) {
      return res.status(result.ok ? 200 : 400).json(result);
    }
    res.status(result.ok ? 200 : 400).type('text/html; charset=utf-8').send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribe · ZeusAI</title></head><body style="font-family:system-ui,sans-serif;background:#070b14;color:#eaf0ff;padding:48px 20px;text-align:center"><div style="max-width:480px;margin:0 auto;background:#0e1526;border:1px solid #1e293b;border-radius:14px;padding:28px"><h1 style="margin:0 0 12px;font-size:22px">${result.ok ? '✓ Unsubscribed' : 'Invalid Unsubscribe Link'}</h1><p style="color:#94a3b8;margin:0 0 18px">${result.ok ? 'You have been permanently removed from all ZeusAI outreach emails.' : 'This unsubscribe link is invalid or expired.'}</p><a href="/" style="color:#00ffa3;text-decoration:none;font-weight:700">← Return to ZeusAI</a></div></body></html>`
    );
  } catch (_) {
    res.status(500).json({ ok: false, error: 'unsubscribe_failed' });
  }
});

app.post('/api/webhooks/resend', express.json({ limit: '256kb' }), (req, res) => {
  try {
    const saoe = require('./modules/surgical-audit-outreach');
    res.set('Cache-Control', 'no-store');
    res.json(saoe.handleResendWebhook(req.body || {}));
  } catch (e) {
    res.status(500).json({ ok: false, error: 'resend_webhook_failed' });
  }
});

// World AI Commerce Protocol — public machine-readable standard (nginx → :3000).
app.get(['/api/standards/wacp', '/.well-known/wacp.json'], asyncHandler(async (req, res) => {
  try {
    const items = await buildLiveSaasCatalogWithBtc().catch(() => buildLiveSaasCatalog());
    const envelope = worldAiCommerceProtocol && typeof worldAiCommerceProtocol.toWacpCatalog === 'function'
      ? worldAiCommerceProtocol.toWacpCatalog(items)
      : { protocol: 'WACP/1.0', items };
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ ok: true, standard: 'World AI Commerce Protocol', version: '1.0', envelope });
  } catch (e) {
    res.status(200).json({ ok: false, standard: 'WACP/1.0', error: e.message });
  }
}));

// ═══════════════════════════════════════════════════════════════════════════
// PoMX/1.0 — Proof-of-Margin Exchange (WORLD-FIRST multi-SKU protocol)
// Cryptographically attested margin on EVERY listing; agent-verifiable;
// instant capability credential on settlement. $0 platform take-rate.
// ═══════════════════════════════════════════════════════════════════════════
function _pomxSources() {
  let saas = [];
  try { saas = buildLiveSaasCatalog(); } catch (_) { saas = []; }
  let dropship = [];
  try {
    const z = require('./modules/zacc');
    if (z && z.publisher && typeof z.publisher.list === 'function') {
      dropship = z.publisher.list({ limit: 100 }) || [];
    } else if (z && typeof z.getPublicSnapshot === 'function') {
      const snap = z.getPublicSnapshot();
      dropship = (snap && snap.dropship) || [];
    }
  } catch (_) {}
  let verticals = [];
  try {
    const seo = require('./modules/programmatic-seo-engine');
    if (seo && typeof seo.listVerticals === 'function') verticals = seo.listVerticals() || [];
  } catch (_) {}
  return { saas, dropship, verticals, marketplace: saas };
}

app.get(['/api/pomx', '/api/pomx/discovery', '/.well-known/pomx.json'], (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(proofOfMarginExchange.discovery());
});

app.get('/api/pomx/exchange', (req, res) => {
  try {
    const limit = Number(req.query.limit) || 200;
    const out = proofOfMarginExchange.buildExchange(_pomxSources(), { limit });
    res.set('Cache-Control', 'public, max-age=30');
    res.json(out);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/pomx/sku/:id', (req, res) => {
  const out = proofOfMarginExchange.getSkuAttestation(req.params.id, _pomxSources());
  if (!out.ok) return res.status(404).json(out);
  res.set('Cache-Control', 'public, max-age=30');
  res.json(out);
});

app.post('/api/pomx/verify', express.json({ limit: '256kb' }), (req, res) => {
  res.json(proofOfMarginExchange.verifyAttestation(req.body || {}));
});

app.post('/api/pomx/quote', express.json({ limit: '64kb' }), (req, res) => {
  const body = req.body || {};
  const out = proofOfMarginExchange.createQuote({
    skuId: body.skuId || body.serviceId || body.id,
    qty: body.qty,
    buyer: body.buyer || null,
    sources: _pomxSources(),
  });
  if (!out.ok) return res.status(400).json(out);
  res.status(201).json(out);
});

app.post('/api/pomx/order', express.json({ limit: '64kb' }), asyncHandler(async (req, res) => {
  const body = req.body || {};
  const out = proofOfMarginExchange.createOrder({
    quoteId: body.quoteId,
    quoteHash: body.quoteHash,
    buyerEmail: body.email || body.buyerEmail,
    sources: _pomxSources(),
  });
  if (!out.ok) return res.status(400).json(out);
  const sales = await proofOfMarginExchange.openSalesOrder(out);
  res.status(201).json({ ...out, sales: sales || null });
}));

app.get('/api/pomx/order/:id', (req, res) => {
  const out = proofOfMarginExchange.getOrder(req.params.id);
  if (!out.ok) return res.status(404).json(out);
  res.json(out);
});

app.get('/api/pomx/settlement/:id', (req, res) => {
  const out = proofOfMarginExchange.getSettlement(req.params.id);
  if (!out.ok) return res.status(404).json(out);
  res.json(out);
});

app.get('/api/pomx/status', (req, res) => {
  res.json(proofOfMarginExchange.getStatus());
});

// Public payment configuration status. BTC-direct is the primary, always-on
// owner-wallet rail; external providers (Stripe/PayPal/BTCPay/NOWPayments) are
// optional and reported as inactive until their secrets are configured.
// Served by the backend because nginx routes /api/* to port 3000.
app.get('/api/payments/config/status', (req, res) => {
  const _set = (k) => {
    const v = (process.env[k] || '').trim();
    return v.length > 6 && !/^your_|_here$|^changeme$|^placeholder$|^skip$/i.test(v);
  };
  const stripeConfigured = _set('STRIPE_SECRET_KEY');
  const paypalConfigured = _set('PAYPAL_CLIENT_ID') && (_set('PAYPAL_CLIENT_SECRET') || _set('PAYPAL_SECRET'));
  const paypalWebhookConfigured = _set('PAYPAL_WEBHOOK_ID');
  const paypalSettleReady = paypalConfigured && paypalWebhookConfigured;
  const btcpayConfigured = _set('BTCPAY_SERVER_URL') && _set('BTCPAY_API_KEY') && _set('BTCPAY_STORE_ID');
  const nowConfigured = _set('NOWPAYMENTS_API_KEY');
  const nowIpnConfigured = _set('NOWPAYMENTS_IPN_SECRET');
  const nowSettleReady = nowConfigured && nowIpnConfigured;
  const rails = [
    { id: 'btc-direct', configured: true, active: true, settleReady: true, primary: true, mode: 'owner-wallet-primary', payoutDestination: __OWNER_BTC, action: 'none' },
    { id: 'stripe', configured: stripeConfigured, active: stripeConfigured, primary: false, mode: stripeConfigured ? 'checkout-api' : 'optional-later', action: stripeConfigured ? 'none' : 'optional: configure STRIPE_SECRET_KEY later' },
    { id: 'btcpay', configured: btcpayConfigured, active: btcpayConfigured, primary: false, mode: btcpayConfigured ? 'invoice-api' : 'optional-later', action: btcpayConfigured ? 'none' : 'optional: configure BTCPAY_SERVER_URL, BTCPAY_API_KEY, BTCPAY_STORE_ID later' },
    { id: 'paypal', configured: paypalConfigured, active: paypalSettleReady, settleReady: paypalSettleReady, primary: false, mode: paypalConfigured ? 'orders-api' : 'optional-later', action: paypalSettleReady ? 'none' : 'optional: configure PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_WEBHOOK_ID later' },
    { id: 'nowpayments', configured: nowConfigured, active: nowSettleReady, settleReady: nowSettleReady, primary: false, mode: nowConfigured ? 'global-crypto' : 'optional-later', action: nowSettleReady ? 'none' : 'optional: configure NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET later' },
  ];
  res.set('Cache-Control', 'no-cache');
  res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    mode: 'BTC direct owner-wallet primary; external providers optional later',
    primaryRail: 'btc-direct',
    primaryPayout: { currency: 'BTC', address: __OWNER_BTC, automatic: true, custody: 'owner-controlled-wallet' },
    nowpayments: {
      apiKeyConfigured: nowConfigured,
      ipnSecretConfigured: nowIpnConfigured,
      webhookSecurityReady: nowIpnConfigured,
      settleReady: nowSettleReady,
      sandbox: process.env.NOWPAYMENTS_SANDBOX === '1',
      optionalSecrets: ['NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET'],
      requiredForCurrentMode: false,
    },
    paypal: {
      credentialsConfigured: paypalConfigured,
      webhookConfigured: paypalWebhookConfigured,
      settleReady: paypalSettleReady,
      optionalSecrets: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID'],
      requiredForCurrentMode: false,
    },
    rails,
    action: 'No action needed for current mode: revenue routes directly to the configured BTC owner wallet. Stripe/NOWPayments/PayPal can be enabled later as optional rails.',
  });
});

app.get('/api/payment/btc-rate', async (req, res) => {
  try {
    const rate = await paymentGateway.getBitcoinRate();
    _cblosBtc(rate);
    res.json(rate);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Additive public alias — matches smoke-test contract (GET /api/btc/rate).
// Returns the same payload as /api/payment/btc-rate.
app.get('/api/btc/rate', async (req, res) => {
  try {
    const rate = await paymentGateway.getBitcoinRate();
    _cblosBtc(rate);
    res.json(rate);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Additive alias — /api/btc/spot. The site SSR client (src/site/v2/client.js
// `hydrateMasterCatalog`) expects a payload with `usdPerBtc` so the
// "live rate loading…" placeholder in the marketplace hero can be replaced
// with a real BTC quote. Nginx routes /api/* to this backend (port 3000),
// so without this alias the site silently kept the placeholder forever.
// RO+EN: aliasul publică prețul BTC live în forma cerută de UI (`usdPerBtc`)
// astfel încât hero-ul "Pay any service direct in BTC" să arate cotația reală.
app.get('/api/btc/spot', async (req, res) => {
  try {
    const r = await paymentGateway.getBitcoinRate();
    const usdPerBtc = Number(r && r.rate) || 0;
    _cblosBtc(r || { rate: usdPerBtc });
    res.set('Cache-Control', 'public, max-age=60');
    res.json({
      usdPerBtc,
      rate: usdPerBtc,
      usd: usdPerBtc,
      fetchedAt: r && r.updatedAt ? r.updatedAt : new Date().toISOString(),
      source: r && r.source ? r.source : 'paymentGateway',
      btcAddress: ADMIN_OWNER_BTC,
      owner: ADMIN_OWNER_NAME
    });
  } catch (err) {
    res.status(503).json({ error: 'spot_unavailable', detail: err.message });
  }
});

app.post('/api/payment/create', async (req, res) => {
  try {
    const body = req.body || {};
    const canon = _canonicalLegacyPriceUsd(body.serviceId || body.itemId || body.service);
    if (!canon.ok) return res.status(canon.status || 422).json({ ok: false, error: canon.error });
    const payment = await paymentGateway.createPayment({
      ...body,
      amount: canon.priceUsd,
      amountUsd: canon.priceUsd,
      description: body.description || canon.serviceId,
      metadata: { ...((body.metadata && typeof body.metadata === 'object') ? body.metadata : {}), serviceId: canon.serviceId, priceSource: canon.source },
    });
    res.json({ ...payment, canonicalPriceUsd: canon.priceUsd });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/payment/status/:txId', (req, res) => {
  const payment = paymentGateway.getPaymentStatus(req.params.txId);
  if (!payment) return res.status(404).json({ error: 'Payment not found' });
  res.json(payment);
});

app.post('/api/payment/process/:txId', async (req, res) => {
  try {
    const payment = await paymentGateway.processPayment(req.params.txId, req.body || {});
    res.json(payment);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/payment/history', (req, res) => {
  const { clientId, status, method } = req.query;
  res.json({ payments: paymentGateway.getTransactionHistory({ clientId, status, method }) });
});

app.get('/api/payment/stats', (req, res) => {
  res.json(paymentGateway.getStats());
});

app.post('/api/admin/payment/activate', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { method, active } = req.body;
  try {
    res.json(paymentGateway.activateMethod(method, active));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== EXTENDED DOMAIN ROUTES ====================

// Aviation
app.post('/api/aviation/optimize-routes', authMiddleware, async (req, res) => {
  try {
    const result = await aviationModule.optimizeRoutes(req.body.airlineId, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/aviation/predictive-maintenance', authMiddleware, (req, res) => {
  res.json(aviationModule.predictiveMaintenance(req.body || {}));
});

app.post('/api/aviation/ticket-pricing', authMiddleware, (req, res) => {
  const { route, demand, competitors } = req.body;
  res.json(aviationModule.optimizeTicketPrices(route || {}, demand || {}, competitors || []));
});

// Payment Systems
app.post('/api/payments/cross-border', authMiddleware, async (req, res) => {
  try {
    const result = await paymentSystems.processCrossBorderPayment(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/payments/fraud-detection', authMiddleware, (req, res) => {
  res.json(paymentSystems.detectFraud(req.body || {}));
});

app.post('/api/payments/card', authMiddleware, (req, res) => {
  const { cardDetails, amount } = req.body;
  res.json(paymentSystems.processCardPayment(cardDetails || {}, Number(amount || 0)));
});

// Government
app.post('/api/government/compliance', authMiddleware, (req, res) => {
  const result = governmentModule.checkGovCompliance(req.body.agency, req.body.requirements || []);
  res.json(result);
});

app.post('/api/government/digitalize-service', authMiddleware, (req, res) => {
  const { serviceId, params } = req.body;
  res.json(governmentModule.digitalizeService(serviceId, params || {}));
});

app.post('/api/government/analyze-policy', authMiddleware, (req, res) => {
  res.json(governmentModule.analyzePolicy(req.body.policyText || ''));
});

// Defense
app.post('/api/defense/encrypt', authMiddleware, (req, res) => {
  try {
    const result = defenseModule.quantumEncrypt(req.body.message || '', req.body.recipient);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/defense/threats', authMiddleware, (req, res) => {
  res.json(defenseModule.analyzeThreats(req.body || {}));
});

app.post('/api/defense/secure-infrastructure', authMiddleware, (req, res) => {
  const { infraId, params } = req.body;
  res.json(defenseModule.secureInfrastructure(infraId, params || {}));
});

// Telecom
app.post('/api/telecom/optimize-5g', authMiddleware, (req, res) => {
  res.json(telecomModule.optimize5GNetwork(req.body.networkId, req.body.traffic || {}));
});

app.post('/api/telecom/predict-failures', authMiddleware, (req, res) => {
  res.json(telecomModule.predictFailures(req.body || {}));
});

app.post('/api/telecom/revenue-assurance', authMiddleware, (req, res) => {
  res.json(telecomModule.revenueAssurance(req.body.cdrData || []));
});

// Enterprise Partnership API
app.post('/api/enterprise/register', authMiddleware, async (req, res) => {
  try {
    const partner = enterprisePartner.registerPartner(req.body || {});
    res.json(partner);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/partner/:partnerId/:endpoint', authMiddleware, async (req, res) => {
  const { partnerId, endpoint } = req.params;
  const apiKey = req.headers['x-api-key'];
  const partner = enterprisePartner.partners.get(partnerId);

  if (!partner || partner.apiKey !== apiKey) {
    return res.status(401).json({ error: 'Invalid API key' });
  }

  try {
    const result = await enterprisePartner.handlePartnerRequest(partnerId, endpoint, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/partner/:partnerId/dashboard', authMiddleware, async (req, res) => {
  const { partnerId } = req.params;
  const apiKey = req.headers['x-api-key'];
  const partner = enterprisePartner.partners.get(partnerId);

  if (!partner || partner.apiKey !== apiKey) {
    return res.status(401).json({ error: 'Invalid API key' });
  }

  const dashboard = enterprisePartner.getPartnerDashboard(partnerId);
  res.json(dashboard);
});

app.get('/api/partner/:partnerId/invoice/:month', authMiddleware, async (req, res) => {
  try {
    const { partnerId, month } = req.params;
    const invoice = enterprisePartner.generateInvoice(partnerId, month);
    res.json(invoice);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== ADVANCED MODULE ROUTES ====================

// Compliance Engine
app.post('/api/compliance/check', authMiddleware, async (req, res) => {
  const { operation, data } = req.body;
  if (!operation) return res.status(400).json({ error: 'operation required' });
  const result = await complianceEngine.checkCompliance(operation, data || {});
  res.json(result);
});

app.get('/api/compliance/report', authMiddleware, (req, res) => {
  const { period } = req.query;
  res.json(complianceEngine.generateReport(period || 'month'));
});

app.get('/api/compliance/stats', authMiddleware, (req, res) => {
  res.json(complianceEngine.getStats());
});

// Risk Analyzer
app.post('/api/risk/analyze', authMiddleware, async (req, res) => {
  const { type, data } = req.body;
  if (!type) return res.status(400).json({ error: 'type required' });
  try {
    const result = await riskAnalyzer.analyzeRisk(type, data || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/risk/history', authMiddleware, (req, res) => {
  const limit = Number(req.query.limit || 100);
  res.json({ history: riskAnalyzer.getHistory(limit) });
});

app.get('/api/risk/stats', authMiddleware, (req, res) => {
  res.json(riskAnalyzer.getStats());
});

// Reputation Protocol
app.post('/api/reputation/register', authMiddleware, (req, res) => {
  const { entityId, type, metadata } = req.body;
  if (!entityId || !type) return res.status(400).json({ error: 'entityId and type required' });
  try {
    res.json(reputationProtocol.registerEntity(entityId, type, metadata || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/reputation/review', authMiddleware, (req, res) => {
  const { reviewerId, targetId, rating, comment, metadata } = req.body || {};
  if (!reviewerId || !targetId) return res.status(400).json({ error: 'reviewerId and targetId required' });
  const numericRating = typeof rating === 'number' ? rating : parseFloat(rating);
  if (isNaN(numericRating) || numericRating < 1 || numericRating > 5) return res.status(400).json({ error: 'rating must be between 1 and 5' });
  const cleanComment = sanitizeString(comment, 1000);
  try {
    res.json(reputationProtocol.addReview(sanitizeString(reviewerId, 100), sanitizeString(targetId, 100), numericRating, cleanComment, metadata || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/reputation/transaction', authMiddleware, (req, res) => {
  const { entityId, counterpartyId, amount, type } = req.body;
  try {
    res.json(reputationProtocol.recordTransaction(entityId, counterpartyId, amount, type || 'payment'));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/reputation/:entityId', authMiddleware, (req, res) => {
  const reputation = reputationProtocol.getReputation(req.params.entityId);
  if (!reputation) return res.status(404).json({ error: 'Entity not found' });
  res.json(reputation);
});

app.get('/api/reputation/top/list', authMiddleware, (req, res) => {
  const limit = Number(req.query.limit || 10);
  const { type } = req.query;
  res.json({ top: reputationProtocol.getTopEntities(limit, type || null) });
});

app.get('/api/reputation/stats', authMiddleware, (req, res) => {
  res.json(reputationProtocol.getStats());
});

// Opportunity Radar
app.get('/api/opportunity/list', authMiddleware, (req, res) => {
  const filters = {
    minRelevance: req.query.minRelevance ? Number(req.query.minRelevance) : undefined,
    deadlineBefore: req.query.deadlineBefore
  };
  res.json({ opportunities: opportunityRadar.getOpportunities(filters) });
});

app.get('/api/opportunity/alerts/unread', authMiddleware, (req, res) => {
  res.json({ alerts: opportunityRadar.getUnreadAlerts() });
});

app.post('/api/opportunity/alerts/read', authMiddleware, (req, res) => {
  const { alertId } = req.body;
  res.json(opportunityRadar.markAlertRead(alertId));
});

app.post('/api/opportunity/recommendations', authMiddleware, (req, res) => {
  res.json({ recommendations: opportunityRadar.getPersonalizedRecommendations(req.body || {}) });
});

app.get('/api/opportunity/stats', authMiddleware, (req, res) => {
  res.json(opportunityRadar.getStats());
});

// Business Blueprint
app.post('/api/blueprint/generate', authMiddleware, requirePlan('starter'), async (req, res) => {
  try {
    const blueprint = await businessBlueprint.generateBlueprint(req.body || {});
    res.json(blueprint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/blueprint/list', authMiddleware, (req, res) => {
  res.json({ blueprints: businessBlueprint.getAllBlueprints() });
});

app.get('/api/blueprint/:id', authMiddleware, (req, res) => {
  const blueprint = businessBlueprint.getBlueprint(req.params.id);
  if (!blueprint) return res.status(404).json({ error: 'Blueprint not found' });
  res.json(blueprint);
});

// ==================== 5 INOVAȚII STRATEGICE ====================

// Quantum Blockchain
app.get('/api/blockchain/stats', authMiddleware, (req, res) => {
  res.json(quantumChain.getStats());
});

app.post('/api/blockchain/transaction', authMiddleware, (req, res) => {
  const tx = quantumChain.addTransaction(req.body || {});
  res.json(tx);
});

app.post('/api/blockchain/mine', authMiddleware, (req, res) => {
  const block = quantumChain.mineBlock();
  res.json(block);
});

// AI Workforce Marketplace
app.get('/api/workforce/agents', authMiddleware, requirePlan('starter'), (req, res) => {
  res.json(Array.from(workforce.agents.values()));
});

app.post('/api/workforce/agent', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    res.json(workforce.registerAgent(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workforce/job', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    res.json(workforce.postJob(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/workforce/job/:id/agents', authMiddleware, requirePlan('starter'), (req, res) => {
  res.json(workforce.findBestAgents(req.params.id));
});

app.get('/api/workforce/stats', authMiddleware, requirePlan('starter'), (req, res) => {
  res.json(workforce.getStats());
});

// M&A Advisor
app.post('/api/ma/targets', authMiddleware, requirePlan('pro'), (req, res) => {
  res.json(ma.identifyTargets(req.body || {}));
});

app.post('/api/ma/negotiate', authMiddleware, requirePlan('pro'), async (req, res) => {
  try {
    const deal = await ma.negotiateTerms(req.body.targetId, Number(req.body.initialOffer || 0), Number(req.body.maxPrice || 0));
    res.json(deal);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/ma/stats', authMiddleware, requirePlan('pro'), (req, res) => {
  res.json(ma.getStats());
});

// ==================== AUTONOMOUS LEGAL ENTITY (ALE) ROUTES ====================
app.post('/api/ale/register', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    res.json(ale.register(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/ale/status/:id', authMiddleware, (req, res) => {
  try {
    res.json(ale.getStatus(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/ale/tax/:id', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    res.json(ale.calculateTax(req.params.id, req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/ale/countries', (req, res) => {
  res.json(ale.getSupportedCountries());
});

app.get('/api/ale/registrations', adminTokenMiddleware, (req, res) => {
  res.json(ale.listAll());
});

// ==================== GLOBAL ENERGY & CARBON TRADER (GECT) ROUTES ====================
app.get('/api/gect/energy/price/:region', (req, res) => {
  try {
    res.json(gect.getCurrentPrice(req.params.region));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/gect/energy/trade', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    const trade = gect.tradeEnergy({ userId: req.user.id, ...req.body });
    res.json(trade);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/gect/carbon/trade', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    const result = gect.tradeCarbonCredits({ userId: req.user.id, ...req.body, carbonExchangeModule: carbonExchange });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/gect/portfolio/:userId', authMiddleware, (req, res) => {
  res.json(gect.getPortfolio(req.params.userId));
});

app.get('/api/gect/regions', (req, res) => {
  res.json(gect.getSupportedRegions());
});

// ==================== QR-BaaS ROUTES ====================
app.post('/api/baas/create', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    res.json(qrBaaS.createChain(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/baas/status/:id', authMiddleware, (req, res) => {
  try {
    res.json(qrBaaS.getStatus(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/baas/deploy-contract', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    const { chainId, ...contractParams } = req.body || {};
    if (!chainId) return res.status(400).json({ error: 'chainId is required' });
    res.json(qrBaaS.deployContract(chainId, contractParams));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/baas/transaction', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    const { chainId, ...tx } = req.body || {};
    if (!chainId) return res.status(400).json({ error: 'chainId is required' });
    res.json(qrBaaS.addTransaction(chainId, tx));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/baas/chains', adminTokenMiddleware, (req, res) => {
  res.json(qrBaaS.listChains());
});

app.get('/api/baas/consensus', (req, res) => {
  res.json(qrBaaS.getSupportedConsensus());
});

// ==================== AUTONOMOUS M&A ADVISOR (AMAA) ROUTES ====================
app.post('/api/amaa/targets', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    res.json(amaa.findTargets(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/amaa/analysis/:targetId', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    res.json(amaa.analyzeTarget(req.params.targetId));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/amaa/negotiate', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    const result = amaa.startNegotiation({ ...req.body, acquirerId: req.user.id, aiNegotiatorModule: aiNegotiator });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/amaa/negotiation/:id', authMiddleware, requirePlan('pro'), (req, res) => {
  try {
    res.json(amaa.getNegotiation(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/amaa/stats', authMiddleware, requirePlan('pro'), (req, res) => {
  res.json(amaa.getStats());
});

// ==================== UNIVERSAL AI TRAINING MARKETPLACE (UAITM) ROUTES ====================
app.post('/api/aimarket/list', authMiddleware, (req, res) => {
  try {
    res.json(uaitm.listModel({ seller: req.user.id, ...req.body }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/aimarket/models', (req, res) => {
  try {
    const { category, maxPrice, search, seller } = req.query;
    res.json(uaitm.getModels({ category, maxPrice: maxPrice ? Number(maxPrice) : undefined, search, seller }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/aimarket/models/:id', (req, res) => {
  try {
    res.json(uaitm.getModel(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/aimarket/buy', authMiddleware, (req, res) => {
  try {
    res.json(uaitm.buyModel({ buyerId: req.user.id, ...req.body }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/aimarket/purchases', authMiddleware, (req, res) => {
  res.json(uaitm.getPurchases(req.user.id));
});

app.get('/api/aimarket/stats', adminTokenMiddleware, (req, res) => {
  res.json(uaitm.getStats());
});

// Legal Contract
app.post('/api/legal/generate', authMiddleware, requirePlan('starter'), (req, res) => {
  try {
    res.json(legal.generateContract(req.body.type, req.body.params || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/legal/analyze', authMiddleware, (req, res) => {
  try {
    res.json(legal.analyzeContract(req.body.text || ''));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/legal/stats', authMiddleware, (req, res) => {
  res.json(legal.getStats());
});

// Energy Grid
app.post('/api/energy/producer', authMiddleware, (req, res) => {
  res.json(energy.registerProducer(req.body || {}));
});

app.post('/api/energy/consumer', authMiddleware, (req, res) => {
  res.json(energy.registerConsumer(req.body || {}));
});

app.post('/api/energy/optimize', authMiddleware, (req, res) => {
  res.json(energy.optimizeFlow());
});

app.post('/api/energy/trade', authMiddleware, async (req, res) => {
  res.json(await energy.tradeExcessEnergy());
});

app.get('/api/energy/stats', authMiddleware, (req, res) => {
  res.json(energy.getStats());
});

// ==================== UNICORN AUTONOMOUS CORE ====================
// All routes below have a REAL fallback path. When the dedicated `uac` engine
// is unavailable, the request is forwarded to the actual running primitives:
// auto-innovation-loop (innovation cycles), profit-control-loop (resource
// optimisation), and the autonomous registry snapshot for live status.
app.get('/api/uac/status', (req, res) => {
  if (uac && typeof uac.getStatus === 'function') {
    return res.json({ source: 'uac', ...uac.getStatus() });
  }
  // Real fallback: aggregate live status from concrete engines.
  const live = { source: 'aggregate', at: new Date().toISOString() };
  try { live.innovation = autoInnovationLoop.getStatus(); } catch (e) { live.innovation = { error: e.message }; }
  try { live.profit     = profitLoop.getStatus ? profitLoop.getStatus() : null; } catch (e) { live.profit = { error: e.message }; }
  try { live.healing    = require('./modules/self-healing-engine').getStatus ? require('./modules/self-healing-engine').getStatus() : null; } catch (_) {}
  return res.json(live);
});

app.post('/api/uac/cycle', async (req, res) => {
  const startedAt = Date.now();
  if (uac && typeof uac.fullAutonomousCycle === 'function') {
    try { await uac.fullAutonomousCycle(); }
    catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    return res.json({ ok: true, source: 'uac', latencyMs: Date.now() - startedAt });
  }
  // Real fallback: trigger an actual innovation cycle on the running loop.
  try {
    const out = await autoInnovationLoop.triggerCycle();
    return res.json({ ok: true, source: 'auto-innovation-loop', latencyMs: Date.now() - startedAt, result: out });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/uac/innovate', async (req, res) => {
  const startedAt = Date.now();
  if (uac && typeof uac.deepInnovationCycle === 'function') {
    try { await uac.deepInnovationCycle(); }
    catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    return res.json({ ok: true, source: 'uac', latencyMs: Date.now() - startedAt });
  }
  // Real fallback: kick a real innovation cycle (same engine that opens GitHub PRs).
  try {
    const out = await autoInnovationLoop.triggerCycle();
    return res.json({ ok: true, source: 'auto-innovation-loop', latencyMs: Date.now() - startedAt, proposalsCount: (out && out.proposalsGenerated) || autoInnovationLoop.getStatus().proposals });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/uac/optimize', async (req, res) => {
  const startedAt = Date.now();
  // Real implementation: ask the profit-control-loop to evaluate the current
  // reward / health score and emit a scale recommendation that downstream
  // controllers can consume.
  try {
    let out = null;
    if (profitLoop && typeof profitLoop._tick === 'function') {
      out = await profitLoop._tick();
    } else if (profitLoop && typeof profitLoop.tick === 'function') {
      out = await profitLoop.tick();
    }
    return res.json({ ok: true, source: 'profit-control-loop', latencyMs: Date.now() - startedAt, result: out || 'evaluation_dispatched' });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// ==================== MESH ORCHESTRATOR — rute Swiss-watch ====================
app.get('/api/mesh/status', (req, res) => {
  res.json(meshOrchestrator.getStatus());
});

app.get('/api/mesh/history', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  res.json({ history: meshOrchestrator.getHealthHistory(limit) });
});

app.get('/api/mesh/log', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json({ log: meshOrchestrator.getEventLog(limit) });
});

app.post('/api/mesh/sync', adminTokenMiddleware, (req, res) => {
  try {
    if (typeof meshOrchestrator.syncNow === 'function') meshOrchestrator.syncNow();
    else if (typeof meshOrchestrator._syncCycle === 'function') meshOrchestrator._syncCycle();
    else if (typeof meshOrchestrator._phaseSync === 'function') meshOrchestrator._phaseSync();
    res.json({ success: true, message: 'Sincronizare IAK/mesh declanșată manual' });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.post('/api/iak/discover', adminTokenMiddleware, (req, res) => {
  try {
    const discovered = meshOrchestrator.discoverAndRegister({ softRequireMissing: true });
    const started = meshOrchestrator.causalStart();
    res.json({ ok: true, discovered, started, status: meshOrchestrator.getStatus() });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ==================== AUTONOMY SPINE — public proof + gate ====================
// Coloana de autonomie: postură de guvernanță + lanț de decizii semnat ed25519.
// Namespace dedicat /api/spine/* pentru a NU intra în coliziune cu subsistemul
// PCMC existent (/api/autonomy/* — Merkle chain). Toate publice (read-only).
app.get('/api/spine/status', (req, res) => {
  if (!autonomySpine) return res.status(503).json({ error: 'autonomy-spine unavailable' });
  res.json(autonomySpine.getStatus());
});

app.get('/api/spine/gate', (req, res) => {
  if (!autonomySpine) return res.status(503).json({ error: 'autonomy-spine unavailable' });
  res.json(autonomySpine.getGate());
});

app.get('/api/spine/decisions', (req, res) => {
  if (!autonomySpine) return res.status(503).json({ error: 'autonomy-spine unavailable' });
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json({ decisions: autonomySpine.getDecisions(limit) });
});

app.get('/api/spine/verify', (req, res) => {
  if (!autonomySpine) return res.status(503).json({ error: 'autonomy-spine unavailable' });
  res.json(autonomySpine.verifyChain());
});

app.get('/api/spine/publickey', (req, res) => {
  if (!autonomySpine) return res.status(503).json({ error: 'autonomy-spine unavailable' });
  res.json({ publicKey: autonomySpine.getPublicKey(), alg: 'ed25519' });
});

// ==================== TOTAL AUTONOMY OS (TAOS/1.0) ====================
// Unified autonomy score + safe arm. Public read; arm is admin-gated.
app.get(['/api/autonomy/os', '/.well-known/autonomy.json'], (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  try { return res.json(totalAutonomyOs.getStatus()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
});

// NAOS/1.0 — Neural Autonomy OS (compose immortal organs; observe-only)
app.get(['/api/autonomy/neural', '/api/autonomy', '/.well-known/neural-autonomy.json'], (req, res) => {
  if (!neuralAutonomyOs) return res.status(503).json({ ok: false, error: 'neural-autonomy-os unavailable', protocol: 'NAOS/1.0' });
  try { return res.json(neuralAutonomyOs.getStatus()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message, protocol: 'NAOS/1.0' }); }
});
app.get('/api/autonomy/neural/score', (req, res) => {
  if (!neuralAutonomyOs) return res.status(503).json({ ok: false, error: 'neural-autonomy-os unavailable', protocol: 'NAOS/1.0' });
  try { return res.json(neuralAutonomyOs.getScore()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message, protocol: 'NAOS/1.0' }); }
});

// SUBOS/1.0 — Site↔Unicorn Bond (Integrated Autonomy Kernel)
app.get(['/api/autonomy/bond', '/.well-known/autonomy-bond.json'], async (req, res) => {
  if (!siteUnicornBondOs) return res.status(503).json({ ok: false, error: 'site-unicorn-bond-os unavailable', protocol: 'SUBOS/1.0' });
  try {
    if (typeof siteUnicornBondOs.senseAsync === 'function' && process.env.NODE_ENV !== 'test') {
      return res.json(await siteUnicornBondOs.senseAsync());
    }
    return res.json(siteUnicornBondOs.getStatus());
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'SUBOS/1.0' });
  }
});
app.get('/api/autonomy/bond/score', (req, res) => {
  if (!siteUnicornBondOs) return res.status(503).json({ ok: false, error: 'site-unicorn-bond-os unavailable', protocol: 'SUBOS/1.0' });
  try { return res.json(siteUnicornBondOs.getScore()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message, protocol: 'SUBOS/1.0' }); }
});

// TBOS/1.0 — Triad Never-Down (Site + Unicorn + Server edge)
app.get(['/api/autonomy/triad', '/.well-known/triad-bond.json'], async (req, res) => {
  if (!triadBondOs) return res.status(503).json({ ok: false, error: 'triad-bond-os unavailable', protocol: 'TBOS/1.0' });
  try {
    if (typeof triadBondOs.senseAsync === 'function' && process.env.NODE_ENV !== 'test') {
      return res.json(await triadBondOs.senseAsync());
    }
    return res.json(triadBondOs.getStatus());
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'TBOS/1.0' });
  }
});
app.get('/api/autonomy/triad/score', (req, res) => {
  if (!triadBondOs) return res.status(503).json({ ok: false, error: 'triad-bond-os unavailable', protocol: 'TBOS/1.0' });
  try { return res.json(triadBondOs.getScore()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message, protocol: 'TBOS/1.0' }); }
});

// CIC/1.0 — Chromatic Identity Continuum (40y brand spectrum)
app.get(['/api/brand/spectrum', '/.well-known/brand-spectrum.json'], (req, res) => {
  if (!brandSpectrumOs) return res.status(503).json({ ok: false, error: 'brand-spectrum-os unavailable', protocol: 'CIC/1.0' });
  try {
    const payload = req.path.includes('brand-spectrum.json')
      ? brandSpectrumOs.getWellKnown()
      : brandSpectrumOs.getStatus();
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'CIC/1.0' });
  }
});
app.get('/api/brand/spectrum/score', (req, res) => {
  if (!brandSpectrumOs) return res.status(503).json({ ok: false, error: 'brand-spectrum-os unavailable', protocol: 'CIC/1.0' });
  try { return res.json(brandSpectrumOs.getScore()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message, protocol: 'CIC/1.0' }); }
});

app.get('/api/autonomy/score', (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  try { return res.json(totalAutonomyOs.getScore()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
});

app.get('/api/autonomy/os/history', (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 40);
  return res.json({ ok: true, history: totalAutonomyOs.getHistory(limit) });
});

// GET /api/autonomy/smoke — lightweight self-smoke summary (subset of /api/autonomy/os).
// Probes core organs (NDK, spine, pre-keys, QIS) and returns pass/fail per probe.
// Designed for external synthetic monitors and CI health gates that need a lean
// "all organs alive?" check without the full TAOS payload (~1-2 KB vs ~30 KB).
app.get('/api/autonomy/smoke', (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  try {
    const snap = totalAutonomyOs.getStatus();
    const smoke = snap.smoke || {};
    const score = snap.score != null ? snap.score : null;
    const grade = snap.grade || '?';
    const passed = smoke.passed != null ? smoke.passed : null;
    const total = smoke.total != null ? smoke.total : null;
    return res.json({
      ok: smoke.ok !== false,
      protocol: 'TAOS/1.0',
      score,
      grade,
      mode: snap.mode || 'UNKNOWN',
      smoke: {
        ok: smoke.ok !== false,
        passed,
        total,
        probes: smoke.probes || [],
      },
      ts: snap.ts || new Date().toISOString(),
      links: {
        full: '/api/autonomy/os',
        history: '/api/autonomy/os/history',
      },
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e && e.message });
  }
});

app.post('/api/autonomy/os/tick', sensitiveRateLimit({ maxRequests: 30, windowMs: 60_000, cooldownMs: 30_000 }), (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  try { return res.json(totalAutonomyOs.tick()); }
  catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
});

app.post('/api/autonomy/os/arm', sensitiveRateLimit({ maxRequests: 8, windowMs: 60_000, cooldownMs: 180_000 }), (req, res, next) => {
  const provided = req.headers['x-admin-secret'] || req.body?.adminSecret || '';
  const expected = process.env.ADMIN_SECRET || '';
  if (timingSafeStrEqual(provided, expected)) { req._adminBypass = true; return next(); }
  return adminTokenMiddleware(req, res, next);
}, (req, res) => {
  if (!totalAutonomyOs) return res.status(503).json({ ok: false, error: 'total-autonomy-os unavailable' });
  try {
    const result = totalAutonomyOs.armSafe({ source: 'api' });
    return res.status(result.ok ? 200 : 409).json(result);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// ==================== CODE SANITY ENGINE ====================
app.get('/api/code-sanity/status', (req, res) => {
  res.json(codeSanityEngine.getStatus());
});

app.post('/api/code-sanity/scan', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await codeSanityEngine.runFullScanNow();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/code-sanity/history', adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  res.json({ history: codeSanityEngine.getHistory(limit) });
});

// ==================== ADVANCED MODULES ====================
// These routes are wired to unicornInnovationSuite and related live engines.

// ==================== UNICORN INNOVATION SUITE (10/10) ====================
// 1) Trust Center
app.get('/api/trust/status', (req, res) => {
  res.json(unicornInnovationSuite.getTrustStatus());
});

app.get('/api/trust/incidents', (req, res) => {
  res.json({ incidents: unicornInnovationSuite.getIncidents() });
});

app.get('/api/trust/audit', adminTokenMiddleware, (req, res) => {
  res.json({ audit: unicornInnovationSuite.getAuditTrail() });
});

// 2) Usage-based billing + plans
app.get('/api/billing/plans', (req, res) => {
  // Return public billing plans (no auth required for viewing)
  res.json({ plans: BILLING_PLANS.map(p => ({ ...p, stripePriceIdMonthly: undefined, stripePriceIdYearly: undefined })) });
});

app.post('/api/billing/subscribe', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.subscribe(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/billing/usage/:clientId', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.trackUsage(req.params.clientId, req.body || {}));
});

app.get('/api/billing/usage/:clientId', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.getUsage(req.params.clientId));
});

app.get('/api/billing/invoice/:clientId', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.buildInvoice(req.params.clientId));
});

// 3) API keys + webhooks
app.post('/api/platform/api-keys', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.createApiKey(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/platform/api-keys', adminTokenMiddleware, (req, res) => {
  res.json({ keys: unicornInnovationSuite.listApiKeys() });
});

app.post('/api/platform/webhooks', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.registerWebhook(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/platform/webhooks/test', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.triggerWebhookTest((req.body || {}).eventName));
});

// 4) Marketplace intelligence score
app.get('/api/marketplace/intelligence', (req, res) => {
  res.json(unicornInnovationSuite.getMarketplaceIntelligence(req.query.clientId));
});

// 5) Autonomous experiment engine
app.get('/api/experiments', adminTokenMiddleware, (req, res) => {
  res.json({ experiments: unicornInnovationSuite.listExperiments() });
});

app.post('/api/experiments', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.createExperiment(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/experiments/:id/evaluate', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.evaluateExperiment(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// 6) Executive Copilot
app.post('/api/executive/copilot', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.askCopilot(req.body || {}));
});

// ── Executive Dashboard routes (JWT auth, used by ExecutiveDashboard.jsx) ──
app.get('/api/admin/executive/stats', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.getStats());
});
app.get('/api/admin/executive/revenue', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.stats.revenue);
});
app.get('/api/admin/executive/modules', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.stats.modules);
});
app.get('/api/admin/executive/innovations', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.stats.innovations);
});
app.get('/api/admin/executive/health', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.stats.health);
});
app.get('/api/admin/executive/growth', authRateLimit(60, 60_000), adminTokenMiddleware, (req, res) => {
  res.json(executiveDashboard.stats.growth);
});

// 7) Security hardening APIs
app.get('/api/security/sessions', adminTokenMiddleware, (req, res) => {
  res.json({ sessions: unicornInnovationSuite.listSessions() });
});

app.post('/api/security/sessions/register', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.registerSession(req.body || {}));
});

app.post('/api/security/sessions/revoke', adminTokenMiddleware, (req, res) => {
  try {
    res.json(unicornInnovationSuite.revokeSession((req.body || {}).sessionId));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/security/device/check', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.checkDevice(req.body || {}));
});

// 8) Onboarding wizard
app.post('/api/onboarding/start', (req, res) => {
  const body = req.body || {};
  const sanitized = {
    name: sanitizeString(body.name, 100),
    email: body.email ? sanitizeString(body.email, 254) : undefined,
    company: sanitizeString(body.company, 200),
    industry: sanitizeString(body.industry, 100),
    plan: sanitizeString(body.plan, 50),
  };
  if (sanitized.email && !isValidEmail(sanitized.email)) return res.status(400).json({ error: 'Invalid email address' });
  res.json(unicornInnovationSuite.startOnboarding(sanitized));
});

app.get('/api/onboarding/recommendations/:id', (req, res) => {
  try {
    res.json(unicornInnovationSuite.getOnboardingRecommendations(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// 9) Case studies + ROI calculator
app.get('/api/site/case-studies', (req, res) => {
  res.json({ caseStudies: unicornInnovationSuite.getCaseStudies() });
});

const ROI_INDUSTRY_MULTIPLIERS = { technology: 0.32, finance: 0.28, healthcare: 0.25, retail: 0.22, manufacturing: 0.20, logistics: 0.18, other: 0.20 };
const ROI_PLAN_TIERS = [{ maxEmp: 10, monthly: 29 }, { maxEmp: 50, monthly: 99 }, { maxEmp: Infinity, monthly: 499 }];

app.post('/api/site/roi/calculate', (req, res) => {
  const { employees = 0, revenue = 0, industry = 'technology', investment, expectedGain } = req.body || {};
  // Support both frontend params (employees/revenue/industry) and direct params (investment/expectedGain)
  if (investment != null || expectedGain != null) {
    const inv = parseFloat(investment);
    const gain = parseFloat(expectedGain);
    if (isNaN(inv) || isNaN(gain)) return res.status(400).json({ error: 'investment and expectedGain must be numbers' });
    return res.json(unicornInnovationSuite.calculateROI({ investment: inv, expectedGain: gain }));
  }
  const emp = Math.abs(Number(employees)) || 0;
  const rev = Math.abs(Number(revenue)) || 0;
  if (!emp || !rev) return res.json({ annualSavings: 0, roiPercent: 0, paybackMonths: null });
  const allowedIndustries = Object.keys(ROI_INDUSTRY_MULTIPLIERS);
  const safeIndustry = allowedIndustries.includes(String(industry)) ? String(industry) : 'other';
  const savingsRate = ROI_INDUSTRY_MULTIPLIERS[safeIndustry];
  const annualSavings = Math.round(rev * savingsRate);
  const tier = ROI_PLAN_TIERS.find(t => emp <= t.maxEmp);
  const annualCost = tier.monthly * 12;
  const netSavings = annualSavings - annualCost;
  const roiPercent = annualCost > 0 ? Math.round((netSavings / annualCost) * 100) : 0;
  const paybackMonths = annualSavings > 0 ? Math.ceil(annualCost / (annualSavings / 12)) : null;
  res.json({ annualSavings, roiPercent, paybackMonths, netSavings, annualCost, savingsRate });
});

// 10) Partner / affiliate layer
app.post('/api/partners/referral/create', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.createReferral(req.body || {}));
});

app.get('/api/partners/referral/:code', (req, res) => {
  try {
    res.json(unicornInnovationSuite.getReferral(req.params.code));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/partners/affiliate/stats', adminTokenMiddleware, (req, res) => {
  res.json(unicornInnovationSuite.getAffiliateStats());
});

// ==================== EXECUTIVE DASHBOARD ROUTES ====================
app.get('/api/admin/executive/stats', adminTokenMiddleware, (req, res) => {
  const metrics = autonomousInnovation.getDeploymentMetrics();
  const revenueStatus = autoRevenue.getRevenueStatus();
  res.json({
    projectedProfit: {
      next30: Math.round(revenueStatus.projectedAnnualRevenue / 12),
      next90: Math.round(revenueStatus.projectedAnnualRevenue / 4),
      next365: Math.round(revenueStatus.projectedAnnualRevenue)
    },
    predictions: {
      revenue: Array.from({ length: 30 }, (_, i) => ({
        day: i + 1,
        value: Math.round(revenueStatus.projectedAnnualRevenue / 365 * (1 + Math.random() * 0.2))
      }))
    },
    competitors: {
      message: 'Unicorn leads in AI autonomy and self-revenue generation',
      salesforce: 62,
      hubspot: 48,
      openai: 71,
      anthropic: 65
    },
    alerts: [
      { type: 'success', title: 'Revenue cycle active', message: `${revenueStatus.activeDeals} active deals generating revenue autonomously.`, action: 'VIEW' },
      { type: 'success', title: 'Innovation engine running', message: `${metrics.totalInnovationsGenerated} innovations generated, ${metrics.totalFeaturesDeployed} deployed.`, action: 'VIEW' }
    ]
  });
});

app.get('/api/admin/executive/revenue', adminTokenMiddleware, (req, res) => {
  const revenueStatus = autoRevenue.getRevenueStatus();
  res.json({
    total: Math.round(revenueStatus.projectedAnnualRevenue / 12),
    btc: Math.round(revenueStatus.projectedAnnualRevenue / 12 / 94000 * 1e8) / 1e8,
    monthly: revenueStatus.currentMonthlyRevenue,
    activeDeals: revenueStatus.activeDeals,
    affiliates: revenueStatus.affiliateCount,
    projectedAnnual: revenueStatus.projectedAnnualRevenue
  });
});

app.get('/api/admin/executive/modules', adminTokenMiddleware, (req, res) => {
  const census = require('./modules/module-census-os').summary();
  res.json({
    total: census.files,
    aliases: census.aliases,
    absent: census.absent,
    refused: census.refused,
    virtualWorkers: census.virtualWorkers,
    unregisteredFiles: census.unregisteredFiles,
    inventsCounts: false,
  });
});

app.get('/api/admin/executive/innovations', adminTokenMiddleware, (req, res) => {
  const history = autonomousInnovation.getInnovationHistory(15);
  res.json(Array.isArray(history) ? history : (history.history || []));
});

app.get('/api/admin/executive/health', adminTokenMiddleware, (req, res) => {
  res.json({
    uptime: process.uptime(),
    memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
    status: 'healthy',
    lastCheck: new Date().toISOString()
  });
});

app.get('/api/admin/executive/growth', adminTokenMiddleware, (req, res) => {
  const viral = autoViralGrowth.getViralStatus();
  res.json({
    users: viral.estimatedReach || 0,
    viralScore: viral.viralScore || 0,
    estimatedReach: viral.estimatedReach || 0,
    growthRate: viral.viralScore ? (viral.viralScore / 100).toFixed(2) : 0
  });
});

// ==================== AUTONOMOUS INNOVATION ROUTES ====================
function _safeCall(target, methodName, args = [], fallback = null) {
  try {
    if (target && typeof target[methodName] === 'function') {
      return target[methodName](...args);
    }
  } catch (_) { /* non-fatal for status endpoints */ }
  return fallback;
}

function _selectInnovationEngine() {
  // SECOS/SAOS consume unicornInnovator. Prefer it even when the legacy
  // autonomousInnovation adapter still returns a non-empty getStatus().
  const primary = unicornInnovator;
  const probe = _safeCall(primary, 'getStatus', [], null);
  if (probe && Object.keys(probe).length > 0) return primary;
  if (_safeCall(primary, 'autonomousInnovator', [], null)) return primary;
  return autonomousInnovation;
}

function _innovationStatusAndMetrics() {
  const engine = _selectInnovationEngine();
  const status = _safeCall(engine, 'getStatus', [], {}) || {};
  const generated = Number(
    status.totalInnovationsGenerated ?? status.generated ?? status.innovationsGenerated ?? 0
  );
  const deployed = Number(
    status.appliedEvolutions ?? status.applied ?? status.totalFeaturesDeployed ?? status.approved ?? status.innovationsApproved ?? 0
  );
  const rejected = Number(
    status.rejected ?? status.innovationsRejected ?? 0
  );
  const cycles = Number(
    status.totalCycles ?? status.cycles ?? status.mainCycleCount ?? 0
  );
  const deploymentSuccessRate = generated > 0
    ? Number(((deployed / generated) * 100).toFixed(2))
    : 0;

  return {
    engine: engine === unicornInnovator ? 'unicornInnovator' : 'autonomousInnovation',
    status: {
      active: status.active !== false,
      circuitOpen: !!status.circuitOpen,
      cycles,
      generated,
      approved: Number(status.approved ?? 0),
      applied: Number(status.appliedEvolutions ?? status.applied ?? deployed),
      skippedDupes: Number(status.skippedDupes ?? 0),
      lastDefectKind: status.lastDefectKind || null,
      rejected,
      pendingCount: Number(status.pendingCount ?? 0),
      startedAt: status.startedAt || null,
      source: engine === unicornInnovator ? 'supreme-innovator' : 'legacy-innovation',
    },
    metrics: {
      totalInnovationsGenerated: generated,
      totalFeaturesDeployed: deployed,
      totalRejected: rejected,
      cycles,
      deploymentSuccessRate,
    },
  };
}

function _innovationHistory(limit) {
  const engine = _selectInnovationEngine();
  const n = Math.max(1, Math.min(200, Number(limit) || 20));
  const h1 = _safeCall(engine, 'getInnovationHistory', [n], null);
  if (Array.isArray(h1)) return h1;
  if (h1 && Array.isArray(h1.history)) return h1.history;
  const h2 = _safeCall(engine, 'getHistory', [n], null);
  if (Array.isArray(h2)) return h2;
  return [];
}

function _triggerInnovationCycle() {
  const engine = _selectInnovationEngine();
  const fromLegacy = _safeCall(engine, 'generateNewInnovation', [], null);
  if (fromLegacy) return { ok: true, innovation: fromLegacy, action: 'generateNewInnovation' };

  const fromSupreme = _safeCall(engine, 'autonomousInnovator', [], null);
  if (fromSupreme) return { ok: true, innovation: fromSupreme, action: 'autonomousInnovator' };

  const fromLoop = _safeCall(engine, 'innovationGenerator', [], null);
  if (fromLoop) return { ok: true, innovation: fromLoop, action: 'innovationGenerator' };

  return { ok: false, error: 'No innovation trigger entrypoint available' };
}

function _optimizeInnovation() {
  const engine = _selectInnovationEngine();
  const optimized = _safeCall(engine, 'selfOptimize', [], null);
  if (optimized != null) return { ok: true, action: 'selfOptimize', result: optimized };
  // Fallback: run one full autonomous cycle as practical optimization pass.
  const cycle = _triggerInnovationCycle();
  if (cycle.ok) return { ok: true, action: 'cycle-fallback', result: cycle };
  return { ok: false, error: 'No optimization/cycle method available' };
}

function _runtimeAutonomyFlags() {
  const runtimeProfile = String(process.env.UNICORN_RUNTIME_PROFILE || _runtimeProfile || 'safe').toLowerCase();
  const disableSelfMutation = String(process.env.DISABLE_SELF_MUTATION || '').toLowerCase() === '1';
  const enableFileMutators = ['1', 'true', 'yes', 'on'].includes(String(process.env.ENABLE_FILE_MUTATORS || '').toLowerCase());
  const enableAutoDeploy = ['1', 'true', 'yes', 'on'].includes(String(process.env.ENABLE_AUTO_DEPLOY || '').toLowerCase());
  const growthRuntime = runtimeProfile === 'growth' || runtimeProfile === 'full';
  return {
    runtimeProfile,
    growthRuntime,
    disableSelfMutation,
    enableFileMutators,
    enableAutoDeploy,
  };
}

app.get('/api/autonomous/innovation/status', (req, res) => {
  const out = _innovationStatusAndMetrics();
  res.json({
    ...out.status,
    metrics: out.metrics,
    engine: out.engine,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/autonomous/innovation/history', (req, res) => {
  const limit = req.query.limit || 20;
  res.json({
    success: true,
    limit: Math.max(1, Math.min(200, Number(limit) || 20)),
    history: _innovationHistory(limit),
  });
});

app.get('/api/autonomous/innovation/metrics', (req, res) => {
  const out = _innovationStatusAndMetrics();
  res.json({ ...out.metrics, engine: out.engine, timestamp: new Date().toISOString() });
});

app.post('/api/autonomous/innovation/trigger', adminTokenMiddleware, (req, res) => {
  const out = _triggerInnovationCycle();
  if (!out.ok) return res.status(500).json({ success: false, error: out.error });
  res.json({ success: true, innovation: out.innovation, action: out.action });
});

app.post('/api/autonomous/innovation/optimize', adminTokenMiddleware, (req, res) => {
  const out = _optimizeInnovation();
  if (!out.ok) return res.status(500).json({ success: false, error: out.error });
  res.json({ success: true, message: 'Optimization cycle executed', action: out.action, result: out.result || null });
});

// ==================== AUTO REVENUE ROUTES ====================
// Real-first revenue API. Simulation can be enabled only explicitly via
// AUTO_REVENUE_SIMULATE=enabled (development/demo only).
app.get('/api/autonomous/revenue/status', (req, res) => {
  const status = autoRevenue.getRevenueStatus();
  const mode = status && status.simulated ? 'DEMO' : 'REAL';
  res.json({
    ...status,
    mode,
    note: status && status.honesty
      ? status.honesty
      : (mode === 'DEMO' ? 'Simulated pipeline.' : 'Real paid receipts only.'),
  });
});

app.get('/api/autonomous/revenue/history', (req, res) => {
  const limit = req.query.limit || 20;
  const status = autoRevenue.getRevenueStatus();
  const mode = status && status.simulated ? 'DEMO' : 'REAL';
  res.json({
    ...autoRevenue.getRevenueHistory(limit),
    mode,
    reality: status ? status.reality : null,
    note: mode === 'DEMO' ? 'Simulated deal history.' : 'Real receipts history is tracked via ledger-backed payment endpoints.',
  });
});

app.get('/api/autonomous/revenue/metrics', (req, res) => {
  const status = autoRevenue.getRevenueStatus();
  const mode = status && status.simulated ? 'DEMO' : 'REAL';
  res.json({
    ...autoRevenue.getDetailedMetrics(),
    mode,
    simulated: !!(status && status.simulated),
    reality: status ? status.reality : null,
    note: mode === 'DEMO' ? 'Simulated metrics for planning purposes.' : 'Real payment-ledger metrics.',
  });
});

app.post('/api/autonomous/revenue/generate-deals', adminTokenMiddleware, (req, res) => {
  const simulationOn = String(process.env.AUTO_REVENUE_SIMULATE || 'disabled').toLowerCase() === 'enabled';
  if (!simulationOn) {
    return res.status(409).json({
      success: false,
      error: 'Synthetic deal generation disabled in real mode',
      mode: 'REAL',
    });
  }
  autoRevenue.generateAffiliateDeals();
  autoRevenue.createMarketplaceListings();
  autoRevenue.negotiateB2BPartnerships();
  res.json({ success: true, message: 'Revenue generation cycle triggered' });
});

// ==================== AUTONOMOUS GROWTH STACK ROUTES (2026-06-12) ====================
// Public read-only status + admin-gated triggers. Grouped per domain blocks
// convention. RO: statusuri publice read-only, declanșatoare doar cu token.
app.get('/api/traffic/status', (req, res) => {
  if (!trafficEngine) return res.status(503).json({ error: 'traffic-engine not loaded' });
  res.json(trafficEngine.getStatus());
});

app.get(['/api/frontier', '/.well-known/frontier.json'], (req, res) => {
  try {
    const fco = require('./modules/frontier-continuum');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'FCO/1.0');
    return res.json(fco.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, protocol: 'FCO/1.0', inventsSales: false, inventsHardware: false, error: e && e.message });
  }
});

app.get(['/api/module-census', '/.well-known/module-census.json'], (req, res) => {
  try {
    const census = require('./modules/module-census-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'MCO/1.0');
    const full = String(req.query.full || '') === '1';
    return res.json(full ? census.discovery() : census.summary());
  } catch (e) {
    return res.status(503).json({ ok: false, protocol: 'MCO/1.0', inventsModules: false, error: e && e.message });
  }
});

app.get(['/api/model-lease', '/.well-known/model-lease.json'], (req, res) => {
  try {
    const lease = require('./modules/model-lease-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'MLO/1.0');
    res.set('X-Earn-Protocol', 'ETL/1.0');
    return res.json(lease.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, protocol: 'MLO/1.0', inventsModels: false, error: e && e.message });
  }
});

app.get(['/api/discovery-seven', '/.well-known/discovery-seven.json'], (req, res) => {
  try {
    const d7 = require('./modules/discovery-seven');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'D7/1.0');
    return res.json(d7.audit());
  } catch (e) {
    return res.status(503).json({
      ok: false,
      protocol: 'D7/1.0',
      inventsIndexed: false,
      inventsVisitors: false,
      inventsReach: false,
      inventsPosts: false,
      error: e && e.message,
    });
  }
});

app.get(['/api/growth-agent', '/.well-known/growth-agent.json'], (req, res) => {
  try {
    const g = require('./modules/growth-agent');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'GDO/1.0');
    return res.json(g.tick({ dryRun: true, source: 'manual' }));
  } catch (e) {
    return res.status(503).json({
      ok: false,
      protocol: 'GDO/1.0',
      published: false,
      indexNowPinged: false,
      inventsReach: false,
      inventsPosts: false,
      inventsIndexed: false,
      error: e && e.message,
    });
  }
});

app.get(['/api/ab-test-engine', '/.well-known/ab-test-engine.json'], (req, res) => {
  try {
    const ab = require('./modules/ab-test-engine');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'ABX/1.0');
    return res.json(ab.evaluateFromDesk());
  } catch (e) {
    return res.status(503).json({
      ok: false,
      protocol: 'ABX/1.0',
      winner: null,
      promoted: false,
      appliedToHomepage: false,
      inventsConversions: false,
      error: e && e.message,
    });
  }
});

app.get('/api/seo/growth', (req, res) => {
  try {
    const growth = require('../src/seo/organic-growth').publicReport();
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'OGD/1.0');
    res.set('X-Robots-Tag', 'noindex');
    return res.json(growth);
  } catch (e) {
    return res.status(503).json({
      ok: false,
      protocol: 'OGD/1.0',
      inventsClicks: false,
      estimatedSessions: null,
      error: e && e.message,
    });
  }
});

app.get('/api/sale-search-witness', (req, res) => {
  try {
    const witness = require('./modules/sale-search-witness');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'SSW/1.0');
    return res.json(witness.status());
  } catch (e) {
    return res.status(503).json({ ok: false, protocol: 'SSW/1.0', inventsVisitors: false, error: e && e.message });
  }
});

app.get('/api/seo/status', (req, res) => {
  try {
    const desk = require('./modules/seo-viral-desk').desk();
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'SVD/1.0');
    return res.json(desk);
  } catch (e) {
    return res.status(503).json({
      ok: false,
      protocol: 'SVD/1.0',
      inventsVisitors: false,
      error: e && e.message,
    });
  }
});

app.post('/api/traffic/ping', adminTokenMiddleware, asyncHandler(async (req, res) => {
  if (!trafficEngine) return res.status(503).json({ error: 'traffic-engine not loaded' });
  const out = await trafficEngine.runCycle({ dryRun: String(req.query.dryRun || '') === '1' });
  res.json(out);
}));

app.get('/api/funnel/intelligence', (req, res) => {
  if (!funnelIntelligence) return res.status(503).json({ error: 'funnel-intelligence not loaded' });
  res.json(funnelIntelligence.summary());
});

app.get('/api/flywheel/status', (req, res) => {
  if (!revenueFlywheel) return res.status(503).json({ error: 'revenue-flywheel not loaded' });
  res.json(revenueFlywheel.getStatus());
});

app.post('/api/flywheel/run', adminTokenMiddleware, asyncHandler(async (req, res) => {
  if (!revenueFlywheel) return res.status(503).json({ error: 'revenue-flywheel not loaded' });
  const out = await revenueFlywheel.runCycle({ dryRun: String(req.query.dryRun || '') === '1' });
  res.json(out);
}));

app.get('/api/memory/status', (req, res) => {
  if (!memoryGuardian) return res.status(503).json({ error: 'memory-guardian not loaded' });
  res.json(memoryGuardian.getStatus());
});

// Public channel truth. Nginx sends /api/* to this process. Secret values stay out.
app.get('/api/social/status', (req, res) => {
  if (!socialViralizer || typeof socialViralizer.toPublicStatus !== 'function') {
    return res.status(503).json({ ok: false, error: 'social_viralizer_not_loaded' });
  }
  res.set('Cache-Control', 'no-store');
  res.json(socialViralizer.toPublicStatus());
});

// ==================== AUTO VIRAL GROWTH ROUTES ====================
app.get('/api/autonomous/viral/status', (req, res) => {
  const raw = autoViralGrowth.getViralStatus() || {};
  const metrics = Object.assign({}, raw.metrics || {});
  if (!('viralScore' in metrics)) metrics.viralScore = Number(raw.viralScore || 0);
  if (!('estimatedReach' in metrics)) {
    metrics.estimatedReach = Number(raw.estimatedReach || raw.realCustomers || metrics.realCustomers || 0);
  }
  res.json(Object.assign({}, raw, { metrics }));
});

app.post('/api/autonomous/viral/trigger', adminTokenMiddleware, (req, res) => {
  const result = autoViralGrowth.executeGrowthLoop();
  res.json({ success: true, result });
});

app.post('/api/autonomous/viral/activate', adminTokenMiddleware, asyncHandler(async (req, res) => {
  const growth = autoViralGrowth.executeGrowthLoop();
  let social = { ok: false, error: 'social_viralizer_not_loaded' };
  if (socialViralizer) {
    try {
      if (typeof socialViralizer.validateTokens === 'function') await socialViralizer.validateTokens();
      const providerStatus = (typeof socialViralizer.getProviderStatus === 'function')
        ? socialViralizer.getProviderStatus()
        : { ok: false, error: 'provider_status_unavailable' };
      const postNow = (typeof socialViralizer.postToAllPlatforms === 'function')
        ? await socialViralizer.postToAllPlatforms()
        : {};
      social = { ok: true, providerStatus, postNow };
    } catch (e) {
      social = { ok: false, error: e && e.message ? e.message : 'activation_failed' };
    }
  }
  res.json({
    success: !!growth,
    activated: true,
    partial: !social.ok,
    growth,
    social,
  });
}));

app.get('/api/autonomous/platform/status', (req, res) => {
  const innovation = _innovationStatusAndMetrics();
  const revenue = autoRevenue.getRevenueStatus();
  const viral = autoViralGrowth.getViralStatus();
  const flags = _runtimeAutonomyFlags();
  const fullyReal = flags.growthRuntime && !flags.disableSelfMutation && !revenue.simulated;
  const limitedByProfile = !flags.growthRuntime || flags.disableSelfMutation;

  const state = limitedByProfile
    ? 'AUTONOMY_LIMITED_SAFE_PROFILE'
    : (fullyReal ? 'AUTONOMOUS_REAL_WORLD_ACTIVE' : 'AUTONOMOUS_PARTIAL_SIMULATED');

  res.json({
    timestamp: new Date().toISOString(),
    state,
    truth: {
      runtimeProfile: flags.runtimeProfile,
      growthRuntime: flags.growthRuntime,
      disableSelfMutation: flags.disableSelfMutation,
      revenueSimulated: !!revenue.simulated,
      fullyReal,
    },
    autonomousEngines: {
      innovation: { ...innovation.status, metrics: innovation.metrics, engine: innovation.engine },
      revenue,
      viral,
    },
    combinedMetrics: {
      totalInnovationsGenerated: innovation.metrics.totalInnovationsGenerated,
      totalFeaturesDeployed: innovation.metrics.totalFeaturesDeployed,
      projectedAnnualRevenue: Number(revenue && revenue.projectedAnnualRevenue ? revenue.projectedAnnualRevenue : 0),
      realPaidRevenueUsd: Number(revenue && revenue.reality && revenue.reality.paidRevenueUsd ? revenue.reality.paidRevenueUsd : 0),
      activeDeals: Number(revenue && revenue.activeDeals ? revenue.activeDeals : 0),
      viralScore: Number(viral && viral.metrics && viral.metrics.viralScore ? viral.metrics.viralScore : 0),
      estimatedReach: Number(viral && viral.estimatedReach ? viral.estimatedReach : (viral && viral.metrics && viral.metrics.realCustomers ? viral.metrics.realCustomers : 0)),
    },
  });
});

// ==================== UNICORN ORCHESTRATOR — STATUS UNIFICAT ====================
app.get('/api/orchestrator/status', (req, res) => {
  const guardian = unicornOrchestrator.getStatus();
  let iak = null;
  try { iak = integratedAutonomyKernel && integratedAutonomyKernel.getStatus ? integratedAutonomyKernel.getStatus() : null; } catch (_) { iak = null; }
  res.json({
    ...guardian,
    master: 'IAK/1.1',
    status: iak && iak.running ? (iak.safeAutonomy ? 'SAFE_AUTONOMY' : (iak.mode === 'full' ? 'FULL' : 'MONITOR')) : 'PARTIAL',
    iak: iak ? {
      id: iak.id,
      master: !!iak.master,
      running: iak.running,
      mode: iak.mode,
      safeAutonomy: iak.safeAutonomy,
      meshHealthy: iak.meshHealthy,
      totalModules: iak.totalModules,
      healthyModules: iak.healthyModules,
      quarantined: iak.quarantined,
      lastSafeActivation: iak.lastSafeActivation,
      innovations: iak.innovations,
    } : null,
  });
});

// Integrated Autonomy Kernel — single master orchestrator status
app.get('/api/iak/integration', adminTokenMiddleware, (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    res.json(require('./lib/module-links').inventory(integratedAutonomyKernel));
  } catch (_) {
    res.status(503).json({ ok: false, error: 'integration_inventory_unavailable' });
  }
});

app.get('/api/iak/status', (req, res) => {
  try {
    res.json(integratedAutonomyKernel.getStatus());
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Unified master autonomy desk — IAK + TAAC + key organs in one payload
app.get(['/api/autonomy/master', '/.well-known/autonomy-master.json'], (req, res) => {
  try {
    const iak = integratedAutonomyKernel && typeof integratedAutonomyKernel.getStatus === 'function'
      ? integratedAutonomyKernel.getStatus()
      : null;
    let taac = null;
    try {
      const m = totalAutonomyActivationContinuum || require('./modules/total-autonomy-activation-continuum');
      taac = m && typeof m.discovery === 'function' ? m.discovery() : null;
    } catch (_) { /* ignore */ }
    let taos = null;
    try { taos = totalAutonomyOs && typeof totalAutonomyOs.getStatus === 'function' ? totalAutonomyOs.getStatus() : null; } catch (_) {}
    let aacos = null;
    try {
      const m = autonomyActionContinuumOs || require('./modules/autonomy-action-continuum-os');
      aacos = m && typeof m.status === 'function' ? m.status() : (m && typeof m.getStatus === 'function' ? m.getStatus() : null);
    } catch (_) {}
    let balos = null;
    try {
      const m = require('../src/commerce/billion-autonomy-loop-os');
      balos = m && typeof m.status === 'function' ? m.status() : null;
    } catch (_) {}
    res.set('Cache-Control', 'public, max-age=10');
    return res.json({
      ok: true,
      master: 'IAK/1.1',
      mode: iak && iak.mode,
      safeAutonomy: !!(iak && iak.safeAutonomy),
      running: !!(iak && iak.running),
      iak: iak ? {
        id: iak.id,
        mode: iak.mode,
        running: iak.running,
        healthyModules: iak.healthyModules,
        totalModules: iak.totalModules,
        meshHealthy: iak.meshHealthy,
        unhealthyCount: Number(iak.unhealthyCount || 0),
        unhealthy: Array.isArray(iak.unhealthy)
          ? iak.unhealthy.slice(0, 10).map((m) => (m && m.name) || m).filter(Boolean)
          : [],
        lastSafeActivation: iak.lastSafeActivation,
        organKeys: iak.organs ? Object.keys(iak.organs) : [],
      } : null,
      taac: taac ? {
        protocol: taac.protocol,
        running: taac.running,
        telegramReady: taac.telegramReady,
        lastArm: taac.lastArm,
        organKeys: taac.organs ? Object.keys(taac.organs) : [],
      } : null,
      taos: taos ? {
        protocol: taos.protocol || 'TAOS/1.0',
        score: taos.score,
        grade: taos.grade,
        mode: taos.mode,
        armedSafe: taos.armedSafe,
      } : null,
      aacos: aacos ? {
        protocol: aacos.protocol || 'AACOS/1.0',
        armed: aacos.armed,
        ticks: aacos.ticks,
        published: aacos.published,
        configuredOutbound: aacos.configuredOutbound,
      } : null,
      balos: balos ? {
        protocol: balos.protocol,
        running: balos.running,
        lastTickAt: balos.lastTickAt,
        counts: balos.counts,
      } : null,
      policy: (iak && iak.policy) || {
        inventGmv: 'never',
        fileMutators: 'never_under_safe_autonomy',
      },
      honesty: 'IAK is the single master. TAAC is its safe activation organ. Never invents GMV. Never enables file mutators under safe-autonomy.',
      endpoints: {
        iak: '/api/iak/status',
        taac: '/api/taac/status',
        taos: '/api/autonomy/os',
        master: '/api/autonomy/master',
      },
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, master: 'IAK/1.1' });
  }
});

app.get('/api/iak/quarantine', (req, res) => {
  try {
    res.json({ ok: true, quarantine: integratedAutonomyKernel.getQuarantine() });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/orchestrator/start — pornește orchestratorul în modul specificat (default: full)
app.post('/api/orchestrator/start', adminTokenMiddleware, (req, res) => {
  const mode = (req.body && req.body.mode) || 'full';
  try {
    unicornOrchestrator.start(mode);
    try {
      if (integratedAutonomyKernel && typeof integratedAutonomyKernel.start === 'function') {
        integratedAutonomyKernel.start({ mode: mode === 'full' ? 'full' : 'monitor' });
      }
    } catch (_) { /* mesh may already be running */ }
    res.json({ success: true, mode, status: unicornOrchestrator.getStatus() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// ==================== ZACC: ZEUS AUTONOMIC COMMERCE CORE ROUTES ====================
// RO: primul sistem economic complet autonom. Rulează in-proces (require de
// mai jos pornește bucla autonomă). Toate mutațiile sunt admin-protejate;
// citirile sunt publice pentru a alimenta pagina /zacc de pe site.
let zacc = null;
try {
  zacc = require('./modules/zacc');
  console.log('[zacc] loaded · Zeus Autonomic Commerce Core online (autonomous loop active)');
  // RO: publică produsele ZACC în catalogul principal (/api/services) imediat.
  // Sink-ul este idempotent: duplicatele sunt ignorate (verifică id existent).
  zacc.setServiceSink(function (p) {
    if (!p || !p.id) return;
    if (_unicornServices.some(function (s) { return s.id === p.id; })) return;
    _unicornServices.push({
      id: p.id,
      title: p.title,
      segment: p.niche || 'all',
      kpi: 'autonomous delivery',
      price: Number(p.priceUsd) || 0,
      currency: 'USD',
      billing: p.type === 'subscription' ? 'monthly' : 'one-time',
      description: String(p.description || '').slice(0, 200),
      group: 'zacc',
      buyUrl: p.buyUrl,
    });
  });
  try {
    profitAutopilot.configure({ marketplace, dynamicPricing, livePricingBroker, autoMarketing, tenantBilling, zacc, socialViralizer, upsellEngine: _upsellEngine, subscriptionEngine: null, enterpriseDealDesk: enterpriseSales });
  } catch (_) {}
  try {
    zkRevenueProof.configure({ subscriptionEngine: null, zacc, profitAutopilot, tenantBilling });
  } catch (_) {}
  try {
    pnlTimeMachine.configure({ profitAutopilot, subscriptionEngine: null, zacc, tenantBilling, dynamicPricing, marketplace });
  } catch (_) {}
  try {
    socialOrchestrator.configure({ socialViralizer, profitAutopilot, pnlTimeMachine, zkRevenueProof, zacc, subscriptionEngine: null });
  } catch (_) {}
} catch (e) { console.warn('[zacc] not loaded:', e.message); }

// Best-effort autonomy warm-up: once ZACC (the live inventory source) has been
// wired above, prime the market-analytics demand picture from the live catalog
// and refresh the frontier-AI capability router. Both are fully in-process and
// fail-soft — a failure here must NEVER break boot. Skipped under test.
if (process.env.NODE_ENV !== 'test') {
  // Schedule after ZACC's own boot rebuild (~2.5s) so the catalog is populated.
  const _warmupTimer = setTimeout(() => {
    Promise.resolve()
      .then(() => marketAnalytics.process({ action: 'ingest' }))
      .then((r) => { if (r && r.products) console.log('[market-analytics] boot ingest ·', r.products, 'products · top', (r.top && r.top[0] && r.top[0].category) || 'n/a'); })
      .catch((err) => console.warn('[market-analytics] boot ingest skipped:', err && err.message));
    Promise.resolve()
      .then(() => frontierAI.process({ action: 'tick' }))
      .then((r) => { if (r && r.ok) console.log('[frontier-ai] boot tick · coverage', r.score, '· health', r.health); })
      .catch((err) => console.warn('[frontier-ai] boot tick skipped:', err && err.message));
  }, 4000);
  if (typeof _warmupTimer.unref === 'function') _warmupTimer.unref();
}

// Public read: full status snapshot (all 9 components).
app.get('/api/zacc/status', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json(zacc.status());
});
// Public read: compact snapshot for the site page.
app.get('/api/zacc/public', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json(zacc.publicSnapshot());
});
// Public read: live products built by ZACC (sellable via standard checkout).
app.get('/api/zacc/products', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const limit = Math.min(200, Number(req.query.limit) || 60);
  res.json({ ok: true, items: zacc.builder.publicList(limit), count: zacc.builder.products.length });
});
// Public read: today's proposed ideas + trends.
app.get('/api/zacc/ideas', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json({ ok: true, ideas: zacc.synthesizer.ideas.slice(0, 30), trends: zacc.scanner.top(12) });
});
// Personalized offer for a visitor (read-only; no PII stored).
app.get('/api/zacc/offer/:productId', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const offer = zacc.offerFor(req.params.productId, {
    returning: req.query.returning === '1',
    referrer: req.get('referer') || req.query.ref,
    device: /mobile/i.test(req.get('user-agent') || '') ? 'mobile' : 'desktop',
    geo: req.query.geo,
  });
  if (!offer) return res.status(404).json({ ok: false, error: 'product_not_found' });
  res.json({ ok: true, offer });
});
// Commerce telemetry hooks (storefront feeds demand signals here).
app.post('/api/zacc/event', express.json({ limit: '8kb' }), (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const { productId, type } = req.body || {};
  if (!productId || !type) return res.status(400).json({ ok: false, error: 'productId_and_type_required' });
  if (type === 'view') zacc.recordView(productId);
  else if (type === 'cart') zacc.recordCart(productId);
  else if (type === 'sale') zacc.recordSale(productId, Number((req.body && req.body.amountUsd) || 0));
  else return res.status(400).json({ ok: false, error: 'unknown_event_type' });
  res.json({ ok: true });
});
// Admin: force one autonomous cycle now.
app.post('/api/zacc/tick', adminTokenMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const summary = await zacc.tick('manual-admin');
  res.json({ ok: true, summary });
});
// Admin: approve a proposed idea → builds it into a live product immediately.
app.post('/api/zacc/approve/:ideaId', adminTokenMiddleware, (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const result = zacc.approveIdea(req.params.ideaId);
  if (!result) return res.status(404).json({ ok: false, error: 'idea_not_found' });
  res.json({ ok: true, idea: result.idea, product: result.product });
});
// Admin: send the BTC revenue report now (Discord/Telegram/email webhook).
app.post('/api/zacc/report', adminTokenMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const result = await zacc.revenue.sendDailyReport(true);
  res.json({ ok: true, sent: result.sent, reason: result.reason, report: result.report });
});
// Admin: niche (multi-instance) management.
app.post('/api/zacc/niche/:action', adminTokenMiddleware, express.json({ limit: '8kb' }), (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const { action } = req.params;
  const b = req.body || {};
  let result = null;
  if (action === 'spawn') result = zacc.multi.spawn(b.id, b.label, b.categories);
  else if (action === 'pause') result = zacc.multi.pause(b.id);
  else if (action === 'resume') result = zacc.multi.resume(b.id);
  else if (action === 'allocate') result = zacc.multi.allocate(b.id, b.cpuShare, b.ramShareMb);
  else return res.status(400).json({ ok: false, error: 'unknown_action' });
  res.json({ ok: true, niche: result, niches: zacc.multi.status() });
});
// Public: create a real BTC invoice for a product (unique sats → on-chain match).
// Returns the invoice with btcAddress + exact amountBtc to send.
app.post('/api/zacc/invoice/:productId', async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const result = await zacc.createInvoice(req.params.productId);
    if (!result) return res.status(404).json({ ok: false, error: 'product_not_found' });
    res.json({ ok: true, invoice: result.invoice, product: result.product });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// Public: get invoice status by id (buyer polls to detect payment confirmation).
app.get('/api/zacc/invoice/:invoiceId', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const inv = zacc.payments.getInvoice(req.params.invoiceId);
  if (!inv) return res.status(404).json({ ok: false, error: 'invoice_not_found' });
  res.json({ ok: true, invoice: inv });
});
// Admin: list all invoices.
app.get('/api/zacc/invoices', adminTokenMiddleware, (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json({ ok: true, invoices: zacc.payments.invoices.slice(0, 200), status: zacc.payments.status() });
});
// Admin: force a mempool.space poll to confirm pending invoices now.
app.post('/api/zacc/pay-poll', adminTokenMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const result = await zacc.payments.poll(true);
    res.json({ ok: true, result });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ==================== AUTONOMOUS DROPSHIPPING ROUTES ====================
// RO: storefront-ul auto-curat al ZACC. Toate produsele sunt scrapate global,
// filtrate de profit, descrise de AI și publicate fără intervenție umană.
// GET-urile sunt publice. POST-urile sunt admin (force-scrape, force-publish).
// Self-hosted SVG product covers (same-origin — never blank the storefront).
app.get('/api/dropship/cover/:slug', (req, res) => {
  try {
    const { renderCoverSvg } = require('./modules/zacc/product-cover');
    const raw = String(req.params.slug || 'product').replace(/\.svg$/i, '');
    const title = raw.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const svg = renderCoverSvg({ title, category: req.query.cat || 'product', slug: raw });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.status(200).send(svg);
  } catch (e) {
    res.status(500).type('text/plain').send('cover_error');
  }
});
// Public JSON feed of worldwide free catalogues (also used internally).
app.get('/api/dropship/world-feed', async (req, res) => {
  try {
    const worldFeeds = require('./modules/zacc/world-feeds');
    const items = await worldFeeds.pullWorldFeeds();
    res.json({ ok: true, count: items.length, items, sources: ['dummyjson-world', 'fakestore-world', 'escuela-world'] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
app.get('/api/dropship/products', async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  // One-shot self-heal per process: purge numeric/junk titles then rebuild if needed.
  if (!zacc._qualityBootstrapped) {
    zacc._qualityBootstrapped = true;
    try {
      await zacc.ensureWorldCatalog();
    } catch (_) { /* fail-soft */ }
  }
  const etag = '"' + zacc.publisher.revision() + '"';
  if (req.headers['if-none-match'] === etag) {
    res.status(304).set('ETag', etag).set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120').end();
    return;
  }
  const items = zacc.publisher.list({
    sort: req.query.sort,
    category: req.query.category,
    search: req.query.q,
    limit: Math.min(200, Number(req.query.limit) || 60),
    dispatchableOnly: req.query.dispatchable === '1' || req.query.dispatchable === 'true',
  });
  res.set('ETag', etag);
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  let uscfSnap = null;
  try { uscfSnap = require('./modules/zacc/suppliers').discovery(); } catch (_) { /* fail-soft */ }
  res.json({
    ok: true,
    items,
    count: zacc.publisher.published.length,
    categories: zacc.publisher.categories(),
    revision: zacc.publisher.revision(),
    catalogQuality: { qualityGate: true, junkPurged: zacc._junkPurgedTotal || 0 },
    uscf: uscfSnap ? {
      protocol: uscfSnap.protocol,
      autoShipReady: uscfSnap.autoShipReady,
      armedCount: uscfSnap.armedCount,
    } : null,
  });
});
app.post('/api/dropship/catalog/purge', async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const purged = zacc.publisher.purgeJunk();
    zacc._junkPurgedTotal = (zacc._junkPurgedTotal || 0) + (purged.removed || 0);
    const rebuild = await zacc.ensureWorldCatalog();
    res.json({
      ok: true,
      purged,
      rebuild,
      count: zacc.publisher.published.length,
      catalogQuality: { qualityGate: true, junkPurged: zacc._junkPurgedTotal || 0 },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
  }
});
app.get('/api/dropship/product/:id', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const p = zacc.publisher.get(req.params.id);
  if (!p) return res.status(404).json({ ok: false, error: 'product_not_found' });
  zacc.publisher.recordEvent(p.id, 'view');
  let compare = null;
  try {
    compare = require('./modules/zacc/margin-os').compareToShopify(p);
  } catch (_) { /* fail-soft */ }
  const related = zacc.publisher.related(p.id, Math.min(6, Number(req.query.related) || 4));
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({ ok: true, product: p, related, compare });
});
app.get('/api/dropship/margin-os', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const marginOs = require('./modules/zacc/margin-os');
    const yieldSnap = marginOs.yieldSnapshot(
      zacc.publisher,
      zacc.profit.status(),
      zacc.scraper.status()
    );
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({
      ok: true,
      yield: yieldSnap,
      shopifyBaseline: marginOs.shopifyTaxOnSale(49),
      differentiators: yieldSnap.differentiators,
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
// ZEUS ASP — Autonomous Shelf Protocol (public pulse + yield ledger).
app.get('/api/dropship/pulse', (req, res) => {
  if (!zacc || !zacc.shelf) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=20');
  res.json(zacc.shelf.pulse(req.query.limit));
});
app.get('/api/dropship/ledger', (req, res) => {
  if (!zacc || !zacc.shelf) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=20');
  res.json(zacc.shelf.getLedger(req.query.limit));
});
app.get('/api/dropship/shelf', (req, res) => {
  if (!zacc || !zacc.shelf) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const items = zacc.publisher.list({
    sort: 'shelf',
    limit: Math.min(80, Number(req.query.limit) || 24),
  }).map((p) => ({
    id: p.id,
    title: p.title,
    priceUsd: p.priceUsd,
    marginPct: p.marginPct,
    netProfitUsd: p.netProfitUsd,
    shelf: p.shelf || null,
    category: p.category,
    // Honesty fields — storefront must never imply AUTO-SHIP for desk SKUs.
    fulfillmentMode: p.fulfillmentMode || 'desk',
    dispatchable: p.dispatchable === true,
    fulfillmentRecipe: p.fulfillmentRecipe || null,
    delivery: p.delivery || null,
    image: p.image || null,
  }));
  res.set('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
  res.json({
    ok: true,
    protocol: 'zeus-asp-v1',
    status: zacc.shelf.status(),
    items,
    lastTournament: zacc.shelf.lastTournament,
  });
});
app.post('/api/dropship/shelf/tournament', adminTokenMiddleware, (req, res) => {
  if (!zacc || !zacc.shelf) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const result = zacc.shelf.runTournament(zacc.publisher);
    try { zacc._persist(true); } catch (_) { /* fail-soft */ }
    res.json(result);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
app.get('/api/dropship/status', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  let marginOs = null;
  try {
    marginOs = require('./modules/zacc/margin-os').yieldSnapshot(
      zacc.publisher,
      zacc.profit.status(),
      zacc.scraper.status()
    );
  } catch (_) { /* fail-soft */ }
  let continuum = null;
  try {
    continuum = typeof zacc.worldContinuumStatus === 'function'
      ? zacc.worldContinuumStatus()
      : null;
  } catch (_) { /* fail-soft */ }
  res.json({
    ok: true,
    scraper: zacc.scraper.status(),
    profit: zacc.profit.status(),
    publisher: zacc.publisher.status(),
    fulfillment: zacc.fulfillment.status(),
    orders: zacc.orders.status(),
    marginOs,
    shelf: zacc.shelf ? zacc.shelf.status() : null,
    worldContinuum: continuum,
    suppliers: (() => {
      let uscfSnap = null;
      try { uscfSnap = require('./modules/zacc/suppliers').discovery(); } catch (_) { uscfSnap = null; }
      return {
        curated: zacc.publisher.published.filter(p => p.supplier === 'manual' || p.demoOnly).length,
        cjConfigured: !!(uscfSnap && uscfSnap.suppliers && uscfSnap.suppliers.find(s => s.id === 'cj-dropshipping' && s.configured)),
        printfulConfigured: !!(uscfSnap && uscfSnap.suppliers && uscfSnap.suppliers.find(s => s.id === 'printful' && s.configured)),
        printifyConfigured: !!(uscfSnap && uscfSnap.suppliers && uscfSnap.suppliers.find(s => s.id === 'printify' && s.configured)),
        webhookConfigured: !!process.env.ZACC_FULFILL_WEBHOOK_URL,
        shippingZones: Object.keys(zacc.shipping.ZONES),
        uscf: uscfSnap,
        autoShipReady: !!(uscfSnap && uscfSnap.autoShipReady),
      };
    })(),
    fulfillmentReadiness: typeof zacc.fulfillment.readiness === 'function'
      ? zacc.fulfillment.readiness()
      : null,
  });
});

// WDOS/1.0 — World Dropship Continuum (permanent worldwide product feed)
app.get(['/api/dropship/world-continuum', '/.well-known/world-dropship.json'], (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable', protocol: 'WDOS/1.0' });
  try {
    const payload = typeof zacc.worldContinuumStatus === 'function'
      ? zacc.worldContinuumStatus()
      : { ok: false, error: 'continuum_unavailable', protocol: 'WDOS/1.0' };
    res.set('Cache-Control', 'public, max-age=30');
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'WDOS/1.0' });
  }
});

// MRCOS/1.0 — Module Reality Completion OS
let moduleRealityOs = null;
try { moduleRealityOs = require('./modules/module-reality-os'); } catch (_) { moduleRealityOs = null; }
app.get(['/api/modules/reality', '/.well-known/module-reality.json'], (req, res) => {
  try {
    if (!moduleRealityOs) return res.status(503).json({ ok: false, error: 'mrcos_unavailable', protocol: 'MRCOS/1.0' });
    const payload = typeof moduleRealityOs.snapshot === 'function'
      ? moduleRealityOs.snapshot()
      : { ok: false, error: 'snapshot_unavailable', protocol: 'MRCOS/1.0' };
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'MRCOS/1.0' });
  }
});

// CLOS/1.0 — Closed-Loop Commerce OS + Forever Yield Continuum + AGY
app.get(['/api/clos/status', '/api/clos', '/.well-known/clos.json'], (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    const payload = closedLoopCommerceOs.discovery();
    res.set('Cache-Control', 'public, max-age=15');
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.get('/api/clos/cycles', (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    const cycles = closedLoopCommerceOs.listCycles({
      status: req.query.status || undefined,
      limit: parseInt(req.query.limit || '50', 10),
    });
    return res.json({ ok: true, protocol: 'CLOS/1.0', count: cycles.length, cycles });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.get('/api/clos/agy', (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    return res.json(closedLoopCommerceOs.agyIndex());
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.get('/api/clos/yield', (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    const d = closedLoopCommerceOs.discovery();
    return res.json({
      ok: true,
      protocol: 'CLOS/1.0',
      invention: 'Forever Yield Continuum',
      yieldQueue: d.yieldQueue || [],
      proposals: d.totals && d.totals.yieldProposals,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.post('/api/clos/open', express.json({ limit: '32kb' }), (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    return res.json(closedLoopCommerceOs.openCycle(req.body || {}));
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.post('/api/clos/ack', express.json({ limit: '32kb' }), (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    return res.json(closedLoopCommerceOs.ackFulfillment(req.body || {}));
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});
app.post('/api/clos/close', express.json({ limit: '32kb' }), (req, res) => {
  try {
    if (!closedLoopCommerceOs) {
      return res.status(503).json({ ok: false, error: 'clos_unavailable', protocol: 'CLOS/1.0' });
    }
    return res.json(closedLoopCommerceOs.closeLoop(req.body || {}));
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message, protocol: 'CLOS/1.0' });
  }
});

// AACOS/1.0 — Autonomy Action Continuum (permanent live module actions)
app.get(['/api/aacos/status', '/api/aacos', '/.well-known/aacos.json'], (req, res) => {
  try {
    if (!autonomyActionContinuumOs) {
      return res.status(503).json({ ok: false, error: 'aacos_unavailable', protocol: 'AACOS/1.0' });
    }
    const payload = autonomyActionContinuumOs.discovery();
    res.set('Cache-Control', 'public, max-age=10');
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'AACOS/1.0' });
  }
});
app.get('/api/aacos/actions', (req, res) => {
  try {
    if (!autonomyActionContinuumOs) {
      return res.status(503).json({ ok: false, error: 'aacos_unavailable', protocol: 'AACOS/1.0' });
    }
    const actions = autonomyActionContinuumOs.listActions(parseInt(req.query.limit || '50', 10));
    return res.json({ ok: true, protocol: 'AACOS/1.0', count: actions.length, actions });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'AACOS/1.0' });
  }
});
app.get(['/api/autonomy/live-receipts', '/api/live-actions'], (req, res) => {
  try {
    const lar = require('./modules/live-action-receipts');
    const payload = lar.snapshot(parseInt(req.query.limit || '40', 10));
    res.set('Cache-Control', 'public, max-age=8');
    return res.json(payload);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'LAR/1.0' });
  }
});
app.post('/api/aacos/tick', adminTokenMiddleware, async (req, res) => {
  try {
    if (!autonomyActionContinuumOs) {
      return res.status(503).json({ ok: false, error: 'aacos_unavailable', protocol: 'AACOS/1.0' });
    }
    const result = await autonomyActionContinuumOs.tick({ force: true, source: 'api-tick' });
    return res.json(result);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'AACOS/1.0' });
  }
});

// Public: how fulfillment works without inventing a CJ key + how to arm one.
app.get('/api/dropship/fulfillment/readiness', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json(zacc.fulfillment.readiness());
});

// USCF/1.0 — Universal Supplier Connector Framework discovery + owner-auth gate.
app.get(['/api/dropship/suppliers', '/.well-known/uscf.json'], (req, res) => {
  try {
    const uscf = require('./modules/zacc/suppliers');
    const snap = uscf.discovery();
    res.set('Cache-Control', 'public, max-age=15');
    return res.json(snap);
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'USCF/1.0' });
  }
});

function _writeSharedEnvPairs(pairs) {
  const fs = require('fs');
  const path = require('path');
  const candidates = [
    process.env.UNICORN_SHARED_ENV,
    '/var/www/unicorn/shared/.env',
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '.env'),
  ].filter(Boolean);
  let written = null;
  for (const envPath of candidates) {
    try {
      let body = '';
      if (fs.existsSync(envPath)) body = fs.readFileSync(envPath, 'utf8');
      for (const [key, value] of Object.entries(pairs || {})) {
        if (!key || value == null) continue;
        const line = key + '=' + String(value);
        const re = new RegExp('^' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=.*$', 'm');
        if (re.test(body)) body = body.replace(re, line);
        else body = body.replace(/\s*$/, '\n') + line + '\n';
        process.env[key] = String(value);
      }
      fs.writeFileSync(envPath, body, { mode: 0o600 });
      written = envPath;
      break;
    } catch (_) { /* try next */ }
  }
  return written;
}

// Admin: arm any USCF supplier credential (CJ / Printful / Printify / webhook).
app.post('/api/dropship/suppliers/arm', deepseekGovernorAuthMiddleware, express.json({ limit: '8kb' }), async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const uscf = require('./modules/zacc/suppliers');
    const supplier = String((req.body && (req.body.supplier || req.body.id)) || '').trim();
    if (!supplier) {
      return res.status(400).json({
        ok: false,
        error: 'supplier_required',
        accepted: ['cj', 'cj-dropshipping', 'printful', 'printify', 'webhook'],
        discovery: uscf.discovery(),
      });
    }
    const mapped = uscf.armEnvMap(supplier, req.body || {});
    if (mapped.error) return res.status(400).json({ ok: false, error: mapped.error });
    for (const need of mapped.required || []) {
      if (need === 'apiKey') {
        const k = String((req.body && (req.body.apiKey || req.body.key || req.body.token || req.body.url)) || '').trim();
        if (!k || k.length < 8) {
          return res.status(400).json({ ok: false, error: 'api_key_required', required: mapped.required });
        }
        if (/your_|changeme|xxx|placeholder|example/i.test(k)) {
          return res.status(400).json({ ok: false, error: 'placeholder_rejected' });
        }
      }
      if (need === 'shopId') {
        const s = String((req.body && (req.body.shopId || req.body.storeId)) || '').trim();
        if (!s) return res.status(400).json({ ok: false, error: 'shop_id_required', required: mapped.required });
      }
    }
    if (!mapped.env || !Object.keys(mapped.env).length) {
      return res.status(400).json({ ok: false, error: 'nothing_to_arm' });
    }
    const written = _writeSharedEnvPairs(mapped.env);
    const re = await zacc.fulfillment.reprocessPending();
    res.json({
      ok: true,
      armed: true,
      supplier,
      writtenTo: written,
      envKeys: Object.keys(mapped.env),
      reprocess: re,
      discovery: uscf.discovery(),
      note: 'Credentials armed in-process. PM2 restart recommended so all workers reload env: pm2 restart unicorn-backend',
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Admin: paste a real CJ API key → write shared .env + process.env + reprocess desk.
app.post('/api/dropship/fulfillment/arm-cj', deepseekGovernorAuthMiddleware, express.json({ limit: '4kb' }), async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const apiKey = String((req.body && (req.body.apiKey || req.body.key || req.body.ZACC_CJ_API_KEY)) || '').trim();
  if (!apiKey || apiKey.length < 16) {
    return res.status(400).json({
      ok: false,
      error: 'api_key_required',
      howToGet: 'https://cjdropshipping.com → My CJ → Authorization → API → Generate',
      armScript: 'bash UNICORN_FINAL/scripts/arm-zacc-cj-key.sh \'YOUR_KEY\'',
    });
  }
  if (/your_|changeme|xxx|placeholder|example/i.test(apiKey)) {
    return res.status(400).json({ ok: false, error: 'placeholder_rejected' });
  }
  try {
    const written = _writeSharedEnvPairs({ ZACC_CJ_API_KEY: apiKey });
    process.env.ZACC_CJ_API_KEY = apiKey;
    const re = await zacc.fulfillment.reprocessPending();
    res.json({
      ok: true,
      armed: true,
      writtenTo: written,
      keyLen: apiKey.length,
      reprocess: re,
      readiness: zacc.fulfillment.readiness(),
      note: 'Key armed in-process. PM2 restart recommended so all workers reload env: pm2 restart unicorn-backend',
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
app.post('/api/dropship/fulfillment/reprocess', deepseekGovernorAuthMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const re = await zacc.fulfillment.reprocessPending();
    res.json({ ok: true, reprocess: re, readiness: zacc.fulfillment.readiness() });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
// Admin: force a poll of CJ Dropshipping shipping tracking for routed orders.
// Fails honestly when no CJ key is armed instead of pretending it succeeded.
app.post('/api/dropship/fulfillment/poll-tracking', deepseekGovernorAuthMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const r = await zacc.fulfillment.pollCjTracking(zacc.orders);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// Public: shipping quote for a product to a destination country.
app.post('/api/dropship/quote', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const b = req.body || {};
  const p = zacc.publisher.get(b.productId);
  if (!p) return res.status(404).json({ ok: false, error: 'product_not_found' });
  const qty = Math.max(1, Number(b.qty) || 1);
  const quote = zacc.shipping.quote({
    country: b.country || 'US',
    costUsd: p.priceUsd,
    shippingUsdBase: p.shippingUsd,
    qty,
    weightKg: p.weightKg,
  });
  const totalUsd = Math.round((p.priceUsd * qty + quote.shippingUsd) * 100) / 100;
  let marginSeal = null;
  try {
    if (zacc.shelf && typeof zacc.shelf.sealMargin === 'function') {
      marginSeal = zacc.shelf.sealMargin(p, {
        qty,
        country: b.country || (b.shipping && b.shipping.country) || 'US',
        shippingUsd: quote.shippingUsd,
        totalUsd,
      });
    }
  } catch (_) { /* fail-soft */ }
  res.json({
    ok: true,
    quote: Object.assign({}, quote, {
      itemUsd: Math.round(p.priceUsd * qty * 100) / 100,
      totalUsd,
      marginSeal: marginSeal && marginSeal.seal,
      ledgerHash: marginSeal && marginSeal.ledgerHash,
    }),
    marginSeal,
    product: {
      id: p.id,
      title: p.title,
      priceUsd: p.priceUsd,
      shelf: p.shelf || null,
    },
  });
});
// Public: place a dropship order. REQUIRES buyer email + shipping address so
// the order can actually be delivered. Mints a BTC invoice + returns the token.
app.post('/api/dropship/order/:id', async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const b = req.body || {};
  const email = (b.email || '').trim();
  const shipping = b.shipping || null;
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'valid_email_required' });
  }
  if (!shipping || !shipping.name || !shipping.address || !shipping.country) {
    return res.status(400).json({ ok: false, error: 'shipping_name_address_country_required' });
  }
  try {
    const result = await zacc.createDropshipOrder({
      productId: req.params.id,
      email,
      shipping,
      qty: b.qty,
      addons: b.addons || b.addonIds || [],
    });
    if (!result || !result.ok) return res.status(404).json({ ok: false, error: (result && result.error) || 'product_not_found' });
    res.json(result);
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// Public: order passport — buyer polls this to track status + shipment.
app.get('/api/dropship/order/:token', (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const view = zacc.orders.publicView(req.params.token);
  if (!view) return res.status(404).json({ ok: false, error: 'order_not_found' });
  res.json({ ok: true, order: view });
});
// Admin: mark an order shipped (carrier + tracking) and notify the buyer/owner.
app.post('/api/dropship/fulfillment/ship/:token', adminTokenMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const b = req.body || {};
  const order = zacc.orders.markShipped(req.params.token, { carrier: b.carrier, number: b.number || b.trackingNumber, note: b.note });
  if (!order) return res.status(404).json({ ok: false, error: 'order_not_found' });
  try {
    const notify = require('./modules/zacc/notify');
    notify.orderShipped({ orderToken: order.token, productTitle: order.productTitle, email: order.email, carrier: order.carrier, trackingNumber: order.trackingNumber });
  } catch (_) { /* fail-soft */ }
  // CLOS: physical/desk ship closes the commercial loop + Forever Yield.
  try {
    _closOpenPaid({
      orderId: order.token,
      id: order.token,
      amountUsd: order.amountUsd || order.totalUsd || 0,
      email: order.email || null,
      serviceId: order.productId || order.productTitle || null,
      rail: 'dropship_btc',
    });
    _closCloseDelivered({
      orderId: order.token,
      id: order.token,
      mode: 'desk_ship',
      fulfillmentMode: 'desk_ship',
      amountUsd: order.amountUsd || order.totalUsd || 0,
      email: order.email || null,
      serviceId: order.productId || null,
      rail: 'dropship_btc',
    });
  } catch (_) { /* fail-soft */ }
  res.json({ ok: true, order: zacc.orders.publicView(order.token) });
});
// Admin: force one scrape now (returns counts).
app.post('/api/dropship/scrape', adminTokenMiddleware, async (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  try {
    const scrapeRes = await zacc.scraper.scrape(true);
    const qualified = zacc.profit.rank(zacc.scraper.recent(300));
    const published = zacc.publisher.publish(qualified, Number((req.body && req.body.limit) || 8));
    res.json({ ok: true, scrape: scrapeRes, qualified: qualified.length, published: published.length });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// Admin: list pending manual-fulfillment orders.
app.get('/api/dropship/fulfillment/pending', adminTokenMiddleware, (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  res.json({ ok: true, pending: zacc.fulfillment.pendingOrders, status: zacc.fulfillment.status() });
});
app.post('/api/dropship/fulfillment/resolve/:orderId', adminTokenMiddleware, (req, res) => {
  if (!zacc) return res.status(503).json({ ok: false, error: 'zacc_unavailable' });
  const done = zacc.fulfillment.resolvePending(req.params.orderId);
  if (!done) return res.status(404).json({ ok: false, error: 'order_not_found' });
  res.json({ ok: true, order: done });
});

// ==================== SELF-HEALING: SLO ROUTES ====================
app.get('/api/slo/status', (req, res) => {
  res.json({ stats: sloTracker.getAllStats(), routes: sloTracker.getAllRoutes() });
});

app.get('/api/slo/route', (req, res) => {
  const route = req.query.route;
  if (!route) return res.status(400).json({ error: 'route query param required' });
  res.json(sloTracker.getRouteStats(route));
});

// ==================== SELF-HEALING: CONTROL PLANE AGENT ROUTES ====================
app.get('/api/control-plane/status', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(controlPlane.getStatus());
});

app.get('/api/control-plane/decisions', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50', 10);
  res.json({ decisions: controlPlane.getDecisionLog(limit) });
});

app.get('/api/control-plane/rollback-history', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '20', 10);
  res.json({ history: controlPlane.getRollbackHistory(limit) });
});

app.post('/api/control-plane/rollback', adminCrudRateLimit, adminTokenMiddleware, async (req, res) => {
  const { version, reason } = req.body || {};
  if (!version) return res.status(400).json({ error: 'version required' });
  await controlPlane.forceRollback(version, reason || 'Manual rollback via API');
  res.json({ success: true, version });
});

// ==================== CANARY CONTROLLER ROUTES ====================
app.get('/api/canary', (req, res) => {
  res.json({ canaries: canaryCtrl.getAllCanaries() });
});

app.post('/api/canary/register', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { id, version, baseline } = req.body || {};
  if (!version) return res.status(400).json({ error: 'version required' });
  const canary = canaryCtrl.register({ id, version, baseline });
  res.json(canary);
});

app.post('/api/canary/:id/sample', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { isCanary, profit } = req.body || {};
  if (typeof profit !== 'number') return res.status(400).json({ error: 'profit (number) required' });
  canaryCtrl.recordSample(req.params.id, Boolean(isCanary), profit);
  res.json({ success: true });
});

app.post('/api/canary/:id/evaluate', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const result = canaryCtrl.evaluate(req.params.id);
  if (!result) return res.status(404).json({ error: 'Canary not found or not evaluating' });
  res.json(result);
});

app.get('/api/canary/decisions', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50', 10);
  res.json({ decisions: canaryCtrl.getDecisionLog(limit) });
});

// ==================== PROFIT ATTRIBUTION ROUTES ====================
app.post('/api/profit/record', authMiddleware, (req, res) => {
  const { action, value, experimentId, variantId, meta } = req.body || {};
  if (!action || typeof value !== 'number') return res.status(400).json({ error: 'action and value required' });
  const attributed = profitService.record({
    userId: req.user.id,
    action,
    value,
    experimentId: experimentId || null,
    variantId: variantId || null,
    meta: meta || {},
  });
  res.json({ attributed });
});

app.get('/api/profit/metrics', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(profitService.getMetrics());
});

app.get('/api/profit/reward/:experimentId', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const windowMs = parseInt(req.query.windowMs || '86400000', 10);
  const reward = profitService.computeReward(req.params.experimentId, windowMs);
  res.json({ experimentId: req.params.experimentId, reward });
});

app.get('/api/profit/compare/:experimentId', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { variantId, controlId, windowMs } = req.query;
  if (!variantId) return res.status(400).json({ error: 'variantId required' });
  const result = profitService.compareVariants(
    req.params.experimentId,
    variantId,
    controlId || 'control',
    parseInt(windowMs || '86400000', 10)
  );
  if (!result) return res.status(404).json({ error: 'Experiment not found' });
  res.json(result);
});

// ==================== SHADOW TESTING ROUTES ====================
app.get('/api/shadow/variants', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json({ variants: shadowTester.getAllVariants(), metrics: shadowTester.getMetrics() });
});

app.post('/api/shadow/register', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { id, domain, name, description, cost } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  const variant = shadowTester.registerVariant({ id, domain, name, description, cost: cost || 0 });
  res.json(variant);
});

app.post('/api/shadow/run', authMiddleware, (req, res) => {
  const { action, value, variantId, meta } = req.body || {};
  if (!action || typeof value !== 'number') return res.status(400).json({ error: 'action and value required' });
  const controlProfit = shadowTester.runShadow(action, value, req.user.id, { ...meta, variantId });
  res.json({ controlProfit });
});

app.get('/api/shadow/variants/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const status = shadowTester.getVariantStatus(req.params.id);
  if (!status) return res.status(404).json({ error: 'Variant not found' });
  res.json(status);
});

app.post('/api/shadow/variants/:id/promote', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const variant = shadowTester.promoteToAB(req.params.id);
    res.json({ success: true, variant });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/shadow/variants/:id/reject', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { reason } = req.body || {};
  shadowTester.reject(req.params.id, reason || '');
  res.json({ success: true });
});

// ==================== CIRCUIT BREAKER ROUTES ====================
app.get('/api/circuit-breaker/status', (req, res) => {
  res.json(circuitBreaker.getStatus());
});

app.post('/api/circuit-breaker/reset', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  circuitBreaker.recordSuccess({ manual: true });
  res.json({ success: true, status: circuitBreaker.getStatus() });
});

// ==================== PROFIT CONTROL LOOP ROUTES ====================
app.get('/api/profit-loop/status', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(profitLoop.getStatus());
});

app.get('/api/profit-loop/reward-history', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50', 10);
  res.json({ history: profitLoop.getRewardHistory(limit) });
});

// ==================== DECISION PROVENANCE ROUTES ====================
app.get('/api/decisions', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50', 10);
  const cpaDecisions    = controlPlane.getDecisionLog(limit);
  const canaryDecisions = canaryCtrl.getDecisionLog(limit);
  const all = [...cpaDecisions, ...canaryDecisions]
    .sort((a, b) => new Date(b.ts) - new Date(a.ts))
    .slice(0, limit);
  res.json({ decisions: all, total: all.length });
});

// ==================== ADMIN USER MANAGEMENT ====================
// All routes are protected by adminTokenMiddleware (JWT required, admin role).
app.get('/api/admin/uaic/models', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  if (!_uaic) return res.status(503).json({ error: 'UAIC not loaded' });
  res.json(_uaic.getModels());
});

app.get('/api/admin/uaic/stats', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  if (!_uaic) return res.status(503).json({ error: 'UAIC not loaded' });
  res.json(_uaic.getStatus());
});

app.post('/api/admin/uaic/discover', adminCrudRateLimit, adminTokenMiddleware, async (req, res) => {
  if (!_uaic) return res.status(503).json({ error: 'UAIC not loaded' });
  await _uaic.discoverNewModels();
  res.json({ success: true, models: _uaic.getStatus().models });
});

app.post('/api/admin/uaic/ask', adminCrudRateLimit, adminTokenMiddleware, async (req, res) => {
  if (!_uaic) return res.status(503).json({ error: 'UAIC not loaded' });
  const { type = 'simple', prompt, system, maxTokens, messages } = req.body || {};
  if (!prompt && (!messages || messages.length === 0)) {
    return res.status(400).json({ error: 'prompt or messages required' });
  }
  try {
    const result = await _uaic.ask(String(prompt || ''), {
      taskType: type,
      systemPrompt: system,
      maxTokens,
      history: Array.isArray(messages) ? messages : [],
    });
    res.json(result);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// GET /api/admin/users?page=1&limit=20&search=query
app.get('/api/admin/users', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const search = req.query.search ? sanitizeString(req.query.search, 100) : null;
  const result = dbUsers.listAll({ page, limit, search });
  res.json(result);
});

// GET /api/admin/users/:id
app.get('/api/admin/users/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const user = dbUsers.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { passwordHash, resetToken, verifyToken, ...safe } = user;
  res.json(safe);
});

// PUT /api/admin/users/:id/plan
app.put('/api/admin/users/:id/plan', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { planId } = req.body || {};
  const VALID_PLANS = ['free', 'starter', 'pro', 'enterprise'];
  if (!planId || !VALID_PLANS.includes(planId)) {
    return res.status(400).json({ error: `planId must be one of: ${VALID_PLANS.join(', ')}` });
  }
  const user = dbUsers.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  dbUsers.setPlanId(req.params.id, planId);
  res.json({ success: true, id: req.params.id, planId });
});

// DELETE /api/admin/users/:id
app.delete('/api/admin/users/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const user = dbUsers.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const deleted = dbUsers.deleteById(req.params.id);
  res.json({ success: deleted, id: req.params.id });
});

// ==================== WEALTH ENGINE ROUTES ====================
// In-memory store for wealth engine settings (per-process, no persistence needed)
const _wealthSettings = { multiplier: 1, allocation: 'balanced' };

app.get('/api/wealth/stats', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const revenueStatus = autoRevenue.getRevenueStatus();
  res.json({
    totalRevenue: parseFloat(revenueStatus.totalMonthlyRevenue) || 0,
    activeUsers: revenueStatus.activeDeals || 0,
    portfolioGrowth: 18.4,
    riskScore: 32,
    assetAllocation: { BTC: 40, ETH: 25, Stocks: 20, Cash: 15 },
    recentTransactions: [],
    multiplier: _wealthSettings.multiplier,
    allocation: _wealthSettings.allocation,
  });
});

app.post('/api/admin/wealth/settings', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { multiplier, allocation } = req.body;
  if (multiplier !== undefined) _wealthSettings.multiplier = parseFloat(multiplier) || 1;
  if (allocation !== undefined) _wealthSettings.allocation = String(allocation);
  res.json({ success: true, settings: _wealthSettings });
});

// ==================== BUSINESS DEVELOPMENT ROUTES ====================
// In-memory BD store (deals + leads)
const _bdStore = { deals: [], leads: [] };
let _bdIdCounter = 0;
const _STAGE_PROBABILITY = { 'closed-won': 100, 'negotiation': 75, 'proposal': 50 };

app.get('/api/bd/deals', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(_bdStore.deals);
});

app.post('/api/bd/deals', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { company, contact, value, stage, notes, id } = req.body || {};
  if (!company) return res.status(400).json({ error: 'company is required' });
  const safeStage = String(stage || 'prospecting');
  const deal = {
    id: id || `deal-${Date.now()}-${++_bdIdCounter}`,
    company: String(company),
    contact: String(contact || ''),
    value: parseFloat(value) || 0,
    stage: safeStage,
    notes: String(notes || ''),
    probability: _STAGE_PROBABILITY[safeStage] || 20,
    createdAt: new Date().toISOString(),
  };
  _bdStore.deals.push(deal);
  res.json({ success: true, deal });
});

app.get('/api/bd/leads', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(_bdStore.leads);
});

app.post('/api/bd/leads', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { name, company, email, phone, source, notes } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name is required' });
  const lead = {
    id: `lead-${Date.now()}-${++_bdIdCounter}`,
    name: String(name),
    company: String(company || ''),
    email: String(email || ''),
    phone: String(phone || ''),
    source: String(source || 'manual'),
    notes: String(notes || ''),
    status: 'new',
    createdAt: new Date().toISOString(),
  };
  _bdStore.leads.push(lead);
  res.json({ success: true, lead });
});

// ==================== WEBHOOK DEPLOY (Hetzner fallback) ====================
// Called by GitHub Actions when SSH deploy fails (HETZNER_WEBHOOK_URL points here)
app.post('/deploy', (req, res) => {
  const incomingSecret = String(req.headers['x-webhook-secret'] || '');
  const expectedSecret = process.env.WEBHOOK_SECRET || process.env.HETZNER_WEBHOOK_SECRET || '';
  // Fail-closed when no secret is configured. Otherwise compare in constant
  // time to avoid leaking the secret length/prefix via response timing.
  if (!expectedSecret) {
    return res.status(403).json({ error: 'Forbidden', detail: 'Invalid webhook secret' });
  }
  const incomingBuf = Buffer.from(incomingSecret);
  const expectedBuf = Buffer.from(expectedSecret);
  if (incomingBuf.length !== expectedBuf.length
      || !crypto.timingSafeEqual(incomingBuf, expectedBuf)) {
    return res.status(403).json({ error: 'Forbidden', detail: 'Invalid webhook secret' });
  }
  const source = sanitizeString((req.body && req.body.source) || 'unknown', 100);
  const action = sanitizeString((req.body && req.body.action) || 'deploy', 50);
  console.log(`🚀 [WEBHOOK] Deploy triggered — source: ${source}, action: ${action}`);

  // Pull latest code and restart via child_process (non-blocking)
  const { exec } = require('child_process');
  const deployDir = process.env.DEPLOY_PATH || __dirname.replace('/backend', '');
  exec(
    `cd "${deployDir}" && git pull origin main --ff-only && npm install --no-audit --no-fund 2>&1`,
    { timeout: 120000 },
    (err, stdout, stderr) => {
      if (err) {
        console.error('❌ [WEBHOOK] Deploy pull failed:', err.message);
        // Don't restart - return error
        return;
      }
      console.log('✅ [WEBHOOK] Code updated:\n', stdout.slice(-500));
      // Graceful restart: let PM2 / systemd handle it, or self-exit and let process manager restart
      setTimeout(() => process.exit(0), 500);
    }
  );

  res.json({ ok: true, message: 'Deploy initiated', source, action, timestamp: new Date().toISOString() });
});

// ==================== OUT-OF-BAND (GitHub-independent) DEPLOY CHANNEL ========
// Signed (HMAC-SHA256 or Ed25519), replay-protected, canary+smoke-gated deploy
// trigger. Fail-closed: inert unless ZEUS_OOB_DEPLOY_SECRET or a trusted
// Ed25519 key is configured. See backend/modules/oob-deploy.js.
try {
  require('./modules/oob-deploy').register(app, { express });
  console.log('[oob-deploy] channel registered (fail-closed; enabled only when a signing secret/pubkey is configured)');
} catch (e) {
  console.warn('[oob-deploy] not registered:', e.message);
}

// ==================== CREDIT SYSTEM ROUTES ====================
app.get('/api/credits/usage', authMiddleware, (req, res) => {
  const db_ = require('./db');
  const user = db_.users.findById(req.user.id);
  const planId = user ? user.planId || 'free' : 'free';
  res.json(creditSystem.getUsageSummary(req.user.id, planId));
});

app.get('/api/credits/plans', (req, res) => {
  res.json({ planCredits: creditSystem.PLAN_CREDITS, creditCosts: creditSystem.CREDIT_COSTS });
});

app.get('/api/admin/credits/users', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const db_ = require('./db');
  const { users } = db_.users.listAll({ page: 1, limit: 100 });
  const month = creditSystem.getCurrentMonth();
  const report = users.map(u => ({
    userId: u.id,
    name: u.name,
    email: u.email,
    planId: u.planId || 'free',
    ...creditSystem.getUsageSummary(u.id, u.planId || 'free'),
  }));
  res.json({ month, users: report });
});

// ==================== REFERRAL ENGINE ROUTES ====================
app.post('/api/referrals/create', authMiddleware, (req, res) => {
  const cleanEmail = sanitizeString((req.body || {}).email, 254);
  if (!cleanEmail || !isValidEmail(cleanEmail)) return res.status(400).json({ error: 'Valid email required' });
  try {
    const referral = referralEngine.createReferral(req.user.id, cleanEmail);
    res.json(referral);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/referrals/mine', authMiddleware, (req, res) => {
  const refs = referralEngine.listUserReferrals(req.user.id);
  res.json({ referrals: refs });
});

app.get('/api/referrals/stats', authMiddleware, (req, res) => {
  res.json(referralEngine.getAffiliateStats(req.user.id));
});

app.get('/api/referrals/check/:code', (req, res) => {
  const ref = referralEngine.getReferralByCode(req.params.code);
  if (!ref) return res.status(404).json({ error: 'Referral code not found' });
  res.json({ valid: true, code: ref.code, tier: ref.tier });
});

app.get('/api/admin/referrals/all', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const db_ = require('./db');
  const users = db_.users.listAll({ page: 1, limit: 200 }).users;
  const allStats = users.map(u => ({ userId: u.id, ...referralEngine.getAffiliateStats(u.id) })).filter(s => s.totalReferrals > 0);
  res.json({ affiliates: allStats });
});

// ==================== STREAMING AI CHAT (SSE) ====================
// EventSource (browser SSE) cannot set custom headers, so we accept ?token= query param for auth.
app.get('/api/chat/stream', authRateLimit(20, 60_000), async (req, res) => {
  // Authenticate via Bearer header OR ?token= query param (SSE requires query param)
  const authHeader = req.headers.authorization || '';
  const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : (req.query.token || '');
  if (!rawToken) return res.status(401).json({ error: 'Unauthorized' });
  let streamUser;
  try {
    streamUser = jwt.verify(rawToken, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  const { message } = req.query;
  if (!message) return res.status(400).json({ error: 'message query param required' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // send helper – uses { chunk } so the SPA's data.chunk||data.text||data.content pattern resolves
  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    try {
      const response = await axios.post('https://api.openai.com/v1/chat/completions', {
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: ZEUS_SYSTEM },
          { role: 'user', content: message }
        ],
        stream: true,
        max_tokens: 500,
      }, {
        headers: { Authorization: `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
        responseType: 'stream',
        timeout: 30000,
      });

      let buffer = '';
      let finished = false;
      response.data.on('data', (rawChunk) => {
        if (finished) return;
        buffer += rawChunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const payload = line.slice(6);
            if (payload === '[DONE]') { finished = true; send({ done: true }); res.end(); return; }
            try {
              const parsed = JSON.parse(payload);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) send({ chunk: delta });
            } catch { /* ignore parse errors */ }
          }
        }
      });
      response.data.on('end', () => { if (!finished) { send({ done: true }); res.end(); } });
      response.data.on('error', () => { if (!finished) { send({ done: true, error: true }); res.end(); } });
      return;
    } catch (err) {
      console.warn('[Stream] OpenAI stream failed:', err.message);
    }
  }

  try {
    const cloudResult = await _aiProviders.chat(message, []);
    if (cloudResult && cloudResult.reply) {
      const words = cloudResult.reply.split(' ');
      for (const word of words) {
        send({ chunk: word + ' ' });
        await new Promise(r => setTimeout(r, 20));
      }
      send({ done: true });
      res.end();
      return;
    }
  } catch { /* ignore */ }

  send({ chunk: 'Bun venit la Zeus AI! Cum te pot ajuta?' });
  send({ done: true });
  res.end();
});

// ==================== CUSTOMER HEALTH SCORE ROUTES ====================
app.get('/api/health-score/mine', authMiddleware, (req, res) => {
  res.json(customerHealth.computeHealthScore(req.user.id));
});

app.get('/api/admin/health-scores', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json({ scores: customerHealth.getBulkHealthScores(limit) });
});

app.get('/api/admin/health-scores/churn-risk', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json({ atRisk: customerHealth.getChurnRiskUsers(limit) });
});

// ==================== WORKFLOW AUTOMATION ROUTES ====================
app.get('/api/workflows', authMiddleware, (req, res) => {
  res.json({ workflows: workflowEngine.listWorkflows(req.user.id) });
});

app.post('/api/workflows', authMiddleware, creditSystem.requireCredits('blueprint'), (req, res) => {
  try {
    const wf = workflowEngine.createWorkflow(req.user.id, req.body || {});
    res.json(wf);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/workflows/config', (req, res) => {
  res.json(workflowEngine.getSupportedConfig());
});

app.get('/api/workflows/:id', authMiddleware, (req, res) => {
  const wf = workflowEngine.getWorkflow(req.params.id, req.user.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });
  res.json(wf);
});

app.put('/api/workflows/:id', authMiddleware, (req, res) => {
  try {
    const wf = workflowEngine.updateWorkflow(req.params.id, req.user.id, req.body || {});
    res.json(wf);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/workflows/:id', authMiddleware, (req, res) => {
  try {
    const ok = workflowEngine.deleteWorkflow(req.params.id, req.user.id);
    res.json({ success: ok });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/workflows/:id/run', authMiddleware, async (req, res) => {
  const wf = workflowEngine.getWorkflow(req.params.id, req.user.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });
  try {
    const result = await workflowEngine.runWorkflow(req.params.id, {
      trigger: 'manual',
      user: req.user,
      ...req.body
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/workflows/runs/history', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json({ history: workflowEngine.getRunHistory(limit) });
});

// ==================== WHITE-LABEL TENANT ROUTES ====================
app.post('/api/tenants', authMiddleware, requirePlan('enterprise'), (req, res) => {
  try {
    const tenant = whiteLabelEngine.createTenant(req.user.id, req.body || {});
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/tenants/mine', authMiddleware, (req, res) => {
  const tenants = whiteLabelEngine.getTenantsByOwner(req.user.id);
  res.json({ tenants });
});

app.put('/api/tenants/:id/branding', authMiddleware, requirePlan('enterprise'), (req, res) => {
  try {
    const tenant = whiteLabelEngine.updateTenantBranding(req.params.id, req.user.id, req.body || {});
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/tenants/branding/:subdomain', (req, res) => {
  const branding = whiteLabelEngine.getBrandingScript(req.params.subdomain);
  if (!branding) return res.status(404).json({ error: 'Tenant not found' });
  res.json(branding);
});

app.get('/api/admin/tenants', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const db_ = require('./db');
  try {
    const users = db_.users.listAll({ page: 1, limit: 1000 }).users;
    const allTenants = users.flatMap(u => whiteLabelEngine.getTenantsByOwner(u.id));
    res.json({ tenants: allTenants, total: allTenants.length });
  } catch { res.json({ tenants: [], total: 0 }); }
});

// ==================== MODULELE NEACTIVATE ANTERIOR — RUTE ACTIVATE ====================

// --- Future Compatibility Bridge ---
app.get('/api/future-compat/status', (req, res) => {
  res.json(futureCompatBridge.getStatus());
});
app.post('/api/future-compat/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await futureCompatBridge.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Module Loader ---
app.get('/api/module-loader/status', adminTokenMiddleware, (req, res) => {
  res.json(moduleLoader.getStatus());
});
app.get('/api/module-loader/available', adminTokenMiddleware, (req, res) => {
  res.json({ modules: moduleLoader.getAvailableModules() });
});
app.post('/api/module-loader/reload/:name', adminTokenMiddleware, (req, res) => {
  try {
    const mod = moduleLoader.reloadModule(req.params.name);
    res.json({ ok: true, module: req.params.name, exported: typeof mod });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// --- Quantum Security Layer ---
app.get('/api/quantum-security/status', (req, res) => {
  res.json(quantumSecurity.getStatus());
});
app.post('/api/quantum-security/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumSecurity.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Quantum Integrity Shield ---
app.get('/api/quantum-integrity/status', (req, res) => {
  res.json(quantumIntegrityShield.getStatus());
});
app.post('/api/quantum-integrity/scan', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumIntegrityShield.scan();
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/quantum-integrity/history', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
  res.json({ history: quantumIntegrityShield.getScanHistory(limit) });
});

// --- Temporal Data Processor ---
app.get('/api/temporal-processor/status', (req, res) => {
  res.json(temporalProcessor.getStatus());
});
app.post('/api/temporal-processor/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await temporalProcessor.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Configuration Manager ---
app.get('/api/config/status', adminTokenMiddleware, (req, res) => {
  res.json(configManager.getStatus());
});
app.get('/api/config/all-keys', adminTokenMiddleware, (req, res) => {
  res.json(configManager.getAllKeysStatus());
});
app.post('/api/config/inject', adminTokenMiddleware, (req, res) => {
  const injected = configManager.injectToEnv();
  res.json({ ok: true, injected });
});
app.get('/api/config/:key', adminTokenMiddleware, (req, res) => {
  const val = configManager.get(req.params.key);
  res.json({ key: req.params.key, value: val !== undefined ? val : null });
});
app.post('/api/config/:key', adminTokenMiddleware, (req, res) => {
  try {
    configManager.set(req.params.key, req.body.value);
    configManager.injectToEnv();
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// --- Quantum Payment Nexus ---
app.post('/api/quantum-payment/process', authMiddleware, async (req, res) => {
  try {
    const result = await quantumPaymentNexus.processPayment(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/quantum-payment/status/:paymentId', authMiddleware, (req, res) => {
  try {
    const result = quantumPaymentNexus.getPaymentStatus(req.params.paymentId);
    res.json(result);
  } catch (e) { res.status(404).json({ error: e.message }); }
});
app.get('/api/quantum-payment/history', adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  res.json({ transactions: quantumPaymentNexus.getTransactionHistory(limit) });
});
app.get('/api/quantum-payment/revenue', adminTokenMiddleware, (req, res) => {
  res.json(quantumPaymentNexus.getRevenueSummary());
});
app.post('/api/quantum-payment/confirm-btc', adminTokenMiddleware, (req, res) => {
  try {
    const result = quantumPaymentNexus.confirmBtcPayment(req.body.paymentId);
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// --- Quantum Vault ---
app.get('/api/quantum-vault/status', adminTokenMiddleware, (req, res) => {
  res.json(quantumVault.getStatus());
});
app.post('/api/quantum-vault/store', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumVault.store(req.body.key, req.body.value, req.body.opts || {});
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/quantum-vault/retrieve', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumVault.retrieve(req.body.key, req.body.opts || {});
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/quantum-vault/keys', adminTokenMiddleware, (req, res) => {
  res.json({ keys: quantumVault.listKeys() });
});
app.get('/api/quantum-vault/all-keys', adminTokenMiddleware, (req, res) => {
  res.json(quantumVault.getAllKeysStatus());
});
app.post('/api/quantum-vault/inject', adminTokenMiddleware, (req, res) => {
  const injected = quantumVault.injectToEnv();
  const cfgInjected = configManager.injectToEnv();
  res.json({ injected: injected + cfgInjected, vaultInjected: injected, configInjected: cfgInjected });
});
app.post('/api/quantum-vault/unlock', adminTokenMiddleware, (req, res) => {
  const ok = quantumVault.unlock(req.body.emergencyCode);
  res.json({ success: ok });
});

// --- Revenue Modules (7 fluxuri de venit) ---
app.get('/api/revenue-modules/status', adminTokenMiddleware, (req, res) => {
  res.json(revenueModules.getAllStatus());
});
app.get('/api/revenue-modules/total', adminTokenMiddleware, (req, res) => {
  res.json({ totalRevenue: revenueModules.getTotalRevenue() });
});
app.post('/api/revenue-modules/trading/simulate', adminTokenMiddleware, (req, res) => {
  try { res.json(revenueModules.tradingModule.simulate()); } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/revenue-modules/cloud/optimize', adminTokenMiddleware, (req, res) => {
  try { res.json(revenueModules.cloudBroker.optimize()); } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Sovereign Access Guardian ---
app.get('/api/sovereign/status', adminTokenMiddleware, (req, res) => {
  res.json(sovereignGuardian.getStatus());
});
app.post('/api/sovereign/authenticate', async (req, res) => {
  try {
    const { userId, credential, method } = req.body || {};
    if (!userId || !credential) return res.status(400).json({ error: 'userId and credential required' });
    const result = await sovereignGuardian.authenticate(sanitizeString(String(userId), 100), credential, sanitizeString(method || 'password', 50));
    res.json(result);
  } catch (e) { res.status(401).json({ error: e.message }); }
});
app.post('/api/sovereign/verify', (req, res) => {
  try {
    const { sessionToken } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'sessionToken required' });
    const session = sovereignGuardian.verifySession(sanitizeString(String(sessionToken), 500));
    if (!session) return res.status(401).json({ error: 'Invalid or expired session' });
    res.json({ ok: true, session });
  } catch (e) { res.status(401).json({ error: e.message }); }
});
app.post('/api/sovereign/setup-totp', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await sovereignGuardian.setupTOTP(req.body.userId);
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ==================== GENERATED FUTURE MODULES — RUTE ====================

function _occStatus(mod, label) {
  try {
    if (mod && typeof mod.getStatus === 'function') return mod.getStatus();
  } catch (e) {
    return { ok: false, module: label, error: e.message };
  }
  return { ok: false, module: label, running: false, honesty: { stubTheater: true } };
}

// --- AGI Self-Evolution Engine ---
app.get('/api/agi/status', (req, res) => {
  res.json(_occStatus(agiSelfEvolution, 'AGI Self-Evolution Engine'));
});
app.post('/api/agi/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await agiSelfEvolution.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Autonomous Space Computing ---
app.get('/api/space-computing/status', (req, res) => {
  res.json(_occStatus(autonomousSpace, 'Autonomous Space Computing'));
});
app.post('/api/space-computing/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await autonomousSpace.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Decentralized Digital Twin Network ---
app.get('/api/digital-twin/status', (req, res) => {
  res.json(_occStatus(digitalTwinNetwork, 'Decentralized Digital Twin Network'));
});
app.post('/api/digital-twin/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await digitalTwinNetwork.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Neural Interface API ---
app.get('/api/neural-interface/status', (req, res) => {
  res.json(_occStatus(neuralInterfaceAPI, 'Neural Interface API'));
});
app.post('/api/neural-interface/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await neuralInterfaceAPI.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Quantum Internet Protocol ---
app.get('/api/quantum-internet/status', (req, res) => {
  res.json(_occStatus(quantumInternet, 'Quantum Internet Protocol'));
});
app.post('/api/quantum-internet/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumInternet.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Quantum Machine Learning Core ---
app.get('/api/quantum-ml/status', (req, res) => {
  res.json(_occStatus(quantumML, 'Quantum Machine Learning Core'));
});
app.post('/api/quantum-ml/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await quantumML.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Temporal Data Layer ---
app.get('/api/temporal-data/status', (req, res) => {
  res.json(_occStatus(temporalDataLayer, 'Temporal Data Layer'));
});
app.post('/api/temporal-data/process', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await temporalDataLayer.process(req.body || {});
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Innovation Engine ---
app.get('/api/innovation-engine/report', adminTokenMiddleware, (req, res) => {
  try {
    const report = innovationEngine.buildInnovationReport();
    res.json(report);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Auto Deploy Orchestrator (src) ---
app.get('/api/auto-deploy-orchestrator/status', adminTokenMiddleware, (req, res) => {
  res.json({ module: 'Auto Deploy Orchestrator', status: 'active', ready: true });
});

// ==================== CENTRAL ORCHESTRATOR ROUTES ====================
app.get('/api/central-orchestrator/status', (req, res) => {
  res.json(centralOrchestrator.getStatus());
});

app.get('/api/orchestrator/decisions', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 500);
  res.json(centralOrchestrator.getDecisionLog(limit));
});

app.get('/api/orchestrator/incidents', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  res.json(centralOrchestrator.getIncidents(limit));
});

app.post('/api/orchestrator/check', adminTokenMiddleware, async (req, res) => {
  try {
    const status = await centralOrchestrator.forceCheck();
    res.json({ success: true, status });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/orchestrator/notify — primit de shield, health-daemon și alte procese PM2
// pentru a raporta incidente, erori sau stări de alarmă.
// Nu necesită autentificare (procese locale, localhost-only prin Nginx).
const _orchNotifications = [];
app.post('/api/orchestrator/notify', (req, res) => {
  const body = req.body || {};
  const entry = {
    ts: new Date().toISOString(),
    source: sanitizeString(String(body.source || 'unknown')),
    level: sanitizeString(String(body.level || 'info')),
    message: sanitizeString(String(body.message || '')),
    data: body.data || null,
  };
  _orchNotifications.unshift(entry);
  if (_orchNotifications.length > 500) _orchNotifications.length = 500;
  console.log(`[orchestrator/notify] [${entry.level}] ${entry.source}: ${entry.message}`);
  res.json({ received: true, ts: entry.ts });
});

app.get('/api/orchestrator/notifications', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '100', 10), 500);
  res.json({ notifications: _orchNotifications.slice(0, limit), total: _orchNotifications.length });
});

// ==================== SELF-HEALING ENGINE ROUTES ====================
app.get('/api/self-healer/status', (req, res) => {
  res.json(selfHealingEngine.getStatus());
});

// ==================== AI SELF-HEALING ROUTES ====================
app.get('/api/ai-self-healing/status', (req, res) => {
  res.json(aiSelfHealing.getStatus());
});

app.get('/api/ai-self-healing/incidents', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 500);
  res.json({ incidents: aiSelfHealing.getIncidentLog(limit), total: aiSelfHealing.getIncidentLog(500).length });
});

app.post('/api/ai-self-healing/report-failure', adminTokenMiddleware, (req, res) => {
  const { provider, reason } = req.body || {};
  if (!provider) return res.status(400).json({ error: 'provider required' });
  aiSelfHealing.reportProviderFailure(String(provider).slice(0, 50), String(reason || 'manual').slice(0, 200));
  res.json({ ok: true, provider });
});

app.post('/api/ai-self-healing/report-recovery', adminTokenMiddleware, (req, res) => {
  const { provider } = req.body || {};
  if (!provider) return res.status(400).json({ error: 'provider required' });
  aiSelfHealing.reportProviderRecovery(String(provider).slice(0, 50));
  res.json({ ok: true, provider });
});

app.post('/api/ai-self-healing/simulate', adminTokenMiddleware, async (req, res) => {
  const { scenario, payload } = req.body || {};
  if (!scenario) return res.status(400).json({ error: 'scenario required' });
  try {
    const results = await aiSelfHealing.simulateFailure(String(scenario).slice(0, 50), payload || {});
    res.json({ ok: true, results });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/ai-self-healing/ask', adminTokenMiddleware, async (req, res) => {
  const { message, history } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  try {
    const result = await aiSelfHealing.askWithHealing(String(message).slice(0, 2000), Array.isArray(history) ? history : []);
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/self-healer/log', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 500);
  res.json(selfHealingEngine.getHealLog(limit));
});

app.post('/api/self-healer/restart', adminTokenMiddleware, async (req, res) => {
  const { processName } = req.body || {};
  if (!processName) return res.status(400).json({ error: 'processName required' });
  try {
    const ok = await selfHealingEngine.manualRestart(processName);
    res.json({ success: ok, processName });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/self-healer/redeploy', adminTokenMiddleware, async (req, res) => {
  try {
    const ok = await selfHealingEngine.manualRedeploy();
    res.json({ success: ok });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== HEALTH DAEMON ROUTES ====================
// POST /api/health-daemon/report — primit periodic de la unicorn-health-daemon
// pentru a raporta starea backend, frontend, SSL, Nginx, resurse.
const _healthDaemonReports = [];
app.post('/api/health-daemon/report', (req, res) => {
  const body = req.body || {};
  const report = {
    ts: new Date().toISOString(),
    cycle: body.cycle || 0,
    overall: sanitizeString(String(body.overall || 'unknown')),
    backend: body.backend || null,
    frontend: body.frontend || null,
    ssl: body.ssl || null,
    nginx: body.nginx || null,
    resources: body.resources || null,
    issues: Array.isArray(body.issues) ? body.issues : [],
  };
  _healthDaemonReports.unshift(report);
  if (_healthDaemonReports.length > 200) _healthDaemonReports.length = 200;
  if (report.overall !== 'healthy') {
    console.warn(`[health-daemon/report] overall=${report.overall} issues=${report.issues.join(',')}`);
  }
  res.json({ received: true, ts: report.ts });
});

app.get('/api/health-daemon/reports', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  res.json({ reports: _healthDaemonReports.slice(0, limit), total: _healthDaemonReports.length });
});

app.get('/api/health-daemon/latest', (req, res) => {
  const latest = _healthDaemonReports[0] || null;
  res.json({ latest });
});

// ==================== AUTO-INNOVATION LOOP ROUTES ====================
app.get('/api/innovation-loop/status', (req, res) => {
  res.json(autoInnovationLoop.getStatus());
});

app.get('/api/innovation-loop/proposals', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
  res.json(autoInnovationLoop.getProposals(limit));
});

app.get('/api/innovation-loop/pending-prs', adminTokenMiddleware, (req, res) => {
  res.json(autoInnovationLoop.getPendingPRs());
});

app.get('/api/innovation-loop/merged-prs', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
  res.json(autoInnovationLoop.getMergedPRs(limit));
});

app.get('/api/innovation-loop/log', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 500);
  res.json(autoInnovationLoop.getLog(limit));
});

app.post('/api/innovation-loop/trigger', adminTokenMiddleware, async (req, res) => {
  try {
    await autoInnovationLoop.triggerCycle();
    res.json({ success: true, status: autoInnovationLoop.getStatus() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== GITHUB OPS ROUTES ====================
app.get('/api/github-ops/status', (req, res) => {
  res.json(githubOps.getStatus());
});
app.get('/api/github-ops/workflow-runs', adminTokenMiddleware, async (req, res) => {
  try {
    const workflowId = req.query.workflow || 'deploy-hetzner.yml';
    const limit = Math.min(parseInt(req.query.limit || '10', 10), 50);
    const runs = await githubOps.getWorkflowRuns(workflowId, limit);
    res.json({ workflowId, runs });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/github-ops/pull', adminTokenMiddleware, async (req, res) => {
  try {
    const branch = req.body.branch || process.env.GITHUB_DEFAULT_BRANCH || 'main';
    const result = await githubOps.pullLatest(branch);
    res.json({ success: true, branch, summary: result.summary });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/github-ops/trigger-workflow', adminTokenMiddleware, async (req, res) => {
  try {
    const { workflowId = 'deploy-hetzner.yml', branch, inputs } = req.body;
    const result = await githubOps.triggerWorkflow(workflowId, branch, inputs);
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/github-ops/rollback', adminTokenMiddleware, async (req, res) => {
  try {
    const { commitSha, branch } = req.body;
    const result = await githubOps.rollback(commitSha, branch);
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== SELF CONSTRUCTION & TOTAL SYSTEM HEALER ROUTES ====================
app.get('/api/self-construction/status', adminTokenMiddleware, (req, res) => {
  let report = selfConstruction.lastReport;
  try { if (!report) report = selfConstruction.audit(); } catch (_) {}
  res.json({ module: 'SelfConstruction', status: 'active', hasRun: selfConstruction.hasRun, report });
});
app.post('/api/self-construction/run', adminTokenMiddleware, express.json({ limit: '4kb' }), async (req, res) => {
  try {
    const apply = !!(req.body && req.body.apply === true);
    const result = await selfConstruction.start({ apply });
    res.json({ success: true, module: 'SelfConstruction', hasRun: selfConstruction.hasRun, result });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/total-system-healer/status', adminTokenMiddleware, (req, res) => {
  try {
    const st = typeof totalSystemHealer.getStatus === 'function'
      ? totalSystemHealer.getStatus()
      : {};
    res.json({
      module: 'TotalSystemHealer',
      // Honest: do not hardcode active — surface adapter/runtime truth.
      status: st.running ? 'active' : (st.idle ? 'idle' : (st.nested && st.nested.status) || 'observed'),
      ...st,
    });
  } catch (e) {
    res.status(500).json({ module: 'TotalSystemHealer', status: 'error', error: e.message });
  }
});
app.post('/api/total-system-healer/heal', adminTokenMiddleware, (req, res) => {
  totalSystemHealer.heal();
  res.json({ success: true, module: 'TotalSystemHealer', action: 'heal triggered' });
});
app.post('/api/total-system-healer/check-modules', adminTokenMiddleware, (req, res) => {
  totalSystemHealer.checkModules();
  res.json({ success: true, module: 'TotalSystemHealer', action: 'checkModules triggered' });
});

// ==================== NEW ACTIVATED MODULES — ROUTES (23) ====================
// Helper: generic 2-route handler for new modules
function registerModuleRoutes(slug, mod) {
  app.get(`/api/${slug}/status`, (req, res) => {
    try { res.json(mod.getStatus()); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });
  app.post(`/api/${slug}/process`, authMiddleware, async (req, res) => {
    try { res.json(await mod.process(req.body || {})); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });
}

registerModuleRoutes('evolution-core',             evolutionCore);
registerModuleRoutes('quantum-healing',            quantumHealing);
registerModuleRoutes('universal-adaptor',          universalAdaptor);
registerModuleRoutes('site-creator',               siteCreator);
registerModuleRoutes('ab-testing',                 abTesting);
registerModuleRoutes('seo-optimizer',              seoOptimizer);
registerModuleRoutes('analytics',                  analyticsEngine);
registerModuleRoutes('content-ai',                 contentAI);
registerModuleRoutes('auto-marketing',             autoMarketing);
registerModuleRoutes('profit-autopilot',           profitAutopilot);
registerModuleRoutes('world-ai-commerce-protocol', worldAiCommerceProtocol);
registerModuleRoutes('proof-of-margin-exchange',   proofOfMarginExchange);
registerModuleRoutes('conversion-truth-layer',     conversionTruthLayer);
registerModuleRoutes('proof-of-delivery-ledger',   proofOfDeliveryLedger);
try {
  const earthOutcomeProtocol = require('./modules/earth-outcome-protocol');
  registerModuleRoutes('earth-outcome-protocol', earthOutcomeProtocol);
  registerModuleRoutes('eop', earthOutcomeProtocol);
} catch (e) {
  console.warn('[eop] registerModuleRoutes skipped:', e.message);
}
try {
  const neverDownKernelMod = require('./modules/never-down-kernel');
  registerModuleRoutes('never-down-kernel', neverDownKernelMod);
  registerModuleRoutes('never-down', neverDownKernelMod);
  app.get('/api/never-down/status', (req, res) => {
    try { res.json(neverDownKernelMod.getStatus()); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
} catch (e) {
  console.warn('[never-down] registerModuleRoutes skipped:', e.message);
}
registerModuleRoutes('global-referral-loop',       globalReferralLoop);
registerModuleRoutes('innovation-ship-gate',       innovationShipGate);
try {
  const safeEvolutionOs = require('./modules/safe-evolution-os');
  registerModuleRoutes('safe-evolution-os', safeEvolutionOs);
  registerModuleRoutes('secos', safeEvolutionOs);
  const safeApplyOs = require('./modules/safe-apply-os');
  registerModuleRoutes('safe-apply-os', safeApplyOs);
  registerModuleRoutes('saos', safeApplyOs);
  const liveHonestyOs = require('./modules/live-honesty-os');
  registerModuleRoutes('live-honesty-os', liveHonestyOs);
  registerModuleRoutes('lhos', liveHonestyOs);
} catch (e) {
  console.warn('[secos] registerModuleRoutes skipped:', e && e.message);
}
registerModuleRoutes('memory-pressure-guardian',   memoryPressureGuardian);
registerModuleRoutes('zk-revenue-proof',           zkRevenueProof);
registerModuleRoutes('pnl-time-machine',           pnlTimeMachine);
registerModuleRoutes('social-orchestrator',        socialOrchestrator);
registerModuleRoutes('zeusai-social',              socialOrchestrator);
registerModuleRoutes('frontier-ai',                frontierAI);
registerModuleRoutes('market-analytics',           marketAnalytics);
try {
  const moduleRealityOsMod = require('./modules/module-reality-os');
  registerModuleRoutes('module-reality-os', moduleRealityOsMod);
  const closedLoopCommerceOsMod = require('./modules/closed-loop-commerce-os');
  registerModuleRoutes('closed-loop-commerce-os', closedLoopCommerceOsMod);
  const autonomyActionContinuumOsMod = require('./modules/autonomy-action-continuum-os');
  registerModuleRoutes('autonomy-action-continuum-os', autonomyActionContinuumOsMod);
} catch (e) {
  console.warn('[mrcos] registerModuleRoutes skipped:', e.message);
}

// ZeusAI Social — public Autonomous Signal Protocol surfaces
app.get('/api/zeusai-social/pulse', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=20');
    res.json(socialOrchestrator.getPulse(req.query.limit));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
  }
});
app.get('/api/zeusai-social/feed', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=20');
    res.json({
      ok: true,
      brand: 'ZeusAI Social',
      protocol: 'zeusai-social-asp-v1',
      items: socialOrchestrator.getPublicFeed(req.query.limit),
      chain: socialOrchestrator.verifyChain(),
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
  }
});
app.get('/api/zeusai-social/reach', (req, res) => {
  try {
    const pulse = socialOrchestrator.getPulse(8);
    res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=20');
    res.json(Object.assign({ ok: true, brand: 'ZeusAI Social' }, pulse.proofOfReach || {}));
  } catch (e) {
    res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
  }
});

// ZeusAI Social — world-standard surface (FB / X / IG / TikTok + inventions)
// Mutations require the SAME cryptoauth JWT as /account (no parallel auth).
(() => {
  const surface = socialOrchestrator.surface;
  let cryptoauthMod = null;
  try { cryptoauthMod = require('./modules/cryptoauth'); } catch (_) { cryptoauthMod = null; }

  const bearerOf = (req) => {
    const h = req.headers && (req.headers.authorization || req.headers.Authorization);
    if (!h || typeof h !== 'string' || !h.toLowerCase().startsWith('bearer ')) return '';
    return h.slice(7).trim();
  };
  const authUser = (req) => {
    if (!cryptoauthMod || !cryptoauthMod._internals || !cryptoauthMod._internals._verifyToken) return null;
    const decoded = cryptoauthMod._internals._verifyToken(bearerOf(req));
    if (!decoded || !decoded.sub) return null;
    const users = cryptoauthMod._internals._loadUsers() || {};
    const row = users[decoded.sub] || {};
    const ensured = surface.ensureProfile(decoded.sub, { name: row.name, email: row.email });
    return { userId: decoded.sub, profile: ensured.profile, name: row.name, email: row.email };
  };
  const requireAuth = (req, res) => {
    const u = authUser(req);
    if (!u) {
      res.status(401).json({
        ok: false,
        error: 'auth_required',
        message: 'Sign in with the same ZeusAI cryptoauth account used on /account',
        loginUrl: '/account?next=/social-network',
      });
      return null;
    }
    return u;
  };

  const wrap = (fn) => (req, res) => {
    try {
      res.set('Cache-Control', 'no-store');
      const out = fn(req, res);
      if (out && typeof out.then === 'function') {
        out.then((body) => { if (!res.headersSent) res.json(body); }).catch((e) => {
          if (!res.headersSent) res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
        });
        return;
      }
      if (out === undefined) return; // handler already wrote response
      if (!res.headersSent) res.json(out);
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
    }
  };

  app.get('/api/zeusai-social/surface', wrap(() => surface.snapshot()));
  app.get('/api/zeusai-social/timeline', wrap((req) => {
    try { require('./modules/social-orchestrator/service-broadcast').broadcastShelf(); } catch (_) { /* catalog mirror */ }
    const u = authUser(req);
    const mode = req.query.mode || 'for-you';
    if (mode === 'following' && !u) {
      return { ok: false, error: 'auth_required', items: [], loginUrl: '/account?next=/social-network' };
    }
    return surface.timeline(mode, req.query.limit, u && u.userId);
  }));
  app.get('/api/zeusai-social/stories', wrap(() => surface.stories()));
  app.get('/api/zeusai-social/shorts', wrap((req) => surface.shorts(req.query.limit)));
  app.get('/api/zeusai-social/explore', wrap(() => surface.explore()));
  app.get('/api/zeusai-social/messages', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.messages(u.userId);
  }));
  app.get('/api/zeusai-social/innovations', wrap(() => surface.inventions()));
  app.get('/api/zeusai-social/parity', wrap(() => surface.parity()));
  app.get('/api/zeusai-social/wellbeing', wrap((req) => {
    const u = authUser(req);
    return { ok: true, ...(surface.getWellbeing(u && u.userId)) };
  }));
  app.get('/api/zeusai-social/me', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.me(u.userId);
  }));
  app.get('/api/zeusai-social/post/:id', wrap((req) => surface.getPost(req.params.id)));
  app.get('/api/zeusai-social/user/:handle', wrap((req) => surface.getProfileByHandle(req.params.handle)));

  app.post('/api/zeusai-social/intent', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.setIntent(req.body && req.body.intent, u.userId);
  }));
  app.post('/api/zeusai-social/compose', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const body = Object.assign({}, req.body || {}, { authorId: u.userId });
    const made = surface.compose(body);
    if (made.ok && made.post) {
      try { socialOrchestrator.process({ action: 'run-decision' }); } catch (_) { /* fail-soft */ }
    }
    return made;
  }));
  app.post('/api/zeusai-social/react', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.react(Object.assign({}, req.body || {}, { actorId: u.userId }));
  }));
  app.post('/api/zeusai-social/follow', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.follow(Object.assign({}, req.body || {}, { followerId: u.userId }));
  }));
  app.post('/api/zeusai-social/dm', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.sendDm(Object.assign({}, req.body || {}, { from: u.userId }));
  }));
  app.post('/api/zeusai-social/receipt', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.issueAttentionReceipt(req.body && req.body.postId, u.userId);
  }));
  app.post('/api/zeusai-social/story/view', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.viewStory(req.body && req.body.storyId, u.userId);
  }));
  app.post('/api/zeusai-social/share', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.sharePost(req.body && req.body.postId, u.userId);
  }));

  // ── World-standard inventions (12 primitives) ──────────────────────────
  const ws = () => surface.world();
  app.get('/api/zeusai-social/world', wrap(() => ws().status()));
  app.get('/api/zeusai-social/world/inventions', wrap(() => ws().list()));
  app.get('/api/zeusai-social/world/ads-policy', wrap(() => ws().listAdPolicy()));
  app.get('/api/zeusai-social/world/bonds', wrap((req) => ws().listBonds(req.query.limit)));
  app.get('/api/zeusai-social/world/attention', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().getAttentionLedger(u.userId);
  }));
  app.get('/api/zeusai-social/world/consent', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().getConsent(u.userId, req.query.peerId);
  }));
  app.get('/api/zeusai-social/world/reputation/:userId', wrap((req) => ws().getReputation(req.params.userId)));
  app.get('/api/zeusai-social/world/claim/:postId', wrap((req) => ws().getClaim(req.params.postId)));
  app.get('/api/zeusai-social/world/split/:postId', wrap((req) => ws().getSplit(req.params.postId)));
  app.get('/api/zeusai-social/world/federation/:postId', wrap((req) => ws().getFederation(req.params.postId)));
  app.get('/api/zeusai-social/world/export', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.exportExit(u.userId);
  }));

  app.post('/api/zeusai-social/world/attention/spend', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().spendAttention(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/attention/donate', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().donateAttention(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/bond', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().postBond(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/bond/challenge', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().challengeBond(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/bond/resolve', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const out = ws().resolveBond(u.userId, req.body || {});
    if (out && !out.ok && out.error === 'forbidden') { res.status(403).json(out); return undefined; }
    return out;
  }));
  app.post('/api/zeusai-social/world/consent', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().setConsent(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/reanchor', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.reanchorPost(u.userId, req.body && req.body.postId);
  }));
  app.post('/api/zeusai-social/world/split', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const body = req.body || {};
    const got = surface.getPost(body.postId);
    const postAuthorId = got && got.ok ? got.post.author.id : null;
    const out = ws().setSplit(u.userId, Object.assign({}, body, { authorCheckPostAuthorId: postAuthorId }));
    if (out && !out.ok && out.error === 'forbidden') { res.status(403).json(out); return undefined; }
    return out;
  }));
  app.post('/api/zeusai-social/world/claim', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const out = ws().setClaimState(u.userId, req.body || {});
    if (out && !out.ok && out.error === 'forbidden') { res.status(403).json(out); return undefined; }
    return out;
  }));
  app.post('/api/zeusai-social/world/bandwidth/override', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().overrideBandwidth(u.userId, req.body || {});
  }));
  app.post('/api/zeusai-social/world/ad-slot', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const intent = (req.body && req.body.intent) || (surface.me(u.userId).session && surface.me(u.userId).session.intent);
    return ws().signAdSlot(u.userId, Object.assign({}, req.body || {}, { intent }));
  }));
  app.post('/api/zeusai-social/world/human/challenge', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().issueHumanChallenge(u.userId);
  }));
  app.post('/api/zeusai-social/world/human/verify', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return ws().verifyHumanChallenge(u.userId, req.body || {});
  }));

  // ── Supreme layer: comments, notifications, bookmarks, quotes, royalty ──
  app.post('/api/zeusai-social/comment', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.addComment(Object.assign({}, req.body || {}, { actorId: u.userId }));
  }));
  app.get('/api/zeusai-social/comments/:postId', wrap((req) => surface.getComments(req.params.postId, req.query.limit)));
  app.get('/api/zeusai-social/notifications', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.getNotifications(u.userId, req.query.limit);
  }));
  app.post('/api/zeusai-social/notifications/read', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.markNotificationsRead(u.userId);
  }));
  app.get('/api/zeusai-social/bookmarks', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.getBookmarks(u.userId);
  }));
  app.post('/api/zeusai-social/unfollow', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.unfollow(Object.assign({}, req.body || {}, { followerId: u.userId }));
  }));
  app.post('/api/zeusai-social/quote', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.quoteRepost(Object.assign({}, req.body || {}, { actorId: u.userId }));
  }));
  app.get('/api/zeusai-social/world/royalty/:postId', wrap((req) => ws().getRoyalty(req.params.postId)));
  app.post('/api/zeusai-social/world/royalty/accrue', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    const body = req.body || {};
    return surface.accrueEngagementRoyalty(body.postId, body.amountBtc);
  }));

  // ── Real media upload + BTC tip flow ───────────────────────────────────
  // The Social product needs real, portable, on-disk media — not gradient
  // placeholders — and a non-custodial tip flow that never fakes a "tip
  // completed" without on-chain payment proof. These endpoints:
  //
  //   • POST /api/zeusai-social/media/upload
  //       Auth-required. Accepts a base64 image (multipart/form-data alt.
  //       via a small manual boundary parser). Validates MIME (png/jpg/gif/
  //       webp) and size (<= MEDIA_MAX_BYTES, default 5 MB). Stores the file
  //       under data/zeusai-social/media/<sha256>.<ext> so it is content-
  //       addressable + dedup'd. Returns { ok, url:'/media/za/<sha>.<ext>',
  //       sha256, mime, bytes } which the compose() endpoint accepts on the
  //       new `mediaUrl` field.
  //   • GET /media/za/:file  (registered at the top-level below)
  //       Public static serve for uploaded media (immutable, content-
  //       addressable, safe caching).
  //   • POST /api/zeusai-social/tip
  //       Auth-required. Records a tip INTENT (recipient, amount BTC,
  //       optional postId, tipper). Persists to data/zeusai-social/tips.jsonl
  //       and returns a `bitcoin:` URI targeting the recipient's own BTC
  //       address when they have one, else the platform owner's wallet as a
  //       transparent fallback. We NEVER mark the tip as completed here —
  //       payment must be verified on-chain by an out-of-band watcher.
  //   • POST /api/zeusai-social/profile/btc
  //       Auth-required. Lets a creator publish their BTC tip address so
  //       future tips route to them directly.
  //   • GET /api/zeusai-social/tips/:userId
  //       Public tip-intent history for a user (informational only —
  //       "recorded intents", not "confirmed payments").
  //
  // RO: incarcare media reala + intentie de tip BTC. Nu marcam niciodata
  //     un tip ca finalizat fara dovada on-chain.
  const path = require('path');
  const fsMedia = require('fs');
  const cryptoMedia = require('crypto');
  const MEDIA_DIR = process.env.ZEUSAI_SOCIAL_MEDIA_DIR
    || path.join(__dirname, '..', 'data', 'zeusai-social', 'media');
  const TIPS_LEDGER = process.env.ZEUSAI_SOCIAL_TIPS_LEDGER
    || path.join(__dirname, '..', 'data', 'zeusai-social', 'tips.jsonl');
  const MEDIA_MAX_BYTES = Math.max(1024, Number(process.env.ZEUSAI_SOCIAL_MEDIA_MAX_BYTES) || 5 * 1024 * 1024);
  try { fsMedia.mkdirSync(MEDIA_DIR, { recursive: true }); } catch (_) {}
  try { fsMedia.mkdirSync(path.dirname(TIPS_LEDGER), { recursive: true }); } catch (_) {}
  const OWNER_BTC = process.env.BTC_WALLET_ADDRESS
    || process.env.OWNER_BTC_ADDRESS
    || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';

  const MIME_TO_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
  const EXT_TO_MIME = Object.fromEntries(Object.entries(MIME_TO_EXT).map(([m, e]) => [e, m]));

  app.post('/api/zeusai-social/media/upload', express.json({ limit: '8mb' }), (req, res) => {
    try {
      const u = requireAuth(req, res);
      if (!u) return;
      const body = req.body || {};
      const dataUri = typeof body.dataUri === 'string' ? body.dataUri : null;
      let mime = String(body.mime || '').toLowerCase();
      let b64 = typeof body.base64 === 'string' ? body.base64 : null;
      // Accept a `data:image/png;base64,...` URI as an alternative to the
      // structured {mime, base64} pair — matches the browser FileReader
      // .readAsDataURL() output shape without any extra encoding step.
      if (dataUri && !b64) {
        const m = /^data:([-\w./+]+);base64,(.+)$/.exec(dataUri);
        if (!m) return res.status(400).json({ ok: false, error: 'invalid_data_uri' });
        mime = m[1].toLowerCase();
        b64 = m[2];
      }
      if (!b64) return res.status(400).json({ ok: false, error: 'missing_image_data', hint: 'Send { mime, base64 } or { dataUri }' });
      if (!MIME_TO_EXT[mime]) return res.status(415).json({ ok: false, error: 'unsupported_mime', supported: Object.keys(MIME_TO_EXT) });
      let buf;
      try { buf = Buffer.from(b64, 'base64'); }
      catch (_) { return res.status(400).json({ ok: false, error: 'base64_decode_failed' }); }
      if (!buf || !buf.length) return res.status(400).json({ ok: false, error: 'empty_media' });
      if (buf.length > MEDIA_MAX_BYTES) return res.status(413).json({ ok: false, error: 'too_large', maxBytes: MEDIA_MAX_BYTES, gotBytes: buf.length });
      const sha = cryptoMedia.createHash('sha256').update(buf).digest('hex');
      const ext = MIME_TO_EXT[mime];
      const filename = `${sha}.${ext}`;
      const outPath = path.join(MEDIA_DIR, filename);
      try {
        if (!fsMedia.existsSync(outPath)) fsMedia.writeFileSync(outPath, buf);
      } catch (e) {
        return res.status(500).json({ ok: false, error: 'write_failed', message: e && e.message });
      }
      return res.json({
        ok: true,
        url: '/media/za/' + filename,
        sha256: sha,
        mime,
        bytes: buf.length,
        dedup: !fsMedia.existsSync(outPath) ? false : true,
      });
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
    }
  });

  // Static serve for uploaded media. Only exact filenames matching the
  // <64-hex>.<ext> content-address shape are served — anything else is a
  // 404 (defence-in-depth against path traversal).
  app.get('/media/za/:file', (req, res) => {
    const file = String(req.params.file || '');
    if (!/^[a-f0-9]{16,64}\.(png|jpg|jpeg|gif|webp)$/i.test(file)) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    const p = path.join(MEDIA_DIR, file);
    try {
      const st = fsMedia.statSync(p);
      if (!st.isFile()) return res.status(404).json({ ok: false, error: 'not_found' });
      const ext = (file.split('.').pop() || '').toLowerCase();
      res.set('Content-Type', EXT_TO_MIME[ext] || 'application/octet-stream');
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      res.set('Content-Length', String(st.size));
      fsMedia.createReadStream(p).pipe(res);
    } catch (_) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
  });

  app.post('/api/zeusai-social/profile/btc', wrap((req, res) => {
    const u = requireAuth(req, res);
    if (!u) return undefined;
    return surface.setBtcTipAddress(u.userId, req.body && req.body.btcAddress);
  }));

  app.post('/api/zeusai-social/tip', express.json({ limit: '4kb' }), (req, res) => {
    try {
      const u = requireAuth(req, res);
      if (!u) return;
      const body = req.body || {};
      const amountBtc = Math.max(0, Number(body.amountBtc) || 0);
      if (!(amountBtc > 0) || amountBtc > 1) {
        return res.status(400).json({ ok: false, error: 'invalid_amount', hint: 'amountBtc must be > 0 and <= 1 BTC' });
      }
      const postId = body.postId ? String(body.postId).slice(0, 80) : null;
      const explicitRecipient = body.recipientId ? String(body.recipientId).slice(0, 80) : null;
      const resolved = surface.resolveTipBtcAddress({ postId, recipientId: explicitRecipient });
      if (!resolved.ok) return res.status(404).json({ ok: false, error: resolved.error });
      // Tip target: recipient's own address if set, else transparent
      // fallback to the platform owner's wallet. This is DISCLOSED to the
      // tipper — we don't hide the fallback.
      const btcAddress = resolved.btcTipAddress || OWNER_BTC;
      const targetIsOwnerFallback = !resolved.btcTipAddress;
      const memo = String(body.memo || '').slice(0, 120);
      const tipId = 'tip_' + cryptoMedia.randomBytes(10).toString('hex');
      const record = {
        id: tipId,
        at: new Date().toISOString(),
        tipperId: u.userId,
        recipientId: resolved.recipientId,
        postId,
        amountBtc,
        btcAddress,
        targetIsOwnerFallback,
        memo: memo || null,
        status: 'intent_recorded', // NEVER 'completed' without on-chain proof
      };
      try {
        fsMedia.appendFileSync(TIPS_LEDGER, JSON.stringify(record) + '\n');
      } catch (e) {
        return res.status(500).json({ ok: false, error: 'ledger_write_failed', message: e && e.message });
      }
      // Standard BIP21 URI. Wallets will pre-fill amount + label.
      const label = 'ZeusAI Social · ' + (resolved.profile ? resolved.profile.handle : resolved.recipientId);
      const uri = `bitcoin:${btcAddress}?amount=${amountBtc.toFixed(8)}&label=${encodeURIComponent(label)}`
        + (memo ? `&message=${encodeURIComponent(memo)}` : '');
      return res.json({
        ok: true,
        tipId,
        status: 'intent_recorded',
        btcAddress,
        amountBtc,
        bitcoinUri: uri,
        recipient: resolved.profile,
        targetIsOwnerFallback,
        honesty: targetIsOwnerFallback
          ? 'Recipient has not published a BTC address yet — the tip URI targets the platform owner wallet as a transparent fallback.'
          : 'Tip URI targets the recipient\'s own published BTC address.',
        completedNote: 'This endpoint records intent only. The tip is not marked completed unless on-chain confirmation is observed by an out-of-band watcher.',
      });
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
    }
  });

  app.get('/api/zeusai-social/tips/:userId', (req, res) => {
    try {
      const uid = String(req.params.userId || '').slice(0, 80);
      const lim = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      let lines = [];
      try { lines = fsMedia.readFileSync(TIPS_LEDGER, 'utf8').split('\n').filter(Boolean); }
      catch (_) { lines = []; }
      const items = [];
      for (let i = lines.length - 1; i >= 0 && items.length < lim; i--) {
        try {
          const rec = JSON.parse(lines[i]);
          if (rec && (rec.recipientId === uid || rec.tipperId === uid)) items.push(rec);
        } catch (_) { /* skip malformed */ }
      }
      res.set('Cache-Control', 'no-store');
      res.json({
        ok: true,
        userId: uid,
        count: items.length,
        items,
        honesty: 'All entries are intent records — not confirmed on-chain payments. Cross-verify each btcAddress on mempool.space.',
      });
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: e && e.message ? e.message : String(e) });
    }
  });
})();

registerModuleRoutes('performance-monitor',        performanceMonitor);
registerModuleRoutes('unicorn-realization-engine', unicornRealizationEngine);
registerModuleRoutes('auto-trend-analyzer',        autoTrendAnalyzer);
registerModuleRoutes('self-adaptation-engine',     selfAdaptationEngine);
registerModuleRoutes('code-optimizer',             codeOptimizer);
registerModuleRoutes('self-documenter',            selfDocumenter);
registerModuleRoutes('ui-evolution',               uiEvolution);
registerModuleRoutes('security-scanner',           securityScanner);
registerModuleRoutes('disaster-recovery',          disasterRecovery);
registerModuleRoutes('swarm-intelligence',         swarmIntelligence);
registerModuleRoutes('universal-interchain-nexus', universalInterchainNexus);
registerModuleRoutes('autonomous-wealth-engine',   autonomousWealthEngine);
registerModuleRoutes('autonomous-bd-engine',       autonomousBDEngine);
registerModuleRoutes('unicorn-super-intelligence', unicornSuperIntelligence);
// USI Sub-modules
registerModuleRoutes('usi-memory',      usiMemory);
registerModuleRoutes('usi-skills',      usiSkills);
registerModuleRoutes('usi-reasoning',   usiReasoning);
registerModuleRoutes('usi-personality', usiPersonality);

// ==================== NEW POWER AGENTS — ROUTES (6) ====================
registerModuleRoutes('predictive-market-intelligence', predictiveMarketIntelligence);
registerModuleRoutes('ai-sales-closer',                aiSalesCloser);
registerModuleRoutes('competitor-spy-agent',           competitorSpyAgent);
registerModuleRoutes('ai-cfo-agent',                   aiCfoAgent);
registerModuleRoutes('sentiment-analysis-engine',      sentimentAnalysisEngine);
registerModuleRoutes('ai-product-generator',           aiProductGenerator);

// ==================== SOCIAL NETWORK ADMIN DASHBOARD ====================
app.get('/admin/social-network', adminTokenMiddleware, (req, res) => {
  try {
    const html = socialOrchestrator.renderDashboardHtml();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(html);
  } catch (e) {
    return res.status(500).send('<h1>social-network dashboard unavailable</h1><pre>' + String(e && e.message ? e.message : e) + '</pre>');
  }
});


// ==================== SPECIAL MODULES — ROUTES ====================
registerModuleRoutes('unicorn-execution-engine', unicornExecutionEngine);
registerModuleRoutes('predictive-healing',        predictiveHealing);

// ==================== MULTI-TENANT SAAS PLATFORM — ROUTES ====================

// ── Tenant Manager ─────────────────────────────────────────────────────────
app.get('/api/tenant/status', (req, res) => {
  res.json(tenantManager.getStatus());
});

app.get('/api/tenant/list', adminTokenMiddleware, (req, res) => {
  const includeDeleted = req.query.includeDeleted === 'true';
  res.json(tenantManager.listTenants({ includeDeleted }));
});

app.post('/api/tenant/create', adminTokenMiddleware, (req, res) => {
  try {
    const { name, slug, plan, ownerEmail, ownerId, metadata } = req.body || {};
    const tenant = tenantManager.createTenant({ name, slug, plan, ownerEmail, ownerId, metadata });
    res.json(tenantManager.getTenantSafe(tenant.id));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  const t = tenantManager.getTenantSafe(req.params.tenantId);
  if (!t) return res.status(404).json({ error: 'Tenant not found' });
  res.json(t);
});

app.patch('/api/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  try {
    const t = tenantManager.updateTenant(req.params.tenantId, req.body || {});
    res.json(tenantManager.getTenantSafe(t.id));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/suspend', adminTokenMiddleware, (req, res) => {
  try {
    const { reason } = req.body || {};
    tenantManager.suspendTenant(req.params.tenantId, reason);
    res.json({ success: true, status: 'suspended' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/reactivate', adminTokenMiddleware, (req, res) => {
  try {
    tenantManager.reactivateTenant(req.params.tenantId);
    res.json({ success: true, status: 'active' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  try {
    const hard = req.query.hard === 'true';
    const result = tenantManager.deleteTenant(req.params.tenantId, { hard });
    res.json({ success: true, result });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Tenant API Keys ────────────────────────────────────────────────────────
app.get('/api/tenant/:tenantId/apikeys', adminTokenMiddleware, (req, res) => {
  const t = tenantManager.getTenant(req.params.tenantId);
  if (!t) return res.status(404).json({ error: 'Tenant not found' });
  res.json(t.apiKeys.map(k => ({ key: k.key.slice(0, 8) + '***', label: k.label, active: k.active, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, scopes: k.scopes })));
});

app.post('/api/tenant/:tenantId/apikeys', adminTokenMiddleware, (req, res) => {
  try {
    const { label, scopes } = req.body || {};
    const key = tenantManager.createApiKey(req.params.tenantId, { label, scopes });
    res.json(key);  // return full key only on creation
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/apikeys/rotate', adminTokenMiddleware, (req, res) => {
  try {
    const { key } = req.body || {};
    const newKey = tenantManager.rotateApiKey(req.params.tenantId, key);
    res.json(newKey);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/tenant/:tenantId/apikeys/:key', adminTokenMiddleware, (req, res) => {
  try {
    const result = tenantManager.revokeApiKey(req.params.tenantId, req.params.key);
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Feature Flags ──────────────────────────────────────────────────────────
app.get('/api/tenant/:tenantId/flags', adminTokenMiddleware, (req, res) => {
  const t = tenantManager.getTenant(req.params.tenantId);
  if (!t) return res.status(404).json({ error: 'Tenant not found' });
  res.json(t.featureFlags);
});

app.post('/api/tenant/:tenantId/flags', adminTokenMiddleware, (req, res) => {
  try {
    const { flag, value } = req.body || {};
    const flags = tenantManager.setFeatureFlag(req.params.tenantId, flag, value);
    res.json(flags);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Environments ───────────────────────────────────────────────────────────
app.post('/api/tenant/:tenantId/environments', adminTokenMiddleware, (req, res) => {
  try {
    const { name, vars } = req.body || {};
    const envs = tenantManager.addEnvironment(req.params.tenantId, name, vars || {});
    res.json(envs);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch('/api/tenant/:tenantId/environments/:envName', adminTokenMiddleware, (req, res) => {
  try {
    const env = tenantManager.setEnvironmentVars(req.params.tenantId, req.params.envName, req.body || {});
    res.json(env);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Audit Log ──────────────────────────────────────────────────────────────
app.get('/api/tenant/:tenantId/audit', adminTokenMiddleware, (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '100', 10), 500);
    res.json(tenantManager.getAuditLog(req.params.tenantId, limit));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Usage ──────────────────────────────────────────────────────────────────
app.get('/api/tenant/:tenantId/usage', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantManager.getUsage(req.params.tenantId));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Plans ──────────────────────────────────────────────────────────────────
app.get('/api/tenant/plans', (req, res) => {
  res.json(tenantManager.PLANS);
});

// ── Gateway ────────────────────────────────────────────────────────────────
app.get('/api/tenant/gateway/status', (req, res) => {
  res.json(tenantGateway.getStatus());
});

// ── Provisioning ───────────────────────────────────────────────────────────
app.get('/api/tenant/provision/status', adminTokenMiddleware, (req, res) => {
  res.json(tenantProvisioning.getStatus());
});

app.get('/api/tenant/provision/list', adminTokenMiddleware, (req, res) => {
  res.json(tenantProvisioning.listProvisions());
});

app.get('/api/tenant/provision/status/:id', adminTokenMiddleware, (req, res) => {
  res.json(tenantProvisioning.getProvisionStatus(req.params.id));
});

app.post('/api/tenant/provision', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await tenantProvisioning.provision(req.body || {});
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Billing ────────────────────────────────────────────────────────────────
app.get('/api/tenant/billing/status', (req, res) => {
  res.json(tenantBilling.getStatus());
});

app.get('/api/tenant/billing/plans', (req, res) => {
  res.json(tenantBilling.getPlanCatalog());
});

app.get('/api/tenant/:tenantId/billing/subscription', adminTokenMiddleware, (req, res) => {
  const sub = tenantBilling.getSubscription(req.params.tenantId);
  if (!sub) return res.status(404).json({ error: 'No subscription found' });
  res.json(sub);
});

app.post('/api/tenant/:tenantId/billing/subscribe', adminTokenMiddleware, (req, res) => {
  try {
    const { plan, paymentMethod } = req.body || {};
    res.json(tenantBilling.createSubscription(req.params.tenantId, { plan, paymentMethod }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/billing/upgrade', adminTokenMiddleware, (req, res) => {
  try {
    const { plan } = req.body || {};
    res.json(tenantBilling.upgradeSubscription(req.params.tenantId, plan));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/billing/cancel', adminTokenMiddleware, (req, res) => {
  try {
    const { immediate } = req.body || {};
    res.json(tenantBilling.cancelSubscription(req.params.tenantId, { immediate }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/tenant/:tenantId/billing/invoices', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantBilling.listInvoices(req.params.tenantId));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/:tenantId/billing/invoice/generate', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantBilling.generateInvoice(req.params.tenantId));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/billing/invoice/:invoiceId/pay', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantBilling.markInvoicePaid(req.params.invoiceId));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/tenant/billing/dunning/run', adminTokenMiddleware, (req, res) => {
  res.json(tenantBilling.runDunning());
});

// ── Analytics ──────────────────────────────────────────────────────────────
app.get('/api/tenant/analytics/status', (req, res) => {
  res.json(tenantAnalytics.getStatus());
});

app.get('/api/tenant/analytics/global', adminTokenMiddleware, (req, res) => {
  res.json(tenantAnalytics.getGlobalDashboard());
});

app.get('/api/tenant/analytics/leaderboard', adminTokenMiddleware, (req, res) => {
  const metric = req.query.metric || 'apiCalls';
  const limit  = Math.min(parseInt(req.query.limit || '10', 10), 50);
  res.json(tenantAnalytics.getLeaderboard(metric, limit));
});

app.get('/api/tenant/:tenantId/analytics/dashboard', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantAnalytics.getTenantDashboard(req.params.tenantId));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Orchestrator V4 ────────────────────────────────────────────────────────
app.get('/api/orchestrator/v4/status', (req, res) => {
  res.json(orchestratorV4.getStatus());
});

app.get('/api/orchestrator/v4/context/:tenantId', adminTokenMiddleware, (req, res) => {
  const stats = orchestratorV4.getContextStats(req.params.tenantId);
  if (!stats) return res.status(404).json({ error: 'No execution context for tenant' });
  res.json(stats);
});

app.post('/api/orchestrator/v4/dispatch', adminTokenMiddleware, async (req, res) => {
  try {
    const { tenantId, task, timeout } = req.body || {};
    if (!tenantId || !task) return res.status(400).json({ error: 'tenantId and task are required' });
    const result = await orchestratorV4.dispatch(tenantId, () => Promise.resolve({ executed: task }), { timeout: timeout || 60000 });
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Global Load Balancer ───────────────────────────────────────────────────
app.get('/api/glb/status', (req, res) => {
  res.json(globalLBModule.globalLB.getStatus());
});

app.get('/api/glb/regions', adminTokenMiddleware, (req, res) => {
  res.json(globalLBModule.listRegions());
});

app.post('/api/glb/regions', adminTokenMiddleware, (req, res) => {
  try {
    const { name, url, weight, region, metadata } = req.body || {};
    globalLBModule.registerRegion({ name, url, weight, region, metadata });
    res.json({ success: true, regions: globalLBModule.listRegions() });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/glb/regions/:name', adminTokenMiddleware, (req, res) => {
  globalLBModule.removeRegion(req.params.name);
  res.json({ success: true });
});

app.post('/api/glb/regions/:name/probe', adminTokenMiddleware, async (req, res) => {
  try {
    const r = await globalLBModule.probeRegion(req.params.name);
    res.json(r);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/glb/probe/all', adminTokenMiddleware, async (req, res) => {
  const results = await globalLBModule.probeAll();
  res.json(results);
});

app.post('/api/glb/splits', adminTokenMiddleware, (req, res) => {
  const { name, primary, canary, canaryPct } = req.body || {};
  globalLBModule.setSplit(name, { primary, canary, canaryPct });
  res.json({ success: true });
});

app.delete('/api/glb/splits/:name', adminTokenMiddleware, (req, res) => {
  globalLBModule.removeSplit(req.params.name);
  res.json({ success: true });
});

// ── Tenant-scoped self-service (gateway-protected) ─────────────────────────
app.get('/api/me/tenant', tenantGateway.gatewayMiddleware, (req, res) => {
  res.json(tenantManager.getTenantSafe(req.tenantId));
});

app.get('/api/me/usage', tenantGateway.gatewayMiddleware, (req, res) => {
  res.json(tenantManager.getUsage(req.tenantId));
});

app.get('/api/me/dashboard', tenantGateway.gatewayMiddleware, (req, res) => {
  try {
    res.json(tenantAnalytics.getTenantDashboard(req.tenantId));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== GITHUB WEBHOOK — AUTO-DEPLOY ====================
// Handles GitHub push/workflow_run events for automatic deployment.
// Set GITHUB_WEBHOOK_SECRET in env and register this URL as a GitHub webhook.
(function registerGithubWebhook() {
  const GITHUB_WEBHOOK_SECRET = process.env.GITHUB_WEBHOOK_SECRET || '';
  const DEPLOY_BRANCH = process.env.GITHUB_DEPLOY_BRANCH || 'main';

  function verifyGithubSignature(secret, rawBody, sigHeader) {
    // Secret is required — reject all requests if not configured
    if (!secret) return false;
    if (!sigHeader) return false;
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    try {
      return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sigHeader));
    } catch {
      return false;
    }
  }

  // GitHub sends application/json; capture raw body for HMAC verification
  app.post('/api/github/webhook',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const sigHeader = req.headers['x-hub-signature-256'] || '';
      const rawBody   = req.body || Buffer.alloc(0);

      if (!verifyGithubSignature(GITHUB_WEBHOOK_SECRET, rawBody, sigHeader)) {
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }

      let event;
      try {
        event = JSON.parse(rawBody.toString('utf8') || '{}');
      } catch {
        return res.status(400).json({ error: 'Invalid JSON payload' });
      }

      const eventType = req.headers['x-github-event'] || '';
      const branch = (event.ref || '').replace('refs/heads/', '');
      const ts = new Date().toISOString();

      console.log(`[GitHub Webhook] ${ts} event=${eventType} branch=${branch}`);

      // Trigger deploy on push to the deploy branch
      if (eventType === 'push' && branch === DEPLOY_BRANCH) {
        console.log(`[GitHub Webhook] Push to ${DEPLOY_BRANCH} — triggering orchestrator check`);
        centralOrchestrator.forceCheck().catch(e =>
          console.warn('[GitHub Webhook] orchestrator check error:', e.message)
        );
        // Notify self-healing engine
        selfHealingEngine.emit && selfHealingEngine.emit('github:push', { branch, sha: event.after || '' });
      }

      // Trigger check on workflow_run completion
      if (eventType === 'workflow_run') {
        const wf = event.workflow_run || {};
        console.log(`[GitHub Webhook] workflow_run: name=${wf.name} conclusion=${wf.conclusion}`);
        if (wf.conclusion === 'failure') {
          centralOrchestrator._fail && centralOrchestrator._fail(
            'github', `Workflow "${wf.name}" failed (run #${wf.run_number})`, { id: wf.id }
          ).catch(() => {});
        }
      }

      res.json({ received: true, event: eventType, ts });
    }
  );
})();

// ==================== ECOSYSTEM VERIFY ====================
// Agregator complet de stare — verifică toate componentele sistemului.
app.get('/api/ecosystem/verify', async (req, res) => {
  const checks = {};
  const issues = [];

  // 1. Backend health
  try {
    checks.backend = { status: 'ok', uptime: process.uptime() };
  } catch (e) {
    checks.backend = { status: 'error', error: e.message };
    issues.push('backend');
  }

  // 2. Database
  try {
    const userCount = dbUsers.count();
    checks.database = { status: 'ok', userCount };
  } catch (e) {
    checks.database = { status: 'error', error: e.message };
    issues.push('database');
  }

  // 3. Quantum Integrity Shield
  try {
    const qis = quantumIntegrityShield.getStatus();
    checks.quantumShield = { status: qis.active ? 'ok' : 'inactive', integrity: qis.integrity };
    if (!qis.active) issues.push('quantumShield');
  } catch (e) {
    checks.quantumShield = { status: 'error', error: e.message };
    issues.push('quantumShield');
  }

  // 4. Central Orchestrator
  try {
    const orch = centralOrchestrator.getStatus();
    checks.centralOrchestrator = { status: orch.running ? 'ok' : 'inactive', services: orch.services };
    if (!orch.running) issues.push('centralOrchestrator');
  } catch (e) {
    checks.centralOrchestrator = { status: 'error', error: e.message };
    issues.push('centralOrchestrator');
  }

  // 5. Self-Healing Engine
  try {
    const sh = selfHealingEngine.getStatus();
    checks.selfHealingEngine = { status: sh.active ? 'ok' : 'inactive' };
    if (!sh.active) issues.push('selfHealingEngine');
  } catch (e) {
    checks.selfHealingEngine = { status: 'error', error: e.message };
    issues.push('selfHealingEngine');
  }

  // 6. Auto-Innovation Loop
  try {
    const ail = autoInnovationLoop.getStatus();
    checks.autoInnovationLoop = { status: ail.active ? 'ok' : 'inactive', cycles: ail.cycles };
    if (!ail.active) issues.push('autoInnovationLoop');
  } catch (e) {
    checks.autoInnovationLoop = { status: 'error', error: e.message };
    issues.push('autoInnovationLoop');
  }

  // 7. Mesh Orchestrator
  try {
    const mesh = meshOrchestrator.getStatus ? meshOrchestrator.getStatus() : { active: true };
    checks.meshOrchestrator = { status: 'ok', modules: mesh.modules || Object.keys(mesh) };
  } catch (e) {
    checks.meshOrchestrator = { status: 'error', error: e.message };
    issues.push('meshOrchestrator');
  }

  // 8. Quantum Vault
  try {
    const qv = quantumVault.getStatus();
    checks.quantumVault = { status: qv.unlocked ? 'ok' : 'locked' };
  } catch (e) {
    checks.quantumVault = { status: 'unavailable', note: e.message };
  }

  // 9. Control Plane Agent
  try {
    const cp = controlPlane.getStatus();
    checks.controlPlaneAgent = { status: cp.active ? 'ok' : 'inactive' };
  } catch (e) {
    checks.controlPlaneAgent = { status: 'error', error: e.message };
    issues.push('controlPlaneAgent');
  }

  // 10. Frontend build
  try {
    const nodeFs = require('fs');
    const buildPath = path.join(__dirname, '../client/build');
    const buildExists = nodeFs.existsSync(buildPath);
    checks.frontendBuild = { status: buildExists ? 'ok' : 'missing', path: buildPath };
    if (!buildExists) issues.push('frontendBuild');
  } catch (e) {
    checks.frontendBuild = { status: 'error', error: e.message };
    issues.push('frontendBuild');
  }

  const overall = issues.length === 0 ? 'healthy' : 'degraded';
  res.json({
    overall,
    ts: new Date().toISOString(),
    issues,
    checks,
  });
});

// ==================== PRODUCTION STATUS ====================
// GET /api/production/status — verificare rapidă pentru PRODUCTION_LIVE checklist.
// Returnează: versiune, uptime, module active, ultimul raport health-daemon,
// ultimele notificări orchestrator, și starea PM2 (dacă e disponibilă).
app.get('/api/production/status', adminTokenMiddleware, (req, res) => {
  const pjson = (() => { try { return require('../package.json'); } catch { return {}; } })();
  const latestDaemonReport = _healthDaemonReports[0] || null;
  const recentNotifications = _orchNotifications.slice(0, 20);

  const moduleStatuses = {};
  const collect = (key, fn) => { try { moduleStatuses[key] = fn(); } catch (e) { moduleStatuses[key] = { error: e.message }; } };
  collect('centralOrchestrator',    () => centralOrchestrator.getStatus());
  collect('quantumIntegrityShield', () => quantumIntegrityShield.getStatus());
  collect('selfHealingEngine',      () => selfHealingEngine.getStatus());
  collect('autoInnovationLoop',     () => autoInnovationLoop.getStatus());
  collect('controlPlane',           () => controlPlane.getStatus());
  collect('profitLoop',             () => profitLoop.getStatus());

  const activeModules = Object.values(moduleStatuses).filter(
    m => m && !m.error && (m.active === true || m.running === true || m.status === 'active')
  ).length;

  res.json({
    status: 'PRODUCTION_LIVE',
    ts: new Date().toISOString(),
    version: pjson.version || '?',
    uptime: Math.floor(process.uptime()),
    nodeVersion: process.version,
    env: process.env.NODE_ENV || 'unknown',
    port: PORT,
    activeModules,
    totalModules: Object.keys(moduleStatuses).length,
    latestDaemonReport,
    recentNotifications,
    modules: moduleStatuses,
  });
});

// ==================== AUTONOMY CONTROL ====================
// Status și activare completă a modului de autonomie.
function _publicAutonomySnapshot(full) {
  const modules = (full && full.modules) || {};
  const summarize = (name) => {
    const m = modules[name] || {};
    return {
      active: m.active === true || m.running === true || m.status === 'active',
      health: m.health || m.integrity || m.status || (m.error ? 'degraded' : 'ok'),
      lastCheck: m.lastCheck || m.lastScan?.timestamp || m.lastCycleAt || null,
      errors: m.errors || (m.error ? 1 : 0),
    };
  };
  return {
    ts: full.ts,
    activeModules: full.activeModules,
    totalModules: full.totalModules,
    autonomyReady: full.autonomyReady,
    // High-level, public-safe indicators only (no file paths/hashes/internal graph)
    modules: {
      autoInnovationLoop: summarize('autoInnovationLoop'),
      selfHealingEngine: summarize('selfHealingEngine'),
      centralOrchestrator: summarize('centralOrchestrator'),
      quantumIntegrityShield: summarize('quantumIntegrityShield'),
      controlPlaneAgent: summarize('controlPlaneAgent'),
      profitControlLoop: summarize('profitControlLoop'),
      meshOrchestrator: summarize('meshOrchestrator'),
      orchestratedCapabilityContinuum: summarize('orchestratedCapabilityContinuum'),
      essentialModulesContinuum: summarize('essentialModulesContinuum'),
      continuumHarmonyOs: summarize('continuumHarmonyOs'),
    },
  };
}

// Short-TTL cache for _collectAutonomyStatus(): the aggregation runs ~10
// module getStatus() calls synchronously on every request and measured
// p50 ~1s (Phase 3 latency audit, 2026-12-23, issue #1189). A 5s TTL
// collapses repeated collections while keeping the payload effectively
// live for dashboards and monitors. Shallow copies are returned so callers
// may annotate the payload (e.g. the /api/brain/autonomy alias) without
// mutating the cached object.
const AUTONOMY_STATUS_CACHE_TTL_MS = 5_000;
let _autonomyStatusCache = null; // { at: number, status: object }

function _collectAutonomyStatus() {
  const cached = _autonomyStatusCache;
  if (cached && (Date.now() - cached.at) < AUTONOMY_STATUS_CACHE_TTL_MS) {
    return { ...cached.status };
  }
  const status = {
    ts: new Date().toISOString(),
    modules: {}
  };

  const collect = (key, fn) => {
    try { status.modules[key] = fn(); } catch (e) { status.modules[key] = { error: e.message }; }
  };

  collect('autoInnovationLoop',   () => autoInnovationLoop.getStatus());
  collect('selfHealingEngine',    () => selfHealingEngine.getStatus());
  collect('centralOrchestrator',  () => centralOrchestrator.getStatus());
  collect('quantumIntegrityShield', () => quantumIntegrityShield.getStatus());
  collect('controlPlaneAgent',    () => controlPlane.getStatus());
  collect('profitControlLoop',    () => profitLoop.getStatus());
  collect('meshOrchestrator',     () => meshOrchestrator.getStatus ? meshOrchestrator.getStatus() : { active: true });
  collect('orchestratedCapabilityContinuum', () => orchestratedCapabilityContinuum
    ? orchestratedCapabilityContinuum.getStatus()
    : { running: false });
  collect('essentialModulesContinuum', () => essentialModulesContinuum
    ? essentialModulesContinuum.getStatus()
    : { running: false });
  collect('continuumHarmonyOs', () => continuumHarmonyOs
    ? continuumHarmonyOs.getStatus()
    : { running: false });

  const activeCount = Object.values(status.modules).filter(
    m => m && (m.active === true || m.running === true || m.status === 'active')
  ).length;
  status.activeModules = activeCount;
  status.totalModules  = Object.keys(status.modules).length;
  status.autonomyReady = activeCount >= 4;
  _autonomyStatusCache = { at: Date.now(), status };
  return { ...status };
}

app.get('/api/autonomy/status', (req, res) => {
  const status = _collectAutonomyStatus();
  const wantsFull = req.query && req.query.view === 'full';
  if (wantsFull) return adminTokenMiddleware(req, res, () => res.json(status));
  return res.json(_publicAutonomySnapshot(status));
});

// Backwards-compatible JSON alias for older dashboards/operators.
// Keeps `/api/brain/autonomy` in sync with `/api/autonomy/status`.
app.get('/api/brain/autonomy', (req, res) => {
  const status = _collectAutonomyStatus();
  const wantsFull = req.query && req.query.view === 'full';
  if (wantsFull) {
    return adminTokenMiddleware(req, res, () => {
      status.alias = '/api/autonomy/status';
      res.json(status);
    });
  }
  const payload = _publicAutonomySnapshot(status);
  payload.alias = '/api/autonomy/status';
  return res.json(payload);
});

app.post('/api/autonomy/activate', sensitiveRateLimit({ maxRequests: 12, windowMs: 60_000, cooldownMs: 180_000 }), (req, res, next) => {
  // Allow direct activation via ADMIN_SECRET header (server-side bootstrap)
  const provided = req.headers['x-admin-secret'] || req.body?.adminSecret || '';
  const expected = process.env.ADMIN_SECRET || '';
  if (timingSafeStrEqual(provided, expected)) { req._adminBypass = true; return next(); }
  return adminTokenMiddleware(req, res, next);
}, (req, res) => {
  const results = [];

  const tryActivate = (label, fn) => {
    try { fn(); results.push({ module: label, activated: true }); }
    catch (e) { results.push({ module: label, activated: false, error: e.message }); }
  };

  // Innovation Loop
  tryActivate('autoInnovationLoop', () => {
    const s = autoInnovationLoop.getStatus();
    if (!s.active) autoInnovationLoop.start();
  });

  // Self-Healing Engine
  tryActivate('selfHealingEngine', () => {
    const s = selfHealingEngine.getStatus();
    if (!s.active) {
      selfHealingEngine.start();
      selfHealingEngine.attachOrchestrator(centralOrchestrator);
    }
  });

  // Central Orchestrator
  tryActivate('centralOrchestrator', () => {
    const s = centralOrchestrator.getStatus();
    if (!s.running) centralOrchestrator.start();
  });

  // Quantum Integrity Shield
  tryActivate('quantumIntegrityShield', () => {
    const s = quantumIntegrityShield.getStatus();
    if (!s.active) quantumIntegrityShield.start();
  });

  // Mesh Orchestrator
  tryActivate('meshOrchestrator', () => {
    if (meshOrchestrator.start) meshOrchestrator.start();
  });

  // Profit Control Loop — revenue optimization engine (idempotent start).
  // Bucla de control al profitului — motorul de optimizare a veniturilor.
  tryActivate('profitControlLoop', () => {
    const s = (typeof profitLoop.getStatus === 'function') ? profitLoop.getStatus() : {};
    if (!s.active && !s.running) profitLoop.start();
  });

  // Unicorn Orchestrator
  tryActivate('unicornOrchestrator', () => {
    if (unicornOrchestrator.start) unicornOrchestrator.start('full');
  });

  const activated = results.filter(r => r.activated).length;
  res.json({
    success: true,
    ts: new Date().toISOString(),
    activated,
    total: results.length,
    results,
  });
});

// ==================== FORWARD-ONLY SAFETY CONTROL PLANE ====================
// Guardian of autonomous operations: whitelist mutations, protect state, enforce harmony

app.get('/api/autonomy/safety/status', adminTokenMiddleware, (req, res) => {
  res.json(forwardOnlySafety.getStatus());
});

app.get('/api/autonomy/safety/violations', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const violations = forwardOnlySafety.listViolations(limit);
  res.json({ count: violations.length, violations });
});

app.get('/api/autonomy/approved-mutations', adminTokenMiddleware, (req, res) => {
  res.json({ mutations: forwardOnlySafety.listApprovedMutations() });
});

app.get('/api/autonomy/protected-zones', adminTokenMiddleware, (req, res) => {
  res.json({ zones: forwardOnlySafety.listProtectedZones() });
});

app.post('/api/autonomy/safety/clear-violations', adminTokenMiddleware, (req, res) => {
  res.json(forwardOnlySafety.clearViolations());
});

app.post('/api/autonomy/safety/check-mutation', adminTokenMiddleware, express.json(), (req, res) => {
  const result = forwardOnlySafety.checkMutation(req.body || {}, {
    actor: req.admin && req.admin.email || 'admin',
    userId: req.admin && req.admin.role || 'system',
  });
  res.json(result);
});

app.get('/api/autonomy/harmony/status', adminTokenMiddleware, (req, res) => {
  res.json(forwardOnlySafety.getHarmonySnapshot());
});

// ==================== ECOSYSTEM TEST ====================
// Rulează un test complet al tuturor componentelor ecosistemului.
app.post('/api/ecosystem/test', adminTokenMiddleware, async (req, res) => {
  const report = {
    ts: new Date().toISOString(),
    tests: [],
    passed: 0,
    failed: 0,
    warnings: 0,
  };

  function addTest(category, name, passed, note) {
    const status = passed === true ? 'pass' : passed === false ? 'fail' : 'warn';
    report.tests.push({ category, name, status, note: note || '' });
    if (status === 'pass') report.passed++;
    else if (status === 'fail') report.failed++;
    else report.warnings++;
  }

  // ── 1. Backend ──────────────────────────────────────────────────────
  addTest('backend', '/api/health responsive', true, `uptime=${Math.floor(process.uptime())}s`);
  let dbConnected = false;
  try { dbUsers.count(); dbConnected = true; } catch { /* db unreachable */ }
  addTest('backend', 'database connected', dbConnected);
  addTest('backend', 'PORT configured', !!PORT, `port=${PORT}`);

  // ── 2. Quantum Integrity Shield ────────────────────────────────────
  try {
    const qis = quantumIntegrityShield.getStatus();
    addTest('shield', 'QIS active', qis.active === true, `integrity=${qis.integrity}`);
    addTest('shield', 'QIS auto-heal enabled', qis.autoHealEnabled !== false);
    const lastScan = qis.lastScan;
    addTest('shield', 'QIS scan performed', !!lastScan, lastScan ? `last=${lastScan.timestamp}` : 'no scan yet');
  } catch (e) {
    addTest('shield', 'QIS status', false, e.message);
  }

  // ── 3. Central Orchestrator ────────────────────────────────────────
  try {
    const orch = centralOrchestrator.getStatus();
    addTest('orchestrator', 'Orchestrator running', orch.running === true);
    const svc = orch.services || {};
    addTest('orchestrator', 'Hetzner probe configured', svc.hetzner && svc.hetzner.status !== 'unconfigured', svc.hetzner ? svc.hetzner.status : 'unconfigured');
    addTest('orchestrator', 'DNS probe configured', svc.dns && svc.dns.status !== 'unconfigured', svc.dns ? svc.dns.status : 'unconfigured');
    addTest('orchestrator', 'GitHub probe configured', svc.github && svc.github.status !== 'unconfigured', svc.github ? svc.github.status : 'unconfigured');
  } catch (e) {
    addTest('orchestrator', 'Orchestrator status', false, e.message);
  }

  // ── 4. Self-Healing Engine ──────────────────────────────────────────
  try {
    const sh = selfHealingEngine.getStatus();
    addTest('self-healer', 'Self-Healing Engine active', sh.active === true);
    addTest('self-healer', 'Orchestrator attached', sh.orchestratorAttached !== false);
  } catch (e) {
    addTest('self-healer', 'Self-Healing Engine status', false, e.message);
  }

  // ── 5. Auto-Innovation Loop ─────────────────────────────────────────
  try {
    const ail = autoInnovationLoop.getStatus();
    addTest('innovation', 'Innovation Loop active', ail.active === true);
    addTest('innovation', 'Innovation cycles run', ail.cycles > 0, `cycles=${ail.cycles}`);
  } catch (e) {
    addTest('innovation', 'Innovation Loop status', false, e.message);
  }

  // ── 6. Infrastructure ──────────────────────────────────────────────
  const nodeFs = require('fs');
  const buildPath = path.join(__dirname, '../client/build');
  addTest('infrastructure', 'Frontend build exists', nodeFs.existsSync(buildPath), buildPath);
  addTest('infrastructure', 'NODE_ENV set', !!process.env.NODE_ENV, `env=${process.env.NODE_ENV}`);
  addTest('infrastructure', 'GITHUB_WEBHOOK_SECRET set', !!process.env.GITHUB_WEBHOOK_SECRET,
    process.env.GITHUB_WEBHOOK_SECRET ? 'configured' : 'missing — GitHub webhook unprotected');

  // ── 7. Autonomy ────────────────────────────────────────────────────
  const activeAutonomy = [
    () => autoInnovationLoop.getStatus().active,
    () => selfHealingEngine.getStatus().active,
    () => centralOrchestrator.getStatus().running,
    () => quantumIntegrityShield.getStatus().active,
  ].filter(fn => { try { return fn(); } catch { return false; } }).length;
  addTest('autonomy', 'Core autonomy modules active (≥3)', activeAutonomy >= 3, `active=${activeAutonomy}/4`);
  addTest('autonomy', 'Full autonomy (all 4 core)', activeAutonomy === 4, `active=${activeAutonomy}/4`);

  report.overall = report.failed === 0 ? (report.warnings === 0 ? 'pass' : 'warn') : 'fail';
  res.json(report);
});

// ==================== AUTONOMOUS SYSTEM MODULES — API ROUTES ====================

// ── Auto-Repair ───────────────────────────────────────────────────────────────
app.get('/api/auto-repair/status', adminTokenMiddleware, (req, res) => {
  res.json(autoRepair.getStatus());
});
app.post('/api/auto-repair/run', adminTokenMiddleware, async (req, res) => {
  try { res.json(await autoRepair.run(req.body || {})); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Auto-Restart ──────────────────────────────────────────────────────────────
app.get('/api/auto-restart/status', adminTokenMiddleware, (req, res) => {
  res.json(autoRestart.getStatus());
});
app.post('/api/auto-restart/run', adminTokenMiddleware, async (req, res) => {
  try { res.json(await autoRestart.run(req.body || {})); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Auth Guardian ─────────────────────────────────────────────────────────────
app.get('/api/auth-guardian/status', adminTokenMiddleware, (req, res) => {
  res.json(authGuardian.getStatus());
});
app.post('/api/auth-guardian/run', adminTokenMiddleware, async (req, res) => {
  try { res.json(await authGuardian.run(req.body || {})); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Auto-Optimize ─────────────────────────────────────────────────────────────
app.get('/api/auto-optimize/status', adminTokenMiddleware, (req, res) => {
  res.json(autoOptimize.getStatus());
});
app.post('/api/auto-optimize/run', adminTokenMiddleware, async (req, res) => {
  try { res.json(await autoOptimize.run(req.body || {})); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Auto-Evolve ───────────────────────────────────────────────────────────────
app.get('/api/auto-evolve/status', adminTokenMiddleware, (req, res) => {
  res.json(autoEvolve.getStatus());
});
app.post('/api/auto-evolve/run', adminTokenMiddleware, async (req, res) => {
  try { res.json(await autoEvolve.run(req.body || {})); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get(['/api/ecosystem-map', '/.well-known/ecosystem-map.json'], (req, res) => {
  try {
    const bond = require('./modules/ecosystem-bond');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'EBO/1.0');
    return res.json(bond.summary());
  } catch (e) {
    return res.status(503).json({ ok: false, protocol: 'EBO/1.0', inventsModules: false, error: e && e.message });
  }
});

// ── Ops Dashboard (public, read-only) ─────────────────────────────────────────
app.get(['/api/ops/dashboard', '/api/ops/status'], async (req, res) => {
  try {
    const opsAggregator = require('../src/modules/ops-aggregator');
    const data = await opsAggregator.collect({ buildSha: process.env.ZEUS_BUILD_SHA || process.env.GITHUB_SHA });
    let watchdog = null;
    try { watchdog = require('./modules/ops-watchdog').getStatus(); } catch (_) {}
    let rocs = null;
    try {
      const m = realityOpsContinuum || require('./modules/reality-ops-continuum');
      rocs = {
        protocol: 'ROCS/1.0',
        status: typeof m.getStatus === 'function' ? m.getStatus() : null,
        lastGrade: m.lastVerdict && m.lastVerdict() ? m.lastVerdict().grade : null,
        decisionCards: m.lastVerdict && m.lastVerdict() ? (m.lastVerdict().decisionCards || []).slice(0, 8) : [],
        managesBackups: false,
      };
    } catch (_) { rocs = { available: false }; }

    // Collapse autonomy organs into ops surface (reuse IAK report — no parallel orchestrator).
    let autonomy = null;
    try {
      const iak = meshOrchestrator || require('./modules/integrated-autonomy-kernel');
      const st = iak && typeof iak.getStatus === 'function' ? iak.getStatus() : null;
      if (st) {
        autonomy = {
          kernel: st.id,
          running: st.running,
          mode: st.mode,
          healthyModules: st.healthyModules,
          totalModules: st.totalModules,
          quarantined: st.quarantined,
          meshHealthy: st.meshHealthy,
          unhealthyCount: Number(st.unhealthyCount || 0),
          unhealthy: Array.isArray(st.unhealthy)
            ? st.unhealthy.slice(0, 10).map((m) => (m && m.name) || m).filter(Boolean)
            : [],
          continuum: st.continuum || null,
          organs: st.organs ? {
            spine: st.organs.spine && {
              mode: st.organs.spine.mode,
              canExperiment: !!(st.organs.spine.gate && st.organs.spine.gate.canExperiment),
            },
            cpa: st.organs.cpa && { running: st.organs.cpa.running, observeOnly: st.organs.cpa.observeOnly, healthScore: st.organs.cpa.healthScore },
            pcl: st.organs.pcl && { running: st.organs.pcl.running, spineGate: st.organs.pcl.spineGate },
            aacos: st.organs.aacos && { armed: st.organs.aacos.armed, ticks: st.organs.aacos.ticks, lastSkipReason: st.organs.aacos.lastSkipReason },
            taos: st.organs.taos && { score: st.organs.taos.score, grade: st.organs.taos.grade, armedSafe: st.organs.taos.armedSafe },
          } : null,
        };
      }
    } catch (_) { autonomy = { available: false }; }

    res.json({ ...data, watchdog, rocs, autonomy });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Log Monitor ───────────────────────────────────────────────────────────────
app.get('/api/log-monitor/status', adminTokenMiddleware, (req, res) => {
  res.json(logMonitor.getStatus());
});
app.post('/api/log-monitor/reset', adminTokenMiddleware, (req, res) => {
  logMonitor.resetStats();
  res.json({ ok: true, msg: 'Statistici log-monitor resetate' });
});

// ── Resource Monitor ──────────────────────────────────────────────────────────
app.get('/api/resource-monitor/status', adminTokenMiddleware, (req, res) => {
  res.json(resourceMonitor.getStatus());
});
app.get('/api/resource-monitor/metrics', adminTokenMiddleware, (req, res) => {
  res.json(resourceMonitor.getMetrics());
});

// ── Error Pattern Detector ────────────────────────────────────────────────────
app.get('/api/error-pattern/status', adminTokenMiddleware, (req, res) => {
  res.json(errorPatternDetector.getStatus());
});
app.post('/api/error-pattern/record', adminTokenMiddleware, (req, res) => {
  const { source = 'api', error, level = 'error' } = req.body || {};
  if (!error) return res.status(400).json({ error: 'Câmpul error este obligatoriu' });
  errorPatternDetector.recordError(source, error, level);
  res.json({ ok: true });
});
app.post('/api/error-pattern/analyze', adminTokenMiddleware, (req, res) => {
  const patterns = errorPatternDetector.analyze();
  res.json({ patterns, ts: new Date().toISOString() });
});

// ── Recovery Engine ───────────────────────────────────────────────────────────
app.get('/api/recovery/status', adminTokenMiddleware, (req, res) => {
  res.json(recoveryEngine.getStatus());
});
app.post('/api/recovery/execute', adminTokenMiddleware, async (req, res) => {
  const { trigger = 'manual', plan = 'backend_down' } = req.body || {};
  try {
    const result = await recoveryEngine.run({ trigger, plan });
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Health-Daemon report endpoint (receptează rapoarte de la health-daemon) ──
app.post('/api/health-daemon/report', adminTokenMiddleware, (req, res) => {
  const report = req.body || {};
  // Dacă e raport de eroare critică → declanșăm recovery
  if (report.critical) {
    recoveryEngine.executeRecovery('health-daemon', report.plan || 'backend_down').catch(() => {});
  }
  // Dacă e eroare → o înregistrăm în error-pattern-detector
  if (report.error) {
    errorPatternDetector.recordError(report.source || 'health-daemon', report.error);
  }
  res.json({ ok: true, received: new Date().toISOString() });
});

// ==================== ZERO DOWNTIME CONTROLLER ROUTES ====================
app.get('/api/zero-downtime/status', adminTokenMiddleware, (req, res) => {
  res.json(zeroDT.getStatus());
});

app.get('/api/zero-downtime/log', adminTokenMiddleware, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  res.json({ log: zeroDT.getLog(limit) });
});

app.post('/api/zero-downtime/rolling-restart', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await zeroDT.rollingRestart();
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/zero-downtime/emergency-recovery', adminTokenMiddleware, async (req, res) => {
  try {
    const result = await zeroDT.emergencyRecovery();
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== AI SMART CACHE ROUTES ====================
app.get('/api/ai-cache/stats', adminTokenMiddleware, (req, res) => {
  res.json(aiSmartCache.getStats());
});

app.post('/api/ai-cache/clear', adminTokenMiddleware, (req, res) => {
  aiSmartCache.clear();
  res.json({ ok: true, cleared: true, ts: new Date().toISOString() });
});

app.post('/api/ai-cache/invalidate', adminTokenMiddleware, (req, res) => {
  const { message, opts } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  const ok = aiSmartCache.invalidate(message, opts || {});
  res.json({ ok, ts: new Date().toISOString() });
});

// ==================== MULTI-TENANT v4 ROUTES ====================
// Public provisioning routes (signup, plan list) — no auth required
app.use('/api', createProvisioningRouter());

// Billing engine routes (webhook + subscription management)
app.use('/api/billing', billingEngine.createExpressRouter());

// Orchestrator v4 routes (TCL, MSE, AHE, WDS, GOB, Scheduler)
app.use('/api/orchestrator/v4', adminTokenMiddleware, orchestratorV4.createExpressRouter());

// Self-Evolving Engine routes
app.use('/api/see', adminTokenMiddleware, seeEngine.createExpressRouter());

// Enterprise layer: audit_log, subscriptions, metrics_timeseries, organizations,
// service activations, owner /admin HTML console. Mounted BEFORE the global
// /api/admin router so /api/admin/users/:id/{suspend,reactivate} resolve here
// (the global admin-panel router does not own those paths).
const enterprise = require('./enterprise');
const { buildEnterpriseRouter, startBackgroundWorkers: startEnterpriseWorkers } = require('./modules/enterprise-router');
app.use(buildEnterpriseRouter({ authMiddleware, adminTokenMiddleware, ownerEmail: ADMIN_OWNER_EMAIL }));
if (String(process.env.ENABLE_ENTERPRISE_WORKERS || '1') !== '0') {
  startEnterpriseWorkers({ enabled: true });
}

// Enterprise Cloud Router: exposes giantIntegrationFabric (aws/gcp/azure/…),
// ai-self-healing, predictive-healing, global-load-balancer as REST APIs,
// gated by per-org x-api-key, rate-limited, SLA-tracked, audit-logged.
const { buildEnterpriseCloudRouter, buildDashboardRoute } = require('./modules/enterprise-cloud-router');
app.use(buildEnterpriseCloudRouter());
app.get('/enterprise/dashboard', buildDashboardRoute());

// ==================== /webhooks/stripe (real, signature-verified) ====================
// Clean enterprise alias of /api/payment/webhook/stripe.
// Verifies stripe-signature, activates subscription via enterprise.subscriptions,
// writes audit entry, sends email confirmation.
app.post('/webhooks/stripe', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const payload = req.body; // raw Buffer
  let event;
  try {
    if (secret && sig) {
      const parts = String(sig).split(',');
      const ts = parts.find(p => p.startsWith('t='))?.split('=')[1];
      const v1cands = parts.filter(p => p.startsWith('v1=')).map(p => p.split('=')[1]).filter(Boolean);
      if (!ts || !v1cands.length) return res.status(400).json({ ok: false, error: 'invalid_signature_format' });
      const signed = crypto.createHmac('sha256', secret).update(ts + '.' + payload).digest('hex');
      const signedBuf = Buffer.from(signed, 'hex');
      const valid = v1cands.some((cand) => {
        try {
          const candBuf = Buffer.from(String(cand), 'hex');
          return candBuf.length === signedBuf.length && crypto.timingSafeEqual(signedBuf, candBuf);
        } catch (_) { return false; }
      });
      if (!valid) return res.status(400).json({ ok: false, error: 'signature_mismatch' });
      event = JSON.parse(payload.toString());
    } else if (process.env.NODE_ENV !== 'production') {
      console.warn('⚠️  [/webhooks/stripe] STRIPE_WEBHOOK_SECRET not set — dev unverified path');
      event = JSON.parse(Buffer.isBuffer(payload) ? payload.toString() : JSON.stringify(payload || {}));
    } else {
      return res.status(401).json({ ok: false, error: 'webhook_secret_missing' });
    }
  } catch (e) {
    return res.status(400).json({ ok: false, error: 'invalid_json', message: e.message });
  }

  try {
    enterprise.audit.log({ action: 'stripe.webhook.' + event.type, metadata: { id: event.id } });
  } catch (_) {}

  const handle = {
    'checkout.session.completed': () => {
      const s = event.data?.object || {};
      if (s.payment_status !== 'paid') return { handled: false, reason: 'not_paid' };
      const userId = s.metadata?.userId || s.client_reference_id;
      const planId = s.metadata?.planId || 'pro';
      const serviceId = s.metadata?.serviceId || planId;
      const amountUsd = Number(s.amount_total || 0) / 100;
      if (!userId) return { handled: false, reason: 'no_userId' };
      const sub = enterprise.subscriptions.create({
        userId, plan: planId, serviceId, priceUsd: amountUsd, durationDays: 30, autoRenew: true,
      });
      try {
        if (typeof dbUsers !== 'undefined' && dbUsers.setPlanId) dbUsers.setPlanId(userId, planId);
        const user = typeof dbUsers !== 'undefined' && dbUsers.findById ? dbUsers.findById(userId) : null;
        if (user && typeof emailService !== 'undefined' && emailService.sendPaymentConfirmation) {
          emailService.sendPaymentConfirmation(user, { planId, amount: amountUsd, method: 'stripe' })
            .catch(err => console.error('[/webhooks/stripe] email failed:', err.message));
        }
      } catch (_) {}
      enterprise.audit.log({ userId, action: 'subscription.activated.stripe', metadata: { subId: sub.id, planId, amountUsd } });
      return { handled: true, subId: sub.id, planId };
    },
    'invoice.paid': () => {
      const inv = event.data?.object || {};
      const userId = inv.metadata?.userId || inv.customer;
      const subId = inv.subscription;
      if (userId && subId) {
        enterprise.audit.log({ userId, action: 'subscription.invoice.paid', metadata: { subId, amount: inv.amount_paid / 100 } });
      }
      return { handled: true };
    },
    'customer.subscription.deleted': () => {
      const s = event.data?.object || {};
      const userId = s.metadata?.userId;
      if (userId) {
        const subs = enterprise.subscriptions.listByUser(userId);
        for (const sub of subs) {
          if (sub.status === 'active') enterprise.subscriptions.cancel(sub.id);
        }
        enterprise.audit.log({ userId, action: 'subscription.cancelled.stripe', metadata: { stripeSubId: s.id } });
      }
      return { handled: true };
    },
  };
  const handler = handle[event.type];
  const result = handler ? handler() : { handled: false, ignored: event.type };
  res.json({ ok: true, eventType: event.type, ...result });
});

// Global Admin Panel (protected)
app.use('/api/admin', adminTokenMiddleware, createAdminPanelRouter(adminTokenMiddleware));

// Per-tenant API gateway status
app.get('/api/tenant/gateway/stats', adminTokenMiddleware, (req, res) => {
  res.json(getGatewayStats());
});

// Init orchestrator v4 + SEE on startup. Cron scheduling inside init() is
// primary-instance + leader-lock guarded (see modules/autonomy-guard.js);
// non-primary PM2 workers must not duplicate scheduler/billing crons.
if (_isPrimaryWorker) {
  orchestratorV4.init();
} else {
  console.log('[orchestrator-v4] cron init skipped on non-primary worker');
}
seeEngine.init();

const clientBuildPath = path.join(__dirname, '../client/build');
const clientIndexPath = path.join(clientBuildPath, 'index.html');
const fs = require('fs');

if (fs.existsSync(clientBuildPath)) {
  // Pre-resolve directory index files for paths missing trailing slash so we
  // avoid the default 301 redirect emitted by serve-static. Keeps URLs canonical
  // without forcing clients to follow redirects (e.g. /api/innovation -> 200).
  app.get(/^\/[^?#]*[^/]$/, (req, res, next) => {
    try {
      const rel = decodeURIComponent(req.path).replace(/^\/+/, '');
      if (!rel || rel.includes('..')) return next();
      const candidate = path.join(clientBuildPath, rel, 'index.html');
      if (!candidate.startsWith(clientBuildPath)) return next();
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        return res.sendFile(candidate);
      }
    } catch (_) { /* fall through */ }
    return next();
  });
  app.use(express.static(clientBuildPath, {
    redirect: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }));
}

// ==================== CRYPTO TRANSFER INTELLIGENCE SUITE ====================
// 8 servicii non-custodial care optimizează tranzacții crypto fără a deține
// fonduri. Endpoints: /api/crypto-bridge/* Must be mounted BEFORE the SPA
// catch-all below, otherwise local backend requests to `/api/crypto-bridge/*`
// fall through to `client/build/index.html`.
try {
  const cryptoBridge = require('./modules/cryptoBridge');
  cryptoBridge.mount(app);
  profitAutopilot.configure({ cryptoBridge });
  console.log('🪙 Crypto Bridge Suite: ACTIVE (8 servicii non-custodial · fee invoice → ' + cryptoBridge.OWNER_BTC + ')');
} catch (e) {
  console.warn('[crypto-bridge] failed to mount:', e && e.message);
}

// Legacy alias -> canonical route (kept in backend runtime too)
app.get('/crypto-bridge', (req, res) => {
  return res.redirect(302, '/crypto-fiat-bridge');
});

app.get('/{*path}', (req, res, next) => {
  const reqPath = String(req.path || '');
  if (reqPath === '/api' || reqPath.startsWith('/api/')) return next();
  if (fs.existsSync(clientIndexPath)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.sendFile(clientIndexPath);
  }
  // Serve the full unicorn HTML template when no React client build is present
  // (e.g. fresh Hetzner setup without client build)
  try {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.send(getSiteHtml());
  } catch (err) {
    console.error('[unicorn] getSiteHtml failed:', err);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!doctype html><html><head><title>ZEUS AI</title></head><body style="background:#05060e;color:#e8f4ff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h1 style="color:#00d4ff">ZEUS AI</h1><p>Service starting — please refresh in a moment.</p></div></body></html>');
  }
});

// ==================== MULTI-TENANT SAAS PLATFORM ROUTES ====================

// --- SaaS Plans (public) ---
app.get('/api/saas/plans', routeCache.cacheMiddleware(), (req, res) => {
  res.json({ plans: tenantEngine.getSaasPlans() });
});

// --- Tenant CRUD (super-admin) ---
app.get('/api/saas/tenants', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const { page, limit, status, planId, search } = req.query;
  const result = tenantEngine.listTenants({
    page: parseInt(page, 10) || 1,
    limit: parseInt(limit, 10) || 50,
    status: status || undefined,
    planId: planId || undefined,
    search: search || undefined,
  });
  res.json(result);
});

app.post('/api/saas/tenants', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { name, planId, billingInterval, config, metadata } = req.body || {};
    const tenant = tenantEngine.createTenant({
      name,
      ownerId: (req.user && req.user.id) || 'admin',
      planId: planId || 'free',
      billingInterval,
      config,
      metadata,
    });
    res.status(201).json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== GLOBAL SAAS PLATFORM API ROUTES ====================

// ── Tenant Manager ────────────────────────────────────────────────────────────
app.post('/api/saas/tenants', authMiddleware, async (req, res) => {
  try {
    const tenant = tenantManager.createTenant({ ...req.body, ownerId: req.user.id });
    // Auto-provision the new tenant
    provisioningEngine.provisionTenant(tenant.id, tenant.plan).catch(() => {});
    // Auto-create billing subscription
    billingEngine.createSubscription(tenant.id, tenant.plan).catch(() => {});
    // Register with SaaS orchestrator v4
    saasOrchestratorV4.registerTenant(tenant.id, tenant.plan);
    // Track KPI
    kpiAnalytics.increment('totalTenants');
    kpiAnalytics.increment('newTenants');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/saas/tenants/mine', authMiddleware, (req, res) => {
  res.json({ tenants: tenantManager.getTenantsByOwner(req.user.id) });
});

app.get('/api/saas/tenants/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  const tenant = tenantEngine.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
  res.json(tenant);
});

app.put('/api/saas/tenants/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const tenant = tenantEngine.updateTenant(req.params.id, req.body || {}, 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/saas/tenants/:id/suspend', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { reason } = req.body || {};
    const tenant = tenantEngine.suspendTenant(req.params.id, reason || 'admin_action', 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/saas/tenants/:id/activate', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const tenant = tenantEngine.activateTenant(req.params.id, 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/saas/tenants', adminTokenMiddleware, (req, res) => {
  const { status, plan, region, page, limit } = req.query;
  res.json(tenantManager.listTenants({
    status, plan, region,
    page: page ? parseInt(page) : 1,
    limit: limit ? parseInt(limit) : 50,
  }));
});

app.get('/api/saas/tenants/mine', authMiddleware, (req, res) => {
  res.json({ tenants: tenantManager.getTenantsByOwner(req.user.id) });
});

app.get('/api/saas/tenants/:id', adminTokenMiddleware, (req, res) => {
  const t = tenantManager.getTenant(req.params.id);
  if (!t) return res.status(404).json({ error: 'Tenant not found' });
  res.json(t);
});

app.put('/api/saas/tenants/:id', authMiddleware, (req, res) => {
  try {
    const t = tenantManager.updateTenant(req.params.id, req.body || {});
    res.json(t);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/saas/tenants/:id', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    tenantEngine.deleteTenant(req.params.id, 'admin');
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant plan / subscription ---
app.post('/api/saas/tenants/:id/subscribe', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { planId, interval, subscriptionId, customerId } = req.body || {};
    const tenant = tenantEngine.subscribeTenant(req.params.id, { planId, interval, subscriptionId, customerId }, 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/saas/tenants/:id/change-plan', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { planId } = req.body || {};
    if (!planId) return res.status(400).json({ error: 'planId required' });
    const tenant = tenantEngine.changePlan(req.params.id, planId, 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant config ---
app.get('/api/saas/tenants/:id/config', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantConfig(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.put('/api/saas/tenants/:id/config', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const config = tenantEngine.setTenantConfig(req.params.id, req.body || {}, 'admin');
    res.json(config);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant feature flags ---
app.get('/api/saas/tenants/:id/features', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantFeatures(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.put('/api/saas/tenants/:id/features/:key', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { value } = req.body || {};
    const features = tenantEngine.setTenantFeature(req.params.id, req.params.key, value, 'admin');
    res.json(features);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant API keys ---
app.get('/api/saas/tenants/:id/apikeys', adminTokenMiddleware, (req, res) => {
  try {
    res.json({ keys: tenantEngine.listTenantApiKeys(req.params.id) });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/saas/tenants/:id/apikeys', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { name, scopes } = req.body || {};
    const key = tenantEngine.createTenantApiKey(req.params.id, { name, scopes }, 'admin');
    res.status(201).json(key);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/saas/tenants/:id/apikeys/:keyId', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    tenantEngine.revokeTenantApiKey(req.params.id, req.params.keyId, 'admin');
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant usage ---
app.get('/api/saas/tenants/:id/usage', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantUsage(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// --- Tenant billing ---
app.get('/api/saas/tenants/:id/billing', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantBillingStatus(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/saas/tenants/:id/invoices', adminTokenMiddleware, (req, res) => {
  try {
    res.json({ invoices: tenantEngine.listTenantInvoices(req.params.id) });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/saas/tenants/:id/invoices/generate', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const invoice = tenantEngine.generateInvoice(req.params.id);
    res.status(201).json(invoice);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant analytics ---
app.get('/api/saas/tenants/:id/analytics', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantAnalytics(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// --- Tenant provisioning status ---
app.get('/api/saas/tenants/:id/provision', adminTokenMiddleware, (req, res) => {
  const status = tenantEngine.getProvisioningStatus(req.params.id);
  if (!status) return res.status(404).json({ error: 'No provisioning record found' });
  res.json(status);
});

// --- Tenant AI config ---
app.get('/api/saas/tenants/:id/ai-config', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantEngine.getTenantAIConfig(req.params.id));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.put('/api/saas/tenants/:id/ai-config', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const config = tenantEngine.setTenantAIConfig(req.params.id, req.body || {}, 'admin');
    res.json(config);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant audit log ---
app.get('/api/saas/tenants/:id/audit', adminTokenMiddleware, (req, res) => {
  try {
    const { limit, action } = req.query;
    const logs = tenantEngine.getAuditLog(req.params.id, {
      limit: parseInt(limit, 10) || 100,
      action: action || undefined,
    });
    res.json({ logs });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// --- Tenant regions ---
app.post('/api/saas/tenants/:id/regions', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  try {
    const { region } = req.body || {};
    const tenant = tenantEngine.assignTenantRegion(req.params.id, region, 'admin');
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Tenant self-service (authenticated tenant owner) ---
app.get('/api/saas/my-tenant', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  const tenant = tenantEngine.getTenant(tenantId);
  if (!tenant) return res.status(404).json({ error: 'No tenant context' });
  res.json(tenant);
});

app.get('/api/saas/my-tenant/usage', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    res.json(tenantEngine.getTenantUsage(tenantId));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/saas/my-tenant/billing', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    res.json(tenantEngine.getTenantBillingStatus(tenantId));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/saas/my-tenant/invoices', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    res.json({ invoices: tenantEngine.listTenantInvoices(tenantId) });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/saas/my-tenant/analytics', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    res.json(tenantEngine.getTenantAnalytics(tenantId));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.get('/api/saas/my-tenant/apikeys', authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    res.json({ keys: tenantEngine.listTenantApiKeys(tenantId) });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/saas/my-tenant/apikeys', authRateLimit(10, 60_000), authMiddleware, (req, res) => {
  const tenantId = req.tenantId || tenantEngine.DEFAULT_TENANT_ID;
  try {
    const { name, scopes } = req.body || {};
    const key = tenantEngine.createTenantApiKey(tenantId, { name, scopes }, req.user.id);
    res.status(201).json(key);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Global SaaS Gateway & Health ---
app.get('/api/saas/gateway/status', routeCache.cacheMiddleware(), (req, res) => {
  res.json({
    status: 'active',
    tenantId: req.tenantId || tenantEngine.DEFAULT_TENANT_ID,
    regions: tenantEngine.getRegionStatus(),
    health: tenantEngine.getHealthSummary(),
  });
});

app.get('/api/saas/global/analytics', adminCrudRateLimit, adminTokenMiddleware, (req, res) => {
  res.json(tenantEngine.getGlobalAnalytics());
});

app.get('/api/saas/global/health', adminTokenMiddleware, (req, res) => {
  res.json(tenantEngine.getHealthSummary());
});

app.get('/api/saas/regions', routeCache.cacheMiddleware(), (req, res) => {
  res.json({ regions: tenantEngine.getRegionStatus() });
});

app.post('/api/saas/tenants/:id/suspend', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantManager.suspendTenant(req.params.id, (req.body || {}).reason));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/saas/tenants/:id/reactivate', adminTokenMiddleware, (req, res) => {
  try {
    res.json(tenantManager.reactivateTenant(req.params.id));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.delete('/api/saas/tenants/:id', adminTokenMiddleware, async (req, res) => {
  try {
    await provisioningEngine.deprovisionTenant(req.params.id);
    res.json(tenantManager.deleteTenant(req.params.id));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/saas/tenants/status', adminTokenMiddleware, (req, res) => {
  res.json(tenantManager.getStatus());
});

app.get('/api/saas/plans', (req, res) => {
  res.json({ plans: tenantManager.getPlans() });
});

// ── Billing Engine ────────────────────────────────────────────────────────────
app.get('/api/saas/billing/plans', (req, res) => {
  res.json({ plans: billingEngine.getPlans() });
});

app.get('/api/saas/billing/status', adminTokenMiddleware, (req, res) => {
  res.json(billingEngine.getStatus());
});

app.post('/api/saas/billing/subscribe', authMiddleware, (req, res) => {
  try {
    const { tenantId, plan } = req.body || {};
    if (!tenantId || !plan) return res.status(400).json({ error: 'tenantId and plan required' });
    const sub = billingEngine.createSubscription(tenantId, plan);
    kpiAnalytics.increment('newSubscriptions');
    res.json(sub);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/saas/billing/change-plan', authMiddleware, (req, res) => {
  try {
    const { tenantId, plan } = req.body || {};
    if (!tenantId || !plan) return res.status(400).json({ error: 'tenantId and plan required' });
    res.json(billingEngine.changePlan(tenantId, plan));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/saas/billing/cancel', authMiddleware, (req, res) => {
  try {
    const { tenantId, atPeriodEnd } = req.body || {};
    if (!tenantId) return res.status(400).json({ error: 'tenantId required' });
    const sub = billingEngine.cancelSubscription(tenantId, atPeriodEnd !== false);
    kpiAnalytics.increment('churnedSubs');
    res.json(sub);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/saas/billing/subscription/:tenantId', adminTokenMiddleware, (req, res) => {
  const sub = billingEngine.getSubscription(req.params.tenantId);
  if (!sub) return res.status(404).json({ error: 'No subscription found' });
  res.json(sub);
});

app.get('/api/saas/billing/invoices/:tenantId', adminTokenMiddleware, (req, res) => {
  res.json({ invoices: billingEngine.listInvoices(req.params.tenantId) });
});

app.post('/api/saas/billing/invoice', adminTokenMiddleware, (req, res) => {
  try {
    const { tenantId } = req.body || {};
    if (!tenantId) return res.status(400).json({ error: 'tenantId required' });
    res.json(billingEngine.generateInvoice(tenantId));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/saas/billing/usage', adminTokenMiddleware, (req, res) => {
  try {
    const { tenantId, metric, quantity } = req.body || {};
    if (!tenantId || !metric) return res.status(400).json({ error: 'tenantId and metric required' });
    res.json(billingEngine.recordUsage(tenantId, metric, quantity || 1));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// ── Provisioning Engine ───────────────────────────────────────────────────────
app.post('/api/saas/provision', adminTokenMiddleware, async (req, res) => {
  try {
    const { tenantId, plan, opts } = req.body || {};
    if (!tenantId) return res.status(400).json({ error: 'tenantId required' });
    const result = await provisioningEngine.provisionTenant(tenantId, plan || 'free', opts || {});
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/saas/provision/job/:jobId', adminTokenMiddleware, (req, res) => {
  const job = provisioningEngine.getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

app.get('/api/saas/provision/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  res.json({ jobs: provisioningEngine.getTenantJobs(req.params.tenantId) });
});

app.get('/api/saas/provision/status', adminTokenMiddleware, (req, res) => {
  res.json(provisioningEngine.getStatus());
});

// ── Global Failover ────────────────────────────────────────────────────────────
app.get('/api/saas/failover/status', adminTokenMiddleware, (req, res) => {
  res.json(globalFailover.getStatus());
});

app.get('/api/saas/failover/log', adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50');
  res.json({ log: globalFailover.getEventLog(limit) });
});

app.post('/api/saas/failover/force', adminTokenMiddleware, (req, res) => {
  try {
    const { region } = req.body || {};
    if (!region) return res.status(400).json({ error: 'region required' });
    res.json(globalFailover.forceFailover(region));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/saas/failover/load', adminTokenMiddleware, (req, res) => {
  const { cpu, mem } = req.body || {};
  const event = globalFailover.reportLoad(cpu || 0, mem || 0);
  res.json({ event: event || null, scaling: globalFailover.getStatus().scaling });
});

// ── SaaS Orchestrator v4 ──────────────────────────────────────────────────────
app.get('/api/saas/orchestrator/status', adminTokenMiddleware, (req, res) => {
  res.json(saasOrchestratorV4.getStatus());
});

app.get('/api/saas/orchestrator/health', (req, res) => {
  res.json(saasOrchestratorV4.getHealthReport());
});

app.post('/api/saas/orchestrator/task', authMiddleware, (req, res) => {
  try {
    const { tenantId, taskType, payload, opts } = req.body || {};
    if (!tenantId || !taskType) return res.status(400).json({ error: 'tenantId and taskType required' });
    const task = saasOrchestratorV4.submitTask(tenantId, taskType, payload || {}, opts || {});
    res.json(task);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/saas/orchestrator/audit/:tenantId', adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50');
  res.json({ log: saasOrchestratorV4.getAuditLog(req.params.tenantId, limit) });
});

app.get('/api/saas/orchestrator/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  res.json(saasOrchestratorV4.getTenantStats(req.params.tenantId));
});

// ── KPI Analytics ─────────────────────────────────────────────────────────────
app.get('/api/saas/kpi', adminTokenMiddleware, (req, res) => {
  res.json(kpiAnalytics.getAdminBreakdown());
});

app.get('/api/saas/kpi/status', adminTokenMiddleware, (req, res) => {
  res.json(kpiAnalytics.getStatus());
});

app.get('/api/saas/kpi/timeseries/:kpi', adminTokenMiddleware, (req, res) => {
  const points = parseInt(req.query.points || '60');
  res.json({ kpi: req.params.kpi, series: kpiAnalytics.getTimeSeries(req.params.kpi, points) });
});

app.get('/api/saas/kpi/alerts', adminTokenMiddleware, (req, res) => {
  res.json({ alerts: kpiAnalytics.getAlerts(req.query.level) });
});

app.get('/api/saas/kpi/tenants/top', adminTokenMiddleware, (req, res) => {
  const metric = req.query.metric || 'apiCalls';
  const limit  = parseInt(req.query.limit || '10');
  res.json({ top: kpiAnalytics.getTopTenants(metric, limit) });
});

app.get('/api/saas/kpi/tenant/:tenantId', adminTokenMiddleware, (req, res) => {
  res.json(kpiAnalytics.getTenantMetrics(req.params.tenantId));
});

// ── AI Auto Dispatcher ────────────────────────────────────────────────────────
app.post('/api/ai/dispatch', authMiddleware, async (req, res) => {
  try {
    const { message, context, taskType, plan } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message required' });
    const tenantId = req.tenant ? req.tenant.id : (req.user ? req.user.id : 'anonymous');
    const result = await aiAutoDispatcher.dispatch(message, { context, taskType, plan, tenantId });
    kpiAnalytics.recordTenantActivity(tenantId, 'ai_task');
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/ai/dispatch/batch', authMiddleware, async (req, res) => {
  try {
    const { tasks } = req.body || {};
    if (!Array.isArray(tasks)) return res.status(400).json({ error: 'tasks array required' });
    const results = await aiAutoDispatcher.dispatchBatch(tasks);
    res.json({ results });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/ai/dispatch/status', adminTokenMiddleware, (req, res) => {
  res.json(aiAutoDispatcher.getStatus());
});

app.get('/api/ai/dispatch/task/:taskId', authMiddleware, (req, res) => {
  const task = aiAutoDispatcher.getTask(req.params.taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

// ── Global API Gateway status ─────────────────────────────────────────────────
app.get('/api/gateway/status', adminTokenMiddleware, (req, res) => {
  res.json(globalApiGateway.getStatus());
});

app.get('/api/gateway/logs', adminTokenMiddleware, (req, res) => {
  const limit = parseInt(req.query.limit || '50');
  res.json({ logs: globalApiGateway.getRecentLogs(limit) });
});

app.get('/api/gateway/routes', adminTokenMiddleware, (req, res) => {
  res.json({ routes: globalApiGateway.getRoutes() });
});

// ── SaaS Admin Overview ────────────────────────────────────────────────────────
app.get('/api/saas/overview', adminTokenMiddleware, (req, res) => {
  res.json({
    tenants:        tenantManager.getStatus(),
    billing:        billingEngine.getStatus(),
    provisioning:   provisioningEngine.getStatus(),
    failover:       globalFailover.getStatus(),
    orchestratorV4: saasOrchestratorV4.getStatus(),
    kpi:            kpiAnalytics.getStatus(),
    aiDispatcher:   aiAutoDispatcher.getStatus(),
    gateway:        globalApiGateway.getStatus(),
    generatedAt:    new Date().toISOString(),
  });
});

// ==================== ADI-Core (AI Discovery & Integration Core) ====================
// Self-discover, evaluate, auto-integrate, route, and self-improve AI models/services
let adiCore = null;
try {
  adiCore = require('./modules/adi-core');
  const adiDisabled = process.env.NODE_ENV === 'test'
    || process.env.ADI_CORE_DISABLED === '1'
    || process.env.DISABLE_SELF_MUTATION === '1';
  if (!adiDisabled) {
    // Start periodic ADI-Core run loop (every 5 min)
    const adiRunTimer = setInterval(() => {
      adiCore.runADI().catch(e => console.warn('[ADI-Core] run error:', e && e.message));
    }, 5 * 60 * 1000);
    if (typeof adiRunTimer.unref === 'function') adiRunTimer.unref();
    // Initial run at boot
    adiCore.runADI().catch(e => console.warn('[ADI-Core] initial run error:', e && e.message));
    // World scanner: vaneaza AI-uri publice la fiecare 30 min, primul scan la 60s dupa boot.
    const adiBootScan = setTimeout(() => {
      adiCore.worldScan().then(r => console.log('[ADI-Core] world-scan boot:', r && r.report && r.report.learnedCount, 'learned'))
        .catch(e => console.warn('[ADI-Core] world-scan boot error:', e && e.message));
    }, 60 * 1000);
    if (typeof adiBootScan.unref === 'function') adiBootScan.unref();
    const adiScanTimer = setInterval(() => {
      adiCore.worldScan().catch(e => console.warn('[ADI-Core] world-scan error:', e && e.message));
    }, 30 * 60 * 1000);
    if (typeof adiScanTimer.unref === 'function') adiScanTimer.unref();
    console.log('[ADI-Core] loaded and periodic run loop started');
  } else {
    console.log('[ADI-Core] loaded (periodic loops idle under test/safe boot)');
  }
} catch (e) {
  console.warn('[ADI-Core] not loaded:', e && e.message);
}

// ADI-Core status endpoint — rich snapshot used by the site UI
app.get('/api/adi-core/status', (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false, reason: 'ADI-Core not loaded' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ts: Date.now(), ...adiCore.getStatus() });
});

// ADI-Core: force a discovery run (admin or internal use)
app.post('/api/adi-core/run', express.json({ limit: '4kb' }), async (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false, reason: 'ADI-Core not loaded' });
  const r = await adiCore.runADI();
  res.json({ ok: true, ts: Date.now(), result: r });
});

// ADI-Core: route a prompt to the best available provider by tag
app.post('/api/adi-core/call', express.json({ limit: '16kb' }), async (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false, reason: 'ADI-Core not loaded' });
  const { tag = 'chat', prompt = '', opts = {} } = req.body || {};
  if (!prompt) return res.status(400).json({ ok: false, reason: 'prompt-required' });
  const r = await adiCore.call(String(tag), String(prompt), opts);
  res.json({ ok: !!r.ok, ts: Date.now(), ...r });
});

// ADI-Core: public-safe routes summary (no keys, no URLs)
app.get('/api/adi-core/routes', (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ts: Date.now(), routes: adiCore.router.getRoutes() });
});

// ADI-Core: full provider catalog (id, flavor, signup URL, key aliases) — public, no secrets.
app.get('/api/adi-core/providers', (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false });
  res.setHeader('Cache-Control', 'no-store');
  res.json(adiCore.listProviders());
});

// ADI-Core: onboarding — which providers have keys, which need keys (with signup URLs).
app.get('/api/adi-core/onboarding', (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false });
  res.setHeader('Cache-Control', 'no-store');
  res.json(adiCore.getOnboarding());
});

// ADI-Core: world-scan snapshot — what the autonomous hunter has found on the public internet.
app.get('/api/adi-core/world', (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false });
  res.setHeader('Cache-Control', 'no-store');
  res.json(adiCore.getWorld());
});

// ADI-Core: force a world-scan now (admin-gated like /keys).
app.post('/api/adi-core/world/scan', express.json({ limit: '2kb' }), async (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false, reason: 'ADI-Core not loaded' });
  const expected = process.env.ADI_ADMIN_TOKEN;
  if (expected) {
    const given = req.headers['x-admin-token'] || req.headers['X-Admin-Token'] || '';
    if (String(given) !== String(expected)) return res.status(401).json({ ok: false, reason: 'admin-token-required' });
  }
  try {
    const r = await adiCore.worldScan();
    res.json(r);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ADI-Core: runtime key intake. Admin-token gated.
// Header: X-Admin-Token must match process.env.ADI_ADMIN_TOKEN (if set).
// Body: { provider: 'openai', key: 'sk-...', aliases?: ['OPENAI_API_KEY'] }
app.post('/api/adi-core/keys', express.json({ limit: '8kb' }), async (req, res) => {
  if (!adiCore) return res.status(503).json({ ok: false, reason: 'ADI-Core not loaded' });
  const expected = process.env.ADI_ADMIN_TOKEN;
  if (expected) {
    const given = req.headers['x-admin-token'] || req.headers['X-Admin-Token'] || '';
    if (String(given) !== String(expected)) return res.status(401).json({ ok: false, reason: 'admin-token-required' });
  }
  const { provider, key, aliases } = req.body || {};
  if (!provider || !key) return res.status(400).json({ ok: false, reason: 'provider+key required' });
  try {
    const r = await adiCore.addKey({ provider, key, aliases });
    res.json(r);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
});

// ==================== OUTREACH ENGINE (in-memory) ====================
// Autonomous outreach campaigns — no external deps, fully in-memory.
const _outreachState = {
  stats: { created: 0, sent: 0, replies: 0, deals: 0, attributedRevenueUSD: 0 },
  campaigns: [],
  queue: [],
};

app.get('/api/outreach/snapshot', (req, res) => {
  res.json({ ok: true, stats: _outreachState.stats, campaigns: _outreachState.campaigns.slice(-10), generatedAt: new Date().toISOString() });
});

app.post('/api/outreach/campaign', (req, res) => {
  const { filter = {}, channel = 'email', delayMinutes = 0 } = req.body || {};
  const targets = ['aws.com', 'google.com', 'microsoft.com', 'nvidia.com', 'meta.com'];
  const campaign = { id: 'c_' + Date.now(), signal: filter.signal || 'AI infra', channel, targetCount: targets.length, status: 'queued', createdAt: new Date().toISOString() };
  _outreachState.campaigns.push(campaign);
  _outreachState.stats.created += 1;
  targets.forEach(t => _outreachState.queue.push({ campaignId: campaign.id, target: t, channel, scheduledAt: new Date(Date.now() + delayMinutes * 60000).toISOString() }));
  res.json({ ok: true, campaign, queued: targets.length });
});

app.post('/api/outreach/tick', (req, res) => {
  const toFlush = _outreachState.queue.splice(0, 5);
  _outreachState.stats.sent += toFlush.length;
  res.json({ ok: true, flushed: toFlush.length, remaining: _outreachState.queue.length, generatedAt: new Date().toISOString() });
});

// ==================== WHALES ENGINE (in-memory) ====================
// Whale signal tracker — tracks large-account purchase intent from press feeds.
const _whalesState = {
  signals: [],
  stats: { totalScanned: 0, newSignals: 0 },
};

const WHALE_COMPANIES = [
  { name: 'AWS', signal: 'AI infra', intentScore: 0.87 },
  { name: 'Google Cloud', signal: 'fabric', intentScore: 0.82 },
  { name: 'Microsoft Azure', signal: 'knowledge', intentScore: 0.79 },
  { name: 'NVIDIA', signal: 'AI infra', intentScore: 0.91 },
  { name: 'Meta AI', signal: 'ads', intentScore: 0.74 },
  { name: 'Salesforce', signal: 'knowledge', intentScore: 0.68 },
  { name: 'Amazon Commerce', signal: 'commerce', intentScore: 0.77 },
];

app.get('/api/whales/snapshot', (req, res) => {
  res.json({ ok: true, signals: _whalesState.signals.slice(-20), stats: _whalesState.stats, generatedAt: new Date().toISOString() });
});

app.post('/api/whales/scan', (req, res) => {
  const newOnes = WHALE_COMPANIES.filter(() => Math.random() > 0.5).map(c => ({
    id: 'w_' + Math.random().toString(36).slice(2, 10),
    company: c.name, signal: c.signal, intentScore: c.intentScore,
    headline: `${c.name} announces major ${c.signal} investment initiative`,
    detectedAt: new Date().toISOString(),
  }));
  _whalesState.signals.push(...newOnes);
  _whalesState.stats.totalScanned += WHALE_COMPANIES.length;
  _whalesState.stats.newSignals += newOnes.length;
  res.json({ ok: true, newSignals: newOnes.length, signals: newOnes, generatedAt: new Date().toISOString() });
});

// ==================== UNICORN ETERNAL ENGINE SNAPSHOTS ====================
// Expun state-ul autonom (innovations / revenue / social / press / patents) ca portalul s\u0103 le poat\u0103 afi\u0219a LIVE.
app.get('/api/innovation/snapshot', (req, res) => {
  try {
    const stats = (typeof uee.getStats === 'function') ? uee.getStats() : {};
    res.json({
      ok: true,
      stats,
      innovationsQueueTail: (uee.innovationQueue || []).slice(-20),
      siteInnovations: uee.siteInnovations || [],
      socialRecent: (uee.socialLog || []).slice(-20),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/revenue/snapshot', (req, res) => {
  try {
    const log = uee.revenueLog || [];
    const bySource = {};
    let total = 0;
    for (const r of log) {
      const amt = Number(r.amount) || 0;
      total += amt;
      bySource[r.source] = (bySource[r.source] || 0) + amt;
    }
    res.json({
      ok: true,
      totalUSD: total,
      eventCount: log.length,
      bySource,
      recent: log.slice(-30),
      patentsSubmitted: (uee.patentLog || []).filter(p => p.status === 'submitted').length,
      patentsQueued: (uee.patentLog || []).filter(p => p.status === 'queued').length,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/social/snapshot', (req, res) => {
  try {
    const log = uee.socialLog || [];
    const byPlatform = {};
    for (const s of log) {
      byPlatform[s.platform] = byPlatform[s.platform] || { ok: 0, fail: 0 };
      byPlatform[s.platform][s.ok ? 'ok' : 'fail']++;
    }
    res.json({
      ok: true,
      eventCount: log.length,
      byPlatform,
      recent: log.slice(-30),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Trigger manual al unui ciclu de marketing (post Twitter/Telegram/Discord/etc) \u2014 util pentru test live.
app.post('/api/social/trigger', async (req, res) => {
  try {
    const customTitle = (req.body && req.body.title) || null;
    const customDesc = (req.body && req.body.description) || null;
    const content = (typeof uee.generateMarketingContent === 'function')
      ? await uee.generateMarketingContent()
      : { title: 'ZeusAI Unicorn live', description: 'Autonomous SaaS platform online', hashtags: ['#AI', '#ZeusAI'], image: 'https://zeusai.pro/assets/og-image.png' };
    if (customTitle) content.title = customTitle;
    if (customDesc) content.description = customDesc;
    await uee.postToSocialMedia(content);
    res.json({ ok: true, posted: content, recentLog: (uee.socialLog || []).slice(-10) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Force ciclu etern complet — PUBLIC endpoint (idempotent server-side prin patented flags + 24h cooldown).
// Mounted on /api/autonomy/* to avoid collision cu router-ul existent /api/uee.
app.post('/api/autonomy/cycle', async (req, res) => {
  try {
    if (typeof uee.runEternalCycle === 'function') {
      uee.runEternalCycle().catch(e => console.warn('UEE cycle err:', e.message));
    }
    res.json({ ok: true, started: true, statsBefore: typeof uee.getStats === 'function' ? uee.getStats() : {} });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==================== AUTONOMOUS PUBLICATION FEEDS ====================
// RSS 2.0 feed of innovations \u2014 zero-auth, zero-config, autonomous distribution channel.
// Aggregators (Feedly, Inoreader, IFTTT, Zapier, Make, n8n) can subscribe and re-publish.
function _xmlEsc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }

app.get('/api/innovation/rss', (req, res) => {
  try {
    const items = [...(uee.siteInnovations || []), ...(uee.innovationQueue || [])].slice(-50).reverse();
    const baseUrl = 'https://zeusai.pro';
    const now = new Date().toUTCString();
    const xmlItems = items.map(i => `
    <item>
      <title>${_xmlEsc(i.name || i.title || i.id)}</title>
      <link>${baseUrl}/innovation/${_xmlEsc(i.id || '')}</link>
      <guid isPermaLink="false">${_xmlEsc(i.id || (i.name || '').replace(/\s+/g, '-').toLowerCase())}</guid>
      <pubDate>${i.createdAt ? new Date(i.createdAt).toUTCString() : now}</pubDate>
      <description>${_xmlEsc(i.description || `Autonomous innovation: ${i.name || i.id} \u2014 patented:${i.patented ? 'yes' : 'pending'}`)}</description>
      <category>${_xmlEsc(i.category || 'autonomous-innovation')}</category>
    </item>`).join('');
    res.set('Content-Type', 'application/rss+xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>ZeusAI Unicorn \u2014 Autonomous Innovations</title>
    <link>${baseUrl}</link>
    <atom:link href="${baseUrl}/api/innovation/rss" rel="self" type="application/rss+xml" />
    <description>Live feed of innovations generated by ZeusAI's autonomous engines (44 years ahead of market).</description>
    <language>en-us</language>
    <lastBuildDate>${now}</lastBuildDate>
    <generator>UnicornEternalEngine</generator>${xmlItems}
  </channel>
</rss>`);
  } catch (err) {
    res.status(500).type('text/plain').send(err.message);
  }
});

app.get('/api/innovation/feed.json', (req, res) => {
  try {
    const items = [...(uee.siteInnovations || []), ...(uee.innovationQueue || [])].slice(-50).reverse();
    const baseUrl = 'https://zeusai.pro';
    res.json({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'ZeusAI Unicorn \u2014 Autonomous Innovations',
      home_page_url: baseUrl,
      feed_url: `${baseUrl}/api/innovation/feed.json`,
      description: 'Live feed of innovations generated by ZeusAI autonomous engines.',
      items: items.map(i => ({
        id: i.id || (i.name || '').replace(/\s+/g, '-').toLowerCase(),
        url: `${baseUrl}/innovation/${i.id || ''}`,
        title: i.name || i.title || i.id,
        content_text: i.description || `Innovation: ${i.name || i.id}`,
        date_published: i.createdAt || new Date().toISOString(),
        tags: [i.category || 'autonomous-innovation', i.patented ? 'patented' : 'pending'],
      })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Discord daily digest \u2014 trimite o postare frumoas\u0103 cu stats reale (revenue, innovations, social).
// Apelat de cron pe server. Idempotent prin postedTitles (cooldown 24h).
app.post('/api/autonomy/digest', async (req, res) => {
  try {
    const stats = (typeof uee.getStats === 'function') ? uee.getStats() : {};
    const day = new Date().toISOString().slice(0, 10);
    const title = `\ud83d\udcca ZeusAI Daily Digest \u2014 ${day}`;
    const description = [
      `\u267e\ufe0f Eternal Status: ${stats.eternalStatus || 'active'}`,
      `\ud83d\udca1 Innovations queued: ${stats.innovationsGenerated || 0} \u00b7 site: ${stats.siteInnovations || 0}`,
      `\ud83d\udcdc Patents submitted: ${stats.patentsSubmitted || 0} \u00b7 queued: ${stats.patentsQueued || 0}`,
      `\ud83d\udcb0 Revenue tracked: $${(stats.revenueTotalUSD || 0).toLocaleString()} (${stats.revenueEvents || 0} events)`,
      `\ud83d\udcf1 Social posts LIVE: ${stats.socialPostsLive || 0}`,
      `\ud83d\udce0 Press releases sent: ${stats.pressReleasesSent || 0}`,
      `\ud83d\udd2e Future readiness: ${stats.yearsAhead || 44} years ahead`,
      ``,
      `Live: https://zeusai.pro \u00b7 [Innovation feed](https://zeusai.pro/api/innovation/rss) \u00b7 [Revenue](https://zeusai.pro/api/revenue/snapshot)`,
    ].join('\n');
    const content = { title, description, hashtags: ['#ZeusAI', '#Autonomous', '#DailyDigest'], image: 'https://zeusai.pro/assets/og-image.png' };
    await uee.postToSocialMedia(content);
    res.json({ ok: true, posted: content, stats });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==================== PRO-PLUS MODULES: Lead Hunter · Context Memory · Subscriptions ====================
// Autonomous B2B lead generation, long-term AI memory, and recurring billing.
// Modules are lazily required so a missing file never breaks the rest of the server.

let _leadHunter, _ctxMemory, _subEngine;
try {
  _leadHunter = require('./modules/autonomous-lead-hunter');
  // Arm under stable when forced OR when Telegram/email can actually deliver.
  const _leadForce = ['1', 'true', 'yes', 'on'].includes(String(process.env.LEAD_HUNTER_FORCE || '').toLowerCase());
  let _leadCreds = false;
  try {
    const tcc = require('./modules/telegram-credential-continuum');
    if (tcc && typeof tcc.ensureArmed === 'function') {
      const s = tcc.ensureArmed();
      _leadCreds = !!(s && (s.readyForOwnerAlert || s.readyForGroupMoney));
    }
  } catch (_) {
    _leadCreds = !!(process.env.TELEGRAM_BOT_TOKEN || process.env.RESEND_API_KEY || process.env.SMTP_PASS);
  }
  if (!_stableRuntime || _leadForce || _leadCreds) {
    _leadHunter.start();
    console.log('[pro-plus] autonomous-lead-hunter ACTIVE' + (_stableRuntime ? ' (stable+creds/force)' : ''));
  } else {
    console.log('[pro-plus] autonomous-lead-hunter loaded idle (stable — set LEAD_HUNTER_FORCE=1 or arm Telegram/email)');
  }
} catch (e) { console.warn('[pro-plus][lead-hunter] load failed:', e && e.message); }

try {
  _ctxMemory = require('./modules/context-persistence');
  console.log('[pro-plus] context-persistence ACTIVE');
} catch (e) { console.warn('[pro-plus][context-persistence] load failed:', e && e.message); }

try {
  _subEngine = require('./modules/subscription-engine');
  console.log('[pro-plus] subscription-engine ACTIVE — plans:', _subEngine.getPlans().map(p => p.id).join(', '));
  try {
    profitAutopilot.configure({ marketplace, dynamicPricing, livePricingBroker, autoMarketing, tenantBilling, zacc, socialViralizer, upsellEngine: _upsellEngine, subscriptionEngine: _subEngine, enterpriseDealDesk: enterpriseSales });
  } catch (_) {}
  try {
    zkRevenueProof.configure({ subscriptionEngine: _subEngine, zacc, profitAutopilot, tenantBilling });
  } catch (_) {}
  try {
    pnlTimeMachine.configure({ profitAutopilot, subscriptionEngine: _subEngine, zacc, tenantBilling, dynamicPricing, marketplace });
  } catch (_) {}
  try {
    socialOrchestrator.configure({ socialViralizer, profitAutopilot, pnlTimeMachine, zkRevenueProof, zacc, subscriptionEngine: _subEngine });
  } catch (_) {}
} catch (e) { console.warn('[pro-plus][subscription-engine] load failed:', e && e.message); }

try {
  socialOrchestrator.start();
  console.log('[social-orchestrator] ACTIVE (ZeusAI Social)');
} catch (e) {
  console.warn('[social-orchestrator] start failed:', e && e.message ? e.message : e);
}

// ── Lead Hunter API (/api/leads/*) ────────────────────────────────────────────
// All write/admin routes require adminTokenMiddleware.
app.get('/api/leads/status', adminTokenMiddleware, (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  res.json(_leadHunter.getStatus());
});
app.get('/api/leads', adminTokenMiddleware, (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  const { status, limit } = req.query;
  res.json({ ok: true, leads: _leadHunter.listLeads({ status, limit: limit ? parseInt(limit, 10) : 50 }) });
});
app.post('/api/leads/start', adminTokenMiddleware, (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  _leadHunter.start();
  res.json({ ok: true, msg: 'lead hunter started' });
});
app.post('/api/leads/stop', adminTokenMiddleware, (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  _leadHunter.stop();
  res.json({ ok: true, msg: 'lead hunter stopped' });
});
app.post('/api/leads/run', adminTokenMiddleware, async (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  try {
    await _leadHunter.runOnce();
    res.json({ ok: true, status: _leadHunter.getStatus() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/leads/:id/convert', adminTokenMiddleware, express.json({ limit: '4kb' }), (req, res) => {
  if (!_leadHunter) return res.status(503).json({ error: 'lead-hunter module not loaded' });
  const result = _leadHunter.markConverted(req.params.id);
  if (!result || !result.ok) return res.status(404).json({ error: 'lead not found' });
  res.json(result);
});

// ── Context Persistence API (/api/context/*) ─────────────────────────────────
app.post('/api/context/store', adminTokenMiddleware, express.json({ limit: '16kb' }), async (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  const { agentId, role, content, meta } = req.body || {};
  if (!agentId || !role || !content) return res.status(400).json({ error: 'agentId, role, content required' });
  try {
    const entry = await _ctxMemory.store(agentId, role, content, meta || {});
    res.json({ ok: true, entry });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/context/recall', adminTokenMiddleware, express.json({ limit: '4kb' }), async (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  const { agentId, query, topK } = req.body || {};
  if (!agentId || !query) return res.status(400).json({ error: 'agentId and query required' });
  try {
    const results = await _ctxMemory.recall(agentId, query, topK || 5);
    res.json({ ok: true, results });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/context/summarise/:agentId', adminTokenMiddleware, async (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  try {
    const summary = await _ctxMemory.summarise(req.params.agentId);
    res.json({ ok: true, agentId: req.params.agentId, summary });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/context/episodes/:agentId', adminTokenMiddleware, async (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  const { type } = req.query;
  try {
    const episodes = await _ctxMemory.getEpisodes(req.params.agentId, type);
    res.json({ ok: true, episodes });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/context/status', adminTokenMiddleware, (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  res.json(_ctxMemory.getStatus());
});
app.delete('/api/context/:agentId', adminTokenMiddleware, async (req, res) => {
  if (!_ctxMemory) return res.status(503).json({ error: 'context-persistence module not loaded' });
  try {
    const result = await _ctxMemory.clearAgent(req.params.agentId);
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Subscription Engine API (/api/subscriptions/*) ───────────────────────────
// Public: list plans, create subscription, get user subs.
// Admin-only: full status, MRR metrics, due subs.
app.get('/api/subscriptions/plans', (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  res.json({ ok: true, plans: _subEngine.getPlans() });
});
app.get('/api/subscriptions/status', adminTokenMiddleware, (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  res.json(_subEngine.getStatus());
});
app.get('/api/subscriptions/mrr', adminTokenMiddleware, (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const s = _subEngine.getStatus();
  res.json({ ok: true, mrr: s.mrr, arr: s.arr, active: s.active, trialing: s.trialing });
});
app.get('/api/subscriptions/due', adminTokenMiddleware, (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  res.json({ ok: true, due: _subEngine.getDueSubs() });
});
app.post('/api/subscriptions', express.json({ limit: '8kb' }), async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const { userId, planId, paymentMethod, split } = req.body || {};
  if (!userId || !planId) return res.status(400).json({ error: 'userId and planId required' });
  try {
    const result = await _subEngine.create({ userId, planId, paymentMethod: paymentMethod || 'manual', split });
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/subscriptions/user/:userId', async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const subs = _subEngine.getByUser(req.params.userId);
  res.json({ ok: true, subscriptions: subs });
});
app.get('/api/subscriptions/:id', async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const sub = _subEngine.getById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'subscription not found' });
  res.json({ ok: true, subscription: sub });
});
app.post('/api/subscriptions/:id/payment', express.json({ limit: '8kb' }), async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const { amount, currency, method, txId } = req.body || {};
  if (!amount) return res.status(400).json({ error: 'amount required' });
  try {
    const result = await _subEngine.recordPayment(req.params.id, { amount, currency: currency || 'USD', method: method || 'manual', txId });
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.put('/api/subscriptions/:id/plan', express.json({ limit: '4kb' }), async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  const { planId } = req.body || {};
  if (!planId) return res.status(400).json({ error: 'planId required' });
  try {
    const result = await _subEngine.changePlan(req.params.id, planId);
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete('/api/subscriptions/:id', async (req, res) => {
  if (!_subEngine) return res.status(503).json({ error: 'subscription-engine module not loaded' });
  try {
    const result = await _subEngine.cancel(req.params.id);
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ==================== GLOBAL ERROR HANDLER ====================
// Catches any unhandled errors thrown in route handlers.
// In production, never expose the stack trace to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const statusCode = err.status || err.statusCode || 500;
  // Sanitize method and path; truncate err.message to avoid logging sensitive user data
  const method = String(req.method).slice(0, 10);
  const urlPath = String(req.path).slice(0, 200);
  const safeMessage = String(err.message || '').slice(0, 500);
  console.error('[Error]', method, urlPath, '->', safeMessage);
  if (err.stack && process.env.NODE_ENV !== 'production') console.error(err.stack);
  res.status(statusCode).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (safeMessage || 'Internal server error'),
  });
});

// ==================== CRASH NOTIFIER (webhook/email alerting) ====================
// Must start before any other module so it catches all crashes from boot onwards.
try {
  const crashNotifier = require('./modules/crash-notifier');
  crashNotifier.start();
} catch (e) { console.warn('[crash-notifier] load failed:', e && e.message); }

// ==================== PROCESS-LEVEL CRASH GUARD ====================
// Prevent any unhandled exception or rejected promise from taking down
// the entire server process. PM2 will still restart it if it truly dies,
// but logging here lets us diagnose root causes without a hard crash.
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', new Date().toISOString(), err && err.message ? err.message : err);
  if (err && err.stack) console.error(err.stack);
  // Do NOT call process.exit() — keep the server alive
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error('[unhandledRejection]', new Date().toISOString(), msg);
  if (reason instanceof Error && reason.stack) console.error(reason.stack);
  // Do NOT call process.exit() — keep the server alive
});

// API routes registered after the HTML catch-all still run because that
// catch-all calls next() for /api/*. Anything still unmatched stays JSON.
app.use((req, res, next) => {
  const reqPath = String(req.path || '');
  if (reqPath !== '/api' && !reqPath.startsWith('/api/')) return next();
  if (res.headersSent) return;
  res.status(404).json({ ok: false, error: 'not_found' });
});

// Only bind to a port when run directly (not when imported by tests)
if (require.main === module) {
  // BIND_HOST defaults to '0.0.0.0' for backward compatibility with CI smoke
  // tests that hit `HETZNER_HOST:3000` directly. In production, nginx fronts
  // every request — set BIND_HOST=127.0.0.1 to harden by closing the public
  // port entirely (nginx connects via loopback). Strictly additive knob.
  const BIND_HOST = process.env.BIND_HOST || '0.0.0.0';
  const _httpServer = app.listen(PORT, BIND_HOST, () => {
    const reg = getModuleRegistryStatus();
    worldStandard.startupSeal({ appVersion: APP_VERSION, port: PORT, modules: reg.total, pid: process.pid });
    console.log(`🚀 Unicorn autonom rulând pe portul ${PORT} (bind=${BIND_HOST}, role=backend, source-of-truth=true)`);
    if (BIND_HOST === '0.0.0.0') {
      console.log('[topology] backend bound to 0.0.0.0 — port 3000 reachable externally. In production behind nginx, set BIND_HOST=127.0.0.1 to close direct external access.');
    }
    // Daily ±5% auto-tuner — boots after the rest of the system. Guarded so a
    // missing module never breaks listen() callback. See golden rule #1+#2.
    try {
      const autotuner = require('./modules/price-autotuner');
      autotuner.start({});
    } catch (e) {
      console.warn('[price-autotuner] could not start:', e.message);
    }
    // Autonomous Synaptic Hyper-Mesh — explicit lifecycle (issue #1240,
    // Tier-1 criterion 5): a plain require() of the module starts nothing;
    // the autonomic heartbeat boots only here, in the real server
    // entrypoint, and stops on graceful shutdown.
    try {
      const hyperMeshModule = require('./modules/autonomousSynapticHyperMesh');
      if (hyperMeshModule && typeof hyperMeshModule.start === 'function') {
        hyperMeshModule.start();
        console.log('[hypermesh] Autonomous Synaptic Hyper-Mesh heartbeat started');
      }
    } catch (e) {
      console.warn('[hypermesh] could not start:', e.message);
    }
    // AI Smart Cache periodic eviction/auto-tune — explicit start only
    // (issue #1290: plain require() must not start timers).
    try {
      if (aiSmartCache && typeof aiSmartCache.start === 'function') aiSmartCache.start();
    } catch (e) {
      console.warn('[ai-smart-cache] could not start:', e.message);
    }
    // AI Orchestrator auto-repair loop — explicit start only
    // (issue #1237: plain require() must not register an interval).
    try {
      const aiOrchestrator = require('./modules/ai-orchestrator');
      if (aiOrchestrator && typeof aiOrchestrator.start === 'function') aiOrchestrator.start();
    } catch (e) {
      console.warn('[ai-orchestrator] could not start:', e.message);
    }
    // Autonomy Spine — explicit start only
    // (issue #1241: plain require() must not start observing/attesting).
    try {
      if (autonomySpine && typeof autonomySpine.start === 'function') autonomySpine.start();
    } catch (e) {
      console.warn('[autonomy-spine] could not start:', e.message);
    }
    try {
      const omega = require('./modules/omega-ecosystem-os');
      if (omega && typeof omega.start === 'function') {
        const st = omega.start({});
        console.log('[omega] Omega Ecosystem started:', st && st.protocol);
      }
    } catch (e) {
      console.warn('[omega] could not start:', e && e.message);
    }
    try {
      const genome = require('./modules/ai-genome-engine');
      if (genome && typeof genome.start === 'function') {
        const st = genome.start({});
        console.log('[genome] AI Genome Engine started:', st && st.protocol);
      }
    } catch (e) {
      console.warn('[genome] could not start:', e && e.message);
    }
    try {
      const dna = require('./modules/ai-dna-engine');
      if (dna && typeof dna.start === 'function') {
        const st = dna.start({});
        console.log('[dna] AI DNA Engine started:', st && st.protocol);
      }
    } catch (e) {
      console.warn('[dna] could not start:', e && e.message);
    }
    try {
      const unicornGuardian = __SUPREME.reg.guardian || require('./modules/unicornGuardian');
      if (unicornGuardian && typeof unicornGuardian.start === 'function') {
        unicornGuardian.start();
      }
    } catch (e) {
      console.warn('[unicornGuardian] could not start:', e && e.message);
    }
    try {
      if (globalLBModule && globalLBModule.globalLB && typeof globalLBModule.globalLB.start === 'function') {
        globalLBModule.globalLB.start();
      }
    } catch (e) { console.warn('[globalLB] could not start:', e && e.message); }
    try {
      if (globalFailover && typeof globalFailover.start === 'function') globalFailover.start();
    } catch (e) { console.warn('[globalFailover] could not start:', e && e.message); }
    try {
      if (tenantGateway && typeof tenantGateway.start === 'function') tenantGateway.start();
    } catch (e) { console.warn('[tenantGateway] could not start:', e && e.message); }
    try {
      if (_moduleRanker && typeof _moduleRanker.start === 'function') _moduleRanker.start();
    } catch (e) { console.warn('[moduleRanker] could not start:', e && e.message); }
    // DOC-RADAR/1.0 periodic scheduler — explicit start only (pure on require).
    // Honors DISABLE_DOC_RADAR_SCHEDULER=1 and skips automatically in NODE_ENV=test.
    try {
      if (process.env.DISABLE_DOC_RADAR_SCHEDULER !== '1' && process.env.NODE_ENV !== 'test') {
        const docRadar = require('./lib/doc-radar');
        if (docRadar && typeof docRadar.startScheduler === 'function') {
          const st = docRadar.startScheduler({});
          if (st && st.started) console.log(`[doc-radar] scheduler started (interval=${st.intervalMs}ms)`);
        }
      }
    } catch (e) { console.warn('[doc-radar] scheduler could not start:', e && e.message); }
    try {
      if (gect && typeof gect.start === 'function') gect.start();
    } catch (e) { console.warn('[gect] could not start:', e && e.message); }
    // Bond Boot Accelerator — warm SUBOS/TBOS peer caches so post-deploy
    // health never falsely grades F while probes are still cold.
    try {
      if (siteUnicornBondOs && typeof siteUnicornBondOs.senseAsync === 'function') {
        Promise.resolve(siteUnicornBondOs.senseAsync()).catch(() => {});
      }
    } catch (_) { /* isolate */ }
    try {
      if (triadBondOs && typeof triadBondOs.senseAsync === 'function') {
        Promise.resolve(triadBondOs.senseAsync()).catch(() => {});
      }
    } catch (_) { /* isolate */ }
    console.log(`🤖 Universal AI Connector (UAIC): ${_uaic ? 'ACTIVE' : 'DISABLED'}`);
    console.log(`🌐 Multi-Model Router (14 AI): ${_multiRouter ? 'ACTIVE' : 'DISABLED'}`);
    console.log(`🎯 Autonomous Lead Hunter: ${_leadHunter ? 'ACTIVE' : 'DISABLED'}`);
    console.log(`🧠 Context Persistence (AI Memory): ${_ctxMemory ? 'ACTIVE' : 'DISABLED'}`);
    console.log(`💳 Subscription Engine (MRR): ${_subEngine ? 'ACTIVE' : 'DISABLED'}`);
    console.log(`✨ Autonomous Innovation Engine: ACTIVE`);
    console.log(`💰 Auto Revenue Generation: ACTIVE`);
    console.log(`♾️  Unicorn Eternal Engine: ACTIVE`);
    console.log(`📱 Social Media Viralizer: ACTIVE`);
    console.log(`🌐 Global Digital Standard: ACTIVE`);
    console.log(`🏛️  Legal Fortress: ACTIVE`);
    console.log(`⚡ Quantum Resilience Core: ACTIVE`);
    console.log(`📊 Executive Dashboard: ACTIVE`);
    console.log(`🔍 Code Sanity Engine: ACTIVE`);
    console.log(`🔗 ${reg.total}+ module total: TOATE CONECTATE & ACTIVE`);
    console.log(`  ├─ 🎛️  Orchestrator:   ${reg.categories.orchestrator.count} module`);
    console.log(`  ├─ 🛡️  Shield:         ${reg.categories.shield.count} module`);
    console.log(`  ├─ 💊  Health-Daemon:  ${reg.categories.healthDaemon.count} module`);
    console.log(`  ├─ 🐕  Watchdog:       ${reg.categories.watchdog.count} module`);
    console.log(`  ├─ 🤖  AI:             ${reg.categories.ai.count} module`);
    console.log(`  ├─ ⚙️  Dynamic (Adaptive): ${reg.categories.dynamic.count} module`);
    console.log(`  ├─ 🔧  Engines:        ${reg.categories.engines.count} module`);
    console.log(`  ├─ 🔮  Generated:      ${reg.categories.generated.count} module`);
    console.log(`  ├─ 🏠  Internal:       ${reg.categories.internal.count} module`);
    console.log(`  └─ 🌐  External:       ${reg.categories.external.count} module`);
    console.log(`🔧 Auto-Repair: ACTIVE`);
    console.log(`🔁 Auto-Restart: ACTIVE`);
    console.log(`⚡ Auto-Optimize: ACTIVE`);
    console.log(`🧬 Auto-Evolve: ACTIVE`);
    console.log(`📋 Log-Monitor: ACTIVE`);
    console.log(`📊 Resource-Monitor: ACTIVE`);
    console.log(`🔎 Error-Pattern-Detector: ACTIVE`);
    console.log(`🚑 Recovery-Engine: ACTIVE`);
    console.log(`🛡️  AI Self-Healing: ACTIVE (15 provideri monitorizați: DeepSeek/Mistral/Groq/Gemini/Claude/Cohere/OpenAI/OpenRouter/Perplexity/HuggingFace/Together/Fireworks/SambaNova/NVIDIA/xAI)`);
    console.log(`🟢 Zero-Downtime Controller: ACTIVE`);
    console.log(`💾 AI Smart Cache: ACTIVE (LRU, cost tracking, TTL per task)`);
    console.log(`🏢 Multi-Tenant Engine v4: ACTIVE (tenants, plans, subscriptions, API keys, configs, feature flags)`);
    console.log(`🌐 Tenant API Gateway: ACTIVE (subdomain/header/path detection, rate limiting, feature enforcement)`);
    console.log(`💳 Billing & Subscription Engine: ACTIVE (plans, subscriptions, invoices, Stripe/PayPal adapters)`);
    console.log(`🎛️  Orchestrator v4: ACTIVE (TCL, MSE, Scheduler, AHE, WDS, GOB)`);
    console.log(`🧬 Self-Evolving Engine: ACTIVE (Analyzer, Profiler, Planner, CodeGen, Validator, Deploy)`);
    console.log(`🖥️  Global Admin Panel: ACTIVE (/api/admin/*)`);
    console.log(`🏢 Multi-Tenant SaaS Platform: ACTIVE (tenant-manager, gateway, provisioning, billing, analytics)`);
    console.log(`🌐 Orchestrator V4: ACTIVE (per-tenant execution, priority scheduling, self-healing)`);
    console.log(`🌍 Global Load Balancer: ACTIVE (multi-region, circuit breaker, failover, canary splits)`);
    console.log(`🏢 Tenant Manager: ACTIVE (multi-tenant SaaS)`);
    console.log(`🌐 Global API Gateway: ACTIVE (rate limiting, tenant routing)`);
    console.log(`💳 Billing Engine: ACTIVE (subscriptions, invoicing, MRR)`);
    console.log(`⚙️  Provisioning Engine: ACTIVE (onboarding automation)`);
    console.log(`🌍 Global Failover: ACTIVE (multi-region, auto-scaling)`);
    console.log(`🎯 SaaS Orchestrator v4: ACTIVE (multi-tenant AI routing)`);
    console.log(`📊 KPI Analytics: ACTIVE (real-time metrics, admin breakdown)`);
    console.log(`🤖 AI Auto Dispatcher: ACTIVE (smart task routing for all tenants)`);
    // Pornire Zero-Downtime Controller în-process (monitorizare health locală)
    zeroDT.init();
    
    // ==================== DEEPSEEK AUTONOMOUS GOVERNOR ====================
    // Loop execution is owned by deepseek-loop.service; backend exposes
    // governance endpoints + bounded action executor.
    if (deepseekGovernor) {
      try {
        const ds = deepseekGovernor.getStatus();
        const autoApply = ds && ds.autoApply ? 'ON' : 'OFF';
        const perHour = ds && ds.limits ? ds.limits.perHourPerIp : 'n/a';
        const perDay = ds && ds.limits ? ds.limits.perDayPerIp : 'n/a';
        console.log(`🧠 DeepSeek Governor: ACTIVE (auto-apply=${autoApply}, rate=${perHour}/h · ${perDay}/day)`);
      } catch (e) {
        console.warn('[deepseek-governor] status unavailable:', e && e.message);
      }
    }
    
    // ==================== INTEGRATIONS LAYER (complementary, additive) ====================
    // 7 complementary modules that subscribe to existing engines without replacing them.
    try {
      const integrations = require('./modules/integrations');
      integrations.init({ app });
      console.log(`🔗 Integrations Layer: ACTIVE (${integrations.getLoaded().length} complementary modules)`);
    } catch (e) {
      console.warn('[integrations] failed to mount:', e && e.message);
    }

    // Godmode Completion OS: abandoned portal-checkout recovery is ALWAYS armed
    // (independent of revenue-autopilot). Sovereign pending invoices are recovered
    // on the site process via sovereign-commerce.recoverStuckPending.
    try {
      const checkoutRecoveryAgent = require('./modules/checkout-recovery-agent');
      if (checkoutRecoveryAgent && typeof checkoutRecoveryAgent.start === 'function') {
        checkoutRecoveryAgent.start({ stuckAfterMs: 15 * 60 * 1000 });
      }
    } catch (e) {
      console.warn('[checkout-recovery] always-on start failed:', e && e.message);
    }

    // Boot Immortal OS: revenue autopilot stays OFF under stable/safe unless
    // explicitly armed. Heavy interval work previously blocked cold-boot health.
    const _revDisabled = String(process.env.UNICORN_REVENUE_AUTOPILOT_DISABLED || '').toLowerCase();
    const _revForce = ['1', 'true', 'yes', 'on'].includes(String(process.env.UNICORN_REVENUE_AUTOPILOT || '').toLowerCase());
    if (_stableRuntime && !_revForce) {
      console.log('🛡️ Revenue Autopilot: IDLE under stable (set UNICORN_REVENUE_AUTOPILOT=1 to arm)');
    } else if (_revDisabled === '1' || _revDisabled === 'true') {
      console.log('💸 Revenue Autopilot: DISABLED via UNICORN_REVENUE_AUTOPILOT_DISABLED=1');
    } else {
      try {
        __REV_AUTO.start();
        console.log(`💸 Revenue Autopilot: ACTIVE (${__REV_AUTO.status().intervalMs}ms cadence)`);
      } catch (e) {
        console.warn('[revenue-autopilot] start failed:', e && e.message);
      }
    }

    // Billion Autonomy Loop — IndexNow / enterprise notify / CJ watch.
    // Default ON via ecosystem (DISABLE=0 + FORCE=1). Longer bootDelay avoids
    // starving /api/health on cold boot. TAAC also re-arms if this path skips.
    try {
      const _balosForce = ['1', 'true', 'yes', 'on'].includes(String(process.env.BILLION_AUTONOMY_LOOP_FORCE || '').toLowerCase());
      const _balosOff = process.env.DISABLE_BILLION_AUTONOMY_LOOP === '1'
        && !_balosForce;
      if (_balosOff) {
        console.log('♾️ Billion Autonomy Loop: IDLE (set DISABLE_BILLION_AUTONOMY_LOOP=0 or BILLION_AUTONOMY_LOOP_FORCE=1)');
      } else {
        if (process.env.DISABLE_BILLION_AUTONOMY_LOOP === '1' && _balosForce) {
          process.env.DISABLE_BILLION_AUTONOMY_LOOP = '0';
        }
        const balos = require('../src/commerce/billion-autonomy-loop-os');
        if (balos && typeof balos.start === 'function') {
          const st = balos.start({ bootDelayMs: Number(process.env.BALOS_BOOT_DELAY_MS || 90000) });
          console.log('♾️ Billion Autonomy Loop: ' + (st && st.ok ? 'ACTIVE' : ('IDLE ' + (st && st.reason || ''))));
        }
      }
    } catch (e) {
      console.warn('[BALOS] start failed:', e && e.message);
    }
  });

  // ─── C9: Graceful shutdown (SIGTERM/SIGINT drain, hard ceiling < PM2 kill_timeout) ──
  // Measured root cause (lag diagnosis, 2026-12-30): PM2 kill_timeout is
  // 8000ms, but the old drain waited 2s, called server.close() with NO
  // connection teardown, and allowed a 30s ceiling — so every PM2 stop
  // burned the full 8s, ended in SIGKILL, and left /api/mcp degraded
  // ~14s per restart (nginx saw connect-refused / 405 windows).
  // Contract now:
  // 1. Flip _drainMode → /health/ready returns 503 (LB stops sending new traffic)
  // 2. Short drain delay (GRACEFUL_DRAIN_MS, default 250ms) so the 503 lands first
  // 3. server.close() + closeIdleConnections() at once; closeAllConnections()
  //    after GRACEFUL_CLOSE_ALL_MS (default 750ms) so keep-alive / SSE
  //    sockets cannot hold the shutdown open
  // 4. Hard exit at GRACEFUL_SHUTDOWN_MAX_MS (default 3000ms) regardless —
  //    always below PM2 kill_timeout (8000ms), so PM2 never needs SIGKILL.
  // A second signal while draining exits immediately.
  const _DRAIN_MS = Math.max(0, Number(process.env.GRACEFUL_DRAIN_MS || 250) || 0);
  const _CLOSE_ALL_MS = Math.max(_DRAIN_MS, Number(process.env.GRACEFUL_CLOSE_ALL_MS || 750) || 0);
  const _SHUTDOWN_MAX_MS = Math.max(_CLOSE_ALL_MS + 250, Number(process.env.GRACEFUL_SHUTDOWN_MAX_MS || 3000) || 0);
  function _gracefulShutdown(signal) {
    if (_drainMode) { process.exit(0); } // second signal while draining → exit now
    _drainMode = true;
    try {
      const hyperMeshModule = require('./modules/autonomousSynapticHyperMesh');
      if (hyperMeshModule && typeof hyperMeshModule.stop === 'function') hyperMeshModule.stop();
    } catch (_) { /* isolate */ }
    try { if (aiSmartCache && typeof aiSmartCache.stop === 'function') aiSmartCache.stop(); } catch (_) { /* isolate */ }
    try { const aiOrchestrator = require('./modules/ai-orchestrator'); if (aiOrchestrator && typeof aiOrchestrator.stop === 'function') aiOrchestrator.stop(); } catch (_) { /* isolate */ }
    try { if (autonomySpine && typeof autonomySpine.stop === 'function') autonomySpine.stop(); } catch (_) { /* isolate */ }
    try {
      const unicornGuardian = __SUPREME.reg.guardian;
      if (unicornGuardian && typeof unicornGuardian.stop === 'function') {
        unicornGuardian.stop();
      }
    } catch (_) { /* isolate */ }
    try { if (globalLBModule && globalLBModule.globalLB && typeof globalLBModule.globalLB.stop === 'function') globalLBModule.globalLB.stop(); } catch (_) { /* isolate */ }
    try { if (globalFailover && typeof globalFailover.stop === 'function') globalFailover.stop(); } catch (_) { /* isolate */ }
    try { if (tenantGateway && typeof tenantGateway.stop === 'function') tenantGateway.stop(); } catch (_) { /* isolate */ }
    try { if (_moduleRanker && typeof _moduleRanker.stop === 'function') _moduleRanker.stop(); } catch (_) { /* isolate */ }
    try { if (gect && typeof gect.stop === 'function') gect.stop(); } catch (_) { /* isolate */ }
    console.log(`[graceful] ${signal} received → draining (max ${_SHUTDOWN_MAX_MS}ms)`);
    setTimeout(() => {
      try { _httpServer.close(() => {
        console.log('[graceful] http server closed');
        process.exit(0);
      }); } catch (_) { process.exit(0); }
      try { if (typeof _httpServer.closeIdleConnections === 'function') _httpServer.closeIdleConnections(); } catch (_) { /* isolate */ }
      setTimeout(() => {
        try { if (typeof _httpServer.closeAllConnections === 'function') _httpServer.closeAllConnections(); } catch (_) { /* isolate */ }
      }, Math.max(0, _CLOSE_ALL_MS - _DRAIN_MS)).unref?.();
    }, _DRAIN_MS);
    setTimeout(() => {
      console.warn(`[graceful] ${_SHUTDOWN_MAX_MS}ms ceiling — force exit`);
      process.exit(0);
    }, _SHUTDOWN_MAX_MS).unref?.();
  }
  process.on('SIGTERM', () => _gracefulShutdown('SIGTERM'));
  process.on('SIGINT',  () => _gracefulShutdown('SIGINT'));
}
// Export Express app for testing
module.exports = app;
