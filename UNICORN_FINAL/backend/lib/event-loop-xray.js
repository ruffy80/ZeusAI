'use strict';

/**
 * LOOPGUARD-XRAY/1.0 — Event-Loop Stall Attribution & BRIDGE Lag Alerting (WP-106).
 *
 * Pure on require(): zero timers, zero fs patching, zero disk writes until
 * explicitly armed via arm().
 *
 * What it closes:
 *   1. Previously never-down-kernel.js saw only a raw number (lagP95Ms: 2500)
 *      with ZERO visibility into which synchronous fs call, file, or caller
 *      frame blocked the event loop — and wrote ZERO event_loop_lag events
 *      into the resident-bridge queue (WP-106).
 *   2. When armed, wraps the 6 blocking fs.*Sync APIs with a tiny hrtime gate.
 *      Only calls taking >= slowMs are stored in a bounded in-memory ring
 *      buffer (no disk churn, sanitized basename targets — never full secrets
 *      or file contents).
 *   3. When NDK observes sustained lagP95 > 400 ms (5 min) or critical lag,
 *      emits an event_loop_lag record asynchronously (cooldown-gated) into
 *      <RESIDENT_BRIDGE_DIR>/inbox.jsonl so BRIDGE/1.0 drains it into
 *      queue.jsonl + digest.md with exact culprit frames and non-mutating
 *      remediation hints. If no slow sync fs call happened, honestly reports
 *      rootCauseClass: 'cpu_or_external_wait' — never invents a culprit.
 *
 * Honesty & safety contract:
 *   - Never claims "world-first".
 *   - Never mutates source files (DISABLE_SELF_MUTATION=1 strictly honored).
 *   - Never calls process.exit / kill / PM2 restart.
 */

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'LOOPGUARD-XRAY/1.0';
const DEFAULT_SLOW_MS = 20;
const DEFAULT_MAX_EVENTS = 200;
const DEFAULT_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 15 * 60 * 1000;
const MONITORED_APIS = Object.freeze([
  'readFileSync',
  'writeFileSync',
  'appendFileSync',
  'readdirSync',
  'statSync',
  'readSync',
]);

let _armed = false;
let _slowMs = DEFAULT_SLOW_MS;
let _maxEvents = DEFAULT_MAX_EVENTS;
let _fsRef = null;
let _originals = null;
let _events = [];
let _totalSlowCalls = 0;
let _totalBlockedMs = 0;
let _lastEmittedAt = 0;
let _lastEmittedP95Ms = 0;
let _emittedCount = 0;
let _inRecorder = false;

function _resolveSharedDataDir(env) {
  const e = env || process.env;
  if (e.RESIDENT_BRIDGE_DIR) return path.dirname(String(e.RESIDENT_BRIDGE_DIR));
  if (e.ZEUS_STATE_DIR) return String(e.ZEUS_STATE_DIR);
  if (e.DATA_DIR) return String(e.DATA_DIR);
  return path.resolve(__dirname, '..', '..', 'data');
}

function defaultBridgeInboxFile(env) {
  const e = env || process.env;
  const dir = e.RESIDENT_BRIDGE_DIR
    ? String(e.RESIDENT_BRIDGE_DIR)
    : path.join(_resolveSharedDataDir(e), 'resident-bridge');
  return path.join(dir, 'inbox.jsonl');
}

function sanitizeTarget(rawTarget) {
  if (typeof rawTarget === 'number') return 'fd:' + rawTarget;
  if (Buffer.isBuffer(rawTarget)) return path.basename(rawTarget.toString('utf8')).slice(0, 80);
  if (typeof rawTarget !== 'string' || !rawTarget) return 'unknown';
  const normalized = rawTarget.replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(-2).join('/').slice(0, 100);
  }
  return (idx >= 0 ? normalized.slice(idx + 1) : normalized).slice(0, 100);
}

function captureCaller() {
  const raw = String(new Error().stack || '').split('\n');
  for (let i = 2; i < raw.length; i += 1) {
    const line = raw[i].trim();
    if (!line || line.includes('event-loop-xray.js') || line.includes('node:internal') || line.includes('(internal/')) {
      continue;
    }
    const m = line.match(/\(?([^()\s]+:\d+):\d+\)?$/);
    if (!m) continue;
    const loc = m[1].replace(/\\/g, '/');
    const relIdx = loc.indexOf('UNICORN_FINAL/');
    if (relIdx >= 0) return loc.slice(relIdx + 'UNICORN_FINAL/'.length);
    const parts = loc.split('/').filter(Boolean);
    return parts.slice(-3).join('/').slice(0, 120);
  }
  return 'unknown';
}

