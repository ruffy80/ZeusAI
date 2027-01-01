'use strict';

/**
 * BRIDGE/1.0 — Resident bridge, Phase 1 (read-only + alerting).
 *
 * A small deterministic watcher that gives the Unicorn ecosystem a
 * near-continuous operational memory without a resident LLM:
 *
 *  - polls the EXISTING public endpoints (/api/health,
 *    /api/autonomy/dashboard, /api/autonomy/guardian/status,
 *    /api/autonomy/heartbeat, /llms.txt, /api/mcp) and the state files of
 *    the six automation ticks (MONSCHED / DFYWATCH / CITRUN / BRANDRUN /
 *    ENTPIPE / HAGENT) — it adds no new surface to the live application;
 *  - runs deterministic detectors over what it reads (new guardian alert,
 *    missed/failed tick, site down or 5xx, stale heartbeat, paid-but-
 *    undelivered orders when the dashboard exposes that count, public
 *    counter divergence, new deploy);
 *  - appends events to an append-only, hash-chained JSONL queue;
 *  - drains an inbox where existing Unicorn modules can drop events
 *    (file drop at <dir>/inbox.jsonl, or the authenticated localhost
 *    HTTP inbox served by scripts/resident-bridge.js);
 *  - renders a compact digest (digest.md + digest.json) that Finch work
 *    sessions read over SSH.
 *
 * Hard limits (Phase 1, by design):
 *  - READ-ONLY toward production: the only files it writes live in its
 *    own data dir (queue, state, digest). It never writes application
 *    state, never touches checkout/payment/payout paths.
 *  - Respects the existing autonomy kill-switch: env
 *    ZEUS_AUTONOMY_PAUSED=1 or the owner pause flag file
 *    (ZEUS_AUTONOMY_PAUSE_FILE, default /opt/zeusai/state/autonomy/PAUSED)
 *    stops all polling and event writes.
 *  - No timers or side effects on require(): the daemon loop lives in
 *    scripts/resident-bridge.js; this module only exports functions.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'BRIDGE/1.0';

const DEFAULT_TICK_DIRS = {
  MONSCHED: 'monitor-scheduler',
  DFYWATCH: 'dfy-watcher',
  CITRUN: 'citation-runner',
  BRANDRUN: 'brand-runner',
  RAGREFRESH: 'rag-refresh',
  ENTPIPE: 'enterprise-pipeline',
  HAGENT: 'hosted-agent',
};

// The ticks append to runs.jsonl only when they actually process work;
// their cron log (stdout) is written on EVERY scheduled run. Freshness is
// therefore the max of: last runs.jsonl entry time, runs.jsonl mtime and
// the cron log mtime. (Learned live at deploy, 2026-12-25: entry-only
// freshness false-positived all five ticks after a quiet night.)
const DEFAULT_TICK_LOGS = {
  MONSCHED: '/var/log/unicorn-monitor-scheduler.log',
  DFYWATCH: '/var/log/unicorn-dfy-watcher.log',
  CITRUN: '/var/log/unicorn-citation-runner.log',
  BRANDRUN: '/var/log/unicorn-brand-runner.log',
  RAGREFRESH: '/var/log/unicorn-rag-refresh.log',
  ENTPIPE: '/var/log/unicorn-enterprise-pipeline.log',
  HAGENT: '/var/log/unicorn-hosted-agent.log',
};

function truthy(v) {
  return v === true || v === 1 || /^(1|true|yes|on)$/i.test(String(v || '').trim());
}

function sha256(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

function defaultSharedDataDir(env) {
  return (env && env.BRIDGE_SHARED_DATA_DIR) || '/var/www/unicorn/shared/data';
}

function pauseFlagFiles(env) {
  const files = [];
  if (env && env.ZEUS_AUTONOMY_PAUSE_FILE) files.push(env.ZEUS_AUTONOMY_PAUSE_FILE);
  files.push('/opt/zeusai/state/autonomy/PAUSED');
  files.push(path.join(defaultSharedDataDir(env), 'autonomy', 'PAUSED'));
  return files;
}

/** Existing autonomy kill-switch: env flag or owner pause flag file. */
function isPaused(env) {
  const e = env || process.env;
  if (truthy(e.ZEUS_AUTONOMY_PAUSED)) return { paused: true, reason: 'ZEUS_AUTONOMY_PAUSED' };
  for (const f of pauseFlagFiles(e)) {
    try {
      if (fs.existsSync(f)) return { paused: true, reason: 'pause_flag_file' };
    } catch (_) { /* ignore */ }
  }
  return { paused: false, reason: null };
}

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function lastJsonlLine(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return null;
  }
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  if (!lines.length) return null;
  try {
    return JSON.parse(lines[lines.length - 1]);
  } catch (_) {
    return null;
  }
}

