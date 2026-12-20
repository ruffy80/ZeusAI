'use strict';
/**
 * Critical-module smoke/contract tests (Track B, 2026-12-20).
 * Pure-function contracts for money/security modules that previously had
 * no direct suite: MCP credits metering, brand-impersonation variants,
 * audit-scan SSRF guards. No network, no secrets, no state writes.
 */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
delete process.env.AUDIT_SCAN_ALLOW_LOOPBACK;

const assert = require('node:assert/strict');
const credits = require('../src/commerce/mcp-credits');
const brand = require('../src/commerce/brand-impersonation');
const auditScan = require('../src/commerce/audit-scan');

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }

// --- MCP credits: packs, costs, idempotent debit, fail-closed ---
check('mcp-credits packs match published prices/credits', () => {
  assert.deepEqual(credits.PACKS['instant-mcp-credits-starter'], { priceUSD: 49, credits: 500 });
  assert.deepEqual(credits.PACKS['instant-mcp-credits-growth'], { priceUSD: 149, credits: 2000 });
  assert.deepEqual(credits.PACKS['instant-mcp-credits-scale'], { priceUSD: 499, credits: 10000 });
});
check('mcp-credits free single-domain ops cost 0, bulk is metered', () => {
  assert.equal(credits.costOf('single_audit', 1), 0);
  assert.equal(credits.costOf('bulk_audit_per_domain', 3), 30);
  assert.equal(credits.costOf('no_such_operation', 1), null);
});
check('mcp-credits debit is idempotent and never overdraws', () => {
  const acct = credits.createAccount('instant-mcp-credits-starter', 'ord_test_1');
  assert.equal(acct.balance, 500);
  assert.match(acct.status, /founding-assisted/, 'honest activation label');
  const first = credits.debit(acct, 'bulk_audit_per_domain', 2, 'op_1');
  assert.deepEqual([first.ok, first.cost, first.balance], [true, 20, 480]);
  const replay = credits.debit(acct, 'bulk_audit_per_domain', 2, 'op_1');
  assert.equal(replay.duplicate, true);
  assert.equal(acct.balance, 480, 'replay must not double-charge');
  const tooBig = credits.debit(acct, 'bulk_audit_per_domain', 1000, 'op_2');
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.reason, 'insufficient_credits');
  assert.equal(acct.balance, 480);
  assert.equal(credits.debit(acct, 'bulk_audit_per_domain', 1, '').reason, 'missing_operation_id');
  assert.equal(credits.createAccount('no-such-pack', 'x'), null);
});

// --- Brand impersonation: deterministic variants, honest bounds ---
check('brand variants are deterministic, exclude the real domain, respect cap', () => {
  const a = brand.variantsFor('https://www.example.com/path', { max: 50 });
  const b = brand.variantsFor('example.com', { max: 50 });
  assert.deepEqual(a, b);
  assert.ok(a.length > 0 && a.length <= 50);
  const domains = a.map((v) => v.domain || v.variant || v);
  assert.ok(!domains.includes('example.com'), 'original domain is not a variant');
  assert.equal(new Set(domains).size, domains.length, 'no duplicate variants');
});
check('brand variants reject non-domains', () => {
  assert.deepEqual(brand.variantsFor('not a domain'), []);
  assert.deepEqual(brand.variantsFor(''), []);
  assert.equal(brand.splitDomain('localhost'), null);
});

// --- Audit scan SSRF guards (pure, no fetch) ---
check('audit-scan isPrivateIp blocks private/loopback/metadata ranges', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.1.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1', '::ffff:127.0.0.1', 'not-an-ip']) {
    assert.equal(auditScan.isPrivateIp(ip), true, ip);
  }
  assert.equal(auditScan.isPrivateIp('8.8.8.8'), false);
});
check('audit-scan normalizePublicUrl fails closed on SSRF shapes', () => {
  assert.equal(auditScan.normalizePublicUrl('example.com').ok, true);
  for (const bad of ['http://127.0.0.1/admin', 'http://localhost/', 'http://metadata.google.internal/',
    'https://user:pass@example.com/', 'ftp://example.com/', 'https://example.com:8443/', '']) {
    assert.equal(auditScan.normalizePublicUrl(bad).ok, false, bad);
  }
});

console.log(`\ncritical-modules-smoke: ${passed} checks passed\n`);
