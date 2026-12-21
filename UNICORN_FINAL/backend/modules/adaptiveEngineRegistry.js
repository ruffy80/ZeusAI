'use strict';

/**
 * adaptiveEngineRegistry — canonical identity registry for the pool shims.
 *
 * AdaptiveModule01–82 and Engine1–62 are back-compat facade files: each one
 * is a 3-line `require('./adaptiveEnginePool').getWorker('<name>')`. The
 * single shared implementation lives in adaptiveEnginePool.js (workers) and
 * swissClockworkOrchestrator.js (per-worker domain specs/handlers).
 *
 * This module is the one place that defines how a worker's public name,
 * pool alias, kind, index and shim filename relate to each other, so the
 * pool, shim materialization and tests cannot drift apart. It is pure data
 * + parsing: requiring it creates no workers and has no side effects.
 *
 * Canonical counts are the shipped shim set. Configured counts
 * (UNICORN_ADAPTIVE_COUNT / UNICORN_ENGINE_COUNT) may differ at runtime —
 * descriptors() can describe those slots too, but only canonical names have
 * a shim file and a clockwork spec; an over-configured slot therefore stays
 * honestly unavailable instead of reporting fake success.
 */

const CANONICAL_ADAPTIVE_COUNT = 82;
const CANONICAL_ENGINE_COUNT = 62;
const CANONICAL_TOTAL = CANONICAL_ADAPTIVE_COUNT + CANONICAL_ENGINE_COUNT;

const KINDS = Object.freeze({
  adaptive: Object.freeze({
    kind: 'adaptive',
    namePrefix: 'AdaptiveModule',
    aliasPrefix: 'AdaptivePool#',
    canonicalCount: CANONICAL_ADAPTIVE_COUNT,
    // Adaptive names/aliases are zero-padded to two digits (01..82).
    pad: 2,
  }),
  engine: Object.freeze({
    kind: 'engine',
    namePrefix: 'Engine',
    aliasPrefix: 'EnginePool#',
    canonicalCount: CANONICAL_ENGINE_COUNT,
    pad: 0,
  }),
});

function _suffix(spec, index) {
  return spec.pad ? String(index).padStart(spec.pad, '0') : String(index);
}

/**
 * Descriptor for one slot. Index is 1-based. Works for any positive index
 * (configured pools may exceed the canonical set); `canonical` tells whether
 * the slot is part of the shipped 144-shim set.
 */
function descriptor(kind, index) {
  const spec = KINDS[kind];
  if (!spec) throw new TypeError('unknown worker kind: ' + kind);
  if (!Number.isInteger(index) || index < 1) {
    throw new TypeError('worker index must be a positive integer: ' + index);
  }
  const suffix = _suffix(spec, index);
  const name = spec.namePrefix + suffix;
  return Object.freeze({
    name,
    alias: spec.aliasPrefix + suffix,
    kind: spec.kind,
    index,
    file: name + '.js',
    canonical: index <= spec.canonicalCount,
  });
}

function descriptorsFor(kind, count) {
  const out = [];
  // A NaN count yields no slots, matching the pool's historical loop
  // semantics for an unparseable env value.
  for (let i = 1; i <= count; i++) out.push(descriptor(kind, i));
  return out;
}

/**
 * Descriptors for a configured pool. Defaults to the canonical shipped set.
 */
function descriptors(opts = {}) {
  const adaptiveCount = opts.adaptiveCount === undefined
    ? CANONICAL_ADAPTIVE_COUNT : opts.adaptiveCount;
  const engineCount = opts.engineCount === undefined
    ? CANONICAL_ENGINE_COUNT : opts.engineCount;
  return [
    ...descriptorsFor('adaptive', adaptiveCount),
    ...descriptorsFor('engine', engineCount),
  ];
}

const CANONICAL_DESCRIPTORS = Object.freeze(descriptors());
const _byId = new Map();
for (const d of CANONICAL_DESCRIPTORS) {
  _byId.set(d.name, d);
  _byId.set(d.alias, d);
}

/**
 * Resolve a public name or pool alias to its canonical descriptor.
 * Strict on purpose: 'AdaptiveModule1' (unpadded), 'AdaptivePool#1',
 * 'AdaptiveModule83', 'Engine0' and 'Engine63' are not shipped workers and
 * return null, exactly as pool.getWorker() does for them by default.
 */
function parseWorkerId(id) {
  if (typeof id !== 'string') return null;
  return _byId.get(id) || null;
}

function isCanonicalWorkerId(id) {
  return parseWorkerId(id) !== null;
}

function isShimFileName(fileName) {
  if (typeof fileName !== 'string' || !fileName.endsWith('.js')) return false;
  const d = parseWorkerId(fileName.slice(0, -3));
  return !!d && d.file === fileName;
}

function shimFileNames() {
  return CANONICAL_DESCRIPTORS.map((d) => d.file);
}

/**
 * Exact source of a materialized shim file. Kept byte-identical to what
 * adaptiveEnginePool.materializeShims has always written.
 */
function shimSource(name) {
  return [
    "'use strict';",
    `/** ${name} — pool shim (TEP/1.0). Swiss Clockwork precision calibrated. */`,
    `module.exports = require('./adaptiveEnginePool').getWorker('${name}');`,
    '',
  ].join('\n');
}

/**
 * Configured pool sizes from the environment, preserving the pool's
 * historical parsing exactly (including NaN for unparseable values, which
 * produces an empty pool rather than silently inventing workers).
 */
function countsFromEnv(env = process.env) {
  return {
    adaptiveCount: Math.max(1, parseInt(env.UNICORN_ADAPTIVE_COUNT || String(CANONICAL_ADAPTIVE_COUNT), 10)),
    engineCount: Math.max(1, parseInt(env.UNICORN_ENGINE_COUNT || String(CANONICAL_ENGINE_COUNT), 10)),
  };
}

module.exports = {
  CANONICAL_ADAPTIVE_COUNT,
  CANONICAL_ENGINE_COUNT,
  CANONICAL_TOTAL,
  CANONICAL_DESCRIPTORS,
  KINDS,
  descriptor,
  descriptors,
  descriptorsFor,
  parseWorkerId,
  isCanonicalWorkerId,
  isShimFileName,
  shimFileNames,
  shimSource,
  countsFromEnv,
};
