'use strict';
/**
 * Signed Proof-of-Fix discoverability + derived catalog counts.
 * Verify route must be publicly documented (GET docs, llms, OpenAPI,
 * autonomous-services, witness page, DFY/Agency/Citation copy) and
 * machine-readable counts must derive from the public shelf.
 */
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.SNM_STATE_DIR = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'witness-test-'));

const shelf = require('../src/commerce/public-shelf');
const pof = require('../src/commerce/proof-of-fix');
const aspe = require('../backend/modules/autonomous-service-provisioning');
const mesh = require('../backend/modules/universal-mcp-a2a-mesh');
const instant = require('../src/commerce/instant-catalog');
const money = require('../src/commerce/money-services');

// --- Proof-of-Fix sign / verify / tamper / invalid ---
const receipt = pof.issueReceipt({
  domain: 'example.com', gapId: 'llms-txt',
  before: 'missing', after: 'present', rescanScore: 92,
});
assert.equal(pof.verifyReceipt(receipt).ok, true, 'valid receipt verifies');
assert.equal(pof.verifyReceipt({ receipt }).ok, true, 'wrapped receipt verifies');
const tampered = JSON.parse(JSON.stringify(receipt));
tampered.payload.rescanScore = 100;
assert.equal(pof.verifyReceipt(tampered).ok, false, 'tampered receipt fails');
assert.equal(pof.verifyReceipt(null).ok, false, 'invalid payload fails');
assert.equal(pof.verifyReceipt({}).ok, false, 'empty payload fails');
assert.equal(pof.issueReceipt({ domain: 'x.com', gapId: 'g', before: 'same', after: 'same', rescanScore: 1 }), null, 'unchanged evidence never signed');

// --- GET documentation payload ---
const docs = pof.verifyDocs();
assert.equal(docs.protocol, 'POF/1.0');
assert.equal(docs.method, 'POST');
assert.match(docs.verifyUrl, /\/witness\/proof-of-fix\/verify$/);
assert.ok(docs.request && docs.responses, 'docs describe request/responses');

// --- Derived counts: ASPE map == shelf, all 21 money SKUs present ---
const rows = shelf.publicShelf();
const cap = aspe.getCatalogCapabilities();
assert.equal(cap.totalMappedServices, rows.length, 'ASPE total derives from shelf');
for (const row of rows) assert.ok(cap.services[row.id], `ASPE includes ${row.id}`);
const NEW_SKUS = [
  'instant-agency-audit-5', 'instant-agency-audit-20', 'instant-agency-audit-50',
  'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
  'instant-citation-monitor-starter', 'instant-citation-monitor-growth', 'instant-citation-monitor-scale',
  'instant-hosted-agent-starter', 'instant-hosted-agent-growth', 'instant-hosted-agent-scale',
  'instant-rag-hosted-starter', 'instant-rag-hosted-growth', 'instant-rag-hosted-scale',
  'instant-brand-monitor-starter', 'instant-brand-monitor-growth', 'instant-brand-monitor-scale',
  'instant-mcp-credits-starter', 'instant-mcp-credits-growth', 'instant-mcp-credits-scale',
];
for (const id of NEW_SKUS) {
  assert.ok(cap.services[id], `ASPE includes new SKU ${id}`);
  assert.equal(cap.services[id].family, money.familyOf(id), `${id} family blueprint`);
}
assert.match(cap.proofOfFix.verifyUrl, /proof-of-fix\/verify/);
assert.equal(aspe.getStatus().mappedServicesCount, cap.totalMappedServices);

// --- A2A card + OpenAPI: derived count, no stale claims, POF path ---
const card = mesh.getAgentCard();
const cardJson = JSON.stringify(card);
assert.ok(cardJson.includes(String(rows.length)), 'agent card states derived count');
assert.ok(!/55\+/.test(cardJson), 'agent card has no stale 55+');
assert.match(cardJson, /proof-of-fix\/verify/, 'agent card links POF verify');
const openapi = mesh.getUnifiedOpenApi31();
assert.ok(openapi.paths['/witness/proof-of-fix/verify'], 'OpenAPI documents POF verify');
assert.ok(openapi.paths['/witness/proof-of-fix/verify'].get, 'OpenAPI POF GET docs');
assert.ok(openapi.paths['/witness/proof-of-fix/verify'].post, 'OpenAPI POF POST verify');
assert.ok(!/55\+/.test(JSON.stringify(openapi)), 'OpenAPI has no stale 55+');

// --- DFY / Agency / Citation product copy mentions Proof-of-Fix ---
for (const id of NEW_SKUS.slice(0, 9)) {
  const item = instant.all().find((i) => i.id === id);
  assert.ok(item && /Proof-of-Fix/.test(item.description), `${id} description mentions Proof-of-Fix`);
  assert.match(item.description, /proof-of-fix\/verify/);
}

console.log('proof-of-fix-discoverability: all assertions passed, shelf =', rows.length);
