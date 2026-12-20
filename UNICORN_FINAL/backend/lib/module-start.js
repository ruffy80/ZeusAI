'use strict';

const { dependenciesReady } = require('./module-links');

// Preserve synchronous starts and the existing causalStart API. Each asynchronous
// stage owns one instance until it settles, including across alias registrations.
const pending = new WeakSet();
const timeoutMs = Math.max(100, Math.min(120000, Number(process.env.IAK_START_TIMEOUT_MS) || 30000));

function startOnce(kernel, name, entry, allowed, arg) {
  const instance = entry.instance;
  if (pending.has(instance) || entry.starting || entry.checking || entry.recovering) return 'pending';
  const epoch = kernel._healthEpoch;
  let expired = false;
  let timer;
  const current = () => !expired && epoch === kernel._healthEpoch && kernel.registry.get(name) === entry;
  const valid = () => current() && dependenciesReady(kernel, name) && allowed();
  const fail = () => {
    if (current()) {
      entry.startError = true;
      entry.healthy = entry.live = false;
      entry.errors++;
      kernel._startedByIak.delete(name);
    }
    return 'error';
  };
  const finish = () => {
    clearTimeout(timer);
    pending.delete(instance);
    entry.starting = false;
  };
  const next = (value, then) => value && typeof value.then === 'function'
    ? Promise.resolve(value).then(then) : then(value);
  const rejected = value => value === false || value?.ok === false || value?.success === false;
  const confirm = result => {
    if (!current()) return 'stale';
    if (result?.started === false || result?.disabled === true) return 'deferred';
    if (rejected(result)) return fail();
    if (result?.deferred || result?.skipped) return 'deferred';
    entry.startError = false;
    entry.startedByIak = true;
    entry.lastSeen = null; // pre-start health is no evidence for dependents
    entry.live = false;
    kernel._startedByIak.add(name);
    kernel._discovery.started++;
    return 'started';
  };
  const start = result => {
    if (rejected(result)) return fail();
    if (result?.skipped || result?.deferred) return 'deferred';
    if (!valid()) return 'deferred';
    if (result?.running === true || result?.started === true) return confirm(result);
    return typeof instance.start === 'function' ? next(instance.start(arg), confirm) : confirm(result);
  };
  const init = status => {
    if (!valid()) return 'deferred';
    if (status?.disabled || status?.enabled === false || status?.killSwitch === true) return 'deferred';
    if (status?.running === true || status?.active === true || status?.started === true || status?.timerActive === true) {
      entry.startError = false;
      return 'already_running';
    }
    return typeof instance.init === 'function' && !entry.startedByIak
      ? next(instance.init(), start) : start();
  };
  pending.add(instance);
  entry.starting = true;
  try {
    const status = entry.statusFn ? instance[entry.statusFn]() : null;
    const action = next(status, init);
    if (typeof action?.then === 'function') {
      // The hook can outlive the deadline. Keep the instance locked until it
      // settles and reject late transitions into the next startup stage.
      timer = setTimeout(() => {
        fail();
        expired = true;
      }, timeoutMs);
      timer.unref?.();
      action.catch(fail).finally(finish);
      return 'pending';
    }
    finish();
    return action;
  } catch (_) {
    finish();
    return fail();
  }
}

module.exports = { startOnce };
