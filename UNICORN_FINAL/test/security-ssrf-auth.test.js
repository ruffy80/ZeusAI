'use strict';
/** Security hardening PR-C: SSRF + auth negative tests. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('hardened fetcher rejects private IPs, credentials, non-standard ports, bad schemes', async () => {
  const audit = require('../src/commerce/audit-scan');
  for (const [url, reason] of [
    ['http://127.0.0.1/admin', 'blocked_host'],
    ['http://169.254.169.254/latest/meta-data/', 'blocked_host'],
    ['http://10.0.0.5/', 'blocked_host'],
    ['http://[::1]/', 'blocked_host'],
    ['https://user:pass@example.com/', 'credentials_in_url'],
    ['https://example.com:8443/', 'non_standard_port_blocked'],
    ['file:///etc/passwd', 'unsupported_protocol'],
    ['http://localhost:3000/', 'blocked_host'],
  ]) {
    const r = await audit.fetchPublic(url, { deadlineMs: 1000 });
    assert.equal(r.ok, false, url);
    assert.equal(r.reason, reason, url + ' -> ' + r.reason);
  }
  assert.equal(audit.normalizePublicUrl('https://example.com:22/').ok, false);
});

test('magnet isSafePublicUrl rejects credentials/ports/private', () => {
  const acme = require('../backend/modules/autonomous-client-magnet');
  const check = acme.isSafePublicUrl || (acme.default && acme.default.isSafePublicUrl);
  assert.equal(typeof check, 'function');
  assert.equal(check('https://user:pass@example.com/').ok, false);
  assert.equal(check('https://example.com:8080/').ok, false);
  assert.equal(check('http://192.168.1.1/').ok, false);
  assert.equal(check('https://example.com/').ok, true);
});

test('backend auth hardening is present in source (no literal/query/deepseek-global)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
  assert.ok(!src.includes('zeus-autonomy-token'), 'hardcoded orchestrator bearer removed');
  assert.ok(!src.includes('req.query.adminSecret') && !src.includes('req.query?.adminSecret'), 'query adminSecret auth removed');
  const orch = src.slice(src.indexOf('function _verifyOrchestratorBearer'), src.indexOf('function _verifyOrchestratorBearer') + 1200);
  assert.ok(!orch.includes('JWT_SECRET'), 'JWT_SECRET not an orchestrator bearer');
  assert.ok(orch.includes('timingSafeStrEqual'), 'timing-safe compare');
  assert.ok(src.includes('includeDeepseek'), 'deepseek token scoped');
  assert.ok(src.includes('/.well-known/security.txt'), 'security.txt route');
});

test('own canonical domain: public-DNS pinning, loopback only for public scan paths', () => {
  const audit = require('../src/commerce/audit-scan');
  assert.equal(audit.isOwnHost('zeusai.pro'), true);
  assert.equal(audit.isOwnHost('www.zeusai.pro'), true);
  // Lookalikes and subdomains gain nothing.
  for (const host of ['evilzeusai.pro', 'zeusai.pro.evil.com', 'sub.zeusai.pro', 'example.com', '127.0.0.1']) {
    assert.equal(audit.isOwnHost(host), false, host);
  }
  for (const url of ['https://zeusai.pro/', 'https://www.zeusai.pro/robots.txt',
    'https://zeusai.pro/llms.txt', 'https://zeusai.pro/sitemap.xml']) {
    assert.equal(audit.ownLoopbackAllowed(new URL(url)), true, url);
  }
  // No internal paths, ports, credentials or other hosts via loopback.
  for (const url of ['https://zeusai.pro/api/admin', 'https://zeusai.pro/services',
    'https://zeusai.pro:8443/', 'https://user:pass@zeusai.pro/',
    'https://example.com/', 'http://127.0.0.1/']) {
    assert.equal(audit.ownLoopbackAllowed(new URL(url)), false, url);
  }
});

test('oversized homepage truncates at the byte cap instead of failing the scan', async () => {
  // Regression: zeusai.pro homepage is ~211 KB, above the magnet's old
  // 180 KB cap, so the own-domain free scan returned
  // target_unreachable/body_too_large even after the #1149 connection fix.
  const http = require('http');
  const audit = require('../src/commerce/audit-scan');
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<title>Big</title>' + 'x'.repeat(300000));
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  process.env.AUDIT_SCAN_ALLOW_LOOPBACK = '1';
  try {
    const url = 'http://127.0.0.1:' + srv.address().port + '/';
    const capped = await audit.fetchPublic(url, { maxBytes: 50000, deadlineMs: 5000 });
    assert.equal(capped.ok, true);
    assert.equal(capped.truncated, true);
    assert.ok(capped.body.length <= 50000);
    assert.ok(capped.body.includes('<title>Big</title>'));
    const full = await audit.fetchPublic(url, { maxBytes: 512000, deadlineMs: 5000 });
    assert.equal(full.ok, true);
    assert.equal(full.truncated, false);
    assert.equal(full.body.length, 300018);
  } finally {
    delete process.env.AUDIT_SCAN_ALLOW_LOOPBACK;
    await new Promise((resolve) => srv.close(resolve));
  }
});
