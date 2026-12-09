'use strict';

/**
 * Permanent Zero-Deprecation Dependency Guard
 *
 * Scans every package-lock.json in the repository and fails CI if ANY direct
 * or transitive package carries a `"deprecated"` notice — guaranteeing that
 * `npm ci` and `npm install` never emit `npm warn deprecated` again.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const LOCKFILES = [
  'package-lock.json',
  'UNICORN_FINAL/package-lock.json',
  'UNICORN_FINAL/client/package-lock.json',
];

test('all repository package-lock.json files contain ZERO deprecated npm packages', () => {
  const violations = [];
  for (const rel of LOCKFILES) {
    const abs = path.join(REPO_ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing lockfile: ${rel}`);
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const packages = parsed.packages || {};
    for (const [pkgPath, meta] of Object.entries(packages)) {
      if (meta && meta.deprecated) {
        const name = pkgPath.split('node_modules/').pop() || pkgPath;
        violations.push(`${rel}: ${name}@${meta.version || '?'} — ${String(meta.deprecated).slice(0, 120)}`);
      }
    }
  }
  assert.equal(
    violations.length,
    0,
    `Found ${violations.length} deprecated npm package(s):\n` + violations.join('\n')
  );
});
