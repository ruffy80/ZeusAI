'use strict';

// SAL and the organism can reach the same synchronous writer on the same
// scheduler tick. Share only confirmed results, never a failure or a Promise.
const recent = new WeakMap();
function sharedCycle(service, method) {
  const fn = service[method];
  const last = recent.get(service);
  if (last && last.fn === fn && Date.now() >= last.at && Date.now() - last.at < 5000) {
    return { ...last.result, reused: true };
  }
  const result = fn.call(service);
  if (result?.ok === true && !result.skipped && !result.deferred) {
    recent.set(service, { fn, at: Date.now(), result });
  }
  return result;
}
module.exports = { sharedCycle };
