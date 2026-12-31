'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

/**
 * WP-105 — Async / incremental JSONL reads on the distribution path.
 *
 * Proves the DA-QUEUE / MLL / SIL loops no longer perform whole-file
 * synchronous scans of their growing JSONL stores:
 *   - jsonl-store reads only the bytes appended since the previous call
 *     (offset cache), buffers trailing partial lines (UTF-8 safe), and
 *     falls back to one full re-read on truncation/rotation.
 *   - The serialized async append queue preserves on-disk call order.
 *   - MLL / DA / SIL public sync semantics are unchanged (same rows, same
 *     order, same counts), and their new async variants agree with them.
 *   - AOW/1.0 is pure (no filesystem I/O at all) — regression-guarded here.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../backend/lib/jsonl-store');
const mll = require('../backend/lib/marketing-learning-ledger');
const da = require('../backend/lib/distribution-autopilot');
const sil = require('../backend/lib/distribution-experiments');
const aow = require('../backend/lib/adaptive-outreach-weights');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

function parseObj(line) {
  const t = line.trim();
  if (!t) return undefined;
  try { return JSON.parse(t); } catch (_) { return undefined; }
}

async function main() {
  check('jsonl-store: first read is full, later reads consume only the appended delta', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-store-'));
    const fp = path.join(dir, 'events.jsonl');
    const lines = [];
    for (let i = 0; i < 30; i++) lines.push(JSON.stringify({ seq: i, pad: 'x'.repeat(80) }));
    fs.writeFileSync(fp, lines.join('\n') + '\n', 'utf8');
    const fullSize = fs.statSync(fp).size;

    store._resetForTests();
    const first = store.readParsedCached(fp, 't1', parseObj);
    assert.strictEqual(first.length, 30);
    const afterFirst = store.cacheStats().bytesRead;
    assert.strictEqual(afterFirst, fullSize);

    // No change on disk: cache hit, zero additional bytes read.
    const second = store.readParsedCached(fp, 't1', parseObj);
    assert.strictEqual(second.length, 30);
    assert.strictEqual(store.cacheStats().bytesRead, afterFirst);

    // External append of 2 lines: only the delta bytes are read.
    fs.appendFileSync(fp, JSON.stringify({ seq: 30 }) + '\n' + JSON.stringify({ seq: 31 }) + '\n', 'utf8');
    const third = store.readParsedCached(fp, 't1', parseObj);
    assert.strictEqual(third.length, 32);
    assert.strictEqual(third[31].seq, 31);
    const deltaBytes = store.cacheStats().bytesRead - afterFirst;
    assert.ok(deltaBytes > 0 && deltaBytes < fullSize, `delta ${deltaBytes} must be a small append, not a rescan of ${fullSize}`);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  check('jsonl-store: trailing partial lines are buffered (incl. split UTF-8) until completed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-partial-'));
    const fp = path.join(dir, 'events.jsonl');
    fs.writeFileSync(fp, JSON.stringify({ seq: 0 }) + '\n', 'utf8');
    store._resetForTests();
    assert.strictEqual(store.readParsedCached(fp, 't2', parseObj).length, 1);

    // Partial JSON line without newline: not parsed yet.
    fs.appendFileSync(fp, '{"seq":1,"name":"Buc', 'utf8');
    assert.strictEqual(store.readParsedCached(fp, 't2', parseObj).length, 1);

    // Split a multi-byte character across two appends, then complete the line.
    const tail = Buffer.from('urești"}\n', 'utf8');
    fs.appendFileSync(fp, tail.subarray(0, 3)); // cuts inside a multi-byte char
    assert.strictEqual(store.readParsedCached(fp, 't2', parseObj).length, 1);
    fs.appendFileSync(fp, tail.subarray(3));
    const rows = store.readParsedCached(fp, 't2', parseObj);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[1].name, 'București');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  check('jsonl-store: truncation/rotation forces one full re-read with correct rows', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-rot-'));
    const fp = path.join(dir, 'events.jsonl');
    const lines = [];
    for (let i = 0; i < 10; i++) lines.push(JSON.stringify({ seq: i, pad: 'y'.repeat(50) }));
    fs.writeFileSync(fp, lines.join('\n') + '\n', 'utf8');
    store._resetForTests();
    assert.strictEqual(store.readParsedCached(fp, 't3', parseObj).length, 10);

    fs.writeFileSync(fp, JSON.stringify({ seq: 100 }) + '\n' + JSON.stringify({ seq: 101 }) + '\n', 'utf8');
    const rows = store.readParsedCached(fp, 't3', parseObj);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].seq, 100);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('jsonl-store: serialized async append queue preserves exact on-disk order', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-queue-'));
    const fp = path.join(dir, 'queued.jsonl');
    const pending = [];
    for (let i = 0; i < 50; i++) pending.push(store.appendLineQueued(fp, JSON.stringify({ seq: i }) + '\n'));
    await Promise.all(pending);
    await store.flushAppends(fp);
    const rows = fs.readFileSync(fp, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.strictEqual(rows.length, 50);
    rows.forEach((r, i) => assert.strictEqual(r.seq, i));
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('jsonl-store: async incremental read agrees with the sync read', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-async-'));
    const fp = path.join(dir, 'events.jsonl');
    fs.writeFileSync(fp, JSON.stringify({ seq: 0 }) + '\n', 'utf8');
    store._resetForTests();
    const a1 = await store.readParsedCachedAsync(fp, 't4', parseObj);
    assert.strictEqual(a1.length, 1);
    fs.appendFileSync(fp, JSON.stringify({ seq: 1 }) + '\n', 'utf8');
    const a2 = await store.readParsedCachedAsync(fp, 't4', parseObj);
    assert.strictEqual(a2.length, 2);
    const syncRows = store.readParsedCached(fp, 't4', parseObj);
    assert.deepStrictEqual(syncRows, a2);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('MLL/1.0: incremental reads keep record/dedup/status semantics; async variants agree', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-mll-'));
    const r1 = mll.recordEvent({ channel: 'mcp', type: 'scan', dedupKey: 'wp105:a' }, { dataDir: dir, deduplicate: true });
    assert.strictEqual(r1.recorded, true);
    const dup = mll.recordEvent({ channel: 'mcp', type: 'scan', dedupKey: 'wp105:a' }, { dataDir: dir, deduplicate: true });
    assert.strictEqual(dup.duplicate, true);
    mll.recordEvent({ channel: 'mcp', type: 'order_paid', amountUsd: 49 }, { dataDir: dir });

    const fp = mll.ledgerFilePath(dir);
    assert.strictEqual(mll.readEvents(fp).length, 2);

    // An external writer (e.g. the MCP mesh process) appends: the next
    // in-process read must see the new row without a whole-file rescan API.
    fs.appendFileSync(fp, JSON.stringify({ protocol: 'MLL/1.0', at: new Date().toISOString(), channel: 'directory', type: 'agent_event', count: 1 }) + '\n', 'utf8');
    const after = mll.readEvents(fp);
    assert.strictEqual(after.length, 3);

    const syncStatus = mll.getStatus({ filePath: fp });
    const asyncStatus = await mll.getStatusAsync({ filePath: fp });
    assert.strictEqual(asyncStatus.eventCount, syncStatus.eventCount);
    assert.deepStrictEqual(asyncStatus.totals, syncStatus.totals);
    assert.strictEqual(asyncStatus.totals.revenueUsd, 49);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('MLL/1.0: async ingest is idempotent and matches sync ingest counts', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-ingest-'));
    const srcFile = path.join(dir, 'attribution-events.jsonl');
    const targetFile = path.join(dir, 'events.jsonl');
    const lines = [
      JSON.stringify({ at: '2026-12-30T08:00:00Z', type: 'initialize', client: { name: 'claude-desktop' }, attributionBasis: 'initialize' }),
      JSON.stringify({ at: '2026-12-30T08:01:00Z', type: 'free_scan', tool: 'zeus_live_website_audit', domain: 'example.com', client: { name: 'claude-desktop' }, attributionBasis: 'recent_initialize' }),
      '{bad-json',
    ];
    fs.writeFileSync(srcFile, lines.join('\n') + '\n', 'utf8');

    const first = await mll.ingestMcpAttributionEventsAsync({ sourcePath: srcFile, filePath: targetFile });
    assert.strictEqual(first.ingested, 2);
    assert.strictEqual(first.malformed, 1);
    const second = await mll.ingestMcpAttributionEventsAsync({ sourcePath: srcFile, filePath: targetFile });
    assert.strictEqual(second.ingested, 0);
    assert.strictEqual(second.duplicates, 2);

    const syncThird = mll.ingestMcpAttributionEvents({ sourcePath: srcFile, filePath: targetFile });
    assert.strictEqual(syncThird.ingested, 0);
    assert.strictEqual(syncThird.duplicates, 2);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('DA-QUEUE/1.0: action log reads are incremental; async status agrees with sync status', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-da-'));
    const actionsPath = path.join(dir, 'actions.jsonl');
    const row = { at: '2026-12-30T10:00:00Z', packId: 'mp_gig_1_ai_readiness', channel: 'marketplace_fiverr_upwork', mode: 'prepared_awaiting_approval' };
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(actionsPath, JSON.stringify(row) + '\n', 'utf8');
    assert.strictEqual(da.readActionLog(actionsPath).length, 1);
    fs.appendFileSync(actionsPath, JSON.stringify({ ...row, packId: 'mp_gig_2_security_pqc' }) + '\n', 'utf8');
    const rows = da.readActionLog(actionsPath);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[1].packId, 'mp_gig_2_security_pqc');

    const syncStatus = da.getStatus({ actionsFilePath: actionsPath, now: '2026-12-30T12:00:00Z', env: {} });
    const asyncStatus = await da.getStatusAsync({ actionsFilePath: actionsPath, now: '2026-12-30T12:00:00Z', env: {} });
    assert.strictEqual(asyncStatus.totalRecordedActions, 2);
    assert.deepStrictEqual(asyncStatus.weeklyUsedByChannel, syncStatus.weeklyUsedByChannel);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await checkAsync('SIL-DIST/1.0: experiments load via cache, registration is visible immediately, async agrees', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105-sil-'));
    const fp = path.join(dir, 'experiments.json');
    const seeds = sil.loadExperiments({ filePath: fp });
    assert.strictEqual(seeds.length, 3);
    sil.registerExperiment({
      id: 'EXP-105',
      title: 'WP-105 incremental read test experiment',
      channel: 'a2a',
      radarSource: 'docs/agents/WORK_PLAN.md#WP-105',
      hypothesis: 'Incremental JSONL reads keep DA-QUEUE planning latency flat as ledgers grow.',
      costCapUsd: 0,
      freeChannelsOnly: true,
      windowDays: 14,
      windowStart: '2027-01-01T00:00:00Z',
      windowEnd: '2027-01-15T23:59:59Z',
      minSampleSize: 5,
      adoptThreshold: { minInboundEvents: 5 },
      actionPattern: 'wp105_incremental_read_test',
    }, { filePath: fp });
    const loaded = sil.loadExperiments({ filePath: fp });
    assert.strictEqual(loaded.length, 4);
    const loadedAsync = await sil.loadExperimentsAsync({ filePath: fp });
    assert.strictEqual(loadedAsync.length, 4);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  check('AOW/1.0 remains pure: no synchronous filesystem I/O in the module', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'lib', 'adaptive-outreach-weights.js'), 'utf8');
    assert.ok(!/readFileSync|appendFileSync|writeFileSync/.test(src), 'AOW must stay side-effect-free');
    const scores = aow.scoreSegments([]);
    assert.ok(scores && scores.totals && scores.totals.sends >= 0);
  });

  check('DA-QUEUE/MLL/SIL loop modules contain no whole-file sync JSONL reads', () => {
    for (const rel of ['backend/lib/marketing-learning-ledger.js', 'backend/lib/distribution-autopilot.js', 'backend/lib/distribution-experiments.js']) {
      const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
      assert.ok(!src.includes('readFileSync'), `${rel} must not reintroduce sync whole-file reads (WP-105)`);
    }
  });

  console.log(`✅ wp105-async-jsonl: ${passed} tests passed`);
  process.exit(0);
}

main().catch((e) => {
  console.error((e && e.stack) || e);
  process.exit(1);
});
