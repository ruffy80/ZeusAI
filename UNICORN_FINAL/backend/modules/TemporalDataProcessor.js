// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// TemporalDataProcessor — bounded time-series windowing, percentiles & anomaly detection
'use strict';

const DEFAULT_MAX_SERIES = 100;
const DEFAULT_MAX_POINTS_PER_SERIES = 1000;
const DEFAULT_STEP_MS = 60000;

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return round4(sorted[0]);
  const rank = (p / 100) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  const weight = rank - low;
  return round4(sorted[low] + (sorted[high] - sorted[low]) * weight);
}

function normalizePoints(raw) {
  if (!Array.isArray(raw)) return [];
  const points = [];
  let syntheticBase = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item === 'number' && Number.isFinite(item)) {
      points.push({ ts: syntheticBase + i * DEFAULT_STEP_MS, value: item, originalIndex: i });
      continue;
    }
    if (item && typeof item === 'object') {
      const value = Number(item.value !== undefined ? item.value : item.v);
      if (!Number.isFinite(value)) continue;
      const rawTs = item.ts !== undefined ? item.ts : (item.timestamp !== undefined ? item.timestamp : item.t);
      const parsedTs = typeof rawTs === 'string' ? Date.parse(rawTs) : Number(rawTs);
      const ts = Number.isFinite(parsedTs) ? parsedTs : (syntheticBase + i * DEFAULT_STEP_MS);
      points.push({ ts, value, originalIndex: i });
    }
  }

  return points;
}

function countOutOfOrder(points) {
  let outOfOrder = 0;
  for (let i = 1; i < points.length; i += 1) {
    if (points[i].ts < points[i - 1].ts) outOfOrder += 1;
  }
  return outOfOrder;
}

