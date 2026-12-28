'use strict';

// WP-048: RFC 8785 (JCS) + Ed25519 JWS (EdDSA) Agent Card signer & verifier tests.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-wp048-'));
process.env.SNM_STATE_DIR = tmpDir;

const jws = require('../backend/lib/jws-card-signer');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');

async function run() {
  // 1. RFC 8785 JCS canonicalization: UTF-16 key order, -0 -> 0, undefined omitted, NaN rejected
  const canon = jws.canonicalizeJcs({
    b: [1, -0, true, null, { z: 'x', a: 'y', skip: undefined }],
    a: 2,
    skipTop: undefined,
  });
  assert.equal(canon, '{"a":2,"b":[1,0,true,null,{"a":"y","z":"x"}]}');
  assert.throws(() => jws.canonicalizeJcs({ bad: NaN }), /jcs_non_finite_number/);
  assert.throws(() => jws.canonicalizeJcs({ bad: Infinity }), /jcs_non_finite_number/);
  assert.throws(() => jws.canonicalizeJcs([undefined]), /jcs_invalid_array_element/);
  console.log('PASS [1/5] RFC 8785 JCS canonicalization & edge-case guards');

  // 2. signCardJws + verifyCardJws roundtrip with real Agent Card v2
  const pair = crypto.generateKeyPairSync('ed25519');
  const pubB64 = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const foreign = crypto.generateKeyPairSync('ed25519');
  const foreignPubB64 = foreign.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

  const card = umap.getAgentCard();
  const sig = jws.signCardJws(card, pair.privateKey);
  assert.ok(sig.protected && sig.signature && sig.header);
  assert.equal(sig.header.canonicalization, 'RFC8785');
  assert.equal(sig.header.jwk_url, 'https://zeusai.pro/witness.json');

  const signedCard = { ...card, signatures: [sig] };
  const ok = jws.verifyCardJws(signedCard, sig, [pubB64]);
  assert.equal(ok.ok, true);
  assert.equal(ok.alg, 'EdDSA');
  assert.equal(ok.canonicalization, 'RFC8785');
  console.log('PASS [2/5] EdDSA JWS sign + verify roundtrip over live Agent Card v2');

  // 3. Tamper detection: card mutation, key mismatch, alg downgrade
  const tamperedCard = { ...signedCard, name: 'Mallory Fake Agent' };
  assert.equal(jws.verifyCardJws(tamperedCard, sig, [pubB64]).ok, false);
  assert.equal(jws.verifyCardJws(signedCard, sig, [foreignPubB64]).ok, false);
  assert.equal(jws.verifyCardJws(signedCard, sig, []).reason, 'no_trusted_keys');
  const algNone = {
    ...sig,
    protected: jws.b64uEncode(Buffer.from(JSON.stringify({ alg: 'none', typ: 'JOSE' }))),
  };
  assert.equal(jws.verifyCardJws(signedCard, algNone, [pubB64]).reason, 'unsupported_alg');
  // Reordered keys still verify identically because of RFC 8785 JCS!
  const reordered = {};
  for (const k of Object.keys(signedCard).reverse()) reordered[k] = signedCard[k];
  assert.equal(jws.verifyCardJws(reordered, sig, [pubB64]).ok, true);
  console.log('PASS [3/5] tamper, foreign key, alg=none rejected; reordered keys verify');

  // 4. Read-path safety: when witness key does not exist yet, signAgentCardIfKeyExists returns null without creating files
  assert.equal(jws.signAgentCardIfKeyExists(card), null);
  assert.deepEqual(fs.readdirSync(tmpDir), []);
  console.log('PASS [4/5] signAgentCardIfKeyExists creates zero files when key absent');

  // 5. Sovereign verify endpoint GET/POST roundtrip with initialized witness key
  const signer = require('../modules/witness/signer');
  const witnessPub = signer.publicKeyBase64();
  const signedByWitness = jws.withCardSignature(card);
  assert.ok(Array.isArray(signedByWitness.signatures) && signedByWitness.signatures.length === 1);
  assert.equal(jws.verifyCardJws(signedByWitness, signedByWitness.signatures[0], [witnessPub]).ok, true);

  const sovereign = require('../src/site/sovereign-extensions');
  async function callSovereign(method, url, body) {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = {};
    req.socket = { remoteAddress: '203.0.113.7' };
    const res = new EventEmitter();
    res.headers = {};
    res.setHeader = (k, v) => { res.headers[k] = v; };
    res.getHeader = (k) => res.headers[k];
    const done = new Promise((resolve) => {
      res.writeHead = (code, headers) => { res.statusCode = code; res.headers = { ...res.headers, ...(headers || {}) }; };
      res.end = (chunk) => resolve({ statusCode: res.statusCode, headers: res.headers, body: chunk ? String(chunk) : '' });
    });
    const hp = sovereign.handle(req, res, {});
    if (body !== undefined) {
      setImmediate(() => {
        req.emit('data', Buffer.from(body));
        req.emit('end');
      });
    }
    const [handled, out] = await Promise.all([hp, done]);
    assert.equal(handled, true);
    return out;
  }

  const getDocs = await callSovereign('GET', '/witness/agent-card/verify');
  assert.equal(getDocs.statusCode, 200);
  assert.equal(JSON.parse(getDocs.body).algorithm, 'EdDSA');

  const postVerify = await callSovereign('POST', '/witness/agent-card/verify', JSON.stringify({ card: signedByWitness }));
  assert.equal(postVerify.statusCode, 200);
  assert.equal(JSON.parse(postVerify.body).ok, true);

  const servedCard = await callSovereign('GET', '/.well-known/agent-card.json');
  assert.equal(servedCard.statusCode, 200);
  assert.equal(JSON.parse(servedCard.body).signatures.length, 1);
  console.log('PASS [5/6] sovereign GET/POST /witness/agent-card/verify + signed /.well-known/agent-card.json');

  // 6. Backend parity + llms.txt wiring
  const backendSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
  assert.ok(backendSrc.includes("require('./lib/jws-card-signer')"), 'backend/index.js loads jws-card-signer');
  assert.ok(backendSrc.includes('jwsSigner.withCardSignature(umap.getAgentCard())'), 'backend/index.js signs agent-card route');
  const sovereignSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-extensions.js'), 'utf8');
  assert.ok(sovereignSrc.includes('/witness/agent-card/verify'), 'llms.txt advertises WP-048 JWS verify URL');
  assert.ok(sovereignSrc.includes('/api/audit/agent-simulation'), 'llms.txt advertises ATS/1.0');
  assert.ok(sovereignSrc.includes('/api/gtm/catalog-matrix'), 'llms.txt advertises PGM/1.0');
  console.log('PASS [6/6] backend/index.js JWS parity + llms.txt discovery wiring');

  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  console.log('ALL WP-048 JWS CARD SIGNER TESTS PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
