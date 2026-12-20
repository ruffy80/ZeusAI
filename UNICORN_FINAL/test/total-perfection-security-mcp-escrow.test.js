'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Keep test orders and capacity signals independent of the host and earlier
// suites. The pressure gate is exercised with a blocked fixture below.
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'unicorn-test-orders-'));
process.env.COMMERCE_DATA_DIR = sandbox;
process.env.COMMERCE_PRESSURE_FILE = path.join(sandbox, 'pressure.json');
const capacity = blocked => fs.writeFileSync(process.env.COMMERCE_PRESSURE_FILE,
  JSON.stringify({ commerceBlocked: blocked, diskUsedPct: blocked ? 99 : 30 }));
capacity(false);
process.once('exit', () => fs.rmSync(sandbox, { recursive: true, force: true }));

const usc = require('../backend/modules/unicorn-sovereign-catalog');
const commerce = require('../src/site/sovereign-commerce');
const apel = require('../backend/modules/agent-prepaid-escrow');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');
const aoso = require('../backend/modules/autonomous-organism-orchestrator');

test('checkout still refuses orders under disk pressure', async () => {
  capacity(true);
  try {
    const result = await commerce.createOrder({}, { serviceId: 'academy:pro', amountUsd: 1 });
    assert.equal(result.error, 'commerce_paused');
    assert.equal(result.status, 503);
  } finally { capacity(false); }
});

test('P0 Security: client-side $1.00 price tampering is blocked on unicorn:* & academy:* SKUs', async () => {
  const tamperedUnicorn = await commerce.createOrder({}, {
    serviceId: 'unicorn:sovereign-multi-rail-commerce',
    amountUsd: 1,
    qty: 1,
    email: 'attacker@example.com',
  });
  const o1 = tamperedUnicorn.order || tamperedUnicorn;
  assert.equal(o1.subtotal_fiat, 599, 'Must enforce canonical $599 price, never client $1');

  const tamperedAcademy = await commerce.createOrder({}, {
    serviceId: 'academy:pro',
    amountUsd: 1,
    qty: 1,
    email: 'attacker@example.com',
  });
  const o2 = tamperedAcademy.order || tamperedAcademy;
  assert.equal(o2.subtotal_fiat, 99, 'Must enforce canonical $99 price, never client $1');

  // Explicit BTC rail on unicorn:* gives promised -10% BTC discount
  const btcOrderRaw = await commerce.createOrder({}, {
    serviceId: 'unicorn:witness-notary-api',
    amountUsd: 1,
    rail: 'btc',
    qty: 1,
    email: 'honest-btc@example.com',
  });
  const o3 = btcOrderRaw.order || btcOrderRaw;
  assert.equal(o3.subtotal_fiat, 71.1, 'BTC rail gets exact 10% off canonical $79 = $71.10');
});

test('HMAC-sealed unified 76-SKU bundleToken locks price, populates meta.bundleIds & rejects tampering', async () => {
  const quote = usc.quoteAutonomousBundle([
    'unicorn:witness-notary-api',
    'fintech-os',
  ]);
  assert.equal(quote.ok, true);
  assert.equal(quote.itemCount, 2);
  assert.equal(quote.synergyDiscountPct, 15);
  assert.ok(quote.bundleToken, 'Multi-item bundle must emit HMAC bundleToken');

  // Tampered or missing bundleToken is rejected with 400
  const bad = await commerce.createOrder({}, {
    serviceId: quote.bundleSku,
    amountUsd: 1,
    bundleToken: 'tampered.token',
  });
  assert.equal(bad.error, 'invalid_bundle_token');
  assert.equal(bad.status, 400);

  // Valid bundleToken locks exact server-signed total and binds meta.bundleIds for ASPE
  const okRaw = await commerce.createOrder({}, {
    serviceId: quote.bundleSku,
    amountUsd: 1,
    bundleToken: quote.bundleToken,
    email: 'bundle-buyer@example.com',
  });
  const okOrder = okRaw.order || okRaw;
  assert.equal(okOrder.subtotal_fiat, quote.finalUsd);
  assert.deepEqual(okOrder.meta.bundleIds, quote.bundleIds);
});

test('APEL/1.0 Agent Prepaid Escrow mints zai_m2m_* key, deducts atomically, issues signed receipts & enforces 402', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'apel-test-'));
  const ledgerFile = path.join(tmpDir, 'ledger.json');
  try {
    const minted = apel.mintOrCreditAccount({ agentName: 'claude-swarm-1', creditUsd: 0.07 }, { ledgerFile });
    assert.equal(minted.ok, true);
    assert.ok(minted.apiKey.startsWith('zai_m2m_'));
    assert.equal(minted.balanceUsd, 0.07);

    const c1 = await apel.executeMeteredCall({ apiKey: minted.apiKey, tool: 'catalog_query' }, { ledgerFile });
    assert.equal(c1.ok, true);
    assert.equal(c1.receipt.costUsd, 0.01);
    assert.equal(c1.receipt.remainingBalanceUsd, 0.06);
    assert.ok(c1.output.count >= 76);

    const c2 = await apel.executeMeteredCall({ apiKey: minted.apiKey, tool: 'witness_notarize', params: { payload: { tx: 'abc' } } }, { ledgerFile });
    assert.equal(c2.ok, true);
    assert.equal(c2.receipt.remainingBalanceUsd, 0.01);
    assert.match(c2.receipt.signature, /^[a-f0-9]{64}$/);

    // $0.01 remaining < $0.25 audit_12pt -> HTTP 402 Payment Required
    const c3 = await apel.executeMeteredCall({ apiKey: minted.apiKey, tool: 'audit_12pt', params: { url: 'https://zeusai.pro' } }, { ledgerFile });
    assert.equal(c3.ok, false);
    assert.equal(c3.status, 402);
    assert.equal(c3.error, 'insufficient_escrow_balance');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MCP UMAP/1.0 serves 76+ SKUs, unified bundle quotes & AOSO real SSRF red-team verification', async () => {
  const listRes = await umap.handleJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'zeus_list_autonomous_services', arguments: {} },
  });
  const text1 = listRes.body && listRes.body.result && listRes.body.result.content && listRes.body.result.content[0].text;
  const parsed1 = JSON.parse(text1);
  assert.ok(parsed1.totalCatalogServices >= 76, `Expected >= 76 MCP catalog services, got ${parsed1.totalCatalogServices}`);

  const bundleRes = await umap.handleJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'zeus_bundle_quote', arguments: { serviceIds: ['unicorn:witness-notary-api', 'academy:campus-ai-automation'] } },
  });
  const text2 = bundleRes.body && bundleRes.body.result && bundleRes.body.result.content && bundleRes.body.result.content[0].text;
  const parsed2 = JSON.parse(text2);
  assert.equal(parsed2.ok, true);
  assert.equal(parsed2.synergyDiscountPct, 15);
  assert.ok(parsed2.bundleToken);

  const redteam = aoso.runRedTeamAudit();
  const ssrf = (redteam.checks || []).find((c) => c.id === 'ssrf_private_ip_shield');
  assert.ok(ssrf && ssrf.pass === true);
  assert.ok(ssrf.detail.includes('verified'));
});
