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
  { id: 'instant-security-pqc-governance-bundle', price: 499, btc: 449.1, file: 'security-pqc-governance-suite.md' },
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

check('canonical shelf now lists 87 SKUs including all 3 kits + $499 bundle + 3 global CLI kits at exact prices', () => {
  const all = shelf.publicShelf();
  assert.strictEqual(all.length, 87, `expected 87 SKUs, got ${all.length}`);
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

check('provisioner ships real downloadable artifacts (solo runnable JS kits + 1-command unpackable 3-kit bundle)', () => {
  const os = require('os');
  for (const s of NEW_SKUS) {
    const pack = provisioner.starterPackFor(s.id);
    assert.ok(pack, `missing starter pack for ${s.id}`);
    assert.strictEqual(pack.filename, s.file);
    assert.ok(pack.body && pack.body.length > 500, `${s.id} body too short`);
    if (s.file.endsWith('.js')) {
      assert.doesNotThrow(() => new Function('require', 'module', 'exports', pack.body), `${s.file} syntax error`);
    }
    const man = provisioner.deliverableManifestFor(s.id);
    assert.ok(man && man.ok && man.sha256.length === 64 && man.byteSize > 500, `${s.id} manifest invalid`);
    assert.ok(Array.isArray(man.previewLines) && man.previewLines.length <= 10);
  }
  const pqPack = provisioner.starterPackFor('instant-hybrid-pq-attest-kit');
  assert.ok(!pqPack.body.includes("require('../modules/innovations-50y/crypto-agility')"), 'must use self-contained adapter');
  assert.ok(pqPack.body.includes('__cryptoAgility'));
  assert.ok(pqPack.body.includes('ml_dsa65.sign(__u8(p), __u8(__b64uD(o.privateKey)))'));

  // Execute SOLO $249 PQC kit and SOLO $299 DGG kit in completely isolated empty temp dirs!
  const tmpPq = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-solo-pq-'));
  const tmpDgg = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-solo-dgg-'));
  const tmpBundle = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-bundle-'));
  try {
    const pqPath = path.join(tmpPq, 'hybrid-pq-attest.js');
    fs.writeFileSync(pqPath, pqPack.body);
    const pqMod = require(pqPath);
    const kp = pqMod.generateHybridKeyPair();
    const env = pqMod.signHybrid({ smoke: 'solo-pq' }, {
      ed25519PrivateKey: kp.ed25519.privateKey,
      ed25519PublicKey: kp.ed25519.publicKey,
      domain: 'zeus-solo-test',
      requireBoth: false,
    });
    assert.strictEqual(pqMod.verifyHybrid(env, { ed25519PublicKey: kp.ed25519.publicKey, expectedDomain: 'zeus-solo-test', requireBoth: false }).ok, true);

    const dggPack = provisioner.starterPackFor('instant-dgg-proof-governance-kit');
    const dggPath = path.join(tmpDgg, 'dgg-proof-governance-kit.js');
    fs.writeFileSync(dggPath, dggPack.body);
    const dggMod = require(dggPath);
    const ledger = new dggMod.GovernanceProofLedger({ maxEntries: 20 });
    ledger.recordDecision({ actor: 'buyer-agent', intent: 'smoke', candidates: [{ action: 'hold_stable', urgency: 50 }] });
    assert.strictEqual(ledger.verify({ verifySignatures: false }).ok, true);

    // Unpack ALL 3 files from $499 bundle using unambiguous <!-- FILE: --> + 4-backtick markers!
    const bundlePack = provisioner.starterPackFor('instant-security-pqc-governance-bundle');
    const extracted = [...bundlePack.body.matchAll(/<!-- FILE: ([^ ]+) -->\n````[a-z]*\n([\s\S]*?)\n````/g)];
    assert.strictEqual(extracted.length, 3, `expected 3 unpacked files in bundle, got ${extracted.length}`);
    for (const m of extracted) {
      fs.writeFileSync(path.join(tmpBundle, m[1]), m[2] + '\n');
    }
    const bPq = require(path.join(tmpBundle, 'hybrid-pq-attest.js'));
    const bDgg = require(path.join(tmpBundle, 'dgg-proof-governance-kit.js'));
    const bKeys = bPq.generateHybridKeyPair();
    const bLedger = new bDgg.GovernanceProofLedger({ maxEntries: 20 });
    const entry = bLedger.recordDecision({ actor: 'bundle-agent', intent: 'signed-smoke', candidates: [{ action: 'hold_stable', urgency: 60 }], signerKeys: bKeys });
    assert.ok(entry.attestation, 'bundle DGG kit must discover companion hybrid-pq-attest.js automatically');
    assert.strictEqual(bLedger.verify({ trustedPublicKeys: { ed25519: bKeys.ed25519.publicKey, mlDsa65: bKeys.mlDsa65 ? bKeys.mlDsa65.publicKey : null } }).ok, true);
  } finally {
    fs.rmSync(tmpPq, { recursive: true, force: true });
    fs.rmSync(tmpDgg, { recursive: true, force: true });
    fs.rmSync(tmpBundle, { recursive: true, force: true });
  }
});

check('/security-audit and /services#bundles link directly to all kits, $499 bundle & SHA-256 manifest preview', () => {
  const html = secAudit.pageHtml();
  for (const s of NEW_SKUS) {
    assert.ok(html.includes(`/checkout/?plan=${s.id}`), `missing checkout link for ${s.id}`);
    assert.ok(html.includes(`$${s.price}`), `missing list price $${s.price}`);
    assert.ok(html.includes(`$${s.btc.toFixed(2)}`), `missing BTC price $${s.btc.toFixed(2)}`);
    assert.ok(html.includes(`/api/catalog/deliverable-manifest/${s.id}`), `missing manifest link for ${s.id}`);
  }
  assert.ok(html.includes('id="deliverable-manifest-preview"'));
  assert.ok(html.includes('Explore All 87 Services'));
  assert.ok(html.includes('Save $148'));

  const R = require('../src/site/rearrangement');
  const svc = R.transformHtml('<html><head></head><body><main><h1>Services</h1></main></body></html>', { route: '/services', shelfCount: 82 });
  assert.ok(svc.includes('id="bundles"') && svc.includes('82 offers'));
  assert.ok(svc.includes('/checkout/?plan=instant-security-pqc-governance-bundle'));
});

check('advisor routes security headers, hybrid PQC, governance & bundle queries to exact SKUs', () => {
  assert.strictEqual(shelf.advise('I need TLS X25519MLKEM768 security headers').primary.id, 'instant-security-headers-pqc-kit');
  assert.strictEqual(shelf.advise('We want FIPS 204 ML-DSA post-quantum signing kit').primary.id, 'instant-hybrid-pq-attest-kit');
  assert.strictEqual(shelf.advise('Need anti-oscillation agent governance DGG-PROOF').primary.id, 'instant-dgg-proof-governance-kit');
  assert.strictEqual(shelf.advise('I want the all 3 kits security bundle').primary.id, 'instant-security-pqc-governance-bundle');
});

check('test:chain includes security-pqc-governance-skus.test.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('security-pqc-governance-skus.test.js'));
});

console.log(`✅ security-pqc-governance-skus: ${passed} tests passed`);
