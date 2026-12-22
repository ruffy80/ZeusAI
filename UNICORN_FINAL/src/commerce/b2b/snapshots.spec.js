'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const index = require('./ai-readiness-index');
const { capture, changes } = require('./snapshots');

test('shared AIWI state supports offline previews, repeatable snapshots and change exports', async t => {
  const prior = { ...process.env };
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'b2b-index-'));
  process.env.ZEUS_STATE_DIR = root;
  process.env.AIWI_DATA_DIR = root;
  t.after(async () => {
    for (const key of ['ZEUS_STATE_DIR', 'AIWI_DATA_DIR']) {
      if (prior[key]) process.env[key] = prior[key];
      else delete process.env[key];
    }
    await fs.rm(root, { recursive: true, force: true });
  });
  const network = t.mock.method(global, 'fetch', () => { throw new Error('Unexpected public lookup'); });
  const entries = index.sample.hosts.map(host => ({ host, category: 'saas', status: 'scanned', score: 85,
    passedCount: 11, checksTotal: 12, gapIds: ['metadata'], scannedAt: new Date().toISOString() }));
  const save = () => fs.writeFile(path.join(root, 'world-index.json'), JSON.stringify({ entries }));
  await save();
  const preview = await index.run(index.sample);
  assert.equal(preview.origin, 'shared-index');
  const config = { cohorts: [{ tier: 'entry', ...index.sample }] };
  assert.equal((await capture(config))[0].status, 'baseline');
  assert.equal((await capture(config))[0].status, 'unchanged');
  Object.assign(entries[0], { score: 100, passedCount: 12, gapIds: [] });
  await save();
  const [diff] = await capture(config);
  assert.equal(diff.status, 'compared');
  const files = await fs.readdir(path.join(root, 'aiwi-v1'), { recursive: true });
  assert.ok(files.some(file => file.endsWith(diff.from + '-' + diff.to + '.csv')));
  assert.equal(network.mock.callCount(), 0);
  assert.equal(changes({ rows: [], method: 'A' }, { rows: [], method: 'B' }), null);
  await assert.rejects(capture({ organisations: [0] }));
});
