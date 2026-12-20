'use strict';
/**
 * Critical-coverage contract (Track B, 2026-12-20).
 *
 * Honest scope: this does NOT measure line coverage. It pins that the
 * money/security-critical suites actually RUN in CI — i.e. they are listed
 * in package.json test:chain and the resilient runner extracts them.
 * Background: the runner once iterated only a diagnostic slice
 * (18 of 263 files) and its extractor silently dropped `node --test`
 * entries, so several critical suites (guardian/heartbeat, proof-of-fix,
 * MCP stdio, BTC wallet fail-closed, SAWR) existed on disk but never ran.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const { extractTestFiles } = require('../scripts/run-tests-resilient');

const chain = extractTestFiles(pkg.scripts['test:chain']);
const inChain = new Set(chain);

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }

// Critical areas -> suites that must stay wired into CI.
const CRITICAL = {
  'payments': ['security-money-path', 'pay-fulfill-idempotent', 'payment-honesty', 'all-rails-every-product', 'paid-delivery'],
  'pricing/BTC': ['btc', 'btc-wallet-fail-closed', 'dynamic-pricing', 'price-negotiator-catalog', 'buttons-and-prices'],
  'scan/audit persistence': ['company-audit-door', 'paid-measure-carry', 'seo-ai-collect', 'sale-search-witness'],
  'witness/proof/certificate': ['proof-of-fix-discoverability', 'security-signing', 'receipt-privacy', 'agent-coordination'],
  'MCP/A2A': ['a2a-message-send', 'glama-mcp-stdio', 'critical-modules-smoke'],
  'autonomy guardian/heartbeat': ['autonomy-innovations', 'autonomy-harden', 'conversion-guardian-wiring'],
  'viral': ['auto-viral-a', 'auto-viral-b', 'viral-loops-activation'],
  'security SSRF/auth': ['security-ssrf-auth', 'sensitive-path-gate', 'auth-persistence', 'public-ai-spend-gate'],
  'commerce catalog': ['money-catalog', 'catalog-reality', 'catalog-cap-contract', 'public-shelf', 'money-services', 'money-services-b', 'website-audit-monitor'],
  'runner itself': ['run-tests-resilient', 'critical-coverage-contract'],
};

for (const [area, suites] of Object.entries(CRITICAL)) {
  check(`critical area wired in CI: ${area}`, () => {
    for (const s of suites) {
      assert.ok(inChain.has(`test/${s}.test.js`), `${s}.test.js must be in test:chain (${area})`);
    }
  });
}

check('every test:chain entry exists on disk, no duplicates', () => {
  assert.equal(chain.length, inChain.size, 'duplicate entries in test:chain');
  for (const f of chain) assert.ok(fs.existsSync(path.join(ROOT, f)), `missing file ${f}`);
});

check('chain is the full suite, not a slice (sanity floor)', () => {
  assert.ok(chain.length >= 260, `expected >=260 chained suites, got ${chain.length}`);
});

console.log(`\ncritical-coverage-contract: ${passed} checks passed (${chain.length} suites in chain)\n`);
