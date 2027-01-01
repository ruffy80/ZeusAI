'use strict';

/**
 * VALUE-COMPARE/1.0 suite (WP-152).
 *
 * The client-visible "human programmer vs ZeusAI" comparison obeys
 * the companion evidence law, and this suite pins it:
 *   - no measured findings -> no comparison;
 *   - a finding with no registered benchmark class is omitted,
 *     never estimated;
 *   - every human figure carries a source label + as-of date;
 *   - ZeusAI prices come from the live catalog (the suite changes
 *     the fixture price and watches the row follow it);
 *   - every ZeusAI numeric time traces to a machinery constant
 *     named in value-compare.js (catalog deliveryMinutes, or the
 *     DFYWATCH cadence constants);
 *   - totals are sums of the row ranges (human) and of the distinct
 *     ZeusAI services (ZeusAI) — nothing else;
 *   - the buyer-install caveat is present exactly when a Fix Pack /
 *     DFY row is present;
 *   - COMPANION/1.0 exposes the comparison as ctx.valueComparison.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');

const vc = require('../src/commerce/value-compare');
const registry = require('../src/commerce/promissory-claims');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error(e && e.stack || e);
    process.exit(1);
  }
}

/* Fixture catalog — prices/minutes here are the "live" truth the
 * generator must follow; the suite mutates them to prove nothing is
 * hardcoded in the module. */
function fixtureCatalog(overrides) {
  const base = {
    'instant-website-audit': { id: 'instant-website-audit', title: 'Instant Website SEO, AI-Search & Security Audit', priceUSD: 49, deliveryMinutes: 5 },
    'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19, deliveryMinutes: 5 },
    'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'DFY Fix — Starter', priceUSD: 299 },
    'instant-llms-express': { id: 'instant-llms-express', title: 'Express /llms.txt + AI-Crawler robots.txt Starter Pack', priceUSD: 9, deliveryMinutes: 5 },
    'instant-seo-content-pack': { id: 'instant-seo-content-pack', title: 'Publish-Ready SEO, AEO & AI-Search Content Pack', priceUSD: 79, deliveryMinutes: 12 },
  };
  const map = Object.assign({}, base, overrides || {});
  return (id) => map[id] || null;
}

const AUDIT = { scannedAt: '2027-01-01T06:52:00.000Z', score: 92 };
const SCHEMA_FINDING = { gapId: 'structured_jsonld', issue: 'Product structured data is split across two Product blocks (price in one, ratings in another); no BreadcrumbList' };
const H1_FINDING = { gapId: 'single_h1', issue: 'Homepage has no text-bearing H1 (logo wrapper + empty H1; the real headline is an H2)' };
const FAQ_FINDING = { gapId: 'thin_content_no_faq', issue: 'Thin visible copy without FAQ/Q&A markup (120 words, no FAQPage/<details>/question heading)', hasFaq: false, wordCount: 120 };
const COPY_FINDING = { gapId: 'thin_content_no_faq', issue: 'Thin visible copy (180 words; target >= 250 for clear topic coverage)', hasFaq: true, wordCount: 180 };
const LLMS_FINDING = { gapId: 'llms_txt_present', issue: 'llms.txt indexes no collections or products (platform boilerplate only)' };

const FIX_PACK_OFFER = {
  serviceId: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19,
  url: '/checkout/?plan=unicorn:ai-fix-pack', coversGapIds: ['structured_jsonld', 'single_h1'],
};
const CONTENT_OFFER = {
  serviceId: 'instant-seo-content-pack', title: 'Publish-Ready SEO, AEO & AI-Search Content Pack', priceUSD: 79,
  url: '/checkout?service=instant-seo-content-pack', coversGapIds: ['thin_content_no_faq'],
};

check('no findings -> no comparison', () => {
  for (const input of [null, {}, { domain: 'x.example', findings: [] }, { domain: 'x.example', audit: AUDIT, findings: [] }]) {
    const out = vc.buildValueComparison(input);
    assert.strictEqual(out.generated, false);
    assert.deepStrictEqual(out.rows, []);
    assert.strictEqual(out.totals, null);
    assert.strictEqual(out.buyerInstallCaveat, null);
  }
});

check('unknown fix classes are omitted, never estimated', () => {
  const out = vc.buildValueComparison({
    domain: 'x.example',
    audit: AUDIT,
    findings: [
      { gapId: 'http_200', issue: 'Site does not answer 200' },
      { gapId: 'wcag_missing_lang', issue: 'Missing <html lang>' },
      { gapId: 'some_future_gap', issue: 'Unregistered detector output' },
    ],
    catalogById: fixtureCatalog(),
  });
  assert.strictEqual(out.generated, false);
  assert.deepStrictEqual(out.rows, []);
});

