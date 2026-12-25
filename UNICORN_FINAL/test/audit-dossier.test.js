// ZDOS/1.0 — AI-Visibility Dossier contract tests.
// Pure-function tests with fixture scan records only: no network, no
// fabricated live claims. Verifies the mandatory outreach structure on
// the audit page itself: measured problems first, services matched to
// those exact gaps with real catalog prices, $49 Audit last as Step 1,
// system voice (ZeusAI Autonomous Engine), and the honest perfect-score
// variant that pitches no fix.
'use strict';

const assert = require('assert');
const path = require('path');

const dz = require(path.join(__dirname, '..', 'src', 'site', 'audit-dossier'));

// Fixture shaped like the real ACME record behind /audit/lenegresco.com
// (score 17/100, 10 measured gaps, scanned 2026-12-24).
const negresco = {
  host: 'lenegresco.com',
  url: 'https://lenegresco.com',
  score: 17,
  passedCount: 2,
  checksTotal: 12,
  scannedAt: '2026-12-24T21:31:14.391Z',
  detectedGaps: [
    { id: 'http_200_reachability', issue: 'HTTP 200 Reachability', remediation: 'Ensure apex & www resolve cleanly with 200 OK.' },
    { id: 'meta_description', issue: 'Meta Description', remediation: 'Add a conversion-oriented meta description.' },
    { id: 'single_h1', issue: 'Single Semantic H1', remediation: 'Use exactly one semantic <h1>.' },
    { id: 'canonical_url', issue: 'Canonical URL', remediation: 'Add <link rel="canonical">.' },
    { id: 'structured_jsonld', issue: 'AEO/GEO Schema.org JSON-LD', remediation: 'Embed Schema.org JSON-LD.' },
    { id: 'opengraph', issue: 'OpenGraph / Social Share Cards', remediation: 'Add og: tags.' },
    { id: 'hsts', issue: 'HTTPS Strict-Transport-Security (HSTS)', remediation: 'Enable HSTS.' },
    { id: 'security_headers', issue: 'Security Headers (CSP / X-Frame-Options)', remediation: 'Add CSP and X-Frame-Options.' },
    { id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', remediation: 'Publish /llms.txt at site root.' },
    { id: 'xml_sitemap', issue: 'XML Sitemap (/sitemap.xml)', remediation: 'Publish /sitemap.xml.' },
  ],
};

const model = dz.buildDossierModel(negresco, { host: 'lenegresco.com' });
assert.strictEqual(model.perfect, false);
assert.strictEqual(model.problems.length, 10, 'all 10 measured gaps enumerated');
assert.strictEqual(model.problems[0].key, 'llms_txt', 'problems presented in impact order, /llms.txt first');
const plans = model.services.map((s) => s.plan);
assert.ok(plans.includes('unicorn:ai-fix-pack'), 'file-fixable gaps match the Fix Pack');
assert.ok(plans.includes('instant-dfy-fix-starter'), 'file-fixable gaps match DFY Starter');
assert.ok(plans.includes('instant-citation-monitor-starter'), 'missing /llms.txt matches Citation Monitor');
assert.ok(plans.includes('instant-brand-monitor-starter'), 'missing JSON-LD matches Brand Monitor');
assert.ok(plans.includes('instant-website-audit-monitor'), 'measured gaps match the Weekly Monitor');
assert.strictEqual(model.step1.plan, 'instant-website-audit', 'the $49 Audit is Step 1, not a service card');
assert.ok(!plans.includes('instant-website-audit'), 'audit is not duplicated inside the services list');

const html = dz.renderDossierSectionHtml(negresco, {
  host: 'lenegresco.com',
  targetUrl: 'https://lenegresco.com',
  rankLabel: '#1 of 3 hotels scanned in Nice',
  hasPassport: true,
});
assert.ok(html.includes('AI-Visibility Dossier'), 'section is titled as a dossier');
assert.ok(html.includes('ZeusAI Autonomous Engine'), 'system voice: presented by the engine');
assert.ok(!/Vladoi|Ionut/i.test(html), 'no personal name anywhere in the dossier');
assert.ok(html.includes('Your problems → your fix plan'), 'mandatory structure headline');
assert.ok(html.includes('#1 of 3 hotels scanned in Nice'), 'passport rank integrated');
assert.ok(html.includes('#zv-passport'), 'links to the existing passport section instead of duplicating it');
assert.ok(html.includes('$19 one-time') && html.includes('$299 one-time'), 'fix prices shown');
assert.ok(html.includes('$99/month') && html.includes('$349/month') && html.includes('$49/month'), 'recurring prices shown');
assert.ok(html.includes('Step 1') && html.includes('$49 one-time'), 'audit presented as Step 1');
assert.ok(html.includes('plan=instant-dfy-fix-starter'), 'DFY checkout link uses the real catalog plan');
assert.ok(html.includes('plan=instant-citation-monitor-starter'), 'Citation checkout link uses the real catalog plan');
assert.ok(html.includes('plan=instant-brand-monitor-starter'), 'Brand checkout link uses the real catalog plan');
assert.ok(html.indexOf('What the scan measured') < html.indexOf('Your fix plan'), 'problems come before services');
assert.ok(html.indexOf('Your fix plan') < html.indexOf('Step 1'), 'services come before the Step 1 audit');

// A domain whose only gap is reachability gets no file-based pitch.
const reachOnly = dz.buildDossierModel({
  host: 'down.example', score: 92, passedCount: 11, checksTotal: 12, scannedAt: '2026-12-24T00:00:00.000Z',
  detectedGaps: [{ id: 'http_200_reachability', issue: 'HTTP 200 Reachability', remediation: 'Fix the 200.' }],
}, { host: 'down.example' });
const reachPlans = reachOnly.services.map((s) => s.plan);
assert.ok(!reachPlans.includes('unicorn:ai-fix-pack'), 'no Fix Pack when no file-fixable gap exists');
assert.ok(!reachPlans.includes('instant-dfy-fix-starter'), 'no DFY when no file-fixable gap exists');
assert.ok(!reachPlans.includes('instant-citation-monitor-starter'), 'no Citation Monitor without llms/jsonld gaps');
assert.ok(!reachPlans.includes('instant-brand-monitor-starter'), 'no Brand Monitor without a JSON-LD gap');
assert.ok(reachPlans.includes('instant-website-audit-monitor'), 'Monitor still justified by the measured gap');

// Unknown gaps stay honest: listed from the record's own text, no invented service.
const unknown = dz.buildDossierModel({
  host: 'odd.example', score: 83, passedCount: 10, checksTotal: 12, scannedAt: '2026-12-24T00:00:00.000Z',
  detectedGaps: [{ id: 'mystery_check', issue: 'Custom <b>Thing</b>', remediation: 'Do the thing.' }],
}, { host: 'odd.example' });
assert.strictEqual(unknown.problems.length, 1);
assert.strictEqual(unknown.problems[0].key, 'other');
const unknownHtml = dz.renderDossierSectionHtml({
  host: 'odd.example', score: 83, passedCount: 10, checksTotal: 12, scannedAt: '2026-12-24T00:00:00.000Z',
  detectedGaps: [{ id: 'mystery_check', issue: 'Custom <b>Thing</b>', remediation: 'Do the thing.' }],
}, { host: 'odd.example' });
assert.ok(!unknownHtml.includes('<b>Thing</b>'), 'record text is HTML-escaped');
assert.ok(unknownHtml.includes('Custom &lt;b&gt;Thing&lt;/b&gt;'), 'escaped issue text still rendered');

// Perfect score: the dossier honestly says no fixes are needed.
const perfectHtml = dz.renderDossierSectionHtml({
  host: 'xclusiveyachts.com', url: 'https://xclusiveyachts.com', score: 100, passedCount: 12, checksTotal: 12,
  scannedAt: '2026-12-24T00:00:00.000Z', detectedGaps: [],
}, { host: 'xclusiveyachts.com', hasPassport: true });
assert.ok(perfectHtml.includes('No fixes needed'), 'perfect score gets the honest empty plan');
assert.ok(!perfectHtml.includes('Done-For-You'), 'no fix pitched to a perfect domain');
assert.ok(!perfectHtml.includes('$349'), 'no premium pitch to a perfect domain');
const perfectModel = dz.buildDossierModel({ host: 'xclusiveyachts.com', score: 100, detectedGaps: [] }, { host: 'xclusiveyachts.com' });
assert.strictEqual(perfectModel.perfect, true);
assert.strictEqual(perfectModel.services.length, 0, 'perfect model carries no services');
assert.strictEqual(perfectModel.step1, null, 'perfect model carries no Step 1 pitch');

// No record / no host: renders nothing instead of a broken section.
assert.strictEqual(dz.renderDossierSectionHtml(null, {}), '');
assert.strictEqual(dz.renderDossierSectionHtml({ score: 10, detectedGaps: [] }, {}), '');

console.log('audit-dossier.test.js: all assertions passed');
