'use strict';
/** SDKD/1.0 — verified PyPI 1.1.0, exactly 28 MCP tools, honest limits. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const s = require('../src/site/sdk-docs-public');
let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed += 1; }
  catch (e) { console.error('✗', name); console.error((e && e.stack) || e); process.exit(1); }
}
const r = s.report();
check('python sdk verified facts + audit example', () => {
  assert.strictEqual(r.protocol, 'SDKD/1.0');
  assert.strictEqual(r.python.package, 'zeusai-sdk');
  assert.strictEqual(r.python.version, '1.1.0');
  assert.strictEqual(r.python.install, 'pip install zeusai-sdk');
  assert.ok(r.python.example.includes('from zeusai import ZeusAI'));
  assert.ok(r.python.example.includes('audit_website'));
  const root = path.join(__dirname, '..', '..');
  const pyproject = fs.readFileSync(path.join(root, 'packages/zeusai-python/pyproject.toml'), 'utf8');
  assert.ok(pyproject.includes('name = "zeusai-sdk"'));
  assert.ok(pyproject.includes('version = "1.1.0"'));
});
check('exactly 28 unique MCP tools, endpoint + discovery', () => {
  assert.strictEqual(r.mcp.toolsCount, 28);
  assert.strictEqual(new Set(r.mcp.tools).size, 28);
  assert.ok(r.mcp.tools.includes('zeus_live_website_audit'));
  assert.strictEqual(r.mcp.endpoint, 'https://zeusai.pro/api/mcp');
  assert.strictEqual(r.mcp.discoveryHref, '/.well-known/mcp.json');
});
check('honest limits present, no outcome guarantee', () => {
  const text = r.limits.join(' ');
  assert.ok(/no ranking/i.test(text));
  assert.ok(/founding-assisted/i.test(text));
  assert.ok(/no offline mode/i.test(text));
});
check('page + wiring: route, sitemap, registry, llms, test chain', () => {
  const html = s.pageHtml();
  assert.ok(html.includes('pip install zeusai-sdk'));
  assert.ok(html.includes('28 tools'));
  assert.ok(html.includes('/.well-known/sdk.json'));
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
  assert.ok(index.includes("'/.well-known/sdk.json'"));
  assert.ok(index.includes("urlPath === '/sdk'"));
  assert.ok(index.includes('sdk-docs-public'));
  const sitemap = fs.readFileSync(path.join(root, 'src/seo/sitemap-helpers.js'), 'utf8');
  assert.ok(sitemap.includes("path: '/sdk'"));
  const registry = fs.readFileSync(path.join(root, 'src/site/module-registry-public.js'), 'utf8');
  assert.ok(registry.includes("href: '/sdk'"));
  const sov = fs.readFileSync(path.join(root, 'src/site/sovereign-extensions.js'), 'utf8');
  assert.ok(sov.includes("require('./sdk-docs-public').llmsLines"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('sdk-docs-public.test.js'));
  assert.ok(s.llmsLines('https://zeusai.pro').join('\n').includes('zeusai-sdk 1.1.0'));
});
console.log(`✅ sdk-docs-public: ${passed} tests passed`);
