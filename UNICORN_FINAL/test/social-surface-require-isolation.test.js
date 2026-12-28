'use strict';
/**
 * Require-isolation regression test for social-orchestrator/social-surface (#1341).
 *
 * Defect: the module exports a singleton constructed at load; _load()
 * called _save() when seeding, so plain require() wrote
 * data/zeusai-social/surface.json.
 * Fix: construction never writes. Seeding/cleanup only mark the state
 * dirty in memory; persistence happens on explicit init()/save() or on
 * the first state-changing operation.
 *
 * Standalone: node UNICORN_FINAL/test/social-surface-require-isolation.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MODULE_PATH = path.join(__dirname, '..', 'backend', 'modules', 'social-orchestrator', 'social-surface.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'social-surface-'));
const DATA_FILE = path.join(tmp, 'surface.json');
process.env.ZEUSAI_SOCIAL_DATA_DIR = tmp;

try {
  // 1. require() must not write surface.json, but state is seeded in memory.
  delete require.cache[require.resolve(MODULE_PATH)];
  const surface = require(MODULE_PATH);
  assert.ok(!fs.existsSync(DATA_FILE), 'require() must not write surface.json');
  assert.ok(surface.state && Array.isArray(surface.state.posts), 'state must be seeded in memory');
  assert.ok(Array.isArray(surface.state.users), 'state must include users');
  assert.strictEqual(typeof surface.init, 'function', 'init() export missing');
  assert.strictEqual(typeof surface.save, 'function', 'save() export missing');

  // 2. Explicit init() materializes the file.
  surface.init();
  assert.ok(fs.existsSync(DATA_FILE), 'init() must write surface.json');
  const onDisk = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  assert.ok(Array.isArray(onDisk.posts), 'written file must contain the seeded posts');

  // 3. A fresh instance over an existing valid file must not rewrite it
  //    at construction time (mtime unchanged), and save() must work.
  const mtime = fs.statSync(DATA_FILE).mtimeMs;
  const fresh = new surface.SocialSurface();
  assert.strictEqual(fs.statSync(DATA_FILE).mtimeMs, mtime, 'construction must not rewrite surface.json');
  fresh.save();
  assert.ok(fs.existsSync(DATA_FILE), 'save() must keep surface.json present');
} finally {
  delete process.env.ZEUSAI_SOCIAL_DATA_DIR;
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('social-surface require-isolation: PASS');
