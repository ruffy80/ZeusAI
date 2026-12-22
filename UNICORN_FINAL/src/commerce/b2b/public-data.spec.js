'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const index = require('./ai-readiness-index');
const land = require('./vertical-data-mcp');
const { digest } = require('./public-source');

test('AIWI cohorts reject duplicate, stale and external URLs, compute median and gaps', async t => {
  const generatedAt = new Date().toISOString();
  const entries = [...index.sample.hosts, 'stale.test'].map((host, i) => ({
    host, category: 'saas', score: i * 10, passedCount: 11, checksTotal: 12, status: 'scanned',
    scannedAt: i === 10 ? '2000-01-01' : generatedAt, gapIds: ['metadata'],
  }));
  const fetch = t.mock.method(global, 'fetch', async () => Response.json({
    generatedAt, entries, ok: true, protocol: 'AIWI/1.0',
  }));
  for (const host of ['https://bad.test', index.sample.hosts[1]]) {
    await assert.rejects(index.run({ hosts: [host, ...index.sample.hosts.slice(1)] }));
  }
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(index.run({ hosts: ['stale.test', ...index.sample.hosts.slice(1)] }), /recent/);
  const preview = await index.run(index.sample);
  assert.equal(preview.rows.length, 3);
  assert.equal(preview.csv, undefined);
  const report = await index.run(index.sample, { preview: false });
  assert.equal(report.median, 45);
  assert.equal(report.priorities[0].affected, 10);
  assert.equal(report.reportId, preview.reportId);
  assert.equal(fetch.mock.callCount(), 1);
});

test('brownfield validates complete feeds, cursor scope and archive changes', async t => {
  const prior = process.env.ZEUS_STATE_DIR;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'brownfield-'));
  process.env.ZEUS_STATE_DIR = dir;
  t.after(async () => {
    if (prior === undefined) delete process.env.ZEUS_STATE_DIR;
    else process.env.ZEUS_STATE_DIR = prior;
    await fs.rm(dir, { recursive: true, force: true });
  });
  const entities = [1, 2, 3].map(entity => ({
    entity, dataset: 'brownfield-land', 'organisation-entity': 336, reference: '=formula',
  }));
  let capped = true;
  t.mock.method(global, 'fetch', async url => {
    const offset = Number(new URL(url).searchParams.get('offset'));
    return Response.json({ count: 3, count_is_capped: capped, entities: entities.slice(offset, offset + 2) });
  });
  const options = { preview: false, tier: 'core' };
  const input = { organisation: 336, limit: 1 };
  await assert.rejects(land.run({ organisation: '../' }), /organisation/);
  await assert.rejects(land.run(input), /complete/);
  capped = false;
  const preview = await land.run(land.sample);
  assert.deepEqual(await fs.readdir(dir), []);
  const first = await land.run(input, options);
  assert.match(first.csv, /'=formula/);
  assert.equal(first.rows[0].permissionStatus, null);
  const cursor = first.nextCursor;
  assert.equal((await land.run({ ...input, cursor }, options)).rows[0].entity, 2);
  await assert.rejects(land.run({ ...input, cursor, permissionStatus: 'unknown' }, options), /Cursor/);
  const single = await land.run({ ...input, operation: 'brownfield_get', entity: 3 }, options);
  assert.equal(single.rows[0].entity, 3);
  const rows = [{ ...preview.rows[0], reference: 'prior' }, preview.rows[1], { ...preview.rows[2], entity: 4 }];
  const from = digest(rows);
  await fs.writeFile(path.join(dir, 'brownfield-v1', '336', from + '.json'),
    JSON.stringify({ rows, snapshot: from, importedAt: new Date().toISOString() }));
  const changes = await land.run({ ...land.sample, operation: 'brownfield_changes', from, to: first.snapshot }, options);
  assert.deepEqual(changes.rows.map(r => r.change), ['modified', 'added', 'absent']);
});
