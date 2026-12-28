'use strict';

/**
 * witness-empty-state.test.js
 *
 * Regression guard for #1325:
 * witness/index.js testEmptyState() must match the canonical empty-state copy
 * rendered by witness/render.js, and both copies of witness/index.js
 * (backend/modules/witness/index.js and modules/witness/index.js) must stay
 * identical.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const BACKEND_INDEX = path.resolve(__dirname, '../backend/modules/witness/index.js');
const MIRROR_INDEX = path.resolve(__dirname, '../modules/witness/index.js');

assert.strictEqual(
  fs.readFileSync(BACKEND_INDEX, 'utf8'),
  fs.readFileSync(MIRROR_INDEX, 'utf8'),
  'backend/modules/witness/index.js and modules/witness/index.js must stay identical'
);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'witness-empty-test-'));
const prevStateDir = process.env.SNM_STATE_DIR;
const prevWitnessDb = process.env.WITNESS_DB;
process.env.SNM_STATE_DIR = tmpDir;
process.env.WITNESS_DB = path.join(tmpDir, 'witness.sqlite');

const origLoad = Module._load;
let stubbedSqlite = false;
Module._load = function (request, parent, isMain) {
  if (request === 'better-sqlite3') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      stubbedSqlite = true;
      return class FakeDatabase {
        exec() {}
        prepare() { return { all: () => [], get: () => null, run: () => ({ changes: 0 }) }; }
        close() {}
      };
    }
  }
  return origLoad.apply(this, arguments);
};

try {
  delete require.cache[BACKEND_INDEX];
  const witness = require(BACKEND_INDEX);
  assert.strictEqual(typeof witness.testEmptyState, 'function');
  const ok = witness.testEmptyState();
  assert.strictEqual(ok, true, 'witness.testEmptyState() must return true');
  console.log(`✅ witness-empty-state: passed (sqlite=${stubbedSqlite ? 'stub' : 'native'})`);
} finally {
  Module._load = origLoad;
  if (prevStateDir === undefined) delete process.env.SNM_STATE_DIR;
  else process.env.SNM_STATE_DIR = prevStateDir;
  if (prevWitnessDb === undefined) delete process.env.WITNESS_DB;
  else process.env.WITNESS_DB = prevWitnessDb;
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}
