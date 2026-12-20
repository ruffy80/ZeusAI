'use strict';

/**
 * autonomy-guard — leader / primary-instance guard for background crons.
 *
 * Problem: billing-engine, tenant-billing and orchestrator-v4 scheduled
 * cron/interval work at require()/init() time, bypassing the stable-profile
 * and primary-worker gating in backend/index.js. Under PM2 cluster (or a
 * second host sharing state) every instance would run billing/dunning/
 * scheduler jobs concurrently.
 *
 * Guard layers (all must pass to schedule):
 *   1. NODE_ENV=test            -> never schedule (tests call fns directly)
 *   2. non-primary PM2 worker   -> NODE_APP_INSTANCE set and !== '0'
 *   3. explicit kill switch     -> ZEUS_CRONS_DISABLED=1 (or per-job env)
 *   4. stable profile           -> only for jobs marked stableBlocked,
 *                                  unless their *_FORCE env is set
 * Plus a per-run file lock (withLeaderLock) so two primaries sharing a
 * filesystem cannot execute the same job at the same time. Lock files live
 * in ZEUS_STATE_DIR / ZEUS_LOCK_DIR or os.tmpdir(); stale locks expire.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const DEFAULT_LOCK_TTL_MS = 10 * 60 * 1000;

function _truthy(v) {
  return ['1', 'true', 'yes', 'on'].includes(String(v || '').trim().toLowerCase());
}

function isPrimaryInstance(env = process.env) {
  const id = env.NODE_APP_INSTANCE;
  return id == null || String(id) === '0';
}

function isStableRuntime(env = process.env) {
  const profile = String(
    env.UNICORN_RUNTIME_PROFILE || (env.NODE_ENV === 'production' ? 'stable' : 'full')
  ).toLowerCase();
  return profile !== 'growth' && profile !== 'full';
}

/**
 * shouldScheduleCron(name, opts) -> { ok, reason }
 * opts: { stableBlocked?: boolean, forceEnv?: string, disableEnv?: string, env? }
 */
function shouldScheduleCron(name, opts = {}) {
  const env = opts.env || process.env;
  if (env.NODE_ENV === 'test') return { ok: false, reason: 'test' };
  if (_truthy(env.ZEUS_CRONS_DISABLED)) return { ok: false, reason: 'ZEUS_CRONS_DISABLED' };
  if (opts.disableEnv && _truthy(env[opts.disableEnv])) {
    return { ok: false, reason: opts.disableEnv };
  }
  if (!isPrimaryInstance(env)) return { ok: false, reason: 'non_primary_instance' };
  if (opts.stableBlocked && isStableRuntime(env)) {
    if (!(opts.forceEnv && _truthy(env[opts.forceEnv]))) {
      return { ok: false, reason: 'stable_profile' };
    }
  }
  return { ok: true, reason: 'primary' };
}

function _lockDir(env = process.env) {
  return env.ZEUS_LOCK_DIR || env.ZEUS_STATE_DIR || path.join(os.tmpdir(), 'zeusai-locks');
}

function _lockPath(name, env) {
  const safe = String(name || 'job').replace(/[^a-zA-Z0-9_.-]/g, '_');
  return path.join(_lockDir(env), `${safe}.lock`);
}

// Snapshot for jobs using the default TTL. Never open, claim or remove a lock.
function defaultLockState(name, env = process.env) {
  try {
    const stat = fs.lstatSync(_lockPath(name, env));
    if (!stat.isFile()) return 'unknown';
    return Date.now() - stat.mtimeMs > DEFAULT_LOCK_TTL_MS ? 'stale' : 'active';
  } catch (err) {
    return err.code === 'ENOENT' ? 'idle' : 'unknown';
  }
}

/**
 * tryAcquireLock(name, { ttlMs, env }) -> release() | null
 * Atomic create-exclusive lock file; an expired lock may be stolen once.
 */
function tryAcquireLock(name, opts = {}) {
  const env = opts.env || process.env;
  const ttlMs = Number(opts.ttlMs) > 0 ? Number(opts.ttlMs) : DEFAULT_LOCK_TTL_MS;
  const file = _lockPath(name, env);
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); } catch (_) { return null; }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx');
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now(), ttlMs }));
      fs.closeSync(fd);
      let released = false;
      return function release() {
        if (released) return;
        released = true;
        try { fs.unlinkSync(file); } catch (_) {}
      };
    } catch (e) {
      if (!e || e.code !== 'EEXIST') return null;
      // Steal only if the existing lock is stale.
      try {
        const st = fs.statSync(file);
        let holderTtl = ttlMs;
        try { holderTtl = Number(JSON.parse(fs.readFileSync(file, 'utf8')).ttlMs) || ttlMs; } catch (_) {}
        if (Date.now() - st.mtimeMs <= holderTtl) return null;
        fs.unlinkSync(file);
      } catch (_) { return null; }
    }
  }
  return null;
}

/**
 * withLeaderLock(name, fn, opts) -> Promise<{ran, result?|reason}>
 * Runs fn only if this process wins the per-run lock; always releases.
 */
async function withLeaderLock(name, fn, opts = {}) {
  const release = tryAcquireLock(name, opts);
  if (!release) return { ran: false, reason: 'lock_held' };
  try {
    return { ran: true, result: await fn() };
  } finally {
    release();
  }
}

module.exports = {
  isPrimaryInstance,
  isStableRuntime,
  shouldScheduleCron,
  defaultLockState,
  tryAcquireLock,
  withLeaderLock,
};
