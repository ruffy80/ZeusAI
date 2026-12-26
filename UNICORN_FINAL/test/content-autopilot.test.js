'use strict';

/**
 * Content Autopilot (CAP/1.0) — hermetic test.
 * Verifies: aggregation only from persisted scan records, the quality
 * gate holds thin/unverifiable drafts, publish writes the store + a
 * signed hash-chained provenance record, the 24h cadence blocks a
 * second publish, the kill-switch stops the run, the self-correction
 * pass issues a new signed version when the measured share moves, and
 * the DTO + sitemap surfaces expose the published article.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
process.env.CONTENT_AUTOPILOT_DIR = path.join(tmp, 'store');
const auditsPath = path.join(tmp, 'audits.jsonl');
process.env.CONTENT_AUTOPILOT_AUDITS_FILE = auditsPath;
delete process.env.AUTONOMY_KILL_SWITCH;
delete process.env.UNICORN_AUTONOMY;

const CHECKS = [
  { id: 'http_200', label: 'HTTP 200 Reachability', pass: true, fix: 'Ensure apex & www resolve cleanly with 200 OK.' },
  { id: 'title_present', label: 'SEO Title Tag', pass: true, fix: 'Add a title.' },
  { id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: false, fix: 'Publish /llms.txt at site root.' },
  { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: false, fix: 'Embed Schema.org JSON-LD.' },
];

function scan(host, at, gaps) {
  return JSON.stringify({
    host,
    url: 'https://' + host + '/',
    score: 62,
    checks: CHECKS,
    detectedGaps: gaps.map((id) => {
      const c = CHECKS.find((x) => x.id === id) || {};
      return { id, issue: c.label || id, remediation: c.fix || '' };
    }),
    hasLlmsTxt: false,
    hasJsonLd: false,
    scannedAt: at,
  });
}

/** n scans; the first `withGap` of them carry gapIds, the rest carry none. */
function writeScans(n, gapIds, withGap) {
  const lines = [];
  for (let i = 0; i < n; i++) {
    lines.push(scan('site' + i + '.example', '2026-12-2' + (i % 7) + 'T00:00:00.000Z', i < withGap ? gapIds : []));
  }
  fs.writeFileSync(auditsPath, lines.join('\n') + '\n', 'utf8');
}

