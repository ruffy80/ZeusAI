'use strict';
process.env.SNM_STATE_DIR = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'guardian-test-'));
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('expired PH25 promo banner is gone from homepage and tools hub', () => {
  for (const f of ['src/site/v2/shell.js', 'src/site/revenue-tools-hub.js']) {
    const src = read(f);
    assert.ok(!src.includes('Claim -25%'), f + ' must not promise expired -25%');
    assert.ok(!src.includes('$14.25'), f + ' must not advertise expired PH25 price');
    assert.ok(!src.includes('zeusPhLaunchBar'), f + ' must not render PH launch bar');
  }
});

test('hero carries $49 audit clarity + sample/proof/refund above the fold', () => {
  const shell = require('../src/site/v2/shell').getHtml('/');
  const start = shell.indexOf('id="costHero"');
  const hero = shell.slice(start, shell.indexOf('id="heroExecutiveCard"', start));
  assert.ok(hero.includes('hero-proof-strip'));
  assert.ok(hero.includes('$49 Website Audit'));
  assert.ok(hero.includes('href="/samples"'));
  assert.ok(hero.includes('href="/witness"'));
  assert.ok(hero.includes('Fix-or-refund within 14 days'));
  assert.ok(!hero.includes('760+'), 'stale unverifiable module count removed');
});

test('duplicated witness tree delegates /api/autonomy/* (prod 404 fix)', () => {
  const routes = read('modules/witness/routes.js');
  assert.ok(routes.includes("require('../../backend/modules/autonomy-innovations').handleSite"));
});

test('guardian default collector reads real order ledger, funnel stays unmeasured', () => {
  const src = read('backend/modules/autonomy-innovations.js');
  assert.ok(src.includes('collectRealOrders'));
  assert.ok(src.includes("require('../../src/commerce/customer-portal')"));
  const ai = require('../backend/modules/autonomy-innovations');
  const input = ai.collectRealOrders();
  assert.ok(input === null || input.source === 'customer-portal-ledger');
  if (input) {
    assert.equal(typeof input.ordersPaid, 'number');
    assert.ok(!('sessions' in input), 'sessions must not be invented');
    const ev = ai.evaluateGuardian(input);
    assert.ok(['ok', 'alert', 'insufficient_data'].includes(ev.status));
  }
});

test('backend mounts autonomy innovations + starts guardian loop (/api 404 fix)', () => {
  const idx = read('backend/index.js');
  assert.ok(idx.includes("require('./modules/autonomy-innovations')"));
  assert.ok(idx.includes('_autonomyInnovations.mount(app)'));
  assert.ok(idx.includes('_autonomyInnovations.startGuardianLoop()'));
});
