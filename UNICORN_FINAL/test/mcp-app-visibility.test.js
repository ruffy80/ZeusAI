// WP-040 — MCP App (SEP-1865) for the free AI-visibility check.
// Guards the contract that makes the app view safe to ship:
//   1. tools/list still returns exactly 28 tools (names unchanged);
//   2. zeus_free_ai_visibility_check — and only it — carries the
//      _meta.ui.resourceUri linkage to the ui:// app resource;
//   3. the ui:// resource is listed in resources/list and fetchable via
//      resources/read as one self-contained HTML document
//      (text/html;profile=mcp-app, zero external assets);
//   4. a plain client that ignores ui:// gets the identical text result:
//      tools/call content[0].text is exactly the JSON of structuredContent
//      (proven deterministically with the test-only dryRunHtml fixture,
//      which production callers can never inject).
'use strict';

const assert = require('assert');

const umap = require('../backend/modules/universal-mcp-a2a-mesh');

const UI_URI = 'ui://zeusai/ai-visibility-check';
const UI_MIME = 'text/html;profile=mcp-app';

async function rpc(id, method, params) {
  const res = await umap.handleJsonRpc({ jsonrpc: '2.0', id, method, params });
  assert.strictEqual(res.statusCode, 200, `${method} must return HTTP 200`);
  assert.ok(res.body && res.body.result, `${method} must return a result`);
  return res.body.result;
}

(async () => {
  // initialize still answers with the established protocol version.
  const init = await rpc(1, 'initialize', {});
  assert.strictEqual(init.protocolVersion, '2025-03-26');

  // 1 + 2. tools/list: 28 tools, free check linked to the app, others not.
  const list = await rpc(2, 'tools/list', {});
  assert.strictEqual(list.tools.length, 28, 'tools/list must stay at exactly 28 tools');
  const free = list.tools.find((t) => t.name === 'zeus_free_ai_visibility_check');
  assert.ok(free, 'free visibility check tool must exist');
  assert.ok(free._meta && free._meta.ui, 'free check must carry _meta.ui');
  assert.strictEqual(free._meta.ui.resourceUri, UI_URI, 'free check must link the ui:// app resource');
  for (const t of list.tools) {
    if (t.name === 'zeus_free_ai_visibility_check') continue;
    assert.ok(!(t._meta && t._meta.ui), `tool ${t.name} must not gain a ui linkage`);
  }

  // 3a. resources/list: the app resource is listed; the zeus:// resources remain
  // (12 original + zeus://insights/data-articles added by CAP/1.0, WP-076).
  const resList = await rpc(3, 'resources/list', {});
  const uiRes = resList.resources.find((r) => r.uri === UI_URI);
  assert.ok(uiRes, 'resources/list must include the ui:// app resource');
  assert.strictEqual(uiRes.mimeType, UI_MIME, 'app resource must use the mcp-app profile mime type');
  const zeusResources = resList.resources.filter((r) => r.uri.startsWith('zeus://'));
  assert.strictEqual(zeusResources.length, 13, 'the 13 zeus:// resources must remain listed');
  assert.ok(zeusResources.some((r) => r.uri === 'zeus://insights/data-articles'), 'CAP/1.0 data-articles resource must be listed');

  // 3b. resources/read: fetchable, self-contained HTML, no external assets.
  const read = await rpc(4, 'resources/read', { uri: UI_URI });
  assert.strictEqual(read.contents.length, 1, 'app resource must return exactly one content item');
  const item = read.contents[0];
  assert.strictEqual(item.uri, UI_URI);
  assert.strictEqual(item.mimeType, UI_MIME);
  assert.ok(typeof item.text === 'string' && item.text.startsWith('<!DOCTYPE html'), 'app resource must be an HTML document');
  assert.ok(item.text.includes('ui/notifications/tool-result'), 'app must listen for the host tool-result notification');
  assert.ok(!/<script[^>]*\ssrc\s*=/i.test(item.text), 'app must not load external scripts');
  assert.ok(!/<link\b/i.test(item.text), 'app must not load external stylesheets/links');
  assert.ok(!/<img\b/i.test(item.text), 'app must not load external images');
  assert.ok(!/@import/i.test(item.text), 'app CSS must not import external styles');
  assert.ok(!/url\(\s*['"]?https?:/i.test(item.text), 'app CSS must not reference external URLs');
  assert.ok(item.text.length < 65536, 'app shell must stay lightweight');

  // 4. tools/call: identical plain-client output, proven with the
  // test-only dryRunHtml fixture (stripped for every non-test caller).
  // Fixture math (ACME 12-point scan): title passes (5 chars), two H1s,
  // no meta description / canonical / JSON-LD; dry-run counts llms.txt,
  // sitemap, OpenGraph, HSTS and CSP as present -> 8/12 passed, score 67.
  const call = await rpc(5, 'tools/call', {
    name: 'zeus_free_ai_visibility_check',
    arguments: {
      url: 'https://prospect-example.com',
      dryRunHtml: '<html><head><title>Short</title></head><body><h1>First</h1><h1>Second</h1><p>Hello</p></body></html>',
    },
  });
  assert.strictEqual(call.isError, false, 'free check call must not be an error');
  assert.ok(Array.isArray(call.content) && call.content.length === 1, 'tools/call must return one content item');
  assert.strictEqual(call.content[0].type, 'text', 'plain clients receive the text content item');
  const parsed = JSON.parse(call.content[0].text);
  assert.strictEqual(call.content[0].text, JSON.stringify(call.structuredContent, null, 2),
    'text content must be exactly the structuredContent JSON (identical output for ui-ignorant clients)');
  assert.deepStrictEqual(parsed, call.structuredContent, 'parsed text must equal structuredContent');
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.host, 'prospect-example.com');
  assert.strictEqual(parsed.liveScore, 67, 'fixture scan must score 8/12 = 67');
  assert.strictEqual(parsed.checksPassed, 8);
  assert.strictEqual(parsed.checksTotal, 12);
  assert.strictEqual(parsed.detectedGaps.length, 4, 'fixture must surface exactly 4 gaps');
  assert.strictEqual(parsed.passportUrl, 'https://zeusai.pro/audit/prospect-example.com',
    'result must carry the public passport (dossier) link the app renders');

  console.log('mcp-app-visibility.test.js: PASS');
  process.exit(0);
})().catch((err) => {
  console.error('mcp-app-visibility.test.js: FAIL', err && err.stack || err);
  process.exit(1);
});
