'use strict';

/**
 * Multi-agent coordination: discovery document, Signed Agent Work
 * Receipts (SAWR/1.0 sign/verify/tamper/hash-chain), unsigned template,
 * routing, and protocol-file presence. Honesty gates: no evidence ->
 * no receipt; failing tests -> no receipt; foreign keys never verify.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
if (!process.env.SNM_STATE_DIR) {
  process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-state-'));
}

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const read = (base, rel) => fs.readFileSync(path.join(base, rel), 'utf8');
const ac = require('../src/commerce/agent-coordination');

const evidence = {
  agent: 'finch',
  issue: 'https://github.com/ruffy80/ZeusAI/issues/1',
  pr: 'https://github.com/ruffy80/ZeusAI/pull/2',
  commit: 'ba9b057e0c5e650997f104f5df04c7d17ff2f401',
  tests: { command: 'node --test test/agent-coordination.test.js', passed: 6, failed: 0 },
  summary: 'coordination layer',
};

test('coordination discovery: roles, endpoints, rules, kill switches', () => {
  const doc = ac.coordination({});
  assert.equal(doc.ok, true);
  assert.equal(doc.protocol, 'agent-coordination/1.0');
  assert.match(doc.humanProtocol, /AGENT_COORDINATION\.md$/);
  assert.match(doc.taskBoard, /github\.com\/ruffy80\/ZeusAI\/issues$/);
  assert.equal(doc.endpoints.mcp, 'https://zeusai.pro/api/mcp');
  assert.equal(doc.endpoints.a2a, 'https://zeusai.pro/a2a');
  assert.equal(doc.endpoints.workReceiptVerify, 'https://zeusai.pro/witness/agent-work/verify');
  const ids = doc.roles.map((r) => r.id);
  assert.deepEqual(ids, ['owner', 'finch', 'antigravity', 'future-agent']);
  assert.ok(doc.rules.some((r) => /No direct pushes to main/.test(r)));
  assert.ok(doc.rules.some((r) => /No spam/.test(r)));
  assert.equal(doc.killSwitches.ownerPauseEnv, 'ZEUS_AUTONOMY_PAUSED');
  assert.equal(doc.killSwitches.ownerPaused, false);
  assert.equal(ac.coordination({ ZEUS_AUTONOMY_PAUSED: '1' }).killSwitches.ownerPaused, true);
  assert.ok(doc.killSwitches.subsystems.some((s) => s.disableEnv === 'ZEUS_GUARDIAN_DISABLED'));
  assert.equal(doc.workReceipts.protocol, 'SAWR/1.0');
});

test('oversight: Finch external checker registered, autonomy endpoints listed', () => {
  const doc = ac.coordination({});
  assert.equal(doc.endpoints.autonomyGuardianStatus, 'https://zeusai.pro/api/autonomy/guardian/status');
  assert.equal(doc.endpoints.autonomyHeartbeat, 'https://zeusai.pro/api/autonomy/heartbeat');
  assert.equal(doc.endpoints.autonomyRegistry, 'https://zeusai.pro/api/autonomy/registry');
  assert.equal(doc.endpoints.health, 'https://zeusai.pro/api/health');
  assert.equal(doc.oversight.role, 'finch-oversight');
  assert.match(doc.oversight.externalCheckerFor, /deadman_heartbeat/);
  assert.ok(doc.oversight.polls.includes('https://zeusai.pro/api/autonomy/heartbeat'));
  assert.ok(doc.oversight.neverDoes.some((n) => /kill switch/.test(n)));
  assert.ok(doc.oversight.neverDoes.some((n) => /total autonomy/.test(n)));
});

test('SAWR: sign + verify ok; wrapped form ok; fields attested', () => {
  const receipt = ac.issueWorkReceipt(evidence);
  assert.ok(receipt);
  assert.equal(receipt.algorithm, 'Ed25519');
  assert.equal(receipt.payload.protocol, 'SAWR/1.0');
  assert.equal(receipt.payload.prevHash, 'genesis');
  assert.match(receipt.payload.chainHash, /^[0-9a-f]{64}$/);
  const ok = ac.verifyWorkReceipt(receipt);
  assert.equal(ok.ok, true);
  assert.equal(ok.agent, 'finch');
  assert.equal(ok.commit, evidence.commit);
  assert.equal(ac.verifyWorkReceipt({ receipt }).ok, true);
  assert.match(ac.receiptLines(receipt).join('\n'), /Signed Agent Work Receipt/);
});

test('SAWR: tamper fails (payload edit, chain edit, foreign key)', () => {
  const receipt = ac.issueWorkReceipt(evidence);
  const tampered = JSON.parse(JSON.stringify(receipt));
  tampered.payload.agent = 'mallory';
  assert.equal(ac.verifyWorkReceipt(tampered).ok, false);
  const chainTampered = JSON.parse(JSON.stringify(receipt));
  chainTampered.payload.chainHash = '0'.repeat(64);
  assert.equal(ac.verifyWorkReceipt(chainTampered).reason, 'chain_hash_mismatch');
  // A foreign keypair signing the same payload must not verify (pinned key).
  const pair = crypto.generateKeyPairSync('ed25519');
  const signer = require('../modules/witness/signer');
  const foreign = {
    payload: receipt.payload,
    signature: crypto.sign(null, Buffer.from(signer.canonical(receipt.payload)), pair.privateKey).toString('base64'),
    pubkey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    algorithm: 'Ed25519',
  };
  assert.equal(ac.verifyWorkReceipt(foreign).reason, 'bad_signature');
  assert.equal(ac.verifyWorkReceipt(null).reason, 'missing_receipt');
  assert.equal(ac.verifyWorkReceipt({ payload: { type: 'x' } }).reason, 'wrong_type');
});

test('SAWR: hash chain links receipts; broken/reordered chain fails', () => {
  const first = ac.issueWorkReceipt(evidence);
  const second = ac.issueWorkReceipt({
    ...evidence,
    agent: 'antigravity',
    pr: 'https://github.com/ruffy80/ZeusAI/pull/3',
    prevHash: first.payload.chainHash,
  });
  assert.ok(second);
  const chain = ac.verifyChain([first, second]);
  assert.equal(chain.ok, true);
  assert.equal(chain.checked, 2);
  assert.equal(chain.head, second.payload.chainHash);
  assert.equal(ac.verifyChain([second, first]).ok, false);
  assert.equal(
    ac.verifyWorkReceipt(second, { expectedPrevHash: 'genesis' }).reason,
    'prev_hash_mismatch',
  );
  assert.equal(ac.verifyChain([]).ok, false);
});

test('SAWR honesty: no evidence / failing tests -> null + unsigned template', () => {
  assert.equal(ac.issueWorkReceipt({}), null);
  assert.equal(ac.issueWorkReceipt({ ...evidence, commit: 'not-a-sha' }), null);
  assert.equal(ac.issueWorkReceipt({ ...evidence, tests: null }), null);
  assert.equal(ac.issueWorkReceipt({
    ...evidence,
    tests: { command: 'npm test', passed: 3, failed: 1 },
  }), null);
  assert.equal(ac.issueWorkReceipt({ ...evidence, prevHash: 'bogus' }), null);
  const tpl = ac.templateLines('finch', 'coordination').join('\n');
  assert.match(tpl, /not yet issued/);
  assert.match(tpl, /No receipt is signed over unfinished/);
  const docs = ac.verifyDocs();
  assert.equal(docs.protocol, 'SAWR/1.0');
  assert.equal(docs.verifyUrl, 'https://zeusai.pro/witness/agent-work/verify');
});

test('routing: well-known discovery + verify GET/POST; other paths fall through', async () => {
  const mkRes = () => ({
    status: 0,
    body: '',
    writeHead(code) { this.status = code; },
    end(body) { this.body = body || ''; },
  });
  let res = mkRes();
  assert.equal(await ac.handle({ url: '/.well-known/agent-coordination.json', method: 'GET' }, res), true);
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(res.body).protocol, 'agent-coordination/1.0');

  res = mkRes();
  assert.equal(await ac.handle({ url: '/witness/agent-work/verify', method: 'GET' }, res), true);
  assert.equal(JSON.parse(res.body).protocol, 'SAWR/1.0');

  const receipt = ac.issueWorkReceipt(evidence);
  res = mkRes();
  assert.equal(await ac.handle(
    { url: '/witness/agent-work/verify', method: 'POST', body: { receipt } },
    res,
  ), true);
  assert.equal(JSON.parse(res.body).ok, true);

  res = mkRes();
  assert.equal(await ac.handle({ url: '/services', method: 'GET' }, res), false);
});

test('wiring: sovereign dispatcher, witness routes (both copies), llms.txt', () => {
  const sovereign = read(ROOT, 'src/site/sovereign-extensions.js');
  assert.match(sovereign, /agent-coordination'\)\.handle\(req, res\)/);
  assert.match(sovereign, /\.well-known\/agent-coordination\.json/);
  assert.match(sovereign, /Signed Agent Work Receipts \(SAWR\/1\.0\)/);
  for (const rel of ['modules/witness/routes.js', 'backend/modules/witness/routes.js']) {
    const routes = read(ROOT, rel);
    assert.match(routes, /\/witness\/agent-work\/verify/, rel);
    assert.match(routes, /\.well-known\/agent-coordination\.json/, rel);
    assert.match(routes, /src\/commerce\/agent-coordination/, rel);
  }
});

test('protocol files: AGENT_COORDINATION.md, SHARED_MEMORY, JSON mirror', () => {
  const proto = read(REPO, 'AGENT_COORDINATION.md');
  for (const needle of [
    'root authority', 'Finch agents', 'Antigravity agents', 'CLAIM agent=',
    'agent/<name>/<task>', 'No direct pushes to `main`', 'OWNER-ONLY',
    'File-ownership zones', 'HANDOFF', 'STATUS agent=', 'ZEUS_AUTONOMY_PAUSED',
    'SAWR/1.0', 'No spam',
  ]) {
    assert.ok(proto.includes(needle), 'AGENT_COORDINATION.md missing: ' + needle);
  }
  const memory = read(REPO, 'docs/agents/SHARED_MEMORY.md');
  assert.match(memory, /Append-only/);
  assert.match(memory, /agent=finch/);
  const mirror = JSON.parse(read(REPO, 'docs/agents/agent-coordination.json'));
  assert.equal(mirror.protocol, 'agent-coordination/1.0');
  assert.equal(mirror.endpoints.mcp, 'https://zeusai.pro/api/mcp');
  assert.equal(mirror.workReceipts.verifyUrl, 'https://zeusai.pro/witness/agent-work/verify');
  assert.equal(mirror.oversight.role, 'finch-oversight');
  assert.equal(mirror.endpoints.autonomyHeartbeat, 'https://zeusai.pro/api/autonomy/heartbeat');
  assert.ok(proto.includes('Finch external oversight'), 'AGENT_COORDINATION.md missing oversight section');
});
