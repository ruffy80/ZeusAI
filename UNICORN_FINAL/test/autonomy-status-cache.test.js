// autonomy-status-cache.test.js — source-contract guard for the short-TTL
// cache around _collectAutonomyStatus() in backend/index.js (follow-up to
// the Phase 3 latency audit, issue #1189: the uncached aggregation measured
// p50 ~1s because it runs ~10 module getStatus() calls synchronously per
// request). The function lives in the monolith and is not exported, so this
// test pins the cache contract at the source level:
//   - a TTL constant exists and stays short (1s..30s),
//   - the collector consults the cache BEFORE running any getStatus(),
//   - the collector stores the freshly collected status into the cache,
//   - cached payloads are handed out as shallow copies, so route handlers
//     that annotate the payload (e.g. the /api/brain/autonomy alias) cannot
//     mutate the cached object.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok -', name); }

const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');

const fnStart = src.indexOf('function _collectAutonomyStatus()');
assert.notStrictEqual(fnStart, -1, '_collectAutonomyStatus must exist in backend/index.js');
const fnSlice = src.slice(fnStart, fnStart + 4000);

check('TTL constant defined and short (1s..30s)', () => {
  const m = src.match(/const AUTONOMY_STATUS_CACHE_TTL_MS = ([\d_]+);/);
  assert.ok(m, 'AUTONOMY_STATUS_CACHE_TTL_MS constant must be defined');
  const ttl = Number(m[1].replace(/_/g, ''));
  assert.ok(ttl >= 1000 && ttl <= 30000, `TTL must stay short, got ${ttl}ms`);
});

check('cache is consulted before any getStatus() collection runs', () => {
  const cacheCheckAt = fnSlice.indexOf('_autonomyStatusCache');
  const firstCollectAt = fnSlice.indexOf("collect('autoInnovationLoop'");
  assert.ok(cacheCheckAt !== -1, 'collector must reference the cache');
  assert.ok(firstCollectAt !== -1, 'collector body must still collect module statuses');
  assert.ok(cacheCheckAt < firstCollectAt, 'cache check must precede collection');
  assert.ok(fnSlice.includes('AUTONOMY_STATUS_CACHE_TTL_MS'), 'cache check must use the TTL constant');
});

check('freshly collected status is stored into the cache', () => {
  assert.ok(
    /_autonomyStatusCache = \{ at: Date\.now\(\), status \}/.test(fnSlice),
    'collector must store { at, status } after a fresh collection'
  );
});

check('cached payload is returned as a shallow copy (no shared mutable object)', () => {
  assert.ok(fnSlice.includes('return { ...cached.status };'), 'cache hit must return a shallow copy');
  assert.ok(fnSlice.includes('return { ...status };'), 'fresh collection must return a shallow copy');
});

console.log(`autonomy-status-cache: ${passed} checks passed`);
