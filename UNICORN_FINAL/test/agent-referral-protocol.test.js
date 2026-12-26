// ARP/1.0 — Agent Referral Protocol contract tests.
// Fixture-only: an in-memory stub referral engine stands in for the real
// ledger (same exported shape), so no production data is touched and no
// payout state exists here. Verifies the machine-readable manifest, agent
// registration, Ed25519-signed hash-chained receipts over ledger order,
// tamper detection, and the honest null for unknown orders.
'use strict';

const assert = require('assert');
const path = require('path');

const av = require(path.join(__dirname, '..', 'src', 'commerce', 'auto-viral'));

const REDEMPTIONS = [
  { id: 1, code: 'AGENT-FIXTURE1', referredEmail: 'buyer1@example.com', orderId: 'ord-fixture-1', amountUsd: 49, payoutUsd: 9.8, payoutStatus: 'pending', payoutBtcTxid: null, redeemedAt: '2026-12-25T00:00:00.000Z' },
  { id: 2, code: 'AGENT-FIXTURE1', referredEmail: 'buyer2@example.com', orderId: 'ord-fixture-2', amountUsd: 99, payoutUsd: 19.8, payoutStatus: 'pending', payoutBtcTxid: null, redeemedAt: '2026-12-25T01:00:00.000Z' },
];

function stubEngine() {
  return {
    ensured: [],
    ensureTrackedCode(code, opts) { this.ensured.push({ code, opts }); },
    listRedemptions() { return REDEMPTIONS.slice(); },
    redemptionByOrderId(oid) { return REDEMPTIONS.find((r) => r.orderId === oid) || null; },
  };
}

(async () => {
  // 1. Manifest: machine-readable terms, existing economics, no payout change.
  const manifest = av.buildAgentReferralManifest();
  assert.strictEqual(manifest.protocol, 'ARP/1.0');
  assert.strictEqual(manifest.terms.commissionPct, 20, 'existing 20% referral economics');
  assert.strictEqual(manifest.terms.buyerDiscountPct, 10, 'existing 10% buyer discount');
  assert.ok(/manual/i.test(manifest.terms.payout), 'payout stays manual BTC as configured');
  assert.ok(/receipts only/i.test(manifest.terms.payoutChanges), 'protocol issues receipts only');
  assert.strictEqual(manifest.endpoints.manifest.url, 'https://zeusai.pro/.well-known/agent-referral.json');
  assert.ok(manifest.mcp.tools.some((t) => t.name === 'zeus_create_referral_bounty'), 'MCP tool support declared');

  // 2. Registration: stable per-agent code tracked in the (stub) ledger.
  const eng = stubEngine();
  const reg = av.registerAgentReferral('fixture-agent-1', eng);
  assert.strictEqual(reg.protocol, 'ARP/1.0');
  assert.ok(reg.code.startsWith('AGENT-'), 'per-agent code minted: ' + reg.code);
  assert.strictEqual(reg.code, av.agentReferralCode('fixture-agent-1'), 'code is the existing agent code derivation');
  assert.strictEqual(eng.ensured.length, 1, 'code tracked via ensureTrackedCode');
  assert.ok(reg.link.includes('?ref=' + reg.code), 'referral link carries the code');

  // 3. Receipts: signed, hash-chained in ledger order.
  const r1 = av.issueAgentReferralReceipt('ord-fixture-1', eng);
  const r2 = av.issueAgentReferralReceipt('ord-fixture-2', eng);
  assert.ok(r1 && r1.issued && r1.signature, 'receipt 1 issued + signed');
  assert.ok(r2 && r2.issued && r2.signature, 'receipt 2 issued + signed');
  assert.strictEqual(r1.payload.prevHash, 'ARP/1.0-GENESIS', 'first receipt chains from genesis');
  assert.strictEqual(r2.payload.prevHash, r1.chainHash, 'second receipt chains to the first');
  assert.strictEqual(r1.payload.commissionUsd, 9.8);
  assert.strictEqual(r1.payload.commissionPct, 20);
  assert.strictEqual(r1.payload.payoutStatus, 'pending', 'payout status copied verbatim from the ledger');

  // 4. Verification: valid receipts pass; tampering fails.
  const v1 = av.verifyAgentReferralReceipt(r1, eng);
  assert.strictEqual(v1.ok, true, 'receipt 1 verifies: ' + JSON.stringify(v1));
  assert.strictEqual(v1.signatureValid, true);
  assert.strictEqual(v1.chainValid, true);
  const v2 = av.verifyAgentReferralReceipt(r2, eng);
  assert.strictEqual(v2.ok, true, 'receipt 2 verifies');
  const tampered = JSON.parse(JSON.stringify(r1));
  tampered.payload = Object.assign({}, tampered.payload, { commissionUsd: 999 });
  const vt = av.verifyAgentReferralReceipt(tampered, eng);
  assert.strictEqual(vt.ok, false, 'tampered commission is rejected');

  // 5. Honesty: no redemption -> no receipt, never fabricated.
  assert.strictEqual(av.issueAgentReferralReceipt('ord-does-not-exist', eng), null);
  assert.strictEqual(av.issueAgentReferralReceipt('', eng), null);

  console.log('agent-referral-protocol.test.js: all assertions passed');
})().catch((err) => { console.error(err); process.exit(1); });
