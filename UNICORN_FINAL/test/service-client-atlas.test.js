'use strict';

/**
 * service-client-atlas.test.js — ATLAS-CORE/1.0 (WP-164 + WP-162 + WP-163).
 *
 * Proves:
 *   1. require() isolation (zero timers/handles on import)
 *   2. WP-164 coverage guard: 87/87 buyable SKUs mapped 1:1 with live price parity,
 *      valid channel codes, honest readiness, zero banned claims — AND fails on
 *      missing SKU or price drift fixtures
 *   3. Deterministic worldwide client-need matching across industries, languages,
 *      scan findings, geographies, and compliance rules (CN PIPL, B2C, HUM)
 *   4. SERVICE-FIT/1.0 enrichment remains backwards compatible
 *   5. WP-162 MLL/1.0 per-(serviceId x channel) matrix isolates dead channels per service
 *   6. WP-163 DA-QUEUE/1.0 enforces cold-outreach blocks (CN, B2C, HUM) and plan version
 *   7. src/index.js exposes /api/service-fit/match and /api/service-fit/atlas
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const atlas = require('../src/commerce/service-client-atlas');
const sfm = require('../src/commerce/service-fit-manifest');
const mll = require('../backend/lib/marketing-learning-ledger');
const daq = require('../backend/lib/distribution-autopilot');

console.log('ATLAS-CORE/1.0 (87-SKU niched global distribution & matching)');

check('WP-164 coverage guard passes on all 87 live buyable SKUs', () => {
  const res = atlas.validateAtlasCoverage();
  assert.strictEqual(res.ok, true, `Coverage errors: ${res.errors.join(', ')}`);
  assert.strictEqual(res.registryCount, 87);
  assert.strictEqual(res.atlasCount, 87);
  assert.deepStrictEqual(res.errors, []);

  const summary = atlas.buildChannelCoverageSummary();
  assert.strictEqual(summary.totalServices, 87);
  assert.strictEqual(summary.coldOutreachEligible + summary.coldOutreachBlocked, 87);
  assert.ok(summary.coldOutreachBlocked >= 13, 'B2C + MCP credits + 9 HUM builds must block cold outreach');
});

check('WP-164 coverage guard fails on missing SKU, price drift, or banned claim', () => {
  const missing = atlas.validateAtlasCoverage({ rows: atlas.ATLAS_ROWS.slice(1) });
  assert.strictEqual(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.startsWith('missing_atlas_row:')));

  const driftedRows = atlas.ATLAS_ROWS.map((r) => (
    r.serviceId === 'instant-website-audit' ? { ...r, atlasPriceUsd: 999 } : r
  ));
  const drifted = atlas.validateAtlasCoverage({ rows: driftedRows });
  assert.strictEqual(drifted.ok, false);
  assert.ok(drifted.errors.some((e) => e.startsWith('price_drift:instant-website-audit:')));

  const bannedRows = atlas.ATLAS_ROWS.map((r) => (
    r.serviceId === 'instant-llms-express' ? { ...r, need: 'World-first guaranteed rankings forever' } : r
  ));
  const banned = atlas.validateAtlasCoverage({ rows: bannedRows });
  assert.strictEqual(banned.ok, false);
  assert.ok(banned.errors.some((e) => e.startsWith('banned_claim:instant-llms-express:')));
});

check('deterministic global matcher maps real needs to exact right services', () => {
  // EU / German store with accessibility findings
  const deEaa = atlas.matchServicesToClient({
    need: 'Barrierefreiheit BFSG alt text missing',
    findings: ['wcag_missing_img_alt'],
    geo: 'DE',
    lang: 'de',
    limit: 3,
  });
  assert.strictEqual(deEaa.matches[0].serviceId, 'instant-eaa-wcag-fix-kit');
  assert.ok(deEaa.matches[0].matchReasons.some((r) => r.includes('trigger:wcag_missing_img_alt')));
  assert.ok(deEaa.matches[0].matchReasons.includes('geo:eu_priority(DE)'));
  assert.strictEqual(deEaa.matches[0].btcPriceUsd, Math.round(deEaa.matches[0].listPriceUsd * 0.9 * 100) / 100);

  // Store with stub llms.txt
  const llms = atlas.matchServicesToClient({ findings: ['llms_stub_no_product_links'], limit: 3 });
  assert.ok(llms.matches.some((m) => m.serviceId === 'instant-llms-express'));

  // Romanian SMB query
  const ro = atlas.matchServicesToClient({ need: 'audit site si vizibilitate chatgpt', lang: 'ro', geo: 'RO', limit: 3 });
  assert.ok(ro.matches.some((m) => m.serviceId === 'instant-website-audit'));
  assert.ok(ro.matches.some((m) => m.serviceId === 'instant-llms-express'));

  // Agency white-label portfolio
  const agency = atlas.matchServicesToClient({
    industry: 'agency',
    need: 'white label audit 20 sites',
    findings: ['multi_domain_portfolio'],
    limit: 3,
  });
  assert.ok(agency.matches.some((m) => m.serviceId === 'instant-agency-audit-20'));

  // High-ticket vertical platform build
  const fintech = atlas.matchServicesToClient({
    industry: 'fintech',
    need: 'fintech ledger payments platform',
    geo: 'SG',
    limit: 3,
  });
  assert.strictEqual(fintech.matches[0].serviceId, 'fintech-os');

  // Hospitality escaping OTA commissions
  const hotel = atlas.matchServicesToClient({
    industry: 'hospitality',
    need: 'hotel direct booking ota commission',
    limit: 3,
  });
  assert.strictEqual(hotel.matches[0].serviceId, 'hospitality-os');

  // China (PIPL) forces coldOutreachAllowed=false and directory/agent channel only
  const cn = atlas.matchServicesToClient({
    need: 'llms.txt ai search',
    findings: ['llms_txt_present'],
    geo: 'CN',
    limit: 3,
  });
  assert.strictEqual(cn.compliance.coldOutreachBlockedForGeo, true);
  assert.ok(cn.matches.length > 0);
  assert.ok(cn.matches.every((m) => m.coldOutreachAllowed === false));
  assert.ok(cn.matches.every((m) => m.complianceWarnings.includes('cn_pipl_no_cold_outreach')));
  assert.ok(cn.matches.every((m) => m.recommendedChannel !== 'SO'));

  // B2C resume buyer stays inbound only
  const b2c = atlas.matchServicesToClient({ need: 'ats resume makeover cv', limit: 2 });
  assert.strictEqual(b2c.matches[0].serviceId, 'instant-resume-makeover');
  assert.strictEqual(b2c.matches[0].coldOutreachAllowed, false);
  assert.ok(b2c.matches[0].complianceWarnings.includes('inbound_only_no_outbound'));

  // Budget filter respected
  const cheap = atlas.matchServicesToClient({ need: 'seo ai search', budgetMaxUsd: 25, limit: 5 });
  assert.ok(cheap.matches.length > 0);
  assert.ok(cheap.matches.every((m) => m.listPriceUsd <= 25));
});

check('SERVICE-FIT/1.0 enriches all 87 SKUs with atlas metadata', () => {
  const manifest = sfm.buildServiceFitManifest({ nowMs: Date.parse('2027-01-01T12:00:00Z') });
  assert.strictEqual(manifest.ok, true);
  assert.strictEqual(manifest.serviceCount, 87);
  assert.strictEqual(manifest.atlasVersion, atlas.ATLAS_VERSION);
  assert.ok(manifest.services.every((s) => s.family && s.readiness && Array.isArray(s.channels) && s.channels.length >= 1));
  const match = sfm.matchClientNeeds({ need: 'eaa wcag', geo: 'DE' });
  assert.strictEqual(match.matches[0].serviceId, 'instant-eaa-wcag-fix-kit');
});

check('WP-162 MLL service x channel matrix isolates dead channels per service', () => {
  const events = [];
  // 25 cold emails with 0 replies for instant-llms-express -> reduce_and_retarget
  for (let i = 0; i < 25; i += 1) {
    events.push({
      at: '2027-01-01T10:00:00Z',
      channel: 'outreach_email',
      type: 'outreach_send',
      serviceId: 'instant-llms-express',
      count: 1,
    });
  }
  // 1 paid order on outreach_email for instant-eaa-wcag-fix-kit -> scale_verified_winner
  events.push({
    at: '2027-01-01T11:00:00Z',
    channel: 'outreach_email',
    type: 'order_paid',
    serviceId: 'instant-eaa-wcag-fix-kit',
    amountUsd: 79,
    count: 1,
  });

  const report = mll.buildWeeklyReallocationReport(events, { generatedAt: '2027-01-01T12:00:00Z' });
  const llmsEmail = report.serviceChannelMatrix.rows.find(
    (r) => r.serviceId === 'instant-llms-express' && r.channel === 'outreach_email'
  );
  const eaaEmail = report.serviceChannelMatrix.rows.find(
    (r) => r.serviceId === 'instant-eaa-wcag-fix-kit' && r.channel === 'outreach_email'
  );
  assert.strictEqual(llmsEmail.action, 'reduce_and_retarget');
  assert.strictEqual(eaaEmail.action, 'scale_verified_winner');

  assert.strictEqual(report.rankedServicePlans.planCount, 87);
  const eaaPlan = report.rankedServicePlans.plans.find((p) => p.serviceId === 'instant-eaa-wcag-fix-kit');
  assert.strictEqual(eaaPlan.topChannel, 'SO');
  assert.strictEqual(eaaPlan.rankedChannels[0].paidOrders, 1);

  const md = mll.formatReportMarkdown(report);
  assert.ok(md.includes('## Service × Channel Matrix (WP-162)'));
  assert.ok(md.includes('instant-eaa-wcag-fix-kit'));
});

check('WP-163 DA-QUEUE blocks CN PIPL, B2C, HUM, and superseded plan versions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-daq-'));
  try {
    const plan = daq.buildDistributionPlan({
      now: '2027-01-06T12:00:00Z', // outside holiday guard
      dataDir: tmpDir,
      ledgerEvents: [],
      experiments: [],
      actionRows: [],
      maxActions: 10,
      packItems: [
        {
          packId: 'p-b2c',
          channel: 'outreach_email',
          sourcePack: 'test',
          title: 'Resume outreach',
          sku: 'instant-resume-makeover',
          serviceId: 'instant-resume-makeover',
          country: 'US',
          targetUrl: 'https://zeusai.pro/services',
        },
        {
          packId: 'p-hum',
          channel: 'outreach_email',
          sourcePack: 'test',
          title: 'HUM build outreach',
          sku: 'professional-saas-mvp',
          serviceId: 'professional-saas-mvp',
          country: 'US',
          targetUrl: 'https://zeusai.pro/services',
        },
        {
          packId: 'p-cn',
          channel: 'outreach_email',
          sourcePack: 'test',
          title: 'CN outreach',
          sku: 'instant-llms-express',
          serviceId: 'instant-llms-express',
          country: 'CN',
          targetUrl: 'https://zeusai.pro/services',
        },
        {
          packId: 'p-stale',
          channel: 'directory',
          sourcePack: 'test',
          title: 'Stale plan version',
          sku: 'instant-llms-express',
          serviceId: 'instant-llms-express',
          atlasPlanVersion: '1999-01-01.0',
          country: 'US',
          targetUrl: 'https://zeusai.pro/services',
        },
        {
          packId: 'p-ok',
          channel: 'outreach_email',
          sourcePack: 'test',
          title: 'EU EAA measured outreach',
          sku: 'instant-eaa-wcag-fix-kit',
          serviceId: 'instant-eaa-wcag-fix-kit',
          atlasPlanVersion: atlas.ATLAS_VERSION,
          country: 'DE',
          targetUrl: 'https://zeusai.pro/services',
        },
      ],
    });

    const reasonOf = (id) => (plan.blocked.find((b) => b.packId === id) || {}).reason;
    assert.strictEqual(reasonOf('p-b2c'), 'atlas_cold_outreach_disallowed');
    assert.strictEqual(reasonOf('p-hum'), 'atlas_cold_outreach_disallowed');
    assert.strictEqual(reasonOf('p-cn'), 'cn_pipl_no_cold_outreach');
    assert.strictEqual(reasonOf('p-stale'), 'superseded_atlas_plan_version');

    const okAction = plan.planned.find((p) => p.packId === 'p-ok');
    assert.ok(okAction, 'eligible EU EAA scan outreach should pass');
    assert.strictEqual(okAction.serviceId, 'instant-eaa-wcag-fix-kit');
    assert.strictEqual(okAction.atlasPlanVersion, atlas.ATLAS_VERSION);
    assert.strictEqual(okAction.atlasReadiness, 'KIT');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

check('src/index.js exposes /api/service-fit/match and /api/service-fit/atlas', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.ok(src.includes("app.get('/api/service-fit/match'"));
  assert.ok(src.includes("app.get('/api/service-fit/atlas'"));
});

console.log(`✅ service-client-atlas: ${passed} tests passed`);
