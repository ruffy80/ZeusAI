'use strict';

// WP-114 — MCP graceful degradation contract (pure string/parse test, no
// live nginx required; same style as nginx-contract-guard.test.js).
//
// Measured failure (2026-12-30, conversion audit + nginx logs): during
// deploy windows, POST /api/mcp intermittently returned nginx's built-in
// HTML "405 Not Allowed" page (~150-byte body, 103 occurrences) instead of
// a JSON-RPC response. Chain: both upstreams briefly down (site:3001
// restarting, its backend:3000 backup also restarting) -> nginx-generated
// 502 -> server-level `error_page ... =503 @zeus_maintenance` internally
// redirects (method preserved) -> try_files serves a STATIC file -> nginx
// answers POST to static content with its own HTML 405.
//
// The fix in scripts/nginx-unicorn.conf: the four MCP locations override
// error_page with a named location @mcp_unavailable that returns a 503
// JSON-RPC error body + Retry-After header. This test locks that contract
// so a future conf edit cannot silently drop the override and resurrect
// the HTML 405 for machine clients.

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

// Extract the body of the `location ... <token> { ... }` block (single-line
// or multi-line), or null. Mirrors the helper in nginx-contract-guard.
function locationBlock(token) {
  const lines = conf.split('\n');
  for (const line of lines) {
    const m = line.match(/^\s*location\s+(?:=|\^~)?\s*(\S+)\s*\{([\s\S]*)\}\s*$/);
    if (m && m[1] === token) return m[2];
  }
  const re = new RegExp('location\\s+(?:=|\\^~)?\\s*' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{');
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

console.log('mcp graceful degradation (WP-114) tests');

const MCP_PATHS = ['/api/mcp', '/mcp', '/api/mcp/status', '/api/mcp/health-proof'];

// ── The named fallback location ──────────────────────────────────────────
const fallback = locationBlock('@mcp_unavailable');
check('@mcp_unavailable named location exists', () => {
  assert.ok(fallback, 'expected a location @mcp_unavailable block');
});

check('@mcp_unavailable is internal-only', () => {
  assert.ok(/^\s*internal\s*;/m.test(fallback), 'named location must be internal');
});

check('@mcp_unavailable serves JSON (default_type application/json)', () => {
  assert.ok(/default_type\s+application\/json\s*;/.test(fallback),
    'fallback must declare default_type application/json');
});

let parsedBody = null;
let retryAfterHeader = null;
check('@mcp_unavailable returns 503 with a parseable JSON-RPC error body', () => {
  const m = fallback.match(/return\s+503\s+'([^']+)'\s*;/);
  assert.ok(m, 'expected `return 503 \'<json>\';` in @mcp_unavailable');
  parsedBody = JSON.parse(m[1]);
  assert.equal(parsedBody.jsonrpc, '2.0');
  assert.equal(parsedBody.id, null, 'id must be null (request id unknowable at nginx layer)');
  assert.ok(parsedBody.error && typeof parsedBody.error === 'object', 'error object required');
  assert.equal(parsedBody.error.code, -32000);
  assert.ok(typeof parsedBody.error.message === 'string' && parsedBody.error.message.length > 0,
    'error.message required');
  assert.ok(parsedBody.error.data && Number.isFinite(parsedBody.error.data.retryAfter)
    && parsedBody.error.data.retryAfter > 0,
    'error.data.retryAfter must be a positive number of seconds');
});

check('@mcp_unavailable sends a Retry-After header matching the body', () => {
  const m = fallback.match(/add_header\s+Retry-After\s+"(\d+)"\s+always\s*;/);
  assert.ok(m, 'expected add_header Retry-After "<n>" always;');
  retryAfterHeader = Number(m[1]);
  assert.ok(parsedBody, 'body must have parsed in the previous check');
  assert.equal(retryAfterHeader, parsedBody.error.data.retryAfter,
    'Retry-After header and error.data.retryAfter must agree');
});

check('@mcp_unavailable body contains no HTML', () => {
  const m = fallback.match(/return\s+503\s+'([^']+)'\s*;/);
  assert.ok(m && !/<[a-z]+[\s>]/i.test(m[1]), 'fallback body must be JSON, never HTML');
});

// ── Every MCP location routes nginx-generated 5xx to the JSON fallback ──
for (const p of MCP_PATHS) {
  check(p + ' overrides error_page to @mcp_unavailable', () => {
    const body = locationBlock(p);
    assert.ok(body, 'expected a location block for ' + p);
    assert.ok(/error_page\s+500\s+502\s+503\s+504\s+=\s+@mcp_unavailable\s*;/.test(body),
      p + ' must contain `error_page 500 502 503 504 = @mcp_unavailable;`');
  });
  check(p + ' does NOT reference the HTML maintenance location', () => {
    const body = locationBlock(p);
    assert.ok(body && !/@zeus_maintenance/.test(body),
      p + ' must not fall back to @zeus_maintenance (HTML)');
  });
  check(p + ' still proxies to unicorn_site', () => {
    const body = locationBlock(p);
    assert.ok(body && /proxy_pass\s+http:\/\/unicorn_site\b/.test(body),
      p + ' must keep proxy_pass http://unicorn_site');
  });
}

// ── Human fallback is untouched ──────────────────────────────────────────
check('server-level HTML maintenance error_page still exists for humans', () => {
  assert.ok(/error_page\s+500\s+502\s+503\s+504\s+=503\s+@zeus_maintenance\s*;/.test(conf),
    'server-level =503 @zeus_maintenance must remain for browser traffic');
  const maint = locationBlock('@zeus_maintenance');
  assert.ok(maint && /try_files\s+\/index\.html/.test(maint),
    '@zeus_maintenance must keep serving the static maintenance page');
});

if (failed > 0) {
  console.error('mcp-graceful-degradation.test.js: ' + failed + ' assertion(s) failed.');
  process.exit(1);
}
console.log('mcp-graceful-degradation.test.js: OK');