check('Shopify fixture: audit + schema + H1 + FAQ rows with grounded human ranges', () => {
  const out = vc.buildValueComparison({
    domain: 'beachboho.example',
    audit: AUDIT,
    findings: [SCHEMA_FINDING, H1_FINDING, FAQ_FINDING],
    offers: [FIX_PACK_OFFER, CONTENT_OFFER],
    catalogById: fixtureCatalog(),
  });
  assert.strictEqual(out.generated, true);
  assert.strictEqual(out.rows.length, 4);
  const byClass = {};
  for (const r of out.rows) byClass[r.fixClass] = r;
  assert.ok(byClass.full_audit, 'audit row present');
  assert.ok(byClass.structured_data_unification, 'schema row present');
  assert.ok(byClass.h1_theme_semantics, 'H1 row present');
  assert.ok(byClass.faq_block_schema, 'FAQ row present (hasFaq === false)');

  const schema = byClass.structured_data_unification;
  assert.strictEqual(schema.human.hoursLow, 2);
  assert.strictEqual(schema.human.hoursHigh, 4);
  assert.strictEqual(schema.human.priceLowUsd, 160);
  assert.strictEqual(schema.human.priceHighUsd, 600);
  assert.strictEqual(schema.human.elapsedLabel, '~2 weeks');
  assert.strictEqual(schema.zeus.serviceId, 'instant-ai-fix-pack');
  assert.strictEqual(schema.zeus.priceUsd, 19);

  const audit = byClass.full_audit;
  assert.strictEqual(audit.zeus.serviceId, 'instant-website-audit');
  assert.strictEqual(audit.zeus.priceUsd, 49);
  assert.ok(audit.zeus.time.production.label.includes('in the same visit'));
});

check('every human figure carries a source label and an as-of date', () => {
  const out = vc.buildValueComparison({
    domain: 'beachboho.example',
    audit: AUDIT,
    findings: [SCHEMA_FINDING, H1_FINDING, FAQ_FINDING, LLMS_FINDING],
    offers: [FIX_PACK_OFFER, CONTENT_OFFER],
    catalogById: fixtureCatalog(),
  });
  assert.ok(out.rows.length >= 4);
  for (const row of out.rows) {
    assert.ok(Array.isArray(row.human.sources) && row.human.sources.length > 0, row.fixClass + ' has sources');
    for (const s of row.human.sources) {
      assert.ok(s.label && s.label.length >= 8, row.fixClass + ' source label');
      assert.ok(s.asOf && s.asOf.length >= 4, row.fixClass + ' source asOf');
    }
  }
  for (const entry of out.methodology.rateTable) {
    assert.ok(entry.source && entry.asOf, 'rate table entry ' + entry.id + ' carries source + date');
  }
  for (const s of out.methodology.sources) {
    assert.ok(s.label && s.asOf, 'methodology source carries label + date');
  }
});

check('totals are sums of the row ranges and of the distinct ZeusAI services', () => {
  const out = vc.buildValueComparison({
    domain: 'beachboho.example',
    audit: AUDIT,
    findings: [SCHEMA_FINDING, H1_FINDING, FAQ_FINDING],
    offers: [FIX_PACK_OFFER, CONTENT_OFFER],
    catalogById: fixtureCatalog(),
  });
  const t = out.totals;
  // human price: audit 500-3500 + schema 160-600 + H1 20-150 + FAQ 99-250
  assert.strictEqual(t.humanPriceLowUsd, 500 + 160 + 20 + 99);
  assert.strictEqual(t.humanPriceHighUsd, 3500 + 600 + 150 + 250);
  // elapsed days (sequential): audit 3-7 + schema 14-14 + H1 2-5 + FAQ 2-5
  assert.strictEqual(t.humanElapsedDaysLow, 3 + 14 + 2 + 2);
  assert.strictEqual(t.humanElapsedDaysHigh, 7 + 14 + 5 + 5);
  // hours: audit + FAQ rows publish no hour range -> totals hours are null, flagged incomplete
  assert.strictEqual(t.humanHoursComplete, false);
  assert.strictEqual(t.humanHoursLow, null);
  assert.strictEqual(t.humanHoursHigh, null);
  // ZeusAI: audit 49 + fix pack 19 (once, although it covers two rows) + content pack 79
  assert.strictEqual(t.zeusPriceUsd, 49 + 19 + 79);
  assert.deepStrictEqual(t.zeusServiceIds.slice().sort(), ['instant-ai-fix-pack', 'instant-seo-content-pack', 'instant-website-audit']);
});

