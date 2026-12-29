// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.008Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Interplanetary Commerce Mesh — Delay-Tolerant Networking (DTN) node registry & store-and-forward scheduler.
// Computes real round-trip latency, bundle chunking, and retry backoff for high-latency or intermittent links
// (useful on satellite/maritime/rural Earth links as well as deep-space simulations).
const nodes = new Map([
  ['Earth', { planet: 'Earth', oneWayLatencyMs: 0, bandwidthBps: 100_000_000, lossRate: 0.001, registeredAt: 'genesis' }],
  ['Luna', { planet: 'Luna', oneWayLatencyMs: 1280, bandwidthBps: 10_000_000, lossRate: 0.01, registeredAt: 'genesis' }],
  ['Mars', { planet: 'Mars', oneWayLatencyMs: 750_000, bandwidthBps: 2_000_000, lossRate: 0.05, registeredAt: 'genesis' }],
]);

function registerPlanet(planet, opts = {}) {
  const name = String(planet || '').trim();
  if (!name) throw new Error('Node/planet name is required');
  const entry = {
    planet: name,
    oneWayLatencyMs: Number.isFinite(opts.oneWayLatencyMs) && opts.oneWayLatencyMs >= 0 ? opts.oneWayLatencyMs : 1000,
    bandwidthBps: Number.isFinite(opts.bandwidthBps) && opts.bandwidthBps > 0 ? opts.bandwidthBps : 1_000_000,
    lossRate: Number.isFinite(opts.lossRate) && opts.lossRate >= 0 && opts.lossRate < 1 ? opts.lossRate : 0.02,
    registeredAt: new Date().toISOString(),
    status: 'registered',
  };
  nodes.set(name, entry);
  return { ...entry };
}

function estimateRoundTrip(from, to) {
  const a = nodes.get(String(from));
  const b = nodes.get(String(to));
  if (!a || !b) throw new Error('Unknown DTN node');
  const oneWayMs = from === to ? 0 : Math.abs(a.oneWayLatencyMs - b.oneWayLatencyMs) || Math.max(a.oneWayLatencyMs, b.oneWayLatencyMs);
  return {
    from: a.planet,
    to: b.planet,
    oneWayMs,
    rttMs: oneWayMs * 2,
    recommendedTimeoutMs: Math.max(5000, oneWayMs * 2 + Math.ceil(oneWayMs * 0.25)),
    effectiveBandwidthBps: Math.min(a.bandwidthBps, b.bandwidthBps),
    combinedLossRate: Number((1 - (1 - a.lossRate) * (1 - b.lossRate)).toFixed(4)),
  };
}

function planStoreAndForward({ from = 'Earth', to = 'Luna', payloadBytes = 1024, chunkBytes = 65536, maxRetries = 3 } = {}) {
  const link = estimateRoundTrip(from, to);
  const bytes = Math.max(0, Number(payloadBytes) || 0);
  const chunkSize = Math.max(256, Number(chunkBytes) || 65536);
  const chunks = bytes === 0 ? 0 : Math.ceil(bytes / chunkSize);
  const serializationMs = Math.ceil((bytes * 8 * 1000) / link.effectiveBandwidthBps);
  const retryScheduleMs = [];
  for (let i = 0; i < Math.max(0, Number(maxRetries) || 0); i += 1) {
    retryScheduleMs.push(link.recommendedTimeoutMs * (2 ** i));
  }
  return {
    ...link,
    payloadBytes: bytes,
    chunkBytes: chunkSize,
    chunks,
    serializationMs,
    estimatedFirstDeliveryMs: link.oneWayMs + serializationMs,
    retryScheduleMs,
    protocol: 'DTN-store-and-forward-planner',
  };
}

function listPlanets() {
  return Array.from(nodes.keys());
}

module.exports = {
  id: 'interplanetaryCommerceMesh',
  title: 'Interplanetary Commerce Mesh',
  description: 'Planificator real DTN (store-and-forward) pentru legături cu latență mare sau intermitente (satelit/maritim/simulare spațială).',
  getStatus: () => ({
    ok: true,
    status: 'operational',
    interplanetary: false,
    adaptiveLatency: true,
    aiCollaboration: false,
    nodeCount: nodes.size,
    honesty: { liveSpaceNetwork: false, dtnLatencyPlanner: true },
  }),
  registerPlanet,
  registerNode: registerPlanet,
  estimateRoundTrip,
  planStoreAndForward,
  listPlanets,
};