'use strict';

// POF-Δ routing contract — pure static test (no server boot required).
//
// Regression guard for the /api/proof-of-fix/* proxy loop (issue #1420):
// the backend entry forwards GET /api/proof-of-fix/<id> to the site process
// via proxyToSite, because the POF-Δ handler lives in src/index.js. If the
// site process does NOT classify the prefix as local (isLocalV2Api), its
// generic /api proxy branch fires before the POF-Δ block and proxies the
// request back to the backend — site<->backend loop, 504 proxy timeout.
// This test pins all three sides of the contract.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
const BACKEND = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');

let failed = 0;
function check(label, fn) {
  try { fn(); console.log('  ok  ' + label); }
  catch (e) { failed += 1; console.log('  FAIL ' + label + ' — ' + (e && e.message ? e.message : e)); }
}

console.log('pofd-routing tests');

// 1. The site process must treat /api/proof-of-fix/ as a local route:
// the prefix must appear inside the isLocalV2Api assignment, which is the
// exact list the generic proxy branch consults before proxying.
check('site: /api/proof-of-fix/ is in the isLocalV2Api local list', () => {
  const start = SRC.indexOf('const isLocalV2Api');
  assert.ok(start >= 0, 'isLocalV2Api assignment not found in src/index.js');
  const end = SRC.indexOf('const isUaic', start);
  assert.ok(end > start, 'isLocalV2Api segment not bounded by isUaic');
  const segment = SRC.slice(start, end);
  assert.ok(
    segment.includes("urlPath.startsWith('/api/proof-of-fix/')"),
    'isLocalV2Api must include urlPath.startsWith(\'/api/proof-of-fix/\') — otherwise the generic /api proxy loops it back to the backend'
  );
});

// 2. The generic proxy branch must still consult isLocalV2Api (the fix
// works by feeding this gate, not by bypassing it).
check('site: generic /api proxy branch is gated on !isLocalV2Api', () => {
  assert.ok(
    /!forceLocalApi && !isLocalV2Api && !isUaic && \(urlPath\.startsWith\('\/api\/'\)/.test(SRC),
    'generic proxy branch no longer consults isLocalV2Api — routing contract changed, review this test'
  );
});

// 3. The site process must actually implement the POF-Δ public surface
// (the local classification is only correct because the handler exists).
check('site: POF-Δ block serves /api/proof-of-fix/ and /.well-known/jwks.json', () => {
  assert.ok(SRC.includes("urlPath.startsWith('/api/proof-of-fix/')"), 'POF-Δ route block missing');
  assert.ok(SRC.includes("urlPath === '/.well-known/jwks.json'"), 'jwks route missing');
  assert.ok(SRC.includes("require('./commerce/proof-of-fix-delta')"), 'proof-of-fix-delta module not wired');
  assert.ok(SRC.includes("'receipt_not_found'"), 'honest 404 receipt_not_found missing');
});

// 4. The backend must keep forwarding the prefix to the site (single
// direction only: backend -> site; the site must never send it back).
check('backend: /api/proof-of-fix/<id> and jwks forward to site via proxyToSite', () => {
  assert.ok(
    /app\.get\(\/\^\\\/api\\\/proof-of-fix\\\//.test(BACKEND),
    'backend proof-of-fix proxyToSite route missing'
  );
  assert.ok(BACKEND.includes("app.get('/.well-known/jwks.json', (req, res) => proxyToSite(req, res, '/.well-known/jwks.json'))"),
    'backend jwks proxyToSite route missing');
});

if (failed > 0) {
  console.error('pofd-routing.test.js: ' + failed + ' assertion(s) failed.');
  process.exit(1);
}
console.log('pofd-routing.test.js: OK');
