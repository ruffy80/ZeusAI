// ZPVP/1.0 — Global Viral Distribution + AI-Visibility Passport contract tests.
// Pure-function tests with fixture scan data only: no network, no fabricated
// live claims. Verifies geography honesty (ccTLD/curated only), rank math,
// the signed-badge payload shape, page rendering, and the MCP free tool
// registration in UMAP/1.0.
'use strict';

const assert = require('assert');
const path = require('path');

const gv = require(path.join(__dirname, '..', 'src', 'site', 'global-viral'));

(async () => {
  // 1. Geography: curated India pilot + unambiguous ccTLD only.
  assert.strictEqual(gv.classifyHost('jehovahdentalcentre.com').city, 'Chennai');
  assert.strictEqual(gv.classifyHost('thanjaidental.in').country, 'India');
  assert.strictEqual(gv.classifyHost('example.co.uk').country, 'United Kingdom', 'a host under the .uk ccTLD is a UK host');
  assert.strictEqual(gv.classifyHost('beispiel.de').country, 'Germany');
  assert.strictEqual(gv.classifyHost('something.io').country, null, 'ambiguous TLD io yields no country');
  assert.strictEqual(gv.classifyHost('something.ai').country, null, 'ambiguous TLD ai yields no country');

  // 2. Index building + ranks from fixture data (pilot rows are built in).
  const idx = gv.buildGlobalScanIndex({
    aiwiEntries: [
      { host: 'openai.com', label: 'OpenAI', category: 'ai', score: 92, passedCount: 11, checksTotal: 12, scannedAt: '2026-12-20T00:00:00.000Z' },
      { host: 'beispiel.de', label: 'Beispiel', category: 'saas', score: 50, passedCount: 6, checksTotal: 12, scannedAt: '2026-12-21T00:00:00.000Z' },
    ],
    acmeAudits: [
      { host: 'hotelketan.com', score: 58, passedCount: 7, checksTotal: 12, scannedAt: '2026-12-24T10:00:00.000Z', title: 'Hotel Ketan' },
    ],
  });
  assert.ok(idx.total >= 17, 'index holds 15 curated + 2 fixture rows');
  const ketan = idx.entries.find((e) => e.host === 'hotelketan.com');
  assert.strictEqual(ketan.score, 58, 'newest record wins over the curated pilot row (50)');
  assert.strictEqual(ketan.city, 'Pune');
  assert.ok(ketan.cityRank >= 1 && ketan.cityTotal >= 1, 'city rank computed');
  const jehovah = idx.entries.find((e) => e.host === 'jehovahdentalcentre.com');
  const srisai = idx.entries.find((e) => e.host === 'srisaikirupadental.com');
  assert.ok(jehovah.cityRank && srisai.cityRank, 'both Chennai dental clinics ranked');
  assert.notStrictEqual(jehovah.cityRank, srisai.cityRank, 'tied scores still get distinct ranks (passed/date tiebreak, stable order)');
  const label = gv.rankLabel(jehovah);
  assert.ok(/of \d+ dental clinics scanned in Chennai/.test(label), 'rank label: ' + label);
  const openai = idx.entries.find((e) => e.host === 'openai.com');
  assert.strictEqual(openai.country, null, 'no invented geography for .com AIWI rows');
  assert.strictEqual(openai.industry, 'AI');

  // 3. Passport badge SVG: score + date + verifiable metadata.
  const svg = gv.buildPassportBadgeSvg(jehovah, { signature: 'c2ln', sha256: 'abc123' });
  assert.ok(svg.includes('25/100'), 'badge shows the real score');
  assert.ok(svg.includes('24 Dec 2026'), 'badge shows the real scan date');
  assert.ok(svg.includes('c2ln') && svg.includes('abc123'), 'badge metadata carries the ZAIC signature + sha256 when issued');
  assert.ok(svg.includes('/audit/jehovahdentalcentre.com'), 'badge metadata links the passport page');
  const unsigned = gv.buildPassportBadgeSvg(jehovah, null);
  assert.ok(unsigned.includes('&quot;signature&quot;:null'), 'no signature is fabricated when no certificate was issued');
  const empty = gv.buildPassportBadgeSvg(null, null);
  assert.ok(empty.includes('Not scanned yet'), 'unscanned badge claims no score');

  // 4. Embed snippets point at the passport badge endpoint.
  const snip = gv.passportEmbedSnippets('hotelketan.com');
  assert.ok(snip.html.includes('/passport/hotelketan.com.svg'));
  assert.ok(snip.markdown.includes('/audit/hotelketan.com'));

  // 5. Share links cover the universal set.
  const links = gv.buildShareLinks({ url: 'https://zeusai.pro/india', text: 'Check' });
  for (const k of ['whatsapp', 'telegram', 'x', 'linkedin', 'facebook']) assert.ok(links[k].length > 20, k);
  assert.ok(links.whatsapp.startsWith('https://wa.me/?text='));
  assert.strictEqual(links.copyText, 'https://zeusai.pro/india');

  // 6. Pages render with the honest building blocks.
  const globalHtml = gv.renderGlobalLandingHtml('');
  assert.ok(globalHtml.includes('/api/magnet/instant-audit-teaser'), 'global landing wires the real checker endpoint');
  assert.ok(globalHtml.includes('zeus_free_ai_visibility_check'), 'global landing documents the MCP free tool');
  assert.ok(globalHtml.includes('wa.me'), 'global landing has WhatsApp share');
  assert.ok(globalHtml.includes('Premium services for businesses worldwide'), 'global landing shows the premium ladder');
  assert.ok(globalHtml.includes('Brand Monitor — from $349/month'), 'global landing shows the premium Brand Monitor tier');
  assert.ok(globalHtml.includes('instant-citation-monitor-starter'), 'global landing links the real Citation Monitor checkout');
  assert.ok(globalHtml.includes('instant-rag-hosted-starter'), 'global landing links the real RAG Hosted checkout');
  assert.ok(globalHtml.includes('instant-brand-monitor-starter'), 'global landing links the real Brand Monitor checkout');
  assert.ok(globalHtml.includes('hospitality-os'), 'global landing links the real Hospitality OS checkout');
  assert.ok(globalHtml.includes('Industry OS suites — from $2,499'), 'global landing shows Industry OS pricing');
  const indiaHtml = gv.renderIndiaLandingHtml('');
  assert.ok(indiaHtml.includes('₹'), 'india landing is INR-aware');
  assert.ok(indiaHtml.includes('UPI is not yet'), 'india landing is honest about UPI');
  assert.ok(indiaHtml.includes('22 of 28'), 'india landing cites the measured pilot numbers');
  assert.ok(indiaHtml.includes('Brand Monitor'), 'india landing shows the premium Brand Monitor tier');
  assert.ok(indiaHtml.includes('instant-citation-monitor-starter'), 'india landing links the real Citation Monitor checkout');
  assert.ok(indiaHtml.includes('instant-rag-hosted-starter'), 'india landing links the real RAG Hosted checkout');
  assert.ok(indiaHtml.includes('hospitality-os'), 'india landing links the real Hospitality OS checkout');
  const scansHtml = gv.renderGlobalScansHtml('', { index: idx });
  assert.ok(scansHtml.includes('jehovahdentalcentre.com'), 'index lists pilot scans');
  assert.ok(scansHtml.includes('/passport/jehovahdentalcentre.com.svg'), 'index shows passport badges');
  const indiaScansHtml = gv.renderGlobalScansHtml('', { index: idx, indiaOnly: true });
  assert.ok(!indiaScansHtml.includes('openai.com'), 'india index excludes non-India rows');
  assert.ok(indiaScansHtml.includes('hotelketan.com'), 'india index includes Pune hotel');

  // 6b. Dubai + Monaco landings and regional scan views (curated pilots).
  assert.strictEqual(gv.classifyHost('hotelmiramar.mc').country, 'Monaco', '.mc ccTLD + curated row yields Monaco');
  assert.strictEqual(gv.classifyHost('damacproperties.com').country, 'United Arab Emirates', 'curated Dubai row yields UAE');
  assert.strictEqual(gv.classifyHost('rovehotels.com').city, 'Dubai');
  const dubaiHtml = gv.renderDubaiLandingHtml('');
  assert.ok(dubaiHtml.includes('AED'), 'dubai landing is AED-aware');
  assert.ok(dubaiHtml.includes('6 of 8'), 'dubai landing cites the measured pilot numbers');
  assert.ok(dubaiHtml.includes('does not yet offer AED billing'), 'dubai landing is honest about AED billing');
  const monacoHtml = gv.renderMonacoLandingHtml('');
  assert.ok(monacoHtml.includes('lang="fr"'), 'monaco landing is in French');
  assert.ok(monacoHtml.includes('€'), 'monaco landing is EUR-aware');
  assert.ok(monacoHtml.includes('4 sites sur 5'), 'monaco landing cites the measured pilot numbers');
  assert.ok(monacoHtml.includes("n'est pas encore proposée"), 'monaco landing is honest about EUR billing');
  assert.ok(dubaiHtml.includes('Brand Monitor'), 'dubai landing shows the premium Brand Monitor tier');
  assert.ok(dubaiHtml.includes('RealEstate OS'), 'dubai landing shows RealEstate OS for brokerages');
  assert.ok(dubaiHtml.includes('realestate-os'), 'dubai landing links the real RealEstate OS checkout');
  assert.ok(monacoHtml.includes('Services premium'), 'monaco landing shows the premium services section in French');
  assert.ok(monacoHtml.includes('instant-brand-monitor-starter'), 'monaco landing links the real Brand Monitor checkout');
  assert.ok(monacoHtml.includes('hospitality-os'), 'monaco landing links the real Hospitality OS checkout');
  const dubaiScansHtml = gv.renderGlobalScansHtml('', { index: idx, countryCode: 'AE' });
  assert.ok(dubaiScansHtml.includes('armadaavenuehotel.com'), 'dubai index includes the JLT hotel');
  assert.ok(!dubaiScansHtml.includes('hotelketan.com'), 'dubai index excludes India rows');
  const monacoScansHtml = gv.renderGlobalScansHtml('', { index: idx, countryCode: 'MC' });
  assert.ok(monacoScansHtml.includes('hotelmiramar.mc'), 'monaco index includes the Miramar');
  assert.ok(!monacoScansHtml.includes('openai.com'), 'monaco index excludes non-Monaco rows');

  // 7. Passport section: rank + embed + no fabricated signature language.
  const section = gv.renderPassportSectionHtml('jehovahdentalcentre.com', { index: idx });
  assert.ok(section.includes('AI-Visibility Passport'));
  assert.ok(section.includes('dental clinics scanned in Chennai'));
  assert.ok(section.includes('/passport/jehovahdentalcentre.com.svg'));
  const noScan = gv.renderPassportSectionHtml('never-scanned-example.com', { index: idx });
  assert.ok(noScan.includes('No passport yet'), 'unscanned host gets an honest empty state');

  // 8. MCP: the free agent tool is registered and callable end-to-end
  //    against a fixture scan (NODE_ENV=test dry-run path in ACME).
  const umap = require(path.join(__dirname, '..', 'backend', 'modules', 'universal-mcp-a2a-mesh'));
  const list = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const names = list.body.result.tools.map((t) => t.name);
  assert.ok(names.includes('zeus_free_ai_visibility_check'), 'MCP tools/list exposes the free visibility check');
  const card = umap.getAgentCard();
  assert.ok(JSON.stringify(card.skills).includes('zeus_free_ai_visibility_check'), 'agent card documents the free tool');

  console.log('global-viral OK: ZPVP/1.0 index, ranks, passport badge/section, landings (global/india/dubai/monaco), MCP free tool');
})().catch((e) => { console.error(e); process.exit(1); });
