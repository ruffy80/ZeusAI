'use strict';

// Scorecard PR-2: derived counts, no stale 87/84/107/34 claims on the
// llms-full, MCP manifest, lang-door, AODE and ZACC surfaces.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const shelf = require('../src/commerce/public-shelf').publicShelf();
const catalogCount = shelf.length;

let passed = 0;
const queue = [];
function check(name, fn) { queue.push([name, fn]); }

check('catalog count is derived and positive', () => {
  assert.ok(catalogCount > 0);
});

check('llms-full catalog count equals public shelf (no 107)', () => {
  const sags = require('../backend/modules/seo-aeo-geo-singularity');
  const engine = sags.engine || sags.default || sags;
  const build = engine.buildLlmsFullTxt || (sags.SeoAeoGeoSingularityEngine
    && new sags.SeoAeoGeoSingularityEngine().buildLlmsFullTxt);
  assert.equal(typeof build, 'function', 'llms-full builder exposed');
  const txt = build.call(engine);
  assert.ok(txt.includes(`Total Commercial Deliverables Indexed: ${catalogCount} `),
    'llms-full headline count must equal shelf count ' + catalogCount);
  assert.ok(txt.includes(`Complete Commercial Service Catalog (${catalogCount} Offers)`));
  assert.ok(!/\(107 Offers\)|Indexed: 107\b/.test(txt), 'stale 107 claim');
});

check('MCP manifest tools/resources are the real registries (27/12 derived)', async () => {
  const umap = require('../backend/modules/universal-mcp-a2a-mesh');
  const manifest = umap.getMcpDiscoveryManifest();
  const list = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const realTools = list.body.result.tools;
  assert.equal(manifest.tools.length, realTools.length, 'manifest tools == tools/list');
  assert.equal(manifest.toolsCount, realTools.length);
  assert.deepEqual(manifest.tools.map((t) => t.name), realTools.map((t) => t.name));
  const res = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'resources/list' });
  const realResources = res.body.result.resources;
  assert.equal(manifest.resources.length, realResources.length, 'manifest resources == resources/list');
  assert.equal(manifest.resourcesCount, realResources.length);
  assert.ok(Array.isArray(manifest.legacyHttpEndpoints), 'legacy endpoints kept separate');
  assert.ok(!manifest.tools.some((t) => t.name === 'origin_gravity'), 'legacy not counted as MCP tool');
});

check('lang doors: derived count, no 87/84, no universal autonomous/<60s claim', () => {
  const doors = require('../src/site/global-lang-doors');
  assert.equal(doors.serviceCount(), catalogCount);
  for (const code of doors.getSupportedLangDoorCodes()) {
    const html = doors.renderLangDoorHtml(code, 'nonce123');
    assert.ok(html.includes(String(catalogCount)), code + ' shows derived count');
    assert.ok(!/\b87\b/.test(html), code + ' stale 87');
    assert.ok(!/84-SKU/.test(html), code + ' stale 84-SKU');
    assert.ok(!/<60|60 Segundos|60 Sekunden|60 Secondes|60 de Secunde|60 Secondi/.test(html),
      code + ' universal <60s delivery claim');
    assert.ok(!/\{\{count\}\}/.test(html), code + ' unfilled placeholder');
  }
});

check('AODE smithery/feed: derived SKU count, no 84 claim', () => {
  const aode = require('../backend/modules/autonomous-organic-distribution');
  const smithery = JSON.stringify(aode.buildSmitheryManifest());
  assert.ok(smithery.includes(`${catalogCount}-SKU`), 'smithery derived count');
  assert.ok(!/84-SKU/.test(smithery));
  const feed = JSON.stringify(aode.buildJsonFeed());
  assert.ok(!/84 Live Autonomous/.test(feed));
  assert.ok(feed.includes(`${catalogCount} Live Services`));
});

check('ZACC auto-merge label is honest (not implemented)', () => {
  process.env.ZACC_AUTO_MERGE = '1';
  try {
    delete require.cache[require.resolve('../backend/modules/zacc/evolution')];
    const { EternalEvolution } = require('../backend/modules/zacc/evolution');
    const evo = new EternalEvolution({});
    const proposals = evo.scan(true);
    assert.ok(proposals.length > 0);
    for (const p of proposals) {
      assert.match(p.action, /auto-merge not implemented/);
      assert.ok(!/queued-for-ci/.test(p.action));
    }
    const st = evo.status();
    assert.equal(st.autoMerge, false);
    assert.equal(st.autoMergeImplemented, false);
    assert.equal(st.autoMergeRequested, true);
  } finally {
    delete process.env.ZACC_AUTO_MERGE;
  }
});

check('source surfaces carry no stale count claims', () => {
  const files = [
    'src/site/global-lang-doors.js',
    'backend/modules/autonomous-organic-distribution.js',
  ];
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/84-SKU|84 Live Autonomous|\b87 (Servicios|Autonome|Services|Serviços|Servicii|Servizi)/.test(src), f);
  }
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); console.log('  ✅ ' + name); passed += 1; }
    catch (e) { console.error('  ❌ ' + name + ': ' + (e && e.stack || e)); process.exit(1); }
  }
  console.log('\n✅ scorecard-counts-copy:', passed, 'tests passed');
  process.exit(0);
})();
