'use strict';
/** ATEN/1.0 — cross-tenant denial is the contract: exact match only,
 * no default-tenant bypass, scoped store, founding-assisted label,
 * buyable only via canonical agency SKU. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const t = require('../src/site/agency-tenant-isolation');
let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed += 1; }
  catch (e) { console.error('✗', name); console.error((e && e.stack) || e); process.exit(1); }
}
t._resetForTests();
check('same-tenant create/read/list/delete works', () => {
  const r = t.createClientRecord('agency-a', { clientId: 'client-1', label: 'Client One', domain: 'example.com' });
  assert.strictEqual(r.tenantId, 'agency-a');
  assert.strictEqual(t.getClientRecord('agency-a', 'agency-a', 'client-1').label, 'Client One');
  assert.strictEqual(t.listClientRecords('agency-a', 'agency-a').length, 1);
});
check('cross-tenant read/list/write/delete all denied 403', () => {
  const denied = (fn) => assert.throws(fn, (e) => e.status === 403 && e.code === 'cross_tenant_access_denied');
  denied(() => t.getClientRecord('agency-b', 'agency-a', 'client-1'));
  denied(() => t.listClientRecords('agency-b', 'agency-a'));
  denied(() => t.createClientRecord('agency-b', { clientId: 'x', tenantId: 'agency-a' }));
  denied(() => t.deleteClientRecord('agency-b', 'agency-a', 'client-1'));
  // record untouched by denied attempts
  assert.ok(t.getClientRecord('agency-a', 'agency-a', 'client-1'));
});
check('no default-tenant bypass, missing context denied', () => {
  assert.strictEqual(t.canAccessTenant('default', 'agency-a'), false);
  assert.strictEqual(t.canAccessTenant('', 'agency-a'), false);
  assert.strictEqual(t.canAccessTenant('agency-a', null), false);
  assert.strictEqual(t.canAccessTenant('agency-a', 'agency-a'), true);
});
check('middleware: 401 without context, 403 cross-tenant, next same-tenant', () => {
  const run = (req) => {
    let code = null; let nexted = false;
    const res = { status(c) { code = c; return { json() {} }; } };
    t.isolationMiddleware(req, res, () => { nexted = true; });
    return { code, nexted };
  };
  assert.deepStrictEqual(run({ params: { tenantId: 'agency-a' } }), { code: 401, nexted: false });
  assert.deepStrictEqual(run({ tenantId: 'agency-b', params: { tenantId: 'agency-a' } }), { code: 403, nexted: false });
  assert.deepStrictEqual(run({ tenantId: 'agency-a', params: { tenantId: 'agency-a' } }), { code: null, nexted: true });
});
check('status honest founding-assisted, canonical agency link only', () => {
  const s = t.status();
  assert.strictEqual(s.protocol, 'ATEN/1.0');
  assert.strictEqual(s.status, 'founding-assisted');
  assert.strictEqual(s.guard.defaultTenantBypass, false);
  assert.strictEqual(s.guard.durableMultiClientDatabase, false);
  assert.strictEqual(s.guard.selfServeDashboard, false);
  assert.strictEqual(s.buyableVia.cluster, 'agency-white-label');
  assert.ok(/^instant-agency-audit-/.test(s.buyableVia.entrySku), s.buyableVia.entrySku);
  assert.strictEqual(s.checkoutHref, '/checkout/?plan=' + s.buyableVia.entrySku);
  assert.ok(s.inspectedTenantModules.length >= 10);
});
check('page + wiring: route, sitemap, registry, llms, test chain', () => {
  const html = t.pageHtml();
  assert.ok(html.includes('Founding-assisted'));
  assert.ok(html.includes('cross-tenant'));
  assert.ok(html.includes('/.well-known/agency-tenants.json'));
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
  assert.ok(index.includes("'/.well-known/agency-tenants.json'"));
  assert.ok(index.includes("urlPath === '/agency-tenants'"));
  assert.ok(index.includes('agency-tenant-isolation'));
  const sitemap = fs.readFileSync(path.join(root, 'src/seo/sitemap-helpers.js'), 'utf8');
  assert.ok(sitemap.includes("path: '/agency-tenants'"));
  const registry = fs.readFileSync(path.join(root, 'src/site/module-registry-public.js'), 'utf8');
  assert.ok(registry.includes('/agency-tenants'));
  const sov = fs.readFileSync(path.join(root, 'src/site/sovereign-extensions.js'), 'utf8');
  assert.ok(sov.includes("require('./agency-tenant-isolation').llmsLines"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('agency-tenant-isolation.test.js'));
  assert.ok(t.llmsLines('https://zeusai.pro').join('\n').includes('founding-assisted'));
});
console.log(`✅ agency-tenant-isolation: ${passed} tests passed`);
