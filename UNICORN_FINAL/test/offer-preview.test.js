'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const engine = require('../src/site/v2/fulfillment-engine');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓', name);
}

check('a proposal figure downloads an engagement proposal and does not open a cart', () => {
  const preview = engine.offerPreview('ent-platform-license', { mode: 'contact', clock: 'contract', tier: 'enterprise' });
  assert.equal(preview.kind, 'proposal');
  assert.equal(preview.fileTitle, 'Engagement Proposal');
  assert.ok(preview.sections.length >= 4);
  assert.ok(/does not deliver the license/i.test(preview.note));
  assert.ok(preview.downloadHref.includes('/api/shelf/proposal/ent-platform-license'));
  const doc = engine.proposalDocument('ent-platform-license');
  assert.equal(doc, null);
  const sold = engine.offerPreview('ent-platform-license', { mode: 'reserve', clock: 'contract', tier: 'enterprise' });
  assert.equal(sold.kind, 'kickoff');
  assert.equal(sold.fileTitle, 'Enterprise Engagement Suite');
  assert.ok(sold.sections.includes('MSA'));
  assert.ok(/signed SOW milestones/i.test(sold.note));
  assert.ok(!/source code is attached/i.test(sold.note));
  assert.equal(engine.proposalDocument('fintech-os'), null);
  const pack = engine.offerPreview('fintech-os', { mode: 'btc', clock: 'minutes', tier: 'industry' });
  assert.equal(pack.kind, 'activation');
  assert.ok(/Architecture/i.test(pack.fileTitle));
  assert.ok(/PostgreSQL schema|OpenAPI/i.test(pack.note));
  const frontier = engine.proposalDocument('frontier-desk');
  assert.equal(frontier.kind, 'research-brief');
  assert.ok(/does not sell orbital compute/.test(frontier.content));
  assert.equal(engine.proposalDocument('instant-resume-makeover'), null);
  assert.equal(engine.proposalDocument('ent-engagement-kickoff'), null);
  assert.equal(engine.proposalDocument('../etc/passwd'), null);
  const closed = engine.offerPreview('not-for-sale', { mode: 'unavailable' });
  assert.equal(closed.kind, 'proposal');
  assert.equal(closed.downloadHref, undefined);
});

check('a professional engagement unlocks architecture, runnable starter codebase & workspace', () => {
  const preview = engine.offerPreview('professional-saas-mvp', { mode: 'reserve', clock: 'days', tier: 'professional' });
  assert.equal(preview.kind, 'kickoff');
  assert.ok(/Architecture Blueprint, Starter Codebase/i.test(preview.fileTitle));
  assert.ok(preview.sections.includes('Order Summary'));
  assert.ok(/milestone delivery plan/i.test(preview.note));
});

check('a minute offer follows the armed model, and the logo kit names its SVG marks', () => {
  const logo = engine.offerPreview('instant-logo-kit', { mode: 'checkout', clock: 'minutes', tier: 'instant' });
  const audit = engine.offerPreview('instant-website-audit', { mode: 'checkout', clock: 'minutes', tier: 'instant' });
  assert.ok(!/vector logo|html report/i.test(JSON.stringify(audit)));
  if (engine.shouldUseAiForSku('instant-logo-kit')) {
    assert.equal(logo.kind, 'generated');
  } else {
    assert.equal(logo.kind, 'activation');
    assert.ok(/Brand/i.test(logo.fileTitle));
  }
  if (engine.shouldUseAiForSku('instant-website-audit')) {
    assert.equal(audit.kind, 'generated');
    assert.ok(/audit/i.test(audit.fileTitle));
  } else {
    assert.equal(audit.kind, 'activation');
  }
});

check('the shelf names the deliverable on every card and drops legacy false claims', () => {
  const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'shell.js'), 'utf8');
  assert.ok(shell.includes('class="atlas-file"'));
  assert.ok(shell.includes('What you receive'));
  assert.ok(shell.includes('Website Audit'));
  assert.ok(shell.includes('Logo Kit'));
  assert.ok(shell.includes('SEO Pack'));
  assert.ok(!shell.includes('single self-contained HTML file'));
  assert.ok(!shell.includes('SVG + palette'));
  const checkout = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-commerce.js'), 'utf8');
  assert.ok(checkout.includes('id="packBody"'));
  assert.ok(checkout.includes("body.textContent=text"));
  const sell = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'sell-surface.js'), 'utf8');
  assert.ok(sell.includes('class="atlas-file"'));
  assert.ok(sell.includes('Buy what we actually deliver'));
});

check('the public shelf describes concrete end-to-end deliverables matching fulfillment', () => {
  const shelf = require('../src/commerce/public-shelf').publicShelf();
  const byId = {};
  shelf.forEach((row) => { byId[row.id] = row; });
  function text(id) {
    const row = byId[id];
    assert.ok(row, id);
    return row.title + ' ' + row.description;
  }
  assert.ok(!/AI-generated logo \+ 5 variants/i.test(text('instant-logo-kit')));
  assert.ok(/vector SVG/i.test(text('instant-logo-kit')));
  assert.ok(/favicon/i.test(text('instant-logo-kit')));
  assert.ok(/14 platform-adapted posts/i.test(text('instant-social-media-kit')));
  assert.ok(/RDAP domain-lookup/i.test(text('instant-product-naming')));
  assert.ok(/JSON copy-linter/i.test(text('instant-brand-voice')));
  assert.ok(/Schema\.org Article JSON-LD/i.test(text('instant-seo-content-pack')));
  assert.ok(/12-Slide/i.test(text('instant-pitch-deck')));
  assert.ok(/5-Email/i.test(text('instant-email-sequence')));
  assert.ok(/ATS-ready Markdown resume/i.test(text('instant-resume-makeover')));
});

console.log('\n✅ offer-preview:', passed, 'tests passed');
process.exit(0);
