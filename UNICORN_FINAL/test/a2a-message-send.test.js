'use strict';

// A2A protocol 0.2.5 message/send — contract, validation, rate limit,
// Agent Card honesty, and sovereign route wiring. The audit engine itself
// is stubbed here (its live behaviour is covered by the client-magnet
// suites); its real SSRF validators are exercised via auditEngine.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-a2a-'));
process.env.ZEUS_STATE_DIR = tmpDir;
process.env.ACME_DATA_DIR = path.join(tmpDir, 'acme');

const a2a = require('../backend/modules/universal-mcp-a2a-mesh/a2a');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');
const acme = require('../backend/modules/autonomous-client-magnet');

let auditCalls = 0;
const fakeAudit = async (url) => {
  auditCalls += 1;
  const host = new URL(url).hostname;
  return {
    ok: true,
    host,
    url,
    liveScore: 67,
    checksPassed: 8,
    checksTotal: 12,
    detectedGaps: [
      { id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', remediation: 'Publish /llms.txt at site root.' },
      { id: 'security_hsts', issue: 'HTTPS Strict-Transport-Security (HSTS)', remediation: 'Enable Strict-Transport-Security.' },
    ],
    shareableReportUrl: `https://zeusai.pro/audit/${host}`,
    scannedAt: new Date().toISOString(),
  };
};

function sendReq(text, id = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'message/send',
    params: {
      message: {
        role: 'user',
        messageId: 'test-msg-1',
        parts: [{ kind: 'text', text }],
      },
    },
  };
}

function opts(extra = {}) {
  return { clientKey: '203.0.113.7', auditEngine: acme, runAudit: fakeAudit, rateLimiter: a2a.createRateLimiter(), ...extra };
}

