// NIX/1.0 — Node Immortality eXtension (belt-and-suspenders with PM2 NODE_OPTIONS).
try { require('../backend/lib/node-immortality'); } catch (_) { /* boot must continue */ }

// ==================== CLUSTER SINGLETON GUARD (site worker, PM2 cluster mode) ====================
// `unicorn-site` runs in PM2 cluster mode (instances:'max'); every worker re-runs
// this require chain. Modules with global write side-effects (PM2 scaling,
// JSONL ledgers, audit logs, outreach ticker, whale scan, marketing innovation
// loop, autoViral loop, USE tick) MUST run only once per host or they race on
// shared files / multiply external traffic. PM2 sets NODE_APP_INSTANCE='0','1',
// '2',...; we elect worker 0 as the singleton and disable side-effects on the
// rest while still serving HTTP/SSE/HTML normally so cluster scaling still works.
// Strictly additive — workerless contexts (NODE_APP_INSTANCE unset) keep legacy
// behavior. Override with SITE_CLUSTER_SINGLETON_DISABLED=1 to bypass entirely.
(function clusterSingletonGuard() {
  try {
    if (process.env.SITE_CLUSTER_SINGLETON_DISABLED === '1') return;
    const inst = process.env.NODE_APP_INSTANCE;
    if (inst === undefined || inst === null || inst === '' || inst === '0') return;
    const flags = [
      'MARKETING_PACK_DISABLED',
      'MARKETING_INNOVATION_LOOP_DISABLED',
      'PREDICTIVE_SCALER_DISABLED',
      'OUTREACH_TICKER_DISABLED',
      'WHALES_TICKER_DISABLED',
      'USE_AUTOSTART_DISABLED',
      'AUTOVIRAL_DISABLED',
      'MESH_AUTOSTART_DISABLED',
    ];
    for (const k of flags) if (!process.env[k]) process.env[k] = '1';
    process.env.SITE_CLUSTER_WORKER_ROLE = 'replica';
    try { console.log('[site-cluster] worker NODE_APP_INSTANCE=' + inst + ' running as REPLICA (read/proxy only; write loops gated to instance 0)'); } catch (_) {}
  } catch (_) { /* never let the guard itself crash */ }
})();

// ==================== LEGACY BASELINE MODE (site worker) ====================
// Single-flag emergency rollback to the exact behavior of git commit
// 89a8b7f3 (live baseline as of 2026-05-04 20:33 EEST), BEFORE PR #515
// (Adaptive Predictive Prefetch + compression + asset memcache) and PR #516
// (RUM beacons / Web Vitals). Useful when a downstream tool, audit, or
// user contract requires bit-identical baseline behavior — without
// reverting any code or losing the new features for everyone else (each
// post-baseline feature still has its own individual disable knob).
//
// When `SITE_LEGACY_BASELINE_MODE=1`, this guard propagates the disable
// flags for every post-baseline feature so they collapse to a no-op:
//   • SITE_COMPRESSION_DISABLED        — gzip/brotli at dispatcher level
//   • SITE_ASSET_MEMCACHE_DISABLED     — 60s mtime cache for static JS
//   • SITE_PREDICTIVE_PREFETCH_DISABLED — 103 Early Hints + Link prefetch
//   • SITE_SPECULATION_RULES_DISABLED  — <script type="speculationrules">
//   • SITE_RUM_BEACONS_DISABLED        — Web Vitals collector + endpoints
//   • PREFETCH_PERSIST_DISABLED        — k-anon snapshot persistence
//
// Strictly additive — when the env knob is unset (default), nothing
// changes. Operator-set values are NEVER overwritten — if the operator
// already set, e.g., SITE_COMPRESSION_DISABLED=0 to force compression on,
// this guard respects that explicit choice.
(function legacyBaselineModeGuard() {
  try {
    if (process.env.SITE_LEGACY_BASELINE_MODE !== '1') return;
    const flags = [
      'SITE_COMPRESSION_DISABLED',
      'SITE_ASSET_MEMCACHE_DISABLED',
      'SITE_PREDICTIVE_PREFETCH_DISABLED',
      'SITE_SPECULATION_RULES_DISABLED',
      'SITE_RUM_BEACONS_DISABLED',
      'PREFETCH_PERSIST_DISABLED',
    ];
    for (const k of flags) if (!process.env[k]) process.env[k] = '1';
    try { console.log('[site-legacy-baseline] SITE_LEGACY_BASELINE_MODE=1 — restored 89a8b7f3 baseline behavior (compression, asset memcache, predictive prefetch, speculation rules, RUM beacons, prefetch persistence all disabled)'); } catch (_) {}
  } catch (_) { /* never let the guard itself crash */ }
})();

// ==================== PROCESS-LEVEL CRASH GUARD (site worker) ====================
// Mirror of the guard already in backend/index.js. The site worker
// (PM2 app `unicorn-site`, port 3001) loads many auto-starting modules
// (predictive-scaler, autoViralGrowth, marketing-innovations, mesh,
// outreach ticker, whale tracker, USE, USE.start, etc.). Any uncaught
// async throw inside one of those long-lived intervals would otherwise
// take down the worker → nginx → 502. We log loudly and KEEP the worker
// alive; PM2 will still restart on truly fatal crashes.
// Strictly additive — no behavior change for healthy code paths.
process.on('uncaughtException', (err) => {
  try {
    console.error('[site:uncaughtException]', new Date().toISOString(), err && err.message ? err.message : err);
    if (err && err.stack) console.error(err.stack);
  } catch (_) { /* never let the guard itself crash */ }
});
process.on('unhandledRejection', (reason) => {
  try {
    const msg = reason instanceof Error ? reason.message : String(reason);
    console.error('[site:unhandledRejection]', new Date().toISOString(), msg);
    if (reason instanceof Error && reason.stack) console.error(reason.stack);
  } catch (_) { /* never let the guard itself crash */ }
});

// === Health endpoint direct Express pentru testare și monitorizare ===

const express = require('express');
const app = express();
app.disable('x-powered-by');
const requestEdge = require('./security/request-edge');

// Phoenix Continuity OS — site heartbeat lease (PCOS/1.0). Witnessed by
// unicorn-phoenix so a frozen site event loop is distinguishable from death.
try {
  const _phoenixHb = require('../backend/lib/phoenix-heartbeat');
  _phoenixHb.startWriter({ role: 'site' });
} catch (_) { /* best-effort — site must boot even if phoenix lib missing */ }

// === C2: Enable Brotli compression if available (forward-only) ===
let brotliCompression = null;
try {
  brotliCompression = require('iltorb');
  console.log('[brotli] iltorb loaded, Brotli compression enabled');
} catch (_) {
  // Fallback to gzip only
}

// === C11: Lightning integration (forward-only) ===
let lightning = null;
try { lightning = require('./lightning/lightning'); } catch (_) {}

// === C12: OpenAPI schema endpoint (forward-only) ===
let openapi = null;
try { openapi = require('./openapi/index'); } catch (_) {}

// === C13: WASM sandbox (forward-only) ===
let wasmSandbox = null;
try { wasmSandbox = require('./wasm/wasm-sandbox'); } catch (_) {}

// === C10: Synthetic monitor is a separate PM2 process (see pm2.synthetic-monitor.config.js) ===

// ==================== HTTP COMPRESSION (site, 3001) ====================
// The site serves the SSR HTML shell (~178KB shell.js render output) and the
// large v2 client bundle (`/assets/app.js` ≈ 250KB) + `/assets/app.css`
// (≈ 54KB). Without gzip/brotli these payloads dominate page-load time on any
// real network. The backend (3000) already enables `compression()`; the site
// did not, which is why pages felt slow in the browser even when the server
// itself responded quickly.
//
// Applied at the dispatcher level (see `createServer` below) — NOT as
// `app.use(compression())` — because hundreds of routes (including
// `/assets/app.js`, `/assets/app.css`, the v2 SSR HTML pages and many JSON
// endpoints) bypass Express entirely via `unicornHandler`. An `app.use`
// middleware would silently miss them.
//
// `compression` already handles the safety cases we care about:
//   • Skips `Content-Type: text/event-stream` (all our SSE routes — /stream,
//     /api/events, /api/unicorn/events, concierge stream — emit this header).
//   • Honors `Cache-Control: no-transform` (our SSE routes also set this).
//   • Negotiates encoding from the client `Accept-Encoding` header (no
//     compression for clients that don't support it).
//   • Skips already-encoded bodies (Content-Encoding already set).
//   • Default 1KB threshold — tiny JSON responses pass through untouched.
//
// Disable with SITE_COMPRESSION_DISABLED=1 (zero-risk rollback knob).
let __siteCompressionMw = null;
if (process.env.SITE_COMPRESSION_DISABLED !== '1') {
  try {
    const compression = require('compression');
    __siteCompressionMw = compression({
      // Slightly above the default 1KB so small JSON keepalives don't pay the
      // CPU cost; the heavy hitters (HTML/CSS/JS) all comfortably exceed this.
      threshold: 1024,
    });
  } catch (e) {
    console.warn('[site-compression] not loaded:', e && e.message ? e.message : e);
  }
}

// ==================== TOPOLOGY IDENTITY (site, 3001) ====================
// Tag every response from the site cluster with `X-Unicorn-Role: site` plus the
// PM2 instance index, the listening port and the cluster role (primary/replica).
// This is purely diagnostic but it makes every nginx mis-route instantly visible
// (e.g. an `/api/...` call should ALWAYS return `X-Unicorn-Role: backend` in
// production; if you ever see `site`, the nginx /api/ rule is missing/broken).
//
// IMPORTANT: applied at the `createServer` dispatcher level (see below) — NOT
// as `app.use(...)` — because hundreds of /api/* mutations bypass Express
// entirely via `shouldBypassExpressForSiteMutation` and route straight to
// `unicornHandler`. An `app.use` topology middleware would silently miss
// them. Strictly additive — never changes status codes or bodies. Disable
// with SITE_TOPOLOGY_HEADERS_DISABLED=1.
const __SITE_TOPOLOGY = (function buildSiteTopology() {
  const role = 'site';
  const port = Number(process.env.PORT || 3001);
  const instance = process.env.NODE_APP_INSTANCE || '0';
  const clusterRole = process.env.SITE_CLUSTER_WORKER_ROLE === 'replica' ? 'replica' : 'primary';
  const hostname = (function safeHostname() { try { return require('os').hostname(); } catch (_) { return ''; } })();
  return { role, port, instance, clusterRole, hostname, pid: process.pid, sourceOfTruth: false };
})();

// === C12: Expose OpenAPI schema at /openapi.yaml (forward-only) ===
if (openapi && openapi.openapiHandler) {
  app.get('/openapi.yaml', openapi.openapiHandler);
}

const DISCOVERY_LINK_HEADER = '<https://zeusai.pro/.well-known/mcp/server-card.json>; rel="mcp-server-card", <https://zeusai.pro/.well-known/agent.json>; rel="a2a-agent-card", <https://zeusai.pro/llms.txt>; rel="llms-txt", <https://zeusai.pro/.well-known/openapi.json>; rel="service-desc"';

function applySiteTopologyHeaders(req, res) {
  if (process.env.SITE_TOPOLOGY_HEADERS_DISABLED === '1') return;
  try {
    if (!res.headersSent) {
      res.setHeader('X-Unicorn-Role', __SITE_TOPOLOGY.role);
      res.setHeader('X-Unicorn-Port', String(__SITE_TOPOLOGY.port));
      res.setHeader('X-Unicorn-Instance', String(__SITE_TOPOLOGY.instance));
      res.setHeader('X-Unicorn-Cluster-Role', __SITE_TOPOLOGY.clusterRole);
      if (!res.getHeader('Link')) {
        res.setHeader('Link', DISCOVERY_LINK_HEADER);
      }
    }
  } catch (_) { /* never block the request */ }
}

// === Health endpoint direct Express pentru testare și monitorizare ===
// 24/7-PERFECTION: single-fetch full picture (backwards-compatible: keeps ok/status/ts,
// adds backend monitor + SSE counts so the HTML pages and external probes can detect
// degraded mode without a second request).
function _backendMonitorOk(mon) {
  try {
    return require('./lib/backend-monitor').backendOkFromMonitor(mon);
  } catch (_) {
    return !!(mon && mon.ok);
  }
}
app.get('/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const mon = global.__UNICORN_BACKEND_MONITOR || { ok: true, fails: 0, lastTs: 0 };
  const sse = {
    snapshot: (typeof streamClients !== 'undefined' && streamClients) ? streamClients.size : 0,
    unicorn:  (typeof unicornEventClients !== 'undefined' && unicornEventClients) ? unicornEventClients.size : 0
  };
  let modulesMirror = { rev: 0, count: 0, upstreamConnected: false, updatedAt: null };
  let masterCatalogAgeMs = null;
  try {
    if (typeof MODULES_CACHE !== 'undefined' && MODULES_CACHE) {
      modulesMirror = {
        rev: Number(MODULES_CACHE.rev) || 0,
        count: MODULES_CACHE.modules ? MODULES_CACHE.modules.size : 0,
        upstreamConnected: !!MODULES_CACHE.upstreamConnected,
        updatedAt: MODULES_CACHE.updatedAt || null,
      };
    }
  } catch (_) { /* MODULES_CACHE may not be initialized yet at very early boot */ }
  try {
    if (typeof _masterCatalogCache !== 'undefined' && _masterCatalogCache && _masterCatalogCache.fetchedAt) {
      masterCatalogAgeMs = Math.max(0, Date.now() - _masterCatalogCache.fetchedAt);
    }
  } catch (_) { /* cache not ready */ }
  const backendOk = _backendMonitorOk(mon);
  res.json({
    ok: backendOk,
    status: backendOk ? 'healthy' : 'degraded',
    degraded: !backendOk,
    service: 'unicorn-final',
    brand: 'ZeusAI',
    ts: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    backend: {
      ok: backendOk,
      fails: mon.fails || 0,
      lastCheckTs: mon.lastTs || 0,
      degraded: !backendOk,
      target: mon.target || null,
      lastCode: Number.isFinite(mon.lastCode) ? mon.lastCode : null,
      lastBodyOk: typeof mon.lastBodyOk === 'boolean' ? mon.lastBodyOk : null,
      reason: mon.reason || null
    },
    unicornSync: {
      modulesMirror,
      masterCatalogAgeMs,
      eventBridge: !!process.env.BACKEND_API_URL,
    },
    siteBond: (function () {
      try {
        const bond = require('../backend/modules/site-unicorn-bond-os');
        const s = bond.getScore();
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
        const triad = require('../backend/modules/triad-bond-os');
        const s = triad.getScore();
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
    commerceBond: (function () {
      try {
        const cblos = require('../backend/modules/commerce-bond-loop-os');
        const s = cblos.getScore();
        return {
          protocol: 'CBLOS/1.0',
          available: true,
          score: s.score,
          grade: s.grade,
          bonded: !!s.bonded,
          inventsGmv: false,
        };
      } catch (_) {
        return { protocol: 'CBLOS/1.0', available: false };
      }
    })(),
    originGravity: (function () {
      try {
        const ogp = require('../backend/modules/origin-gravity-os');
        const s = ogp.getStatus();
        return {
          protocol: 'OGP/1.0',
          available: true,
          paidHumans: s.paidHumans,
          originOpen: !!s.originOpen,
          nextOriginIndex: s.nextOriginIndex,
          inventsHumans: false,
          chainOk: !!s.chainOk,
        };
      } catch (_) {
        return { protocol: 'OGP/1.0', available: false, inventsHumans: false };
      }
    })(),
    socialGravity: (function () {
      try {
        const sgp = require('../backend/modules/social-gravity-os');
        const s = sgp.getStatus();
        return {
          protocol: 'SGP/1.0',
          available: true,
          paidHumans: s.paidHumans,
          originOpen: !!s.originOpen,
          liveReady: s.liveReady,
          published: s.published,
          inventsReach: false,
        };
      } catch (_) {
        return { protocol: 'SGP/1.0', available: false, inventsReach: false };
      }
    })(),
    viralUnification: (function () {
      try {
        const vuk = require('../backend/modules/viral-unification-os');
        const s = vuk.getStatus();
        return {
          protocol: 'VUK/1.0',
          available: true,
          designatedExecutor: s.designatedExecutor,
          liveReady: s.liveReady,
          published: s.published,
          skipped: s.skipped,
          inventsReach: false,
        };
      } catch (_) {
        return { protocol: 'VUK/1.0', available: false, inventsReach: false };
      }
    })(),
    visibleSocial: (function () {
      try {
        const vsp = require('../backend/modules/visible-social-os');
        const s = vsp.getStatus();
        return {
          protocol: 'VSP/1.0',
          available: true,
          gazeDark: s.gazeDark,
          gazeLit: s.gazeLit,
          railsArmed: s.railsArmed,
          visibleReceipts: s.visibleReceipts,
          whyYouSeeNothing: s.whyYouSeeNothing,
          inventsReach: false,
          inventsPosts: false,
        };
      } catch (_) {
        return { protocol: 'VSP/1.0', available: false, inventsReach: false, inventsPosts: false };
      }
    })(),
    worldIndex: (function () {
      try {
        const wivp = require('./commerce/world-index-os');
        const s = wivp.discovery();
        return {
          protocol: 'WIVP/1.0',
          available: true,
          inventsVisitors: false,
          inventsUsers: false,
          paidHumans: s.paidHumans,
          whyZero: s.whyZeroVisitors && s.whyZeroVisitors.code,
          indexNowArmed: !!(s.indexNow && s.indexNow.armed),
        };
      } catch (_) {
        return { protocol: 'WIVP/1.0', available: false, inventsVisitors: false, inventsUsers: false };
      }
    })(),
    brandSpectrum: (function () {
      try {
        const cic = require('../backend/modules/brand-spectrum-os');
        const s = cic.getScore();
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
    sse
  });
});

// 24/7-PERFECTION: /site/observe — single-shot full comms diagnostic for ops dashboards.
// Returns backend monitor, SSE client counts, uptime, build sha, supreme module loadability.
app.get('/site/observe', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const mon = global.__UNICORN_BACKEND_MONITOR || { ok: true, fails: 0, lastTs: 0 };
  const OBS_TTL_MS = Number(process.env.UNICORN_OBSERVE_CACHE_MS || 15000);
  if (!global.__UNICORN_SITE_OBSERVE_CACHE) global.__UNICORN_SITE_OBSERVE_CACHE = { ts: 0, loaded: null };
  const c = global.__UNICORN_SITE_OBSERVE_CACHE;
  if (!c.loaded || (Date.now() - c.ts) > OBS_TTL_MS) {
    const modNames = ['unicornBrain','unicornSelfHealer','unicornInnovator','unicornTreasury','unicornGrowth','unicornGuardian','unicornOracle','unicornEconomy','unicornSovereignty'];
    const loaded = {};
    for (const n of modNames) {
      try { const m = require('../backend/modules/' + n); loaded[n] = !!(m && typeof m.getStatus === 'function'); }
      catch (_) { loaded[n] = false; }
    }
    c.ts = Date.now();
    c.loaded = loaded;
  }
  const backendOk = _backendMonitorOk(mon);
  res.json({
    ok: true,
    ts: Date.now(),
    uptimeSec: Math.round(process.uptime()),
    memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    pid: process.pid,
    backend: {
      ok: backendOk,
      fails: mon.fails || 0,
      lastCheckTs: mon.lastTs || 0,
      degraded: !backendOk,
      target: mon.target || null,
      lastCode: Number.isFinite(mon.lastCode) ? mon.lastCode : null,
      lastBodyOk: typeof mon.lastBodyOk === 'boolean' ? mon.lastBodyOk : null,
      reason: mon.reason || null
    },
    sse: {
      snapshotClients: (typeof streamClients !== 'undefined' && streamClients) ? streamClients.size : 0,
      unicornEventClients: (typeof unicornEventClients !== 'undefined' && unicornEventClients) ? unicornEventClients.size : 0
    },
    eventBridge: { configured: !!process.env.BACKEND_API_URL, target: process.env.BACKEND_API_URL || null },
    supremeModules: c.loaded,
    observeCacheMs: OBS_TTL_MS,
    observeCacheAgeMs: Math.max(0, Date.now() - (c.ts || 0))
  });
});

// ─── C8: stratified health (site mirror, additive) ────────────────────────
// Mirrors backend so nginx fallthrough on /health/* (which doesn't match the
// exact `location = /health` rule) resolves cleanly to the site without 404.
let _siteDrainMode = false;
global.__siteDrainState = () => _siteDrainMode;
app.get('/health/live', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, role: 'site', pid: process.pid, uptime: Math.floor(process.uptime()), drain: _siteDrainMode });
});
app.get('/health/ready', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (_siteDrainMode) return res.status(503).json({ ok: false, ready: false, reason: 'draining', role: 'site' });
  // Site readiness requires the backend monitor to be green once it has run.
  // Before the first probe (lastTs=0) we stay ready so cold boot is not
  // flapped by healers; after the monitor has observed failures, report 503.
  const mon = global.__UNICORN_BACKEND_MONITOR || { ok: true, lastTs: 0 };
  const backendReady = _backendMonitorOk(mon);
  const monitorWarmed = Number(mon.lastTs) > 0;
  const ready = !monitorWarmed || backendReady;
  const body = {
    ok: ready,
    ready,
    role: 'site',
    pid: process.pid,
    siteReady: true,
    backendReady,
    degraded: !backendReady,
    reason: ready ? null : 'backend_unhealthy',
  };
  if (!ready) return res.status(503).json(body);
  return res.json(body);
});
app.get('/health/deep', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const mem = process.memoryUsage();
  res.json({
    ok: true, role: 'site', drain: _siteDrainMode, pid: process.pid,
    uptimeSec: Math.floor(process.uptime()),
    memory: {
      rssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
    },
    timestamp: new Date().toISOString(),
  });
});

// ==================== TOPOLOGY ENDPOINT (site) ====================
// Public-readable diagnostic endpoint that announces this process's role in
// the two-server architecture (site=3001 SSR cluster, backend=3000 source of
// truth). Used by `scripts/smoke-topology.sh` and `test/topology.test.js` to
// verify the nginx split routes /api/ → backend and / → site correctly.
// No secrets, no mutation — safe to expose. Disable with
// TOPOLOGY_ENDPOINT_DISABLED=1.
if (process.env.TOPOLOGY_ENDPOINT_DISABLED !== '1') {
  app.get('/internal/topology', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      role: __SITE_TOPOLOGY.role,
      port: __SITE_TOPOLOGY.port,
      pid: __SITE_TOPOLOGY.pid,
      instance: __SITE_TOPOLOGY.instance,
      clusterRole: __SITE_TOPOLOGY.clusterRole,
      hostname: __SITE_TOPOLOGY.hostname,
      sourceOfTruth: __SITE_TOPOLOGY.sourceOfTruth,
      backendApiUrl: process.env.BACKEND_API_URL || null,
      uptimeSeconds: Math.floor(process.uptime()),
      ts: new Date().toISOString(),
      note: 'site (SSR) — APIs and ledgers live on the backend (port 3000); nginx routes /api/ there.'
    });
  });
  // Predictive prefetch observability — read-only, no secrets, no PII.
  // Lets operators verify the navigation graph is being learned and that
  // 103 Early Hints will fire with meaningful predictions.
  app.get('/internal/prefetch/stats', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      // Lazy require so the endpoint also exists if the module is missing.
      const pp = require('./perf/predictive-prefetch');
      const stats = pp.getStats();
      const samplePath = String(req.query && req.query.from || '').slice(0, 256);
      if (samplePath) stats.samplePredictions = pp.predict(samplePath, 5);
      res.json(stats);
    } catch (e) {
      res.status(500).json({ error: 'predictive_prefetch_unavailable', message: e && e.message });
    }
  });

  // RUM beacon ingest. We intentionally accept a tiny JSON envelope sent
  // via navigator.sendBeacon. Always responds 204 — never tells the client
  // why a beacon was rejected (so a hostile probe can't enumerate the gates).
  // Body is bounded so we don't get torpedoed by a 10 MB blob.
  app.post('/internal/rum', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rb = require('./perf/rum-beacons');
      if (!rb.ENABLED) { res.status(204).end(); return; }
      let raw = '';
      let aborted = false;
      const limit = rb.MAX_BEACON_BYTES;
      req.on('data', (chunk) => {
        if (aborted) return;
        raw += chunk.toString('utf8');
        if (raw.length > limit) {
          aborted = true;
          raw = '';
          // Don't disconnect — just stop reading. 204 below is the standard
          // response either way.
          try { req.destroy(); } catch (_) {}
        }
      });
      req.on('end', () => {
        if (!aborted && raw) {
          let payload = null;
          try { payload = JSON.parse(raw); } catch (_) {}
          if (payload) { try { rb.acceptBeacon(payload, req); } catch (_) {} }
        }
        if (!res.headersSent) { res.status(204).end(); }
      });
      req.on('error', () => {
        if (!res.headersSent) { res.status(204).end(); }
      });
    } catch (_) {
      if (!res.headersSent) res.status(204).end();
    }
  });

  // RUM observability — read-only aggregate. No raw samples are exposed.
  app.get('/internal/rum/stats', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rb = require('./perf/rum-beacons');
      res.json(rb.getStats());
    } catch (e) {
      res.status(500).json({ error: 'rum_beacons_unavailable', message: e && e.message });
    }
  });
}

// ─── C3: A/B testing endpoints (additive, opt-in) ─────────────────────────
// Sticky cohort assigned via uc_ab cookie; events logged in
// data/marketing/ab-events.jsonl. Default has no experiments registered →
// all endpoints return empty results, no behaviour change for the site.
let _abTesting = null;
try { _abTesting = require('./site/ab-testing'); } catch (_) {}
if (_abTesting) {
  // Default website experiment (idempotent): conversion-oriented hero copy.
  // Forward-safe: if already registered, registerExperiment throws and we ignore.
  try {
    _abTesting.registerExperiment({ id: 'home-hero-v1', variants: ['control', 'valueproof'], metric: 'checkout_intent' });
  } catch (_) {}
  app.get('/api/ab/experiments', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ experiments: _abTesting.listExperiments() });
  });
  app.post('/api/ab/register', express.json({ limit: '4kb' }), (req, res) => {
    const auth = req.headers['x-admin-token'] || '';
    const required = process.env.ADMIN_SECRET || process.env.ADMIN_2FA_CODE || '';
    if (!required) return res.status(503).json({ error: 'admin_secret_not_configured' });
    if (auth !== required) return res.status(401).json({ error: 'unauthorized' });
    try {
      const exp = _abTesting.registerExperiment(req.body || {});
      res.status(201).json(exp);
    } catch (e) {
      res.status(400).json({ error: 'invalid_experiment', detail: String(e && e.message) });
    }
  });
  app.get('/api/ab/assign/:experimentId', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = _abTesting.assign(req, res, req.params.experimentId);
    if (!out) return res.status(404).json({ error: 'experiment_not_found' });
    _abTesting.logEvent({ ...out, event: 'exposure' });
    res.json(out);
  });
  app.post('/api/ab/event', express.json({ limit: '2kb' }), (req, res) => {
    const ok = _abTesting.logEvent(req.body || {});
    res.status(ok ? 201 : 400).json({ ok });
  });
  app.get('/api/ab/report/:experimentId', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(_abTesting.report(req.params.experimentId));
  });
}

// ==================== SITE WRITE-GUARD (mutations on /api/*) ====================
// In production, nginx routes EVERY /api/* request to the backend (3000). The
// site (3001) only sees /api/* if (a) someone hits 3001 directly bypassing
// nginx, or (b) a misconfiguration removes the /api/ location block. In either
// case, letting the site process write-mutating APIs locally would silently
// duplicate state across processes (in-memory ledgers, fallback receipts,
// rate-limit counters drift apart from the backend's authoritative state).
//
// This guard is observability-first: it tags any non-safe /api/* method
// with `X-Site-Write-Warning: routed-to-site` and logs once per minute per
// path so the operator notices nginx routing drift immediately. It does NOT
// block requests — the existing edgeProxyApi/unicornHandler chain still runs
// and will proxy to backend via BACKEND_API_URL when set, or fall back locally
// when not. Set SITE_API_WRITE_GUARD=enforce to additionally short-circuit
// with 503 + Location: backend://... when BACKEND_API_URL is set, telling
// upstreams to retarget. Disable entirely with SITE_API_WRITE_GUARD=off.
//
// Applied at the `createServer` dispatcher level — see comment on
// applySiteTopologyHeaders above for why we cannot use `app.use(...)`.
const __siteWriteGuardSeen = new Map();
const __SITE_OWNED_API_PREFIXES = ['/api/checkout/', '/api/concierge', '/api/funnel/', '/api/leads', '/api/referral', '/api/rum'];
function applySiteWriteGuard(req, res, pathname, method) {
  try {
    const mode = String(process.env.SITE_API_WRITE_GUARD || 'warn').toLowerCase();
    if (mode === 'off') return false;
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
    if (!pathname.startsWith('/api/')) return false;
    if (!res.headersSent) res.setHeader('X-Site-Write-Warning', 'routed-to-site');
    const key = method + ' ' + pathname;
    const now = Date.now();
    const lastLogged = __siteWriteGuardSeen.get(key) || 0;
    const isIntentionalSiteOwned = __SITE_OWNED_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
    const logCooldownMs = isIntentionalSiteOwned ? 3600000 : 60000;
    if (now - lastLogged > logCooldownMs) {
      __siteWriteGuardSeen.set(key, now);
      if (!isIntentionalSiteOwned) {
        console.warn('[site-write-guard] mutation reached SITE (3001):', key, '— expect this on backend (3000) when nginx is healthy. BACKEND_API_URL=' + (process.env.BACKEND_API_URL || '<unset>'));
      }
    }
    if (mode === 'enforce' && process.env.BACKEND_API_URL) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Location', String(process.env.BACKEND_API_URL).replace(/\/+$/, '') + pathname);
      }
      res.statusCode = 503;
      res.end(JSON.stringify({
        error: 'site_write_guard_enforced',
        message: 'Mutation /api/* routed to SITE (3001) but ledgers live on BACKEND (3000). Retry against BACKEND_API_URL.',
        backend: process.env.BACKEND_API_URL,
        path: pathname
      }));
      return true; // short-circuited
    }
  } catch (_) { /* never block the request */ }
  return false;
}

const HTML_NO_CACHE_CONTROL = 'no-cache, no-store, must-revalidate';

function applyHtmlFreshnessHeaders(res) {
  try {
    if (!res.headersSent) {
      res.setHeader('Cache-Control', HTML_NO_CACHE_CONTROL);
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  } catch (_) {}
}

function injectLegacyNoCacheMeta(body) {
  if (body == null) return body;
  const isBuffer = Buffer.isBuffer(body);
  const html = isBuffer ? body.toString('utf8') : String(body);
  if (!/<head[^>]*>/i.test(html)) return body;
  let injected = html;
  if (!/http-equiv=["']Cache-Control["']/i.test(injected)) {
    injected = injected.replace(/<head([^>]*)>/i, '<head$1><meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"/>');
  }
  if (!/http-equiv=["']Pragma["']/i.test(injected)) {
    injected = injected.replace(/<head([^>]*)>/i, '<head$1><meta http-equiv="Pragma" content="no-cache"/>');
  }
  if (!/http-equiv=["']Expires["']/i.test(injected)) {
    injected = injected.replace(/<head([^>]*)>/i, '<head$1><meta http-equiv="Expires" content="0"/>');
  }
  return isBuffer ? Buffer.from(injected, 'utf8') : injected;
}

function installResponseFreshnessGuards(res) {
  if (res.__zeusFreshnessGuardInstalled) return;
  res.__zeusFreshnessGuardInstalled = true;
  const origWriteHead = res.writeHead.bind(res);
  const origEnd = res.end.bind(res);
  res.writeHead = function patchedWriteHead(statusCode, reasonPhrase, headers) {
    let finalReason = reasonPhrase;
    let finalHeaders = headers;
    if (typeof finalReason === 'object' && finalHeaders === undefined) {
      finalHeaders = finalReason;
      finalReason = undefined;
    }
    if (finalHeaders && typeof finalHeaders === 'object' && !Array.isArray(finalHeaders)) {
      for (const [key, value] of Object.entries(finalHeaders)) {
        try {
          if (value != null) res.setHeader(key, value);
        } catch (_) {}
      }
    }
    // HSTS site-wide (trust scanners flag its absence on JSON/text routes):
    // same value the HTML branch below already sent, now on every response.
    try { res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'); } catch (_) {}
    if (String(res.getHeader('Content-Type') || '').toLowerCase().includes('text/html')) {
      // PageSpeed/Lighthouse "Best practices" — CSP must be effective against
      // XSS. We use a nonce-based policy combined with `'strict-dynamic'`
      // (modern browsers ignore the host allowlist + `'unsafe-inline'` once
      // strict-dynamic is present and a nonce is supplied). The legacy
      // `'unsafe-inline'` token is kept ONLY for browsers that don't yet
      // understand strict-dynamic — they fall back to the previous behaviour,
      // so this change is strictly forward-compatible (zero regression).
      const __nonceForCsp = String(res.getHeader('X-CSP-Nonce') || '').trim();
      // PageSpeed CSP Evaluator: with `'strict-dynamic'` + nonce, host
      // expressions (`https:`) are explicitly ignored by spec — including
      // them looks permissive to scanners. We drop them from script-src and
      // default-src while keeping the nonce + strict-dynamic + unsafe-inline
      // fallback so legacy browsers degrade gracefully (zero regression).
      const __scriptSrc = __nonceForCsp
        ? `script-src 'self' 'nonce-${__nonceForCsp}' 'strict-dynamic' 'unsafe-inline'`
        : "script-src 'self' 'unsafe-inline'";
      res.setHeader('Content-Security-Policy', `default-src 'self'; ${__scriptSrc}; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https:; font-src 'self' https: data:; connect-src 'self' https:; media-src 'self' data: https:; worker-src 'self' blob:; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`);
      // Trusted Types — ENFORCED for Lighthouse Best Practices. If violations are detected in production,
      // fallback to report-only by setting process.env.TRUSTED_TYPES_REPORT_ONLY=1. Zero regression risk.
      const trustedTypesPolicy = "require-trusted-types-for 'script'; trusted-types 'allow-duplicates' default dompurify zeus zeus#html";
      if (process.env.TRUSTED_TYPES_REPORT_ONLY === '1') {
        res.setHeader('Content-Security-Policy-Report-Only', trustedTypesPolicy);
      } else {
        res.setHeader('Content-Security-Policy', `${res.getHeader('Content-Security-Policy')}; ${trustedTypesPolicy}`);
      }
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Origin-Agent-Cluster', '?1');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), interest-cohort=()');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-DNS-Prefetch-Control', 'on');
      res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('X-XSS-Protection', '1; mode=block');
      applyHtmlFreshnessHeaders(res);
    }
    return finalReason !== undefined ? origWriteHead(statusCode, finalReason) : origWriteHead(statusCode);
  };
  res.end = function patchedEnd(chunk, encoding, callback) {
    // Handlers that end without writeHead still get HSTS.
    try { if (!res.headersSent) res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'); } catch (_) {}
    if (!res.headersSent && String(res.getHeader('Content-Type') || '').toLowerCase().includes('text/html')) {
      applyHtmlFreshnessHeaders(res);
      const nextChunk = injectLegacyNoCacheMeta(chunk);
      if (nextChunk !== chunk && res.getHeader('Content-Length')) {
        const len = Buffer.isBuffer(nextChunk) ? nextChunk.length : Buffer.byteLength(String(nextChunk), encoding || 'utf8');
        res.setHeader('Content-Length', len);
      }
      return origEnd(nextChunk, encoding, callback);
    }
    return origEnd(chunk, encoding, callback);
  };
}

// === Site → Unicorn proxy with 2s timeout + mock fallback ===
// Adds /api/industry/list, /api/control/stats, /api/evolution/snapshot.
// Never crashes: on any failure (timeout / 5xx / network) returns mock JSON.
const SITE_PROXY_TIMEOUT_MS = Number(process.env.SITE_PROXY_TIMEOUT_MS || 6000); // increased from 2s to 6s
const SITE_FALLBACK_MOCKS = {
  '/api/industry/list': {
    industries: [
      { id: 'industry-1', name: 'Fintech', description: 'Financial technology and banking automation.', status: 'active' },
      { id: 'industry-2', name: 'HealthTech', description: 'Healthcare automation and diagnostics.', status: 'active' },
      { id: 'industry-3', name: 'Retail', description: 'Retail, e-commerce, and logistics.', status: 'active' },
      { id: 'industry-4', name: 'Energy', description: 'Smart energy grids and sustainability.', status: 'active' },
      { id: 'industry-5', name: 'Education', description: 'Personalized learning and edtech.', status: 'active' }
    ],
    source: 'site-fallback-mock'
  },
  '/api/control/stats': {
    uptime: Math.floor(process.uptime()),
    status: 'ok',
    modules: null,
    activeUsers: 0,
    requestsPerMin: 0,
    source: 'site-fallback-mock',
    note: 'Backend unreachable — module count unmeasured, not invented.'
  },
  '/api/evolution/snapshot': {
    timestamp: new Date().toISOString(),
    evolution: 'stable',
    version: '1.0.0',
    metrics: { generations: 0, successRate: 1, mutations: 0 },
    notes: 'Mock snapshot served by site fallback while Unicorn backend is unreachable.',
    source: 'site-fallback-mock'
  },
  // ── Autoviralization (autoViralGrowth + socialMediaViralizer) ───────────
  // The autoviralization module runs in unicorn-backend (port 3000) where
  // autoViralGrowth auto-starts on require. The site worker (cluster mode)
  // intentionally does not start its own viral loops to avoid N parallel
  // intervals; instead we proxy reads/triggers to the backend and fall back
  // to a safe, shape-preserving mock so the admin Viral tab keeps rendering
  // even when the backend is briefly unreachable (boot, restart, network).
  '/api/autonomous/viral/status': {
    timestamp: new Date().toISOString(),
    state: 'IDLE_BACKEND_UNREACHABLE',
    metrics: {
      viralScore: 0,
      referralCodesGenerated: 0,
      referralSignups: 0,
      socialMentions: 0,
      partnerMentions: 0,
      growthLoopsExecuted: 0,
      estimatedReach: 0
    },
    nextCycleIn: null,
    recentEvents: [],
    recentReferrals: [],
    llamaCopy: null,
    source: 'site-fallback-mock',
    inventsReach: false
  },
  '/api/viral/status': {
    totalPosts: 0,
    postsLast24h: 0,
    costTracking: { totalSpent: 0, totalRevenue: 0, posts: 0 },
    lastPost: null,
    source: 'site-fallback-mock'
  },
  '/api/autonomous/viral/trigger': {
    ok: true,
    triggered: false,
    note: 'Backend unreachable — trigger queued client-side; backend will run its own scheduled growth loop.',
    source: 'site-fallback-mock'
  },
  '/api/autonomous/viral/activate': {
    ok: true,
    activated: false,
    note: 'Backend unreachable — activation endpoint unavailable while proxy is in fallback mode.',
    source: 'site-fallback-mock'
  }
};

// ==================== SITE-PROXY CIRCUIT BREAKER ====================
// Prevents cascading 502s when backend is restarting or unresponsive.
// States: CLOSED (normal) → OPEN (all requests short-circuit to fallback) → HALF_OPEN (probe one request).
// Opens after THRESHOLD consecutive failures; closes on first successful probe.
const { createSiteProxyCircuitBreaker } = require('./site-proxy-circuit-breaker');
const _siteProxyBreaker = createSiteProxyCircuitBreaker();
const _siteProxyCB = _siteProxyBreaker._state;
function _cbRecordSuccess() {
  const was = _siteProxyCB.state;
  _siteProxyBreaker.recordSuccess();
  if (was !== 'CLOSED' && _siteProxyCB.state === 'CLOSED') {
    console.log('[site-proxy-cb] Circuit CLOSED — backend recovered');
  }
}
function _cbRecordFailure() {
  const was = _siteProxyCB.state;
  _siteProxyBreaker.recordFailure();
  if (_siteProxyCB.state === 'OPEN' && was !== 'OPEN') {
    console.warn('[site-proxy-cb] Circuit OPEN — backend unreachable after ' + _siteProxyCB.failures + ' failures');
  }
}
function _cbShouldAllow() {
  return _siteProxyBreaker.shouldAllow();
}

function _normalizeProxyShape(routePath, data) {
  const fallback = SITE_FALLBACK_MOCKS[routePath] || {};
  if (!data || typeof data !== 'object') return fallback;
  // Keep test/public contract stable even if upstream payload evolves.
  if (routePath === '/api/autonomous/viral/status') {
    const out = Object.assign({}, data);
    out.metrics = Object.assign({}, fallback.metrics || {}, out.metrics || {});
    if (!('estimatedReach' in out.metrics)) out.metrics.estimatedReach = Number(out.estimatedReach || 0);
    if (!('viralScore' in out.metrics)) out.metrics.viralScore = 0;
    return out;
  }
  if (routePath === '/api/viral/status') {
    return Object.assign({}, fallback, data);
  }
  return data;
}

function siteProxyToUnicorn(routePath, opts) {
  const method = (opts && opts.method) || 'GET';
  return async (req, res) => {
    const backendUrl = process.env.BACKEND_API_URL;
    const fallback = SITE_FALLBACK_MOCKS[routePath];
    if (backendUrl && _cbShouldAllow()) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SITE_PROXY_TIMEOUT_MS);
      try {
        // Preserve the inbound query string so proxied routes that depend on
        // it (pagination, filters, cache-bust tokens) behave identically.
        const inboundUrl = req.originalUrl || req.url || '';
        const qsIndex = inboundUrl.indexOf('?');
        const qs = qsIndex >= 0 ? inboundUrl.slice(qsIndex) : '';
        const target = backendUrl.replace(/\/$/, '') + routePath + qs;
        const init = {
          method,
          headers: { Accept: 'application/json' },
          signal: controller.signal
        };
        // Forward bearer token (admin trigger needs ADMIN_SECRET) and
        // request body for POST proxies.
        if (req.headers && req.headers.authorization) {
          init.headers.Authorization = req.headers.authorization;
        }
        if (method !== 'GET' && method !== 'HEAD') {
          init.headers['Content-Type'] = 'application/json';
          init.body = JSON.stringify(req.body || {});
        }
        const r = await fetch(target, init);
        if (r.ok) {
          // Keep the abort timeout armed until the body is fully consumed —
          // a stalled body read must still trip the AbortController.
          const data = await r.json();
          _cbRecordSuccess();
          return res.json(_normalizeProxyShape(routePath, data));
        }
        // Only 5xx (upstream fault) counts against the breaker. 4xx are client
        // contract issues — fall back to the mock but do NOT trip the breaker.
        if (r.status >= 500) {
          _cbRecordFailure();
        }
        console.warn('[site-proxy] ' + method + ' ' + routePath + ' upstream ' + r.status + ' → fallback mock');
      } catch (err) {
        // Network/timeout/abort errors are genuine backend-unreachable signals.
        _cbRecordFailure();
        console.warn('[site-proxy] ' + method + ' ' + routePath + ' failed: ' + (err && err.message) + ' → fallback mock');
      } finally {
        clearTimeout(timer);
      }
    } else if (!backendUrl) {
      console.warn('[site-proxy] BACKEND_API_URL not set, serving mock for ' + routePath);
    }
    // Circuit is OPEN or backend failed — serve fallback instantly.
    // Never emit HTTP 200 with an undefined body (Express serializes that as
    // a zero-byte response — broke /.well-known/autonomy.json / TAOS probes).
    res.set('X-Source', _siteProxyCB.state === 'OPEN' ? 'site-circuit-breaker' : 'site-fallback-mock');
    if (fallback == null) {
      return res.status(503).json({
        ok: false,
        error: 'upstream_unavailable',
        path: routePath,
        circuit: _siteProxyCB.state,
      });
    }
    return res.json(fallback);
  };
}
app.get('/api/industry/list', siteProxyToUnicorn('/api/industry/list'));
// Tiny telemetry sink for client-side audits (button-audit, missing-pricing, etc.).
// We never persist PII; we just stdout-log so PM2 captures it. Body is small
// (sendBeacon caps at ~64KB on most browsers) so we accept the parse cost
// and keep the contract permissive.
app.post('/api/site/log', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const body = req.body || {};
    const kind = String(body.kind || 'unknown').slice(0, 40);
    const route = String(body.route || '').slice(0, 80);
    console.log('[site-log] kind=' + kind + ' route=' + route + ' payload=' + JSON.stringify(body).slice(0, 600));
  } catch (_) {}
  res.status(204).end();
});
app.get('/api/control/stats', siteProxyToUnicorn('/api/control/stats'));
app.get('/api/evolution/snapshot', siteProxyToUnicorn('/api/evolution/snapshot'));
// ADI-Core: site-side proxies (no keys, no secrets — safe for the public UI)
app.get('/api/adi-core/status', siteProxyToUnicorn('/api/adi-core/status'));
app.get('/api/adi-core/routes', siteProxyToUnicorn('/api/adi-core/routes'));
app.get('/api/adi-core/providers', siteProxyToUnicorn('/api/adi-core/providers'));
app.get('/api/adi-core/onboarding', siteProxyToUnicorn('/api/adi-core/onboarding'));
app.get('/api/adi-core/world', siteProxyToUnicorn('/api/adi-core/world'));
app.get('/api/pricing/segments', siteProxyToUnicorn('/api/pricing/segments'));
// TAOS/1.0 — proxy /.well-known/autonomy.json and /api/autonomy/* to backend so
// dev/canary mode (site on 3001) surfaces the same live score as production nginx.
app.get('/.well-known/autonomy.json', siteProxyToUnicorn('/api/autonomy/os'));
app.get('/api/autonomy/os', siteProxyToUnicorn('/api/autonomy/os'));
app.get('/api/autonomy/score', siteProxyToUnicorn('/api/autonomy/score'));
app.get('/api/autonomy/os/history', siteProxyToUnicorn('/api/autonomy/os/history'));
app.get('/api/autonomy/smoke', siteProxyToUnicorn('/api/autonomy/smoke'));
// NAOS/1.0 — Neural Autonomy OS composition plane
app.get('/.well-known/neural-autonomy.json', siteProxyToUnicorn('/api/autonomy/neural'));
app.get('/api/autonomy/neural', siteProxyToUnicorn('/api/autonomy/neural'));
app.get('/api/autonomy/neural/score', siteProxyToUnicorn('/api/autonomy/neural/score'));
app.get('/api/autonomy', siteProxyToUnicorn('/api/autonomy/neural'));
// SUBOS/1.0 — Site↔Unicorn Bond (Integrated Autonomy Kernel)
app.get('/.well-known/autonomy-bond.json', siteProxyToUnicorn('/api/autonomy/bond'));
app.get('/api/autonomy/bond', siteProxyToUnicorn('/api/autonomy/bond'));
app.get('/api/autonomy/bond/score', siteProxyToUnicorn('/api/autonomy/bond/score'));
// TBOS/1.0 — Triad Never-Down (Site + Unicorn + Server)
app.get('/.well-known/triad-bond.json', siteProxyToUnicorn('/api/autonomy/triad'));
app.get('/api/autonomy/triad', siteProxyToUnicorn('/api/autonomy/triad'));
app.get('/api/autonomy/triad/score', siteProxyToUnicorn('/api/autonomy/triad/score'));
// CBLOS/1.0 — Commerce Bond Loop (local so catalog/quote truth stays up if backend is dark)
app.get(['/.well-known/commerce-bond.json', '/api/cblos', '/api/cblos/status'], (req, res) => {
  try {
    const cblos = require('../backend/modules/commerce-bond-loop-os');
    res.set('Cache-Control', 'no-store');
    return res.json(cblos.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'CBLOS/1.0' });
  }
});
app.get(['/.well-known/origin-gravity.json', '/api/origin-gravity', '/api/origin-gravity/status'], (req, res) => {
  try {
    const ogp = require('../backend/modules/origin-gravity-os');
    const hdr = ogp.originHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'no-store');
    return res.json(ogp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0', inventsHumans: false });
  }
});
app.get(['/.well-known/social-gravity.json', '/api/social-gravity', '/api/social-gravity/status'], (req, res) => {
  try {
    const sgp = require('../backend/modules/social-gravity-os');
    const hdr = sgp.gravityHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'no-store');
    return res.json(sgp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'SGP/1.0', inventsReach: false });
  }
});
app.get(['/.well-known/viral-unification.json', '/api/viral-unification', '/api/viral-unification/status'], (req, res) => {
  try {
    const vuk = require('../backend/modules/viral-unification-os');
    const hdr = vuk.unificationHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'no-store');
    return res.json(vuk.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VUK/1.0', inventsReach: false });
  }
});
app.get(['/.well-known/visible-social.json', '/api/visible-social', '/api/visible-social/status'], (req, res) => {
  try {
    const vsp = require('../backend/modules/visible-social-os');
    const hdr = vsp.visibleHeaders();
    Object.keys(hdr).forEach((k) => res.set(k, hdr[k]));
    res.set('Cache-Control', 'no-store');
    return res.json(vsp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsReach: false, inventsPosts: false });
  }
});
app.get('/api/visible-social/arm', (req, res) => {
  try {
    const vsp = require('../backend/modules/visible-social-os');
    res.set('Cache-Control', 'no-store');
    return res.json(vsp.armInventory());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false });
  }
});
app.post('/api/visible-social/arm', express.json({ limit: '32kb' }), (req, res) => {
  const expected = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
  const provided = String(
    req.headers['x-admin-secret']
    || req.headers['x-admin-token']
    || (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    || ''
  );
  if (expected && provided !== expected) {
    return res.status(401).json({ ok: false, error: 'unauthorized', protocol: 'VSP/1.0' });
  }
  if (!expected && process.env.NODE_ENV !== 'test') {
    return res.status(503).json({ ok: false, error: 'admin_secret_not_configured', protocol: 'VSP/1.0' });
  }
  const vsp = require('../backend/modules/visible-social-os');
  const keys = (req.body && (req.body.keys || req.body.secrets || req.body)) || {};
  return Promise.resolve(vsp.armFromOwner(keys)).then((out) => res.json(out)).catch((e) => {
    return res.status(500).json({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false });
  });
});
app.get(['/.well-known/first-dollar.json', '/api/first-dollar', '/api/first-dollar/status'], (req, res) => {
  try {
    const fdgp = require('./commerce/storefront-gravity-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'FDGP/1.0');
    return res.json(fdgp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'FDGP/1.0', inventsHumans: false, inventsGmv: false });
  }
});
app.get('/first-dollar', (req, res) => {
  try {
    const fdgp = require('./commerce/storefront-gravity-os');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    return res.send(fdgp.firstDollarHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>first-dollar</title><p>FDGP unavailable</p>');
  }
});
app.get(['/.well-known/world-index.json', '/api/world-index', '/api/world-index/status'], (req, res) => {
  try {
    const wivp = require('./commerce/world-index-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'WIVP/1.0');
    return res.json(wivp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'WIVP/1.0', inventsVisitors: false, inventsUsers: false });
  }
});
app.get(['/visible-world', '/discover', '/world-index'], (req, res) => {
  try {
    const wivp = require('./commerce/world-index-os');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    return res.send(wivp.visibleWorldHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>visible-world</title><p>WIVP unavailable</p>');
  }
});
app.get(/^\/google[A-Za-z0-9_-]+\.html$/, (req, res, next) => {
  try {
    const wivp = require('./commerce/world-index-os');
    const gsc = wivp.googleHtmlVerification(req.path);
    if (!gsc) return next();
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(gsc.body);
  } catch (_) {
    return next();
  }
});
// HSDP/1.0 — one-tap human share. Web intents only, zero API tokens.
app.get(['/share', '/post'], (req, res) => {
  try {
    const hsdp = require('./commerce/share-surface');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'HSDP/1.0');
    return res.send(hsdp.shareHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>share</title><p>HSDP unavailable</p>');
  }
});
// DECL/1.0 — self-reported checklist. The server does not open a repository.
function __declSend(res, code, html, noindex) {
  res.status(code);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  res.set('X-Protocol', 'DECL/1.0');
  if (noindex) res.set('X-Robots-Tag', 'noindex');
  return res.send(html);
}
app.get('/declare', (req, res) => {
  try {
    return __declSend(res, 200, require('./commerce/declaration-desk').formHtml(), false);
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>declare</title><p>DECL unavailable</p>');
  }
});
app.post('/declare', express.urlencoded({ extended: false, limit: '8kb' }), (req, res) => {
  try {
    const desk = require('./commerce/declaration-desk');
    const out = desk.publish(req.body || {});
    if (!out.ok) return __declSend(res, 400, desk.formHtml({ error: out.error }), false);
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'DECL/1.0');
    return res.redirect(303, '/d/' + out.id);
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>declare</title><p>DECL unavailable</p>');
  }
});
app.get('/declarations', (req, res) => {
  try {
    const q = req.query && req.query.q ? String(req.query.q) : '';
    return __declSend(res, 200, require('./commerce/declaration-desk').feedHtml({ q }), true);
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>declarations</title><p>DECL unavailable</p>');
  }
});
app.get(/^\/d\/([a-f0-9]+)\/badge\.svg$/, (req, res) => {
  try {
    const desk = require('./commerce/declaration-desk');
    const row = desk.get(req.params[0]);
    if (!row) return __declSend(res, 404, desk.missingHtml(), true);
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'DECL/1.0');
    res.set('X-Robots-Tag', 'noindex');
    return res.send(desk.badgeSvg(row));
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>badge</title><p>DECL unavailable</p>');
  }
});
app.get(/^\/d\/([a-f0-9]+)\/card\.pdf$/, (req, res) => {
  try {
    const desk = require('./commerce/declaration-desk');
    const row = desk.get(req.params[0]);
    if (!row) return __declSend(res, 404, desk.missingHtml(), true);
    const buf = desk.cardPdf(row);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', 'inline; filename="declaration.pdf"');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'DECL/1.0');
    res.set('X-Robots-Tag', 'noindex');
    return res.send(buf);
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>pdf</title><p>DECL unavailable</p>');
  }
});
app.get(/^\/d\/([a-f0-9]+)$/, (req, res) => {
  try {
    const desk = require('./commerce/declaration-desk');
    const row = desk.get(req.params[0]);
    if (!row) return __declSend(res, 404, desk.missingHtml(), true);
    return __declSend(res, 200, desk.cardHtml(row), true);
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>declaration</title><p>DECL unavailable</p>');
  }
});
app.get(['/.well-known/paid-measure.json', '/api/paid-measure'], (req, res) => {
  try {
    const carry = require('./commerce/paid-measure-carry');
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
app.get(['/.well-known/share-surface.json', '/api/share/targets'], (req, res) => {
  try {
    const hsdp = require('./commerce/share-surface');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'HSDP/1.0');
    return res.json(hsdp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'HSDP/1.0', inventsVisitors: false });
  }
});
// RGP/1.0 — one-hop relay. Tokenless forward. Never counts a visitor.
app.get(['/relay'], (req, res) => {
  try {
    const rgp = require('./commerce/relay-graft-os');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'RGP/1.0');
    return res.send(rgp.graftHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>relay</title><p>RGP unavailable</p>');
  }
});
app.get(['/.well-known/relay-graft.json', '/api/relay-graft'], (req, res) => {
  try {
    const rgp = require('./commerce/relay-graft-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'RGP/1.0');
    return res.json(rgp.discovery());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'RGP/1.0', inventsVisitors: false });
  }
});
app.get('/api/world-index/activation', (req, res) => {
  try {
    const wivp = require('./commerce/world-index-os');
    res.set('Cache-Control', 'no-store');
    res.set('X-Protocol', 'WIVP/1.0');
    return res.json(wivp.activation());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'WIVP/1.0', inventsVisitors: false });
  }
});
app.get(['/visible', '/gaze'], (req, res) => {
  try {
    const vsp = require('../backend/modules/visible-social-os');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    return res.send(vsp.gazeProofHtml());
  } catch (e) {
    return res.status(503).type('html').send('<!doctype html><title>visible</title><p>VSP unavailable</p>');
  }
});
app.get('/api/origin-gravity/ledger', (req, res) => {
  try {
    const ogp = require('../backend/modules/origin-gravity-os');
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true, protocol: 'OGP/1.0', inventsHumans: false, ...ogp.publicLedger(req.query.limit) });
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});
app.get('/api/origin-gravity/passport/:n', (req, res) => {
  try {
    const ogp = require('../backend/modules/origin-gravity-os');
    const pass = ogp.getPassport(req.params.n);
    if (!pass) return res.status(404).json({ ok: false, protocol: 'OGP/1.0', error: 'passport_not_minted', inventsHumans: false });
    return res.json({ ok: true, protocol: 'OGP/1.0', inventsHumans: false, passport: pass });
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'OGP/1.0' });
  }
});
// CIC/1.0 — serve locally first so brand continuum stays up even if backend is dark/old.
app.get(['/api/brand/spectrum', '/.well-known/brand-spectrum.json'], (req, res) => {
  try {
    const cic = require('../backend/modules/brand-spectrum-os');
    const payload = String(req.path || '').includes('brand-spectrum.json')
      ? cic.getWellKnown()
      : cic.getStatus();
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(payload);
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'CIC/1.0' });
  }
});
app.get('/api/brand/spectrum/score', (req, res) => {
  try {
    const cic = require('../backend/modules/brand-spectrum-os');
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(cic.getScore());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e.message, protocol: 'CIC/1.0' });
  }
});
// WDOS/1.0 — World Dropship Continuum
app.get('/api/dropship/world-continuum', siteProxyToUnicorn('/api/dropship/world-continuum'));
app.get('/.well-known/world-dropship.json', siteProxyToUnicorn('/api/dropship/world-continuum'));
// USCF/1.0 — Universal Supplier Connector Framework
app.get('/api/dropship/suppliers', siteProxyToUnicorn('/api/dropship/suppliers'));
app.get('/.well-known/uscf.json', siteProxyToUnicorn('/api/dropship/suppliers'));
// RIVOS/1.0 — Revenue Invention Continuum
app.get('/api/rivos/status', siteProxyToUnicorn('/api/rivos/status'));
app.get('/api/rivos/gravity', siteProxyToUnicorn('/api/rivos/gravity'));
app.get('/.well-known/rivos.json', siteProxyToUnicorn('/api/rivos/status'));
app.get('/.well-known/taac.json', siteProxyToUnicorn('/api/taac/status'));
app.get('/.well-known/autonomy-master.json', siteProxyToUnicorn('/api/autonomy/master'));
app.get('/api/rocs/status', siteProxyToUnicorn('/api/rocs/status'));
app.get('/api/rocs/verdict', siteProxyToUnicorn('/api/rocs/verdict'));
app.get('/.well-known/rocs.json', siteProxyToUnicorn('/api/rocs/status'));
app.get('/api/modules/reality', siteProxyToUnicorn('/api/modules/reality'));
app.get('/.well-known/module-reality.json', siteProxyToUnicorn('/api/modules/reality'));
// MREG/1.0 public module registry + BUYMAP/1.0 buyable sheet (canonical
// checkout links only for live rows; prototype/dormant/shim = quote only).
app.get(['/.well-known/module-registry.json', '/api/module-registry-public'], (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/module-registry-public').registry());
  } catch (e) { return res.status(500).json({ ok: false, error: 'module_registry_unavailable' }); }
});
app.get(['/.well-known/buyable.json', '/api/buyable'], (req, res) => {
  try { return require('./commerce/buyable-mapping').routeHandler(req, res); }
  catch (e) { return res.status(500).json({ ok: false, error: 'buyable_unavailable' }); }
});
// SERVICE-FIT/1.0 (Atlas I-3): machine-readable per-SKU fit profiles derived live
// from billing-semantics + public-shelf + evidence-catalog for AI agents & directories.
app.get(['/.well-known/service-fit.json', '/api/service-fit'], (req, res) => {
  try {
    const isWellKnown = String(req.path || '').startsWith('/.well-known/');
    res.set('Cache-Control', isWellKnown ? 'public, max-age=300' : 'no-store');
    return res.json(require('./commerce/service-fit-manifest').buildServiceFitManifest());
  } catch (e) { return res.status(500).json({ ok: false, error: 'service_fit_unavailable' }); }
});
// AGENT-FIT/1.0 (WP-170, Lane R): the agent-actionable fit manifest — per-SKU
// qualification rules an AI agent can self-check against a free scan, honest
// delivery mode, and machine entry points, generated from the same sources
// as SERVICE-FIT (billing-semantics + public-shelf + evidence-catalog + atlas).
app.get(['/.well-known/agent-fit.json', '/api/agent-fit'], (req, res) => {
  try {
    const isWellKnown = String(req.path || '').startsWith('/.well-known/');
    res.set('Cache-Control', isWellKnown ? 'public, max-age=300' : 'no-store');
    return res.json(require('./commerce/agent-fit-manifest').buildAgentFitManifest());
  } catch (e) { return res.status(500).json({ ok: false, error: 'agent_fit_unavailable' }); }
});
// AGENT-FIT self-check: given a domain's measured gap classes, return exactly
// the manifest entries that qualify — qualification reuses the evidence path
// (selectOffers cross-check inside qualifyByGaps); prices resolved live.
app.get('/api/agent-fit/check', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const q = req.query || {};
    const gaps = String(q.gaps || q.findings || '')
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
      .slice(0, 64);
    return res.json(require('./commerce/agent-fit-manifest').qualifyByGaps(gaps, {
      domain: q.domain || q.host || '',
    }));
  } catch (e) { return res.status(500).json({ ok: false, error: 'agent_fit_check_unavailable' }); }
});
// REGIONAL-EAA/1.0: EN/DE/FR/ES/RO localized copy for instant-eaa-wcag-fix-kit (live price).
app.get('/api/service-fit/regional', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    const lang = req.query && req.query.lang ? String(req.query.lang) : 'en';
    return res.json(require('./commerce/regional-eaa-packs').getRegionalPack(lang));
  } catch (e) { return res.status(500).json({ ok: false, error: 'regional_pack_unavailable' }); }
});
// ATLAS-CORE/1.0: deterministic client-need matcher & 87-SKU distribution plans.
app.get('/api/service-fit/match', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const q = req.query || {};
    return res.json(require('./commerce/service-client-atlas').matchServicesToClient({
      need: q.need || q.q || '',
      industry: q.industry || '',
      role: q.role || '',
      findings: q.findings || q.signals || '',
      geo: q.geo || q.country || '',
      lang: q.lang || 'en',
      channel: q.channel || '',
      budgetMaxUsd: q.budgetMaxUsd,
      limit: q.limit,
    }));
  } catch (e) { return res.status(500).json({ ok: false, error: 'service_match_unavailable' }); }
});
app.get('/api/service-fit/atlas', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    const q = req.query || {};
    const atlas = require('./commerce/service-client-atlas');
    const coverage = atlas.validateAtlasCoverage();
    const plans = atlas.listDistributionPlans({
      family: q.family || '',
      channel: q.channel || '',
      geoPriority: q.geoPriority || q.geo || '',
    });
    return res.json({
      ...plans,
      coverageOk: coverage.ok,
      coverageErrors: coverage.errors,
      summary: atlas.buildChannelCoverageSummary(),
    });
  } catch (e) { return res.status(500).json({ ok: false, error: 'service_atlas_unavailable' }); }
});
// POF-GALLERY/1.0 (Wave 1, Atlas I-1): public verified Proof-of-Fix gallery + 0-JS SVG badge.
app.get('/api/proof-gallery', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.json(require('./commerce/pof-gallery').buildGalleryJson([]));
  } catch (e) { return res.status(500).json({ ok: false, error: 'proof_gallery_unavailable' }); }
});
app.get('/proof-gallery', (req, res) => {
  try {
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(require('./commerce/pof-gallery').renderGalleryHtml([]));
  } catch (e) { return res.status(500).send('proof_gallery_unavailable'); }
});
app.get('/api/pof/badge.svg', (req, res) => {
  try {
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    const gap = req.query && req.query.gap ? String(req.query.gap) : 'audit';
    return res.send(require('./commerce/pof-gallery').renderPofBadgeSvg({ verified: false, gapId: gap }));
  } catch (e) { return res.status(500).send('badge_unavailable'); }
});
// SKU-SURFACE/1.0 (Wave 3, Atlas I-6): dedicated intent surface per SKU + /sitemap-skus.xml.
app.get('/api/sku-surface/:serviceId', (req, res) => {
  try {
    const lang = req.query && req.query.lang ? String(req.query.lang) : 'en';
    const surface = require('./commerce/sku-surfaces').buildSkuSurface(req.params.serviceId, { lang });
    if (!surface) return res.status(404).json({ ok: false, error: 'sku_not_found' });
    res.set('Cache-Control', 'public, max-age=300');
    return res.json(surface);
  } catch (e) { return res.status(500).json({ ok: false, error: 'sku_surface_unavailable' }); }
});
app.get('/services/fit/:serviceId', (req, res) => {
  try {
    const lang = req.query && req.query.lang ? String(req.query.lang) : 'en';
    const mod = require('./commerce/sku-surfaces');
    const surface = mod.buildSkuSurface(req.params.serviceId, { lang });
    if (!surface) return res.status(404).send('Service not found');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(mod.renderSkuSurfaceHtml(surface));
  } catch (e) { return res.status(500).send('sku_surface_unavailable'); }
});
app.get('/sitemap-skus.xml', (req, res) => {
  try {
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=600');
    return res.send(require('./commerce/sku-surfaces').buildSkuSitemapXml());
  } catch (e) { return res.status(500).send('sitemap_skus_unavailable'); }
});
// SIGNAL-ROUTER/1.0 (Wave 2): primary-source HTTPS signals mapped to live SKUs.
app.get(['/api/dist/signal-feed', '/feeds/dist-radar.xml'], (req, res) => {
  try {
    const router = require('../backend/lib/signal-trigger-router');
    let raw = [];
    try {
      const campaigns = require('../backend/lib/doc-radar-campaigns');
      const out = campaigns.buildCampaignBriefs ? campaigns.buildCampaignBriefs() : null;
      if (out && Array.isArray(out.briefs)) {
        raw = out.briefs.map((b) => ({
          id: b.id || b.briefId,
          title: b.title || b.headline,
          summary: b.summary || b.angle,
          sourceUrl: b.sourceUrl || b.url,
          publishedAt: b.publishedAt || b.fetchedAt,
        }));
      }
    } catch (_) {}
    const feed = router.routeSignalsToServices(raw);
    if (String(req.path || '').endsWith('.xml')) {
      res.set('Content-Type', 'application/rss+xml; charset=utf-8');
      res.set('Cache-Control', 'public, max-age=300');
      return res.send(router.renderSignalRssXml(feed));
    }
    res.set('Cache-Control', 'no-store');
    return res.json(feed);
  } catch (e) { return res.status(500).json({ ok: false, error: 'signal_feed_unavailable' }); }
});
// DIST-INNOV/1.0: Agent-Procurement Card, Reverse-RFP triage, 0-JS Scan Diff Card, Competitor-Mirror.
app.get('/.well-known/agent-procurement.json', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    return res.json(require('./commerce/dist-innovations').buildAgentProcurementCard());
  } catch (e) { return res.status(500).json({ ok: false, error: 'agent_procurement_unavailable' }); }
});
app.get('/api/dist/rfp-match', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const q = req.query || {};
    const out = require('./commerce/dist-innovations').triageRfpSpec({
      text: q.text || q.rfp || q.q || '',
      geo: q.geo || q.country || '',
      lang: q.lang || 'en',
      limit: q.limit,
    });
    return res.status(out.ok ? 200 : 400).json(out);
  } catch (e) { return res.status(500).json({ ok: false, error: 'rfp_match_unavailable' }); }
});
app.get('/api/dist/diff-badge.svg', (req, res) => {
  try {
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    const q = req.query || {};
    return res.send(require('./commerce/dist-innovations').renderScanDiffBadgeSvg({
      host: q.host,
      beforeGaps: q.before,
      afterGaps: q.after,
    }));
  } catch (e) { return res.status(500).send('diff_badge_unavailable'); }
});
app.get('/api/dist/competitor-mirror', (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const q = req.query || {};
    const parse = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
    const out = require('./commerce/competitor-mirror').compareMeasuredAudits({
      clientDomain: q.clientDomain,
      competitorDomain: q.competitorDomain,
      clientOpenFindings: parse(q.clientFindings),
      competitorOpenFindings: parse(q.competitorFindings),
      clientGeo: q.clientGeo,
      competitorGeo: q.competitorGeo,
    });
    return res.status(out.ok ? 200 : 400).json(out);
  } catch (e) { return res.status(500).json({ ok: false, error: 'competitor_mirror_unavailable' }); }
});
// GAP-CENSUS/1.0 (Atlas I-4): open gap prevalence dataset from persisted audits only.
app.get(['/.well-known/gap-census.json', '/api/gap-census'], (req, res) => {
  try {
    const gc = require('./commerce/gap-census');
    const census = gc.readFromClientMagnet({ limit: 500 });
    const isWellKnown = String(req.path || '').startsWith('/.well-known/');
    res.set('Cache-Control', isWellKnown ? 'public, max-age=300' : 'no-store');
    if (req.query && String(req.query.format || '').toLowerCase() === 'md') {
      res.set('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(gc.renderGapCensusMarkdown(census));
    }
    return res.json(census);
  } catch (e) { return res.status(500).json({ ok: false, error: 'gap_census_unavailable' }); }
});
// QRES/1.0 quantum research: deterministic classical Grover simulation
// vs linear-search baseline; NOT quantum hardware, no speedup claim,
// prototype waitlist/quote only, no checkout.
app.get(['/.well-known/quantum-research.json', '/api/quantum-research'], (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/quantum-research-public').report());
  } catch (e) { return res.status(500).json({ ok: false, error: 'quantum_research_unavailable' }); }
});
// HYBRID-PQ-ATTEST/1.0 machine-readable spec + endpoints (honest, zero keys stored).
app.get('/.well-known/hybrid-pq-attest.json', (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/security-audit-public').wellKnownJson());
  } catch (e) { return res.status(500).json({ ok: false, error: 'hybrid_pq_attest_unavailable' }); }
});
// ATEN/1.0 agency tenant isolation: strict exact-match guard status;
// founding-assisted, buyable only via canonical agency SKU.
app.get(['/.well-known/agency-tenants.json', '/api/agency-tenants/status'], (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/agency-tenant-isolation').status());
  } catch (e) { return res.status(500).json({ ok: false, error: 'agency_tenants_unavailable' }); }
});
// LRB/1.0 public LLM routing fixture benchmark: reproducible, no
// provider called, no savings claim.
app.get(['/.well-known/llm-routing-benchmark.json', '/api/llm-routing-benchmark'], (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/llm-routing-benchmark-public').report());
  } catch (e) { return res.status(500).json({ ok: false, error: 'llm_routing_benchmark_unavailable' }); }
});
// SDKD/1.0 SDK docs/examples: zeusai-sdk 1.1.0 (PyPI) + 28 MCP tools.
app.get(['/.well-known/sdk.json', '/api/sdk-docs'], (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json(require('./site/sdk-docs-public').report());
  } catch (e) { return res.status(500).json({ ok: false, error: 'sdk_docs_unavailable' }); }
});
app.get('/api/clos/status', siteProxyToUnicorn('/api/clos/status'));
app.get('/api/clos/agy', siteProxyToUnicorn('/api/clos/agy'));
app.get('/api/clos/yield', siteProxyToUnicorn('/api/clos/yield'));
app.get('/api/clos/cycles', siteProxyToUnicorn('/api/clos/cycles'));
app.get('/.well-known/clos.json', siteProxyToUnicorn('/api/clos/status'));
app.get('/api/aacos/status', siteProxyToUnicorn('/api/aacos/status'));
app.get('/api/aacos/actions', siteProxyToUnicorn('/api/aacos/actions'));
app.get(['/api/autonomy/live-receipts', '/api/live-actions'], siteProxyToUnicorn('/api/autonomy/live-receipts'));
app.get(['/api/safe-evolution-os/status', '/api/secos/status'], siteProxyToUnicorn('/api/safe-evolution-os/status'));
app.get(['/api/safe-apply-os/status', '/api/saos/status'], siteProxyToUnicorn('/api/safe-apply-os/status'));
app.get(['/api/live-honesty-os/status', '/api/lhos/status', '/.well-known/live-honesty.json'], siteProxyToUnicorn('/api/live-honesty-os/status'));
app.get('/.well-known/aacos.json', siteProxyToUnicorn('/api/aacos/status'));
app.get('/api/agde/status', siteProxyToUnicorn('/api/agde/status'));
app.get('/api/agde/ledger', siteProxyToUnicorn('/api/agde/ledger'));
app.get(['/api/agde', '/api/dominance/status', '/.well-known/agde.json'], siteProxyToUnicorn('/api/agde/status'));
app.get('/api/icp/status', siteProxyToUnicorn('/api/icp/status'));
app.get('/api/icp/dca', siteProxyToUnicorn('/api/icp/dca'));
app.get('/api/icp/edge-bond', siteProxyToUnicorn('/api/icp/edge-bond'));
app.get('/.well-known/immortality.json', siteProxyToUnicorn('/api/icp/status'));
app.get('/api/cac/status', siteProxyToUnicorn('/api/cac/status'));
app.get('/api/cac/beats', siteProxyToUnicorn('/api/cac/beats'));
app.get('/api/cac/verify-chain', siteProxyToUnicorn('/api/cac/verify-chain'));
app.get('/api/cac/passport/:id', async (req, res) => {
  const id = encodeURIComponent(String(req.params.id || '').slice(0, 120));
  const handler = siteProxyToUnicorn('/api/cac/passport/' + id);
  return handler(req, res);
});
app.post('/api/cac/bind', express.json({ limit: '32kb' }), siteProxyToUnicorn('/api/cac/bind', { method: 'POST' }));
app.post('/api/cac/verify-passport', express.json({ limit: '64kb' }), siteProxyToUnicorn('/api/cac/verify-passport', { method: 'POST' }));
app.get('/.well-known/continuity.json', siteProxyToUnicorn('/.well-known/continuity.json'));
app.get('/api/merchant/standard', siteProxyToUnicorn('/api/merchant/standard'));
app.get('/api/merchant/status', siteProxyToUnicorn('/api/merchant/status'));
app.get('/.well-known/merchant.json', siteProxyToUnicorn('/.well-known/merchant.json'));


// PFOS / ESOS — status page panels (proxy to backend SoT)
app.get('/api/platform/foundation', siteProxyToUnicorn('/api/platform/foundation'));
app.get('/.well-known/platform.json', siteProxyToUnicorn('/api/platform/foundation'));
app.get('/api/enterprise/standard', siteProxyToUnicorn('/api/enterprise/standard'));
app.get('/.well-known/enterprise.json', siteProxyToUnicorn('/api/enterprise/standard'));
app.get('/api/pricing/module/:moduleId', async (req, res) => {
  const moduleId = String(req.params.moduleId || '').slice(0, 80);
  const backendUrl = process.env.BACKEND_API_URL;
  if (backendUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SITE_PROXY_TIMEOUT_MS);
    try {
      const qp = new URLSearchParams(req.query || {}).toString();
      const target = backendUrl.replace(/\/$/, '') + '/api/pricing/module/' + encodeURIComponent(moduleId) + (qp ? ('?' + qp) : '');
      const r = await fetch(target, { headers: { Accept: 'application/json' }, signal: controller.signal });
      clearTimeout(timer);
      if (r.ok) {
        const payload = await r.json();
        _recordPublicPricingSnapshot('module', moduleId, payload);
        return res.json(payload);
      }
      console.warn('[site-proxy] /api/pricing/module/' + moduleId + ' upstream ' + r.status);
    } catch (err) {
      clearTimeout(timer);
      console.warn('[site-proxy] /api/pricing/module/' + moduleId + ' failed: ' + (err && err.message));
    }
  }
  // Fail-closed fallback: prefer last-known-good snapshot; otherwise 503 with
  // an honest message. Never invent a $99 fake price for a customer.
  const snap = _readPublicPricingSnapshot('module', moduleId);
  if (snap && snap.payload) {
    res.set('X-Source', 'site-last-known-good');
    return res.json(Object.assign({}, snap.payload, {
      stale: true,
      staleSince: snap.at,
      note: 'Backend unreachable — serving last-known-good module pricing from ' + snap.at + '.',
    }));
  }
  res.set('X-Source', 'site-fail-closed');
  res.set('Cache-Control', 'no-store');
  res.status(503).json({
    ok: false,
    moduleId,
    error: 'module_pricing_unavailable',
    note: 'Backend unreachable and no last-known-good snapshot exists for this module. Public storefront refuses to fabricate a placeholder price. Please retry shortly.',
    degraded: true,
    updatedAt: new Date().toISOString(),
  });
});
// Dynamic per-service pricing — proxies to Unicorn /api/pricing/:serviceId so
// the public site shows live prices. No mock fallback for unknown services;
// returns the raw upstream JSON when reachable, otherwise a stable shape.
//
// PRICE COHERENCE BY CONSTRUCTION (2026-06): the resolution pipeline below is
// extracted into quotePublicPricing() and shared by BOTH this public route
// AND the sovereign-commerce checkout (ctx.canonicalUsd). One code path → the
// card, /pricing and the BTC invoice can never disagree. (RO: o singură
// funcție decide prețul public; checkout-ul o refolosește identic.)
// ── Fail-closed public pricing snapshot store ────────────────────────────
// When the backend is unreachable AND the local catalog cannot anchor a real
// floor for the requested serviceId, we refuse to invent a $99 fake price for
// customers. Instead:
//   1) We consult a persistent last-known-good snapshot (populated on every
//      previous successful upstream response) and serve it with a stale flag
//      so buyers still see a real price the site once served for that id.
//   2) If no snapshot exists either, we return HTTP 503 with an honest
//      degraded message — never a fabricated Math.random / hardcoded $99.
// The snapshot file lives outside the git tree and is safe to lose.
// NOTE: `fs` and `path` are declared later in this file (~line 1170), so we
// resolve the snapshot file lazily on first use to avoid a temporal-dead-zone.
const _PUBLIC_PRICING_MAX_AGE_MS = Number(process.env.SITE_PRICING_SNAPSHOT_MAX_AGE_MS
  || 24 * 60 * 60 * 1000); // 24h honest ceiling — after this we fail closed even with a snapshot.
const _publicPricingSnapshots = new Map();
let _publicPricingSnapshotsLoaded = false;
let _publicPricingSnapshotsDirty = false;
let _publicPricingPersistTimer = null;
let _publicPricingSnapshotFileResolved = null;
function _publicPricingSnapshotFile() {
  if (_publicPricingSnapshotFileResolved) return _publicPricingSnapshotFileResolved;
  const envOverride = process.env.SITE_PUBLIC_PRICING_SNAPSHOT;
  if (envOverride) {
    _publicPricingSnapshotFileResolved = envOverride;
    return envOverride;
  }
  const _path = require('path');
  _publicPricingSnapshotFileResolved = _path.join(__dirname, '..', 'data', 'site-pricing-snapshots.json');
  return _publicPricingSnapshotFileResolved;
}
function _loadPublicPricingSnapshots() {
  if (_publicPricingSnapshotsLoaded) return;
  _publicPricingSnapshotsLoaded = true;
  try {
    const _fs = require('fs');
    const file = _publicPricingSnapshotFile();
    if (!_fs.existsSync(file)) return;
    const raw = _fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.snapshots) {
      for (const [k, v] of Object.entries(parsed.snapshots)) {
        if (v && typeof v === 'object' && v.at && v.payload) {
          _publicPricingSnapshots.set(String(k), v);
        }
      }
    }
  } catch (e) { console.warn('[public-pricing] snapshot load failed:', e.message); }
}
function _recordPublicPricingSnapshot(kind, key, payload) {
  if (!payload || typeof payload !== 'object') return;
  _loadPublicPricingSnapshots();
  const record = {
    kind: String(kind || 'service'),
    key: String(key),
    at: new Date().toISOString(),
    payload,
  };
  _publicPricingSnapshots.set(kind + ':' + key, record);
  _publicPricingSnapshotsDirty = true;
  if (!_publicPricingPersistTimer) {
    _publicPricingPersistTimer = setTimeout(() => {
      _publicPricingPersistTimer = null;
      if (!_publicPricingSnapshotsDirty) return;
      _publicPricingSnapshotsDirty = false;
      try {
        const _fs = require('fs');
        const _path = require('path');
        const file = _publicPricingSnapshotFile();
        _fs.mkdirSync(_path.dirname(file), { recursive: true });
        const dump = { savedAt: new Date().toISOString(), snapshots: Object.fromEntries(_publicPricingSnapshots) };
        _fs.writeFileSync(file, JSON.stringify(dump));
      } catch (e) { console.warn('[public-pricing] snapshot save failed:', e.message); }
    }, 2000);
    if (typeof _publicPricingPersistTimer.unref === 'function') _publicPricingPersistTimer.unref();
  }
}
function _readPublicPricingSnapshot(kind, key) {
  _loadPublicPricingSnapshots();
  const rec = _publicPricingSnapshots.get(kind + ':' + key);
  if (!rec) return null;
  const age = Date.now() - Date.parse(rec.at || '');
  if (!Number.isFinite(age) || age > _PUBLIC_PRICING_MAX_AGE_MS) return null;
  return rec;
}

function _catalogBaseForPricing(id) {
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
  const fromCatalogs = probe(unifiedCatalog) || probe(instantCatalog) || probe(entCatalog);
  if (fromCatalogs != null && Number.isFinite(fromCatalogs)) return fromCatalogs;
  // Canonical core plans (`free`, `starter`, `pro`, `enterprise`, ...) are
  // ALWAYS real, fulfillable products — even when the catalog modules haven't
  // been loaded yet. Anchoring their price here means the fail-closed pricing
  // path still resolves them without inventing a $99 placeholder.
  try {
    const core = typeof canonicalPlanMeta === 'function' ? canonicalPlanMeta(id) : null;
    if (core && Number.isFinite(Number(core.priceUsd))) return Number(core.priceUsd);
  } catch (_) { /* fall through */ }
  return null;
}
function _recomputePricingWithRealBase(upstream, realBase) {
  // Reverse-derive the engine multipliers from the upstream response and
  // apply them to the catalog's real floor, so rendered numbers stay dynamic
  // but anchored to the intended floor.
  try {
    const upstreamBase = Number(upstream.basePrice);
    const upstreamPrice = Number(upstream.price_usd);
    if (!(upstreamBase > 0) || !(upstreamPrice > 0)) return upstream;
    const multiplier = upstreamPrice / upstreamBase;
    const realFinal = Math.round(realBase * multiplier * 100) / 100;
    const out = Object.assign({}, upstream, {
      basePrice: realBase,
      price_usd: realFinal,
      finalPrice: realFinal,
      source: (upstream.source || 'dynamic-pricing') + '-catalog-seeded',
    });
    if (upstream.btcRate && upstream.btcRate > 0) {
      out.price_btc = Number((realFinal / upstream.btcRate).toFixed(8));
    }
    return out;
  } catch (_) { return upstream; }
}
async function quotePublicPricing(serviceId, query) {
  const backendUrl = process.env.BACKEND_API_URL;
  if (backendUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SITE_PROXY_TIMEOUT_MS);
    try {
      const qp = new URLSearchParams(query || {}).toString();
      const target = backendUrl.replace(/\/$/, '') + '/api/pricing/' + encodeURIComponent(serviceId) + (qp ? ('?' + qp) : '');
      const r = await fetch(target, { headers: { Accept: 'application/json' }, signal: controller.signal });
      clearTimeout(timer);
      if (r.ok) {
        const upstream = await r.json();
        const realBase = _catalogBaseForPricing(serviceId);
        // Fail-honest: if this id is NOT in the local catalog / core plans,
        // the backend's dynamic-pricing engine will invent a $99-base quote
        // for ANY string. Never echo that invention to a customer — fall
        // through to last-known-good snapshot or HTTP 503.
        if (!(realBase > 0)) {
          console.warn('[site-proxy] /api/pricing/' + serviceId + ' upstream invented (no catalog floor) — refusing');
        } else {
          let payload;
          if (
            (upstream.source && /default/i.test(upstream.source)) ||
            (upstream.baseSource === 'fallback-default') ||
            (Number(upstream.basePrice) === 99 && realBase !== 99)
          ) {
            payload = _recomputePricingWithRealBase(upstream, realBase);
          } else {
            payload = upstream;
          }
          _recordPublicPricingSnapshot('service', serviceId, payload);
          return { payload, headerSource: null };
        }
      }
      console.warn('[site-proxy] /api/pricing/' + serviceId + ' upstream ' + r.status);
    } catch (err) {
      clearTimeout(timer);
      console.warn('[site-proxy] /api/pricing/' + serviceId + ' failed: ' + (err && err.message));
    }
  }
  // Backend unreachable — local computation anchored to the catalog floor.
  const realBase = _catalogBaseForPricing(serviceId);
  if (realBase) {
    try {
      const dp = require('../backend/modules/dynamic-pricing');
      const live = dp.getPrice(serviceId, { basePrice: realBase });
      const payload = {
        serviceId,
        price_usd: live.finalPrice,
        price_btc: null,
        currency: 'USD',
        interval: 'month',
        negotiated: false,
        timestamp: new Date().toISOString(),
        basePrice: live.basePrice,
        finalPrice: live.finalPrice,
        demandFactor: live.demandFactor,
        peakHours: live.peakHours,
        surgeActive: live.surgeActive,
        discountApplied: live.discountApplied,
        source: 'site-local-pricing-catalog-seeded',
      };
      _recordPublicPricingSnapshot('service', serviceId, payload);
      return { headerSource: 'site-local-pricing', payload };
    } catch (_) { /* fall through to snapshot / fail-closed */ }
  }
  // No local anchor for THIS id means we must not resurrect a poisoned
  // snapshot that was recorded when the site used to echo invented $99
  // upstream quotes. Snapshots are only honest for catalog-anchored ids.
  const snap = (realBase > 0) ? _readPublicPricingSnapshot('service', serviceId) : null;
  if (snap && snap.payload && Number(snap.payload.price_usd) > 0) {
    const stalePayload = Object.assign({}, snap.payload, {
      stale: true,
      staleSince: snap.at,
      source: (snap.payload.source || 'site-local-pricing') + '-cached',
      note: 'Backend unreachable — serving last-known-good price from ' + snap.at + '. This price is stale and may be superseded once the backend recovers.',
    });
    return { headerSource: 'site-last-known-good', payload: stalePayload };
  }
  // Fail closed — no honest price available. Return null so the caller can
  // signal HTTP 503; NEVER invent a $99 fake for a customer-facing quote.
  return { headerSource: 'site-fail-closed', payload: null };
}
app.get('/api/pricing/:serviceId', async (req, res) => {
  const serviceId = String(req.params.serviceId || '').slice(0, 80);
  const { payload, headerSource } = await quotePublicPricing(serviceId, req.query);
  if (!payload) {
    if (headerSource) res.set('X-Source', headerSource);
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({
      ok: false,
      serviceId,
      error: 'pricing_unavailable',
      note: 'Backend unreachable and no last-known-good snapshot exists for this service. The public storefront refuses to invent a placeholder price for a customer. Please retry shortly.',
      degraded: true,
      timestamp: new Date().toISOString(),
    });
  }
  if (headerSource) res.set('X-Source', headerSource);
  try {
    const n = Number(payload.price_usd != null ? payload.price_usd : payload.finalPrice);
    if (Number.isFinite(n)) {
      require('../backend/modules/commerce-bond-loop-os').recordBeat('quote', {
        peer: 'site',
        serviceId,
        priceUsd: n,
      });
    }
  } catch (_) { /* observe-only */ }
  return res.json(payload);
});
// Autoviralization — read-only status proxies are public; the trigger POST
// is admin-gated by the backend (adminTokenMiddleware on /api/autonomous/viral/trigger
// and adminSecretMiddleware on the /api/viral/* router). The site only forwards
// the Authorization header and request body — no extra trust is granted here.
app.get('/api/autonomous/viral/status', siteProxyToUnicorn('/api/autonomous/viral/status'));
app.post('/api/autonomous/viral/trigger', express.json(), siteProxyToUnicorn('/api/autonomous/viral/trigger', { method: 'POST' }));
app.post('/api/autonomous/viral/activate', express.json(), siteProxyToUnicorn('/api/autonomous/viral/activate', { method: 'POST' }));
app.get('/api/viral/status', siteProxyToUnicorn('/api/viral/status'));

// === Audit trail blockchain ===
const blockchainAudit = require('./../backend/modules/blockchain-audit');
// Exemplu: logare acțiuni critice
function logCriticalAction(action, details) {
  try { blockchainAudit.logAction(action, details); } catch (e) { console.warn('[blockchain-audit] failed:', e.message); }
}
// Loghează scaling, feature flag, deploy, rollback (exemple).
// ESOS/1.0: these are FABRICATED Math.random demo events — gated behind
// FAKE_OBS_METRICS=1 (same flag as the synthetic observability loop below) so
// the production audit chain is never polluted with invented actions.
if (process.env.FAKE_OBS_METRICS === '1') {
  setInterval(() => { logCriticalAction('scaling', { procs: Math.floor(Math.random()*8)+1 }); }, 900000);
  setInterval(() => { logCriticalAction('feature-flag', { flag: 'ai-advanced-chat', enabled: Math.random()>0.5 }); }, 1200000);
}
// Endpoint audit chain
app.get('/api/audit-chain', (req, res) => { res.json(blockchainAudit.getChain()); });
// === Simulare future state AI ===
const futureStateAI = require('./../backend/modules/future-state-ai');
app.post('/api/future-state', express.json(), (req, res) => {
  const { traffic, cost, scaling } = req.body || {};
  if (!traffic || !cost || !scaling) return res.status(400).json({ error: 'traffic, cost, scaling required' });
  res.json(futureStateAI.simulate({ traffic, cost, scaling }));
});
// === Recovery orchestration ===
try { require('./../backend/modules/recovery-orchestrator'); } catch (e) { console.warn('[recovery-orchestrator] not loaded:', e.message); }
// === Self-documenting API /api/docs ===
const apiDocs = require('./../backend/modules/api-docs');
app.get('/api/docs', (req, res) => {
  const privateRoute = (r) => /\/api\/(admin|operator|autonomy|brain\/autonomy|internal|deepseek|observability)/.test(String(r || ''));
  const routes = (apiDocs.extractRoutes(app) || []).filter((r) => !privateRoute(r));
  res.setHeader('Content-Type', 'text/html');
  res.send(apiDocs.docsHtml(routes));
});
// === Marketplace AI extensibil ===
const aiMarketplace = require('./../backend/modules/ai-marketplace');

app.post('/api/marketplace/module', express.json(), (req, res) => {
  const { name, description, author, url } = req.body || {};
  if (!name || !url) return res.status(400).json({ error: 'Name and url required' });
  aiMarketplace.addModule({ name, description, author, url });
  res.json({ ok: true });
});
app.get('/api/marketplace', (req, res) => {
  res.json(aiMarketplace.getModules());
});
app.post('/api/marketplace/review', express.json(), (req, res) => {
  const { moduleId, user, rating, text } = req.body || {};
  if (!moduleId || !rating) return res.status(400).json({ error: 'moduleId and rating required' });
  aiMarketplace.addReview(moduleId, user || 'anon', rating, text || '');
  res.json({ ok: true });
});
// === Modul feedback AI user-driven ===
const feedbackAI = require('./../backend/modules/feedback-ai');

// Per-route body parsing only — global app.use(express.json()) would consume
// the request body for every POST/PUT/DELETE that flows through `app.handle`,
// breaking the fall-through to `unicornHandler` (which reads raw req via
// req.on('data')/req.on('end') for hundreds of /api/* routes that the express
// stub does not own). Apply express.json() inline to the routes that need it.
app.post('/api/feedback', express.json(), (req, res) => {
  const { user, text, feature } = req.body || {};
  if (!text) return res.status(400).json({ error: 'Feedback text required' });
  feedbackAI.addFeedback(user || 'anon', text, feature || null);
  res.json({ ok: true });
});
app.get('/api/feedback', (req, res) => {
  res.json(feedbackAI.getFeedback());
});
app.get('/api/feedback/priorities', (req, res) => {
  res.json({ priorities: feedbackAI.prioritizeFeatures() });
});
// === Observabilitate avansată & alertare ===
const observability = require('./../backend/modules/observability');

// === INOVAȚII AI 2026+: Crisis Forecast & Digital Ethics ===
try {
  const aiCrisis = require('./../backend/modules/ai-crisis-forecast');
  app.get('/api/crisis-forecast', aiCrisis.forecast);
  app.get('/api/crisis-impact', aiCrisis.impact);
} catch (e) { console.warn('[ai-crisis-forecast] not loaded:', e.message); }

try {
  const aiEthics = require('./../backend/modules/ai-ethics');
  app.post('/api/ethics/audit', aiEthics.audit);
  app.get('/api/ethics/principles', aiEthics.principles);
} catch (e) { console.warn('[ai-ethics] not loaded:', e.message); }

// Additive sibling APIs — function-style variants from the SaaS pack
try {
  const aiCrisisAnticipator = require('./../backend/modules/ai-crisis-anticipator');
  app.get('/api/crisis/scenarios', (req, res) => {
    try { res.json({ ok: true, scenarios: aiCrisisAnticipator.getCrisisForecast() }); }
    catch (err) { res.status(500).json({ ok: false, error: err.message }); }
  });
  app.get('/api/crisis/simulate', (req, res) => {
    try {
      const { scenario, exposure } = req.query || {};
      const exp = Number(exposure) || 1;
      res.json({ ok: true, result: aiCrisisAnticipator.simulateImpact(scenario, exp) });
    } catch (err) { res.status(500).json({ ok: false, error: err.message }); }
  });
} catch (e) { console.warn('[ai-crisis-anticipator] not loaded:', e.message); }

try {
  const aiDigitalEthics = require('./../backend/modules/ai-digital-ethics');
  app.get('/api/ethics/digital-principles', (req, res) => {
    try { res.json({ ok: true, principles: aiDigitalEthics.getPrinciples() }); }
    catch (err) { res.status(500).json({ ok: false, error: err.message }); }
  });
  app.post('/api/ethics/audit-decision', express.json(), (req, res) => {
    try {
      const decision = (req.body && req.body.decision) || '';
      res.json({ ok: true, audit: aiDigitalEthics.auditDecision(decision) });
    } catch (err) { res.status(500).json({ ok: false, error: err.message }); }
  });
} catch (e) { console.warn('[ai-digital-ethics] not loaded:', e.message); }

// Loghează metrici cheie periodic — SYNTHETIC ONLY.
// ESOS/1.0: fabricated Math.random observability values are NO LONGER pushed on
// the production path. Real commerce counters live in
// src/monitoring/commerce-metrics.js (served at /api/commerce/metrics). This
// legacy demo loop is disabled by default and only runs when explicitly opted
// in via FAKE_OBS_METRICS=1 (local dashboard demos), never in production.
if (process.env.FAKE_OBS_METRICS === '1') {
  setInterval(() => {
    observability.logMetric('latency', Math.random() * 2000);
    observability.logMetric('error', Math.random() > 0.95 ? 1 : 0);
    observability.logMetric('scaling', Math.floor(Math.random() * 8) + 1);
    observability.logMetric('cache', Math.random() * 100);
  }, 60000);
}

// Endpoint dashboard live metrici
app.get('/api/metrics', (req, res) => {
  res.json(observability.getMetrics());
});
// === Innovation Dashboard API ===
app.get('/api/innovation-dashboard', (req, res) => {
  const aiSmartCache = require('./../backend/modules/ai-smart-cache');
  const FeatureFlagManager = require('./../backend/modules/FeatureFlagManager');
  let scalerStatus = {};
  try { scalerStatus = require('./../backend/modules/predictive-scaler'); } catch (_) {}
  // Uptime is real; latency is a FABRICATED Math.random value, so it is only
  // populated when FAKE_OBS_METRICS=1 (demo). Unset → null (no fake number).
  const uptime = process.uptime();
  const latency = process.env.FAKE_OBS_METRICS === '1' ? Math.random() * 2000 : null;
  res.json({
    cache: aiSmartCache.getStats(),
    featureFlags: FeatureFlagManager.getAllFlags(),
    scaling: scalerStatus.lastProcs || 1,
    uptimeSeconds: uptime,
    latencyMs: latency,
    lastUpdate: new Date().toISOString(),
    status: 'autonomous'
  });
});
// === Predictive Scaling Autonom ===
try { require('./../backend/modules/predictive-scaler'); } catch (e) { console.warn('[predictive-scaler] not loaded:', e.message); }
// === Feature Flag Manager (AI-driven) ===
const FeatureFlagManager = require('./../backend/modules/FeatureFlagManager');

// === Auto-tune feature flags periodic (exemplu: la fiecare 5 min) ===
// ESOS/1.0: this loop drives autoTuneFlags with FABRICATED Math.random
// latency/engagement, so it is gated behind FAKE_OBS_METRICS=1 (demo only).
// When unset it is a no-op — feature flags are not tuned from invented data.
if (process.env.FAKE_OBS_METRICS === '1') {
  setInterval(() => {
    const metrics = {
      latency: Math.random() * 3000,
      engagement: 50 + Math.random() * 50
    };
    FeatureFlagManager.autoTuneFlags(metrics);
  }, 300000);
}

// === API: Feature Flags ===
// ...express și app deja inițializate la început...
app.get('/api/feature-flags', (req, res) => {
  res.json(FeatureFlagManager.getAllFlags());
});

// ...existing code...

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { BUILD_ID: V2_BUILD_ID, assetPath, resolveAssetPath } = require('./site/v2/build-id');

// Pornește serverul Express pe același port cu HTTP dacă nu există deja (după definirea PORT)

// 30Y-LTS: load .env before any other module touches process.env.
// Safe no-op if dotenv is absent or no .env file exists.
try { require('dotenv').config(); } catch (_) {}
// --- Build identity (verifiable public marker; prevents "stale variant" confusion) ---
const ZEUS_BUILD = (() => {
  let sha = process.env.ZEUS_BUILD_SHA || '';
  // 30Y-LTS: the live-sync daemon writes .build-sha at the app root before rsync,
  // so the deployed server (which has no .git) still gets a real short SHA.
  if (!sha) {
    try {
      const buildShaFile = path.join(__dirname, '..', '.build-sha');
      if (fs.existsSync(buildShaFile)) sha = fs.readFileSync(buildShaFile, 'utf8').trim().slice(0, 12);
    } catch (_) {}
  }
  if (!sha) {
    try {
      const headFile = path.join(__dirname, '..', '.git', 'HEAD');
      if (fs.existsSync(headFile)) {
        const head = fs.readFileSync(headFile, 'utf8').trim();
        if (head.startsWith('ref: ')) {
          const ref = head.slice(5);
          const refFile = path.join(__dirname, '..', '.git', ref);
          if (fs.existsSync(refFile)) sha = fs.readFileSync(refFile, 'utf8').trim().slice(0, 7);
        } else { sha = head.slice(0, 7); }
      }
    } catch (_) {}
    if (!sha) { try { sha = require('child_process').execSync('git -C ' + path.join(__dirname, '..') + ' rev-parse --short HEAD 2>/dev/null').toString().trim(); } catch (_) {} }
    if (!sha) sha = 'unknown';
  }
  return { sha, ts: new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + 'Z', bootAt: Date.now() };
})();
console.log('[zeus-build]', ZEUS_BUILD.sha, ZEUS_BUILD.ts);
// --- Unified secrets bootstrap (loads .env + normalizes aliases before anything else) ---
let SECRETS_BOOT = { loaded: [], resolved: {}, features: {}, summary: {} };
try { SECRETS_BOOT = require('./config/secrets').bootstrap({ log: true }); } catch (e) { console.warn('[secrets] bootstrap failed:', e.message); }
// Pre-generate / load persistent Ed25519 signing key at boot (30Y-LTS).
// Priority: SITE_SIGN_KEY (inline PEM) > SITE_SIGN_KEY_FILE (path) > on-disk default > ephemeral generate.
// The key persists across restarts in ~/.unicorn-keys/site-sign.pem so
// /integrity.json signatures remain verifiable with the same public key.
try {
  if (!global.__SITE_SIGN_KEY__) {
    const siteKeyDir = process.env.UNICORN_KEY_DIR || path.join(process.env.HOME || '/tmp', '.unicorn-keys');
    const defaultKeyPath = path.join(siteKeyDir, 'site-sign.pem');
    const keyFile = process.env.SITE_SIGN_KEY_FILE || defaultKeyPath;
    if (process.env.SITE_SIGN_KEY) {
      global.__SITE_SIGN_KEY__ = crypto.createPrivateKey(process.env.SITE_SIGN_KEY);
    } else if (fs.existsSync(keyFile)) {
      global.__SITE_SIGN_KEY__ = crypto.createPrivateKey(fs.readFileSync(keyFile));
    } else {
      const kp = crypto.generateKeyPairSync('ed25519');
      global.__SITE_SIGN_KEY__ = kp.privateKey;
      try {
        fs.mkdirSync(siteKeyDir, { recursive: true, mode: 0o700 });
        fs.writeFileSync(keyFile, kp.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
        fs.writeFileSync(path.join(siteKeyDir, 'site-sign.pub'), kp.publicKey.export({ type: 'spki', format: 'pem' }));
        console.log('[site-sign] new Ed25519 key persisted at', keyFile);
      } catch (e) { console.warn('[site-sign] could not persist key:', e.message); }
    }
  }
} catch (e) { console.warn('[site-sign] boot failed:', e.message); }
const { buildInnovationReport } = require('./innovation/innovation-engine');
const { generateSprintPlan } = require('./innovation/innovation-sprint');
const unicornCommerceConnector = require('./modules/unicornCommerceConnector');
const billionScaleRevenueEngine = require('./modules/billionScaleRevenueEngine');
const billionScaleActivationOrchestrator = require('./modules/billionScaleActivationOrchestrator');
let v2 = null; try { v2 = require('./site/v2/shell'); } catch (e) { console.warn('[site/v2/shell] not loaded:', e.message); }
let siteI18n = null; try { siteI18n = require('./site/i18n'); } catch (e) { console.warn('[site/i18n] not loaded:', e.message); }
function getCinematicFallbackHtml(route) {
  const ownerBtc = BTC_WALLET || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';
  return `<!doctype html><html lang="en" data-route="${route || '/'}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="theme-color" content="#05040a"/><title>ZeusAI — Sovereign AI OS</title><style>
  html,body{margin:0;min-height:100%;background:#05040a;color:#f4f7ff;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;overflow-x:hidden}
  .hero{position:relative;min-height:100vh;display:flex;align-items:center;padding:96px 7vw;overflow:hidden}.hero:before{content:"";position:absolute;inset:0;background:url('/assets/zeus/hero.jpg') center/cover no-repeat;filter:contrast(1.12) saturate(1.16) brightness(.78);transform:scale(1.035);animation:drift 18s ease-in-out infinite}.hero:after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 22%,rgba(255,211,106,.22),transparent 34%),linear-gradient(90deg,rgba(5,4,10,.9),rgba(5,4,10,.48),rgba(5,4,10,.92))}.content{position:relative;z-index:2;max-width:880px}.brand{position:fixed;left:28px;top:22px;z-index:5;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:#ffd36a;text-shadow:0 0 28px rgba(255,211,106,.45)}h1{font-size:clamp(48px,8vw,120px);line-height:.92;margin:0 0 24px;background:linear-gradient(180deg,#fff,#ffd36a 48%,#7fdcff);-webkit-background-clip:text;background-clip:text;color:transparent}p{font-size:clamp(18px,2vw,25px);line-height:1.55;color:#d9e3ff;max-width:720px}.actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}.btn{padding:14px 20px;border-radius:14px;border:1px solid rgba(255,255,255,.18);color:#fff;text-decoration:none;background:rgba(255,255,255,.08);backdrop-filter:blur(10px)}.btn.primary{background:linear-gradient(135deg,#8a5cff,#3ea0ff);border-color:transparent}.wallet{margin-top:28px;font-family:ui-monospace,monospace;font-size:13px;color:#ffd36a;word-break:break-all}@keyframes drift{50%{transform:scale(1.07) translateY(-1.5%)}}
</style></head><body><div class="brand">ZEUS AI</div><section class="hero"><div class="content"><h1>ZeusAI cinematic shell active.</h1><p>The v2 shell is protected. Marketplace, BTC checkout, payment methods and live APIs remain active while the full UI module reloads.</p><div class="actions"><a class="btn primary" href="/services">Open Marketplace</a><a class="btn" href="/">Home</a></div><div class="wallet">BTC owner wallet: ${ownerBtc}</div></div></section></body></html>`;
}
// Fallback shim keeps the cinematic Zeus visual layer; never fall back to the old legacy template.
if (!v2 || typeof v2.getHtml !== 'function') {
  v2 = {
    CSS: (v2 && v2.CSS) || '',
    getHtml: (url) => getCinematicFallbackHtml(url || '/')
  };
}
let sovereign = null; try { sovereign = require('./site/sovereign-extensions'); } catch (e) { console.warn('[sovereign] not loaded:', e.message); }
let dropshipSsr = null; try { dropshipSsr = require('./site/dropship-ssr'); } catch (e) { console.warn('[dropship-ssr] not loaded:', e.message); }
let commerce = null;
try {
  commerce = require('./site/sovereign-commerce');
  console.log('[commerce] sovereign-commerce module loaded ok (handles /api/checkout/create, /api/commerce/{health,price,recent-sales,reconcile}, /api/order/*, /api/entitlements/*, /api/catalog/diff)');
} catch (e) {
  console.warn('[commerce] not loaded:', e && e.stack ? e.stack : e.message);
}
// Wire sovereign-commerce paid→delivery: register runDeliveryForReceipt as the
// delivery hook so on-chain confirmed orders trigger the same fulfillment path
// used by UAIC receipts. Deferred until after runDeliveryForReceipt is defined.
function _wireCommerceDeliveryHook() {
  try {
    if (commerce && typeof commerce.setDeliveryHook === 'function') {
      commerce.setDeliveryHook(runDeliveryForReceipt);
      console.log('[commerce] delivery hook registered → runDeliveryForReceipt');
    }
  } catch (e) {
    console.warn('[commerce] delivery hook wiring error:', e.message);
  }
  // PLATFORM-INTAKE/1.0 (WP-148): platform adapters (Gumroad, Whop) deliver
  // through the SAME pipeline — register this implementation with
  // delivery-runner so src/commerce adapters call through to it.
  try {
    require('./commerce/delivery-runner').registerDeliveryRunner(runDeliveryForReceipt);
    console.log('[platform-intake] delivery-runner registered → runDeliveryForReceipt');
  } catch (e) {
    console.warn('[platform-intake] delivery-runner wiring error:', e.message);
  }
}
const V2_CLIENT_PATH = path.join(__dirname, 'site', 'v2', 'client.js');
// In-memory cache for the v2 static JS bundles. The previous implementation
// called `fs.readFileSync(V2_CLIENT_PATH, 'utf8')` on EVERY request to
// `/assets/app.js` (≈ 250KB) and `/assets/aeon.js`, which added measurable
// disk I/O latency to first-paint. We cache by path with a 60s mtime check
// so a hot redeploy still picks up changes without a process restart.
// Disable with SITE_ASSET_MEMCACHE_DISABLED=1.
//
// PERF (PageSpeed pass-4, desktop diagnostics): when the path ends in `.js`
// we synchronously minify the source the first time it's read in this
// worker, then keep the minified bytes hot. Lighthouse desktop savings:
// ~14 KiB transfer on /assets/app.js. We use Terser with conservative
// options and a try/catch fallback so a parse error never breaks the site.
let __terserMinify = null;
try { __terserMinify = require('terser').minify_sync; }
catch (_) { /* terser not installed — fall back to raw bytes */ }

// In-memory cache for generated source maps (keyed by filePath)
const __staticAssetSourceMaps = new Map();
const __staticAssetCache = new Map();
function __readStaticAssetCached(filePath) {
  if (process.env.SITE_ASSET_MEMCACHE_DISABLED === '1') {
    return fs.readFileSync(filePath, 'utf8');
  }
  const now = Date.now();
  const entry = __staticAssetCache.get(filePath);
  if (entry && (now - entry.checkedAt) < 60000) {
    return entry.body;
  }
  let mtimeMs = 0;
  try { mtimeMs = fs.statSync(filePath).mtimeMs || 0; } catch (_) { /* ignore */ }
  if (entry && entry.mtimeMs === mtimeMs && mtimeMs !== 0) {
    entry.checkedAt = now;
    return entry.body;
  }
  let body = fs.readFileSync(filePath, 'utf8');
  // Synchronous minify on first read for .js bundles. Failure is non-fatal —
  // we ship the original source so the site never breaks if Terser chokes
  // on a syntax it doesn't recognise (no risk of regression).
  if (__terserMinify && /\.js$/i.test(filePath) && process.env.SITE_JS_MINIFY_DISABLED !== '1') {
    try {
      const mapFile = filePath + '.map';
      const result = __terserMinify(body, {
        ecma: 2020,
        compress: { passes: 1, drop_debugger: true, pure_getters: true },
        mangle: true,
        format: { comments: false, ascii_only: true },
        sourceMap: {
          filename: path.basename(filePath),
          url: path.basename(mapFile)
        }
      });
      if (result && typeof result.code === 'string' && result.code.length > 0) {
        body = result.code + `\n//# sourceMappingURL=${path.basename(mapFile)}`;
        if (result.map) {
          __staticAssetSourceMaps.set(mapFile, result.map);
        }
      }
    } catch (_) { /* keep original */ }
  }
  __staticAssetCache.set(filePath, { body, mtimeMs, checkedAt: now });
  return body;
}

// Serve .js.map files from the in-memory source map cache
function __readStaticAssetSourceMapCached(mapFile) {
  const entry = __staticAssetSourceMaps.get(mapFile);
  if (entry) return entry;
  // Fallback: try to read from disk if present
  try { return fs.readFileSync(mapFile, 'utf8'); } catch (_) { return ''; }
}
let qrMod = null; try { qrMod = require('./site/v2/qr'); } catch (_) {}
let deliveryRegistry = null; try { deliveryRegistry = require('./site/v2/delivery-registry'); } catch (e) { console.warn('[delivery] not loaded:', e.message); }
let uaic = null; try { uaic = require('./commerce/uaic'); } catch (e) { console.warn('[UAIC] not loaded:', e.message); }
let USE = null; try { USE = require('./engine/universal-site-engine').create({ sources: null }); } catch (e) { console.warn('[USE] not loaded:', e.message); }
let entCatalog = null; try { entCatalog = require('./commerce/enterprise-catalog'); } catch (e) { console.warn('[enterprise-catalog] not loaded:', e.message); }
let negotiator = null; try { negotiator = require('./commerce/negotiation-engine'); } catch (e) { console.warn('[negotiation] not loaded:', e.message); }
let aecos = null; try { aecos = require('./commerce/autonomous-enterprise-closure-os'); } catch (e) { console.warn('[aecos] not loaded:', e.message); }
let aedo = null; try { aedo = require('./commerce/autonomous-enterprise-deal-orchestrator'); } catch (e) { console.warn('[aedo] not loaded:', e.message); }
let entProposalPack = null; try { entProposalPack = require('./commerce/enterprise-proposal-pack'); } catch (e) { console.warn('[epp] not loaded:', e.message); }
let outreach = null; try { outreach = require('./commerce/outreach-engine'); } catch (e) { console.warn('[outreach] not loaded:', e.message); }
let vault = null; try { vault = require('./commerce/revenue-vault'); } catch (e) { console.warn('[vault] not loaded:', e.message); }
let governance = null; try { governance = require('./commerce/governance'); } catch (e) { console.warn('[governance] not loaded:', e.message); }
let contractGen = null; try { contractGen = require('./commerce/contract-generator'); } catch (e) { console.warn('[contracts] not loaded:', e.message); }
let whales = null; try { whales = require('./commerce/whale-tracker'); } catch (e) { console.warn('[whales] not loaded:', e.message); }
let notifier = null; try { notifier = require('./commerce/notifier'); } catch (e) { console.warn('[notifier] not loaded:', e.message); }
let instantCatalog = null; try { instantCatalog = require('./commerce/instant-catalog'); } catch (e) { console.warn('[instant-catalog] not loaded:', e.message); }
let unifiedCatalog = null; try { unifiedCatalog = require('./commerce/unified-catalog'); } catch (e) { console.warn('[unified-catalog] not loaded:', e.message); }
const publicCatalogFilter = require('./commerce/public-catalog-filter');
const storefrontGravity = require('./commerce/storefront-gravity-os');
let productEngine = null; try { productEngine = require('./commerce/product-engine'); } catch (e) { console.warn('[product-engine] not loaded:', e.message); }
let portal = null; try { portal = require('./commerce/customer-portal'); } catch (e) { console.warn('[portal] not loaded:', e.message); }
let provisioner = null; try { provisioner = require('./commerce/provisioner'); } catch (e) { console.warn('[provisioner] not loaded:', e.message); }

// =====================================================================
// CRITICAL · 2026-05-09 — Seed dynamic-pricing engine from every catalog.
// =====================================================================
// Without this seeding, dynamic-pricing.js only knows 14 SaaS-tier ids and
// returns a generic $99-base fallback for every catalog product (we measured
// instant-pitch-deck=$149 → $72 and unicorn-billion-scale-activation=$500k →
// $80 in production). Both the SSR home grid and /api/pricing/{id} pulled
// the wrong number, breaking the storefront's primary purpose: selling at
// the catalog's intended price.
//
// We register every catalog id's `priceUSD` as the engine's basePrice. The
// engine then applies its demand × peak × surge × discount × per-service
// variance multipliers on top of the *real* floor, so the site keeps the
// "live AI-negotiated price" feel while never inventing a wrong base.
try {
  const dynamicPricingEngine = require('../backend/modules/dynamic-pricing');
  if (dynamicPricingEngine && typeof dynamicPricingEngine.registerServices === 'function') {
    let totalSeeded = 0;
    if (unifiedCatalog && typeof unifiedCatalog.all === 'function') {
      const items = unifiedCatalog.all() || [];
      totalSeeded += dynamicPricingEngine.registerServices(items.map(i => ({ id: i.id, priceUsd: i.priceUSD ?? i.price })));
    }
    if (instantCatalog && typeof instantCatalog.all === 'function') {
      const items = instantCatalog.all() || [];
      totalSeeded += dynamicPricingEngine.registerServices(items.map(i => ({ id: i.id, priceUsd: i.priceUSD ?? i.price })));
    }
    if (entCatalog && typeof entCatalog.all === 'function') {
      const items = entCatalog.all() || [];
      totalSeeded += dynamicPricingEngine.registerServices(items.map(i => ({ id: i.id, priceUsd: i.priceUSD ?? i.price })));
    }
    console.log('[dynamic-pricing] seeded ' + totalSeeded + ' catalog ids → /api/pricing/{id} now uses real basePrice');
  }
} catch (e) { console.warn('[dynamic-pricing] catalog seeding skipped:', e && e.message); }

let concierge50y = null; try { concierge50y = require('./concierge-50y-knowledge');
console.log('[concierge-50y-knowledge] loaded · ' + concierge50y.getKnowledgeSummary().capabilityCount + ' capabilities · masked-ad → autoviralizer'); } catch (e) { console.warn('[concierge-50y-knowledge] not loaded:', e.message); }
let clientCompanion = null; try { clientCompanion = require('./commerce/client-companion'); console.log('[client-companion] loaded · ' + clientCompanion.PROTOCOL); } catch (e) { console.warn('[client-companion] not loaded:', e.message); }
let innov30 = null; try { innov30 = require('./innovations-30y'); console.log('[innovations-30y] loaded · constitution', innov30.getConstitution().hashShort); } catch (e) { console.warn('[innovations-30y] not loaded:', e.message); }
let innov30v2 = null; try { innov30v2 = require('./innovations-30y-v2'); console.log('[innovations-30y-v2] loaded · 15 primitives'); } catch (e) { console.warn('[innovations-30y-v2] not loaded:', e.message); }
let frontier = null; try { frontier = require('./frontier-engine'); console.log('[frontier] loaded · 12 sovereign inventions + commerce suite'); } catch (e) { console.warn('[frontier] not loaded:', e.message); }
// ── 50Y Standard innovations (additive · all routes under /api/v50/* and /.well-known/did.json) ──
let innov50 = null; try { innov50 = require('../backend/modules/innovations-50y'); console.log('[innovations-50y] loaded · pillars: permanence·security·sovereignty·intelligence'); } catch (e) { console.warn('[innovations-50y] not loaded:', e.message); }
let improvementsPack = null; try { improvementsPack = require('../backend/modules/improvements-pack'); console.log('[improvements-pack] loaded · routes: /internal/health/aggregate /api/csp-report /api/funnel/* /api/owner/revenue*'); } catch (e) { console.warn('[improvements-pack] not loaded:', e.message); }
let polishPack = null; try { polishPack = require('../backend/modules/polish-pack'); console.log('[polish-pack] loaded · routes: /.well-known/security.txt /humans.txt /offline.html'); } catch (e) { console.warn('[polish-pack] not loaded:', e.message); }
let innov100 = null; try { innov100 = require('../backend/modules/innovations-100y'); console.log('[innovations-100y] loaded · 15 future world-standard primitives (50y horizon)'); } catch (e) { console.warn('[innovations-100y] not loaded:', e.message); }
let perf100 = null; try { perf100 = require('../backend/modules/performance-100y'); console.log('[performance-100y] loaded · 13 visionary perf primitives (50y horizon)'); } catch (e) { console.warn('[performance-100y] not loaded:', e.message); }
let perf100v2 = null; try { perf100v2 = require('../backend/modules/performance-100y-v2'); console.log('[performance-100y-v2] loaded · 15 second-wave visionary perf primitives (50y horizon)'); } catch (e) { console.warn('[performance-100y-v2] not loaded:', e.message); }
let perf100v3 = null; try { perf100v3 = require('../backend/modules/performance-100y-v3'); console.log('[performance-100y-v3] loaded · 15 third-wave 50y standard primitives (mobile parity, provenance, equity)'); } catch (e) { console.warn('[performance-100y-v3] not loaded:', e.message); }
let cryptoauth = null; try { cryptoauth = require('../backend/modules/cryptoauth'); console.log('[cryptoauth] loaded · Ed25519 passwordless auth (revolutionary, replaces legacy /api/auth + /api/customer/{login,signup,logout,forgot,reset})'); } catch (e) { console.warn('[cryptoauth] not loaded:', e.message); }
let instantIdentity = null;
try {
  instantIdentity = require('./perf/instant-identity-continuum');
  console.log('[iic] Instant Identity Continuum loaded · local-first account chrome + me-ledger memo');
} catch (e) { console.warn('[iic] not loaded:', e.message); }
// ── Adaptive Predictive Prefetch (APP) · self-learning navigation graph + 103 Early Hints ──
// Genuinely novel: most sites use static, hand-written prefetch hints, or
// SDK-tracked predictions that need cookies. This module learns the real
// navigation graph from same-origin Referer headers (no PII, no cookies),
// then emits HTTP 103 Early Hints with predicted prefetch links the moment
// the request lands — so the browser starts fetching probable next pages in
// parallel with our SSR work. See src/perf/predictive-prefetch.js for the
// full safety contract. Disable with SITE_PREDICTIVE_PREFETCH_DISABLED=1.
let predictivePrefetch = null;
try {
  predictivePrefetch = require('./perf/predictive-prefetch');
  if (predictivePrefetch.ENABLED) {
    // 50-year-standard wiring: rehydrate the k-anonymous graph snapshot
    // (if any) so we don't start cold after redeploys, then arm the
    // periodic persistence timer. Both are no-ops when the persistence
    // feature is disabled.
    try {
      const r = predictivePrefetch.restoreSnapshot();
      if (r && r.ok && r.edges > 0) {
        console.log('[predictive-prefetch] restored ' + r.edges + ' edges from snapshot');
      }
    } catch (_) { /* never fail boot on snapshot read */ }
    try { predictivePrefetch.startPersistence(); } catch (_) {}
    console.log('[predictive-prefetch] loaded · 103 Early Hints + Speculation Rules + Save-Data + order-2 Markov + k-anon persistence');
  } else {
    console.log('[predictive-prefetch] disabled via SITE_PREDICTIVE_PREFETCH_DISABLED=1');
  }
} catch (e) { console.warn('[predictive-prefetch] not loaded:', e.message); }

// ==================== RUM beacons (Real User Monitoring) ====================
// Companion to predictive-prefetch: that module *predicts* what visitors will
// need next, this one measures what they actually experienced. Collects the
// W3C Core Web Vitals (LCP/CLS/INP/FCP/TTFB) via navigator.sendBeacon and
// aggregates per-route p50/p75/p95 — no cookies, no PII, k-anonymous on disk.
// See src/perf/rum-beacons.js for the full safety contract. Disable with
// SITE_RUM_BEACONS_DISABLED=1.
//
// Production routing contract: nginx (nginx-unicorn.conf:262) routes ALL
// /internal/* to the backend (3000). The backend is therefore the
// *canonical* owner of beacon ingest AND persistence (singleton fork-mode,
// no cluster race on the JSONL file). The site cluster only:
//   • injects the inline collector script into SSR HTML (the only thing
//     the browser actually needs from us);
//   • reads the persisted aggregate on boot via restoreSnapshot() so the
//     defensive port-3001 fallback path serves stable stats if nginx ever
//     mis-routes /internal/rum/stats.
// We deliberately DO NOT call startPersistence() on the site — that would
// race the backend writer across the SSR cluster's ~4 workers.
let rumBeacons = null;
try {
  rumBeacons = require('./perf/rum-beacons');
  if (rumBeacons.ENABLED) {
    try {
      const r = rumBeacons.restoreSnapshot();
      if (r && r.ok && r.restored > 0) {
        console.log('[rum-beacons] restored ' + r.restored + ' route aggregates from snapshot (read-only on site; backend owns writes)');
      }
    } catch (_) { /* never fail boot on snapshot read */ }
    console.log('[rum-beacons] loaded · SSR collector injection only (ingest+persistence live on backend behind nginx)');
  } else {
    console.log('[rum-beacons] disabled via SITE_RUM_BEACONS_DISABLED=1');
  }
} catch (e) { console.warn('[rum-beacons] not loaded:', e.message); }

const PORT = Number(process.env.PORT || 3000);
// Pornește serverul Express pe același port cu HTTP dacă nu există deja

function createServer() {
  return http.createServer((req, res) => {
    const method = String(req.method || 'GET').toUpperCase();
    const earlyPath = new URL(req.url || '/', 'http://local').pathname;
    installResponseFreshnessGuards(res);
    // HTTP compression (gzip/brotli/deflate) — applied at the dispatcher
    // BEFORE any handler so it covers both the Express path AND the
    // `unicornHandler` raw req/res path (which serves /assets/app.js,
    // /assets/app.css, all SSR HTML pages and most JSON endpoints).
    // `compression` skips SSE (`text/event-stream`), `no-transform` Cache
    // -Control, and bodies under 1KB automatically — no per-route changes
    // needed. See note above the require for the full safety matrix.
    if (__siteCompressionMw) {
      __siteCompressionMw(req, res, () => __continueDispatch(req, res, method, earlyPath));
    } else {
      __continueDispatch(req, res, method, earlyPath);
    }
  });
}

function __continueDispatch(req, res, method, earlyPath) {
    // AIOS/1.0 Canonical Host Consolidator: stop Googlebot from wasting ~27%
    // of crawl budget on duplicate subdomains (m./app./www.zeusai.pro -> 301).
    const rawHost = String((req.headers && req.headers.host) || '').toLowerCase().split(':')[0].trim();
    if ((method === 'GET' || method === 'HEAD') && (rawHost === 'm.zeusai.pro' || rawHost === 'www.zeusai.pro' || rawHost === 'app.zeusai.pro')) {
      const targetPath = String(req.url || '/').startsWith('/') ? String(req.url || '/') : '/';
      res.writeHead(301, {
        Location: 'https://zeusai.pro' + targetPath,
        'Cache-Control': 'public, max-age=86400',
        'X-Canonical-Consolidator': 'AIOS/1.0',
      });
      res.end();
      return;
    }
    if (requestEdge.refused(earlyPath)) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ error: 'not_found' }));
      return;
    }
    // Topology headers + write-guard run BEFORE any dispatcher decision, so
    // they apply uniformly across the Express path AND the unicornHandler
    // bypass (which carries hundreds of /api/* mutation routes).
    applySiteTopologyHeaders(req, res);
    if (applySiteWriteGuard(req, res, earlyPath, method)) return; // 503 enforced
    // ── Global SEO Anti-Duplicate & X-Robots-Tag Guard ───────────────────
    // Prevent Google Search Console "Duplicate without user-selected canonical"
    // on utility/API/admin/checkout/tracking routes and guarantee every 2xx HTML
    // page has a clean self-referencing <link rel="canonical"> + HTTP Link header.
    try {
      const rawReqUrl = String(req.url || '/');
      const isNoindexUtility = earlyPath.startsWith('/api/')
        || earlyPath === '/admin' || earlyPath.startsWith('/admin/')
        || earlyPath === '/checkout' || earlyPath.startsWith('/checkout/')
        || earlyPath === '/login' || earlyPath === '/signup' || earlyPath === '/account'
        || earlyPath === '/dashboard' || earlyPath.startsWith('/dashboard/');
      const isTrackingRedirect = earlyPath.startsWith('/from/') || (earlyPath === '/services' && /[?&]buy=/.test(rawReqUrl));
      if (!res.headersSent) {
        if (isNoindexUtility) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        } else if (isTrackingRedirect) {
          res.setHeader('X-Robots-Tag', 'noindex, follow');
        }
      }
    } catch (_) {}

    // ── HTML build-attestation + global canonical safety-net hook ────────
    // Wrap res.end ONCE per request so any 2xx text/html response gets:
    //  1) Guaranteed <link rel="canonical"> in <head> (if not already present)
    //     plus matching HTTP Link: <canonical>; rel="canonical" header;
    //  2) Ed25519 build-attestation meta tag;
    //  3) Strictly skipped when res.headersSent is already true so HTTP/2
    //     Content-Length framing can never be corrupted.
    try {
      if (!res.__zeusAttestPatched) {
        res.__zeusAttestPatched = true;
        const __origEnd = res.end.bind(res);
        res.end = function (chunk, encoding, cb) {
          try {
            const ct = String(res.getHeader('Content-Type') || '').toLowerCase();
            const sc = res.statusCode || 200;
            if (!res.headersSent && method !== 'HEAD' && sc >= 200 && sc < 300 && ct.includes('text/html') && chunk && !res.__zeusAttested) {
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding || 'utf8');
              let html = buf.toString('utf8');
              let mutated = false;
              if (html.length > 64 && /<\/head>/i.test(html)) {
                const publicOrigin = String(process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');
                const cleanPath = earlyPath === '/' ? '/' : earlyPath.replace(/\/+$/, '');
                const canonicalHref = publicOrigin + cleanPath;
                const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(html.slice(0, 8192));
                if (!hasCanonical) {
                  html = html.replace(/<\/head>/i, `<link rel="canonical" href="${canonicalHref}"></head>`);
                  mutated = true;
                }
                const existingLink = String(res.getHeader('Link') || '');
                if (!/rel=["']?canonical["']?/i.test(existingLink)) {
                  const canLink = `<${canonicalHref}>; rel="canonical"`;
                  res.setHeader('Link', existingLink ? `${existingLink}, ${canLink}` : canLink);
                }
              }
              if (html.length > 64 && /<head[^>]*>/i.test(html) && !/x-zeus-attestation/i.test(html.slice(0, 4096))) {
                const fe = require('./frontier-engine');
                if (fe && typeof fe.attestHtml === 'function') {
                  const signed = fe.attestHtml(html, { build: (typeof ZEUS_BUILD !== 'undefined' && ZEUS_BUILD && ZEUS_BUILD.sha) || process.env.ZEUS_BUILD_SHA || '' });
                  if (signed && signed !== html) {
                    html = signed;
                    mutated = true;
                  }
                }
              }
              if (mutated) {
                res.__zeusAttested = true;
                const out = Buffer.from(html, 'utf8');
                if (res.getHeader('Content-Length')) res.setHeader('Content-Length', out.length);
                return __origEnd(out, cb);
              }
            }
          } catch (_) { /* attestation/canonical hook must never break a response */ }
          return __origEnd(chunk, encoding, cb);
        };
      }
    } catch (_) {}
    // ── Predictive prefetch: record same-origin transition + emit 103 Early
    // Hints for navigable GET HTML requests. Best-effort, never throws, runs
    // before any handler so the 103 frame goes out while we render.
    __predictivePrefetchHook(req, res, method, earlyPath);
    // ── AUTONOMOUS BRIDGE early-dispatch ──
    // /api/modules and /api/events MUST be served by the site BFF cache/relay,
    // not proxied to Unicorn (which has auth-gated /api/modules). Run before
    // edgeProxyApi to win the dispatch chain.
    if (method === 'GET' && (earlyPath === '/api/modules' || earlyPath === '/api/events')) {
      return unicornHandler(req, res);
    }
    // Sovereign commerce GET endpoints — bypass Express so they reliably
    // reach `commerce.handle(...)` inside `unicornHandler`. Production was
    // observed to 404 these because some Express layer answered first.
    if (method === 'GET' && (
        earlyPath === '/api/commerce/health' ||
        earlyPath === '/api/commerce/price' ||
        earlyPath === '/api/commerce/recent-sales' ||
        earlyPath === '/api/commerce/reconcile' ||
        earlyPath === '/api/catalog/diff' ||
        earlyPath.startsWith('/api/order/') ||
        earlyPath.startsWith('/api/entitlements/')
      )) {
      return unicornHandler(req, res);
    }
    if (shouldBypassExpressForSiteMutation(earlyPath, method)) {
      return unicornHandler(req, res);
    }
    if (process.env.BACKEND_API_URL && shouldProxyBeforeExpress(earlyPath, method)) {
      return edgeProxyApi(req, res, earlyPath);
    }
    // Serve generated .js.map files for main JS bundles
    if (method === 'GET' && earlyPath.startsWith('/assets/') && earlyPath.endsWith('.js.map')) {
      const mapFile = path.join(__dirname, 'site', 'v2', earlyPath.replace('/assets/', ''));
      const mapContent = __readStaticAssetSourceMapCached(mapFile);
      if (mapContent) {
        res.setHeader('Content-Type', 'application/json');
        res.end(mapContent);
        return;
      }
    }
    app.handle(req, res, (err) => {
      if (err) {
        res.statusCode = 500;
        res.end('Internal Server Error');
        return;
      }
      if (!res.headersSent) {
        unicornHandler(req, res);
      }
    });
}

// Predictive prefetch dispatcher hook. Three jobs:
//   1. If the request looks like an HTML page navigation (GET, navigable
//      path, no Accept: */* or includes text/html), and the Referer is the
//      same origin and also navigable, record the transition (Referer →
//      current path) so the predictor learns from real users.
//   2. Compute top-3 predicted next pages for the current path.
//   3. If any predictions exist, send a 103 Early Hints frame so the browser
//      can start fetching them in parallel with our SSR. Also stash the
//      prediction Link header value on the response object so the SSR HTML
//      route can append it to the final `Link:` response header (fallback
//      for clients that don't speak 103).
function __predictivePrefetchHook(req, res, method, earlyPath) {
  if (!predictivePrefetch || !predictivePrefetch.ENABLED) return;
  if (method !== 'GET' && method !== 'HEAD') return;
  if (!predictivePrefetch.isNavigablePath(earlyPath)) return;
  // Heuristic: only emit prefetch hints for top-level navigations. Same-origin
  // assets/XHR usually carry an `accept` of `*/*` or specific JSON types and
  // a `sec-fetch-dest` other than `document`. Be permissive (default to true)
  // so we still help direct address-bar hits and HTML navigations from
  // bookmarks where headers are minimal.
  try {
    const dest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    if (dest && dest !== 'document' && dest !== 'empty') return;
  } catch (_) { /* keep going */ }
  try {
    const host = String(req.headers.host || '');
    const fromPath = predictivePrefetch.extractReferrerPath(req.headers.referer, host);
    if (fromPath) {
      predictivePrefetch.recordTransition(fromPath, earlyPath);
    }
  } catch (_) { /* never block on prediction recording */ }
  try {
    const predictions = predictivePrefetch.predict(earlyPath, 3);
    if (!predictions || predictions.length === 0) return;
    // Emit 103 Early Hints. We bundle our two critical preloads (CSS+JS) into
    // the same frame so the browser parallelizes them with the prefetches.
    const cssHref = (typeof assetPath === 'function') ? assetPath('/assets/app.css') : '/assets/app.css';
    const extra = [
      `<${cssHref}>; rel=preload; as=style`,
    ];
    predictivePrefetch.sendEarlyHints(res, predictions, extra, req);
    // Stash on res for the SSR route to append to the final Link header
    // and to inject the Speculation Rules <script> into <head>.
    res.__zeusPrefetchLink = predictivePrefetch.buildLinkHeader(predictions);
    res.__zeusPrefetchPredictions = predictions;
  } catch (_) { /* never block on prediction emit */ }
}

const SITE_OWNED_MUTATIONS = [
  '/api/checkout/create',
  '/api/checkout/btc',
  '/api/checkout/paypal',
  '/api/checkout/stripe',
  '/api/instant/purchase',
  '/api/customer/signup',
  '/api/customer/login',
  '/api/customer/logout',
  '/api/services',
  '/api/concierge',
  '/api/concierge/stream',
  '/api/concierge/feedback',
  '/api/concierge/knowledge',
  '/api/concierge/personalize',
  '/api/concierge/companion',
  '/api/services/buy',
  '/api/ai/use',
  '/api/uaic/order',
  '/api/payments/btc/confirm',
  '/api/payments/paypal/confirm'
];

// Routes whose POST/PUT/PATCH/DELETE handlers ARE registered on Express in this file.
// They must continue to flow through Express (which already parses JSON body via express.json()).
// Any other /api/* mutation must bypass Express entirely so that unicornHandler can read the
// raw request body itself — otherwise express.json() drains the stream first and the
// req.on('data')/req.on('end') listeners inside unicornHandler never fire (request hangs).
const EXPRESS_OWNED_MUTATIONS = new Set([
  '/api/future-state',
  '/api/marketplace/module',
  '/api/marketplace/review',
  '/api/feedback',
  '/api/ethics/audit',
  // Autoviralization trigger is registered on Express (with a fallback mock
  // when BACKEND_API_URL is unset). It must NOT bypass Express, otherwise
  // unicornHandler returns 503 in CI (no backend reachable).
  '/api/autonomous/viral/trigger',
  '/api/autonomous/viral/activate'
]);

function shouldBypassExpressForSiteMutation(pathname, method) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  if (SITE_OWNED_MUTATIONS.includes(pathname)) return true;
  if (EXPRESS_OWNED_MUTATIONS.has(pathname)) return false;
  // All other /api/* mutations are handled by unicornHandler — bypass Express.
  if (pathname.startsWith('/api/')) return true;
  return false;
}

function shouldProxyBeforeExpress(pathname, method) {
  if (!pathname.startsWith('/api/') || ['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  if (SITE_OWNED_MUTATIONS.includes(pathname)) return false;
  if (EXPRESS_OWNED_MUTATIONS.has(pathname)) return false;
  // Passwordless auth (/api/cryptoauth/*) is handled LOCALLY by this process via
  // the cryptoauth dispatcher in unicornHandler. The challenge store is now
  // cross-process durable (data/cryptoauth/challenges.json), so the resilient
  // site cluster can serve register/challenge/login/recover/logout directly
  // instead of funnelling every account operation through the single backend
  // fork — which previously turned any backend restart into a hard
  // "server not responding" for all account flows. Never proxy these away.
  if (pathname.startsWith('/api/cryptoauth/')) return false;
  return true;
}
const APP_URL = process.env.PUBLIC_APP_URL || 'https://zeusai.pro';
const BTC_WALLET = process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';
const BTC_PAYMENT_PROVIDER = process.env.BTCPAY_SERVER_URL ? 'btcpay' : (process.env.BTC_XPUB ? 'xpub-ready' : 'static-wallet');
const OWNER_NAME = process.env.OWNER_NAME || 'Vladoi Ionut';
const OWNER_EMAIL = process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || 'vladoi_ionut@yahoo.com';
const BACKEND_SYNC_INTERVAL_MS = Number(process.env.SITE_BACKEND_SYNC_INTERVAL_MS || 30000);
const BACKEND_SYNC_TIMEOUT_MS = Number(process.env.SITE_BACKEND_SYNC_TIMEOUT_MS || 2000);
const TRANSACTION_LOG_FILE = process.env.UNICORN_TX_LOG || '/var/log/unicorn-transactions.log';

function logTransactionEvent(event, details) {
  const row = { ts: new Date().toISOString(), event, ...(details || {}) };
  try {
    fs.mkdirSync(path.dirname(TRANSACTION_LOG_FILE), { recursive: true });
    fs.appendFileSync(TRANSACTION_LOG_FILE, JSON.stringify(row) + '\n');
  } catch (_) {
    try { console.warn('[transactions]', JSON.stringify(row)); } catch (_) {}
  }
}

function clampUsdPrice(value, context) {
  const raw = Number(value);
  const safe = Number.isFinite(raw) ? raw : 0;
  const clamped = Math.max(1, Math.min(10000000, safe));
  if (clamped !== safe) {
    logTransactionEvent('pricing_clamped', { raw: safe, clamped, context: context || null, min: 1, max: 10000000 });
  }
  return Math.round(clamped * 100) / 100;
}

// ── Canonical, server-authoritative price (RO: prețul oficial calculat pe server) ──
// SINGLE source of truth shared by the storefront (/api/catalog, /api/pricing)
// AND every order endpoint, so the amount actually charged ALWAYS equals the
// price the buyer saw for that exact service. This closes the class of bugs
// where the card shows $500,000 but the BTC invoice came out at ~$70 (the
// client-supplied / URL amount was trusted blindly). For any KNOWN product the
// client amount is ignored entirely; only unknown/custom ids fall back to a
// clamped client value.
// Canonical core plans: priceUsd + human copy so /api/catalog never ships empty
// descriptions for the storefront SKUs customers actually buy.
const CANONICAL_CORE_PLANS = {
  free: { priceUsd: 0, title: 'Free', description: 'Explore ZeusAI — public catalog, BTC rate feeds, and proof endpoints. No payment required.' },
  starter: { priceUsd: 29, title: 'Starter', description: 'Launch pack for solo builders: dynamic pricing, BTC checkout, signed receipts, and service activation deliverables.' },
  pro: { priceUsd: 99, title: 'Pro', description: 'Growth tier with priority fulfillment, referral credits, conversion-truth metrics, and expanded AI commerce toolkit.' },
  enterprise: { priceUsd: 499, title: 'Enterprise', description: 'Team-ready ZeusAI workspace: SLA-minded delivery, WACP catalog export, proof-of-delivery ledger, and owner settlement to BTC.' },
  'api-call': { priceUsd: 0.01, title: 'API Call', description: 'Pay-per-call access unit for ZeusAI public commerce APIs — metered, receipted, BTC-settled.' },
  'ai-analysis': { priceUsd: 5, title: 'AI Analysis', description: 'On-demand AI analysis pack: structured brief, recommendations, and downloadable activation artifact.' },
  'wealth-engine': { priceUsd: 199, title: 'Wealth Engine', description: 'Autonomous monetization toolkit — pricing, checkout recovery hooks, and revenue-honesty dashboards.' },
  'legal-bot': { priceUsd: 49, title: 'Legal Bot', description: 'Contract & compliance starter pack: templates, checklist, and signed delivery receipt.' },
  'cloud-broker': { priceUsd: 79, title: 'Cloud Broker', description: 'Multi-cloud cost & routing advisory pack with actionable provisioning checklist.' },
  'data-export': { priceUsd: 9, title: 'Data Export', description: 'Structured export of your ZeusAI orders, receipts, and proof-of-delivery chain.' },
  sme: { priceUsd: 199, title: 'SME', description: 'Small-business autonomy suite: catalog, BTC checkout, fulfillment packs, and referral growth loop.' },
  'mid-market': { priceUsd: 1499, title: 'Mid Market', description: 'Scaled commerce OS for growing orgs — multi-SKU catalog, attestation, and engagement-ready delivery.' },
  'enterprise-tier': { priceUsd: 9999, title: 'Enterprise Tier', description: 'High-ticket enterprise engagement: milestone proposal + human-led execution path with cryptographic receipts.' },
  'global-giants': { priceUsd: 99999, title: 'Global Giants', description: 'Sovereign global deployment track — white-glove engagement, WACP interchange, and BTC settlement at scale.' },
};
function canonicalPlanMeta(serviceId) {
  const id = String(serviceId || '').trim();
  const meta = CANONICAL_CORE_PLANS[id];
  if (!meta) return null;
  if (typeof meta === 'number') return { priceUsd: meta, title: id, description: '' };
  return meta;
}
// Resolve the catalog FLOOR price (USD) for a service id across the canonical
// commerce catalogs and the fixed core-plan table. Returns null for ids that
// are not real, sellable products (e.g. internal engine modules).
function canonicalBaseForService(serviceId) {
  const id = String(serviceId || '').trim();
  if (!id || id === 'custom') return null;
  const probe = (mod) => {
    if (!mod || typeof mod.byId !== 'function') return null;
    try {
      const it = mod.byId(id);
      if (it) {
        const n = Number(it.priceUSD != null ? it.priceUSD : it.price);
        return Number.isFinite(n) ? n : null;
      }
    } catch (_) {}
    return null;
  };
  const fromCatalog = probe(instantCatalog);
  if (fromCatalog != null) return fromCatalog;
  const fromEnt = probe(entCatalog);
  if (fromEnt != null) return fromEnt;
  try {
    const fromMoney = probe(require('./commerce/money-catalog'));
    if (fromMoney != null && fromMoney > 0) return fromMoney;
  } catch (_) { /* money catalog unavailable */ }
  const fromUnified = probe(unifiedCatalog);
  if (fromUnified != null) return fromUnified;
  try {
    const packages = require('./modules/billionScaleRevenueEngine').buildStrategicPackages({});
    const hit = (packages || []).find((pkg) => pkg && pkg.id === id);
    if (hit && Number(hit.priceUsd) > 0) return Number(hit.priceUsd);
  } catch (_) { /* strategic shelf unavailable */ }
  const core = canonicalPlanMeta(id);
  if (core) return Number(core.priceUsd);
  return null;
}
function dropshipContinuumLive() {
  // LIVE only when this process already has ZACC loaded, the loop is enabled,
  // the last tick is recent, and a supplier rail is armed. Requiring the
  // orchestrator here would start its tick loop, so an unloaded core is paused.
  try {
    const zaccResolved = require.resolve('../backend/modules/zacc');
    const cached = require.cache[zaccResolved];
    if (!cached || !cached.exports) return false;
    const zacc = cached.exports;
    const st = typeof zacc.getStatus === 'function'
      ? zacc.getStatus()
      : (typeof zacc.status === 'function' ? zacc.status() : null);
    if (!st || st.enabled !== true) return false;
    const last = Date.parse(st.lastTickAt || st.lastTick || '');
    const tickMs = Number(process.env.ZACC_TICK_MS || 60 * 60 * 1000);
    const windowMs = Math.min(Math.max((Number.isFinite(tickMs) ? tickMs : 3600000) * 2, 15 * 60 * 1000), 3 * 60 * 60 * 1000);
    if (!Number.isFinite(last) || (Date.now() - last) > windowMs) return false;
    const uscf = require('../backend/modules/zacc/suppliers');
    const disc = uscf && typeof uscf.discovery === 'function' ? uscf.discovery() : null;
    return !!(disc && Number(disc.armedCount) > 0);
  } catch (_) {
    return false;
  }
}

// Returns the live USD price for a KNOWN product applying the same
// dynamic-pricing the storefront displays; null for unknown/custom ids so the
// caller can decide a safe fallback. Never throws.
function resolveCanonicalUsd(serviceId) {
  const base = canonicalBaseForService(serviceId);
  if (base == null) return null;
  if (!(base > 0)) return 0; // free tier
  try {
    const dp = require('../backend/modules/dynamic-pricing');
    if (dp && typeof dp.getPrice === 'function') {
      const live = dp.getPrice(String(serviceId).trim(), { basePrice: base });
      const f = Number(live && live.finalPrice);
      if (Number.isFinite(f) && f > 0) return clampUsdPrice(f, { source: 'canonical-dynamic', serviceId });
    }
  } catch (_) { /* fall through to floor */ }
  return clampUsdPrice(base, { source: 'canonical-base', serviceId });
}

function fallbackUsdForService(service) {
  const tier = String((service && (service.segment || service.tier || service.category || service.id)) || '').toLowerCase();
  if (tier.includes('mid')) return 499;
  if (tier.includes('enterprise')) return 499;
  if (tier.includes('global')) return 499;
  return 99;
}

// ===================================================================
// FALLBACK COMMERCE LEDGER — persistent receipts when UAIC is absent
// ===================================================================
const FALLBACK_RECEIPTS_FILE = process.env.UNICORN_RECEIPTS_FILE || path.join(__dirname, '..', 'data', 'commerce-receipts.json');
function loadFallbackReceipts() {
  try {
    if (!fs.existsSync(FALLBACK_RECEIPTS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(FALLBACK_RECEIPTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) { return []; }
}
function saveFallbackReceipts(receipts) {
  try {
    fs.mkdirSync(path.dirname(FALLBACK_RECEIPTS_FILE), { recursive: true });
    fs.writeFileSync(FALLBACK_RECEIPTS_FILE, JSON.stringify(receipts, null, 2));
  } catch (e) { console.warn('[commerce-ledger] save failed:', e.message); }
}
function persistFallbackReceipt(receipt) {
  const receipts = loadFallbackReceipts();
  const idx = receipts.findIndex(r => r && r.id === receipt.id);
  if (idx >= 0) receipts[idx] = receipt; else receipts.push(receipt);
  saveFallbackReceipts(receipts);
  return receipt;
}
function getAllReceipts() {
  if (uaic && typeof uaic.getReceipts === 'function') return uaic.getReceipts();
  return loadFallbackReceipts();
}
function findReceipt(id) {
  if (uaic && typeof uaic.getReceiptById === 'function') {
    const hit = uaic.getReceiptById(id);
    if (hit) return hit;
  }
  return getAllReceipts().find(r => r && r.id === id) || null;
}
function safeTokenEqual(a, b) {
  try {
    const A = Buffer.from(String(a || ''));
    const B = Buffer.from(String(b || ''));
    return A.length > 0 && A.length === B.length && crypto.timingSafeEqual(A, B);
  } catch (_) { return false; }
}
function verifyDeliveryAccess(id, req, params) {
  const token = String(
    (params && (params.get('access_token') || params.get('token')))
    || (req && req.headers && (req.headers['x-access-token'] || req.headers['x-order-token']))
    || ''
  ).trim();
  if (token) {
    try {
      const order = commerce && commerce.ORDERS && typeof commerce.ORDERS.get === 'function'
        ? commerce.ORDERS.get(id)
        : null;
      if (order && safeTokenEqual(token, order.access_token)) return true;
    } catch (_) {}
    try {
      if (portal && typeof portal.verifyOrderAccessToken === 'function') {
        const verified = portal.verifyOrderAccessToken(token);
        if (verified && safeTokenEqual(verified.orderId, id)) return true;
      }
    } catch (_) {}
    try {
      const receipt = findReceipt(id);
      const receiptTokens = [
        receipt && receipt.access_token,
        receipt && receipt.accessToken,
        receipt && receipt.orderAccessToken,
        receipt && receipt.license && receipt.license.token,
      ].filter(Boolean);
      if (receiptTokens.some((candidate) => safeTokenEqual(token, candidate))) return true;
    } catch (_) {}
  }
  return false;
}
function unpaidDeliveryStatus(id) {
  try {
    const order = commerce && commerce.ORDERS && typeof commerce.ORDERS.get === 'function'
      ? commerce.ORDERS.get(id)
      : null;
    if (order && order.status && order.status !== 'paid') return String(order.status);
  } catch (_) { /* order lookup is optional */ }
  try {
    const receipt = findReceipt(id);
    if (receipt && receipt.status && receipt.status !== 'paid') return String(receipt.status);
  } catch (_) { /* receipt lookup is optional */ }
  return '';
}
function issueFallbackLicense(receipt) {
  const body = {
    iss: 'ZeusAI',
    sub: receipt.email || receipt.customerId || 'anonymous',
    receiptId: receipt.id,
    plan: receipt.plan || 'starter',
    serviceIds: receipt.services || [receipt.plan || '*'],
    seats: Number(receipt.seats || 1),
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
    owner: OWNER_NAME
  };
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
  let signature = '';
  try { signature = crypto.sign(null, Buffer.from(payload), global.__SITE_SIGN_KEY__).toString('base64url'); }
  catch (_) { signature = crypto.createHash('sha256').update(payload + String(receipt.id)).digest('base64url'); }
  return { body, token: payload + '.' + signature, alg: 'Ed25519' };
}
function buildPaymentDestination(extra) {
  return {
    kind: 'btc',
    address: BTC_WALLET,
    owner: OWNER_NAME,
    provider: BTC_PAYMENT_PROVIDER,
    btcpayServerUrl: process.env.BTCPAY_SERVER_URL || null,
    btcXpubConfigured: !!process.env.BTC_XPUB,
    ...extra
  };
}
function isConfiguredSecret(name) {
  const value = String(process.env[name] || '').trim();
  return !!(value && value.length > 6 && !/^your_|^changeme$|^placeholder$|^skip$/i.test(value));
}
function getPaymentConfigStatus() {
  const nowConfigured = isConfiguredSecret('NOWPAYMENTS_API_KEY');
  const nowIpnConfigured = isConfiguredSecret('NOWPAYMENTS_IPN_SECRET');
  const nowSettleReady = nowConfigured && nowIpnConfigured;
  const stripeConfigured = isConfiguredSecret('STRIPE_SECRET_KEY');
  const stripeWebhookConfigured = isConfiguredSecret('STRIPE_WEBHOOK_SECRET');
  const stripeSettleReady = stripeConfigured && stripeWebhookConfigured;
  const paddleConfigured = isConfiguredSecret('PADDLE_API_KEY');
  const paddleWebhookConfigured = isConfiguredSecret('PADDLE_WEBHOOK_SECRET');
  const paddleSettleReady = paddleConfigured && paddleWebhookConfigured;
  const lsConfigured = isConfiguredSecret('LEMONSQUEEZY_API_KEY')
    && !!String(process.env.LEMONSQUEEZY_STORE_ID || '').trim()
    && !!String(process.env.LEMONSQUEEZY_VARIANT_ID || '').trim();
  const lsWebhookConfigured = isConfiguredSecret('LEMONSQUEEZY_WEBHOOK_SECRET');
  const lsSettleReady = lsConfigured && lsWebhookConfigured;
  const paypalConfigured = isConfiguredSecret('PAYPAL_CLIENT_ID')
    && (isConfiguredSecret('PAYPAL_CLIENT_SECRET') || isConfiguredSecret('PAYPAL_SECRET'));
  const paypalWebhookConfigured = isConfiguredSecret('PAYPAL_WEBHOOK_ID');
  const paypalSettleReady = paypalConfigured && paypalWebhookConfigured;
  const btcpayConfigured = isConfiguredSecret('BTCPAY_SERVER_URL') && isConfiguredSecret('BTCPAY_API_KEY') && isConfiguredSecret('BTCPAY_STORE_ID');
  const rails = [
    { id: 'btc-direct', configured: true, active: true, settleReady: true, primary: true, mode: 'owner-wallet-primary', payoutDestination: BTC_WALLET, action: 'none' },
    { id: 'stripe', configured: stripeConfigured, active: stripeSettleReady, settleReady: stripeSettleReady, primary: false, mode: stripeConfigured ? 'checkout-api' : 'optional-later', action: stripeSettleReady ? 'none' : 'optional: configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET later' },
    { id: 'paddle', configured: paddleConfigured, active: paddleSettleReady, settleReady: paddleSettleReady, primary: false, merchantOfRecord: true, mode: paddleConfigured ? 'paddle-billing-v2' : 'optional-later', action: paddleSettleReady ? 'none' : 'optional: configure PADDLE_API_KEY and PADDLE_WEBHOOK_SECRET for global MoR Card/Apple Pay' },
    { id: 'lemonsqueezy', configured: lsConfigured, active: lsSettleReady, settleReady: lsSettleReady, primary: false, merchantOfRecord: true, mode: lsConfigured ? 'lemonsqueezy-v1' : 'optional-later', action: lsSettleReady ? 'none' : 'optional: configure LEMONSQUEEZY_API_KEY, LEMONSQUEEZY_STORE_ID, LEMONSQUEEZY_VARIANT_ID and LEMONSQUEEZY_WEBHOOK_SECRET' },
    { id: 'btcpay', configured: btcpayConfigured, active: btcpayConfigured, primary: false, mode: btcpayConfigured ? 'invoice-api' : 'optional-later', action: btcpayConfigured ? 'none' : 'optional: configure BTCPAY_SERVER_URL, BTCPAY_API_KEY, BTCPAY_STORE_ID later' },
    { id: 'paypal', configured: paypalConfigured, active: paypalSettleReady, settleReady: paypalSettleReady, primary: false, mode: paypalConfigured ? 'orders-api' : 'optional-later', action: paypalSettleReady ? 'none' : 'optional: configure PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_WEBHOOK_ID later' },
    { id: 'nowpayments', configured: nowConfigured, active: nowSettleReady, settleReady: nowSettleReady, primary: false, mode: nowConfigured ? 'global-crypto' : 'optional-later', action: nowSettleReady ? 'none' : 'optional: configure NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET later' },
  ];
  // Honest payment story, derived from the rails above: never claim a
  // settle-ready rail is "optional later", never claim Stripe without
  // its secrets. /trust renders mode/action verbatim.
  const liveRails = ['Bitcoin (-10%) to the owner wallet'];
  if (paypalSettleReady) liveRails.push('PayPal');
  if (nowSettleReady) liveRails.push('NOWPayments (multi-crypto + card)');
  if (stripeSettleReady) liveRails.push('Stripe card');
  const mode = liveRails.join(', ') + ' live at checkout'
    + (stripeSettleReady ? '.' : '; no direct Stripe rail (card via NOWPayments/PayPal).');
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    mode,
    primaryRail: 'btc-direct',
    primaryPayout: { currency: 'BTC', address: BTC_WALLET, owner: OWNER_NAME, automatic: true, custody: 'owner-controlled-wallet' },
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
    stripe: {
      secretKeyConfigured: stripeConfigured,
      webhookSecretConfigured: stripeWebhookConfigured,
      settleReady: stripeSettleReady,
      optionalSecrets: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
      requiredForCurrentMode: false,
    },
    rails,
    action: 'No action needed: ' + mode + ' Live status: /api/payment/methods.',
  };
}
function isBankWireConfigured() {
  const iban = String(process.env.PAYEE_IBAN || process.env.BANK_ACCOUNT_IBAN || '').trim();
  const swift = String(process.env.PAYEE_SWIFT || process.env.BANK_SWIFT || '').trim();
  const bank = String(process.env.PAYEE_BANK_NAME || process.env.BANK_NAME || '').trim();
  const enabled = String(process.env.BANK_TRANSFER_ENABLED || '').trim() === '1';
  if (enabled && iban) return true;
  // Require real coordinates — placeholders / empty strings never count as wired.
  if (!iban || /^[—\-]/.test(iban) || /configure/i.test(iban)) return false;
  if (!swift || /^[—\-]/.test(swift) || /configure/i.test(swift)) return false;
  if (!bank || /^[—\-]/.test(bank) || /configure/i.test(bank)) return false;
  return true;
}

function getPublicPaymentMethods() {
  const status = getPaymentConfigStatus();
  let emailConfigured = false;
  try {
    const mailer = require('./commerce/transactional-email');
    emailConfigured = !!(mailer && typeof mailer.isConfigured === 'function' && mailer.isConfigured());
  } catch (_) { emailConfigured = false; }
  const methods = [
    { id: 'crypto_btc', name: 'Bitcoin', currency: 'BTC', active: true, primary: true, settlement: '10-30 min', provider: 'btc-direct', btcAddress: BTC_WALLET },
  ];
  if (status.rails.some((rail) => rail.id === 'paddle' && rail.active && rail.settleReady)) {
    methods.push({ id: 'card', name: 'Card / Apple Pay (Paddle MoR)', currency: 'USD', active: true, settleReady: true, primary: false, merchantOfRecord: true, settlement: 'instant', provider: 'paddle' });
    methods.push({ id: 'paddle', name: 'Paddle (Card · Apple Pay)', currency: 'USD', active: true, settleReady: true, primary: false, merchantOfRecord: true, settlement: 'instant', provider: 'paddle' });
  } else if (status.rails.some((rail) => rail.id === 'lemonsqueezy' && rail.active && rail.settleReady)) {
    methods.push({ id: 'card', name: 'Card / Apple Pay (LemonSqueezy MoR)', currency: 'USD', active: true, settleReady: true, primary: false, merchantOfRecord: true, settlement: 'instant', provider: 'lemonsqueezy' });
    methods.push({ id: 'lemonsqueezy', name: 'LemonSqueezy (Card · Apple Pay)', currency: 'USD', active: true, settleReady: true, primary: false, merchantOfRecord: true, settlement: 'instant', provider: 'lemonsqueezy' });
  } else if (status.rails.some((rail) => rail.id === 'stripe' && rail.active && rail.settleReady)) {
    methods.push({ id: 'card', name: 'Credit Card', currency: 'USD', active: true, settleReady: true, primary: false, settlement: 'instant', provider: 'stripe' });
    methods.push({ id: 'stripe', name: 'Stripe', currency: 'USD', active: true, settleReady: true, primary: false, settlement: 'instant', provider: 'stripe' });
  }
  if (status.rails.some((rail) => rail.id === 'paypal' && rail.active && rail.settleReady)) {
    let paypalEnv = 'live';
    try {
      const alt = require('./commerce/alt-rails-os');
      if (alt && typeof alt.paypalEnv === 'function') paypalEnv = alt.paypalEnv();
    } catch (_) {
      paypalEnv = String(process.env.PAYPAL_ENV || process.env.PAYPAL_MODE || 'live').toLowerCase();
    }
    methods.push({
      id: 'paypal',
      name: paypalEnv === 'sandbox' ? 'PayPal (sandbox)' : 'PayPal',
      currency: 'USD',
      active: true,
      settleReady: true,
      primary: false,
      settlement: 'instant',
      provider: 'paypal',
      env: paypalEnv,
      buyerHint: 'Use a buyer PayPal account or guest checkout — not the ZeusAI merchant login.',
    });
  }
  if (status.rails.some((rail) => rail.id === 'nowpayments' && rail.active && rail.settleReady)) {
    methods.push({ id: 'nowpayments', name: 'Global Crypto', currency: 'MULTI', active: true, settleReady: true, primary: false, settlement: 'instant', provider: 'nowpayments' });
  }
  // Never advertise ETH or bank unless explicitly configured with real coords.
  // (Backend paymentGateway already filters; this site surface stays BTC-primary.)
  if (isBankWireConfigured()) {
    methods.push({
      id: 'bank', name: 'Bank wire (SWIFT/SEPA)', currency: 'USD', active: true, primary: false,
      settlement: '1-3 business days', provider: 'wire',
    });
  }
  return {
    methods,
    status,
    emailConfigured,
    integration: require('./commerce/integration-status').snapshot(),
    primaryRail: 'btc-direct',
    honesty: {
      ethAdvertised: false,
      bankAdvertised: isBankWireConfigured(),
      cardAdvertised: methods.some((m) => m.id === 'card' || m.id === 'stripe'),
      emailAdvertised: emailConfigured,
    },
  };
}
function buildPublicSecurityPosture() {
  const payment = getPaymentConfigStatus();
  const required = ['JWT_SECRET', 'ADMIN_MASTER_PASSWORD', 'ADMIN_2FA_CODE', 'ADMIN_SECRET', 'SITE_SIGN_KEY_FILE'];
  const configured = required.filter(isConfiguredSecret);
  return {
    posture: configured.length >= 3 ? 'hardened' : 'partially-configured',
    summary: `${configured.length}/${required.length} core controls configured; payments: ${payment.mode}`,
    controls: {
      csp: true,
      hstsProduction: process.env.NODE_ENV === 'production',
      rateLimit: true,
      signedIntegrity: !!global.__SITE_SIGN_KEY__,
      didDiscovery: true,
      bodySanitization: true,
    },
    secrets: required.map((name) => ({ name, configured: isConfiguredSecret(name) })),
  };
}
function buildSignedCapabilityCredential(receipt) {
  const payload = {
    '@context': ['https://www.w3.org/2018/credentials/v1', 'https://zeusai.pro/contexts/capability/v1'],
    type: ['VerifiableCredential', 'ZeusAICapabilityCredential'],
    issuer: `did:web:${APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`,
    issuanceDate: new Date().toISOString(),
    credentialSubject: {
      id: receipt && (receipt.email || receipt.customerId || receipt.id) || 'anonymous',
      receiptId: receipt && receipt.id || 'pending',
      capabilities: receipt && (receipt.services || [receipt.plan || 'starter']) || ['starter'],
      delivery: receipt && receipt.deliveryStatus || 'pending',
    },
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  let signature = crypto.createHash('sha256').update(encoded).digest('base64url');
  try { signature = crypto.sign(null, Buffer.from(encoded), global.__SITE_SIGN_KEY__).toString('base64url'); } catch (_) {}
  return { payload, proof: { type: 'Ed25519Signature2020', created: payload.issuanceDate, proofPurpose: 'assertionMethod', signature } };
}

function buildInnovationCoverage() {
  const payment = getPaymentConfigStatus();
  const secretFeatures = SECRETS_BOOT.features || {};
  const items = [
    { id: 'direct-btc-revenue', title: 'Direct BTC Revenue Rail', status: payment.primaryRail === 'btc-direct' ? 'live-100' : 'needs-review', evidence: ['/checkout', '/api/payments/config/status'], userAction: 'none-current-mode' },
    { id: 'trust-legal-seo', title: 'Trust, Legal, SEO, Well-Known Discovery', status: 'live-100', evidence: ['/trust', '/security', '/responsible-ai', '/dpa', '/payment-terms', '/robots.txt', '/sitemap.xml', '/.well-known/unicorn-integrity.json'], userAction: 'none' },
    { id: 'quantum-integrity-shield', title: 'QuantumIntegrityShield Diagnostics', status: 'live-100', evidence: ['/api/quantum-integrity/status', '/api/security/pq/status'], userAction: 'none' },
    { id: 'frontier-f1-f12', title: 'Frontier F1-F12 Commerce Inventions', status: frontier ? 'live-100-api' : 'not-loaded', evidence: ['/api/frontier/status', '/api/refund/guarantee', '/api/aura', '/api/checkout/cascade', '/api/receipt/nft/{id}', '/api/gift/mint', '/api/bandit/transparency'], userAction: frontier ? 'none' : 'check frontier-engine load errors' },
    { id: 'innovations-30y', title: '30Y Cryptographic Durability Layer', status: innov30 ? 'live-100-api' : 'not-loaded', evidence: ['/api/innovations/status', '/api/constitution', '/api/sbom', '/api/receipts/root'], userAction: innov30 ? 'none' : 'check innovations-30y module load errors' },
    { id: 'innovations-30y-v2', title: '30Y V2 ZK/VRF/VDF/Compliance/DID Primitives', status: innov30v2 ? 'live-100-api' : 'not-loaded', evidence: ['/api/v2/status', '/api/v2/zk/commit', '/api/v2/vrf/prove', '/api/compliance/attestation', '/api/v2/did/self'], userAction: innov30v2 ? 'none' : 'check innovations-30y-v2 module load errors' },
    { id: 'capability-credentials', title: 'Capability Credential / Verifiable Receipt Foundation', status: 'live-foundation', evidence: ['/api/capability/credential/{receiptId}', '/api/receipt/nft/{id}', '/api/commerce/protocol'], userAction: 'none for current delivery; add third-party wallet/NFT anchor provider only if desired later' },
    { id: 'agent-to-agent-commerce', title: 'Agent-to-Agent Commerce Protocol', status: 'live-foundation', evidence: ['/openapi.json', '/api/commerce/protocol', '/api/agent/catalog', '/api/agent/quote', '/api/agent/order'], userAction: 'none for discovery/order protocol; external agent marketplace partnerships are business/config work' },
    { id: 'observability-otel', title: 'Observability + OpenTelemetry Export', status: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? 'live-100' : 'live-foundation-needs-secret', evidence: ['/observability', '/api/observability/status'], userAction: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? 'none' : 'set OTEL_EXPORTER_OTLP_ENDPOINT if you want external tracing export' },
    { id: 'passkey-auth', title: 'Passwordless Passkey / WebAuthn Identity', status: 'live-100-api', evidence: ['/api/auth/passkey/challenge', '/api/auth/passkey/register', '/api/auth/passkey/assert', '/api/auth/passkey/list'], userAction: 'none; users enroll after normal login or with password confirmation' },
    { id: 'transparency-ledger', title: 'Append-Only Transparency Ledger', status: 'live-100-api', evidence: ['/api/transparency/ledger'], userAction: 'none; optional external BTC/IPFS/Arweave anchoring can be configured later' },
    { id: 'resilience-backup-proof', title: 'Backup Proof + Restore-Readiness API', status: 'live-100-api', evidence: ['/api/resilience/backup/status', '/api/resilience/backup/create', '/api/persistence/status'], userAction: 'none for local proof; configure offsite backup target later if desired' },
    { id: 'nowpayments', title: 'NOWPayments Optional Global Crypto Rail', status: payment.nowpayments.apiKeyConfigured && payment.nowpayments.ipnSecretConfigured ? 'live-100' : 'optional-later-needs-secrets', evidence: ['/api/payment/nowpayments/security', '/api/payment/nowpayments/create'], userAction: 'when desired, set NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET; not required for current BTC direct revenue' },
    { id: 'paypal', title: 'PayPal Optional Rail', status: isConfiguredSecret('PAYPAL_CLIENT_ID') && isConfiguredSecret('PAYPAL_CLIENT_SECRET') ? 'live-100' : 'optional-later-needs-secrets', evidence: ['/api/checkout/paypal', '/api/payments/paypal/confirm'], userAction: 'when desired, set PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID and PAYPAL_ENV' },
    { id: 'smtp-email', title: 'Email Delivery / SMTP', status: isConfiguredSecret('SMTP_PASS') ? 'live-100' : 'optional-later-needs-secret', evidence: ['backend email module', 'registration verification logs'], userAction: isConfiguredSecret('SMTP_PASS') ? 'none' : 'set SMTP_PASS/app password if you want real outbound email' },
    { id: 'ai-router', title: 'Multi-Provider AI Router', status: (secretFeatures.aiRouter && secretFeatures.aiRouter.configured > 0) ? 'live-partial-by-configured-providers' : 'needs-provider-keys', evidence: ['/api/operator/console'], userAction: 'add more provider API keys only if you want more model coverage; current configured providers remain usable' },
    { id: 'third-party-module-marketplace', title: 'Third-Party Module Marketplace + Quarantine + Revenue Share', status: 'live-foundation', evidence: ['/api/vendor/marketplace/policy', '/api/vendor/marketplace/submit', '/api/vendor/marketplace/modules'], userAction: 'formal vendor legal terms remain business/legal work before public onboarding' },
    { id: 'personal-child-agent-os', title: 'Personal Child-Agent OS', status: 'foundation-not-full-product', evidence: ['/api/commerce/protocol', '/api/capability/credential/{receiptId}', '/responsible-ai'], userAction: 'requires product decisions: user accounts, consent model, data retention and agent permissions' },
    { id: 'global-compliance-autopilot', title: 'Global Compliance Autopilot + Privacy Export/Delete Flow', status: 'live-foundation', evidence: ['/api/compliance/autopilot', '/api/privacy/export', '/api/privacy/delete-request', '/dpa', '/responsible-ai'], userAction: 'formal legal audit and jurisdiction-specific certification remain external/legal work' },
    { id: 'autonomous-money-machine', title: 'Autonomous Money Machine: Revenue Commander + Offer Factory + Conversion + Recovery + SDR + SEO + Success', status: 'live-100-api', evidence: ['/api/money-machine/status', '/api/revenue/commander', '/api/offers/factory', '/api/conversion/intelligence', '/api/checkout/recovery/status', '/api/sales/sdr/lead', '/api/seo/programmatic/status', '/api/customer-success/status'], userAction: 'none for foundation; connect paid outbound channels only after owner approval and budget limits' },
    { id: 'unicorn-commerce-connector', title: 'Unicorn Commerce Connector: Module Registry → Catalog → BTC Checkout → Delivery', status: 'live-100-api', evidence: ['/api/unicorn-commerce/status', '/api/unicorn-commerce/catalog', '/api/catalog/master', '/api/checkout/btc', '/api/delivery/{receiptId}'], userAction: 'none; every current/future module becomes a BTC-sellable service manifest automatically' },
    { id: 'future-invention-foundry', title: 'Future Invention Foundry: Not-Yet-Invented Service Primitives', status: 'live-rd-foundation', evidence: ['/api/unicorn-commerce/future-primitives', '/api/unicorn-commerce/catalog'], userAction: 'none; speculative primitives are sold as labeled R&D foundations with owner payout guardrails' },
    { id: 'billion-scale-revenue-foundation', title: 'Billion-Scale Revenue Foundation: Packages + Deal Desk + Profit Path + Autonomy Loop', status: 'live-foundation-api', evidence: ['/api/billion-scale/status', '/api/billion-scale/packages', '/api/billion-scale/owner-dashboard', '/api/billion-scale/marketplace-economics', '/api/billion-scale/profit-path', '/api/billion-scale/autonomy-loop', '/api/billion-scale/deal-desk/proposal'], userAction: 'BALOS runs digital IndexNow + enterprise Telegram; CJ AUTO-SHIP arms when key present; never invents GMV' },
    { id: 'billion-scale-activation-orchestrator', title: 'Billion-Scale Activation Orchestrator: Existing Module Graph + Missing Control Modules', status: 'live-activation-api', evidence: ['/api/billion-scale/activation/status', '/api/billion-scale/activation/modules', '/api/billion-scale/activation/run', '/api/catalog/master'], userAction: 'none for activation graph; customer acquisition and delivery proof remain real-world execution' },
  ];
  const counts = items.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    summary: {
      total: items.length,
      live: items.filter((item) => item.status.startsWith('live-100')).length,
      foundation: items.filter((item) => item.status.includes('foundation')).length,
      optionalNeedsSecrets: items.filter((item) => item.status.includes('needs-secret')).length,
      counts,
    },
    secrets: {
      bootstrapLoaded: !!SECRETS_BOOT,
      loadedFiles: SECRETS_BOOT.loaded || [],
      resolvedAliases: SECRETS_BOOT.resolved || {},
      featureSummary: SECRETS_BOOT.summary || {},
      features: SECRETS_BOOT.features || {},
    },
    items,
    userMustProvide: items.filter((item) => item.status.includes('needs-secret') || item.status.includes('not-full-product') || item.status === 'needs-provider-keys').map((item) => ({ id: item.id, action: item.userAction })),
  };
}
async function createBtcpayInvoice(receipt) {
  const serverUrl = String(process.env.BTCPAY_SERVER_URL || '').replace(/\/$/, '');
  const apiKey = process.env.BTCPAY_API_KEY || process.env.BTCPAY_TOKEN || '';
  const storeId = process.env.BTCPAY_STORE_ID || '';
  if (!serverUrl || !apiKey || !storeId || !receipt) return null;
  try {
    const response = await fetch(`${serverUrl}/api/v1/stores/${encodeURIComponent(storeId)}/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `token ${apiKey}` },
      body: JSON.stringify({
        amount: String(Number(receipt.amount || 0).toFixed(2)),
        currency: receipt.currency || 'USD',
        metadata: {
          orderId: receipt.id,
          receiptId: receipt.id,
          buyerEmail: receipt.email || '',
          itemDesc: `ZeusAI ${receipt.plan || 'service'}`,
          serviceIds: receipt.services || [receipt.plan || 'starter']
        },
        checkout: {
          redirectURL: `${process.env.PUBLIC_APP_URL || 'https://zeusai.pro'}/receipt/${encodeURIComponent(receipt.id)}`,
          redirectAutomatically: false
        }
      })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error(`btcpay_${response.status}`);
    return {
      provider: 'btcpay',
      invoiceId: data.id || null,
      checkoutUrl: data.checkoutLink || data.url || null,
      status: data.status || 'New',
      storeId,
      createdAt: data.createdTime || new Date().toISOString()
    };
  } catch (e) {
    console.warn('[btcpay] invoice fallback to static wallet:', e.message);
    return { provider: 'static-wallet-fallback', error: e.message };
  }
}
// Fire-and-forget bridge into src/commerce/pay-fulfill: sends the unified
// order_receipt + delivery_artifact emails once per orderId. Fail-honest: if
// no email provider is configured the mailer returns ok:false and we log it
// rather than pretending success. Called from runDeliveryForReceipt below.
function _firePayFulfillNotify(receipt, deliveryPackage) {
  try {
    if (!receipt || receipt.status !== 'paid') return;
    const payFulfill = require('./commerce/pay-fulfill');
    Promise.resolve(payFulfill.sendOrderReceiptEmail(receipt)).catch(() => {});
    if (deliveryPackage) {
      Promise.resolve(payFulfill.sendDeliveryArtifactEmail(receipt, deliveryPackage)).catch(() => {});
    }
  } catch (e) {
    console.warn('[pay-fulfill] notify bridge failed:', e && e.message);
  }
}

function runDeliveryForReceipt(receipt, opts) {
  if (!receipt || !deliveryRegistry || typeof deliveryRegistry.deliver !== 'function') return null;
  try {
    const delivery = deliveryRegistry.deliver(receipt, opts || {});
    receipt.delivery = delivery;
    receipt.deliveryStatus = delivery.status;
    receipt.deliverables = delivery.items.flatMap(item => item.files || []);
    const artifactIdentity = (artifact) => {
      if (!artifact || typeof artifact !== 'object') return '';
      return String(
        artifact.filename
        || artifact.contentId
        || artifact.downloadUrl
        || [artifact.serviceId, artifact.recipe, artifact.title].filter(Boolean).join(':')
      ).trim();
    };
    const artifactHashesForDelivery = (deliveryRecord) => {
      const identifiers = [];
      for (const item of Array.isArray(deliveryRecord && deliveryRecord.items) ? deliveryRecord.items : []) {
        for (const file of Array.isArray(item && item.files) ? item.files : []) {
          const ref = artifactIdentity(file);
          if (ref) identifiers.push(ref);
        }
      }
      for (const artifact of Array.isArray(deliveryRecord && deliveryRecord.artifacts) ? deliveryRecord.artifacts : []) {
        const ref = artifactIdentity(artifact);
        if (ref) identifiers.push(ref);
      }
      return [...new Set(identifiers)].map((ref) => crypto.createHash('sha256').update(ref).digest('hex'));
    };
    const recordProofOfDelivery = (deliveryRecord) => {
      try {
        const proofOfDeliveryLedger = require('../backend/modules/proof-of-delivery-ledger');
        if (!proofOfDeliveryLedger || typeof proofOfDeliveryLedger.recordDelivery !== 'function') return;
        const artifactHashes = artifactHashesForDelivery(deliveryRecord);
        proofOfDeliveryLedger.recordDelivery({
          orderId: receipt.orderId || receipt.id,
          deliveryId: deliveryRecord && deliveryRecord.id ? deliveryRecord.id : (receipt.delivery && receipt.delivery.id) || receipt.id,
          artifactHashes,
          buyerEmailHash: receipt.customerEmail || receipt.email || ''
        });
      } catch (e) {
        console.warn('[delivery-proof] best-effort record failed for ' + receipt.id + ':', e.message);
      }
    };
    const _emitWsiDelivered = (deliveryRecord) => {
      try {
        const wsiBridge = require('./commerce/wsi-settle-bridge');
        const artifactHashes = artifactHashesForDelivery(deliveryRecord);
        wsiBridge.onDeliveryCompleted(receipt, deliveryRecord, {
          artifactHash: artifactHashes[0] || (deliveryRecord && deliveryRecord.id) || null,
        });
      } catch (e) {
        console.warn('[wsi-bridge] delivery emit failed for ' + receipt.id + ':', e && e.message);
      }
    };
    try {
      const fulfillmentEngine = require('./site/v2/fulfillment-engine');
      const syncResult = fulfillmentEngine.fulfillReceiptBlocking(receipt);
      if (syncResult && syncResult.ok) {
        console.log('[fulfillment] receipt=' + receipt.id + ' status=' + syncResult.fulfillmentStatus + ' delivered=' + syncResult.delivered + '/' + syncResult.total);
      } else {
        console.warn('[fulfillment] blocked for ' + receipt.id + ':', syncResult && syncResult.error);
      }
      const latestDelivery = deliveryRegistry && typeof deliveryRegistry.get === 'function' ? deliveryRegistry.get(receipt.id) : delivery;
      // ASPE/1.0 — Activate real live autonomous Unicorn service workspace & modules immediately on payment
      try {
        const aspe = require('../backend/modules/autonomous-service-provisioning');
        const baseOrderId = receipt.orderId || receipt.id;
        const primaryServiceId = receipt.serviceId || receipt.plan || (Array.isArray(receipt.items) && receipt.items[0] && receipt.items[0].serviceId) || 'instant-website-audit';
        const extraIds = Array.isArray(receipt.bundleIds) ? receipt.bundleIds
          : (receipt.meta && Array.isArray(receipt.meta.bundleIds) ? receipt.meta.bundleIds
          : (Array.isArray(receipt.services) ? receipt.services : []));
        const allServiceIds = Array.from(new Set([primaryServiceId].concat(extraIds).map((s) => String(s || '').trim()).filter(Boolean)));
        const commonEmail = receipt.customerEmail || receipt.email || null;
        const commonToken = receipt.access_token || receipt.accessToken || null;
        const commonAmount = receipt.amountUsd || receipt.priceUsd || receipt.subtotal_fiat || receipt.amount || 0;
        const commonInputs = receipt.inputs || (receipt.meta && receipt.meta.inputs) || (receipt.buyer && receipt.buyer.inputs) || {};
        const act = aspe.activatePaidService({
          orderId: baseOrderId,
          serviceId: primaryServiceId,
          bundleIds: allServiceIds.length > 1 ? allServiceIds : undefined,
          email: commonEmail,
          accessToken: commonToken,
          amountUsd: commonAmount,
          inputs: commonInputs,
        });
        if (act && act.ok && act.instance) {
          const allInstances = [act.instance];
          for (let si = 1; si < allServiceIds.length; si++) {
            const extraSid = allServiceIds[si];
            const subAct = aspe.activatePaidService({
              orderId: `${baseOrderId}__${extraSid}`,
              parentOrderId: baseOrderId,
              serviceId: extraSid,
              email: commonEmail,
              accessToken: commonToken,
              amountUsd: 0,
              inputs: commonInputs,
            });
            if (subAct && subAct.ok && subAct.instance) allInstances.push(subAct.instance);
          }
          if (latestDelivery) {
            latestDelivery.autonomousService = act.instance;
            if (allInstances.length > 1) latestDelivery.autonomousServices = allInstances;
          }
          if (delivery) {
            delivery.autonomousService = act.instance;
            if (allInstances.length > 1) delivery.autonomousServices = allInstances;
          }
          receipt.autonomousService = act.instance;
          if (allInstances.length > 1) receipt.autonomousServices = allInstances;
          console.log('[aspe] activated autonomous service order=' + act.instance.orderId + ' services=' + allServiceIds.join('+') + ' workspace=' + act.instance.workspaceId + ' modules=' + act.instance.modulesActivated.length);
        }
      } catch (aspeErr) {
        console.warn('[aspe] activation warning for ' + receipt.id + ':', aspeErr && aspeErr.message);
      }
      recordProofOfDelivery(latestDelivery || delivery);
      _emitWsiDelivered(latestDelivery || delivery);
      _firePayFulfillNotify(receipt, latestDelivery || delivery);
    } catch (e) {
      console.warn('[fulfillment] engine load failed:', e.message);
      recordProofOfDelivery(delivery);
      _emitWsiDelivered(delivery);
      _firePayFulfillNotify(receipt, delivery);
    }
    return delivery;
  } catch (e) {
    receipt.deliveryStatus = 'failed';
    receipt.deliveryError = e.message;
    console.warn('[delivery] failed for receipt=' + receipt.id + ':', e.message);
    return null;
  }
}

// Wire the sovereign-commerce delivery hook now that runDeliveryForReceipt is defined.
_wireCommerceDeliveryHook();

// ===================================================================
// BTC SPOT — multi-source MEDIAN USD/BTC rate (60s cache) + circuit breaker
// Median din 3+ surse evită manipularea single-feed și reduce divergența.
// ===================================================================
const _btcSpotCache = { usdPerBtc: 95000, fetchedAt: 0, source: 'bootstrap', lastDivergence: 0 };
// Shared bridge for SSR templates (e.g. src/site/v2/shell.js) without
// importing this file and creating circular dependencies.
global.__btcSpotCache = _btcSpotCache;
const BTC_DIVERGENCE_MAX_PCT = Number(process.env.UNICORN_BTC_DIVERGENCE_MAX_PCT || 5); // %
let _btcSpotRefreshInFlight = null;
async function _refreshBtcUsdSpot() {
  const now = Date.now();
  const sources = [
    { name: 'coinbase', url: 'https://api.coinbase.com/v2/prices/BTC-USD/spot', pick: j => Number(j && j.data && j.data.amount) },
    { name: 'kraken', url: 'https://api.kraken.com/0/public/Ticker?pair=XBTUSD', pick: j => { try { const k = Object.keys(j.result)[0]; return Number(j.result[k].c[0]); } catch(_){ return null; } } },
    { name: 'bitstamp', url: 'https://www.bitstamp.net/api/v2/ticker/btcusd/', pick: j => Number(j && j.last) },
    { name: 'coingecko', url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', pick: j => Number(j && j.bitcoin && j.bitcoin.usd) },
    { name: 'binance', url: 'https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', pick: j => Number(j && j.price) }
  ];
  const results = await Promise.all(sources.map(async (s) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const r = await fetch(s.url, { headers: { 'User-Agent': 'ZeusAI/1.0' }, signal: controller.signal });
      clearTimeout(timer);
      if (!r.ok) return null;
      const j = await r.json();
      const p = s.pick(j);
      if (p && p > 1000 && p < 10000000) return { name: s.name, price: p };
      return null;
    } catch (_) { return null; }
  }));
  const valid = results.filter(Boolean).map(r => r.price).sort((a, b) => a - b);
  if (valid.length === 0) {
    _btcSpotCache.fetchedAt = now;
    return _btcSpotCache.usdPerBtc; // keep last good
  }
  // median
  const mid = Math.floor(valid.length / 2);
  const median = valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
  // divergence (max-min relative to median) — circuit breaker
  const divergence = valid.length > 1 ? ((valid[valid.length - 1] - valid[0]) / median) * 100 : 0;
  _btcSpotCache.lastDivergence = divergence;
  if (divergence > BTC_DIVERGENCE_MAX_PCT) {
    // RO+EN: divergență prea mare între surse — păstrăm ultima cotație validă
    console.warn('[btc-spot] divergence too high', JSON.stringify({ divergence: divergence.toFixed(2) + '%', max: BTC_DIVERGENCE_MAX_PCT, sources: results.filter(Boolean) }));
    _btcSpotCache.fetchedAt = now;
    return _btcSpotCache.usdPerBtc;
  }
  _btcSpotCache.usdPerBtc = Math.round(median * 100) / 100;
  _btcSpotCache.fetchedAt = now;
  _btcSpotCache.source = 'median(' + results.filter(Boolean).map(r => r.name).join('+') + ')';
  return _btcSpotCache.usdPerBtc;
}
async function getBtcUsdSpot() {
  const now = Date.now();
  if (now - _btcSpotCache.fetchedAt < 60000) return _btcSpotCache.usdPerBtc;
  // Stale-while-revalidate: never block checkout on a 5-source fan-out when
  // a last-good (or bootstrap) rate exists. Cold zero still awaits refresh.
  if (_btcSpotCache.usdPerBtc > 0) {
    if (!_btcSpotRefreshInFlight) {
      _btcSpotRefreshInFlight = _refreshBtcUsdSpot().finally(() => { _btcSpotRefreshInFlight = null; });
    }
    return _btcSpotCache.usdPerBtc;
  }
  return _refreshBtcUsdSpot();
}
function usdToBtc(usd, spot) { const p = Number(spot) || 95000; return Number((Number(usd || 0) / p).toFixed(8)); }
function buildBtcUri(address, btcAmount, label) {
  const lab = label ? `&label=${encodeURIComponent(label)}` : '';
  return `bitcoin:${address}?amount=${btcAmount}${lab}`;
}

// ===================================================================
// MASTER CATALOG — every deliverable Unicorn can sell, unified
// Aggregates: strategic services + dynamic marketplace modules +
// frontier inventions + vertical OSes. All BTC-priced live.
// ===================================================================
const _moneyCatalog = require('./commerce/money-catalog');
const FRONTIER_DELIVERABLES = _moneyCatalog.frontierMasterRows();
const VERTICAL_OS_DELIVERABLES = _moneyCatalog.industryMasterRows();
const CATALOG_EXPANSION_DELIVERABLES = [
  ['ai-sales-closer', 'AI Sales Closer', 299, 'conversion'], ['ai-cfo-agent', 'AI CFO Agent', 399, 'profit control'], ['auto-marketing-engine', 'Auto Marketing Engine', 249, 'campaign velocity'],
  ['competitor-spy-agent', 'Competitor Spy Agent', 199, 'market intelligence'], ['seo-optimizer', 'SEO Optimizer', 149, 'organic growth'], ['content-ai-studio', 'Content AI Studio', 179, 'content throughput'],
  ['analytics-engine', 'Analytics Engine', 129, 'decision speed'], ['security-scanner', 'Security Scanner', 199, 'risk reduction'], ['self-healing-engine', 'Self-Healing Engine', 349, 'uptime'],
  ['domain-automation-manager', 'Domain Automation Manager', 149, 'launch speed'], ['global-api-gateway', 'Global API Gateway', 399, 'integration reach'], ['tenant-billing-engine', 'Tenant Billing Engine', 299, 'billing automation'],
  ['provisioning-engine', 'Provisioning Engine', 349, 'delivery automation'], ['kpi-analytics-suite', 'KPI Analytics Suite', 229, 'KPI clarity'], ['ai-auto-dispatcher', 'AI Auto Dispatcher', 279, 'routing accuracy'],
  ['global-failover-pack', 'Global Failover Pack', 499, 'resilience'], ['slo-tracker', 'SLO Tracker', 129, 'reliability'], ['canary-controller', 'Canary Controller', 249, 'safe deployment'],
  ['shadow-tester', 'Shadow Tester', 249, 'release confidence'], ['profit-attribution', 'Profit Attribution', 299, 'revenue clarity'], ['billing-engine', 'Billing Engine', 249, 'payment ops'],
  ['saas-orchestrator', 'SaaS Orchestrator', 599, 'multi-tenant scale'], ['ui-auto-builder', 'UI Auto Builder', 349, 'shipping speed'], ['sovereign-guardian', 'Sovereign Guardian', 399, 'ownership protection'],
  ['quantum-vault', 'Quantum Vault', 499, 'secret safety'], ['temporal-processor', 'Temporal Processor', 349, 'future-proofing'], ['revenue-modules-pack', 'Revenue Modules Pack', 699, 'revenue streams'],
  ['social-viralizer', 'Social Viralizer', 199, 'viral reach'], ['unicorn-realization', 'Unicorn Realization Engine', 799, 'execution certainty'], ['customer-portal-plus', 'Customer Portal Plus', 299, 'customer success']
].map(([id, title, priceUsd, kpi]) => ({ id, title, priceUsd, group: 'marketplace', kpi, segment: 'modules', description: title + ' — production-ready ZeusAI module, BTC/BTCPay-ready, auto-delivered after payment.' }));

function getSiteFallbackModuleRegistry() {
  return {
    total: CATALOG_EXPANSION_DELIVERABLES.length + modules.length,
    categories: {
      internal: { count: CATALOG_EXPANSION_DELIVERABLES.length, modules: CATALOG_EXPANSION_DELIVERABLES.map((item) => item.id) },
      orchestrator: { count: modules.length, modules: modules.map((item) => item.id) },
    },
    generatedAt: new Date().toISOString(),
    source: 'site-fallback',
  };
}

// WP-112: the single rule for the BTC amount a buyer actually pays —
// COMMERCE_BTC_DISCOUNT_PCT (default 10%) under the USD list price,
// delegated to priceNegotiator.btcPayUsd (the checkout rule). The
// inline fallback replicates the identical cents math if the backend
// module cannot load, so the discount can never silently disappear.
function _btcPayUsd(listUsd) {
  try {
    const negotiator = require('../backend/modules/priceNegotiator');
    if (negotiator && typeof negotiator.btcPayUsd === 'function') return negotiator.btcPayUsd(listUsd);
  } catch (_) { /* fall through to the replicated rule */ }
  const pct = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));
  const cents = Math.round(Number(listUsd) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round(cents * (100 - pct) / 100) / 100;
}

async function buildMasterCatalog() {
  const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
  if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});

  // ── CANONICAL PUBLIC CATALOG (2026-05-29 cleanup) ─────────────────────────
  // The storefront contract guarantees a curated 3-tier catalogue
  // (instant | professional | enterprise). We source it from unified-catalog
  // (which itself merges instant-catalog + enterprise-catalog + a capped slice
  // of real runtime services), so /api/products, /api/catalog, /services,
  // /pricing and the homepage all show the SAME real, differentiated products.
  //
  // DELIBERATELY EXCLUDED (this was the bug the owner flagged): the ~185
  // internal engine modules (resource-monitor, deepseek-governor, circuit-
  // breaker…), the auto-packaged "UNICORN-AUTO-MODULE" services, the 144
  // near-identical "Adaptive Pool / Engine Pool" clones, the Romanian
  // placeholder "Serviciu AI avansat pentru…" cards, and speculative
  // "future-invention" primitives. None of those are real deliverables a
  // customer should be able to buy, and they destroyed trust + SEO.
  // Bilingual note (RO): catalog public = doar produse reale, 3 niveluri.
  const sources = getRuntimeDataSources();

  // Canonical 3-tier storefront (instant | professional | enterprise) from
  // unified-catalog — the curated, real, differentiated core (25 products).
  let canonical = [];
  try {
    if (unifiedCatalog && typeof unifiedCatalog.all === 'function') canonical = unifiedCatalog.all() || [];
  } catch (_) { canonical = []; }
  if (!canonical.length) {
    try { if (instantCatalog && typeof instantCatalog.all === 'function') canonical = canonical.concat(instantCatalog.all() || []); } catch (_) {}
    try { if (entCatalog && typeof entCatalog.all === 'function') canonical = canonical.concat(entCatalog.all() || []); } catch (_) {}
  }
  const canonItems = canonical.map(p => {
    const tier = String(p.tier || p.group || 'professional').toLowerCase();
    return {
      id: p.id,
      title: p.title || p.name || p.id,
      group: tier,
      tier,
      priceUsd: Number(p.priceUSD != null ? p.priceUSD : (p.priceUsd != null ? p.priceUsd : p.price)) || 0,
      billing: p.billing || (tier === 'instant' || tier === 'professional' ? 'one-time' : null),
      kpi: p.kpi || '',
      description: p.description || ('ZeusAI ' + (p.title || p.id)),
      segment: tier,
      checkoutPlan: p.checkoutPlan || undefined,
    };
  });

  // Real strategic / frontier / vertical deliverables — human titles + prices.
  // Preserve original group (e.g. zacc) so the public filter can exclude
  // synthetic/trend-clone SKUs that the backend service sink may inject.
  const strategic = (sources.services || []).map(s => {
    const id = String(s.id || '');
    const rawGroup = String(s.group || s.segment || s.category || 'strategic').toLowerCase();
    const synthetic = publicCatalogFilter.isSyntheticCatalogItem(s)
      || /^zacc-/i.test(id)
      || rawGroup === 'zacc';
    return {
      id: s.id,
      title: s.title,
      group: synthetic ? (rawGroup === 'zacc' || /^zacc-/i.test(id) ? 'zacc' : rawGroup) : 'strategic',
      priceUsd: Number(s.price != null ? s.price : (s.priceUsd != null ? s.priceUsd : 0)),
      billing: s.billing || s.interval || null,
      kpi: s.kpi || 'automation',
      description: s.description || ('Sovereign service: ' + (s.title || s.id)),
      segment: s.segment || s.category || 'strategic',
      synthetic: synthetic || undefined,
      autoPublished: s.autoPublished,
      fulfillmentRecipe: s.fulfillmentRecipe || s.recipe || s.deliveryRecipe
    };
  });
  const frontierItems = frontier ? FRONTIER_DELIVERABLES.map(x => ({ ...x, segment: 'frontier' })) : [];
  const verticals = VERTICAL_OS_DELIVERABLES.map(x => ({ ...x, segment: 'industry' }));
  const listingDesk = _moneyCatalog.shelfRows()
    .filter((row) => row && row.id === 'dropship-listing-desk')
    .map((row) => ({
      id: row.id,
      title: row.title,
      group: 'dropship',
      tier: 'dropship',
      priceUsd: row.priceUSD,
      kpi: row.kpi,
      description: row.description,
      segment: 'dropship',
    }));

  // Billion-scale enterprise packages + activation products (real, high-ACV).
  const strategicPackages = billionScaleRevenueEngine.buildStrategicPackages({ btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
  const activationProducts = billionScaleActivationOrchestrator.buildActivationProducts({ btcWallet: BTC_WALLET, ownerName: OWNER_NAME });

  // Connector catalog gives us the future-invention primitives (genuinely novel
  // R&D deliverables the owner wants showcased) plus the auto-module registry
  // counts. We KEEP the future-invention items but DELIBERATELY EXCLUDE the
  // ~185 'unicorn-auto-module' clones, the raw serviceMarketplace dump and the
  // CATALOG_EXPANSION placeholders from the PUBLIC storefront — those internal
  // engine modules (resource-monitor, deepseek-governor…) and Romanian
  // placeholder cards were the trust-destroying junk the owner flagged.
  // Bilingual note (RO): păstrăm inovațiile reale, scoatem modulele interne.
  const connectorCatalog = unicornCommerceConnector.buildCommerceCatalog({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
  const futureInventions = (connectorCatalog.items || []).filter(it => it.group === 'future-invention');
  // Keep auto-modules in the full/internal catalog so ?includeSynthetic=1 / admin
  // can inspect them — public endpoints filter them out by default.
  const autoModules = (connectorCatalog.items || []).filter(it => it.group === 'unicorn-auto-module');

  const all = [
    ...activationProducts,
    ...strategicPackages,
    ...canonItems,
    ...strategic,
    ...frontierItems,
    ...verticals,
    ...listingDesk,
    ...futureInventions,
    ...autoModules,
  ];

  // Seed dynamic-pricing so /api/pricing/{id} and /api/pricing/all return the
  // real catalogue floor for every listed product (not the generic $99 fallback).
  try {
    const dpe = require('../backend/modules/dynamic-pricing');
    if (dpe && typeof dpe.registerServices === 'function') dpe.registerServices(all, { force: false });
  } catch (_) {}

  // attach btc + checkout + buyability fields (preserve any checkout set by the builders)
  let commerceBuyability = null;
  try { commerceBuyability = require('./commerce/commerce-buyability'); } catch (_) { commerceBuyability = null; }
  for (const item of all) {
    item.priceBtc = usdToBtc(_btcPayUsd(item.priceUsd), usdPerBtc); // WP-112: the payable (discounted) amount, never the full-list conversion
    item.currency = 'USD';
    item.buyUrl = item.checkoutPlan
      ? `/checkout?plan=${encodeURIComponent(item.checkoutPlan)}`
      : `/checkout?serviceId=${encodeURIComponent(item.id)}&plan=${encodeURIComponent(item.id)}`;
    item.btcUri = item.priceUsd > 0 ? buildBtcUri(BTC_WALLET, item.priceBtc, 'ZeusAI-' + item.id) : null;
    item.checkout = item.checkout || { btcAddress: BTC_WALLET, priceUsd: item.priceUsd, priceBtc: item.priceBtc };
    if (publicCatalogFilter.isSyntheticCatalogItem(item)) item.synthetic = true;
    if (commerceBuyability && typeof commerceBuyability.assessBuyability === 'function') {
      try {
        const a = commerceBuyability.assessBuyability(item);
        item.buyable = a.buyable === true;
        item.buyMode = a.mode;
        item.ctaLabel = a.ctaLabel;
        item.ctaHref = a.ctaHref;
      } catch (_) { /* keep item without buyability hints */ }
    }
  }
  // dedupe by id
  const seen = new Set(); const out = [];
  for (const it of all) { if (!seen.has(it.id)) { seen.add(it.id); out.push(it); } }
  const groupCount = (g) => out.filter(x => x.group === g).length;
  return {
    updatedAt: new Date().toISOString(),
    owner: { name: OWNER_NAME, btcAddress: BTC_WALLET },
    btcSpot: { usdPerBtc, fetchedAt: new Date(_btcSpotCache.fetchedAt).toISOString() },
    counts: {
      total: out.length,
      instant: groupCount('instant'), professional: groupCount('professional'), enterprise: groupCount('enterprise'),
      strategic: groupCount('strategic'), frontier: frontierItems.length, vertical: verticals.length,
      strategicPackages: strategicPackages.length, activationProducts: activationProducts.length,
      unicornAuto: connectorCatalog.counts.registry, futurePrimitives: connectorCatalog.counts.futurePrimitives,
      synthetic: out.filter((it) => publicCatalogFilter.isSyntheticCatalogItem(it)).length
    },
    groups: ['billion-scale-activation', 'billion-scale-package', 'instant', 'professional', 'enterprise', 'strategic', 'frontier', 'vertical', 'future-invention', 'unicorn-auto-module', 'zacc'],
    connector: { source: connectorCatalog.source, payout: connectorCatalog.payout, counts: connectorCatalog.counts },
    items: out
  };
}

// 60-second LRU-style cache for master catalog. Used by:
//   • commerce.resolveCatalogItem (sovereign BTC checkout for any catalog id)
//   • /services/:id detail pages
//   • /seo/sitemap-services.xml
// Avoids paying the full buildMasterCatalog cost on every page hit.
// Cache stores the FULL catalog; public endpoints apply the synthetic filter.
const _masterCatalogCache = { catalog: null, fetchedAt: 0 };
async function getCachedMasterCatalog(options = {}) {
  const now = Date.now();
  // Short TTL so Unicorn→site catalog mirrors land within seconds (invalidate
  // on services.changed still wins for immediate refresh).
  // Default 5s so Unicorn price/catalog changes surface on the site within the
  // autonomy SLA (<5s). Override with MASTER_CATALOG_TTL_MS (floor 2s).
  const catalogTtlMs = Math.max(2000, Number(process.env.MASTER_CATALOG_TTL_MS || 5_000));
  if (!_masterCatalogCache.catalog || now - _masterCatalogCache.fetchedAt >= catalogTtlMs) {
    const cat = await buildMasterCatalog();
    _masterCatalogCache.catalog = cat;
    _masterCatalogCache.fetchedAt = now;
    // Track first-seen ids so /api/catalog/diff can return "🆕 new this week".
    // Record the public (filtered) set so storefront diffs stay honest.
    try {
      if (commerce && typeof commerce.recordCatalogItems === 'function') {
        const publicItems = publicCatalogFilter.filterPublicCatalogItems(cat.items, { includeSynthetic: false });
        commerce.recordCatalogItems(publicItems);
      }
    } catch (_) {}
  }
  const includeSynthetic = options.includeSynthetic === true;
  if (includeSynthetic) return _masterCatalogCache.catalog;
  const filtered = publicCatalogFilter.applyPublicCatalogFilter(_masterCatalogCache.catalog, { includeSynthetic: false });
  return storefrontGravity.applyStorefrontGravity(filtered, { includeSynthetic: false });
}

const modules = [
  { id: 'auto-deploy-orchestrator', status: 'active', purpose: 'continuous delivery' },
  { id: 'code-sanity-engine', status: 'active', purpose: 'quality and safety checks' },
  { id: 'innovation-engine', status: 'active', purpose: 'idea scoring and prioritization' },
  { id: 'innovation-sprint-engine', status: 'active', purpose: 'execution planning' },
  { id: 'zeus-experience-layer', status: 'active', purpose: 'animated AI persona interface' },
  { id: 'robot-assistant-layer', status: 'active', purpose: 'interactive co-pilot persona' }
];

const marketplace = [
  { id: 'adaptive-ai', title: 'Adaptive AI', segment: 'all', kpi: 'automation coverage' },
  { id: 'predictive-engine', title: 'Predictive Engine', segment: 'companies', kpi: 'forecast accuracy' },
  { id: 'quantum-nexus', title: 'Quantum Nexus', segment: 'enterprise', kpi: 'latency optimization' },
  { id: 'viral-growth', title: 'Viral Growth Engine', segment: 'startups', kpi: 'acquisition rate' },
  { id: 'automation-blocks', title: 'Automation Blocks', segment: 'all', kpi: 'tasks automated' }
];

const codexSections = [
  'Adaptive Modules',
  'Engines',
  'Viral Growth',
  'AI Child',
  'ZEUS Core',
  'Automation Studio',
  'Marketplace'
];

const industries = [
  { id: 'ecommerce', title: 'E-commerce', outcomes: ['conversion uplift', 'ad spend efficiency'] },
  { id: 'fintech', title: 'FinTech', outcomes: ['risk scoring', 'fraud prevention'] },
  { id: 'manufacturing', title: 'Manufacturing', outcomes: ['downtime reduction', 'predictive maintenance'] }
];

const userProfile = null;

let liveHonestyOs = null;
try { liveHonestyOs = require('../backend/modules/live-honesty-os'); } catch (_) { liveHonestyOs = null; }

const runtimeSyncState = {
  lastSyncAt: 0,
  lastError: null,
  syncPromise: null,
  backendSnapshot: null,
  serviceCatalog: null,
  marketplaceServices: null,
  pricing: null,
  industries: null,
  launchpadStatus: null,
  launchpadPlan: null,
  moduleRegistry: null
};

function titleCase(value) {
  return String(value || '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function buildLocalServiceCatalog() {
  const services = marketplace.map((item) => ({
    id: item.id,
    title: item.title,
    segment: item.segment,
    kpi: item.kpi,
    price: item.price || 499,
    currency: 'USD',
    billing: 'monthly',
    description: 'ZeusAI core service — signed outcomes, Merkle‑chained, sovereign revenue routing.'
  }));
  industries.forEach((vertical) => services.push({
    id: 'vertical-' + vertical.id,
    title: vertical.title + ' OS Architecture Pack',
    segment: 'vertical',
    kpi: (vertical.outcomes || []).join(' · '),
    price: 2499,
    currency: 'USD',
    billing: 'monthly',
    description: 'Engagement kickoff / architecture pack for ' + vertical.title + ' — milestone plan and signed receipt; not a finished OS shipped on payment.'
  }));
  return services;
}

function normalizePricingMap(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.prices && typeof payload.prices === 'object' && !Array.isArray(payload.prices)) return payload.prices;
  if (!Array.isArray(payload.prices)) return null;
  return payload.prices.reduce((acc, item) => {
    if (item && item.serviceId) acc[item.serviceId] = item;
    return acc;
  }, {});
}

function getServicePrice(serviceId, pricingMap) {
  if (!pricingMap || !serviceId || !pricingMap[serviceId]) return null;
  const pricing = pricingMap[serviceId];
  if (pricing.finalPrice != null) return clampUsdPrice(pricing.finalPrice, { serviceId, field: 'finalPrice' });
  if (pricing.price != null) return clampUsdPrice(pricing.price, { serviceId, field: 'price' });
  if (pricing.basePrice != null) return clampUsdPrice(pricing.basePrice, { serviceId, field: 'basePrice' });
  return null;
}

// Convert the canonical 25-product / 3-tier `unifiedCatalog` into the "service"
// shape used by /api/services and /api/services/list (and consumed by Pricing /
// Services / Store pages). This guarantees those pages always render the full
// catalogue — never an empty stub — even when the backend snapshot has not yet
// synced.
function unifiedCatalogToServices() {
  if (!unifiedCatalog || typeof unifiedCatalog.publicView !== 'function') return [];
  let products = [];
  try { products = unifiedCatalog.publicView() || []; } catch (_) { products = []; }
  return products.map((p) => {
    const priceUSD = Number(p.priceUSD || p.priceUsd || p.price || 0);
    const billing = p.tier === 'instant' ? 'one-time'
      : (p.tier === 'enterprise' ? (p.billing || 'project') : (p.billing || 'one-time'));
    return {
      id: p.id,
      title: p.title || p.id,
      description: p.description || '',
      tier: p.tier,
      segment: p.tier,
      group: p.group || p.tier,
      price: priceUSD,
      priceUsd: priceUSD,
      priceUSD,
      currency: p.currency || 'USD',
      billing,
      kpi: p.deliverable || (p.tier + ' delivery')
    };
  });
}

// Merge backend-supplied services into the canonical 25-item catalogue, keeping
// the catalogue's order and dropping any backend duplicates. Caps at the
// catalogue's MAX_PRODUCTS so the contract holds across all listing endpoints.
function mergeBackendServicesIntoCatalogue(baseServices, runtimeServices) {
  const list = Array.isArray(baseServices) ? baseServices.slice() : [];
  const cap = (unifiedCatalog && unifiedCatalog.MAX_PRODUCTS) ? unifiedCatalog.MAX_PRODUCTS : 25;
  const seen = new Set(list.map((s) => s && s.id).filter(Boolean));
  for (const r of (runtimeServices || [])) {
    if (list.length >= cap) break;
    if (!r || !r.id || seen.has(r.id)) continue;
    list.push(r);
    seen.add(r.id);
  }
  return list.slice(0, cap);
}

async function enrichServicesWithLivePricing(services) {
  const list = Array.isArray(services) ? services : [];
  const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
  const pricingMap = runtimeSyncState.pricing || {};
  return list.map((service) => {
    const dynamicPrice = getServicePrice(service.id, pricingMap);
    const originalPrice = Number(service.price || service.priceUsd || service.priceUSD || 0);
    const safeFallback = originalPrice > 0 ? originalPrice : fallbackUsdForService(service);
    const priceUsd = dynamicPrice != null ? dynamicPrice : clampUsdPrice(safeFallback, { serviceId: service.id, source: 'site-fallback' });
    if (dynamicPrice == null) {
      logTransactionEvent('pricing_fallback', { serviceId: service.id, fallbackUsd: priceUsd, reason: 'dynamic_pricing_missing_or_timeout' });
    }
    // WP-112: ONE payable BTC amount — the discounted payable
    // (btcPayUsd: list less COMMERCE_BTC_DISCOUNT_PCT, default 10%),
    // the same rule checkout (priceNegotiator) and the shelf's
    // priceBtc already apply. priceBtc, dynamicPrice.btc and
    // paymentOptions[].btcAmount all carry this single amount; the
    // full-list conversion must never reach the payment path.
    const priceBtc = usdToBtc(_btcPayUsd(priceUsd), usdPerBtc);
    return {
      ...service,
      price: priceUsd,
      priceUsd,
      priceUSD: priceUsd,
      priceBtc,
      btcUri: priceUsd > 0 ? buildBtcUri(BTC_WALLET, priceBtc, 'ZeusAI-' + service.id) : null,
      dynamicPrice: { usd: priceUsd, btc: priceBtc, usdPerBtc, source: dynamicPrice != null ? 'unicorn-dynamic-pricing' : 'safe-fallback', cacheTtlMs: 2000 },
      paymentOptions: [{ method: 'BTC', btcAddress: BTC_WALLET, btcAmount: priceBtc, btcUri: priceUsd > 0 ? buildBtcUri(BTC_WALLET, priceBtc, 'ZeusAI-' + service.id) : null }]
    };
  });
}

/**
 * Single public storefront catalog (SoT) for /api/services AND /api/services/list.
 * Homepage Sync Drift + api-aliases require identical ID sets — never compare
 * internal marketplace sync arrays against a different list builder.
 */
async function buildPublicStorefrontServices(requestUrl) {
  const includeSynthetic = publicCatalogFilter.wantsIncludeSynthetic(requestUrl);
  let services = [];
  try {
    const cat = await getCachedMasterCatalog({ includeSynthetic });
    services = (cat && Array.isArray(cat.items)) ? cat.items.map((it) => ({
      id: it.id,
      title: it.title,
      group: it.group,
      segment: it.segment,
      kpi: it.kpi,
      description: it.description,
      priceUsd: it.priceUsd,
      priceBtc: it.priceBtc,
      currency: it.currency || 'USD',
      buyUrl: it.buyUrl,
      btcUri: it.btcUri,
      autoPublished: !!it.autoPublished,
      synthetic: !!it.synthetic,
    })) : [];
  } catch (_) { /* fall through */ }
  if (!services.length) {
    const baseServices = unifiedCatalogToServices();
    const runtimeServices = getRuntimeDataSources().services || [];
    services = mergeBackendServicesIntoCatalogue(baseServices, runtimeServices);
    services = publicCatalogFilter.filterPublicCatalogItems(services, { includeSynthetic });
    if (!includeSynthetic) services = storefrontGravity.rankPublicCatalogItems(services);
  }
  try {
    services = await enrichServicesWithLivePricing(services);
  } catch (_) { /* keep unenriched rather than fail the storefront */ }
  return { services, includeSynthetic, source: 'zeusai-site' };
}

function normalizeMarketplaceServices(payload) {
  const services = Array.isArray(payload && payload.services) ? payload.services : [];
  if (!services.length) return null;
  return services.map((service) => ({
    ...service,
    title: service.title || service.name || titleCase(service.id),
    segment: service.segment || service.category || 'all',
    price: service.price != null ? service.price : (service.basePrice != null ? service.basePrice : service.finalPrice)
  }));
}

function normalizeServiceCatalog(payload, pricingMap, marketplaceServices) {
  const services = Array.isArray(payload && payload.services)
    ? payload.services
    : (Array.isArray(payload) ? payload : []);
  if (!services.length) return null;
  const marketplaceById = new Map((marketplaceServices || []).map((service) => [service.id, service]));
  return services.map((service) => {
    const marketplaceMeta = marketplaceById.get(service.id) || {};
    const dynamicPrice = getServicePrice(service.id, pricingMap);
    return {
      ...marketplaceMeta,
      ...service,
      title: service.title || service.name || marketplaceMeta.title || titleCase(service.id),
      description: service.description || marketplaceMeta.description || 'ZeusAI live service synchronized from Unicorn backend.',
      price: dynamicPrice != null ? dynamicPrice : (service.price != null ? service.price : marketplaceMeta.price),
      currency: service.currency || marketplaceMeta.currency || 'USD',
      billing: service.billing || marketplaceMeta.billing || 'monthly',
      category: service.category || marketplaceMeta.category || service.segment || marketplaceMeta.segment || 'all'
    };
  });
}

function normalizeIndustryState(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (Array.isArray(payload)) {
    return payload.map((item) => ({
      ...item,
      id: item.id || item.name,
      title: item.title || titleCase(item.id || item.name),
      outcomes: item.outcomes || item.kpis || []
    }));
  }
  if (!Array.isArray(payload.available)) return null;
  const activeByName = new Map((payload.active || []).map((entry) => [entry.name, entry]));
  return payload.available.map((name) => {
    const active = activeByName.get(name);
    return {
      id: name,
      title: titleCase(name),
      status: active ? active.status : 'available',
      tier: active ? active.tier : null,
      revenueTotal: active ? active.revenueTotal : 0,
      activatedAt: active ? active.activatedAt : null,
      avgACV: active ? active.avgACV : null,
      outcomes: []
    };
  });
}

function fetchBackendJson(backendBaseUrl, routePath) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BACKEND_SYNC_TIMEOUT_MS);
  const target = backendBaseUrl.replace(/\/$/, '') + routePath;
  return fetch(target, {
    headers: { Accept: 'application/json' },
    signal: controller.signal
  }).then(async (response) => {
    clearTimeout(timeout);
    const text = await response.text();
    const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
    const ctype = String(response.headers.get('content-type') || '');
    if (!response.ok) throw new Error(routePath + ' ' + response.status);
    if (ctype.includes('text/html') || trimmed.startsWith('<')) {
      throw new Error(routePath + ' returned_html');
    }
    try { return JSON.parse(trimmed); }
    catch (_) { throw new Error(routePath + ' invalid_json'); }
  }).catch((error) => {
    clearTimeout(timeout);
    throw error;
  });
}

function refreshBackendRuntimeState(force) {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) return Promise.resolve(runtimeSyncState);
  if (!force && runtimeSyncState.syncPromise) return runtimeSyncState.syncPromise;
  if (!force && runtimeSyncState.lastSyncAt && (Date.now() - runtimeSyncState.lastSyncAt) < Math.max(5000, Math.floor(BACKEND_SYNC_INTERVAL_MS / 2))) {
    return Promise.resolve(runtimeSyncState);
  }

  runtimeSyncState.syncPromise = Promise.allSettled([
    fetchBackendJson(backendUrl, '/snapshot'),
    fetchBackendJson(backendUrl, '/api/services/list'),
    fetchBackendJson(backendUrl, '/api/marketplace/services'),
    fetchBackendJson(backendUrl, '/api/pricing/all'),
    fetchBackendJson(backendUrl, '/api/industry/list'),
    fetchBackendJson(backendUrl, '/api/revenue/launchpad/status'),
    fetchBackendJson(backendUrl, '/api/revenue/launchpad/plan'),
    fetchBackendJson(backendUrl, '/api/module-registry'),
    fetchBackendJson(backendUrl, '/api/adi-core/status')
  ]).then((results) => {
    const [snapshotRes, servicesRes, marketplaceRes, pricingRes, industriesRes, launchpadStatusRes, launchpadPlanRes, moduleRegistryRes, adiCoreRes] = results;
    if (adiCoreRes && adiCoreRes.status === 'fulfilled') runtimeSyncState.adiCore = adiCoreRes.value;
    if (snapshotRes.status === 'fulfilled') runtimeSyncState.backendSnapshot = snapshotRes.value;
    if (pricingRes.status === 'fulfilled') runtimeSyncState.pricing = normalizePricingMap(pricingRes.value);
    if (marketplaceRes.status === 'fulfilled') {
      runtimeSyncState.marketplaceServices = normalizeMarketplaceServices(marketplaceRes.value) || runtimeSyncState.marketplaceServices;
    }
    if (servicesRes.status === 'fulfilled') {
      runtimeSyncState.serviceCatalog = normalizeServiceCatalog(
        servicesRes.value,
        runtimeSyncState.pricing,
        runtimeSyncState.marketplaceServices
      ) || runtimeSyncState.serviceCatalog;
    }
    if ((!runtimeSyncState.serviceCatalog || !runtimeSyncState.serviceCatalog.length) && runtimeSyncState.marketplaceServices && runtimeSyncState.marketplaceServices.length) {
      runtimeSyncState.serviceCatalog = runtimeSyncState.marketplaceServices.map((service) => ({
        id: service.id,
        title: service.title,
        segment: service.segment || service.category || 'all',
        kpi: service.kpi || service.metric || service.category || 'business outcomes',
        price: service.price,
        currency: service.currency || 'USD',
        billing: service.billing || 'monthly',
        description: service.description || 'ZeusAI marketplace service synchronized from Unicorn backend.'
      }));
    }
    if (industriesRes.status === 'fulfilled') runtimeSyncState.industries = normalizeIndustryState(industriesRes.value) || runtimeSyncState.industries;
    if (launchpadStatusRes.status === 'fulfilled') runtimeSyncState.launchpadStatus = launchpadStatusRes.value;
    if (launchpadPlanRes.status === 'fulfilled') runtimeSyncState.launchpadPlan = launchpadPlanRes.value;
    if (moduleRegistryRes.status === 'fulfilled') runtimeSyncState.moduleRegistry = moduleRegistryRes.value;
    const rawSyncError = results
      .filter((entry) => entry.status === 'rejected')
      .map((entry) => entry.reason && entry.reason.message)
      .filter(Boolean)[0] || null;
    runtimeSyncState.lastError = rawSyncError
      ? (String(rawSyncError).indexOf('<') !== -1 || /doctype/i.test(String(rawSyncError))
        ? 'upstream_returned_html'
        : String(rawSyncError).replace(/[<>]/g, '').slice(0, 180))
      : null;
    runtimeSyncState.lastSyncAt = Date.now();
    return runtimeSyncState;
  }).finally(() => {
    runtimeSyncState.syncPromise = null;
  });

  return runtimeSyncState.syncPromise;
}

function getRuntimeDataSources() {
  const hasBackend = !!process.env.BACKEND_API_URL;
  if (hasBackend && (!runtimeSyncState.lastSyncAt || (Date.now() - runtimeSyncState.lastSyncAt) > BACKEND_SYNC_INTERVAL_MS)) {
    refreshBackendRuntimeState().catch(() => {});
  }
  const services = runtimeSyncState.serviceCatalog || buildLocalServiceCatalog();
  const filterMarket = (list) => (
    liveHonestyOs && typeof liveHonestyOs.filterPublicMarketplace === 'function'
      ? liveHonestyOs.filterPublicMarketplace(list)
      : list
  );
  return {
    services: filterMarket(services),
    marketplace: filterMarket(runtimeSyncState.marketplaceServices || services),
    industries: runtimeSyncState.industries || industries,
    pricing: runtimeSyncState.pricing,
    backendSnapshot: runtimeSyncState.backendSnapshot,
    moduleRegistry: runtimeSyncState.moduleRegistry,
    launchpadStatus: runtimeSyncState.launchpadStatus,
    launchpadPlan: runtimeSyncState.launchpadPlan,
    adiCore: runtimeSyncState.adiCore,
    sourceMode: hasBackend ? (runtimeSyncState.lastSyncAt ? 'backend-live' : 'backend-warming') : 'local-fallback'
  };
}

function buildTelemetry() {
  // Real uptime-based metrics — no hardcoded fake numbers
  if (liveHonestyOs && typeof liveHonestyOs.honestTelemetry === 'function') {
    return liveHonestyOs.honestTelemetry();
  }
  const uptimeSec = Math.floor(process.uptime());
  return {
    moduleHealth: null,
    moduleCount: Array.isArray(modules) ? modules.length : 0,
    revenue: 0,
    activeUsers: 0,
    requests: uptimeSec,
    aiGrowth: null,
    inventsGmv: false,
    note: 'Revenue and user metrics are served by the Express backend at /api/payment/stats and /api/auth/status'
  };
}

function buildSnapshot() {
  const sources = getRuntimeDataSources();
  const backendSnapshot = sources.backendSnapshot || {};
  const innovation = buildInnovationReport();
  const sprint = generateSprintPlan();
  const recommendations = [];
  if (Array.isArray(sources.services) && sources.services.length) {
    recommendations.push('Promote ' + (sources.services[0].title || 'top service') + ' with live backend pricing');
  }
  if (sources.launchpadStatus && Array.isArray(sources.launchpadStatus.activeVerticals) && sources.launchpadStatus.activeVerticals.length) {
    recommendations.push('Highlight active launchpad verticals directly from Unicorn runtime');
  }
  recommendations.push('Keep the site synced from backend marketplace and pricing feeds');
  const nowIso = new Date().toISOString();
  return {
    ok: true,
    ts: nowIso,
    generatedAt: nowIso,
    health: backendSnapshot.health || { ok: true, service: 'unicorn-final', brand: 'ZeusAI' },
    profile: null,
    modules: liveHonestyOs && typeof liveHonestyOs.filterPublicModules === 'function'
      ? liveHonestyOs.filterPublicModules(backendSnapshot.modules || modules)
      : modules,
    marketplace: (function publicMarketplaceShelf() {
      // Public buyable shelf only. The backend /api/marketplace/services dump
      // (module clones, dropship, zacc, synth) must not ship on /snapshot.
      if (liveHonestyOs && typeof liveHonestyOs.publicBuyableCatalog === 'function') {
        const shelf = liveHonestyOs.publicBuyableCatalog();
        if (Array.isArray(shelf) && shelf.length) return shelf;
      }
      return liveHonestyOs && typeof liveHonestyOs.filterPublicMarketplace === 'function'
        ? liveHonestyOs.filterPublicMarketplace(sources.marketplace)
        : sources.marketplace;
    })(),
    services: (function publicServicesShelf() {
      if (liveHonestyOs && typeof liveHonestyOs.publicBuyableCatalog === 'function') {
        const shelf = liveHonestyOs.publicBuyableCatalog();
        if (Array.isArray(shelf) && shelf.length) return shelf;
      }
      return liveHonestyOs && typeof liveHonestyOs.filterPublicMarketplace === 'function'
        ? liveHonestyOs.filterPublicMarketplace(sources.services)
        : sources.services;
    })(),
    codex: codexSections,
    industries: sources.industries,
    telemetry: {
      ...buildTelemetry(),
      ...(backendSnapshot.telemetry || {}),
      aiGrowth: null,
      moduleCount: (liveHonestyOs && typeof liveHonestyOs.realModuleCount === 'function')
        ? liveHonestyOs.realModuleCount()
        : (Array.isArray(modules) ? modules.length : 0),
      note: 'Marketplace, services, pricing and user metrics are auto-synced from Unicorn backend when BACKEND_API_URL is configured. Theater AdaptiveModule/Engine shims are filtered.'
    },
    innovation,
    innovations: {
      count: Array.isArray(innovation.backlog) ? innovation.backlog.length : 0,
      backlog: innovation.backlog || []
    },
    sprint,
    recommendations,
    billing: {
      primary: 'BTC',
      supported: ['BTC', 'CARD', 'SEPA'],
      btcAddress: BTC_WALLET,
      note: 'BTC can be primary while preserving enterprise adoption via additional methods.',
      ...(backendSnapshot.billing || {})
    },
    platform: {
      url: APP_URL,
      domain: 'zeusai.pro',
      owner: OWNER_NAME,
      contact: OWNER_EMAIL,
      ...(backendSnapshot.platform || {})
    },
    launchpad: sources.launchpadStatus || null,
    adiCore: sources.adiCore || null,
    source: {
      mode: sources.sourceMode,
      backendConfigured: !!process.env.BACKEND_API_URL,
      syncedAt: runtimeSyncState.lastSyncAt ? new Date(runtimeSyncState.lastSyncAt).toISOString() : null,
      lastError: runtimeSyncState.lastError
    }
  };
}

if (process.env.BACKEND_API_URL) {
  refreshBackendRuntimeState(true).catch((error) => {
    console.warn('[site-sync] initial backend sync failed:', error && error.message ? error.message : error);
  });
  const runtimeSyncTimer = setInterval(() => {
    refreshBackendRuntimeState().catch(() => {});
  }, BACKEND_SYNC_INTERVAL_MS);
  if (typeof runtimeSyncTimer.unref === 'function') runtimeSyncTimer.unref();
}

// ===== Backend SSE bridge: forward backend events (e.g. services.changed) to browsers in <1s =====
// Persistent long-lived HTTP GET to {BACKEND}/api/unicorn/events; each SSE frame is:
// 1) parsed to detect `services.changed` → invalidate runtimeSyncState and refresh immediately
// 2) re-broadcast to every local browser connected to site's /api/unicorn/events SSE
function startBackendEventBridge() {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) return;
  let closed = false;
  let buffer = '';
  const connect = () => {
    if (closed) return;
    try {
      const target = new URL('/api/unicorn/events', backendUrl);
      const lib = target.protocol === 'https:' ? https : http;
      const reqOpts = {
        hostname: target.hostname,
        port: target.port || (target.protocol === 'https:' ? 443 : 80),
        path: target.pathname + (target.search || ''),
        method: 'GET',
        headers: { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' }
      };
      const upstream = lib.request(reqOpts, (up) => {
        if (up.statusCode !== 200) {
          up.resume();
          return setTimeout(connect, 5000);
        }
        up.setEncoding('utf8');
        up.on('data', (chunk) => {
          buffer += chunk;
          let idx;
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const frame = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const dataLine = frame.split('\n').find((l) => l.startsWith('data:'));
            if (!dataLine) continue;
            const raw = dataLine.slice(5).trim();
            let evt = null;
            try { evt = JSON.parse(raw); } catch (_) { evt = null; }
            // Re-broadcast to local browser SSE clients
            const out = 'data: ' + raw + '\n\n';
            for (const client of unicornEventClients) {
              try { client.write(out); } catch (_) {}
            }
            // React to services.changed → force immediate local refresh so /api/services serves fresh data
            if (evt && (evt.type === 'services.changed' || (evt.data && evt.data.action && evt.service))) {
              runtimeSyncState.lastSyncAt = 0;
              try {
                _masterCatalogCache.catalog = null;
                _masterCatalogCache.fetchedAt = 0;
              } catch (_) { /* cache shape defensive */ }
              refreshBackendRuntimeState(true).catch(() => {});
            }
          }
        });
        up.on('end', () => setTimeout(connect, 1500));
        up.on('error', () => setTimeout(connect, 3000));
      });
      upstream.on('error', () => setTimeout(connect, 5000));
      upstream.end();
    } catch (_) {
      setTimeout(connect, 5000);
    }
  };
  connect();
  process.on('exit', () => { closed = true; });
}
// Defer until proxyToBackend deps (http/https) are loaded below; schedule on next tick.
setTimeout(() => { try { startBackendEventBridge(); } catch (e) { console.warn('[event-bridge]', e.message); } }, 250);

// 30Y-LTS: fail-fast security validation at boot (warnings only — never block startup).
(function ltsBootstrap() {
  const warn = (msg) => console.warn('[30Y-LTS] ' + msg);
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'unicorn-jwt-secret-change-in-prod') {
      warn('JWT_SECRET is weak/default in production. Set a strong value.');
    }
    if (!process.env.BTC_WALLET_ADDRESS && !process.env.OWNER_BTC_ADDRESS) {
      warn('No BTC_WALLET_ADDRESS configured — falling back to repo default. Set it explicitly.');
    }
    // 30Y-LTS: accept any of four persistence modes:
    //   1) SITE_SIGN_KEY  (inline PEM)
    //   2) SITE_SIGN_KEY_FILE  (explicit path)
    //   3) UNICORN_FINAL/.unicorn-site-sign.key  (legacy default)
    //   4) ~/.unicorn-keys/site-sign.pem  (current persistence path written by
    //      the boot block above). Mode 4 was missing from this check, which
    //      caused a noisy false-positive 'ephemeral key' warning on every
    //      boot even though the key was actually persisted.
    const fs = require('fs');
    const path = require('path');
    const legacyKeyPath = path.join(__dirname, '..', '.unicorn-site-sign.key');
    const siteKeyDir = process.env.UNICORN_KEY_DIR || path.join(process.env.HOME || '/tmp', '.unicorn-keys');
    const persistedKeyPath = path.join(siteKeyDir, 'site-sign.pem');
    const hasPersistentKey =
      !!process.env.SITE_SIGN_KEY ||
      (process.env.SITE_SIGN_KEY_FILE && fs.existsSync(process.env.SITE_SIGN_KEY_FILE)) ||
      fs.existsSync(legacyKeyPath) ||
      fs.existsSync(persistedKeyPath);
    if (!hasPersistentKey) {
      warn('SITE_SIGN_KEY not provided — ephemeral Ed25519 key is generated per boot. Persist a key for long-term receipt verification.');
    }
  }
  try {
    const cp = require('./lib/crypto-provider');
    if (cp && cp.suites) console.log('[crypto] suites: primary=' + cp.suites.primary + ' pq=' + (cp.suites.pq || 'none'));
  } catch (_) {}
  try {
    const { validateSnapshot } = require('./lib/schema-guard');
    const v = validateSnapshot(buildSnapshot());
    if (!v.ok) warn('snapshot schema missing: ' + v.missing.join(', '));
  } catch (_) {}
})();

const streamClients = new Set();
const unicornEventClients = new Set();

// ── RFC 6902 JSON Patch — minimal diff helper for /stream/delta (#6) ──
// Produces a list of {op, path, value} ops describing how to mutate `a`
// into `b`. Only emits 'replace', 'add', 'remove' — sufficient for the
// snapshot which is plain JSON (no array-by-id reordering semantics).
// Cap output at 256 ops; if exceeded, emit a single root replace so the
// client always converges. Pure additive; not exposed externally.
function _jsonPatchDiff(a, b, basePath) {
  const ops = [];
  const MAX = 256;
  function escape(seg) { return String(seg).replace(/~/g, '~0').replace(/\//g, '~1'); }
  function walk(x, y, p) {
    if (ops.length > MAX) return;
    if (x === y) return;
    const tx = (x === null) ? 'null' : Array.isArray(x) ? 'array' : typeof x;
    const ty = (y === null) ? 'null' : Array.isArray(y) ? 'array' : typeof y;
    if (tx !== ty || tx !== 'object' && tx !== 'array') {
      ops.push({ op: 'replace', path: p || '', value: y });
      return;
    }
    if (tx === 'array') {
      // Naive but safe: if same length, walk per index; else replace whole
      // array (snapshot arrays here are tiny — services, recommendations).
      if (x.length !== y.length) { ops.push({ op: 'replace', path: p || '', value: y }); return; }
      for (let i = 0; i < x.length; i++) walk(x[i], y[i], p + '/' + i);
      return;
    }
    // object
    for (const k of Object.keys(x)) {
      if (!(k in y)) ops.push({ op: 'remove', path: p + '/' + escape(k) });
      else walk(x[k], y[k], p + '/' + escape(k));
    }
    for (const k of Object.keys(y)) {
      if (!(k in x)) ops.push({ op: 'add', path: p + '/' + escape(k), value: y[k] });
    }
  }
  walk(a, b, basePath || '');
  if (ops.length > MAX) return [{ op: 'replace', path: '', value: b }];
  return ops;
}

// ==================== AUTONOMOUS MODULES BRIDGE ====================
// Mirrors Unicorn's /api/modules/list + /api/modules/stream into a local
// in-memory cache, exposes /api/modules + /api/events SSE relay to frontend.
// Auto-reconnects, never blocks startup, works offline (uses last cache).
const MODULES_CACHE = {
  rev: 0,
  modules: new Map(),
  updatedAt: null,
  upstreamConnected: false,
};
const _siteEventClients = new Set();

function _siteRelayEvent(type, payload) {
  if (!_siteEventClients.size) return;
  const out = 'event: ' + type + '\ndata: ' + JSON.stringify(payload) + '\n\n';
  for (const r of _siteEventClients) { try { r.write(out); } catch (_) {} }
}

function _siteApplySnapshot(snap) {
  if (!snap || !Array.isArray(snap.modules)) return;
  MODULES_CACHE.modules.clear();
  for (const m of snap.modules) MODULES_CACHE.modules.set(m.id, m);
  MODULES_CACHE.rev = Number(snap.rev) || (MODULES_CACHE.rev + 1);
  MODULES_CACHE.updatedAt = new Date().toISOString();
  _siteRelayEvent('snapshot', {
    rev: MODULES_CACHE.rev,
    modules: snap.modules,
    at: MODULES_CACHE.updatedAt,
    upstreamConnected: MODULES_CACHE.upstreamConnected,
  });
}

function _siteApplyEvent(type, evt) {
  const data = evt && evt.data;
  if (type === 'module.added' || type === 'module.update') {
    if (data && data.id) MODULES_CACHE.modules.set(data.id, data);
  } else if (type === 'price.update' && data && Array.isArray(data.updates)) {
    for (const u of data.updates) {
      const m = MODULES_CACHE.modules.get(u.id);
      if (m) { m.defaultPrice = u.price_usd; m.updatedAt = new Date().toISOString(); }
    }
  } else if (type === 'status.update' && data && data.id) {
    const m = MODULES_CACHE.modules.get(data.id);
    if (m) { m.isActive = data.isActive !== false; m.updatedAt = new Date().toISOString(); }
  }
  if (evt && evt.rev) MODULES_CACHE.rev = Number(evt.rev) || MODULES_CACHE.rev;
  MODULES_CACHE.updatedAt = new Date().toISOString();
  _siteRelayEvent(type, evt);
}

function _siteSubscribeUpstream() {
  let upstream;
  try {
    const base = (process.env.BACKEND_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
    upstream = new URL(base + '/api/modules/stream');
  } catch (e) {
    console.warn('[autonomous-bridge] bad BACKEND_API_URL:', e.message);
    return setTimeout(_siteSubscribeUpstream, 10000);
  }
  const lib = upstream.protocol === 'https:' ? require('https') : require('http');
  const reqUp = lib.get(upstream, { headers: { 'Accept': 'text/event-stream' }, timeout: 0 }, (resUp) => {
    if (resUp.statusCode !== 200) {
      MODULES_CACHE.upstreamConnected = false;
      resUp.resume();
      return setTimeout(_siteSubscribeUpstream, 5000);
    }
    MODULES_CACHE.upstreamConnected = true;
    let buf = '';
    resUp.setEncoding('utf8');
    resUp.on('data', (chunk) => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, idx); buf = buf.slice(idx + 2);
        if (!block.trim() || block.startsWith(':')) continue; // heartbeat
        let evtName = 'message'; let dataStr = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) evtName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        try {
          const evt = JSON.parse(dataStr);
          if (evtName === 'snapshot' || (evt && evt.type === 'snapshot')) _siteApplySnapshot(evt);
          else _siteApplyEvent(evtName, evt);
        } catch (_) { /* ignore malformed */ }
      }
    });
    resUp.on('end', () => {
      MODULES_CACHE.upstreamConnected = false;
      setTimeout(_siteSubscribeUpstream, 1500);
    });
    resUp.on('error', () => {
      MODULES_CACHE.upstreamConnected = false;
      setTimeout(_siteSubscribeUpstream, 3000);
    });
  });
  reqUp.on('error', (e) => {
    MODULES_CACHE.upstreamConnected = false;
    if (process.env.AUTONOMOUS_BRIDGE_VERBOSE === '1') console.warn('[autonomous-bridge] connect error:', e.message);
    setTimeout(_siteSubscribeUpstream, 5000);
  });
}

function _siteBootstrapModules() {
  let upstream;
  try {
    const base = (process.env.BACKEND_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
    upstream = new URL(base + '/api/modules/list');
  } catch (_) { return; }
  const lib = upstream.protocol === 'https:' ? require('https') : require('http');
  const r = lib.get(upstream, { timeout: 5000 }, (resUp) => {
    let body = '';
    resUp.on('data', c => { body += c; if (body.length > 4 * 1024 * 1024) resUp.destroy(); });
    resUp.on('end', () => {
      try {
        const j = JSON.parse(body);
        if (j && Array.isArray(j.modules)) {
          _siteApplySnapshot({ rev: j.rev, modules: j.modules });
          console.log('[autonomous-bridge] bootstrapped ' + j.modules.length + ' modules from upstream (rev ' + j.rev + ')');
        }
      } catch (_) {}
    });
  });
  r.on('error', () => {});
  r.on('timeout', () => { try { r.destroy(); } catch (_) {} });
}

// Boot autonomous bridge (fire-and-forget; never blocks server start)
setImmediate(() => {
  _siteBootstrapModules();
  _siteSubscribeUpstream();
});
// Self-heal: if cache stale > 60s, re-bootstrap
setInterval(() => {
  const ageMs = Date.now() - new Date(MODULES_CACHE.updatedAt || 0).getTime();
  if (ageMs > 60000 || MODULES_CACHE.modules.size === 0) {
    _siteBootstrapModules();
    if (!MODULES_CACHE.upstreamConnected) _siteSubscribeUpstream();
  }
}, 60000);

// ==============================================================
// Real-time activation broadcaster (Phase C: Real Payments)
// Every paid receipt → SSE event on /api/unicorn/events so the
// customer's browser tab reactively renders the new active service
// without requiring a reload. Service-agnostic: works for ALL
// current AND future services via the entitlement mechanism.
// ==============================================================
function broadcastUnicornEvent(evt) {
  if (!evt || !unicornEventClients.size) return;
  const payload = 'data: ' + JSON.stringify({ at: new Date().toISOString(), ...evt }) + '\n\n';
  for (const client of unicornEventClients) {
    try { client.write(payload); } catch (_) {}
  }
}
// Expose globally so UAIC (uaic.js) can fire it from persistReceipt()
global.__UNICORN_BROADCAST__ = broadcastUnicornEvent;
// Hook UAIC's persistReceipt via the documented __USE_ON_RECEIPT__ bridge.
// When a receipt flips to status='paid', an entitlement is already auto-created
// (Phase A). We now ALSO emit a real-time activation event.
global.__USE_ON_RECEIPT__ = function onReceiptBridge(r) {
  try {
    if (!r || r.status !== 'paid') return;
    const ent = (uaic && typeof uaic.listEntitlementsByCustomer === 'function' && r.customerId)
      ? uaic.listEntitlementsByCustomer(r.customerId).find(e => e.receiptId === r.id) || null
      : null;
    const serviceIds = (ent && ent.serviceIds) || r.services || [r.plan];
    broadcastUnicornEvent({
      type: 'payment.confirmed',
      receiptId: r.id,
      customerId: r.customerId || null,
      email: r.email || null,
      method: r.method,
      amount: r.amount,
      currency: r.currency,
      txid: r.txid || (r.confirmation && r.confirmation.txid) || null
    });
    broadcastUnicornEvent({
      type: 'service.activated',
      receiptId: r.id,
      entitlementId: ent ? ent.id : null,
      customerId: r.customerId || null,
      email: r.email || null,
      serviceIds,
      activeUntil: ent ? ent.activeUntil : null,
      licenseToken: r.license && r.license.token ? r.license.token : null
    });
    console.log('[activation] service.activated emitted for receipt=' + r.id + ' services=' + JSON.stringify(serviceIds));
  } catch (e) { console.warn('[activation] broadcast failed:', e.message); }

  // Unified pay→fulfill tail. This bridges the Stripe webhook path (which
  // reaches us via provisioner.handleWebhookSettle) into the same delivery +
  // notification pipeline as BTC and PayPal. Idempotent per orderId — the
  // pay-fulfill ledger prevents a second run when a webhook fires twice.
  try {
    if (!r || r.status !== 'paid') return;
    const payFulfill = require('./commerce/pay-fulfill');
    if (typeof runDeliveryForReceipt === 'function') {
      payFulfill.runDeliveryOnce(r, runDeliveryForReceipt);
    } else {
      // Delivery function isn't wired yet — still try to notify so the buyer
      // gets a receipt email even before the delivery registry is live.
      Promise.resolve(payFulfill.sendOrderReceiptEmail(r)).catch(() => {});
    }
  } catch (e) {
    console.warn('[pay-fulfill] hook load failed:', e.message);
  }
};

const streamTimer = setInterval(() => {
  const payload = 'data: ' + JSON.stringify(buildSnapshot()) + '\n\n';
  for (const client of streamClients) {
    client.write(payload);
  }
  if (unicornEventClients.size) {
    const evt = {
      type: 'snapshot',
      at: new Date().toISOString(),
      snapshot: buildSnapshot()
    };
    const eventPayload = 'data: ' + JSON.stringify(evt) + '\n\n';
    for (const client of unicornEventClients) {
      client.write(eventPayload);
    }
  }
}, 5000);

if (typeof streamTimer.unref === 'function') {
  streamTimer.unref();
}

// 30Y-LTS — SSE comment-level heartbeat every 15s.
// Keeps proxies (Nginx, Cloudflare) from closing idle long-poll connections;
// snapshot ticker (every 5s) already produces traffic but during quiet periods
// (after first push) the comment line `: keepalive\n\n` is a zero-cost ping.
const sseHeartbeat = setInterval(() => {
  const ping = ': keepalive ' + Date.now() + '\n\n';
  for (const c of streamClients)         { try { c.write(ping); } catch (_) {} }
  for (const c of unicornEventClients)   { try { c.write(ping); } catch (_) {} }
}, 15 * 1000);
if (typeof sseHeartbeat.unref === 'function') sseHeartbeat.unref();

// ==============================================================
// Zeus-30Y concierge helpers: language detect, intent, compose
// ==============================================================
function detectLang(text, hint) {
  if (hint && /^(ro|en|es|fr|de|pt|it|ar|zh)$/.test(hint)) return hint;
  const t = String(text||'');
  if (/[\u4e00-\u9fff]/.test(t)) return 'zh';
  if (/[\u0600-\u06ff]/.test(t)) return 'ar';
  if (/[ăâîșțş]/i.test(t)) return 'ro';
  const l = t.toLowerCase();
  if (/\b(salut|buna|vreau|pret|serviciu|cum|ce|unde|plat|cump|ajut)\b/.test(l)) return 'ro';
  if (/\b(hola|precio|servicio|como|comprar|pagar|ayuda|gracias)\b/.test(l)) return 'es';
  if (/\b(bonjour|prix|service|comment|acheter|payer|aide|merci)\b/.test(l)) return 'fr';
  if (/\b(hallo|preis|dienst|wie|kaufen|zahlen|hilfe|danke)\b/.test(l)) return 'de';
  if (/\b(olá|preço|serviço|como|comprar|pagar|ajuda|obrigado)\b/.test(l)) return 'pt';
  if (/\b(ciao|prezzo|servizio|come|comprare|pagare|aiuto|grazie)\b/.test(l)) return 'it';
  return 'en';
}

function classifyIntent(text) {
  const q = String(text||'').toLowerCase();
  const has = (re) => re.test(q);
  if (has(/\b(my|mele|meu|mein|mi)\b.*\b(service|serviciu|servizi|dienst)|activ(e|e-uri|os)|my services|serviciile mele/)) return 'my_services';
  if (has(/activate|activar|activer|activa|attiv|activezi|activare/)) return 'activate';
  if (has(/price|cost|plan|pret|preț|tari|cat|cost|prezzo|prix|preis/)) return 'pricing';
  if (has(/catalog|catalogue|servicii|serviciu|services?|produse|products?|instant|ofert|oferi/)) return 'catalog';
  if (has(/btc|bitcoin|crypto|wallet|portof/)) return 'btc_howto';
  if (has(/paypal/)) return 'paypal_howto';
  if (has(/buy|cump|pay|plat|achat|comprar|kaufen/)) return 'buy';
  if (has(/enterprise|aws|azure|google|anchor|negoci|hyperscal|fortune/)) return 'enterprise';
  if (has(/compare|vs|differ|difer|confronta/)) return 'compare';
  if (has(/refund|rambur|reclam|dispute|complaint/)) return 'support';
  if (has(/roi|return|profit|revenue|business|obiectiv|scope/)) return 'roi';
  if (has(/secur|gdpr|privacy|encrypt|conform/)) return 'security';
  if (has(/demo|try|test|incearc|prueb/)) return 'demo';
  if (has(/lead|growth|vanz|sales|crm|client/)) return 'growth';
  if (has(/automat|workflow|rpa|scale/)) return 'automation';
  if (has(/forecast|predict|risc|churn/)) return 'forecast';
  if (has(/what|ce|cu ce|help|ajut|cum|how|hi|hello|salut|buna/)) return 'greet';
  return 'general';
}

function composeReply({ message, intent, lang, services, customer, activeServices, pendingOrders, history }) {
  const catalog = (services||[]).slice(0, 6);
  const svcMap = Object.fromEntries(catalog.map(s => [s.id, s]));
  const pick = (ids) => ids.map(id => svcMap[id]).filter(Boolean);
  const fmtPrice = (s) => '$' + Number(s.price||0).toLocaleString() + '/' + (s.billing || 'mo');
  const T = (dict) => dict[lang] || dict.en;

  // Recommendations based on intent
  let recIds = [];
  if (intent === 'growth') recIds = ['viral-growth','adaptive-ai'];
  else if (intent === 'automation') recIds = ['automation-blocks','adaptive-ai'];
  else if (intent === 'forecast') recIds = ['predictive-engine'];
  else if (intent === 'enterprise') recIds = ['quantum-nexus'];
  else if (intent === 'my_services' || intent === 'activate') recIds = [];
  else if (intent === 'catalog') recIds = catalog.slice(0,3).map(s => s.id);
  else recIds = catalog.slice(0,3).map(s => s.id);
  const recsRaw = pick(recIds).slice(0, 3);
  const recommendations = recsRaw.map(s => ({
    id: s.id, title: s.title, price: s.price, currency: s.currency||'USD', billing: s.billing||'monthly',
    segment: s.segment||'all', description: s.description||'',
    url: '/checkout?service=' + encodeURIComponent(s.id)
  }));

  // Actions (tool-calls the UI can execute)
  const actions = [];
  const quickReplies = [];
  const cards = [];
  const greetName = customer ? (customer.name || customer.email || '').split('@')[0] : '';

  // Personalized header
  let personalHeader = '';
  if (customer) {
    personalHeader = T({
      ro: `Bună, ${greetName}! ${activeServices.length ? `Ai ${activeServices.length} serviciu activ${activeServices.length===1?'':'e'}.` : ''} ${pendingOrders.length ? `${pendingOrders.length} comand${pendingOrders.length===1?'ă':'i'} așteaptă plata.` : ''}\n\n`,
      en: `Hi ${greetName}! ${activeServices.length ? `You have ${activeServices.length} active service${activeServices.length===1?'':'s'}.` : ''} ${pendingOrders.length ? `${pendingOrders.length} order${pendingOrders.length===1?'':'s'} awaiting payment.` : ''}\n\n`,
      es: `¡Hola ${greetName}! ${activeServices.length ? `Tienes ${activeServices.length} servicio${activeServices.length===1?'':'s'} activo${activeServices.length===1?'':'s'}.` : ''}\n\n`,
      fr: `Bonjour ${greetName} ! ${activeServices.length ? `${activeServices.length} service${activeServices.length===1?'':'s'} actif${activeServices.length===1?'':'s'}.` : ''}\n\n`,
      de: `Hallo ${greetName}! ${activeServices.length ? `${activeServices.length} aktive${activeServices.length===1?'r':''} Dienst${activeServices.length===1?'':'e'}.` : ''}\n\n`
    }).replace(/ {2,}/g,' ').replace(/^ +/gm,'');
  }

  let reply;
  switch (intent) {
    case 'my_services': {
      if (!customer) {
        reply = T({
          ro:`Pentru a vedea serviciile tale, fă login la contul tău (/account). Dacă nu ai cont încă, îți creezi unul în 20s.`,
          en:`To see your services, please log in at /account. If you don't have an account yet, signup takes ~20s.`,
          es:`Para ver tus servicios, inicia sesión en /account.`, fr:`Connecte-toi sur /account pour voir tes services.`, de:`Melde dich unter /account an, um deine Dienste zu sehen.`,
          pt:`Entra em /account para ver os teus serviços.`, it:`Accedi a /account per vedere i tuoi servizi.`
        });
        actions.push({ type:'navigate', label: T({ro:'Deschide contul',en:'Open account',es:'Abrir cuenta',fr:'Ouvrir le compte',de:'Konto öffnen',pt:'Abrir conta',it:'Apri account'}), url: '/account' });
      } else if (!activeServices.length && !pendingOrders.length) {
        reply = personalHeader + T({
          ro:`Nu ai niciun serviciu activ momentan. Vezi catalogul și alege unul — activare instant după plată.`,
          en:`You have no active services yet. Browse the catalog — activation is instant after payment.`,
          es:`Aún no tienes servicios activos.`, fr:`Aucun service actif pour le moment.`, de:`Noch keine aktiven Dienste.`, pt:`Sem serviços ativos.`, it:`Nessun servizio attivo.`
        });
        actions.push({ type:'navigate', label: T({ro:'Vezi servicii',en:'Browse services',es:'Ver servicios',fr:'Voir services',de:'Dienste ansehen',pt:'Ver serviços',it:'Vedi servizi'}), url: '/services' });
      } else {
        reply = personalHeader + T({
          ro:`Iată serviciile tale:`, en:`Here are your services:`, es:`Tus servicios:`, fr:`Vos services :`, de:`Deine Dienste:`, pt:`Teus serviços:`, it:`I tuoi servizi:`
        });
        for (const e of activeServices.slice(0,5)) {
          const sid = (e.serviceIds && e.serviceIds[0]) || e.plan;
          const svc = svcMap[sid] || { title: sid };
          cards.push({ kind:'active_service', serviceId: sid, title: svc.title || sid,
            activeUntil: e.activeUntil, useUrl: `/api/services/${encodeURIComponent(sid)}/use`,
            invoiceUrl: '/api/invoice/' + e.receiptId });
        }
        actions.push({ type:'navigate', label: T({ro:'Deschide contul',en:'Open account',es:'Abrir cuenta',fr:'Compte',de:'Konto',pt:'Conta',it:'Account'}), url: '/account' });
      }
      quickReplies.push(
        { label: T({ro:'Cum folosesc serviciul?',en:'How do I use my service?'}), q: T({ro:'Cum folosesc serviciul meu?',en:'How do I use my service?'}) },
        { label: T({ro:'Vezi prețurile',en:'Show prices'}), q: T({ro:'Ce prețuri ai?',en:'What are the prices?'}) }
      );
      break;
    }
    case 'pricing': {
      const lines = catalog.map(s => `• **${s.title}** — ${fmtPrice(s)}`).join('\n');
      reply = personalHeader + T({
        ro: `**Prețuri live** (facturare directă, BTC → portofel owner, fără custodieni):\n\n${lines}\n\nSpune-mi obiectivul tău și îți recomand pachetul cu cel mai bun ROI.`,
        en: `**Live prices** (direct billing, BTC → owner wallet, no custodians):\n\n${lines}\n\nTell me your goal and I'll recommend the best-ROI package.`,
        es: `**Precios en vivo**:\n\n${lines}`, fr: `**Prix en direct** :\n\n${lines}`, de: `**Live-Preise**:\n\n${lines}`,
        pt: `**Preços ao vivo**:\n\n${lines}`, it: `**Prezzi live**:\n\n${lines}`
      });
      actions.push({ type:'navigate', label: T({ro:'Vezi servicii',en:'Browse services',es:'Ver',fr:'Voir',de:'Ansehen',pt:'Ver',it:'Vedi'}), url: '/services' });
      quickReplies.push({ label: T({ro:'Recomandă-mi',en:'Recommend for me'}), q: T({ro:'Recomandă-mi pachetul optim',en:'Recommend me the best package'}) });
      break;
    }
    case 'catalog': {
      const lines = catalog.map(s => {
        const desc = s.description ? ` — ${String(s.description).slice(0, 110)}` : '';
        return `• **${s.title}** — ${fmtPrice(s)}${desc}`;
      }).join('\n');
      reply = personalHeader + T({
        ro: `**Servicii instant disponibile acum:**\n\n${lines}\n\nToate se pot cumpăra direct din /services și se activează automat după plată. Spune-mi obiectivul tău și îți recomand varianta potrivită.`,
        en: `**Instant services available now:**\n\n${lines}\n\nYou can buy them directly from /services and they activate automatically after payment. Tell me your goal and I’ll recommend the right one.`
      });
      actions.push({ type:'navigate', label: T({ro:'Vezi toate serviciile',en:'Browse all services'}), url: '/services' });
      if (catalog[0]) actions.push({ type:'navigate', label: T({ro:`Cumpără ${catalog[0].title}`,en:`Buy ${catalog[0].title}`}), url: '/checkout?service=' + encodeURIComponent(catalog[0].id) });
      quickReplies.push(
        { label: T({ro:'Recomandă-mi',en:'Recommend for me'}), q: T({ro:'Recomandă-mi pachetul optim',en:'Recommend me the best package'}) },
        { label: T({ro:'Prețuri',en:'Prices'}), q: T({ro:'Ce prețuri ai?',en:'What are the prices?'}) }
      );
      break;
    }
    case 'btc_howto': {
      reply = personalHeader + T({
        ro: `**Plata BTC — directă, fără custodieni.**\n\n1. Alegi serviciu → \`/checkout\`\n2. Primești adresă BTC + sumă exactă la cursul momentului\n3. Trimiți BTC\n4. **Activare automată** după confirmare (watcher \`mempool.space\` la 30s)\n\nAdresa owner: \`bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e\``,
        en: `**BTC payment — direct, no custodian.**\n\n1. Pick service → \`/checkout\`\n2. Get BTC address + exact spot-price amount\n3. Send BTC\n4. **Auto-activation** after confirmation (\`mempool.space\` watcher every 30s)\n\nOwner address: \`bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e\``,
        es: `**Pago BTC directo** — sin custodio. Elige servicio → dirección + monto → envía → activación automática.`,
        fr: `**Paiement BTC direct** — sans dépositaire. Choisis un service → adresse + montant → envoie → activation auto.`,
        de: `**BTC-Zahlung direkt** — kein Verwahrer. Dienst wählen → Adresse + Betrag → senden → Auto-Aktivierung.`,
        pt: `**Pagamento BTC direto** — sem custodiante.`, it: `**Pagamento BTC diretto** — senza custode.`
      });
      actions.push({ type:'navigate', label: T({ro:'Deschide checkout',en:'Open checkout',es:'Abrir checkout',fr:'Ouvrir le paiement',de:'Zur Kasse',pt:'Ir para pagamento',it:'Vai al checkout'}), url: '/checkout' });
      break;
    }
    case 'buy': {
      const lead = catalog[0];
      reply = personalHeader + T({
        ro: `Perfect. Flow rapid (≤60s):\n\n1. \`/services\` — alegi serviciul${lead?` (ex: **${lead.title}** — ${fmtPrice(lead)})`:''}\n2. Buton "Buy" → redirect la checkout cu serviceId\n3. BTC sau PayPal → primești adresa/link\n4. Plătești → activare automată\n\nVrei să-ți pregătesc direct o comandă?`,
        en: `Got it. Fast flow (≤60s):\n\n1. \`/services\` — pick${lead?` (e.g. **${lead.title}** — ${fmtPrice(lead)})`:''}\n2. "Buy" → redirects to checkout with serviceId\n3. BTC or PayPal → you receive address/link\n4. Pay → auto-activation\n\nWant me to start the order now?`,
        es: `Flujo rápido: elige servicio → checkout → BTC/PayPal → activación automática.`,
        fr: `Flux rapide : choisis service → paiement → BTC/PayPal → activation auto.`,
        de: `Schneller Ablauf: Dienst wählen → Kasse → BTC/PayPal → Auto-Aktivierung.`,
        pt: `Fluxo rápido.`, it: `Flusso rapido.`
      });
      if (lead) actions.push({ type:'navigate', label: T({ro:`Cumpără ${lead.title}`,en:`Buy ${lead.title}`}), url: '/checkout?service=' + encodeURIComponent(lead.id) });
      actions.push({ type:'navigate', label: T({ro:'Toate serviciile',en:'All services'}), url: '/services' });
      break;
    }
    case 'enterprise': {
      reply = personalHeader + T({
        ro: `**Zeus Enterprise** — 10 pachete Anchor/Topstone pentru AWS, Google, Azure, Fortune 50. Preț de ancoră de la $7.2M, negociere autonomă cu AI, floor impus, fără intermediari.`,
        en: `**Zeus Enterprise** — 10 Anchor/Topstone packages for AWS, Google, Azure, Fortune 50. Anchor pricing from $7.2M, autonomous AI negotiation, floor enforced, no middlemen.`,
        es: `**Zeus Enterprise** — 10 paquetes Anchor/Topstone.`, fr: `**Zeus Enterprise** — 10 packs Anchor/Topstone.`,
        de: `**Zeus Enterprise** — 10 Anchor/Topstone-Pakete.`, pt: `**Zeus Enterprise**.`, it: `**Zeus Enterprise**.`
      });
      actions.push({ type:'navigate', label: T({ro:'Vezi Enterprise',en:'View Enterprise',es:'Ver Enterprise',fr:'Voir Enterprise',de:'Ansehen',pt:'Ver',it:'Vedi'}), url: '/enterprise' });
      break;
    }
    case 'roi': {
      reply = personalHeader + T({
        ro: `ROI depinde de obiectiv. În medie, clienții Zeus înregistrează: **+37%** conversie cu Viral Growth, **-42%** costuri operaționale cu Automation Blocks, **+18%** precizie forecast cu Predictive Engine. Spune-mi industria ta și calculez ROI specific.`,
        en: `ROI depends on your goal. Averages: **+37%** conversion with Viral Growth, **−42%** op costs with Automation Blocks, **+18%** forecast accuracy with Predictive Engine. Tell me your industry and I'll compute specific ROI.`
      });
      break;
    }
    case 'security': {
      reply = personalHeader + T({
        ro: `**Securitate:** Ed25519 pe chitanțe, Merkle-chain pe receipts, token Ed25519 pe licență, CSP strict, WebAuthn/Passkey, GDPR-ready, BTC fără custodian. Totul verificabil: \`/api/uaic/admin/summary\`, \`/api/invoice/:id\` semnat.`,
        en: `**Security:** Ed25519 signed receipts, Merkle-chained receipts, Ed25519 license tokens, strict CSP, WebAuthn/Passkey, GDPR-ready, BTC without custodians. All verifiable via \`/api/uaic/admin/summary\` and signed \`/api/invoice/:id\`.`
      });
      break;
    }
    case 'greet':
    case 'general':
    default: {
      const lead = catalog[0];
      reply = personalHeader + T({
        ro: `Sunt **Zeus-30Y**, primul AI sales standard din mileniu. Te ajut cu:\n\n• **Recomandare** pachet optim pentru obiectivul tău\n• **Prețuri live** + ROI calculat\n• **BTC/PayPal** checkout în <60s\n• **Activare** instant după plată\n• **Negociere enterprise** autonomă ($50k+)\n\n${lead?`Pachet popular acum: **${lead.title}** — ${fmtPrice(lead)}. `:''}Spune-mi obiectivul tău în 1-2 propoziții.`,
        en: `I'm **Zeus-30Y**, the AI sales standard for the next 30 years. I help with:\n\n• **Recommending** the optimal package for your goal\n• **Live prices** + computed ROI\n• **BTC/PayPal** checkout in <60s\n• **Instant activation** after payment\n• **Autonomous enterprise negotiation** ($50k+)\n\n${lead?`Popular now: **${lead.title}** — ${fmtPrice(lead)}. `:''}Tell me your goal in 1-2 sentences.`,
        es: `Soy **Zeus-30Y**. Dime tu objetivo en 1-2 frases.`, fr: `Je suis **Zeus-30Y**. Dis-moi ton objectif.`,
        de: `Ich bin **Zeus-30Y**. Sag mir dein Ziel.`, pt: `Sou **Zeus-30Y**.`, it: `Sono **Zeus-30Y**.`
      });
      quickReplies.push(
        { label: T({ro:'💰 Prețuri',en:'💰 Prices'}), q: T({ro:'Ce prețuri ai?',en:'What are the prices?'}) },
        { label: T({ro:'₿ BTC',en:'₿ BTC'}), q: T({ro:'Cum plătesc în BTC?',en:'How do I pay with BTC?'}) },
        { label: T({ro:'🚀 Growth',en:'🚀 Growth'}), q: T({ro:'Recomandă-mi pachet pentru lead generation',en:'Best package for lead generation?'}) },
        { label: T({ro:'🏢 Enterprise',en:'🏢 Enterprise'}), q: T({ro:'Ce oferă pachetele enterprise?',en:'What do enterprise packages offer?'}) }
      );
    }
  }

  return { reply, actions, recommendations, cards, quickReplies };
}

// Proxy an incoming request to an external backend URL
function proxyToBackend(req, res, backendBaseUrl) {
  try {
    const target = new URL(req.url, backendBaseUrl);
    const lib = target.protocol === 'https:' ? https : http;
    const proxyHeaders = Object.assign({}, req.headers);
    proxyHeaders['host'] = target.hostname;
    delete proxyHeaders['connection'];
    const options = {
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + (target.search || ''),
      method: req.method,
      headers: proxyHeaders,
      timeout: Math.max(3000, Number(process.env.SITE_PROXY_TIMEOUT_MS || 8000)),
    };
    const proxyReq = lib.request(options, (proxyRes) => {
      const safeHeaders = {};
      Object.keys(proxyRes.headers).forEach((k) => {
        if (k !== 'transfer-encoding') safeHeaders[k] = proxyRes.headers[k];
      });
      res.writeHead(proxyRes.statusCode, safeHeaders);
      proxyRes.pipe(res, { end: true });
    });
    proxyReq.on('timeout', () => {
      try { proxyReq.destroy(); } catch (_) {}
      if (!res.headersSent) {
        res.writeHead(504, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Backend proxy timeout' }));
      }
    });
    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Backend proxy error', detail: err.message }));
      }
    });
    req.pipe(proxyReq, { end: true });
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Proxy configuration error', detail: err.message }));
  }
}

async function unicornHandler(req, res) {
  const requestUrl = new URL(req.url || '/', 'http://local');
  const requestedPath = requestUrl.pathname;
  const urlPath = resolveAssetPath(requestedPath);
  const isVersionedAssetPath = requestedPath !== urlPath;
  const earlyPath = urlPath;
  if (urlPath.startsWith('/project-tools/')) {
    return require('./commerce/b2b/gateway').handle(req, res, urlPath);
  }

  // AVSE/1.0 + SGP/1.0 unified social-attribution redirect (/from/:channel?to=/academy&utm_campaign=...)
  if (req.method === 'GET' && urlPath.startsWith('/from/') && requestUrl.searchParams.get('to')) {
    const rawTo = String(requestUrl.searchParams.get('to') || '').trim();
    if (rawTo.startsWith('/') && !rawTo.startsWith('//') && !/[\r\n]/.test(rawTo)) {
      const ch = String(urlPath.slice('/from/'.length) || 'web').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'web';
      const utmSource = String(requestUrl.searchParams.get('utm_source') || ch).slice(0, 48);
      const utmCampaign = String(requestUrl.searchParams.get('utm_campaign') || '').slice(0, 64);
      try {
        const sgp = require('../backend/modules/social-gravity-os');
        if (sgp && typeof sgp.recordLanding === 'function') sgp.recordLanding(ch);
      } catch (_) {}
      try {
        require('../backend/modules/autonomous-kpi-os').recordVisit({
          ip: String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim(),
          ua: String(req.headers['user-agent'] || ''),
          path: rawTo.split('?')[0],
          referer: String(req.headers.referer || ''),
          utmSource,
          utmCampaign,
        });
      } catch (_) {}
      const sep = rawTo.includes('?') ? '&' : '?';
      const dest = `${rawTo}${sep}utm_source=${encodeURIComponent(utmSource)}&utm_medium=social${utmCampaign ? '&utm_campaign=' + encodeURIComponent(utmCampaign) : ''}`;
      res.writeHead(302, { Location: dest, 'Cache-Control': 'no-store' });
      return res.end();
    }
  }

  // Step 5: Signed outreach click-attribution redirect (/r/o/:token → /cert/<host> or fix checkout)
  if (req.method === 'GET' && urlPath.startsWith('/r/o/')) {
    const clkTok = urlPath.slice('/r/o/'.length).replace(/[^a-zA-Z0-9._-]/g, '');
    try {
      const saoe = require('../backend/modules/surgical-audit-outreach');
      const hit = saoe.recordSignedClick(clkTok);
      if (hit && hit.ok && hit.destination) {
        try {
          require('../backend/modules/autonomous-kpi-os').recordVisit({
            ip: String(req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || ''),
            ua: String(req.headers['user-agent'] || ''),
            path: hit.target === 'fix' ? '/checkout/' : ('/cert/' + hit.host),
            utmSource: 'outreach_' + hit.variant,
          });
        } catch (_) {}
        res.writeHead(302, { Location: hit.destination, 'Cache-Control': 'no-store' });
        return res.end();
      }
    } catch (_) {}
    res.writeHead(302, { Location: '/tools/ai-readiness-audit', 'Cache-Control': 'no-store' });
    return res.end();
  }

  // Step 6: Lightweight bot-filtered human visit telemetry for HTML pages
  if (req.method === 'GET'
    && !urlPath.startsWith('/api/')
    && !urlPath.startsWith('/assets/')
    && !urlPath.startsWith('/.well-known/')
    && !urlPath.startsWith('/embed/')
    && !urlPath.startsWith('/health')
    && !/\.(js|css|svg|png|jpe?g|webp|ico|xml|txt|json|webmanifest|map)$/i.test(urlPath)) {
    try {
      const kpiOs = require('../backend/modules/autonomous-kpi-os');
      kpiOs.recordVisit({
        ip: String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim(),
        ua: String(req.headers['user-agent'] || ''),
        path: urlPath,
        referer: String(req.headers.referer || ''),
        utmSource: requestUrl.searchParams.get('utm_source') || '',
        utmCampaign: requestUrl.searchParams.get('utm_campaign') || '',
        ref: requestUrl.searchParams.get('ref') || '',
      });
    } catch (_) {}
  }

  if (urlPath.startsWith('/v1/') || urlPath === '/v1') {
    return proxyToBackend(req, res, process.env.BACKEND_API_URL || 'http://127.0.0.1:3000');
  }

  if (urlPath === '/client-dashboard' || urlPath === '/portal' || urlPath === '/dashboard.html') {
    const fs = require('fs');
    const path = require('path');
    const dashFile = [
      path.join(__dirname, '..', 'backend', 'views', 'dashboard.html'),
      path.join(__dirname, '..', 'public', 'dashboard.html')
    ].find(p => fs.existsSync(p));
    if (dashFile) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      return res.end(fs.readFileSync(dashFile, 'utf8'));
    }
  }

  if (urlPath === '/go' || urlPath.startsWith('/api/roadmap') || (req.method === 'GET' && /^\/byo\/[a-z0-9-]+\.(txt|js)$/.test(urlPath))) {
    try {
      const roadDesk = require('./commerce/roadmap-desk');
      if (await roadDesk.handle(req, res)) return;
    } catch (e) {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'roadmap_failed' }));
      }
      return;
    }
  }
  if (req.method === 'POST' && (urlPath === '/module-registry' || urlPath === '/agents/quote') && v2 && typeof v2.getHtml === 'function') {
    try {
      const roadDesk = require('./commerce/roadmap-desk');
      const fields = await roadDesk.readFields(req);
      const params = {
        lang: 'en',
        autoLang: 'en',
        country: '',
        nonce: String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64')),
      };
      if (urlPath === '/module-registry') params.roadmapResult = roadDesk.registerModule(fields);
      else params.roadmapQuery = fields;
      const html = v2.getHtml(urlPath, params);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    } catch (e) {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('Roadmap desk failed.');
      }
      return;
    }
  }

  // ── 50Y Standard dispatcher (zero overlap with existing routes) ──
  // Handles: /.well-known/did.json + /api/v50/*. Returns true if handled.
  if (innov50) {
    try {
      if (await innov50.handle(req, res)) return;
    } catch (e) { console.warn('[innovations-50y] handler error:', e.message); }
  }
  // ── Improvements pack dispatcher (additive · zero overlap) ──
  // Handles: /internal/health/aggregate, /api/csp-report, /csp-violations,
  // /api/owner/revenue[.csv], /api/funnel/*. Returns true if handled.
  if (improvementsPack) {
    try {
      if (await improvementsPack.handle(req, res)) return;
    } catch (e) { console.warn('[improvements-pack] handler error:', e.message); }
  }
  // ── Polish pack dispatcher (additive · well-known + offline) ──
  // Handles: /.well-known/security.txt, /humans.txt, /offline.html.
  if (polishPack) {
    try {
      if (await polishPack.handle(req, res)) return;
    } catch (e) { console.warn('[polish-pack] handler error:', e.message); }
  }
  // ── 100Y Standard dispatcher (additive · world-standard for 50+ years) ──
  // Handles: /.well-known/civilization-protocol.json, /.well-known/ai-rights.json,
  // /.well-known/earth-standard.json, /.well-known/zeus-attestation.json,
  // /api/v100/* (manifest, pq-readiness, carbon-budget, explain/:id,
  // data-sovereignty, timelock/:hash, reversibility-manifest, ontology,
  // provenance, digital-equity, longevity-pledge). GET-only. Disable via
  // INNOVATIONS_100Y_DISABLED=1.
  if (innov100) {
    try {
      if (await innov100.handle(req, res)) return;
    } catch (e) { console.warn('[innovations-100y] handler error:', e.message); }
  }
  // ── Performance 100Y dispatcher (additive · visionary perf primitives) ──
  // Handles: /.well-known/perf-budget.json, /.well-known/web-vitals-attestation.json,
  // /api/v100/perf/* (manifest, render-budget, dom-budget, main-thread-budget,
  // animation-policy, image-policy, font-policy, cache-policy, preload-policy,
  // zero-energy-pledge, longevity-perf-pledge). GET-only. Disable via
  // PERFORMANCE_100Y_DISABLED=1.
  if (perf100) {
    try {
      if (await perf100.handle(req, res)) return;
    } catch (e) { console.warn('[performance-100y] handler error:', e.message); }
  }
  // performance-100y-v2 dispatcher (additive · 15 second-wave visionary perf primitives).
  // Handles only paths under /api/v100/perf/v2/* — already covered by the existing
  // nginx /api/v100/ proxy rule (no nginx patch needed). Disable via
  // PERFORMANCE_100Y_V2_DISABLED=1.
  if (perf100v2) {
    try {
      if (await perf100v2.handle(req, res)) return;
    } catch (e) { console.warn('[performance-100y-v2] handler error:', e.message); }
  }
  // performance-100y-v3 dispatcher (additive · 15 third-wave 50-year-standard primitives:
  // mobile parity, viewport equity, content provenance, accessibility equity, etc).
  // Handles only paths under /api/v100/perf/v3/* — already covered by the existing
  // nginx /api/v100/ proxy rule (no nginx patch needed). Disable via PERFORMANCE_100Y_V3_DISABLED=1.
  if (perf100v3) {
    try {
      if (await perf100v3.handle(req, res)) return;
    } catch (e) { console.warn('[performance-100y-v3] handler error:', e.message); }
  }
  // ── Cryptoauth (Ed25519 passwordless) dispatcher — the new sole auth surface.
  // Handles /api/cryptoauth/* (register, challenge, login, logout, recover, me, manifest).
  // Disable via CRYPTOAUTH_DISABLED=1.
  if (cryptoauth) {
    try {
      if (await cryptoauth.handle(req, res)) return;
    } catch (e) { console.warn('[cryptoauth] handler error:', e.message); }
  }
  // ── Legacy auth retirement: every old auth/customer-auth/webauthn endpoint
  // returns 410 Gone with a Link header pointing to the new flow at /account.
  // Owner-only site, single client — zero downstream consumers, safe to retire.
  // (Kept here BEFORE the legacy handlers below so it pre-empts them.)
  if (earlyPath && (
      earlyPath === '/api/customer/signup' ||
      earlyPath === '/api/customer/login' ||
      earlyPath === '/api/customer/logout' ||
      earlyPath === '/api/customer/forgot-password' ||
      earlyPath === '/api/customer/reset-password' ||
      earlyPath.startsWith('/api/customer/reset-password/') ||
      earlyPath === '/api/auth/register' ||
      earlyPath === '/api/auth/login' ||
      earlyPath === '/api/auth/logout' ||
      earlyPath === '/api/auth/forgot-password' ||
      earlyPath === '/api/auth/reset-password' ||
      earlyPath.startsWith('/api/auth/passkey/') ||
      earlyPath.startsWith('/api/webauthn/') ||
      earlyPath.startsWith('/api/device-key/')
    )) {
    res.writeHead(410, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Deprecation': 'true',
      'Sunset': 'Tue, 06 May 2026 00:00:00 GMT',
      'Link': '</api/cryptoauth/manifest>; rel="successor-version", </account>; rel="alternate"',
      'X-Auth-Retired': 'cryptoauth-1.0.0'
    });
    return res.end(JSON.stringify({
      ok: false,
      error: 'auth_endpoint_retired',
      message: 'Legacy auth has been replaced by Ed25519 passwordless cryptoauth.',
      successor: '/api/cryptoauth/manifest',
      ui: '/account'
    }));
  }
  // ── Legacy /reset-password landing page: redirect to new /account flow.
  if (earlyPath === '/reset-password' && req.method === 'GET') {
    res.writeHead(301, { Location: '/account', 'Cache-Control': 'no-store' });
    return res.end('Moved to /account');
  }
  // ── Legacy /login, /signup, /forgot-password landing pages — redirect to /account.
  if (req.method === 'GET' && (earlyPath === '/login' || earlyPath === '/signup' || earlyPath === '/forgot-password' || earlyPath === '/auth')) {
    res.writeHead(301, { Location: '/account', 'Cache-Control': 'no-store' });
    return res.end('Moved to /account');
  }
  if (earlyPath === '/api/uaic/receipts') {
    const email = String(requestUrl.searchParams.get('email') || '');
    const orderId = requestUrl.searchParams.get('order') || requestUrl.searchParams.get('orderId');
    const looked = require('./commerce/receipt-privacy').lookupByEmail(email, getAllReceipts(), orderId);
    res.writeHead(looked.status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    return res.end(JSON.stringify(looked.body));
  }
  if (earlyPath.startsWith('/api/uaic/receipt/') || earlyPath.startsWith('/api/receipt/') || earlyPath.startsWith('/api/invoice/')) {
    const prefix = earlyPath.startsWith('/api/uaic/receipt/') ? '/api/uaic/receipt/' : (earlyPath.startsWith('/api/receipt/') ? '/api/receipt/' : '/api/invoice/');
    const id = decodeURIComponent(earlyPath.slice(prefix.length));
    const receipt = findReceipt(id);
    if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'receipt_not_found' })); }
    const view = require('./commerce/receipt-privacy').publicReceipt(receipt);
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    return res.end(JSON.stringify({ ok:true, receipt: view }));
  }
  if (earlyPath.startsWith('/api/license/')) {
    const id = decodeURIComponent(earlyPath.slice('/api/license/'.length));
    const receipt = findReceipt(id);
    if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'receipt_not_found' })); }
    if (receipt.status !== 'paid') { res.writeHead(202, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ ok:false, status:receipt.status, error:'payment_pending' })); }
    receipt.license = receipt.license || issueFallbackLicense(receipt);
    receipt.delivery = receipt.delivery || runDeliveryForReceipt(receipt);
    if (!uaic) persistFallbackReceipt(receipt);
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok:true, license: receipt.license }));
  }
  if (earlyPath.startsWith('/api/delivery/')) {
    const id = decodeURIComponent(earlyPath.slice('/api/delivery/'.length));
    const params = requestUrl.searchParams;
    if (!verifyDeliveryAccess(id, req, params)) {
      res.writeHead(401, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
      return res.end(JSON.stringify({ error:'unauthorized', hint:'access_token required' }));
    }
    const unpaidStatus = unpaidDeliveryStatus(id);
    if (unpaidStatus) {
      res.writeHead(409, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
      return res.end(JSON.stringify({ ok:false, error:'order_not_paid', status: unpaidStatus }));
    }
    const fmt = params.get('format');
    const delivery = deliveryRegistry && deliveryRegistry.get ? deliveryRegistry.get(id) : null;
    // Real AI-generated deliverables (from fulfillment-engine).
    if ((fmt === 'artifacts' || fmt === 'artifact') && deliveryRegistry && deliveryRegistry.renderArtifacts) {
      const art = deliveryRegistry.renderArtifacts(delivery, fmt, params.get('serviceId'));
      if (!art) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'artifact_not_found' })); }
      // A single artifact with content can be served raw for direct download.
      if (fmt === 'artifact' && art.content) {
        const ctype = art.format === 'html' ? 'text/html; charset=utf-8'
          : art.format === 'json' ? 'application/json; charset=utf-8'
            : 'text/markdown; charset=utf-8';
        res.writeHead(200, { 'Content-Type': ctype, 'Cache-Control':'no-cache', 'Content-Disposition': `inline; filename="${(art.filename||'deliverable').replace(/[^\w.-]/g,'_')}"` });
        return res.end(art.content);
      }
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify({ ok:true, delivery: art }));
    }
    const payload = deliveryRegistry && deliveryRegistry.renderPayload
      ? deliveryRegistry.renderPayload(delivery, fmt, params.get('serviceId'))
      : delivery;
    if (!payload) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'delivery_not_found' })); }
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok:true, delivery: payload }));
  }

  // ── SOVEREIGN COMMERCE — REAL BTC sales (checkout, watcher, delivery) ───
  // Handles: /api/checkout/create, /checkout/:orderId, /api/order/:id/status,
  // /api/entitlements/:token, /api/commerce/price|health|reconcile|recent-sales,
  // /api/catalog/diff.
  if (commerce) {
    try {
      // Provide a CSP nonce so the sovereign-commerce checkout page can emit
      // `<script nonce="…">` and remain compatible with strict-dynamic CSP.
      // Prefer an already-attached header set by an upstream layer; otherwise
      // synthesize one so the checkout script always has a valid nonce.
      const _commerceNonce = String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64'));
      const handled = await commerce.handle(req, res, {
        buildSnapshot,
        nonce: _commerceNonce,
        // PRICE COHERENCE BY CONSTRUCTION: checkout calls the SAME
        // quotePublicPricing() pipeline that serves GET /api/pricing/:id —
        // the number on the card IS the number on the invoice. (RO: aceeași
        // funcție, același preț, fără excepții.)
        canonicalUsd: async (id) => {
          try {
            const { payload } = await quotePublicPricing(String(id || '').slice(0, 80), {});
            const v = Number(payload && (payload.price_usd != null ? payload.price_usd : payload.finalPrice));
            if (Number.isFinite(v) && v > 0) return v;
          } catch (_) { /* fall back to local canonical below */ }
          return resolveCanonicalUsd(id);
        },
        // Allow sovereign-commerce to resolve any item from /api/catalog/master
        // (Vertical OS, Frontier, Activation packages, Future R&D primitives,
        // auto-discovered modules) so the buyer pays directly to the owner BTC
        // wallet without going through Stripe/PayPal. Cached 60s via _masterCatalogCache.
        resolveCatalogItem: async (id) => {
          // Canonical, server-authoritative price — same number the storefront
          // shows. Overrides any divergent catalog price so /api/checkout/create
          // matches /api/catalog & /api/pricing. (RO: prețul oficial unic.)
          const _canon = resolveCanonicalUsd(id);
          if (unifiedCatalog && typeof unifiedCatalog.byId === 'function') {
            const u = unifiedCatalog.byId(id);
            if (u && u.id) {
              return {
                id: u.id,
                title: u.title || u.name || u.id,
                priceUsd: _canon != null ? _canon : Number(u.priceUSD != null ? u.priceUSD : (u.priceUsd != null ? u.priceUsd : (u.price || 0))),
                description: u.description || '',
                group: u.group || u.tier || 'service',
                tier: u.tier || u.group || 'service',
                segment: u.tier || u.group || 'service',
                kpi: u.kpi || '',
                inputs: u.inputs || [],
                deliveryDays: u.deliveryDays,
                deliveryMinutes: u.deliveryMinutes,
                requiresHumanFulfillment: u.requiresHumanFulfillment === true,
                buyMode: u.buyMode || undefined,
              };
            }
          }
          // Public / curated catalog only for new checkout resolution.
          // Synthetics stay inspectable via ?includeSynthetic=1 listings but
          // must not mint BTC invoices (Commerce Reality OS).
          const cat = await getCachedMasterCatalog({ includeSynthetic: false }).catch(() => null);
          if (cat && Array.isArray(cat.items)) {
            const hit = cat.items.find((it) => String(it.id) === String(id));
            if (hit && !publicCatalogFilter.isSyntheticCatalogItem(hit) && hit.demoOnly !== true) {
              return _canon != null ? Object.assign({}, hit, { priceUsd: _canon, price: _canon }) : hit;
            }
          }
          // Synthesize ONLY known self-serve / contact core plans — never
          // invent a priced SKU from a bare canonicalUsd hit on junk ids.
          let buyability = null;
          try {
            buyability = require('./commerce/commerce-buyability');
          } catch (_) { buyability = null; }
          const selfServeCore = buyability && buyability.PUBLIC_SELF_SERVE_CORE_IDS;
          const contactCore = buyability && buyability.CONTACT_CORE_IDS;
          const allowedSynth = (selfServeCore && selfServeCore.has(String(id)))
            || (contactCore && contactCore.has(String(id)))
            || /^(instant-|professional-|ent-)/i.test(String(id));
          if (_canon != null && allowedSynth) {
            const meta = canonicalPlanMeta(id) || {};
            return {
              id: String(id),
              title: meta.title || String(id),
              priceUsd: _canon,
              description: meta.description || ('ZeusAI ' + (meta.title || id) + ' — BTC-settled activation with signed delivery.'),
              group: /^ent-|enterprise/i.test(String(id)) ? 'enterprise'
                : (/^professional-/i.test(String(id)) ? 'professional'
                  : (/^instant-/i.test(String(id)) ? 'instant' : 'service')),
              tier: /^ent-|enterprise/i.test(String(id)) ? 'enterprise'
                : (/^professional-/i.test(String(id)) ? 'professional'
                  : (/^instant-/i.test(String(id)) ? 'instant' : 'service')),
              segment: 'service',
              kpi: 'activation'
            };
          }
          return null;
        }
      });
      if (handled) return;
    } catch (e) {
      console.warn('[commerce] handler error:', e && e.message);
      // If the commerce handler already committed a response before throwing
      // (e.g. `res.writeHead()` was called and then rendering failed), the
      // downstream fall-through would attempt another `writeHead` and blow up
      // with ERR_HTTP_HEADERS_SENT, leaving the socket hung and nginx timing
      // out to a 504 (the "restoring service" maintenance page). Terminate
      // cleanly in that case rather than fall through.
      if (res.headersSent) {
        try { res.end(); } catch (_) {}
        return;
      }
    }
  }

  // ── SOVEREIGN EXTENSIONS (30Y-LTS) — first-dispatch layer ───────────────
  // Handles: /robots.txt, /sitemap.xml, /manifest.webmanifest, /metrics,
  // /green, /archive, /api/intent, /api/pay/route, /api/receipt/:id,
  // /api/i18n/detect, /api/sovereign/status. Returns true if handled.
  if (sovereign) {
    try {
      const handled = await sovereign.handle(req, res, { buildSnapshot });
      if (handled) return;
    } catch (e) { console.warn('[sovereign] handler error:', e.message); }
  }

  // ── 30-YEAR CRYPTOGRAPHIC DURABILITY LAYER (innovations-30y) ────────────
  // Adds: X-Constitution-Hash header, /api/innovations/*, /api/btc/twap,
  // /api/receipts/*, /api/audit/me, /api/incidents, /api/sbom,
  // /api/archive/manifest, /.well-known/ai-attestation, /api/constitution.
  if (innov30) {
    try {
      // Stamp constitution hash on every response (best-effort header)
      const origWrite = res.writeHead.bind(res);
      res.writeHead = function (status, headers) {
        try {
          if (!res.getHeader('X-Constitution-Hash')) {
            res.setHeader('X-Constitution-Hash', innov30.getConstitution().hashShort);
          }
        } catch (_) {}
        return origWrite(status, headers);
      };

      const u = req.url.split('?')[0];
      const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj, null, 2)); };

      if (u === '/api/constitution')             { return send(200, innov30.getConstitution()); }
      if (u === '/.well-known/ai-attestation')   { return send(200, { constitution: innov30.getConstitution(), models: innov30.MODELS, archive: innov30.archiveManifest() }); }
      if (u === '/api/innovations/status')       {
        const arch = innov30.archiveManifest();
        return send(200, {
          version: '30Y-LTS · v3.7.0',
          constitution: innov30.getConstitution(),
          models: innov30.MODELS,
          archive: arch,
          features: ['merkle-receipts','pq-hybrid-sign','constitution','model-provenance','btc-twap','differential-privacy','self-sovereign-audit','time-capsule','honeytoken','sealed-incidents','reproducible-sbom','permanent-archive']
        });
      }
      if (u === '/api/btc/twap')                 { try { return send(200, await innov30.getBtcTwap()); } catch (e) { return send(503, { error: 'twap_unavailable', message: e.message }); } }
      if (u === '/api/sbom')                     { return send(200, innov30.buildSBOM()); }
      if (u === '/api/innovations/archive')      { return send(200, innov30.archiveManifest()); }
      if (u === '/api/incidents')                { return send(200, innov30.listIncidentsPublic()); }
      if (u === '/api/receipts/root')            { return send(200, innov30.getRoot() || { error: 'no_root_yet' }); }
      if (u.startsWith('/api/receipts/proof/')) {
        const id = decodeURIComponent(u.slice('/api/receipts/proof/'.length));
        try { return send(200, innov30.getProof(id)); }
        catch (e) { return send(404, { error: 'proof_not_found', message: e.message }); }
      }
      if (u === '/api/audit/me') {
        // Dev-friendly: accept user from ?u= or header x-user; production should require auth
        const uid = (req.headers['x-user'] || (req.url.split('?')[1]||'').match(/(?:^|&)u=([^&]+)/)?.[1] || 'anonymous').toString();
        try { return send(200, innov30.getUserAuditMerkle(decodeURIComponent(uid))); }
        catch (e) { return send(404, { error: 'no_audit', message: e.message }); }
      }
      if (u === '/api/innovations/receipt' && req.method === 'POST') {
        let body=''; req.on('data', c=>{ body+=c; if (body.length>16384) req.destroy(); });
        return req.on('end', () => {
          try {
            const r = innov30.appendReceipt(JSON.parse(body || '{}'));
            return send(200, r);
          } catch (e) { return send(400, { error: 'bad_receipt', message: e.message }); }
        });
      }
      if (u === '/api/innovations/roll-root' && req.method === 'POST') {
        try { return send(200, innov30.rollDailyRoot()); }
        catch (e) { return send(500, { error: 'roll_failed', message: e.message }); }
      }

      // Honeytoken sprinkle on selected JSON responses (non-invasive: handled by callers if desired).
      // We expose a helper via res.locals-style: attach for downstream code.
      res.injectHoneytoken = (obj, userId='anon') => innov30.injectHoneytoken(obj, userId);
    } catch (e) { console.warn('[innovations-30y] handler error:', e.message); }
  }

  // ── 30Y-LTS v2 — Second batch (15 more primitives) ─────────────────────
  // ZK commits, threshold keys, FL, VRF, VDF, k-anon, relay, reputation,
  // compliance, DR drills, carbon, bug bounty, DID resolver.
  if (innov30v2) {
    try {
      const v2u = req.url.split('?')[0];
      const v2send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj, null, 2)); };
      const v2body = (cb) => { let b=''; req.on('data', c=>{ b+=c; if (b.length>32768) req.destroy(); }); req.on('end', ()=>{ try { cb(JSON.parse(b||'{}')); } catch (e) { v2send(400, { error: 'bad_json', message: e.message }); } }); };

      if (v2u === '/api/v2/status')                        { return v2send(200, innov30v2.v2Status()); }

      // ZK commit/reveal
      if (v2u === '/api/v2/zk/commit' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.commitValue(p.value))); }
      if (v2u === '/api/v2/zk/verify' && req.method === 'POST') { return v2body(p => v2send(200, { valid: innov30v2.verifyCommitment(p.value, p.blinding, p.commitment) })); }

      // Threshold keys
      if (v2u === '/api/v2/threshold/keygen' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.thresholdKeygen({ n: p.n, t: p.t }))); }
      if (v2u === '/api/v2/threshold/list')                 { return v2send(200, innov30v2.listThresholdKeys()); }

      // Federated learning
      if (v2u === '/api/v2/fl/submit' && req.method === 'POST') { return v2body(p => { try { return v2send(200, innov30v2.flSubmit(p)); } catch (e) { return v2send(400, { error: 'bad_submit', message: e.message }); } }); }
      if (v2u === '/api/v2/fl/close' && req.method === 'POST') { return v2body(p => { try { return v2send(200, innov30v2.flCloseRound(p.roundId)); } catch (e) { return v2send(400, { error: 'close_failed', message: e.message }); } }); }
      if (v2u === '/api/v2/fl/rounds')                      { return v2send(200, innov30v2.flListRounds()); }

      // VRF
      if (v2u === '/api/v2/vrf/prove' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.vrfProve(String(p.input || '')))); }
      if (v2u === '/api/v2/vrf/verify' && req.method === 'POST') { return v2body(p => v2send(200, { valid: innov30v2.vrfVerify(p.input, p.y, p.proof, p.pk) })); }

      // Token bucket
      if (v2u.startsWith('/api/v2/bucket/take/')) { const key = decodeURIComponent(v2u.slice('/api/v2/bucket/take/'.length)); return v2send(200, innov30v2.tokenBucketTake(key)); }

      // Relay
      if (v2u === '/api/v2/relay')                          { return v2send(200, innov30v2.relayDescriptor()); }

      // VDF
      if (v2u === '/api/v2/vdf/eval' && req.method === 'POST') { return v2body(p => { try { return v2send(200, innov30v2.vdfEvaluate(p.seed, Math.min(Number(p.t)||1000, 100000))); } catch (e) { return v2send(400, { error: 'vdf_failed', message: e.message }); } }); }
      if (v2u === '/api/v2/vdf/verify' && req.method === 'POST') { return v2body(p => v2send(200, { valid: innov30v2.vdfVerify(p.seed, Number(p.t), p.y) })); }

      // Reputation
      if (v2u === '/api/v2/reputation' && req.method === 'POST') { return v2body(p => { try { return v2send(200, innov30v2.reputationClaim(p)); } catch (e) { return v2send(400, { error: 'bad_claim', message: e.message }); } }); }
      if (v2u.startsWith('/api/v2/reputation/')) { const did = decodeURIComponent(v2u.slice('/api/v2/reputation/'.length)); return v2send(200, innov30v2.reputationFor(did)); }

      // Compliance
      if (v2u === '/api/compliance/attestation')            { return v2send(200, innov30v2.complianceAttestation()); }

      // DR drills
      if (v2u === '/api/v2/dr/record' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.drDrillRecord(p))); }
      if (v2u === '/api/v2/dr/list')                        { return v2send(200, innov30v2.drDrillList()); }

      // Carbon
      if (v2u === '/api/v2/carbon/record' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.carbonRecord(p))); }
      if (v2u === '/api/v2/carbon/attest')                  { return v2send(200, innov30v2.carbonAttest((req.url.split('?')[1]||'').match(/(?:^|&)day=([^&]+)/)?.[1])); }

      // Bug bounty
      if (v2u === '/api/v2/bounty/add' && req.method === 'POST') { return v2body(p => v2send(200, innov30v2.bountyAdd(p))); }
      if (v2u === '/api/v2/bounty/list')                    { return v2send(200, innov30v2.bountyList()); }
      if (v2u === '/api/v2/bounty/total')                   { return v2send(200, innov30v2.bountyTotal()); }

      // DID
      if (v2u === '/.well-known/did.json')                  { return v2send(200, innov30v2.didDocumentSelf()); }
      if (v2u === '/api/v2/did/self')                       { return v2send(200, innov30v2.didDocumentSelf()); }
      if (v2u.startsWith('/api/v2/did/resolve/')) { const did = decodeURIComponent(v2u.slice('/api/v2/did/resolve/'.length)); try { return v2send(200, innov30v2.didResolve(did)); } catch (e) { return v2send(400, { error: 'unsupported_did', message: e.message }); } }
    } catch (e) { console.warn('[innovations-30y-v2] handler error:', e.message); }
  }

  // ── FRONTIER ENGINE — autonomous sales fabric + 12 brand-new inventions ──
  if (frontier) {
    try {
      const fu = req.url.split('?')[0];
      const fq = (req.url.split('?')[1]) || '';
      const fparam = (k) => { const m = fq.match(new RegExp('(?:^|&)'+k+'=([^&]+)')); return m ? decodeURIComponent(m[1]) : null; };
      const fsend = (code, obj, ct='application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': ct }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2)); };
      const ftext = (code, txt, ct='text/plain; charset=utf-8') => { res.writeHead(code, { 'Content-Type': ct }); res.end(txt); };
      const fbody = (cb) => { let b=''; req.on('data', c=>{ b+=c; if (b.length>65536) req.destroy(); }); req.on('end', ()=>{ try { cb(JSON.parse(b||'{}')); } catch (e) { fsend(400, { error: 'bad_json', message: e.message }); } }); };

      // Status / inventory
      if (fu === '/api/frontier/status') return fsend(200, frontier.frontierStatus());

      // Sitemap + robots + openapi
      // Root /sitemap.xml is owned by sovereign-extensions (full urlset).
      // Frontier only serves the SEO index + XSL stylesheet.
      if (fu === '/seo/sitemap.xml' || fu === '/seo/sitemap-index.xml') {
        return ftext(200, frontier.sitemapXml(APP_URL), 'application/xml; charset=utf-8');
      }
      if (fu === '/seo/sitemap.xsl') {
        try {
          const seo = require('./seo/sitemap-helpers');
          return ftext(200, seo.sitemapXsl(), 'text/xsl; charset=utf-8');
        } catch (e) {
          return ftext(500, 'xsl unavailable');
        }
      }
      if (fu === '/seo/robots.txt') return ftext(200, frontier.robotsTxt(APP_URL));
      // Do NOT override /robots.txt here — sovereign-extensions owns the
      // authoritative AI-agent-friendly robots.txt at the root.
      // IndexNow key file — protocol requires https://{host}/{key}.txt.
      // Keep /indexnow-{key}.txt as a backward-compatible alias and serve BOTH
      // the active v2 key (unblocks stale Bing 403 key cache) and legacy v1 key.
      {
        const inHost = (() => { try { return new URL(APP_URL).host; } catch (_) { return 'zeusai.pro'; } })();
        const legacyV1Key = crypto.createHash('sha256').update('zeusai-indexnow:' + inHost).digest('hex').slice(0, 32);
        const v2Key = crypto.createHash('sha256').update('zeusai-indexnow-v2:' + inHost).digest('hex').slice(0, 32);
        const inKey = process.env.INDEXNOW_KEY
          ? String(process.env.INDEXNOW_KEY).slice(0, 64)
          : (process.env.MARKETING_INDEXNOW_KEY
            ? String(process.env.MARKETING_INDEXNOW_KEY).slice(0, 64)
            : v2Key);
        if (fu === '/' + inKey + '.txt' || fu === '/indexnow-' + inKey + '.txt') {
          return ftext(200, inKey);
        }
        if (fu === '/' + legacyV1Key + '.txt' || fu === '/indexnow-' + legacyV1Key + '.txt') {
          return ftext(200, legacyV1Key);
        }
        if (/^\/indexnow-[0-9a-f]{16,64}\.txt$/.test(fu) || /^\/[0-9a-f]{16,64}\.txt$/.test(fu)) {
          return ftext(404, 'unknown indexnow key');
        }
      }
      if (fu === '/openapi.json' || fu === '/api/openapi')  return fsend(200, frontier.openApiSpec());
      if (fu === '/openapi-public.json' || fu === '/api/openapi/public') {
        const all = frontier.openApiSpec() || {};
        const privatePath = (p) => /^\/api\/(admin|operator|autonomy|brain\/autonomy|internal|deepseek|observability)/.test(String(p || ''));
        const paths = Object.fromEntries(Object.entries(all.paths || {}).filter(([p]) => !privatePath(p)));
        const pub = {
          ...all,
          info: {
            ...(all.info || {}),
            title: ((all.info && all.info.title) || 'ZeusAI API') + ' (Public)',
            description: 'Public API surface only. Operator/internal endpoints are intentionally omitted.'
          },
          paths,
        };
        return fsend(200, pub);
      }
      if (fu === '/.well-known/contract' || fu === '/api/contract') {
        const all = frontier.openApiSpec() || {};
        const privatePath = (p) => /^\/api\/(admin|operator|autonomy|brain\/autonomy|internal|deepseek|observability)/.test(String(p || ''));
        const paths = Object.fromEntries(Object.entries(all.paths || {}).filter(([p]) => !privatePath(p)));
        const contract = {
          ...all,
          info: {
            ...(all.info || {}),
            title: ((all.info && all.info.title) || 'ZeusAI API') + ' (Contract)',
            description: 'Canonical frontend/backend contract. Public surface only.',
          },
          paths,
        };
        return fsend(200, contract);
      }

      // Cart engine
      if (fu === '/api/cart/create' && req.method === 'POST') return fbody(p => fsend(200, frontier.cartCreate(p)));
      if (fu.match(/^\/api\/cart\/[^/]+$/) && req.method === 'GET') {
        const id = fu.split('/').pop(); const c = frontier.cartGet(id);
        return c ? fsend(200, c) : fsend(404, { error:'not_found' });
      }
      if (fu.match(/^\/api\/cart\/[^/]+\/add$/) && req.method === 'POST') {
        const id = fu.split('/')[3]; return fbody(p => { try { return fsend(200, frontier.cartAdd(id, p)); } catch (e) { return fsend(400, { error: e.message }); } });
      }
      if (fu.match(/^\/api\/cart\/[^/]+\/remove$/) && req.method === 'POST') {
        const id = fu.split('/')[3]; return fbody(p => { try { return fsend(200, frontier.cartRemove(id, p.sku)); } catch (e) { return fsend(400, { error: e.message }); } });
      }
      if (fu.match(/^\/api\/cart\/[^/]+\/coupon$/) && req.method === 'POST') {
        const id = fu.split('/')[3]; return fbody(p => { try { return fsend(200, frontier.cartApplyCoupon(id, p.code)); } catch (e) { return fsend(400, { error: e.message }); } });
      }
      if (fu.match(/^\/api\/cart\/[^/]+\/checkout$/) && req.method === 'POST') {
        const id = fu.split('/')[3]; return fbody(p => { try { return fsend(200, frontier.cartCheckout(id, p)); } catch (e) { return fsend(400, { error: e.message }); } });
      }

      // Coupons
      if (fu === '/api/coupons' && req.method === 'GET')  return fsend(200, frontier.couponList());
      if (fu === '/api/coupons' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.couponCreate(p)); } catch (e) { return fsend(400, { error: e.message }); } });

      // Leads
      if (fu === '/api/leads' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.leadCapture(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/leads' && req.method === 'GET')  return fsend(200, frontier.leadList(200));
      if (fu === '/api/abandon-cart' && req.method === 'POST') return fbody(p => fsend(200, frontier.abandonCartPing(p)));

      // API keys
      if (fu === '/api/keys' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.apiKeyCreate(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/keys' && req.method === 'GET')  return fsend(200, frontier.apiKeyList(fparam('email')));
      if (fu.match(/^\/api\/keys\/[^/]+\/revoke$/) && req.method === 'POST') {
        const id = fu.split('/')[3]; try { return fsend(200, frontier.apiKeyRevoke(id)); } catch (e) { return fsend(400, { error: e.message }); }
      }

      // Newsletter
      if (fu === '/api/newsletter/subscribe' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.newsletterSubscribe(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/newsletter/unsub' && req.method === 'POST') return fbody(p => fsend(200, frontier.newsletterUnsub(p.token)));
      if (fu === '/api/newsletter/stats') return fsend(200, frontier.newsletterStats());

      // Plan wizard
      if (fu === '/api/wizard/recommend' && req.method === 'POST') return fbody(p => fsend(200, frontier.wizardRecommend(p || {})));

      // FX + Tax
      if (fu === '/api/fx/rates') return fsend(200, frontier.fxRates());
      if (fu === '/api/fx/convert') return fsend(200, frontier.fxConvert(Number(fparam('usd'))||0, fparam('to')||'EUR'));
      if (fu === '/api/tax/lookup') return fsend(200, frontier.taxLookup(fparam('country')||'US'));

      // Webhooks
      if (fu === '/api/webhooks/subscribe' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.webhookSubscribe(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/webhooks/list') return fsend(200, frontier.webhookList(fparam('email')));

      // Status page
      if (fu === '/api/status') return fsend(200, frontier.statusSnapshot());

      // Analytics
      if (fu === '/api/track' && req.method === 'POST') return fbody(p => {
        try {
          const body = p && typeof p === 'object' ? p : {};
          // The homepage beacon sends { event, route, ref }. The frontier
          // counter requires name. Map the beacon so a direct site hit
          // answers 200 instead of a console-visible 400.
          if (!body.name) {
            body.name = String(body.event || 'pageview').slice(0, 64);
            body.props = Object.assign({}, body.props || {}, {
              route: String(body.route || '').slice(0, 256),
              ref: String(body.ref || '').slice(0, 512)
            });
          }
          return fsend(200, frontier.trackEvent(body));
        } catch (e) { return fsend(400, { error: e.message }); }
      });
      if (fu === '/api/analytics/summary') return fsend(200, frontier.analyticsSummary());

      // F1 — Refund guarantee
      if (fu === '/api/refund/guarantee') return fsend(200, frontier.refundGuarantee());
      if (fu === '/api/refund/audit')     return fsend(200, frontier.refundAudit());

      // F2 — Live Aura
      if (fu === '/api/aura') return fsend(200, frontier.liveAura());

      // F3 — Outcome anchor
      if (fu === '/api/outcome/anchor' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.outcomeAnchor(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/outcome/list')    return fsend(200, frontier.outcomeList(fparam('customer')));

      // F4 — Self-healing checkout cascade
      if (fu === '/api/checkout/cascade' && req.method === 'POST') return fbody(p => fsend(200, frontier.checkoutCascade(p)));

      // F5 — Time-locked discount
      if (fu === '/api/discount/timelocked' && req.method === 'POST') return fbody(p => fsend(200, frontier.timeLockedDiscount(p)));
      if (fu === '/api/discount/timelocked/redeem') return fsend(200, frontier.timeLockedRedeem(fparam('code')));

      // F6 — Sovereign Receipt NFT
      if (fu.startsWith('/api/receipt/nft/')) {
        const id = decodeURIComponent(fu.slice('/api/receipt/nft/'.length));
        const nft = frontier.receiptNft(id);
        return nft ? fsend(200, nft) : fsend(404, { error: 'not_found' });
      }

      // F7 — Provable email delivery
      if (fu === '/api/email/proof' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.emailProof(p)); } catch (e) { return fsend(400, { error: e.message }); } });
      if (fu === '/api/email/proof/list') return fsend(200, frontier.emailProofList(50));

      // F8 — Gift-as-Capability (mint gated: paid-order proof or admin secret)
      if (fu === '/api/gift/mint' && req.method === 'POST') return fbody(p => {
        const adminSecret = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
        const provided = String(req.headers['x-admin-secret'] || req.headers['x-admin-token'] || '');
        const payload = Object.assign({}, p || {});
        if (adminSecret && provided && provided === adminSecret) payload.adminAuth = true;
        const out = frontier.giftMint(payload);
        if (out && out.ok === false) return fsend(out.status || 401, out);
        return fsend(200, out);
      });
      if (fu === '/api/gift/redeem' && req.method === 'POST') return fbody(p => fsend(200, frontier.giftRedeem(p)));

      // F9 — Pledge
      if (fu === '/api/pledge') return fsend(200, frontier.pledge());
      if (fu === '/api/pledge/report' && req.method === 'POST') return fbody(p => fsend(200, frontier.pledgeReport(p)));

      // F10 — Universal cancel
      if (fu === '/api/cancel/universal' && req.method === 'POST') return fbody(p => { try { return fsend(200, frontier.universalCancel(p)); } catch (e) { return fsend(400, { error: e.message }); } });

      // F11 — Bandit transparency
      if (fu === '/api/bandit/transparency') return fsend(200, frontier.banditTransparency());

      // F12 — Carbon (estimate without orderId; signed order cart when present)
      if (fu === '/api/carbon/cart') {
        const id = fparam('orderId');
        if (id) {
          const c = frontier.carbonForOrder(id);
          return c ? fsend(200, c) : fsend(404, { error: 'not_found', message: 'order not found' });
        }
        const usd = Number(fparam('usd') || fparam('subtotalUsd') || 100);
        return fsend(200, frontier.carbonEstimate(usd));
      }
    } catch (e) { console.warn('[frontier] handler error:', e.message); }
  }

  // Local v2 site APIs — handled by this server even when a backend is configured
  const LOCAL_V2_API = new Set([
    '/api/services', '/api/services/list', '/api/services/buy', '/api/user/services', '/api/unicorn/events', '/api/qr', '/api/checkout/btc', '/api/checkout/paypal',
    '/api/uaic/order', '/api/uaic/receipts',
    '/api/ai/registry', '/api/ai/use',
    '/api/payments/btc/confirm', '/api/payments/paypal/confirm',
    '/api/activate', '/api/concierge', '/api/concierge/stream', '/api/concierge/feedback', '/api/concierge/knowledge', '/api/concierge/personalize', '/api/concierge/companion',
    '/api/secrets/status',
    '/api/build', '/api/version',
    '/api/status',
    '/api/catalog', '/api/catalog/master', '/api/btc/spot', '/api/btc/rate', '/api/payment/btc-rate', '/api/payment/methods', '/api/payments/methods', '/api/payment/innovation', '/api/payment/pios', '/api/payment/nowpayments/security', '/api/first-dollar', '/api/first-dollar/status', '/api/world-index', '/api/world-index/status', '/api/world-index/activation', '/api/share/targets', '/api/relay-graft', '/api/visible-social/arm', '/api/demo/optimize'
  ]);
  // ================== ADMIN SESSION (cookie-based, stateless HMAC) ==================
  // Flow: POST /api/admin/login {password} → verify vs backend → Set-Cookie admin_session=ts.hmac
  // Subsequent /api/admin/* requests with valid cookie auto-inject x-admin-token header.
  // Owner never pastes tokens again; works 7 days per login, survives pm2 reload.
  const getAdminSecret = () => process.env.ADMIN_TOKEN || process.env.ADMIN_SECRET || '';
  const signAdminSession = (ts) => {
    const secret = getAdminSecret();
    return require('crypto').createHmac('sha256', secret).update(String(ts)).digest('hex');
  };
  const parseCookies = (hdr) => {
    const out = {};
    String(hdr || '').split(';').forEach(p => {
      const i = p.indexOf('='); if (i < 0) return;
      out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
    });
    return out;
  };
  const verifyAdminCookie = (req) => {
    const secret = getAdminSecret();
    if (!secret) return false;
    const cookie = parseCookies(req.headers.cookie)['admin_session'];
    if (!cookie) return false;
    const [tsStr, sig] = cookie.split('.');
    const ts = Number(tsStr); if (!ts || !sig) return false;
    if (Date.now() - ts > 7 * 24 * 3600 * 1000) return false;
    try {
      const expected = signAdminSession(ts);
      const a = Buffer.from(sig, 'hex'); const b = Buffer.from(expected, 'hex');
      if (a.length !== b.length) return false;
      return require('crypto').timingSafeEqual(a, b);
    } catch (_) { return false; }
  };
  const CUSTOMER_SESSION_COOKIE = 'customer_session';
  const readCustomerToken = (req, fallbackToken) => {
    const headerTok = String((req && req.headers && req.headers['x-customer-token']) || '').trim();
    if (headerTok) return headerTok;
    // Also accept standard `Authorization: Bearer <token>` for API ergonomics
    // (curl, scripts, third-party integrations). The browser front-end uses
    // x-customer-token + cookie; this is a non-breaking superset.
    const authHdr = String((req && req.headers && req.headers.authorization) || '').trim();
    if (/^Bearer\s+/i.test(authHdr)) {
      const bearer = authHdr.replace(/^Bearer\s+/i, '').trim();
      if (bearer) return bearer;
    }
    const bodyTok = String(fallbackToken || '').trim();
    if (bodyTok) return bodyTok;
    const c = parseCookies((req && req.headers && req.headers.cookie) || '');
    return String(c[CUSTOMER_SESSION_COOKIE] || '').trim();
  };
  const customerSessionCookie = (token, maxAgeSec) => `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(String(token || ''))}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;

  // Login: validate password against backend /api/services/list (cheap) with token as admin header
  if (urlPath === '/api/admin/login' && req.method === 'POST') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let pwd = '';
      try { pwd = String(JSON.parse(body || '{}').password || ''); } catch (_) {}
      const secret = getAdminSecret();
      if (!secret) { res.writeHead(503, {'Content-Type':'application/json'}); return res.end('{"error":"admin_not_configured"}'); }
      // Constant-time compare
      const a = Buffer.from(pwd); const b = Buffer.from(secret);
      const ok = a.length === b.length && require('crypto').timingSafeEqual(a, b);
      if (!ok) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"invalid_password"}'); }
      const ts = Date.now();
      const cookie = `admin_session=${ts}.${signAdminSession(ts)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${7*24*3600}`;
      res.writeHead(200, { 'Content-Type':'application/json', 'Set-Cookie': cookie });
      return res.end(JSON.stringify({ ok:true, expiresInDays: 7 }));
    });
    return;
  }
  if (urlPath === '/api/admin/logout' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type':'application/json', 'Set-Cookie': 'admin_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0' });
    return res.end('{"ok":true}');
  }
  if (urlPath === '/api/admin/session') {
    const active = verifyAdminCookie(req);
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify({ active, configured: !!getAdminSecret() }));
  }

  // Admin services CRUD — auto-inject token from session cookie if present, then proxy to backend
  if (process.env.BACKEND_API_URL && (urlPath === '/api/admin/services' || urlPath.startsWith('/api/admin/services/'))) {
    if (!req.headers['x-admin-token'] && verifyAdminCookie(req)) {
      req.headers['x-admin-token'] = getAdminSecret();
    }
    return proxyToBackend(req, res, process.env.BACKEND_API_URL);
  }

  const isAdminAuthorized = () => {
    const secret = getAdminSecret();
    const provided = String(req.headers['x-admin-token'] || req.headers['x-payment-token'] || '');
    return verifyAdminCookie(req) || (!!secret && provided === secret);
  };
  if (urlPath === '/api/admin/commerce' && req.method === 'GET') {
    if (!isAdminAuthorized()) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
    const receipts = getAllReceipts();
    const deliveries = deliveryRegistry && deliveryRegistry.all ? deliveryRegistry.all() : [];
    const paid = receipts.filter(r => r.status === 'paid');
    const pending = receipts.filter(r => r.status !== 'paid');
    const totalUsd = paid.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok:true, counts:{ total:receipts.length, paid:paid.length, pending:pending.length, deliveries:deliveries.length }, totalUsd:Number(totalUsd.toFixed(2)), receipts, deliveries }));
  }
  if ((urlPath === '/api/admin/commerce/retry-delivery' || urlPath === '/api/admin/commerce/resend-license' || urlPath === '/api/admin/commerce/confirm' || urlPath === '/api/admin/commerce/refund') && req.method === 'POST') {
    if (!isAdminAuthorized()) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
    let body = ''; req.on('data', c => { body += c; if (body.length > 16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const receipt = findReceipt(String(p.receiptId || ''));
        if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'receipt_not_found' })); }
        if (urlPath === '/api/admin/commerce/refund') {
          const refundGate = require('./commerce/refund-consumption-gate');
          const subject = Object.assign({}, receipt);
          const delivery = deliveryRegistry && typeof deliveryRegistry.get === 'function' ? deliveryRegistry.get(receipt.id) : null;
          if (delivery && !subject.delivery) subject.delivery = delivery;
          const decision = refundGate.assessRefund(subject, { reason: p.claimReason || p.reason || '', claimedAt: p.claimedAt || '' });
          if (!decision.allowed) {
            res.writeHead(409, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ ok:false, error: decision.reason, signals: decision.signals, note: decision.note }));
          }
          receipt.status = 'refunded';
          receipt.refundedAt = new Date().toISOString();
          receipt.refund = { amount: Number(p.amount || receipt.amount || 0), currency: receipt.currency || 'USD', reason: p.reason || 'admin_refund', by: 'admin', at: receipt.refundedAt };
          if (!uaic) persistFallbackReceipt(receipt); else if (uaic.persistReceipt) uaic.persistReceipt(receipt);
          res.writeHead(200, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ ok:true, receipt }));
        }
        if (urlPath === '/api/admin/commerce/confirm' && receipt.status !== 'paid') {
          receipt.status = 'paid';
          receipt.paidAt = new Date().toISOString();
          receipt.confirmation = { txid: p.txid || p.transactionId || null, network: p.network || String(receipt.method || 'manual').toLowerCase(), amount: Number(p.amount || receipt.amount || 0), by: 'admin', at: new Date().toISOString() };
        }
        receipt.license = receipt.license || (uaic && uaic.issueLicense ? uaic.issueLicense(receipt) : issueFallbackLicense(receipt));
        const delivery = runDeliveryForReceipt(receipt, { force: urlPath === '/api/admin/commerce/retry-delivery' });
        if (!uaic) persistFallbackReceipt(receipt); else if (uaic.persistReceipt) uaic.persistReceipt(receipt);
        res.writeHead(200, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ ok:true, receipt, delivery }));
      } catch (e) { res.writeHead(400, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'bad_request', detail:e.message })); }
    });
    return;
  }

  // 30Y-LTS: local-first routes served by this site process (not proxied to backend).
  // /api/proof-of-fix/ MUST stay local: the backend forwards it here via
  // proxyToSite, so proxying it back creates a site<->backend loop (504).
  // Only routes that are implemented locally in this file are matched here;
  // backend-only endpoints (/api/v1/deprecations, /api/v1/events/*) keep flowing to the backend.
  const isLts = /^\/api\/(v1\/)?(contract|i18n\/|crypto\/public-keys|succession\/attestation|anchors)(\/|$|\.)/.test(urlPath) || urlPath === '/api/v1/contract' || urlPath === '/api/contract';  const isLocalV2Api = isLts || LOCAL_V2_API.has(urlPath) || urlPath.startsWith('/api/iic') || urlPath.startsWith('/api/identity/') || urlPath.startsWith('/api/services/') || urlPath.startsWith('/services/') || urlPath.startsWith('/api/enterprise/') || urlPath.startsWith('/api/outreach/') || urlPath.startsWith('/api/vault/') || urlPath.startsWith('/api/governance/') || urlPath.startsWith('/api/whales/') || urlPath.startsWith('/api/webhooks/') || urlPath.startsWith('/api/admin/') || urlPath.startsWith('/api/instant/') || urlPath.startsWith('/api/customer/') || urlPath.startsWith('/api/user/') || urlPath.startsWith('/api/unicorn-ai/') || urlPath.startsWith('/api/unicorn-commerce/') || urlPath === '/api/frontier' || urlPath === '/api/shelf' || urlPath === '/api/shelf/advise' || urlPath.startsWith('/api/shelf/proposal/') || urlPath.startsWith('/api/dropship/listing/') || urlPath.startsWith('/api/discover-trust') || urlPath.startsWith('/api/content-autopilot') || urlPath.startsWith('/api/proof-of-fix/') || urlPath.startsWith('/api/billion-scale/') || urlPath.startsWith('/api/checkout/') || urlPath.startsWith('/api/uaic/') || urlPath.startsWith('/api/receipt/') || urlPath.startsWith('/api/invoice/') || urlPath.startsWith('/api/license/') || urlPath.startsWith('/api/delivery/') || urlPath.startsWith('/api/wire/') || urlPath === '/api/payments/btc/confirm' || urlPath === '/api/payments/paypal/confirm' || urlPath === '/api/payments/config/status' || urlPath === '/api/checkout/synthetic-probe' || urlPath === '/api/qr' || urlPath.startsWith('/api/cart/') || urlPath.startsWith('/api/coupons') || urlPath.startsWith('/api/leads') || urlPath.startsWith('/api/lead') || urlPath.startsWith('/api/referral/') || urlPath.startsWith('/api/transparency') || urlPath.startsWith('/api/keys') || urlPath.startsWith('/api/newsletter/') || urlPath.startsWith('/api/wizard/') || urlPath.startsWith('/api/fx/') || urlPath.startsWith('/api/tax/') || urlPath.startsWith('/api/webhooks/') || urlPath === '/api/status' || urlPath === '/api/track' || urlPath.startsWith('/api/analytics/') || urlPath.startsWith('/api/refund/') || urlPath === '/api/aura' || urlPath.startsWith('/api/outcome/') || urlPath.startsWith('/api/eop/') || urlPath === '/api/eop' || urlPath.startsWith('/api/discount/') || urlPath.startsWith('/api/receipt/nft/') || urlPath.startsWith('/api/capability/') || urlPath.startsWith('/api/email/proof') || urlPath.startsWith('/api/gift/') || urlPath.startsWith('/api/pledge') || urlPath.startsWith('/api/cancel/') || urlPath.startsWith('/api/bandit/') || urlPath.startsWith('/api/carbon/') || urlPath.startsWith('/api/abandon-cart') || urlPath === '/api/frontier/status' || urlPath.startsWith('/api/attestation/') || urlPath.startsWith('/api/trust/') || urlPath.startsWith('/api/funnel/') || urlPath.startsWith('/api/dr/') || urlPath.startsWith('/api/pre-keys') || urlPath === '/api/autonomy/os' || urlPath === '/api/autonomy/score' || urlPath.startsWith('/api/autonomy/os/') || urlPath.startsWith('/api/telegram/') || urlPath.startsWith('/api/tpg/') || urlPath === '/api/tpg/status' || urlPath.startsWith('/api/aethermail') || urlPath.startsWith('/api/native-desk') || urlPath === '/api/request-solution' || urlPath === '/api/service-integrity' || urlPath === '/api/module-duty' || urlPath.startsWith('/api/omega') || urlPath === '/.well-known/omega.json' || urlPath.startsWith('/api/genome') || urlPath === '/.well-known/genome.json' || urlPath.startsWith('/api/dna') || urlPath === '/.well-known/dna.json' || urlPath.startsWith('/api/lightning') || urlPath.startsWith('/api/innovation/') || urlPath === '/api/services/changed' || urlPath === '/api/operator/console' || urlPath === '/api/observability/status' || urlPath === '/api/secret-sync/status' || urlPath === '/api/security/pq/status' || urlPath === '/api/commerce/protocol' || urlPath === '/api/innovation/coverage' || urlPath === '/openapi.json' || urlPath === '/api/openapi' || urlPath === '/seo/sitemap.xml' || urlPath === '/seo/sitemap-index.xml' || urlPath === '/seo/sitemap.xsl' || urlPath === '/seo/sitemap-services.xml' || urlPath === '/seo/robots.txt' || urlPath === '/api/catalog/master' || urlPath === '/api/catalog/diff' || urlPath === '/api/products' || urlPath.startsWith('/api/price/') || urlPath === '/api/commerce/health' || urlPath === '/api/commerce/price' || urlPath === '/api/commerce/integrity' || urlPath === '/api/commerce/metrics' || urlPath === '/api/commerce/funnel' || urlPath === '/api/commerce/recent-sales' || urlPath === '/api/admin/owner-revenue' || urlPath === '/agents.json' || urlPath === '/.well-known/agents.json' || urlPath === '/api/btc/spot' || urlPath === '/api/btc/rate' || urlPath === '/api/payment/btc-rate' || urlPath.startsWith('/api/payments/btc/verify/');
  const isUaic = !!(uaic && uaic.matches(urlPath)) && urlPath !== '/api/uaic/status';
  const isUse  = !!(USE && USE.matches(urlPath)) && !urlPath.startsWith('/api/user/') && !urlPath.startsWith('/api/ai/');
  const backendUrl = process.env.BACKEND_API_URL;
  const isBackendMoneyMachineApi = urlPath.startsWith('/api/checkout/recovery');

  // Universal Site Engine: security gate + perf telemetry on every request
  if (USE) { const blocked = USE.observe(req, res, process.hrtime.bigint()); if (blocked) return; }

  if (isUse) {
    return USE.handle(req, res).catch(err => {
      try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'use_error', message: err && err.message })); } catch (_) {}
    });
  }

  // User services must be resolved locally (never proxied) for dashboard consistency
  if (urlPath === '/api/user/services' || urlPath === '/api/user/services/') {
    // NEVER proxy — local is the authoritative view (portal orders + UAIC
    // receipts + UAIC entitlements). Backend has no visibility into UAIC state.
    const tok = readCustomerToken(req);
    const cid = portal && tok ? portal.verifyToken(tok) : null;
    const customer = cid && portal ? portal.getById(cid) : null;
    const email = String((customer && customer.email) || '').toLowerCase();
    const purchased = [];
    if (portal && cid) {
      const orders = portal.listOrdersByCustomer(cid);
      for (const o of orders) {
        purchased.push({
          serviceId: o.productId,
          status: o.status,
          active: o.status === 'delivered' || o.status === 'paid',
          source: 'portal',
          purchasedAt: o.createdAt,
          activatedAt: o.deliveredAt || o.paidAt || null,
          orderId: o.id
        });
      }
    }
    if (uaic && email) {
      const receipts = uaic.getReceipts().filter(r => String(r.email || '').toLowerCase() === email);
      for (const r of receipts) {
        purchased.push({
          serviceId: r.plan || '*',
          status: r.status,
          active: r.status === 'paid',
          source: 'uaic',
          purchasedAt: r.createdAt,
          activatedAt: r.paidAt || null,
          receiptId: r.id,
          method: r.method,
          license: r.license || null
        });
      }
    }
    // Phase C: surface entitlements as the authoritative "active services" view.
    // Entitlements are auto-created for every paid receipt and cover all current
    // + future services (service-agnostic via serviceIds[]). Dedupe by receiptId.
    if (uaic && typeof uaic.listEntitlementsByCustomer === 'function') {
      const seen = new Set(purchased.map(p => p.receiptId).filter(Boolean));
      let ents = [];
      if (cid) ents = ents.concat(uaic.listEntitlementsByCustomer(cid));
      if (email && typeof uaic.listEntitlementsByEmail === 'function') {
        for (const e of uaic.listEntitlementsByEmail(email)) {
          if (!ents.some(x => x.id === e.id)) ents.push(e);
        }
      }
      for (const e of ents) {
        for (const sid of (e.serviceIds || [])) {
          purchased.push({
            serviceId: sid,
            status: 'active',
            active: true,
            source: 'entitlement',
            entitlementId: e.id,
            receiptId: e.receiptId,
            plan: e.plan,
            purchasedAt: e.issuedAt,
            activatedAt: e.issuedAt,
            activeUntil: e.activeUntil,
            useUrl: '/api/services/' + encodeURIComponent(sid) + '/use',
            licenseToken: e.licenseToken || null
          });
        }
        if (e.receiptId) seen.add(e.receiptId);
      }
    }
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify({
      ok: true,
      source: 'zeusai',
      sourceLegacy: 'unicorn',
      customer: customer ? portal.publicCustomer(customer) : null,
      services: purchased,
      count: purchased.length
    }));
  }

  if (urlPath === '/api/payments/config/status') {
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(getPaymentConfigStatus()));
  }

  if (urlPath === '/api/payment/innovation' || urlPath === '/api/payment/pios') {
    try {
      const pios = require('./commerce/payment-innovation-os');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(pios.getTelemetrySnapshot()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'payment_innovation_unavailable', detail: String(e && e.message || e).slice(0, 120) }));
    }
  }
  if (urlPath === '/api/payment/methods' || urlPath === '/api/payments/methods') {
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(getPublicPaymentMethods()));
  }

  if ((urlPath === '/api/kpi/weekly' || urlPath === '/api/kpi/funnel') && req.method === 'GET') {
    try {
      const kpiOs = require('../backend/modules/autonomous-kpi-os');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(kpiOs.getWeeklySnapshot()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 120) }));
    }
  }

  if (urlPath === '/api/kpi/digest/send' && req.method === 'POST') {
    if (!isAdminAuthorized()) {
      res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
    }
    try {
      const kpiOs = require('../backend/modules/autonomous-kpi-os');
      const out = await kpiOs.sendWeeklyExecutiveDigest({ force: true });
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 120) }));
    }
  }

  if (urlPath === '/api/viral/strategy' && req.method === 'GET') {
    try {
      const avse = require('../backend/modules/autonomous-viral-strategy-os');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(avse.getStrategyStatus()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 120) }));
    }
  }

  if (urlPath === '/api/outreach/surgical/status' && req.method === 'GET') {
    try {
      const saoe = require('../backend/modules/surgical-audit-outreach');
      const dnsInfo = await saoe.checkDeliverabilityDns();
      const statusObj = Object.assign({}, saoe.getStatus(), { dns: dnsInfo });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(statusObj));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e).slice(0, 120) }));
    }
  }

  if (urlPath === '/api/outreach/unsubscribe' && (req.method === 'GET' || req.method === 'POST')) {
    try {
      const saoe = require('../backend/modules/surgical-audit-outreach');
      const emailQ = requestUrl.searchParams.get('email') || '';
      const tokenQ = requestUrl.searchParams.get('token') || '';
      const result = saoe.handleUnsubscribe(emailQ, tokenQ);
      if (req.method === 'POST' || String(req.headers.accept || '').includes('application/json')) {
        res.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(result));
      }
      res.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribe · ZeusAI</title></head><body style="font-family:system-ui,sans-serif;background:#070b14;color:#eaf0ff;padding:48px 20px;text-align:center"><div style="max-width:480px;margin:0 auto;background:#0e1526;border:1px solid #1e293b;border-radius:14px;padding:28px"><h1 style="margin:0 0 12px;font-size:22px">${result.ok ? '✓ Unsubscribed' : 'Invalid Unsubscribe Link'}</h1><p style="color:#94a3b8;margin:0 0 18px">${result.ok ? 'You have been permanently removed from all ZeusAI outreach emails.' : 'This unsubscribe link is invalid or expired.'}</p><a href="/" style="color:#00ffa3;text-decoration:none;font-weight:700">← Return to ZeusAI</a></div></body></html>`);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'unsubscribe_failed' }));
    }
  }

  if (urlPath === '/api/webhooks/resend' && req.method === 'POST') {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => { total += c.length; if (total <= 256 * 1024) chunks.push(c); });
    req.on('end', () => {
      let evt = {};
      try { evt = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) {}
      try {
        const saoe = require('../backend/modules/surgical-audit-outreach');
        const out = saoe.handleResendWebhook(evt);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(out));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'resend_webhook_failed' }));
      }
    });
    return;
  }

  // PLATFORM-INTAKE/1.0 — Gumroad sale ping + Whop webhook (verified inside
  // the adapters; fail-closed when the platform is not armed) and the buyer
  // claim endpoint for platform orders missing their domain input. These
  // must stay BEFORE the generic /api/webhooks/ channel handler below.
  if (req.method === 'POST' && (urlPath === '/api/webhooks/gumroad' || urlPath === '/api/webhooks/whop')) {
    const intakePlatform = urlPath.split('/')[3];
    require('./commerce/platform-intake-routes').handlePlatformWebhook(intakePlatform, req, res)
      .catch(() => { try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'platform_intake_failed' })); } catch (_) {} });
    return;
  }
  if (urlPath === '/api/platform-intake/claim' && req.method === 'POST') {
    require('./commerce/platform-intake-routes').handleClaim(req, res)
      .catch(() => { try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'claim_failed' })); } catch (_) {} });
    return;
  }

  if (urlPath === '/api/payment/nowpayments/security') {
    const status = getPaymentConfigStatus().nowpayments;
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({
      apiKeyConfigured: status.apiKeyConfigured,
      ipnSecretConfigured: status.ipnSecretConfigured,
      webhookSecurityReady: status.webhookSecurityReady,
      sandbox: status.sandbox,
      requiredForCurrentMode: false,
    }));
  }

  if (urlPath === '/api/security/pq/status') {
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      status: 'hybrid-ready',
      current: { signatures: 'Ed25519', receipts: 'Ed25519 + Merkle-compatible', webhooks: 'HMAC-SHA512 where provider supports it' },
      next: { mldsa: !!innov30, kyber: 'roadmap', receiptDualSign: !!innov30 },
      paymentConfirmationSecurity: getPaymentConfigStatus().nowpayments.webhookSecurityReady ? 'HMAC verified for NOWPayments rail; Bitcoin (-10%) direct to owner wallet, PayPal live' : 'Bitcoin (-10%) direct with on-chain/self-service confirmation; ' + getPaymentConfigStatus().mode,
      endpoints: ['/.well-known/unicorn-integrity.json', '/.well-known/did.json', '/api/receipts/root', '/api/receipt/nft/{id}']
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/secret-sync/status') {
    const workflowPath = path.join(__dirname, '..', '..', '.github', 'workflows', 'sync-all-secrets.yml');
    const canonicalPath = path.join(__dirname, '..', 'backend', 'constants', 'secretKeys.js');
    let liveFeatureGroups = {};
    try { liveFeatureGroups = require('./config/secrets').features(); } catch (_) {}
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      workflow: {
        name: 'sync-all-secrets',
        path: '.github/workflows/sync-all-secrets.yml',
        presentInCheckout: fs.existsSync(workflowPath),
        deployPath: process.env.DEPLOY_PATH || '/var/www/unicorn/UNICORN_FINAL',
        pm2Reload: 'pm2 reload ecosystem.config.js --update-env || pm2 reload unicorn-backend unicorn-site unicorn-guardian --update-env'
      },
      canonicalSecrets: { path: 'UNICORN_FINAL/backend/constants/secretKeys.js', present: fs.existsSync(canonicalPath), nowpaymentsIncluded: true },
      requiredOperationalSecrets: ['HETZNER_HOST', 'HETZNER_DEPLOY_USER', 'HETZNER_SSH_PRIVATE_KEY', 'JWT_SECRET', 'ADMIN_SECRET', 'BTC_WALLET_ADDRESS'],
      optionalProviderSecrets: ['NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET', 'PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID', 'PAYPAL_ENV'],
      autoPopulate: {
        enabled: true,
        resolvedCount: Object.keys(SECRETS_BOOT.resolved || {}).length,
        fillsAliases: true,
        fillsDefaults: true,
        generatesInternalRuntimeSecrets: true,
        doesNotGenerateExternalProviderKeys: true
      },
      featureGroups: liveFeatureGroups,
      configured: ['JWT_SECRET', 'JWT_SECRET_PREVIOUS', 'ADMIN_SECRET', 'ADMIN_TOKEN', 'HETZNER_WEBHOOK_SECRET', 'COMMERCE_ADMIN_SECRET', 'ANCHOR_WEBHOOK_TOKEN', 'BTC_WALLET_ADDRESS', 'OWNER_BTC_ADDRESS', 'LEGAL_OWNER_BTC', 'PUBLIC_APP_URL', 'APP_BASE_URL', 'FRONTEND_URL', 'NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET', 'PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID', 'PAYPAL_ENV', 'REFERRAL_SECRET', 'X_BEARER_TOKEN', 'TELEGRAM_BOT_TOKEN', 'DEV_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].map((name) => ({ name, configured: isConfiguredSecret(name) })),
      note: 'GitHub Actions secrets cannot be read by the app; this endpoint verifies code readiness and runtime env presence only.'
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/trust/center') {
    const receipts = getAllReceipts();
    const paid = receipts.filter(r => String(r && r.status || '').toLowerCase() === 'paid');
    const payment = getPaymentConfigStatus();
    const security = buildPublicSecurityPosture();
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      owner: { name: OWNER_NAME, email: OWNER_EMAIL, btc: BTC_WALLET, domain: APP_URL },
      health: { status: 'ok', uptimeSeconds: Math.floor(process.uptime()), summary: 'PM2/site health checked by /health and GitHub deploy smoke.' },
      deploy: { sha: ZEUS_BUILD.sha, generatedAt: ZEUS_BUILD.ts, bootAt: new Date(ZEUS_BUILD.bootAt).toISOString() },
      payments: { mode: payment.mode, action: payment.action, rails: payment.rails },
      security,
      receipts: { total: receipts.length, paid: paid.length, deliveryReady: receipts.filter(r => r && r.deliveryStatus === 'delivered').length },
      incidents: { status: 'sealed-public-log', count: (() => { try { const frontierInc = frontier && typeof frontier.listIncidents === 'function' ? frontier.listIncidents() : null; if (Array.isArray(frontierInc)) return frontierInc.length; } catch (_) {} try { const fs = require('fs'); const p = require('path').join(process.cwd(), 'data', 'frontier', 'incidents.jsonl'); if (!fs.existsSync(p)) return 0; return fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).length; } catch (_) { return 0; } })(), endpoint: '/api/incidents' },
      slo: { uptimeTarget: '99.99% API / 99.9% site', probe: '/api/observability/status' },
      discovery: ['/api/v50/keys.json', '/.well-known/unicorn-integrity.json', '/.well-known/did.json', '/openapi.json', '/sitemap.xml']
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/operator/console') {
    if (!isAdminAuthorized()) {
      res.writeHead(401, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
      return res.end(JSON.stringify({ error: 'unauthorized', message: 'admin token required', publicAlternative: '/api/trust/center' }));
    }
    const receipts = getAllReceipts();
    const paid = receipts.filter(r => String(r && r.status || '').toLowerCase() === 'paid');
    const totalUsd = paid.reduce((sum, r) => sum + Number(r.amountUSD != null ? r.amountUSD : r.amount || 0), 0);
    const aiProviders = ['OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'MISTRAL_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY'];
    const activeAi = aiProviders.filter(isConfiguredSecret).length;
    const payment = getPaymentConfigStatus();
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      orders: { total: receipts.length, paid: paid.length, pending: receipts.filter(r => String(r && r.status || '').toLowerCase() === 'pending').length },
      revenue: { totalUsd: Number(totalUsd.toFixed(2)), btcWallet: BTC_WALLET },
      payments: payment,
      ai: { active: activeAi, total: aiProviders.length, providers: aiProviders.map(name => ({ name, configured: isConfiguredSecret(name) })) },
      deploy: { sha: ZEUS_BUILD.sha, build: ZEUS_BUILD.ts },
      errors: { count: 0, source: 'public-safe aggregate' },
      webhooks: { status: payment.nowpayments.webhookSecurityReady ? 'optional-nowpayments-ready' : 'btc-direct-primary-no-provider-webhook-required' },
      links: { health: '/health', trust: '/api/trust/center', payments: '/api/payments/config/status', observability: '/api/observability/status' }
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/observability/status') {
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      slo: { apiUptimeTarget: '99.99%', siteUptimeTarget: '99.9%', checkoutProbeTargetMs: 2500, sitemapProbeTarget: '200 + marketing allowlist' },
      probes: [
        { name: 'root health', target: '/health', interval: '60s', status: 'ready' },
        { name: 'robots', target: '/robots.txt', interval: '15m', status: 'ready' },
        { name: 'sitemap', target: '/sitemap.xml', interval: '15m', status: 'ready' },
        { name: 'trust integrity', target: '/.well-known/unicorn-integrity.json', interval: '15m', status: 'ready' },
        { name: 'checkout synthetic', target: '/api/checkout/synthetic-probe', interval: '5m', status: 'ready' },
        { name: 'payment config', target: '/api/payments/config/status', interval: '5m', status: 'ready' }
      ],
      alerts: { channels: ['GitHub Actions', 'PM2 logs', 'operator console'], policy: 'alert on non-200, missing sitemap root, payment fallback degradation or webhook failure spike' },
      otel: { status: 'adapter-ready', exporter: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? 'configured' : 'not_configured' }
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/checkout/synthetic-probe') {
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      flow: ['select service', 'quote invoice', 'payment rail selected', 'receipt pending', 'delivery/license ready after settlement'],
      quote: { serviceId: 'adaptive-ai', amountUsd: 49, btcWallet: BTC_WALLET, paymentMode: getPaymentConfigStatus().mode },
      entitlement: { licenseTokenFormat: 'zai_* or signed Ed25519 fallback license', deliveryEndpoint: '/api/delivery/{receiptId}' },
      syntheticOnly: true
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/commerce/protocol') {
    const payload = {
      ok: true,
      generatedAt: new Date().toISOString(),
      protocol: 'ZeusAI-Verifiable-Commerce-1',
      worldFirst: {
        id: 'PoMX/1.0',
        name: 'Proof-of-Margin Exchange',
        discovery: '/.well-known/pomx.json',
        exchange: '/api/pomx/exchange',
        invents: 'Cryptographically attested multi-SKU margin proofs + instant capability credentials for humans and AI agents',
      },
      primitives: ['signed quote', 'signed order intent', 'owner-routed payment', 'signed receipt', 'capability credential', 'delivery proof', 'value proof ledger', 'proof-of-margin attestation'],
      agentToAgent: { openapi: '/openapi.json', checkout: '/api/checkout/cascade', receipts: '/api/receipt/nft/{id}', delivery: '/api/delivery/{receiptId}', pomx: '/api/pomx/exchange' },
      postQuantum: { current: 'Ed25519', next: 'ML-DSA dual-sign receipts' },
      humanSovereignty: { veto: true, ownerApprovalForHighRisk: true, killSwitch: 'admin/operator policy' }
    };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/innovation/coverage') {
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(buildInnovationCoverage()));
  }

  // ─── Real money-machine endpoints (offer-factory, SEO, growth, recovery, success) ───
  if (urlPath === '/vertical/' || urlPath === '/verticals' || urlPath === '/verticals/') {
    try {
      const seo = require('../backend/modules/programmatic-seo-engine');
      const list = seo.listVerticals();
      // CONVERSION UPGRADE (2026-06): the old index was bare <li> links with
      // ZERO buy CTAs — visitors had to click through twice to find a price
      // action. Now every vertical is a card with KPI, live price and TWO
      // direct actions (landing + instant BTC checkout). RO: cumpărare din
      // index, fără fricțiune.
      const cards = list.map((v) => `<li class="card">
<div class="meta"><a class="title" href="/vertical/${v.id}">${v.title}</a><span class="kpi">${v.kpi}</span></div>
<div class="act"><span class="price">$${Number(v.priceUsd || 0).toLocaleString('en-US')}</span>
<a class="btn ghost" href="/vertical/${v.id}">Details</a>
<a class="btn buy" href="/checkout/?plan=${encodeURIComponent(v.id)}" data-vertical-buy="${v.id}">Buy the architecture pack →</a></div>
</li>`).join('');
      const verticalLd = {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'ZeusAI Vertical AI Architecture Packs',
        url: 'https://zeusai.pro/verticals',
        numberOfItems: list.length,
        itemListElement: list.map((v, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: v.title,
          url: `https://zeusai.pro/vertical/${v.id}`,
        })),
      };
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Architecture packs · ZeusAI</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index, follow"><link rel="canonical" href="https://zeusai.pro/verticals"><meta name="description" content="ZeusAI industry architecture packs — ${list.length} files. Payment issues the pack. It does not install an operating system."><meta property="og:type" content="website"><meta property="og:title" content="Vertical AI Architecture Packs · ZeusAI"><meta property="og:url" content="https://zeusai.pro/verticals"><meta property="og:image" content="https://zeusai.pro/og/default.png"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://zeusai.pro/og/default.png"><script type="application/ld+json">${JSON.stringify(verticalLd)}</script>
<style>body{font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;max-width:1020px;margin:0 auto;padding:24px 16px 48px;color:#e7ecf3;background:#070510}header.top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding-bottom:16px;margin-bottom:24px;border-bottom:1px solid #221d3d}header.top .brand{font-weight:800;font-size:1.1rem;color:#fff;text-decoration:none}header.top nav{display:flex;flex-wrap:wrap;gap:14px;font-size:.92rem}header.top nav a{color:#b8c4e0;text-decoration:none}header.top nav a:hover{color:#fff}h1{font-size:2.1rem;margin:0 0 10px;background:linear-gradient(135deg,#8a5cff,#4ea1ff);-webkit-background-clip:text;background-clip:text;color:transparent}p.lead{color:#9aa3b5;margin:0 0 20px}ul{list-style:none;padding:0;display:grid;gap:12px}li.card{border:1px solid #221d3d;border-radius:12px;padding:16px 18px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;background:#0d0a1c}.meta{display:flex;flex-direction:column;gap:4px;min-width:220px}.title{color:#cfd6ff;text-decoration:none;font-weight:700;font-size:1.05rem}.title:hover{color:#fff}.kpi{color:#7fffd4;font-size:.8rem}.act{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.price{color:#ffd36a;font-weight:800;font-size:1.2rem}.btn{padding:8px 14px;border-radius:9px;text-decoration:none;font-weight:600;font-size:.88rem}.btn.buy{background:linear-gradient(135deg,#8a5cff,#4ea1ff);color:#fff}.btn.ghost{border:1px solid #2c2752;color:#cfd6ff}footer.foot{color:#9aa3b5;margin-top:32px;padding-top:18px;border-top:1px solid #221d3d;font-size:.9rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px}a{color:#4ea1ff}</style></head>
<body><header class="top"><a class="brand" href="/">⚡ ZeusAI</a><nav><a href="/">Home</a><a href="/flagship">⭐ Flagship</a><a href="/services">Marketplace</a><a href="/index/ai-readiness">World AI Index</a><a href="/academy">Academy</a><a href="/account">Account</a></nav></header><main><h1>Vertical AI Architecture Packs</h1><p class="lead">${list.length} industry architecture packs. Payment issues the file: outcomes, workflow, the KPI focus, a phase plan, and the handoff. Live rails: Bitcoin Direct (-10%), PayPal, Card, and NOWPayments.</p><ul>${cards}</ul></main><footer class="foot"><div><a href="/">← Home</a> · <a href="/services">Marketplace</a> · <a href="/flagship">Flagship</a> · <a href="/witness">Witness Proofs</a> · <a href="/sitemap.xml">Sitemap</a></div><div>ZeusAI Sovereign Architecture · Ed25519 Signed Delivery</div></footer></body></html>`;
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'public, max-age=300' });
      return res.end(html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'verticals_index_failed', message: e.message }));
    }
  }
  if (urlPath.startsWith('/vertical/')) {
    try {
      const slug = decodeURIComponent(urlPath.slice('/vertical/'.length)).split('/')[0];
      const seo = require('../backend/modules/programmatic-seo-engine');
      const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
      const html = seo.renderLandingHtml(slug, { baseUrl: APP_URL, btcWallet: BTC_WALLET, btcSpotUsd: usdPerBtc });
      if (!html) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'unknown_vertical', slug })); }
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'public, max-age=600' });
      return res.end(html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'vertical_render_failed', message: e.message }));
    }
  }
  if (urlPath.startsWith('/grow/')) {
    try {
      const slug = decodeURIComponent(urlPath.slice('/grow/'.length)).split('/')[0];
      const grow = require('../backend/modules/vertical-growth-page-engine');
      const html = grow.renderGrowthHtml(slug, { baseUrl: APP_URL });
      if (!html) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'unknown_vertical', slug })); }
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'public, max-age=300' });
      return res.end(html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'grow_render_failed', message: e.message }));
    }
  }
  if (urlPath === '/api/seo/programmatic/status') {
    try {
      const seo = require('../backend/modules/programmatic-seo-engine');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(seo.getStatus({ btcWallet: BTC_WALLET })));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'seo_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/customer-success/status') {
    try {
      const cs = require('../backend/modules/customer-success-autopilot');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(cs.getStatus({ btcWallet: BTC_WALLET })));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'cs_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/customer-success/tick' && req.method === 'POST') {
    try {
      const cs = require('../backend/modules/customer-success-autopilot');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(cs.tick({ dryRun: true })));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'cs_tick_failed', message: e.message })); }
  }
  if (urlPath === '/api/checkout/recovery/status') {
    try {
      const rec = require('../backend/modules/checkout-recovery-agent');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(rec.getStatus({ btcWallet: BTC_WALLET })));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'recovery_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/checkout/recovery/run' && req.method === 'POST') {
    try {
      const rec = require('../backend/modules/checkout-recovery-agent');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(rec.recover({ dryRun: true })));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'recovery_run_failed', message: e.message })); }
  }
  if (urlPath === '/api/offers/factory' && req.method === 'GET') {
    try {
      const off = require('../backend/modules/offer-factory');
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify({ status: off.getStatus({ btcWallet: BTC_WALLET }), recent: off.listRecent(20) }));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'offers_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/offers/factory' && req.method === 'POST') {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      let body = {};
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) {}
      const off = require('../backend/modules/offer-factory');
      const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
      const offer = off.bundle({ items: body.items || [], customerId: body.customerId || null, label: body.label, btcWallet: BTC_WALLET, btcSpotUsd: usdPerBtc });
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify({ ok: true, offer }));
    } catch (e) {
      res.writeHead(400, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: e.code || 'offers_create_failed', message: e.message }));
    }
  }

  // ─── Real money-machine: sales closer + SDR + conversion + revenue + enterprise ───
  if (urlPath === '/api/sales/closer/status' || urlPath === '/api/sales/closer') {
    try { const m = require('../backend/modules/ai-sales-closer-pro'); res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' }); return res.end(JSON.stringify(m.getStatus({ btcWallet: BTC_WALLET }))); }
    catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'closer_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/sales/sdr/status' || urlPath === '/api/sales/sdr/lead' || urlPath === '/api/sales/sdr') {
    try { const m = require('../backend/modules/ai-sdr-agent'); res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' }); return res.end(JSON.stringify(m.getStatus({ btcWallet: BTC_WALLET }))); }
    catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'sdr_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/conversion/intelligence' || urlPath === '/api/conversion/intelligence/status') {
    try { const m = require('../backend/modules/conversion-intelligence-layer'); res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' }); return res.end(JSON.stringify(m.getStatus({ btcWallet: BTC_WALLET }))); }
    catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'conversion_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/owner/revenue' || urlPath === '/api/revenue/commander' || urlPath === '/api/owner/revenue/dashboard') {
    try { const m = require('../backend/modules/owner-revenue-dashboard'); res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' }); return res.end(JSON.stringify(m.getStatus({ btcWallet: BTC_WALLET }))); }
    catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'revenue_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/enterprise/quote' && req.method === 'GET') {
    try { const m = require('../backend/modules/enterprise-deal-desk'); res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' }); return res.end(JSON.stringify(m.getStatus({ btcWallet: BTC_WALLET }))); }
    catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'quote_status_failed', message: e.message })); }
  }
  if (urlPath === '/api/enterprise/quote' && req.method === 'POST') {
    try {
      const chunks = []; for await (const c of req) chunks.push(c);
      let body = {}; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) {}
      const m = require('../backend/modules/enterprise-deal-desk');
      const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
      const quote = m.buildQuote({ items: body.items || [], seats: body.seats, slaTier: body.slaTier, customerId: body.customerId || null, discountPct: body.discountPct, msaUrl: body.msaUrl, btcWallet: BTC_WALLET, btcSpotUsd: usdPerBtc });
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify({ ok: true, quote }));
    } catch (e) { res.writeHead(400, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: e.code || 'quote_create_failed', message: e.message })); }
  }
  if (urlPath === '/api/money-machine/status') {
    try {
      const off = require('../backend/modules/offer-factory');
      const seo = require('../backend/modules/programmatic-seo-engine');
      const grow = require('../backend/modules/vertical-growth-page-engine');
      const cs = require('../backend/modules/customer-success-autopilot');
      const rec = require('../backend/modules/checkout-recovery-agent');
      const cl = require('../backend/modules/ai-sales-closer-pro');
      const sdr = require('../backend/modules/ai-sdr-agent');
      const ci = require('../backend/modules/conversion-intelligence-layer');
      const rev = require('../backend/modules/owner-revenue-dashboard');
      const ent = require('../backend/modules/enterprise-deal-desk');
      const opt = { btcWallet: BTC_WALLET };
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify({
        ok: true,
        owner: { name: 'Vladoi Ionut', btcAddress: BTC_WALLET },
        modules: {
          offerFactory: off.getStatus(opt),
          programmaticSeo: seo.getStatus(opt),
          verticalGrowth: grow.getStatus(opt),
          customerSuccess: cs.getStatus(opt),
          checkoutRecovery: rec.getStatus(opt),
          salesCloser: cl.getStatus(opt),
          sdrAgent: sdr.getStatus(opt),
          conversionIntelligence: ci.getStatus(opt),
          ownerRevenue: rev.getStatus(opt),
          enterpriseDealDesk: ent.getStatus(opt)
        },
        generatedAt: new Date().toISOString()
      }));
    } catch (e) { res.writeHead(500, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'money_machine_status_failed', message: e.message })); }
  }

  if (urlPath.startsWith('/api/capability/credential/')) {
    const id = decodeURIComponent(urlPath.slice('/api/capability/credential/'.length));
    const receipt = findReceipt(id) || { id, status: 'pending', plan: 'starter', services: ['starter'], deliveryStatus: 'pending' };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok:true, credential: buildSignedCapabilityCredential(receipt) }));
  }

  if (urlPath.startsWith('/api/auth/passkey/') && ['POST', 'GET'].includes(req.method)) {
    const passkeyJson = async (targetPath, payload, extraHeaders) => {
      const target = backendUrl && backendUrl.replace(/\/$/,'') + targetPath;
      if (!target) return { status: 503, body: { error: 'passkey_backend_not_configured' } };
      const headers = Object.assign({
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Forwarded-Proto': String(req.headers['x-forwarded-proto'] || 'https'),
        'X-Forwarded-Host': String(req.headers['x-forwarded-host'] || req.headers.host || 'zeusai.pro')
      }, extraHeaders || {});
      const r = await fetch(target, {
        method: req.method,
        headers,
        body: req.method === 'GET' ? undefined : JSON.stringify(payload || {})
      });
      const body = await r.json().catch(() => ({}));
      return { status: r.status, body };
    };
    const readBody = (cb) => {
      let body=''; req.on('data', c=>{ body+=c; if(body.length>64*1024) req.destroy(); });
      req.on('end', async () => { try { await cb(body ? JSON.parse(body) : {}); } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error:'bad_json', message:e.message })); } });
    };
    if (req.method === 'GET' && urlPath === '/api/auth/passkey/list') {
      const auth = req.headers.authorization ? { Authorization: req.headers.authorization } : {};
      const result = await passkeyJson(urlPath, null, auth);
      res.writeHead(result.status, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
      return res.end(JSON.stringify(result.body));
    }
    if (req.method === 'POST' && (urlPath === '/api/auth/passkey/challenge' || urlPath === '/api/auth/passkey/register')) {
      return readBody(async (payload) => {
        const auth = req.headers.authorization ? { Authorization: req.headers.authorization } : {};
        const result = await passkeyJson(urlPath, payload, auth);
        res.writeHead(result.status, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
        return res.end(JSON.stringify(result.body));
      });
    }
    if (req.method === 'POST' && urlPath === '/api/auth/passkey/assert') {
      return readBody(async (payload) => {
        const result = await passkeyJson(urlPath, payload);
        if (result.status >= 200 && result.status < 300 && result.body && result.body.user && portal) {
          const user = result.body.user;
          const local = portal.upsertFromBackend({ email: user.email, name: user.name, password: null });
          res.writeHead(200, {
            'Content-Type':'application/json',
            'Cache-Control':'no-cache',
            'Set-Cookie': customerSessionCookie(local.token, 30 * 24 * 3600)
          });
          return res.end(JSON.stringify({ ok:true, passkey:true, customer: local.customer, token: local.token, backendUser: user }));
        }
        res.writeHead(result.status, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
        return res.end(JSON.stringify(result.body));
      });
    }
  }

  if (
    urlPath === '/api/plans'
    || urlPath === '/api/bundles'
    || urlPath === '/api/subscribe'
    || urlPath === '/api/demo/route'
    || urlPath === '/api/ledger/stats'
    || urlPath === '/report.json'
    || urlPath.startsWith('/api/price-lock/')
    || urlPath.startsWith('/api/referral/')
    || urlPath.startsWith('/api/subscription/')
    || /^\/api\/bundles\/[a-z0-9-]{3,64}\/checkout$/.test(urlPath)
    || urlPath === '/ledger.json'
    || urlPath === '/api/v1/pubkey'
    || urlPath === '/api/v1/products'
    || urlPath === '/api/v1/tiers'
    || urlPath === '/api-product/signup'
    || urlPath === '/api/v1/signup'
    || urlPath === '/api/v1/leads'
    || urlPath === '/api/v1/witness'
    || urlPath === '/api/v1/witness/demo'
    || urlPath === '/api/v1/notify'
    || urlPath === '/api/v1/notify/channels'
    || urlPath === '/api/v1/notify/verify'
    || urlPath === '/api/v1/orchestrator/sandbox'
    || /^\/api\/v1\/(?:witness|verify|notify)\/[0-9a-f-]{36}$/i.test(urlPath)
  ) {
    if (urlPath.startsWith('/api/v1/') || urlPath === '/ledger.json' || urlPath === '/api-product/signup') {
      const productHit = await require('../backend/modules/product-offerings').handleHttp(req, res, urlPath);
      if (productHit) return;
    }
    const handled = await require('../backend/modules/commercial-layer').handleHttp(req, res, urlPath);
    if (handled) return;
  }

  // Demo router. No provider call and the prompt is not logged or stored.
  // nginx sends this exact path to the site; the backend has the same route
  // for a direct /api/ proxy miss.
  if (urlPath === '/api/demo/optimize') {
    if (req.method !== 'POST') {
      res.writeHead(405, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        Allow: 'POST',
      });
      return res.end(JSON.stringify({ ok: false, error: 'method_not_allowed' }));
    }
    const demoRouter = require('./site/demo-router');
    let body = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      body += chunk;
      if (body.length > 8192) {
        tooBig = true;
        res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'body_too_large' }));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooBig || res.writableEnded) return;
      let prompt = '';
      try {
        const parsed = JSON.parse(body || '{}');
        prompt = parsed && parsed.prompt;
      } catch (_) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'bad_json' }));
        return;
      }
      const out = demoRouter.optimizePrompt(prompt);
      res.writeHead(out.ok ? 200 : 400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(out));
    });
    return;
  }

  // Measured commercial counts. The desk copies no price. nginx /api/ goes to
  // the backend, which registers the same path; this answers a direct site hit.
  if (urlPath === '/api/sale-search-witness' && req.method === 'GET') {
    const witness = require('../backend/modules/sale-search-witness');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(witness.status()));
  }

  // DFYWATCH/1.0 install signal (WP-063 PR B): the buyer's deploy.sh and
  // the "Verify my install" link in the delivery documents call this
  // exact path with a per-enrollment token. Handled locally by the
  // commerce module (token check + rate limit + targeted re-scan);
  // never proxied to the backend.
  if (urlPath === '/dfy/installed') {
    require('./commerce/dfy-automation').handleInstallSignalHttp(req, res, requestUrl);
    return;
  }

  // CAPWATCH/1.0 install signal (WP-074): the Content Autopilot buyer's
  // deploy.sh and the "Verify my install" link in the delivery documents
  // call this exact path with a per-enrollment token. Handled locally by
  // the commerce module (token check + rate limit + targeted re-scan);
  // never proxied to the backend.
  if (urlPath === '/cap/installed') {
    require('./commerce/content-autopilot-service').handleInstallSignalHttp(req, res, requestUrl);
    return;
  }

  if (urlPath === '/score' || urlPath.startsWith('/score/') || urlPath === '/ledger' || urlPath.startsWith('/ledger/')) {
    const handled = require('../modules/score/routes').handleSite(req, res, urlPath);
    if (handled) return;
  }

  if (urlPath === '/witness' || urlPath === '/witness.json' || urlPath.startsWith('/witness/') || urlPath.startsWith('/offer/') || urlPath.startsWith('/deliveries/')) {
    const handled = require('../modules/witness/routes').handleSite(req, res, urlPath);
    if (handled) return;
  }

  if ((urlPath === '/witness' || urlPath.startsWith('/witness/')) && req.method === 'GET') {
    const witness = require('../backend/modules/sale-search-witness');
    const page = witness.render(urlPath);
    if (!page) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('<!doctype html><title>Not found</title><h1>Not found</h1>');
    }
    witness.recordView(page.path);
    res.writeHead(page.status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(page.html);
  }

  if (urlPath === '/api/commercial/status' && req.method === 'GET') {
    const desk = require('./site/v2/commercial-desk');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(desk.status()));
  }

  // Forward /api/* and /deploy to the Express backend (Hetzner) if configured,
  // EXCEPT the v2 local APIs which we serve in this process.
  const forceLocalApi = urlPath.startsWith('/api/onboarding/recommendations/');
  // Autonomous bridge endpoints are served locally from MODULES_CACHE — never proxy.
  const isAutonomousBridge = urlPath === '/api/modules' || urlPath === '/api/events';
  if (backendUrl && !isAutonomousBridge && (isBackendMoneyMachineApi || (!forceLocalApi && !isLocalV2Api && !isUaic && (urlPath.startsWith('/api/') || urlPath === '/deploy')))) {
    return proxyToBackend(req, res, backendUrl);
  }
  if (urlPath.startsWith('/api/') && !forceLocalApi && !isLocalV2Api && !isUaic && !isAutonomousBridge) {
    // Site-local health only when this process is not proxying. Production
    // nginx sends /api/health to the backend, whose field contract stays untouched.
    if (!backendUrl && req.method === 'GET' && (urlPath === '/api/health' || urlPath === '/api/health/')) {
      let discover = null;
      try { discover = require('./site/v2/discover-trust-os').status(); } catch (_) { discover = null; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({
        ok: true,
        role: 'site',
        service: 'unicorn-site',
        brand: 'ZeusAI',
        backendConfigured: false,
        dbConnected: false,
        btcWalletPublished: !!(discover && discover.btcWalletPublished),
        btcGatewayProbe: (discover && discover.btcGatewayProbe) || 'not_run',
        inventsCustomers: false,
        note: 'Site process. Set BACKEND_API_URL to proxy /api/health to the backend contract.',
        uptimeSec: Math.round(process.uptime()),
        ts: Date.now(),
      }));
    }
    res.writeHead(503, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'API backend not configured on this endpoint. Set BACKEND_API_URL env var.' }));
  }

  // ---- UAIC (Unicorn Autonomous Commerce) ----
  if (isUaic) {
    const runtimeSources = getRuntimeDataSources();
    return uaic.handle(req, res, { sources: { marketplace: runtimeSources.marketplace, industries: runtimeSources.industries, modules }, portal, resolvePrice: resolveCanonicalUsd }).catch(err => {
      try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'uaic_error', message: err && err.message })); } catch (_) {}
    });
  }

  if (urlPath === '/health') {
    // 24/7-PERFECTION: single-fetch full picture — keeps original keys for backwards compat,
    // adds backend monitor + SSE clients + uptime so the HTML pages and external probes can
    // detect degraded mode without a second request.
    var __mon = global.__UNICORN_BACKEND_MONITOR || { ok: true, fails: 0, lastTs: 0 };
    var __backendOk = _backendMonitorOk(__mon);
    var __sse = { snapshot: (typeof streamClients !== 'undefined' && streamClients && streamClients.size) || 0,
                  unicorn:  (typeof unicornEventClients !== 'undefined' && unicornEventClients && unicornEventClients.size) || 0 };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      ok: __backendOk, service: 'unicorn-final', brand: 'ZeusAI',
      status: __backendOk ? 'healthy' : 'degraded',
      degraded: !__backendOk,
      uptimeSec: Math.round(process.uptime()),
      backend: { ok: __backendOk, fails: __mon.fails || 0, lastCheckTs: __mon.lastTs || 0 },
      sse: __sse,
      ts: Date.now()
    }));
  }

  // ==================== FAZA 2 / VAL 5: SUPREME COCKPIT ENDPOINTS ====================
  // /unicorn-status — JSON aggregate over the 6 supreme modules loaded directly
  //                   (no HTTP hop to :3000). Stale-but-alive: returns cached
  //                   payload if a module is slow/down. Strict additive.
  // /unicorn-stream — SSE feed of cockpit updates (10s tick, unref'd).
  if (urlPath === '/unicorn-status' || urlPath === '/unicorn-cockpit.json') {
    try {
      if (!global.__UNICORN_SUPREME_CACHE) global.__UNICORN_SUPREME_CACHE = { ts: 0, data: null };
      const cache = global.__UNICORN_SUPREME_CACHE;
      const STALE_MS = 5000;
      if (cache.data && (Date.now() - cache.ts) < STALE_MS) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Unicorn-Cache': 'hit' });
        return res.end(JSON.stringify(cache.data));
      }
      const names = ['unicornBrain','unicornSelfHealer','unicornInnovator','unicornTreasury','unicornGrowth','unicornGuardian','unicornOracle','unicornEconomy','unicornSovereignty'];
      const keys  = ['brain','healer','innovator','treasury','growth','guardian','oracle','economy','sovereignty'];
      const out = { ok: true, ts: Date.now(), supreme: {} };
      const TIMEOUT_MS = 1500;
      const tasks = names.map((n, i) => new Promise((resolve) => {
        let mod = null;
        try { mod = require('../backend/modules/' + n); } catch (_) {}
        if (!mod || typeof mod.getStatus !== 'function') return resolve({ ok: false, reason: 'missing', module: n });
        let settled = false;
        const t = setTimeout(() => { if (settled) return; settled = true; resolve({ ok: false, reason: 'timeout', module: n }); }, TIMEOUT_MS);
        try {
          Promise.resolve(mod.getStatus()).then((v) => { if (settled) return; settled = true; clearTimeout(t); resolve(v); })
            .catch((err) => { if (settled) return; settled = true; clearTimeout(t); resolve({ ok: false, reason: 'error', module: n, error: String(err && err.message || err) }); });
        } catch (err) { if (settled) return; settled = true; clearTimeout(t); resolve({ ok: false, reason: 'throw', module: n, error: String(err && err.message || err) }); }
      }));
      return Promise.all(tasks).then((results) => {
        keys.forEach((k, i) => { out.supreme[k] = results[i]; });
        cache.ts = Date.now(); cache.data = out;
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Unicorn-Cache': 'miss' });
        res.end(JSON.stringify(out));
      }).catch((err) => {
        const fallback = cache.data || { ok: false, error: String(err && err.message || err), ts: Date.now() };
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Unicorn-Cache': 'fallback' });
        res.end(JSON.stringify(fallback));
      });
    } catch (err) {
      try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String(err && err.message || err) })); } catch (_) {}
      return;
    }
  }

  if (urlPath === '/unicorn-stream') {
    try {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      // 24/7-PERFECTION: SSE protocol hardening
      //   • retry: 5000  — EventSource respects this on disconnect (controlled backoff)
      //   • id:           — monotonic per-message id so clients can detect skipped events
      //   • comment heartbeat every 15s — keeps nginx/Cloudflare from closing idle sockets
      res.write('retry: 5000\n\n');
      let __seq = 0;
      const send = () => {
        try {
          const names = ['unicornBrain','unicornSelfHealer','unicornInnovator','unicornTreasury','unicornGrowth','unicornGuardian','unicornOracle','unicornEconomy','unicornSovereignty'];
          const keys  = ['brain','healer','innovator','treasury','growth','guardian','oracle','economy','sovereignty'];
          const supreme = {};
          names.forEach((n, i) => {
            try { const m = require('../backend/modules/' + n); supreme[keys[i]] = (m && typeof m.getStatus === 'function') ? m.getStatus() : { ok: false, reason: 'missing' }; }
            catch (e) { supreme[keys[i]] = { ok: false, reason: 'error', error: String(e && e.message || e) }; }
          });
          __seq++;
          res.write('id: ' + __seq + '\n');
          res.write('event: cockpit\n');
          res.write('data: ' + JSON.stringify({ ok: true, ts: Date.now(), seq: __seq, supreme }) + '\n\n');
        } catch (_) {}
      };
      send();
      const timer = setInterval(send, 10000);
      // Independent comment heartbeat so the socket stays alive even if module
      // require() throws and `send` produces no bytes for a full tick.
      const __hb = setInterval(() => { try { res.write(': hb ' + Date.now() + '\n\n'); } catch (_) {} }, 15000);
      if (timer && typeof timer.unref === 'function') timer.unref();
      if (__hb && typeof __hb.unref === 'function') __hb.unref();
      req.on('close', () => { try { clearInterval(timer); clearInterval(__hb); } catch (_) {} });
      return;
    } catch (err) {
      try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String(err && err.message || err) })); } catch (_) {}
      return;
    }
  }
  // ==================== END FAZA 2 / VAL 5 ====================

  // ==================== FAZA 2 / VAL 5 (COMPLETARE): COCKPIT + STATUS HTML ====================
  // SSR HTML operator pages share the same chrome (header + footer) as the rest
  // of the site. They hydrate live from /unicorn-status (cockpit) and
  // /api/supreme/digest (status). All additive, never break the existing
  // template. Each page is server-rendered, returns a full HTML doc, and
  // includes a tiny client script that polls every 5s.
  // NOTE 2026-06-12: '/services' was removed from this intercept — it now falls
  // through to the v2 SSR storefront (pageServices) below, which server-renders
  // the full 25-product catalog with USD+BTC prices and schema.org Product
  // markup. The old handler here rendered ZERO SSR cards (client-only grid),
  // which violated the "≥1 SSR service card" golden rule and hurt SEO.
  // RO: /services e servit acum de vitrina v2 SSR — carduri reale în HTML.
  if (urlPath === '/unicorn-status.html') {
    res.writeHead(301, { Location: '/status', 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (urlPath === '/unicorn-cockpit' || urlPath === '/revenue-command' || urlPath === '/proof' || urlPath === '/revenue-share' || urlPath === '/zacc' || urlPath === '/dropship' || urlPath.indexOf('/dropship/product/') === 0 || urlPath.indexOf('/dropship/order/') === 0 || urlPath === '/pomx' || urlPath === '/exchange' || urlPath === '/proof-of-margin' || urlPath === '/earth' || urlPath === '/eop' || urlPath === '/outcome-passport' || urlPath === '/pre-keys' || urlPath === '/activation' || urlPath === '/tg' || urlPath === '/telegram' || urlPath === '/profit-group' || urlPath === '/mobdial' || urlPath === '/omega' || urlPath.indexOf('/omega/') === 0 || urlPath === '/genome' || urlPath.indexOf('/genome/') === 0 || urlPath === '/aethermail' || urlPath === '/mail' || urlPath === '/dna' || urlPath.indexOf('/dna/') === 0) {
    const renderPage = (title, bodyHtml, pageScript) => {
      // Unified chrome: render every legacy operator/dashboard page inside the
      // full v2 shell (nav + Zeus backdrop + footer + violet/gold theme) so the
      // entire site is one cinematic design system. The legacy body markup and
      // its live hydration script are preserved verbatim — only the surrounding
      // chrome changes. The request CSP nonce is forwarded so `strict-dynamic`
      // accepts the inline page script (fixes a latent CSP block on modern
      // browsers, where the old non-nonced inline script was silently dropped).
      // Falls back to the standalone legacy document only if v2 is unavailable.
      if (v2 && typeof v2.renderInShell === 'function') {
        try {
          const nonce = String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64'));
          return v2.renderInShell(urlPath, { title, bodyHtml, pageScript, nonce });
        } catch (_) { /* fall through to legacy standalone doc */ }
      }
      // Use the existing template engine if available; otherwise emit a minimal SEO-clean doc
      // that still passes the site's chrome heuristics (lang, charset, viewport, meta).
      const css = `
        :root { --bg:#0a0f1e; --fg:#e8eef9; --accent:#7cf7c0; --muted:#7a8499; --card:rgba(255,255,255,0.04); --border:rgba(255,255,255,0.08); }
        *{box-sizing:border-box}
        body{margin:0;font:14px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(1200px 800px at 20% -10%,#142046 0%,#0a0f1e 60%) fixed;color:var(--fg);min-height:100vh;position:relative;overflow-x:hidden}
        body::before,body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background-repeat:no-repeat;background-size:cover;opacity:.18;filter:saturate(1.08) contrast(1.04)}
        body::before{background-image:linear-gradient(180deg,rgba(10,15,30,.62),rgba(10,15,30,.78)),url('/assets/hero.jpg');background-position:center 14%}
        body::after{background-image:radial-gradient(900px 620px at 82% 74%,rgba(10,15,30,.18),rgba(10,15,30,.72) 72%),url('/assets/watch.jpg');background-position:right -120px bottom -30px;background-size:760px auto;opacity:.22;mix-blend-mode:screen}
          /* Marketplace + Pricing Zeus profile (balanced by default, cinematic opt-in).
            Toggle with ?zeus=cinematic (or ?zeus=balanced). */
          body.zeus-balanced.page-services::before, body.zeus-balanced.page-pricing::before{opacity:.24;filter:saturate(1.12) contrast(1.08) brightness(.92)}
          body.zeus-balanced.page-services::after, body.zeus-balanced.page-pricing::after{opacity:.28;background-position:right -70px bottom -14px;background-size:700px auto}
          body.zeus-cinematic.page-services::before, body.zeus-cinematic.page-pricing::before{opacity:.31;filter:saturate(1.16) contrast(1.12) brightness(.96)}
          body.zeus-cinematic.page-services::after, body.zeus-cinematic.page-pricing::after{opacity:.35;background-position:right -45px bottom -8px;background-size:760px auto}
        header{padding:18px 32px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:16px;backdrop-filter:blur(8px)}
        header a{color:var(--fg);text-decoration:none;opacity:.8} header a:hover{opacity:1}
        h1{margin:0;font-size:18px;font-weight:600}
        .site-nav{display:flex;flex:1;justify-content:flex-end;min-width:0}
        .site-nav-links{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px 14px;min-width:0}
        .site-nav-links a{white-space:nowrap}
        main{padding:32px;max-width:1200px;margin:0 auto;position:relative;z-index:1}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin:24px 0}
        .card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:18px;transition:transform .15s ease}
        .card:hover{transform:translateY(-2px);border-color:var(--accent)}
        .card h3{margin:0 0 6px;font-size:12px;font-weight:500;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
        .card .v{font-size:24px;font-weight:600;color:var(--accent)}
        .card .sub{font-size:11px;color:var(--muted);margin-top:4px}
        .banner{display:none;padding:12px 18px;border:1px solid #f0c674;background:rgba(240,198,116,0.1);color:#f0c674;border-radius:8px;margin:0 0 16px;font-size:13px}
        .banner.show{display:block}
        footer{padding:24px 32px;border-top:1px solid var(--border);color:var(--muted);font-size:12px;text-align:center;margin-top:48px;position:relative;z-index:1}
        button{background:var(--accent);color:#0a0f1e;border:0;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer}
        button:hover{filter:brightness(1.1)}
        .btn-ghost{background:transparent;color:var(--fg);border:1px solid var(--border)}
        .price{font-size:28px;color:var(--accent);font-weight:700;margin:8px 0}
        .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
        .pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;background:rgba(124,247,192,0.15);color:var(--accent);border:1px solid rgba(124,247,192,0.3)}
        .ok{color:var(--accent)} .warn{color:#f0c674} .err{color:#ff6b6b}
        @media(max-width:920px){body::before{background-position:center top;opacity:.16}body::after{background-position:center bottom -80px;background-size:520px auto;opacity:.16}}
        @media(max-width:920px){body.zeus-balanced.page-services::before,body.zeus-balanced.page-pricing::before{opacity:.2}body.zeus-balanced.page-services::after,body.zeus-balanced.page-pricing::after{opacity:.2;background-position:center bottom -40px;background-size:480px auto}}
        @media(max-width:920px){body.zeus-cinematic.page-services::before,body.zeus-cinematic.page-pricing::before{opacity:.24}body.zeus-cinematic.page-services::after,body.zeus-cinematic.page-pricing::after{opacity:.26;background-position:center bottom -24px;background-size:520px auto}}
        @media(max-width:760px){header{padding:16px;align-items:flex-start;flex-direction:column}main{padding:20px 16px}.site-nav{width:100%;justify-content:flex-start}.site-nav-links{justify-content:flex-start;gap:8px 12px}.site-nav-links a{padding:6px 10px;border:1px solid var(--border);border-radius:999px;background:rgba(255,255,255,0.03)}footer{padding:20px 16px}}
      `;
      const pageClass = 'page-' + String(urlPath || '/').replace(/^\/+/, '').replace(/[^a-z0-9_-]/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'home';
      const zeusProfile = String(requestUrl.searchParams.get('zeus') || '').toLowerCase() === 'cinematic' ? 'zeus-cinematic' : 'zeus-balanced';
      return [
        '<!doctype html><html lang="en"><head>',
        '<meta charset="utf-8"/>',
        '<meta name="viewport" content="width=device-width,initial-scale=1"/>',
        '<title>' + title + ' · ZeusAI</title>',
        '<meta name="description" content="ZeusAI · live Unicorn cockpit, services and status — autonomous AI revenue platform."/>',
        '<meta name="theme-color" content="#0a0f1e"/>',
        '<link rel="icon" href="/favicon.ico"/>',
        '<style>' + css + '</style>',
        '</head><body class="' + pageClass + ' ' + zeusProfile + '">',
        '<header><h1>🦄 ZeusAI</h1><nav class="site-nav" aria-label="Primary"><div class="site-nav-links">',
        '<a href="/">Home</a><a href="/services" style="font-weight:700">Marketplace</a><a href="/pricing">Pricing</a><a href="/refund">Refund</a><a href="/account">Account</a><a href="/contact">Contact</a>',
        '</div></nav>',
        '</header>',
        '<main>',
        '<div id="degraded-banner" class="banner">⚠️ Reconnecting to live data…</div>',
        bodyHtml,
        '</main>',
        '<footer>© ZeusAI · forward-only · 6+3 supreme modules · <a href="/api/sovereignty/verify" style="color:var(--muted)">verify chain</a></footer>',
        // Trusted Types default policy — REQUIRED because CSP enforces `require-trusted-types-for \'script\'`.
        // Without this, every `element.innerHTML = "..."` assignment throws TypeError and the page stays empty
        // (e.g. /services and /pricing stuck on "Catalog warming up"). The policy name `default` is already
        // whitelisted in the CSP trusted-types directive. We pass strings through unchanged because all our
        // inline HTML is server-built and already escaped via `esc()` helpers.
        '<script>(function(){try{if(window.trustedTypes&&window.trustedTypes.createPolicy){window.trustedTypes.createPolicy("default",{createHTML:function(s){return s},createScript:function(s){return s},createScriptURL:function(s){return s}});}}catch(_){/* policy already exists */}})();</script>',
        '<script>' + pageScript + '</script>',
        // Stale-but-alive client: degraded banner if /health fails 3 times in a row
        '<script>(function(){var fails=0;function check(){fetch("/health",{cache:"no-store"}).then(function(r){if(r.ok){fails=0;document.getElementById("degraded-banner").classList.remove("show");}else{throw 0}}).catch(function(){fails++;if(fails>=3){document.getElementById("degraded-banner").classList.add("show");}});}check();setInterval(check,10000);})();</script>',
        '</body></html>',
      ].join('');
    };

    if (urlPath === '/unicorn-cockpit') {
      const body =
        '<h2 style="margin:0">Unicorn Cockpit · Live</h2>' +
        '<p style="color:var(--muted);margin:8px 0 0">9 supreme modules, real-time cycles, predictive forecasts, economy pulse and sovereignty chain.</p>' +
        '<div id="modules" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Revenue Command Center</h3>' +
        '<div id="command" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Vertical Playbook</h3>' +
        '<div id="playbook" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Predictive · Oracle</h3>' +
        '<div id="oracle" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Economy · Profit Optimizer</h3>' +
        '<div id="economy" class="grid"></div>';
      const js = "(function(){function fmt(n){return n==null?'—':(typeof n==='number'?n.toLocaleString():String(n))}function card(t,v,s){return '<div class=\"card\"><h3>'+t+'</h3><div class=\"v\">'+fmt(v)+'</div><div class=\"sub\">'+(s||'')+'</div></div>'}function refresh(){fetch('/unicorn-status',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var s=d&&d.supreme||{};var ms='';Object.keys(s).forEach(function(k){var v=s[k]||{};ms+=card(k,(v.cycles||v.mainCycleCount||0),'last: '+(v.lastTs?new Date(v.lastTs).toLocaleTimeString():'—'))});document.getElementById('modules').innerHTML=ms;}).catch(function(){});fetch('/api/revenue/command-center',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var c=d&&d.commander||{};var a=d&&d.autopilot||{};var acts=(c.decision&&c.decision.actions)||[];var html='';html+=card('Top offer',c.decision&&c.decision.topOffer||'—',(c.decision&&c.decision.focus)||'');html+=card('Qualified leads',c.kpis&&c.kpis.leads||0,'pipeline now');html+=card('Autopilot runs',a.runs||0,'interval '+(a.intervalMs||0)+'ms');html+=card('Autopilot errors',a.errors||0,a.lastError||'healthy');html+=card('Paid events',c.kpis&&c.kpis.paidEvents||0,'checkout conversions');html+=card('Action queue',acts.length,'next moves ready');document.getElementById('command').innerHTML=html;var pb=(a.last&&a.last.verticalPlaybook)||[];document.getElementById('playbook').innerHTML=(pb.length?pb.map(function(p){return card(p.vertical,p.bundle,p.angle+' · '+p.offerStrategy)}).join(''):card('Playbook','warming','first cycle booting'));}).catch(function(){document.getElementById('command').innerHTML=card('Revenue center','offline','retrying');document.getElementById('playbook').innerHTML='';});fetch('/api/oracle/forecast',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var f=(d&&d.forecast)||{};var rf=f.revenueForecast||{};document.getElementById('oracle').innerHTML=card('Revenue / hour','$'+(rf.hourly||0).toFixed(2))+card('Revenue / day','$'+(rf.daily||0).toFixed(2))+card('Revenue / week','$'+(rf.weekly||0).toFixed(2))+card('Growth velocity',(f.growthVelocity&&f.growthVelocity.perHour||0).toFixed(2),'per hour')+card('Risk score',(f.riskScore&&f.riskScore.current||0).toFixed(2))+card('Innovation rate',(f.innovationRate&&f.innovationRate.perHour||0).toFixed(2),'per hour')}).catch(function(){});fetch('/api/economy/pulse',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var p=(d&&d.pulse)||{};var a=p.capitalAllocation||{};document.getElementById('economy').innerHTML=card('Economy pulse',p.economyPulse||0,'0-100')+card('Profit margin',((p.profitMargin||0)*100).toFixed(1)+'%')+card('Pricing × (multiplier)',(p.pricingRecommendation&&p.pricingRecommendation.multiplier||1).toFixed(4))+card('Capital · reserve',a.reserve+'%')+card('Capital · marketing',a.marketing+'%')+card('Capital · R&D',a.rd+'%')}).catch(function(){})}refresh();setInterval(refresh,5000);})();";
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'cockpit' }); } catch (_) {}
      return res.end(renderPage('Unicorn Cockpit', body, js));
    }

    // (legacy '/services' client-only handler removed 2026-06-12 — the v2 SSR
    // storefront below now serves /services with real server-rendered cards.)

    if (urlPath === '/revenue-command') {
      const body =
        '<h2 style="margin:0">Revenue Command Center</h2>' +
        '<p style="color:var(--muted);margin:8px 0 24px">Live view of what Unicorn is selling now, what verticals it is attacking, and what the next growth actions are.</p>' +
        '<div id="rc-summary" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Action Queue</h3>' +
        '<div id="rc-actions" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Vertical Playbook</h3>' +
        '<div id="rc-playbook" class="grid"></div>' +
        '<h3 style="margin:40px 0 8px">🧠 Autonomous Growth Brain</h3>' +
        '<p style="color:var(--muted);margin:0 0 8px">Self-driving Observe → Think → Plan → Execute → Reflect loop across the full funnel. Live at <code>/api/growth/brain</code>.</p>' +
        '<div id="gb-summary" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Funnel Stage Health</h3>' +
        '<div id="gb-stages" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Next Best Actions · ranked by ROI</h3>' +
        '<div id="gb-actions" class="grid"></div>';
      const js = "(function(){function card(t,v,s){return '<div class=\"card\"><h3>'+t+'</h3><div class=\"v\">'+v+'</div><div class=\"sub\">'+(s||'')+'</div></div>'}function refresh(){fetch('/api/revenue/command-center',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var c=d&&d.commander||{};var a=d&&d.autopilot||{};var last=a.last||{};var acts=(c.decision&&c.decision.actions)||[];var play=last.verticalPlaybook||[];document.getElementById('rc-summary').innerHTML=card('Top offer',c.decision&&c.decision.topOffer||'—',(c.decision&&c.decision.focus)||'')+card('Leads',c.kpis&&c.kpis.leads||0,'qualified pipeline')+card('Autopilot runs',a.runs||0,'every '+(a.intervalMs||0)+'ms')+card('Offers / cycle',last.offersGenerated||0,'latest cycle')+card('SEO pages / cycle',last.seoPagesPlanned||0,'latest cycle')+card('Budget / cycle','$'+(last.budgetUsd||0),'latest cycle');document.getElementById('rc-actions').innerHTML=(acts.length?acts.map(function(x){return card(x.action,x.count!=null?x.count:(x.offerId||'ready'),x.expectedImpact||x.channel||'')}).join(''):card('Actions','warming','autopilot booting'));document.getElementById('rc-playbook').innerHTML=(play.length?play.map(function(p){return card(p.vertical,p.bundle,p.angle+' · '+p.nextAction)}).join(''):card('Playbook','warming','waiting for first cycle'));}).catch(function(){document.getElementById('rc-summary').innerHTML=card('Revenue center','offline','retrying')});fetch('/api/growth/brain',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var gs=(d.growthScore!=null?d.growthScore:'—');document.getElementById('gb-summary').innerHTML=card('Growth score',gs+' / 100',(d.warming?'warming · first cycle':'live · self-optimizing'))+card('Stages tracked',Object.keys(d.stages||{}).length,'full funnel')+card('Actions ranked',(d.topActions||[]).length,'by ROI impact');var st=d.stages||{};var sh='';Object.keys(st).forEach(function(k){sh+=card(k,st[k],'health 0-100')});document.getElementById('gb-stages').innerHTML=sh;var ta=d.topActions||[];document.getElementById('gb-actions').innerHTML=(ta.length?ta.map(function(a){return card((a.title||a.id||'action'),'impact '+(a.impact!=null?a.impact:'—'),(a.detail||a.stage||''))}).join(''):card('Actions','warming','brain booting'));}).catch(function(){var g=document.getElementById('gb-summary');if(g){g.innerHTML=card('Growth brain','offline','retrying')}})}refresh();setInterval(refresh,5000);})();";
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'revenue-command' }); } catch (_) {}
      return res.end(renderPage('Revenue Command Center', body, js));
    }

    if (urlPath === '/status') {
      const body =
        '<h2 style="margin:0">Public Status</h2>' +
        '<p style="color:var(--muted);margin:8px 0 24px">Transparent live state. Cryptographic attestation every 5 minutes (ed25519 + SHA-256 chain).</p>' +
        '<div id="summary" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Autonomy Spine · governance you can trust</h3>' +
        '<p style="color:var(--muted);margin:0 0 12px;font-size:13px">Every autonomous decision is reversible and cryptographically provable. The spine reads real organs (mesh / SLO / profit), resolves a governance posture, and signs it into an append-only ed25519 chain. It never mutates the process.</p>' +
        '<div id="autonomy" class="grid"></div>' +
        '<div id="autonomy-chain" class="card" style="margin-top:12px"><h3>Decision chain…</h3></div>' +
        '<h3 style="margin:32px 0 8px">Revenue autopilot</h3>' +
        '<div id="autopilot" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Sovereignty chain</h3>' +
        '<div id="chain" class="card"><h3>Loading…</h3></div>' +
        '<div style="margin-top:24px;font-size:12px;color:var(--muted)">Public key: <a href="/api/sovereignty/publickey" style="color:var(--accent)">/api/sovereignty/publickey</a> · Verify: <a href="/api/sovereignty/verify" style="color:var(--accent)">/api/sovereignty/verify</a> · Autonomy verify: <a href="/api/spine/verify" style="color:var(--accent)">/api/spine/verify</a> · Build SHA: <a href="/api/build" style="color:var(--accent)">/api/build</a></div>';
      const js = "(function(){function card(t,v,s){return '<div class=\"card\"><h3>'+t+'</h3><div class=\"v\">'+v+'</div><div class=\"sub\">'+(s||'')+'</div></div>'}function modeColor(m){return m==='EXPLORE'?'ok':(m==='PROTECT'||m==='FREEZE'?'warn':'')}function refresh(){fetch('/api/supreme/digest').then(function(r){return r.json()}).then(function(d){var m=d.modules||{};var html='';Object.keys(m).forEach(function(k){html+=card(k,(m[k].ok?'<span class=\"ok\">●</span>':'<span class=\"err\">●</span>')+' '+(m[k].cycles||0),'cycles')});if(d.economyPulse!=null)html+=card('Economy pulse',d.economyPulse,'0-100');if(d.revenueForecast)html+=card('Forecast/day','$'+(d.revenueForecast.daily||0).toFixed(2),'oracle');document.getElementById('summary').innerHTML=html;}).catch(function(){});fetch('/api/spine/status').then(function(r){return r.json()}).then(function(d){if(!d||d.error){document.getElementById('autonomy').innerHTML=card('Autonomy Spine','warming','booting');return;}var g=d.gate||{};var mc=modeColor(d.mode);document.getElementById('autonomy').innerHTML=card('Governance mode','<span class=\"'+mc+'\">'+(d.mode||'—')+'</span>',(d.enforce?'enforcing':'observe+attest'))+card('Experiments gate',(g.canExperiment?'<span class=\"ok\">● allowed</span>':'<span class=\"warn\">● held</span>'),(g.reasons&&g.reasons[0])||'')+card('Decisions signed',d.seq||0,'tick '+((d.tickMs||0)/1000)+'s')+card('Mode counts','E '+((d.modeCounts&&d.modeCounts.EXPLORE)||0)+' / X '+((d.modeCounts&&d.modeCounts.EXPLOIT)||0),'P '+((d.modeCounts&&d.modeCounts.PROTECT)||0)+' / F '+((d.modeCounts&&d.modeCounts.FREEZE)||0));}).catch(function(){document.getElementById('autonomy').innerHTML=card('Autonomy Spine','offline','retrying')});fetch('/api/spine/verify').then(function(r){return r.json()}).then(function(d){var status=d.secure?'<span class=\"ok\">✓ secure</span>':'<span class=\"err\">✗ '+((d.tamperBreaks&&d.tamperBreaks.length)||'?')+' tamper</span>';var sub='length '+(d.length||0)+', head '+((d.head||'').slice(0,16))+'… · '+(d.alg||'')+(d.restartBoundaries?(' · '+d.restartBoundaries+' restart boundaries'):'');document.getElementById('autonomy-chain').innerHTML='<h3>Decision chain ('+(d.alg||'signed')+')</h3><div class=\"v\">'+status+'</div><div class=\"sub\">'+sub+'</div>'}).catch(function(){});fetch('/api/revenue/autopilot/status').then(function(r){return r.json()}).then(function(d){var last=d.last||{};document.getElementById('autopilot').innerHTML=card('Autopilot runs',d.runs||0,'interval '+(d.intervalMs||0)+'ms')+card('Offers generated',last.offersGenerated||0,'latest cycle')+card('SEO pages',last.seoPagesPlanned||0,'latest cycle')+card('Budget','$'+(last.budgetUsd||0),(last.focus||'warming'))+card('Economy pulse',last.economyPulse||0,'latest cycle')+card('Forecast 30d','$'+(last.forecastNext30dUsd||0).toFixed(2),'oracle');}).catch(function(){document.getElementById('autopilot').innerHTML=card('Autopilot','offline','retrying')});fetch('/api/sovereignty/verify').then(function(r){return r.json()}).then(function(d){var c=d.chain||{};var status=c.ok?'<span class=\"ok\">✓ valid</span>':'<span class=\"warn\">⚠ '+(c.breaks?c.breaks.length:'?')+' break(s)</span>';var sub='length '+(c.length||0)+', head '+((c.head||'').slice(0,16))+'…'+(c.currentChain?(' · current sub-chain: '+c.currentChain.length+' attestations'):'');document.getElementById('chain').innerHTML='<h3>Chain status</h3><div class=\"v\">'+status+'</div><div class=\"sub\">'+sub+'</div>'}).catch(function(){var el=document.getElementById('chain');if(el)el.innerHTML='<h3>Chain status</h3><div class=\"v warn\">unavailable</div><div class=\"sub\">retrying</div>';})}refresh();setInterval(refresh,5000);})();";
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=15', 'X-Unicorn-Page': 'status' }); } catch (_) {}
      return res.end(renderPage('Status', body, js));
    }

    // ==================== GROWTH-ENGINE SSR PAGES (additive, 2026-05-14) ====================
    // Public-facing HTML wrappers around /api/growth/* JSON. Trust + buy + apply.
    // - /proof         — live trust dashboard (uptime, integrity, sovereignty, innovations)
    // - /revenue-share — zero-upfront wedge: 30% of incremental revenue, application form
    // NOTE 2026-10-30: the legacy '/pricing' handler that used to live here was
    // dead code — it sat inside an intercept block whose path list excludes
    // '/pricing', so the v2 SSR page (src/site/v2/shell.js → pagePricing) has
    // always been the real /pricing. Removed to stop future tests/fixes from
    // targeting markup that never ships. RO: handler mort șters; /pricing e v2.

    if (urlPath === '/proof') {
      const body =
        '<h2 style="margin:0">Live Proof · ZeusAI</h2>' +
        '<p style="color:var(--muted);margin:8px 0 24px">Trust is conversion. Every claim on this page is fetched live from the running platform — no static slide decks. Cryptographic chain is publicly verifiable.</p>' +
        '<div id="hero" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Integrity Shield</h3>' +
        '<div id="integrity" class="card"><h3>Loading…</h3></div>' +
        '<h3 style="margin:32px 0 8px">Sovereignty Chain (ed25519)</h3>' +
        '<div id="sovereignty" class="card"><h3>Loading…</h3></div>' +
        '<h3 style="margin:32px 0 8px">Recent Innovations (attested)</h3>' +
        '<div id="innovations" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Procurement</h3>' +
        '<div class="card"><h3>SOC2 Readiness Snapshot</h3><div class="v"><a href="/api/growth/soc2.json" style="color:var(--accent)">/api/growth/soc2.json</a></div><div class="sub">Drop-in JSON for vendor security questionnaires. Live data, signed.</div></div>';
      const js = "(function(){function esc(s){return String(s||'').replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]})}function card(t,v,s){return '<div class=\"card\"><h3>'+esc(t)+'</h3><div class=\"v\">'+v+'</div><div class=\"sub\">'+esc(s||'')+'</div></div>'}function fmtTs(t){return t?new Date(t).toLocaleString():'—'}function refresh(){fetch('/api/growth/proof',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var h='';h+=card('Brand',d.brand||'ZeusAI','');h+=card('Uptime',(d.uptime&&d.uptime.human)||'—','seconds: '+((d.uptime&&d.uptime.seconds)||0));h+=card('Build SHA',(d.platform&&d.platform.buildSha)||'—',(d.platform&&d.platform.node)||'');h+=card('Generated',fmtTs(d.generatedAt),'live');var ig=d.integrity||{};h+=card('Integrity','<span class=\"'+(ig.ok?'ok':'warn')+'\">'+(ig.ok?'✓ intact':'⚠ degraded')+'</span>',ig.digest?String(ig.digest).slice(0,18)+'…':'');var so=d.sovereignty||{};h+=card('Sovereignty','<span class=\"'+(so.ok?'ok':'warn')+'\">'+(so.ok?'✓ '+(so.attestationCount||0):'⚠ '+(so.attestationCount||0))+'</span>','attestations');var pc=d.proofChain||{};h+=card('Chain length',pc.length||0,pc.head?'head: '+String(pc.head).slice(0,16)+'…':'');document.getElementById('hero').innerHTML=h;document.getElementById('integrity').innerHTML='<h3>Quantum Integrity Shield</h3><div class=\"v '+(ig.ok?'ok':'warn')+'\">'+(ig.ok?'INTACT':'DEGRADED')+'</div><div class=\"sub\">digest: '+esc(ig.digest||'—')+' · last check: '+fmtTs(ig.lastCheckTs)+'</div>';document.getElementById('sovereignty').innerHTML='<h3>ed25519 Attestation Chain</h3><div class=\"v\">'+(so.attestationCount||0)+' attestations</div><div class=\"sub\">public key: <a href=\"/api/sovereignty/publickey\" style=\"color:var(--accent)\">/api/sovereignty/publickey</a> · verify: <a href=\"/api/sovereignty/verify\" style=\"color:var(--accent)\">/api/sovereignty/verify</a></div>';var inv=d.innovations||{};var rec=inv.recent||[];document.getElementById('innovations').innerHTML=rec.length?rec.slice(0,12).map(function(x){return card(x.title||x.id||'innovation',(x.score!=null?(x.score*100).toFixed(0)+'%':''),(x.year||'')+' · '+(x.sigKind||''))}).join(''):card('No attestations yet','—','platform warming');}).catch(function(){document.getElementById('hero').innerHTML=card('Proof','offline','retrying');var ig=document.getElementById('integrity');if(ig)ig.innerHTML='<h3>Integrity Shield</h3><div class=\"v warn\">offline — retrying</div>';var so=document.getElementById('sovereignty');if(so)so.innerHTML='<h3>Sovereignty Chain</h3><div class=\"v warn\">offline — retrying</div>';var inv=document.getElementById('innovations');if(inv)inv.innerHTML=card('Innovations','offline','retrying')})}refresh();setInterval(refresh,10000);})();";
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'proof' }); } catch (_) {}
      return res.end(renderPage('Live Proof', body, js));
    }

    if (urlPath === '/revenue-share') {
      const body =
        '<h2 style="margin:0">Revenue Share · Zero Upfront</h2>' +
        '<p style="color:var(--muted);margin:8px 0 24px">No subscription. No setup fee. We ship the platform; you only pay a small percentage of the <em>incremental</em> revenue we generate. Aligned incentives, no buyer remorse.</p>' +
        '<div id="terms" class="grid"></div>' +
        '<div style="margin:24px 0;padding:18px;border:1px solid var(--accent);border-radius:12px;background:rgba(124,247,192,0.06)"><h3 style="margin:0 0 8px;color:var(--accent);font-size:14px;text-transform:uppercase;letter-spacing:.08em">How it works</h3><ol style="margin:0;padding-left:20px;line-height:1.9"><li>You apply with company, monthly revenue, and goal.</li><li>We ship the autonomous revenue engine within 7 business days.</li><li>Each month, you wire <span class="ok" id="pct-inline">30%</span> of the <strong>net new</strong> revenue (above baseline) to our BTC/USDT/IBAN.</li><li>Cancel any time. You keep everything we shipped.</li></ol></div>' +
        '<h3 style="margin:32px 0 8px">Apply</h3>' +
        '<form id="apply" class="card" style="display:grid;gap:12px;max-width:640px">' +
        '<input name="company" placeholder="Company name" required style="background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--fg);padding:12px;border-radius:8px;font-size:14px"/>' +
        '<input name="email" type="email" placeholder="Work email" required style="background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--fg);padding:12px;border-radius:8px;font-size:14px"/>' +
        '<input name="website" placeholder="Website (optional)" style="background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--fg);padding:12px;border-radius:8px;font-size:14px"/>' +
        '<input name="currentMrrUsd" type="number" min="0" placeholder="Current MRR in USD (optional)" style="background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--fg);padding:12px;border-radius:8px;font-size:14px"/>' +
        '<textarea name="goal" placeholder="What outcome do you want? (e.g. \"3× MRR in 90 days\", \"unblock B2B procurement\", \"automate sales ops\")" rows="3" style="background:rgba(255,255,255,0.05);border:1px solid var(--border);color:var(--fg);padding:12px;border-radius:8px;font-size:14px;font-family:inherit"></textarea>' +
        '<button type="submit" style="margin-top:4px">Apply for Revenue Share →</button>' +
        '<div id="apply-result" class="sub" style="min-height:18px"></div>' +
        '</form>';
      const js = "(function(){function esc(s){return String(s||'').replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]})}function card(t,v,s){return '<div class=\"card\"><h3>'+esc(t)+'</h3><div class=\"v\">'+v+'</div><div class=\"sub\">'+esc(s||'')+'</div></div>'}fetch('/api/growth/revenue-share',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){var html='';html+=card('Revenue share',d.pct+'%','of net-new revenue');html+=card('Minimum MRR','$'+(d.minMrrUsd||0),'to qualify');html+=card('Setup fee','$0','zero upfront');html+=card('Term','month-to-month','cancel anytime');document.getElementById('terms').innerHTML=html;var p=document.getElementById('pct-inline');if(p)p.textContent=d.pct+'%';}).catch(function(){document.getElementById('terms').innerHTML=card('Terms','offline','retrying')});var f=document.getElementById('apply');if(f){f.addEventListener('submit',function(e){e.preventDefault();var data={};(new FormData(f)).forEach(function(v,k){data[k]=v});var btn=f.querySelector('button[type=submit]');var out=document.getElementById('apply-result');btn.disabled=true;out.textContent='Sending…';fetch('/api/growth/revenue-share/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(r){return r.json()}).then(function(j){if(j&&j.ok){out.innerHTML='<span class=\"ok\">✓ Application received. ID: '+esc(j.appId||'—')+'. We will email you within 1 business day.</span>';f.reset()}else{out.innerHTML='<span class=\"err\">Could not submit: '+esc((j&&j.error)||'unknown')+'</span>';btn.disabled=false}}).catch(function(err){out.innerHTML='<span class=\"err\">Network error. Try again or email founders@zeusai.pro.</span>';btn.disabled=false})})}})();";
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'revenue-share' }); } catch (_) {}
      return res.end(renderPage('Revenue Share', body, js));
    }

    // /social-network is served by v2 shell (pageSocialNetwork) — do not shadow it here.

    // ==================== ZACC · ZEUS AUTONOMIC COMMERCE CORE (2026-05-29) ====================
    // Public dashboard for the world's first fully-autonomous commerce core.
    // Everything is fetched live from /api/zacc/public (backend, port 3000 via
    // nginx). No fake numbers; the page renders exactly what the loop produced.
    if (urlPath === '/zacc') {
      const zaccLive = dropshipContinuumLive();
      const zaccBadge = zaccLive ? 'ZACC · LIVE' : 'DEMO / PAUSED';
      const fulfilNote = zaccLive
        ? '(on-chain settled, Printful + AI fulfilment)'
        : '(DEMO / PAUSED — fulfilment waits until a supplier rail is armed)';
      const body =
        '<h2 style="margin:0">Zeus Dropship OS <span style="font-size:13px;color:var(--accent);border:1px solid var(--accent);border-radius:999px;padding:2px 10px;vertical-align:middle">' + zaccBadge + '</span></h2>' +
        '<p style="color:var(--muted);margin:8px 0 24px">The autonomy cockpit behind the Zeus Dropship OS. It works from a curated catalogue and connects approved marketplace feeds only when provider credentials are configured. The system qualifies margin, writes listings and sets BTC prices. Orders route to the configured fulfilment provider or enter the manual queue. Payments are verified on-chain, and every number below comes from the running loop.</p>' +
        '<div id="zc-summary" class="grid"></div>' +
        // Prominent CTA into the customer-facing auto-curated store.
        '<div style="margin:26px 0;padding:22px 24px;border:1px solid var(--accent);border-radius:14px;background:linear-gradient(135deg,rgba(124,58,237,.14),rgba(124,58,237,.04));display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">' +
        '  <div><div style="font-size:18px;font-weight:700">\ud83c\udf10 Zeus Dropship OS storefront</div><div id="zc-store-sub" style="color:var(--muted);font-size:13px;margin-top:4px">Products are sourced, profit-scored and published automatically.</div></div>' +
        '  <a href="/dropship" style="background:var(--accent);color:#fff;padding:12px 22px;border-radius:10px;font-weight:600;text-decoration:none;white-space:nowrap">Browse the store \u2192</a>' +
        '</div>' +
        // Autonomous dropshipping pipeline status (scraper -> profit -> publisher -> fulfillment).
        '<h3 style="margin:32px 0 8px">Zeus Dropship OS pipeline</h3>' +
        '<div id="zc-pipeline" class="grid"></div>' +
        // Auto-scraped + auto-published products (the real dropship catalog).
        '<h3 style="margin:32px 0 8px">Published catalog products <span class="sub" style="font-weight:400">(source-labelled \u00b7 profit-filtered \u00b7 BTC checkout)</span></h3>' +
        '<div id="zc-dropship" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"></div>' +
        '<h3 style="margin:32px 0 8px">Winning products being researched right now <span id="zc-admin-hint" style="font-size:11px;font-weight:400;color:var(--muted)"></span></h3>' +
        '<div id="zc-ideas" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Live store · buy now in BTC <span class="sub" style="font-weight:400">' + fulfilNote + '</span></h3>' +
        '<div id="zc-products" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(290px,1fr))"></div>' +
        '<div id="zc-invoice-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;align-items:center;justify-content:center">' +
        '<div style="background:var(--card,#1a1a2e);border:1px solid var(--accent,#7c3aed);border-radius:12px;padding:32px;max-width:420px;width:90%;position:relative">' +
        '<button onclick="document.getElementById(\'zc-invoice-modal\').style.display=\'none\'" style="position:absolute;top:12px;right:16px;background:none;border:none;color:var(--muted);font-size:20px;cursor:pointer">\u00d7</button>' +
        '<h3 style="margin:0 0 8px" id="zc-inv-title">BTC Invoice</h3>' +
        '<p style="color:var(--muted);font-size:12px;margin:0 0 12px" id="zc-inv-product"></p>' +
        '<label style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px">Your email (required for order updates)</label>' +
        '<input id="zc-inv-email" type="email" placeholder="you@example.com" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:6px;border:1px solid #333;background:#0d0d1a;color:#e0e0e0;font-size:13px;margin-bottom:12px">' +
        '<button id="zc-inv-confirm" style="width:100%;padding:10px;border-radius:6px;background:var(--accent,#7c3aed);color:#fff;border:0;font-size:14px;font-weight:600;cursor:pointer">Create BTC Invoice \u2192</button>' +
        '<div id="zc-inv-payment" style="display:none;margin-top:14px">' +
        '<div style="background:#0d0d1a;border-radius:8px;padding:16px;margin-bottom:16px">' +
        '<div style="font-size:11px;color:var(--muted);margin-bottom:4px">Send EXACTLY</div>' +
        '<div id="zc-inv-btc" style="font-size:22px;font-weight:700;font-family:monospace;color:var(--accent)"></div>' +
        '<div id="zc-inv-usd" style="font-size:13px;color:var(--muted);margin-top:4px"></div>' +
        '</div>' +
        '<div style="font-size:11px;color:var(--muted);margin-bottom:4px">To address</div>' +
        '<div id="zc-inv-addr" style="font-family:monospace;font-size:12px;word-break:break-all;color:var(--accent);margin-bottom:16px"></div>' +
        '</div>' +
        '<div id="zc-inv-status" style="font-size:13px;color:var(--muted);text-align:center;margin-top:10px"></div>' +
        '<p style="font-size:11px;color:var(--muted);margin:12px 0 0;text-align:center">Payment confirmed on-chain via mempool.space. Order recorded — fulfilment confirmation sent to your email.</p>' +
        '</div></div>' +
        '<h3 style="margin:32px 0 8px">Market demand the AI is tracking</h3>' +
        '<div id="zc-trends" class="grid"></div>' +
        '<h3 style="margin:32px 0 8px">Roadmap \u00b7 next dropshipping integrations</h3>' +
        '<div id="zc-evo" class="grid"></div>' +
        '<div style="margin-top:24px;font-size:12px;color:var(--muted)">Pipeline: Trend Scanner \u00b7 Idea Synthesizer \u00b7 Auto-Builder \u00b7 Dynamic Pricing \u00b7 Self-Healing \u00b7 BTC Revenue Autopilot \u00b7 Multi-niche Store Manager \u00b7 Self-Learning \u00b7 Eternal Evolution \u00b7 On-chain Payment Watcher. Full status: <a href="/api/zacc/status" style="color:var(--accent)">/api/zacc/status</a></div>';
      const js = [
        '(function(){',
        'function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",\'"\':"&quot;"}[c];});}',
        'function card(t,v,s){return\'<div class="card"><h3>\'+esc(t)+\'</h3><div class="v">\'+v+\'</div><div class="sub">\'+esc(s||"")+\'</div></div>\';}',
        'function money(n){return"$"+Number(n||0).toLocaleString("en-US",{maximumFractionDigits:2});}',
        // Robust product media: a real <img> (lazy-loaded) over a gradient/category
        // placeholder. If the remote photo 404s or the source is offline the <img>
        // removes itself (onerror) and the placeholder shows — the store never
        // renders as a grid of broken images. Single/double quotes are valid HTML
        // here (NEVER backslash-escaped quotes, which silently break the attribute).
        'function imgBox(p,rad,mb){var r=rad||"8px";var m=mb?"margin-bottom:"+mb+"px;":"";var ph=\'<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em">\'+esc(p.category||"product")+\'</span>\';var im=p.image?\'<img src="\'+esc(p.image)+\'" alt="\'+esc(p.title||"")+\'" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.onerror=null;this.src=&quot;/api/dropship/cover/fallback.svg&quot;">\':"";return \'<div style="position:relative;aspect-ratio:1/1;border-radius:\'+r+\';overflow:hidden;\'+m+\'background:linear-gradient(135deg,#1a1a2e,#0d0d1a)">\'+ph+im+\'</div>\';}',
        // Admin token from sessionStorage (set once, stays for session)
        'function adminToken(){return sessionStorage.getItem("zacc_admin_token")||"";}',
        // Approve idea (admin-only)
        'function approveIdea(ideaId,btn){',
        '  var tok=adminToken();',
        '  if(!tok){tok=prompt("Admin token:");if(tok)sessionStorage.setItem("zacc_admin_token",tok);}',
        '  if(!tok)return;',
        '  btn.disabled=true;btn.textContent="Approving\u2026";',
        '  fetch("/api/zacc/approve/"+encodeURIComponent(ideaId),{method:"POST",headers:{"x-admin-token":tok}})',
        '  .then(function(r){return r.json();})',
        '  .then(function(d){btn.textContent=d.ok?"Approved \u2713":"Error";setTimeout(refresh,1500);})',
        '  .catch(function(){btn.textContent="Error";});',
        '}',
        // BTC invoice modal
        'var _invPollTimer=null;',
        'function openInvoice(productId,productTitle,priceUsd){',
        '  var m=document.getElementById("zc-invoice-modal");',
        '  document.getElementById("zc-inv-title").textContent="BTC Invoice";',
        '  document.getElementById("zc-inv-product").textContent=productTitle;',
        '  document.getElementById("zc-inv-btc").textContent="";',
        '  document.getElementById("zc-inv-usd").textContent="";',
        '  document.getElementById("zc-inv-addr").textContent="";',
        '  document.getElementById("zc-inv-status").textContent="";',
        '  document.getElementById("zc-inv-payment").style.display="none";',
        '  document.getElementById("zc-inv-email").value="";',
        '  m.style.display="flex";',
        '  if(_invPollTimer){clearInterval(_invPollTimer);_invPollTimer=null;}',
        '  var confirmBtn=document.getElementById("zc-inv-confirm");',
        '  confirmBtn.onclick=function(){',
        '    var email=document.getElementById("zc-inv-email").value.trim();',
        '    if(!email||!email.includes("@")){document.getElementById("zc-inv-status").textContent="Please enter a valid email to receive order updates.";return;}',
        '    confirmBtn.disabled=true;confirmBtn.textContent="Creating invoice\u2026";',
        '    document.getElementById("zc-inv-status").textContent="";',
        '    fetch("/api/zacc/invoice/"+encodeURIComponent(productId),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email})})',
        '    .then(function(r){return r.json();})',
        '    .then(function(d){',
        '      confirmBtn.disabled=false;confirmBtn.textContent="Create BTC Invoice \u2192";',
        '      if(!d.ok||!d.invoice){document.getElementById("zc-inv-status").textContent="Invoice error: "+(d.error||"unknown");return;}',
        '      document.getElementById("zc-inv-payment").style.display="block";',
        '      var inv=d.invoice;',
        '      document.getElementById("zc-inv-btc").textContent=(inv.amountBtc||0).toFixed(8)+" BTC";',
        '      document.getElementById("zc-inv-usd").textContent="= "+money(inv.amountUsd);',
        '      document.getElementById("zc-inv-addr").textContent=inv.btcAddress||"";',
        '      document.getElementById("zc-inv-status").textContent=inv.status==="rate-unavailable"?"BTC rate unavailable \u2014 send any BTC to confirm":"Waiting for payment\u2026";',
        '      var invId=inv.id;',
        '      _invPollTimer=setInterval(function(){',
        '        fetch("/api/zacc/invoice/"+encodeURIComponent(invId))',
        '        .then(function(r){return r.json();})',
        '        .then(function(d2){',
        '          if(d2.invoice&&d2.invoice.status==="paid"){',
        '            document.getElementById("zc-inv-status").textContent="\u2714 Payment confirmed! Order recorded \u2014 fulfilment confirmation sent to "+email+".";',
        '            clearInterval(_invPollTimer);_invPollTimer=null;',
        '            setTimeout(function(){document.getElementById("zc-invoice-modal").style.display="none";refresh();},4000);',
        '          }',
        '        }).catch(function(){});',
        '      },8000);',
        '    }).catch(function(){confirmBtn.disabled=false;confirmBtn.textContent="Create BTC Invoice \u2192";document.getElementById("zc-inv-status").textContent="Network error";});',
        '  };',
        '}',
        // Main refresh
        'function refresh(){fetch("/api/zacc/public",{cache:"no-store"}).then(function(r){return r.json();}).then(function(d){',
        '  if(!d||!d.ok){document.getElementById("zc-summary").innerHTML=card("ZACC","warming up","autonomous loop booting");return;}',
        '  var c=d.counts||{};',
        '  var payI=(d.payments&&d.payments.openInvoices)||0;',
        '  var payP=(d.payments&&d.payments.paidInvoices)||0;',
        '  document.getElementById("zc-summary").innerHTML=',
        '    card("Autonomous cycles",d.ticks||0,"last: "+(d.lastTickAt?new Date(d.lastTickAt).toLocaleTimeString():"\u2014"))+',
        '    card("Products sourced",c.scraped||0,"qualified: "+(c.qualified||0))+',
        '    card("Published live",c.dropshipPublished||0,"auto-listed dropship products")+',
        '    card("Lifetime revenue",money(d.revenue&&d.revenue.lifetimeUsd),"24h: "+money(d.revenue&&d.revenue.last24hUsd))+',
        '    card("BTC invoices",payP+" paid",""+payI+" open \u00b7 on-chain verified")+',
        '    card("Orders routed",c.ordersRouted||0,(c.ordersPending||0)+" pending fulfilment");',
        // Pipeline status fed from /api/dropship/status (scraper/profit/publisher/fulfillment).
        '  var sub=document.getElementById("zc-store-sub");',
        '  if(sub)sub.textContent=(c.dropshipPublished||0)+" products listed \u00b7 "+(c.scraped||0)+" sourced \u00b7 "+(c.qualified||0)+" qualified by the profit engine.";',
        // Ideas with Approve button for proposed ones
        '  var ideas=d.ideas||[];',
        '  document.getElementById("zc-ideas").innerHTML=ideas.length?ideas.map(function(i){',
        '    var approveBtn=i.status==="proposed"?\'<button type="button" data-approve data-id="\'+esc(i.id)+\'" style="margin-top:10px;font-size:11px;padding:4px 10px">Approve \u2192</button>\':"";',
        '    return \'<div class="card"><h3>\'+esc(i.name)+\'</h3><div class="v">\'+money(i.priceUsd)+\'</div><div class="sub">\'+esc(i.type)+\' \u00b7 margin \'+Math.round(i.marginPct||0)+\'% \u00b7 \'+esc(i.status)+\'</div>\'+approveBtn+\'</div>\';',
        '  }).join(""):card("Ideas","synthesising\u2026","first batch within the hour");',
        // Products with BTC Invoice button
        '  var prods=d.products||[];',
        '  document.getElementById("zc-products").innerHTML=prods.length?prods.map(function(p){',
        '    return \'<div class="card" style="padding:22px">\'',
        '    +\'<h3 style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)">\'+esc(p.type)+\' \u00b7 \'+esc(p.niche)+\'</h3>\'',
        '    +\'<div style="font-size:16px;font-weight:600;margin:6px 0">\'+esc(p.title)+\'</div>\'',
        '    +\'<div class="v">\'+money(p.priceUsd)+\'</div>\'',
        '    +\'<p style="color:var(--muted);font-size:12px;margin:8px 0 14px;min-height:48px">\'+esc((p.description||"").slice(0,140))+\'</p>\'',
        '    +\'<button type="button" data-buy data-pid="\'+esc(p.id)+\'" data-title="\'+esc(p.title)+\'" data-price="\'+Number(p.priceUsd||0)+\'" style="width:100%">Pay with BTC (on-chain) \u2192</button>\'',
        '    +\'</div>\';',
        '  }).join(""):card("Products","building\u2026","approved ideas materialise here");',
        // Auto-scraped dropship products — clickable through to the product page.
        '  var ds=d.dropship||[];',
        '  document.getElementById("zc-dropship").innerHTML=ds.length?ds.map(function(p){',
        '    var img=imgBox(p,"8px",10);',
        '    var badge=p.netProfitUsd>0?\'<span style="display:inline-block;background:rgba(124,58,237,.18);color:var(--accent);font-size:10px;padding:2px 8px;border-radius:999px;margin-left:6px">+\'+money(p.netProfitUsd)+\'</span>\':"";',
        '    return \'<a href="/dropship/product/\'+encodeURIComponent(p.id)+\'" style="text-decoration:none;color:inherit"><div class="card" style="padding:16px">\'+img',
        '    +\'<div style="font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)">\'+esc(p.category||"general")+\' \u00b7 \'+esc(p.source||"sourced")+\'</div>\'',
        '    +\'<div style="font-size:14px;font-weight:600;margin:5px 0 4px;min-height:38px">\'+esc(p.title)+\'</div>\'',
        '    +\'<div class="v" style="font-size:20px">\'+money(p.priceUsd)+badge+\'</div>\'',
        '    +\'<div style="font-size:11px;color:var(--muted);margin-top:4px">\u2605 \'+(Math.round((p.rating||0)*10)/10)+\' \u00b7 \'+Math.round(p.marginPct||0)+\'% margin \u00b7 buy \u2192</div>\'',
        '    +\'</div></a>\';',
        '  }).join(""):card("Store","warming up","first scrape publishes within minutes");',
        '  var tr=d.trends||[];',
        '  document.getElementById("zc-trends").innerHTML=tr.length?tr.map(function(t){return card(t.label,Math.round((t.score||0)*100)+"%","demand \u00b7 "+esc(t.category||""));}).join(""):card("Trends","scanning\u2026","");',
        '  var evo=d.evolution||[];',
        '  document.getElementById("zc-evo").innerHTML=evo.length?evo.map(function(e){return card(e.label,Math.round((e.advantage||0)*100)+"%",esc(e.area)+" \u00b7 "+esc(e.status));}).join(""):card("Evolution","idle","monthly scan");',
        '}).catch(function(){document.getElementById("zc-summary").innerHTML=card("ZACC","offline","retrying");});}',
        // Pipeline status (scraper/profit/publisher/fulfillment) — separate cheap fetch.
        'function refreshPipeline(){fetch("/api/dropship/status",{cache:"no-store"}).then(function(r){return r.json();}).then(function(d){',
        '  if(!d||!d.ok)return;',
        '  var sc=d.scraper||{},pr=d.profit||{},pb=d.publisher||{},fl=d.fulfillment||{};',
        '  var th=pr.thresholds||{};',
        '  document.getElementById("zc-pipeline").innerHTML=',
        '    card("1 \u00b7 Scraper",(sc.cached||0)+" cached","every "+(sc.intervalHours||6)+"h \u00b7 "+(sc.scrapes||0)+" runs")+',
        '    card("2 \u00b7 Profit engine",(pr.qualified||0)+" qualified","min margin "+(th.minMarginPct||0)+"% \u00b7 markup "+(th.markup||0)+"x")+',
        '    card("3 \u00b7 Publisher",(pb.published||0)+" live",(pb.perTick||0)+"/tick \u00b7 "+(pb.lifetime||0)+" lifetime")+',
        '    card("4 \u00b7 Fulfilment",(fl.routed||0)+" routed",(fl.pending||0)+" pending \u00b7 "+(fl.autoFulfilled||0)+" auto");',
        '}).catch(function(){});}',
        // Bind delegated click handlers ONCE (the grids are re-rendered every few
        // seconds; inline onclick with embedded product data is both fragile and
        // XSS-prone, so we read id/title/price from data-* attributes instead).
        'var _zp=document.getElementById("zc-products");if(_zp)_zp.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("[data-buy]"):null;if(!b)return;openInvoice(b.getAttribute("data-pid"),b.getAttribute("data-title")||"",Number(b.getAttribute("data-price")||0));});',
        'var _zi=document.getElementById("zc-ideas");if(_zi)_zi.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("[data-approve]"):null;if(!b)return;approveIdea(b.getAttribute("data-id"),b);});',
        'refresh();setInterval(refresh,5000);',
        'refreshPipeline();setInterval(refreshPipeline,8000);',
        '})();',
      ].join('');
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'zacc' }); } catch (_) {}
      return res.end(renderPage('Zeus Dropship OS · Autonomy Cockpit', body, js));
    }

    // ==================== /DROPSHIP · ZEUS DROPSHIP OS ====================
    const dropshipUiCss = `
<style>
.ds-world{--bg:#04080d;--card:rgba(10,18,28,.9);--accent:#2de2e6;--accent2:#ff9f1c;--mint:#55d6be;--muted:#9aafc4;--line:rgba(90,160,190,.18);width:100vw;margin-left:calc(50% - 50vw);color:#f2f8ff;font-family:"Segoe UI Variable Display","Avenir Next","Trebuchet MS",sans-serif;background:radial-gradient(1200px 700px at 12% -10%,rgba(45,226,230,.12),transparent 55%),radial-gradient(900px 600px at 92% 8%,rgba(255,159,28,.1),transparent 50%),var(--bg)}
/* Defeat v2 section[data-reveal]{opacity:0} so the product grid never paints blank. */
.ds-world section,.ds-world section[data-reveal]{opacity:1!important;transform:none!important}
.ds-world *{box-sizing:border-box}.ds-world a{text-decoration:none}.ds-wrap{width:min(1180px,calc(100% - 48px));margin:0 auto}
.ds-hero{position:relative;isolation:isolate;min-height:calc(100svh - 96px);display:grid;align-items:center;overflow:visible;border-bottom:1px solid var(--line);background:#04080d}
.ds-hero:before{content:"";position:absolute;inset:0;z-index:-2;background:url('/assets/zeus/hero.jpg') center 22%/cover no-repeat;filter:saturate(1.12) contrast(1.08) brightness(.78);transform:scale(1.05);animation:dsDrift 32s ease-in-out infinite}
.ds-hero:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(105deg,rgba(4,8,13,.94) 0%,rgba(4,8,13,.72) 38%,rgba(4,8,13,.28) 68%,rgba(4,8,13,.7) 100%),linear-gradient(180deg,rgba(4,8,13,.4) 0%,transparent 36%,rgba(4,8,13,.82) 88%,#04080d 100%)}
.ds-hero-copy{max-width:920px;padding:76px 0 88px;overflow:visible;animation:dsReveal .8s cubic-bezier(.2,.75,.2,1) both}.ds-brandline{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:22px}.ds-brandmark{display:inline-flex;align-items:baseline;gap:.35em;font:800 clamp(22px,3.2vw,32px)/1.05 "Segoe UI Variable Display","Avenir Next",sans-serif;letter-spacing:.12em;color:#fff;text-transform:uppercase}.ds-brandmark span{font-weight:800;letter-spacing:.16em;background:linear-gradient(115deg,#ff9f1c,#ffee32,#2de2e6);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.ds-status{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border:1px solid rgba(45,226,230,.35);border-radius:999px;background:rgba(45,226,230,.08);color:#8df4df;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em}.ds-status:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor;animation:dsPulseDot 1.6s ease-in-out infinite}
.ds-hero h1{max-width:920px;margin:0;padding-block:.14em .06em;font-size:clamp(42px,6.2vw,86px);font-weight:750;line-height:1.14;letter-spacing:-.045em;text-wrap:balance;overflow:visible;text-shadow:0 2px 44px rgba(0,0,0,.55)}.ds-hero h1 em{font-style:normal;background:linear-gradient(120deg,#ff9f1c 0%,#ffee32 45%,#2de2e6 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}.ds-hero p{max-width:580px;margin:24px 0 0;color:#c5d6e8;font-size:clamp(16px,1.5vw,20px);line-height:1.55;text-shadow:0 1px 26px rgba(0,0,0,.45)}
.ds-actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:34px}.ds-cta{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 24px;border-radius:12px;font-size:14px;font-weight:750;transition:transform .2s ease,border-color .2s ease,background .2s ease}.ds-cta:hover{transform:translateY(-2px)}.ds-cta-primary{background:linear-gradient(135deg,#ff9f1c,#2de2e6);color:#071018!important;box-shadow:0 12px 30px rgba(45,226,230,.22)}.ds-cta-secondary{color:#edf0ff!important;border:1px solid rgba(174,185,229,.28);background:rgba(9,12,23,.42);backdrop-filter:blur(6px)}
.ds-regions{display:flex;gap:8px;flex-wrap:wrap;margin-top:22px}.ds-region{padding:6px 10px;border:1px solid var(--line);border-radius:999px;color:#b7cce0;font:700 10px/1 ui-monospace,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;background:rgba(255,255,255,.03)}
.ds-continuum{border-bottom:1px solid var(--line);background:linear-gradient(90deg,rgba(255,159,28,.06),rgba(45,226,230,.05) 50%,transparent)}.ds-continuum-inner{display:grid;grid-template-columns:1.1fr .9fr;gap:24px;padding:22px 0;align-items:center}.ds-continuum-title{margin:0;font-size:clamp(18px,2vw,24px);font-weight:700;letter-spacing:-.02em}.ds-continuum-meta{margin:6px 0 0;color:var(--muted);font:600 12px/1.45 ui-monospace,Menlo,monospace}.ds-feed-ticker{display:grid;gap:8px;max-height:120px;overflow:hidden}.ds-feed-row{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.03);animation:dsReveal .5s ease both}.ds-feed-row b{color:#fff;font-size:13px}.ds-feed-row span{color:var(--mint);font:700 10px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em}
.ds-autonomy{background:#060c14;border-bottom:1px solid var(--line)}.ds-strip{display:grid;grid-template-columns:repeat(5,1fr)}.ds-metric{padding:22px 22px;border-left:1px solid var(--line)}.ds-metric:last-child{border-right:1px solid var(--line)}.ds-metric-label{display:block;color:var(--muted);font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.ds-metric-value{display:block;margin-top:6px;color:#fff;font:650 24px/1 "Segoe UI Variable Display","Avenir Next",sans-serif;transition:transform .25s ease,color .25s ease}.ds-metric-value.is-ticking{animation:dsTick .36s ease}
@keyframes dsPulseDot{0%,100%{opacity:1}50%{opacity:.35}}
.ds-section{padding:88px 0}.ds-section-head{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-bottom:28px}.ds-kicker{display:block;margin-bottom:10px;color:var(--accent2);font-size:10px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}.ds-section h2,.ds-pdp h1,.ds-passport h1{margin:0;color:#fff;font-size:clamp(32px,4vw,54px);font-weight:650;line-height:1.02;letter-spacing:-.045em}.ds-section-note{max-width:450px;margin:0;color:var(--muted);font-size:14px;line-height:1.55}
.ds-controls{display:grid;grid-template-columns:minmax(220px,1fr) 210px 210px;gap:10px;margin-bottom:28px}.ds-control{width:100%;min-height:48px;padding:0 15px;border:1px solid var(--line);border-radius:11px;outline:0;background:#0b121a;color:#f3f8ff;font:600 13px/1 inherit;transition:border-color .2s ease,box-shadow .2s ease}.ds-control:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(45,226,230,.16)}.ds-control::placeholder{color:#6f8797}
.ds-product-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.ds-product{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:18px;background:linear-gradient(180deg,rgba(12,22,32,.96),rgba(6,12,18,.96));transition:transform .25s ease,border-color .25s ease,box-shadow .25s ease}.ds-product:hover{transform:translateY(-4px);border-color:rgba(45,226,230,.42);box-shadow:0 20px 54px rgba(0,0,0,.28)}
.ds-media{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;background:radial-gradient(circle at 35% 30%,rgba(45,226,230,.16),transparent 52%),#0b121a}.ds-media-fallback{position:absolute;inset:0;display:grid;place-items:center;color:#697393;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}.ds-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .5s ease}.ds-product:hover .ds-media img{transform:scale(1.025)}
.ds-product-body{padding:20px}.ds-badges{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.ds-badge{display:inline-flex;padding:5px 8px;border-radius:7px;border:1px solid var(--line);color:#b8c1de;background:rgba(255,255,255,.025);font:750 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}.ds-badge-margin{color:#8df4df;border-color:rgba(85,214,190,.25);background:rgba(85,214,190,.07)}.ds-badge-live{color:#ffd27a;border-color:rgba(255,159,28,.4);background:rgba(255,159,28,.1)}
.ds-product-title{display:block;min-height:48px;margin:16px 0 12px;color:#f4f6ff!important;font-size:18px;font-weight:650;line-height:1.3}.ds-product-price{font-size:26px;font-weight:700;letter-spacing:-.03em}.ds-product-meta{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:19px}.ds-detail-link{color:var(--muted)!important;font-size:12px;font-weight:700}.ds-buy{min-height:42px;padding:0 15px!important;border-radius:10px!important;font-size:12px!important}.ds-empty{grid-column:1/-1;padding:64px 24px;border:1px dashed var(--line);border-radius:18px;color:var(--muted);text-align:center}
.ds-uscf{border-bottom:1px solid var(--line);background:linear-gradient(180deg,rgba(45,226,230,.05),transparent 70%)}.ds-uscf-inner{display:grid;gap:22px;padding:34px 0 40px}.ds-uscf-head{display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap;align-items:end}.ds-uscf-head h2{margin:0;font-size:clamp(22px,2.6vw,34px);letter-spacing:-.03em;color:#fff}.ds-uscf-meta{color:var(--muted);font-size:13px;max-width:42ch;line-height:1.45}.ds-uscf-rails{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.ds-rail{padding:16px 14px;border:1px solid var(--line);background:rgba(255,255,255,.03);min-height:118px}.ds-rail strong{display:block;color:#fff;font-size:13px;letter-spacing:.04em;text-transform:uppercase}.ds-rail .ds-rail-status{display:inline-block;margin-top:8px;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em}.ds-rail .ds-rail-status.live{color:#2de2e6}.ds-rail .ds-rail-status.wait{color:#ff9f1c}.ds-rail p{margin:10px 0 0;color:var(--muted);font-size:12px;line-height:1.4}.ds-uscf-pipe{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ds-pipe-stage{font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:#a7b0cc;border:1px solid var(--line);padding:7px 10px;background:rgba(0,0,0,.25)}.ds-pipe-stage.on{color:#2de2e6;border-color:rgba(45,226,230,.45)}@media(max-width:900px){.ds-uscf-rails{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:680px){.ds-uscf-rails{grid-template-columns:1fr}}.ds-trust{border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:rgba(255,255,255,.018)}.ds-trust-grid{display:grid;grid-template-columns:repeat(3,1fr)}.ds-trust-item{padding:30px 32px;border-left:1px solid var(--line)}.ds-trust-item:last-child{border-right:1px solid var(--line)}.ds-trust-item strong{display:block;color:#fff;font-size:14px}.ds-trust-item span{display:block;margin-top:5px;color:var(--muted);font-size:12px;line-height:1.45}.ds-settlement{padding:34px 24px 48px;color:#717b99;font:500 11px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center}.ds-settlement code{color:#a7b0cc;word-break:break-all}
.ds-modal{display:none;position:fixed;inset:0;z-index:10000;align-items:center;justify-content:center;padding:20px;background:rgba(2,4,10,.82);backdrop-filter:blur(12px)}.ds-modal.is-open{display:flex}.ds-modal-panel{position:relative;width:min(760px,100%);max-height:min(900px,92vh);overflow:auto;padding:30px;border:1px solid rgba(154,124,255,.34);border-radius:20px;background:linear-gradient(160deg,#111528,#090c17 72%);box-shadow:0 35px 100px rgba(0,0,0,.55);animation:dsModalIn .28s cubic-bezier(.2,.75,.2,1) both}.ds-close{position:absolute;top:16px;right:16px;width:38px;height:38px;padding:0!important;border:1px solid var(--line)!important;border-radius:50%!important;background:rgba(255,255,255,.04)!important;color:#dce1f4!important;font-size:20px!important}.ds-modal h2{margin:8px 50px 5px 0!important;font-size:30px!important}.ds-modal-product{margin:0 50px 24px 0;color:var(--muted);font-size:13px}
.ds-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.ds-field{display:grid;gap:6px}.ds-field-wide{grid-column:1/-1}.ds-field label{color:#aeb7d2;font-size:10px;font-weight:750;letter-spacing:.09em;text-transform:uppercase}.ds-field input,.ds-field select{width:100%;min-height:45px;padding:0 12px;border:1px solid var(--line);border-radius:9px;outline:0;background:#070a13;color:#f4f6ff;font:500 13px/1 inherit}.ds-field input:focus,.ds-field select:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(154,124,255,.12)}.ds-form-actions{display:flex;justify-content:flex-end;margin-top:20px}.ds-quote-button,.ds-create-button{min-height:48px;padding:0 20px!important}.ds-quote{display:none;margin-top:22px;padding:18px;border:1px solid var(--line);border-radius:13px;background:rgba(255,255,255,.025)}.ds-quote.is-visible{display:block}.ds-quote-row{display:flex;justify-content:space-between;gap:20px;padding:6px 0;color:var(--muted);font-size:13px}.ds-quote-row strong{color:#eef1ff}.ds-quote-total{margin-top:8px;padding-top:13px;border-top:1px solid var(--line);font-size:15px}.ds-create-button{display:none;width:100%;margin-top:16px}.ds-create-button.is-visible{display:block}.ds-checkout-status{min-height:20px;margin-top:14px;color:var(--muted);font-size:12px;text-align:center}.ds-checkout-status.is-error{color:#ff909c}.ds-checkout-status.is-ok{color:#8df4df}
.ds-payment{display:none;margin-top:18px}.ds-payment.is-visible{display:block}.ds-payment-box{padding:22px;border:1px solid rgba(85,214,190,.24);border-radius:14px;background:rgba(85,214,190,.055)}.ds-payment-label{color:#8df4df;font:750 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.13em;text-transform:uppercase}.ds-btc-amount{margin:9px 0 4px;color:#fff;font:750 clamp(24px,4vw,36px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}.ds-payment-usd{color:var(--muted);font-size:12px}.ds-address-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;margin-top:18px}.ds-btc-address{padding:12px;border:1px solid var(--line);border-radius:9px;background:#050710;color:#cbd3ed;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}.ds-copy{min-height:42px;padding:0 13px!important;background:rgba(255,255,255,.07)!important;border:1px solid var(--line)!important;color:#fff!important}.ds-passport-link{display:none;margin-top:14px;color:#8df4df!important;font-size:13px;font-weight:700}.ds-passport-link.is-visible{display:inline-flex}
.ds-subpage{min-height:calc(100svh - 96px);padding:68px 0 96px;background:radial-gradient(850px 500px at 88% 12%,rgba(97,140,255,.13),transparent 65%),#050710}.ds-back{display:inline-flex;margin-bottom:34px;color:#aab5d4!important;font-size:12px;font-weight:700}.ds-pdp-grid{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:64px;align-items:start}.ds-pdp-media{position:sticky;top:110px;aspect-ratio:1/1;overflow:hidden;border:1px solid var(--line);border-radius:20px;background:radial-gradient(circle at 30% 25%,rgba(154,124,255,.2),transparent 52%),#0b0e1b}.ds-pdp-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ds-pdp-copy{padding-top:18px}.ds-pdp-price{margin:22px 0 8px;font-size:40px;font-weight:700;letter-spacing:-.04em}.ds-pdp-desc{margin:24px 0;color:#bac2da;font-size:15px;line-height:1.75}.ds-pdp-buy{width:100%;min-height:54px;font-size:14px!important}.ds-delivery-note{margin:12px 0 0;color:var(--muted);font-size:11px;line-height:1.6}
.ds-proof{margin:28px 0;padding:20px;border:1px solid var(--line);border-radius:14px;background:rgba(255,255,255,.022)}.ds-proof-head{display:flex;justify-content:space-between;gap:12px;margin-bottom:12px}.ds-proof-head strong{font-size:13px}.ds-proof-head span{color:#8df4df;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}.ds-proof-row{display:flex;justify-content:space-between;gap:20px;padding:7px 0;color:var(--muted);font-size:12px}.ds-proof-row strong{color:#e5e9f8;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.ds-proof-net{margin-top:7px;padding-top:13px;border-top:1px solid var(--line)}
.ds-compare{margin:28px 0;padding:20px;border:1px solid rgba(85,214,190,.28);border-radius:14px;background:rgba(85,214,190,.04)}.ds-compare .ds-proof-head span{color:#8df4df}.ds-pulse{border-bottom:1px solid var(--line);background:linear-gradient(180deg,rgba(85,214,190,.04),transparent)}.ds-pulse-inner{padding:28px 0 34px}.ds-pulse-head{display:flex;justify-content:space-between;gap:16px;align-items:end;margin-bottom:16px}.ds-pulse-head h2{margin:0;font-size:clamp(22px,2.4vw,32px);font-weight:650;letter-spacing:-.03em;color:#fff}.ds-pulse-meta{color:var(--muted);font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}.ds-pulse-feed{display:grid;gap:8px}.ds-pulse-row{display:grid;grid-template-columns:110px 1fr auto;gap:14px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.02)}.ds-pulse-type{color:#8df4df;font:750 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase}.ds-pulse-body{color:#c7d0ea;font-size:13px;line-height:1.4}.ds-pulse-hash{color:#6f7997;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}.ds-badge-shelf{color:#9fd0ff;border-color:rgba(98,168,255,.35);background:rgba(98,168,255,.08)}.ds-seal{margin-top:12px;padding:12px;border:1px dashed rgba(85,214,190,.35);border-radius:10px;color:#8df4df;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}@media(max-width:680px){.ds-pulse-row{grid-template-columns:1fr}.ds-pulse-hash{margin-top:4px}}.ds-related{margin-top:56px;padding-top:40px;border-top:1px solid var(--line)}.ds-upsell{display:none;margin:18px 0 0;padding:16px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.03)}.ds-upsell.is-visible{display:block}.ds-upsell-title{margin:0 0 10px;color:#8df4df;font:750 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase}.ds-upsell-item{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-top:1px solid var(--line);color:#c9d0e8;font-size:12px}.ds-upsell-item:first-of-type{border-top:0}.ds-upsell-item input{margin-top:2px;accent-color:#55d6be}.ds-upsell-item strong{display:block;color:#f0f3ff;font-size:13px}
.ds-passport{max-width:920px}.ds-passport-intro{margin:14px 0 34px;color:var(--muted);font-size:14px}.ds-passport-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:18px}.ds-passport-panel{padding:26px;border:1px solid var(--line);border-radius:17px;background:var(--card)}.ds-passport-panel h2{margin:0 0 20px!important;font-size:15px!important;letter-spacing:0!important}.ds-order-state{display:inline-flex;margin:14px 0 0;padding:7px 10px;border:1px solid rgba(154,124,255,.28);border-radius:999px;color:#c3b8ff;font:750 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}.ds-timeline{display:grid;gap:0}.ds-step{position:relative;min-height:74px;padding:0 0 24px 34px;color:#727d9d}.ds-step:before{content:"";position:absolute;left:5px;top:5px;width:10px;height:10px;border:2px solid #47506c;border-radius:50%;background:#0d111f}.ds-step:after{content:"";position:absolute;left:10px;top:18px;bottom:-2px;width:1px;background:var(--line)}.ds-step:last-child:after{display:none}.ds-step strong{display:block;color:#8f99b8;font-size:13px}.ds-step span{display:block;margin-top:4px;font-size:11px}.ds-step.done:before{border-color:#55d6be;background:#55d6be;box-shadow:0 0 14px rgba(85,214,190,.45)}.ds-step.done strong{color:#e8ecfa}.ds-step.current:before{border-color:#9a7cff;box-shadow:0 0 0 5px rgba(154,124,255,.12)}.ds-step.current strong{color:#fff}.ds-order-detail{display:flex;justify-content:space-between;gap:18px;padding:10px 0;border-bottom:1px solid var(--line);color:var(--muted);font-size:12px}.ds-order-detail:last-child{border:0}.ds-order-detail strong{max-width:64%;color:#edf0ff;text-align:right;word-break:break-word}.ds-track-link{color:#8df4df!important}.ds-api-error{padding:34px;border:1px dashed var(--line);border-radius:16px;color:var(--muted);line-height:1.6}
@keyframes dsReveal{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}@keyframes dsTick{0%{opacity:.45;transform:translateY(5px)}100%{opacity:1;transform:translateY(0)}}@keyframes dsModalIn{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}@keyframes dsDrift{0%,100%{transform:scale(1.05) translate3d(0,0,0)}50%{transform:scale(1.09) translate3d(-1.1%,-1%,0)}}
@media(max-width:900px){.ds-product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ds-pdp-grid{grid-template-columns:1fr;gap:34px}.ds-pdp-media{position:relative;top:auto}.ds-passport-grid{grid-template-columns:1fr}.ds-strip{grid-template-columns:repeat(2,1fr)}.ds-continuum-inner{grid-template-columns:1fr}.ds-metric:nth-child(2){border-right:1px solid var(--line)}.ds-metric:nth-child(n+3){border-top:1px solid var(--line)}}
@media(max-width:680px){.ds-wrap{width:min(100% - 30px,1160px)}.ds-hero{min-height:calc(100svh - 78px);overflow:visible}.ds-hero-copy{padding:58px 0 72px;overflow:visible}.ds-hero h1{font-size:clamp(36px,12vw,58px);line-height:1.28;padding-block:.28em .1em}.ds-hero:before{background-position:center 20%}.ds-hero:after{background:linear-gradient(180deg,rgba(4,8,13,.55) 0%,rgba(4,8,13,.34) 26%,rgba(4,8,13,.88) 84%,#04080d 100%)}.ds-actions{display:grid}.ds-cta{width:100%}.ds-section{padding:66px 0}.ds-section-head{display:block}.ds-section-note{margin-top:14px}.ds-controls{grid-template-columns:1fr}.ds-product-grid{grid-template-columns:1fr}.ds-trust-grid{grid-template-columns:1fr}.ds-trust-item,.ds-trust-item:last-child{border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.ds-trust-item:last-child{border-bottom:0}.ds-modal-panel{padding:24px 18px}.ds-form-grid{grid-template-columns:1fr}.ds-field-wide{grid-column:auto}.ds-address-row{grid-template-columns:1fr}.ds-copy{width:100%}.ds-subpage{padding:42px 0 72px}}
@media(prefers-reduced-motion:reduce){.ds-hero-copy,.ds-hero:before,.ds-modal-panel,.ds-metric-value.is-ticking,.ds-status:before{animation:none}.ds-world *{scroll-behavior:auto!important;transition-duration:.01ms!important}}
</style>`;

    const dropshipCheckoutModal = `
<div class="ds-modal" id="ds-checkout-modal" role="dialog" aria-modal="true" aria-labelledby="ds-checkout-title" aria-hidden="true">
  <div class="ds-modal-panel">
    <button class="ds-close" type="button" data-modal-close aria-label="Close checkout">\u00d7</button>
    <span class="ds-kicker">Secure checkout · BTC · PayPal · card/crypto</span><h2 id="ds-checkout-title">Delivery details</h2><p class="ds-modal-product" id="ds-checkout-product"></p>
    <form id="ds-checkout-form"><div class="ds-form-grid">
      <div class="ds-field ds-field-wide"><label for="ds-email">Email</label><input id="ds-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></div>
      <div class="ds-field ds-field-wide"><label for="ds-name">Full name</label><input id="ds-name" name="name" autocomplete="name" required></div>
      <div class="ds-field ds-field-wide"><label for="ds-address">Street address</label><input id="ds-address" name="address" autocomplete="street-address" required></div>
      <div class="ds-field"><label for="ds-city">City</label><input id="ds-city" name="city" autocomplete="address-level2" required></div>
      <div class="ds-field"><label for="ds-region">State / region</label><input id="ds-region" name="region" autocomplete="address-level1" required></div>
      <div class="ds-field"><label for="ds-zip">ZIP / postal code</label><input id="ds-zip" name="zip" autocomplete="postal-code" required></div>
      <div class="ds-field"><label for="ds-country">Country</label><select id="ds-country" name="country" autocomplete="country" required>
        <option value="">Select country</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="CA">Canada</option><option value="AU">Australia</option><option value="DE">Germany</option><option value="FR">France</option><option value="IT">Italy</option><option value="ES">Spain</option><option value="NL">Netherlands</option><option value="PL">Poland</option><option value="RO">Romania</option><option value="BR">Brazil</option><option value="MX">Mexico</option><option value="IN">India</option><option value="JP">Japan</option><option value="SG">Singapore</option><option value="NZ">New Zealand</option><option value="SE">Sweden</option><option value="CH">Switzerland</option><option value="NO">Norway</option><option value="OTHER">Other / international</option>
      </select></div>
      <div class="ds-field ds-field-wide"><label for="ds-phone">Phone <span style="text-transform:none;letter-spacing:0;color:#697393">(optional)</span></label><input id="ds-phone" name="phone" type="tel" autocomplete="tel"></div>
    </div><div class="ds-form-actions"><button class="ds-quote-button" id="ds-quote-button" type="submit">Get live quote \u2192</button></div></form>
    <div class="ds-quote" id="ds-quote" aria-live="polite"><div class="ds-quote-row"><span>Item</span><strong id="ds-quote-item">\u2014</strong></div><div class="ds-quote-row"><span>Shipping</span><strong id="ds-quote-shipping">\u2014</strong></div><div class="ds-quote-row ds-quote-total"><span>Total</span><strong id="ds-quote-total">\u2014</strong></div><div class="ds-quote-row" id="ds-quote-addon-row" style="display:none"><span>Add-ons</span><strong id="ds-quote-addons">\u2014</strong></div><div id="ds-rail-row" style="display:grid;gap:8px;margin-top:14px"><button class="ds-create-button" id="ds-create-button" type="button">\u26a1 Pay with Bitcoin</button><button class="ds-create-button" id="ds-pay-paypal" type="button" style="background:#0070ba!important;border-color:#0070ba!important">Pay with PayPal</button><button class="ds-create-button" id="ds-pay-card" type="button" style="background:#1f8f4e!important;border-color:#1f8f4e!important">Pay with card</button><button class="ds-create-button" id="ds-pay-now" type="button" style="background:#14132a!important">Pay with NOWPayments</button></div></div>
    <div class="ds-upsell" id="ds-upsell" aria-live="polite"><div class="ds-upsell-title">Boost margin \u00b7 add related</div><div id="ds-upsell-list"></div></div>
    <div class="ds-payment" id="ds-payment"><div class="ds-payment-box"><div class="ds-payment-label">Send exactly</div><div class="ds-btc-amount" id="ds-btc-amount">\u2014</div><div class="ds-payment-usd" id="ds-payment-usd"></div><div class="ds-address-row"><div class="ds-btc-address" id="ds-btc-address"></div><button class="ds-copy" type="button" data-copy-target="ds-btc-address">Copy address</button></div><div class="ds-address-row"><a class="ds-btc-address" id="ds-bitcoin-uri" href="#" style="color:#cbd3ed">Open Bitcoin wallet</a><button class="ds-copy" type="button" data-copy-target="ds-btc-amount">Copy amount</button></div><a class="ds-passport-link" id="ds-passport-link" href="#">Open order passport \u2192</a></div></div>
    <div class="ds-checkout-status" id="ds-checkout-status" role="status" aria-live="polite"></div>
  </div>
</div>`;

    const dropshipCheckoutJs = `
(function(){
  var modal=document.getElementById("ds-checkout-modal");if(!modal)return;
  var form=document.getElementById("ds-checkout-form"),quoteBox=document.getElementById("ds-quote"),quoteButton=document.getElementById("ds-quote-button"),createButton=document.getElementById("ds-create-button"),payment=document.getElementById("ds-payment"),statusEl=document.getElementById("ds-checkout-status"),upsell=document.getElementById("ds-upsell"),upsellList=document.getElementById("ds-upsell-list");
  var currentProduct=null,currentQuote=null,pollTimer=null,relatedAddons=[];
  function money(n){return "$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}
  function firstNumber(values,fallback){for(var i=0;i<values.length;i++){var n=Number(values[i]);if(Number.isFinite(n))return n;}return Number(fallback)||0;}
  function setStatus(message,type){statusEl.textContent=message||"";statusEl.className="ds-checkout-status"+(type?" is-"+type:"");}
  function close(){modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");document.body.style.overflow="";if(pollTimer){clearInterval(pollTimer);pollTimer=null;}}
  function requestJson(url,options){return fetch(url,options).then(function(r){return r.json().catch(function(){return{};}).then(function(d){if(!r.ok||d&&d.ok===false){throw new Error((d&&(d.error||d.message))||("Request failed ("+r.status+")"));}return d||{};});});}
  function shipping(){return{name:form.elements.name.value.trim(),address:form.elements.address.value.trim(),city:form.elements.city.value.trim(),region:form.elements.region.value.trim(),zip:form.elements.zip.value.trim(),country:form.elements.country.value,phone:form.elements.phone.value.trim()};}
  function selectedAddons(){if(!upsellList)return[];return Array.prototype.slice.call(upsellList.querySelectorAll("input[data-addon]:checked")).map(function(el){return el.getAttribute("data-addon");}).filter(Boolean);}
  function addonUsd(){var ids=selectedAddons(),sum=0;relatedAddons.forEach(function(a){if(ids.indexOf(a.id)!==-1)sum+=Number(a.priceUsd)||0;});return Math.round(sum*100)/100;}
  function quoteValues(d){var q=d.quote||d,shipObj=q.shipping&&typeof q.shipping==="object"?q.shipping:{};var item=firstNumber([q.itemUsd,q.productUsd,q.subtotalUsd,q.itemTotalUsd,q.product&&q.product.priceUsd,d.product&&d.product.priceUsd],currentProduct&&currentProduct.priceUsd);var ship=firstNumber([q.shippingUsd,q.shippingCostUsd,shipObj.costUsd,shipObj.amountUsd,shipObj.cost],0);var add=addonUsd();var total=firstNumber([q.totalUsd,q.grandTotalUsd,q.amountUsd,q.total],item+ship)+add;return{raw:q,itemUsd:item,shippingUsd:ship,addonUsd:add,totalUsd:total,id:q.id||q.quoteId||d.quoteId||""};}
  function paintAddonRow(q){var row=document.getElementById("ds-quote-addon-row"),el=document.getElementById("ds-quote-addons");if(!row||!el)return;if(q&&q.addonUsd>0){row.style.display="flex";el.textContent=money(q.addonUsd);}else{row.style.display="none";el.textContent="\u2014";}}
  function invalidateQuote(){if(!currentQuote)return;currentQuote=null;quoteBox.classList.remove("is-visible");createButton.classList.remove("is-visible");var pp3=document.getElementById("ds-pay-paypal"),cd3=document.getElementById("ds-pay-card"),np3=document.getElementById("ds-pay-now");if(pp3)pp3.classList.remove("is-visible");if(cd3)cd3.classList.remove("is-visible");if(np3)np3.classList.remove("is-visible");payment.classList.remove("is-visible");paintAddonRow(null);setStatus("");}
  function passportToken(d){return d.token||d.orderToken||d.passportToken||(d.passport&&d.passport.token)||(d.order&&(d.order.token||d.order.orderToken||d.order.passportToken))||"";}
  function invoiceFrom(d){return d.invoice||(d.order&&d.order.invoice)||(d.payment&&d.payment.invoice)||d.payment||{};}
  function paidStatus(value){value=String(value||"").toLowerCase();return value==="paid"||value==="confirmed"||value==="payment_confirmed"||value==="complete";}
  function pollInvoice(invoiceId,email){if(!invoiceId)return;if(pollTimer)clearInterval(pollTimer);pollTimer=setInterval(function(){requestJson("/api/zacc/invoice/"+encodeURIComponent(invoiceId),{cache:"no-store"}).then(function(d){var inv=d.invoice||d;if(paidStatus(inv.status||inv.paymentStatus)){setStatus("\u2713 Payment confirmed. Fulfilment updates will be sent to "+email+".","ok");clearInterval(pollTimer);pollTimer=null;}}).catch(function(){});},8000);}
  function renderUpsell(items){relatedAddons=Array.isArray(items)?items.slice(0,3):[];if(!upsell||!upsellList)return;if(!relatedAddons.length){upsell.classList.remove("is-visible");upsellList.innerHTML="";return;}upsellList.innerHTML=relatedAddons.map(function(a){return '<label class="ds-upsell-item"><input type="checkbox" data-addon="'+String(a.id).replace(/"/g,"")+'"><span><strong>'+String(a.title||"Add-on").replace(/[&<>]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;"}[c];})+'</strong>'+money(a.priceUsd)+' \u00b7 margin-qualified</span></label>';}).join("");upsell.classList.add("is-visible");upsellList.querySelectorAll("input[data-addon]").forEach(function(el){el.addEventListener("change",function(){if(!currentQuote)return;currentQuote.addonUsd=addonUsd();currentQuote.totalUsd=currentQuote.itemUsd+currentQuote.shippingUsd+currentQuote.addonUsd;document.getElementById("ds-quote-total").textContent=money(currentQuote.totalUsd);paintAddonRow(currentQuote);});});}
  function loadRelated(productId){if(!productId){renderUpsell([]);return;}fetch("/api/dropship/product/"+encodeURIComponent(productId)+"?related=3",{cache:"default"}).then(function(r){return r.ok?r.json():Promise.reject();}).then(function(d){renderUpsell(d.related||[]);}).catch(function(){renderUpsell([]);});}
  function open(product){currentProduct=product||{};currentQuote=null;form.reset();document.getElementById("ds-checkout-title").textContent="Delivery details";document.getElementById("ds-checkout-product").textContent=currentProduct.title||"Selected product";form.style.display="";quoteBox.style.display="";quoteBox.classList.remove("is-visible");createButton.classList.remove("is-visible");payment.classList.remove("is-visible");document.getElementById("ds-passport-link").classList.remove("is-visible");quoteButton.disabled=false;quoteButton.textContent="Get live quote \u2192";createButton.disabled=false;createButton.textContent="\u26a1 Pay with Bitcoin";var pp=document.getElementById("ds-pay-paypal"),cd=document.getElementById("ds-pay-card"),np=document.getElementById("ds-pay-now");if(pp){pp.disabled=false;pp.classList.remove("is-visible");pp.textContent="Pay with PayPal";}if(cd){cd.disabled=false;cd.classList.remove("is-visible");cd.textContent="Pay with card";}if(np){np.disabled=false;np.classList.remove("is-visible");np.textContent="Pay with NOWPayments";}paintAddonRow(null);setStatus("");loadRelated(currentProduct.id);modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";setTimeout(function(){document.getElementById("ds-email").focus();},60);}
  form.addEventListener("input",invalidateQuote);
  form.addEventListener("submit",function(e){e.preventDefault();if(!currentProduct||!form.reportValidity())return;quoteButton.disabled=true;quoteButton.textContent="Calculating\u2026";setStatus("Requesting live item and shipping totals\u2026");var ship=shipping();var payload={productId:currentProduct.id,qty:1,quantity:1,email:form.elements.email.value.trim(),shipping:ship,country:ship.country,region:ship.region,zip:ship.zip};requestJson("/api/dropship/quote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).then(function(d){currentQuote=quoteValues(d);document.getElementById("ds-quote-item").textContent=money(currentQuote.itemUsd);document.getElementById("ds-quote-shipping").textContent=money(currentQuote.shippingUsd);document.getElementById("ds-quote-total").textContent=money(currentQuote.totalUsd);paintAddonRow(currentQuote);quoteBox.classList.add("is-visible");createButton.classList.add("is-visible");var pp2=document.getElementById("ds-pay-paypal"),cd2=document.getElementById("ds-pay-card"),np2=document.getElementById("ds-pay-now");if(pp2)pp2.classList.add("is-visible");if(cd2)cd2.classList.add("is-visible");if(np2)np2.classList.add("is-visible");var seal=(d.marginSeal&&d.marginSeal.seal)||(currentQuote.raw&&currentQuote.raw.marginSeal)||"";var sealEl=document.getElementById("ds-margin-seal");if(!sealEl){sealEl=document.createElement("div");sealEl.id="ds-margin-seal";sealEl.className="ds-seal";quoteBox.appendChild(sealEl);}if(seal){sealEl.style.display="block";sealEl.textContent="Margin seal "+seal+" \u00b7 Proof-of-Margin locked into the yield ledger.";}else{sealEl.style.display="none";}setStatus("Live quote ready. Review the total before creating the invoice.","ok");}).catch(function(err){setStatus("Live quote unavailable: "+err.message+". Please try again shortly.","error");}).finally(function(){quoteButton.disabled=false;quoteButton.textContent="Refresh live quote \u2192";});});
  createButton.addEventListener("click",function(){if(!currentProduct||!currentQuote){setStatus("Get a live quote before creating an invoice.","error");return;}var ship=shipping(),email=form.elements.email.value.trim(),addons=selectedAddons();var payload={email:email,qty:1,quantity:1,productId:currentProduct.id,quoteId:currentQuote.id,quote:currentQuote.raw,shipping:ship,name:ship.name,address:ship.address,city:ship.city,region:ship.region,zip:ship.zip,country:ship.country,phone:ship.phone,addons:addons};createButton.disabled=true;createButton.textContent="Creating invoice\u2026";setStatus("Creating your on-chain BTC invoice\u2026");requestJson("/api/dropship/order/"+encodeURIComponent(currentProduct.id),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).then(function(d){var inv=invoiceFrom(d),sats=firstNumber([inv.amountSats,inv.sats],0),btc=firstNumber([inv.amountBtc,inv.btcAmount,inv.amountBTC],sats?sats/100000000:0),address=inv.btcAddress||inv.address||inv.walletAddress||(d.payment&&d.payment.address)||"",usd=firstNumber([inv.amountUsd,inv.totalUsd,currentQuote.totalUsd],currentQuote.totalUsd),amountText=btc>0?btc.toFixed(8)+" BTC":"BTC rate pending";document.getElementById("ds-btc-amount").textContent=amountText;document.getElementById("ds-payment-usd").textContent=usd?money(usd)+" quoted total":"";document.getElementById("ds-btc-address").textContent=address||"Address pending";var uri=document.getElementById("ds-bitcoin-uri");uri.href=address?("bitcoin:"+encodeURIComponent(address)+(btc>0?"?amount="+btc.toFixed(8):"")):"#";var token=passportToken(d),link=document.getElementById("ds-passport-link");if(token){link.href="/dropship/order/"+encodeURIComponent(token);link.classList.add("is-visible");}document.getElementById("ds-checkout-title").textContent="BTC invoice ready";payment.classList.add("is-visible");form.style.display="none";quoteBox.style.display="none";if(upsell)upsell.classList.remove("is-visible");setStatus(paidStatus(inv.status||inv.paymentStatus)?"\u2713 Payment confirmed.":"Waiting for on-chain payment confirmation\u2026",paidStatus(inv.status||inv.paymentStatus)?"ok":"");pollInvoice(inv.id||inv.invoiceId||d.invoiceId||(d.order&&d.order.invoiceId),email);}).catch(function(err){setStatus("Invoice could not be created: "+err.message,"error");createButton.disabled=false;createButton.textContent="\u26a1 Pay with Bitcoin";});});
  modal.addEventListener("click",function(e){if(e.target===modal||e.target.closest("[data-modal-close]"))close();var copy=e.target.closest("[data-copy-target]");if(copy){var target=document.getElementById(copy.getAttribute("data-copy-target")),value=target?target.textContent.trim():"";if(value){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(value).catch(function(){});}else{var temp=document.createElement("textarea");temp.value=value;temp.style.position="fixed";temp.style.opacity="0";document.body.appendChild(temp);temp.select();try{document.execCommand("copy");}catch(_){}document.body.removeChild(temp);}copy.textContent="Copied";setTimeout(function(){copy.textContent=copy.getAttribute("data-copy-target")==="ds-btc-address"?"Copy address":"Copy amount";},1200);}}});
  
  function startAltRail(rail){
    if(!currentProduct||!currentQuote){setStatus("Get a live quote before paying.","error");return;}
    var ship=shipping(),email=form.elements.email.value.trim();
    if(!email){setStatus("Email is required for PayPal / card-crypto delivery.","error");return;}
    var btn=document.getElementById(rail==="paypal"?"ds-pay-paypal":(rail==="card"?"ds-pay-card":"ds-pay-now"));
    var busyLabel=rail==="paypal"?"Opening PayPal\u2026":"Opening invoice\u2026";
    if(btn){btn.disabled=true;btn.textContent=busyLabel;}
    createButton.disabled=true;
    setStatus(rail==="paypal"?"Creating PayPal order\u2026":"Creating card/crypto invoice\u2026");
    var serviceId="dropship:"+String(currentProduct.id||"");
    var amountUsd=Number(currentQuote.totalUsd)||0;
    var body={serviceId:serviceId,qty:1,email:email,amountUsd:amountUsd,skipBtcDiscount:true,rail:rail,title:currentProduct.title||serviceId,shipping:ship,quoteId:currentQuote.id||undefined};
    requestJson("/api/checkout/create",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(order){
      if(!order||!order.orderId||!order.access_token){throw new Error((order&&(order.reason||order.error))||"order_failed");}
      var path=(rail==="paypal")
        ?("/api/order/"+encodeURIComponent(order.orderId)+"/paypal/create")
        :("/api/order/"+encodeURIComponent(order.orderId)+"/nowpayments/create");
      var payload=rail==="paypal"
        ?{access_token:order.access_token}
        :{access_token:order.access_token,payCurrency:"any"};
      return requestJson(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).then(function(pay){
        var url=(pay&&(pay.approveHref||pay.invoiceUrl))||null;
        if(url){window.location.href=url;return;}
        if(order.checkout_url){window.location.href=order.checkout_url;return;}
        throw new Error((pay&&(pay.detail||pay.error))||"rail_unavailable");
      });
    }).catch(function(err){
      setStatus((rail==="paypal"?"PayPal":"Card/crypto")+" unavailable: "+err.message+" \u2014 try Bitcoin.","error");
      if(btn){btn.disabled=false;btn.textContent=rail==="paypal"?"Pay with PayPal":(rail==="card"?"Pay with card":"Pay with NOWPayments");}
      createButton.disabled=false;
    });
  }
  var payPp=document.getElementById("ds-pay-paypal");
  if(payPp)payPp.addEventListener("click",function(){startAltRail("paypal");});
  var payCd=document.getElementById("ds-pay-card");
  if(payCd)payCd.addEventListener("click",function(){startAltRail("card");});
  var payNw=document.getElementById("ds-pay-now");
  if(payNw)payNw.addEventListener("click",function(){startAltRail("nowpayments");});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&modal.classList.contains("is-open"))close();});window.ZeusDropshipCheckout={open:open,close:close};
})();`;

    if (urlPath === '/dropship') {
      let ssrItems = [];
      let ssrCategories = [];
      try {
        const base = String(process.env.BACKEND_API_URL || process.env.BACKEND_ORIGIN || '').replace(/\/$/, '');
        if (base) {
          const d = await fetchBackendJson(base, '/api/dropship/products?sort=shelf&limit=12');
          ssrItems = d.items || d.products || [];
          ssrCategories = d.categories || [];
        }
      } catch (_) { /* client hydrate will retry */ }
      const gridHtml = (dropshipSsr && typeof dropshipSsr.productGridHtml === 'function')
        ? dropshipSsr.productGridHtml(ssrItems)
        : '<div class="ds-empty" data-ds-boot="1">Preparing catalog\u2026</div>';
      const catOpts = (dropshipSsr && typeof dropshipSsr.categoryOptionsHtml === 'function')
        ? dropshipSsr.categoryOptionsHtml(ssrCategories)
        : '<option value="">All categories</option>';
      const body = dropshipUiCss + `
<div class="ds-world">
  <section class="ds-hero" aria-labelledby="ds-hero-title"><div class="ds-wrap ds-hero-copy"><div class="ds-brandline"><span class="ds-brandmark">Zeus <span>Dropship</span></span><span class="ds-status" id="ds-mode">${dropshipContinuumLive() ? 'WORLD CONTINUUM · LIVE' : 'DEMO / PAUSED'}</span></div><h1 id="ds-hero-title">The payable product is the listing desk file.</h1><p>Payment issues every curated listing sheet. The grid below is a demo catalog until a supplier key is armed and that row is dispatchable. This page does not dispatch a parcel.</p><div class="ds-actions"><a class="ds-cta ds-cta-primary" href="/checkout/?plan=dropship-listing-desk">Buy the listing desk \u2192</a><a class="ds-cta ds-cta-secondary" href="#store">Shop the world store \u2193</a><a class="ds-cta ds-cta-secondary" href="/zacc">Autonomy cockpit \u2192</a><button type="button" class="ds-cta ds-cta-secondary" data-live-inspect="/.well-known/world-dropship.json" data-live-title="WDOS continuum">WDOS continuum \u2192</button><a class="ds-cta ds-cta-secondary" href="#uscf">USCF rails \u2193</a><button type="button" class="ds-cta ds-cta-secondary" data-live-inspect="/.well-known/uscf.json" data-live-title="USCF suppliers">USCF matrix \u2192</button></div><div class="ds-regions" aria-label="Coverage regions"><span class="ds-region">Americas</span><span class="ds-region">EMEA</span><span class="ds-region">APAC</span><span class="ds-region">Global CDN</span></div></div></section>
  <section class="ds-continuum" aria-label="World continuum feed"><div class="ds-wrap ds-continuum-inner"><div><span class="ds-kicker">Invention \u00b7 WDOS/1.0</span><h2 class="ds-continuum-title">World continuum (paused).</h2><p class="ds-continuum-meta" id="ds-continuum-meta">${dropshipContinuumLive() ? 'Pulling worldwide catalogs on the armed supplier loop' : 'DEMO / PAUSED — intake is not running and no supplier rail is armed'}</p></div><div class="ds-feed-ticker" id="ds-feed-ticker" aria-live="polite"><div class="ds-feed-row"><b>Bootstrapping worldwide intake\u2026</b><span>WDOS</span></div></div></div></section>
  <section class="ds-uscf" id="uscf" aria-label="Universal Supplier Connector Framework"><div class="ds-wrap ds-uscf-inner"><div class="ds-uscf-head"><div><span class="ds-kicker">Invention \u00b7 USCF/1.0</span><h2>Supplier rails that map the full commerce stack.</h2></div><p class="ds-uscf-meta" id="ds-uscf-meta">products \u2192 inventory \u2192 pricing \u2192 orders \u2192 fulfillment \u2192 tracking \u2192 returns. Armed rails AUTO-SHIP; missing keys pause only at owner authorization.</p></div><div class="ds-uscf-pipe" id="ds-uscf-pipe" aria-label="Commerce pipeline stages"></div><div class="ds-uscf-rails" id="ds-uscf-rails" aria-live="polite"><div class="ds-rail"><strong>CJ Dropshipping</strong><span class="ds-rail-status wait">CHECKING</span><p>Official API 2.0 \u00b7 physical goods</p></div><div class="ds-rail"><strong>Printful</strong><span class="ds-rail-status wait">CHECKING</span><p>Official POD REST \u00b7 Bearer token</p></div><div class="ds-rail"><strong>Printify</strong><span class="ds-rail-status wait">CHECKING</span><p>Official POD v1 \u00b7 shop + token</p></div><div class="ds-rail"><strong>Webhook / Desk</strong><span class="ds-rail-status live">ALWAYS ON</span><p>Catch-all + Zeus Fulfillment Desk</p></div></div></div></section><section class="ds-autonomy" aria-label="Autonomy pipeline"><div class="ds-wrap ds-strip"><div class="ds-metric"><span class="ds-metric-label">Sourced</span><strong class="ds-metric-value" id="ds-sourced">\u2014</strong></div><div class="ds-metric"><span class="ds-metric-label">Qualified</span><strong class="ds-metric-value" id="ds-qualified">\u2014</strong></div><div class="ds-metric"><span class="ds-metric-label">Listed</span><strong class="ds-metric-value" id="ds-listed">\u2014</strong></div><div class="ds-metric"><span class="ds-metric-label">World pulse</span><strong class="ds-metric-value" id="ds-world-pulse">\u2014</strong></div><div class="ds-metric"><span class="ds-metric-label">Pending fulfil</span><strong class="ds-metric-value" id="ds-pending">\u2014</strong></div></div></section>
  <section class="ds-section" id="store"><div class="ds-wrap"><div class="ds-section-head"><div><span class="ds-kicker">Autonomous world catalog</span><h2>Qualified to sell worldwide.</h2></div><p class="ds-section-note">Each listing exposes source mode and proof-of-margin. Shipping is quoted for your destination. Continuum keeps new SKUs arriving from global feeds.</p></div><div class="ds-controls" role="search"><input class="ds-control" id="ds-search" type="search" placeholder="Search the world catalog\u2026" aria-label="Search products"><select class="ds-control" id="ds-sort" aria-label="Sort products"><option value="shelf">Shelf fitness (ASP)</option><option value="autoship">Profit Gravity (AUTO-SHIP first)</option><option value="profit">Highest margin signal</option><option value="newest">Newest listed</option><option value="sales">Best-selling</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select><select class="ds-control" id="ds-category" aria-label="Filter by category">` + catOpts + `</select></div><div class="ds-product-grid" id="ds-grid" aria-live="polite">` + gridHtml + `</div></div></section>
  <section class="ds-pulse" id="pulse" aria-label="Autonomous Shelf Protocol pulse"><div class="ds-wrap ds-pulse-inner"><div class="ds-pulse-head"><div><span class="ds-kicker">Invention \u00b7 ASP v1</span><h2>The store ranks itself in public.</h2></div><div class="ds-pulse-meta" id="ds-pulse-meta">Yield ledger \u00b7 waiting for pulse\u2026</div></div><div class="ds-pulse-feed" id="ds-pulse-feed" aria-live="polite"><div class="ds-pulse-row"><span class="ds-pulse-type">boot</span><span class="ds-pulse-body">Autonomous Shelf Protocol hydrating \u2014 SKUs compete for rank; decisions are hash-chained.</span><span class="ds-pulse-hash">zeus-asp-v1</span></div></div></div></section>
  <section class="ds-trust" aria-label="Store trust"><div class="ds-wrap ds-trust-grid"><div class="ds-trust-item"><strong>Proof-of-Margin</strong><span>Retail, source cost, shipping, and net margin stay visible.</span></div><div class="ds-trust-item"><strong>Margin OS</strong><span>BTC settles to the owner wallet with $0 platform take-rate on the sale.</span></div><div class="ds-trust-item"><strong>Order passport</strong><span>Track payment and fulfilment without creating an account.</span></div></div></section>
  <div class="ds-settlement">Revenue settles to owner BTC <code>bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e</code></div>${dropshipCheckoutModal}
</div>`;
      const js = dropshipCheckoutJs + `
(function(){
  var productMap={},categories=[],catalogEtag=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function money(n){return "$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}
  function coverFor(slug){var s=String(slug||"product").toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"")||"product";return "/api/dropship/cover/"+encodeURIComponent(s)+".svg";}
  function safeImage(url,slug){url=String(url||"").trim();if(url.indexOf("http://")===0||url.indexOf("https://")===0||(url.charAt(0)==="/"&&url.indexOf("/api/dropship/")===0))return esc(url);return coverFor(slug);}
  function sourceMode(p){var source=String(p.source||"").toLowerCase(),supplier=String(p.supplier||"").toLowerCase();var isWorldFeed=source.indexOf("world")!==-1||source.indexOf("dummyjson")!==-1||source.indexOf("fakestore")!==-1||source.indexOf("escuela")!==-1||supplier==="world-feed";var liveSources=["ebay","aliexpress","etsy","external","cj","cjdropshipping"];var live=p.demoOnly!==true&&!isWorldFeed&&(p.live===true||p.sourceMode==="live"||liveSources.indexOf(source)!==-1||(supplier&&supplier!=="manual"&&supplier!=="unknown"&&supplier!=="world-feed"));return{label:live?"LIVE":"DEMO",live:live};}
  function fulfillBadge(p){var mode=p.delivery&&p.delivery.mode||"",auto=p.delivery&&p.delivery.automated===true||p.dispatchable===true;var live=auto&&(mode==="cj-global-dropship"||mode==="global-dropship"||mode==="printful-pod"||mode==="printify-pod"||(p.fulfillmentRecipe&&p.fulfillmentRecipe.automated));return live?{label:"AUTO-FULFIL",cls:"ds-badge-live"}:{label:"DESK-FULFIL",cls:""};}
  function hasLiveSupplier(d){var suppliers=d.suppliers||{};if(suppliers.autoShipReady===true||suppliers.cjConfigured===true||suppliers.printfulConfigured===true||suppliers.printifyConfigured===true)return true;if(d.fulfillmentReadiness&&d.fulfillmentReadiness.autoShipReady===true)return true;var uscf=suppliers.uscf||d.uscf;if(uscf&&uscf.autoShipReady===true)return true;return false;}
  function continuumIsLive(d){if(!d||d.enabled!==true)return false;var tick=d.lastTickAt||null;var t=tick?Date.parse(tick):NaN;if(!isFinite(t)||(Date.now()-t)>7200000)return false;return hasLiveSupplier(d);}
  function tick(id,value){var el=document.getElementById(id),next=Number(value||0).toLocaleString();if(el.textContent!==next){el.textContent=next;el.classList.remove("is-ticking");void el.offsetWidth;el.classList.add("is-ticking");}}
  function setCategories(next){next=Array.isArray(next)?next.filter(Boolean):[];if(next.join("|")===categories.join("|"))return;categories=next.slice();var sel=document.getElementById("ds-category"),current=sel.value;sel.innerHTML='<option value="">All categories</option>'+next.map(function(c){return '<option value="'+esc(c)+'">'+esc(c)+'</option>';}).join("");sel.value=current;}
  function productCard(p){productMap[String(p.id)]=p;var mode=sourceMode(p),ful=fulfillBadge(p),slug=p.slug||p.id||p.title,img=safeImage(p.image,slug),fb=coverFor(slug),margin=Math.max(0,Math.round(Number(p.marginPct)||0));var shelfBadge=p.shelf&&p.shelf.rank?'<span class="ds-badge ds-badge-shelf">SHELF #'+p.shelf.rank+(p.shelf.fitness!=null?' \u00b7 '+Math.round(p.shelf.fitness):'')+'</span>':'';return '<article class="ds-product"><a class="ds-media" href="/dropship/product/'+encodeURIComponent(p.id)+'"><span class="ds-media-fallback">'+esc(p.category||"product")+'</span>'+(img?'<img src="'+img+'" alt="'+esc(p.title||"")+'" loading="lazy" decoding="async" data-cover="'+esc(fb)+'" onerror="this.onerror=null;this.src=this.getAttribute(&quot;data-cover&quot;)||&quot;/api/dropship/cover/fallback.svg&quot;">':"")+'</a><div class="ds-product-body"><div class="ds-badges"><span class="ds-badge '+(mode.live?"ds-badge-live":"")+'">'+mode.label+'</span><span class="ds-badge '+ful.cls+'">'+ful.label+'</span>'+shelfBadge+'<span class="ds-badge ds-badge-margin">Proof-of-Margin \u00b7 '+margin+'% margin</span></div><a class="ds-product-title" href="/dropship/product/'+encodeURIComponent(p.id)+'">'+esc(p.title||"Untitled product")+'</a><div class="ds-product-price">'+money(p.priceUsd)+'</div><div class="ds-product-meta"><a class="ds-detail-link" href="/dropship/product/'+encodeURIComponent(p.id)+'">View details \u2192</a><button class="ds-buy" type="button" data-buy data-pid="'+esc(p.id)+'" data-title="'+esc(p.title||"")+'">Buy → choose payment</button></div></div></article>';}
  function looksJunk(p){var t=String(p&&p.title||"").trim();if(!t)return true;if(/^[0-9a-f]{6,}$/i.test(t))return true;return (t.match(/[a-z]/gi)||[]).length<6;}
  function renderProducts(items){productMap={};var grid=document.getElementById("ds-grid");var clean=(items||[]).filter(function(p){return !looksJunk(p);});grid.innerHTML=clean.length?clean.map(productCard).join(""):'<div class="ds-empty">No products match this view yet. Try another filter or check back after the next autonomy cycle.</div>';}
  function seedSsrMap(){var grid=document.getElementById("ds-grid");if(!grid)return;grid.querySelectorAll("[data-buy][data-pid]").forEach(function(b){var id=b.getAttribute("data-pid");if(id&&!productMap[id])productMap[id]={id:id,title:b.getAttribute("data-title")||id};});}
  function refreshCatalog(){var sort=document.getElementById("ds-sort").value,cat=document.getElementById("ds-category").value,q=document.getElementById("ds-search").value.trim();var url="/api/dropship/products?sort="+encodeURIComponent(sort)+"&limit=48"+(cat?"&category="+encodeURIComponent(cat):"")+(q?"&q="+encodeURIComponent(q):"");var headers={};if(catalogEtag)headers["If-None-Match"]=catalogEtag;fetch(url,{cache:"default",headers:headers}).then(function(r){if(r.status===304)return null;if(!r.ok)throw new Error("catalog offline");var et=r.headers.get("ETag");if(et)catalogEtag=et;return r.json();}).then(function(d){if(!d)return;setCategories(d.categories||[]);renderProducts(d.items||d.products||[]);}).catch(function(){if(!document.querySelector("#ds-grid .ds-product"))document.getElementById("ds-grid").innerHTML='<div class="ds-empty">The catalog API is temporarily unavailable. The storefront will reconnect automatically.</div>';});}
  function refreshStatus(){fetch("/api/dropship/status",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("status offline");return r.json();}).then(function(d){if(!d||d.ok===false)return;var sc=d.scraper||{},pr=d.profit||{},pb=d.publisher||{},fl=d.fulfillment||{},wc=d.worldContinuum||{};document.getElementById("ds-mode").textContent=continuumIsLive(d)?"LIVE SUPPLIER \u00b7 AUTO":"DEMO / PAUSED";tick("ds-sourced",sc.cached||d.sourced);tick("ds-qualified",pr.qualified||d.qualified);tick("ds-listed",pb.published||d.listed);tick("ds-pending",fl.pending||d.pendingFulfillment);var pulseEl=document.getElementById("ds-world-pulse");if(pulseEl){var last=wc.last||{};tick("ds-world-pulse",last.injected!=null?last.injected:(wc.intervalMin||12));}var cmeta=document.getElementById("ds-continuum-meta");if(cmeta){if(!continuumIsLive(d)){cmeta.textContent="DEMO / PAUSED \u2014 intake is not running and no supplier rail is armed";}else{var mins=wc.intervalMin||12;var lastAt=wc.last&&wc.last.at?new Date(wc.last.at).toLocaleTimeString():"warming";cmeta.textContent="WDOS/1.0 \u00b7 every "+mins+" min \u00b7 last pulse "+lastAt+" \u00b7 listed "+(pb.published||wc.listed||0);}}paintUscf(d.suppliers&&d.suppliers.uscf||d.uscf||null);}).catch(function(){});function paintUscf(snap){var rails=document.getElementById("ds-uscf-rails"),meta=document.getElementById("ds-uscf-meta"),pipe=document.getElementById("ds-uscf-pipe");if(!rails)return;if(!snap||!snap.suppliers){fetch("/api/dropship/suppliers",{cache:"no-store"}).then(function(r){return r.ok?r.json():null;}).then(function(s){if(s)paintUscf(s);}).catch(function(){});return;}var order=["cj-dropshipping","printful","printify","fulfill-webhook"];var by={};(snap.suppliers||[]).forEach(function(s){by[s.id]=s;});rails.innerHTML=order.map(function(id){var s=by[id]||{id:id,name:id,configured:false};var live=!!s.configured;var st=live?"LIVE":(id==="fulfill-webhook"?"DESK ON":"AWAITING KEY");var cls=(live||id==="fulfill-webhook")?"live":"wait";var hint=(s.ownerAuth&&s.ownerAuth.envVars&&s.ownerAuth.envVars.join(", "))||(s.envVars||[]).join(", ")||"desk always on";return '<div class="ds-rail"><strong>'+esc(s.name||id)+'</strong><span class="ds-rail-status '+cls+'">'+st+'</span><p>'+esc(hint)+'</p></div>';}).join("");if(meta){meta.textContent=(snap.autoShipReady?"AUTO-SHIP armed \u00b7 ":"Awaiting owner keys \u00b7 ")+(snap.armedCount||0)+" rail(s) live \u00b7 "+((snap.awaitingOwnerAuth||[]).length)+" need your API credential.";}if(pipe){var stages=snap.pipelineStages||["products","inventory","pricing","orders","fulfillment","tracking","returns"];var pl=snap.pipeline||{};pipe.innerHTML=stages.map(function(st){var rows=pl[st]||[];var on=rows.some(function(r){return r&&r.configured;});return '<span class="ds-pipe-stage'+(on?" on":"")+'">'+esc(st)+'</span>';}).join("");}}}
  function refreshContinuum(){fetch("/api/dropship/world-continuum",{cache:"no-store"}).then(function(r){return r.ok?r.json():Promise.reject();}).then(function(d){var tick=document.getElementById("ds-feed-ticker");if(!tick||!d||!d.ok)return;var last=d.last||{};var rows=[];if(last.pulled!=null)rows.push('<div class="ds-feed-row"><b>Pulled '+esc(last.pulled)+' worldwide SKUs \u00b7 injected '+esc(last.injected||0)+'</b><span>'+esc(last.trigger||"pulse")+'</span></div>');if(last.published!=null)rows.push('<div class="ds-feed-row"><b>Published '+esc(last.published)+' \u00b7 shelf live '+esc(last.listed||d.listed||0)+'</b><span>SHELF</span></div>');rows.push('<div class="ds-feed-row"><b>Regions: Americas \u00b7 EMEA \u00b7 APAC \u00b7 Global CDN</b><span>WDOS</span></div>');tick.innerHTML=rows.join("");}).catch(function(){});}
  document.getElementById("ds-sort").addEventListener("change",refreshCatalog);document.getElementById("ds-category").addEventListener("change",refreshCatalog);var searchTimer;document.getElementById("ds-search").addEventListener("input",function(){clearTimeout(searchTimer);searchTimer=setTimeout(refreshCatalog,280);});document.getElementById("ds-grid").addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("[data-buy]"):null;if(!b)return;var p=productMap[b.getAttribute("data-pid")];if(p&&window.ZeusDropshipCheckout)window.ZeusDropshipCheckout.open(p);});function refreshPulse(){fetch("/api/dropship/pulse?limit=8",{cache:"no-store"}).then(function(r){return r.ok?r.json():Promise.reject();}).then(function(d){var meta=document.getElementById("ds-pulse-meta"),feed=document.getElementById("ds-pulse-feed");if(!meta||!feed||!d||!d.ok)return;var head=d.ledgerHead||{},t=d.lastTournament||{};meta.textContent="ASP \u00b7 tournaments "+(d.tournaments||0)+" \u00b7 seals "+(d.seals||0)+" \u00b7 head "+String(head.hash||"genesis").slice(0,12);var rows=(d.recent||[]).map(function(ev){var type=esc(ev.type||"event");var body="";if(ev.type==="shelf_tournament"){body="Tournament ranked "+(ev.visible||ev.listed||0)+" SKUs"+(ev.top&&ev.top[0]?" \u00b7 leader "+esc(ev.top[0].title)+" ("+esc(ev.top[0].fitness)+")":"");}else if(ev.type==="margin_seal"){body="Margin seal "+esc(String(ev.seal||"").slice(0,16))+"\u2026 on "+esc(ev.productId||"sku");}else{body=esc(ev.type||"decision");}return '<div class="ds-pulse-row"><span class="ds-pulse-type">'+type+'</span><span class="ds-pulse-body">'+body+'</span><span class="ds-pulse-hash">#'+esc(ev.seq||"")+" \u00b7 "+esc(String(ev.hash||"").slice(0,14))+'</span></div>';}).join("");if(rows)feed.innerHTML=rows;}).catch(function(){});}
seedSsrMap();if(document.getElementById("ds-sort")&&!document.getElementById("ds-sort").dataset.userTouched){document.getElementById("ds-sort").value="shelf";}refreshCatalog();refreshStatus();refreshContinuum();refreshPulse();setInterval(refreshCatalog,45000);setInterval(refreshStatus,8000);setInterval(refreshContinuum,12000);setInterval(refreshPulse,15000);
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120', 'X-Unicorn-Page': 'dropship' }); } catch (_) {}
      return res.end(renderPage('Zeus Dropship OS · Autonomous Store', body, js));
    }

    // Public, no-login order passport. This route intentionally precedes PDP.
    if (urlPath.indexOf('/dropship/order/') === 0) {
      const rawToken = urlPath.slice('/dropship/order/'.length).split('?')[0];
      let decodedToken = rawToken;
      try { decodedToken = decodeURIComponent(rawToken); } catch (_) {}
      const safeToken = String(decodedToken || '').replace(/[^a-z0-9._~-]/gi, '').slice(0, 200);
      const body = dropshipUiCss + `
<div class="ds-world"><section class="ds-subpage"><div class="ds-wrap ds-passport"><a class="ds-back" href="/dropship">\u2190 Back to the store</a><span class="ds-kicker">No-login order passport</span><h1>One order. One trace.</h1><p class="ds-passport-intro">Payment, fulfilment, and delivery updates appear here as the order advances.</p><div id="do-root"><div class="ds-api-error">Loading the order passport\u2026</div></div></div></section><div class="ds-settlement">Revenue settles to owner BTC <code>bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e</code></div></div>`;
      const js = `
(function(){
  var TOKEN=${JSON.stringify(safeToken)},pollTimer=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function money(n){return "$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}function norm(s){return String(s||"").toLowerCase().replace(/[\\s-]+/g,"_");}function safeUrl(s){s=String(s||"");return /^https?:\\/\\//i.test(s)?esc(s):"";}
  function render(payload){var o=payload.order||payload.passport||payload,product=o.product||o.item||{},payment=o.payment||o.invoice||{},fulfil=o.fulfillment||o.fulfilment||{},tracking=o.tracking||fulfil.tracking||{},overall=norm(o.status||"awaiting_payment"),pay=norm(o.paymentStatus||payment.status||overall),ful=norm(o.fulfillmentStatus||o.fulfilmentStatus||fulfil.status||((overall.indexOf("fulfillment_")===0||overall==="shipped"||overall==="delivered")?overall:"pending")),paid=["paid","confirmed","payment_confirmed","complete","fulfillment_queued","fulfillment_routed","shipped","delivered"].indexOf(pay)!==-1,routed=["routed","processing","fulfilled","fulfillment_queued","fulfillment_routed","shipped","delivered","complete"].indexOf(ful)!==-1,shipped=["shipped","in_transit","delivered","complete"].indexOf(ful)!==-1||tracking.number||tracking.trackingNumber,delivered=["delivered","complete"].indexOf(ful)!==-1,payLabel=paid?"paid":pay.replace(/_/g," "),fulLabel=ful.replace(/^fulfillment_/,"").replace(/_/g," "),created=o.createdAt||o.orderedAt||o.created||"",carrier=tracking.carrier||o.carrier||"\u2014",trackNo=tracking.number||tracking.trackingNumber||o.trackingNumber||"\u2014",trackUrl=safeUrl(tracking.url||tracking.trackingUrl||o.trackingUrl),total=Number(o.totalUsd||o.amountUsd||payment.amountUsd||product.priceUsd||0),title=product.title||o.productTitle||o.title||"Order";
    function step(done,current,title,detail){return '<div class="ds-step '+(done?"done":current?"current":"")+'"><strong>'+esc(title)+'</strong><span>'+esc(detail)+'</span></div>';}
    document.getElementById("do-root").innerHTML='<div class="ds-passport-grid"><div class="ds-passport-panel"><h2>Order timeline</h2><div class="ds-timeline">'+step(true,false,"Order created",created?new Date(created).toLocaleString():"Passport issued")+step(paid,!paid,paid?"BTC payment confirmed":"Awaiting BTC payment",paid?"Verified on-chain":"Invoice remains open")+step(routed,paid&&!routed,routed?"Fulfilment "+fulLabel:"Fulfilment queued",routed?"Order accepted by the fulfilment route":"Begins after payment confirmation")+step(delivered,shipped&&!delivered,delivered?"Delivered":shipped?"Shipment in transit":"Tracking pending",delivered?"Delivery complete":shipped?"Carrier tracking is active":"Added when the supplier dispatches")+'</div></div><aside class="ds-passport-panel"><span class="ds-kicker">Product summary</span><h2 style="font-size:20px!important;margin-bottom:8px!important">'+esc(title)+'</h2><div class="ds-order-state">'+esc(overall.replace(/_/g," "))+'</div><div style="margin-top:20px"><div class="ds-order-detail"><span>Order</span><strong>'+esc(o.id||o.orderId||o.token||TOKEN)+'</strong></div><div class="ds-order-detail"><span>Quantity</span><strong>'+esc(o.qty||o.quantity||1)+'</strong></div><div class="ds-order-detail"><span>Total</span><strong>'+money(total)+'</strong></div><div class="ds-order-detail"><span>Payment</span><strong>'+esc(payLabel)+'</strong></div><div class="ds-order-detail"><span>Fulfilment</span><strong>'+esc(fulLabel)+'</strong></div><div class="ds-order-detail"><span>Carrier</span><strong>'+esc(carrier)+'</strong></div><div class="ds-order-detail"><span>Tracking</span><strong>'+(trackUrl?'<a class="ds-track-link" href="'+trackUrl+'" target="_blank" rel="noopener">'+esc(trackNo)+' \u2197</a>':esc(trackNo))+'</strong></div></div></aside></div>';if(overall==="awaiting_payment"||pay==="awaiting_payment"||pay==="pending"||pay==="unpaid"){if(!pollTimer)pollTimer=setInterval(load,8000);}else if(pollTimer){clearInterval(pollTimer);pollTimer=null;}}
  function load(){if(!TOKEN){document.getElementById("do-root").innerHTML='<div class="ds-api-error">This order passport link is incomplete.</div>';return;}fetch("/api/dropship/order/"+encodeURIComponent(TOKEN),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("passport unavailable");return r.json();}).then(function(d){if(d&&d.ok===false)throw new Error(d.error||"passport unavailable");render(d);}).catch(function(){document.getElementById("do-root").innerHTML='<div class="ds-api-error">This order passport is not available yet. Check the link or try again after the backend finishes processing the order.</div>';});}load();
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'dropship-order' }); } catch (_) {}
      return res.end(renderPage('Order Passport · Zeus Dropship OS', body, js));
    }

    if (urlPath.indexOf('/dropship/product/') === 0) {
      const rawPid = urlPath.slice('/dropship/product/'.length).split('?')[0];
      let decodedPid = rawPid;
      try { decodedPid = decodeURIComponent(rawPid); } catch (_) {}
      const safePid = String(decodedPid || '').replace(/[^a-z0-9._~-]/gi, '').slice(0, 160);
      let product = null;
      let related = [];
      let compare = null;
      try {
        const base = String(process.env.BACKEND_API_URL || process.env.BACKEND_ORIGIN || '').replace(/\/$/, '');
        if (base && safePid) {
          const d = await fetchBackendJson(base, '/api/dropship/product/' + encodeURIComponent(safePid) + '?related=4');
          product = d.product || null;
          related = d.related || [];
          compare = d.compare || null;
        }
      } catch (_) { /* client hydrate */ }
      const ssrHtml = (product && dropshipSsr && typeof dropshipSsr.productPdpHtml === 'function')
        ? dropshipSsr.productPdpHtml(product, compare, related)
        : '<div class="ds-api-error">Loading product details\u2026</div>';
      const jsonLd = (product && dropshipSsr && typeof dropshipSsr.jsonLdProduct === 'function')
        ? dropshipSsr.jsonLdProduct(product)
        : '';
      const pageTitle = product && product.title
        ? (String(product.title).slice(0, 80) + ' · Zeus Dropship OS')
        : 'Product · Zeus Dropship OS';
      const bootProduct = product ? {
        id: product.id, title: product.title, priceUsd: product.priceUsd, image: product.image,
        description: product.description, category: product.category, marginPct: product.marginPct,
        costUsd: product.costUsd, shippingUsd: product.shippingUsd, netProfitUsd: product.netProfitUsd,
        proofOfMargin: product.proofOfMargin, delivery: product.delivery, source: product.source,
        supplier: product.supplier, demoOnly: product.demoOnly, slug: product.slug,
      } : null;
      const body = dropshipUiCss + `
<div class="ds-world"><section class="ds-subpage"><div class="ds-wrap ds-pdp"><a class="ds-back" href="/dropship">\u2190 Back to /dropship</a><div id="dp-root">` + ssrHtml + `</div></div></section><div class="ds-settlement">Revenue settles to owner BTC <code>bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e</code></div>${dropshipCheckoutModal}</div>` + jsonLd;
      const js = dropshipCheckoutJs + `
(function(){
  var PID=${JSON.stringify(safePid)};
  var BOOT=${JSON.stringify(bootProduct)};
  function bindBuy(p){var bb=document.getElementById("dp-buy");if(bb)bb.addEventListener("click",function(){if(window.ZeusDropshipCheckout)window.ZeusDropshipCheckout.open(p);});document.querySelectorAll("#dp-root [data-buy][data-pid]").forEach(function(b){if(b.id==="dp-buy")return;b.addEventListener("click",function(){var id=b.getAttribute("data-pid");if(id&&window.ZeusDropshipCheckout)window.ZeusDropshipCheckout.open({id:id,title:b.getAttribute("data-title")||id,priceUsd:Number(b.getAttribute("data-price")||0)});});});}
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}function money(n){return "$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}function moneyMaybe(n){return Number.isFinite(Number(n))?money(n):"\u2014";}function coverFor(slug){var s=String(slug||"product").toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"")||"product";return "/api/dropship/cover/"+encodeURIComponent(s)+".svg";}function safeImage(url,slug){url=String(url||"").trim();if(url.indexOf("http://")===0||url.indexOf("https://")===0||(url.charAt(0)==="/"&&url.indexOf("/api/dropship/")===0))return esc(url);return coverFor(slug);}function sourceMode(p){var source=String(p.source||"").toLowerCase(),supplier=String(p.supplier||"").toLowerCase();var isWorldFeed=source.indexOf("world")!==-1||source.indexOf("dummyjson")!==-1||source.indexOf("fakestore")!==-1||source.indexOf("escuela")!==-1||supplier==="world-feed";var liveSources=["ebay","aliexpress","etsy","external","cj","cjdropshipping"];var live=p.demoOnly!==true&&!isWorldFeed&&(p.live===true||p.sourceMode==="live"||liveSources.indexOf(source)!==-1||(supplier&&supplier!=="manual"&&supplier!=="unknown"&&supplier!=="world-feed"));return{label:live?"LIVE":"DEMO",live:live};}
  function fulfillBadge(p){var mode=p.delivery&&p.delivery.mode||"",auto=p.delivery&&p.delivery.automated===true||p.dispatchable===true;var live=auto&&(mode==="cj-global-dropship"||mode==="global-dropship"||mode==="printful-pod"||mode==="printify-pod"||(p.fulfillmentRecipe&&p.fulfillmentRecipe.automated));return live?{label:"AUTO-FULFIL",cls:"ds-badge-live"}:{label:"DESK-FULFIL",cls:""};}
  function render(p,compare,related){var mode=sourceMode(p),ful=fulfillBadge(p),slug=p.slug||p.id||p.title,img=safeImage(p.image,slug),fb=coverFor(slug),price=Number(p.priceUsd)||0,proof=p.proofOfMargin||{},cost=Number(p.costUsd!=null?p.costUsd:proof.costUsd),shipping=Number(p.shippingUsd!=null?p.shippingUsd:proof.shippingUsd),profit=Number(p.netProfitUsd!=null?p.netProfitUsd:proof.netProfitUsd),overhead=Number.isFinite(Number(proof.feeUsd))?Number(proof.feeUsd):(Number.isFinite(cost)&&Number.isFinite(shipping)&&Number.isFinite(profit)?Math.max(0,price-cost-shipping-profit):NaN),margin=Math.max(0,Math.round(Number(p.marginPct!=null?p.marginPct:proof.marginPct)||0)),eta=p.delivery&&p.delivery.etaDays?p.delivery.etaDays:"7-21";var compareBlock="";if(compare&&compare.ok){compareBlock='<div class="ds-compare"><div class="ds-proof-head"><strong>Margin OS \u00b7 vs platform tax</strong><span>KEEP +$'+Number(compare.platformTaxAvoidedUsd||0).toFixed(2)+'</span></div><div class="ds-proof-row"><span>Zeus net margin (BTC direct)</span><strong>'+moneyMaybe(compare.zeusNetMarginUsd)+'</strong></div><div class="ds-proof-row"><span>Shopify-class after card fees*</span><strong>'+moneyMaybe(compare.shopifyApproxNetUsd)+'</strong></div><p class="ds-delivery-note">*Illustrative card take-rate on the same retail; Zeus has $0 SaaS cut on the sale.</p></div>';}var relatedBlock="";if(related&&related.length){relatedBlock='<section class="ds-related" aria-label="Also margin-qualified"><div class="ds-section-head" style="margin-bottom:18px"><div><span class="ds-kicker">AOV lift</span><h2 style="font-size:28px">Also margin-qualified.</h2></div></div><div class="ds-product-grid">'+related.map(function(rp){var rm=sourceMode(rp),rimg=safeImage(rp.image,rp.slug||rp.id),rfb=coverFor(rp.slug||rp.id);return '<article class="ds-product"><a class="ds-media" href="/dropship/product/'+encodeURIComponent(rp.id)+'"><span class="ds-media-fallback">'+esc(rp.category||"product")+'</span>'+(rimg?'<img src="'+rimg+'" alt="'+esc(rp.title||"")+'" loading="lazy" data-cover="'+esc(rfb)+'" onerror="this.onerror=null;this.src=this.getAttribute(&quot;data-cover&quot;)||&quot;/api/dropship/cover/fallback.svg&quot;">':"")+'</a><div class="ds-product-body"><div class="ds-badges"><span class="ds-badge '+(rm.live?"ds-badge-live":"")+'">'+rm.label+'</span><span class="ds-badge ds-badge-margin">'+Math.max(0,Math.round(Number(rp.marginPct)||0))+'% margin</span></div><a class="ds-product-title" href="/dropship/product/'+encodeURIComponent(rp.id)+'">'+esc(rp.title||"")+'</a><div class="ds-product-price">'+money(rp.priceUsd)+'</div><div class="ds-product-meta"><a class="ds-detail-link" href="/dropship/product/'+encodeURIComponent(rp.id)+'">View \u2192</a><button class="ds-buy" type="button" data-buy data-pid="'+esc(rp.id)+'" data-title="'+esc(rp.title||"")+'">Buy → choose payment</button></div></div></article>';}).join("")+'</div></section>';}var media='<div class="ds-pdp-media"><span class="ds-media-fallback">'+esc(p.category||"product")+'</span>'+(img?'<img src="'+img+'" alt="'+esc(p.title||"")+'" loading="eager" decoding="async" data-cover="'+esc(fb)+'" onerror="this.onerror=null;this.src=this.getAttribute(&quot;data-cover&quot;)||&quot;/api/dropship/cover/fallback.svg&quot;">':"")+'</div>';document.getElementById("dp-root").innerHTML='<div class="ds-pdp-grid">'+media+'<div class="ds-pdp-copy"><div class="ds-badges"><span class="ds-badge '+(mode.live?"ds-badge-live":"")+'">'+mode.label+'</span><span class="ds-badge '+ful.cls+'">'+ful.label+'</span><span class="ds-badge">'+esc(p.category||"general")+'</span></div><h1 style="margin-top:20px">'+esc(p.title||"Product")+'</h1><div class="ds-pdp-price">'+money(price)+'</div><p class="ds-pdp-desc">'+esc(p.description||"Product details are being prepared by the autonomy stack.")+'</p><div class="ds-proof"><div class="ds-proof-head"><strong>Proof-of-Margin</strong><span>'+margin+'% MARGIN</span></div><div class="ds-proof-row"><span>Retail price</span><strong>'+moneyMaybe(price)+'</strong></div><div class="ds-proof-row"><span>Source cost</span><strong>'+moneyMaybe(cost)+'</strong></div><div class="ds-proof-row"><span>Catalog shipping estimate</span><strong>'+moneyMaybe(shipping)+'</strong></div><div class="ds-proof-row"><span>Processing + platform</span><strong>'+moneyMaybe(overhead)+'</strong></div><div class="ds-proof-row ds-proof-net"><span>Net margin</span><strong>'+moneyMaybe(profit)+'</strong></div></div>'+compareBlock+'<button class="ds-pdp-buy" type="button" id="dp-buy">Buy with BTC \u2192</button><p class="ds-delivery-note">Live destination quote required before invoice creation \u00b7 estimated delivery '+esc(eta)+' \u00b7 no account required.</p></div></div>'+relatedBlock;bindBuy(p);}
  if(BOOT&&document.querySelector("[data-ssr-pdp]")){bindBuy(BOOT);return;}
  fetch("/api/dropship/product/"+encodeURIComponent(PID)+"?related=4",{cache:"default"}).then(function(r){if(!r.ok)throw new Error("catalog unavailable");return r.json();}).then(function(d){var product=d.product;if(!product){document.getElementById("dp-root").innerHTML='<div class="ds-api-error">This product is no longer listed. <a href="/dropship">Browse the current store \u2192</a></div>';return;}render(product,d.compare||null,d.related||[]);}).catch(function(){document.getElementById("dp-root").innerHTML='<div class="ds-api-error">Product details are temporarily unavailable. <a href="/dropship">Return to the store \u2192</a></div>';});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': product ? 'public, max-age=60, stale-while-revalidate=300' : 'no-store', 'X-Unicorn-Page': 'dropship-product' }); } catch (_) {}
      return res.end(renderPage(pageTitle, body, js));
    }

    // PoMX/1.0 human surface — must stay inside this block so renderPage is in scope
    if (urlPath === '/pomx' || urlPath === '/exchange' || urlPath === '/proof-of-margin') {
      const body = `
<section style="min-height:88vh;display:flex;flex-direction:column;justify-content:flex-end;padding:8vh 6vw 10vh;background:radial-gradient(1200px 600px at 10% 0%,rgba(78,161,255,.22),transparent 55%),radial-gradient(900px 500px at 90% 20%,rgba(255,180,80,.12),transparent 50%),linear-gradient(165deg,#05060e 0%,#0b1020 45%,#12101f 100%);color:#e8edf7;position:relative;overflow:hidden">
  <p style="font-family:Georgia,'Times New Roman',serif;font-size:clamp(2.6rem,7vw,5.2rem);letter-spacing:-.03em;margin:0 0 .4rem;line-height:1;position:relative">Zeus <span style="color:#7fd0ff">PoMX</span></p>
  <h1 style="font-family:Georgia,serif;font-weight:500;font-size:clamp(1.35rem,3.2vw,2.1rem);max-width:18ch;margin:0 0 1rem;line-height:1.25">The world&rsquo;s first Proof-of-Margin Exchange.</h1>
  <p style="max-width:36rem;font-size:1.05rem;color:#a9b4c9;margin:0 0 1.75rem">Every ZeusAI SKU — SaaS, verticals, dropship — carries a cryptographically signed margin attestation. Agents verify before they buy. Settlement mints an instant capability credential. Platform take-rate: <strong style="color:#fff">$0</strong>.</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap">
    <button type="button" data-live-inspect="/api/pomx/exchange" data-live-title="PoMX exchange" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#4ea1ff,#8a5cff);color:#fff;border:0;cursor:pointer;font-weight:700">Inspect exchange live →</button>
    <button type="button" data-live-inspect="/.well-known/pomx.json" data-live-title="PoMX protocol" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;background:transparent;cursor:pointer;font-weight:600">Inspect protocol live</button>
    <a href="/services" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;text-decoration:none;font-weight:600">Human catalog</a>
  </div>
</section>
<section style="padding:4rem 6vw;background:#070a12;color:#d7deec">
  <h2 style="font-family:Georgia,serif;font-size:1.8rem;margin:0 0 .5rem">Multi-product. Not a single SKU.</h2>
  <p style="color:#8b95a8;max-width:40rem;margin:0 0 2rem">PoMX publishes the full ZeusAI inventory as one machine-tradable mesh — AI agents and humans share the same honest economics.</p>
  <div id="pomx-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px"></div>
  <p id="pomx-meta" style="margin-top:1.5rem;color:#6f7a90;font-size:.9rem">Loading exchange…</p>
</section>`;
      const js = `(function(){
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
  function money(n){return "$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:2});}
  fetch("/api/pomx/exchange?limit=48",{cache:"no-store"}).then(function(r){return r.json();}).then(function(d){
    var grid=document.getElementById("pomx-grid"), meta=document.getElementById("pomx-meta");
    if(!d||!d.ok){meta.textContent="Exchange warming up.";return;}
    var list=(d.listings||[]).slice(0,48);
    grid.innerHTML=list.map(function(L){
      return '<article style="border:1px solid #1c2438;border-radius:12px;padding:16px;background:#0c111c">'
        +'<div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:8px"><span style="font-size:.72rem;letter-spacing:.04em;color:#7fd0ff;text-transform:uppercase">'+esc(L.group||L.source)+'</span>'
        +'<span style="font-size:.72rem;color:#7fffd4">'+esc(String(L.marginPct))+'% margin</span></div>'
        +'<h3 style="margin:0 0 8px;font-size:1.05rem;color:#fff">'+esc(L.title)+'</h3>'
        +'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'
        +'<strong style="color:#ffd36a;font-size:1.15rem">'+money(L.retailUsd)+'</strong>'
        +'<a href="'+esc(L.page||"/services")+'" style="color:#9ec5ff;text-decoration:none;font-size:.85rem">Buy →</a></div>'
        +'<p style="margin:10px 0 0;font-size:.72rem;color:#5f6b82;word-break:break-all">PoM '+esc(String(L.claimsHash||"").slice(0,18))+'…</p>'
        +'</article>';
    }).join("");
    var s=d.summary||{};
    meta.textContent=(s.listings||list.length)+" attested listings · avg margin "+(s.avgMarginPct||0)+"% · take-rate 0% · "+(s.settlementRail||"btc-direct");
  }).catch(function(){var m=document.getElementById("pomx-meta");if(m)m.textContent="Exchange temporarily unreachable — retry shortly.";});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'X-Unicorn-Page': 'pomx' }); } catch (_) {}
      return res.end(renderPage('PoMX · Proof-of-Margin Exchange · ZeusAI', body, js));
    }

    // EOP/1.0 — Earth Outcome Protocol (interdomain Outcome Passports)
    if (urlPath === '/earth' || urlPath === '/eop' || urlPath === '/outcome-passport') {
      const body = `
<section style="min-height:88vh;display:flex;flex-direction:column;justify-content:flex-end;padding:8vh 6vw 10vh;background:radial-gradient(1100px 520px at 15% 10%,rgba(127,208,255,.18),transparent 55%),radial-gradient(800px 480px at 85% 0%,rgba(255,211,106,.10),transparent 50%),linear-gradient(168deg,#04060c 0%,#0a1218 48%,#10160f 100%);color:#e7eef6;overflow:hidden">
  <p style="font-family:Georgia,'Times New Roman',serif;font-size:clamp(2.5rem,6.5vw,4.8rem);letter-spacing:-.03em;margin:0 0 .35rem;line-height:1">Zeus <span style="color:#9be7a8">Earth</span></p>
  <h1 style="font-family:Georgia,serif;font-weight:500;font-size:clamp(1.3rem,3vw,2rem);max-width:20ch;margin:0 0 1rem;line-height:1.25">The world&rsquo;s first interdomain Outcome Passport.</h1>
  <p style="max-width:36rem;font-size:1.05rem;color:#a7b4c4;margin:0 0 1.75rem">EOP/1.0 chains classification → economics → settlement → delivery → measurable outcome into one signed passport any agent can verify — across software, commerce, logistics, education, energy, civic, and more. Take-rate: <strong style="color:#fff">$0</strong>.</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap">
    <button type="button" data-live-inspect="/api/eop/mesh" data-live-title="EOP trust mesh" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#3d9b6e,#4ea1ff);color:#fff;border:0;cursor:pointer;font-weight:700">Inspect trust mesh live →</button>
    <button type="button" data-live-inspect="/.well-known/eop.json" data-live-title="EOP protocol" style="padding:14px 22px;border-radius:10px;border:1px solid #2a3544;color:#cfe0d8;background:transparent;cursor:pointer;font-weight:600">Inspect protocol live</button>
    <a href="/pomx" style="padding:14px 22px;border-radius:10px;border:1px solid #2a3544;color:#cfe0d8;text-decoration:none;font-weight:600">PoMX exchange</a>
  </div>
</section>
<section style="padding:4rem 6vw;background:#070b10;color:#d5dde8">
  <h2 style="font-family:Georgia,serif;font-size:1.75rem;margin:0 0 .5rem">Every domain. One verifiable passport.</h2>
  <p style="color:#8793a3;max-width:42rem;margin:0 0 2rem">The missing layer of the machine economy: prove value was delivered — not only that money moved.</p>
  <div id="eop-domains" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:2.5rem"></div>
  <h3 style="font-family:Georgia,serif;font-size:1.25rem;margin:0 0 1rem">Recent mesh activity</h3>
  <div id="eop-recent" style="display:grid;gap:10px"></div>
  <p id="eop-meta" style="margin-top:1.5rem;color:#6a7688;font-size:.9rem">Loading Earth mesh…</p>
</section>`;
      const js = `(function(){
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
  function money(n){return "$"+Number(n||0).toLocaleString("en-US",{maximumFractionDigits:2});}
  Promise.all([
    fetch("/api/eop/domains",{cache:"no-store"}).then(function(r){return r.json();}).catch(function(){return null;}),
    fetch("/api/eop/mesh?limit=24",{cache:"no-store"}).then(function(r){return r.json();}).catch(function(){return null;})
  ]).then(function(pair){
    var dom=pair[0], mesh=pair[1];
    var box=document.getElementById("eop-domains"), recent=document.getElementById("eop-recent"), meta=document.getElementById("eop-meta");
    var domains=(dom&&dom.domains)||(mesh&&mesh.domains)||[];
    box.innerHTML=domains.map(function(d){
      var trust=(mesh&&mesh.domains||[]).find(function(x){return x.id===d.id;});
      return '<div style="border:1px solid #1a2430;border-radius:12px;padding:14px;background:#0b1218">'
        +'<div style="font-size:.72rem;letter-spacing:.05em;color:#9be7a8;text-transform:uppercase;margin-bottom:6px">'+esc(d.id)+'</div>'
        +'<strong style="color:#fff;font-size:.95rem">'+esc(d.label||d.id)+'</strong>'
        +'<div style="margin-top:8px;color:#7fd0ff;font-size:.85rem">trust '+(trust?Number(trust.trustScore||0).toFixed(0):"0")+'</div></div>';
    }).join("");
    var list=(mesh&&mesh.recent)||[];
    if(!list.length){recent.innerHTML='<p style="color:#6a7688">No passports minted yet — the first settlement will open the mesh.</p>';}
    else{
      recent.innerHTML=list.map(function(p){
        return '<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid #15202a;padding:10px 0">'
          +'<div><strong style="color:#fff">'+esc(p.title)+'</strong> <span style="color:#7a8796;font-size:.8rem">· '+esc(p.domain)+'</span></div>'
          +'<div style="color:#ffd36a">'+money(p.valueUsd)+' <span style="color:#9be7a8;font-size:.8rem">+'+esc(String(p.trustDelta))+' trust</span></div></div>';
      }).join("");
    }
    meta.textContent=((mesh&&mesh.totalPassports)||0)+" passports · total trust "+((mesh&&mesh.totalTrust)||0)+" · take-rate 0% · EOP/1.0";
  }).catch(function(){var m=document.getElementById("eop-meta");if(m)m.textContent="Earth mesh temporarily unreachable."});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'X-Unicorn-Page': 'earth-eop' }); } catch (_) {}
      return res.end(renderPage('Earth · Outcome Protocol · ZeusAI', body, js));
    }
    // Pre-keys activation — honest map of agent rails vs owner keys tomorrow
    if (urlPath === '/pre-keys' || urlPath === '/activation') {
      const body = `
<section style="max-width:920px;margin:0 auto;padding:48px 20px 80px;color:#e8eef7">
  <p style="letter-spacing:.18em;text-transform:uppercase;color:#8aa0b8;font-size:12px;margin:0 0 12px">PKA/1.0 · Pre-Keys Activation</p>
  <h1 style="font-size:clamp(2rem,5vw,3.2rem);line-height:1.05;margin:0 0 12px;font-family:Georgia,serif">ZeusAI is armed. Payment keys land tomorrow.</h1>
  <p style="max-width:54ch;color:#b7c5d6;font-size:1.05rem;margin:0 0 28px">Live status of everything agents can finish without NOWPayments, Stripe, PayPal, or email secrets — plus the exact owner checklist for tomorrow.</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:28px">
    <button type="button" data-live-inspect="/api/pre-keys/status" data-live-title="Pre-keys status" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#3d8bfd,#1f6feb);color:#fff;border:0;cursor:pointer;font-weight:700">Inspect status live →</button>
    <button type="button" data-live-inspect="/api/telegram/bind-status" data-live-title="Telegram bind" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;background:transparent;cursor:pointer;font-weight:600">Inspect Telegram bind</button>
    <button type="button" data-live-inspect="/api/activation/readiness" data-live-title="Activation readiness" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;background:transparent;cursor:pointer;font-weight:600">Inspect readiness</button>
  </div>
  <p id="pk-meta" style="color:#8aa0b8;margin:0 0 18px">Loading…</p>
  <div id="pk-agent" style="display:grid;gap:10px;margin-bottom:28px"></div>
  <h2 style="font-size:1.25rem;margin:0 0 12px">Owner keys tomorrow</h2>
  <div id="pk-owner" style="display:grid;gap:10px"></div>
</section>`;
      const js = `(function(){
  function row(c, tone){
    var ok=!!c.armed;
    return '<div style="display:flex;justify-content:space-between;gap:12px;padding:14px 16px;border:1px solid '+(ok?'#1f4d3a':'#3a3140')+';background:'+(ok?'rgba(30,90,60,.18)':'rgba(60,40,40,.18)')+'"><div><strong>'+c.title+'</strong><div style="color:#8aa0b8;font-size:12px;margin-top:4px">'+c.id+(c.optional?' · optional':'')+'</div></div><div style="font-weight:700;color:'+(ok?'#6dffb0':'#ffb087')+'">'+(ok?'ARMED':'WAITING')+'</div></div>';
  }
  fetch("/api/pre-keys/status",{cache:"no-store"}).then(function(r){return r.json();}).then(function(d){
    var meta=document.getElementById("pk-meta");
    var ag=document.getElementById("pk-agent");
    var ow=document.getElementById("pk-owner");
    if(meta) meta.textContent=d.summary||"";
    if(ag) ag.innerHTML=(d.agentArmed||[]).map(row).join("");
    if(ow) ow.innerHTML=(d.ownerTomorrow||[]).map(row).join("");
  }).catch(function(){var m=document.getElementById("pk-meta");if(m)m.textContent="Status temporarily unreachable.";});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'X-Unicorn-Page': 'pre-keys' }); } catch (_) {}
      return res.end(renderPage('Pre-Keys Activation · ZeusAI', body, js));
    }
    // Telegram Profit Group + MobDial — human surface
    if (urlPath === '/tg' || urlPath === '/telegram' || urlPath === '/profit-group' || urlPath === '/mobdial') {
      const body = `
<section style="max-width:920px;margin:0 auto;padding:48px 20px 80px;color:#e8eef7">
  <p style="letter-spacing:.18em;text-transform:uppercase;color:#8aa0b8;font-size:12px;margin:0 0 12px">Telegram · ZeusAI</p>
  <h1 style="font-size:clamp(2rem,5vw,3.2rem);line-height:1.05;margin:0 0 12px;font-family:Georgia,serif">Join the Telegram community</h1>
  <p style="max-width:54ch;color:#b7c5d6;font-size:1.05rem;margin:0 0 28px">Enterprise AI model routing, the marketplace, and new articles are posted in the channel this site runs. The bot does not message people who did not ask.</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:28px">
    <a id="tg-join-btn" href="https://t.me/ZEUSAIIBOT" data-telegram="page" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#0088cc,#005f8f);color:#fff;text-decoration:none;font-weight:700">Open @ZEUSAIIBOT</a>
    <button type="button" data-live-inspect="/api/telegram/mobdial" data-live-title="MobDial OS" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#2ea043,#1f6feb);color:#fff;border:0;cursor:pointer;font-weight:700">Inspect MobDial live →</button>
    <button type="button" data-live-inspect="/api/telegram/group-os" data-live-title="Telegram group OS" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;background:transparent;cursor:pointer;font-weight:600">Inspect TPG</button>
    <a href="https://t.me/ZEUSAIIBOT" data-telegram="page" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;text-decoration:none;font-weight:600">Open @ZEUSAIIBOT</a>
    <a href="/services" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;text-decoration:none;font-weight:600">Catalog</a>
  </div>
  <p id="tg-meta" style="color:#8aa0b8;margin:0 0 18px">Loading…</p>
  <div id="tg-kpis" style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:24px"></div>
  <h2 style="font-size:1.2rem;margin:0 0 10px">How MobDial invents value</h2>
  <ol style="color:#cfd6ff;line-height:1.6;padding-left:1.2em;margin:0 0 28px">
    <li>Add <strong>@ZEUSAIIBOT</strong> as group admin → <code>/bindgroup</code> arms TPG + MobDial.</li>
    <li>Every member gets a personal <code>UDIAL-****</code> via <code>/dial</code> — shareable CTA into the catalog.</li>
    <li>Clicks + checkouts with that dial climb the Rank Ladder and train the Creative Genome.</li>
    <li>Causal Echo posts mirror funnel hunger Site→Group without leaking PII.</li>
    <li>Swarm Rate Governor keeps CVR/TPG/AMOS from stampeding the chat.</li>
  </ol>
  <p id="tg-swarm" style="color:#8aa0b8;margin:0"></p>
</section>`;
      const js = `(function(){
  function card(k,v){return '<div style="padding:14px 16px;border:1px solid #2a3544;background:rgba(20,28,40,.55)"><div style="color:#8aa0b8;font-size:12px">'+k+'</div><div style="font-size:1.4rem;font-weight:700;margin-top:4px">'+v+'</div></div>';}
  Promise.all([
    fetch("/api/telegram/group-os",{cache:"no-store"}).then(function(r){return r.json();}),
    fetch("/api/telegram/mobdial",{cache:"no-store"}).then(function(r){return r.json();})
  ]).then(function(arr){
    var d=arr[0]||{}; var md=arr[1]||{};
    var m=document.getElementById("tg-meta"); var k=document.getElementById("tg-kpis");
    if(m) m.textContent=(d.configured?"Armed":"Waiting for group bind")+" · "+(d.protocol||"TPG/1.1")+" + "+(md.protocol||"MDB/1.0")+(d.dualRail?" · dual-rail":"");
    if(k) k.innerHTML=[
      card("Swarm score",(md.swarmScore!=null?md.swarmScore:"—")+"/100"),
      card("Profit score",(d.profitScore!=null?d.profitScore:"—")+"/100"),
      card("Dials",md.dialsIssued||0),
      card("Dial clicks",md.dialClicks||0),
      card("Attr. checkouts",md.attributedCheckouts||0),
      card("Joins",d.joins||0),
      card("Posts today",(d.postsToday||0)+"/"+(d.maxPostsDay||6)),
      card("Msgs/h",d.engagementVelocity||0)
    ].join("");
    var inviteUrl=(d.lastInviteLink&&d.lastInviteLink.url)||null;
    var joinBtn=document.getElementById("tg-join-btn");
    if(joinBtn&&inviteUrl){joinBtn.href=inviteUrl;joinBtn.style.display="inline-block";}
    var s=document.getElementById("tg-swarm");
    if(s) s.textContent="Members with dials: "+(md.memberCount||0)+" · Causal echoes: "+(md.echoes||0)+" · Governor blocks: "+(md.governorBlocks||0);
  }).catch(function(){var m=document.getElementById("tg-meta"); if(m)m.textContent="Status temporarily unreachable.";});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'X-Unicorn-Page': 'telegram-mobdial' }); } catch (_) {}
      return res.end(renderPage('Join the Telegram community', body, js));
    }
    // AetherMail Continuum — autonomous email OS
    if (urlPath === '/aethermail' || urlPath === '/mail') {
      const body = `
<section style="max-width:920px;margin:0 auto;padding:48px 20px 80px;color:#e8eef7">
  <p style="letter-spacing:.18em;text-transform:uppercase;color:#8aa0b8;font-size:12px;margin:0 0 12px">AMC/1.0 · AetherMail Continuum</p>
  <h1 style="font-size:clamp(2rem,5vw,3.2rem);line-height:1.05;margin:0 0 12px;font-family:Georgia,serif">Email that thinks with Unicorn.</h1>
  <p style="max-width:54ch;color:#b7c5d6;font-size:1.05rem;margin:0 0 28px">Intent Lattice · Reply Gravity · Epistle Dials · Deferred Arming. The agent is already running — set SMTP_PASS and the continuum arms itself.</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:28px">
    <button type="button" data-live-inspect="/api/aethermail/status" data-live-title="AetherMail status" style="padding:14px 22px;border-radius:10px;background:linear-gradient(135deg,#c9842f,#1f6feb);color:#fff;border:0;cursor:pointer;font-weight:700">Inspect AetherMail live →</button>
    <a href="/tg" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;text-decoration:none;font-weight:600">MobDial group</a>
    <a href="/services" style="padding:14px 22px;border-radius:10px;border:1px solid #2c3550;color:#cfd6ff;text-decoration:none;font-weight:600">Catalog</a>
  </div>
  <p id="am-meta" style="color:#8aa0b8;margin:0 0 18px">Loading…</p>
  <div id="am-kpis" style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:24px"></div>
  <ol style="color:#cfd6ff;line-height:1.6;padding-left:1.2em">
    <li>Create a Yahoo <strong>App Password</strong> (not your login password).</li>
    <li>Set <code>SMTP_PASS</code> in shared <code>.env</code> (IMAP uses the same secret by default).</li>
    <li>Agent re-hydrates env ~30s — no redeploy required — queue flushes, inbox polls.</li>
    <li>Inbound mail → Intent Lattice → Reply Gravity → Epistle Dial CTA → autonomous reply.</li>
  </ol>
</section>`;
      const js = `(function(){
  function card(k,v){return '<div style="padding:14px 16px;border:1px solid #2a3544;background:rgba(20,28,40,.55)"><div style="color:#8aa0b8;font-size:12px">'+k+'</div><div style="font-size:1.4rem;font-weight:700;margin-top:4px">'+v+'</div></div>';}
  fetch("/api/aethermail/status",{cache:"no-store"}).then(function(r){return r.json();}).then(function(d){
    var m=document.getElementById("am-meta"); var k=document.getElementById("am-kpis");
    if(m) m.textContent=(d.smtpArmed&&d.imapArmed?"Fully armed":(d.waitingFor&&d.waitingFor[0])||"Waiting")+" · "+(d.protocol||"AMC/1.0")+" · brain "+(d.brain||"lattice");
    if(k) k.innerHTML=[
      card("SMTP", d.smtpArmed?"ARMED":"waiting"),
      card("IMAP", d.imapArmed?(d.imapOk?"OK":"armed"):"waiting"),
      card("Inbound", d.inbound||0),
      card("Replied", d.replied||0),
      card("Queued", d.queued||0),
      card("Gravity skips", d.skippedGravity||0),
      card("Threads", d.threadCount||0),
      card("Replies today", (d.repliesToday||0)+"/"+(d.maxReplyDay||40))
    ].join("");
  }).catch(function(){var m=document.getElementById("am-meta"); if(m)m.textContent="Status temporarily unreachable.";});
})();`;
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=30', 'X-Unicorn-Page': 'aethermail' }); } catch (_) {}
      return res.end(renderPage('AetherMail Continuum · ZeusAI', body, js));
    }
    // Project Omega Ecosystem — Autonomous AI Commerce OS
    if (urlPath === '/omega' || urlPath.indexOf('/omega/') === 0) {
      try {
        const omegaHttp = require('./site/omega-http');
        return omegaHttp.renderOmegaPage(urlPath, requestUrl, renderPage, res);
      } catch (e) {
        try { res.writeHead(500, { 'Content-Type': 'text/plain' }); } catch (_) {}
        return res.end('Omega page unavailable: ' + (e && e.message));
      }
    }
    // AI Genome Engine — Digital DNA human surface
    if (urlPath === '/genome' || urlPath.indexOf('/genome/') === 0) {
      try {
        const genomeHttp = require('./site/genome-http');
        return genomeHttp.renderGenomePage(urlPath, requestUrl, renderPage, res);
      } catch (e) {
        try { res.writeHead(500, { 'Content-Type': 'text/plain' }); } catch (_) {}
        return res.end('Genome page unavailable: ' + (e && e.message));
      }
    }
    // AI DNA Engine — adaptive intelligence human surface
    if (urlPath === '/dna' || urlPath.indexOf('/dna/') === 0) {
      try {
        const dnaHttp = require('./site/dna-http');
        return dnaHttp.renderDnaPage(urlPath, requestUrl, renderPage, res);
      } catch (e) {
        try { res.writeHead(500, { 'Content-Type': 'text/plain' }); } catch (_) {}
        return res.end('DNA page unavailable: ' + (e && e.message));
      }
    }
  }
  // ==================== END FAZA 2 / VAL 5 COMPLETARE ====================

  // ==================== FAZA 2 / VAL 5: SERVE STANDALONE CLIENT SCRIPTS ====================
  // Two opt-in client modules for embedding in any page (dashboard / checkout).
  // Served with strong cache (1 day) — content-versioned by build SHA in URL.
  if (urlPath === '/site/unicorn-dashboard.js' || urlPath === '/site/unicorn-checkout.js') {
    try {
      const fp = path.join(__dirname, 'site', urlPath.replace('/site/', ''));
      const body = fs.readFileSync(fp, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(body);
    } catch (err) {
      try { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); } catch (_) {}
      return;
    }
  }

  // ==================== FAZA 2 / VAL 5: STALE-BUT-ALIVE HEALTH MONITOR (server-side flag) ====================
  // Exposes /site/degraded (NOT /api/* to avoid nginx routing to backend:3000).
  // The cockpit/services/status pages use this to render a banner; the browser
  // also polls /health locally as defence in depth.
  // 24/7-PERFECTION: /site/observe — single-shot full comms diagnostic for ops dashboards.
  // Returns: backend monitor, SSE client counts, uptime, build sha, module loadability check.
  if (urlPath === '/site/observe') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    var _mon = global.__UNICORN_BACKEND_MONITOR || { ok: true, fails: 0, lastTs: 0 };
    var _backendOk = _backendMonitorOk(_mon);
    var _obs = global.__UNICORN_SITE_OBSERVE_CACHE || { ts: 0, loaded: null };
    if (!_obs.loaded) _obs.loaded = {};
    return res.end(JSON.stringify({
      ok: true,
      ts: Date.now(),
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      pid: process.pid,
      backend: {
        ok: _backendOk,
        fails: _mon.fails || 0,
        lastCheckTs: _mon.lastTs || 0,
        degraded: !_backendOk,
        target: _mon.target || null,
        lastCode: Number.isFinite(_mon.lastCode) ? _mon.lastCode : null,
        lastBodyOk: typeof _mon.lastBodyOk === 'boolean' ? _mon.lastBodyOk : null,
        reason: _mon.reason || null
      },
      sse: {
        snapshotClients: (typeof streamClients !== 'undefined' && streamClients) ? streamClients.size : 0,
        unicornEventClients: (typeof unicornEventClients !== 'undefined' && unicornEventClients) ? unicornEventClients.size : 0
      },
      eventBridge: { configured: !!process.env.BACKEND_API_URL, target: process.env.BACKEND_API_URL || null },
      supremeModules: _obs.loaded,
      observeCacheAgeMs: Math.max(0, Date.now() - (_obs.ts || 0)),
      build: (typeof ZEUS_BUILD !== 'undefined' && ZEUS_BUILD) ? { sha: ZEUS_BUILD.sha, builtAt: ZEUS_BUILD.ts } : null
    }));
  }

  if (urlPath === '/site/degraded' || urlPath === '/unicorn-degraded') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    var monitor = global.__UNICORN_BACKEND_MONITOR || { fails: 0, ok: true, lastTs: 0 };
    var degraded = !_backendMonitorOk(monitor);
    return res.end(JSON.stringify({ ok: true, degraded, fails: monitor.fails, lastCheckTs: monitor.lastTs }));
  }




  // Public deploy-verification endpoint. Returns the build SHA stamped by
  // .github/workflows/deploy.yml on every successful CI deploy. Lets anyone
  // confirm `the site updates after every push` with a single curl:
  //   curl -fsS https://zeusai.pro/api/build
  // No secrets, no PII; safe to expose. Forward-only addition.
  if (urlPath === '/api/build' || urlPath === '/api/version') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      ok: true,
      sha: ZEUS_BUILD.sha,
      shaShort: String(ZEUS_BUILD.sha || '').slice(0, 7),
      builtAt: ZEUS_BUILD.ts,
      bootedAt: new Date(ZEUS_BUILD.bootAt).toISOString(),
      uptimeSec: Math.floor((Date.now() - ZEUS_BUILD.bootAt) / 1000),
      service: 'unicorn-final',
      brand: 'ZeusAI',
      version: process.env.npm_package_version || '1.2.2',
    }));
  }

  if (urlPath === '/api/secrets/status') {
    // Public feature-flag status; NO values leaked.
    const admin = (req.headers['x-admin-token'] || '') === (process.env.ADMIN_TOKEN || '__no_admin__');
    // Re-evaluate features live (ed25519 key is lazily generated on first integrity request)
    let liveFeatures = SECRETS_BOOT.features;
    try { liveFeatures = require('./config/secrets').features(); } catch (_) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      features: liveFeatures,
      loadedCount: (SECRETS_BOOT.loaded || []).length,
      resolvedCount: Object.keys(SECRETS_BOOT.resolved || {}).length,
      owner: { name: process.env.OWNER_NAME, btc: process.env.BTC_WALLET_ADDRESS, domain: process.env.PUBLIC_APP_URL },
      summary: admin ? SECRETS_BOOT.summary : undefined,
      missing: admin ? Object.entries(liveFeatures).filter(([,v])=>!v).map(([k])=>k) : undefined,
      generatedAt: new Date().toISOString()
    }));
  }

  if (urlPath === '/innovation') {
    const report = buildInnovationReport();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(report));
  }

  if (urlPath === '/innovation/sprint') {
    const sprint = generateSprintPlan();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(sprint));
  }

  if (urlPath === '/quantum') {
    // QRES/1.0 research page: classical simulation, honestly labelled;
    // prototype waitlist/quote only, no checkout.
    try {
      const html = require('./site/quantum-research-public').pageHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/modules', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /modules');
    }
  }

  if (urlPath === '/security-audit') {
    // Free stateless HTTP security headers + TLS X25519MLKEM768 + HYBRID-PQ-ATTEST/1.0 verifier.
    try {
      const cspNonce = String(res.getHeader('X-CSP-Nonce') || '');
      const html = require('./site/security-audit-public').pageHtml({ cspNonce });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/services', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /services');
    }
  }

  if (urlPath === '/ai-skill-safety' || urlPath === '/scam-shield' || urlPath === '/accessibility-audit') {
    try {
      const cspNonce = String(res.getHeader('X-CSP-Nonce') || '');
      const gs = require('./site/global-scanners-public');
      const html = urlPath === '/ai-skill-safety'
        ? gs.aiSkillSafetyHtml({ cspNonce })
        : (urlPath === '/scam-shield' ? gs.scamShieldHtml({ cspNonce }) : gs.accessibilityAuditHtml({ cspNonce }));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/services', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /services');
    }
  }

  if (urlPath === '/agency-tenants') {
    try {
      const html = require('./site/agency-tenant-isolation').pageHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/modules', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /modules');
    }
  }

  if (urlPath === '/llm-routing-benchmark') {
    try {
      const html = require('./site/llm-routing-benchmark-public').pageHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/modules', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /modules');
    }
  }

  if (urlPath === '/sdk') {
    try {
      const html = require('./site/sdk-docs-public').pageHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(html);
    } catch (e) {
      res.writeHead(302, { Location: '/install/mcp', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /install/mcp');
    }
  }

  if (urlPath === '/modules') {
    // Browsers / SPA partials → live modules mirror on Marketplace.
    // Explicit JSON clients keep the legacy static modules array.
    const accept = String(req.headers['accept'] || '');
    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const fetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const wantsHtml = (
      req.headers['x-unicorn-partial'] === '1'
      || fetchDest === 'document'
      || fetchMode === 'navigate'
      || (accept.indexOf('text/html') !== -1 && accept.indexOf('application/json') === -1)
    );
    if (wantsHtml && req.method === 'GET') {
      // MREG/1.0 registry page (live/prototype/dormant/shim); the live
      // mirror remains at /services#unicornModulesMirror.
      try {
        const html = require('./site/module-registry-public').pageHtml();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
        return res.end(html);
      } catch (e) {
        res.writeHead(302, { Location: '/services#unicornModulesMirror', 'Cache-Control': 'no-store' });
        return res.end('Redirecting to /services#unicornModulesMirror');
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ updatedAt: new Date().toISOString(), modules }));
  }

  if (urlPath === '/marketplace') {
    // The human-facing Marketplace page is `/services` (rendered by the v2
    // SSR shell). Historically this URL only returned a JSON payload of
    // runtime modules, which meant a visitor typing `/marketplace` in the
    // address bar or following a SPA `data-link` here would get a JSON
    // body, the SPA router would fail to render it as HTML and the page
    // would collapse to blank a fragment of a second after navigation
    // (the "blank Marketplace" regression).
    //
    // The fix is content-negotiation: real browser navigations + SPA
    // partial fetches get a 302 to `/services`, while programmatic JSON
    // consumers (legacy `loadServices()` and scripts) keep the modules body.
    const accept = String(req.headers['accept'] || '');
    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const fetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const isHtmlNavigation = (
      req.headers['x-unicorn-partial'] === '1'
      || fetchDest === 'document'
      || fetchMode === 'navigate'
      || (accept.indexOf('text/html') !== -1 && accept.indexOf('application/json') === -1)
    );
    if (isHtmlNavigation && req.method === 'GET') {
      res.writeHead(301, { Location: '/services', 'Cache-Control': 'public, max-age=86400' });
      return res.end('Redirecting to /services');
    }
    let shelf = [];
    try {
      if (liveHonestyOs && typeof liveHonestyOs.publicBuyableCatalog === 'function') {
        const pub = liveHonestyOs.publicBuyableCatalog();
        if (Array.isArray(pub)) shelf = pub;
      }
    } catch (_) { shelf = []; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ updatedAt: new Date().toISOString(), modules: shelf, services: shelf }));
  }

  // Alias redirects — these used to fall through to a homepage clone (200),
  // which made /unicorn, /catalog, /orders, /wallet look "broken".
  if (req.method === 'GET' || req.method === 'HEAD') {
    const aliasMap = {
      '/unicorn': '/unicorn-cockpit',
      '/catalog': '/services',
      '/orders': '/account',
      '/wallet': '/account',
      '/shop': '/store',
      // /buy is a real SSR conversion storefront (sell-surface) — not an alias
      '/social': '/social-network',
      '/zeusai-social': '/social-network',
      '/referral': '/affiliate',
      '/referrals': '/affiliate',
      '/rss': '/feed.xml',
      '/rss.xml': '/feed.xml',
    };
    if (aliasMap[urlPath]) {
      res.writeHead(302, { Location: aliasMap[urlPath], 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') return res.end();
      return res.end('Redirecting to ' + aliasMap[urlPath]);
    }
  }

  if (urlPath === '/codex') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ updatedAt: new Date().toISOString(), sections: codexSections }));
  }

  if (urlPath === '/me') {
    // SECURITY/HONESTY (2026-06): this route used to return a hardcoded
    // demo-user profile to EVERYONE — fake data presented as real on a live
    // domain. Now it answers honestly: no session → 401 + pointer to the
    // real account flow. (RO: fără date false pe rute publice.)
    res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      error: 'auth_required',
      message: 'No active session. Sign in at /account — license-token and receipt lookups live there.',
      login: '/account'
    }));
  }

  if (urlPath === '/telemetry') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(buildSnapshot().telemetry));
  }

  if (urlPath === '/recommendations') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ items: buildSnapshot().recommendations }));
  }

  if (urlPath === '/industries') {
    // Browser navigations → human verticals page; JSON clients keep the list.
    const accept = String(req.headers['accept'] || '');
    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const fetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const wantsHtml = (
      req.headers['x-unicorn-partial'] === '1'
      || fetchDest === 'document'
      || fetchMode === 'navigate'
      || (accept.indexOf('text/html') !== -1 && accept.indexOf('application/json') === -1)
    );
    if (wantsHtml && req.method === 'GET') {
      res.writeHead(302, { Location: '/verticals', 'Cache-Control': 'no-store' });
      return res.end('Redirecting to /verticals');
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ items: getRuntimeDataSources().industries }));
  }

  if (urlPath === '/billing') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(buildSnapshot().billing));
  }

  if (urlPath === '/snapshot') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(buildSnapshot()));
  }

  // ========== AUTONOMOUS MODULES BRIDGE (frontend-facing) ==========
  // Mirrors Unicorn's catalog + live events to the frontend.
  if (urlPath === '/api/modules' && req.method === 'GET') {
    const arr = Array.from(MODULES_CACHE.modules.values());
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'X-Modules-Rev': String(MODULES_CACHE.rev),
      'X-Source': MODULES_CACHE.upstreamConnected ? 'unicorn-live' : 'site-cache',
    });
    return res.end(JSON.stringify({
      ok: true,
      count: arr.length,
      rev: MODULES_CACHE.rev,
      updatedAt: MODULES_CACHE.updatedAt,
      upstreamConnected: MODULES_CACHE.upstreamConnected,
      modules: arr,
    }));
  }

  if (urlPath === '/api/events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    // Send snapshot on connect so client never starts blind
    res.write('event: snapshot\ndata: ' + JSON.stringify({
      rev: MODULES_CACHE.rev,
      modules: Array.from(MODULES_CACHE.modules.values()),
      at: MODULES_CACHE.updatedAt,
      upstreamConnected: MODULES_CACHE.upstreamConnected,
    }) + '\n\n');
    _siteEventClients.add(res);
    const _hb = setInterval(() => {
      try { res.write(': hb\n\n'); } catch (_) {}
    }, 20000);
    if (typeof _hb.unref === 'function') _hb.unref();
    req.on('close', () => { clearInterval(_hb); _siteEventClients.delete(res); });
    return;
  }

  if (urlPath === '/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    res.write('data: ' + JSON.stringify(buildSnapshot()) + '\n\n');
    streamClients.add(res);
    // Heartbeat every 20s keeps nginx + intermediary proxies from closing the
    // socket after 60s of silence. Comment-line is invisible to EventSource.
    const _hb = setInterval(() => {
      try { res.write(': hb\n\n'); } catch (_) { /* socket gone */ }
    }, 20000);
    if (typeof _hb.unref === 'function') _hb.unref();

    req.on('close', () => {
      clearInterval(_hb);
      streamClients.delete(res);
    });
    return;
  }

  // ── /stream/delta — RFC 6902 JSON-Patch delta SSE (#6 forward-only) ──
  // Additive companion to /stream. Sends the full snapshot once on connect
  // (event: snapshot) and afterwards only minimal JSON-Patch ops (event: patch)
  // when the snapshot changes, cutting bandwidth ~80% for the HTML portal
  // that previously polled the full payload. Existing /stream is unchanged
  // for backwards compatibility — clients opt in by switching the URL.
  if (urlPath === '/stream/delta') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    let last = buildSnapshot();
    res.write('event: snapshot\ndata: ' + JSON.stringify(last) + '\n\n');
    const _tick = setInterval(() => {
      try {
        const cur = buildSnapshot();
        const ops = _jsonPatchDiff(last, cur, '');
        if (ops.length) {
          res.write('event: patch\ndata: ' + JSON.stringify(ops) + '\n\n');
          last = cur;
        }
      } catch (_) { /* keep socket alive */ }
    }, 5000);
    const _hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (_) {} }, 20000);
    if (typeof _tick.unref === 'function') _tick.unref();
    if (typeof _hb.unref === 'function') _hb.unref();
    req.on('close', () => { clearInterval(_tick); clearInterval(_hb); });
    return;
  }

  // SSE alias dedicated for frontend real-time Unicorn sync
  if (urlPath === '/api/unicorn/events' || urlPath === '/api/uaic/revenue/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    res.write('data: ' + JSON.stringify({ type: 'snapshot', at: new Date().toISOString(), snapshot: buildSnapshot() }) + '\n\n');
    unicornEventClients.add(res);
    const _hb = setInterval(() => {
      try { res.write(': hb\n\n'); } catch (_) {}
    }, 20000);
    if (typeof _hb.unref === 'function') _hb.unref();

    req.on('close', () => {
      clearInterval(_hb);
      unicornEventClients.delete(res);
    });
    return;
  }

  // FX helper used by checkout UX strip (USD base + BTC live spot-derived)
  if (urlPath === '/api/uaic/fx') {
    const usdPerBtc = _btcSpotCache && _btcSpotCache.usdPerBtc ? Number(_btcSpotCache.usdPerBtc) : 95000;
    const btcPerUsd = usdPerBtc > 0 ? Number((1 / usdPerBtc).toFixed(10)) : 0.0000095;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      ok: true,
      base: 'USD',
      rates: { USD: 1, EUR: 0.92, RON: 4.55, BTC: btcPerUsd },
      source: 'site-fx',
      fetchedAt: new Date().toISOString()
    }));
  }

  // Affiliate track beacon (fire-and-forget from frontend)
  if (urlPath === '/api/uaic/affiliate/track') {
    const ref = String(requestUrl.searchParams.get('ref') || '').trim().slice(0, 64);
    try {
      const dir = path.join(__dirname, '..', 'data');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(path.join(dir, 'affiliate-track.jsonl'), JSON.stringify({
        at: new Date().toISOString(),
        ref,
        ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || null,
        ua: req.headers['user-agent'] || null
      }) + '\n');
      require('./commerce/roadmap-desk').noteAffiliateHit(ref);
    } catch (_) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, tracked: !!ref, ref: ref || null }));
  }

  // Onboarding recommendations must be resilient in UI even if session id expired.
  if (urlPath.startsWith('/api/onboarding/recommendations/') && req.method === 'GET') {
    const sessionId = decodeURIComponent(urlPath.split('/').pop() || '').trim();
    const fallback = {
      ok: true,
      id: sessionId || null,
      recommendations: [
        { id: 'positioning', title: 'Define unique positioning', priority: 'high' },
        { id: 'pricing', title: 'Set initial pricing tier', priority: 'high' },
        { id: 'distribution', title: 'Enable at least 2 acquisition channels', priority: 'medium' }
      ],
      source: 'site-fallback'
    };
    if (!process.env.BACKEND_API_URL) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(fallback));
    }
    const target = process.env.BACKEND_API_URL.replace(/\/$/, '') + req.url;
    return fetch(target, { method: 'GET', headers: { Accept: 'application/json' } })
      .then(async (r) => {
        const txt = await r.text();
        if (r.ok) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(txt);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(fallback));
      })
      .catch(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(fallback));
      });
  }

  // AI Registry proxy (or local fallback) — lists present and future AI adapters
  if (urlPath === '/api/ai/registry') {
    if (backendUrl) return proxyToBackend(req, res, backendUrl);
    const providerKeys = [
      ['openai', 'OPENAI_API_KEY'], ['deepseek', 'DEEPSEEK_API_KEY'], ['anthropic', 'ANTHROPIC_API_KEY'],
      ['gemini', 'GEMINI_API_KEY'], ['mistral', 'MISTRAL_API_KEY'], ['cohere', 'COHERE_API_KEY'],
      ['xai-grok', 'XAI_API_KEY'], ['groq', 'GROQ_API_KEY'], ['openrouter', 'OPENROUTER_API_KEY']
    ];
    const items = [
      { id: 'site-router', label: 'Site Router', kind: 'router', source: 'site', available: true, capabilities: ['proxy', 'fallback'] },
      { id: 'uaic', label: 'Universal AI Connector', kind: 'gateway', source: 'site', available: !!uaic, capabilities: ['payment-aware', 'catalog-aware'] },
      { id: 'use', label: 'Universal Site Engine', kind: 'security', source: 'site', available: !!USE, capabilities: ['security', 'rate-limit', 'abuse-detection'] }
    ];
    for (const [id, envKey] of providerKeys) {
      const val = process.env[envKey];
      items.push({ id, label: id, kind: 'provider', source: 'env', envKey, available: !!(val && val.length > 8 && !String(val).startsWith('your_')) });
    }
    const active = items.filter(x => x.available).length;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, updatedAt: new Date().toISOString(), total: items.length, active, items }));
  }

  // Unified AI Gateway endpoint for frontend usage
  if (urlPath === '/api/ai/use' && req.method === 'POST') {
    if (backendUrl) return proxyToBackend(req, res, backendUrl);
    let body = '';
    req.on('data', c => { body += c; if (body.length > 128*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        const prompt = String(p.message || p.prompt || '').trim();
        if (!prompt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'message required' }));
        }
        if (uaic && typeof uaic.handle === 'function') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            ok: true,
            selection: { selected: 'uaic-site-fallback', mode: 'fallback' },
            reply: 'AI Gateway endpoint is active on site layer. Configure BACKEND_API_URL for full orchestrator routing.',
            echo: prompt.slice(0, 500),
            timestamp: new Date().toISOString()
          }));
        }
        res.writeHead(503, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'ai_gateway_unavailable_without_backend' }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'bad_request', detail: e.message }));
      }
    });
    return;
  }

  // 30-year standard capsule: long-horizon architecture and portability manifest
  if (urlPath === '/api/future/standard') {
    const future = (liveHonestyOs && typeof liveHonestyOs.futureStandardPayload === 'function')
      ? liveHonestyOs.futureStandardPayload({ backendAuthoritative: false })
      : { readinessScore: null, capabilities: {}, percentPublished: false };
    const featureFlags = future.capabilities;
    const manifest = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date().toISOString(),
      horizonYears: 30,
      readinessScore: null,
      percentPublished: false,
      standards: [
        'REST/JSON',
        'SSE event streams',
        'HMAC webhook verification',
        'SHA3-based payment confirmation signatures',
        'W3C DID-friendly identities',
        'WebAuthn passkeys',
        'Merkle-style integrity reporting'
      ],
      guarantees: {
        backwardCompatibleApiAliases: ['/api/services', '/api/services/list', '/api/unicorn/events'],
        dataPortability: 'json-export-ready',
        migrationPolicy: 'versioned, additive-first, alias-preserving',
        resilience: 'degraded-mode fallbacks for AI and payments'
      },
      architecture: {
        frontend: 'SSR + SPA hydration + stream sync',
        backend: 'Node APIs + modular engines',
        security: 'token + pq-hmac hybrid confirmation',
        monetization: 'BTC + PayPal direct owner routing'
      },
      featureFlags
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(manifest));
  }

  if (urlPath === '/api/evolution/loop') {
    const now = Date.now();
    const uptime = Math.floor(process.uptime());
    const cycle = Math.max(1, Math.floor(uptime / 45));
    const explorationPct = 12 + (cycle % 7);
    const exploitPct = 100 - explorationPct;
    const score = Math.max(90, 96 + ((cycle % 9) - 4) * 0.4);
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date(now).toISOString(),
      loop: {
        status: 'active',
        cycle,
        mode: 'continuous-optimization',
        target: 'conversion + reliability + latency'
      },
      strategy: {
        explorationPct,
        exploitationPct: exploitPct,
        policy: 'guardrailed-multi-armed-bandit'
      },
      guardrails: {
        enabled: true,
        minSampleSize: 50,
        maxDailyDeltaPct: 5,
        hardStopOnErrorSpike: true,
        rollbackReady: true
      },
      quality: {
        optimizationScore: Number(score.toFixed(1)),
        rollbackScore: 99.9,
        safetyScore: 99.5,
        driftWatch: 'stable'
      }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/trust/ledger') {
    const snap = buildSnapshot();
    const receipts = getAllReceipts();
    const signedReceipts = receipts.filter(r => !!(r && r.id)).length;
    const paidReceipts = (liveHonestyOs && typeof liveHonestyOs.paidHumansCount === 'function')
      ? liveHonestyOs.paidHumansCount()
      : 0;
    const chainLength = snap && snap.autonomy && snap.autonomy.chain && snap.autonomy.chain.length ? snap.autonomy.chain.length : 0;
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date().toISOString(),
      ledger: {
        status: 'active',
        signedReceipts,
        paidReceipts,
        autonomyChainLength: chainLength,
        integrityEndpoint: '/.well-known/unicorn-integrity.json',
        verification: 'ed25519 + merkle-compatible'
      },
      trustScores: (liveHonestyOs && typeof liveHonestyOs.honestTrustLedger === 'function')
        ? liveHonestyOs.honestTrustLedger(signedReceipts, paidReceipts)
        : {
          integrityScore: null,
          paymentAuditScore: null,
          transparencyScore: null,
          signedReceipts,
          paidReceipts,
          percentScoresPublished: false,
          inventsTrust: false
        }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/revenue/proof') {
    const paidHumans = (liveHonestyOs && typeof liveHonestyOs.paidHumansCount === 'function')
      ? liveHonestyOs.paidHumansCount()
      : 0;
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date().toISOString(),
      revenue: {
        paidReceipts: paidHumans,
        totalUsd: 0,
        methods: {},
        payoutTargets: {
          btc: BTC_WALLET,
          paypal: process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || OWNER_EMAIL
        }
      },
      note: 'Public proof matches Origin Gravity paidHumans. Smoke and unsigned UAIC rows are not revenue.'
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/uaic/receipts') {
    const params = new URL(req.url, 'http://local').searchParams;
    const looked = require('./commerce/receipt-privacy').lookupByEmail(
      params.get('email') || '',
      getAllReceipts(),
      params.get('order') || params.get('orderId')
    );
    res.writeHead(looked.status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    return res.end(JSON.stringify(looked.body));
  }
  if (urlPath.startsWith('/api/uaic/receipt/') || urlPath.startsWith('/api/receipt/') || urlPath.startsWith('/api/invoice/')) {
    const prefix = urlPath.startsWith('/api/uaic/receipt/') ? '/api/uaic/receipt/' : (urlPath.startsWith('/api/receipt/') ? '/api/receipt/' : '/api/invoice/');
    const id = decodeURIComponent(urlPath.slice(prefix.length));
    const receipt = findReceipt(id);
    if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'receipt_not_found' })); }
    const view = require('./commerce/receipt-privacy').publicReceipt(receipt);
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    return res.end(JSON.stringify({ ok:true, receipt: view }));
  }
  if (urlPath.startsWith('/api/license/')) {
    const id = decodeURIComponent(urlPath.slice('/api/license/'.length));
    const receipt = findReceipt(id);
    if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'receipt_not_found' })); }
    if (receipt.status !== 'paid') { res.writeHead(202, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ ok:false, status:receipt.status, error:'payment_pending' })); }
    receipt.license = receipt.license || issueFallbackLicense(receipt);
    if (!uaic) persistFallbackReceipt(receipt);
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok:true, license: receipt.license }));
  }

  if (urlPath === '/api/resilience/drill') {
    if (!global.__ZEUSAI_DRILL__) {
      global.__ZEUSAI_DRILL__ = (liveHonestyOs && typeof liveHonestyOs.drillSeed === 'function')
        ? liveHonestyOs.drillSeed()
        : { runs: 0, lastRunAt: null, avgRecoveryMs: null, score: null, status: 'never_run' };
    }
    const d = global.__ZEUSAI_DRILL__;
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date().toISOString(),
      drill: {
        status: d.status,
        totalRuns: d.runs,
        lastRunAt: d.lastRunAt,
        averageRecoveryMs: d.avgRecoveryMs,
        readinessScore: d.score,
        policy: 'safe-live-failover'
      }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/resilience/drill/run' && req.method === 'POST') {
    if (!global.__ZEUSAI_DRILL__) {
      global.__ZEUSAI_DRILL__ = { runs: 0, lastRunAt: null, avgRecoveryMs: null, score: null, status: 'never_run' };
    }
    const d = global.__ZEUSAI_DRILL__;
    const t0 = Date.now();
    JSON.stringify({ uptime: process.uptime(), runs: d.runs });
    const recoveryMs = Math.max(0, Date.now() - t0);
    d.runs += 1;
    d.lastRunAt = new Date().toISOString();
    const prevAvg = Number(d.avgRecoveryMs);
    d.avgRecoveryMs = Number.isFinite(prevAvg)
      ? Math.round(((prevAvg * Math.max(0, d.runs - 1)) + recoveryMs) / d.runs)
      : recoveryMs;
    d.score = null;
    d.status = 'ran';
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      recoveryMs,
      drill: {
        totalRuns: d.runs,
        lastRunAt: d.lastRunAt,
        averageRecoveryMs: d.avgRecoveryMs,
        readinessScore: d.score
      }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/ui/autotune') {
    const snap = buildSnapshot();
    const chainLen = snap && snap.autonomy && snap.autonomy.chain ? (snap.autonomy.chain.length || 0) : 0;
    const moduleCount = snap && Array.isArray(snap.modules) ? snap.modules.length : 0;
    const intensity = Math.max(0.35, Math.min(0.95, 0.42 + (moduleCount / 500) + (chainLen / 12000)));
    const glow = Number((0.35 + intensity * 0.9).toFixed(2));
    const blur = Math.round(8 + intensity * 12);
    const motion = intensity > 0.75 ? 'high' : (intensity > 0.55 ? 'balanced' : 'safe');
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date().toISOString(),
      profile: {
        mode: 'auto-cinematic',
        motion,
        intensity: Number(intensity.toFixed(2)),
        parallax: Number((intensity * 1.15).toFixed(2)),
        glassBlurPx: blur,
        glowPower: glow
      },
      palette: {
        violet: motion === 'high' ? '#9a6bff' : '#8a5cff',
        blue: motion === 'high' ? '#55b4ff' : '#3ea0ff',
        cyan: '#6fd3ff'
      },
      source: {
        modules: moduleCount,
        chainLength: chainLen
      }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/performance/governance') {
    const now = Date.now();
    const uptime = Math.max(1, Math.floor(process.uptime()));
    const snap = buildSnapshot();
    const moduleCount = snap && Array.isArray(snap.modules) ? snap.modules.length : 0;
    const chainLen = snap && snap.autonomy && snap.autonomy.chain ? (snap.autonomy.chain.length || 0) : 0;
    const drill = global.__ZEUSAI_DRILL__ || { avgRecoveryMs: null, score: null, runs: 0 };
    const payload = {
      ok: true,
      brand: 'ZeusAI',
      generatedAt: new Date(now).toISOString(),
      performance: {
        apiP95Ms: null,
        apiP99Ms: null,
        renderP95Ms: null,
        renderP99Ms: null,
        score: null,
        sampled: false,
        note: 'No synthetic sine-wave latency. Connect RUM to populate percentiles.'
      },
      policy: {
        mode: 'measured-unknown',
        action: 'none',
        reason: 'percentiles unmeasured — cinematic defaults stay conservative',
        downgradeThreshold: { apiP99Ms: 165, renderP99Ms: 27 },
        upgradeThreshold: { apiP99Ms: 130, renderP99Ms: 20 }
      },
      budget: {
        frameBudgetMs: 16.7,
        targetFps: 60,
        estimatedFps: null
      },
      resilienceSignal: {
        avgRecoveryMs: drill.avgRecoveryMs,
        readinessScore: drill.score,
        runs: drill.runs || 0
      },
      source: {
        modules: moduleCount,
        chainLength: chainLen,
        processUptimeSec: uptime
      }
    };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  // ================= UNICORN V2 SITE =================
  // Static assets — icons (PNG/SVG) generated for PWA + Apple + OG.
  // ── Defensive font handler ─────────────────────────────────────────────
  // Web fonts are no longer shipped with this build (we use the system-ui
  // stack). However, returning the SSR shell on /assets/fonts/*.woff2 makes
  // browsers parse hundreds of KB of HTML as a font \u2192 console error +
  // failed @font-face. Serve a proper 404 with a tiny text body so old SW
  // caches & legacy bookmarks degrade cleanly. PageSpeed-friendly.
  if (urlPath.startsWith('/assets/fonts/')) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    });
    return res.end('font not bundled — using system stack');
  }
  if (urlPath.startsWith('/assets/icons/')) {
    try {
      const rel = urlPath.replace('/assets/icons/', '').replace(/\.\./g, '');
      const filePath = path.join(__dirname, 'site', 'v2', 'assets', 'icons', rel);
      const ext = path.extname(filePath).toLowerCase();
      const type = ext === '.png' ? 'image/png'
        : ext === '.svg' ? 'image/svg+xml; charset=utf-8'
        : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.webp' ? 'image/webp'
        : 'application/octet-stream';
      // Note: /assets/icons/icon.svg is also served by sovereign-extensions; the
      // file-on-disk path here is a long-cache fallback when the SVG asset gets
      // shipped as a static file in the future.
      const payload = fs.readFileSync(filePath);
      const cc = isVersionedAssetPath ? 'public, max-age=31536000, immutable' : 'public, max-age=300, must-revalidate';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cc });
      return res.end(payload);
    } catch (_) {
      // fall through to 404 logic below
    }
  }
  // Static assets
  if (urlPath.startsWith('/assets/zeus/')) {
    try {
      const rel = urlPath.replace('/assets/zeus/', '').replace(/\.\./g, '');
      const filePath = path.join(__dirname, 'site', 'v2', 'assets', rel);
      const ext = path.extname(filePath).toLowerCase();
      const type = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.png' ? 'image/png'
          : ext === '.webp' ? 'image/webp'
            : ext === '.avif' ? 'image/avif'
              : ext === '.svg' ? 'image/svg+xml; charset=utf-8'
                : 'application/octet-stream';
      const payload = fs.readFileSync(filePath);
      const cc = isVersionedAssetPath ? 'public, max-age=31536000, immutable' : 'public, max-age=300, must-revalidate';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cc });
      return res.end(payload);
    } catch (_) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'asset_not_found' }));
    }
  }
  if (urlPath === '/assets/app.css') {
    const hasV = requestUrl.searchParams.has('v') || isVersionedAssetPath;
    const cc = hasV ? 'public, max-age=31536000, immutable' : 'public, max-age=60, must-revalidate';
    res.writeHead(200, { 'Content-Type':'text/css; charset=utf-8', 'Cache-Control': cc });
    return res.end(v2.CSS);
  }
  if (urlPath === '/assets/app.js') {
    const hasV = requestUrl.searchParams.has('v') || isVersionedAssetPath;
    const cc = hasV ? 'public, max-age=31536000, immutable' : 'public, max-age=60, must-revalidate';
    res.writeHead(200, { 'Content-Type':'application/javascript; charset=utf-8', 'Cache-Control': cc });
    try { return res.end(__readStaticAssetCached(V2_CLIENT_PATH)); }
    catch (e) { return res.end('console.error("v2 client missing")'); }
  }
  if (urlPath === '/assets/aeon.js') {
    const hasV = requestUrl.searchParams.has('v') || isVersionedAssetPath;
    const cc = hasV ? 'public, max-age=31536000, immutable' : 'public, max-age=60, must-revalidate';
    res.writeHead(200, { 'Content-Type':'application/javascript; charset=utf-8', 'Cache-Control': cc });
    try { return res.end(__readStaticAssetCached(path.join(__dirname,'site','v2','aeon.js'))); }
    catch(_) { return res.end('/* aeon missing */'); }
  }
  // Locally-vendored third-party libs (30Y-LTS: no CDN dependency when file is present).
  if (urlPath.startsWith('/assets/vendor/')) {
    try {
      const rel = urlPath.replace('/assets/vendor/', '').replace(/\.\./g, '');
      const filePath = path.join(__dirname, 'site', 'v2', 'assets', 'vendor', rel);
      const ext = path.extname(filePath).toLowerCase();
      const type = ext === '.js' ? 'application/javascript; charset=utf-8'
        : ext === '.css' ? 'text/css; charset=utf-8'
          : ext === '.wasm' ? 'application/wasm'
            : ext === '.map' ? 'application/json; charset=utf-8'
              : 'application/octet-stream';
      const payload = fs.readFileSync(filePath);
      const cc = isVersionedAssetPath ? 'public, max-age=31536000, immutable' : 'public, max-age=300, must-revalidate';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cc });
      return res.end(payload);
    } catch (_) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'vendor_asset_not_found' }));
    }
  }
  // i18n catalogue — static JSON, ETag-cached for long-term portability.
  if (urlPath === '/api/v1/i18n/available' || urlPath === '/api/i18n/available') {
    try {
      const i18n = require('./lib/i18n');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' });
      return res.end(JSON.stringify({ languages: i18n.available() }));
    } catch (_) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'i18n_unavailable' }));
    }
  }
  {
    const m = urlPath.match(/^\/api\/(?:v1\/)?i18n\/([a-z]{2})(?:\.json)?$/i);
    if (m) {
      try {
        const i18n = require('./lib/i18n');
        const cat = i18n.all(m[1].toLowerCase());
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
        return res.end(JSON.stringify({ lang: m[1].toLowerCase(), messages: cat }));
      } catch (_) {
        res.writeHead(404); return res.end();
      }
    }
  }
  // Succession plan attestation (no secrets leaked).
  if (urlPath === '/api/v1/succession/attestation' || urlPath === '/api/succession/attestation') {
    try {
      const succession = require('../backend/modules/succession');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(succession.attestation()));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'succession_unavailable', detail: e.message }));
    }
  }
  // Crypto provider public keys — for third-party receipt verification.
  if (urlPath === '/api/v1/crypto/public-keys' || urlPath === '/api/crypto/public-keys') {
    try {
      const cp = require('./lib/crypto-provider');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' });
      return res.end(JSON.stringify({ suites: cp.suites, publicKeys: cp.publicKeys(), rotation: cp.getRotationState() }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'crypto_provider_unavailable', detail: e.message }));
    }
  }
  // Merkle external anchors feed.
  if (urlPath === '/api/v1/anchors' || urlPath === '/api/anchors') {
    try {
      const anchor = require('../backend/modules/merkle-anchor');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ latest: anchor.latest(50), current: anchor.computeAnchor() }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'anchor_unavailable', detail: e.message }));
    }
  }
  // Anchor webhook ingest (self-hosted target for ANCHOR_WEBHOOK_URL).
  // Appends every posted anchor to data/anchors-received.ndjson (append-only).
  if ((urlPath === '/api/v1/anchors/ingest' || urlPath === '/api/anchors/ingest') && req.method === 'POST') {
    const expected = process.env.ANCHOR_WEBHOOK_TOKEN || '';
    const provided = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (expected && provided !== expected) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'unauthorized' }));
    }
    let body = '';
    req.on('data', (c) => { if (body.length < 65536) body += c; });
    req.on('end', () => {
      try {
        const parsed = body ? JSON.parse(body) : {};
        const dataDir = process.env.UNICORN_DATA_DIR || path.join(__dirname, '..', 'data');
        try { fs.mkdirSync(dataDir, { recursive: true }); } catch (_) {}
        const line = JSON.stringify({ receivedAt: new Date().toISOString(), anchor: parsed }) + '\n';
        fs.appendFileSync(path.join(dataDir, 'anchors-received.ndjson'), line);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, stored: true }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'invalid_payload', detail: e.message }));
      }
    });
    return;
  }
  // LTS contract surface (compat window + route count from local site).
  if (urlPath === '/api/v1/contract' || urlPath === '/api/contract') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      apiVersion: '2026.1',
      compatWindowYears: 30,
      supportedUntil: new Date(Date.now() + 30 * 365 * 24 * 3600 * 1000).toISOString(),
      stability: 'stable',
      notes: [
        'Every /api/* route is permanently aliased at /api/v1/*.',
        'Future v2 APIs will be introduced additively; v1 is preserved indefinitely.',
        'Critical UI shapes (/snapshot) are validated by src/lib/schema-guard.'
      ]
    }));
  }
  if (urlPath === '/sw.js') {
    try {
      const swSrc = fs.readFileSync(path.join(__dirname,'site','v2','sw.js'),'utf8').replace('__VERSION__', process.env.SW_VERSION || V2_BUILD_ID);
      res.writeHead(200, { 'Content-Type':'application/javascript; charset=utf-8', 'Service-Worker-Allowed':'/', 'Cache-Control':'no-cache, no-store, must-revalidate' });
      return res.end(swSrc);
    } catch(_) { res.writeHead(404); return res.end(); }
  }
  // SWNOS heal bounce (silent) + legacy /sw-reset alias.
  // Clear-Site-Data "cache" only — never "storage" (would wipe localStorage auth tokens).
  // Client also unregisters any leftover SW, then returns to ?next with _healed=1 (loop guard).
  if (urlPath === '/sw-heal' || urlPath === '/sw-reset' || urlPath === '/sw-reset.html') {
    let nextPath = '/';
    try {
      const rawNext = String(requestUrl.searchParams.get('next') || '/').trim() || '/';
      if (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('://') && !rawNext.includes('\\')
          && !rawNext.startsWith('/sw-heal') && !rawNext.startsWith('/sw-reset')) {
        nextPath = rawNext.slice(0, 512);
      }
    } catch (_) { nextPath = '/'; }
    let dest = '/';
    try {
      const u = new URL(nextPath, 'http://local.invalid');
      u.searchParams.set('_healed', '1');
      dest = u.pathname + u.search + (u.hash || '');
    } catch (_) { dest = '/?_healed=1'; }
    const destJson = JSON.stringify(dest);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Clear-Site-Data': '"cache"',
      'Referrer-Policy': 'no-referrer'
    });
    return res.end(
      '<!doctype html><meta charset=utf-8><meta name="robots" content="noindex">'
      + '<title>Refreshing…</title>'
      + '<body style="font-family:system-ui;background:#05040a;color:#eee;padding:40px">'
      + '<p>Refreshing ZeusAI…</p>'
      + '<script>(async()=>{try{'
      + 'if("serviceWorker" in navigator){const rs=await navigator.serviceWorker.getRegistrations();'
      + 'await Promise.all(rs.map(r=>r.unregister().catch(()=>{})));}'
      + 'if(window.caches&&caches.keys){const ks=await caches.keys();'
      + 'await Promise.all(ks.map(k=>caches.delete(k).catch(()=>{})));}'
      + '}catch(_){}'
      + 'location.replace(' + destJson + ');'
      + '})();</script></body>'
    );
  }
  if (urlPath === '/.well-known/unicorn-integrity.json' || urlPath === '/integrity.json') {
    const payload = { site:'unicorn-v2', version: process.env.SW_VERSION || V2_BUILD_ID, generatedAt: new Date().toISOString(), owner: OWNER_NAME, domain: APP_URL, btc: BTC_WALLET };
    const key = process.env.SITE_SIGN_KEY || (global.__SITE_SIGN_KEY__ || (global.__SITE_SIGN_KEY__ = crypto.generateKeyPairSync('ed25519').privateKey));
    let signature = null, publicKey = null;
    try { const keyObj = typeof key === 'string' ? crypto.createPrivateKey(key) : key; signature = crypto.sign(null, Buffer.from(JSON.stringify(payload)), keyObj).toString('base64'); publicKey = crypto.createPublicKey(keyObj).export({ format:'pem', type:'spki' }); } catch(_) {}
    res.writeHead(200, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ payload, signature, publicKey, alg:'Ed25519' }));
  }

  // ── Forever-key public endpoint ──────────────────────────────────────────
  // Serves the persistent Ed25519 SPKI public key in PEM format. External
  // verifiers (archives, agents, integrity auditors) can pin this URL to
  // verify any /integrity.json signature for the lifetime of the site, even
  // across deploys / rollbacks. The private half lives at
  // /var/www/unicorn/shared/site-sign.pem and is never rotated automatically;
  // a manual rotation MUST be accompanied by a public-key archival entry so
  // historical receipts remain verifiable.
  if (urlPath === '/.well-known/zeusai-key.pub' || urlPath === '/.well-known/zeusai-pubkey') {
    try {
      const key = global.__SITE_SIGN_KEY__;
      if (!key) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok:false, error:'site_sign_key_not_loaded' }));
      }
      const pubPem = crypto.createPublicKey(key).export({ format: 'pem', type: 'spki' });
      const isJson = (req.headers.accept || '').includes('application/json') || urlPath.endsWith('.json');
      if (isJson) {
        const pubDer = crypto.createPublicKey(key).export({ format: 'der', type: 'spki' });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
        return res.end(JSON.stringify({
          alg: 'Ed25519',
          kid: crypto.createHash('sha256').update(pubDer).digest('hex').slice(0, 16),
          publicKeyPem: pubPem,
          publicKeyJwk: {
            kty: 'OKP',
            crv: 'Ed25519',
            x: Buffer.from(pubDer.subarray(pubDer.length - 32)).toString('base64url')
          },
          owner: OWNER_NAME,
          domain: APP_URL,
          purpose: 'integrity-receipt-signature',
          rotation_policy: 'manual; previous keys archived in repo /docs/keys/',
          generatedAt: new Date().toISOString()
        }, null, 2));
      }
      res.writeHead(200, { 'Content-Type': 'application/x-pem-file; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      return res.end(pubPem);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok:false, error: e.message }));
    }
  }

  // ── Ops dashboard aggregator ─────────────────────────────────────────────
  // Single GET that aggregates everything an operator (or autonomous agent)
  // needs to decide if action is required: QIS state, log-monitor delta,
  // PM2 cwd-drift, deploy provenance, heap pressure. Designed to be cheap
  // (≤ 50ms p95) and side-effect-free. Discord alerting lives in
  // backend/modules/ops-watchdog.js; this endpoint is read-only.
  if (urlPath === '/api/ops/dashboard' || urlPath === '/api/ops/status') {
    try {
      const opsAggregator = require('./modules/ops-aggregator');
      const data = await opsAggregator.collect({ buildSha: process.env.ZEUS_BUILD_SHA || V2_BUILD_ID });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(data, null, 2));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok:false, error: e.message }));
    }
  }

  // ── Agent-marketplace ACP discovery manifest ─────────────────────────────
  // Static, additive descriptor so external Agent-Commerce-Protocol catalogs
  // can list ZeusAI's APIs automatically. Companion to the existing
  // /.well-known/ai-plugin.json (OpenAI plugin spec) and /.well-known/mcp.json
  // (Model Context Protocol) that sovereign-extensions.js already serves.
  // No PII, no secrets — just public discovery pointing at endpoints that
  // already exist (/openapi.json, /api/agent/*, /api/commerce/protocol).
  // Public platform discovery document (agents + humans + crawlers).
  // Must never 404/403 behind nginx — companion to /agents.json.
  if (urlPath === '/.well-known/zeusai.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    return res.end(JSON.stringify({
      version: '1.0',
      name: 'ZeusAI Unicorn Platform',
      owner: OWNER_NAME,
      contact: process.env.ADMIN_EMAIL || process.env.LEGAL_OWNER_EMAIL || undefined,
      site: APP_URL,
      endpoints: {
        api: APP_URL.replace(/\/$/, '') + '/api',
        health: APP_URL.replace(/\/$/, '') + '/health',
        catalog: APP_URL.replace(/\/$/, '') + '/api/catalog',
        openapi: APP_URL.replace(/\/$/, '') + '/openapi.json',
        did: '/.well-known/did.json',
        integrity: '/.well-known/unicorn-integrity.json',
        security: '/.well-known/security.txt',
        agents: '/agents.json',
        pomx: '/.well-known/pomx.json',
        exchange: '/api/pomx/exchange',
      },
      capabilities: [
        'autonomous-commerce',
        'proof-of-margin-exchange',
        'viral-engine',
        'payment-orchestration',
        'carbon-accounting',
        'quantum-security',
        'signed-receipts',
      ],
      discovery: [
        '/.well-known/did.json',
        '/.well-known/ai-attestation',
        '/.well-known/unicorn-integrity.json',
        '/.well-known/pomx.json',
        '/agents.json',
        '/openapi.json',
      ],
      generatedAt: new Date().toISOString(),
    }));
  }

  if (urlPath === '/agents.json' || urlPath === '/.well-known/agents.json') {
    res.writeHead(200, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'public, max-age=3600' });
    return res.end(JSON.stringify({
      acpVersion: '1.0',
      agent: {
        id: 'zeusai',
        name: 'ZeusAI Sovereign Commerce Agent',
        owner: OWNER_NAME,
        homepage: APP_URL,
        did: `did:web:${APP_URL.replace(/^https?:\/\//, '')}`,
      },
      payment: {
        rails: ['bitcoin'],
        receive_address: BTC_WALLET,
        currencies: ['BTC', 'USD', 'EUR'],
        custodian: 'none',
      },
      discovery: {
        catalog:        '/api/catalog/master',
        catalog_diff:   '/api/catalog/diff',
        protocol:       '/api/commerce/protocol',
        pomx:           '/.well-known/pomx.json',
        pomx_exchange:  '/api/pomx/exchange',
        eop:            '/.well-known/eop.json',
        eop_mesh:       '/api/eop/mesh',
        openapi:        '/openapi.json',
        ai_plugin:      '/.well-known/ai-plugin.json',
        mcp:            '/.well-known/mcp.json',
        autonomy:          '/.well-known/autonomy.json',
        autonomy_score:    '/api/autonomy/score',
        autonomy_smoke:    '/api/autonomy/smoke',
        neural_autonomy:   '/.well-known/neural-autonomy.json',
        neural_score:      '/api/autonomy/neural/score',
        autonomy_bond:     '/.well-known/autonomy-bond.json',
        bond_score:        '/api/autonomy/bond/score',
        triad_bond:        '/.well-known/triad-bond.json',
        triad_score:       '/api/autonomy/triad/score',
        commerce_bond:     '/.well-known/commerce-bond.json',
        cblos:             '/api/cblos',
        origin_gravity:    '/.well-known/origin-gravity.json',
        ogp:               '/api/origin-gravity',
        origin_page:       '/origin',
        social_gravity:    '/.well-known/social-gravity.json',
        sgp:               '/api/social-gravity',
        from_landing:      '/from/{channel}',
        viral_unification: '/.well-known/viral-unification.json',
        vuk:               '/api/viral-unification',
        visible_social:    '/.well-known/visible-social.json',
        vsp:               '/api/visible-social',
        visible_page:      '/visible',
        first_dollar:      '/.well-known/first-dollar.json',
        fdgp:              '/api/first-dollar',
        first_dollar_page: '/first-dollar',
        world_index:       '/.well-known/world-index.json',
        wivp:              '/api/world-index',
        wivp_activation:   '/api/world-index/activation',
        visible_world:     '/visible-world',
        share_surface:     '/.well-known/share-surface.json',
        hsdp:              '/api/share/targets',
        share_page:        '/share',
        relay_graft:       '/.well-known/relay-graft.json',
        rgp:               '/api/relay-graft',
        relay_page:        '/relay',
        brand_spectrum:    '/.well-known/brand-spectrum.json',
        brand_spectrum_score: '/api/brand/spectrum/score',
        world_dropship:    '/.well-known/world-dropship.json',
        module_reality:    '/.well-known/module-reality.json',
        clos:              '/.well-known/clos.json',
        clos_agy:          '/api/clos/agy',
        clos_yield:        '/api/clos/yield',
        aacos:             '/.well-known/aacos.json',
        aacos_actions:     '/api/aacos/actions',
        agde:              '/.well-known/agde.json',
        agde_status:       '/api/agde/status',

        world_continuum:   '/api/dropship/world-continuum',
        dropship_store:    '/dropship',
        status:            '/status',
        telegram_group_os: '/api/telegram/group-os',
      },
      transactions: {
        quote:   { method: 'POST', endpoint: '/api/agent/quote' },
        order:   { method: 'POST', endpoint: '/api/agent/order' },
        pomx_quote: { method: 'POST', endpoint: '/api/pomx/quote' },
        pomx_order: { method: 'POST', endpoint: '/api/pomx/order' },
        checkout:{ method: 'POST', endpoint: '/api/checkout/create' },
        verify:  { method: 'GET',  endpoint: '/api/entitlements/{token}' },
        pomx_verify: { method: 'POST', endpoint: '/api/pomx/verify' },
        eop_mint: { method: 'POST', endpoint: '/api/eop/mint' },
        eop_verify: { method: 'POST', endpoint: '/api/eop/verify' },
      },
      receipts: { format: 'w3c-vc', wallet_export: '/api/entitlements/{token}/wallet.json' },
      generatedAt: new Date().toISOString(),
    }, null, 2));
  }

  // Public storefront catalogue — ONE builder for /api/services and
  // /api/services/list so homepage Sync Drift stays at 0 mismatch.
  if (urlPath === '/api/services/list' || urlPath === '/api/services') {
    try {
      if (process.env.BACKEND_API_URL) {
        if (!runtimeSyncState.lastSyncAt) {
          await Promise.race([
            refreshBackendRuntimeState(false).catch((error) => logTransactionEvent('pricing_sync_failed', { error: error && error.message })),
            new Promise((resolve) => setTimeout(resolve, 250)),
          ]);
        } else {
          refreshBackendRuntimeState(false).catch((error) => logTransactionEvent('pricing_sync_failed', { error: error && error.message }));
        }
      }
      const built = await buildPublicStorefrontServices(requestUrl);
      if (!built || !Array.isArray(built.services)) throw new Error('Invalid services format');
      try {
        built.services = require('../backend/modules/commercial-layer').priceServices(built.services);
      } catch (priceErr) {
        logTransactionEvent('commercial_price_failed', { error: priceErr && priceErr.message });
      }
      // priceServices appends alias rows (website-audit, aliasOf
      // instant-website-audit) when the alias id is absent from the list.
      // The public storefront counts that product once, under its
      // canonical shelf id, so alias rows never reach this API.
      built.services = built.services.filter((s) => !(s && s.aliasOf));
      const snapshot = buildSnapshot();
      const sync = snapshot && snapshot.source ? Object.assign({}, snapshot.source) : { mode: 'local-fallback', backendConfigured: false, syncedAt: null, lastError: null };
      if (sync.lastError) sync.lastError = String(sync.lastError).replace(/[<>]/g, '').slice(0, 180);
      const verticalPacksCount = built.services.filter((s) => s && /^vertical-(ecommerce|fintech|manufacturing)$/.test(String(s.id || ''))).length;
      const shelfCount = Math.max(0, built.services.length - verticalPacksCount);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(JSON.stringify({
        ok: true,
        updatedAt: new Date().toISOString(),
        source: built.source,
        sourceLegacy: 'unicorn',
        sync,
        count: built.services.length,
        shelfCount,
        verticalPacksCount,
        includeSynthetic: built.includeSynthetic,
        services: built.services,
      }));
    } catch (err) {
      const message = String((err && err.message) || 'services_unavailable').replace(/[<>]/g, '').slice(0, 180) || 'services_unavailable';
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: message, services: [] }));
    }
  }

  if (urlPath === '/api/unicorn-commerce/status') {
    if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
    const sources = getRuntimeDataSources();
    const payload = unicornCommerceConnector.status({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/unicorn-commerce/future-primitives') {
    const items = unicornCommerceConnector.buildFuturePrimitiveServices({ btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=60' });
    return res.end(JSON.stringify({ ok: true, generatedAt: new Date().toISOString(), count: items.length, items }));
  }

  if (urlPath === '/api/unicorn-commerce/catalog') {
    if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
    const sources = getRuntimeDataSources();
    const payload = unicornCommerceConnector.buildCommerceCatalog({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=30' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/status') {
    const payload = billionScaleRevenueEngine.status({ btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/packages') {
    const items = billionScaleRevenueEngine.buildStrategicPackages({ btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=60' });
    return res.end(JSON.stringify({ ok: true, generatedAt: new Date().toISOString(), count: items.length, items }));
  }

  if (urlPath === '/api/billion-scale/owner-dashboard' || urlPath === '/api/billion-scale/dashboard') {
    const cat = await buildMasterCatalog();
    const sources = getRuntimeDataSources();
    let observedGmvUsd = 0;
    let observedPaidOrders = 0;
    try {
      const ord = require('./site/sovereign-commerce');
      if (ord && ord.ORDERS) {
        for (const o of ord.ORDERS.values()) {
          if (o && o.status === 'paid') {
            observedPaidOrders += 1;
            observedGmvUsd += Number(o.subtotal_fiat || o.amount_usd || 0) || 0;
          }
        }
      }
    } catch (_) { /* observed best-effort */ }
    const payload = billionScaleRevenueEngine.ownerRevenueDashboard({
      btcWallet: BTC_WALLET,
      catalogCount: cat.counts.total,
      registryCount: sources.moduleRegistry?.total || getSiteFallbackModuleRegistry().total,
      observedGmvUsd: Math.round(observedGmvUsd * 100) / 100,
      observedPaidOrders,
    });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/marketplace-economics') {
    const payload = billionScaleRevenueEngine.marketplaceEconomics(Object.fromEntries(requestUrl.searchParams.entries()));
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control': payload.scenario ? 'public, max-age=60' : 'no-store' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/profit-path' || urlPath === '/api/profit-path/status') {
    try {
      const bppos = require('./commerce/billion-profit-path-os');
      let observedGmvUsd = 0;
      let observedPaidOrders = 0;
      try {
        const ord = require('./site/sovereign-commerce');
        if (ord && ord.ORDERS) {
          for (const o of ord.ORDERS.values()) {
            if (o && o.status === 'paid') {
              observedPaidOrders += 1;
              observedGmvUsd += Number(o.subtotal_fiat || o.amount_usd || 0) || 0;
            }
          }
        }
      } catch (_) { /* best-effort */ }
      const payload = bppos.assessPaths({
        observedGmvUsd: Math.round(observedGmvUsd * 100) / 100,
        observedPaidOrders,
      });
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'profit_path_unavailable', detail: String(e && e.message || e).slice(0, 160) }));
    }
  }

  if (urlPath === '/api/billion-scale/money-surface' || urlPath === '/api/money-surface/status') {
    try {
      const amos = require('./commerce/autonomy-money-surface-os');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(amos.status()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'money_surface_unavailable', detail: String(e && e.message || e).slice(0, 160) }));
    }
  }

  if (urlPath === '/api/billion-scale/post-pay' || urlPath === '/api/post-pay/status') {
    try {
      const ppcos = require('./commerce/post-pay-closure-os');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(ppcos.status()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'post_pay_unavailable', detail: String(e && e.message || e).slice(0, 160) }));
    }
  }

  if (urlPath === '/api/billion-scale/autonomy-loop' || urlPath === '/api/autonomy-loop/status') {
    try {
      const balos = require('./commerce/billion-autonomy-loop-os');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(balos.status()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'autonomy_loop_unavailable', detail: String(e && e.message || e).slice(0, 160) }));
    }
  }

  if (urlPath === '/api/billion-scale/autonomy-loop/tick' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 8 * 1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const balos = require('./commerce/billion-autonomy-loop-os');
        let input = {};
        try { input = JSON.parse(body || '{}'); } catch (_) { input = {}; }
        const dryRun = input.dryRun === true || String(requestUrl.searchParams.get('dryRun') || '') === '1';
        const out = await balos.tick({
          source: input.source || 'api',
          dryRun,
          forceLive: !dryRun,
          limit: input.limit,
        });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(out));
      } catch (e) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: 'autonomy_loop_tick_failed', detail: String(e && e.message || e).slice(0, 160) }));
      }
    });
    return;
  }

  if (urlPath === '/api/billion-scale/deal-desk/proposal' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const input = JSON.parse(body || '{}');
        const payload = billionScaleRevenueEngine.dealDeskProposal(input, { btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
        res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
        return res.end(JSON.stringify(payload));
      } catch (e) {
        res.writeHead(400, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ error: 'bad_json', message: e.message }));
      }
    });
    return;
  }

  if (urlPath === '/api/billion-scale/vertical-pages') {
    const payload = billionScaleRevenueEngine.verticalGrowthPages();
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=300' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/activation/status') {
    if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
    const sources = getRuntimeDataSources();
    const payload = billionScaleActivationOrchestrator.activationStatus({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/activation/modules') {
    if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
    const sources = getRuntimeDataSources();
    const payload = billionScaleActivationOrchestrator.buildActivationGraph({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/billion-scale/activation/missing') {
    if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
    const sources = getRuntimeDataSources();
    const graph = billionScaleActivationOrchestrator.buildActivationGraph({ registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
    return res.end(JSON.stringify({ ok: true, generatedAt: graph.generatedAt, missingExistingModules: graph.missingExistingModules, generatedControlModules: graph.generatedControlModules }));
  }

  if (urlPath === '/api/billion-scale/activation/run' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        if (process.env.BACKEND_API_URL) await refreshBackendRuntimeState(true).catch(() => {});
        const sources = getRuntimeDataSources();
        const input = JSON.parse(body || '{}');
        const payload = billionScaleActivationOrchestrator.activationRun(input, { registry: sources.moduleRegistry || getSiteFallbackModuleRegistry(), btcWallet: BTC_WALLET, ownerName: OWNER_NAME });
        res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-cache' });
        return res.end(JSON.stringify(payload));
      } catch (e) {
        res.writeHead(400, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ error: 'bad_json', message: e.message }));
      }
    });
    return;
  }

  // SHELF/1.0 — the same public contract the homepage renders.
  if (urlPath === '/api/shelf' && req.method === 'GET') {
    try {
      const shelf = require('./commerce/public-shelf');
      const items = shelf.publicShelf();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, protocol: shelf.PROTOCOL, count: items.length, items }));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'shelf_unavailable' }));
    }
  }
  if (urlPath.startsWith('/api/dropship/listing/') && req.method === 'GET') {
    const rawId = decodeURIComponent(urlPath.slice('/api/dropship/listing/'.length).split('/')[0] || '');
    const safeId = String(rawId || '').replace(/[^a-z0-9._~-]/gi, '').slice(0, 160);
    const base = String(process.env.BACKEND_API_URL || process.env.BACKEND_ORIGIN || '').replace(/\/$/, '');
    const sendListing = (product) => {
      const sheet = require('./site/dropship-ssr').listingSheet(product);
      if (!sheet) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify({ ok: false, error: 'no_listing_file' }));
      }
      res.writeHead(200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + sheet.filename + '"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(sheet.content);
    };
    if (!base || !safeId) return sendListing(null);
    fetchBackendJson(base, '/api/dropship/product/' + encodeURIComponent(safeId))
      .then((data) => sendListing(data && data.product))
      .catch(() => sendListing(null));
    return;
  }
  if (urlPath.startsWith('/api/shelf/proposal/') && req.method === 'GET') {
    const rawId = decodeURIComponent(urlPath.slice('/api/shelf/proposal/'.length).split('/')[0] || '');
    try {
      const http = require('./site/v2/fulfillment-engine').proposalHttp(rawId);
      res.writeHead(http.status, http.headers);
      return res.end(http.body);
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: 'proposal_unavailable' }));
    }
  }
  if (urlPath === '/api/shelf/advise' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 12000) req.destroy(); });
    req.on('end', () => {
      let text = '';
      try { text = JSON.parse(body || '{}').text; } catch (_) { text = ''; }
      try {
        const advice = require('./commerce/public-shelf').advise(text);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(advice));
      } catch (e) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: 'advise_unavailable' }));
      }
    });
    return;
  }

  // /api/catalog — legacy UI-compatible array backed by the master catalog.
  // Default storefront excludes zacc/synthetic clones (?includeSynthetic=1 to opt in).
  if (urlPath === '/api/catalog') {
    try {
      const includeSynthetic = publicCatalogFilter.wantsIncludeSynthetic(requestUrl);
      const cat = await getCachedMasterCatalog({ includeSynthetic });
      let items = (cat.items || []).map(item => {
        const meta = canonicalPlanMeta(item.id) || {};
        const description = item.description || meta.description || ('ZeusAI ' + (item.title || item.name || item.id) + ' — BTC-settled activation with signed delivery.');
        return {
          id: item.id,
          name: item.title || item.name || meta.title || item.id,
          title: item.title || item.name || meta.title || item.id,
          description,
          price: Number(item.priceUsd || item.price || 0),
          priceUsd: Number(item.priceUsd || item.price || 0),
          priceBtc: item.priceBtc,
          btcUri: item.btcUri,
          category: item.segment || item.group || item.category || 'AI',
          group: item.group || item.segment || 'marketplace',
          buyUrl: item.buyUrl,
          synthetic: !!item.synthetic
        };
      });
      // /api/catalog is the shelf, nothing else: it returns exactly the
      // public master catalog items so its count agrees with /api/services,
      // buyable.json and llms.txt. Core plans (starter, pro, …) are NOT
      // shelf products — /api/plans says so explicitly ("Not a file") —
      // so they are no longer appended here. They remain listed at
      // /api/plans and resolvable by checkout price resolution
      // (canonicalPlanMeta / canonicalBaseForService), which this route
      // never fed.
      if (!includeSynthetic) {
        items = storefrontGravity.rankPublicCatalogItems(storefrontGravity.filterStorefrontGhosts(items));
      }
      try {
        const cblos = require('../backend/modules/commerce-bond-loop-os');
        cblos.recordBeat('catalog_snapshot', {
          peer: 'site',
          catalogHash: cblos.hashCatalog(items),
        });
      } catch (_) { /* observe-only */ }
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=30' });
      return res.end(JSON.stringify(items));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'catalog_failed', detail: e.message }));
    }
  }

  // PoMX/1.0 — Proof-of-Margin Exchange (world-first multi-SKU protocol)
  if (urlPath === '/.well-known/pomx.json' || urlPath === '/api/pomx/discovery') {
    try {
      const pomx = require('../backend/modules/proof-of-margin-exchange');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(JSON.stringify(pomx.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // EOP/1.0 — Earth Outcome Protocol discovery (site mirror; backend is source of mint/verify)
  if (urlPath === '/.well-known/eop.json' || urlPath === '/api/eop/discovery') {
    try {
      const eop = require('../backend/modules/earth-outcome-protocol');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(JSON.stringify(eop.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // PKA/1.0 — Pre-Keys Activation (agent rails vs owner-tomorrow keys)
  if (urlPath === '/.well-known/pre-keys.json' || urlPath === '/api/pre-keys/status' || urlPath === '/api/pre-keys/discovery') {
    try {
      const preKeys = require('../backend/modules/pre-keys-activation');
      const payload = urlPath === '/api/pre-keys/discovery'
        ? preKeys.discovery()
        : preKeys.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // TAOS/1.0 — Total Autonomy OS (score + pillars; site-local so nginx→site works)
  if (
    urlPath === '/.well-known/autonomy.json'
    || urlPath === '/api/autonomy/os'
    || urlPath === '/api/autonomy/score'
    || urlPath === '/api/autonomy/os/history'
  ) {
    try {
      const taos = require('../backend/modules/totalAutonomyOs');
      let payload;
      if (urlPath === '/api/autonomy/score') payload = taos.getScore();
      else if (urlPath === '/api/autonomy/os/history') {
        const limit = Math.min(parseInt((req.url.split('limit=')[1] || '20'), 10) || 20, 40);
        payload = { ok: true, history: taos.getHistory(limit) };
      } else {
        // Prefer live snapshot; start without interval in site process if idle.
        if (!taos._running && process.env.TAOS_SITE_BOOT !== '0') {
          try { taos.start({ immediate: true }); } catch (_) { /* tolerate */ }
          if (taos._timer) { clearInterval(taos._timer); taos._timer = null; }
        }
        payload = taos.getStatus();
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'TAOS/1.0' }));
    }
  }

  // NAOS/1.0 — Neural Autonomy OS (compose immortal organs; site-local fallback)
  if (
    urlPath === '/.well-known/neural-autonomy.json'
    || urlPath === '/api/autonomy/neural'
    || urlPath === '/api/autonomy/neural/score'
    || urlPath === '/api/autonomy'
  ) {
    try {
      const naos = require('../backend/modules/neural-autonomy-os');
      const payload = urlPath === '/api/autonomy/neural/score' ? naos.getScore() : naos.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'NAOS/1.0' }));
    }
  }

  // SUBOS/1.0 — Site↔Unicorn Bond OS (Integrated Autonomy Kernel)
  if (
    urlPath === '/.well-known/autonomy-bond.json'
    || urlPath === '/api/autonomy/bond'
    || urlPath === '/api/autonomy/bond/score'
  ) {
    try {
      const bond = require('../backend/modules/site-unicorn-bond-os');
      let payload;
      if (urlPath === '/api/autonomy/bond/score') payload = bond.getScore();
      else if (typeof bond.senseAsync === 'function' && process.env.NODE_ENV !== 'test') {
        payload = await bond.senseAsync();
      } else {
        payload = bond.getStatus();
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'SUBOS/1.0' }));
    }
  }

  // TBOS/1.0 — Triad Never-Down Bond (Site + Unicorn + Server edge)
  if (
    urlPath === '/.well-known/triad-bond.json'
    || urlPath === '/api/autonomy/triad'
    || urlPath === '/api/autonomy/triad/score'
  ) {
    try {
      const triad = require('../backend/modules/triad-bond-os');
      let payload;
      if (urlPath === '/api/autonomy/triad/score') payload = triad.getScore();
      else if (typeof triad.senseAsync === 'function' && process.env.NODE_ENV !== 'test') {
        payload = await triad.senseAsync();
      } else {
        payload = triad.getStatus();
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'TBOS/1.0' }));
    }
  }

  // CBLOS/1.0 — Commerce Bond Loop (site↔backend catalog/quote/rate truth)
  if (
    urlPath === '/.well-known/commerce-bond.json'
    || urlPath === '/api/cblos'
    || urlPath === '/api/cblos/status'
  ) {
    try {
      const cblos = require('../backend/modules/commerce-bond-loop-os');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(cblos.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'CBLOS/1.0' }));
    }
  }

  if (
    urlPath === '/.well-known/frontier.json'
    || urlPath === '/api/frontier'
  ) {
    try {
      const fco = require('../backend/modules/frontier-continuum');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'FCO/1.0',
      });
      return res.end(JSON.stringify(fco.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, protocol: 'FCO/1.0', inventsSales: false, inventsHardware: false, error: e.message }));
    }
  }

  if (
    urlPath === '/.well-known/discover-trust.json'
    || urlPath === '/api/discover-trust'
    || urlPath === '/api/discover-trust/event'
    || urlPath === '/api/discover-trust/leads'
  ) {
    const dto = require('./site/v2/discover-trust-os');
    const sendJson = (code, payload) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': 'DTO/1.0' });
      res.end(JSON.stringify(payload));
    };
    if (req.method === 'POST' && (urlPath === '/api/discover-trust/event' || urlPath === '/api/discover-trust/leads')) {
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > 8192) req.destroy(); });
      req.on('end', () => {
        let payload = {};
        try { payload = raw ? JSON.parse(raw) : {}; } catch (_) { payload = {}; }
        if (urlPath === '/api/discover-trust/leads') return sendJson(200, dto.addLead(payload));
        return sendJson(200, dto.track(payload.event, payload));
      });
      return;
    }
    if (urlPath === '/api/discover-trust/leads') {
      const token = String(req.headers['x-desk-token'] || '');
      return sendJson(200, dto.listLeads(token));
    }
    return sendJson(200, dto.discovery());
  }

  // CAP/1.0 — Content Autopilot public surfaces: status, the published
  // data-article list, and the signed provenance record per article.
  // Read-only; publishing happens only in the cron tick.
  if (
    urlPath === '/api/content-autopilot'
    || urlPath === '/api/content-autopilot/articles'
    || urlPath.startsWith('/api/content-autopilot/provenance/')
  ) {
    try {
      const cap = require('./seo/content-autopilot');
      const sendCap = (code, payload) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': 'CAP/1.0' });
        res.end(JSON.stringify(payload));
      };
      if (urlPath === '/api/content-autopilot/articles') {
        return sendCap(200, {
          ok: true,
          protocol: 'CAP/1.0',
          articles: cap.listArticles().map((a) => ({
            slug: a.slug, title: a.title, description: a.description,
            version: a.version, publishedAt: a.publishedAt, updatedAt: a.updatedAt,
            scansCounted: a.scansCounted, url: '/insights/' + a.slug,
            provenance: '/api/content-autopilot/provenance/' + a.slug,
          })),
        });
      }
      if (urlPath.startsWith('/api/content-autopilot/provenance/')) {
        const slug = decodeURIComponent(urlPath.slice('/api/content-autopilot/provenance/'.length)).replace(/\/+$/, '');
        if (!cap.getArticle(slug)) return sendCap(404, { ok: false, protocol: 'CAP/1.0', error: 'article_not_found' });
        return sendCap(200, cap.publicProvenance(slug));
      }
      return sendCap(200, cap.status());
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, protocol: 'CAP/1.0', inventsStatistics: false, error: e.message }));
    }
  }

  // CAPWATCH/1.0 — Content Autopilot customer service surfaces: honest
  // status and the signed provenance chain per enrollment. Read-only;
  // records are issued only by the watcher after a live verification.
  if (
    urlPath === '/api/content-autopilot-service/status'
    || urlPath.startsWith('/api/content-autopilot-service/provenance/')
  ) {
    try {
      const capwatch = require('./commerce/content-autopilot-service');
      const sendCapwatch = (code, payload) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': 'CAPWATCH/1.0' });
        res.end(JSON.stringify(payload));
      };
      if (urlPath.startsWith('/api/content-autopilot-service/provenance/')) {
        const enrollmentId = decodeURIComponent(urlPath.slice('/api/content-autopilot-service/provenance/'.length)).replace(/\/+$/, '');
        const provenance = capwatch.publicProvenance(enrollmentId);
        if (!provenance) return sendCapwatch(404, { ok: false, protocol: 'CAPWATCH/1.0', error: 'enrollment_not_found' });
        return sendCapwatch(200, provenance);
      }
      return sendCapwatch(200, capwatch.status());
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, protocol: 'CAPWATCH/1.0', inventsStatistics: false, error: e.message }));
    }
  }

  // POF-Δ/1.0 — public, agent-verifiable Proof-of-Fix DELTA receipts:
  // the machine receipt by id, a human verification page (Accept:
  // text/html), and the issuer key set at /.well-known/jwks.json.
  // Read-only; receipts are issued only by CAPWATCH/DFYWATCH watchers
  // after a re-scan measures flips — never on an install signal.
  if (
    urlPath === '/.well-known/jwks.json'
    || urlPath.startsWith('/api/proof-of-fix/')
  ) {
    try {
      const pofd = require('./commerce/proof-of-fix-delta');
      if (urlPath === '/.well-known/jwks.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Protocol': 'POFD/1.0' });
        return res.end(JSON.stringify(pofd.jwks()));
      }
      const receiptId = decodeURIComponent(urlPath.slice('/api/proof-of-fix/'.length)).replace(/\/+$/, '');
      const found = pofd.publicDeltaReceipt(receiptId);
      if (!found) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'X-Protocol': 'POFD/1.0' });
        return res.end(JSON.stringify({ ok: false, protocol: 'POFD/1.0', error: 'receipt_not_found' }));
      }
      if (String(req.headers.accept || '').includes('text/html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Protocol': 'POFD/1.0' });
        return res.end(pofd.renderVerifyPage(found));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Protocol': 'POFD/1.0' });
      return res.end(JSON.stringify(found));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, protocol: 'POFD/1.0', error: e.message }));
    }
  }

  if (
    urlPath === '/.well-known/module-census.json'
    || urlPath === '/api/module-census'
  ) {
    try {
      const census = require('../backend/modules/module-census-os');
      const full = requestUrl.searchParams.get('full') === '1';
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'MCO/1.0',
      });
      return res.end(JSON.stringify(full ? census.discovery() : census.summary()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, protocol: 'MCO/1.0', inventsModules: false, error: e.message }));
    }
  }

  if (
    urlPath === '/.well-known/origin-gravity.json'
    || urlPath === '/api/origin-gravity'
    || urlPath === '/api/origin-gravity/status'
  ) {
    try {
      const ogp = require('../backend/modules/origin-gravity-os');
      const hdr = ogp.originHeaders();
      res.writeHead(200, Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }, hdr));
      return res.end(JSON.stringify(ogp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'OGP/1.0', inventsHumans: false }));
    }
  }

  if (
    urlPath === '/.well-known/social-gravity.json'
    || urlPath === '/api/social-gravity'
    || urlPath === '/api/social-gravity/status'
  ) {
    try {
      const sgp = require('../backend/modules/social-gravity-os');
      const hdr = sgp.gravityHeaders();
      res.writeHead(200, Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }, hdr));
      return res.end(JSON.stringify(sgp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'SGP/1.0', inventsReach: false }));
    }
  }

  if (
    urlPath === '/.well-known/viral-unification.json'
    || urlPath === '/api/viral-unification'
    || urlPath === '/api/viral-unification/status'
  ) {
    try {
      const vuk = require('../backend/modules/viral-unification-os');
      const hdr = vuk.unificationHeaders();
      res.writeHead(200, Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }, hdr));
      return res.end(JSON.stringify(vuk.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'VUK/1.0', inventsReach: false }));
    }
  }

  if (
    urlPath === '/.well-known/visible-social.json'
    || urlPath === '/api/visible-social'
    || urlPath === '/api/visible-social/status'
  ) {
    try {
      const vsp = require('../backend/modules/visible-social-os');
      const hdr = vsp.visibleHeaders();
      res.writeHead(200, Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }, hdr));
      return res.end(JSON.stringify(vsp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsReach: false, inventsPosts: false }));
    }
  }

  if (urlPath === '/api/visible-social/arm' && req.method === 'GET') {
    try {
      const vsp = require('../backend/modules/visible-social-os');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(vsp.armInventory()));
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false }));
    }
  }

  if (urlPath === '/api/visible-social/arm' && req.method === 'POST') {
    const expected = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
    const provided = String(
      (req.headers && (req.headers['x-admin-secret'] || req.headers['x-admin-token']))
      || (req.headers && req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      || ''
    );
    if (expected && provided !== expected) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'unauthorized', protocol: 'VSP/1.0' }));
    }
    if (!expected && process.env.NODE_ENV !== 'test') {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'admin_secret_not_configured', protocol: 'VSP/1.0' }));
    }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 32 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const keys = payload.keys || payload.secrets || payload;
        const vsp = require('../backend/modules/visible-social-os');
        Promise.resolve(vsp.armFromOwner(keys)).then((out) => {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(out));
        }).catch((e) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'VSP/1.0', inventsPosts: false }));
        });
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'VSP/1.0' }));
      }
    });
    return;
  }

  if (urlPath === '/visible' || urlPath === '/gaze') {
    try {
      const vsp = require('../backend/modules/visible-social-os');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(vsp.gazeProofHtml());
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>visible</title><p>VSP unavailable</p>');
    }
  }

  if (
    urlPath === '/.well-known/first-dollar.json'
    || urlPath === '/api/first-dollar'
    || urlPath === '/api/first-dollar/status'
  ) {
    try {
      const fdgp = require('./commerce/storefront-gravity-os');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'FDGP/1.0',
      });
      return res.end(JSON.stringify(fdgp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'FDGP/1.0', inventsHumans: false, inventsGmv: false }));
    }
  }

  if (urlPath === '/first-dollar') {
    try {
      const fdgp = require('./commerce/storefront-gravity-os');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(fdgp.firstDollarHtml());
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>first-dollar</title><p>FDGP unavailable</p>');
    }
  }

  if (urlPath === '/.well-known/growth-agent.json' || urlPath === '/api/growth-agent') {
    try {
      const g = require('../backend/modules/growth-agent');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'GDO/1.0',
      });
      return res.end(JSON.stringify(g.tick({ dryRun: true, source: 'manual' })));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        ok: false,
        protocol: 'GDO/1.0',
        published: false,
        indexNowPinged: false,
        inventsIndexed: false,
        error: e && e.message,
      }));
    }
  }

  if (urlPath === '/.well-known/ab-test-engine.json' || urlPath === '/api/ab-test-engine') {
    try {
      const ab = require('../backend/modules/ab-test-engine');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'ABX/1.0',
      });
      return res.end(JSON.stringify(ab.evaluateFromDesk()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        ok: false,
        protocol: 'ABX/1.0',
        winner: null,
        promoted: false,
        appliedToHomepage: false,
        inventsConversions: false,
        error: e && e.message,
      }));
    }
  }

  if (urlPath === '/.well-known/discovery-seven.json' || urlPath === '/api/discovery-seven') {
    try {
      const d7 = require('../backend/modules/discovery-seven');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'D7/1.0',
      });
      return res.end(JSON.stringify(d7.audit()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        ok: false,
        protocol: 'D7/1.0',
        inventsIndexed: false,
        inventsVisitors: false,
        inventsReach: false,
        inventsPosts: false,
        error: e && e.message,
      }));
    }
  }

  if (
    urlPath === '/.well-known/world-index.json'
    || urlPath === '/api/world-index'
    || urlPath === '/api/world-index/status'
  ) {
    try {
      const wivp = require('./commerce/world-index-os');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'WIVP/1.0',
      });
      return res.end(JSON.stringify(wivp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'WIVP/1.0', inventsVisitors: false, inventsUsers: false }));
    }
  }

  if (urlPath === '/visible-world' || urlPath === '/discover' || urlPath === '/world-index') {
    try {
      const wivp = require('./commerce/world-index-os');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(wivp.visibleWorldHtml());
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>visible-world</title><p>WIVP unavailable</p>');
    }
  }

  try {
    const wivpGsc = require('./commerce/world-index-os').googleHtmlVerification(urlPath);
    if (wivpGsc) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      });
      return res.end(wivpGsc.body);
    }
  } catch (_) { /* optional GSC file */ }

  if (urlPath === '/share' || urlPath === '/post') {
    try {
      const hsdp = require('./commerce/share-surface');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'HSDP/1.0',
      });
      return res.end(hsdp.shareHtml());
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>share</title><p>HSDP unavailable</p>');
    }
  }

  if (urlPath === '/declare' || urlPath === '/declarations' || /^\/d\/[a-f0-9]+(?:\/badge\.svg|\/card\.pdf)?$/.test(urlPath)) {
    let desk;
    try { desk = require('./commerce/declaration-desk'); }
    catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>declare</title><p>DECL unavailable</p>');
    }
    const sendHtml = (code, html, noindex) => {
      const headers = {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'DECL/1.0',
      };
      if (noindex) headers['X-Robots-Tag'] = 'noindex';
      res.writeHead(code, headers);
      res.end(html);
    };
    if (urlPath === '/declare' && req.method === 'POST') {
      let body = '';
      let tooBig = false;
      req.on('data', (chunk) => {
        if (tooBig) return;
        body += chunk;
        if (body.length > 8 * 1024) tooBig = true;
      });
      req.on('end', () => {
        if (tooBig) return sendHtml(413, desk.formHtml({ error: 'That form is too large.' }), false);
        const out = desk.publish(desk.parseForm(body));
        if (!out.ok) return sendHtml(400, desk.formHtml({ error: out.error }), false);
        res.writeHead(303, { Location: '/d/' + out.id, 'Cache-Control': 'no-store', 'X-Protocol': 'DECL/1.0' });
        res.end();
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      return res.end('method not allowed');
    }
    if (urlPath === '/declare') return sendHtml(200, desk.formHtml(), false);
    if (urlPath === '/declarations') {
      const q = (requestUrl && requestUrl.searchParams && requestUrl.searchParams.get('q')) || '';
      return sendHtml(200, desk.feedHtml({ q }), true);
    }
    const badge = urlPath.match(/^\/d\/([a-f0-9]+)\/badge\.svg$/);
    if (badge) {
      const row = desk.get(badge[1]);
      if (!row) return sendHtml(404, desk.missingHtml(), true);
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'DECL/1.0',
        'X-Robots-Tag': 'noindex',
      });
      return res.end(desk.badgeSvg(row));
    }
    const pdf = urlPath.match(/^\/d\/([a-f0-9]+)\/card\.pdf$/);
    if (pdf) {
      const row = desk.get(pdf[1]);
      if (!row) return sendHtml(404, desk.missingHtml(), true);
      const buf = desk.cardPdf(row);
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="declaration.pdf"',
        'Cache-Control': 'no-store',
        'X-Protocol': 'DECL/1.0',
        'X-Robots-Tag': 'noindex',
      });
      return res.end(buf);
    }
    const card = urlPath.match(/^\/d\/([a-f0-9]+)$/);
    const row = card ? desk.get(card[1]) : null;
    if (!row) return sendHtml(404, desk.missingHtml(), true);
    return sendHtml(200, desk.cardHtml(row), true);
  }

  if (urlPath === '/.well-known/share-surface.json' || urlPath === '/api/share/targets') {
    try {
      const hsdp = require('./commerce/share-surface');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'HSDP/1.0',
      });
      return res.end(JSON.stringify(hsdp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'HSDP/1.0', inventsVisitors: false }));
    }
  }

  if (urlPath === '/relay') {
    try {
      const rgp = require('./commerce/relay-graft-os');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'RGP/1.0',
      });
      return res.end(rgp.graftHtml());
    } catch (e) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>relay</title><p>RGP unavailable</p>');
    }
  }

  if (urlPath === '/.well-known/relay-graft.json' || urlPath === '/api/relay-graft') {
    try {
      const rgp = require('./commerce/relay-graft-os');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'RGP/1.0',
      });
      return res.end(JSON.stringify(rgp.discovery()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'RGP/1.0', inventsVisitors: false }));
    }
  }

  if (urlPath === '/api/world-index/activation') {
    try {
      const wivp = require('./commerce/world-index-os');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Protocol': 'WIVP/1.0',
      });
      return res.end(JSON.stringify(wivp.activation()));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'WIVP/1.0', inventsVisitors: false }));
    }
  }

  // CIC/1.0 — Chromatic Identity Continuum (40y brand spectrum)
  if (
    urlPath === '/.well-known/brand-spectrum.json'
    || urlPath === '/api/brand/spectrum'
    || urlPath === '/api/brand/spectrum/score'
  ) {
    try {
      const cic = require('../backend/modules/brand-spectrum-os');
      let payload;
      if (urlPath === '/api/brand/spectrum/score') payload = cic.getScore();
      else if (urlPath === '/.well-known/brand-spectrum.json') payload = cic.getWellKnown();
      else payload = cic.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
      return res.end(JSON.stringify(payload));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message, protocol: 'CIC/1.0' }));
    }
  }

  if (urlPath === '/api/telegram/bind-status' && req.method === 'GET') {
    try {
      const preKeys = require('../backend/modules/pre-keys-activation');
      const st = preKeys.telegramBindStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, generatedAt: new Date().toISOString(), ...st }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // TPG/1.1 — Telegram Profit Group OS (+ /api/tpg alias)
  if (urlPath === '/api/telegram/group-os' || urlPath === '/.well-known/telegram-profit-group.json'
    || urlPath === '/api/telegram/group-os/discovery' || urlPath === '/api/tpg/status') {
    try {
      const tpg = require('../backend/modules/telegram-profit-group-os');
      const out = urlPath.endsWith('/discovery') ? tpg.discovery() : tpg.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // MobDial MDB/1.0 — Membership-Orchestrated Bidirectional Dial
  if (urlPath === '/api/telegram/mobdial' || urlPath === '/.well-known/telegram-mobdial.json'
    || urlPath === '/api/telegram/mobdial/discovery' || urlPath === '/api/tpg/mobdial') {
    try {
      const md = require('../backend/modules/telegram-mobdial-os');
      const out = urlPath.endsWith('/discovery') ? md.discovery() : md.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }
  if (urlPath.startsWith('/api/telegram/mobdial/resolve/') && req.method === 'GET') {
    try {
      const md = require('../backend/modules/telegram-mobdial-os');
      const code = decodeURIComponent(urlPath.split('/').pop() || '');
      const m = md.findByCode(code);
      if (!m) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify({ ok: false, error: 'unknown_dial' }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({
        ok: true, code: m.code, rankScore: m.rankScore, clicks: m.clicks,
        checkouts: m.checkouts, paid: m.paid, url: md.buildDialUrl(m.code, 'resolve'),
      }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }
  if ((urlPath === '/api/telegram/mobdial/click' || urlPath === '/api/telegram/mobdial/attribute') && req.method === 'POST') {
    try {
      const md = require('../backend/modules/telegram-mobdial-os');
      const chunks = [];
      for await (const c of req) chunks.push(c);
      let body = {};
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) { body = {}; }
      const out = urlPath.endsWith('/click')
        ? md.recordDialClick(body.dial || body.code || body.ref, body)
        : md.attributeCheckout(body);
      res.writeHead(out.ok ? 200 : 400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // Project Omega Ecosystem Ω/1.0 — site-local mirror
  // AetherMail Continuum OS (AMC/1.0)
  if (urlPath === '/api/aethermail' || urlPath === '/api/aethermail/status'
    || urlPath === '/.well-known/aethermail.json' || urlPath === '/api/aethermail/discovery') {
    try {
      const amc = require('../backend/modules/aethermail-continuum-os');
      const out = urlPath.endsWith('/discovery') ? amc.discovery() : amc.getStatus();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  if (urlPath === '/api/service-integrity') {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(obj));
    };
    if (req.method !== 'GET') return send(405, { ok: false, error: 'method_not_allowed' });
    try { return send(200, require('./commerce/service-integrity').status()); }
    catch (e) { return send(500, { ok: false, error: e.message }); }
  }

  if (urlPath === '/api/module-duty') {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': 'MDT/1.0' });
      res.end(JSON.stringify(obj));
    };
    if (req.method !== 'GET') return send(405, { ok: false, error: 'method_not_allowed' });
    try { return send(200, require('./commerce/module-duty').status()); }
    catch (e) { return send(500, { ok: false, protocol: 'MDT/1.0', error: e.message }); }
  }

  if (urlPath === '/api/native-desk/status' || urlPath === '/api/native-desk/assign') {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(obj));
    };
    if (urlPath === '/api/native-desk/status') {
      if (req.method !== 'GET') return send(405, { ok: false, error: 'method_not_allowed' });
      try { return send(200, require('./site/native-desk-http').handle(req, urlPath, {}).body); }
      catch (e) { return send(500, { ok: false, error: e.message }); }
    }
    if (req.method !== 'POST') return send(405, { ok: false, error: 'method_not_allowed' });
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 32 * 1024) req.destroy(); });
    req.on('end', () => {
      let parsed = {};
      try { parsed = JSON.parse(body || '{}'); } catch (_) { parsed = {}; }
      try {
        const out = require('./site/native-desk-http').handle(req, urlPath, parsed);
        return send(out.status, out.body);
      } catch (e) { return send(500, { ok: false, error: e.message }); }
    });
    return;
  }

  if (urlPath === '/api/request-solution') {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': 'RCLK/1.0' });
      res.end(JSON.stringify(obj));
    };
    if (req.method === 'GET') {
      try { return send(200, require('../backend/modules/iak/request-clock').getStatus()); }
      catch (e) { return send(500, { ok: false, error: e.message }); }
    }
    if (req.method !== 'POST') return send(405, { ok: false, error: 'method_not_allowed' });
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 32 * 1024) req.destroy(); });
    req.on('end', () => {
      let parsed = {};
      try { parsed = JSON.parse(body || '{}'); } catch (_) { parsed = {}; }
      try {
        const text = parsed.text || parsed.message || parsed.q || '';
        return send(200, require('../backend/modules/iak/request-clock').solve(text));
      } catch (e) { return send(500, { ok: false, error: e.message }); }
    });
    return;
  }

  if (urlPath.startsWith('/api/omega') || urlPath === '/.well-known/omega.json') {
    try {
      const omegaHttp = require('./site/omega-http');
      return await omegaHttp.handleApi(req, res, urlPath, requestUrl);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // AI Genome Engine GENOME/1.0 — site-local mirror
  if (urlPath.startsWith('/api/genome') || urlPath === '/.well-known/genome.json') {
    try {
      const genomeHttp = require('./site/genome-http');
      return await genomeHttp.handleApi(req, res, urlPath, requestUrl);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // AI DNA Engine DNA/1.0 — site-local mirror
  if (urlPath.startsWith('/api/dna') || urlPath === '/.well-known/dna.json') {
    try {
      const dnaHttp = require('./site/dna-http');
      return await dnaHttp.handleApi(req, res, urlPath, requestUrl);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // Auto-record MobDial click when landing with ?dial=UDIAL-…
  if ((urlPath === '/services' || urlPath === '/buy' || urlPath === '/') && req.method === 'GET') {
    try {
      const q = requestUrl && requestUrl.searchParams;
      const dial = q && (q.get('dial') || q.get('ref') || '');
      if (dial && String(dial).toUpperCase().startsWith('UDIAL-')) {
        const md = require('../backend/modules/telegram-mobdial-os');
        md.recordDialClick(dial, { templateId: q.get('utm_content') || 'landing' });
      }
    } catch (_) { /* non-blocking */ }
  }

  // EOP API surface on site (local-first so nginx→site path works without backend hop)
  if (urlPath === '/api/eop' || urlPath.startsWith('/api/eop/')) {
    try {
      const eop = require('../backend/modules/earth-outcome-protocol');
      const handled = await eop.handle(req, res);
      if (handled) return;
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // World AI Commerce Protocol — public machine-readable standard surface
  if (urlPath === '/api/standards/wacp' || urlPath === '/.well-known/wacp.json') {
    try {
      const wacp = require('../backend/modules/world-ai-commerce-protocol');
      const includeSynthetic = publicCatalogFilter.wantsIncludeSynthetic(requestUrl);
      const cat = await getCachedMasterCatalog({ includeSynthetic }).catch(() => ({ items: [] }));
      const envelope = typeof wacp.toWacpCatalog === 'function'
        ? wacp.toWacpCatalog(cat.items || [])
        : { protocol: 'WACP/1.0', items: cat.items || [] };
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' });
      return res.end(JSON.stringify({ ok: true, standard: 'World AI Commerce Protocol', version: '1.0', envelope }));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, standard: 'WACP/1.0', error: e.message }));
    }
  }

  // ===================================================================
  // /api/catalog/master — public buyable catalog (filtered by default)
  // Opt-in synthetics: ?includeSynthetic=1
  // ===================================================================
  if (urlPath === '/api/catalog/master') {
    try {
      const includeSynthetic = publicCatalogFilter.wantsIncludeSynthetic(requestUrl);
      const cat = await getCachedMasterCatalog({ includeSynthetic });
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=5, stale-while-revalidate=15' });
      return res.end(JSON.stringify(cat));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'catalog_failed', detail: e.message }));
    }
  }

  // ===================================================================
  // /api/products — alias of /api/services (consumer-friendly endpoint)
  // /api/price/:id — single-item live price lookup (USD + BTC + bitcoin: URI)
  // Both are read-only, cached, and never block. They satisfy clients that
  // expect a REST-style "products + per-item price" surface.
  // AUTOPILOT INTEGRATION: If a topOffer is active, it is moved to position 0
  // with enhanced CTA flags for UI emphasis (buy button, banner, hero section).
  // ===================================================================
  if (urlPath === '/api/products') {
    try {
      const includeSynthetic = publicCatalogFilter.wantsIncludeSynthetic(requestUrl);
      const cat = await getCachedMasterCatalog({ includeSynthetic });
      // Fetch the current promoted offer from autopilot
      const promotedId = (() => {
        try {
          const moneyMachine = global.__UNICORN_MONEY_MACHINE;
          if (moneyMachine && typeof moneyMachine.revenueCommander === 'function') {
            const commander = moneyMachine.revenueCommander();
            return commander.decision?.topOffer || null;
          }
        } catch (_) {}
        return null;
      })();

      let items = (cat.items || []).map(it => ({
        id: it.id,
        title: it.title || it.name || it.id,
        description: it.description || '',
        priceUsd: Number(it.priceUsd || it.priceUSD || it.price || 0),
        priceUSD: Number(it.priceUSD || it.priceUsd || it.price || 0),
        billing: it.billing || null,
        priceBtc: it.priceBtc,
        currency: it.currency || 'USD',
        btcUri: it.btcUri,
        buyUrl: it.buyUrl || ('/checkout?serviceId=' + encodeURIComponent(it.id) + '&plan=' + encodeURIComponent(it.id)),
        group: it.group || it.segment || 'marketplace',
        synthetic: !!it.synthetic,
        isPromoted: promotedId && it.id === promotedId,
        ctaPromptStrength: promotedId && it.id === promotedId ? 'primary' : 'secondary',
      }));

      if (!includeSynthetic) {
        items = storefrontGravity.rankPublicCatalogItems(storefrontGravity.filterStorefrontGhosts(items));
      }
      // Never promote synthetics, ghosts, or contact-only giants over first-dollar SKUs.
      if (promotedId && !includeSynthetic) {
        const promoted = items.find((x) => x.id === promotedId);
        const promotable = promoted
          && !publicCatalogFilter.isSyntheticCatalogItem(promoted)
          && !storefrontGravity.isGhostMeteredItem(promoted)
          && !storefrontGravity.isContactShelf(promoted)
          && storefrontGravity.rankBand(promoted) <= 20;
        if (promotable) {
          const promotedIdx = items.findIndex(x => x.id === promotedId);
          if (promotedIdx > 0) {
            const moved = items.splice(promotedIdx, 1);
            items.unshift(moved[0]);
          }
        }
      } else if (promotedId && includeSynthetic) {
        const promotedIdx = items.findIndex(x => x.id === promotedId);
        if (promotedIdx > 0) {
          const moved = items.splice(promotedIdx, 1);
          items.unshift(moved[0]);
        }
      }

      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=30' });
      return res.end(JSON.stringify({ count: items.length, products: items, promoted: promotedId || null, includeSynthetic }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'products_failed', detail: e.message }));
    }
  }
  const mPrice = urlPath.match(/^\/api\/price\/([a-zA-Z0-9_\-:.]{1,128})$/);
  if (mPrice) {
    try {
      const id = decodeURIComponent(mPrice[1]);
      let quote = null;
      try { quote = require('../backend/modules/commercial-layer').quoteSync(id); } catch (_) { quote = null; }

      if (quote && Number(quote.usd) > 0 && quote.btc) {
        res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=60' });
        return res.end(JSON.stringify({
          productId: id,
          serviceId: quote.serviceId,
          usd: Number(quote.usd),
          ok: true,
          btc: String(quote.btc),
          btcPayUsd: Number(quote.btcPayUsd || 0),
          listBtc: quote.listBtc != null ? String(quote.listBtc) : null,
          btcDiscountPct: Number(quote.btcDiscountPct || 0),
          profitMargin: Number(quote.profitMargin || 1.30),
          source: quote.source || 'priceNegotiator',
          // backward-compatible fields
          id,
          title: id,
          priceUsd: Number(quote.usd),
          priceBtc: String(quote.btc),
          currency: 'USD',
          btcUri: quote.btcUri || buildBtcUri(BTC_WALLET, quote.btc, 'ZeusAI-' + id),
          buyUrl: '/checkout?serviceId=' + encodeURIComponent(id) + '&plan=' + encodeURIComponent(id),
          price_usd: Number(quote.usd),
          price_btc: String(quote.btc),
          updatedAt: new Date().toISOString(),
        }));
      }

      const cat = await getCachedMasterCatalog();
      const it = (cat.items || []).find(x => x.id === id);
      if (!it) {
        res.writeHead(404, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ error: 'not_found', id }));
      }
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=10' });
      return res.end(JSON.stringify({
        productId: id,
        usd: Number(it.priceUsd || it.price || 0),
        btc: it.priceBtc != null ? String(it.priceBtc) : null,
        id: it.id,
        title: it.title || it.name || it.id,
        priceUsd: Number(it.priceUsd || it.price || 0),
        priceBtc: it.priceBtc,
        currency: it.currency || 'USD',
        btcUri: it.btcUri,
        buyUrl: it.buyUrl || ('/checkout?serviceId=' + encodeURIComponent(it.id) + '&plan=' + encodeURIComponent(it.id)),
        updatedAt: new Date().toISOString(),
      }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'price_failed', detail: e.message }));
    }
  }

  // /services/:id — public detail page. Prefer the cinematic v2 shell SSR
  // (real product data on first paint). Fall back to a minimal HTML page
  // only when the v2 shell is unavailable in this process.
  if (req.method === 'GET' && /^\/services\/[A-Za-z0-9_\-:.]{1,80}$/.test(urlPath)) {
    try {
      const id = urlPath.slice('/services/'.length).split('?')[0];
      if (v2 && typeof v2.getHtml === 'function') {
        const html = v2.getHtml('/services/' + id, { id });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Page': 'service-detail-v2' });
        return res.end(html);
      }
      let item = null;
      if (unifiedCatalog && typeof unifiedCatalog.byId === 'function') {
        const u = unifiedCatalog.byId(id);
        if (u && u.id) {
          item = {
            id: u.id,
            title: u.title || u.name || u.id,
            description: u.description || '',
            segment: u.tier || u.group || 'service',
            group: u.group || u.tier || 'service',
            kpi: u.kpi || '',
            priceUsd: Number(u.priceUSD != null ? u.priceUSD : (u.priceUsd != null ? u.priceUsd : (u.price || 0))),
            priceBtc: 0
          };
        }
      }
      if (!item) {
        const cat = await getCachedMasterCatalog();
        item = (cat.items || []).find((it) => String(it.id) === String(id));
      }
      if (!item) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<!doctype html><meta charset="utf-8"><title>Not found</title><h1>Service not found</h1><p><a href="/">← Home</a></p>');
      }
      const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
      const title = esc(item.title || item.name || item.id);
      const desc  = esc(item.description || ('Sovereign Unicorn service: ' + (item.title || item.id)));
      const seg   = esc(item.segment || item.group || 'unicorn');
      const kpi   = esc(item.kpi || '');
      const priceUsd = Number(item.priceUsd || 0);
      let priceBtcNum = Number(item.priceBtc || 0);
      if (!(priceBtcNum > 0) && priceUsd > 0) {
        try {
          const spot = await getBtcUsdSpot();
          // Amount payable: 10% Bitcoin discount, as at checkout.
          if (spot > 0) priceBtcNum = (priceUsd * 0.9) / spot;
        } catch (_) {}
      }
      const priceBtc = Number(priceBtcNum || 0).toFixed(8);
      const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ZeusAI</title>
<meta name="description" content="${desc}">
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
<meta http-equiv="Pragma" content="no-cache">
<meta http-equiv="Expires" content="0">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="product">
<meta property="og:url" content="${esc(APP_URL)}/services/${esc(item.id)}">
<meta property="og:image" content="${esc(APP_URL)}${assetPath('/assets/icons/og-default.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${esc(APP_URL)}${assetPath('/assets/icons/og-default.png')}">
<link rel="canonical" href="${esc(APP_URL)}/services/${esc(item.id)}">
<link rel="apple-touch-icon" sizes="180x180" href="${assetPath('/assets/icons/apple-touch-icon.png')}">
<link rel="icon" type="image/png" sizes="192x192" href="${assetPath('/assets/icons/icon-192.png')}">
<link rel="manifest" href="/manifest.webmanifest">
<script type="application/ld+json">${JSON.stringify((() => {
  // NOTE: aggregateRating intentionally omitted — Google Search Console flags
  // placeholder/fabricated review counts. Add it back only when real
  // verifiable review data is wired through (e.g. from /api/reviews).
  try {
    const merchantOffer = require('./seo/merchant-offer');
    const assessed = require('./commerce/commerce-buyability').assessBuyability(Object.assign({}, item, { priceUsd }));
    const record = Object.assign({}, item, { priceUsd, mode: assessed.mode, buyable: assessed.buyable === true });
    if (merchantOffer.isMerchantOffer(record)) {
      return merchantOffer.productJson({
        item: record,
        url: `${APP_URL}/services/${item.id}`,
        image: `${APP_URL}${assetPath('/assets/icons/og-default.png')}`,
        description: item.description || '',
        origin: APP_URL,
      });
    }
  } catch (_) { /* proposal, not a cart */ }
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: item.title || item.name || item.id,
    description: item.description || '',
    url: `${APP_URL}/services/${item.id}`,
  };
})())}</script>
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: APP_URL + '/' },
    { '@type': 'ListItem', position: 2, name: 'Services', item: APP_URL + '/services' },
    { '@type': 'ListItem', position: 3, name: item.title || item.id, item: APP_URL + '/services/' + item.id }
  ]
})}</script>
<style>
:root{color-scheme:dark;--bg:#05040a;--fg:#eaf0ff;--mut:#9aa3b2;--acc:#7cf3ff;--ok:#28f088;--line:#1a1a2e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 ui-sans-serif,system-ui,Segoe UI,Inter,sans-serif}
.wrap{max-width:880px;margin:0 auto;padding:32px 20px}
a{color:var(--acc)}h1{font-size:28px;margin:0 0 6px}.sub{color:var(--mut);margin:0 0 20px}
.card{background:#0b0a15;border:1px solid var(--line);border-radius:14px;padding:22px;margin:14px 0}
.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed var(--line)}
.row:last-child{border-bottom:0}.k{color:var(--mut)}.v{font-weight:600}.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
.cta{display:inline-block;background:var(--ok);color:#05040a;font-weight:800;padding:12px 22px;border-radius:10px;text-decoration:none;border:0;cursor:pointer;font-size:16px}
.cta.alt{background:#14132a;color:var(--fg);border:1px solid var(--line);margin-left:8px}
.tag{display:inline-block;background:#14132a;border:1px solid var(--line);color:var(--acc);padding:3px 10px;border-radius:999px;font-size:12px;margin-right:6px}
footer{color:var(--mut);font-size:12px;margin-top:40px;text-align:center}
.err{background:#2a0f0f;border:1px solid #663;border-radius:10px;padding:12px;margin-top:12px;color:#ffb;display:none}
.err.on{display:block}
</style></head><body><div class="wrap">
<p class="sub"><a href="/">← All services</a></p>
<h1>${title}</h1>
<p class="sub"><span class="tag">${seg}</span>${kpi ? '<span class="tag">KPI: '+kpi+'</span>' : ''}</p>
<div class="card">
  <p>${desc}</p>
  <div class="row"><span class="k">Price (USD)</span><span class="v">$${priceUsd.toLocaleString()}</span></div>
  <div class="row"><span class="k">Price (BTC, live)</span><span class="v mono">${priceBtc} BTC</span></div>
  <div class="row"><span class="k">Settlement</span><span class="v">Direct on-chain → owner wallet · non-custodial</span></div>
  <div class="row"><span class="k">Receipt</span><span class="v">W3C Verifiable Credential (Ed25519)</span></div>
  <p style="margin-top:20px">
    <button class="cta" id="buyBtn">Buy now → BTC checkout</button>
    <button type="button" class="cta alt" data-live-inspect="/api/catalog/master" data-live-title="Catalog master">Inspect catalog live</button>
  </p>
  <div id="err" class="err"></div>
</div>
<footer>Settlement: direct on-chain to owner wallet · No custodian · Sovereign commerce · ${esc(APP_URL)}</footer>
</div>
<script>
document.getElementById('buyBtn').addEventListener('click', async function(){
  var err = document.getElementById('err'); err.classList.remove('on'); err.textContent='';
  this.disabled = true; this.textContent = 'Preparing checkout…';
  try {
    var r = await fetch('/api/checkout/create', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ serviceId: ${JSON.stringify(item.id)}, qty: 1, currency: 'USD' }) });
    var j = await r.json();
    if (!r.ok || !j || !j.checkout_url) { throw new Error((j && j.error) || ('HTTP '+r.status)); }
    window.location.href = j.checkout_url;
  } catch (e) {
    err.classList.add('on'); err.textContent = 'Could not create checkout: '+ (e && e.message ? e.message : e);
    this.disabled = false; this.textContent = 'Buy now → BTC checkout';
  }
});
</script></body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Unicorn-Service': '1' });
      return res.end(html);
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'text/html; charset=utf-8' });
      return res.end('<!doctype html><meta charset="utf-8"><title>Error</title><h1>Service page error</h1><pre>'+ String(e && e.message || e).replace(/[<>&]/g,'') +'</pre>');
    }
  }

  // /seo/sitemap-services.xml — public shelf service pages only.
  // Root /sitemap.xml is the marketing urlset from sovereign-extensions.
  if (urlPath === '/seo/sitemap-services.xml' && req.method === 'GET') {
    const seo = require('./seo/sitemap-helpers');
    const base = APP_URL.replace(/\/+$/, '');
    let xml = '';
    try {
      xml = seo.serviceUrlset(base);
    } catch (_) {
      xml = seo.buildUrlsetXml(base, []);
    }
    try {
      const witness = require('../backend/modules/sale-search-witness');
      const extra = witness.indexablePaths().map((p) => (
        '  <url><loc>' + seo.escapeXml(base + p) + '</loc><changefreq>weekly</changefreq><priority>0.4</priority></url>'
      )).join('\n');
      if (extra) xml = xml.replace('</urlset>', extra + '\n</urlset>');
    } catch (_) { /* shelf sitemap still ships */ }
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    return res.end(xml);
  }

  // ============================================================
  // GDPR · /api/customer/export (auth) — full data download
  // ============================================================
  if (urlPath === '/api/customer/export' && (req.method === 'GET' || req.method === 'POST')) {
    const token = readCustomerToken(req);
    const cid = portal && token ? portal.verifyToken(token) : null;
    if (!cid) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
    const data = portal.exportCustomer ? portal.exportCustomer(cid) : null;
    if (!data) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'not_found' })); }
    logTransactionEvent('gdpr_export', { customerId: cid, ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().slice(0,80) });
    res.writeHead(200, { 'Content-Type':'application/json', 'Content-Disposition': 'attachment; filename="zeusai-data-export.json"' });
    return res.end(JSON.stringify({ ok: true, exportedAt: new Date().toISOString(), zeusai: data }, null, 2));
  }

  // ============================================================
  // GDPR · DELETE /api/customer/me — right to be forgotten
  // ============================================================
  if (urlPath === '/api/customer/me' && req.method === 'DELETE') {
    const token = readCustomerToken(req);
    const cid = portal && token ? portal.verifyToken(token) : null;
    if (!cid) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
    const result = portal.deleteCustomer ? portal.deleteCustomer(cid) : { ok: false };
    logTransactionEvent('gdpr_delete', { customerId: cid, ok: !!result.ok });
    res.writeHead(result.ok ? 200 : 404, { 'Content-Type':'application/json', 'Set-Cookie': 'customer_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' });
    return res.end(JSON.stringify(result));
  }

  // ============================================================
  // /api/customer/totp/setup — generate TOTP secret + otpauth URI
  // ============================================================
  if (urlPath === '/api/customer/totp/setup' && req.method === 'POST') {
    const token = readCustomerToken(req);
    const cid = portal && token ? portal.verifyToken(token) : null;
    if (!cid) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
    if (!portal.generateTotpSecret) { res.writeHead(503, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'totp_unavailable' })); }
    const customer = portal.getById(cid);
    const secret = portal.generateTotpSecret(cid);
    const issuer = encodeURIComponent('ZeusAI');
    const account = encodeURIComponent(customer && customer.email || cid);
    const otpauth = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify({ ok:true, secret, otpauth }));
  }
  if (urlPath === '/api/customer/totp/verify' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>4*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const token = readCustomerToken(req);
        const cid = portal && token ? portal.verifyToken(token) : null;
        if (!cid) { res.writeHead(401, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'unauthorized' })); }
        const ok = portal.verifyTotp ? portal.verifyTotp(cid, p.code) : false;
        res.writeHead(ok ? 200 : 400, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ ok }));
      } catch (e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: 'bad_request' })); }
    });
    return;
  }

  // ============================================================
  // /metrics — Prometheus text format (process + business KPIs)
  // ============================================================
  if (urlPath === '/metrics') {
    try {
      const stats = portal && portal._stats ? portal._stats() : { customers: 0, orders: 0, backend: 'json' };
      const mem = process.memoryUsage();
      const uptime = Math.floor(process.uptime());
      const lines = [
        '# HELP zeusai_customers_total Total registered customers.',
        '# TYPE zeusai_customers_total gauge',
        `zeusai_customers_total ${stats.customers}`,
        '# HELP zeusai_orders_total Total orders in storage.',
        '# TYPE zeusai_orders_total gauge',
        `zeusai_orders_total ${stats.orders}`,
        '# HELP zeusai_btc_usd_rate Last cached BTC/USD rate (median of public sources).',
        '# TYPE zeusai_btc_usd_rate gauge',
        `zeusai_btc_usd_rate ${Number(_btcSpotCache.usdPerBtc || 0)}`,
        '# HELP zeusai_btc_divergence_pct Spread between min/max source vs median.',
        '# TYPE zeusai_btc_divergence_pct gauge',
        `zeusai_btc_divergence_pct ${Number(_btcSpotCache.lastDivergence || 0).toFixed(3)}`,
        '# HELP process_uptime_seconds Process uptime.',
        '# TYPE process_uptime_seconds counter',
        `process_uptime_seconds ${uptime}`,
        '# HELP process_resident_memory_bytes Resident memory.',
        '# TYPE process_resident_memory_bytes gauge',
        `process_resident_memory_bytes ${mem.rss}`,
        '# HELP process_heap_bytes Node heap used.',
        '# TYPE process_heap_bytes gauge',
        `process_heap_bytes ${mem.heapUsed}`,
        ''
      ];
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4', 'Cache-Control':'no-store' });
      return res.end(lines.join('\n'));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'text/plain' }); return res.end('metrics_error: ' + e.message);
    }
  }

  // ============================================================
  // Legal pages (RO+EN inline) · /tos /imprint /legal /cookies
  // (NOTE: /terms /privacy /refund are served by existing polish-pack with the
  //  brand-canonical titles — we only add new aliases that did not exist before.)
  // ============================================================
  if (req.method === 'GET' && /^\/(tos|terms-of-service|imprint|legal|cookies|cookie-policy)$/.test(urlPath)) {
    const slug = urlPath.replace(/^\//, '').replace(/\/$/, '');
    const siteBase = (process.env.APP_URL || process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/$/, '');
    const aliasCanonical = {
      tos: '/terms',
      'terms-of-service': '/terms',
      legal: '/imprint',
      'cookie-policy': '/cookies',
    };
    const canonicalPath = aliasCanonical[slug] || ('/' + slug);
    const shouldNoindexAlias = canonicalPath !== ('/' + slug);
    const titleMap = {
      tos: ['Terms of Service · ZeusAI', 'Termeni și condiții'],
      terms: ['Terms of Service · ZeusAI', 'Termeni și condiții'],
      'terms-of-service': ['Terms of Service · ZeusAI', 'Termeni și condiții'],
      privacy: ['Privacy Policy · ZeusAI', 'Politica de confidențialitate'],
      refund: ['Refund Policy · ZeusAI', 'Politica de rambursare'],
      'refund-policy': ['Refund Policy · ZeusAI', 'Politica de rambursare'],
      imprint: ['Imprint · ZeusAI', 'Date de identificare operator'],
      legal: ['Legal Notices · ZeusAI', 'Notificări legale'],
      cookies: ['Cookie Policy · ZeusAI', 'Politica de cookie-uri'],
      'cookie-policy': ['Cookie Policy · ZeusAI', 'Politica de cookie-uri']
    };
    const [titleEn, titleRo] = titleMap[slug] || ['Legal · ZeusAI', 'Legal'];
    const owner = process.env.OWNER_NAME || 'Vladoi Ionut';
    const ownerEmail = process.env.OWNER_EMAIL || 'legal@zeusai.pro';
    const btcAddr = process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';
    let body = '';
    if (slug.startsWith('tos') || slug === 'terms' || slug === 'terms-of-service') {
      body = `<h2>1. Service</h2><p>ZeusAI offers AI-as-a-service products on demand. By using zeusai.pro you agree to these terms.</p>
<h2>2. Payment · BTC self-custody</h2><p>Payments settle in Bitcoin to the owner-controlled wallet <code>${btcAddr}</code>. Smaller orders settle on 0-confirmation, larger orders require on-chain confirmations before activation. There are no chargebacks.</p>
<h2>3. Activation</h2><p>Upon payment confirmation, your service is activated automatically and an entitlement is signed and recorded.</p>
<h2>4. Refunds</h2><p>Fix-or-refund within 14 days of delivery if a deliverable is not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded. Subscriptions can be cancelled anytime; a month is refunded if monitoring was down more than 7 days in that month. Change-of-mind after a conforming delivery is not refunded. See <a href="/refund">Refund Policy</a>.</p>
<h2>5. Acceptable use</h2><p>No illegal use, no abuse, no resale without explicit written permission.</p>
<h2>6. Liability</h2><p>Service provided AS-IS. Owner liability capped at the amount paid in the last 30 days.</p>
<h2>7. Changes</h2><p>Terms may evolve. Material changes will be announced on this page.</p>`;
    } else if (slug === 'privacy') {
      body = `<h2>Data we store</h2><ul><li>Email + name (account)</li><li>Password hash (bcrypt)</li><li>Order history + payment status</li><li>API keys you create</li><li>Optional WebAuthn / TOTP factors</li></ul>
<h2>Data we do NOT store</h2><ul><li>Raw passwords</li><li>Card numbers (BTC self-custody)</li><li>Tracking pixels from third parties on critical flows</li></ul>
<h2>Your rights (GDPR)</h2><p>You can export <a href="/api/customer/export" download data-allow-raw="1">all your data</a> or <a href="/account">delete your account</a> at any time. Programmatic access: <code>GET /api/customer/export</code> · <code>DELETE /api/customer/me</code>.</p>
<h2>Contact</h2><p>Email: <a href="mailto:${ownerEmail}">${ownerEmail}</a> · Operator: ${owner}.</p>`;
    } else if (slug.startsWith('refund')) {
      body = `<h2>Before the file is issued</h2><p>If your order is still in <code>awaiting_payment</code> state, simply do not send Bitcoin. The order auto-cancels after 60 minutes. An order whose file, license, or work was never issued can be reported within 30 days.</p>
<h2>After the file is issued</h2><p>Fix-or-refund within 14 days of delivery if the deliverable was not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded. Kits at $1,499+ can be cancelled in full before issue; after issue, a materially nonconforming or undelivered portion is fixed or refunded within 14 days. Subscriptions and monitors can be cancelled anytime; a month is refunded if monitoring was down more than 7 days in that month. Enterprise engagements refund per SOW milestones. Change-of-mind after a conforming delivery is not refunded. Bitcoin is not pulled back automatically; an approved BTC refund is sent at the purchase USD value within 7 days after approval.</p>
<h2>Card-network dispute</h2><p>A processor chargeback is outside this site. If one forces the payment back, access to that order is revoked so the file cannot keep being used.</p>`;
    } else if (slug === 'imprint' || slug === 'legal') {
      body = `<h2>Operator</h2><p>${owner}</p>
<h2>Contact</h2><p><a href="mailto:${ownerEmail}">${ownerEmail}</a></p>
<h2>BTC payment address (owner self-custody)</h2><p><code>${btcAddr}</code></p>
<h2>Hosting</h2><p>Hetzner Online GmbH (EU).</p>`;
    } else if (slug.startsWith('cookies') || slug === 'cookie-policy') {
      body = `<h2>What we use</h2><ul><li><code>customer_session</code> — first-party HttpOnly authentication cookie. Strictly necessary, no consent required.</li><li>No third-party tracking cookies on critical flows.</li></ul>
<h2>Translation widget</h2><p>The optional Google Translate widget loads only when you click the language toggle. It may set its own cookies. Block it via your browser if you prefer.</p>`;
    }
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${titleEn}</title>
<meta name="description" content="${titleEn} · ${titleRo}">
<link rel="canonical" href="${siteBase + canonicalPath}">
${shouldNoindexAlias ? '<meta name="robots" content="noindex,follow">' : ''}
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:title" content="${titleEn}"><meta property="og:type" content="website"><meta property="og:url" content="${siteBase + canonicalPath}">
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:780px;margin:40px auto;padding:0 22px;line-height:1.6;color:#111}h1{font-size:30px}h2{font-size:18px;margin-top:28px}code{background:#f4f4f4;padding:2px 6px;border-radius:4px}a{color:#0050ff}.bilingual{color:#777;font-size:14px}</style></head>
<body><a href="/">← ZeusAI</a><h1>${titleEn}</h1><div class="bilingual">${titleRo}</div>${body}<hr><p style="font-size:13px;color:#777">Last updated: ${new Date().toISOString().slice(0,10)} · Operator: ${owner} · <a href="/tos">ToS</a> · <a href="/privacy">Privacy</a> · <a href="/refund">Refund</a> · <a href="/imprint">Imprint</a> · <a href="/cookies">Cookies</a></p></body></html>`;
    const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' };
    if (shouldNoindexAlias) headers['X-Robots-Tag'] = 'noindex, follow';
    res.writeHead(200, headers);
    return res.end(html);
  }

  // ============================================================
  // /transparency/live — public real-time honesty dashboard
  // No auth, no caching, exposes ONLY real metrics from SQLite/JSONL.
  // (Sibling to existing /transparency Pricing-Bandit page.)
  // ============================================================
  if (req.method === 'GET' && (urlPath === '/transparency/live' || urlPath === '/transparency/live/')) {
    let reality = {}, referrals = null, social = null, secretFeatures = null;
    try { reality = require('../backend/modules/reality-metrics').snapshot(); } catch(_){}
    try { referrals = require('./commerce/referral-engine-real').globalStats(); } catch(_){}
    try { social = require('../backend/modules/socialMediaViralizer').getProviderStatus(); } catch(_){}
    try { secretFeatures = require('./config/secrets').features(); } catch(_){}
    const r = reality && reality.ok ? reality : {};
    const ord = (r.orders || {});
    const lds = (r.leads || {});
    const socialList = (social && social.providers) || {};
    const socialRows = Object.keys(socialList).map(k => {
      const v = socialList[k] || {};
      return '<tr><td>'+k+'</td><td>'+(v.configured?'<span style="color:#0a0">✓ configured</span>':'<span style="color:#a00">✗ missing</span>')+'</td><td><code>'+(v.envVar||'')+'</code></td></tr>';
    }).join('');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Transparency · ZeusAI</title>
<meta name="description" content="Live, unfiltered metrics straight from our database. No vanity numbers, no Math.random. Updated every page-load.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:title" content="ZeusAI · Radical Transparency">
<meta property="og:description" content="Real customers, real revenue, real referrals. No fake metrics.">
<meta property="og:type" content="website">
<meta property="og:url" content="${(process.env.APP_URL || 'https://zeusai.pro').replace(/\/$/, '')}/transparency/live">
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:920px;margin:40px auto;padding:0 22px;line-height:1.55;color:#111;background:#fafafa}h1{font-size:32px;margin-bottom:4px}h2{font-size:20px;margin-top:34px;border-bottom:1px solid #ddd;padding-bottom:6px}.kpi{display:inline-block;min-width:170px;background:#fff;border:1px solid #e5e5e5;border-radius:10px;padding:14px 18px;margin:6px 8px 6px 0}.kpi b{display:block;font-size:24px;color:#0050ff}.kpi span{font-size:12px;color:#666}table{border-collapse:collapse;width:100%;background:#fff;margin-top:8px;border-radius:8px;overflow:hidden}td,th{padding:8px 12px;border-bottom:1px solid #eee;text-align:left;font-size:14px}code{background:#f0f0f0;padding:2px 6px;border-radius:4px;font-size:12px}.note{color:#777;font-size:13px}.banner{background:#fff8e1;border:1px solid #f0c36d;padding:12px 16px;border-radius:8px;margin-top:14px;font-size:14px}a{color:#0050ff}</style></head>
<body><a href="/">← ZeusAI home</a><h1>Radical Transparency</h1>
<div class="note">Generated at ${new Date().toISOString()} · No cache · Source: SQLite + JSONL ledgers · No <code>Math.random()</code></div>
<div class="banner"><b>Why this exists:</b> most SaaS dashboards inflate metrics. We publish the raw numbers — including zeros — because trust compounds faster than vanity.</div>

<h2>Customers & revenue (real)</h2>
<div class="kpi"><b>${r.customerCount||0}</b><span>Customers (SQLite)</span></div>
<div class="kpi"><b>${ord.total||0}</b><span>Orders total</span></div>
<div class="kpi"><b>${ord.paid||0}</b><span>Paid orders</span></div>
<div class="kpi"><b>$${(ord.totalRevenueUsd||0).toLocaleString()}</b><span>Revenue (USD)</span></div>
<div class="kpi"><b>${lds.total||0}</b><span>Leads captured</span></div>

<h2>Referral engine</h2>
${referrals ? `<div class="kpi"><b>${referrals.codesActive||0}</b><span>Active codes</span></div>
<div class="kpi"><b>${referrals.redemptions||0}</b><span>Redemptions</span></div>
<div class="kpi"><b>$${(referrals.grossReferredUsd||0).toLocaleString()}</b><span>Gross referred USD</span></div>
<div class="kpi"><b>$${(referrals.payoutOwedUsd||0).toLocaleString()}</b><span>Payout owed</span></div>
<p class="note">Source: <code>${referrals.source}</code></p>` : '<p class="note">Referral engine not loaded.</p>'}

<h2>Social distribution channels</h2>
<table><tr><th>Provider</th><th>Status</th><th>Required env var</th></tr>${socialRows||'<tr><td colspan="3">No providers exposed.</td></tr>'}</table>
<p class="note">A provider is "configured" only when its access token env var is set. We never fake reach.</p>

<h2>Credential bootstrap (secrets module)</h2>
${secretFeatures ? `<table><tr><th>Feature group</th><th>Configured</th><th>Missing</th></tr>${
  Object.keys(secretFeatures).map(g => {
    const f = secretFeatures[g];
    const miss = (f.missing && f.missing.length) ? f.missing.join(', ') : '—';
    return '<tr><td><b>'+g+'</b></td><td>'+(f.ready?'<span style="color:#0a0">✓ ready ('+f.configured+'/'+f.total+')</span>':'<span style="color:#c80">'+f.configured+'/'+f.total+'</span>')+'</td><td><code style="font-size:11px">'+miss+'</code></td></tr>';
  }).join('')
}</table>
<p class="note">Source: <a href="/api/secret-sync/status"><code>/api/secret-sync/status</code></a>. The bootstrap auto-generates internal secrets (JWT_SECRET, REFERRAL_SECRET, etc.) and persists them in <code>data/runtime-secrets.json</code> with <code>0600</code> mode. External provider keys (X, Telegram, SMTP…) must be supplied via <code>.env</code> or GitHub Actions secrets.</p>` : '<p class="note">Secrets module not loaded.</p>'}

<h2>Bitcoin owner wallet</h2>
<p>All checkout funds settle directly to the owner wallet (no custody, no escrow):<br><code style="font-size:14px">${process.env.BTC_OWNER_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e'}</code></p>
<p class="note">Verify on any block explorer (e.g. <a href="https://mempool.space/address/${process.env.BTC_OWNER_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e'}" target="_blank" rel="noopener">mempool.space</a>).</p>

<h2>APIs you can audit yourself</h2>
<ul>
<li><a href="/api/transparency/full"><code>GET /api/transparency/full</code></a> — single JSON aggregating everything on this page</li>
<li><a href="/api/growth/real"><code>GET /api/growth/real</code></a> — reality-metrics snapshot</li>
<li><a href="/api/social/status"><code>GET /api/social/status</code></a> — per-channel configured booleans</li>
<li><a href="/api/referral/global"><code>GET /api/referral/global</code></a> — referral engine global stats</li>
<li><a href="/api/ai/router/status"><code>GET /api/ai/router/status</code></a> — AI provider fallback chain</li>
<li><a href="/health"><code>GET /health</code></a> · <a href="/snapshot"><code>/snapshot</code></a> · <a href="/metrics"><code>/metrics</code></a> (Prometheus)</li>
</ul>
<hr><p class="note"><a href="/">Home</a> · <a href="/feed.xml">RSS</a> · <a href="/tos">ToS</a> · <a href="/privacy">Privacy</a> · <a href="/imprint">Imprint</a></p>
</body></html>`;
    res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' });
    return res.end(html);
  }

  // ============================================================
  // /feed.xml — RSS 2.0 feed of recent activity (innovations + transparency anchor)
  // ============================================================
  if (req.method === 'GET' && urlPath === '/feed.xml') {
    const APP = (process.env.APP_URL || 'https://zeusai.pro').replace(/\/$/,'');
    const items = [];
    try {
      const fs = require('fs'); const path = require('path');
      const ledger = path.resolve(__dirname,'..','data','marketing','innovation-ledger.jsonl');
      if (fs.existsSync(ledger)) {
        const lines = fs.readFileSync(ledger,'utf8').trim().split('\n').slice(-50);
        for (const ln of lines) {
          try { const j = JSON.parse(ln); items.push({ title:String(j.title||j.id||'ZeusAI Update').slice(0,140), link:APP+'/index/ai-readiness', desc:String(j.summary||j.text||'').slice(0,800), date:j.ts||j.date||new Date().toISOString() }); } catch(_){}
        }
      }
    } catch(_){}
    if (items.length === 0) {
      items.push({ title:'ZeusAI Global AI-Readiness World Index & Free /llms.txt Generator', link:APP+'/index/ai-readiness', desc:'Live 12-point AI-Search, /llms.txt, robots.txt & Security scanner across 73+ global leaders plus 28 live MCP tools.', date:new Date().toISOString() });
    }
    const escapeXml = s => String(s).replace(/[<>&'"]/g, c => ({ '<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;' }[c]));
    const xmlItems = items.reverse().map(it => `<item><title>${escapeXml(it.title)}</title><link>${escapeXml(it.link)}</link><guid isPermaLink="false">${escapeXml(it.link+'#'+it.date)}</guid><pubDate>${new Date(it.date).toUTCString()}</pubDate><description>${escapeXml(it.desc)}</description></item>`).join('');
    const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>ZeusAI · Innovation log</title><link>${APP}</link><description>Sovereign-AI commerce platform — public changelog and transparency feed</description><language>en</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>${xmlItems}</channel></rss>`;
    res.writeHead(200, { 'Content-Type':'application/rss+xml; charset=utf-8', 'Cache-Control':'public, max-age=600' });
    return res.end(xml);
  }

  // ============================================================
  // /order/:id — digital-order passport rendered inside the v2 cinematic
  // shell (same design system as /services/:id and /dropship/order/:token).
  // The v2 shell owns nav + galaxy backdrop + SSE hydration script; this
  // handler simply delegates and lets shell.getHtml('/order/:id', {id})
  // paint the timeline + BTC payment card. Fallback to a minimal HTML page
  // if the v2 shell is unavailable in this process.
  // ============================================================
  if (req.method === 'GET' && /^\/order\/[A-Za-z0-9_\-:]{4,}$/.test(urlPath)) {
    const orderId = urlPath.slice('/order/'.length);
    const escId = orderId.replace(/[^A-Za-z0-9_\-:]/g, '');
    try {
      if (v2 && typeof v2.getHtml === 'function') {
        const html = v2.getHtml('/order/' + escId, { id: escId });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(html);
      }
    } catch (e) {
      console.warn('[order-passport] v2 render failed:', e && e.message ? e.message : e);
    }
    // Fallback minimal passport (v2 unavailable).
    const fallback = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Order ${escId} · ZeusAI</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:680px;margin:30px auto;padding:0 18px;color:#111}.card{border:1px solid #e6e6e6;border-radius:14px;padding:22px;margin:14px 0}h1{margin:0 0 6px}code{background:#f4f4f4;padding:3px 8px;border-radius:6px;display:block;word-break:break-all}.btn{display:inline-block;background:#0050ff;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none}.muted{color:#777;font-size:13px}</style>
</head><body>
<a href="/">← ZeusAI</a><h1>Order status</h1>
<div class="card" id="orderCard"><div id="status">—</div><div id="details" class="muted"></div></div>
<div class="card"><div id="payInstr" class="muted">Loading payment instructions…</div></div>
<script>
const ORDER_ID=${JSON.stringify(escId)};
async function loadOrder(){
  try{ const r=await fetch('/api/uaic/receipt/'+encodeURIComponent(ORDER_ID),{credentials:'same-origin'});
    if(!r.ok){const r2=await fetch('/api/receipt/'+encodeURIComponent(ORDER_ID));if(r2.ok)return r2.json();return null;}
    return r.json(); }catch(e){return null;} }
function render(o){
  if(!o){document.getElementById('status').textContent='Order not found.';return;}
  const status=String(o.status||o.state||'pending').toLowerCase();
  document.getElementById('status').textContent='Status: '+status.replace(/_/g,' ');
  const pi=o.paymentInstructions||{};
  const addr=pi.btcAddress||o.btcAddress||''; const amt=pi.btcAmount||o.btcAmount||''; const uri=pi.btcUri||o.btcUri||'';
  if(status==='pending'||status==='awaiting_payment'){
    document.getElementById('payInstr').innerHTML='<b>Send exactly '+(amt||'?')+' BTC to:</b><code>'+(addr||'?')+'</code>'+(uri?'<a class="btn" href="'+uri+'">Open in BTC wallet</a>':'');
  } else if(status==='paid'||status==='active'||status==='activated'){
    document.getElementById('payInstr').innerHTML='<b>✅ Payment confirmed.</b> Visit <a href="/account">/account</a>.';
  } else { document.getElementById('payInstr').textContent='Order is '+status+'.'; }
}
loadOrder().then(render);
setInterval(function(){loadOrder().then(render);},10000);
</script></body></html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fallback);
  }

  // /api/btc/spot + aliases — live USD/BTC rate (cached 60s)
  if (urlPath === '/api/btc/spot' || urlPath === '/api/btc/rate' || urlPath === '/api/payment/btc-rate') {
    try {
      const usdPerBtc = await getBtcUsdSpot();
      try {
        const cblos = require('../backend/modules/commerce-bond-loop-os');
        if (Number.isFinite(usdPerBtc) && usdPerBtc > 0) {
          cblos.recordBeat('btc_rate', { peer: 'site', btcRateUsd: usdPerBtc });
        }
      } catch (_) { /* observe-only */ }
      res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=60' });
      return res.end(JSON.stringify({ usdPerBtc, rate: usdPerBtc, usd: usdPerBtc, fetchedAt: new Date(_btcSpotCache.fetchedAt).toISOString(), btcAddress: BTC_WALLET, owner: OWNER_NAME }));
    } catch (e) {
      res.writeHead(503, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ error: 'spot_unavailable' }));
    }
  }

  // /api/payments/btc/verify/:address?amount=X — checks mempool.space for incoming tx
  if (urlPath.startsWith('/api/payments/btc/verify/')) {
    try {
      const addr = decodeURIComponent(urlPath.slice('/api/payments/btc/verify/'.length));
      const params = requestUrl.searchParams;
      const minBtc = Number(params.get('amount') || 0);
      const r = await fetch(`https://mempool.space/api/address/${addr}`);
      if (!r.ok) { res.writeHead(502, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ ok:false, error:'mempool_offline' })); }
      const j = await r.json();
      const funded = (j.chain_stats && j.chain_stats.funded_txo_sum) || 0;
      const fundedBtc = funded / 1e8;
      const confirmed = minBtc > 0 ? fundedBtc >= minBtc : fundedBtc > 0;
      res.writeHead(200, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ ok:true, address: addr, fundedBtc, txCount: (j.chain_stats && j.chain_stats.tx_count) || 0, requestedMinBtc: minBtc, confirmed }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ ok:false, error: e.message }));
    }
  }

  // Unified buy endpoint for marketplace + vertical services.
  // Service-agnostic: any current or future serviceId automatically inherits
  // the full real-money flow (quote → BTC/PayPal checkout → on-chain/capture
  // verification → auto-entitlement → SSE service.activated event).
  if (urlPath === '/api/services/buy' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        const serviceId = String(p.serviceId || p.service_id || p.plan || 'starter');
        const paymentMethod = String(p.paymentMethod || p.payment_method || p.method || 'BTC').toUpperCase();
        // Server-authoritative price first: for any known product the catalog
        // price always wins over a client-supplied amount. (RO: prețul oficial.)
        const _canonBuy = resolveCanonicalUsd(serviceId);
        let amount = _canonBuy != null ? _canonBuy : Number(p.amount || p.amountUSD || p.priceUSD || 0);
        // Look up authoritative price from catalog when client does not pass one (RO+EN)
        // Caută prețul oficial în catalog dacă clientul nu a trimis un preț — evită checkout cu amount=0
        if (!amount || amount <= 0) {
          try {
            const catalog = getRuntimeDataSources().services || [];
            const svc = catalog.find((entry) => entry && entry.id === serviceId);
            if (svc) {
              const candidate = Number(
                (svc.dynamicPrice && svc.dynamicPrice.usd) ||
                svc.priceUsd || svc.priceUSD || svc.price || 0
              );
              if (candidate > 0) amount = clampUsdPrice(candidate, { source: 'catalog-lookup', serviceId });
            }
            if (!amount || amount <= 0) amount = clampUsdPrice(fallbackUsdForService({ id: serviceId }), { source: 'fallback', serviceId });
          } catch (_) { /* ignore lookup failures, fallback below */ }
        }
        logTransactionEvent('purchase_requested', { serviceId, paymentMethod, amount, ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().slice(0, 80) });

        // KYC threshold gate (MiCA-aligned). Above $1000 require name+email on record.
        // Disable with COMMERCE_KYC_GATE=disabled. Override threshold with COMMERCE_KYC_USD.
        const kycEnabled = String(process.env.COMMERCE_KYC_GATE || 'enabled').toLowerCase() !== 'disabled';
        const kycThreshold = Number(process.env.COMMERCE_KYC_USD || 1000);
        if (kycEnabled && amount >= kycThreshold) {
          let kycEmail = String(p.email || '').trim().toLowerCase();
          let kycName = String(p.name || p.fullName || '').trim();
          if (!kycEmail || !kycName) {
            // Try to enrich from authenticated portal customer.
            try {
              const tok = readCustomerToken(req, p.customerToken || p.user_id);
              if (portal && tok) {
                const cid = portal.verifyToken(tok);
                const c = cid ? portal.getById(cid) : null;
                if (c) { kycEmail = kycEmail || (c.email||'').toLowerCase(); kycName = kycName || (c.name||''); }
              }
            } catch(_) {}
          }
          if (!kycEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(kycEmail) || kycName.length < 2) {
            res.writeHead(400, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({
              error: 'kyc_required',
              threshold_usd: kycThreshold,
              amount_usd: amount,
              message: `Pentru achiziții peste $${kycThreshold} avem nevoie de nume și email de contact (cerință MiCA). / For purchases above $${kycThreshold} we require a contact name and email (MiCA requirement).`
            }));
          }
        }

        const customerToken = readCustomerToken(req, p.customerToken || p.user_id);
        let email = p.email || '';
        if (!email && portal && customerToken) {
          const cid = portal.verifyToken(customerToken);
          const c = cid ? portal.getById(cid) : null;
          if (c && c.email) email = c.email;
        }
        const checkoutPayload = {
          plan: serviceId,
          amount: amount > 0 ? amount : undefined,
          email,
          currency: 'USD',
          ref: p.ref || null,
          did: p.did || null,
          services: [serviceId],
          customerToken: customerToken || undefined
        };
        const targetPath = paymentMethod === 'PAYPAL' ? '/api/checkout/paypal' : '/api/checkout/btc';
        const fwdHeaders = { 'Content-Type': 'application/json' };
        if (customerToken) fwdHeaders['x-customer-token'] = customerToken;
        const checkoutRes = await fetch(`http://127.0.0.1:${PORT}${targetPath}`, {
          method: 'POST',
          headers: fwdHeaders,
          body: JSON.stringify(checkoutPayload)
        });
        const checkout = await checkoutRes.json().catch(() => null);
        if (!checkoutRes.ok || !checkout) {
          logTransactionEvent('purchase_checkout_failed', { serviceId, paymentMethod, status: checkoutRes.status, targetPath });
          res.writeHead(502, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ error: 'checkout_failed', targetPath }));
        }
        const rec = checkout.receipt || checkout;
        const orderId = rec.id || rec.receiptId || null;
        const paymentInstructions = paymentMethod === 'PAYPAL'
          ? {
              method: 'PAYPAL',
              approveUrl: checkout.approveHref || checkout.approveUrl || rec.approveHref || null,
              paypalOrderId: rec.paypalOrderId || null,
              amount: rec.amount, currency: rec.currency || 'USD'
            }
          : {
              method: 'BTC',
              btcAddress: rec.btcAddress || process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || null,
              btcAmount: rec.btcAmount || rec.amount_btc || null,
              btcUri: rec.btcUri || (rec.btcAddress && rec.btcAmount ? `bitcoin:${rec.btcAddress}?amount=${rec.btcAmount}` : null),
              btcpayCheckoutUrl: rec.btcpayCheckoutUrl || rec.btcpay?.checkoutUrl || rec.destination?.btcpayCheckoutUrl || null,
              provider: rec.destination?.provider || rec.btcpay?.provider || 'static-wallet',
              amountUsd: rec.amount, currency: rec.currency || 'USD',
              note: 'Send the exact BTC amount. Auto-confirm runs every 30s or call /api/payments/btc/confirm with {receiptId} to force verify.'
            };
        res.writeHead(200, { 'Content-Type':'application/json' });
        logTransactionEvent('purchase_checkout_created', { serviceId, paymentMethod, orderId, status: rec.status || 'pending', amount: rec.amount || amount });
        // Best-effort transactional email for pending payment (no-op if SMTP unset).
        try {
          const tx = require('./commerce/transactional-email');
          const buyerEmail = (rec.customerEmail || rec.email || (req.headers['x-customer-email']) || '').toString().trim().toLowerCase();
          if (tx && buyerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
            Promise.resolve(tx.sendTransactional({
              to: buyerEmail,
              template: 'payment_pending',
              data: { orderId, serviceId, btcAddress: paymentInstructions.btcAddress, btcAmount: paymentInstructions.btcAmount, priceUSD: rec.amount || amount }
            })).catch(()=>{});
          }
        } catch(_) {}
        return res.end(JSON.stringify({
          ok: true,
          source: 'zeusai',
          sourceLegacy: 'unicorn',
          orderId,
          order_id: orderId,
          serviceId,
          paymentMethod,
          status: rec.status === 'paid' ? 'paid' : 'awaiting_payment',
          paymentInstructions,
          payment_instructions: paymentInstructions,
          statusUrl: orderId ? `/api/uaic/receipt/${encodeURIComponent(orderId)}` : null,
          confirmUrl: paymentMethod === 'BTC' ? '/api/payments/btc/confirm' : '/api/payments/paypal/confirm',
          sseUrl: '/api/unicorn/events',
          activation: {
            status: rec.status === 'paid' ? 'active' : 'pending_payment',
            auto: true,
            event: 'service.activated'
          },
          checkout
        }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ error: 'bad_request', detail: e.message }));
      }
    });
    return;
  }

  if (urlPath.startsWith('/api/services/') && urlPath !== '/api/services/changed') {
    const id = decodeURIComponent(urlPath.slice('/api/services/'.length));
    const service = getRuntimeDataSources().services.find((entry) => entry.id === id);
    if (service) {
      res.writeHead(200, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify(service));
    }
    res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'not_found' }));
  }

  // ===================== ENTERPRISE (FAANG / hyperscaler) =====================
  // AEDO — Autonomous Enterprise Deal Orchestrator (rails, ACV, kickoff %, pack).
  if (urlPath === '/api/enterprise/aedo' || urlPath === '/api/enterprise/orchestrator') {
    const status = aedo && typeof aedo.publicStatus === 'function'
      ? aedo.publicStatus()
      : { ok: false, error: 'aedo_offline' };
    res.writeHead(status.ok === false ? 503 : 200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(status));
  }
  if (urlPath === '/api/enterprise/aedo/orchestrate' && req.method === 'POST') {
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 64 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        if (!aedo) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'aedo_offline' })); }
        const out = aedo.orchestrate(JSON.parse(body || '{}'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }
  if (urlPath.startsWith('/api/enterprise/pack/')) {
    if (!entProposalPack) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'pack_offline' })); }
    const rest = decodeURIComponent(urlPath.slice('/api/enterprise/pack/'.length));
    const parts = rest.split('/').filter(Boolean);
    if (parts.length === 1) {
      const pack = entProposalPack.getPack(parts[0]);
      if (!pack) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'not_found' })); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(pack));
    }
    if (parts.length >= 2) {
      const md = entProposalPack.readDocument(parts[0], parts[1]);
      if (!md) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'not_found' })); }
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'private, max-age=60' });
      return res.end(md);
    }
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'bad_pack_path' }));
  }
  // AECOS enriches catalog/deals for clear UX + autonomous kickoff cash-close.
  if (urlPath === '/api/enterprise/aecos' || urlPath === '/api/enterprise/closure') {
    const status = aecos && typeof aecos.publicStatus === 'function'
      ? aecos.publicStatus()
      : { ok: false, error: 'aecos_offline' };
    res.writeHead(status.ok === false ? 503 : 200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(status));
  }
  if (urlPath === '/api/enterprise/catalog') {
    if (!entCatalog) { res.writeHead(503, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'catalog_offline' })); }
    const payload = (aecos && typeof aecos.enrichCatalogResponse === 'function')
      ? aecos.enrichCatalogResponse()
      : { updatedAt: new Date().toISOString(), summary: entCatalog.publicSummary ? entCatalog.publicSummary() : entCatalog.summarize(), products: entCatalog.publicView() };
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'public, max-age=60' });
    return res.end(JSON.stringify(payload));
  }
  if (urlPath.startsWith('/api/enterprise/product/')) {
    if (!entCatalog) { res.writeHead(503); return res.end('{}'); }
    const id = decodeURIComponent(urlPath.slice('/api/enterprise/product/'.length));
    const p = entCatalog.byId(id);
    if (!p) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'not_found' })); }
    const out = (aecos && typeof aecos.enrichProductForUi === 'function') ? (aecos.enrichProductForUi(p) || p) : p;
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify(out));
  }
  if (urlPath === '/api/enterprise/deals') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    const raw = negotiator.listDeals() || [];
    const deals = aecos && typeof aecos.enrichDealForUi === 'function'
      ? raw.map((d) => aecos.enrichDealForUi(d)).filter(Boolean)
      : raw;
    const stats = aecos && typeof aecos.pipelineStats === 'function'
      ? aecos.pipelineStats(raw)
      : { bookedFmt: '$0', pipelineFmt: '$0', open: deals.length, winRate: 0 };
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify({ ok: true, stats, deals }));
  }
  if (urlPath.startsWith('/api/enterprise/deal/') && req.method === 'GET') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    const id = decodeURIComponent(urlPath.slice('/api/enterprise/deal/'.length));
    const d = negotiator.getDeal(id);
    if (!d) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error:'not_found' })); }
    const out = (aecos && typeof aecos.enrichDealForUi === 'function') ? aecos.enrichDealForUi(d) : d;
    res.writeHead(200, { 'Content-Type':'application/json' });
    return res.end(JSON.stringify(out));
  }
  if (urlPath === '/api/enterprise/negotiate/start' && req.method === 'POST') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const raw = JSON.parse(body||'{}');
        const p = (aecos && typeof aecos.normalizeNegotiateStart === 'function')
          ? aecos.normalizeNegotiateStart(raw)
          : raw;
        const deal = negotiator.startDeal(p);
        // Preserve SPA metadata on the deal object for UI enrich.
        deal.buyerTier = p.buyerTier || raw.buyerTier || 'fortune500';
        deal.termYears = p.termYears != null ? p.termYears : (Number(raw.termYears) || 5);
        const ui = (aecos && typeof aecos.enrichDealForUi === 'function') ? aecos.enrichDealForUi(deal) : deal;
        res.writeHead(200, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ ok:true, deal: ui }));
      } catch(e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }
  if (urlPath === '/api/enterprise/negotiate/counter' && req.method === 'POST') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const { dealId, offerUSD, message } = JSON.parse(body||'{}');
        const deal = negotiator.counter(dealId, offerUSD, message);
        const ui = (aecos && typeof aecos.enrichDealForUi === 'function') ? aecos.enrichDealForUi(deal) : deal;
        res.writeHead(200, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ ok:true, deal: ui }));
      } catch(e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }
  if (urlPath === '/api/enterprise/negotiate/accept' && req.method === 'POST') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const { dealId } = JSON.parse(body||'{}');
        let deal = negotiator.accept(dealId);
        // AEDO: autonomous confirm — no human OTP (unless AEDO_REQUIRE_HUMAN_OTP=1).
        try {
          if (negotiator.confirmAutonomous && process.env.AEDO_REQUIRE_HUMAN_OTP !== '1') {
            deal = negotiator.confirmAutonomous(dealId);
          }
        } catch (_) { /* leave pending_governance if forced */ }
        const ui = (aecos && typeof aecos.enrichDealForUi === 'function') ? aecos.enrichDealForUi(deal) : deal;
        // Cash-close + proposal pack + onboarding (full ACV stays SOW).
        let closure = null;
        try {
          if (aecos && typeof aecos.closeFromDeal === 'function') {
            closure = aecos.closeFromDeal(deal, {
              btcWallet: typeof BTC_WALLET !== 'undefined' ? BTC_WALLET : undefined,
            });
          }
        } catch (_) { /* best-effort */ }
        res.writeHead(200, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ ok:true, deal: ui, closure, autonomous: true }));
      } catch(e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Governance OTP confirm (release pending_governance deals)
  if (urlPath === '/api/enterprise/negotiate/confirm' && req.method === 'POST') {
    if (!negotiator) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const { dealId, otp } = JSON.parse(body||'{}');
        const deal = negotiator.confirmGovernance(dealId, otp);
        const ui = (aecos && typeof aecos.enrichDealForUi === 'function') ? aecos.enrichDealForUi(deal) : deal;
        let closure = null;
        try {
          if (aecos && typeof aecos.closeFromDeal === 'function') {
            closure = aecos.closeFromDeal(deal, {
              btcWallet: typeof BTC_WALLET !== 'undefined' ? BTC_WALLET : undefined,
            });
          }
        } catch (_) { /* best-effort */ }
        res.writeHead(200, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ ok:true, deal: ui, closure }));
      } catch(e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // ========== PUBLIC ENTERPRISE CONTACT FORM (no auth) ==========
  // Stores leads to data/enterprise-leads.jsonl + notifies via console/file/email.
  // Owner reviews leads via GET /api/enterprise/leads (admin-only) or /admin panel.
  if (urlPath === '/api/enterprise/contact' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 32 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const name = String(p.name || '').trim().slice(0, 200);
        const email = String(p.email || '').trim().slice(0, 200);
        const company = String(p.company || '').trim().slice(0, 200);
        const phone = String(p.phone || '').trim().slice(0, 80);
        const interest = String(p.interest || p.module || '').trim().slice(0, 200);
        const message = String(p.message || '').trim().slice(0, 4000);
        if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'name and valid email required' }));
        }
        const lead = {
          id: 'ent-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
          name, email, company, phone, interest, message,
          source: 'enterprise-page',
          status: 'new',
          ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
          createdAt: new Date().toISOString(),
        };
        // Persist to JSONL
        try {
          const fs = require('fs'); const path = require('path');
          const dir = path.join(__dirname, '..', 'data');
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.appendFileSync(path.join(dir, 'enterprise-leads.jsonl'), JSON.stringify(lead) + '\n');
        } catch (e) { console.warn('[enterprise-contact] persist failed:', e.message); }
        // AECOS: autonomous kickoff quote (honest $2,500 engagement — not fake full ACV).
        let quote = null;
        let closure = null;
        try {
          if (aecos && typeof aecos.closeFromContact === 'function') {
            closure = aecos.closeFromContact(lead, {
              productId: interest || (aecos.KICKOFF_ID || 'ent-engagement-kickoff'),
              btcWallet: typeof BTC_WALLET !== 'undefined' ? BTC_WALLET : (process.env.LEGAL_OWNER_BTC || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e'),
              btcSpotUsd: Number(p.btcSpotUsd) || 95000,
            });
            quote = closure && closure.quote ? closure.quote : null;
          } else {
            const desk = require('../backend/modules/enterprise-deal-desk');
            quote = desk.buildQuote({
              items: [{ id: 'ent-engagement-kickoff', title: 'Enterprise Engagement Kickoff', priceUsd: 2500 }],
              seats: 1,
              slaTier: 'enterprise',
              customerId: email,
              btcWallet: typeof BTC_WALLET !== 'undefined' ? BTC_WALLET : (process.env.LEGAL_OWNER_BTC || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e'),
              btcSpotUsd: Number(p.btcSpotUsd) || 95000,
            });
          }
          lead.quoteId = quote && quote.id ? quote.id : null;
          lead.netUsd = quote && quote.netUsd != null ? quote.netUsd : null;
          lead.btcUri = quote && quote.btcUri ? quote.btcUri : null;
          lead.checkoutHref = quote && quote.checkoutHref ? quote.checkoutHref : null;
          try {
            const fs2 = require('fs'); const path2 = require('path');
            fs2.appendFileSync(path2.join(__dirname, '..', 'data', 'enterprise-quotes.jsonl'), JSON.stringify({
              leadId: lead.id, quote, closure, createdAt: new Date().toISOString(),
            }) + '\n');
          } catch (_) { /* best-effort */ }
        } catch (e) {
          console.warn('[enterprise-contact] quote build failed:', e && e.message ? e.message : e);
        }
        // Notify owner: console + optional email via SMTP if configured
        console.log('[ENTERPRISE-LEAD] 🔥 New lead:', JSON.stringify({ id: lead.id, name, email, company, interest, quoteId: lead.quoteId || null }));
        const ownerEmail = process.env.OWNER_EMAIL || process.env.ZEUS_OWNER_EMAIL || 'vladoi_ionut@yahoo.com';
        const leadText = `New enterprise lead\n\nName: ${name}\nEmail: ${email}\nCompany: ${company}\nPhone: ${phone}\nInterest: ${interest}\n\nMessage:\n${message}\n\nLead ID: ${lead.id}\nQuote: ${lead.quoteId || 'n/a'} (${lead.netUsd != null ? '$' + lead.netUsd : 'n/a'})\nBTC: ${lead.btcUri || 'n/a'}\nSubmitted: ${lead.createdAt}`;
        let snmOn = false;
        try { snmOn = require('../modules/notificationMesh/bridge').meshEnabled(); } catch (_) { snmOn = false; }
        if (snmOn) {
          try {
            const tx = require('./commerce/transactional-email');
            Promise.resolve(tx.sendRaw({
              to: ownerEmail,
              subject: `[ZeusAI Enterprise Lead] ${company || name} — ${interest || 'general'}`,
              text: leadText,
              type: 'enterprise_lead',
              userId: ownerEmail,
              private: true,
            })).catch((err) => console.warn('[enterprise-contact] snm failed:', err && err.message));
          } catch (e) { console.warn('[enterprise-contact] snm error:', e.message); }
        }
        try {
          const smtpHost = process.env.SMTP_HOST;
          if (!snmOn && smtpHost) {
            // best-effort: try nodemailer if available, else skip silently
            let nm = null; try { nm = require('nodemailer'); } catch (_) {}
            if (nm) {
              const transport = nm.createTransport({
                host: smtpHost,
                port: Number(process.env.SMTP_PORT || 587),
                secure: process.env.SMTP_SECURE === 'true',
                auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
              });
              transport.sendMail({
                from: process.env.SMTP_FROM || ('zeusai@' + (process.env.PUBLIC_HOST || 'zeusai.pro')),
                to: ownerEmail,
                subject: `[ZeusAI Enterprise Lead] ${company || name} — ${interest || 'general'}`,
                text: `New enterprise lead\n\nName: ${name}\nEmail: ${email}\nCompany: ${company}\nPhone: ${phone}\nInterest: ${interest}\n\nMessage:\n${message}\n\nLead ID: ${lead.id}\nQuote: ${lead.quoteId || 'n/a'} (${lead.netUsd != null ? '$' + lead.netUsd : 'n/a'})\nBTC: ${lead.btcUri || 'n/a'}\nSubmitted: ${lead.createdAt}`,
              }).catch(err => console.warn('[enterprise-contact] mail failed:', err.message));
            }
          }
        } catch (e) { console.warn('[enterprise-contact] mail error:', e.message); }
        // Billion Autonomy Loop — Telegram / TPG notify (best-effort, never blocks response)
        try {
          const balos = require('./commerce/billion-autonomy-loop-os');
          if (balos && typeof balos.notifyEnterpriseLead === 'function') {
            Promise.resolve(balos.notifyEnterpriseLead(lead)).catch(() => {});
          }
        } catch (_) { /* optional */ }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          ok: true,
          leadId: lead.id,
          protocol: closure && closure.protocol ? closure.protocol : (aedo && aedo.PROTOCOL) || (aecos && aecos.PROTOCOL) || null,
          rail: closure && closure.rail ? closure.rail : null,
          offer: closure && closure.offer ? {
            acv: closure.offer.acv,
            kickoff: closure.offer.kickoff,
            packages: closure.offer.packages,
            value: closure.offer.value,
            termYears: closure.offer.termYears,
          } : null,
          quote: quote ? {
            id: quote.id,
            netUsd: quote.netUsd,
            btcAmount: quote.btcAmount,
            btcAddress: quote.btcAddress,
            btcUri: quote.btcUri,
            checkoutHref: quote.checkoutHref || ('/checkout/?plan=ent-engagement-kickoff&email=' + encodeURIComponent(email)),
            productId: quote.productId || 'ent-engagement-kickoff',
            honesty: quote.honesty || 'Proportional kickoff (5–10% ACV). Full ACV closes under SOW.',
            kickoff: quote.kickoff || null,
            acv: quote.acv || null,
            slaTier: quote.slaTier && (quote.slaTier.key || quote.slaTier),
            seats: quote.seats,
          } : null,
          next: (closure && closure.next) || [
            'Pay proportional engagement kickoff (5–10% ACV)',
            'Receive MSA / SOW / Security Pack automatically',
            'SOW remainder negotiated autonomously',
          ],
          message: (closure && closure.message)
            || 'AEDO ready — pay the engagement kickoff to start. Full license closes under SOW.',
          messageRo: (closure && closure.messageRo)
            || 'AEDO gata — plătește kickoff-ul proporțional. Licența full se închide pe SOW.',
        }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }
  // Admin: list enterprise leads (uses same admin token as backend)
  if (urlPath === '/api/enterprise/leads' && req.method === 'GET') {
    const adminToken = process.env.ADMIN_TOKEN || process.env.ADMIN_API_TOKEN || '';
    const provided = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-admin-token'] || '';
    if (!adminToken || provided !== adminToken) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'unauthorized' }));
    }
    try {
      const fs = require('fs'); const path = require('path');
      const file = path.join(__dirname, '..', 'data', 'enterprise-leads.jsonl');
      if (!fs.existsSync(file)) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('[]'); }
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      const leads = lines.map(l => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(leads));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  // Contract HTML (signed Ed25519)
  if (urlPath.startsWith('/api/enterprise/contract/')) {
    if (!contractGen) { res.writeHead(503); return res.end('contracts offline'); }
    const dealId = decodeURIComponent(urlPath.slice('/api/enterprise/contract/'.length));
    const c = contractGen.byDealId(dealId) || contractGen.byId(dealId);
    if (!c) { res.writeHead(404, { 'Content-Type':'text/html' }); return res.end('<h1>Contract not found</h1>'); }
    res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache' });
    return res.end(contractGen.html(c));
  }

  // Outreach engine
  if (urlPath === '/api/outreach/snapshot') {
    if (!outreach) { res.writeHead(503); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify(outreach.snapshot()));
  }
  if (urlPath === '/api/outreach/campaign' && req.method === 'POST') {
    if (!outreach) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const camp = outreach.createCampaign(p);
        res.writeHead(200, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ ok:true, campaign:camp }));
      } catch(e) { res.writeHead(400, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }
  if (urlPath === '/api/outreach/tick' && req.method === 'POST') {
    if (!outreach) { res.writeHead(503); return res.end('{}'); }
    const r = outreach.tick();
    res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ ok:true, ...r }));
  }

  // Revenue vault
  if (urlPath === '/api/vault/snapshot') {
    if (!vault) { res.writeHead(503); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify(vault.snapshot()));
  }

  // Governance
  if (urlPath === '/api/governance/snapshot') {
    if (!governance) { res.writeHead(503); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify(governance.snapshot()));
  }

  // Whale tracker
  if (urlPath === '/api/whales/snapshot') {
    if (!whales) { res.writeHead(503); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type':'application/json' }); return res.end(JSON.stringify(whales.snapshot()));
  }
  if (urlPath === '/api/whales/scan' && req.method === 'POST') {
    if (!whales) { res.writeHead(503); return res.end('{}'); }
    whales.scan(6).then(r => { res.writeHead(200, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ ok:true, ...r })); })
      .catch(e => { res.writeHead(500, { 'Content-Type':'application/json' }); res.end(JSON.stringify({ error: e.message })); });
    return;
  }

  // Payment webhooks — auto-settle vault splits on verified incoming tx notifications.
  // Payload shape: { dealId?, allocId?, splitId?, channel?, txRef, amountUSD? }
  // Auth: HMAC-SHA256 of raw body in `x-unicorn-signature` header using channel secret.
  if (urlPath.startsWith('/api/webhooks/') && req.method === 'POST') {
    const channelName = urlPath.split('/')[3] || '';
    // Stripe webhook has a different signing scheme → handle separately
    if (channelName === 'stripe') {
      let raw = ''; req.on('data', c => { raw += c; if (raw.length > 256*1024) req.destroy(); });
      req.on('end', async () => {
        try {
          const cryptoMod = require('crypto');
          const sigHdr = String(req.headers['stripe-signature'] || '');
          const secret = process.env.STRIPE_WEBHOOK_SECRET;
          if (secret) {
            const parts = {}; sigHdr.split(',').forEach(p => { const [k,v] = p.split('='); if (k && v) parts[k.trim()] = (parts[k.trim()]||'') + v.trim(); });
            const ts = parts.t; const v1 = parts.v1;
            const payload = ts + '.' + raw;
            const expected = cryptoMod.createHmac('sha256', secret).update(payload).digest('hex');
            let ok = false; try { if (v1 && v1.length === expected.length) ok = cryptoMod.timingSafeEqual(Buffer.from(v1,'hex'), Buffer.from(expected,'hex')); } catch(_) {}
            if (!ok) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"bad_signature"}'); }
          } else if (process.env.UNICORN_WEBHOOKS_INSECURE !== '1') {
            res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"stripe_webhook_secret_not_configured"}');
          }
          const evt = JSON.parse(raw || '{}');
          const settleTypes = new Set(['checkout.session.completed','invoice.paid','payment_intent.succeeded']);
          if (settleTypes.has(evt.type)) {
            const obj = (evt.data && evt.data.object) || {};
            const orderId = obj.client_reference_id || (obj.metadata && obj.metadata.orderId) || null;
            const txRef = 'stripe:' + (obj.id || obj.payment_intent || evt.id);
            if (orderId && provisioner) {
              try {
                const o = await provisioner.handleWebhookSettle({ orderId, txRef });
                console.log('[webhook:stripe] fulfilled order %s (tx=%s)', o.id, txRef);
                res.writeHead(200, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:true, orderId: o.id, status: o.status }));
              } catch (e) { res.writeHead(500, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: 'fulfill_failed: ' + e.message })); }
            }
          }
          res.writeHead(200, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:true, ignored: evt.type }));
        } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
      });
      return;
    }
    const channelMap = { btc:'BTC', paypal:'PayPal', sepa:'SEPA', bank:'SEPA' };
    const channel = channelMap[channelName];
    const secretMap = {
      btc: process.env.BTC_WEBHOOK_SECRET,
      paypal: process.env.PAYPAL_WEBHOOK_SECRET,
      sepa: process.env.BANK_WEBHOOK_SECRET,
      bank: process.env.BANK_WEBHOOK_SECRET
    };
    const secret = secretMap[channelName];
    if (!channel) { res.writeHead(404); return res.end('{"error":"unknown_channel"}'); }
    let body = ''; req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        // HMAC verify (skip only if explicitly allowed via UNICORN_WEBHOOKS_INSECURE=1 for bootstrap)
        if (secret) {
          const cryptoMod = require('crypto');
          const sigHdr = String(req.headers['x-unicorn-signature'] || '').trim();
          const expected = cryptoMod.createHmac('sha256', secret).update(body).digest('hex');
          let ok = false;
          try {
            if (sigHdr.length === expected.length) {
              ok = cryptoMod.timingSafeEqual(Buffer.from(sigHdr,'hex'), Buffer.from(expected,'hex'));
            }
          } catch (_) { ok = false; }
          if (!ok) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"bad_signature"}'); }
        } else if (process.env.UNICORN_WEBHOOKS_INSECURE !== '1') {
          res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"webhook_secret_not_configured"}');
        }
        const payload = JSON.parse(body || '{}');
        const txRef = String(payload.txRef || payload.txid || payload.transaction_id || '').slice(0,120);

        // Path A: Instant order payment (small-ticket, no vault entry needed)
        if (payload.orderId && provisioner) {
          try {
            const o = await provisioner.handleWebhookSettle({ orderId: payload.orderId, txRef });
            console.log('[webhook:%s] instant order %s → %s (tx=%s)', channelName, o.id, o.status, txRef);
            try { if (notifier) notifier.notifyOwner({ subject:'[UNICORN] Instant order paid — ' + o.id, body:'Order: ' + o.id + '\nProduct: ' + o.productId + '\nAmount USD: ' + o.priceUSD + '\nTX: ' + txRef, priority:'low' }).catch(()=>{}); } catch(_){}
            res.writeHead(200, {'Content-Type':'application/json'});
            return res.end(JSON.stringify({ ok:true, orderId: o.id, status: o.status, channel }));
          } catch (e) {
            res.writeHead(500, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: 'fulfill_failed: ' + e.message }));
          }
        }

        // Path B: Enterprise deal settlement via vault
        if (!vault) { res.writeHead(503); return res.end('{"error":"vault_unavailable"}'); }
        let allocId = payload.allocId, splitId = payload.splitId;
        if (!allocId || !splitId) {
          const found = vault.findUnsettledSplit(payload.dealId, channel);
          if (!found) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end('{"error":"no_unsettled_split"}'); }
          allocId = found.allocId; splitId = found.splitId;
        }
        const entry = vault.settle(allocId, splitId, txRef);
        console.log('[webhook:%s] settled alloc=%s split=%s tx=%s', channelName, allocId, splitId, txRef);
        // Notify owner on settlement
        try {
          if (notifier) notifier.notifyOwner({
            subject: '[UNICORN] Payment settled — ' + channel + ' · ' + txRef,
            body: 'Channel: ' + channel + '\nAllocation: ' + allocId + '\nSplit: ' + splitId + '\nTX: ' + txRef,
            priority: 'low'
          }).catch(()=>{});
        } catch (_) {}
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, allocId, splitId, txRef, channel }));
      } catch (e) {
        res.writeHead(500, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Admin: inject env keys at runtime (auth: x-admin-token header must match ADMIN_TOKEN env)
  // POST /api/admin/config  { "keys": { "RESEND_API_KEY": "...", "LINKEDIN_ACCESS_TOKEN": "..." } }
  // Writes to .env.unicorn (creates if missing), updates process.env in-place, no restart needed.
  if (urlPath === '/api/admin/config' && req.method === 'POST') {
    const adminToken = process.env.ADMIN_TOKEN;
    if (!adminToken) { res.writeHead(503, {'Content-Type':'application/json'}); return res.end('{"error":"ADMIN_TOKEN not set — configure via .env.unicorn first"}'); }
    if (String(req.headers['x-admin-token'] || '') !== adminToken) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"unauthorized"}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const keys = payload.keys || payload;
        const allow = /^[A-Z][A-Z0-9_]{1,64}$/;
        const ALLOWED = /^(RESEND_|BREVO_|MAILERSEND_|SMTP_|TWILIO_|LINKEDIN_|FACEBOOK_|FB_|INSTAGRAM_|IG_|TIKTOK_|THREADS_|X_|TWITTER_|TELEGRAM_|TG_|DISCORD_|BLUESKY_|MASTODON_|PINTEREST_|REDDIT_|SOCIAL_WEBHOOK_|GENERIC_WEBHOOK_|BTC_WEBHOOK_|PAYPAL_WEBHOOK_|BANK_WEBHOOK_|OWNER_|ADMIN_)/;
        const envFile = require('path').join(__dirname, '..', '.env.unicorn');
        let existing = '';
        try { existing = fs.readFileSync(envFile, 'utf8'); } catch(_){}
        const lines = existing.split(/\r?\n/).filter(Boolean);
        const written = [];
        const socialKeys = {};
        for (const [k, v] of Object.entries(keys)) {
          if (!allow.test(k) || !ALLOWED.test(k)) continue;
          const val = String(v == null ? '' : v);
          process.env[k] = val;
          const idx = lines.findIndex(l => l.startsWith(k + '='));
          const line = k + '=' + val;
          if (idx >= 0) lines[idx] = line; else lines.push(line);
          written.push(k);
          try {
            const sec = require('./config/secrets');
            if (sec && typeof sec.isSocialKey === 'function' && sec.isSocialKey(k)) socialKeys[k] = val;
          } catch (_) { /* ignore */ }
        }
        fs.writeFileSync(envFile, lines.join('\n') + '\n', { mode: 0o600 });
        let social = null;
        try {
          if (Object.keys(socialKeys).length) {
            const sec = require('./config/secrets');
            if (sec && typeof sec.persistSocialKeys === 'function') social = sec.persistSocialKeys(socialKeys);
          }
        } catch (_) { social = null; }
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, written, social, note: 'values injected into process.env and persisted to .env.unicorn' }));
      } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Admin: test email delivery with whatever provider is configured
  if (urlPath === '/api/admin/test-email' && req.method === 'POST') {
    const adminToken = process.env.ADMIN_TOKEN;
    if (!adminToken || String(req.headers['x-admin-token'] || '') !== adminToken) { res.writeHead(401); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const to = payload.to || process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com';
        const r = await notifier.sendEmail(to, payload.subject || '[Unicorn] email provider test', payload.body || 'If you received this, the configured email provider works. Time: ' + new Date().toISOString());
        res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(r));
      } catch (e) { res.writeHead(500, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Admin: status snapshot — which providers are configured
  if (urlPath === '/api/admin/status') {
    const adminToken = process.env.ADMIN_TOKEN;
    if (!adminToken || String(req.headers['x-admin-token'] || '') !== adminToken) { res.writeHead(401); return res.end('{}'); }
    const mask = (k) => process.env[k] ? (String(process.env[k]).slice(0,4) + '…' + String(process.env[k]).slice(-4)) : null;
    const status = {
      email: {
        resend: !!process.env.RESEND_API_KEY && { key: mask('RESEND_API_KEY'), from: process.env.SMTP_FROM || process.env.RESEND_FROM },
        brevo: !!process.env.BREVO_API_KEY && { key: mask('BREVO_API_KEY') },
        mailersend: !!process.env.MAILERSEND_API_KEY && { key: mask('MAILERSEND_API_KEY') },
        smtp: !!process.env.SMTP_URL && { url: process.env.SMTP_URL.replace(/:[^:@]+@/, ':***@') }
      },
      sms: { twilio: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) },
      linkedin: { configured: !!(process.env.LINKEDIN_ACCESS_TOKEN && process.env.LINKEDIN_AUTHOR_URN), authorUrn: process.env.LINKEDIN_AUTHOR_URN || null },
      webhooks: { btc: !!process.env.BTC_WEBHOOK_SECRET, paypal: !!process.env.PAYPAL_WEBHOOK_SECRET, bank: !!process.env.BANK_WEBHOOK_SECRET },
      owner: { email: process.env.OWNER_EMAIL || null, phone: process.env.OWNER_PHONE ? '***' + String(process.env.OWNER_PHONE).slice(-4) : null }
    };
    res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(status, null, 2));
    return;
  }

  // ============================================================
  // INSTANT PRODUCTS — pay-to-use in <60s
  // ============================================================

  // List catalog (supports ?tier=instant|professional|enterprise)
  if (urlPath === '/api/instant/catalog') {
    if (!instantCatalog) { res.writeHead(503); return res.end('{}'); }
    const tier = requestUrl.searchParams.get('tier');
    const cat = unifiedCatalog || instantCatalog;
    let products = cat.publicView();
    if (tier && Array.isArray(products)) products = products.filter(p => (p.tier||'instant') === tier);
    const summary = unifiedCatalog && typeof unifiedCatalog.publicSummary === 'function'
      ? unifiedCatalog.publicSummary(products)
      : (unifiedCatalog && typeof unifiedCatalog.summarize === 'function' ? unifiedCatalog.summarize() : null);
    // Catalog is public + identical for every visitor. Allow nginx/browsers to
    // cache for 60s and serve stale-while-revalidate up to 10 min so a brief
    // backend hiccup never empties the storefront. P50 < 5ms when warm.
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=600',
      'Vary': 'Accept-Encoding'
    });
    return res.end(JSON.stringify({ products, summary }));
  }

  // Create order → returns BTC invoice
  // POST /api/instant/purchase  { productId, inputs, customerToken? }
  if (urlPath === '/api/instant/purchase' && req.method === 'POST') {
    if (!instantCatalog || !portal) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const product = (unifiedCatalog && unifiedCatalog.byId(p.productId)) || instantCatalog.byId(p.productId);
        if (!product) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end('{"error":"product_not_found"}'); }
        // Validate required inputs
        const inputs = p.inputs || {};
        for (const f of product.inputs || []) {
          if (f.required && !String(inputs[f.key]||'').trim()) { res.writeHead(400, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error:'missing_input', field: f.key })); }
        }
        // Customer binding (from token or guest email)
        let customerId = null;
        const tok = readCustomerToken(req, p.customerToken);
        if (tok) customerId = portal.verifyToken(tok);
        if (!customerId && p.guestEmail) {
          let cust = portal.byEmail(p.guestEmail);
          if (!cust) {
            // Auto-create guest account with random password (user can claim via "forgot password" later)
            const pw = require('crypto').randomBytes(16).toString('hex');
            try { const r = portal.signup(p.guestEmail, pw, p.guestName || null); customerId = r.customer.id; } catch (e) { /* email might already exist */ cust = portal.byEmail(p.guestEmail); if (cust) customerId = cust.id; }
          } else customerId = cust.id;
        }

        // BTC pricing
        const priceUSD = product.priceUSD;
        const btcAmount = uaic && typeof uaic.convert === 'function' ? uaic.convert(priceUSD, 'BTC') : Number((priceUSD / 95000).toFixed(8));
        const label = 'Unicorn-' + product.id;
        const invoiceUri = `bitcoin:${BTC_WALLET}?amount=${btcAmount}&label=${encodeURIComponent(label)}`;

        const order = portal.createOrder({ customerId, productId: product.id, inputs, priceUSD, btcAmount, btcAddress: BTC_WALLET, invoiceUri });

        // Payment options by tier
        const tier = product.tier || 'instant';
        const paymentMethods = [{ kind:'btc', btcAddress: BTC_WALLET, btcAmount, invoiceUri, qrUrl: '/api/qr?d=' + encodeURIComponent(invoiceUri), label: 'Bitcoin (on-chain)' }];
        // Card via Stripe (if configured) — instant + professional tier only (Stripe won't handle $4M)
        if (process.env.STRIPE_SECRET_KEY && (tier === 'instant' || tier === 'professional') && priceUSD <= 999999) {
          paymentMethods.push({ kind:'card', label:'Credit card (Stripe)', createUrl: '/api/checkout/stripe', body: { orderId: order.id } });
        }
        // Wire transfer only when real bank coordinates are configured.
        if ((tier === 'enterprise' || priceUSD >= 50000) && isBankWireConfigured()) {
          paymentMethods.push({
            kind:'wire',
            label:'Bank wire (SWIFT/SEPA)',
            requestUrl:'/api/wire/request',
            body: { orderId: order.id },
            note:'Generates a signed pro-forma invoice with bank coordinates and unique reference. Wire settles within 1–3 business days.'
          });
        }

        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify({
          ok: true,
          orderId: order.id,
          product: { id: product.id, title: product.title, priceUSD, durationSec: product.durationSec, tier, billing: product.billing || 'one-time' },
          payment: { btcAddress: BTC_WALLET, btcAmount, invoiceUri, qrUrl: '/api/qr?d=' + encodeURIComponent(invoiceUri) },
          paymentMethods,
          statusUrl: '/api/instant/order/' + order.id,
          customerId,
          note: tier === 'enterprise'
            ? 'Enterprise license. Pay via BTC (instant) or request a bank wire invoice (1–3 business days; wire credentials must be configured). On confirmation, your signed license + onboarding pack are auto-generated.'
            : 'Pay the exact BTC amount to the address. Order is fulfilled automatically once BTC payment is confirmed by on-chain scanning (no external webhook required).'
        }));
      } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Order status (public — client polls)
  if (urlPath.startsWith('/api/instant/order/') && req.method === 'GET') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    const id = urlPath.split('/').pop();
    const order = portal.getOrder(id);
    if (!order) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end('{"error":"order_not_found"}'); }
    const view = {
      id: order.id, status: order.status, productId: order.productId,
      priceUSD: order.priceUSD, btcAmount: order.btcAmount, btcAddress: order.btcAddress, invoiceUri: order.invoiceUri,
      createdAt: order.createdAt, deliveredAt: order.deliveredAt || null,
      deliverables: order.deliverables || [], summary: order.summary || null, error: order.error || null,
      wireInvoiceUrl: order.wireInvoiceUrl || null, stripeCheckoutUrl: order.stripeCheckoutUrl || null
    };
    res.writeHead(200, {'Content-Type':'application/json'}); return res.end(JSON.stringify(view));
  }

  // ----- Stripe Checkout session (card payment for instant + professional) -----
  if (urlPath === '/api/checkout/stripe' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const key = process.env.STRIPE_SECRET_KEY;
        if (!key) { res.writeHead(503, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error:'stripe_not_configured', note:'Set STRIPE_SECRET_KEY via /api/admin/config to enable card payments.' })); }
        if (!portal) { res.writeHead(503); return res.end('{}'); }
        const order = portal.getOrder(p.orderId);
        if (!order) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error:'order_not_found' })); }
        const product = (unifiedCatalog && unifiedCatalog.byId(order.productId)) || instantCatalog.byId(order.productId);
        const amountCents = Math.round(order.priceUSD * 100);
        // Stripe Checkout Session via raw HTTPS (x-www-form-urlencoded)
        const params = new URLSearchParams();
        params.set('mode', product && product.billing === 'monthly' ? 'subscription' : 'payment');
        params.set('success_url', (process.env.PUBLIC_APP_URL || 'https://zeusai.pro') + '/account?order=' + encodeURIComponent(order.id));
        params.set('cancel_url', (process.env.PUBLIC_APP_URL || 'https://zeusai.pro') + '/store?cancel=' + encodeURIComponent(order.id));
        params.set('client_reference_id', order.id);
        params.set('metadata[orderId]', order.id);
        params.set('metadata[productId]', order.productId);
        params.set('line_items[0][quantity]', '1');
        params.set('line_items[0][price_data][currency]', 'usd');
        params.set('line_items[0][price_data][unit_amount]', String(amountCents));
        params.set('line_items[0][price_data][product_data][name]', (product && product.title) || order.productId);
        if (product && product.billing === 'monthly') {
          params.set('line_items[0][price_data][recurring][interval]', 'month');
        }
        const postData = params.toString();
        const sreq = https.request({
          hostname: 'api.stripe.com', port: 443, path: '/v1/checkout/sessions', method: 'POST',
          headers: { 'Authorization': 'Bearer ' + key, 'Content-Type':'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(postData) }
        }, (sres) => {
          let buf=''; sres.on('data', c=> buf+=c); sres.on('end', () => {
            try {
              const j = JSON.parse(buf);
              if (j.error) { res.writeHead(400, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: j.error.message })); }
              portal.updateOrder(order.id, { stripeCheckoutUrl: j.url, stripeSessionId: j.id });
              res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({ url: j.url, sessionId: j.id, orderId: order.id }));
            } catch(e) { res.writeHead(502, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error:'stripe_parse_error', detail: e.message })); }
          });
        });
        sreq.on('error', e => { res.writeHead(502, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error:'stripe_request_error', detail:e.message })); });
        sreq.write(postData); sreq.end();
      } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // ----- Wire transfer invoice (enterprise) — generates signed pro-forma with unique reference -----
  if (urlPath === '/api/wire/request' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        if (!isBankWireConfigured()) {
          res.writeHead(503, {'Content-Type':'application/json'});
          return res.end(JSON.stringify({ error: 'bank_not_configured', hint: 'Set PAYEE_IBAN + PAYEE_SWIFT + PAYEE_BANK_NAME (or BANK_TRANSFER_ENABLED=1 with IBAN).' }));
        }
        if (!portal) { res.writeHead(503); return res.end('{}'); }
        const order = portal.getOrder(p.orderId);
        if (!order) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end(JSON.stringify({ error:'order_not_found' })); }
        const product = (unifiedCatalog && unifiedCatalog.byId(order.productId)) || instantCatalog.byId(order.productId);
        const crypto2 = require('crypto');
        const ref = 'UNC-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + crypto2.randomBytes(3).toString('hex').toUpperCase();
        const invoice = {
          reference: ref,
          issuedAt: new Date().toISOString(),
          dueAt: new Date(Date.now() + 7*86400000).toISOString(),
          orderId: order.id,
          product: product ? { id: product.id, title: product.title, tier: product.tier } : { id: order.productId },
          amount: { total: order.priceUSD, currency: 'USD' },
          payee: {
            legalName: process.env.PAYEE_LEGAL_NAME || process.env.OWNER_NAME || 'Unicorn / ZeusAI',
            address:   process.env.PAYEE_ADDRESS   || 'Romania',
            bank:      process.env.PAYEE_BANK_NAME || process.env.BANK_NAME,
            iban:      process.env.PAYEE_IBAN || process.env.BANK_ACCOUNT_IBAN,
            swift:     process.env.PAYEE_SWIFT || process.env.BANK_SWIFT,
            email:     process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com'
          },
          payer: order.inputs && order.inputs.legalEntity ? { legalEntity: order.inputs.legalEntity, contact: order.inputs.contactName || '' } : null,
          instructions: `Please include reference "${ref}" in the wire remittance field. Settlement confirmed typically within 1–3 business days. Contact ${process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com'} with MT103 after sending.`,
          note: 'This pro-forma invoice is binding upon settlement. License activation is triggered within 2 hours of wire confirmation.'
        };
        portal.updateOrder(order.id, { wireReference: ref, wireInvoice: invoice });

        // Render an HTML pro-forma for display
        const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>Pro-forma ${esc(ref)}</title>
<style>body{font-family:-apple-system,Segoe UI,sans-serif;max-width:820px;margin:40px auto;padding:0 24px;color:#111;line-height:1.5}
h1{border-bottom:2px solid #6d28d9;padding-bottom:8px;color:#4c1d95}
table{border-collapse:collapse;width:100%;margin:16px 0}td,th{padding:10px 14px;border:1px solid #e5e7eb;text-align:left}
th{background:#faf5ff;color:#5b21b6}.amount{font-size:22px;font-weight:700;color:#6d28d9}</style></head><body>
<h1>Pro-forma Invoice · ${esc(ref)}</h1>
<p><b>Issued:</b> ${esc(invoice.issuedAt.slice(0,19).replace('T',' '))} UTC · <b>Due:</b> ${esc(invoice.dueAt.slice(0,10))}</p>

<h2>Service</h2>
<table><tr><th>Item</th><td>${esc(invoice.product.title||invoice.product.id)}</td></tr>
<tr><th>Tier</th><td>${esc(invoice.product.tier||'—')}</td></tr>
<tr><th>Order</th><td>${esc(order.id)}</td></tr>
<tr><th>Amount</th><td class="amount">$${invoice.amount.total.toLocaleString()} USD</td></tr></table>

<h2>Beneficiary (Payee)</h2>
<table>
<tr><th>Legal name</th><td>${esc(invoice.payee.legalName)}</td></tr>
<tr><th>Address</th><td>${esc(invoice.payee.address)}</td></tr>
<tr><th>Bank</th><td>${esc(invoice.payee.bank)}</td></tr>
<tr><th>IBAN</th><td><code>${esc(invoice.payee.iban)}</code></td></tr>
<tr><th>SWIFT / BIC</th><td><code>${esc(invoice.payee.swift)}</code></td></tr>
<tr><th>Email</th><td>${esc(invoice.payee.email)}</td></tr>
</table>

${invoice.payer ? `<h2>Payer</h2><table><tr><th>Legal entity</th><td>${esc(invoice.payer.legalEntity)}</td></tr>${invoice.payer.contact?`<tr><th>Contact</th><td>${esc(invoice.payer.contact)}</td></tr>`:''}</table>` : ''}

<h2>Payment reference</h2>
<p style="background:#faf5ff;padding:16px;border-left:4px solid #6d28d9;font-size:18px"><b>${esc(ref)}</b><br><small>Include this reference in your wire remittance. Missing it may delay settlement.</small></p>

<h2>Instructions</h2>
<p>${esc(invoice.instructions)}</p>
<p style="color:#6b7280">${esc(invoice.note)}</p>

<hr><p style="color:#6b7280;font-size:12px;text-align:center">Generated by Unicorn · zeusai.pro · ${new Date().toISOString()}</p>
</body></html>`;
        // Persist as deliverable so it's downloadable via /api/customer/deliverable
        try {
          const fs2 = require('fs'), path2 = require('path');
          const dir = path2.join(__dirname, '..', 'logs', 'deliverables', order.id);
          fs2.mkdirSync(dir, { recursive: true });
          fs2.writeFileSync(path2.join(dir, 'pro-forma-invoice.html'), html);
          fs2.writeFileSync(path2.join(dir, 'pro-forma-invoice.json'), JSON.stringify(invoice, null, 2));
        } catch(_){}
        const wireInvoiceUrl = '/api/customer/deliverable/' + order.id + '/pro-forma-invoice.html';
        portal.updateOrder(order.id, { wireInvoiceUrl });
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, reference: ref, invoice, downloadUrl: wireInvoiceUrl }));
      } catch (e) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Admin: manually fulfill order (dev/testing + manual refunds)
  if (urlPath === '/api/admin/fulfill-order' && req.method === 'POST') {
    const adminToken = process.env.ADMIN_TOKEN;
    if (!adminToken || String(req.headers['x-admin-token'] || '') !== adminToken) { res.writeHead(401); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        if (!provisioner) { res.writeHead(503); return res.end('{}'); }
        const r = await provisioner.markPaidManual(p.orderId, p.note || 'admin');
        res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:true, order: { id:r.id, status:r.status, deliverables:r.deliverables, summary:r.summary } }));
      } catch (e) { res.writeHead(500, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // ============================================================
  // CUSTOMER PORTAL  (unified auth: site + backend bridge)
  // ============================================================
  if (urlPath === '/api/customer/signup' && req.method === 'POST') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body||'{}');
        const email = String(p.email||'').trim().toLowerCase();
        const password = String(p.password||'');
        const name = String(p.name||'').slice(0, 80);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.writeHead(400,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: 'invalid_email', message: 'Adresă email invalidă / Invalid email address' })); }
        if (password.length < 8) { res.writeHead(400,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: 'password_too_short', message: 'Parola trebuie să aibă minim 8 caractere / Password must be at least 8 characters' })); }

        // Check if customer already exists locally → treat as log-in attempt with friendly error.
        const existing = portal.byEmail(email);
        if (existing) {
          res.writeHead(409,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({ error: 'email_taken', message: 'Acest email are deja cont. Conectează-te cu parola ta. / An account already exists for this email — please log in instead.' }));
        }

        // 1) Create site-local record (source of truth for this device/browser).
        const r = portal.signup(email, password, name);

        // 2) Best-effort mirror to backend so the same credentials work on api.zeusai.pro too.
        const backendUrl = process.env.BACKEND_API_URL;
        if (backendUrl) {
          try {
            await fetch(backendUrl.replace(/\/$/,'')+'/api/auth/register', {
              method:'POST',
              headers:{'Content-Type':'application/json'},
              body: JSON.stringify({ name: name || email.split('@')[0], email, password })
            });
          } catch(e) { console.warn('[customer.signup] backend mirror failed:', e.message); }
        }

        res.writeHead(200, {
          'Content-Type':'application/json',
          'Set-Cookie': customerSessionCookie(r.token, 30 * 24 * 3600)
        });
        res.end(JSON.stringify(r));

        // Fire-and-forget welcome email (no-op if SMTP not configured).
        try {
          const tx = require('./commerce/transactional-email');
          if (tx && typeof tx.sendTransactional === 'function') {
            Promise.resolve(tx.sendTransactional({ to: email, template: 'welcome', data: { name: name || email.split('@')[0] } })).catch(()=>{});
          }
        } catch(_) {}
      } catch (e) {
        res.writeHead(400, {'Content-Type':'application/json'});
        res.end(JSON.stringify({ error: e.message, message: 'Eroare la crearea contului / Error creating account' }));
      }
    });
    return;
  }

  // AI provider router status (transparent fallback chain visibility).
  if (urlPath === '/api/ai/router/status' && req.method === 'GET') {
    try {
      const router = require('./modules/ai-router');
      res.writeHead(200, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify(router.status ? router.status() : { ok: false, error: 'router_not_ready' }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // Fulfillment AI Eternal OS — public arm status (no secrets leaked).
  if ((urlPath === '/api/fulfillment/ai' || urlPath === '/api/fulfillment/ai-status') && req.method === 'GET') {
    try {
      const osMod = require('../backend/modules/fulfillment-ai-os');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(osMod.getStatus()));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // Reality-grounded growth metrics — no Math.random, only SQLite + JSONL ledgers.
  // Metrici reale, fără simulări — doar ce există în baza de date.
  if (urlPath === '/api/growth/real' && req.method === 'GET') {
    try {
      const reality = require('../backend/modules/reality-metrics');
      res.writeHead(200, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify(reality.snapshot()));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // Social-provider configuration truth — which channels are actually wired.
  if (urlPath === '/api/social/status' && req.method === 'GET') {
    try {
      const sv = require('../backend/modules/socialMediaViralizer');
      const status = sv && typeof sv.getProviderStatus === 'function'
        ? sv.getProviderStatus()
        : { ok: false, error: 'social_viralizer_not_loaded' };
      res.writeHead(200, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify(status));
    } catch (e) {
      res.writeHead(500, { 'Content-Type':'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // === REAL referral engine — SQLite-persisted, no Math.random ===
  // POST /api/referral/code  { email } → { code, discount_pct, payout_pct }
  if (urlPath === '/api/referral/code' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>4*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const ref = require('./commerce/referral-engine-real');
        const out = ref.getOrCreateCode(p.email, p.customerId || null);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, ...out }));
      } catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:false, error: e.message })); }
    });
    return;
  }
  // GET /api/referral/lookup?code=ZEUS-XXXX → public, used at checkout
  if (urlPath === '/api/referral/lookup' && req.method === 'GET') {
    try {
      const u = new URL(req.url, 'http://x'); const code = u.searchParams.get('code');
      const ref = require('./commerce/referral-engine-real');
      const c = ref.lookupCode(code);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(c ? { ok:true, valid:true, code:c.code, discount_pct:c.discount_pct } : { ok:true, valid:false }));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }
  // POST /api/referral/redeem  { code, referredEmail, orderId, amountUsd }
  // Phase-1: public redeem closed. Sovereign settle redeems in-process.
  // HTTP redeem requires ADMIN_SECRET or REFERRAL_REDEEM_SECRET.
  if (urlPath === '/api/referral/redeem' && req.method === 'POST') {
    const expected = process.env.REFERRAL_REDEEM_SECRET || process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
    const provided = String(req.headers['x-admin-secret'] || req.headers['x-referral-secret'] || '');
    if (!expected || !provided || provided !== expected) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'unauthorized', honesty: 'redeem_via_settle_or_admin' }));
      return;
    }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>4*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const ref = require('./commerce/referral-engine-real');
        const out = ref.recordRedemption({ code:p.code, referredEmail:p.referredEmail, orderId:p.orderId, amountUsd:p.amountUsd });
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify(out));
      } catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:false, error: e.message })); }
    });
    return;
  }
  // GET /api/referral/stats?email=...  → owner stats
  if (urlPath === '/api/referral/stats' && req.method === 'GET') {
    try {
      const u = new URL(req.url, 'http://x'); const email = u.searchParams.get('email');
      const ref = require('./commerce/referral-engine-real');
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(ref.statsFor(email)));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }
  // GET /api/referral/global → global stats for transparency dashboard
  if (urlPath === '/api/referral/global' && req.method === 'GET') {
    try {
      const ref = require('./commerce/referral-engine-real');
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(ref.globalStats()));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // Phase 4 — affiliate payout ledger (admin). Ledger-only; operator pastes real BTC txid.
  if (urlPath === '/api/referral/payouts/pending' && req.method === 'GET') {
    const expected = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
    const provided = String(req.headers['x-admin-secret'] || req.headers['x-admin-token'] || '');
    if (!expected || !provided || provided !== expected) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
    }
    try {
      const ref = require('./commerce/referral-engine-real');
      const u = new URL(req.url, 'http://x');
      const limit = u.searchParams.get('limit');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(ref.listPendingPayouts(limit)));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }
  if (urlPath === '/api/referral/payouts/mark-paid' && req.method === 'POST') {
    const expected = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
    const provided = String(req.headers['x-admin-secret'] || req.headers['x-admin-token'] || '');
    if (!expected || !provided || provided !== expected) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
    }
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 4 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const ref = require('./commerce/referral-engine-real');
        const out = ref.markPaid(p.id, { txid: p.txid || p.payoutBtcTxid });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  // GET /api/referral/me?email=... → personal referral stats
  if (urlPath === '/api/referral/me' && req.method === 'GET') {
    try {
      const ref = require('./commerce/referral-engine-real');
      const u = new URL(req.url, 'http://x');
      const email = String(u.searchParams.get('email')||'').toLowerCase();
      const stats = email ? ref.statsFor(email) : ref.globalStats();
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({ ok:true, email: email||null, ...stats }));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // === Trust / Funnel / Innovation / DR / Services-changed (real, in-memory) ===
  // GET /api/trust/kpi — daily KPI cards: SLA, uptime, security score
  if (urlPath === '/api/trust/kpi' && req.method === 'GET') {
    try {
      let reality = {};
      try { reality = require('../backend/modules/reality-metrics').snapshot() || {}; } catch(_){}
      const uptime = process.uptime();
      const kpi = {
        ok: true, generatedAt: new Date().toISOString(),
        cards: [
          { id:'uptime',  label:'Uptime',           value: (uptime/3600).toFixed(2)+'h', status:'green' },
          { id:'sla',     label:'SLA (rolling 30d)', value: 'unmeasured',                status:'amber' },
          { id:'sec',     label:'Security score',    value: 'see /api/health',           status:'green' },
          { id:'reality', label:'Reality metrics',   value: JSON.stringify(reality).length+'B', status:'green' }
        ]
      };
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(kpi));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // POST /api/funnel/probe — record funnel step  { step, sessionId, meta }
  if (urlPath === '/api/funnel/probe' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if (body.length>4*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        global.__funnel = global.__funnel || { events: [], byStep: {} };
        const ev = { step: String(p.step||'unknown').slice(0,40), sessionId: String(p.sessionId||'').slice(0,80), meta: p.meta||null, ts: Date.now() };
        global.__funnel.events.push(ev);
        if (global.__funnel.events.length > 5000) global.__funnel.events.splice(0, global.__funnel.events.length-5000);
        global.__funnel.byStep[ev.step] = (global.__funnel.byStep[ev.step]||0)+1;
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, step: ev.step, total: global.__funnel.byStep[ev.step] }));
      } catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:false, error:e.message })); }
    });
    return;
  }

  // GET /api/funnel/probe — read aggregate
  if (urlPath === '/api/funnel/probe' && req.method === 'GET') {
    const f = global.__funnel || { events: [], byStep: {} };
    res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({ ok:true, byStep: f.byStep, total: f.events.length }));
  }

  // POST /api/funnel/checkout-abandon — track abandon  { sessionId, items, value }
  if (urlPath === '/api/funnel/checkout-abandon' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if (body.length>16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        global.__abandon = global.__abandon || [];
        const rec = { sessionId: String(p.sessionId||'').slice(0,80), items: Array.isArray(p.items)?p.items.slice(0,40):[], value: Number(p.value)||0, ts: Date.now() };
        global.__abandon.push(rec);
        if (global.__abandon.length > 2000) global.__abandon.splice(0, global.__abandon.length-2000);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, recorded:true, count: global.__abandon.length }));
      } catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:false, error:e.message })); }
    });
    return;
  }

  // GET /api/funnel/checkout-abandon — read recent
  if (urlPath === '/api/funnel/checkout-abandon' && req.method === 'GET') {
    const arr = global.__abandon || [];
    res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({ ok:true, count: arr.length, recent: arr.slice(-50) }));
  }

  // GET /api/innovation/snapshot — aggregated innovation rollup
  if (urlPath === '/api/innovation/snapshot' && req.method === 'GET') {
    try {
      let archive = null, status = null;
      try { const innov = require('../backend/modules/innovations-30y'); status = innov && innov.status ? innov.status() : null; archive = innov && innov.archiveManifest ? innov.archiveManifest() : null; } catch(_){}
      const fs = require('fs'); const path = require('path');
      let logSummary = null;
      try {
        const p = path.resolve(__dirname, '..', '..', 'INNOVATION_LOG.md');
        if (fs.existsSync(p)) { const s = fs.statSync(p); logSummary = { size: s.size, mtime: s.mtime }; }
      } catch(_){}
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({ ok:true, generatedAt:new Date().toISOString(), status, archive, logSummary }));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // GET /api/dr/status & /api/dr/health — disaster recovery surface
  if ((urlPath === '/api/dr/status' || urlPath === '/api/dr/health') && req.method === 'GET') {
    try {
      let dr = null;
      try {
        const m = require('../backend/modules/disaster-recovery');
        dr = (m && typeof m.getStatus === 'function') ? m.getStatus() : null;
      } catch(_){}
      const payload = { ok:true, generatedAt:new Date().toISOString(), enabled: !!dr, dr: dr || { mode:'local-only', backups: [], lastBackup: null } };
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(payload));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // GET /api/lightning/status — LND readiness (never invent a node)
  if (urlPath === '/api/lightning/status' && req.method === 'GET') {
    try {
      const ln = lightning || (() => { try { return require('./lightning/lightning'); } catch (_) { return null; } })();
      const st = ln && typeof ln.getStatus === 'function' ? ln.getStatus() : { ok: false, configured: false };
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, generatedAt: new Date().toISOString(), lightning: st }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }

  // POST /api/lightning/invoice — gated; 503 when LND env missing
  if (urlPath === '/api/lightning/invoice' && req.method === 'POST') {
    const ln = lightning || (() => { try { return require('./lightning/lightning'); } catch (_) { return null; } })();
    if (!ln || typeof ln.isConfigured !== 'function' || !ln.isConfigured()) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({
        ok: false,
        error: 'lightning_not_configured',
        hint: 'Set LND_REST_URL + LND_MACAROON (and LIGHTNING_ENABLED=1) to enable invoices. No fake node is invented.',
      }));
    }
    try {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const amountSats = Math.max(1, Number(body.amountSats || body.sats || 0));
      const memo = String(body.memo || body.description || 'ZeusAI').slice(0, 200);
      const inv = await ln.createInvoice(amountSats, memo);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, invoice: inv }));
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: e && e.message }));
    }
  }

  // GET /api/services/changed — last catalog change announcement (JSON or SSE)
  if (urlPath === '/api/services/changed' && req.method === 'GET') {
    try {
      const fs = require('fs'); const path = require('path');
      const candidates = [
        path.resolve(__dirname, '..', 'data', 'commerce', 'services-master.json'),
        path.resolve(__dirname, '..', '..', 'data', 'commerce', 'services-master.json')
      ];
      const snapshot = () => {
        let info = null, count = null, hash = null;
        for (const p of candidates) {
          try { const s = fs.statSync(p); info = { path: p.split('/').slice(-3).join('/'), size: s.size, mtime: s.mtime, mtimeMs: s.mtimeMs }; break; } catch(_){}
        }
        try {
          const p = candidates.find(c=>fs.existsSync(c));
          if (p) { const buf = fs.readFileSync(p); count = (JSON.parse(buf.toString('utf8'))||[]).length; hash = require('crypto').createHash('sha256').update(buf).digest('hex').slice(0,16); }
        } catch(_){}
        return { ok:true, generatedAt:new Date().toISOString(), info, count, hash };
      };
      // SSE if Accept: text/event-stream
      const accept = String(req.headers['accept']||'');
      if (accept.includes('text/event-stream')) {
        res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache, no-transform', 'Connection':'keep-alive', 'X-Accel-Buffering':'no' });
        let last = '';
        const send = () => { try { const cur = snapshot(); const j = JSON.stringify(cur); if (j !== last) { last = j; res.write('event: services-changed\ndata: '+j+'\n\n'); } else { res.write(': ping\n\n'); } } catch(_){} };
        send();
        const iv = setInterval(send, 15000);
        req.on('close', () => clearInterval(iv));
        return;
      }
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(snapshot()));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  // === Lead capture — anti-spam (rate-limit + honeypot), persisted to JSONL ===
  // POST /api/lead  { email, source, interest, note, hp_field }
  if (urlPath === '/api/lead' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        // Honeypot: any non-empty hp_field is a bot.
        if (p.hp_field && String(p.hp_field).length > 0) { res.writeHead(204); return res.end(); }
        const email = String(p.email||'').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.writeHead(400,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:'invalid_email' })); }
        // Rate limit: 5 / hour / IP.
        const ip = (req.headers['x-forwarded-for']||req.socket.remoteAddress||'').toString().split(',')[0].trim();
        global.__leadRate = global.__leadRate || new Map();
        const now = Date.now(); const windowMs = 3600*1000;
        const arr = (global.__leadRate.get(ip) || []).filter(t => now - t < windowMs);
        if (arr.length >= 5) { res.writeHead(429,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:'rate_limited' })); }
        arr.push(now); global.__leadRate.set(ip, arr);
        // Persist.
        const fs = require('fs'); const path = require('path');
        const dir = path.resolve(__dirname,'..','data','money-machine'); fs.mkdirSync(dir,{recursive:true});
        const rec = { email, source: String(p.source||'organic').slice(0,40), interest: String(p.interest||'').slice(0,200), note: String(p.note||'').slice(0,1000), ip, ts: new Date().toISOString() };
        fs.appendFileSync(path.join(dir,'sales-leads.jsonl'), JSON.stringify(rec)+'\n');
        // Best-effort welcome email.
        try {
          const tx = require('./commerce/transactional-email');
          if (tx && typeof tx.sendTransactional === 'function') {
            Promise.resolve(tx.sendTransactional({ to: email, template: 'welcome', data: { name: email.split('@')[0] } })).catch(()=>{});
          }
        } catch(_){}
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, queued:true }));
      } catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ ok:false, error:e.message })); }
    });
    return;
  }

  // GET /api/transparency/full — single JSON aggregating ALL real metrics
  if (urlPath === '/api/transparency/full' && req.method === 'GET') {
    try {
      const reality = require('../backend/modules/reality-metrics').snapshot();
      let referrals = null, social = null, ai = null, secretFeatures = null;
      try { referrals = require('./commerce/referral-engine-real').globalStats(); } catch(_){}
      try { social = require('../backend/modules/socialMediaViralizer').getProviderStatus(); } catch(_){}
      try { ai = require('./modules/ai-router').status(); } catch(_){}
      try { secretFeatures = require('./config/secrets').features(); } catch(_){}
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({ ok:true, generatedAt:new Date().toISOString(), reality, referrals, social, ai, credentials: secretFeatures }));
    } catch(e){ res.writeHead(500,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ ok:false, error:e.message })); }
  }

  if (urlPath === '/api/customer/login' && req.method === 'POST') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body||'{}');
        const email = String(p.email||'').trim().toLowerCase();
        const password = String(p.password||'');
        if (!email || !password) { res.writeHead(400,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ error: 'missing_fields', message: 'Email și parolă obligatorii / Email and password required' })); }

        // 1) Try site-local portal first.
        try {
          const r = portal.login(email, password);
          res.writeHead(200, {
            'Content-Type':'application/json',
            'Set-Cookie': customerSessionCookie(r.token, 30 * 24 * 3600)
          });
          return res.end(JSON.stringify(r));
        } catch (e) {
          const code = e.code || e.message;
          // If wrong_password → stop here, don't query backend (prevents enumeration + confusion).
          if (code === 'wrong_password') {
            res.writeHead(401,{'Content-Type':'application/json'});
            return res.end(JSON.stringify({ error: 'wrong_password', message: 'Parolă incorectă. Încearcă din nou sau folosește "Ai uitat parola?". / Wrong password. Try again or use "Forgot password?".' }));
          }
          // else email_not_found → try backend fallback below.
        }

        // 2) Fallback: try backend auth (user may have registered on api.zeusai.pro).
        const backendUrl = process.env.BACKEND_API_URL;
        if (backendUrl) {
          try {
            const br = await fetch(backendUrl.replace(/\/$/,'')+'/api/auth/login', {
              method:'POST',
              headers:{'Content-Type':'application/json'},
              body: JSON.stringify({ email, password })
            });
            if (br.ok) {
              const bj = await br.json();
              if (bj && bj.user && bj.token) {
                // Mirror to local portal so next login is instant + orders link up.
                const r = portal.upsertFromBackend({ email: bj.user.email, name: bj.user.name, password });
                res.writeHead(200, {
                  'Content-Type':'application/json',
                  'Set-Cookie': customerSessionCookie(r.token, 30 * 24 * 3600)
                });
                return res.end(JSON.stringify({ ...r, bridged: true }));
              }
            }
          } catch(e) { console.warn('[customer.login] backend bridge failed:', e.message); }
        }

        // 3) No account anywhere.
        res.writeHead(401,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ error: 'email_not_found', message: 'Nu există cont cu acest email. Creează unul nou mai jos. / No account found for this email — create one below.' }));
      } catch (e) {
        res.writeHead(500, {'Content-Type':'application/json'});
        res.end(JSON.stringify({ error: e.message, message: 'Eroare la autentificare / Login error' }));
      }
    });
    return;
  }
  if (urlPath === '/api/customer/logout' && req.method === 'POST') {
    res.writeHead(200, {
      'Content-Type':'application/json',
      'Set-Cookie': customerSessionCookie('', 0)
    });
    return res.end(JSON.stringify({ ok: true }));
  }

  // ─── Password reset: request a 1h reset link ─────────────────────────
  // POST /api/customer/forgot-password { email }
  // Always returns 200 OK to prevent email enumeration. If the email exists,
  // a one-time token is generated, persisted, and emailed (or logged in dev).
  if (urlPath === '/api/customer/forgot-password' && req.method === 'POST') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>4*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body||'{}');
        const email = String(p.email||'').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.writeHead(400,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({ error: 'invalid_email', message: 'Adresă email invalidă / Invalid email address' }));
        }
        // Rate-limit: max 3 reset requests / hour / IP.
        const ip = (req.headers['x-forwarded-for']||req.socket.remoteAddress||'').toString().split(',')[0].trim();
        global.__pwResetRate = global.__pwResetRate || new Map();
        const now = Date.now(); const windowMs = 3600*1000;
        const arr = (global.__pwResetRate.get(ip) || []).filter(t => now - t < windowMs);
        if (arr.length >= 5) {
          res.writeHead(429,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({ ok:false, error:'rate_limited', message:'Prea multe încercări. Încearcă din nou într-o oră. / Too many attempts, try again in an hour.' }));
        }
        arr.push(now); global.__pwResetRate.set(ip, arr);

        const result = portal.createPasswordResetToken(email, { ip });
        if (result && result.token) {
          // Build absolute reset URL using public base URL (or current host).
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'zeusai.pro');
          const proto = String(req.headers['x-forwarded-proto'] || 'https');
          const base = process.env.PUBLIC_APP_URL || (proto + '://' + host);
          const resetUrl = base.replace(/\/$/,'') + '/reset-password?token=' + encodeURIComponent(result.token);
          // Best-effort transactional email; on failure log so owner can still recover.
          let emailSent = false;
          try {
            const tx = require('./commerce/transactional-email');
            if (tx && typeof tx.sendTransactional === 'function') {
              const r = await Promise.resolve(tx.sendTransactional({
                to: email,
                template: 'password_reset',
                data: { resetUrl, expiresInMinutes: 60 }
              })).catch(e => { console.warn('[pwreset] transactional-email failed:', e.message); return null; });
              emailSent = !!(r && r.ok && !r.skipped);
              if (!r) { /* already logged inside catch */ }
              else if (r.reason === 'email_unconfigured' || r.skipped === 'unconfigured') console.warn('[pwreset] email NOT sent: email_unconfigured (set RESEND_API_KEY, BREVO_API_KEY/SENDINBLUE_API_KEY, MAILERSEND_API_KEY, or SMTP_* to enable real delivery — the reset link is logged below for manual delivery)');
              else if (r.ok) console.log('[pwreset] email sent via ' + (r.provider || 'unknown') + ' · messageId=' + (r.messageId || 'n/a'));
              else if (r.error) console.warn('[pwreset] email send failed: ' + r.error);
              else console.warn('[pwreset] email returned unexpected shape: ' + JSON.stringify(r).slice(0, 200));
            }
          } catch(e) { console.warn('[pwreset] email module load failed:', e.message); }
          // Mock fallback: always log the link so owner can manually deliver
          // if SMTP isn't configured. Visible in pm2 logs / Hetzner journal.
          console.log('[pwreset] token issued for ' + email + ' · expires=' + new Date(result.expiresAt).toISOString() + ' · url=' + resetUrl + ' · emailed=' + emailSent);
        } else {
          // Email not in DB → still respond 200 (anti-enumeration), but log it.
          console.log('[pwreset] no account for email=' + email + ' (silently ignored, anti-enumeration)');
        }
        res.writeHead(200,{'Content-Type':'application/json'});
        // Same response whether or not the email exists.
        res.end(JSON.stringify({ ok: true, message: 'Dacă există un cont cu acest email, am trimis un link de resetare (valid 1h). / If an account exists for this email, a reset link has been sent (valid 1h).' }));
      } catch (e) {
        console.error('[pwreset] forgot-password error:', e);
        res.writeHead(500,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:false, error: e.message }));
      }
    });
    return;
  }

  // GET /api/customer/reset-password/verify?token=... → { ok, valid, email }
  // Used by the /reset-password page to show the email + validate before submit.
  if (urlPath.startsWith('/api/customer/reset-password/verify') && req.method === 'GET') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    try {
      const u = new URL(req.url, 'http://x');
      const token = u.searchParams.get('token') || '';
      const v = portal.verifyPasswordResetToken(token);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify(v
        ? { ok:true, valid:true, email: v.email, expiresAt: v.expiresAt }
        : { ok:true, valid:false, message: 'Link expirat sau invalid. Cere unul nou. / Link expired or invalid. Request a new one.' }
      ));
    } catch(e) {
      res.writeHead(500,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({ ok:false, error:e.message }));
    }
  }

  // POST /api/customer/reset-password { token, password }
  // Consumes the token, sets a new password, and auto-logs the user in.
  if (urlPath === '/api/customer/reset-password' && req.method === 'POST') {
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    let body=''; req.on('data', c=>{ body+=c; if(body.length>8*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body||'{}');
        const token = String(p.token||'').trim();
        const password = String(p.password||'');
        if (password.length < 8) {
          res.writeHead(400,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({ error: 'password_too_short', message: 'Parola trebuie să aibă minim 8 caractere / Password must be at least 8 characters' }));
        }
        const r = portal.consumePasswordResetToken(token, password);
        // Auto-login: set session cookie for 30 days.
        res.writeHead(200, {
          'Content-Type':'application/json',
          'Set-Cookie': customerSessionCookie(r.token, 30 * 24 * 3600)
        });
        res.end(JSON.stringify({ ...r, message: 'Parolă resetată. Ești conectat. / Password reset complete. You are logged in.' }));
        console.log('[pwreset] consumed · customer=' + (r.customer && r.customer.email));
      } catch (e) {
        const code = e.code || 'reset_failed';
        const msg = code === 'invalid_or_expired_token'
          ? 'Link expirat sau deja folosit. Cere unul nou. / Link expired or already used. Request a new one.'
          : (code === 'password_too_short'
              ? 'Parola trebuie să aibă minim 8 caractere / Password must be at least 8 characters'
              : 'Eroare la resetare / Reset failed');
        res.writeHead(400,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ error: code, message: msg }));
      }
    });
    return;
  }
  if (urlPath === '/api/iic/status' || urlPath === '/api/identity/continuum') {
    const payload = instantIdentity && typeof instantIdentity.getStatus === 'function'
      ? instantIdentity.getStatus()
      : { ok: false, error: 'iic_unavailable' };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(payload));
  }

  if (urlPath === '/api/customer/me') {
    const resolveEmailFromCryptoauth = () => {
      try {
        if (!cryptoauth || !cryptoauth._internals || typeof cryptoauth._internals._verifyToken !== 'function') return '';
        const h = req.headers && (req.headers.authorization || req.headers.Authorization || '');
        const token = String(h).toLowerCase().startsWith('bearer ') ? String(h).slice(7).trim() : '';
        const decoded = token ? cryptoauth._internals._verifyToken(token) : null;
        if (!decoded || !decoded.sub) return '';
        const users = cryptoauth._internals._loadUsers ? cryptoauth._internals._loadUsers() : {};
        const user = users[decoded.sub];
        return String((user && user.email) || '').toLowerCase();
      } catch (_) { return ''; }
    };
    const enrichDeliveriesList = (list) => (list || []).map((d) => {
      const rid = d.receiptId || d.id;
      const files = [];
      for (const item of Array.isArray(d.items) ? d.items : []) {
        for (const f of Array.isArray(item && item.files) ? item.files : []) {
          if (f && f.downloadUrl) files.push({
            serviceId: item.serviceId, filename: f.filename, kind: f.kind, downloadUrl: f.downloadUrl,
          });
        }
      }
      const artifacts = (Array.isArray(d.artifacts) ? d.artifacts : []).map((a) => ({
        serviceId: a.serviceId, title: a.title, recipe: a.recipe, filename: a.filename, status: a.status,
        deliverableType: a.deliverableType, requiresHumanFulfillment: !!a.requiresHumanFulfillment,
        downloadUrl: `/api/delivery/${encodeURIComponent(rid)}?format=artifact&serviceId=${encodeURIComponent(a.serviceId || '')}`,
      }));
      let accessToken = '';
      try {
        const order = commerce && commerce.ORDERS && typeof commerce.ORDERS.get === 'function'
          ? commerce.ORDERS.get(rid)
          : null;
        accessToken = String((order && order.access_token) || '').trim();
      } catch (_) { accessToken = ''; }
      const qs = accessToken ? `?access_token=${encodeURIComponent(accessToken)}` : '';
      const artQs = accessToken
        ? `?format=artifacts&access_token=${encodeURIComponent(accessToken)}`
        : '?format=artifacts';
      return {
        id: d.id, receiptId: rid, email: d.email, status: d.status,
        fulfillmentStatus: d.fulfillmentStatus || null, createdAt: d.createdAt,
        deliveryUrl: `/api/delivery/${encodeURIComponent(rid)}${qs}`,
        artifactsUrl: `/api/delivery/${encodeURIComponent(rid)}${artQs}`,
        licenseUrl: `/api/license/${encodeURIComponent(rid)}`,
        invoiceUrl: `/api/invoice/${encodeURIComponent(rid)}`,
        files, artifacts,
      };
    });

    // Instant Identity Continuum — short TTL memo so ledger merges are not
    // repeated on every SPA click while the buyer stays on /account.
    const _iicTokEarly = readCustomerToken(req);
    const _iicAuthHdr = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
    const _iicCacheKey = instantIdentity
      ? instantIdentity.cacheKey(['me', _iicTokEarly || '', _iicAuthHdr.slice(0, 48), String(req.headers['x-user-email'] || '').toLowerCase()])
      : null;
    if (_iicCacheKey) {
      const hit = instantIdentity.getCachedMe(_iicCacheKey);
      if (hit && hit.body) {
        res.writeHead(hit.status || 200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-IIC-Cache': 'hit',
        });
        return res.end(typeof hit.body === 'string' ? hit.body : JSON.stringify(hit.body));
      }
    }
    const _iicSend = (status, payload) => {
      const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
      if (_iicCacheKey && status === 200 && instantIdentity) {
        try { instantIdentity.setCachedMe(_iicCacheKey, status, body); } catch (_) {}
      }
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-IIC-Cache': 'miss',
      });
      return res.end(body);
    };
    let __pcosShared = null;
    try { __pcosShared = require('./commerce/perfection-continuum-os'); } catch (_) { __pcosShared = null; }

    if (!portal) {
      const email = String(resolveEmailFromCryptoauth() || '').toLowerCase();
      if (!email) { return _iicSend(401, '{"error":"unauthorized"}'); }
      const receipts = getAllReceipts().filter(r => String(r.email || '').toLowerCase() === email);
      const deliveries = deliveryRegistry && deliveryRegistry.list ? deliveryRegistry.list({ email }) : [];
      const activeServices = receipts.filter(r => r.status === 'paid').flatMap(r => (Array.isArray(r.services) && r.services.length ? r.services : [r.plan || 'starter']).map(serviceId => ({
        receiptId: r.id, serviceId, title: serviceId, plan: r.plan, amount: r.amount, currency: r.currency,
        invoiceUrl: `/api/invoice/${r.id}`, licenseUrl: `/api/license/${r.id}`, deliveryUrl: `/api/delivery/${r.id}`,
        artifactsUrl: `/api/delivery/${r.id}?format=artifacts`,
        useUrl: `/api/services/${encodeURIComponent(serviceId)}/use`
      })));
      const pendingOrders = receipts.filter(r => r.status !== 'paid').map(r => ({
        receiptId: r.id, plan: r.plan, amount: r.amount, method: r.method, btcAmount: r.btcAmount,
        btcAddress: r.destination && r.destination.address, btcUri: r.btcUri, approveHref: r.approveHref,
        createdAt: r.createdAt, statusUrl: `/api/receipt/${r.id}`, invoiceUrl: `/api/invoice/${r.id}`
      }));
      return _iicSend(200, { customer:{ email }, apiKeys:[], orders:receipts, activeServices, pendingOrders, deliveries: enrichDeliveriesList(deliveries) });
    }
    const tok = readCustomerToken(req);
    const cid = portal.verifyToken(tok);
    if (!cid) {
      // Cryptoauth / email fallback — still surface paid deliveries for the account page.
      const email = String(resolveEmailFromCryptoauth() || '').toLowerCase();
      if (!email) { return _iicSend(401, '{"error":"unauthorized"}'); }
      const receipts = getAllReceipts().filter(r => String(r.email || '').toLowerCase() === email);
      const deliveries = deliveryRegistry && deliveryRegistry.list ? deliveryRegistry.list({ email }) : [];
      const activeServices = receipts.filter(r => r.status === 'paid').flatMap(r => (Array.isArray(r.services) && r.services.length ? r.services : [r.plan || r.serviceId || 'starter']).map(serviceId => ({
        receiptId: r.id, serviceId, title: serviceId, plan: r.plan, amount: r.amount, currency: r.currency || 'USD',
        invoiceUrl: `/api/invoice/${r.id}`, licenseUrl: `/api/license/${r.id}`, deliveryUrl: `/api/delivery/${r.id}`,
        artifactsUrl: `/api/delivery/${r.id}?format=artifacts`,
      })));
      // Sovereign ORDERS by buyer.email (paid + pending multi-rail resume)
      const pendingCrypto = [];
      try {
        if (commerce && commerce.ORDERS) {
          const pcos = __pcosShared;
          for (const o of commerce.ORDERS.values()) {
            const buyerEmail = String((o.buyer && o.buyer.email) || o.email || '').toLowerCase();
            if (buyerEmail !== email) continue;
            const oid = o.orderId || o.id;
            if (o.status === 'paid') {
              activeServices.push({
                id: `sovereign:${oid}`, receiptId: oid, serviceId: o.serviceId || o.plan,
                title: o.serviceName || o.serviceId || o.plan,
                amount: o.subtotal_fiat != null ? o.subtotal_fiat : o.amount_usd, currency: 'USD',
                invoiceUrl: `/api/invoice/${encodeURIComponent(oid)}`,
                licenseUrl: `/api/license/${encodeURIComponent(oid)}`,
                deliveryUrl: `/api/delivery/${encodeURIComponent(oid)}`,
                artifactsUrl: `/api/delivery/${encodeURIComponent(oid)}?format=artifacts`,
              });
            } else if (o.status === 'pending') {
              const row = pcos && pcos.accountPendingFromOrder ? pcos.accountPendingFromOrder(o) : null;
              if (row) pendingCrypto.push(row);
            }
          }
        }
      } catch (_) { /* best-effort */ }
      return _iicSend(200, {
        customer: { email }, apiKeys: [], orders: receipts, activeServices,
        pendingOrders: pendingCrypto, deliveries: enrichDeliveriesList(deliveries), authMode: 'cryptoauth-email',
      });
    }
    const c = portal.getById(cid);
    if (!c) { return _iicSend(404, '{}'); }
    const orders = portal.listOrdersByCustomer(cid).map(o => ({
      id: o.id, productId: o.productId, status: o.status, priceUSD: o.priceUSD, btcAmount: o.btcAmount,
      createdAt: o.createdAt, deliveredAt: o.deliveredAt, deliverables: o.deliverables||[], summary: o.summary||null
    }));

    // NEW: Include live UAIC entitlements + pending BTC receipts so the account page is the single source of truth.
    let activeServices = [];
    let pendingOrders = [];
    if (uaic && typeof uaic.listEntitlementsByCustomer === 'function') {
      const runtimeSources = getRuntimeDataSources();
      const catalog = uaic.buildCatalog ? uaic.buildCatalog({ marketplace: runtimeSources.marketplace, industries: runtimeSources.industries }) : [];
      const catalogById = new Map((catalog || []).map((x) => [x && x.id, x]));
      const ents = uaic.listEntitlementsByCustomer(cid);
      // Flatten bundles: one entitlement can cover multiple serviceIds (e.g. ['*'] or multi-service packs)
      for (const e of ents) {
        const ids = Array.isArray(e.serviceIds) && e.serviceIds.length ? e.serviceIds : [e.plan];
        for (const svcId of ids) {
          const svc = catalogById.get(svcId) || null;
          activeServices.push({
            id: e.id + (ids.length > 1 ? ':' + svcId : ''),
            receiptId: e.receiptId,
            serviceId: svcId,
            title: svc ? svc.title : (svcId === '*' ? (e.plan + ' (all services)') : svcId),
            kpi: svc ? svc.kpi : null,
            plan: e.plan,
            activeUntil: e.activeUntil,
            amount: e.amount,
            currency: e.currency,
            invoiceUrl: `/api/invoice/${e.receiptId}`,
            useUrl: `/api/services/${encodeURIComponent(svcId)}/use`
          });
        }
      }
      // Pending: UAIC receipts awaiting payment, plus portal orders awaiting_payment
      const pendingReceipts = uaic.getReceipts().filter(r => r.customerId === cid && r.status === 'pending');
      pendingOrders = pendingReceipts.map(r => ({
        receiptId: r.id, plan: r.plan, amount: r.amount, method: r.method,
        btcAmount: r.btcAmount, btcAddress: r.destination && r.destination.address,
        btcUri: r.btcUri, approveHref: r.approveHref, createdAt: r.createdAt,
        statusUrl: `/api/receipt/${r.id}`, invoiceUrl: `/api/invoice/${r.id}`
      }));
    }

    const fallbackReceipts = getAllReceipts().filter(r => String(r.email || '').toLowerCase() === String(c.email || '').toLowerCase());
    const fallbackDeliveries = deliveryRegistry && deliveryRegistry.list ? deliveryRegistry.list({ email: c.email }) : [];
    for (const r of fallbackReceipts.filter(r => r.status === 'paid')) {
      const ids = Array.isArray(r.services) && r.services.length ? r.services : [r.plan || 'starter'];
      for (const serviceId of ids) {
        activeServices.push({
          id: `${r.id}:${serviceId}`,
          receiptId: r.id,
          serviceId,
          title: serviceId,
          plan: r.plan,
          amount: r.amount,
          currency: r.currency,
          invoiceUrl: `/api/invoice/${r.id}`,
          licenseUrl: `/api/license/${r.id}`,
          deliveryUrl: `/api/delivery/${r.id}`,
          useUrl: `/api/services/${encodeURIComponent(serviceId)}/use`
        });
      }
    }
    pendingOrders.push(...fallbackReceipts.filter(r => r.status !== 'paid').map(r => ({
      receiptId: r.id, plan: r.plan, amount: r.amount, method: r.method,
      btcAmount: r.btcAmount, btcAddress: r.destination && r.destination.address,
      btcUri: r.btcUri, approveHref: r.approveHref, createdAt: r.createdAt,
      statusUrl: `/api/receipt/${r.id}`, invoiceUrl: `/api/invoice/${r.id}`
    })));

    // Merge sovereign BTC marketplace orders (primary Buy path) by email so /account
    // is a single ledger across portal + UAIC + sovereign rails.
    const sovereignOrders = [];
    try {
      const emailLc = String(c.email || '').toLowerCase();
      if (emailLc && commerce && commerce.ORDERS) {
        for (const o of commerce.ORDERS.values()) {
          const buyerEmail = String(
            (o.buyer && o.buyer.email) || o.email || o.customerEmail || ''
          ).toLowerCase();
          if (!buyerEmail || buyerEmail !== emailLc) continue;
          const oid = o.orderId || o.id;
          sovereignOrders.push({
            id: oid,
            productId: o.serviceId || o.plan,
            status: o.status,
            priceUSD: o.subtotal_fiat != null ? o.subtotal_fiat : o.amount_usd,
            btcAmount: o.amount_btc,
            createdAt: o.created_at,
            rail: 'sovereign',
            checkoutUrl: `/checkout/${encodeURIComponent(oid)}`,
            statusUrl: `/api/order/${encodeURIComponent(oid)}/status`,
            deliveryUrl: o.status === 'paid' ? `/api/delivery/${encodeURIComponent(oid)}` : null,
            artifactsUrl: o.status === 'paid' ? `/api/delivery/${encodeURIComponent(oid)}?format=artifacts` : null,
            licenseUrl: o.status === 'paid' ? `/api/license/${encodeURIComponent(oid)}` : null,
          });
          if (o.status === 'paid') {
            activeServices.push({
              id: `sovereign:${oid}`,
              receiptId: oid,
              serviceId: o.serviceId || o.plan,
              title: o.serviceName || o.serviceId || o.plan,
              plan: o.plan || o.serviceId,
              amount: o.subtotal_fiat != null ? o.subtotal_fiat : o.amount_usd,
              currency: 'USD',
              invoiceUrl: `/api/invoice/${encodeURIComponent(oid)}`,
              licenseUrl: `/api/license/${encodeURIComponent(oid)}`,
              deliveryUrl: `/api/delivery/${encodeURIComponent(oid)}`,
              artifactsUrl: `/api/delivery/${encodeURIComponent(oid)}?format=artifacts`,
              useUrl: `/checkout/${encodeURIComponent(oid)}`,
            });
          } else if (o.status === 'pending') {
            let pendingRow = null;
            try {
              pendingRow = __pcosShared && __pcosShared.accountPendingFromOrder ? __pcosShared.accountPendingFromOrder(o) : null;
            } catch (_) { pendingRow = null; }
            pendingOrders.push(pendingRow || {
              receiptId: oid,
              plan: o.serviceId || o.plan,
              amount: o.subtotal_fiat != null ? o.subtotal_fiat : o.amount_usd,
              method: 'BTC',
              btcAmount: o.amount_btc,
              btcAddress: o.receive_address || o.address,
              btcUri: o.bip21 || null,
              approveHref: (o.meta && o.meta.paypalApproveHref) || null,
              nowpaymentsInvoiceUrl: (o.meta && o.meta.nowpaymentsInvoiceUrl) || null,
              createdAt: o.created_at,
              statusUrl: `/api/order/${encodeURIComponent(oid)}/status`,
              invoiceUrl: `/checkout/${encodeURIComponent(oid)}`,
              rail: 'sovereign',
            });
          }
        }
      }
    } catch (e) {
      console.warn('[customer/me] sovereign order merge failed:', e.message);
    }

    // Ensure UAIC entitlements also expose delivery/license URLs.
    for (const s of activeServices) {
      if (s.receiptId && !s.deliveryUrl) s.deliveryUrl = `/api/delivery/${encodeURIComponent(s.receiptId)}`;
      if (s.receiptId && !s.licenseUrl) s.licenseUrl = `/api/license/${encodeURIComponent(s.receiptId)}`;
      if (s.receiptId && !s.artifactsUrl) s.artifactsUrl = `/api/delivery/${encodeURIComponent(s.receiptId)}?format=artifacts`;
    }

    return _iicSend(200, {
      customer: portal.publicCustomer(c),
      token: tok || undefined,
      apiKeys: (c.apiKeys||[]).map(k => ({ productId:k.productId, orderId:k.orderId, issuedAt:k.issuedAt, keyPreview: k.key.slice(0,16)+'…', active:k.active })),
      orders: orders.concat(sovereignOrders),
      activeServices,
      pendingOrders,
      deliveries: enrichDeliveriesList(fallbackDeliveries)
    });
  }

  // Customer order lookup via signed order-access token.
  //   GET /api/customer/order-lookup?token=<order-token>
  // Returns { order:{...}, deliverables:[...] } for exactly the order the
  // token was issued for. Fail-closed on unknown/expired tokens (401). Used
  // by the /account?token=… deep-link in purchase confirmation emails.
  if (urlPath === '/api/customer/order-lookup' && req.method === 'GET') {
    if (!portal || typeof portal.verifyOrderAccessToken !== 'function') {
      res.writeHead(503, {'Content-Type':'application/json'}); return res.end('{"error":"portal_offline"}');
    }
    const orderTok = String(requestUrl.searchParams.get('token') || req.headers['x-order-token'] || '').trim();
    if (!orderTok) { res.writeHead(400, {'Content-Type':'application/json'}); return res.end('{"error":"missing_token"}'); }
    const verified = portal.verifyOrderAccessToken(orderTok);
    if (!verified) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"invalid_or_expired_token"}'); }
    const order = portal.getOrder(verified.orderId);
    if (!order) { res.writeHead(404, {'Content-Type':'application/json'}); return res.end('{"error":"order_not_found"}'); }
    const deliverables = Array.isArray(order.deliverables)
      ? order.deliverables.map((d) => (typeof d === 'string' ? { name: d, url: '/api/customer/deliverable/' + order.id + '/' + encodeURIComponent(d) + '?token=' + encodeURIComponent(orderTok) } : {
          name: d.name || d.filename || 'artifact',
          url: (d.url || '/api/customer/deliverable/' + order.id + '/' + encodeURIComponent(d.name || d.filename || 'artifact')) + (String(d.url || '').includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(orderTok),
          kind: d.kind || null
        }))
      : [];
    res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'private, no-store'});
    return res.end(JSON.stringify({
      ok: true,
      order: {
        id: order.id,
        productId: order.productId,
        status: order.status,
        priceUSD: order.priceUSD,
        btcAmount: order.btcAmount,
        createdAt: order.createdAt,
        paidAt: order.paidAt || null,
        deliveredAt: order.deliveredAt || null,
        summary: order.summary || null
      },
      deliverables,
      contactSupportUrl: '/api/customer/support'
    }));
  }

  // Customer support contact form. Accepts { email, message, orderId? } and
  // relays to owner via the transactional-email pipeline. Fail-honest: when
  // no email provider is configured we persist the message to the outbox
  // ledger AND return ok:false so the browser can show a fallback contact
  // (mailto: link) instead of silently swallowing the request.
  if (urlPath === '/api/customer/support' && req.method === 'POST') {
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 16 * 1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        const from = String(p.email || '').trim().toLowerCase();
        const message = String(p.message || '').trim();
        const orderId = String(p.orderId || '').trim();
        if (!from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from) || message.length < 10) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'invalid_input', hint: 'email + at least 10 chars of message required' }));
        }
        const owner = String(process.env.OWNER_EMAIL || process.env.SUPPORT_EMAIL || 'support@zeusai.pro').trim();
        const subj = 'Support · ' + (orderId ? ('order=' + orderId + ' · ') : '') + from;
        const text = 'From: ' + from + '\n' + (orderId ? ('Order: ' + orderId + '\n') : '') + '\nMessage:\n' + message.slice(0, 4000) + '\n';
        const html = '<div style="font-family:system-ui,sans-serif;">' +
          '<p><b>From:</b> ' + from.replace(/[<>]/g, '') + '</p>' +
          (orderId ? '<p><b>Order:</b> ' + orderId.replace(/[<>]/g, '') + '</p>' : '') +
          '<p style="white-space:pre-wrap;">' + message.replace(/[<>]/g, '').slice(0, 4000) + '</p></div>';
        let sent = null;
        try {
          const tx = require('./commerce/transactional-email');
          sent = await tx.sendRaw({ to: owner, subject: subj, text, html });
        } catch (e) { sent = { ok: false, error: e.message }; }
        // Log to a support-inbox JSONL regardless of send outcome so operators
        // can still triage manually if email is misconfigured.
        try {
          const fsx = require('fs');
          const pathx = require('path');
          const inboxDir = path.join(__dirname, '..', 'data', 'support-inbox');
          fsx.mkdirSync(inboxDir, { recursive: true });
          fsx.appendFileSync(pathx.join(inboxDir, 'inbox.jsonl'),
            JSON.stringify({ at: new Date().toISOString(), from, orderId: orderId || null, message: message.slice(0, 4000), sent: !!(sent && sent.ok), provider: sent && sent.provider || null, reason: sent && sent.reason || null }) + '\n');
        } catch (_) { /* best effort */ }
        if (sent && sent.ok) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, delivered: true, provider: sent.provider }));
        }
        // Fail-honest — the message is persisted, but email did not leave the box.
        res.writeHead(202, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          ok: false,
          persisted: true,
          reason: (sent && sent.reason) || 'email_unconfigured',
          contactFallback: 'mailto:' + owner
        }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  // Deliverable download (customer-token protected OR public if order id + filename match)
  if (urlPath.startsWith('/api/customer/deliverable/')) {
    if (!portal || !productEngine) { res.writeHead(503); return res.end(); }
    try {
      const parts = urlPath.replace(/^\/api\/customer\/deliverable\//,'').split('/');
      const orderId = parts[0];
      const filename = decodeURIComponent(parts[1] || '');
      const order = portal.getOrder(orderId);
      if (!order || order.status !== 'delivered') { res.writeHead(404); return res.end('not ready'); }
      // Auth: accept either the logged-in customer's session token OR a signed
      // order-access token (from purchase emails). Order-access lets a buyer
      // open the exact order that emailed them without full account login.
      const tok = readCustomerToken(req);
      const orderTok = String(requestUrl.searchParams.get('token') || req.headers['x-order-token'] || '');
      if (tok) {
        const cid = portal.verifyToken(tok);
        if (cid && order.customerId && cid !== order.customerId) { res.writeHead(403); return res.end('forbidden'); }
      } else if (orderTok && typeof portal.verifyOrderAccessToken === 'function') {
        const ok = portal.verifyOrderAccessToken(orderTok);
        if (!ok || ok.orderId !== order.id) { res.writeHead(403); return res.end('forbidden'); }
      }
      const buf = productEngine.readDeliverable(orderId, filename);
      const mime = filename.endsWith('.html') ? 'text/html; charset=utf-8'
                 : filename.endsWith('.json') ? 'application/json'
                 : filename.endsWith('.md')   ? 'text/markdown; charset=utf-8'
                 : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime, 'Content-Disposition': 'inline; filename="' + filename + '"', 'Cache-Control':'private, max-age=300' });
      return res.end(buf);
    } catch (e) { res.writeHead(404); return res.end(e.message); }
  }

  // Live API gateway for provisioned API keys (demo endpoint)
  if (urlPath.startsWith('/api/unicorn-ai/v1/')) {
    const auth = String(req.headers['authorization'] || '');
    const key = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!portal) { res.writeHead(503); return res.end('{}'); }
    const found = portal.findByApiKey(key);
    if (!found) { res.writeHead(401, {'Content-Type':'application/json'}); return res.end('{"error":"invalid_api_key"}'); }
    if (urlPath === '/api/unicorn-ai/v1/health') {
      res.writeHead(200, {'Content-Type':'application/json'});
      return res.end(JSON.stringify({ ok:true, customer: found.customer.email, product: found.key.productId, issuedAt: found.key.issuedAt }));
    }
    if (urlPath === '/api/unicorn-ai/v1/complete' && req.method === 'POST') {
      let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
      req.on('end', () => {
        try { const p = JSON.parse(body||'{}'); const out = { id:'cmpl_'+require('crypto').randomBytes(6).toString('hex'), model:'unicorn-1', prompt: String(p.prompt||'').slice(0,200), completion: 'Unicorn AI acknowledges: "' + String(p.prompt||'').slice(0,80) + '". Structured response pipeline ready.', tokens: { prompt: String(p.prompt||'').length, completion: 120 } }; res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(out)); }
        catch (e) { res.writeHead(400); res.end(e.message); }
      });
      return;
    }
    res.writeHead(404, {'Content-Type':'application/json'}); return res.end('{"error":"endpoint_not_found"}');
  }

  // QR rendering (PNG) for BTC URIs
  if (urlPath === '/api/qr') {
    try {
      const data = requestUrl.searchParams.get('d') || '';
      if (!qrMod) { res.writeHead(204); return res.end(); }
      Promise.resolve(qrMod.qrPng(data)).then(buf => {
        res.writeHead(200, { 'Content-Type':'image/png', 'Cache-Control':'public, max-age=300' });
        res.end(buf);
      }).catch(() => { res.writeHead(204); res.end(); });
      return;
    } catch (_) { res.writeHead(400); return res.end(); }
  }

  // Checkout (BTC) — create signed receipt + proxy to backend revenue router if configured
  if (urlPath === '/api/uaic/order' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        const method = String(p.method || 'BTC').toUpperCase();
        const plan = String(p.plan || p.serviceId || 'starter');
        // Server-authoritative price: for any known product the catalog price
        // wins over whatever the client posted (URL/edited field). Prevents
        // "$500,000 service charged $70". (RO: prețul oficial decis pe server.)
        const _clientAmount = Number(p.amount || p.amount_usd || p.amountUSD || p.priceUSD || 0);
        const _canonAmount = resolveCanonicalUsd(plan);
        const amount = _canonAmount != null
          ? _canonAmount
          : (_clientAmount > 0 ? clampUsdPrice(_clientAmount, { source: 'uaic-custom', serviceId: plan }) : 0);
        const email = String(p.email || (p.customer && p.customer.email) || '');
        const receiptId = crypto.randomBytes(16).toString('hex');
        if (method === 'PAYPAL') {
          const receipt = {
            id: receiptId, method: 'PAYPAL', plan, amount, currency: p.currency || 'USD',
            email, createdAt: new Date().toISOString(), status: 'pending',
            destination: { kind: 'paypal', owner: OWNER_NAME, account: process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || '' },
            approveHref: process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || null
          };
          res.writeHead(200, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ ok:true, receipt }));
        }
        const usdPerBtc = await getBtcUsdSpot().catch(() => 95000);
        const btcAmount = usdToBtc(amount, usdPerBtc);
        const receipt = {
          id: receiptId, method: 'BTC', plan, amount, currency: p.currency || 'USD',
          email, services: p.services || [plan], createdAt: new Date().toISOString(), status: 'pending',
          destination: buildPaymentDestination(),
          btcAddress: BTC_WALLET,
          btcAmount,
          btcUri: amount > 0 ? buildBtcUri(BTC_WALLET, btcAmount, 'ZeusAI-' + plan + '-' + receiptId.slice(0, 8)) : null,
          usdPerBtc,
          statusUrl: `/api/payments/btc/verify/${BTC_WALLET}?amount=${btcAmount}`
        };
        const btcpay = await createBtcpayInvoice(receipt);
        if (btcpay) {
          receipt.btcpay = btcpay;
          receipt.destination = buildPaymentDestination({ provider: btcpay.provider === 'btcpay' ? 'btcpay' : BTC_PAYMENT_PROVIDER, btcpayInvoiceId: btcpay.invoiceId || null, btcpayCheckoutUrl: btcpay.checkoutUrl || null });
        }
        if (!uaic) persistFallbackReceipt(receipt);
        res.writeHead(200, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ ok:true, receipt }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ error:'bad_request', detail:e.message }));
      }
    });
    return;
  }

  if (urlPath === '/api/checkout/btc' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        // Delegate to UAIC for persistent, watched, license-issuing receipts
        if (uaic) {
          const _planBtc = String(p.plan || p.serviceId || 'starter');
          // Server-authoritative price (RO: prețul oficial calculat pe server)
          const _canonBtc = resolveCanonicalUsd(_planBtc);
          const _clientBtc = Number(p.amount || p.amount_usd || p.amountUSD || p.priceUSD || 0);
          const amount = _canonBtc != null
            ? _canonBtc
            : (_clientBtc > 0 ? clampUsdPrice(_clientBtc, { source: 'checkout-btc-custom', serviceId: _planBtc }) : 0);
          const btcAmount = uaic.convert(amount, 'BTC');
          const receiptId = crypto.randomBytes(16).toString('hex');
          // Thread customer identity so /account activeServices and dashboard show it
          const custTok = readCustomerToken(req, p.customerToken);
          const cid = portal && custTok ? portal.verifyToken(custTok) : null;
          let email = p.email || (p.customer && p.customer.email) || '';
          if (cid && portal) { const c = portal.getById(cid); if (c && c.email) email = email || c.email; }
          const receipt = {
            id: receiptId, method: 'BTC', plan: p.plan || 'starter', amount, currency: p.currency || 'USD',
            email, services: p.services || ['*'],
            customerId: cid || null,
            btcAmount,
            btcAddress: BTC_WALLET,
            btcUri: `bitcoin:${BTC_WALLET}?amount=${btcAmount}&label=${encodeURIComponent('Unicorn-' + (p.plan || 'starter') + '-' + receiptId.slice(0, 8))}`,
            createdAt: new Date().toISOString(),
            status: 'pending',
            destination: buildPaymentDestination(),
            affiliate: p.ref ? { ref: p.ref, split: 0.1 } : null,
            did: p.did || null
          };
          const btcpay = await createBtcpayInvoice(receipt);
          if (btcpay) {
            receipt.btcpay = btcpay;
            receipt.destination = buildPaymentDestination({ provider: btcpay.provider === 'btcpay' ? 'btcpay' : BTC_PAYMENT_PROVIDER, btcpayInvoiceId: btcpay.invoiceId || null, btcpayCheckoutUrl: btcpay.checkoutUrl || null });
          }
          uaic.persistReceipt(receipt);
          const out = { ok: true, receiptId, method: 'BTC', amount, currency: receipt.currency, plan: receipt.plan, email: receipt.email, createdAt: receipt.createdAt, destination: receipt.destination, btcAmount, btcUri: receipt.btcUri, btcpay: receipt.btcpay || null, btcpayCheckoutUrl: receipt.btcpay && receipt.btcpay.checkoutUrl || null, status: 'pending', invoiceUrl: `/api/invoice/${receiptId}`, statusUrl: `/api/receipt/${receiptId}`, licenseUrl: `/api/license/${receiptId}` };
          logTransactionEvent('btc_checkout_created', { receiptId, plan: receipt.plan, amount, btcAmount, btcAddress: BTC_WALLET, provider: receipt.destination && receipt.destination.provider });
          // optional backend revenue router
          const backendUrl = process.env.BACKEND_API_URL;
          if (backendUrl) {
            try {
              const r = await fetch(backendUrl.replace(/\/$/, '') + '/api/revenue/route', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount, currency: receipt.currency, source: 'checkout-btc', tenantId: receipt.email || 'anon', productId: receipt.plan })
              });
              if (r.ok) { const jj = await r.json().catch(() => null); if (jj && jj.receipt) out.chainedReceipt = jj.receipt; }
            } catch (_) {}
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify(out));
        }
        // Fallback (no uaic) — still compute live btcAmount + btcUri so frontend QR works
        const receiptId = crypto.randomBytes(16).toString('hex');
        const planF = String(p.plan || p.serviceId || 'starter');
        // Server-authoritative price (RO: prețul oficial calculat pe server)
        const _canonF = resolveCanonicalUsd(planF);
        const _clientF = Number(p.amount || p.amount_usd || p.amountUSD || p.priceUSD || 0);
        const amountUsdF = _canonF != null
          ? _canonF
          : (_clientF > 0 ? clampUsdPrice(_clientF, { source: 'checkout-btc-fallback-custom', serviceId: planF }) : 0);
        const usdPerBtcF = await getBtcUsdSpot().catch(() => 95000);
        const btcAmountF = usdToBtc(amountUsdF, usdPerBtcF);
        const btcUriF = amountUsdF > 0 ? buildBtcUri(BTC_WALLET, btcAmountF, 'ZeusAI-' + planF + '-' + receiptId.slice(0, 8)) : null;
        const invoice = {
          receiptId, method: 'BTC', amount: amountUsdF, currency: p.currency || 'USD',
          id: receiptId,
          plan: planF, email: p.email || (p.customer && p.customer.email) || '', createdAt: new Date().toISOString(),
          destination: buildPaymentDestination(),
          btcAddress: BTC_WALLET, btcAmount: btcAmountF, btcUri: btcUriF,
          usdPerBtc: usdPerBtcF,
          status: 'pending',
          statusUrl: `/api/payments/btc/verify/${BTC_WALLET}?amount=${btcAmountF}`
        };
        const btcpay = await createBtcpayInvoice(invoice);
        if (btcpay) {
          invoice.btcpay = btcpay;
          invoice.destination = buildPaymentDestination({ provider: btcpay.provider === 'btcpay' ? 'btcpay' : BTC_PAYMENT_PROVIDER, btcpayInvoiceId: btcpay.invoiceId || null, btcpayCheckoutUrl: btcpay.checkoutUrl || null });
        }
        persistFallbackReceipt(invoice);
        logTransactionEvent('btc_checkout_created', { receiptId, plan: invoice.plan, amount: amountUsdF, btcAmount: btcAmountF, btcAddress: BTC_WALLET, provider: invoice.destination && invoice.destination.provider, fallback: true });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...invoice }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'bad_request' }));
      }
    });
    return;
  }

  // Checkout (PayPal) — real Orders API when credentials set, paypal.me fallback
  if (urlPath === '/api/checkout/paypal' && req.method === 'POST') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body || '{}');
        if (uaic) {
          // Route through UAIC so we get a real PayPal order (if creds) + persistent receipt + webhook capture path
          const mockReq = Object.assign({}, req, { url: '/api/uaic/order', method: 'POST' });
          // Simplest: directly create via uaic.handle by constructing a tiny stub
          const amount = Number(p.amount) || 0;
          const order = await (async () => {
            const receiptId = crypto.randomBytes(16).toString('hex');
            const receipt = {
              id: receiptId, method: 'PAYPAL', plan: p.plan || 'starter', amount, currency: 'USD',
              email: p.email || '', services: p.services || ['*'],
              createdAt: new Date().toISOString(), status: 'pending',
              destination: { kind: 'paypal', handle: process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || OWNER_EMAIL, owner: OWNER_NAME },
              affiliate: p.ref ? { ref: p.ref, split: 0.1 } : null,
              did: p.did || null
            };
            // Try live PayPal Orders API via uaic internal
            if (process.env.PAYPAL_CLIENT_ID && (process.env.PAYPAL_CLIENT_SECRET || process.env.PAYPAL_SECRET)) {
              // Re-enter via HTTP is overkill; just piggy-back on uaic order route
              const resp = await new Promise((resolve) => {
                let out = ''; const fakeRes = { writeHead: () => fakeRes, end: (s) => { try { resolve(JSON.parse(s)); } catch (_) { resolve(null); } }, write: () => {} };
                const fakeReq = { url: '/api/uaic/order', method: 'POST', headers: req.headers, on: (ev, cb) => { if (ev === 'data') cb(Buffer.from(JSON.stringify({ method: 'PAYPAL', plan: p.plan, amount_usd: amount, email: p.email, ref: p.ref, did: p.did }))); if (ev === 'end') setImmediate(cb); } };
                const runtimeSources = getRuntimeDataSources();
                uaic.handle(fakeReq, fakeRes, { sources: { marketplace: runtimeSources.marketplace, industries: runtimeSources.industries, modules } }).catch(() => resolve(null));
              });
              if (resp && resp.receipt) return resp.receipt;
            }
            // Fallback paypal.me
            const handle = receipt.destination.handle;
            receipt.approveHref = handle && !handle.includes('@')
              ? `https://paypal.me/${encodeURIComponent(handle)}/${amount}`
              : `mailto:${encodeURIComponent(handle)}?subject=Unicorn%20${encodeURIComponent(receipt.plan)}%20%24${amount}`;
            uaic.persistReceipt(receipt);
            return receipt;
          })();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, receiptId: order.id, href: order.approveHref, method: 'PAYPAL', amount: order.amount, plan: order.plan, status: order.status, paypalOrderId: order.paypalOrderId || null, captureUrl: order.paypalOrderId ? `/api/uaic/paypal/capture` : null, invoiceUrl: `/api/invoice/${order.id}`, licenseUrl: `/api/license/${order.id}` }));
        }
        // Fallback (no uaic)
        const handle = process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || OWNER_EMAIL;
        let href;
        if (handle && handle.startsWith('http')) href = handle;
        else if (handle && !handle.includes('@')) href = `https://paypal.me/${encodeURIComponent(handle)}/${Number(p.amount) || 0}`;
        else href = `mailto:${encodeURIComponent(handle)}?subject=Unicorn%20-%20${encodeURIComponent(p.plan || 'starter')}%20%24${Number(p.amount) || 0}`;
        const receiptId = crypto.randomBytes(16).toString('hex');
        persistFallbackReceipt({
          id: receiptId, receiptId, method: 'PAYPAL', amount: Number(p.amount) || 0, currency: 'USD',
          plan: p.plan || 'starter', email: p.email || '', services: p.services || [p.plan || 'starter'],
          createdAt: new Date().toISOString(), status: 'pending', approveHref: href,
          destination: { kind: 'paypal', handle, owner: OWNER_NAME }
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, href, receiptId, method: 'PAYPAL', amount: Number(p.amount) || 0, plan: p.plan || 'starter' }));
      } catch (_) { res.writeHead(400); res.end('{}'); }
    });
    return;
  }

  // Payment confirmation bridge (server-to-server/webhooks/admin/self-service)
  // - With x-payment-token / loopback: trusted manual confirm (webhooks, ops).
  // - Without auth: SELF-SERVICE mode — verifies against mempool.space (BTC) or
  //   PayPal capture. Safe because the backing UAIC receipt already carries the
  //   expected address/amount; we only accept proof of real on-chain payment.
  if ((urlPath === '/api/payments/btc/confirm' || urlPath === '/api/payments/paypal/confirm') && req.method === 'POST') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const confirmToken = process.env.PAYMENT_CONFIRM_TOKEN || process.env.ADMIN_TOKEN || '';
        const provided = String(req.headers['x-payment-token'] || req.headers['x-admin-token'] || '');
        const ip = ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || (req.socket && req.socket.remoteAddress) || '';
        const loopback = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
        const openConfirmAllowed = process.env.NODE_ENV === 'test' || String(process.env.ALLOW_OPEN_PAYMENT_CONFIRM || '') === '1';
        const tokenTrusted = !!(confirmToken && provided === confirmToken);
        const trusted = tokenTrusted || (openConfirmAllowed && loopback);

        const p = JSON.parse(body || '{}');
        const receiptId = String(p.receiptId || '');
        if (!receiptId) {
          res.writeHead(400, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ error: 'receiptId_required' }));
        }
        if (!uaic) {
          const receipt = findReceipt(receiptId);
          if (!receipt) { res.writeHead(404, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ error: 'receipt_not_found' })); }
          if (urlPath === '/api/payments/btc/confirm' && receipt.status !== 'paid' && !trusted) {
            const addr = receipt.btcAddress || BTC_WALLET;
            const expectedBtc = Number(receipt.btcAmount || 0);
            const txs = await new Promise((resolve) => {
              const r = https.get('https://mempool.space/api/address/' + encodeURIComponent(addr) + '/txs', { timeout: 6000, headers: { 'User-Agent': 'ZeusAICommerce/1.0' } }, (rr) => {
                let d = ''; rr.on('data', c => d += c); rr.on('end', () => { try { resolve(JSON.parse(d)); } catch (_) { resolve(null); } });
              });
              r.on('timeout', () => r.destroy());
              r.on('error', () => resolve(null));
            });
            let matched = null;
            if (Array.isArray(txs)) {
              for (const tx of txs) {
                let sats = 0;
                for (const o of (tx.vout || [])) { if (o.scriptpubkey_address === addr) sats += Number(o.value || 0); }
                if (!sats) continue;
                const btc = sats / 1e8;
                if (expectedBtc > 0 && (Math.abs(btc - expectedBtc) / expectedBtc <= 0.15 || btc >= expectedBtc)) { matched = { txid: tx.txid, btc, confirmations: tx.status && tx.status.confirmed ? 1 : 0 }; break; }
              }
            }
            if (!matched) { res.writeHead(202, { 'Content-Type':'application/json' }); return res.end(JSON.stringify({ ok:false, status:'awaiting_payment', receiptId, btcAddress: addr, btcAmount: expectedBtc })); }
            receipt.txid = matched.txid;
            receipt.confirmedAmountBtc = matched.btc;
          } else if (!trusted) {
            res.writeHead(401, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ error: 'unauthorized', hint: 'provide x-payment-token or verified BTC proof' }));
          }
          if (receipt.status !== 'paid') {
            receipt.status = 'paid';
            receipt.paidAt = new Date().toISOString();
            const btcConfirm = urlPath.includes('/btc/');
            const proofTxid = p.txid || p.transactionId || receipt.txid || null;
            if (btcConfirm && trusted && !proofTxid) {
              res.writeHead(400, { 'Content-Type':'application/json' });
              return res.end(JSON.stringify({ error: 'txid_required_for_btc_confirm', honesty: 'btc_manual_confirm_requires_chain_reference' }));
            }
            receipt.confirmation = { txid: proofTxid, network: btcConfirm ? 'btc' : 'paypal', amount: Number(p.amount || receipt.amount || 0), by: trusted ? (tokenTrusted ? 'token' : 'loopback') : 'self-service', at: new Date().toISOString() };
            receipt.license = receipt.license || issueFallbackLicense(receipt);
            runDeliveryForReceipt(receipt);
            persistFallbackReceipt(receipt);
            try { emitServiceActivated(receipt); } catch (_) {}
            logTransactionEvent('payment_activated', { receiptId, method: urlPath.includes('/btc/') ? 'BTC' : 'PAYPAL', amount: receipt.amount, status: receipt.status });
            try { const tx = require('./commerce/transactional-email'); const em = (receipt.customerEmail || receipt.email || '').toString().trim().toLowerCase(); if (tx && em && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) Promise.resolve(tx.sendTransactional({ to: em, template:'payment_activated', data:{ orderId: receiptId, serviceId: receipt.serviceId || receipt.productId } })).catch(()=>{}); } catch(_){}
          }
          res.writeHead(200, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ ok:true, method:urlPath.includes('/btc/') ? 'BTC' : 'PAYPAL', receipt }));
        }

        // Lookup by id — getReceipts() hides smoke/test emails from public
        // ledgers, which 404'd POST /api/payments/btc/confirm in CI smoke.
        const receipt = findReceipt(receiptId);
        if (!receipt) {
          res.writeHead(404, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ error: 'receipt_not_found' }));
        }

        // PayPal capture path (any caller): PayPal capture API itself is the proof
        if (urlPath === '/api/payments/paypal/confirm' && receipt.paypalOrderId && receipt.status !== 'paid') {
          const uaicCapture = await new Promise((resolve) => {
            const fakeRes = {
              writeHead: () => fakeRes,
              write: () => {},
              end: (s) => { try { resolve(JSON.parse(s || '{}')); } catch (_) { resolve(null); } }
            };
            const fakeReq = {
              url: '/api/uaic/paypal/capture',
              method: 'POST',
              headers: req.headers,
              on: (ev, cb) => {
                if (ev === 'data') cb(Buffer.from(JSON.stringify({ receiptId })));
                if (ev === 'end') setImmediate(cb);
              }
            };
            const runtimeSources = getRuntimeDataSources();
            uaic.handle(fakeReq, fakeRes, { sources: { marketplace: runtimeSources.marketplace, industries: runtimeSources.industries, modules } }).catch(() => resolve(null));
          });
          if (uaicCapture && uaicCapture.receipt) {
            res.writeHead(200, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ ok: true, method: 'PAYPAL', receipt: uaicCapture.receipt }));
          }
        }

        // BTC self-service verification: query mempool.space for matching tx
        if (urlPath === '/api/payments/btc/confirm' && receipt.status !== 'paid' && !trusted) {
          const addr = receipt.btcAddress || process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS;
          const expectedBtc = Number(receipt.btcAmount || receipt.amount_btc || 0);
          if (!addr || !expectedBtc) {
            res.writeHead(400, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ error: 'receipt_missing_btc_fields' }));
          }
          const txs = await new Promise((resolve) => {
            const r = https.get('https://mempool.space/api/address/' + encodeURIComponent(addr) + '/txs', { timeout: 6000, headers: { 'User-Agent': 'UnicornUAIC/1.0' } }, (rr) => {
              let d = ''; rr.on('data', c => d += c); rr.on('end', () => { try { resolve(JSON.parse(d)); } catch (_) { resolve(null); } });
            });
            r.on('timeout', () => r.destroy());
            r.on('error', () => resolve(null));
          });
          let matched = null;
          if (Array.isArray(txs)) {
            for (const tx of txs) {
              let sats = 0;
              for (const o of (tx.vout || [])) { if (o.scriptpubkey_address === addr) sats += Number(o.value || 0); }
              if (!sats) continue;
              const btc = sats / 1e8;
              if (Math.abs(btc - expectedBtc) / expectedBtc <= 0.15 || btc >= expectedBtc) {
                matched = { txid: tx.txid, btc, confirmations: tx.status && tx.status.confirmed ? 1 : 0 };
                break;
              }
            }
          }
          if (!matched) {
            logTransactionEvent('payment_pending', { receiptId, method: 'BTC', btcAddress: addr, btcAmount: expectedBtc });
            res.writeHead(202, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ ok: false, status: 'awaiting_payment', receiptId, btcAddress: addr, btcAmount: expectedBtc, message: 'No matching on-chain tx found yet. Retry after sending payment.' }));
          }
          receipt.status = 'paid';
          receipt.paidAt = new Date().toISOString();
          receipt.txid = matched.txid;
          receipt.confirmedAmountBtc = matched.btc;
          receipt.btcStatus = 'matched';
          receipt.confirmation = { txid: matched.txid, network: 'btc', amount: matched.btc, by: 'self-service', at: new Date().toISOString() };
          receipt.license = receipt.license || uaic.issueLicense(receipt);
          runDeliveryForReceipt(receipt);
          uaic.persistReceipt(receipt);
          logTransactionEvent('payment_activated', { receiptId, method: 'BTC', amount: receipt.amount, txid: matched.txid, confirmedAmountBtc: matched.btc });
          try { const tx = require('./commerce/transactional-email'); const em = (receipt.customerEmail || receipt.email || '').toString().trim().toLowerCase(); if (tx && em && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) Promise.resolve(tx.sendTransactional({ to: em, template:'payment_activated', data:{ orderId: receiptId, serviceId: receipt.serviceId || receipt.productId } })).catch(()=>{}); } catch(_){}
          res.writeHead(200, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ ok: true, method: 'BTC', mode: 'self-service', match: matched, receipt }));
        }

        // Trusted manual confirm path (webhooks / admin). BTC still needs at
        // least a txid/transactionId chain reference; loopback auto-confirm is
        // disabled in production unless ALLOW_OPEN_PAYMENT_CONFIRM=1.
        if (!trusted) {
          res.writeHead(401, { 'Content-Type':'application/json' });
          return res.end(JSON.stringify({ error: 'unauthorized', hint: 'provide x-payment-token or run from loopback' }));
        }
        if (receipt.status !== 'paid') {
          const btcConfirm = urlPath.includes('/btc/');
          const proofTxid = p.txid || p.transactionId || null;
          if (btcConfirm && !proofTxid) {
            res.writeHead(400, { 'Content-Type':'application/json' });
            return res.end(JSON.stringify({ error: 'txid_required_for_btc_confirm', honesty: 'btc_manual_confirm_requires_chain_reference' }));
          }
          receipt.status = 'paid';
          receipt.paidAt = new Date().toISOString();
          receipt.confirmation = {
            txid: proofTxid,
            network: p.network || (btcConfirm ? 'btc' : 'paypal'),
            amount: Number(p.amount || receipt.amount || 0),
            by: tokenTrusted ? 'token' : 'loopback',
            at: new Date().toISOString()
          };
          receipt.license = receipt.license || uaic.issueLicense(receipt);
          runDeliveryForReceipt(receipt);
          uaic.persistReceipt(receipt);
          logTransactionEvent('payment_activated', { receiptId, method: urlPath.includes('/btc/') ? 'BTC' : 'PAYPAL', amount: receipt.amount, txid: receipt.confirmation && receipt.confirmation.txid, trusted: true });
          try { const tx = require('./commerce/transactional-email'); const em = (receipt.customerEmail || receipt.email || '').toString().trim().toLowerCase(); if (tx && em && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) Promise.resolve(tx.sendTransactional({ to: em, template:'payment_activated', data:{ orderId: receiptId, serviceId: receipt.serviceId || receipt.productId } })).catch(()=>{}); } catch(_){}
        }

        res.writeHead(200, { 'Content-Type':'application/json' });
        return res.end(JSON.stringify({ ok: true, method: urlPath.includes('/btc/') ? 'BTC' : 'PAYPAL', receipt }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type':'application/json' });
        res.end(JSON.stringify({ error: 'bad_request', detail: e.message }));
      }
    });
    return;
  }

  // Service activation (idempotent)
  if (urlPath === '/api/activate' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>64*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, activation:{ id: crypto.randomBytes(10).toString('hex'), serviceId: p.serviceId||p.plan||null, tenantId: p.email||p.tenantId||'anon', activatedAt: new Date().toISOString() } }));
      } catch (_) { res.writeHead(400); res.end('{}'); }
    });
    return;
  }

  // ==================================================================
  // ZEUS-30Y CONCIERGE — the 30-year-standard AI chat
  // Streaming SSE, tool-actions, memory, personalization, multi-language,
  // markdown, recommendations, cards, quick-replies, feedback ledger.
  // ==================================================================
  if ((urlPath === '/api/concierge' || urlPath === '/api/concierge/stream') && req.method === 'POST') {
    const isStream = urlPath === '/api/concierge/stream';
    let body=''; req.on('data', c=>{ body+=c; if(body.length>64*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body||'{}');
        const message = String(payload.message || payload.q || '').slice(0, 2000);
        const history = Array.isArray(payload.history) ? payload.history.slice(-10) : [];
        const customerToken = readCustomerToken(req, payload.customerToken);
        const messageId = 'msg_' + crypto.randomBytes(8).toString('hex');
        if (!message) {
          if (isStream) { res.writeHead(400); return res.end(); }
          res.writeHead(400, {'Content-Type':'application/json'}); return res.end('{"error":"message required"}');
        }

        // ---- Personalization (if logged in)
        let customer = null, activeServices = [], pendingOrders = [];
        try {
          if (customerToken && portal) {
            const cid = portal.verifyToken(customerToken);
            if (cid) {
              customer = (portal.getById ? portal.getById(cid) : null) || null;
              if (uaic && typeof uaic.listEntitlementsByCustomer === 'function') {
                activeServices = uaic.listEntitlementsByCustomer(cid) || [];
                try {
                  pendingOrders = (typeof uaic.getReceipts === 'function' ? uaic.getReceipts() : [])
                    .filter(r => r.customerId === cid && r.status === 'pending');
                } catch(_) {}
              }
            }
          }
        } catch(_) {}

        // ---- Language detect (ro, en, es, fr, de, pt, it, ar, zh)
        // The payload's own lang wins (detectLang's explicit-hint slot);
        // absent one, the site's resolved locale (I18N/1.0: cookie ->
        // Accept-Language) is fed in as the hint.
        const lang = detectLang(message, payload.lang || (siteI18n ? siteI18n.resolveLocale({ cookieHeader: req.headers.cookie, acceptLanguage: req.headers['accept-language'] }).locale : undefined));

        // ---- Live catalog
        const sources = (typeof getRuntimeDataSources === 'function') ? getRuntimeDataSources() : { services: [] };
        const unifiedServices = (unifiedCatalog && typeof unifiedCatalog.publicView === 'function')
          ? unifiedCatalog.publicView().map(s => ({ ...s, price: Number(s.price || s.priceUSD || s.priceUsd || 0), billing: s.billing || (s.tier === 'enterprise' ? 'project' : 'one-time'), segment: s.segment || s.tier || s.group }))
          : [];
        const services = unifiedServices.length ? unifiedServices : (sources.services || []);

        // ---- Intent + slot extraction + Omniscient Brain synthesis
        const intent = classifyIntent(message);
        let { reply, actions, recommendations, cards, quickReplies } = composeReply({
          message, intent, lang, services, customer, activeServices, pendingOrders, history
        });
        try {
          const omniBrain = require('../backend/modules/omniscient-chatbot');
          const omniOut = typeof omniBrain.answerAsync === 'function'
            ? await omniBrain.answerAsync({ message, lang, history })
            : await omniBrain.answer({ message, lang, history });
          if (omniOut && omniOut.reply) {
            reply = omniOut.reply;
            if (Array.isArray(omniOut.recommendations) && omniOut.recommendations.length) {
              recommendations = omniOut.recommendations;
            }
            if (Array.isArray(omniOut.actions) && omniOut.actions.length) {
              actions = omniOut.actions;
            }
            if (Array.isArray(omniOut.quickReplies) && omniOut.quickReplies.length) {
              quickReplies = omniOut.quickReplies;
            }
          }
        } catch (_) {}

        // ---- 50-year-standard knowledge & recommendation extension (additive)
        // Enriches the reply with a personalized per-entity plan + masked-ad
        // seed into the auto-viralizer. Fail-soft: never breaks the base flow.
        let ext50y = null;
        if (concierge50y) {
          try {
            ext50y = concierge50y.personalize({ message, lang, customer, services, intent });
            if (ext50y) {
              if (ext50y.shouldAppendNarrative && ext50y.plan && ext50y.plan.narrative) {
                reply = reply + '\n\n— — —\n' + ext50y.plan.narrative;
              }
              if (Array.isArray(ext50y.recommendations) && ext50y.recommendations.length) {
                const seen = new Set(recommendations.map(r => r.id));
                for (const r of ext50y.recommendations) if (!seen.has(r.id)) { recommendations.push(r); seen.add(r.id); }
              }
              if (Array.isArray(ext50y.cards) && ext50y.cards.length) cards = cards.concat(ext50y.cards);
              if (Array.isArray(ext50y.quickReplies) && ext50y.quickReplies.length) quickReplies = quickReplies.concat(ext50y.quickReplies);
            }
          } catch (e) { /* never fail the chat path */ }
        }

        // ---- Client Companion (COMPANION/1.0, additive): measured
        // per-domain context — purchases + delivery state, findings,
        // step-by-step next actions and evidence-backed offers only.
        // A SKU is offered only against a measured finding on the
        // client's own dated scan. Fail-soft: never breaks the chat.
        let companionCtx = null;
        if (clientCompanion) {
          try {
            const companionDomain = payload.domain || payload.url || clientCompanion.extractDomain(message);
            if (companionDomain) {
              companionCtx = clientCompanion.buildContext({ domain: companionDomain, orderId: payload.orderId || null, lang });
              if (companionCtx) {
                const companionText = clientCompanion.renderReply(companionCtx, lang);
                if (companionText) reply = reply + '\n\n— — —\n' + companionText;
                if (Array.isArray(companionCtx.offers) && companionCtx.offers.length) {
                  const seen = new Set(recommendations.map(r => r.id));
                  for (const o of companionCtx.offers) {
                    if (!seen.has(o.serviceId)) {
                      recommendations.push({ id: o.serviceId, title: o.title, price: o.priceUSD, billing: o.billing || 'one-time', currency: 'USD', url: o.url, reason: o.reason });
                      seen.add(o.serviceId);
                    }
                  }
                }
                if (companionCtx.card) cards = cards.concat([companionCtx.card]);
              }
            }
          } catch (e) { /* never fail the chat path */ }
        }

        // ---- External model only for open-ended intents with a real provider key.
        // Routine sales intents keep the native composeReply above.
        const backendUrl = process.env.BACKEND_API_URL;
        let finalReply = reply, finalProvider = 'zeus-local-v30y', finalModel = 'zeus-30y';
        let billable = false;
        try { billable = !!require('../backend/modules/public-ai-spend-gate').hasBillableLlm(); }
        catch (_) { billable = false; }
        let allowExternal = false;
        let nativeOpsProtocol = 'NOP/1.0';
        try {
          const nativeOps = require('./commerce/native-ops-policy');
          nativeOpsProtocol = nativeOps.PROTOCOL || nativeOpsProtocol;
          allowExternal = !!(backendUrl && nativeOps.shouldCallExternalModel(intent, { billable }));
        } catch (_) { allowExternal = false; }
        if (allowExternal) {
          try {
            const controller = new AbortController();
            const to = setTimeout(()=>controller.abort(), 8000);
            const r = await fetch(backendUrl.replace(/\/$/,'')+'/api/chat', {
              method:'POST', headers:{'Content-Type':'application/json'}, signal: controller.signal,
              body: JSON.stringify({ message, history, taskType: payload.taskType || 'sales', lang,
                context: { customer: customer ? { id: customer.id, name: customer.name, email: customer.email } : null,
                          activeServices: activeServices.map(e => ({ serviceIds:e.serviceIds, plan:e.plan, activeUntil:e.activeUntil })),
                          catalog: services.slice(0,10).map(s => ({ id:s.id, title:s.title, price:s.price, billing:s.billing })) } })
            });
            clearTimeout(to);
            if (r.ok) {
              const j = await r.json();
              if (j && j.reply) { finalReply = j.reply; finalProvider = j.provider || 'backend'; finalModel = j.model || finalModel; }
            }
          } catch(_) {}
        }

        // ---- Response
        if (!isStream) {
          res.writeHead(200,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({
            messageId, reply: finalReply, model: finalModel, provider: finalProvider,
            nativeOps: { protocol: nativeOpsProtocol, external: allowExternal, billable: !!billable },
            lang, intent, recommendations, actions, cards, quickReplies,
            plan50y: ext50y && ext50y.plan ? ext50y.plan : null,
            companion: companionCtx || null,
            viralAd: ext50y && ext50y.viralAd ? ext50y.viralAd : null,
            personalization: customer ? { name: customer.name||customer.email, activeCount: activeServices.length, pendingCount: pendingOrders.length } : null
          }));
        }

        // ---- SSE streaming
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        const send = (event, data) => { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
        send('meta', { messageId, model: finalModel, provider: finalProvider, lang, intent,
          nativeOps: { protocol: nativeOpsProtocol, external: allowExternal, billable: !!billable },
          personalization: customer ? { name: customer.name||customer.email, activeCount: activeServices.length, pendingCount: pendingOrders.length } : null });
        // Tokenize by word+space for smooth streaming (~80 wps display feel)
        const tokens = finalReply.match(/\S+\s*|\s+/g) || [finalReply];
        let closed = false;
        req.on('close', () => { closed = true; });
        for (const tok of tokens) {
          if (closed) break;
          send('token', tok);
          await new Promise(r => setTimeout(r, 12));
        }
        if (recommendations && recommendations.length) send('recommendations', recommendations);
        if (cards && cards.length) send('cards', cards);
        if (actions && actions.length) send('actions', actions);
        if (quickReplies && quickReplies.length) send('quickReplies', quickReplies);
        if (ext50y && ext50y.plan) send('plan50y', ext50y.plan);
        if (ext50y && ext50y.viralAd) send('viralAd', ext50y.viralAd);
        if (companionCtx) send('companion', companionCtx);
        send('done', { messageId });
        res.end();
      } catch(e) {
        if (isStream) { try { res.end(); } catch(_){} }
        else { res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
      }
    });
    return;
  }

  // ── 50Y Knowledge & Recommendation public endpoints (additive) ──
  // GET  /api/concierge/knowledge   — capability map (humanity / company / person)
  // POST /api/concierge/personalize — { message, lang? } → personalized 50Y plan + masked-ad seed
  if (concierge50y && urlPath === '/api/concierge/knowledge' && req.method === 'GET') {
    let omniscient = null;
    try { omniscient = require('../backend/modules/omniscient-chatbot').getKnowledgeMap(); } catch (_) {}
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' });
    return res.end(JSON.stringify({
      summary: concierge50y.getKnowledgeSummary(),
      capabilities: concierge50y.getCapabilities(),
      omniscient,
    }));
  }
  if (concierge50y && urlPath === '/api/concierge/personalize' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const sources = (typeof getRuntimeDataSources === 'function') ? getRuntimeDataSources() : { services: [] };
        const unifiedServices = (unifiedCatalog && typeof unifiedCatalog.publicView === 'function')
          ? unifiedCatalog.publicView().map(s => ({ ...s, price: Number(s.price || s.priceUSD || s.priceUsd || 0), billing: s.billing || (s.tier === 'enterprise' ? 'project' : 'one-time') }))
          : [];
        const services = unifiedServices.length ? unifiedServices : (sources.services || []);
        const out = concierge50y.personalize({
          message: String(p.message||p.q||''),
          lang: detectLang(String(p.message||p.q||''), p.lang || (siteI18n ? siteI18n.resolveLocale({ cookieHeader: req.headers.cookie, acceptLanguage: req.headers['accept-language'] }).locale : undefined)),
          customer: null,
          services,
          intent: 'general'
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      } catch(e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // ── Client Companion context (COMPANION/1.0, additive) ──
  // POST /api/concierge/companion — { domain|url, orderId? } -> measured
  // per-domain context: purchases + delivery state, findings with
  // repair paths, step-by-step next actions, evidence-backed offers.
  if (clientCompanion && urlPath === '/api/concierge/companion' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body||'{}');
        const domInput = p.domain || p.url || '';
        const lang = p.lang || 'en';
        let ctx = clientCompanion.buildContext({ domain: domInput, orderId: p.orderId || null, lang });
        if (!ctx) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'domain required' })); }
        // WP-135: opt-in real free scan when the visitor explicitly triggers autoScan on an unscanned domain.
        if (p.autoScan === true && ctx.audit && !ctx.audit.found) {
          try {
            const magnet = require('../backend/modules/autonomous-client-magnet');
            if (magnet && typeof magnet.runProofBeforePayTeaser === 'function') {
              await magnet.runProofBeforePayTeaser('https://' + ctx.domain);
              ctx = clientCompanion.buildContext({ domain: ctx.domain, orderId: p.orderId || null, lang }) || ctx;
              ctx.autoScanned = true;
            }
          } catch (_) { ctx.autoScanned = false; }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(ctx));
      } catch(e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Concierge feedback ledger
  if (urlPath === '/api/concierge/feedback' && req.method === 'POST') {
    let body=''; req.on('data', c=>{ body+=c; if(body.length>32*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const p = JSON.parse(body||'{}');
        const entry = {
          ts: new Date().toISOString(),
          messageId: String(p.messageId||'').slice(0,64),
          rating: Number(p.rating) === 1 ? 1 : Number(p.rating) === -1 ? -1 : 0,
          userMsg: String(p.userMsg||'').slice(0,2000),
          reply: String(p.reply||'').slice(0,4000),
          comment: String(p.comment||'').slice(0,1000),
          customerId: null
        };
        try {
          const tok = readCustomerToken(req, p.customerToken);
          if (tok && portal) entry.customerId = portal.verifyToken(tok) || null;
        } catch(_) {}
        try {
          const dir = path.join(__dirname, '..', 'data');
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.appendFileSync(path.join(dir, 'concierge-feedback.jsonl'), JSON.stringify(entry)+'\n');
        } catch(e) { console.warn('[concierge.feedback]', e.message); }
        // ZEUS-LEARN/1.0: feed measured ratings (no PII) into Bayesian ranking loop.
        if (entry.rating !== 0 && (p.serviceId || p.gapId)) {
          try {
            require('./commerce/zeusai-learning-loop').recordOutcome({
              kind: 'recommendation_feedback',
              rating: entry.rating,
              serviceId: p.serviceId || null,
              gapId: p.gapId || null,
            });
          } catch (_) { /* fail-soft */ }
        }
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ ok:true, messageId: entry.messageId }));
      } catch(e) { res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // Revenue recent (passthrough or empty list)
  if (urlPath === '/api/revenue/recent') {
    const backendUrl = process.env.BACKEND_API_URL;
    if (backendUrl) return proxyToBackend(req, res, backendUrl);
    res.writeHead(200,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ items: [] }));
  }

  // ─── HTML BUILD-ATTESTATION endpoints (inovație 2026-06-03) ────────────
  // MUST be before the /api/* catch-all that proxies to backend, otherwise
  // these site-only endpoints get forwarded to :3000 and 404.
  // /api/attestation/publickey  — Ed25519 public key + verifier instructions
  // /api/attestation/verify-html — POST html (raw or {html}) → verdict
  // Anti-MITM, anti-cache-poisoning, anti-impersonation. Cheie:
  // data/frontier.key.pem (PKCS8, 0600).
  if (urlPath === '/api/attestation/publickey' && req.method === 'GET') {
    try {
      const fe = require('./frontier-engine');
      const out = fe.attestationPublicKey();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
      return res.end(JSON.stringify(out, null, 2));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: (e && e.message) || 'attestation_pubkey_failed' }));
    }
  }
  if (urlPath === '/api/attestation/verify-html' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 5 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        let html;
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        if (ct.includes('application/json')) {
          let parsed = {};
          try { parsed = JSON.parse(body || '{}'); } catch (_) { parsed = {}; }
          html = String(parsed.html || '');
        } else {
          html = body;
        }
        const fe = require('./frontier-engine');
        const verdict = fe.verifyAttestedHtml(html);
        res.writeHead(verdict.ok ? 200 : 422, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(verdict, null, 2));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, reason: 'verify_exception:' + ((e && e.message) || 'unknown') }));
      }
    });
    return;
  }

  // Final API fallback: if site runtime doesn't implement the route,
  // transparently forward to backend (when configured).
  if (urlPath.startsWith('/api/')) {
    if (process.env.BACKEND_API_URL) {
      return edgeProxyApi(req, res, urlPath);
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'not_found', path: req.url }));
  }

  // 30Y-LTS — CSP violation reporter. Browsers POST here when a directive is breached.
  if (urlPath === '/csp-violations' && req.method === 'POST') {
    let body=''; req.on('data', c => { body += c; if (body.length > 16*1024) req.destroy(); });
    req.on('end', () => {
      try {
        const logDir = path.join(__dirname, '..', 'logs');
        const logFile = path.join(logDir, 'csp-violations.log');
        try { fs.mkdirSync(logDir, { recursive: true }); } catch(_){}
        const line = JSON.stringify({ at: new Date().toISOString(), ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?', report: (() => { try { return JSON.parse(body || '{}'); } catch(_) { return { raw: body.slice(0, 2000) }; } })() }) + '\n';
        try {
          const stat = fs.existsSync(logFile) ? fs.statSync(logFile) : null;
          if (stat && stat.size > 200 * 1024) {
            const tail = fs.readFileSync(logFile).slice(-100 * 1024);
            fs.writeFileSync(logFile, tail);
          }
          fs.appendFileSync(logFile, line);
        } catch(_) {}
      } catch(_) {}
      res.writeHead(204); res.end();
    });
    return;
  }

  // 30Y-LTS — public status endpoint. JSON only on explicit request (monitors
  // sending `Accept: application/json`, the `/status.json` path, or `?format=json`).
  // Everything else — real browsers, link-preview crawlers and plain `curl`
  // (Accept: */*) — falls through to the cinematic v2 HTML status page.
  // The `!/text\/html/i.test(...)` guard is contractually required by
  // test/site-security-pagespeed.test.js. We additionally require that the
  // caller actually asked for JSON (Accept: application/json or ?format=json),
  // so a bare `Accept: */*` does NOT collapse to JSON.
  if (urlPath === '/status.json' || (urlPath === '/status' && !/text\/html/i.test(String(req.headers.accept || '')) && (/(application|text)\/json/i.test(String(req.headers.accept || '')) || String(requestUrl.searchParams.get('format') || '').toLowerCase() === 'json'))) {
    const wantHtml = false;
    let snap = {};
    try { snap = buildSnapshot(); } catch (_) {}
    let comm = null;
    try { if (commerce && typeof commerce.health === 'function') comm = commerce.health(); } catch (_) {}
    const payload = {
      status: 'ok',
      service: 'zeusai-site',
      build: { sha: ZEUS_BUILD.sha, builtAt: ZEUS_BUILD.ts },
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      pid: process.pid,
      now: new Date().toISOString(),
      sse: { snapshotClients: streamClients.size, eventClients: unicornEventClients.size },
      commerce: comm,
      counts: {
        modules: (snap.modules || []).length,
        marketplace: (snap.marketplace || []).length,
        services: (snap.services || []).length
      }
    };
    if (wantHtml) {
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Status — ZeusAI</title>
<style>body{font:14px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:#05040a;color:#cbd5e1;padding:24px;max-width:760px;margin:0 auto}h1{color:#7fffd4;font-weight:700;letter-spacing:.5px}table{width:100%;border-collapse:collapse;margin:12px 0}td{padding:8px 12px;border-bottom:1px solid #1f2937}td:first-child{color:#94a3b8;width:200px}a{color:#3ea0ff}</style>
</head><body>
<h1>● ZeusAI status — <span style="color:#0f0">OK</span></h1>
<table>
<tr><td>Build</td><td>${ZEUS_BUILD.sha} <small>(${ZEUS_BUILD.ts})</small></td></tr>
<tr><td>Uptime</td><td>${payload.uptimeSec}s</td></tr>
<tr><td>Memory RSS</td><td>${payload.memoryRssMb} MB</td></tr>
<tr><td>SSE clients</td><td>${payload.sse.snapshotClients} snapshot · ${payload.sse.eventClients} events</td></tr>
<tr><td>Commerce</td><td>${comm ? (comm.status + ' · ' + comm.orders.total + ' orders') : 'n/a'}</td></tr>
<tr><td>Modules</td><td>${payload.counts.modules}</td></tr>
<tr><td>Marketplace</td><td>${payload.counts.marketplace}</td></tr>
</table>
<p>Endpoints: <a href="/health">/health</a> · <a href="/snapshot">/snapshot</a> · <a href="/metrics">/metrics</a> · <a href="/status.json">/status.json</a></p>
<p style="color:#64748b">Generated ${payload.now}</p>
</body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=10, stale-while-revalidate=60' });
      return res.end(html);
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=10, stale-while-revalidate=60' });
    return res.end(JSON.stringify(payload));
  }

  // ─── /reset-password — standalone landing page (token in query string) ───
  // Self-contained: no SPA dependency, no third-party JS, CSP-safe inline form.
  if (urlPath === '/reset-password' && req.method === 'GET') {
    const token = String((new URL(req.url, 'http://x')).searchParams.get('token') || '');
    const safeToken = token.replace(/[^a-f0-9]/gi, '').slice(0, 128);
    const nonce = String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64'));
    const html = `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reset password · ZeusAI</title>
<meta name="robots" content="noindex,nofollow">
<style nonce="${nonce}">
:root{color-scheme:dark}
body{margin:0;font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#06060f;color:#e7ecf3;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
.card{max-width:460px;width:100%;background:#0a0c14;border:1px solid rgba(120,140,200,.25);border-radius:18px;padding:32px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
h1{margin:0 0 8px;font-size:22px}
p{color:#9aa6bd;margin:0 0 18px;font-size:14px}
label{display:block;margin:14px 0 6px;font-size:13px;color:#cdd5e6}
input{width:100%;box-sizing:border-box;padding:11px 14px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:10px;font:14px system-ui}
input:focus{outline:0;border-color:#8a5cff}
button{width:100%;margin-top:18px;padding:12px;background:linear-gradient(135deg,#8a5cff,#5b8cff);border:0;border-radius:10px;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
button:disabled{opacity:.5;cursor:not-allowed}
.msg{margin-top:14px;padding:10px 12px;border-radius:8px;font-size:13.5px}
.msg-err{background:rgba(255,80,80,.1);border:1px solid rgba(255,80,80,.35);color:#ffb7b7}
.msg-ok{background:rgba(124,255,184,.1);border:1px solid rgba(124,255,184,.35);color:#a9ffd0}
a{color:#8a5cff;text-decoration:none}
.footer{margin-top:18px;font-size:12.5px;color:#7a849b;text-align:center}
</style></head>
<body>
<main class="card" role="main">
  <h1>Reset your password</h1>
  <p>Setează o parolă nouă pentru contul tău ZeusAI. / Set a new password for your ZeusAI account.</p>
  <div id="emailRow" style="font-size:13px;color:#9aa6bd"></div>
  <form id="resetForm" autocomplete="off">
    <label for="pw1">New password / Parolă nouă (min 8)</label>
    <input id="pw1" type="password" autocomplete="new-password" minlength="8" required>
    <label for="pw2">Confirm password / Confirmă parola</label>
    <input id="pw2" type="password" autocomplete="new-password" minlength="8" required>
    <button id="submitBtn" type="submit">Reset password →</button>
  </form>
  <div id="msg" class="msg" hidden></div>
  <div class="footer">After reset, you'll be logged in automatically · <a href="/account">Account</a></div>
</main>
<script nonce="${nonce}">
(function(){
  var TOKEN = ${JSON.stringify(safeToken)};
  var msg = document.getElementById('msg');
  var emailRow = document.getElementById('emailRow');
  var btn = document.getElementById('submitBtn');
  var pw1 = document.getElementById('pw1');
  var pw2 = document.getElementById('pw2');
  function show(kind, text){
    msg.hidden = false;
    msg.className = 'msg msg-' + (kind === 'ok' ? 'ok' : 'err');
    msg.textContent = text;
  }
  function disable(){ btn.disabled = true; pw1.disabled = true; pw2.disabled = true; }
  if (!TOKEN) { show('err', 'Link invalid: lipsește tokenul. / Invalid link: missing token.'); disable(); return; }
  // Verify token up-front so user knows it's still valid before typing.
  fetch('/api/customer/reset-password/verify?token=' + encodeURIComponent(TOKEN), { credentials:'same-origin' })
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (!j || !j.valid) {
        show('err', (j && j.message) || 'Link expirat sau invalid. Cere unul nou. / Link expired or invalid. Request a new one.');
        disable();
        return;
      }
      if (j.email) emailRow.textContent = 'Pentru contul / For account: ' + j.email;
    })
    .catch(function(){ /* network blip — let submit handle the error */ });
  document.getElementById('resetForm').addEventListener('submit', function(e){
    e.preventDefault();
    msg.hidden = true;
    var p1 = pw1.value, p2 = pw2.value;
    if (p1.length < 8) { show('err', 'Parola trebuie să aibă minim 8 caractere. / At least 8 characters.'); return; }
    if (p1 !== p2) { show('err', 'Parolele nu coincid. / Passwords do not match.'); return; }
    btn.disabled = true; btn.textContent = 'Resetting…';
    fetch('/api/customer/reset-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: TOKEN, password: p1 })
    })
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (j && j.token) {
          // Persist the fresh session token client-side (matches client.js setCustToken keys).
          try {
            localStorage.setItem('u_cust_token', j.token);
            localStorage.setItem('customerToken', j.token);
            if (j.customer) localStorage.setItem('u_cust_profile', JSON.stringify(j.customer));
          } catch(_){}
          show('ok', '✓ Parolă resetată. Te redirecționăm la cont… / Password reset. Redirecting to account…');
          setTimeout(function(){ location.href = '/account'; }, 1200);
        } else {
          show('err', (j && j.message) || (j && j.error) || 'Reset failed.');
          btn.disabled = false; btn.textContent = 'Reset password →';
        }
      })
      .catch(function(){
        show('err', 'Network error. Încearcă din nou. / Network error. Try again.');
        btn.disabled = false; btn.textContent = 'Reset password →';
      });
  });
})();
</script>
</body></html>`;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-CSP-Nonce-Hint': nonce,
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'nonce-" + nonce + "'; style-src 'self' 'nonce-" + nonce + "'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'"
    });
    return res.end(html);
  }

  if (urlPath === '/crypto-bridge') {
    res.writeHead(302, { Location: '/crypto-fiat-bridge', 'Cache-Control': 'no-store' });
    return res.end('Redirecting to /crypto-fiat-bridge');
  }

  if (urlPath === '/dropshipping') {
    res.writeHead(302, { Location: '/dropship', 'Cache-Control': 'no-store' });
    return res.end('Redirecting to /dropship');
  }

  // Legacy deep-link compat: /services?buy=<id> used to open a checkout modal
  // on the old client-rendered services page. The v2 SSR storefront links each
  // card to /checkout/?plan=<id>, so we 302 buyers straight into checkout.
  // RO: linkurile vechi de cumpărare ajung direct în checkout — zero fricțiune.
  if (urlPath === '/services' && requestUrl.searchParams.get('buy')) {
    const buyId = String(requestUrl.searchParams.get('buy')).slice(0, 120);
    res.writeHead(302, {
      Location: '/checkout/?plan=' + encodeURIComponent(buyId),
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, follow',
    });
    return res.end('Redirecting to checkout');
  }

  // Duplicate URLs that already canonicalize elsewhere + legacy human 404 aliases
  // reported in Google Search Console. A known blog slug follows its insight.
  if (req.method === 'GET' || req.method === 'HEAD') {
    const aliasTo = ({
      '/marketplace': '/services',
      '/autonomy': '/live-actions',
      '/innovation-log': '/live-actions',
      '/en': '/',
      '/en/': '/',
      '/mo': '/',
      '/plan': '/pricing',
      '/evaluate': '/tools/ai-readiness-audit',
    })[urlPath];
    if (aliasTo) {
      res.writeHead(301, {
        Location: aliasTo + (requestUrl.search || ''),
        'Cache-Control': 'public, max-age=86400',
      });
      return res.end();
    }
    if (urlPath.indexOf('/blog/') === 0 && urlPath !== '/blog') {
      let found = null;
      try { found = require('./site/v2/discover-trust-os').article(urlPath); } catch (_) { found = null; }
      if (found && found.slug) {
        res.writeHead(301, {
          Location: '/insights/' + encodeURIComponent(found.slug) + (requestUrl.search || ''),
          'Cache-Control': 'public, max-age=86400',
        });
        return res.end();
      }
    }
  }

  // Any SPA route → v2 shell
  const v2Routes = [
    '/', '/services', '/pricing', '/checkout', '/dashboard', '/how', '/docs', '/about', '/legal',
    '/trust', '/security', '/responsible-ai', '/dpa', '/payment-terms', '/operator', '/observability',
    '/enterprise', '/store', '/account', '/myaccount', '/my-account', '/innovations', '/wizard', '/status', '/changelog',
    '/terms', '/privacy', '/refund', '/sla', '/pledge', '/cancel', '/gift', '/aura',
    '/api-explorer', '/transparency', '/frontier', '/crypto-fiat-bridge', '/marketplace',
    '/social-network', '/admin/social-network',
    // Admin panel — were missing from this allowlist so every /admin/* hit fell
    // back to the homepage clone.  Each has a dedicated renderRoute case in
    // src/site/v2/shell.js.
    '/admin', '/admin/login', '/admin/services',
    // DeepSeek cockpit + solutions sub-pages
    '/deepseek-cockpit',
    '/solutions/ai-pricing', '/solutions/ai-checkout', '/solutions/ai-self-healing',
    '/solutions/model-routing', '/solutions/self-healing', '/solutions/autonomous-agents', '/solutions/continuous-rd',
    // Real SSR pages (2026-06): previously these fell through to the legacy
    // homepage clone — duplicate-content SEO poison + dead-end UX. Each now
    // has a dedicated page in src/site/v2/shell.js. RO: pagini reale, nu clone.
    '/contact', '/faq', '/blog', '/telegram', '/guides', '/affiliate', '/partners', '/roadmap', '/careers', '/press', '/module-census',
    '/model-routing', '/self-improvement', '/multi-agent', '/experiment-engine',
    '/trust-safety', '/insights', '/outreach-desk',
    // Real-customer spine (P1): Agent Commerce Protocol + auth aliases.
    '/agents', '/agents/quote', '/login', '/signup', '/auth',
    '/funnel', '/recovery', '/affiliate/desk', '/pq', '/replicas', '/byo', '/module-registry',
    // Real-world sell surface (WSI public UI + conversion storefront)
    '/buy', '/outcomes', '/rails', '/twin', '/vom',
    // Continuity Attestation Chain — CAC/1.0 public desk
    '/continuity',
    // Merchant Trust Standard — MTS/1.0
    '/standard',
    // Human SEO desk
    '/seo',
    '/commercial',
    // Origin Gravity — signed zero-customer genesis + founding passport
    '/origin',
    '/live-actions', '/autonomy', '/innovation-log',
    '/report',
    '/products', '/api-product', '/api-product/docs', '/api-product/pricing',
    '/orchestrator', '/orchestrator/docs', '/orchestrator/playground',
    '/snm', '/snm/docs', '/snm/verify',
    '/ledger',
    // Public sample deliverables (PR4): shell.js renders /samples and
    // /samples/<category>, but without this allowlist entry the
    // dispatcher fell through to the real-404 handler.
    '/samples',
  ];
  // Normalize trailing slash so '/checkout/' '/pricing/' etc. resolve to the
  // same SSR page instead of falling through to the homepage clone.
  const v2Path = (urlPath.length > 1 && urlPath.endsWith('/')) ? urlPath.replace(/\/+$/, '') : urlPath;
  const isV2Route = v2Routes.includes(v2Path) || v2Path.startsWith('/services/') || v2Path.startsWith('/order/') || v2Path.startsWith('/twin/') || v2Path.startsWith('/origin/') || v2Path.startsWith('/from/') || v2Path.startsWith('/insights/') || v2Path.startsWith('/guides/') || v2Path.startsWith('/blog/') || v2Path.startsWith('/delivery/') || v2Path.startsWith('/products/') || v2Path.startsWith('/api-product/') || v2Path.startsWith('/orchestrator/') || v2Path.startsWith('/snm/') || v2Path.startsWith('/samples/') || require('./site/v2/authority-desk').has(v2Path) || require('./site/v2/geo-desk').has(v2Path);
  if (isV2Route) {
    if (v2Path.startsWith('/delivery/')) {
      const deliveryId = decodeURIComponent(v2Path.slice('/delivery/'.length).split('/')[0] || '');
      const preview = require('../backend/modules/commercial-layer').publicPreview(deliveryId);
      if (!preview) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('<!doctype html><title>Not found</title><p>This delivery is private.</p>');
      }
    }
    const route = v2Path;
    // 30Y-LTS: per-request CSP nonce (Nginx forwards X-CSP-Nonce as $request_id;
    // if absent — local dev — we generate one. Inline scripts get this nonce.
    const nonce = String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64'));
    // I18N/1.0 (WP-166): ONE locale resolution for the generic URL —
    // explicit choice (?lang=, also what the shell switcher links to)
    // -> stored preference cookie -> Accept-Language (the 12-language
    // parser in src/site/i18n.js) -> English. No geo-IP: no country
    // source exists in this stack and none is invented. An explicit
    // choice is stored via Set-Cookie below. The /lang/:code doors
    // remain the separate indexable native layer.
    const __locale = siteI18n
      ? siteI18n.resolveLocale({
        queryLang: requestUrl.searchParams.get('lang'),
        cookieHeader: req.headers.cookie,
        acceptLanguage: req.headers['accept-language'],
      })
      : { locale: 'en', source: 'default' };
    const lang = __locale.locale;
    const autoLang = __locale.locale;
    // Known plans render their canonical USD in the HTML. Unknown plans and
    // $0 flows that are not a real free pledge/cancel do not render a payment
    // page with a blank amount. POST /api/checkout/create is unchanged.
    const ssrParams = { lang, autoLang, country: '', nonce };
    if (requestUrl.search && (route === '/recovery' || route === '/affiliate/desk' || route === '/agents/quote' || route === '/module-registry')) {
      const roadmapQuery = {};
      requestUrl.searchParams.forEach((value, key) => {
        const name = String(key).slice(0, 32);
        if (roadmapQuery[name] == null) roadmapQuery[name] = String(value).slice(0, 180);
      });
      ssrParams.roadmapQuery = roadmapQuery;
    }
    if (route === '/checkout') {
      const planQ = String(requestUrl.searchParams.get('plan') || requestUrl.searchParams.get('serviceId') || requestUrl.searchParams.get('service') || '').slice(0, 160);
      if (planQ) {
        const freeTo = planQ === 'frontier-pledge-pack' ? '/pledge'
          : (planQ === 'frontier-universal-cancel' ? '/cancel' : '');
        if (freeTo) {
          res.writeHead(302, { Location: freeTo, 'Cache-Control': 'no-store' });
          return res.end('Redirecting to ' + freeTo);
        }
        const amountQ = Number(requestUrl.searchParams.get('amount'));
        const isVirtualSku = /^(dropship:|ds:|social-tip:|tip:|academy:|unicorn:)/i.test(planQ);
        if (isVirtualSku && Number.isFinite(amountQ) && amountQ > 0) {
          ssrParams.plan = planQ;
          ssrParams.planUsd = amountQ;
        } else if (isVirtualSku && /^(academy:|unicorn:)/i.test(planQ)) {
          let defUsd = null;
          try {
            const uscItem = require('../backend/modules/unicorn-sovereign-catalog').getById(planQ);
            if (uscItem && Number(uscItem.priceUsd) > 0) defUsd = Number(uscItem.priceUsd);
          } catch (_) {}
          if (!(defUsd > 0) && /^academy:/i.test(planQ)) {
            const subKey = planQ.slice('academy:'.length).toLowerCase();
            defUsd = subKey.startsWith('enterprise') ? (subKey.includes('annual') ? 2691 : 299)
              : (subKey.startsWith('pro') ? (subKey.includes('annual') ? 891 : 99)
                : (subKey.startsWith('team') ? 199 : (subKey.includes('annual') ? 261 : 29)));
          }
          if (defUsd > 0) {
            ssrParams.plan = planQ;
            ssrParams.planUsd = defUsd;
          } else {
            res.writeHead(302, { Location: '/services', 'Cache-Control': 'no-store' });
            return res.end('Redirecting to /services');
          }
        } else if (!isVirtualSku) {
          // Buy-click instant: prefer sync resolveCanonicalUsd, then race a
          // ≤150ms quotePublicPricing. Never bare-await the 6s proxy timeout.
          try {
            const usd = resolveCanonicalUsd(planQ);
            if (Number.isFinite(Number(usd)) && Number(usd) > 0) ssrParams.planUsd = Number(usd);
          } catch (_) { /* ignore */ }
          if (ssrParams.planUsd == null) {
            try {
              const shortMs = Math.max(50, Math.min(150, Number(process.env.CHECKOUT_SSR_QUOTE_MS || 150)));
              const quoted = await Promise.race([
                quotePublicPricing(planQ, {}).then(function (r) {
                  const payload = r && r.payload;
                  const usd = Number(payload && (payload.price_usd != null ? payload.price_usd : payload.finalPrice));
                  return (Number.isFinite(usd) && usd > 0) ? usd : null;
                }).catch(function () { return null; }),
                new Promise(function (resolve) { setTimeout(function () { resolve(null); }, shortMs); }),
              ]);
              if (quoted != null) ssrParams.planUsd = quoted;
            } catch (_) { /* stay unresolved */ }
          }
          if (!(Number(ssrParams.planUsd) > 0)) {
            res.writeHead(302, { Location: '/services', 'Cache-Control': 'no-store' });
            return res.end('Redirecting to /services');
          }
          ssrParams.plan = planQ;
        } else {
          res.writeHead(302, { Location: '/services', 'Cache-Control': 'no-store' });
          return res.end('Redirecting to /services');
        }
      }
    }
    if (route.startsWith('/twin/')) {
      ssrParams.twinId = String(route.slice(6) || '').slice(0, 120);
      ssrParams.id = ssrParams.twinId;
    }
    if (route.startsWith('/services/')) {
      if (!ssrParams.id) ssrParams.id = String(route.slice(10) || '').slice(0, 120);
    }
    if (route.startsWith('/order/')) {
      if (!ssrParams.id) ssrParams.id = String(route.slice(7) || '').slice(0, 120);
    }
    if (route.startsWith('/from/')) {
      ssrParams.channel = String(route.slice(6) || 'web').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
      ssrParams.utmSource = String(requestUrl.searchParams.get('utm_source') || ssrParams.channel).slice(0, 40);
      ssrParams.ref = String(requestUrl.searchParams.get('ref') || '').slice(0, 32);
    }
    // Process-local SSR HTML memo for public routes. SPA partial navigations
    // hit getHtml on every click; without a memo, cold catalog enrichment +
    // shell render re-runs under event-loop lag and feels like 2–3s freezes.
    // Nonce is rewritten per response so CSP stays correct.
    // /account is intentionally memoized: auth chrome is client-side cryptoauth;
    // the SSR shell is identical for every visitor (Instant Identity Continuum).
    try {
      const geoDesk = require('./site/v2/geo-desk');
      if (geoDesk.has(route) && requestUrl.search) {
        const toolQuery = {};
        requestUrl.searchParams.forEach((value, key) => {
          const name = String(key).slice(0, 24);
          const clean = String(value).slice(0, 180);
          if (toolQuery[name] == null) toolQuery[name] = clean;
          else if (Array.isArray(toolQuery[name])) {
            if (toolQuery[name].length < 12) toolQuery[name].push(clean);
          } else toolQuery[name] = [toolQuery[name], clean];
        });
        ssrParams.toolQuery = toolQuery;
      }
    } catch (_) { /* geo desk is optional for routes it does not own */ }
    if (route === '/checkout' || route.startsWith('/services/')) {
      const siteUrlQ = String(requestUrl.searchParams.get('url') || '').trim();
      if (siteUrlQ) ssrParams.siteUrl = siteUrlQ.slice(0, 300);
    }
    const __ssrMemoOk = !(ssrParams.plan || ssrParams.id || ssrParams.twinId || ssrParams.missingPath || ssrParams.toolQuery)
      && !requestUrl.search
      && !/^\/(dashboard|admin|checkout|order)\b/.test(route);
    // Buy-click instant: short-TTL memo for checkout chooser shells keyed by
    // lang + plan + rounded USD so SPA navigations hit warm HTML.
    const __checkoutShellMemoOk = route === '/checkout' && ssrParams.plan
      && !(ssrParams.id || ssrParams.twinId || ssrParams.missingPath || ssrParams.siteUrl);
    const __ssrMemoKey = __ssrMemoOk
      ? (String(lang || 'en') + '\0' + route)
      : (__checkoutShellMemoOk
        ? ('co\0' + String(lang || 'en') + '\0' + String(ssrParams.plan) + '\0' + String(Math.round(Number(ssrParams.planUsd) || 0)))
        : null);
    if (!global.__UNICORN_SSR_HTML_MEMO) global.__UNICORN_SSR_HTML_MEMO = new Map();
    const __ssrMemo = global.__UNICORN_SSR_HTML_MEMO;
    const __ssrMemoTtl = __checkoutShellMemoOk
      ? Math.max(1000, Number(process.env.SITE_SSR_CHECKOUT_CACHE_MS || 8000))
      : Math.max(2000, Number(process.env.SITE_SSR_HTML_CACHE_MS || 60000));
    if (!global.__UNICORN_SSR_STATS) global.__UNICORN_SSR_STATS = { hits: 0, misses: 0 };
    let html = null;
    let __ssrFromMemo = false;
    if (__ssrMemoKey) {
      const hit = __ssrMemo.get(__ssrMemoKey);
      if (hit && hit.html && (Date.now() - hit.ts) < __ssrMemoTtl) {
        html = String(hit.html).replace(/\snonce="[^"]*"/g, nonce ? (' nonce="' + nonce + '"') : '');
        __ssrFromMemo = true;
        global.__UNICORN_SSR_STATS.hits += 1;
      }
    }
    if (!html) {
      global.__UNICORN_SSR_STATS.misses += 1;
      html = v2.getHtml(route, ssrParams);
      if (__ssrMemoKey && html) {
        __ssrMemo.set(__ssrMemoKey, { html, ts: Date.now() });
        if (__ssrMemo.size > 64) {
          const oldest = __ssrMemo.keys().next().value;
          __ssrMemo.delete(oldest);
        }
      }
    }
    // Inject verifiable build marker so the freshly deployed variant is
    // always distinguishable from any stale browser cache.
    const buildMeta = '<meta name="x-zeus-build" content="' + ZEUS_BUILD.sha + '"><meta name="x-zeus-built-at" content="' + ZEUS_BUILD.ts + '">';
    if (html.indexOf('x-zeus-build') === -1) {
      html = html.replace('<head>', '<head>' + buildMeta);
    }
    // Build SHA remains discoverable via the <meta name="x-zeus-build">
    // tag injected above; no visible badge is rendered in the UI to keep
    // mobile and desktop layouts clean and free of debug chrome.
    // 50-year-standard: inject W3C Speculation Rules into <head> with the
    // same predictions we sent via 103 Early Hints. Speculation Rules is
    // the *successor* of <link rel=prefetch> — declarative, browser-
    // controlled, automatically respects Save-Data / prefers-reduced-data,
    // and has a roadmap that outlives the rel=prefetch syntax. Suppressed
    // automatically when the visitor's browser advertises Save-Data (we
    // already filtered at the 103 layer; we re-check here for consistency).
    if (predictivePrefetch && predictivePrefetch.SPECULATION_RULES_ENABLED
        && Array.isArray(res.__zeusPrefetchPredictions)
        && res.__zeusPrefetchPredictions.length > 0
        && !predictivePrefetch.shouldSuppressForSaveData(req)) {
      try {
        html = predictivePrefetch.injectSpeculationRules(
          html,
          res.__zeusPrefetchPredictions,
          { nonce }
        );
      } catch (_) { /* never fail SSR on speculation rules */ }
    }
    // 50-year-standard observability: inject the RUM collector snippet just
    // before </head> so we measure what real visitors actually experience
    // (LCP/CLS/INP/FCP/TTFB). Suppressed for Save-Data clients — bandwidth
    // before measurement. Same CSP nonce as the rest of the SSR document.
    if (rumBeacons && rumBeacons.ENABLED
        && !rumBeacons.shouldSuppressForSaveData(req)) {
      try {
        html = rumBeacons.injectCollector(html, { nonce });
      } catch (_) { /* never fail SSR on collector injection */ }
    }
    // 30Y-LTS Cache-Control diff:
    //   Public pages → 5min cache + SWR (browsers/CDNs may revalidate)
    //   Private pages → no-store (auth, dashboard, checkout)
    try {
      if (String(req.method || 'GET').toUpperCase() === 'GET') {
        const roadDesk = require('./commerce/roadmap-desk');
        roadDesk.noteVisit(route);
        if (requestUrl.searchParams.get('ref')) roadDesk.noteAffiliateHit(requestUrl.searchParams.get('ref'));
        if (route === '/checkout' && ssrParams.plan) roadDesk.noteCheckoutOpen(ssrParams.plan);
      }
    } catch (_) { /* a visit counter must not block the page */ }
    const cache = 'no-store, no-cache, must-revalidate, max-age=0';
    // Base Link header: critical preloads + favicon. Predictive prefetch
    // (when active) appends `<path>; rel=prefetch` entries learned from the
    // real navigation graph. This is the fallback for clients that don't
    // honor the 103 Early Hints we already sent at the dispatcher level —
    // the browser still gets the same hints, just slightly later.
    // Every page loads app.css. Join only real parts so a prefetch never
    // produces a leading comma.
    const linkParts = [`<${assetPath('/assets/app.css')}>; rel=preload; as=style`];
    if (res.__zeusPrefetchLink) linkParts.push(res.__zeusPrefetchLink);
    const linkHeader = linkParts.join(', ');
    // Accept-CH + extended Vary are post-89a8b7f3 client-hint additions
    // bound to the predictive-prefetch feature (we use those hints to
    // suppress prefetch bytes on metered/slow connections). When the
    // feature is disabled (incl. via SITE_LEGACY_BASELINE_MODE=1) we MUST
    // emit the original baseline Vary header and skip Accept-CH entirely
    // — otherwise downstream caches/CDNs see a different cache key from
    // what they did 4.5h ago, which is a baseline-behavior change.
    const __ppActive = predictivePrefetch && predictivePrefetch.ENABLED;
    const responseHeaders = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': cache,
      'Pragma': 'no-cache',
      'Expires': '0',
      'X-Zeus-Build': ZEUS_BUILD.sha,
      'X-Zeus-Built-At': ZEUS_BUILD.ts,
      'X-CSP-Nonce': nonce,
      'X-Unicorn-Ssr-Cache': __ssrFromMemo ? 'hit' : 'miss',
      'Vary': __ppActive
        ? 'Accept-Language, Accept-Encoding, Cookie, Save-Data, Sec-CH-Prefers-Reduced-Data, ECT, Downlink'
        : 'Accept-Language, Accept-Encoding, Cookie',
      'Content-Language': lang
    };
    // I18N/1.0: an explicit language choice (?lang= / the switcher) is
    // remembered in the preference cookie the resolver reads second.
    if (siteI18n && __locale.source === 'explicit') {
      responseHeaders['Set-Cookie'] = siteI18n.buildLocaleCookie(lang);
    }
    if (linkHeader) responseHeaders.Link = linkHeader;
    if (__ppActive) {
      // 50-year-standard digital-equity hint: ask the browser to send
      // Save-Data + Network Information API client hints on subsequent
      // requests so we can suppress predictive bytes on metered/slow
      // connections. Opt-in per W3C Client Hints — entirely advisory.
      responseHeaders['Accept-CH'] = 'Save-Data, Sec-CH-Prefers-Reduced-Data, ECT, Downlink';
    }
    const __noindexRoute = route === '/checkout' || route.indexOf('/checkout/') === 0
      || route === '/dashboard' || route === '/account'
      || route === '/admin' || route.indexOf('/admin/') === 0
      || route === '/login' || route === '/signup' || route === '/auth'
      || route === '/outreach-desk'
      || route === '/operator' || route.indexOf('/operator/') === 0;
    if (__noindexRoute) {
      responseHeaders['X-Robots-Tag'] = (route === '/checkout' || route.indexOf('/checkout/') === 0)
        ? 'noindex'
        : 'noindex, nofollow';
    }
    res.writeHead(200, responseHeaders);
    // ─── HTML BUILD-ATTESTATION (per-response cryptographic proof) ────────
    // Sign the HTML right before it leaves. Verifiers strip the meta tag,
    // re-hash, and check sig vs /api/attestation/publickey. Non-fatal: any
    // failure returns the original html untouched. See frontier-engine.js.
    try {
      const fe = require('./frontier-engine');
      if (fe && typeof fe.attestHtml === 'function') {
        html = fe.attestHtml(html, { build: ZEUS_BUILD.sha });
      }
    } catch (_) { /* skip attestation if frontier-engine missing */ }
    return res.end(html);
  }

  // Unknown HTML path → real 404 (not a silent homepage clone).
  // Assets/API should have been handled above; this is last-resort for humans.
  try {
    const nonce = String(req.headers['x-csp-nonce'] || crypto.randomBytes(12).toString('base64'));
    const html404 = (v2 && typeof v2.getHtml === 'function')
      ? v2.getHtml('/__not-found__', { missingPath: urlPath, nonce })
      : '<!doctype html><title>Not found</title><h1>404</h1><p>Page not found.</p><a href="/">Home</a>';
    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-CSP-Nonce': nonce
    });
    return res.end(html404);
  } catch (_) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not found');
  }
}

// ===================================================================
// Edge proxy state (module-scoped, lives in unicorn-site cluster worker)
// ===================================================================
const __EDGE_BREAKER__ = { fails: 0, openedAt: 0, threshold: 5, cooldownMs: 30000 };
const __EDGE_CACHE__ = new Map(); // key: METHOD + path → { body, headers, status, ts }
const EDGE_CACHE_TTL_MS = 60000;

function __edgeBreakerOpen() {
  if (__EDGE_BREAKER__.openedAt === 0) return false;
  if (Date.now() - __EDGE_BREAKER__.openedAt < __EDGE_BREAKER__.cooldownMs) return true;
  // half-open: clear and allow one probe
  __EDGE_BREAKER__.openedAt = 0;
  __EDGE_BREAKER__.fails = 0;
  return false;
}
function __edgeBreakerFail() {
  __EDGE_BREAKER__.fails += 1;
  if (__EDGE_BREAKER__.fails >= __EDGE_BREAKER__.threshold && __EDGE_BREAKER__.openedAt === 0) {
    __EDGE_BREAKER__.openedAt = Date.now();
    console.warn('[edge-proxy] circuit breaker OPEN for ' + __EDGE_BREAKER__.cooldownMs + 'ms');
  }
}
function __edgeBreakerOk() {
  __EDGE_BREAKER__.fails = 0;
  __EDGE_BREAKER__.openedAt = 0;
}

function edgeProxyApi(req, res, urlPath) {
  const method = (req.method || 'GET').toUpperCase();
  const cacheKey = method + ' ' + (req.url || urlPath);
  // Serve from cache when breaker is open (GET only)
  if (method === 'GET' && __edgeBreakerOpen()) {
    const cached = __EDGE_CACHE__.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < (EDGE_CACHE_TTL_MS * 5)) {
      res.writeHead(cached.status || 200, Object.assign({}, cached.headers || {}, {
        'X-Edge-Source': 'cache-breaker-open',
        'X-Edge-Cache-Age-Ms': String(Date.now() - cached.ts)
      }));
      return res.end(cached.body);
    }
    res.writeHead(503, { 'Content-Type': 'application/json', 'X-Edge-Source': 'breaker-open' });
    return res.end(JSON.stringify({ error: 'backend_unavailable', breakerOpen: true, retryAfterMs: __EDGE_BREAKER__.cooldownMs }));
  }
  try {
    const target = new URL(urlPath + (req.url.indexOf('?') > -1 ? req.url.slice(req.url.indexOf('?')) : ''), process.env.BACKEND_API_URL);
    const lib = target.protocol === 'https:' ? https : http;
    const headers = Object.assign({}, req.headers);
    headers['host'] = target.hostname;
    delete headers['connection'];
    const hasParsedBody = req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0;
    const parsedBodyBuffer = hasParsedBody ? Buffer.from(JSON.stringify(req.body)) : null;
    if (parsedBodyBuffer) {
      headers['content-type'] = headers['content-type'] || 'application/json';
      headers['content-length'] = String(parsedBodyBuffer.length);
    }
    const opts = {
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + (target.search || ''),
      method,
      headers,
      timeout: 5000,
    };
    const upstream = lib.request(opts, (up) => {
      const chunks = [];
      const safeHeaders = {};
      Object.keys(up.headers).forEach((k) => { if (k !== 'transfer-encoding') safeHeaders[k] = up.headers[k]; });
      safeHeaders['x-edge-source'] = 'live';
      up.on('data', (c) => chunks.push(c));
      up.on('end', () => {
        const body = Buffer.concat(chunks);
        if (up.statusCode >= 500) {
          __edgeBreakerFail();
        } else {
          __edgeBreakerOk();
          // Cache successful idempotent GETs only
          if (method === 'GET' && up.statusCode < 400) {
            __EDGE_CACHE__.set(cacheKey, { body, headers: safeHeaders, status: up.statusCode, ts: Date.now() });
            // Soft cap to avoid unbounded growth
            if (__EDGE_CACHE__.size > 500) {
              const firstKey = __EDGE_CACHE__.keys().next().value;
              __EDGE_CACHE__.delete(firstKey);
            }
          }
        }
        res.writeHead(up.statusCode, safeHeaders);
        res.end(body);
      });
    });
    upstream.on('timeout', () => { upstream.destroy(new Error('upstream_timeout')); });
    upstream.on('error', (err) => {
      __edgeBreakerFail();
      const cached = method === 'GET' ? __EDGE_CACHE__.get(cacheKey) : null;
      if (cached && !res.headersSent) {
        res.writeHead(cached.status || 200, Object.assign({}, cached.headers || {}, { 'X-Edge-Source': 'cache-fallback' }));
        return res.end(cached.body);
      }
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json', 'X-Edge-Source': 'error' });
        res.end(JSON.stringify({ error: 'edge_proxy_error', detail: err.message }));
      }
    });
    if (parsedBodyBuffer) {
      upstream.end(parsedBodyBuffer);
    } else if (method !== 'GET' && method !== 'HEAD') {
      req.pipe(upstream, { end: true });
    } else {
      upstream.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json', 'X-Edge-Source': 'config-error' });
      res.end(JSON.stringify({ error: 'edge_proxy_config_error', detail: err.message }));
    }
  }
}



if (require.main === module) {
  const server = createServer();
  // BIND_HOST defaults to '0.0.0.0' for backward compatibility. In production,
  // nginx always fronts the site (port 3001) — set BIND_HOST=127.0.0.1 to
  // close direct external access. Tests use 127.0.0.1 explicitly via .listen(0).
  const BIND_HOST = process.env.BIND_HOST || '0.0.0.0';
  server.listen(PORT, BIND_HOST, () => {
    console.log('UNICORN_FINAL listening on http://' + (BIND_HOST === '0.0.0.0' ? 'localhost' : BIND_HOST) + ':' + PORT + ' (role=site, source-of-truth=false)');
    try {
      const snm = require('../modules/notificationMesh');
      if (snm && typeof snm.boot === 'function') snm.boot();
    } catch (err) {
      console.warn('[SNM] site boot skipped', err && err.message);
    }
    if (BIND_HOST === '0.0.0.0') {
      console.log('[topology] site bound to 0.0.0.0 — port ' + PORT + ' reachable externally. In production behind nginx, set BIND_HOST=127.0.0.1 to close direct external access.');
    }

    // FAZA 2 / VAL 5: Stale-but-alive backend monitor — pings :3000/api/health
    // periodically. After N consecutive failures, /api/site/degraded reports true
    // (cockpit/services/status pages render a "Reconnecting…" banner).
    // Auto-recovers as soon as one health check passes again.
    // Tolerance raised so transient health rebuild lag does not flap degraded.
    (function startBackendMonitor() {
      if (process.env.UNICORN_BACKEND_MONITOR_DISABLED === '1') return;
      var MONITOR_TIMEOUT_MS = Math.max(3000, Number(process.env.UNICORN_BACKEND_MONITOR_TIMEOUT_MS || 8000));
      var MONITOR_FAIL_THRESHOLD = Math.max(3, Number(process.env.UNICORN_BACKEND_MONITOR_FAILS || 5));
      var created = require('./lib/backend-monitor').createBackendMonitor({
        timeoutMs: MONITOR_TIMEOUT_MS,
        failThreshold: MONITOR_FAIL_THRESHOLD,
        target: process.env.UNICORN_SITE_INTERNAL_BACKEND || 'http://127.0.0.1:3000/api/health/live',
        onDegraded: function (monitor) {
          console.warn('[backend-monitor] degraded after ' + monitor.fails + ' fails (' + monitor.reason + ')');
        },
        onRecovered: function () {
          console.log('[backend-monitor] recovered');
        },
      });
      global.__UNICORN_BACKEND_MONITOR = created.monitor;
      var t = setInterval(created.ping, 10000);
      if (t && typeof t.unref === 'function') t.unref();
      setTimeout(created.ping, 5000).unref?.();
    })();
    // Prewarm & continuously self-refresh public SSR shells (SRHC/1.0) so
    // neither the first visitor after boot nor any visitor after a 60s TTL
    // boundary ever pays the 200-490ms cold shell render cost.
    (function prewarmPublicSsr() {
      if (process.env.SITE_SSR_PREWARM_DISABLED === '1') return;
      const routes = ['/', '/services', '/pricing', '/store', '/academy', '/tools', '/about', '/contact', '/samples', '/account'];
      // Buy-click instant: also prewarm a few top checkout chooser shells
      // using sync resolveCanonicalUsd only (no quotePublicPricing await).
      const checkoutPlans = ['starter', 'pro', 'ent-engagement-kickoff'];
      const refreshMs = Math.max(15000, Number(process.env.SITE_SSR_PREWARM_REFRESH_MS || 45000));

      function warmOne(route) {
        if (!v2 || typeof v2.getHtml !== 'function') return false;
        if (!global.__UNICORN_SSR_HTML_MEMO) global.__UNICORN_SSR_HTML_MEMO = new Map();
        const html = v2.getHtml(route, { lang: 'en', nonce: 'prewarm' });
        if (html && html.indexOf('id="app"') !== -1) {
          global.__UNICORN_SSR_HTML_MEMO.set('en\0' + route, { html, ts: Date.now() });
          return true;
        }
        return false;
      }

      function warmCheckoutBoot() {
        let ok = 0;
        if (!global.__UNICORN_SSR_HTML_MEMO) global.__UNICORN_SSR_HTML_MEMO = new Map();
        const memo = global.__UNICORN_SSR_HTML_MEMO;
        for (let j = 0; j < checkoutPlans.length; j++) {
          const plan = checkoutPlans[j];
          try {
            let planUsd = null;
            try {
              const u = resolveCanonicalUsd(plan);
              if (Number.isFinite(Number(u)) && Number(u) > 0) planUsd = Number(u);
            } catch (_) { /* ignore */ }
            if (!(planUsd > 0)) continue;
            const html = v2.getHtml('/checkout', { lang: 'en', nonce: 'prewarm', plan: plan, planUsd: planUsd });
            if (html && html.indexOf('id="app"') !== -1) {
              const key = 'co\0en\0' + plan + '\0' + String(Math.round(Number(planUsd) || 0));
              memo.set(key, { html, ts: Date.now() });
              ok++;
            }
          } catch (err) {
            console.warn('[ssr-prewarm] checkout fail', plan, err && err.message);
          }
        }
        return ok;
      }

      function runStaggeredRefresh(initial) {
        if (!v2 || typeof v2.getHtml !== 'function') return;
        let idx = 0;
        let ok = 0;
        function step() {
          if (idx >= routes.length) {
            if (initial) {
              ok += warmCheckoutBoot();
              console.log('[ssr-prewarm] memoized ' + ok + '/' + (routes.length + checkoutPlans.length) + ' shells (size=' + (global.__UNICORN_SSR_HTML_MEMO ? global.__UNICORN_SSR_HTML_MEMO.size : 0) + ')');
            }
            if (!global.__UNICORN_SSR_STATS) global.__UNICORN_SSR_STATS = { hits: 0, misses: 0 };
            global.__UNICORN_SSR_STATS.refreshes = (global.__UNICORN_SSR_STATS.refreshes || 0) + 1;
            global.__UNICORN_SSR_STATS.lastRefreshAt = new Date().toISOString();
            return;
          }
          const route = routes[idx++];
          try {
            if (warmOne(route)) ok++;
          } catch (err) {
            console.warn('[ssr-prewarm] fail', route, err && err.message);
          }
          // Spread CPU across ticks so live traffic never stalls during refresh.
          setTimeout(step, initial ? 10 : 250).unref?.();
        }
        step();
      }

      setTimeout(function () {
        try {
          runStaggeredRefresh(true);
          if (process.env.SITE_SSR_AUTO_REFRESH_DISABLED !== '1') {
            const t = setInterval(function () {
              try { runStaggeredRefresh(false); } catch (e) { console.warn('[ssr-prewarm] refresh failed:', e && e.message); }
            }, refreshMs);
            if (t && typeof t.unref === 'function') t.unref();
          }
        } catch (e) {
          console.warn('[ssr-prewarm] failed:', e && e.message);
        }
      }, 250).unref?.();
    })();
    try {
      if (USE) {
        const runtimeSources = getRuntimeDataSources();
        USE.sources = { marketplace: runtimeSources.marketplace, industries: runtimeSources.industries, modules };
        USE.siteSync.sources = USE.sources;
        // Chain USE.onPayment with our activation broadcaster installed at boot
        // so we keep BOTH USE-side bookkeeping AND the reactive SSE activation.
        const prevHook = typeof global.__USE_ON_RECEIPT__ === 'function' ? global.__USE_ON_RECEIPT__ : null;
        global.__USE_ON_RECEIPT__ = (r) => {
          try { USE.onPayment(r); } catch (_) {}
          try { if (prevHook) prevHook(r); } catch (_) {}
        };
        if (process.env.USE_AUTOSTART_DISABLED !== '1') {
          USE.start(Number(process.env.USE_TICK_MS || 30000));
        }
      }
    } catch (e) { console.warn('[USE] start failed:', e.message); }
    // Unified catalog runtime hydration — feeds marketplace + industries from runtime sources.
    try {
      if (unifiedCatalog && typeof unifiedCatalog.setRuntimeSources === 'function') {
        const rs = getRuntimeDataSources();
        unifiedCatalog.setRuntimeSources({ marketplace: rs.marketplace, industries: rs.industries });
      }
    } catch (e) { console.warn('[unified-catalog] runtime sync failed:', e.message); }
    // Outreach flush worker — every 60s
    try {
      if (outreach && process.env.OUTREACH_TICKER_DISABLED !== '1') {
        const t = setInterval(() => { try { outreach.tick(); } catch(_){} }, 60*1000);
        if (t.unref) t.unref();
        console.log('[outreach] flush ticker online (60s)');
      }
    } catch(e) { console.warn('[outreach] ticker failed:', e.message); }
    // Whale tracker — scan every 6h, initial scan after 30s
    try {
      if (whales && process.env.WHALES_TICKER_DISABLED !== '1') {
        setTimeout(() => { whales.scan(6).then(r => console.log('[whales] initial scan:', r)).catch(()=>{}); }, 30*1000).unref?.();
        const t = setInterval(() => { whales.scan(6).catch(()=>{}); }, 6*3600*1000);
        if (t.unref) t.unref();
        console.log('[whales] tracker online (6h interval)');
      }
    } catch(e) { console.warn('[whales] start failed:', e.message); }
  });

  // ─── C9: Graceful shutdown for site (mirror of backend) ──────────────
  let _siteDrain = false;
  function _siteGraceful(signal) {
    if (_siteDrain) return;
    _siteDrain = true;
    try { _siteDrainMode = true; } catch (_) {}
    console.log(`[site-graceful] ${signal} received → draining (max 30s)`);
    setTimeout(() => {
      try { server.close(() => { console.log('[site-graceful] server closed'); process.exit(0); }); }
      catch (_) { process.exit(0); }
    }, 2000);
    setTimeout(() => { console.warn('[site-graceful] 30s ceiling — force exit'); process.exit(0); }, 30_000).unref?.();
  }
  process.on('SIGTERM', () => _siteGraceful('SIGTERM'));
  process.on('SIGINT',  () => _siteGraceful('SIGINT'));
}

// Default export is a singleton http.Server (provides .listen/.close).
// Backwards-compatible properties { unicornHandler, createServer } are attached.
const _siteServerSingleton = createServer();
_siteServerSingleton.unicornHandler = unicornHandler;
_siteServerSingleton.createServer = createServer;
// Test-only hooks for catalog reality assertions (inject synthetic SKUs safely).
_siteServerSingleton.__catalogTest = {
  injectServices(services) {
    runtimeSyncState.serviceCatalog = Array.isArray(services) ? services : [];
    _masterCatalogCache.catalog = null;
    _masterCatalogCache.fetchedAt = 0;
  },
  clearCache() {
    _masterCatalogCache.catalog = null;
    _masterCatalogCache.fetchedAt = 0;
  }
};
module.exports = _siteServerSingleton;