(async () => {
  const cap = require('../src/seo/content-autopilot');

  // 1. Below the evidence floor: everything is held, nothing published.
  writeScans(10, ['llms_txt_present'], 10);
  let r = await cap.runDue({ force: true });
  assert.strictEqual(r.published, null, 'below MIN_SCANS nothing publishes');
  assert.ok(r.held.some((h) => h.reasons.includes('insufficient_scan_evidence')), 'hold reason recorded');
  assert.strictEqual(cap.listArticles().length, 0, 'store stays empty');

  // 2. With real evidence: aggregate is exact, gate passes, publish lands.
  writeScans(40, ['llms_txt_present', 'structured_jsonld'], 40);
  const agg = cap.aggregateScans();
  assert.strictEqual(agg.records, 40);
  assert.strictEqual(agg.uniqueHosts, 40);
  const llmsGap = agg.gaps.find((g) => g.id === 'llms_txt_present');
  assert.strictEqual(llmsGap.count, 40);
  assert.strictEqual(llmsGap.sharePct, 100);

  r = await cap.runDue({ force: true });
  assert.ok(r.published, 'first run publishes');
  assert.strictEqual(r.published.slug, 'how-many-websites-have-an-llms-txt-file');
  assert.strictEqual(r.published.signed, true, 'provenance record is Ed25519-signed');
  const articles = cap.listArticles();
  assert.strictEqual(articles.length, 1);
  const a = articles[0];
  assert.strictEqual(a.autopilot, true);
  assert.strictEqual(a.engine, 'ZeusAI Autonomous Engine');
  assert.ok(a.paragraphs.join(' ').includes('40'), 'article carries the measured count');
  assert.ok(!/guarantee|trusted by|skyrocket/i.test(a.paragraphs.join(' ')), 'no banned claims');

  // 3. Provenance chain verifies and is publicly readable per slug.
  const chain = cap.verifyProvenanceChain();
  assert.strictEqual(chain.ok, true, 'chain verifies: ' + JSON.stringify(chain));
  assert.strictEqual(chain.records, 1);
  assert.strictEqual(chain.signed, 1);
  const prov = cap.publicProvenance(a.slug);
  assert.strictEqual(prov.records.length, 1);
  assert.strictEqual(prov.records[0].payload.contentHash.length, 64);

  // 4. Cadence: a second run inside 24h publishes nothing new.
  r = await cap.runDue({});
  assert.strictEqual(r.published, null, 'cadence blocks second publish');
  assert.ok(r.held.some((h) => h.reasons.includes('cadence_24h')), 'cadence hold logged');

  // 5. Gate unit checks: a tampered number and a banned claim are held.
  const freshTopic = cap.pickTopic(agg, new Set());
  const good = cap.buildArticle(freshTopic, agg, { publishedAt: new Date().toISOString(), version: 1 });
  assert.strictEqual(cap.qualityGate(good, agg).ok, true, 'fresh article passes the gate');
  const tampered = JSON.parse(JSON.stringify(good));
  tampered.paragraphs[0] += ' In fact 98765 sites were checked twice.';
  assert.strictEqual(cap.qualityGate(tampered, agg).ok, false, 'unverifiable number is held');
  const bragging = JSON.parse(JSON.stringify(good));
  bragging.paragraphs[1] += ' We guarantee results.';
  assert.strictEqual(cap.qualityGate(bragging, agg).ok, false, 'banned claim is held');

  // 6. Self-correction: aggregate grows to 80 scans, only half still fail
  //    the llms check (share 100% -> 50%) -> new signed version.
  writeScans(80, ['llms_txt_present'], 40);
  const agg2 = cap.aggregateScans();
  assert.strictEqual(agg2.records, 80);
  assert.strictEqual(agg2.gaps.find((g) => g.id === 'llms_txt_present').sharePct, 50);
  r = await cap.runDue({ force: true });
  assert.ok(r.updated, 'stale article refreshed when the data moved');
  assert.strictEqual(r.updated.slug, a.slug);
  assert.strictEqual(r.updated.version, 2);
  const after = cap.getArticle(a.slug);
  assert.strictEqual(after.version, 2);
  assert.strictEqual(after.scansCounted, 80);
  const chain2 = cap.verifyProvenanceChain();
  assert.strictEqual(chain2.ok, true, 'chain still verifies after update');
  assert.ok(chain2.records >= 2, 'update appended to the chain');

  // 7. Kill-switch stops everything.
  process.env.AUTONOMY_KILL_SWITCH = '1';
  r = await cap.runDue({ force: true });
  assert.strictEqual(r.skipped, 'kill_switch');
  delete process.env.AUTONOMY_KILL_SWITCH;

  // 8. Surfaces: DTO resolves the article + sitemap lists it.
  const dto = require('../src/site/v2/discover-trust-os');
  const found = dto.article('/insights/' + a.slug);
  assert.ok(found && found.slug === a.slug, 'DTO article() resolves the autopilot article');
  assert.ok(dto.publicPaths().includes('/insights/' + a.slug), 'DTO publicPaths includes it');
  const html = dto.pageArticle(a.slug);
  assert.ok(html.includes('ZeusAI Autonomous Engine'), 'article page carries the engine byline');
  assert.ok(html.includes('Measured facts'), 'article page renders the facts list');
  const seo = require('../src/seo/sitemap-helpers');
  const entries = seo.publicBlogEntries();
  assert.ok(entries.some((e) => e.path === '/insights/' + a.slug), 'sitemap blog entries include it');
  const urlset = seo.insightsUrlset('https://zeusai.pro');
  assert.ok(urlset.includes('/insights/' + a.slug + '</loc>'), 'served insights urlset includes it');
  assert.ok(seo.masterSitemapIndexXml('https://zeusai.pro').includes('/sitemap-insights.xml</loc>'), 'master index lists the insights urlset');

  console.log('[OK] content-autopilot · aggregate + gate + publish + signed chain + cadence + self-correction + kill-switch + surfaces');
})().catch((e) => { console.error(e); process.exit(1); });
