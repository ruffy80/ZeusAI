// GPTA/1.0 — minimal OpenAPI schema for ChatGPT GPT Actions (issue #1272).
// Guards the contract that makes the GPT Store route safe: the schema served
// at /api/openapi-gpt.json covers ONLY free/public endpoints (free scan, fix
// preview, catalog read) and can never grow commerce/checkout/order/payment
// paths — nothing is sold inside a GPT.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const sov = require('../src/site/sovereign-extensions');
const spec = sov.GPT_ACTIONS_OPENAPI;

assert.ok(spec, 'sovereign-extensions must export GPT_ACTIONS_OPENAPI');
assert.strictEqual(spec.openapi, '3.1.0', 'schema must be OpenAPI 3.1.0');
assert.ok(Array.isArray(spec.servers) && spec.servers.length === 1, 'exactly one server entry');
assert.strictEqual(spec.servers[0].url, 'https://zeusai.pro', 'server URL must be https://zeusai.pro');

const paths = Object.keys(spec.paths || {}).sort();
assert.deepStrictEqual(paths, [
  '/api/magnet/fix-preview',
  '/api/magnet/instant-audit-teaser',
  '/catalog.json',
], 'GPT schema must cover exactly the three free/public endpoints');

const ops = [];
for (const p of paths) {
  for (const m of Object.keys(spec.paths[p])) {
    const op = spec.paths[p][m];
    assert.ok(op.operationId, `${m.toUpperCase()} ${p} must declare an operationId`);
    assert.strictEqual(op['x-openai-isConsequential'], false, `${op.operationId} must be marked non-consequential`);
    ops.push(op.operationId);
  }
}
assert.deepStrictEqual(ops.sort(), ['freeWebsiteScan', 'getFixPreview', 'listServiceCatalog']);

// Hard guard: no money surface may ever leak into the GPT schema. The ban
// applies to the API surface itself (path keys + operationIds), not to prose
// — the honest descriptions legitimately say "no payment" / "ordering happens
// only on zeusai.pro".
const surface = (paths.join(' ') + ' ' + ops.join(' ')).toLowerCase();
for (const banned of ['checkout', 'order', 'quote', 'pay', 'x402', 'smce', 'negotiate', 'cryptoauth']) {
  assert.ok(!surface.includes(banned), `GPT schema surface must not reference "${banned}"`);
}

// The free scan operation must require a URL in its JSON body.
const scan = spec.paths['/api/magnet/instant-audit-teaser'].post;
const bodySchema = scan.requestBody.content['application/json'].schema;
assert.deepStrictEqual(bodySchema.required, ['url'], 'free scan body must require url');

// The route itself must be wired in the site handler.
const src = fs.readFileSync(path.join(__dirname, '../src/site/sovereign-extensions.js'), 'utf8');
assert.ok(src.includes("urlPath === '/api/openapi-gpt.json'"), 'route /api/openapi-gpt.json must be registered');
assert.ok(src.includes("urlPath === '/openapi-gpt.json'"), 'route /openapi-gpt.json alias must be registered');

console.log('gpt-actions-openapi.test.js: PASS');
