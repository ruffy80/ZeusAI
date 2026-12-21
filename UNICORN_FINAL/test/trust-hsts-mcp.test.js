'use strict';
/** trust-hsts-mcp.test.js — HSTS site-wide, MCP GET/405, /trust-safety identity. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('  ✓', name); }

check('HSTS on every site response, not only HTML', () => {
  const src = read('src/index.js');
  const hsts = "res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload')";
  assert.ok(src.split(hsts).length - 1 >= 3, 'writeHead + end + HTML paths set HSTS');
  assert.ok(read('scripts/nginx-security-headers.snippet.conf').includes('Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always'));
  assert.ok(read('scripts/deploy-local.sh').includes('Strict-Transport-Security'));
  assert.ok(read('scripts/nginx-unicorn.conf').includes('Strict-Transport-Security'));
});

check('MCP GET discovery + SSE 405 with Allow, other methods 405', () => {
  const src = read('src/site/sovereign-extensions.js');
  assert.ok(src.includes("accept.includes('text/event-stream')"));
  assert.ok(src.includes("'Allow': 'GET, POST, OPTIONS'"));
  assert.ok(src.includes('no server-initiated SSE stream'));
  assert.ok(src.includes("req.method !== 'GET' && req.method !== 'POST' && req.method !== 'OPTIONS'"));
  const nginx = read('scripts/nginx-unicorn.conf');
  assert.ok(nginx.includes('location = /api/mcp { proxy_pass http://unicorn_site;'));
  assert.ok(read('scripts/heal-nginx-wellknown-root-alias.py').includes('location = /api/mcp'));
});

check('trust-safety disambiguates identity and states the contract', () => {
  const dto = require('../src/site/v2/discover-trust-os');
  const html = dto.pageTrustSafety();
  for (const s of ['Only zeusai.pro is us', 'zeusai.online', 'zeusseller.com', 'zeus.uk.com',
    'Fix-or-refund within 14 days', '/samples', '/witness/proof-of-fix/verify',
    '/.well-known/security.txt', 'No fake reviews', 'Claiming profiles', '/refund', '/contact']) {
    assert.ok(html.includes(s), 'missing: ' + s);
  }
});
console.log('trust-hsts-mcp: ' + passed + ' passed');
