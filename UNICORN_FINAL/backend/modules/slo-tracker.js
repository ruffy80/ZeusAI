// MeshOrchestrator expects a status function (getMetrics)

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T20:56:24.797Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T12:15:50.130Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T12:11:52.886Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T11:25:28.361Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T10:52:40.343Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T10:50:35.967Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T09:27:40.687Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T09:27:11.550Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-11T08:29:24.007Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

/**
 * SLO TRACKER
 * Tracks per-route p99 latency, error rates, and error budgets.
 * No external dependencies — pure in-memory ring buffer.
 *
 * SLO defaults (overridable via env):
 *   - p99 latency < SLO_P99_MS (default 500ms)
 *   - error rate < SLO_ERROR_BUDGET (default 0.001 = 0.1%)
 *   - window: SLO_WINDOW_SEC seconds (default 300 = 5 min)
 */

'use strict';

const P99_THRESHOLD_MS = parseInt(process.env.SLO_P99_MS || '500', 10);
const ERROR_BUDGET = parseFloat(process.env.SLO_ERROR_BUDGET || '0.001');
const WINDOW_MS = parseInt(process.env.SLO_WINDOW_SEC || '300', 10) * 1000;
const MAX_SAMPLES_PER_ROUTE = 2000;
const MAX_DISTINCT_ROUTES = 250;

class SLOTracker {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 60000;
    // Map<route, { samples: Array<{ts,durationMs,isError}>, lastSeen: number }>
    this.routes = new Map();
    this.globalSamples = [];
  }

  /**
   * Record a single request observation (bounded route cardinality to prevent 404-scan memory leaks).
   * @param {string} route  - e.g. 'GET /api/health'
   * @param {number} durationMs
   * @param {boolean} isError
   */
  record(route, durationMs, isError) {
    const now = Date.now();
    let key = String(route || 'UNKNOWN').slice(0, 140);
    if (!this.routes.has(key)) {
      if (this.routes.size >= MAX_DISTINCT_ROUTES) {
        // Evict stale routes older than 2x window first; otherwise bucket under UNMATCHED_OTHER
        const cutoff = now - WINDOW_MS * 2;
        for (const [k, v] of this.routes.entries()) {
          if ((v.lastSeen || 0) < cutoff) this.routes.delete(k);
        }
        if (this.routes.size >= MAX_DISTINCT_ROUTES) {
          const method = key.split(' ')[0] || 'GET';
          key = `${method} /__unmatched_other`;
        }
      }
      if (!this.routes.has(key)) {
        this.routes.set(key, { samples: [], lastSeen: now });
      }
    }
    const bucket = this.routes.get(key);
    bucket.lastSeen = now;
    const entry = { ts: now, durationMs, isError: Boolean(isError) };
    bucket.samples.push(entry);
    if (bucket.samples.length > MAX_SAMPLES_PER_ROUTE) {
      bucket.samples.shift();
    }
    this.globalSamples.push({ ...entry, route: key });
    if (this.globalSamples.length > 10000) this.globalSamples.shift();
  }

  /**
   * Single-pass summary of a route's windowed samples.
   *
   * Evolution proposal (auto-evolve, [needs-review]): before this change,
   * getRouteStats() recomputed the windowed sample set four or more times
   * per call (getP99 sorted, isHealthy re-sorted and re-filtered,
   * getErrorBudgetRemaining re-filtered), and the Control Plane Agent calls
   * isHealthy() + getRouteStats() for every route on every heal tick, so
   * the monitoring path multiplied its own CPU cost on the same event loop
   * it is supposed to protect. _summarize() filters the window once, sorts
   * the durations once and counts errors in the same pass. All public
   * outputs (values, rounding, empty-route shape) are unchanged.
   */
  _summarize(route) {
    const samples = this._windowedSamples(route);
    if (!samples.length) {
      return { sampleCount: 0, p99: 0, errorRate: 0, budgetRemaining: ERROR_BUDGET, healthy: true };
    }
    const durations = new Array(samples.length);
    let errors = 0;
    for (let i = 0; i < samples.length; i++) {
      durations[i] = samples[i].durationMs;
      if (samples[i].isError) errors++;
    }
    durations.sort((a, b) => a - b);
    const idx = Math.floor(durations.length * 0.99);
    const p99 = durations[Math.min(idx, durations.length - 1)];
    const errorRate = errors / samples.length;
    const budgetRemaining = Math.max(0, ERROR_BUDGET - errorRate);
    return {
      sampleCount: samples.length,
      p99,
      errorRate,
      budgetRemaining,
      healthy: p99 < P99_THRESHOLD_MS && budgetRemaining > 0,
    };
  }

  /**
   * Returns p99 latency for a route within the current window.
   */
  getP99(route) {
    return this._summarize(route).p99;
  }

  /**
   * Returns fraction of error budget remaining (0 = exhausted, >0 = remaining).
   */
  getErrorBudgetRemaining(route) {
    return this._summarize(route).budgetRemaining;
  }

  /**
   * Returns true when the route is within SLO bounds.
   */
  isHealthy(route) {
    if (route === 'all') {
      return [...this.routes.keys()].every(r => this.isHealthy(r));
    }
    return this._summarize(route).healthy;
  }

  getAllRoutes() {
    return [...this.routes.keys()];
  }

  getRouteStats(route) {
    const s = this._summarize(route);
    if (!s.sampleCount) {
      return { route, p99: 0, errorRate: 0, budgetRemaining: ERROR_BUDGET, healthy: true, sampleCount: 0 };
    }
    return {
      route,
      p99: s.p99,
      errorRate: parseFloat(s.errorRate.toFixed(6)),
      budgetRemaining: parseFloat(s.budgetRemaining.toFixed(6)),
      healthy: s.healthy,
      sampleCount: s.sampleCount,
      thresholds: { p99Ms: P99_THRESHOLD_MS, errorBudget: ERROR_BUDGET, windowMs: WINDOW_MS },
    };
  }

  getAllStats() {
    return [...this.routes.keys()].map(r => this.getRouteStats(r));
  }

  _windowedSamples(route) {
    const bucket = this.routes.get(route);
    if (!bucket) return [];
    const cutoff = Date.now() - WINDOW_MS;
    return bucket.samples.filter(s => s.ts >= cutoff);
  }
}

// Singleton
const tracker = new SLOTracker();
module.exports = tracker;
module.exports.SLOTracker = SLOTracker;

// Attach getMetrics after tracker is defined
tracker.getMetrics = function() {
  return {
    allStats: this.getAllStats(),
    globalSamples: this.globalSamples.length,
    routes: Array.from(this.routes.keys()),
    p99ThresholdMs: P99_THRESHOLD_MS,
    errorBudget: ERROR_BUDGET,
    windowMs: WINDOW_MS
  };
};
