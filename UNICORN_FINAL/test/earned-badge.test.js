// Earned "AI-Visible by ZeusAI" badge — contract tests (ZPVP/1.0 extension).
// The earned badge is distinct from the passport badge: it unlocks only
// at/above the threshold on the latest real scan. Fixtures use the curated
// pilot records built into global-viral plus pure-function entries.
'use strict';

const assert = require('assert');
const path = require('path');

const gv = require(path.join(__dirname, '..', 'src', 'site', 'global-viral'));

(() => {
  assert.strictEqual(gv.EARNED_BADGE_THRESHOLD, 70);

  // Pure-function: above threshold earns, below does not.
  const hi = { host: 'fixture-high.example.com', score: 92, scannedAt: '2026-12-24T00:00:00.000Z' };
  const lo = { host: 'fixture-low.example.com', score: 67, scannedAt: '2026-12-24T00:00:00.000Z' };
  assert.strictEqual(gv.earnedBadgeStatus(hi).earned, true);
  assert.strictEqual(gv.earnedBadgeStatus(lo).earned, false);
  assert.strictEqual(gv.earnedBadgeStatus(null).reason, 'not_scanned');

  const svgHi = gv.buildEarnedBadgeSvg(hi, { signature: 'c2ln' });
  assert.ok(svgHi.includes('AI-Visible by ZeusAI'), 'earned badge carries the label');
  assert.ok(svgHi.includes('Verified 92/100'), 'earned badge shows the verified score');
  assert.ok(svgHi.includes('/earned-badge/fixture-high.example.com.json'), 'metadata carries the verify URL');
  assert.ok(svgHi.includes('c2ln'), 'metadata carries the ZAIC signature when a certificate exists');
  const svgLo = gv.buildEarnedBadgeSvg(lo, null);
  assert.ok(svgLo.includes('Not yet earned'), 'below threshold the badge honestly says not earned');
  assert.ok(!svgLo.includes('Verified 67/100'), 'no verified claim below threshold');

  // Live-index fixtures (curated pilot records): Rove Hotels 92 earns,
  // Dr. Joy Dental 25 does not.
  const rove = gv.earnedBadgeStatusJson('rovehotels.com');
  assert.strictEqual(rove.earned, true, 'Rove Hotels (92/100 real pilot scan) earned the badge');
  assert.strictEqual(rove.score, 92);
  assert.ok(rove.badgeSvgUrl.includes('/earned-badge/rovehotels.com.svg'));
  const drjoy = gv.earnedBadgeStatusJson('drjoydentalclinic.com');
  assert.strictEqual(drjoy.earned, false, 'Dr. Joy Dental (25/100) has not earned it');
  assert.strictEqual(drjoy.score, 25);
  const unscanned = gv.earnedBadgeStatusJson('never-scanned-xyz.example.com');
  assert.strictEqual(unscanned.earned, false);
  assert.strictEqual(unscanned.score, null, 'unscanned host claims no score');

  // Embed snippets point at the earned badge + dossier.
  const snip = gv.earnedBadgeEmbedSnippets('rovehotels.com');
  assert.ok(snip.html.includes('/earned-badge/rovehotels.com.svg'));
  assert.ok(snip.html.includes('/audit/rovehotels.com'), 'embed links back to the public dossier (backlink engine)');
  assert.strictEqual(snip.earned, true);

  // Passport section surfaces the earned state honestly both ways.
  const sectionHi = gv.renderPassportSectionHtml('rovehotels.com');
  assert.ok(sectionHi.includes('Earned badge unlocked'), 'passport section shows the unlocked earned badge');
  const sectionLo = gv.renderPassportSectionHtml('drjoydentalclinic.com');
  assert.ok(sectionLo.includes('unlocks at 70/100'), 'passport section shows the honest unlock threshold below it');

  console.log('earned-badge.test.js: all assertions passed');
})();
