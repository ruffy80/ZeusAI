'use strict';

/**
 * Scope Guardrail (SCOPE/1.0) — hermetic test.
 * Verifies Ionut's 2026-12-24 rule: any request outside a package's
 * defined scope is quoted separately, never absorbed into the package
 * price. Checks: the exact clause text, the scope box + Custom Quote
 * form on every Industry OS landing page, the clause inside the DFY
 * pack, the Professional Builds kit and the Industry OS deliverable,
 * and the Custom Quote intake landing in the enterprise pipeline state
 * as `custom_quote` (idempotent, never auto-run by runDue).
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ENTERPRISE_PIPELINE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-guardrail-'));

const guardrail = require('../src/commerce/scope-guardrail');
const CLAUSE = 'Requests beyond this scope are quoted separately before any work begins – the package price never silently absorbs custom work.';

(async () => {
  // 1. Clause text is the single source of truth.
  assert.strictEqual(guardrail.SCOPE_CLAUSE, CLAUSE);
  assert.ok(guardrail.scopeNoteText(['A', 'B']).includes(CLAUSE));
  assert.ok(guardrail.scopeBoxHtml(['A']).includes(CLAUSE));
  const form = guardrail.customQuoteFormHtml({ serviceId: 'hospitality-os' });
  assert.ok(form.includes('id="custom-quote"') && form.includes('name="company"')
    && form.includes('name="need"') && form.includes('name="budgetRange"')
    && form.includes('source:"custom-quote"'), 'custom quote form posts to /api/lead');

  // 2. Every Industry OS landing page carries the scope box + form.
  const pseo = require('../backend/modules/programmatic-seo-engine');
  for (const v of pseo.listVerticals()) {
    const html = pseo.renderLandingHtml(v.id);
    assert.ok(html && html.includes(CLAUSE), 'clause on /vertical/' + v.id);
    assert.ok(html.includes('What is included:'), 'scope box on /vertical/' + v.id);
    assert.ok(html.includes('id="custom-quote"'), 'custom quote form on /vertical/' + v.id);
    assert.ok(html.includes('What if I need something beyond this scope?'), 'FAQ on /vertical/' + v.id);
  }

  // 3. DFY pack carries the guardrail with the tier's own scope.
  const money = require('../src/commerce/money-services');
  const dfy = money.dfyPack('instant-dfy-fix-starter', ['domain: example.com'], {}, { audits: {} });
  assert.ok(dfy.includes('## Scope guardrail') && dfy.includes(CLAUSE), 'clause in DFY pack');
  assert.ok(dfy.includes('single site, up to 5 audit gaps'), 'tier scope in DFY pack');

  // 4. Professional Builds kit Scope header + Industry OS kit carry it.
  const kits = require('../src/commerce/vertical-and-pro-kits');
  const build = kits.renderProfessionalKit('professional-saas-mvp', ['email: founder@example.com', 'company: Fixture'], { id: 'ord_fixture' });
  assert.ok(build.includes('**Scope guardrail:** ' + CLAUSE), 'clause in professional build kit');
  const verticalRaw = kits.renderVerticalKit({ id: 'hospitality-os', title: 'Hospitality OS', kpi: 'RevPAR + guest NPS uplift' });
  const vertical = Array.isArray(verticalRaw) ? verticalRaw.join('\n') : String(verticalRaw);
  assert.ok(vertical.includes('## Scope guardrail') && vertical.includes(CLAUSE), 'clause in vertical kit');

  // 5. Industry OS deliverable (the SKU's delivered terms copy) carries it.
  const catalog = require('../src/commerce/money-catalog');
  const row = catalog.byId('hospitality-os');
  assert.ok(row, 'hospitality-os shelf row');
  const delivered = catalog.render(row, { id: 'ord_fixture' });
  assert.ok(delivered.includes('## Scope of this package') && delivered.includes(CLAUSE), 'clause in industry deliverable');

  // 6. Custom Quote intake -> enterprise pipeline state as custom_quote.
  const pipe = require('../src/commerce/enterprise-pipeline');
  assert.strictEqual(pipe.intakeCustomQuote({ company: '', need: 'x', email: 'a@b.co' }), null, 'company required');
  assert.strictEqual(pipe.intakeCustomQuote({ company: 'C', need: 'x', email: 'not-an-email' }), null, 'valid email required');
  const rec = pipe.intakeCustomQuote({
    company: 'Fixture Hotels', need: 'Custom PMS integration beyond the kit',
    budgetRange: '$2,500 – $10,000', email: 'ops@fixture.example', serviceId: 'hospitality-os',
  });
  assert.ok(rec && rec.status === 'custom_quote' && rec.kind === 'custom_quote', 'custom_quote record created');
  assert.strictEqual(rec.budgetRange, '$2,500 – $10,000');
  const again = pipe.intakeCustomQuote({
    company: 'Fixture Hotels', need: 'Custom PMS integration beyond the kit', email: 'ops@fixture.example',
  });
  assert.strictEqual(again.pipelineId, rec.pipelineId, 'intake is idempotent');
  assert.strictEqual(pipe.listPipelines().filter((p) => p.status === 'custom_quote').length, 1);

  // Import path used by the tick: only custom-quote leads are imported.
  const imported = pipe.importCustomQuoteLeads([
    { source: 'homepage-footer', email: 'a@b.co', company: 'X', need: 'n' },
    { source: 'custom-quote', email: 'gm@hotel.example', company: 'Hotel Fixture', need: 'Bespoke booking engine', budgetRange: '$10,000+' },
  ]);
  assert.strictEqual(imported.length, 1);
  assert.strictEqual(imported[0].company, 'Hotel Fixture');

  // runDue never auto-processes custom quotes (no proposal, no email).
  const results = await pipe.runDue({ force: true, deps: { sendMail: async () => ({ ok: true }) } });
  assert.strictEqual(results.length, 0, 'custom quotes are never auto-run');
  const after = pipe.listPipelines().find((p) => p.pipelineId === rec.pipelineId);
  assert.strictEqual(after.status, 'custom_quote', 'still parked as custom_quote');

  console.log('scope-guardrail.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
