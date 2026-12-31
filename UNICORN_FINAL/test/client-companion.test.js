'use strict';

/**
 * CLIENT COMPANION — COMPANION/1.0 (WP-133 / WP-134) — hermetic test.
 *
 * Verifies the evidence rule above all: a SKU may be recommended only
 * when a matching measured finding exists on a dated scan of the
 * client's own domain. Also: repair paths per gap (Fix Pack autopilot
 * / DFY + FULFIL gate; http_200 guidance-only), DFY tier sizing by
 * measured gap count, owned-service suppression, the public/owner
 * privacy split (no order id or install-signal URL without the
 * matching order id), FULFIL before/after attachment, and the
 * concierge wiring contract in src/index.js.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const companion = require('../src/commerce/client-companion');

const CATALOG = {
  'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19, billing: null, checkoutPlan: 'unicorn:ai-fix-pack' },
  'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'Done-For-You Fix — Starter', priceUSD: 299, billing: null },
  'instant-dfy-fix-growth': { id: 'instant-dfy-fix-growth', title: 'Done-For-You Fix — Growth', priceUSD: 599, billing: null },
  'instant-dfy-fix-scale': { id: 'instant-dfy-fix-scale', title: 'Done-For-You Fix — Scale', priceUSD: 999, billing: null },
  'instant-website-audit-monitor': { id: 'instant-website-audit-monitor', title: 'Website Audit Monthly Monitor', priceUSD: 49, billing: 'monthly' },
};

function deps(overrides) {
  return Object.assign({
    getAudit: () => null,
    listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [],
    listAcceptance: () => [],
    catalogById: (id) => CATALOG[id] || null,
    signalUrlFor: () => 'https://zeusai.pro/dfy/installed?enrollment=enr_test&token=fake',
  }, overrides || {});
}

const SCAN_AT = '2026-12-30T10:00:00.000Z';
function gap(id, issue, remediation) { return { id, issue, remediation }; }
function check(id, label, pass, fix) { return { id, label, pass, fix }; }

const auditWithGaps = {
  host: 'example.com', score: 58, passedCount: 7, checksTotal: 12, scannedAt: SCAN_AT, stale: false,
  checks: [
    check('llms_txt_present', 'AI Agent Readiness (/llms.txt)', false, 'Publish /llms.txt at the site root.'),
    check('security_hsts', 'HTTPS Strict-Transport-Security (HSTS)', false, 'Enable Strict-Transport-Security header.'),
    check('http_200', 'HTTP 200 Reachability', false, 'Ensure apex & www resolve cleanly with 200 OK.'),
    check('title_present', 'SEO Title Tag', true, 'Add a title.'),
  ],
  detectedGaps: [
    gap('llms_txt_present', 'AI Agent Readiness (/llms.txt)', 'Publish /llms.txt at the site root.'),
    gap('security_hsts', 'HTTPS Strict-Transport-Security (HSTS)', 'Enable Strict-Transport-Security header.'),
    gap('http_200', 'HTTP 200 Reachability', 'Ensure apex & www resolve cleanly with 200 OK.'),
  ],
};

const cleanAudit = {
  host: 'example.com', score: 100, passedCount: 12, checksTotal: 12, scannedAt: SCAN_AT, stale: false,
  checks: [check('title_present', 'SEO Title Tag', true, 'Add a title.')],
  detectedGaps: [],
};

const FIXABLE_7 = ['llms_txt_present', 'robots_txt_ai_crawlers', 'structured_jsonld', 'security_hsts', 'security_csp', 'sitemap_present', 'title_present'];
const audit7Gaps = {
  host: 'example.com', score: 25, passedCount: 5, checksTotal: 12, scannedAt: SCAN_AT, stale: false,
  checks: FIXABLE_7.map((id) => check(id, id, false, 'fix ' + id)),
  detectedGaps: FIXABLE_7.map((id) => gap(id, id, 'fix ' + id)),
};

const fixPackEnrollment = {
  enrollmentId: 'enr_test', serviceId: 'unicorn:ai-fix-pack', orderId: 'ORD-1001',
  email: 'buyer@example.com', domain: 'example.com', status: 'awaiting_install',
  baselineGaps: ['llms_txt_present', 'security_hsts'], baselineScore: 58, baselineAt: SCAN_AT,
  verifiedGaps: [], enrolledAt: '2026-12-30T11:00:00.000Z', expiresAt: '2027-02-13T11:00:00.000Z',
};

const acceptanceRec = {
  protocol: 'FULFIL/1.0', acceptanceId: 'acc_test', serviceId: 'unicorn:ai-fix-pack',
  orderId: 'ORD-1001', domain: 'example.com', verdict: 'PARTIAL', reason: 'residual_gaps_open',
  claimedGaps: ['llms_txt_present', 'security_hsts'], closedGaps: ['llms_txt_present'],
  residualGaps: ['security_hsts'], beforeScore: 58, afterScore: 75,
  deltaReceiptId: 'pofd_test_1', evaluatedAt: '2027-01-02T00:00:00.000Z',
};

(() => {
  // --- Evidence rule: offers exist only against measured findings ---
  let ctx = companion.buildContext({ domain: 'example.com' }, deps({ getAudit: () => auditWithGaps }));
  assert.ok(ctx, 'context builds for a valid domain');
  assert.strictEqual(ctx.protocol, 'COMPANION/1.0');
  assert.strictEqual(ctx.findings.length, 3);
  const fixPackOffer = ctx.offers.find((o) => o.serviceId === 'instant-ai-fix-pack');
  assert.ok(fixPackOffer, 'fix pack offered against measured fixable gaps');
  assert.strictEqual(fixPackOffer.priceUSD, 19, 'price comes from the catalog');
  assert.deepStrictEqual(fixPackOffer.coversGapIds.slice().sort(), ['llms_txt_present', 'security_hsts'],
    'offer covers exactly the measured fixable gaps');
  assert.strictEqual(fixPackOffer.evidence.length, 2, 'every covered gap is cited as evidence');
  assert.ok(fixPackOffer.evidence.every((e) => e.gapId && e.scannedAt === SCAN_AT),
    'evidence carries the gap id and the scan date');
  const dfyOffer = ctx.offers.find((o) => o.serviceId === 'instant-dfy-fix-starter');
  assert.ok(dfyOffer, 'DFY alternative offered for the same measured gaps');
  assert.strictEqual(dfyOffer.priceUSD, 299);
  assert.ok(ctx.offers.every((o) => !o.coversGapIds.includes('http_200')),
    'http_200 (no in-stack repair) is never attached to an offer');
  assert.ok(ctx.offers.every((o) => o.evidence.length > 0), 'no offer without evidence');

  // --- No audit -> no findings, no offers, scan is the only action ---
  ctx = companion.buildContext({ domain: 'example.com' }, deps());
  assert.deepStrictEqual(ctx.findings, []);
  assert.deepStrictEqual(ctx.offers, [], 'no audit -> no offers (evidence rule)');
  assert.strictEqual(ctx.nextActions.length, 1);
  assert.strictEqual(ctx.nextActions[0].kind, 'scan');

  // --- Only an unfixable gap measured -> nothing is sold ---
  const httpOnlyAudit = Object.assign({}, auditWithGaps, {
    checks: [check('http_200', 'HTTP 200 Reachability', false, 'Ensure apex resolves.')],
    detectedGaps: [gap('http_200', 'HTTP 200 Reachability', 'Ensure apex resolves.')],
  });
  ctx = companion.buildContext({ domain: 'example.com' }, deps({ getAudit: () => httpOnlyAudit }));
  assert.deepStrictEqual(ctx.offers, [], 'an unfixable gap produces no offer at all');
  const httpFinding = ctx.findings.find((f) => f.gapId === 'http_200');
  assert.strictEqual(httpFinding.repair.inStack, false);
  assert.deepStrictEqual(httpFinding.repair.paths, []);
  assert.ok(httpFinding.repair.guidance.length > 20, 'guidance is given instead of a sales path');

  // --- Clean measured scan -> monitor (drift) offer, no fix offers ---
  ctx = companion.buildContext({ domain: 'example.com' }, deps({ getAudit: () => cleanAudit }));
  assert.strictEqual(ctx.offers.length, 1);
  assert.strictEqual(ctx.offers[0].serviceId, 'instant-website-audit-monitor');
  assert.strictEqual(ctx.offers[0].evidence[0].kind, 'clean_scan');
  assert.strictEqual(ctx.offers[0].priceUSD, 49);

  // --- Repair paths per gap ---
  const llmsRepair = companion.repairForGap('llms_txt_present', { fixableOpenCount: 2, ownedFixActive: false });
  assert.strictEqual(llmsRepair.inStack, true);
  assert.strictEqual(llmsRepair.artefact, 'llms.txt');
  assert.deepStrictEqual(llmsRepair.paths.map((p) => p.kind), ['fix_pack', 'dfy']);
  assert.ok(llmsRepair.paths[0].executor.includes('DFYWATCH'), 'fix pack path names its executor');
  assert.ok(llmsRepair.paths[1].executor.includes('FULFIL'), 'DFY path names the acceptance gate');
  assert.ok(llmsRepair.verification.includes('POF'), 'verification is the signed-receipt re-scan');

  // --- DFY tier sizing by measured gap count ---
  ctx = companion.buildContext({ domain: 'example.com' }, deps({ getAudit: () => audit7Gaps }));
  assert.ok(!ctx.offers.some((o) => o.serviceId === 'instant-ai-fix-pack'),
    'fix pack (max 5 gaps) is not offered for 7 measured gaps');
  const growth = ctx.offers.find((o) => o.serviceId === 'instant-dfy-fix-growth');
  assert.ok(growth, 'growth tier sized to 7 gaps');
  assert.strictEqual(growth.coversGapIds.length, 7);
  assert.strictEqual(growth.priceUSD, 599);

  // --- Owned service: offers suppressed, install steps lead ---
  const ownedDeps = deps({
    getAudit: () => auditWithGaps,
    listDfyEnrollments: () => [fixPackEnrollment],
  });
  ctx = companion.buildContext({ domain: 'example.com' }, ownedDeps);
  assert.deepStrictEqual(ctx.offers, [], 'an owned active fix is never re-sold');
  assert.strictEqual(ctx.purchases.length, 1);
  assert.strictEqual(ctx.purchases[0].deliveryState, 'awaiting_client_install');
  assert.ok(ctx.nextActions.some((a) => a.kind === 'install'), 'step-by-step install guidance is present');
  assert.ok(!('orderId' in ctx.purchases[0]), 'public view hides the order id');
  assert.ok(!('installSignalUrl' in ctx.purchases[0]), 'public view hides the install signal URL');

  // --- Owner view: matching order id unlocks order id + signal URL ---
  ctx = companion.buildContext({ domain: 'example.com', orderId: 'ORD-1001' }, ownedDeps);
  assert.strictEqual(ctx.purchases[0].orderId, 'ORD-1001');
  assert.ok(ctx.purchases[0].installSignalUrl.includes('/dfy/installed'), 'owner view carries the install signal');

  // --- FULFIL before/after attaches to the purchase and the context ---
  const verifiedEnrollment = Object.assign({}, fixPackEnrollment, { status: 'verified' });
  ctx = companion.buildContext({ domain: 'example.com', orderId: 'ORD-1001' }, deps({
    getAudit: () => cleanAudit,
    listDfyEnrollments: () => [verifiedEnrollment],
    listAcceptance: () => [acceptanceRec],
  }));
  assert.strictEqual(ctx.purchases[0].acceptance.verdict, 'PARTIAL');
  assert.deepStrictEqual(ctx.purchases[0].acceptance.residualGaps, ['security_hsts'],
    'residual gaps stay disclosed on the companion context');
  assert.strictEqual(ctx.beforeAfter.beforeScore, 58);
  assert.strictEqual(ctx.beforeAfter.afterScore, 75);
  assert.strictEqual(ctx.beforeAfter.deltaReceiptId, 'pofd_test_1');
  assert.ok(companion.renderReply(ctx, 'en').includes('PARTIAL'), 'chat text reports the measured verdict');

  // --- Domain extraction + validation ---
  assert.strictEqual(companion.extractDomain('my site is example.com and it is slow'), 'example.com');
  assert.strictEqual(companion.extractDomain('write me at boss@example.com instead'), '',
    'an email domain is not extracted as the client site');
  assert.strictEqual(companion.buildContext({ domain: 'not a domain!!' }, deps()), null);
  assert.strictEqual(companion.renderReply(null, 'en'), '');

  // --- Chat rendering carries the top measured offer, nothing invented ---
  ctx = companion.buildContext({ domain: 'example.com' }, deps({ getAudit: () => auditWithGaps }));
  const text = companion.renderReply(ctx, 'en');
  assert.ok(text.includes('AI-Readiness Drop-In Fix Pack') && text.includes('$19'),
    'reply names the top offer with its catalog price');
  assert.ok(text.includes('58/100'), 'reply cites the measured score');

  // --- Concierge wiring contract (src/index.js) ---
  const indexSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.ok(indexSrc.includes("require('./commerce/client-companion')"), 'concierge loads the companion module');
  assert.ok(indexSrc.includes("'/api/concierge/companion'"), 'companion endpoint is registered + allowlisted');
  assert.ok(indexSrc.includes("send('companion', companionCtx)"), 'SSE stream emits the companion context');
  assert.ok(indexSrc.includes('companion: companionCtx || null'), 'JSON response carries the companion context');
  // Scope contract: the boot binding must be a TOP-LEVEL declaration (line
  // start, module scope) with the SAME identifier the handlers reference.
  // A `let clientCompanion` nested inside another module's try block is
  // block-scoped and invisible to unicornHandler (ReferenceError at runtime,
  // CI run 52960206679) — the includes() checks above cannot see that.
  const declMatches = indexSrc.match(/let clientCompanion\b/g) || [];
  assert.strictEqual(declMatches.length, 1, 'exactly one clientCompanion declaration');
  assert.ok(/\nlet clientCompanion = null; try \{ clientCompanion = require\('\.\/commerce\/client-companion'\)/.test(indexSrc),
    'clientCompanion is declared at top level (line start) via the fail-soft boot-require pattern');
  assert.ok(indexSrc.includes('clientCompanion.buildContext('), 'handlers reference the same clientCompanion identifier');
  // Nesting contract: the concierge-50y boot statement must CLOSE before the
  // clientCompanion declaration starts. In the buggy wiring the declaration
  // sat between concierge-50y's `try {` and its closing catch — physically at
  // a line start, but block-scoped inside the try, hence invisible at module
  // level. Ordering of the two statements is what distinguishes the two.
  const declIdx = indexSrc.indexOf('let clientCompanion = null;');
  const conciergeCloseIdx = indexSrc.indexOf("console.warn('[concierge-50y-knowledge] not loaded:'");
  assert.ok(conciergeCloseIdx !== -1 && conciergeCloseIdx < declIdx,
    'concierge-50y boot block closes before the clientCompanion declaration (declaration is not nested inside it)');

  console.log('client-companion.test.js: all assertions passed');
})();
