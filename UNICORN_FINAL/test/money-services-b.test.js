'use strict';
/**
 * PR-B money services: Hosted Agent Runtime, RAG Chatbot Hosted,
 * Brand Impersonation & Phishing Monitor, MCP API Paid Credits,
 * plus Signed Proof-of-Fix Receipts (Ed25519) wired into DFY/agency/
 * citation deliverables.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
if (!process.env.SNM_STATE_DIR) {
  process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pof-state-'));
}

const instant = require('../src/commerce/instant-catalog');
const shelf = require('../src/commerce/public-shelf');
const samples = require('../src/commerce/public-samples');
const buyability = require('../src/commerce/commerce-buyability');
const money = require('../src/commerce/money-services');
const shelfDelivery = require('../src/commerce/shelf-delivery');
const negotiator = require('../backend/modules/priceNegotiator');
const integrity = require('../src/commerce/service-integrity');
const pof = require('../src/commerce/proof-of-fix');
const brand = require('../src/commerce/brand-impersonation');
const credits = require('../src/commerce/mcp-credits');

const EXPECTED = {
  'instant-hosted-agent-starter': { priceUSD: 149, billing: 'monthly', sample: 'hosted-agent-runtime' },
  'instant-hosted-agent-growth': { priceUSD: 399, billing: 'monthly', sample: 'hosted-agent-runtime' },
  'instant-hosted-agent-scale': { priceUSD: 1299, billing: 'monthly', sample: 'hosted-agent-runtime' },
  'instant-rag-hosted-starter': { priceUSD: 149, billing: 'monthly', sample: 'rag-hosted' },
  'instant-rag-hosted-growth': { priceUSD: 299, billing: 'monthly', sample: 'rag-hosted' },
  'instant-rag-hosted-scale': { priceUSD: 499, billing: 'monthly', sample: 'rag-hosted' },
  'instant-brand-monitor-starter': { priceUSD: 349, billing: 'monthly', sample: 'brand-impersonation-monitor' },
  'instant-brand-monitor-growth': { priceUSD: 699, billing: 'monthly', sample: 'brand-impersonation-monitor' },
  'instant-brand-monitor-scale': { priceUSD: 1299, billing: 'monthly', sample: 'brand-impersonation-monitor' },
  'instant-mcp-credits-starter': { priceUSD: 49, billing: null, sample: 'mcp-api-credits' },
  'instant-mcp-credits-growth': { priceUSD: 149, billing: null, sample: 'mcp-api-credits' },
  'instant-mcp-credits-scale': { priceUSD: 499, billing: null, sample: 'mcp-api-credits' },
};
const IDS = Object.keys(EXPECTED);
const receipt = { id: 'order-test-b1', amountUsd: 299 };

// 1) Catalog + shelf + BTC payable + sample + proofFor, per SKU.
const shelfRows = shelf.publicShelf();
for (const id of IDS) {
  const rows = instant.all().filter((r) => r.id === id);
  assert.equal(rows.length, 1, id + ' exactly one catalog record');
  assert.equal(rows[0].priceUSD, EXPECTED[id].priceUSD, id + ' price');
  assert.equal(rows[0].billing || null, EXPECTED[id].billing, id + ' billing');
  assert.ok(rows[0].description.includes('$' + EXPECTED[id].priceUSD) || rows[0].description.includes('$' + EXPECTED[id].priceUSD.toLocaleString('en-US')), id + ' description states price');
  assert.ok(rows[0].inputs.some((f) => f.key === 'email'), id + ' delivery email intake');
  const row = shelfRows.find((r) => r.id === id);
  assert.ok(row, id + ' on public shelf');
  assert.equal(row.priceFloorUsd, EXPECTED[id].priceUSD, id + ' shelf floor');
  assert.equal(row.priceBtcPayUsd, Math.round(Math.round(row.priceUsd * 100) * 90 / 100) / 100, id + ' BTC payable = price -10%');
  assert.ok(row.priceBtc > 0 && row.priceBtc < row.listPriceBtc, id + ' priceBtc discounted');
  assert.equal(row.buyable, true, id + ' buyable');
  assert.equal(buyability.assessBuyability(row).buyable, true, id + ' buyability gate');
  const quote = negotiator.getPriceSync(id, { btcRate: 50000 });
  assert.equal(quote.listUsd, EXPECTED[id].priceUSD, id + ' quote list');
  assert.equal(quote.btc, (quote.btcPayUsd / 50000).toFixed(8), id + ' quote BTC payable');
  assert.equal(samples.sampleCategoryForSku(id, EXPECTED[id].priceUSD), EXPECTED[id].sample, id + ' sample category');
  const sample = samples.sampleForSku(id, EXPECTED[id].priceUSD);
  assert.ok(sample && sample.text.includes('SAMPLE') && sample.text.includes(sample.date), id + ' sample labelled+dated');
  assert.ok(sample.text.includes('Fix-or-refund within 14 days'), id + ' sample refund line');
  assert.equal(row.sampleUrl, '/samples/' + EXPECTED[id].sample, id + ' shelf sampleUrl');
  const proof = integrity.proofFor(id);
  assert.deepEqual(proof.failures, [], id + ' service-integrity failures');
  assert.equal(proof.pass, true, id + ' service-integrity proof');
  assert.ok(shelfDelivery.sectionsFor(id).length >= 3, id + ' deliverable sections');
}

// Intake specifics, no secrets.
const ragInputs = instant.byId('instant-rag-hosted-growth').inputs.map((f) => f.key);
assert.ok(ragInputs.includes('corpusSource') && ragInputs.includes('evalQuestions'), 'rag intake');
assert.ok(!ragInputs.some((k) => /password|credential|api[-_]?key|secret/i.test(k)), 'rag never collects secrets');

// 2) Generators.
const agent = money.write('instant-hosted-agent-growth', [
  'agentName: Support Agent', 'useCase: triage tickets', 'toolsAllowlist: website_audit, llms_txt_generate',
], receipt);
assert.ok(agent.includes('Runtime workspace config') && agent.includes('"runsPerMonth": 1000'), 'agent config+limits');
assert.ok(agent.includes('Run log') && agent.includes('HAGENT/1.0'), 'agent run log + automated supervision label');
assert.ok(agent.includes('Fix-or-refund within 14 days'), 'agent refund line');

const rag = money.write('instant-rag-hosted-growth', [
  'corpusSource: https://example.com/docs', 'evalQuestions: how do refunds work, pricing plans',
], receipt);
assert.ok(rag.includes('Corpus intake') && rag.includes('Eval report'), 'rag sections');
assert.ok(rag.includes('not yet measured') && rag.includes('No secrets'), 'rag honesty');
assert.ok(rag.includes('$1,499'), 'rag add-on setup referenced');
const ragEval = money.write('instant-rag-hosted-starter', ['corpusSource: https://example.com/docs'], receipt, {
  evalRows: [
    { question: 'refunds?', grounded: true, citations: ['https://example.com/refund'] },
    { question: 'unknown?', grounded: false, citations: [] },
  ],
});
assert.ok(ragEval.includes('Unanswered / ungrounded: 1 of 2'), 'rag eval unanswered counted');

const variants = brand.variantsFor('example-brand.com', { max: 200 });
const kinds = new Set(variants.map((v) => v.kind));
for (const k of ['tld-swap', 'keyword-append', 'homoglyph', 'hyphen']) assert.ok(kinds.has(k), 'variant kind ' + k);
assert.ok(variants.some((v) => v.domain === 'example-brand-login.com'), 'keyword variant generated');
assert.ok(!variants.some((v) => v.domain === 'example-brand.com'), 'brand domain itself excluded');

const brandReport = money.write('instant-brand-monitor-growth', [
  'brandName: Example', 'brandDomains: example-brand.com', 'keywords: login, secure',
], receipt, {
  presence: {
    'example-brand-login.com': { present: true, httpStatus: 200, checkedAt: '2026-12-20T00:00:00.000Z' },
  },
});
assert.ok(brandReport.includes('Typosquat variants checked') && brandReport.includes('Presence alerts'), 'brand sections');
assert.ok(brandReport.includes('example-brand-login.com') && brandReport.includes('| 200 |'), 'brand alert row');
assert.ok(/No takedown is claimed/.test(brandReport), 'brand no takedown claim');
assert.ok(/never fetched/.test(brandReport), 'brand no phishing content fetch');

const creditPack = money.write('instant-mcp-credits-growth', [
  'mcpClient: Cursor', 'useCase: bulk audits',
], receipt);
assert.ok(creditPack.includes('"creditsGranted": 2000') && creditPack.includes('Credit costs'), 'credits account+costs');
assert.ok(creditPack.includes('https://zeusai.pro/api/mcp') && creditPack.includes('remain free'), 'credits endpoint + free tier');
assert.ok(/founding-assisted/.test(creditPack), 'credits honest activation label');

// Metering counter: costs, idempotent debit, insufficient refusal.
assert.equal(credits.costOf('bulk_audit_per_domain', 10), 100, 'bulk cost');
assert.equal(credits.costOf('single_audit', 5), 0, 'free tool cost');
const account = credits.createAccount('instant-mcp-credits-starter', 'order-x');
assert.equal(account.balance, 500, 'opening balance');
const d1 = credits.debit(account, 'competitor_duel', 1, 'op-1');
assert.equal(d1.ok, true); assert.equal(account.balance, 485, 'debit applied');
const d2 = credits.debit(account, 'competitor_duel', 1, 'op-1');
assert.equal(d2.duplicate, true); assert.equal(account.balance, 485, 'idempotent replay');
assert.equal(credits.debit(account, 'bulk_audit_per_domain', 100, 'op-2').ok, false, 'insufficient refused');

// Presence check structure with injected resolver/head (no body fetch).
(async () => {
  const hit = await brand.checkPresence('example-brand-login.com', {
    resolve: async () => ['203.0.113.7'],
    head: async () => ({ status: 200 }),
  });
  assert.equal(hit.present, true); assert.equal(hit.httpStatus, 200, 'presence signals only');
  const miss = await brand.checkPresence('nope.example', {
    resolve: async () => { throw new Error('NXDOMAIN'); },
  });
  assert.equal(miss.present, false, 'absent variant');

  // 3) Signed Proof-of-Fix Receipts: roundtrip, tamper, fields.
  const signed = pof.issueReceipt({
    domain: 'client-one.com', gapId: 'llms_txt_present',
    before: { id: 'llms_txt_present', pass: false },
    after: { id: 'llms_txt_present', pass: true },
    rescanScore: 82, orderId: 'order-test-b1', serviceId: 'instant-dfy-fix-growth',
  });
  assert.ok(signed && signed.signature && signed.pubkey, 'receipt signed');
  assert.equal(signed.payload.domain, 'client-one.com', 'receipt domain');
  assert.equal(signed.payload.gapId, 'llms_txt_present', 'receipt gap');
  assert.ok(signed.payload.beforeHash !== signed.payload.afterHash, 'evidence hashes differ');
  assert.equal(signed.payload.rescanScore, 82, 'receipt rescan score');
  assert.equal(pof.verifyReceipt(signed).ok, true, 'verify roundtrip');
  const tampered = JSON.parse(JSON.stringify(signed));
  tampered.payload.rescanScore = 100;
  assert.equal(pof.verifyReceipt(tampered).ok, false, 'tamper detected');
  assert.equal(pof.issueReceipt({ domain: 'x.com', gapId: 'g' }), null, 'no evidence, no receipt');

  // Wired into DFY: rescan flipping a gap issues a verifiable receipt;
  // without a rescan the deliverable carries the unsigned template.
  const fakeAudit = {
    host: 'client-one.com', score: 58,
    checks: [{ id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: false, fix: 'Publish /llms.txt' }],
    detectedGaps: [{ id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', fix: 'Publish /llms.txt' }],
  };
  const rescan = {
    host: 'client-one.com', score: 82,
    checks: [{ id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: true }],
  };
  const dfy = money.write('instant-dfy-fix-growth', ['domain: client-one.com'], receipt, {
    audits: { 'client-one.com': fakeAudit }, rescans: { 'client-one.com': rescan },
  });
  assert.ok(dfy.includes('Signed Proof-of-Fix Receipt (Ed25519'), 'dfy signed receipt issued');
  const block = dfy.match(/```json\n(\{[\s\S]*?\})\n```/);
  assert.ok(block, 'dfy receipt json block');
  assert.equal(pof.verifyReceipt(JSON.parse(block[1])).ok, true, 'dfy receipt verifies');
  const dfyNoRescan = money.write('instant-dfy-fix-growth', ['domain: client-one.com'], receipt, {
    audits: { 'client-one.com': fakeAudit },
  });
  assert.ok(dfyNoRescan.includes('not yet issued'), 'dfy unsigned template before rescan');
  assert.ok(!dfyNoRescan.includes('"signature"'), 'no fake signature');

  // Advisor lanes find the new services.
  const advice = shelf.advise('brand impersonation phishing monitor for typosquat domains');
  assert.ok(advice.primary && advice.primary.id.startsWith('instant-brand-monitor-'), 'brand lane');
  const advice2 = shelf.advise('mcp credits for bulk audit api usage');
  assert.ok(advice2.primary && advice2.primary.id.startsWith('instant-mcp-credits-'), 'mcp credits lane');

  console.log('money-services-b.test.js ok —', IDS.length, 'SKUs, shelf rows', shelfRows.length);
})().catch((err) => { console.error(err); process.exit(1); });
