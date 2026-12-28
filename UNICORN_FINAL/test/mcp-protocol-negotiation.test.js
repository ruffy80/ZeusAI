'use strict';

// WP-049 (#1346): MCP initialize protocolVersion negotiation contract +
// WP-097a: /api/mcp/health-proof envelope-unwrap regression guard.
const assert = require('assert');
const http = require('http');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');
const { handle } = require('../src/site/sovereign-extensions');

function callRoute(method, urlPath, bodyObj) {
  return new Promise((resolve, reject) => {
    const req = new http.IncomingMessage(null);
    req.method = method;
    req.url = urlPath;
    req.headers = { host: 'zeusai.pro', 'content-type': 'application/json' };
    const chunks = [];
    let statusCode = 200;
    let resHeaders = {};
    const res = {
      setHeader(k, v) { resHeaders[k] = v; },
      getHeader(k) { return resHeaders[k]; },
      writeHead(code, hdrs) {
        statusCode = code;
        resHeaders = Object.assign({}, resHeaders, hdrs);
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        resolve({
          statusCode,
          headers: resHeaders,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      },
    };
    Promise.resolve(handle(req, res, {})).then((handled) => {
      if (!handled) reject(new Error('Route not handled: ' + method + ' ' + urlPath));
    }).catch(reject);
    if (method === 'POST') {
      const payload = bodyObj !== undefined ? JSON.stringify(bodyObj) : '';
      process.nextTick(() => {
        if (payload) req.emit('data', Buffer.from(payload));
        req.emit('end');
      });
    }
  });
}

(async () => {
  // 1. Supported versions exposed without altering public default claim
  assert.strictEqual(umap.mcpVersion, '2025-03-26', 'default mcpVersion stays 2025-03-26');
  assert.deepStrictEqual(
    umap.supportedProtocolVersions,
    ['2025-11-25', '2025-06-18', '2025-03-26']
  );

  // 2. Negotiation semantics on initialize
  const cases = [
    [{}, '2025-03-26'],
    [{ protocolVersion: '' }, '2025-03-26'],
    [{ protocolVersion: '2025-03-26' }, '2025-03-26'],
    [{ protocolVersion: '2025-06-18' }, '2025-06-18'],
    [{ protocolVersion: '2025-11-25' }, '2025-11-25'],
    [{ protocolVersion: '2024-11-05' }, '2025-11-25'],
    [{ protocolVersion: '2099-01-01' }, '2025-11-25'],
  ];
  for (let i = 0; i < cases.length; i += 1) {
    const [params, expected] = cases[i];
    const out = await umap.handleJsonRpc({ jsonrpc: '2.0', id: i + 1, method: 'initialize', params });
    assert.strictEqual(out.statusCode, 200);
    assert.strictEqual(
      out.body.result.protocolVersion,
      expected,
      `initialize(${JSON.stringify(params)}) expected ${expected}, got ${out.body.result.protocolVersion}`
    );
  }

  // 3. Public server card keeps honest default claim
  const card = umap.getServerCard();
  assert.strictEqual(card.protocolVersion, '2025-03-26');

  // 4. HTTP POST /api/mcp echoes negotiated MCP-Protocol-Version header
  const postRes = await callRoute('POST', '/api/mcp', {
    jsonrpc: '2.0',
    id: 99,
    method: 'initialize',
    params: { protocolVersion: '2025-11-25' },
  });
  assert.strictEqual(postRes.statusCode, 200);
  assert.strictEqual(postRes.headers['MCP-Protocol-Version'], '2025-11-25');
  const postBody = JSON.parse(postRes.body);
  assert.strictEqual(postBody.result.protocolVersion, '2025-11-25');

  // 5. WP-097a: GET /api/mcp/health-proof unwraps handleJsonRpc envelope cleanly
  const hpRes = await callRoute('GET', '/api/mcp/health-proof');
  assert.strictEqual(hpRes.statusCode, 200, `expected 200, got ${hpRes.statusCode}: ${hpRes.body}`);
  const hp = JSON.parse(hpRes.body);
  assert.strictEqual(hp.ok, true);
  assert.strictEqual(hp.checks.ping, true);
  assert.strictEqual(hp.checks.toolsCount, 28);
  assert.ok(hp.checks.resourcesCount >= 13, `expected >= 13 resources, got ${hp.checks.resourcesCount}`);
  assert.strictEqual(hp.historyScope, 'in_process_since_boot');

  console.log('mcp-protocol-negotiation OK: 5/5 assertions passed (WP-049 + WP-097a)');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