check('hour totals complete when every row publishes an hour range', () => {
  const out = vc.buildValueComparison({
    domain: 'x.example',
    findings: [SCHEMA_FINDING, H1_FINDING],
    offers: [FIX_PACK_OFFER],
    catalogById: fixtureCatalog(),
  });
  assert.strictEqual(out.totals.humanHoursComplete, true);
  assert.strictEqual(out.totals.humanHoursLow, 2.5);
  assert.strictEqual(out.totals.humanHoursHigh, 5);
  assert.strictEqual(out.totals.zeusPriceUsd, 19);
});

check('buyer-install caveat is present exactly when a Fix Pack / DFY row is present', () => {
  const withFix = vc.buildValueComparison({
    domain: 'x.example', findings: [H1_FINDING], offers: [FIX_PACK_OFFER], catalogById: fixtureCatalog(),
  });
  assert.ok(withFix.buyerInstallCaveat && withFix.buyerInstallCaveat.includes('never asks for your hosting or CMS credentials'));
  assert.strictEqual(withFix.methodology.buyerInstallCaveat, withFix.buyerInstallCaveat);

  const contentOnly = vc.buildValueComparison({
    domain: 'x.example', findings: [FAQ_FINDING], offers: [CONTENT_OFFER], catalogById: fixtureCatalog(),
  });
  assert.strictEqual(contentOnly.rows.length, 1);
  assert.strictEqual(contentOnly.rows[0].zeus.serviceId, 'instant-seo-content-pack');
  assert.strictEqual(contentOnly.buyerInstallCaveat, null);
});

check('ZeusAI prices are read live from the catalog, never hardcoded', () => {
  const out = vc.buildValueComparison({
    domain: 'x.example',
    findings: [H1_FINDING],
    offers: [],
    catalogById: fixtureCatalog({
      'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 21, deliveryMinutes: 7 },
    }),
  });
  assert.strictEqual(out.rows.length, 1);
  assert.strictEqual(out.rows[0].zeus.serviceId, 'instant-ai-fix-pack', 'fallback service resolved');
  assert.strictEqual(out.rows[0].zeus.priceUsd, 21, 'row follows the live catalog price');
  assert.strictEqual(out.rows[0].zeus.time.production.minutes, 7, 'row follows the live catalog clock');
});

check('a finding whose service cannot be priced live is omitted', () => {
  const out = vc.buildValueComparison({
    domain: 'x.example',
    findings: [LLMS_FINDING],
    offers: [],
    catalogById: fixtureCatalog({ 'instant-llms-express': null }),
  });
  assert.strictEqual(out.generated, false);
  assert.deepStrictEqual(out.rows, []);
});

check('llms.txt row resolves to the Express SKU at its live price', () => {
  const out = vc.buildValueComparison({
    domain: 'x.example', findings: [LLMS_FINDING], offers: [], catalogById: fixtureCatalog(),
  });
  assert.strictEqual(out.rows.length, 1);
  assert.strictEqual(out.rows[0].fixClass, 'llms_txt_authoring');
  assert.strictEqual(out.rows[0].zeus.serviceId, 'instant-llms-express');
  assert.strictEqual(out.rows[0].zeus.priceUsd, 9);
  assert.strictEqual(out.rows[0].human.priceHighUsd, 100);
});

check('thin-content class follows the detector measured hasFaq flag', () => {
  assert.strictEqual(vc.classForFinding(FAQ_FINDING), 'faq_block_schema');
  assert.strictEqual(vc.classForFinding(COPY_FINDING), 'collection_copy');
  assert.strictEqual(
    vc.classForFinding({ gapId: 'thin_content_no_faq', issue: 'Thin visible copy without FAQ/Q&A markup (90 words)' }),
    'faq_block_schema',
    'issue-text fallback when the flag was not carried through',
  );
  assert.strictEqual(vc.classForFinding({ gapId: 'http_200' }), null);
  const out = vc.buildValueComparison({
    domain: 'x.example', findings: [COPY_FINDING], offers: [CONTENT_OFFER], catalogById: fixtureCatalog(),
  });
  assert.strictEqual(out.rows[0].fixClass, 'collection_copy');
  assert.strictEqual(out.rows[0].human.priceLowUsd, 100);
  assert.strictEqual(out.rows[0].human.priceHighUsd, 300);
});

