// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T20:56:24.794Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T12:15:50.127Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T12:11:52.884Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T11:25:28.358Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T10:52:40.341Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T10:50:35.965Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T09:27:40.685Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T09:27:11.548Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T08:29:24.004Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

/**
 * PROFIT CONTROL LOOP (Master Autonomous Control Loop)
 *
 * Integrates all three systems into a single objective: maximize long-term profit.
 *
 * Every LOOP_INTERVAL_MS (default 5 min):
 *   1. HEAL  — always runs first, cannot be blocked (delegates to ControlPlaneAgent)
 *   2. EVALUATE — compute reward signal from ProfitAttributionService
 *   3. INNOVATE — if circuit breaker is CLOSED and reward > 0, promote best variant
 *   4. SCALE — persisted recommendation for HPA / Karpenter resource adjustment
 *
 * Reward function: (actual_profit - baseline_profit) - cost_of_experimentation
 *
 * Safety invariants:
 *   - Healing runs regardless of circuit breaker state
 *   - Innovation is gated by circuit breaker
 *   - All decisions are logged with full reasoning
 */

'use strict';

const circuitBreaker    = require('./circuit-breaker');
const controlPlane      = require('./control-plane-agent');
const profitService     = require('./profit-attribution');
const shadowTester      = require('./shadow-tester');
const autonomousInnov   = require('./autonomousInnovation');

let autonomySpine = null;
try { autonomySpine = require('./autonomy-spine'); } catch (_) { autonomySpine = null; }

const LOOP_INTERVAL_MS  = parseInt(process.env.PROFIT_LOOP_INTERVAL_MS || '300000', 10); // 5 min
const REWARD_WINDOW_MS  = parseInt(process.env.REWARD_WINDOW_MS || '86400000', 10);      // 1 day
const MIN_REWARD        = parseFloat(process.env.MIN_REWARD || '0');

