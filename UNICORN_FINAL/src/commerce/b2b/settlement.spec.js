'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');

// node --test isolates this file in its own process. The real checkout, watcher,
// receipt signer and refund gate run against a disposable ledger. Suppress
// unrelated telemetry, portal writes and external notifications.
test('BTC watcher unlocks only the confirmed report and revocation blocks repeat download', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'b2b-settle-'));
  t.after(() => fs.rm(root, { force: true, recursive: true }));
  Object.assign(process.env, {
    NODE_ENV: 'test', DISABLE_SELF_MUTATION: '1', ZEUS_STATE_DIR: root,
    SNM_STATE_DIR: root, COMMERCE_DATA_DIR: root, UNICORN_DATA_DIR: root,
    COMMERCE_MEMPOOL_BASE: 'https://explorer.invalid', COMMERCE_MEMPOOL_FALLBACKS: ' ',
    BTC_WALLET_ADDRESS: 'fixture-no-real-wallet', COMMERCE_BTC_DISCOUNT_PCT: '10',
    COMMERCE_MIN_CONFS: '1', COMMERCE_TIER1_CONFS: '1',
  });
  for (const name of ['../canonical-settle-bridge', '../roadmap-desk', '../wsi-settle-bridge',
    '../post-pay-closure-os', '../invoice-attribution', '../referral-engine-real',
    '../../../backend/modules/commerce-bond-loop-os', '../../../backend/modules/origin-gravity-os',
    '../../../backend/modules/zacAlertChannel', '../../../backend/modules/cognitive-growth-optimizer']) {
    const id = require.resolve(name);
    require.cache[id] = { id, loaded: true, exports: {
      bridgeCreate() {}, bridgePaid() {}, onOrderPaid() {}, recordPaidHuman() {}, onPaymentConfirmed() {},
    } };
  }
  global.__btcSpotCache = { usdPerBtc: 100000, source: 'mempool.space', fetchedAt: Date.now() };
  const txs = [];
  t.mock.method(global, 'fetch', async () => Response.json({ ok: true }));
  t.mock.method(require('node:https'), 'get', (url, opts, callback) => {
    assert.equal(url.host, 'explorer.invalid');
    const reply = url.pathname.endsWith('/txs') ? txs : 101;
    const stream = Readable.from([Buffer.from(JSON.stringify(reply))]);
    stream.statusCode = 200;
    stream.complete = true;
    queueMicrotask(() => callback(stream));
    return new EventEmitter();
  });
  let commerce = require('../../site/sovereign-commerce');
  const { purchase, retrieve } = require('./sales');
  const input = structuredClone(require('./agent-readiness-audit').sample);
  input.traces.push({ ...input.traces[0], id: 't2', answer: '14 days', resolved: true });
  input.cases.push({ ...input.cases[0], trace: 't2' });
  const body = { service: 'agent-readiness-audit', tier: 'entry', input,
    key: randomBytes(32).toString('hex'), accepted: true };
  await assert.rejects(purchase({...body, accepted:false}, commerce), {status:422});
  for (const service of ['vertical-data-mcp','cross-workflow-agent','ai-compliance-audit','unstructured-data-rescue'])
    await assert.rejects(purchase({...body, service}, commerce), {status:422});
  await assert.rejects(purchase({...body, tier:'enterprise'}, commerce), {status:422});
  await assert.rejects(purchase({...body, input: require('./agent-readiness-audit').sample}, commerce), {status:422});
  process.env.PROJECT_REPORT_SALES_DISABLED = '1';
  await assert.rejects(purchase(body, commerce), {status:503});
  delete process.env.PROJECT_REPORT_SALES_DISABLED;
  global.__btcSpotCache.source = 'fallback-static';
  await assert.rejects(purchase(body, commerce), {status:503});
  global.__btcSpotCache.source = 'mempool.space';
  assert.equal(commerce.ORDERS.size, 0);
  const catalog = await require('./sales').availability(commerce);
  assert.deepEqual(catalog.plans.map(p => p.usd), [199,349,299,599,999]);
  assert.equal(commerce.ORDERS.size, 0);
  const invoice = await purchase(body, commerce);
  assert.deepEqual(await purchase({ ...body, price: 1 }, commerce), invoice);
  await assert.rejects(purchase({ ...body, tier: 'core' }, commerce), {status:409});
  await assert.rejects(retrieve({ ...body, key: randomBytes(32).toString('hex') }, commerce), {status:404});
  assert.equal(commerce.ORDERS.size, 1);
  assert.equal(invoice.status, 'pending');
  assert.equal(invoice.files, undefined);
  let order = commerce.getOrder(invoice.orderId);
  assert.equal(order.unit_price_full_fiat, 199);
  assert.equal(order.subtotal_fiat, 179.1);
  assert.equal(invoice.amountSats, order.amount_sats);
  assert.equal(invoice.address, process.env.BTC_WALLET_ADDRESS);
  await new Promise(resolve => setImmediate(resolve));
  txs.push({ txid: randomBytes(32).toString('hex'), status: { confirmed: false },
    vout: [{ scriptpubkey_address: invoice.address, value: invoice.amountSats }] });
  assert.equal((await commerce.scanIncoming()).matched, 0);
  const pending = await retrieve(body, commerce);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.files, undefined);
  assert.equal(pending.seen, true);
  assert.equal(pending.address, undefined);
  // A different transaction with the same amount cannot replace the original
  // after the invoice expires. Restart both commerce and report storage.
  const afterExpiry = order.expires_at_ms + 2 * 3600000;
  const clock = t.mock.method(Date, 'now', () => afterExpiry);
  delete require.cache[require.resolve('../../site/sovereign-commerce')];
  delete require.cache[require.resolve('./sales')];
  commerce = require('../../site/sovereign-commerce');
  order = commerce.getOrder(invoice.orderId);
  assert.equal(commerce.AMT_INDEX.get(invoice.amountSats), invoice.orderId);
  const seen = txs[0];
  txs[0] = { ...seen, txid: randomBytes(32).toString('hex'), status:{confirmed:true,block_height:100} };
  assert.equal((await commerce.scanIncoming()).matched, 0);
  assert.equal(order.status, 'pending');
  txs[0] = { ...seen, status: { confirmed: true, block_height: 100 } };
  assert.equal((await commerce.scanIncoming()).matched, 1);
  assert.equal(order.status, 'paid');
  const paid = await require('./sales').retrieve(body, commerce);
  assert.equal(paid.status, 'paid');
  assert.equal(JSON.parse(paid.files['report.json']).result.runs, 2);
  assert.ok(commerce.verify(paid.receipt, paid.signature));
  await commerce.scanIncoming();
  assert.equal(commerce.WATCH_STATE.totalMatched, 1);
  assert.deepEqual((await retrieve(body, commerce)).files, paid.files);
  const refund = commerce.revokeOrderFromProvider(invoice.orderId, { forced: true, provider: 'fixture' });
  assert.equal(refund.status, 'refunded');
  const revoked = await retrieve(body, commerce);
  assert.equal(revoked.status, 'refunded');
  assert.equal(revoked.files, undefined);
  clock.mock.restore();
  global.__btcSpotCache.fetchedAt = Date.now();
  const index = require('./ai-readiness-index');
  const generatedAt = new Date(Date.now() - 1000).toISOString();
  const entries = index.sample.hosts.map(host => ({host, category:'saas', status:'scanned',
    scannedAt:generatedAt, score:75, checksTotal:12, passedCount:9, gapIds:['a','b','c']}));
  global.fetch.mock.mockImplementation(async () => Response.json({ok:true,protocol:'AIWI/1.0', generatedAt,entries}));
  const cohort = {...body, service:'ai-readiness-index', input:index.sample, key:randomBytes(32).toString('hex')};
  const quote = await purchase(cohort, commerce);
  assert.equal(quote.listUsd, 299);
  assert.equal(quote.totalUsd, 269.1);
  txs.push({txid:randomBytes(32).toString('hex'),status:{confirmed:true,block_height:100},
    vout:[{scriptpubkey_address:quote.address,value:quote.amountSats}]});
  assert.equal((await commerce.scanIncoming()).matched, 1);
  const benchmark = await retrieve(cohort, commerce);
  assert.equal(JSON.parse(benchmark.files['report.json']).result.rows.length, 10);
  assert.equal(commerce.verify(benchmark.receipt, benchmark.signature),true);
  assert.equal(commerce.verify({...benchmark.receipt,tier:'core'},benchmark.signature),false);
  await assert.rejects(retrieve({...body,key:cohort.key},commerce),{status:404});
  const persisted = await fs.readFile(path.join(root,'orders.jsonl'),'utf8');
  assert.equal(persisted.includes(cohort.key), false);
  assert.equal(persisted.includes(index.sample.hosts[0]), false);
});
