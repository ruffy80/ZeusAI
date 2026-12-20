'use strict';

/**
 * Master autonomy kill switch — single source of truth.
 *
 * autonomyKillSwitch() === true means: no autonomous outbound, no
 * auto-posting, no autonomy continuum ticks. Every autonomy organ
 * (TAAC, AACOS, VUK, social viralizer, outbound publisher) must
 * respect it dynamically (read on each call, never cached at load),
 * so an operator can stop everything by flipping env + restart,
 * and tests can toggle it without re-requiring modules.
 *
 * Engaged when either:
 *   AUTONOMY_KILL_SWITCH=1 (also true/yes/on), or
 *   UNICORN_AUTONOMY=off (also 0/false/disabled/no)
 */

function _norm(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

function autonomyKillSwitch(env) {
  const e = env || process.env;
  const ks = _norm(e.AUTONOMY_KILL_SWITCH);
  if (ks === '1' || ks === 'true' || ks === 'yes' || ks === 'on') return true;
  const ua = _norm(e.UNICORN_AUTONOMY);
  if (ua === 'off' || ua === '0' || ua === 'false' || ua === 'disabled' || ua === 'no') return true;
  return false;
}

/**
 * Social auto-posting is default OFF. A token alone must never arm
 * scheduled posting; the operator opts in explicitly with
 * ZEUS_SOCIAL_AUTO_POST=1. Manual admin force (authenticated route)
 * is the only exception, handled by the caller.
 */
function socialAutoPostEnabled(env) {
  const e = env || process.env;
  if (autonomyKillSwitch(e)) return false;
  return _norm(e.ZEUS_SOCIAL_AUTO_POST) === '1';
}

module.exports = { autonomyKillSwitch, socialAutoPostEnabled };