function remediationHint(api, target) {
  const t = String(target || '').toLowerCase();
  if (api === 'readFileSync' && (t.endsWith('.jsonl') || t.endsWith('.log'))) {
    return 'Replace whole-file readFileSync with backend/lib/jsonl-store.js incremental delta read or an O(1) tail read.';
  }
  if (api === 'readFileSync') {
    return 'Cache file contents by (size, mtimeMs) or switch hot path to fs.promises.readFile.';
  }
  if (api === 'appendFileSync' || api === 'writeFileSync') {
    return 'Use jsonl-store.appendLineQueued() or fs.promises atomic temp+rename write.';
  }
  if (api === 'readdirSync') {
    return 'Cache directory listings by (size, mtimeMs) or switch to fs.promises.readdir.';
  }
  if (api === 'statSync') {
    return 'Avoid repeated statSync inside tight loops; memoize briefly or use fs.promises.stat.';
  }
  if (api === 'readSync') {
    return 'Keep synchronous chunk reads bounded (<= 64 KB) or migrate caller to async fs.promises.';
  }
  return 'Move blocking work off the main event loop onto async I/O or bounded caching.';
}

function _recordSlow(api, ms, rawTarget) {
  if (_inRecorder) return;
  _inRecorder = true;
  try {
    const rounded = Math.round(ms * 100) / 100;
    const target = sanitizeTarget(rawTarget);
    const caller = captureCaller();
    _totalSlowCalls += 1;
    _totalBlockedMs = Math.round((_totalBlockedMs + rounded) * 100) / 100;
    _events.push({
      api,
      ms: rounded,
      target,
      caller,
      at: Date.now(),
    });
    if (_events.length > _maxEvents) _events.splice(0, _events.length - _maxEvents);
  } catch (_) {
    /* telemetry must never break production calls */
  } finally {
    _inRecorder = false;
  }
}

function arm(opts) {
  if (_armed) return getStatus();
  const o = opts || {};
  const targetFs = o.fsModule || fs;
  _slowMs = Math.max(1, Number(o.slowMs != null ? o.slowMs : (process.env.NDK_XRAY_SLOW_MS || DEFAULT_SLOW_MS)) || DEFAULT_SLOW_MS);
  _maxEvents = Math.max(10, Math.min(2000, Number(o.maxEvents || DEFAULT_MAX_EVENTS) || DEFAULT_MAX_EVENTS));
  _fsRef = targetFs;
  _originals = {};

  for (const api of MONITORED_APIS) {
    if (typeof targetFs[api] !== 'function') continue;
    const orig = targetFs[api];
    _originals[api] = orig;
    targetFs[api] = function xrayWrapped(...args) {
      if (_inRecorder) return orig.apply(this, args);
      const t0 = process.hrtime.bigint();
      try {
        return orig.apply(this, args);
      } finally {
        const dtMs = Number(process.hrtime.bigint() - t0) / 1e6;
        if (dtMs >= _slowMs) _recordSlow(api, dtMs, args[0]);
      }
    };
  }
  _armed = true;
  return getStatus();
}

function disarm() {
  if (!_armed) return { ok: true, already: true };
  if (_fsRef && _originals) {
    for (const [api, orig] of Object.entries(_originals)) {
      _fsRef[api] = orig;
    }
  }
  _armed = false;
  _fsRef = null;
  _originals = null;
  return { ok: true, disarmed: true };
}

function reset() {
  _events = [];
  _totalSlowCalls = 0;
  _totalBlockedMs = 0;
  _lastEmittedAt = 0;
  _lastEmittedP95Ms = 0;
  _emittedCount = 0;
}

function topCulprits(opts) {
  const o = opts || {};
  const windowMs = Math.max(1000, Number(o.windowMs || DEFAULT_WINDOW_MS) || DEFAULT_WINDOW_MS);
  const limit = Math.max(1, Math.min(20, Number(o.limit || 5) || 5));
  const nowMs = Number(o.nowMs || Date.now());
  const cutoff = nowMs - windowMs;
  const agg = new Map();

  for (const ev of _events) {
    if (ev.at < cutoff) continue;
    const key = ev.api + '|' + ev.caller;
    let bucket = agg.get(key);
    if (!bucket) {
      bucket = {
        api: ev.api,
        caller: ev.caller,
        target: ev.target,
        count: 0,
        maxMs: 0,
        totalBlockedMs: 0,
        suggestedFix: remediationHint(ev.api, ev.target),
      };
      agg.set(key, bucket);
    }
    bucket.count += 1;
    if (ev.ms > bucket.maxMs) {
      bucket.maxMs = ev.ms;
      bucket.target = ev.target;
      bucket.suggestedFix = remediationHint(ev.api, ev.target);
    }
    bucket.totalBlockedMs = Math.round((bucket.totalBlockedMs + ev.ms) * 100) / 100;
  }

  return Array.from(agg.values())
    .sort((a, b) => b.totalBlockedMs - a.totalBlockedMs || b.maxMs - a.maxMs)
    .slice(0, limit);
}

