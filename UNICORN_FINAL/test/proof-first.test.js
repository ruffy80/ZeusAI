'use strict';

/**
 * proof-first.test.js — PROOF-FIRST/1.0 (WP-172)
 *
 * Deterministic: the store lives in a per-run temp dir; the catalog
 * is an injected fixture at the real public prices; pack rendering
 * runs the real delivery machinery (money-services FIX_FILES +
 * dfy-automation extractFileContent) so the byte-identity check
 * compares the sealed pack against what a paid order would ship.
 * Covers the honesty invariants: packs only for file-fixable
 * classes, exact projected checks, stable fingerprints, the
 * FULFIL-gate-only guarantee, no fingerprint in NEEDS_SCAN drafts,
 * and the companion annotation inside the existing offer cap.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-first-'));
process.env.COMMERCE_DATA_DIR = dataDir;

const proofFirst = require('../src/commerce/proof-first');
const hunter = require('../src/commerce/upwork-hunter');
const companion = require('../src/commerce/client-companion');
const money = require('../src/commerce/money-services');
const dfy = require('../src/commerce/dfy-automation');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log('ok -', name); }); }

const CATALOG = {
  'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19 },
  'instant-website-audit': { id: 'instant-website-audit', title: 'Instant Website SEO, AI-Search & Security Audit', priceUSD: 49 },
  'instant-llms-express': { id: 'instant-llms-express', title: 'Express /llms.txt + AI-Crawler robots.txt Starter Pack', priceUSD: 9 },
  'instant-seo-content-pack': { id: 'instant-seo-content-pack', title: 'Publish-Ready SEO, AEO & AI-Search Content Pack', priceUSD: 79 },
  'instant-eaa-wcag-fix-kit': { id: 'instant-eaa-wcag-fix-kit', title: 'EAA / BFSG & WCAG 2.2 AA Quick-Fix CLI Kit', priceUSD: 79 },
  'instant-security-headers-pqc-kit': { id: 'instant-security-headers-pqc-kit', title: 'HTTP Security Headers & PQC TLS Readiness Hardening Kit', priceUSD: 99 },
  'instant-citation-monitor-starter': { id: 'instant-citation-monitor-starter', title: 'AI Citation & Competitor Monitor — Starter', priceUSD: 99, billing: 'monthly' },
  'instant-brand-monitor-starter': { id: 'instant-brand-monitor-starter', title: 'Brand Impersonation & Phishing Monitor — Starter', priceUSD: 349, billing: 'monthly' },
  'instant-website-audit-monitor': { id: 'instant-website-audit-monitor', title: 'Instant Website Audit Monitor', priceUSD: 49, billing: 'monthly' },
  'instant-content-autopilot': { id: 'instant-content-autopilot', title: 'Content Autopilot', priceUSD: 149, billing: 'monthly' },
  'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'Done-For-You Fix — Starter', priceUSD: 299 },
  'instant-dfy-fix-growth': { id: 'instant-dfy-fix-growth', title: 'Done-For-You Fix — Growth', priceUSD: 599 },
  'instant-dfy-fix-scale': { id: 'instant-dfy-fix-scale', title: 'Done-For-You Fix — Scale', priceUSD: 999 },
};
const catalogById = (id) => CATALOG[id] || null;
const NOW = () => '2027-01-02T09:00:00.000Z';

const FULL_SCAN = {
  domain: 'franklinpetsitting.com',
  score: 33,
  scannedAt: '2027-01-02T08:00:00.000Z',
  findings: [
    { gapId: 'llms_txt_present', issue: '/llms.txt missing (404)' },
    { gapId: 'robots_txt_ai_crawlers', issue: 'robots.txt sets no rules for AI crawlers' },
    { gapId: 'structured_jsonld', issue: 'No Schema.org JSON-LD found' },
    { gapId: 'security_hsts', issue: 'HSTS header missing' },
    { gapId: 'security_csp', issue: 'CSP header missing' },
    { gapId: 'sitemap_present', issue: '/sitemap.xml missing' },
    { gapId: 'meta_description', issue: 'Meta description missing' },
    { gapId: 'single_h1', issue: 'Multiple H1 elements' },
  ],
};

const sha256 = (t) => crypto.createHash('sha256').update(String(t), 'utf8').digest('hex');

(async () => {
  await check('pack is generated for the file-fixable classes, with exactly the deterministic projected checks', async () => {
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    assert.ok(rec, 'a pack must be built from file-fixable findings');
    assert.equal(rec.domain, 'franklinpetsitting.com');
    assert.deepEqual(rec.projectedGreenChecks, [
      'llms_txt_present', 'robots_txt_ai_crawlers', 'sitemap_present',
      'structured_jsonld', 'security_hsts', 'security_csp',
    ]);
    assert.deepEqual(rec.fixKeys.slice().sort(), ['headers', 'jsonld', 'llms', 'robots', 'sitemap']);
    assert.equal(rec.files.length, 5);
    // The theme-edit gaps in the same scan are NOT covered.
    assert.ok(!rec.coveredGapIds.includes('meta_description'));
    assert.ok(!rec.coveredGapIds.includes('single_h1'));
    assert.equal(rec.unlockServiceId, 'instant-ai-fix-pack');
    // No fix content leaks into the record: titles/hashes only.
    const raw = JSON.stringify(rec);
    assert.ok(!raw.includes('User-agent: GPTBot'), 'record must not carry file bodies');
    assert.ok(!raw.includes('application/ld+json'), 'record must not carry file bodies');
  });

  await check('theme-edit / copy / schema-merge gaps alone never produce a pack', async () => {
    const scan = {
      domain: 'beachboho.com.au',
      score: 92,
      findings: [
        { gapId: 'schema_product_split', issue: 'Product structured data split across two entities' },
        { gapId: 'schema_breadcrumb_missing', issue: 'BreadcrumbList absent' },
        { gapId: 'h1_no_text_bearing', issue: 'Homepage has no text-bearing H1' },
        { gapId: 'thin_content_no_faq', issue: 'Product descriptions are thin' },
        { gapId: 'canonical_present', issue: 'Canonical missing' },
        { gapId: 'og_social_cards', issue: 'OpenGraph cards missing' },
      ],
    };
    assert.equal(proofFirst.buildSealedPack(scan, { now: NOW }), null);
    assert.deepEqual(proofFirst.projectedGreenChecksFor(scan), []);
  });

  await check('a mixed scan seals only the file-fixable subset', async () => {
    const scan = {
      domain: 'mixed.example.com',
      findings: [
        { gapId: 'schema_product_split', issue: 'split schema' },
        { gapId: 'llms_txt_present', issue: 'llms missing' },
      ],
    };
    const rec = proofFirst.buildSealedPack(scan, { now: NOW });
    assert.ok(rec);
    assert.deepEqual(rec.projectedGreenChecks, ['llms_txt_present']);
    assert.deepEqual(rec.coveredGapIds, ['llms_txt_present']);
    assert.deepEqual(rec.files.map((f) => f.path), ['llms.txt']);
  });

  await check('fingerprint is stable for identical inputs and differs across domains', async () => {
    const a = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    const b = proofFirst.buildSealedPack(FULL_SCAN, { now: () => '2030-06-06T00:00:00.000Z' });
    assert.equal(a.fingerprint, b.fingerprint, 'createdAt must not enter the fingerprint');
    assert.match(a.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(a.fingerprintShort, a.fingerprint.slice(0, 16));
    const other = proofFirst.buildSealedPack(Object.assign({}, FULL_SCAN, { domain: 'greenbarnfranklin.com' }), { now: NOW });
    assert.notEqual(a.fingerprint, other.fingerprint);
  });

  await check('sealed files are byte-identical to the delivery rendering (FIX_FILES via extractFileContent)', async () => {
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    for (const f of rec.files) {
      const entry = money.FIX_FILES.find((x) => dfy.FILE_PATHS[x.key] === f.path);
      assert.ok(entry, 'every sealed file is a FIX_FILES entry: ' + f.path);
      const content = dfy.extractFileContent(entry.file(rec.domain));
      assert.equal(f.sha256, sha256(content), 'hash must match the delivery rendering for ' + f.path);
      assert.equal(f.bytes, Buffer.byteLength(content, 'utf8'));
    }
  });

  await check('sealScan persists via the store, findSealedForDomain reads it back, re-sealing is idempotent', async () => {
    proofFirst._resetForTests();
    hunter._resetForTests();
    const rec = await proofFirst.sealScan(FULL_SCAN, { now: NOW });
    assert.ok(rec);
    const found = proofFirst.findSealedForDomain('franklinpetsitting.com');
    assert.ok(found);
    assert.equal(found.fingerprint, rec.fingerprint);
    const again = await proofFirst.sealScan(FULL_SCAN, { now: NOW });
    assert.equal(again.fingerprint, rec.fingerprint);
    const lines = fs.readFileSync(proofFirst.storeFile(), 'utf8').trim().split('\n').filter(Boolean);
    assert.equal(lines.length, 1, 're-sealing an unchanged scan appends nothing');
    assert.equal(proofFirst.findSealedForDomain('unknown-domain.example'), null);
  });

  await check('fail-soft: garbage scans yield null, never a throw and never a partial record', async () => {
    assert.equal(proofFirst.buildSealedPack(null), null);
    assert.equal(proofFirst.buildSealedPack({}), null);
    assert.equal(proofFirst.buildSealedPack({ domain: 'not a domain', findings: [{ gapId: 'llms_txt_present' }] }), null);
    assert.equal(proofFirst.buildSealedPack({ domain: 'ok.example.com', findings: [] }), null);
    assert.equal(await proofFirst.sealScan(null), null);
    assert.equal(proofFirst.offerBlockFor(null), null);
    assert.equal(proofFirst.offerBlockFor({ domain: 'x.example.com' }), null);
  });

  await check('guarantee exists only for FULFIL-gated SKUs', async () => {
    assert.equal(proofFirst.guaranteeFor('instant-ai-fix-pack'), true);
    assert.equal(proofFirst.guaranteeFor('unicorn:ai-fix-pack'), true);
    assert.equal(proofFirst.guaranteeFor('instant-dfy-fix-starter'), true);
    assert.equal(proofFirst.guaranteeFor('instant-website-audit'), false);
    assert.equal(proofFirst.guaranteeFor('instant-website-audit-monitor'), false);
    assert.equal(proofFirst.guaranteeFor('instant-seo-content-pack'), false);
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    const gated = proofFirst.offerBlockFor(rec, { catalogById });
    assert.equal(gated.guarantee, true);
    assert.ok(gated.lines.some((l) => l.includes('Fix-or-refund')), 'gated block carries the guarantee line');
    const ungated = proofFirst.offerBlockFor(rec, { catalogById, serviceId: 'instant-website-audit-monitor' });
    assert.equal(ungated.guarantee, false);
    assert.ok(!ungated.lines.some((l) => l.includes('Fix-or-refund')), 'no guarantee line for a non-gated SKU');
    assert.ok(!ungated.lines.some((l) => /refund/i.test(l)), 'no refund wording at all for a non-gated SKU');
  });

  await check('offer block shows fingerprint + projected checks and no fix content', async () => {
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    const block = proofFirst.offerBlockFor(rec, { catalogById });
    assert.ok(block);
    const text = block.lines.join('\n');
    assert.ok(text.includes(rec.fingerprintShort), 'block shows the short fingerprint');
    assert.ok(text.includes('AI Agent Readiness (/llms.txt)'), 'block names the projected checks');
    assert.ok(text.includes('XML Sitemap (/sitemap.xml)'));
    assert.ok(text.includes('Unlock the sealed pack with the $19 Fix Pack'), 'unlock priced live from the catalog');
    assert.ok(!text.includes('User-agent: GPTBot'), 'no fix content leaks');
    assert.ok(!text.includes('max-age=31536000'), 'no fix content leaks');
    // Price cannot be resolved -> the block is withheld, never priced from memory.
    assert.equal(proofFirst.offerBlockFor(rec, { catalogById: () => null }), null);
  });

  const localSeoJob = {
    id: '~022139124938059071840',
    title: 'Local SEO & Website Updates Needed',
    description: 'Local SEO and website updates for franklinpetsitting.com and greenbarnfranklin.com. Ongoing monthly work.',
    budgetType: 'hourly',
    client: { paymentVerified: true, rating: 5.0, totalSpent: 24000, hireRate: 0.9 },
    domain: 'franklinpetsitting.com',
    url: 'https://www.upwork.com/jobs/~022139124938059071840',
  };

  await check('hunter draft carries the PROOF-FIRST block when a sealed record exists for the scan', async () => {
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    const a = hunter.analyzeJob(localSeoJob, { catalogById, now: NOW, scan: FULL_SCAN, proofFirst: rec });
    assert.ok(a.draft);
    assert.equal(a.draft.state, 'ready');
    assert.ok(a.draft.proofFirst, 'draft exposes the proofFirst annotation');
    assert.equal(a.draft.proofFirst.fingerprint, rec.fingerprint);
    assert.ok(a.draft.text.includes(rec.fingerprintShort), 'draft text shows the fingerprint');
    assert.ok(a.draft.text.includes('turns exactly these checks green'), 'draft text names the projected checks');
    assert.ok(a.draft.text.includes('Fix-or-refund'), 'draft carries the gated guarantee line');
  });

  await check('hunter draft picks the block up from the store without an injected record', async () => {
    const a = hunter.analyzeJob(localSeoJob, { catalogById, now: NOW, scan: FULL_SCAN });
    assert.ok(a.draft.proofFirst, 'store-sealed record annotates the draft');
    assert.ok(a.draft.text.includes('SHA-256 fingerprint'));
  });

  await check('a stale record from an older scan never annotates a draft built on newer evidence', async () => {
    const newerScan = {
      domain: 'franklinpetsitting.com',
      score: 58,
      findings: [{ gapId: 'security_hsts', issue: 'HSTS header missing' }],
    };
    const a = hunter.analyzeJob(localSeoJob, { catalogById, now: NOW, scan: newerScan });
    assert.equal(a.draft.proofFirst, null, 'projected checks must all be measured in the supplied scan');
    assert.ok(!a.draft.text.includes('SHA-256 fingerprint'));
  });

  await check('NEEDS_SCAN drafts never contain a fingerprint, even with a sealed record in the store', async () => {
    const a = hunter.analyzeJob(localSeoJob, { catalogById, now: NOW });
    assert.equal(a.draft.state, 'needs_scan');
    assert.equal(a.draft.proofFirst, null);
    assert.ok(!a.draft.text.includes('fingerprint'), 'no fingerprint wording before a scan exists');
    assert.ok(!a.draft.text.includes('SHA-256'));
  });

  await check('companion annotates its Fix Pack offer with the sealed record, inside the cap', async () => {
    const audit = {
      domain: 'franklinpetsitting.com',
      score: 33,
      scannedAt: '2027-01-02T08:00:00.000Z',
      checks: [
        { id: 'llms_txt_present', pass: false, label: '/llms.txt missing' },
        { id: 'security_hsts', pass: false, label: 'HSTS header missing' },
        { id: 'title_present', pass: true, label: 'Title present' },
      ],
    };
    const findings = [
      { gapId: 'llms_txt_present', issue: '/llms.txt missing (404)', remediation: '' },
      { gapId: 'security_hsts', issue: 'HSTS header missing', remediation: '' },
    ];
    const rec = proofFirst.buildSealedPack(FULL_SCAN, { now: NOW });
    const deps = { catalogById, getProofFirst: () => rec };
    const offers = companion.buildOffers('franklinpetsitting.com', audit, findings, [], deps, null);
    assert.ok(offers.length >= 1 && offers.length <= 3, 'the max-3 offer cap is untouched');
    const fix = offers.find((x) => x.serviceId === 'instant-ai-fix-pack');
    assert.ok(fix, 'the Fix Pack offer exists for these findings');
    assert.ok(fix.proofFirst, 'the Fix Pack offer carries the annotation');
    assert.equal(fix.proofFirst.fingerprint, rec.fingerprint);
    assert.deepEqual(fix.proofFirst.projectedGreenChecks, rec.projectedGreenChecks);
    const bare = companion.buildOffers('franklinpetsitting.com', audit, findings, [], { catalogById, getProofFirst: () => null }, null);
    const bareFix = bare.find((x) => x.serviceId === 'instant-ai-fix-pack');
    assert.ok(bareFix && !bareFix.proofFirst, 'no record -> no annotation');
  });

  console.log('\nproof-first.test.js: ' + passed + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