class ProfitControlLoop {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 60000;
    this.rewardHistory  = [];
    this.cycleCount     = 0;
    this.lastCycleAt    = null;
    this.startedAt      = Date.now();
    this._interval      = null;
    this.lastSpineGate  = { canExperiment: true, reason: 'spine_unavailable' };
  }

  /** Honor AutonomySpine governance before mutation / promotion. */
  _spineAllowsExperiment() {
    if (!autonomySpine || typeof autonomySpine.canExperiment !== 'function') {
      this.lastSpineGate = { canExperiment: true, reason: 'spine_unavailable' };
      return true;
    }
    try {
      // Ensure a fresh decision exists when the spine is armed.
      if (typeof autonomySpine.tick === 'function' && !autonomySpine.lastDecision) {
        try { autonomySpine.tick(); } catch (_) { /* sense fail-soft */ }
      }
      const allowed = autonomySpine.canExperiment() === true;
      const st = typeof autonomySpine.getStatus === 'function' ? autonomySpine.getStatus() : null;
      this.lastSpineGate = {
        canExperiment: allowed,
        reason: allowed ? 'spine_allow' : 'spine_gate',
        mode: st && st.mode,
      };
      return allowed;
    } catch (e) {
      this.lastSpineGate = { canExperiment: false, reason: e && e.message ? e.message : 'spine_error' };
      return false;
    }
  }

  start() {
    if (this._interval) return;
    this._interval = setInterval(() => this._tick().catch(e => console.error('[PCL] cycle error:', e)), LOOP_INTERVAL_MS);
    console.log(`[PCL] 🎯 Profit Control Loop started (cycle every ${LOOP_INTERVAL_MS / 60000} min)`);
  }

  stop() {
    if (this._interval) clearInterval(this._interval);
    this._interval = null;
  }

  async _tick() {
    this.cycleCount++;
    this.lastCycleAt = new Date().toISOString();
    console.log(`[PCL] Cycle #${this.cycleCount} starting`);

    // ── Step 1: HEALING (always runs, unblockable) ────────────────
    // Control Plane Agent already runs its own timer; we log the current state
    const sloStatus = controlPlane.getStatus();
    const healthScore = sloStatus.healthScore;

    // ── Step 2: REWARD SIGNAL ─────────────────────────────────────
    const metrics = profitService.getMetrics();
    const reward  = metrics.averageProfitPerEvent - metrics.baseline;
    this.rewardHistory.push({ ts: Date.now(), reward, healthScore, cycle: this.cycleCount });
    if (this.rewardHistory.length > 1000) this.rewardHistory.shift();

    console.log(`[PCL] healthScore=${healthScore}, avgProfit=${metrics.averageProfitPerEvent}, reward=${reward.toFixed(4)}`);

    // ── Step 3: INNOVATION (circuit breaker + AutonomySpine gate) ─
    const spineOk = this._spineAllowsExperiment();
    if (!spineOk) {
      console.warn(`[PCL] Innovation PAUSED — autonomy-spine gate (mode=${this.lastSpineGate.mode || '?'})`);
    } else if (!circuitBreaker.isOpen()) {
      await this._innovationStep(reward);
    } else {
      const cb = circuitBreaker.getStatus();
      console.warn(`[PCL] Innovation PAUSED — circuit breaker OPEN (${cb.pauseRemainingMin} min remaining)`);
    }

    // ── Step 4: PROMOTE shadow variants (same spine gate) ─────────
    if (spineOk) this._promoteShadowVariants();

    // ── Step 5: RESOURCE OPTIMIZATION HOOK ───────────────────────
    await this._optimizeResources(reward, healthScore);
  }

  async _innovationStep(reward) {
    if (reward > MIN_REWARD) {
      // Generate a new innovation and log success
      try {
        const innov = autonomousInnov.generateNewInnovation();
        circuitBreaker.recordSuccess({ innovId: innov && innov.id, reward });
        console.log(`[PCL] ✨ Innovation generated: ${innov && innov.id}`);
      } catch (e) {
        console.error('[PCL] Innovation generation error:', e.message);
        circuitBreaker.recordFailure({ error: e.message, reward });
      }
    } else if (reward < 0) {
      // Negative reward → count as innovation failure
      circuitBreaker.recordFailure({ reason: 'negative_reward', reward });
      console.log(`[PCL] ⚠️  Negative reward (${reward.toFixed(4)}) — innovation failure recorded`);
    } else {
      // Idle / zero reward — do not trip circuit breaker when no experiment lost money
      console.log(`[PCL] ℹ️  Idle cycle (reward=${reward.toFixed(4)}) — holding steady`);
    }
  }

  _promoteShadowVariants() {
    // shadowTester is the real ShadowTester module again (IAK statusFn=
    // getMetrics). Still guard non-iterables so a future shim/regression
    // cannot abort the PCL tick with "variants is not iterable".
    const raw = (typeof shadowTester.getAllVariants === 'function')
      ? shadowTester.getAllVariants()
      : [];
    const variants = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.variants) ? raw.variants : []);
    for (const v of variants) {
      if (v && v.status === 'SHADOW' && v.readyForAB) {
        try {
          shadowTester.promoteToAB(v.id);
          console.log(`[PCL] 📈 Shadow variant ${v.id} promoted to A/B (uplift=${(v.avgUplift * 100).toFixed(2)}%)`);
        } catch (e) {
          console.error(`[PCL] Failed to promote shadow variant ${v.id}:`, e.message);
        }
      }
    }
  }

  async _optimizeResources(reward, healthScore) {
    // REAL implementation: emit a structured scale recommendation that
    // downstream HPA / Karpenter controllers (k8s/hpa-backend.yaml,
    // k8s/karpenter-nodepool.yaml) consume. Recommendations are persisted
    // to a JSONL ledger so the decision trail is auditable.
    let action = 'hold';
    let reason = 'reward_positive_or_low_health';
    if (reward > 0 && healthScore >= 95) {
      action = 'hold';
      reason = 'protect_running_experiment';
    } else if (reward <= 0 && healthScore >= 90) {
      action = 'scale_down';
      reason = 'reward_non_positive_health_ok';
    } else if (reward <= 0 && healthScore < 90) {
      action = 'hold';
      reason = 'health_degraded_no_capacity_change';
    } else if (reward > 0 && healthScore < 95) {
      action = 'scale_up';
      reason = 'reward_positive_capacity_pressure';
    }
    const rec = {
      at: new Date().toISOString(),
      action,
      reason,
      reward: Number(reward.toFixed(4)),
      healthScore: Number(healthScore.toFixed(2)),
    };
    try {
      const path = require('path');
      const fs   = require('fs');
      const dir  = path.join(__dirname, '..', '..', 'data', 'scaling');
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(path.join(dir, 'recommendations.jsonl'),
        JSON.stringify(rec) + '\n', 'utf8');
    } catch (e) {
      console.warn('[PCL] failed to persist scale recommendation:', e && e.message);
    }
    if (typeof this.onScaleRecommendation === 'function') {
      try { this.onScaleRecommendation(rec); } catch (e) { console.warn('[PCL] onScaleRecommendation callback failed:', e.message); }
    }
    console.log(`[PCL] 📐 scale recommendation: ${action} (${reason}) reward=${rec.reward} health=${rec.healthScore}`);
    return rec;
  }

  getStatus() {
    const latest = this.rewardHistory.slice(-10);
    const avgReward = latest.length
      ? latest.reduce((s, r) => s + r.reward, 0) / latest.length
      : 0;
    return {
      running: this._interval !== null,
      cycleCount: this.cycleCount,
      lastCycleAt: this.lastCycleAt,
      uptimeMs: Date.now() - this.startedAt,
      avgRecentReward: parseFloat(avgReward.toFixed(4)),
      circuitBreaker: circuitBreaker.getStatus(),
      profitMetrics: profitService.getMetrics(),
      shadowMetrics: shadowTester.getMetrics(),
      spineGate: this.lastSpineGate,
    };
  }

  getRewardHistory(limit = 50) {
    return this.rewardHistory.slice(-limit);
  }
}

const loop = new ProfitControlLoop();
// Do NOT auto-start on require under stable/safe — PCL ticks compete with
// /api/health on the single-node VPS and freeze the event loop. Arm explicitly
// with PROFIT_LOOP_AUTOSTART=1 (or growth/full profile).
(function _maybeAutostart() {
  const profile = String(process.env.UNICORN_RUNTIME_PROFILE || '').toLowerCase();
  const stable = profile === 'stable' || profile === 'safe'
    || String(process.env.DISABLE_SELF_MUTATION || '') === '1';
  const forcedOff = process.env.PCL_DISABLED === '1' || process.env.PROFIT_LOOP_AUTOSTART === '0';
  const forcedOn = process.env.PROFIT_LOOP_AUTOSTART === '1';
  if (forcedOff) {
    console.log('[PCL] idle (PCL_DISABLED/PROFIT_LOOP_AUTOSTART=0)');
    return;
  }
  if (stable && !forcedOn) {
    console.log('[PCL] idle under stable/safe (set PROFIT_LOOP_AUTOSTART=1 to arm)');
    return;
  }
  if (process.env.NODE_ENV === 'test' && !forcedOn) return;
  try { loop.start(); } catch (e) {
    console.warn('[PCL] autostart failed:', e && e.message);
  }
})();
module.exports = loop;
module.exports.ProfitControlLoop = ProfitControlLoop;