function computeLinearSlopePerSec(sortedByTs) {
  if (sortedByTs.length < 2) return 0;
  const t0 = sortedByTs[0].ts;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  const n = sortedByTs.length;

  for (const pt of sortedByTs) {
    const x = (pt.ts - t0) / 1000;
    const y = pt.value;
    sumX += x;
    sumY += y;
    sumXX += x * x;
    sumXY += x * y;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return round4((n * sumXY - sumX * sumY) / denom);
}

class TemporalDataProcessor {
  constructor({ maxSeries = DEFAULT_MAX_SERIES, maxPointsPerSeries = DEFAULT_MAX_POINTS_PER_SERIES } = {}) {
    this.cache = new Map();
    this.cacheTTL = 60000;
    this.name = 'TemporalDataProcessor';
    this.builtAt = new Date().toISOString();
    this.futureReady = true;
    this.maxSeries = Math.max(10, Number(maxSeries) || DEFAULT_MAX_SERIES);
    this.maxPointsPerSeries = Math.max(20, Number(maxPointsPerSeries) || DEFAULT_MAX_POINTS_PER_SERIES);
    this.series = new Map();
    this.totalRecorded = 0;
  }

  record(seriesName, value, ts = Date.now()) {
    const key = String(seriesName || '').trim() || 'default';
    const num = Number(value);
    const parsedTs = typeof ts === 'string' ? Date.parse(ts) : Number(ts);
    if (!Number.isFinite(num) || !Number.isFinite(parsedTs)) {
      return { ok: false, reason: 'invalid_point' };
    }

    let buf = this.series.get(key);
    if (!buf) {
      if (this.series.size >= this.maxSeries) {
        const oldestKey = this.series.keys().next().value;
        this.series.delete(oldestKey);
      }
      buf = [];
      this.series.set(key, buf);
    }

    const point = { ts: parsedTs, value: num };
    buf.push(point);
    if (buf.length > this.maxPointsPerSeries) buf.shift();
    this.totalRecorded += 1;

    return { ok: true, series: key, point, bufferedPoints: buf.length };
  }

  ingest(seriesName, point) {
    if (point && typeof point === 'object') {
      const value = point.value !== undefined ? point.value : point.v;
      const ts = point.ts !== undefined ? point.ts : (point.timestamp !== undefined ? point.timestamp : point.t);
      return this.record(seriesName, value, ts !== undefined ? ts : Date.now());
    }
    return this.record(seriesName, point, Date.now());
  }

  getSeries(seriesName, limit = this.maxPointsPerSeries) {
    const buf = this.series.get(String(seriesName || '').trim() || 'default') || [];
    const n = Math.max(1, Math.min(this.maxPointsPerSeries, Number(limit) || this.maxPointsPerSeries));
    return buf.slice(-n).map((p) => ({ ts: p.ts, value: p.value }));
  }

  aggregateWindow(rawPoints, { windowMs = null, now = null } = {}) {
    const normalized = normalizePoints(rawPoints);
    if (normalized.length === 0) {
      return {
        ok: true,
        count: 0,
        windowMs: windowMs || null,
        startTs: null,
        endTs: null,
        min: null,
        max: null,
        sum: 0,
        avg: null,
        p50: null,
        p95: null,
        stddev: null,
        delta: null,
        slopePerSec: 0,
        outOfOrderCount: 0,
      };
    }

    const outOfOrderCount = countOutOfOrder(normalized);
    const maxTs = normalized.reduce((m, p) => (p.ts > m ? p.ts : m), normalized[0].ts);
    const winMs = Number(windowMs);
    const filtered = Number.isFinite(winMs) && winMs > 0
      ? (() => {
        const end = Number.isFinite(Number(now)) ? Number(now) : maxTs;
        const start = end - winMs;
        return normalized.filter((p) => p.ts >= start && p.ts <= end);
      })()
      : normalized;

    if (filtered.length === 0) {
      return {
        ok: true,
        count: 0,
        windowMs: winMs,
        startTs: null,
        endTs: null,
        min: null,
        max: null,
        sum: 0,
        avg: null,
        p50: null,
        p95: null,
        stddev: null,
        delta: null,
        slopePerSec: 0,
        outOfOrderCount,
      };
    }

    const byTs = [...filtered].sort((a, b) => a.ts - b.ts);
    const values = filtered.map((p) => p.value);
    const sortedValues = [...values].sort((a, b) => a - b);
    const sum = values.reduce((acc, v) => acc + v, 0);
    const avg = sum / values.length;
    const variance = values.reduce((acc, v) => acc + ((v - avg) ** 2), 0) / values.length;

    return {
      ok: true,
      count: filtered.length,
      windowMs: Number.isFinite(winMs) && winMs > 0 ? winMs : null,
      startTs: byTs[0].ts,
      endTs: byTs[byTs.length - 1].ts,
      min: round4(sortedValues[0]),
      max: round4(sortedValues[sortedValues.length - 1]),
      sum: round4(sum),
      avg: round4(avg),
      p50: percentile(sortedValues, 50),
      p95: percentile(sortedValues, 95),
      stddev: round4(Math.sqrt(variance)),
      delta: round4(byTs[byTs.length - 1].value - byTs[0].value),
      slopePerSec: computeLinearSlopePerSec(byTs),
      outOfOrderCount,
    };
  }

  detectAnomalies(rawPoints, { zThreshold = 2.5, maxGapMs = null } = {}) {
    const normalized = normalizePoints(rawPoints);
    const threshold = Number.isFinite(Number(zThreshold)) && Number(zThreshold) > 0
      ? Number(zThreshold)
      : 2.5;
    const anomalies = [];

    for (let i = 1; i < normalized.length; i += 1) {
      if (normalized[i].ts < normalized[i - 1].ts) {
        anomalies.push({
          type: 'out_of_order_timestamp',
          index: normalized[i].originalIndex,
          ts: normalized[i].ts,
          previousTs: normalized[i - 1].ts,
        });
      }
    }

    const byTs = [...normalized].sort((a, b) => a.ts - b.ts);
    let effectiveMaxGapMs = Number.isFinite(Number(maxGapMs)) && Number(maxGapMs) > 0
      ? Number(maxGapMs)
      : null;

    if (effectiveMaxGapMs === null && byTs.length >= 5) {
      const intervals = [];
      for (let i = 1; i < byTs.length; i += 1) {
        const diff = byTs[i].ts - byTs[i - 1].ts;
        if (diff > 0) intervals.push(diff);
      }
      if (intervals.length >= 3) {
        intervals.sort((a, b) => a - b);
        const median = percentile(intervals, 50);
        if (median && median > 0) effectiveMaxGapMs = round4(median * 3);
      }
    }

    if (effectiveMaxGapMs !== null) {
      for (let i = 1; i < byTs.length; i += 1) {
        const gapMs = byTs[i].ts - byTs[i - 1].ts;
        if (gapMs > effectiveMaxGapMs) {
          anomalies.push({
            type: 'missing_interval_gap',
            fromTs: byTs[i - 1].ts,
            toTs: byTs[i].ts,
            gapMs,
            maxGapMs: effectiveMaxGapMs,
          });
        }
      }
    }

    const values = normalized.map((p) => p.value);
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const variance = values.length
      ? values.reduce((acc, v) => acc + ((v - mean) ** 2), 0) / values.length
      : 0;
    const stddev = Math.sqrt(variance);

    if (normalized.length >= 4 && stddev > 0) {
      for (const pt of normalized) {
        const z = (pt.value - mean) / stddev;
        if (Math.abs(z) >= threshold) {
          anomalies.push({
            type: z > 0 ? 'zscore_spike' : 'zscore_drop',
            index: pt.originalIndex,
            ts: pt.ts,
            value: pt.value,
            zScore: round4(z),
          });
        }
      }
    }

    return {
      ok: true,
      count: normalized.length,
      zThreshold: threshold,
      maxGapMs: effectiveMaxGapMs,
      mean: round4(mean),
      stddev: round4(stddev),
      anomalies,
      anomalyCount: anomalies.length,
      healthy: anomalies.length === 0,
    };
  }

  async process(input) {
    if (input && typeof input === 'object') {
      if (input.series && input.value !== undefined) {
        this.record(input.series, input.value, input.ts !== undefined ? input.ts : Date.now());
      }
      const points = Array.isArray(input.points)
        ? input.points
        : (input.series ? this.getSeries(input.series) : null);

      if (points) {
        const aggregation = this.aggregateWindow(points, {
          windowMs: input.windowMs,
          now: input.now,
        });
        const anomalies = this.detectAnomalies(points, {
          zThreshold: input.zThreshold,
          maxGapMs: input.maxGapMs,
        });
        return {
          status: 'operational',
          component: this.name,
          futureReady: true,
          input,
          aggregation,
          anomalies,
        };
      }
    }

    return {
      status: 'operational',
      component: this.name,
      futureReady: true,
      input,
      bufferedSeries: this.series.size,
      totalRecorded: this.totalRecorded,
    };
  }

  reset() {
    this.series.clear();
    this.cache.clear();
    this.totalRecorded = 0;
  }

  getStatus() {
    return {
      ok: true,
      name: this.name,
      builtAt: this.builtAt,
      futureReady: this.futureReady,
      bufferedSeries: this.series.size,
      totalRecorded: this.totalRecorded,
      maxSeries: this.maxSeries,
      maxPointsPerSeries: this.maxPointsPerSeries,
      capabilities: [
        'ring-buffer-ingest',
        'window-aggregation',
        'percentile-stats',
        'linear-slope',
        'zscore-anomaly-detection',
        'gap-and-order-detection',
      ],
    };
  }
}

module.exports = new TemporalDataProcessor();