function entryTimeMs(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const raw = entry.ranAt || entry.at || entry.ts || entry.finishedAt || entry.time || entry.attestedAt || entry.generatedAt || null;
  if (!raw) return null;
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : null;
}

function extractAlerts(dashboard, guardian) {
  const out = [];
  const push = (a) => { if (a && typeof a === 'object') out.push(a); };
  const fromObj = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.alerts)) o.alerts.forEach(push);
    if (Array.isArray(o.openAlerts)) o.openAlerts.forEach(push);
    if (o.alert && typeof o.alert === 'object') push(o.alert);
    // Live guardian shape (verified 2026-12-25): status:"alert" +
    // rulesFired:["stuck_payment", ...] — on /api/autonomy/guardian/status
    // and mirrored at dashboard.health.guardian.
    if (Array.isArray(o.rulesFired)) {
      for (const rule of o.rulesFired) {
        push({ id: 'rule:' + String(rule), type: String(rule), severity: 'high', via: 'rulesFired' });
      }
    }
  };
  fromObj(dashboard);
  if (dashboard && typeof dashboard === 'object') {
    fromObj(dashboard.guardian);
    if (dashboard.health && typeof dashboard.health === 'object') fromObj(dashboard.health.guardian);
  }
  fromObj(guardian);
  return out;
}

function alertKey(a) {
  return String(a.id || a.type || a.kind || a.code || sha256(JSON.stringify(a)).slice(0, 16));
}

