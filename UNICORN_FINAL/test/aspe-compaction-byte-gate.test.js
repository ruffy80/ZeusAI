// =====================================================================
// Regression test — ASPE _maybeCompactStore() decoupled compaction gate.
//
// Bug (diagnosed on production 2026-12-27): the deployed gate was
//     if (st.size < 8 MiB || lines <= live * 4) return;
// i.e. compaction required BOTH >= 8 MiB AND a line ratio > 4x. The live
// store measured 12.37 MB / 442 lines / 113 unique orderIds = 3.91x lines
// (~28 KB per line), so the gate never fired and the file grew unbounded
// in bytes even though ~3/4 of it was superseded snapshots.
//
// Fix: at size >= 8 MiB, compact when EITHER the line ratio exceeds 4x
// (original trigger) OR the byte redundancy exceeds 2x (file size vs the
// serialized size of the live instance set).
//
// Scenarios:
//   [original module] production-shaped store -> NO compaction (bug repro)
//   [patched module]  production-shaped store -> compaction fires via the
//                     byte trigger; live set preserved exactly
//   [patched module]  small store (< 8 MiB)   -> NO compaction
//   [patched module]  >= 8 MiB but byte redundancy < 2x and line ratio
//                     < 4x                    -> NO compaction
//   [patched module]  line ratio > 4x (original trigger) -> compaction
//                     still fires (no regression of the old path)
//
// Standalone: node aspe-compaction-regression.test.js
// Uses only the staged module copies and synthetic fixtures in tmp dirs.
// =====================================================================

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
// Repo layout (UNICORN_FINAL/test/): test the module that ships in this repo.
// Staged layout (zeusai-aspe-fix-src/test/): deployed-original/ + patched/.
const REPO_MODULE = path.join(ROOT, 'backend', 'modules', 'autonomous-service-provisioning', 'index.js');
const STAGED_ORIGINAL = path.join(ROOT, 'deployed-original', 'index.js');
const ORIGINAL = fs.existsSync(STAGED_ORIGINAL) ? STAGED_ORIGINAL : null;
const PATCHED = fs.existsSync(REPO_MODULE) ? REPO_MODULE : path.join(ROOT, 'patched', 'index.js');
const MIB = 1024 * 1024;

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`  PASS  ${name}`);
}

function freshEngine(modulePath, dataDir) {
  process.env.ASPE_DATA_DIR = dataDir;
  delete require.cache[require.resolve(modulePath)];
  return require(modulePath);
}

function makeRecord(orderId, version, padBytes) {
  return {
    orderId,
    serviceId: 'regression-fixture-os',
    status: 'active',
    version,
    updatedAt: new Date(1700000000000 + version * 1000).toISOString(),
    payload: 'x'.repeat(padBytes),
  };
}

function writeStore(dir, records) {
  fs.mkdirSync(dir, { recursive: true });
  const body = records.map((r) => JSON.stringify(r)).join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'instances.jsonl'), body, 'utf8');
  return Buffer.byteLength(body, 'utf8');
}

function readStore(dir) {
  const raw = fs.readFileSync(path.join(dir, 'instances.jsonl'), 'utf8');
  const lines = raw.split('\n').filter(Boolean);
  return { bytes: Buffer.byteLength(raw, 'utf8'), lines, records: lines.map((l) => JSON.parse(l)) };
}

// Production-shaped fixture: 113 unique orderIds, 442 lines, ~28 KB/line.
// Versions 0..2 for all 113 ids, version 3 for the first 103 ids.
// Latest record per id: v3 for ids 0..102, v2 for ids 103..112.
function productionFixture() {
  const records = [];
  const latest = new Map();
  const ids = [];
  for (let i = 0; i < 113; i++) ids.push(`order-${String(i).padStart(3, '0')}`);
  for (let v = 0; v <= 2; v++) {
    for (const id of ids) {
      const rec = makeRecord(id, v, 28000);
      records.push(rec);
      latest.set(id, rec);
    }
  }
  for (let i = 0; i < 103; i++) {
    const rec = makeRecord(ids[i], 3, 28000);
    records.push(rec);
    latest.set(ids[i], rec);
  }
  assert.strictEqual(records.length, 442);
  return { records, latest };
}

function assertLiveSetPreserved(dir, engine, latest) {
  const after = readStore(dir);
  assert.strictEqual(after.lines.length, latest.size, 'compacted store must hold exactly one line per live instance');
  assert.strictEqual(engine.instances.size, latest.size, 'engine live set size mismatch');
  const byId = new Map(after.records.map((r) => [r.orderId, r]));
  assert.strictEqual(byId.size, latest.size, 'duplicate orderIds survived compaction');
  for (const [id, expected] of latest.entries()) {
    assert.deepStrictEqual(byId.get(id), expected, `stored record for ${id} is not the latest version`);
    assert.deepStrictEqual(engine.instances.get(id), expected, `in-memory record for ${id} is not the latest version`);
  }
  return after;
}

