'use strict';

/**
 * Academy viral funnel: 7-day challenge, share loop with referral
 * preservation, honest leaderboard labelling, agency certification
 * landing + FAQ JSON-LD, llms/sitemap discovery.
 * Honesty guards: no fabricated members/testimonials/income, no
 * scarcity claim without an enforced cap.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const viral = require('../src/site/academy-viral');
const sitemap = require('../src/seo/sitemap-helpers');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 1. Challenge: 7 real day-by-day tasks tied to free scan/quiz/cert/share
assert.strictEqual(viral.CHALLENGE_DAYS.length, 7);
assert.deepStrictEqual(viral.CHALLENGE_DAYS.map((d) => d.day), [1, 2, 3, 4, 5, 6, 7]);
const challengeHtml = viral.renderChallengePageHtml('testNonce');
for (const d of viral.CHALLENGE_DAYS) {
  assert.ok(challengeHtml.includes(`Day ${d.day}`), `challenge page missing day ${d.day}`);
  assert.ok(challengeHtml.includes(d.href), `challenge page missing task link ${d.href}`);
}
assert.ok(challengeHtml.includes('/tools/ai-readiness-audit'), 'day 1 free scan');
assert.ok(challengeHtml.includes('/academy#proof-quiz'), 'day 5 free quiz/cert');
assert.ok(challengeHtml.includes('rel="canonical"'), 'challenge canonical');
assert.ok(challengeHtml.includes('/academy/7-day-challenge'), 'challenge canonical path');

// 2. Share loop: X/LinkedIn/WhatsApp/copy, referral param preserved
const links = viral.shareLinks({ url: 'https://zeusai.pro/academy/7-day-challenge', text: 'hi', ref: 'alex_1' });
assert.strictEqual(links.copy, 'https://zeusai.pro/academy/7-day-challenge?ref=alex_1');
for (const k of ['x', 'linkedin', 'whatsapp']) {
  assert.ok(decodeURIComponent(links[k]).includes('ref=alex_1'), `${k} share must preserve ref`);
}
assert.ok(links.x.startsWith('https://twitter.com/intent/tweet'));
assert.ok(links.linkedin.startsWith('https://www.linkedin.com/sharing/share-offsite/'));
assert.ok(links.whatsapp.startsWith('https://wa.me/'));
// Existing query string preserved, invalid refs dropped (never echoed)
assert.strictEqual(viral.withRef('https://zeusai.pro/academy?x=1', 'r2'), 'https://zeusai.pro/academy?x=1&ref=r2');
assert.strictEqual(viral.withRef('https://zeusai.pro/academy', 'bad ref!'), 'https://zeusai.pro/academy');
assert.strictEqual(viral.cleanRef('"><script>'), '');

// Signed certificate share URL
const cert = viral.certificateShareLinks('/witness/acad_abc123', 'alex_1');
assert.ok(cert.copy.startsWith('https://zeusai.pro/witness/acad_abc123?ref=alex_1'));
assert.ok(decodeURIComponent(cert.whatsapp).includes('/witness/acad_abc123'));

// Share card markup carries all four actions + client ref preservation
const card = viral.shareCardHtml({ url: 'https://zeusai.pro/academy', text: 'proof' });
for (const kind of ['x', 'linkedin', 'whatsapp', 'copy']) {
  assert.ok(card.includes(`data-share="${kind}"`), `share card missing ${kind}`);
}
assert.ok(viral.shareClientJs().includes("params.get('ref')"), 'client JS preserves ref');
assert.ok(viral.shareClientJs().includes('navigator.clipboard'), 'copy link handler');

// 3. Leaderboard: real-data-only labelling, honest empty state
assert.ok(viral.leaderboardNote(0).includes('0 certificates issued yet'));
assert.ok(viral.leaderboardNote(0).includes('Real data only'));
assert.ok(viral.leaderboardNote(5).includes('5 Ed25519-signed certificates'));
assert.ok(viral.leaderboardNote(5).includes('No seeded or fabricated entries'));

// 4. Agency landing: FAQ schema JSON-LD + honest generic comparison
const agencyHtml = viral.renderAgencyCertificationPageHtml('testNonce');
assert.ok(agencyHtml.includes('application/ld+json'), 'agency FAQ JSON-LD script');
const ldMatch = agencyHtml.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
assert.ok(ldMatch, 'agency JSON-LD block present');
const ld = JSON.parse(ldMatch[1]);
assert.strictEqual(ld['@type'], 'FAQPage');
assert.strictEqual(ld.mainEntity.length, viral.AGENCY_FAQ.length);
assert.ok(agencyHtml.includes('Generic online academies'), 'honest generic comparison');
assert.ok(agencyHtml.includes('Starter $29/mo') && agencyHtml.includes('Pro $99/mo') && agencyHtml.includes('Enterprise $299/mo'));
assert.ok(agencyHtml.includes('no income or client outcome is promised'));

// 5. Honesty guards across new surfaces: no fabricated proof, no scarcity
const surfaces = [challengeHtml, agencyHtml, viral.challengeSectionHtml(), viral.agencySectionHtml(), card].join('\n');
for (const banned of [/testimonial/i, /trusted by thousands/i, /founding cohort/i, /only \d+ spots/i, /limited spots/i, /guaranteed income/i, /\$\d[\d,]*\s*\/\s*month in income/i]) {
  assert.ok(!banned.test(surfaces), `banned claim present: ${banned}`);
}

// 6. Discovery: llms lines + sitemap entries
const llms = viral.llmsLines('https://zeusai.pro').join('\n');
assert.ok(llms.includes('https://zeusai.pro/academy/7-day-challenge'));
assert.ok(llms.includes('https://zeusai.pro/academy/agency-certification'));
assert.ok(llms.includes('real-data-only'));
const toolPaths = sitemap.TOOL_HUB_PAGES.map((p) => p.path);
assert.ok(toolPaths.includes('/academy/7-day-challenge'), 'sitemap challenge');
assert.ok(toolPaths.includes('/academy/agency-certification'), 'sitemap agency');

// 7. Wiring: academy page sections + quiz share loop; sovereign routes + llms
const academyPage = read('src/site/academy-page.js');
assert.ok(academyPage.includes("require('./academy-viral')"), 'academy page requires viral module');
assert.ok(academyPage.includes('challengeSectionHtml()'), 'academy page challenge section');
assert.ok(academyPage.includes('agencySectionHtml()'), 'academy page agency section');
assert.ok(academyPage.includes('leaderboardNote('), 'academy page honest leaderboard');
assert.ok(academyPage.includes('Share on LinkedIn') && academyPage.includes('Share on WhatsApp'), 'quiz share loop channels');
assert.ok(academyPage.includes('copyCertShareBtn'), 'quiz copy certificate link');

const sovereign = read('src/site/sovereign-extensions.js');
assert.ok(sovereign.includes("'/academy/7-day-challenge'"), 'challenge route');
assert.ok(sovereign.includes("'/academy/agency-certification'"), 'agency route');
assert.ok(sovereign.includes('llmsLines(OWNER.domain)'), 'llms discovery lines wired');

console.log('academy-viral.test.js: all assertions passed');
