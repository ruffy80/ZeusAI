'use strict';

/**
 * upwork-hunter.test.js — UPWORK-HUNTER/1.0 (WP-154)
 *
 * Deterministic: the catalog is an injected fixture at the real
 * public prices; the ledger lives in a per-run temp dir; the
 * VALUE-COMPARE module is injected as a stub with the real totals
 * shape. Covers need extraction, the hard fit filters, the
 * BORDERLINE rating rule, Fix-Pack-first draft composition, the
 * no-invented-findings law, the decision ledger fold, and budget
 * anchoring in both regimes (anchored + under-budget).
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upwork-hunter-'));
process.env.COMMERCE_DATA_DIR = dataDir;

const hunter = require('../src/commerce/upwork-hunter');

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
const NOW = () => '2027-01-01T09:00:00.000Z';

const beachBohoJob = {
  id: '~022138847250612877246',
  title: 'SEO for Website',
  description: 'We need SEO for our Shopify store beachboho.com.au — waterproof jewellery, handmade, sterling silver 925. Improve our visibility in Google and AI search results.',
  budgetType: 'fixed',
  budgetAmount: 200,
  client: { paymentVerified: true, rating: 2.0, totalSpent: 62, hireRate: 0.5 },
  clientName: 'Kathleen',
  domain: 'beachboho.com.au',
  url: 'https://www.upwork.com/jobs/~022138847250612877246',
};

(async () => {
  await check('Beach-Boho-like job -> BORDERLINE (CLIENT_RATING), Fix Pack first, NEEDS_SCAN draft', async () => {
    hunter._resetForTests();
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    assert.equal(a.verdict, 'BORDERLINE');
    assert.ok(a.reasons.includes('CLIENT_RATING'), 'rating 2.0 must be the borderline reason');
    assert.ok(a.classes.includes('audit') && a.classes.includes('schema'), 'SEO job maps to audit+schema');
    assert.equal(a.services[0].serviceId, 'instant-ai-fix-pack', 'Fix Pack leads the matched set');
    assert.equal(a.services[0].priceUsd, 19, 'price resolved live from the catalog');
    assert.equal(a.cheapestServiceUsd, 19);
    assert.equal(a.domain, 'beachboho.com.au');
    assert.equal(a.scanUrl, 'https://zeusai.pro/audit/beachboho.com.au');
    assert.equal(a.needsScan, true);
    assert.ok(a.draft, 'BORDERLINE still produces a draft for the owner decision');
    assert.equal(a.draft.state, 'needs_scan');
    assert.ok(a.draft.text.includes('https://zeusai.pro/audit/beachboho.com.au'), 'draft names the scan URL');
    assert.ok(a.draft.text.includes('$19'), 'draft carries the live Fix Pack price');
    assert.ok(a.draft.text.includes('fully credited toward the $49'), 'draft carries the registered credit line');
    assert.ok(a.draft.text.includes('Hi Kathleen'), 'draft greets the client by name');
    assert.equal(a.connectsEstimate.amount, 10);
    assert.equal(a.connectsEstimate.source, 'default');
  });

  await check('a draft without scan input contains no invented findings', async () => {
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    assert.ok(!/\b\d{1,3}\s?\/\s?100\b/.test(a.draft.text), 'no score may appear before a scan exists');
    assert.ok(!/scored/i.test(a.draft.text), 'no scoring claim before a scan exists');
    assert.ok(!/found \d+ concrete gap/i.test(a.draft.text), 'no gap count before a scan exists');
    assert.ok(a.draft.text.includes('Nothing in this proposal claims a result that has not been measured'));
  });

  await check('clean schema job -> FIT with a priced, ready draft', async () => {
    const job = {
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks and the breadcrumbs are missing.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    };
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.verdict, 'FIT');
    assert.deepEqual(a.classes, ['schema']);
    assert.equal(a.services[0].serviceId, 'instant-ai-fix-pack');
    assert.equal(a.draft.state, 'ready');
    assert.equal(a.draft.needsScan, false);
    assert.ok(a.draft.text.includes('$19'));
    assert.ok(a.draft.text.includes('signed Proof-of-Fix'), 'draft carries the registered proof line');
  });

  await check('unverified payment -> NO_FIT, no draft', async () => {
    const job = Object.assign({}, beachBohoJob, { client: { paymentVerified: false, rating: 5.0, totalSpent: 0 } });
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.verdict, 'NO_FIT');
    assert.deepEqual(a.reasons, ['PAYMENT_UNVERIFIED']);
    assert.equal(a.draft, null);
  });

  await check('unrelated job (logo design) -> NO_FIT, no matched class', async () => {
    const job = {
      title: 'Design a logo for my coffee brand',
      description: 'Need a modern logo and a small identity pack for a new coffee shop.',
      budgetType: 'fixed',
      budgetAmount: 300,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 1000 },
    };
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.verdict, 'NO_FIT');
    assert.deepEqual(a.reasons, ['NO_MATCHED_NEED']);
    assert.deepEqual(a.classes, []);
    assert.equal(a.draft, null);
  });

  await check('fixed budget below the cheapest matched service -> NO_FIT', async () => {
    const job = Object.assign({}, beachBohoJob, { budgetAmount: 10, client: { paymentVerified: true, rating: 5.0, totalSpent: 900 } });
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.verdict, 'NO_FIT');
    assert.ok(a.reasons.includes('BUDGET_BELOW_CHEAPEST_MATCH'));
    assert.equal(a.cheapestServiceUsd, 19);
  });

  await check('hourly budget never fails the budget filter; it is noted', async () => {
    const job = Object.assign({}, beachBohoJob, {
      budgetType: 'hourly', budgetAmount: 19,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 3000, hireRate: 0.67 },
    });
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.verdict, 'FIT');
    assert.ok(a.reasons.includes('BUDGET_HOURLY_NOTED'));
  });

  await check('with a real scan supplied, the draft carries measured findings + VALUE-COMPARE totals', async () => {
    const scan = {
      domain: 'beachboho.com.au',
      score: 92,
      scannedAt: '2027-01-01T06:53:00.000Z',
      findings: [{ gapId: 'single_h1', issue: 'Single Semantic H1 — use exactly one semantic <h1> matching primary buyer intent' }],
    };
    const valueCompare = {
      buildValueComparison: () => ({ totals: { humanPriceLowUsd: 779, humanPriceHighUsd: 4500, humanHoursComplete: false, zeusPriceUsd: 147 } }),
    };
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW, scan, valueCompare });
    assert.equal(a.needsScan, false);
    assert.equal(a.draft.state, 'ready');
    assert.ok(a.draft.text.includes('92/100'), 'measured score appears once a scan exists');
    assert.ok(a.draft.text.includes('Single Semantic H1'), 'measured finding appears');
    assert.ok(a.draft.text.includes('$779') && a.draft.text.includes('$147'), 'VALUE-COMPARE totals appear');
  });

  await check('ledger: processJob folds drafted -> submitted; NO_FIT folds skipped', async () => {
    hunter._resetForTests();
    const { record } = hunter.processJob(beachBohoJob, { catalogById, now: NOW });
    assert.equal(record.state, 'drafted');
    assert.equal(record.verdict, 'BORDERLINE');
    assert.deepEqual(record.matchedSkus, ['instant-ai-fix-pack', 'instant-website-audit']);
    assert.equal(record.needsScan, true);
    const submitted = hunter.markSubmitted(record.jobId, { connectsSpent: 10, proposalUrl: 'https://www.upwork.com/nx/proposals/2138891879591845889' });
    assert.equal(submitted.state, 'submitted');
    assert.equal(submitted.connectsSpent, 10);
    const bad = hunter.processJob(Object.assign({}, beachBohoJob, {
      id: '~02badjob', client: { paymentVerified: false },
    }), { catalogById, now: NOW });
    assert.equal(bad.record.state, 'skipped');
    const all = hunter.listDecisions();
    assert.equal(all.length, 2);
    assert.equal(hunter.listDecisions({ state: 'submitted' }).length, 1);
    const raw = fs.readFileSync(path.join(dataDir, 'upwork-hunter-decisions.jsonl'), 'utf8').trim().split('\n');
    assert.equal(raw.length, 3, 'append-only: drafted + submitted + skipped lines');
  });

  await check('standing rule 2027-01-02: NEEDS_SCAN draft carries both statements and still claims no findings', async () => {
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    assert.equal(a.draft.state, 'needs_scan');
    assert.ok(a.draft.text.includes('specially trained in the specific domains this job requires'), 'statement (a) present');
    assert.ok(a.draft.text.includes('Website SEO / AI-search & security audit'), 'audit domain named from the matched classes');
    assert.ok(a.draft.text.includes('Structured data & on-page technical fixes'), 'schema domain named from the matched classes');
    assert.ok(a.draft.text.includes('deep scan'), 'statement (b) present');
    assert.ok(a.draft.text.includes('hidden problems you do not know about yet'), 'deep-scan line names the hidden-problem hunt');
    assert.ok(a.draft.text.includes('measured on your live site'), 'deep-scan line binds findings to live measurement');
    assert.ok(!/\b\d{1,3}\s?\/\s?100\b/.test(a.draft.text), 'NEEDS_SCAN still carries no score');
    assert.ok(!/found \d+ concrete gap/i.test(a.draft.text), 'NEEDS_SCAN still carries no gap count');
    assert.ok(!/scored/i.test(a.draft.text), 'NEEDS_SCAN still makes no scoring claim');
  });

  await check('standing rule: statement (a) follows the matched classes — it differs between jobs', async () => {
    const schemaJob = {
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks and the breadcrumbs are missing.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    };
    const contentJob = {
      title: 'Write blog posts and product descriptions for our store',
      description: 'We need blog articles and product descriptions written for our online store, published weekly.',
      budgetType: 'fixed',
      budgetAmount: 300,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 1500, hireRate: 0.9 },
    };
    const aSchema = hunter.analyzeJob(schemaJob, { catalogById, now: NOW });
    const aContent = hunter.analyzeJob(contentJob, { catalogById, now: NOW });
    assert.deepEqual(aSchema.classes, ['schema']);
    assert.deepEqual(aContent.classes, ['content']);
    const lineOf = (text) => text.split('\n').find((l) => l.includes('specially trained in the specific domains'));
    assert.ok(lineOf(aSchema.draft.text).includes('Structured data & on-page technical fixes'), 'schema job names the schema domain');
    assert.ok(!lineOf(aSchema.draft.text).includes('SEO / AI-search content'), 'schema job must not claim the content domain');
    assert.ok(lineOf(aContent.draft.text).includes('SEO / AI-search content'), 'content job names the content domain');
    assert.ok(!lineOf(aContent.draft.text).includes('Structured data'), 'content job must not claim the schema domain');
    assert.notEqual(lineOf(aSchema.draft.text), lineOf(aContent.draft.text), 'the named domains change with the job');
    assert.ok(aContent.draft.text.includes('deep scan'), 'statement (b) present on the content draft too');
  });

  await check('standing rule: a scan-backed draft carries both statements alongside its measured findings', async () => {
    const scan = {
      domain: 'beachboho.com.au',
      score: 92,
      scannedAt: '2027-01-01T06:53:00.000Z',
      findings: [{ gapId: 'single_h1', issue: 'Single Semantic H1 — use exactly one semantic <h1> matching primary buyer intent' }],
    };
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW, scan });
    assert.equal(a.draft.state, 'ready');
    assert.ok(a.draft.text.includes('specially trained in the specific domains this job requires'), 'statement (a) present');
    assert.ok(a.draft.text.includes('deep scan'), 'statement (b) present');
    assert.ok(a.draft.text.includes('92/100'), 'measured findings still come only from the real scan');
  });

  await check('subscription element: a declared ongoing need names the fitting subscription at its live price, prevention-framed', async () => {
    const brandJob = {
      title: 'Brand monitoring: watch for typosquat domains impersonating our brand',
      description: 'Impersonation and typosquat domains keep appearing against our brand. We need them caught early, every time one shows up.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 8000, hireRate: 0.9 },
    };
    const a = hunter.analyzeJob(brandJob, { catalogById, now: NOW });
    assert.equal(a.verdict, 'FIT');
    assert.deepEqual(a.classes, ['brand']);
    assert.ok(a.draft.subscriptionOffer, 'a fit signal produces a subscription offer');
    assert.equal(a.draft.subscriptionOffer.serviceId, 'instant-brand-monitor-starter');
    const prevention = a.draft.text.split('\n').find((l) => l.includes('do not come back'));
    assert.ok(prevention, 'prevention-framed subscription line present');
    assert.ok(prevention.includes('Brand Impersonation & Phishing Monitor — Starter'), 'the fitting subscription is named');
    assert.ok(prevention.includes('$349/month'), 'live catalog price on the line');
    assert.ok(prevention.includes('prepaid 30-day term'), 'BILLSEM prepaid terms on the line');
    assert.ok(a.draft.text.includes("whenever ZeusAI's checks find something new"), 'CLIENT-SIGNAL closing line present');
  });

  await check('subscription element: ongoing local/SEO work fits the Monitor; no fit signals -> no subscription line', async () => {
    const localJob = {
      title: 'Local SEO & website updates needed',
      description: 'Our two sites need local SEO and ongoing monthly website updates — pages change every month and rankings slip when they do.',
      budgetType: 'fixed',
      budgetAmount: 400,
      client: { paymentVerified: true, rating: 5.0, totalSpent: 24000, hireRate: 0.95 },
    };
    const a = hunter.analyzeJob(localJob, { catalogById, now: NOW });
    assert.ok(a.draft.subscriptionOffer, 'ongoing declared work is a fit signal');
    assert.equal(a.draft.subscriptionOffer.serviceId, 'instant-website-audit-monitor');
    const prevention = a.draft.text.split('\n').find((l) => l.includes('do not come back'));
    assert.ok(prevention && prevention.includes('$49/month'), 'Monitor named at its live price');

    const schemaJob = {
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks and the breadcrumbs are missing.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    };
    const b = hunter.analyzeJob(schemaJob, { catalogById, now: NOW });
    assert.equal(b.draft.subscriptionOffer, null, 'no fit signals -> no subscription offer');
    assert.ok(!b.draft.text.includes('do not come back'), 'no subscription line without fit signals');
    assert.ok(b.draft.text.includes("whenever ZeusAI's checks find something new"), 'CLIENT-SIGNAL closing line is in every draft');
  });

  await check('subscription element: a SUBFIT offerable fit is named at its live price; a gated fit is never offered', async () => {
    const scan = {
      domain: 'beachboho.com.au',
      score: 92,
      scannedAt: '2027-01-01T06:53:00.000Z',
      findings: [{ gapId: 'single_h1', issue: 'Single Semantic H1 — use exactly one semantic <h1> matching primary buyer intent' }],
    };
    const subscriptionFit = {
      assessSubscriptionFit: () => ({
        protocol: 'SUBFIT/1.0', domain: 'beachboho.com.au', assessed: true,
        fits: [{
          serviceId: 'instant-citation-monitor-starter', family: 'citation_monitor', status: 'offerable',
          title: 'AI Citation & Competitor Monitor — Starter', priceUSD: 59,
          reasons: ['AI-citation surface gaps measured open on the 2027-01-01 scan: llms_txt_present.'],
        }],
      }),
    };
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW, scan, subscriptionFit });
    assert.equal(a.draft.subscriptionOffer.source, 'subfit');
    const prevention = a.draft.text.split('\n').find((l) => l.includes('do not come back'));
    assert.ok(prevention && prevention.includes('AI Citation & Competitor Monitor — Starter'), 'SUBFIT fit named');
    assert.ok(prevention.includes('$59/month'), 'SUBFIT live price carried into the draft');

    const gatedFit = {
      assessSubscriptionFit: () => ({
        protocol: 'SUBFIT/1.0', domain: 'beachboho.com.au', assessed: true,
        fits: [{
          serviceId: 'instant-citation-monitor-starter', family: 'citation_monitor', status: 'gated_cost_cap',
          title: 'AI Citation & Competitor Monitor — Starter', priceUSD: 59, reasons: ['gated'],
        }],
      }),
    };
    const b = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW, scan, subscriptionFit: gatedFit });
    assert.equal(b.draft.subscriptionOffer, null, 'a cost-cap-gated fit is never offered');
    assert.ok(!b.draft.text.includes('do not come back'), 'no subscription line for a gated fit');
  });

  await check('ladder: a multi-gap scan lists every gap-matched priced service plus the DFY tier, in ladder order', async () => {
    const job = {
      title: 'Website audit for our online store',
      description: 'Please run a full website audit of our store and tell us what is wrong.',
      budgetType: 'fixed',
      budgetAmount: 1000,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 5000, hireRate: 0.9 },
      domain: 'example-store.com',
    };
    const scan = {
      domain: 'example-store.com',
      score: 61,
      scannedAt: '2027-01-02T08:00:00.000Z',
      findings: [
        { gapId: 'llms_txt_present', issue: 'No /llms.txt file for AI crawlers' },
        { gapId: 'schema_product_split', issue: 'Product structured data split across two entities' },
        { gapId: 'thin_content_no_faq', issue: 'Thin visible copy and no FAQ block' },
        { gapId: 'faq_absent', issue: 'No FAQ section or FAQPage schema' },
        { gapId: 'wcag_empty_alt_content_image', issue: 'Content images with empty alt text' },
        { gapId: 'security_headers_missing', issue: 'Security headers missing' },
      ],
    };
    const a = hunter.analyzeJob(job, { catalogById, now: NOW, scan });
    assert.equal(a.verdict, 'FIT');
    assert.deepEqual(a.classes, ['audit'], 'the job text alone matches only the audit need');
    assert.deepEqual(a.draft.ladder.scanClasses, ['schema', 'llms', 'content', 'accessibility', 'security'],
      'every measured gap class is traced from the scan');
    const priced = [
      ['Express /llms.txt + AI-Crawler robots.txt Starter Pack', '$9'],
      ['AI-Readiness Drop-In Fix Pack', '$19'],
      ['Instant Website SEO, AI-Search & Security Audit', '$49'],
      ['Publish-Ready SEO, AEO & AI-Search Content Pack', '$79'],
      ['EAA / BFSG & WCAG 2.2 AA Quick-Fix CLI Kit', '$79'],
      ['HTTP Security Headers & PQC TLS Readiness Hardening Kit', '$99'],
      ['Done-For-You Fix — Starter', '$299'],
    ];
    for (const [title, price] of priced) {
      const line = a.draft.text.split('\n').find((l) => l.includes(title));
      assert.ok(line, 'ladder lists ' + title);
      assert.ok(line.includes(price), title + ' carries its live price ' + price);
    }
    assert.ok(a.draft.serviceIds.length >= 7, 'more than one priced service in the ladder');
    assert.equal(a.draft.ladder.dfyServiceId, 'instant-dfy-fix-starter', 'six measured gaps earn the DFY tier');
    assert.equal(a.draft.ladder.gapCount, 6);
    const idx = (t) => a.draft.text.indexOf(t);
    assert.ok(idx('AI-Readiness Drop-In Fix Pack') < idx('Instant Website SEO, AI-Search & Security Audit'), 'entry fix before audit');
    assert.ok(idx('Instant Website SEO, AI-Search & Security Audit') < idx('Done-For-You Fix — Starter'), 'audit before the DFY tier');
    assert.ok(!a.draft.text.includes('Brand Impersonation'), 'no service without a measured gap or stated need behind it');
  });

  await check('ladder: a NEEDS_SCAN draft ladders only the stated-need services — no DFY, no scan classes', async () => {
    const a = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    assert.equal(a.draft.state, 'needs_scan');
    assert.deepEqual(a.draft.serviceIds, ['instant-ai-fix-pack', 'instant-website-audit']);
    assert.equal(a.draft.ladder.dfyServiceId, null);
    assert.deepEqual(a.draft.ladder.scanClasses, []);
    assert.equal(a.draft.ladder.gapCount, 0);
  });

  await check('hunting priority: FIT/BORDERLINE candidates rank by expected value descending, ties by jobId', async () => {
    const bigAudit = hunter.analyzeJob({
      id: '~02bigjob',
      title: 'Website audit for our online store',
      description: 'Please run a full website audit of our store and tell us what is wrong.',
      budgetType: 'fixed', budgetAmount: 1000,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 5000, hireRate: 0.9 },
    }, { catalogById, now: NOW });
    const schema500 = hunter.analyzeJob({
      id: '~02schemajob',
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks.',
      budgetType: 'fixed', budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    }, { catalogById, now: NOW });
    const beach = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    const hourly = hunter.analyzeJob({
      id: '~02hourlyjob',
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks.',
      budgetType: 'hourly', budgetAmount: 19,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 3000, hireRate: 0.67 },
    }, { catalogById, now: NOW });
    assert.equal(bigAudit.expectedValueUsd, 1000, 'a stated fixed budget is the expected value');
    assert.equal(bigAudit.expectedValueBasis, 'job_fixed_budget');
    assert.equal(hourly.expectedValueUsd, 68, 'an hourly job is priced at the matched offer (Fix Pack $19 + Audit $49)');
    assert.equal(hourly.expectedValueBasis, 'matched_offer');
    const ranked = hunter.rankCandidates([hourly, beach, schema500, bigAudit]);
    assert.deepEqual(ranked.map((r) => r.jobId),
      ['~02bigjob', '~02schemajob', beach.jobId, '~02hourlyjob'],
      'most profitable first, top-down by price');
    assert.deepEqual(ranked.map((r) => r.rank), [1, 2, 3, 4]);
    for (let i = 1; i < ranked.length; i += 1) {
      assert.ok(ranked[i - 1].expectedValueUsd > ranked[i].expectedValueUsd, 'strictly descending expected value');
    }
    assert.equal(ranked[2].verdict, 'BORDERLINE', 'BORDERLINE candidates rank alongside FIT');
    const tieB = hunter.analyzeJob({
      id: '~02bbbjob',
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks.',
      budgetType: 'fixed', budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    }, { catalogById, now: NOW });
    const tieA = hunter.analyzeJob({
      id: '~02aaajob',
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks.',
      budgetType: 'fixed', budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    }, { catalogById, now: NOW });
    const tied = hunter.rankCandidates([tieB, tieA]);
    assert.deepEqual(tied.map((r) => r.jobId), ['~02aaajob', '~02bbbjob'], 'equal values tie-break by jobId ascending — total and stable');
  });

  await check('hunting priority: a NO_FIT job never enters the ranked list, whatever budget it states', async () => {
    hunter._resetForTests();
    const richNoFit = {
      id: '~02richnofit',
      title: 'SEO for our store',
      description: 'We need SEO for our online store, AI search included.',
      budgetType: 'fixed', budgetAmount: 50000,
      client: { paymentVerified: false, rating: 5.0, totalSpent: 90000, hireRate: 1 },
    };
    const a = hunter.analyzeJob(richNoFit, { catalogById, now: NOW });
    assert.equal(a.verdict, 'NO_FIT');
    assert.equal(a.expectedValueUsd, 50000, 'the stated budget is recorded — and still never ranks');
    assert.deepEqual(hunter.rankCandidates([a]), [], 'NO_FIT is excluded from the ranked application list');
    hunter.processJob(richNoFit, { catalogById, now: NOW });
    hunter.processJob(beachBohoJob, { catalogById, now: NOW });
    const list = hunter.rankedApplicationList();
    assert.deepEqual(list.map((r) => r.jobId), [beachBohoJob.id], 'the ledger-backed ranked list carries only the applicable candidate');
    assert.equal(list[0].expectedValueUsd, 200);
    assert.equal(list[0].rank, 1);
  });

  await check('budget anchor: a $500-budget scan-backed job headlines the $500 budget with an expanded composition, not the $49 audit', async () => {
    const job = {
      title: 'Website audit for our online store',
      description: 'Please run a full website audit of our store and tell us what is wrong.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 5000, hireRate: 0.9 },
      domain: 'example-store.com',
    };
    const scan = {
      domain: 'example-store.com',
      score: 61,
      scannedAt: '2027-01-02T08:00:00.000Z',
      findings: [
        { gapId: 'llms_txt_present', issue: 'No /llms.txt file for AI crawlers' },
        { gapId: 'schema_product_split', issue: 'Product structured data split across two entities' },
        { gapId: 'thin_content_no_faq', issue: 'Thin visible copy and no FAQ block' },
        { gapId: 'security_headers_missing', issue: 'Security headers missing' },
      ],
    };
    const noFit = { assessSubscriptionFit: () => ({ fits: [] }) };
    const a = hunter.analyzeJob(job, { catalogById, now: NOW, scan, subscriptionFit: noFit });
    assert.equal(a.verdict, 'FIT');
    const bc = a.draft.budgetComposition;
    assert.ok(bc, 'a stated fixed budget composes a budget-anchored offer');
    assert.equal(bc.budgetUsd, 500, 'the anchor is the stated budget');
    assert.equal(bc.offerUsd, 500, 'the headline offer equals the stated budget — not the $49 audit step');
    assert.deepEqual(bc.expandedServiceIds, ['instant-dfy-fix-starter'],
      'the budget exceeds the core ladder ($255), so the scope expands with the DFY tier for the measured fix set');
    assert.equal(bc.totalCatalogUsd, 554, 'core ladder $255 + DFY starter $299, every service at its catalog price; actual composition: '
      + JSON.stringify({ regime: bc.regime, core: bc.coreTotalUsd, items: bc.items.map((i) => [i.serviceId, i.priceUsd, i.expanded]) }));
    assert.ok(a.draft.text.includes('stated budget of $500'), 'the draft headlines the stated budget');
    assert.ok(a.draft.text.includes('$554 at catalog prices'), 'the composed catalog value is disclosed');
    assert.ok(a.draft.text.includes('expanded'), 'the expansion is stated, not hidden');
  });

  await check('budget anchor: a job with no stated fixed budget falls back to the catalog composition — no budget block', async () => {
    const a = hunter.analyzeJob({
      title: 'Fix our structured data and schema.org markup',
      description: 'Our product pages lost their rich results; the JSON-LD is split across two blocks.',
      budgetType: 'hourly', budgetAmount: 19,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 3000, hireRate: 0.67 },
    }, { catalogById, now: NOW });
    assert.equal(a.draft.budgetComposition, null, 'an hourly job carries no budget composition');
    assert.ok(!a.draft.text.includes('stated budget'), 'no budget-anchor block without a stated fixed budget');
    assert.deepEqual(a.draft.serviceIds, ['instant-ai-fix-pack', 'instant-website-audit'],
      'the catalog composition is exactly as before');
  });

  await check('budget anchor: no service is ever discounted below its catalog price, and a NEEDS_SCAN draft composes no DFY expansion', async () => {
    const b = hunter.analyzeJob(beachBohoJob, { catalogById, now: NOW });
    const bc = b.draft.budgetComposition;
    assert.ok(bc, 'the $200 stated budget anchors the draft');
    assert.equal(bc.offerUsd, 200);
    assert.equal(bc.totalCatalogUsd, 68, 'the core composition is the two stated-need services at catalog prices');
    assert.deepEqual(bc.expandedServiceIds, [], 'no scan -> no DFY expansion: a DFY package always rests on measured gaps');
    for (const item of bc.items) {
      assert.equal(item.priceUsd, CATALOG[item.serviceId].priceUSD, item.serviceId + ' is composed at its full catalog price');
    }
    assert.ok(bc.offerUsd >= bc.budgetUsd, 'the offer never falls below the stated budget');
  });

  await check('budget anchor: an under-budget scan-backed job proposes the composed correct price, justified by findings + VALUE-COMPARE', async () => {
    const job = {
      title: 'Website audit for our online store',
      description: 'Please run a full website audit of our store and tell us what is wrong.',
      budgetType: 'fixed',
      budgetAmount: 100,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 5000, hireRate: 0.9 },
      domain: 'example-store.com',
    };
    const scan = {
      domain: 'example-store.com',
      score: 61,
      scannedAt: '2027-01-02T08:00:00.000Z',
      findings: [
        { gapId: 'llms_txt_present', issue: 'No /llms.txt file for AI crawlers' },
        { gapId: 'schema_product_split', issue: 'Product structured data split across two entities' },
        { gapId: 'thin_content_no_faq', issue: 'Thin visible copy and no FAQ block' },
        { gapId: 'faq_absent', issue: 'No FAQ section or FAQPage schema' },
        { gapId: 'wcag_empty_alt_content_image', issue: 'Content images with empty alt text' },
        { gapId: 'security_headers_missing', issue: 'Security headers missing' },
      ],
    };
    const valueCompare = {
      buildValueComparison: () => ({
        totals: {
          humanPriceLowUsd: 1200, humanPriceHighUsd: 3900,
          humanElapsedDaysLow: 9, humanElapsedDaysHigh: 23,
          humanHoursComplete: true, zeusPriceUsd: 304,
        },
      }),
    };
    const noFit = { assessSubscriptionFit: () => ({ fits: [] }) };
    const a = hunter.analyzeJob(job, { catalogById, now: NOW, scan, valueCompare, subscriptionFit: noFit });
    assert.equal(a.verdict, 'FIT', 'a $100 budget still clears the cheapest matched service — the draft, not the filter, handles it');
    const bc = a.draft.budgetComposition;
    assert.ok(bc, 'a stated fixed budget composes an offer');
    assert.equal(bc.regime, 'under_budget', 'the $100 budget is below the composed correct price');
    assert.equal(bc.offerUsd, 633, 'the draft proposes the composed correct price — the full ladder at catalog prices — never a discount to $100');
    assert.equal(bc.totalCatalogUsd, 633);
    assert.deepEqual(bc.expandedServiceIds, [], 'no expansion in the under-budget regime');
    assert.ok(a.draft.text.includes('no discounting'), 'the no-discount stance is stated');
    assert.ok(a.draft.text.includes('correct price: $633'), 'the headline is the composed correct price');
    assert.ok(a.draft.text.includes('found 6 concrete gap(s)'), 'the justification cites the measured findings');
    assert.ok(a.draft.text.includes('$1200') && a.draft.text.includes('$3900'), 'the VALUE-COMPARE human price range justifies the price');
    assert.ok(a.draft.text.includes('9–23 days elapsed'), 'the human elapsed time comes from the same registered totals');
    assert.ok(a.draft.text.includes('$304'), 'the ZeusAI total for the measured set is shown');
    assert.ok(!a.draft.text.includes('For scale:'), 'the generic scale line yields to the justification block — no duplicated comparison');
    assert.equal(bc.justification.valueCompare.zeusPriceUsd, 304, 'the justification figures are the VALUE-COMPARE totals, not invented numbers');
    assert.equal(bc.justification.scanBacked, true);
  });

  await check('budget anchor: an under-budget NEEDS_SCAN draft justifies from stated needs + the price comparison only — no findings, no benchmark figures', async () => {
    const job = Object.assign({}, beachBohoJob, { budgetAmount: 30 });
    const a = hunter.analyzeJob(job, { catalogById, now: NOW });
    assert.equal(a.draft.state, 'needs_scan');
    const bc = a.draft.budgetComposition;
    assert.ok(bc);
    assert.equal(bc.regime, 'under_budget', 'the $30 budget is below the $68 composed price of the stated-need scope');
    assert.equal(bc.offerUsd, 68, 'the correct price is proposed, not the $30 budget');
    assert.ok(a.draft.text.includes('correct price: $68'));
    assert.ok(a.draft.text.includes('scope you stated'), 'the justification rests on the stated needs');
    assert.ok(!/\b\d{1,3}\s?\/\s?100\b/.test(a.draft.text), 'no scan score is claimed without a scan');
    assert.ok(!/found \d+ concrete gap/.test(a.draft.text), 'no findings are claimed without a scan');
    assert.ok(!a.draft.text.includes('human route') && !a.draft.text.includes('VALUE-COMPARE'),
      'no benchmark figures are invented for an unmeasured site');
    assert.equal(bc.justification.scanBacked, false);
    assert.equal(bc.justification.valueCompare, null);
  });

  console.log('\nupwork-hunter: ' + passed + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