function formatBridgeEvent(opts) {
  const o = opts || {};
  const lagMs = Math.round(Number(o.lagMs || 0) * 100) / 100;
  const lagP95Ms = Math.round(Number(o.lagP95Ms || 0) * 100) / 100;
  const thresholdMs = Math.round(Number(o.thresholdMs || 400) * 100) / 100;
  const windowMs = Math.max(1000, Number(o.windowMs || DEFAULT_WINDOW_MS) || DEFAULT_WINDOW_MS);
  const nowMs = Number(o.nowMs || Date.now());
  const culprits = topCulprits({ windowMs, limit: 5, nowMs });
  const rootCauseClass = culprits.length > 0 ? 'sync_fs_io' : 'cpu_or_external_wait';
  const severity = lagP95Ms >= 3000 ? 'critical' : 'warn';
  const lead = culprits[0]
    ? ` Top culprit: ${culprits[0].api} at ${culprits[0].caller} (${culprits[0].totalBlockedMs}ms across ${culprits[0].count} call(s)).`
    : ' No slow sync fs calls recorded in window (likely CPU/GC/external wait).';

  return {
    source: 'never-down-kernel',
    type: 'event_loop_lag',
    severity,
    summary: `Event-loop lagP95=${lagP95Ms}ms (current=${lagMs}ms, threshold=${thresholdMs}ms, window=${Math.round(windowMs / 60000)}m).${lead}`,
    evidence: {
      protocol: PROTOCOL,
      lagMs,
      lagP95Ms,
      thresholdMs,
      windowMs,
      rootCauseClass,
      topCulprits: culprits,
      autoMutated: false,
      at: new Date(nowMs).toISOString(),
    },
  };
}

async function emitBridgeLagEvent(opts) {
  const o = opts || {};
  const nowMs = Number(o.nowMs || Date.now());
  const cooldownMs = Math.max(0, Number(o.cooldownMs != null ? o.cooldownMs : DEFAULT_COOLDOWN_MS));
  if (o.force !== true && _lastEmittedAt > 0 && (nowMs - _lastEmittedAt) < cooldownMs) {
    return { ok: true, skipped: 'cooldown', nextEligibleMs: _lastEmittedAt + cooldownMs };
  }
  const inboxFile = o.inboxFile || defaultBridgeInboxFile(o.env);
  const evt = formatBridgeEvent({
    lagMs: o.lagMs,
    lagP95Ms: o.lagP95Ms,
    thresholdMs: o.thresholdMs,
    windowMs: o.windowMs,
    nowMs,
  });
  try {
    await fs.promises.mkdir(path.dirname(inboxFile), { recursive: true });
    await fs.promises.appendFile(inboxFile, JSON.stringify(evt) + '\n', 'utf8');
    _lastEmittedAt = nowMs;
    _lastEmittedP95Ms = evt.evidence.lagP95Ms;
    _emittedCount += 1;
    return { ok: true, emitted: true, inboxFile, event: evt };
  } catch (e) {
    return { ok: false, emitted: false, error: String(e && e.message || e).slice(0, 160) };
  }
}

function getStatus(opts) {
  const o = opts || {};
  return {
    protocol: PROTOCOL,
    armed: _armed,
    slowMs: _slowMs,
    bufferedEvents: _events.length,
    totalSlowCalls: _totalSlowCalls,
    totalBlockedMs: _totalBlockedMs,
    emittedCount: _emittedCount,
    lastEmittedAt: _lastEmittedAt ? new Date(_lastEmittedAt).toISOString() : null,
    lastEmittedP95Ms: _lastEmittedP95Ms,
    topCulprits: topCulprits({ windowMs: o.windowMs || DEFAULT_WINDOW_MS, limit: o.limit || 5, nowMs: o.nowMs }),
  };
}

module.exports = {
  PROTOCOL,
  MONITORED_APIS,
  DEFAULT_SLOW_MS,
  DEFAULT_WINDOW_MS,
  DEFAULT_COOLDOWN_MS,
  arm,
  disarm,
  reset,
  sanitizeTarget,
  remediationHint,
  topCulprits,
  formatBridgeEvent,
  emitBridgeLagEvent,
  defaultBridgeInboxFile,
  getStatus,
};
