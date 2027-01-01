'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const floors = require('../src/commerce/pricing-floors');
const evidenceCatalog = require('../src/commerce/evidence-catalog');
const companion = require('../src/commerce/client-companion');
const referee = require('../backend/lib/audit-second-opinion');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zero timers/handles on plain import', () => {
    const modPath = path.resolve(__dirname, '../src/commerce/evidence-catalog.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('Finch #1469 pricing floors: $9 llms-express 80% + no stack, $19 fix-pack $10 net stacked, LLM/manual 80%', () => {
    assert.strictEqual(floors.floorFor({ id: 'instant-llms-express' }, 9), 7.2);
    assert.strictEqual(floors.isCouponStackBlocked({ id: 'instant-llms-express' }), true);

    assert.strictEqual(floors.floorFor({ id: 'instant-ai-fix-pack' }, 19), 11.4);
    assert.strictEqual(floors.couponStackFloorFor({ id: 'instant-ai-fix-pack' }, 19, 20), 12.5);
    assert.strictEqual(floors.netAfterReferralCommission(12.5, 20), 10);

    const stacked = floors.enforcePayableFloor({
      items: [{ id: 'instant-ai-fix-pack', listUsd: 19 }],
      payableUsd: 11.5,
      couponStacked: true,
    });
    assert.strictEqual(stacked.capped, true);
    assert.strictEqual(stacked.payableUsd, 12.5);

    assert.strictEqual(floors.floorFor({ id: 'custom-tool', usesLlm: true }, 100), 80);
    assert.strictEqual(floors.floorFor({ id: 'custom-audit', manualWork: true }, 100), 80);
    assert.strictEqual(floors.isCouponStackBlocked({ id: 'custom-tool', usesLlm: true }), true);

    const cap = floors.variableCostCapFor({ id: 'instant-content-autopilot', billing: 'monthly' }, 149);
    // Pricing-truth audit (WP-147): this pin previously asserted the
    // flag-less 70% recurring floor (69.3 / 55.44 / 22.18) for the same
    // SKU the COST-CAP suite pins at the 80% LLM floor — two chained
    // suites held contradictory floors for one SKU. Finch's #1469 rule
    // resolves it: content-autopilot is LLM-backed, so the capability
    // registry puts it in the 80% bucket with or without caller flags.
    assert.strictEqual(cap.floorUsd, 119.2);
    assert.strictEqual(cap.netAtFloorUsd, 95.36);
    assert.strictEqual(cap.maxVariableCostUsd, 38.14);

    const checkoutSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-commerce.js'), 'utf8');
    assert.ok(checkoutSrc.includes('isCouponStackBlocked'), 'checkout blocks coupon stacking on $9/LLM/manual SKUs');
    assert.ok(checkoutSrc.includes('couponStacked: Boolean(commercialRef)'), 'checkout enforces stacked net floor');
  });

  await check('Invariant (a): 0 offers without measured evidence and never unrelated SKUs', () => {
    assert.deepStrictEqual(evidenceCatalog.selectOffers({ audit: null, findings: [{ gapId: 'llms_txt_present' }], shelf }), []);
    assert.deepStrictEqual(evidenceCatalog.selectOffers({
      audit: { checksTotal: 12 },
      findings: [{ gapId: 'http_200', issue: 'Down' }],
      shelf,
    }), []);
    assert.deepStrictEqual(evidenceCatalog.selectOffers({
      audit: { checksTotal: 12 },
      findings: [{ gapId: 'needs_resume', issue: 'Unrelated' }],
      shelf,
    }), []);
    const allOffers = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      findings: [
        { gapId: 'llms_txt_present', issue: 'Missing llms.txt' },
        { gapId: 'wcag_missing_lang', issue: 'Missing lang' },
        { gapId: 'structured_jsonld', issue: 'Missing schema' },
      ],
      shelf,
    });
    assert.ok(allOffers.every((o) => !['instant-resume-makeover', 'logistics-os'].includes(o.serviceId)));
  });

  await check('Invariant (b): hard cap of max 3 offers even with mixed ACME + WCAG + regression evidence', () => {
    const offers = evidenceCatalog.selectOffers({
      domain: 'mixed.example',
      audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      findings: [
        { gapId: 'llms_txt_present', issue: 'Missing llms.txt' },
        { gapId: 'structured_jsonld', issue: 'Missing schema' },
        { gapId: 'wcag_missing_lang', issue: 'Missing lang' },
        { gapId: 'wcag_missing_img_alt', issue: 'Missing alt' },
      ],
      memory: {
        scans: [{ scannedAt: '2026-12-01T00:00:00Z' }, { scannedAt: '2026-12-31T10:00:00Z' }],
        gapChanges: { reappeared: ['llms_txt_present'] },
        fixes: [{ gapId: 'sitemap_present' }],
      },
      shelf,
    });
    assert.ok(offers.length <= 3, `expected <= 3 offers, got ${offers.length}`);
    assert.strictEqual(offers.length, 3);
    assert.ok(offers.every((o) => Array.isArray(o.evidence) && o.evidence.length > 0));
  });

  await check('Invariant (c): COST-CAP/1.0 flips CAPWATCH/CITRUN flags true while keeping hosted-agent gated off', () => {
    const byId = Object.fromEntries(evidenceCatalog.EVIDENCE_RULES.map((r) => [r.serviceId, r]));
    assert.strictEqual(byId['instant-content-autopilot'].costCapEnforced, true, 'CAPWATCH runtime enforces COST-CAP/1.0');
    assert.ok(byId['instant-content-autopilot'].honestyNote && byId['instant-content-autopilot'].honestyNote.includes('MONBILL/1.0'));
    assert.strictEqual(byId['instant-citation-monitor-starter'].costCapEnforced, true, 'CITRUN runtime enforces COST-CAP/1.0');
    assert.ok(byId['instant-citation-monitor-starter'].honestyNote && byId['instant-citation-monitor-starter'].honestyNote.includes('MONBILL/1.0'));
    assert.strictEqual(byId['instant-hosted-agent-starter'].costCapEnforced, false, 'instant-hosted-agent-starter stays gated off until external ASPE admission enforces admissionStatus()');

    const offers = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      findings: [
        { gapId: 'thin_content_no_faq', issue: 'Thin content' },
        { gapId: 'agentic_manifest_present', issue: 'MCP manifest detected' },
        { gapId: 'llms_txt_present', issue: 'Missing llms.txt' },
      ],
      shelf,
    });
    assert.ok(!offers.some((o) => o.serviceId === 'instant-hosted-agent-starter'), 'instant-hosted-agent-starter must remain gated off');

    const overrun = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      findings: [{ gapId: 'llms_txt_present', issue: 'Missing llms.txt' }],
      estimatedVariableCostBySku: { 'instant-llms-express': 99 },
      shelf,
    });
    assert.ok(!overrun.some((o) => o.serviceId === 'instant-llms-express'), 'offer above variable-cost cap must be suppressed');
  });

  await check('Detector 1 (WCAG/EAA basic HTML): detects lang/alt/unlabeled inputs without false positives and carries honest copy', () => {
    const badHtml = `
      <!doctype html><html><head><title>Hi</title></head><body>
      <!-- <img src="ignored.png"> -->
      <script>const x = '<img src="js.png">';</script>
      <img src="hero.png">
      <img src="decor.png" alt="">
      <input type="hidden" name="csrf" value="1">
      <input type="submit" value="Go">
      <label for="ok-id">Email</label><input id="ok-id" type="email">
      <label>Name <input type="text"></label>
      <input type="text" aria-label="Search">
      <input type="text" name="mystery">
      </body></html>
    `;
    const gaps = evidenceCatalog.inspectWcagBasics(badHtml);
    assert.deepStrictEqual(gaps.map((g) => g.gapId).sort(), [
      'wcag_missing_img_alt',
      'wcag_missing_lang',
      'wcag_unlabeled_inputs',
    ]);
    assert.strictEqual(gaps.find((g) => g.gapId === 'wcag_missing_img_alt').count, 1);
    assert.strictEqual(gaps.find((g) => g.gapId === 'wcag_unlabeled_inputs').count, 1);

    const offers = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      findings: gaps,
      shelf,
    });
    assert.strictEqual(offers.length, 1);
    assert.strictEqual(offers[0].serviceId, 'instant-eaa-wcag-fix-kit');
    assert.strictEqual(offers[0].listPriceUsd, 79);
    assert.ok(offers[0].honestyNote.includes('not manual legal or EAA certification'));

    const cleanHtml = '<!doctype html><html lang="en"><body><img src="a.png" alt="Logo"><input type="text" aria-label="Q"></body></html>';
    assert.deepStrictEqual(evidenceCatalog.inspectWcagBasics(cleanHtml), []);
  });

  await check('MONBILL/1.0 Monitor wording: clean_scan, verified_fix, and reappeared_gap emit prepaid 30-day term (never cancel-anytime)', () => {
    for (const scenario of [
      { findings: [], memory: null, expectKind: 'clean_scan' },
      { findings: [{ gapId: 'http_200', issue: 'Down' }], memory: { fixes: [{ gapId: 'llms_txt_present' }], gapChanges: { reappeared: [] } }, expectKind: 'verified_fix' },
      { findings: [{ gapId: 'http_200', issue: 'Down' }], memory: { fixes: [], gapChanges: { reappeared: ['llms_txt_present'] } }, expectKind: 'reappeared_gap' },
    ]) {
      const offers = evidenceCatalog.selectOffers({
        audit: { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
        findings: scenario.findings,
        memory: scenario.memory,
        shelf,
      });
      const mon = offers.find((o) => o.serviceId === 'instant-website-audit-monitor');
      assert.ok(mon, `monitor must be offered for ${scenario.expectKind}`);
      assert.strictEqual(mon.evidence[0].kind, scenario.expectKind);
      assert.strictEqual(mon.billingModel, 'prepaid_30d_term');
      assert.ok(mon.honestyNote.includes('MONBILL/1.0'));
      assert.ok(!/cancel any time/i.test(mon.honestyNote));
    }
  });

  await check('Shared registry: both client-companion.js and audit-second-opinion.js delegate to evidence-catalog.js', () => {
    const companionSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'commerce', 'client-companion.js'), 'utf8');
    const refereeSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'lib', 'audit-second-opinion.js'), 'utf8');
    assert.ok(companionSrc.includes("require('./evidence-catalog')"));
    assert.ok(refereeSrc.includes("require('../../src/commerce/evidence-catalog')"));
    assert.ok(!refereeSrc.includes('LLMS_EXPRESS_CHECKS'), 'duplicated mapping deleted from audit-second-opinion.js');

    const compOffers = companion.buildOffers(
      'solo.example',
      { checksTotal: 12, scannedAt: '2026-12-31T10:00:00Z' },
      [{ gapId: 'llms_txt_present', issue: 'Missing llms.txt' }],
      [],
      { catalogById: (id) => shelf.find((s) => s.id === id) || null },
      null,
    );
    const refOffer = referee.selectEvidenceOffer(['llms_txt_present'], shelf);
    assert.strictEqual(compOffers[0].serviceId, 'instant-llms-express');
    assert.strictEqual(refOffer.sku, 'instant-llms-express');
    assert.strictEqual(compOffers[0].listPriceUsd, refOffer.listPriceUsd);
    assert.strictEqual(compOffers[0].floorUsd, 7.2);
    assert.strictEqual(compOffers[0].couponStackAllowed, false);
  });

  console.log(`✅ evidence-catalog: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
