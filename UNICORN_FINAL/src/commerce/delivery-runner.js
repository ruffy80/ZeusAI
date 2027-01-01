'use strict';

/**
 * delivery-runner.js — PLATFORM-INTAKE/1.0 (WP-148, step 0)
 *
 * The ONE delivery pipeline entrypoint, extracted from src/index.js
 * by call-through: index.js keeps its original runDeliveryForReceipt
 * implementation untouched and registers it here at boot (next to the
 * sovereign-commerce delivery-hook wiring). Platform adapters
 * (Gumroad, Whop, future intakes) call THIS module, so a platform
 * order runs the exact same pipeline as a sovereign checkout order —
 * delivery-registry + fulfillment-engine + ASPE activation + proof
 * ledgers + pay-fulfill notify — never a parallel reimplementation.
 *
 * Fail-closed: when no runner is registered (module used outside the
 * booted server, or boot wiring failed), runDeliveryForReceipt
 * returns null and records the reason; callers must treat null as
 * NOT delivered and dead-letter to the team queue. It never fakes a
 * delivery package.
 */

let _impl = null;
let _lastError = null;

function registerDeliveryRunner(fn) {
  if (typeof fn !== 'function') return false;
  _impl = fn;
  _lastError = null;
  return true;
}

function hasRunner() { return typeof _impl === 'function'; }

function lastError() { return _lastError; }

/**
 * Same signature/semantics as index.js runDeliveryForReceipt:
 * returns the delivery record, or null when delivery did not run.
 */
function runDeliveryForReceipt(receipt, opts) {
  if (!receipt || !receipt.id) { _lastError = 'receipt_required'; return null; }
  if (!hasRunner()) { _lastError = 'delivery_runner_not_registered'; return null; }
  try {
    return _impl(receipt, opts || {});
  } catch (e) {
    _lastError = e && e.message ? e.message : String(e);
    return null;
  }
}

function _resetForTests() { _impl = null; _lastError = null; }

module.exports = { registerDeliveryRunner, hasRunner, runDeliveryForReceipt, lastError, _resetForTests };