function scenarioOriginalBug() {
  console.log('\n[1] ORIGINAL module — production-shaped store (bug reproduction)');
  if (!ORIGINAL) { console.log('  SKIP  no staged deployed-original copy in this layout (bug repro runs in the staged package)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aspe-orig-'));
  const { records } = productionFixture();
  const bytes = writeStore(dir, records);
  assert.ok(bytes >= 8 * MIB, `fixture must be >= 8 MiB, got ${bytes}`);
  assert.ok(records.length <= 113 * 4, 'fixture line ratio must be <= 4x (442 <= 452)');
  const engine = freshEngine(ORIGINAL, dir);
  const after = readStore(dir);
  assert.strictEqual(after.lines.length, 442, 'original gate must NOT compact this store (bug)');
  assert.strictEqual(after.bytes, bytes, 'original module must leave the store untouched');
  assert.strictEqual(engine.instances.size, 113);
  ok(`no compaction at ${(bytes / MIB).toFixed(2)} MiB / 442 lines / 113 live (ratio 3.91x) — bug reproduced`);
}

function scenarioPatchedByteTrigger() {
  console.log('\n[2] PATCHED module — production-shaped store (byte trigger fires, live set exact)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aspe-byte-'));
  const { records, latest } = productionFixture();
  const bytesBefore = writeStore(dir, records);
  const engine = freshEngine(PATCHED, dir);
  const after = assertLiveSetPreserved(dir, engine, latest);
  assert.ok(after.bytes < bytesBefore / 3, `compacted size ${after.bytes} should be ~1/3.91 of ${bytesBefore}`);
  ok(`compacted ${(bytesBefore / MIB).toFixed(2)} MiB -> ${(after.bytes / MIB).toFixed(2)} MiB, 442 -> 113 lines, live set exact`);
}

function scenarioPatchedSmallFile() {
  console.log('\n[3] PATCHED module — small store (< 8 MiB) is left untouched');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aspe-small-'));
  const records = [];
  for (let v = 0; v < 4; v++) {
    for (let i = 0; i < 10; i++) records.push(makeRecord(`small-${i}`, v, 200));
  }
  const bytes = writeStore(dir, records);
  assert.ok(bytes < 8 * MIB);
  const before = fs.readFileSync(path.join(dir, 'instances.jsonl'), 'utf8');
  const engine = freshEngine(PATCHED, dir);
  const afterRaw = fs.readFileSync(path.join(dir, 'instances.jsonl'), 'utf8');
  assert.strictEqual(afterRaw, before, 'small store must not be rewritten');
  assert.strictEqual(engine.instances.size, 10);
  ok(`no compaction at ${bytes} bytes / 40 lines / 10 live`);
}

function scenarioPatchedLowRedundancy() {
  console.log('\n[4] PATCHED module — >= 8 MiB but low redundancy is left untouched');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aspe-lowred-'));
  const records = [];
  // 20 live instances of ~520 KB each; store holds each once plus the
  // latest record of 4 ids appended a second time: 24 lines, ~12.5 MB,
  // byte redundancy ~1.2x (< 2x), line ratio 1.2x (< 4x).
  const latestRecs = [];
  for (let i = 0; i < 20; i++) {
    const rec = makeRecord(`big-${i}`, 0, 520000);
    records.push(rec);
    latestRecs.push(rec);
  }
  for (let i = 0; i < 4; i++) records.push(latestRecs[i]);
  const bytes = writeStore(dir, records);
  assert.ok(bytes >= 8 * MIB, `fixture must be >= 8 MiB, got ${bytes}`);
  const before = fs.readFileSync(path.join(dir, 'instances.jsonl'), 'utf8');
  const engine = freshEngine(PATCHED, dir);
  const afterRaw = fs.readFileSync(path.join(dir, 'instances.jsonl'), 'utf8');
  assert.strictEqual(afterRaw, before, 'low-redundancy store must not be rewritten');
  assert.strictEqual(engine.instances.size, 20);
  ok(`no compaction at ${(bytes / MIB).toFixed(2)} MiB / 24 lines / 20 live (byte redundancy ~1.2x)`);
}

function scenarioPatchedLineTrigger() {
  console.log('\n[5] PATCHED module — line trigger (> 4x) still fires (original path preserved)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aspe-line-'));
  const records = [];
  const latest = new Map();
  // 30 ids x 10 versions of ~30 KB => 300 lines (10x ratio), ~9 MB total.
  // Byte redundancy is also > 2x here; the assertion is that compaction
  // fires and the live set is exact, as the original gate would have done.
  for (let v = 0; v < 10; v++) {
    for (let i = 0; i < 30; i++) {
      const rec = makeRecord(`line-${i}`, v, 30000);
      records.push(rec);
      latest.set(`line-${i}`, rec);
    }
  }
  const bytes = writeStore(dir, records);
  assert.ok(bytes >= 8 * MIB);
  const engine = freshEngine(PATCHED, dir);
  const after = assertLiveSetPreserved(dir, engine, latest);
  ok(`compacted ${(bytes / MIB).toFixed(2)} MiB -> ${(after.bytes / MIB).toFixed(2)} MiB, 300 -> 30 lines`);
}

scenarioOriginalBug();
scenarioPatchedByteTrigger();
scenarioPatchedSmallFile();
scenarioPatchedLowRedundancy();
scenarioPatchedLineTrigger();

console.log(`\nAll ${passed} scenarios passed.`);
