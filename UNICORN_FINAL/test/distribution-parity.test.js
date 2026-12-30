'use strict';

// WP-021 and scanner distribution contracts. Exercise the real site on loopback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'distribution-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: ':memory:', PUBLIC_APP_URL: 'https://zeusai.pro',
  UNICORN_RUNTIME_PROFILE: 'stable', DISABLE_SELF_MUTATION: '1',
  ZEUS_AUTONOMY_PAUSED: '1', ZEUS_CRONS_DISABLED: '1', ZEUS_GENOME_DISABLED: '1',
  UNICORN_DATA_DIR: tmp, ZEUS_STATE_DIR: tmp, SNM_STATE_DIR: tmp, ZEUS_GENOME_DIR: tmp,
});
delete process.env.BACKEND_API_URL;

function checkPlaybook(shelf) {
  const doc = fs.readFileSync(path.join(__dirname, '../../docs/agents/GTM_PRECISION_PLAYBOOK.md'), 'utf8');
  assert.match(doc, /^# .*\b87-SKU /);
  assert.match(doc, /Total SKUs: \*\*87\/87 \(100%\)/);
  const ids = text => Array.from(text.matchAll(/^\| `([^`]+)` \|/gm), m => m[1]).sort();
  assert.deepEqual(ids(doc), shelf.map(row => row.id).sort(), 'GTM must list every SKU once');

  // The GTM breakdown lists the three security kits and their bundle separately.
  const kits = ['instant-security-headers-pqc-kit', 'instant-hybrid-pq-attest-kit',
    'instant-dgg-proof-governance-kit', 'instant-security-pqc-governance-bundle'];
  const instant = shelf.filter(row => row.tier === 'instant' && !kits.includes(row.id));
  assert.equal(instant.length, 45); // WP-113: +2 entry-tier SKUs are instant non-kit offers
  assert.ok(kits.every(id => shelf.some(row => row.id === id && row.tier === 'instant')));
  const sections = doc.split(/^## /m);
  const offers = sections.find(section => section.startsWith('Tier: `instant` (45 SKUs)'));
  const security = sections.find(section => section.startsWith('Security and governance kits (4 SKUs)'));
  assert.ok(offers && security, 'GTM instant and kit counts');
  assert.deepEqual(ids(offers), instant.map(row => row.id).sort());
  assert.deepEqual(ids(security), kits.sort());
}

async function main() {
  const shelf = require('../src/commerce/public-shelf').publicShelf();
  assert.equal(shelf.length, 87);
  checkPlaybook(shelf);
  const server = require('../src/index').createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  async function get(route) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + route,
      { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200, route);
    return response.text();
  }

  try {
    const gpt = JSON.parse(await get('/openapi-gpt.json'));
    assert.match(gpt.paths['/catalog.json'].get.description, /\b87 services\b/);
    const mcp = JSON.parse(await get('/.well-known/mcp.json'));
    assert.equal(mcp.toolsCount, 28);
    assert.equal(mcp.tools.length, 28);
    const llms = await get('/llms.txt');
    assert.match(llms, /87 Cryptographically Verified AI Services/);
    assert.match(llms, /87\/87 shelf SKUs/);
    assert.match(llms, /canonical 87-SKU shelf/);
    assert.match(llms, /28 Live MCP Tools/);
    const registry = require('../src/site/module-registry-public').pageHtml();
    assert.match(registry, /Canonical shelf \(87 SKUs\)/);
    assert.match(registry, /MCP discovery \(28 tools\)/);
    const install = await get('/install/mcp');
    assert.match(install, /87-SKU Live Preview/);

    const { globalScannerSharePack: pack } = JSON.parse(await get('/.well-known/share-surface.json'));
    const copies = [llms, registry, install, JSON.stringify(gpt)];
    const routes = ['/security-audit', '/ai-skill-safety', '/scam-shield', '/accessibility-audit'];
    assert.ok(Array.isArray(pack));
    assert.deepEqual(pack.map(item => item.path).sort(), routes.sort());
    for (const item of pack) {
      assert.equal(item.url, 'https://zeusai.pro' + item.path);
      const html = await get(new URL(item.url).pathname);
      if (item.path === '/security-audit') {
        copies.push(html);
        assert.match(html, /Explore All 87 Services/);
        continue;
      }
      const card = html.match(/<section\b[^>]*id="shareFreeTool"[^>]*>[\s\S]*?<\/section>/)?.[0];
      assert.ok(card, item.path);
      assert.match(card, /id="copyShareBtn"[^>]+data-copy-target="shareCopyText"/);
      const message = card.match(/<pre id="shareCopyText">([^<]+)<\/pre>/)?.[1];
      assert.ok(message?.includes(item.url), item.path);
      assert.match(card, /href="https:\/\/twitter\.com\/intent\/tweet\?text=/);
    }
    // Check repeated claims too. One correct headline must not mask stale body copy.
    for (const copy of copies) {
      for (const [claim, count] of copy.matchAll(/\b(\d+)[ -](?:SKUs?|services|shelf offers)\b/gi)) {
        assert.equal(Number(count), shelf.length, claim);
      }
      for (const [claim, count] of copy.matchAll(/(?<![.\d])(\d+) (?:live )?(?:autonomous )?(?:MCP )?tools\b/gi)) {
        assert.equal(Number(count), mcp.tools.length, claim);
      }
    }
    console.log('WP-021: 87 SKUs, 45 instant offers + 4 kits, 28 MCP tools; 4 HTTP 200s, 3 share cards');
  } finally {
    server.close();
  }
}

main().then(() => process.exit(0), error => {
  console.error(error);
  process.exit(1);
});
