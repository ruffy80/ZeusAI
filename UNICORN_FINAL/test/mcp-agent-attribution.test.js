'use strict';

// WP-099: agent-channel attribution contract.
//   1. tools/list stays at exactly 28 tools; resources/list at 14;
//   2. initialize with clientInfo records an `initialize` attribution
//      event carrying exactly the client name/version the client sent;
//   3. a following free-scan tools/call records a `free_scan` event with
//      the tool, the scanned host and the correlated client identity
//      (basis 'recent_initialize');
//   4. an explicit referral id in the scan arguments is recorded with
//      basis 'explicit_referral_param';
//   5. recording is best-effort: an unwritable attribution target must
//      not break initialize or tools/call responses.
// Events land in a throwaway MESH_ATTRIBUTION_DATA_DIR, never in the
// repo/production data dir. The scan itself uses the test-only
// dryRunHtml fixture, stripped for every non-test caller.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp099-attribution-'));
process.env.MESH_ATTRIBUTION_DATA_DIR = tmpDir;

const umap = require('../backend/modules/universal-mcp-a2a-mesh');

const FIXTURE_HTML = '<html><head><title>Short</title></head><body><h1>First</h1><p>Hello</p></body></html>';

async function rpc(id, method, params) {
  const res = await umap.handleJsonRpc({ jsonrpc: '2.0', id, method, params });
  assert.strictEqual(res.statusCode, 200, `${method} must return HTTP 200`);
  assert.ok(res.body && res.body.result, `${method} must return a result`);
  return res.body.result;
}

function readEvents() {
  const file = path.join(tmpDir, 'attribution-events.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

(async () => {
  // 1. Surface counts unchanged by the instrumentation.
  const list = await rpc(1, 'tools/list', {});
  assert.strictEqual(list.tools.length, 28, 'tools/list must stay at exactly 28 tools');
  const resList = await rpc(2, 'resources/list', {});
  assert.strictEqual(resList.resources.length, 14, 'resources/list must stay at exactly 14 resources');

  // 2. initialize records the client identity it was given.
  const init = await rpc(3, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'wp099-test-client', version: '9.9.9' },
  });
  assert.strictEqual(init.protocolVersion, '2025-03-26');
  let events = readEvents();
  const initEv = events.find((e) => e.type === 'initialize');
  assert.ok(initEv, 'an initialize attribution event must be recorded');
  assert.strictEqual(initEv.protocol, 'AGENT-ATTRIBUTION/1.0');
  assert.deepStrictEqual(initEv.client, { name: 'wp099-test-client', version: '9.9.9' });
  assert.strictEqual(initEv.protocolVersion, '2025-03-26');
  assert.ok(typeof initEv.at === 'string' && initEv.at.length > 0, 'event must carry a timestamp');

  // 3. The following free scan is attributed to that client.
  const call = await rpc(4, 'tools/call', {
    name: 'zeus_free_ai_visibility_check',
    arguments: { url: 'https://wp099-prospect.example', dryRunHtml: FIXTURE_HTML },
  });
  assert.ok(call.structuredContent, 'free scan must return structured content');
  events = readEvents();
  const scanEv = events.filter((e) => e.type === 'free_scan').pop();
  assert.ok(scanEv, 'a free_scan attribution event must be recorded');
  assert.strictEqual(scanEv.tool, 'zeus_free_ai_visibility_check');
  assert.strictEqual(scanEv.domain, 'wp099-prospect.example');
  assert.strictEqual(scanEv.ok, true);
  assert.deepStrictEqual(scanEv.client, { name: 'wp099-test-client', version: '9.9.9' });
  assert.strictEqual(scanEv.attributionBasis, 'recent_initialize');
  assert.strictEqual(scanEv.referralAgentId, null);

  // 4. An explicit referral id is recorded and wins the basis label.
  await rpc(5, 'tools/call', {
    name: 'zeus_free_ai_visibility_check',
    arguments: { url: 'https://wp099-prospect.example', dryRunHtml: FIXTURE_HTML, referrerId: 'agent-xyz' },
  });
  events = readEvents();
  const refEv = events.filter((e) => e.type === 'free_scan').pop();
  assert.strictEqual(refEv.referralAgentId, 'agent-xyz');
  assert.strictEqual(refEv.attributionBasis, 'explicit_referral_param');

  // 5. Best-effort: an unwritable target (a regular file as parent dir)
  //    must not break the RPC surface.
  const blocker = path.join(tmpDir, 'blocker-file');
  fs.writeFileSync(blocker, 'not a directory');
  process.env.MESH_ATTRIBUTION_DATA_DIR = path.join(blocker, 'sub');
  const init2 = await rpc(6, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'wp099-test-client', version: '9.9.9' },
  });
  assert.strictEqual(init2.protocolVersion, '2025-03-26');
  process.env.MESH_ATTRIBUTION_DATA_DIR = tmpDir;

  console.log('WP-099 mcp-agent-attribution: ALL PASS');
})().catch((err) => {
  console.error('WP-099 mcp-agent-attribution: FAIL');
  console.error(err);
  process.exit(1);
});
