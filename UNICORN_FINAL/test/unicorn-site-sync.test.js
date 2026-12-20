'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

function check(name, fn) {
  fn();
  console.log('✓', name);
}

const root = path.join(__dirname, '..');
const siteSrc = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
const clientSrc = fs.readFileSync(path.join(root, 'src/site/v2/client.js'), 'utf8');
const shellSrc = fs.readFileSync(path.join(root, 'src/site/v2/shell.js'), 'utf8');
const brokerSrc = fs.readFileSync(path.join(root, 'backend/modules/live-pricing-broker.js'), 'utf8');
const nginxSrc = fs.readFileSync(path.join(root, 'scripts/nginx-unicorn.conf'), 'utf8');
const inventory = fs.readFileSync(path.join(root, 'MODULE-INVENTORY.md'), 'utf8');
const report = fs.readFileSync(path.join(root, 'AUTONOMOUS-UNICORN-REPORT.md'), 'utf8');

check('services.changed invalidates master catalog cache', () => {
  assert.ok(siteSrc.includes('_masterCatalogCache.catalog = null'), 'must null cache on event');
  assert.ok(siteSrc.includes('MASTER_CATALOG_TTL_MS'), 'tunable TTL');
});

check('health exposes unicornSync mirror', () => {
  assert.ok(siteSrc.includes('unicornSync'), 'health payload');
  assert.ok(siteSrc.includes('modulesMirror'), 'modules mirror');
});

check('pricing broker defaults to ~5s refresh', () => {
  assert.ok(/LIVE_PRICING_REFRESH_MS \|\| 5_000/.test(brokerSrc) || /LIVE_PRICING_REFRESH_MS \|\| 5000/.test(brokerSrc));
});

check('services hydration prefers master catalog', () => {
  assert.ok(clientSrc.includes("/api/catalog/master"), 'master first');
  assert.ok(clientSrc.includes("route === '/marketplace'"), 'marketplace hydrates');
});

check('the modules redirect reaches a dedicated public directory outside checkout', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'site-mirror-'));
  process.env.ZEUS_STATE_DIR = tmp;
  const html = require('../src/site/v2/shell').getHtml('/services', 'testnonce123');
  assert.ok(siteSrc.includes('/services#unicornModulesMirror'));
  assert.strictEqual(html.split('id="unicornModulesMirror"').length, 2);
  assert.ok(html.indexOf('id="catalogGrid"') >= 0);
  assert.ok(html.indexOf('id="unicornModulesMirror"') > html.indexOf('id="catalogGrid"'));
  assert.match(html, /id="autonomousServicesGrid" data-directory-only/);
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.ok(shellSrc.includes('id="autonomousServicesGrid"'), 'grid exists');
  assert.ok(!/id="autonomousServicesGrid"\s+hidden/.test(shellSrc), 'must not be hidden attr');
  assert.ok(shellSrc.includes('unicornModulesMirror'), 'mirror section');
});

check('snapshots exclude private and synthetic modules and cannot create sale offers', () => {
  const grid = { hasAttribute: key => key === 'data-directory-only' };
  const hint = {};
  const byId = {
    sample: { id: 'sample', name: '<sample>', defaultPrice: 55 },
    hidden: { id: 'hidden', public: false }, worker: { id: 'Engine22' },
    fake: { id: 'zacc-example' }, synthetic: { id: 'example', synthetic: true },
    stopped: { id: 'stopped', isActive: false }, internal: { id: 'private', internal: true },
  };
  const context = {
    window: { AUTONOMOUS_MODULES: { byId, updatedAt: 'test', upstreamConnected: false } },
    STATE: { route: '/services' },
    document: { getElementById: id => ({ autonomousServicesGrid: grid, autonomousModulesHint: hint })[id] },
    clientBuyabilityCta: () => ({}),
  };
  const bridge = clientSrc.slice(clientSrc.indexOf('function isInternalPoolModule('),
    clientSrc.indexOf('// ===================== END AUTONOMOUS LIVE BRIDGE'));
  vm.runInNewContext(clientSrc.match(/^function escapeHtml\(s\).*$/m)[0] + '\n' + bridge + '\napplyAutonomousSnapshot()', context);
  assert.strictEqual(grid.innerHTML.split('data-autonomous-module=').length, 2);
  assert.ok(grid.innerHTML.includes('&lt;sample&gt;'));
  assert.doesNotMatch(grid.innerHTML, /data-live-price|href=|\$55|<sample>/);
  assert.match(hint.textContent, /1 public module .*cached/);
});

check('nginx SSE routes disable buffering', () => {
  assert.ok(nginxSrc.includes('location = /api/pricing/live/stream'));
  assert.ok(nginxSrc.includes('location = /api/modules/stream'));
  assert.ok(nginxSrc.includes('location = /api/unicorn/events'));
  assert.ok(nginxSrc.includes('proxy_buffering    off'));
});

check('nginx pins /api/services/list to site (Sync Drift SoT)', () => {
  assert.ok(/location\s+=\s+\/api\/services\/list/.test(nginxSrc));
  const idx = nginxSrc.indexOf('location = /api/services/list');
  assert.ok(/unicorn_site/.test(nginxSrc.slice(idx, idx + 280)));
});

check('inventory + report are honest (measured counts)', () => {
  assert.ok(/405/.test(inventory), 'backend file count');
  assert.ok(/284/.test(inventory), 'top-level count');
  assert.ok(/Honesty rule/.test(inventory) || /honest/i.test(report));
  assert.match(report, /Billions guaranteed\s*\|\s*\*\*No\*\*/);
  assert.ok(report.includes('**No**') || report.includes('No —'), 'must contain negative honesty rows');
});

console.log('\n✅ unicorn-site-sync: tests passed');