function explicitPaidUndelivered(dashboard) {
  if (!dashboard || typeof dashboard !== 'object') return null;
  const paths = [
    ['commerce', 'paidUndelivered'],
    ['orders', 'paidUndelivered'],
    ['revenue', 'paidUndelivered'],
    ['fulfillment', 'paidUndelivered'],
  ];
  for (const [a, b] of paths) {
    const v = dashboard[a] && dashboard[a][b];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  if (typeof dashboard.paidUndelivered === 'number') return dashboard.paidUndelivered;
  // Live dashboard shape (verified 2026-12-25): revenue.ordersPaid /
  // revenue.ordersDelivered — derive only when both are real numbers.
  const rev = dashboard.revenue;
  if (rev && typeof rev.ordersPaid === 'number' && typeof rev.ordersDelivered === 'number') {
    return Math.max(0, rev.ordersPaid - rev.ordersDelivered);
  }
  return null;
}

function createBridge(opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const dir = o.dir || env.RESIDENT_BRIDGE_DIR || path.join(defaultSharedDataDir(env), 'resident-bridge');
  const baseUrl = String(o.baseUrl || env.BRIDGE_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const now = o.now || (() => Date.now());
  const tickMaxAgeMs = Number(o.tickMaxAgeMs || env.BRIDGE_TICK_MAX_AGE_MS || 6.5 * 3600 * 1000);
  const cooldownMs = Number(o.cooldownMs || env.BRIDGE_COOLDOWN_MS || 6 * 3600 * 1000);
  const fetchTimeoutMs = Number(o.fetchTimeoutMs || env.BRIDGE_FETCH_TIMEOUT_MS || 8000);

  const tickDirs = {};
  const sharedData = defaultSharedDataDir(env);
  const tickMap = o.tickDirs || DEFAULT_TICK_DIRS;
  for (const [name, sub] of Object.entries(tickMap)) {
    tickDirs[name] = path.isAbsolute(sub) ? sub : path.join(sharedData, sub);
  }
  const tickLogs = Object.assign({}, DEFAULT_TICK_LOGS, o.tickLogs || {});

  const queueFile = path.join(dir, 'queue.jsonl');
  const inboxFile = path.join(dir, 'inbox.jsonl');
  const stateFile = path.join(dir, 'bridge-state.json');
  const digestMdFile = path.join(dir, 'digest.md');
  const digestJsonFile = path.join(dir, 'digest.json');

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true });
  }

  function loadState() {
    const s = readJsonFile(stateFile, null);
    return Object.assign({
      seenAlerts: [],
      health: 'unknown',
      lastBuildSha: null,
      lastEventAtByKey: {},
      inboxOffset: 0,
      polls: 0,
      lastPollAt: null,
    }, s || {});
  }

  function saveState(state) {
    ensureDir();
    const tmp = stateFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, stateFile);
  }

  function lastChainHash() {
    const last = lastJsonlLine(queueFile);
    return last && last.chainHash ? String(last.chainHash) : 'GENESIS';
  }

  /** Append one event to the hash-chained queue. Returns the stored record. */
  function appendEvent(evt) {
    ensureDir();
    const prevHash = lastChainHash();
    const record = {
      id: 'bev_' + sha256(prevHash + '|' + Date.now() + '|' + Math.random()).slice(0, 16),
      ts: new Date(now()).toISOString(),
      source: String(evt.source || 'bridge'),
      type: String(evt.type || 'event'),
      severity: String(evt.severity || 'info'),
      summary: String(evt.summary || ''),
      evidence: evt.evidence && typeof evt.evidence === 'object' ? evt.evidence : {},
      status: 'new',
      prevHash,
    };
    record.chainHash = sha256(prevHash + '|' + JSON.stringify({
      id: record.id, ts: record.ts, source: record.source, type: record.type,
      severity: record.severity, summary: record.summary, evidence: record.evidence,
    }));
    fs.appendFileSync(queueFile, JSON.stringify(record) + '\n');
    return record;
  }

  function verifyChain() {
    let raw;
    try {
      raw = fs.readFileSync(queueFile, 'utf8');
    } catch (_) {
      return { ok: true, count: 0 };
    }
    const lines = raw.split('\n').filter((l) => l.trim().length > 0);
    let prev = 'GENESIS';
    for (const line of lines) {
      let rec;
      try { rec = JSON.parse(line); } catch (_) { return { ok: false, count: lines.length, at: prev }; }
      if (rec.prevHash !== prev) return { ok: false, count: lines.length, at: rec.id };
      const expect = sha256(prev + '|' + JSON.stringify({
        id: rec.id, ts: rec.ts, source: rec.source, type: rec.type,
        severity: rec.severity, summary: rec.summary, evidence: rec.evidence,
      }));
      if (expect !== rec.chainHash) return { ok: false, count: lines.length, at: rec.id };
      prev = rec.chainHash;
    }
    return { ok: true, count: lines.length };
  }

  function readQueueTail(max) {
    let raw;
    try {
      raw = fs.readFileSync(queueFile, 'utf8');
    } catch (_) {
      return [];
    }
    const lines = raw.split('\n').filter((l) => l.trim().length > 0);
    const out = [];
    for (const line of lines.slice(-(max || 200))) {
      try { out.push(JSON.parse(line)); } catch (_) { /* skip torn line */ }
    }
    return out;
  }

  /** Drain module-dropped inbox events into the queue. Returns appended records. */
  function drainInbox(state) {
    const appended = [];
    let size = 0;
    try { size = fs.statSync(inboxFile).size; } catch (_) { return appended; }
    let offset = state.inboxOffset || 0;
    if (size < offset) offset = 0; // inbox rotated/truncated
    if (size === offset) { state.inboxOffset = offset; return appended; }
    const fd = fs.openSync(inboxFile, 'r');
    try {
      const buf = Buffer.alloc(size - offset);
      fs.readSync(fd, buf, 0, buf.length, offset);
      const text = buf.toString('utf8');
      const lastNl = text.lastIndexOf('\n');
      if (lastNl === -1) return appended; // wait for a complete line
      const complete = text.slice(0, lastNl);
      state.inboxOffset = offset + Buffer.byteLength(complete, 'utf8') + 1;
      for (const line of complete.split('\n')) {
        if (!line.trim()) continue;
        let evt = null;
        try { evt = JSON.parse(line); } catch (_) { continue; }
        if (!evt || typeof evt !== 'object' || !evt.type) continue;
        appended.push(appendEvent({
          source: 'module:' + String(evt.source || 'unknown'),
          type: String(evt.type),
          severity: evt.severity || 'info',
          summary: evt.summary || '',
          evidence: evt.evidence || {},
        }));
      }
    } finally {
      fs.closeSync(fd);
    }
    return appended;
  }

  async function fetchJson(urlPath, init) {
    if (!fetchImpl) throw new Error('no fetch implementation available');
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), fetchTimeoutMs) : null;
    try {
      const res = await fetchImpl(baseUrl + urlPath, Object.assign({}, init || {}, ctrl ? { signal: ctrl.signal } : {}));
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch (_) { /* non-JSON */ }
      return { status: res.status, json, text };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function cooldownOk(state, key) {
    const last = state.lastEventAtByKey[key] || 0;
    return now() - last >= cooldownMs;
  }

  function markEvent(state, key) {
    state.lastEventAtByKey[key] = now();
  }

  /** One deterministic poll cycle. Writes only inside the bridge data dir. */
  async function pollOnce() {
    const pause = isPaused(env);
    if (pause.paused) {
      return { protocol: PROTOCOL, skipped: 'paused', reason: pause.reason, events: [] };
    }
    ensureDir();
    const state = loadState();
    const events = [];
    const emit = (key, evt) => {
      if (!cooldownOk(state, key)) return null;
      const rec = appendEvent(evt);
      markEvent(state, key);
      events.push(rec);
      return rec;
    };

    // 1) Inbox first: module events are first-class.
    for (const rec of drainInbox(state)) events.push(rec);

    // 2) Health / deploy / down detection.
    let health = null;
    let healthError = null;
    try {
      health = await fetchJson('/api/health');
    } catch (err) {
      healthError = err;
    }
    const healthOk = !!(health && health.status < 500 && health.json && health.json.ok === true);
    if (!healthOk) {
      if (state.health !== 'down') {
        const rec = appendEvent({
          source: 'bridge', type: 'site_down', severity: 'critical',
          summary: 'Public /api/health is not ok (down or 5xx).',
          evidence: {
            status: health ? health.status : null,
            error: healthError ? String(healthError.message || healthError) : null,
          },
        });
        markEvent(state, 'site_down');
        events.push(rec);
      }
      state.health = 'down';
    } else {
      if (state.health === 'down') {
        const rec = appendEvent({
          source: 'bridge', type: 'site_recovered', severity: 'info',
          summary: 'Public /api/health is ok again.',
          evidence: { status: health.status },
        });
        events.push(rec);
      }
      state.health = 'up';
      const sha = health.json.buildSha || health.json.sha || health.json.build || null;
      if (sha && state.lastBuildSha && sha !== state.lastBuildSha) {
        const rec = appendEvent({
          source: 'bridge', type: 'new_deploy', severity: 'info',
          summary: 'New deploy detected (build sha changed).',
          evidence: { from: state.lastBuildSha, to: sha },
        });
        events.push(rec);
      }
      if (sha) state.lastBuildSha = sha;
    }

    // 3) Dashboard + guardian: new alerts, paid-undelivered, heartbeat.
    if (healthOk) {
      let dashboard = null;
      let guardian = null;
      try { dashboard = (await fetchJson('/api/autonomy/dashboard')).json; } catch (_) { /* covered by health */ }
      try { guardian = (await fetchJson('/api/autonomy/guardian/status')).json; } catch (_) { /* optional */ }

      const alerts = extractAlerts(dashboard, guardian);
      const seen = new Set(state.seenAlerts || []);
      for (const a of alerts) {
        const key = alertKey(a);
        if (!seen.has(key)) {
          seen.add(key);
          const rec = appendEvent({
            source: 'bridge', type: 'guardian_alert_new', severity: a.severity || 'high',
            summary: 'New guardian alert: ' + (a.type || a.kind || a.id || 'unknown'),
            evidence: { alertKey: key, alert: a },
          });
          events.push(rec);
        }
      }
      state.seenAlerts = Array.from(seen).slice(-500);

      const pud = explicitPaidUndelivered(dashboard);
      if (typeof pud === 'number' && pud > 0) {
        emit('paid_undelivered', {
          source: 'bridge', type: 'paid_undelivered', severity: 'high',
          summary: 'Dashboard reports ' + pud + ' paid-but-undelivered order(s).',
          evidence: { paidUndelivered: pud },
        });
      }

      try {
        const hb = (await fetchJson('/api/autonomy/heartbeat')).json;
        const hbMs = hb ? entryTimeMs(hb) : null;
        // publicHeartbeat() caches its signed attestation for 3600s (1h), so a
        // 30-minute cutoff false-positives for ~30m of every hour. Use 90m
        // (cache window + 30m grace) to flag genuinely stuck heartbeats only.
        const staleMs = Number(env.BRIDGE_HEARTBEAT_STALE_MS) > 0
          ? Number(env.BRIDGE_HEARTBEAT_STALE_MS)
          : 90 * 60 * 1000;
        if (hbMs && now() - hbMs > staleMs) {
          emit('heartbeat_stale', {
            source: 'bridge', type: 'heartbeat_stale', severity: 'high',
            summary: 'Autonomy heartbeat is stale (>' + Math.round(staleMs / 60000) + ' min).',
            evidence: { heartbeatAt: new Date(hbMs).toISOString(), staleThresholdMs: staleMs },
          });
        }
      } catch (_) { /* optional endpoint */ }

      // 4) Counter divergence: llms.txt claim vs live MCP tool count.
      try {
        const llms = await fetchJson('/llms.txt');
        const m = llms.text ? llms.text.match(/(\d+)\s+Live MCP Tools/i) : null;
        if (m) {
          const claimed = Number(m[1]);
          const rpc = await fetchImpl(baseUrl + '/api/mcp', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
          });
          const rpcJson = await rpc.json().catch(() => null);
          const tools = rpcJson && rpcJson.result && Array.isArray(rpcJson.result.tools)
            ? rpcJson.result.tools.length : null;
          if (typeof tools === 'number' && tools !== claimed) {
            emit('counter_divergence', {
              source: 'bridge', type: 'counter_divergence', severity: 'medium',
              summary: 'Public counter divergence: llms.txt claims ' + claimed + ' MCP tools, live MCP reports ' + tools + '.',
              evidence: { claimed, live: tools },
            });
          }
        }
      } catch (_) { /* divergence check is best-effort */ }
    }

    // 5) Automation tick states (files, independent of site health).
    for (const [name, tickDir] of Object.entries(tickDirs)) {
      const runsFile = path.join(tickDir, 'runs.jsonl');
      const last = lastJsonlLine(runsFile);
      const t = entryTimeMs(last);
      let mtime = null;
      try { mtime = fs.statSync(runsFile).mtimeMs; } catch (_) { /* missing */ }
      let logMtime = null;
      const logFile = tickLogs[name];
      if (logFile) {
        try { logMtime = fs.statSync(logFile).mtimeMs; } catch (_) { /* missing */ }
      }
      const lastMs = Math.max(t || 0, mtime || 0, logMtime || 0) || null;
      if (!lastMs) {
        emit('tick_missing:' + name, {
          source: 'bridge', type: 'tick_missed', severity: 'high',
          summary: name + ' tick has no runs log at ' + runsFile + '.',
          evidence: { tick: name, runsFile },
        });
        continue;
      }
      if (now() - lastMs > tickMaxAgeMs) {
        emit('tick_missed:' + name, {
          source: 'bridge', type: 'tick_missed', severity: 'high',
          summary: name + ' tick missed: last run ' + new Date(lastMs).toISOString() + '.',
          evidence: { tick: name, lastRunAt: new Date(lastMs).toISOString(), maxAgeMs: tickMaxAgeMs },
        });
      }
      if (last && (last.ok === false || (typeof last.failed === 'number' && last.failed > 0))) {
        emit('tick_failed:' + name, {
          source: 'bridge', type: 'tick_failed', severity: 'medium',
          summary: name + ' last tick recorded failures.',
          evidence: { tick: name, last },
        });
      }
    }

    state.polls = (state.polls || 0) + 1;
    state.lastPollAt = new Date(now()).toISOString();
    saveState(state);
    const digest = renderDigest(state);
    return { protocol: PROTOCOL, at: state.lastPollAt, events, digest };
  }

  /** Render digest.md + digest.json from the queue tail. Returns the digest object. */
  function renderDigest(state) {
    ensureDir();
    const s = state || loadState();
    const tail = readQueueTail(500);
    const cutoff = now() - 24 * 3600 * 1000;
    const recent = tail.filter((r) => Date.parse(r.ts) >= cutoff);
    const byType = {};
    for (const r of recent) byType[r.type] = (byType[r.type] || 0) + 1;
    const digest = {
      protocol: PROTOCOL,
      generatedAt: new Date(now()).toISOString(),
      health: s.health,
      lastBuildSha: s.lastBuildSha,
      lastPollAt: s.lastPollAt,
      polls: s.polls,
      queueTotal: tail.length,
      last24h: { total: recent.length, byType },
      openEvents: recent.slice(-25).map((r) => ({
        id: r.id, ts: r.ts, type: r.type, severity: r.severity, summary: r.summary, source: r.source,
      })),
    };
    fs.writeFileSync(digestJsonFile, JSON.stringify(digest, null, 2));
    const lines = [];
    lines.push('# BRIDGE/1.0 digest — ' + digest.generatedAt);
    lines.push('');
    lines.push('- health: ' + digest.health + ' · build: ' + (digest.lastBuildSha || 'unknown') + ' · polls: ' + digest.polls);
    lines.push('- queue events (tail 500): ' + digest.queueTotal + ' · last 24h: ' + digest.last24h.total);
    lines.push('');
    lines.push('## Open events (newest last, max 25)');
    if (!digest.openEvents.length) lines.push('- none');
    for (const e of digest.openEvents) {
      lines.push('- [' + e.ts + '] ' + e.severity + ' ' + e.type + ' (' + e.source + '): ' + e.summary);
    }
    lines.push('');
    fs.writeFileSync(digestMdFile, lines.join('\n'));
    return digest;
  }

  return {
    PROTOCOL,
    dir,
    queueFile,
    inboxFile,
    digestMdFile,
    digestJsonFile,
    pollOnce,
    appendEvent,
    verifyChain,
    readQueueTail,
    renderDigest,
    isPaused: () => isPaused(env),
  };
}

module.exports = { PROTOCOL, createBridge, isPaused, DEFAULT_TICK_DIRS, DEFAULT_TICK_LOGS };
