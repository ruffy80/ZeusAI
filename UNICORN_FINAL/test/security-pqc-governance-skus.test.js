'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const shelf = require('../src/commerce/public-shelf');
const mapping = require('../src/commerce/buyable-mapping');
const floors = require('../src/commerce/pricing-floors');
const provisioner = require('../src/commerce/provisioner');
const secAudit = require('../src/site/security-audit-public');

const NEW_SKUS = [
  { id: 'instant-security-headers-pqc-kit', price: 99, btc: 89.1, file: 'security-headers-pqc-hardening-kit.md' },
  { id: 'instant-hybrid-pq-attest-kit', price: 249, btc: 224.1, file: 'hybrid-pq-attest-kit.js' },
  { id: 'instant-dgg-proof-governance-kit', price: 299, btc: 269.1, file: 'dgg-proof-governance-kit.js' },
];

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

check('canonical shelf now lists 81 SKUs including all 3 new kits at exact prices', () => {
  const all = shelf.publicShelf();
  assert.strictEqual(all.length, 81, `expected 81 SKUs, got ${all.length}`);
  for (const s of NEW_SKUS) {
    const item = shelf.byId(s.id);
    assert.ok(item, `missing SKU ${s.id}`);
    assert.strictEqual(item.priceUsd, s.price, `${s.id} list price`);
    assert.strictEqual(item.priceBtcPayUsd, s.btc, `${s.id} BTC -10% price`);
    assert.strictEqual(item.buyable, true, `${s.id} must be buyable`);
    const floor = floors.floorFor({ id: s.id, tier: item.tier }, s.price);
    assert.ok(s.btc >= floor, `${s.id} BTC price ${s.btc} must be >= floor ${floor}`);
    const mapped = mapping.forSku(s.id);
    assert.ok(mapped && mapped.cluster === 'instant-security', `${s.id} mapped to instant-security`);
  }
});

check('provisioner ships real downloadable artifacts (including valid runnable JS kits)', () => {
  for (const s of NEW_SKUS) {
    const pack = provisioner.starterPackFor(s.id);
    assert.ok(pack, `missing starter pack for ${s.id}`);
    assert.strictEqual(pack.filename, s.file);
    assert.ok(pack.body && pack.body.length > 500, `${s.id} body too short`);
    if (s.file.endsWith('.js')) {
      // Must parse as valid JS with zero syntax errors.
      assert.doesNotThrow(() => new Function('require', 'module', 'exports', pack.body), `${s.file} syntax error`);
    }
  }
  const pqPack = provisioner.starterPackFor('instant-hybrid-pq-attest-kit');
  assert.ok(!pqPack.body.includes("require('../modules/innovations-50y/crypto-agility')"), 'must use self-contained adapter');
  assert.ok(pqPack.body.includes('__cryptoAgility'));
  assert.ok(pqPack.body.includes('ml_dsa65.sign(__u8(p), __u8(__b64uD(o.privateKey)))'));
});

check('/security-audit page links directly to all 3 new kit checkouts with exact prices', () => {
  const html = secAudit.pageHtml();
  for (const s of NEW_SKUS) {
    assert.ok(html.includes(`/checkout/?plan=${s.id}`), `missing checkout link for ${s.id}`);
    assert.ok(html.includes(`$${s.price}`), `missing list price $${s.price}`);
    assert.ok(html.includes(`$${s.btc.toFixed(2)}`), `missing BTC price $${s.btc.toFixed(2)}`);
  }
  assert.ok(html.includes('Explore All 81 Services'));
});

check('advisor routes security headers, hybrid PQC, and governance queries to new SKUs', () => {
  assert.strictEqual(shelf.advise('I need TLS X25519MLKEM768 security headers').primary.id, 'instant-security-headers-pqc-kit');
  assert.strictEqual(shelf.advise('We want FIPS 204 ML-DSA post-quantum signing kit').primary.id, 'instant-hybrid-pq-attest-kit');
  assert.strictEqual(shelf.advise('Need anti-oscillation agent governance DGG-PROOF').primary.id, 'instant-dgg-proof-governance-kit');
});

check('test:chain includes security-pqc-governance-skus.test.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('security-pqc-governance-skus.test.js'));
});

console.log(`✅ security-pqc-governance-skus: ${passed} tests passed`);