async function run() {
  // 1. Valid message/send → completed A2A Task with score, gaps, report URL
  auditCalls = 0;
  const ok = await a2a.handleA2aRpc(sendReq('Audit https://example.com please'), opts());
  assert.strictEqual(ok.statusCode, 200);
  assert.strictEqual(ok.body.jsonrpc, '2.0');
  assert.strictEqual(ok.body.id, 1);
  const task = ok.body.result;
  assert.strictEqual(task.kind, 'task');
  assert.ok(task.id && task.contextId, 'task carries id + contextId');
  assert.strictEqual(task.status.state, 'completed');
  assert.ok(task.status.timestamp);
  assert.strictEqual(task.status.message.role, 'agent');
  assert.ok(task.status.message.messageId);
  const summary = task.status.message.parts[0].text;
  assert.ok(summary.includes('67/100'), 'summary carries score');
  assert.ok(summary.includes('8/12'), 'summary carries checks passed');
  assert.ok(summary.includes('/llms.txt'), 'summary carries gaps');
  assert.ok(summary.includes('https://zeusai.pro/audit/example.com'), 'summary carries permanent report URL');
  assert.strictEqual(task.artifacts.length, 1);
  const dataPart = task.artifacts[0].parts.find((p) => p.kind === 'data');
  assert.strictEqual(dataPart.data.score, 67);
  assert.strictEqual(dataPart.data.reportUrl, 'https://zeusai.pro/audit/example.com');
  assert.strictEqual(auditCalls, 1);
  console.log('PASS [1/8] message/send audit → completed Task (score, gaps, report URL, artifact)');

  // Bare domain + data part also resolve
  const bare = await a2a.handleA2aRpc(sendReq('check example.org'), opts());
  assert.strictEqual(bare.body.result.status.state, 'completed');
  const dataReq = sendReq('');
  dataReq.params.message.parts = [{ kind: 'data', data: { domain: 'example.net' } }];
  const viaData = await a2a.handleA2aRpc(dataReq, opts());
  assert.strictEqual(viaData.body.result.status.state, 'completed');
  console.log('PASS [2/8] bare domain and data-part domain resolve');

  // 2. Invalid JSON-RPC envelopes
  for (const [payload, code] of [
    [null, -32600],
    [[sendReq('Audit example.com')], -32600], // batch unsupported
    [{ id: 1, method: 'message/send', params: {} }, -32600], // missing jsonrpc
    [{ jsonrpc: '1.0', id: 1, method: 'message/send', params: {} }, -32600],
    [{ jsonrpc: '2.0', id: {}, method: 'message/send', params: {} }, -32600],
  ]) {
    const res = await a2a.handleA2aRpc(payload, opts());
    assert.strictEqual(res.body.error.code, code, JSON.stringify(payload));
  }
  console.log('PASS [3/8] invalid JSON-RPC envelopes → -32600');

  // 3. Unsupported methods (incl. streaming/tasks we do not claim)
  for (const method of ['message/stream', 'SendStreamingMessage', 'tasks/get', 'GetTask', 'tasks/cancel', 'tools/call']) {
    const res = await a2a.handleA2aRpc({ jsonrpc: '2.0', id: 'x', method, params: {} }, opts());
    assert.strictEqual(res.body.error.code, -32601, method);
    assert.deepStrictEqual(res.body.error.data.supportedMethods, ['SendMessage', 'message/send']);
  }
  console.log('PASS [4/10] unsupported methods → -32601 with supportedMethods');

  // 4. Missing / invalid / private domains → -32602, audit never runs
  auditCalls = 0;
  const badTexts = [
    'audit my website please',
    'Audit http://localhost:3000',
    'Audit https://127.0.0.1/admin',
    'Audit 192.168.1.1',
    'Audit ftp://example.com',
    'Audit example.verylongtldthatexceedsthelimit',
  ];
  for (const text of badTexts) {
    const res = await a2a.handleA2aRpc(sendReq(text), opts());
    assert.strictEqual(res.body.error && res.body.error.code, -32602, text);
  }
  for (const payload of [
    { jsonrpc: '2.0', id: 1, method: 'message/send' },
    { jsonrpc: '2.0', id: 1, method: 'message/send', params: {} },
    { jsonrpc: '2.0', id: 1, method: 'message/send', params: { message: { role: 'agent', parts: [{ kind: 'text', text: 'Audit example.com' }] } } },
    { jsonrpc: '2.0', id: 1, method: 'message/send', params: { message: { role: 'user', parts: [] } } },
    { jsonrpc: '2.0', id: 1, method: 'message/send', params: { message: { role: 'user', parts: [{ kind: 'text', text: 'x'.repeat(a2a.MAX_TEXT_CHARS + 1) }] } } },
  ]) {
    const res = await a2a.handleA2aRpc(payload, opts());
    assert.strictEqual(res.body.error.code, -32602, JSON.stringify(payload).slice(0, 120));
  }
  assert.strictEqual(auditCalls, 0, 'invalid input must never reach the audit engine');
  console.log('PASS [5/10] missing/invalid/private domains and bad params → -32602, zero audit calls');

  // Help intent returns an agent Message without executing anything
  auditCalls = 0;
  const help = await a2a.handleA2aRpc(sendReq('Hello, what can you do?'), opts());
  assert.strictEqual(help.body.result.kind, 'message');
  assert.strictEqual(help.body.result.role, 'agent');
  assert.ok(help.body.result.parts[0].text.includes('message/send'));
  assert.strictEqual(help.a2aVersion, '0.2.5');
  assert.strictEqual(auditCalls, 0);
  console.log('PASS [6/10] help intent → agent Message, no execution');

  // 5. Rate limit: budget enforced per client, audit stops at the cap
  auditCalls = 0;
  const limiter = a2a.createRateLimiter({ max: 2, windowMs: 60 * 1000 });
  const limited = () => opts({ rateLimiter: limiter });
  assert.strictEqual((await a2a.handleA2aRpc(sendReq('Audit example.com'), limited())).body.result.status.state, 'completed');
  assert.strictEqual((await a2a.handleA2aRpc(sendReq('Audit example.com'), limited())).body.result.status.state, 'completed');
  const over = await a2a.handleA2aRpc(sendReq('Audit example.com'), limited());
  assert.strictEqual(over.statusCode, 429);
  assert.strictEqual(over.body.error.code, -32029);
  assert.ok(over.body.error.data.retryAfterSeconds >= 1);
  assert.strictEqual(auditCalls, 2, 'rate-limited request must not run the audit');
  // A different client still has budget.
  const other = await a2a.handleA2aRpc(sendReq('Audit example.com'), opts({ rateLimiter: limiter, clientKey: '198.51.100.9' }));
  assert.strictEqual(other.body.result.status.state, 'completed');
  console.log('PASS [7/10] per-client rate limit → HTTP 429 / -32029, audit capped');

  // 6. A2A v1.0 SendMessage (SCREAMING_SNAKE_CASE enums, no `kind`, member-based parts)
  auditCalls = 0;
  const v1Req = {
    jsonrpc: '2.0',
    id: 'v1-1',
    method: 'SendMessage',
    params: {
      message: {
        role: 'ROLE_USER',
        messageId: 'v1-msg-1',
        parts: [{ text: 'Audit https://example.com' }],
      },
    },
  };
  const v1Ok = await a2a.handleA2aRpc(v1Req, opts({ a2aVersion: '1.0' }));
  assert.strictEqual(v1Ok.statusCode, 200);
  assert.strictEqual(v1Ok.a2aVersion, '1.0');
  const v1Task = v1Ok.body.result;
  assert.strictEqual(v1Task.kind, undefined, 'v1.0 task must omit legacy kind discriminator');
  assert.strictEqual(v1Task.status.state, 'TASK_STATE_COMPLETED');
  assert.strictEqual(v1Task.status.message.kind, undefined, 'v1.0 message must omit kind');
  assert.strictEqual(v1Task.status.message.role, 'ROLE_AGENT');
  assert.strictEqual(v1Task.status.message.parts[0].kind, undefined, 'v1.0 text part must omit kind');
  assert.ok(v1Task.status.message.parts[0].text.includes('67/100'));
  assert.strictEqual(v1Task.artifacts[0].parts[0].kind, undefined);
  assert.strictEqual(v1Task.artifacts[0].parts[1].kind, undefined);
  assert.strictEqual(v1Task.artifacts[0].parts[1].data.score, 67);
  // A2A 1.0 URL part polymorphism + A2A-Version: 1.0 header on message/send
  const v1UrlPart = await a2a.handleA2aRpc({
    jsonrpc: '2.0',
    id: 'v1-url',
    method: 'message/send',
    params: { message: { role: 'ROLE_USER', parts: [{ url: 'https://example.org' }] } },
  }, opts({ a2aVersion: '1.0' }));
  assert.strictEqual(v1UrlPart.a2aVersion, '1.0');
  assert.strictEqual(v1UrlPart.body.result.status.state, 'TASK_STATE_COMPLETED');
  // Failed v1.0 task uses TASK_STATE_FAILED
  const v1Fail = await a2a.handleA2aRpc(v1Req, opts({ runAudit: async () => ({ ok: false, error: 'upstream_timeout' }) }));
  assert.strictEqual(v1Fail.body.result.kind, undefined);
  assert.strictEqual(v1Fail.body.result.status.state, 'TASK_STATE_FAILED');
  assert.strictEqual(v1Fail.body.result.status.message.role, 'ROLE_AGENT');
  console.log('PASS [8/10] A2A v1.0 SendMessage, ROLE_USER/ROLE_AGENT, TASK_STATE_*, URL part, no `kind`');

  // 7. Agent Card v2 advertises dual-stack supportedInterfaces + honest securitySchemes/capabilities
  const card = umap.getAgentCard();
  assert.strictEqual(card.protocolVersion, undefined, 'v1.0 card moves protocolVersion into supportedInterfaces');
  assert.ok(Array.isArray(card.supportedInterfaces) && card.supportedInterfaces.length === 2, 'dual-stack supportedInterfaces');
  assert.strictEqual(card.supportedInterfaces[0].protocolVersion, '1.0');
  assert.strictEqual(card.supportedInterfaces[0].protocolBinding, 'JSONRPC');
  assert.ok(card.supportedInterfaces[0].url.endsWith('/a2a'));
  assert.strictEqual(card.supportedInterfaces[1].protocolVersion, '0.2.5');
  assert.ok(card.url.endsWith('/a2a'), `Agent Card url must be the A2A endpoint, got ${card.url}`);
  assert.strictEqual(card.preferredTransport, 'JSONRPC');
  assert.strictEqual(card.capabilities.streaming, false);
  assert.strictEqual(card.capabilities.pushNotifications, false);
  assert.strictEqual(card.capabilities.extendedAgentCard, false);
  assert.strictEqual(card.capabilities.stateTransitionHistory, undefined);
  assert.ok(card.securitySchemes && card.securitySchemes.apiKeyHeader && card.securitySchemes.ed25519CryptoAuth);
  assert.deepStrictEqual(card.securityRequirements, [{}]);
  assert.strictEqual(card.authentication, undefined, 'legacy free-form authentication block replaced by securitySchemes');
  assert.ok(card.endpoints.a2aJsonRpc.endsWith('/a2a'));
  assert.ok(card.endpoints.mcpJsonRpc.endsWith('/api/mcp'));
  const auditSkill = card.skills.find((s) => s.id === 'proof-before-pay-audit');
  assert.ok(auditSkill && /SendMessage/.test(auditSkill.description) && /message\/send/.test(auditSkill.description) && /12-point/.test(auditSkill.description));
  const openApi = umap.getUnifiedOpenApi31();
  assert.ok(openApi.paths['/a2a'] && openApi.paths['/a2a'].post, 'OpenAPI documents POST /a2a');
  const methodEnum = openApi.paths['/a2a'].post.requestBody.content['application/json'].schema.properties.method.enum;
  assert.deepStrictEqual(methodEnum, ['SendMessage', 'message/send']);
  const aiCatalog = umap.getAiCatalog();
  assert.strictEqual(aiCatalog.a2aAgents[0].protocolVersion, '1.0');

  // Sovereign wiring: route exists, llms.txt mentions it, body is capped.
  const sovereignSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-extensions.js'), 'utf8');
  assert.ok(sovereignSrc.includes("urlPath === '/a2a' && req.method === 'POST'"), 'sovereign POST /a2a route');
  assert.ok(sovereignSrc.includes('message/send at POST'), 'llms.txt advertises A2A message/send');
  assert.ok(sovereignSrc.includes('SendMessage'), 'llms.txt advertises A2A 1.0 SendMessage');
  assert.ok(sovereignSrc.includes('MAX_A2A_BODY = 16384'), 'A2A body size cap');
  console.log('PASS [9/10] Agent Card v2 + OpenAPI + ai-catalog + llms.txt advertise dual-stack POST /a2a honestly');

  // 8. Sovereign handler integration (no live audit: GET card, bad JSON,
  // unsupported method, A2A-Version header echo).
  const sovereign = require('../src/site/sovereign-extensions');
  async function callSovereign(method, url, body, extraHeaders = {}) {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { ...extraHeaders };
    req.socket = { remoteAddress: '203.0.113.7' };
    const res = new EventEmitter();
    res.headers = {};
    res.setHeader = (k, v) => { res.headers[k] = v; };
    res.getHeader = (k) => res.headers[k];
    const done = new Promise((resolve) => {
      res.writeHead = (code, headers) => { res.statusCode = code; res.headers = { ...res.headers, ...(headers || {}) }; };
      res.end = (chunk) => resolve({ statusCode: res.statusCode, headers: res.headers, body: chunk ? String(chunk) : '' });
    });
    const handledPromise = sovereign.handle(req, res, {});
    if (body !== undefined) {
      setImmediate(() => {
        req.emit('data', Buffer.from(body));
        req.emit('end');
      });
    }
    const [handled, out] = await Promise.all([handledPromise, done]);
    assert.strictEqual(handled, true, `${method} ${url} must be handled by sovereign dispatch`);
    return out;
  }

  const cardRes = await callSovereign('GET', '/a2a');
  assert.strictEqual(cardRes.statusCode, 200);
  const servedCard = JSON.parse(cardRes.body);
  assert.ok(servedCard.url.endsWith('/a2a'));
  assert.strictEqual(servedCard.supportedInterfaces[0].protocolVersion, '1.0');

  const parseRes = await callSovereign('POST', '/a2a', '{not json');
  assert.strictEqual(parseRes.statusCode, 400);
  assert.strictEqual(JSON.parse(parseRes.body).error.code, -32700);

  const methodRes = await callSovereign('POST', '/a2a', JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'message/stream', params: {} }));
  assert.strictEqual(methodRes.statusCode, 200);
  assert.strictEqual(JSON.parse(methodRes.body).error.code, -32601);
  assert.strictEqual(methodRes.headers['A2A-Version'], '0.2.5');

  const v1HelpRes = await callSovereign(
    'POST',
    '/a2a',
    JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'SendMessage', params: { message: { role: 'ROLE_USER', parts: [{ text: 'hello' }] } } }),
    { 'a2a-version': '1.0' },
  );
  assert.strictEqual(v1HelpRes.statusCode, 200);
  assert.strictEqual(v1HelpRes.headers['A2A-Version'], '1.0');
  assert.strictEqual(JSON.parse(v1HelpRes.body).result.role, 'ROLE_AGENT');
  console.log('PASS [10/10] sovereign GET/POST /a2a dispatch, parse error -32700, method -32601, A2A-Version echo');

  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  console.log('ALL A2A dual-stack (1.0 SendMessage & 0.2.5 message/send) TESTS PASSED');
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
