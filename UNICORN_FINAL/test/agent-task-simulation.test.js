'use strict';

/**
 * agent-task-simulation.test.js — ATS/1.0 (WP-046)
 *
 * Verifies deterministic scripted simulation over known pass, partial,
 * SPA-shell, and failing fixtures, plus copy-paste fix patches, traversal
 * path, evidenceDigest determinism, and zero require-time side effects.
 */

const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/agent-task-simulation.js');
const intervals = [];
const timeouts = [];
const origSetInterval = global.setInterval;
const origSetTimeout = global.setTimeout;
global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return origSetInterval(fn, ms, ...a); };
global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return origSetTimeout(fn, ms, ...a); };
let ats;
try {
  delete require.cache[MODULE_PATH];
  ats = require(MODULE_PATH);
} finally {
  global.setInterval = origSetInterval;
  global.setTimeout = origSetTimeout;
}
assert.deepStrictEqual(intervals, [], 'require() must arm 0 intervals');
assert.deepStrictEqual(timeouts, [], 'require() must arm 0 timeouts');
assert.strictEqual(ats.getStatus().isLiveLlmAgent, false);

// 1. Full passing site
const full = ats.simulateAgentTasks({
  url: 'https://good.example',
  html: `<!doctype html><html><head>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Offer","price":"49.00","priceCurrency":"USD"}</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","contactPoint":{"@type":"ContactPoint","email":"hi@good.example"}}</script>
  </head><body>
    <p>Pro audit: $49 USD</p>
    <a href="/services">Pricing</a>
    <a href="/checkout">Buy now</a>
    <form method="post" action="/api/checkout"><button>Pay</button></form>
    <a href="mailto:hi@good.example">Email</a>
    <a href="/contact">Contact</a>
  </body></html>`,
  llmsTxt: '# good.example\n\n- Audit: $49\n- Contact: hi@good.example\n',
  robotsTxt: 'User-agent: *\nAllow: /\n',
});
assert.strictEqual(full.protocol, 'ATS/1.0');
assert.strictEqual(full.mode, 'deterministic_scripted_simulation');
assert.strictEqual(full.isLiveLlmAgent, false);
assert.strictEqual(full.allMoneyTasksPass, true);
assert.strictEqual(full.score, 100);
assert.strictEqual(full.fixPatches.length, 0);
assert.strictEqual(full.traversalPath.length, 5);
assert.match(full.evidenceDigest, /^[a-f0-9]{64}$/);

// Determinism check
const full2 = ats.simulateAgentTasks({
  url: 'https://good.example',
  html: `<!doctype html><html><head>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Offer","price":"49.00","priceCurrency":"USD"}</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","contactPoint":{"@type":"ContactPoint","email":"hi@good.example"}}</script>
  </head><body>
    <p>Pro audit: $49 USD</p>
    <a href="/services">Pricing</a>
    <a href="/checkout">Buy now</a>
    <form method="post" action="/api/checkout"><button>Pay</button></form>
    <a href="mailto:hi@good.example">Email</a>
    <a href="/contact">Contact</a>
  </body></html>`,
  llmsTxt: '# good.example\n\n- Audit: $49\n- Contact: hi@good.example\n',
  robotsTxt: 'User-agent: *\nAllow: /\n',
});
assert.strictEqual(full.evidenceDigest, full2.evidenceDigest, 'evidenceDigest must be deterministic');

// 2. Empty SPA shell + blocked AI bots + invalid JSON-LD
const spa = ats.simulateAgentTasks({
  url: 'https://spa.example',
  html: '<html><head><script type="application/ld+json">{broken</script></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
  llmsTxt: '',
  robotsTxt: 'User-agent: GPTBot\nDisallow: /\nUser-agent: ClaudeBot\nDisallow: /\n',
});
assert.strictEqual(spa.allMoneyTasksPass, false);
assert.strictEqual(spa.tasks.find_price.status, 'FAIL');
assert.strictEqual(spa.tasks.find_checkout_or_lead.status, 'FAIL');
assert.strictEqual(spa.tasks.find_contact.status, 'FAIL');
assert.strictEqual(spa.machineDiscovery.spaShellOnly, true);
assert.strictEqual(spa.machineDiscovery.invalidJsonLd, true);
assert.deepStrictEqual(spa.machineDiscovery.blockedAiBots, ['gptbot', 'claudebot']);
assert.ok(spa.blockers.some((b) => b.code === 'SPA_SHELL_ONLY'));
assert.ok(spa.blockers.some((b) => b.code === 'INVALID_JSON_LD'));
assert.ok(spa.blockers.some((b) => b.code === 'AI_CRAWLERS_BLOCKED'));
assert.strictEqual(spa.fixPatches.length, 5, 'should emit all 5 repair patches');
assert.ok(spa.projectedScoreAfterFixes > spa.score, 'projected score should improve after patches');
assert.strictEqual(spa.projectedLabel, 'projected_deterministic_estimate');

// 3. Partial site (link to /pricing and /contact, no checkout/price value)
const partial = ats.simulateAgentTasks({
  url: 'https://partial.example',
  html: '<html><body><a href="/pricing">Pricing</a><a href="/contact">Contact</a></body></html>',
  llmsTxt: '',
  robotsTxt: '',
});
assert.strictEqual(partial.tasks.find_price.status, 'PARTIAL');
assert.strictEqual(partial.tasks.find_checkout_or_lead.status, 'FAIL');
assert.strictEqual(partial.tasks.find_contact.status, 'PARTIAL');
assert.strictEqual(partial.allMoneyTasksPass, false);
assert.ok(partial.fixPatches.some((p) => p.id === 'add-jsonld-offer'));
assert.ok(partial.fixPatches.some((p) => p.id === 'add-static-action-link'));
assert.ok(partial.fixPatches.some((p) => p.id === 'add-contact-point'));

console.log('✅ agent-task-simulation: passed');