check('every ZeusAI numeric time traces to a named machinery constant', () => {
  const catalog = fixtureCatalog();
  const out = vc.buildValueComparison({
    domain: 'beachboho.example',
    audit: AUDIT,
    findings: [SCHEMA_FINDING, H1_FINDING, FAQ_FINDING],
    offers: [FIX_PACK_OFFER, CONTENT_OFFER],
    catalogById: catalog,
  });
  const allowedMinutes = new Set();
  for (const svcId of ['instant-website-audit', 'instant-ai-fix-pack', 'instant-seo-content-pack', 'instant-llms-express']) {
    const entry = catalog(svcId);
    if (entry && entry.deliveryMinutes) allowedMinutes.add(entry.deliveryMinutes);
  }
  for (const row of out.rows) {
    const t = row.zeus.time;
    if (t.production.minutes != null) {
      assert.ok(allowedMinutes.has(t.production.minutes),
        row.fixClass + ' production minutes ' + t.production.minutes + ' must be a live catalog deliveryMinutes value');
    }
    const minTokens = (t.production.label.match(/(\d+)\s*min/g) || []).map((s) => parseInt(s, 10));
    for (const n of minTokens) assert.ok(allowedMinutes.has(n), row.fixClass + ' label minute figure ' + n + ' is traceable');
    if (t.verification) {
      assert.strictEqual(t.verification.firstWithinDays, vc.MACHINERY_TIMES.DFYWATCH_FIRST_RESCAN_WITHIN_DAYS);
      assert.strictEqual(t.verification.everyDays, vc.MACHINERY_TIMES.DFYWATCH_CHECK_EVERY_DAYS);
      assert.strictEqual(t.verification.windowDays, vc.MACHINERY_TIMES.DFYWATCH_WINDOW_DAYS);
      assert.strictEqual(t.verification.everyDays, 3);
      assert.strictEqual(t.verification.windowDays, 45);
    }
  }
});

check('comparison claims are registered in PROMISE/1.0 against this module', () => {
  const entry = registry.ENTRIES.find((e) => e.claims && e.claims.turnaround
    && e.claims.turnaround.module === 'src/commerce/value-compare.js');
  assert.ok(entry, 'a registry entry backs the comparison claims with value-compare.js');
  assert.strictEqual(entry.claims.turnaround.symbol, 'buildValueComparison');
  for (const sku of ['instant-website-audit', 'instant-ai-fix-pack', 'instant-llms-express', 'instant-seo-content-pack']) {
    assert.ok(entry.skus.includes(sku), sku + ' is registered for the comparison');
  }
  // Existing effective coverage is preserved: the shelf-wide
  // SHELF_DELIVERY turnaround backing still wins in claimsFor.
  assert.strictEqual(
    registry.claimsFor('instant-ai-fix-pack').turnaround.backing.module,
    'src/commerce/shelf-delivery.js',
  );
});

check('COMPANION/1.0 exposes the comparison as ctx.valueComparison', () => {
  const companion = require('../src/commerce/client-companion');
  const catalog = fixtureCatalog();
  const audit = {
    score: 92,
    scannedAt: '2027-01-01T06:52:00.000Z',
    checks: [
      { id: 'structured_jsonld', pass: false, label: 'Structured data (JSON-LD) is split / incomplete', fix: 'Merge into one complete Product entity.' },
      { id: 'single_h1', pass: false, label: 'Single semantic H1', fix: 'Use exactly one semantic <h1>.' },
      { id: 'llms_txt_present', pass: true, label: 'llms.txt present' },
    ],
    contentSignals: [FAQ_FINDING],
  };
  const deps = {
    getAudit: () => audit,
    getAuditHistory: () => [],
    listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [],
    listAcceptance: () => [],
    catalogById: (id) => catalog(id),
    signalUrlFor: () => null,
  };
  const ctx = companion.buildContext({ domain: 'beachboho.example' }, deps);
  assert.ok(ctx, 'context built');
  assert.ok(ctx.valueComparison, 'valueComparison section present');
  assert.strictEqual(ctx.valueComparison.generated, true);
  const classes = ctx.valueComparison.rows.map((r) => r.fixClass);
  for (const expected of ['full_audit', 'structured_data_unification', 'h1_theme_semantics', 'faq_block_schema']) {
    assert.ok(classes.includes(expected), 'row for ' + expected + ' (got: ' + classes.join(', ') + ')');
  }
  assert.ok(ctx.card.valueComparison, 'card summary present');
  assert.strictEqual(ctx.card.valueComparison.zeusPriceUsd, ctx.valueComparison.totals.zeusPriceUsd);
  assert.ok(ctx.card.valueComparison.humanPriceHighUsd >= 4000);

  const emptyDeps = Object.assign({}, deps, { getAudit: () => null });
  const emptyCtx = companion.buildContext({ domain: 'never-scanned.example' }, emptyDeps);
  assert.ok(emptyCtx.valueComparison, 'section present even with no audit');
  assert.strictEqual(emptyCtx.valueComparison.generated, false);
  assert.deepStrictEqual(emptyCtx.valueComparison.rows, []);
  assert.strictEqual(emptyCtx.card.valueComparison, null);
});

console.log('\n✅ value-compare: ' + passed + ' tests passed');
process.exit(0);
