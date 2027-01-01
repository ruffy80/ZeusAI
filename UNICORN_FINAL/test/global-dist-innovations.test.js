'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  // 1. require() isolation across all new modules
  await check('require() isolation: zero timers/handles on plain import', () => {
    const mods = [
      '../src/commerce/service-fit-manifest.js',
      '../src/commerce/gap-census.js',
      '../src/commerce/regional-eaa-packs.js',
      '../backend/lib/doc-radar-campaigns.js',
      '../integrations/github-action/zeusai-scan.js',
    ];
    for (const rel of mods) {
      const modPath = path.resolve(__dirname, rel);
      const out = execFileSync(process.execPath, [
        '-e',
        `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
      ], { encoding: 'utf8', timeout: 10000 }).trim();
      assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0, `${rel} leaked handle`);
    }
  });

  // 2. SERVICE-FIT/1.0 (Atlas I-3 + I-2)
  await check('SERVICE-FIT/1.0 emits live catalog fit profiles and attaches max-3 evidence-only shelf with safe ARP ref', () => {
    const sfm = require('../src/commerce/service-fit-manifest');
    const shelf = require('../src/commerce/public-shelf').publicShelf();
    const manifest = sfm.buildServiceFitManifest({ shelf, nowMs: Date.UTC(2027, 0, 1) });
    assert.strictEqual(manifest.ok, true);
    assert.strictEqual(manifest.protocol, 'SERVICE-FIT/1.0');
    assert.ok(manifest.serviceCount >= 50, `expected >= 50 buyable services, got ${manifest.serviceCount}`);
    const llms = manifest.services.find((s) => s.serviceId === 'instant-llms-express');
    assert.ok(llms && llms.listPriceUsd === 9 && llms.triggers.includes('llms_txt_present'));
    assert.ok(llms.checkoutUrl.startsWith('https://'));

    // I-2: 0 offers without evidence
    const empty = sfm.attachMatchedShelf({ audit: null, findings: [{ gapId: 'llms_txt_present' }], shelf });
    assert.strictEqual(empty.offerCount, 0);

    // I-2: valid refCode appended, unsafe refCode ignored
    const matched = sfm.attachMatchedShelf({
      domain: 'shop.example.com',
      audit: { checksTotal: 12, scannedAt: '2027-01-01T10:00:00Z' },
      findings: [{ gapId: 'llms_txt_present', issue: 'Missing llms.txt' }],
      refCode: 'PARTNER_01',
      shelf,
    });
    assert.ok(matched.offerCount > 0 && matched.offerCount <= 3);
    assert.strictEqual(matched.referralApplied, true);
    assert.ok(matched.offers[0].checkoutPath.includes('ref=PARTNER_01'));

    const badRef = sfm.attachMatchedShelf({
      domain: 'shop.example.com',
      audit: { checksTotal: 12, scannedAt: '2027-01-01T10:00:00Z' },
      findings: [{ gapId: 'llms_txt_present', issue: 'Missing llms.txt' }],
      refCode: 'evil"onclick=x',
      shelf,
    });
    assert.strictEqual(badRef.referralApplied, false);
    assert.ok(!badRef.offers[0].checkoutPath.includes('ref='));
  });

  // 3. GAP-CENSUS/1.0 (Atlas I-4)
  await check('GAP-CENSUS/1.0 refuses percentages below minSample and computes exact denominators above it', () => {
    const gc = require('../src/commerce/gap-census');
    const small = gc.buildGapCensus([{ host: 'a.com', checks: [{ id: 'llms_txt_present', pass: false }] }], { minSample: 5 });
    assert.strictEqual(small.status, 'insufficient_sample');
    assert.deepStrictEqual(small.gaps, []);
    assert.ok(gc.renderGapCensusMarkdown(small).includes('minimum required: 5'));

    const audits = [
      { host: 'www.a.com', scannedAt: '2027-01-01T00:00:00Z', score: 50, checks: [{ id: 'llms_txt_present', pass: false }] },
      { host: 'a.com', scannedAt: '2027-01-02T00:00:00Z', score: 80, checks: [{ id: 'llms_txt_present', pass: false }] }, // dedup keeps newer
      { host: 'b.com', scannedAt: '2027-01-01T00:00:00Z', score: 60, checks: [{ id: 'llms_txt_present', pass: false }, { id: 'security_hsts', pass: false }] },
      { host: 'c.com', scannedAt: '2027-01-01T00:00:00Z', score: 100, checks: [] },
      { host: 'd.com', scannedAt: '2027-01-01T00:00:00Z', score: 100, checks: [] },
      { host: 'e.com', scannedAt: '2027-01-01T00:00:00Z', score: 60, checks: [{ id: 'llms_txt_present', pass: false }] },
    ];
    const pub = gc.buildGapCensus(audits, { minSample: 5 });
    assert.strictEqual(pub.status, 'published');
    assert.strictEqual(pub.totalDomains, 5);
    assert.strictEqual(pub.gaps[0].gapId, 'llms_txt_present');
    assert.strictEqual(pub.gaps[0].affected, 3);
    assert.strictEqual(pub.gaps[0].total, 5);
    assert.strictEqual(pub.gaps[0].sharePct, 60);
    assert.strictEqual(pub.meanScore, 80); // (80+60+100+100+60)/5
    assert.ok(gc.renderGapCensusMarkdown(pub).includes('| `llms_txt_present` | 3 | 5 | 60% |'));
  });

  // 4. REGIONAL-EAA/1.0 (EN/DE/FR/ES/RO)
  await check('REGIONAL-EAA/1.0 serves honest localized packs with live shelf price', () => {
    const reg = require('../src/commerce/regional-eaa-packs');
    assert.deepStrictEqual(reg.listSupportedLanguages(), ['en', 'de', 'fr', 'es', 'ro']);
    const de = reg.getRegionalPack('de-DE');
    assert.strictEqual(de.lang, 'de');
    assert.strictEqual(de.listPriceUsd, 79);
    assert.ok(de.honestyNote.includes('keine manuelle Rechts-'));
    const fallback = reg.getRegionalPack('xx');
    assert.strictEqual(fallback.lang, 'en');
  });

  // 5. DOC-BRIEF/1.0 (DOC-RADAR -> WORLD-INTEL -> dated content briefs)
  await check('DOC-BRIEF/1.0 emits primary-source briefs and drops stale or non-HTTPS signals', () => {
    const drc = require('../backend/lib/doc-radar-campaigns');
    const out = drc.buildStandardAlertBriefs({
      signals: [
        { id: 's1', stale: false, sourceUrl: 'https://github.com/modelcontextprotocol/specification/releases/tag/v1', title: 'MCP v1', publishedAt: '2027-01-01T00:00:00Z', serviceIds: ['instant-ai-skill-safety-kit'] },
        { id: 's2', stale: true, sourceUrl: 'https://example.com/old', title: 'Old update', publishedAt: '2020-01-01T00:00:00Z' },
        { id: 's3', stale: false, sourceUrl: 'http://insecure.example.com', title: 'HTTP update', publishedAt: '2027-01-01T00:00:00Z' },
      ],
    });
    assert.strictEqual(out.briefCount, 1);
    assert.ok(out.briefs[0].sourceUrl.startsWith('https://'));
    assert.ok(out.briefs[0].freeScanUrl.endsWith('/ai-skill-safety'));
  });

  // 6. ZEUSAI-ACTION/1.0 GitHub Action scanner CLI
  await check('ZEUSAI-ACTION/1.0 blocks SSRF URLs and reports deterministic HTML/header/llms gaps', async () => {
    const action = require('../integrations/github-action/zeusai-scan');
    assert.strictEqual(action.isSafePublicUrl('http://127.0.0.1:8080'), false);
    assert.strictEqual(action.isSafePublicUrl('http://169.254.169.254'), false);
    assert.strictEqual(action.isSafePublicUrl('https://example.com'), true);

    const res = await action.scanUrl('https://example.com', {
      fetch: async (url) => {
        if (url.endsWith('/llms.txt')) return { ok: false, status: 404, text: '', headers: {} };
        return { ok: true, status: 200, text: '<html><body><img src="a.png"></body></html>', headers: {} };
      },
    });
    assert.strictEqual(res.ok, true);
    const ids = res.gaps.map((g) => g.gapId);
    assert.ok(ids.includes('wcag_missing_lang'));
    assert.ok(ids.includes('wcag_missing_img_alt'));
    assert.ok(ids.includes('structured_jsonld'));
    assert.ok(ids.includes('security_hsts'));
    assert.ok(ids.includes('security_csp'));
    assert.ok(ids.includes('llms_txt_present'));
    assert.ok(action.renderSummaryMarkdown(res).includes('https://zeusai.pro/services'));
  });

  // 7. Route wiring contracts
  await check('src/index.js and backend/index.js expose all global distribution endpoints', () => {
    const siteSrc = fs.readFileSync(path.join(ROOT, 'src', 'index.js'), 'utf8');
    assert.ok(siteSrc.includes("'/.well-known/service-fit.json'"));
    assert.ok(siteSrc.includes("'/api/service-fit/regional'"));
    assert.ok(siteSrc.includes("'/.well-known/gap-census.json'"));
    const backendSrc = fs.readFileSync(path.join(ROOT, 'backend', 'index.js'), 'utf8');
    assert.ok(backendSrc.includes("'/api/doc-radar/briefs'"));
  });

  console.log(`✅ global-dist-innovations: ${passed} tests passed`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
