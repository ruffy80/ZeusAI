'use strict';

const assert = require('assert');
const { planRemediation } = require('../backend/lib/remediation-planner');
const shelf = require('../src/commerce/public-shelf').publicShelf();

// 1. Empty gaps -> none ($0)
const empty = planRemediation({ domain: 'clean.example', failingCheckIds: [], shelf });
assert.strictEqual(empty.recommendation.tier, 'none');
assert.strictEqual(empty.recommendation.listPriceUsd, 0);

// 2. Manual-only -> free_manual ($0)
const manual = planRemediation({ domain: 'local.example', failingCheckIds: ['gbp_location_consistency'], shelf });
assert.strictEqual(manual.recommendation.tier, 'free_manual');
assert.strictEqual(manual.recommendation.listPriceUsd, 0);

// 3. Only /llms.txt -> $9 Express (no upsell to $49/$299)
const llmsOnly = planRemediation({ domain: 'llms.example', failingCheckIds: ['llms_txt_present'], shelf });
assert.strictEqual(llmsOnly.recommendation.tier, 'unicorn:llms-express');
assert.strictEqual(llmsOnly.recommendation.listPriceUsd, 9);
assert.ok(llmsOnly.steps[0].summary.includes('not a search-engine requirement'));

// 4. Static/schema/well-known -> topological order + $19 Fix Pack (no upsell to $299)
const pack = planRemediation({
  domain: 'shop.example',
  failingCheckIds: ['llms_txt_present', 'structured_jsonld', 'sitemap_present', 'robots_txt_present'],
  shelf,
});
assert.strictEqual(pack.recommendation.tier, 'fix-pack');
assert.strictEqual(pack.recommendation.listPriceUsd, 19);
const orderIds = pack.steps.map((s) => s.id);
assert.ok(orderIds.indexOf('robots_txt_present') < orderIds.indexOf('sitemap_present'), 'robots before sitemap');
assert.ok(orderIds.indexOf('sitemap_present') < orderIds.indexOf('llms_txt_present'), 'sitemap before llms.txt');

// 5. Security headers -> DFY Starter
const dfy = planRemediation({
  domain: 'corp.example',
  failingCheckIds: ['security_headers', 'form_autocomplete', 'form_labels'],
  shelf,
});
assert.strictEqual(dfy.recommendation.tier, 'dfy-starter');
const fIds = dfy.steps.map((s) => s.id);
assert.ok(fIds.indexOf('form_labels') < fIds.indexOf('form_autocomplete'), 'labels before autocomplete');

console.log('remediation-planner OK: 5/5 checks passed (REM-DAG/1.0)');
