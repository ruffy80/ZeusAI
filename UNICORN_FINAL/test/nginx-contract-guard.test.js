'use strict';

// nginx contract guard — pure string/parse test (no live nginx required).
//
// The sovereign-commerce and order/entitlement endpoints are implemented ONLY
// in the site process (src/index.js → sovereign-commerce.handle). If nginx
// routes them to the backend upstream they 404 in production. This test locks
// the routing contract so a future edit to scripts/nginx-unicorn.conf cannot
// silently drop a site pin (which historically broke Buy-with-BTC).

process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CONF_PATH = path.join(__dirname, '..', 'scripts', 'nginx-unicorn.conf');
const conf = fs.readFileSync(CONF_PATH, 'utf8');

let failed = 0;
function check(label, fn) {
  try { fn(); console.log('  ok  ' + label); }
  catch (e) { failed += 1; console.log('  FAIL ' + label + ' — ' + (e && e.message ? e.message : e)); }
}

// Extract the `location <match> { ... }` block for a given exact/prefix path.
// Returns the raw block body string, or null if no such location exists.
function locationBlock(pathToken) {
  // Match `location = /x { ... }` OR `location ^~ /x { ... }` OR `location /x { ... }`
  // on a single line (the commerce/site pins in this conf are single-line).
  const lines = conf.split('\n');
  for (const line of lines) {
    const m = line.match(/^\s*location\s+(?:=|\^~)?\s*(\S+)\s*\{([\s\S]*)\}\s*$/);
    if (m && m[1] === pathToken) return m[2];
  }
  // Fall back: multi-line block scan.
  const re = new RegExp('location\\s+(?:=|\\^~)?\\s*' + pathToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{');
  const idx = conf.search(re);
  if (idx < 0) return null;
  const start = conf.indexOf('{', idx);
  let depth = 0;
  for (let i = start; i < conf.length; i++) {
    if (conf[i] === '{') depth++;
    else if (conf[i] === '}') { depth--; if (depth === 0) return conf.slice(start + 1, i); }
  }
  return null;
}

function assertSitePinned(pathToken) {
  const body = locationBlock(pathToken);
  assert.ok(body, 'expected a location block for ' + pathToken);
  assert.ok(/proxy_pass\s+http:\/\/unicorn_site\b/.test(body),
    pathToken + ' must proxy_pass to unicorn_site (got: ' + body.trim().slice(0, 120) + ')');
}

function assertBackendPinned(pathToken) {
  const body = locationBlock(pathToken);
  assert.ok(body, 'expected a location block for ' + pathToken);
  assert.ok(/proxy_pass\s+http:\/\/unicorn_backend\b/.test(body),
    pathToken + ' must proxy_pass to unicorn_backend (got: ' + body.trim().slice(0, 120) + ')');
}

console.log('nginx contract guard tests');

// Upstreams must be declared.
check('upstream unicorn_site is declared', () => {
  assert.ok(/upstream\s+unicorn_site\s*\{/.test(conf), 'unicorn_site upstream missing');
});
check('upstream unicorn_backend is declared', () => {
  assert.ok(/upstream\s+unicorn_backend\s*\{/.test(conf), 'unicorn_backend upstream missing');
});

// Site-pinned commerce / order / entitlement paths.
const SITE_PINNED = [
  '/api/checkout/create',
  '/api/commerce/health',
  '/api/commerce/recent-sales',
  '/api/commerce/integrity',
  '/api/commerce/metrics',
  '/api/order/',
  '/api/entitlements/',
  '/api/qr',
  '/api/services',
  '/api/services/list',
  '/api/catalog',
  '/api/payment/btc-rate',
  '/api/btc/spot',
  '/api/btc/rate',
  '/.well-known/first-dollar.json',
  '/.well-known/world-index.json',
  '/.well-known/share-surface.json',
  '/.well-known/relay-graft.json',
  '/api/world-index',
  '/api/share/targets',
  '/api/relay-graft',
  // WP-087: MCP streamable-http + status + health-proof must reach unicorn_site.
  '/api/mcp',
  '/api/mcp/status',
  '/api/mcp/health-proof',
  '/mcp',
];
for (const p of SITE_PINNED) {
  check('site-pinned: ' + p + ' → unicorn_site', () => assertSitePinned(p));
}
check('site-pinned: sovereign checkout QR → unicorn_site via ^~ /api/checkout/ord_', () => {
  assert.ok(/location\s+\^~\s+\/api\/checkout\/ord_/.test(conf),
    'expected ^~ /api/checkout/ord_ pin (beats generic ^~ /api/)');
  const idx = conf.indexOf('/api/checkout/ord_');
  assert.ok(idx > 0, 'ord_ pin token missing');
  const window = conf.slice(Math.max(0, idx - 80), idx + 350);
  assert.ok(/proxy_pass\s+http:\/\/unicorn_site\b/.test(window),
    '/api/checkout/ord_ must proxy_pass to unicorn_site');
});

check('site-pinned: /checkout/ passes X-CSP-Nonce and local Cache-Control', () => {
  const idx = conf.search(/location\s+\^~\s+\/checkout\//);
  assert.ok(idx >= 0, 'expected ^~ /checkout/');
  const block = conf.slice(idx, idx + 900);
  assert.ok(/proxy_pass\s+http:\/\/unicorn_site\b/.test(block));
  assert.ok(/X-CSP-Nonce/.test(block), 'X-CSP-Nonce required to avoid dual-CSP dead buttons');
  assert.ok(/add_header\s+Cache-Control/.test(block), 'local add_header clears inherited CSP');
});

// Backend-pinned public discovery docs (served by backend/index.js).
const BACKEND_PINNED = [
  '/.well-known/enterprise.json',
  '/.well-known/platform.json',
  '/.well-known/commerce-bond.json',
  '/api/health/live',
  '/.well-known/model-lease.json',
];
for (const p of BACKEND_PINNED) {
  check('backend-pinned: ' + p + ' → unicorn_backend', () => assertBackendPinned(p));
}

// Generic /api/ must go to the backend (source of truth).
check('generic /api/ → unicorn_backend', () => {
  const body = locationBlock('/api/');
  assert.ok(body, 'expected a location block for /api/');
  assert.ok(/proxy_pass\s+http:\/\/unicorn_backend\b/.test(body),
    'generic /api/ must proxy_pass to unicorn_backend');
});

// /.well-known catch-all must proxy (never alias /root — www-data 403).
check('^~ /.well-known/ → unicorn_site (no /root alias)', () => {
  const body = locationBlock('/.well-known/');
  assert.ok(body, 'expected ^~ /.well-known/ catch-all');
  assert.ok(/proxy_pass\s+http:\/\/unicorn_site\b/.test(body),
    '/.well-known/ must proxy_pass unicorn_site');
  assert.ok(!/alias\s+\/root\//.test(body),
    '/.well-known/ must never alias /root (Permission denied for www-data)');
  assert.ok(!/unicorn_temp/.test(body),
    '/.well-known/ must not depend on /root/.unicorn_temp');
});

check('heal-nginx-wellknown-root-alias.py exists for live self-heal', () => {
  const heal = path.join(__dirname, '..', 'scripts', 'heal-nginx-wellknown-root-alias.py');
  assert.ok(fs.existsSync(heal), 'missing heal-nginx-wellknown-root-alias.py');
});

if (failed > 0) {
  console.error('nginx-contract-guard.test.js: ' + failed + ' assertion(s) failed.');
  process.exit(1);
}
console.log('nginx-contract-guard.test.js: OK');
