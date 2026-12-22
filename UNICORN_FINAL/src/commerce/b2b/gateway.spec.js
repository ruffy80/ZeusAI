'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const previous = process.env.COMMERCE_DATA_DIR;
let directory, server, base;

before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'b2b-gateway-'));
  process.env.COMMERCE_DATA_DIR = directory;
  const { handle } = require('./gateway');
  server = http.createServer((req, res) => handle(req, res, new URL(req.url, 'http://localhost').pathname, directory));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  base = 'http://127.0.0.1:' + server.address().port + '/project-tools/';
});

after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (previous === undefined) delete process.env.COMMERCE_DATA_DIR;
  else process.env.COMMERCE_DATA_DIR = previous;
  if (directory) await fs.rm(directory, { recursive: true, force: true });
});

async function post(action, body, expected = 200, headers = {}) {
  const response = await fetch(base + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, expected, raw.slice(0, 160));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return raw ? JSON.parse(raw) : null;
}

test('HTTP report verifies only with authentic receipt, signature and result', async () => {
  const service = 'cross-workflow-agent';
  const report = await post('preview', { service, input: require('./cross-workflow-agent').sample });
  assert.equal(report.receipt.service, service);
  assert.equal(report.result.summary.ready, 1);
  assert.equal(report.result.writes, 0);
  assert.ok((await fs.stat(path.join(directory, 'signing.pem'))).isFile());
  assert.deepEqual(await post('verify', report), { valid: true });
  for (const patch of [
    { receipt: { ...report.receipt, service: 'unstructured-data-rescue' } },
    { result: { ...report.result, writes: 1 } },
    { signature: 'invalid' },
    { result: null },
  ]) assert.deepEqual(await post('verify', { ...report, ...patch }), { valid: false });
});

test('scope request persists only approved fields and server catalog pricing', async () => {
  const body = { name: ' Test Client ', email: 'test@example.invalid', service: 'cross-workflow-agent', tier: 'core',
    priceUSD: 1, amount: -1, billing: 'free', id: 'forged', message: 'forged', status: 'paid', input: { note: 'omit-me' } };
  await post('request', { ...body, tier: 'invalid' }, 422);
  await post('request', { ...body, email: 'missing-domain' }, 422);
  const response = await post('request', body, 201);
  assert.equal(response.status, 'received');
  assert.match(response.id, /^ent-/);
  const raw = await fs.readFile(path.join(directory, 'enterprise-leads.jsonl'), 'utf8');
  const lead = JSON.parse(raw);
  assert.equal(lead.id, response.id);
  assert.equal(lead.name, 'Test Client');
  assert.equal(lead.interest, body.service);
  assert.equal(lead.status, 'new');
  const offer = require('./offers.json').find(o => o.id === body.service);
  assert.ok(lead.message.includes('USD ' + offer.priceUSD[1] + ' · ' + offer.billing));
  assert.doesNotMatch(raw, /forged|omit-me|priceUSD|amount/);
});

test('MCP negotiation, notification, catalog and signed tool output over HTTP', async () => {
  const rpc = (method, params) => post('mcp', { jsonrpc: '2.0', method, params, id: 0 });
  const hello = await rpc('initialize', { protocolVersion: '2025-03-26' });
  assert.equal(hello.result.protocolVersion, '2025-03-26');
  assert.equal(await post('mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, 202), null);
  const list = await rpc('tools/list');
  assert.equal(list.id, 0);
  const { tools } = list.result;
  assert.equal(new Set(tools.map(t => t.name)).size, 6);
  const tool = tools.find(t => t.name === 'unstructured_data_rescue');
  const call = await rpc('tools/call', { name: tool.name, arguments: tool.inputSchema.examples[0] });
  const report = JSON.parse(call.result.content[0].text);
  assert.equal(report.result.hits[0].page, 2);
  assert.deepEqual(await post('verify', report), { valid: true });
  assert.equal((await rpc('tools/call', { name: 'unknown' })).error.code, -32602);
  assert.equal((await rpc('tools/call', { name: tool.name, arguments: {} })).result.isError, true);
  assert.equal((await rpc('unknown')).error.code, -32601);
});

test('HTTP gateway rejects unsupported transport, invalid input and sensitive fields', async () => {
  const get = await fetch(base + 'preview');
  assert.equal(get.status, 405);
  await get.text();
  await post('unknown', {}, 404);
  await post('preview', {}, 403, { Origin: 'https://other.invalid' });
  await post('preview', {}, 415, { 'Content-Type': 'text/plain' });
  await post('preview', '{', 400);
  await post('preview', [], 400);
  await post('preview', { service: 'unknown', input: {} }, 422);
  await post('preview', { junk: 'x'.repeat(512 * 1024) }, 413);
  const service = 'cross-workflow-agent';
  const input = { ...require('./cross-workflow-agent').sample, nested: [{ apiKey: 'sensitive-example' }] };
  const error = await post('preview', { service, input }, 422);
  assert.doesNotMatch(JSON.stringify(error), /sensitive-example/);
  await post('preview', { service, input: { tickets: [] } }, 422);
});

test('loopback proxy limits clients independently and enforces the request cap', async t => {
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const headers = { 'X-Real-IP': '192.0.2.81' };
  for (let i = 0; i < 4; i++) await post('request', {}, 422, headers);
  await post('request', {}, 429, headers);
  await post('request', {}, 422, { 'X-Real-IP': '192.0.2.82' });
});
