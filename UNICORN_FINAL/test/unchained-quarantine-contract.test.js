'use strict';
/**
 * Unchained-quarantine contract (final triage, 2026-12-20).
 *
 * Every test/*.test.js file must be either (a) wired into
 * package.json test:chain so CI actually runs it, or (b) listed in
 * QUARANTINE below with an honest reason. Silent skipping is the bug
 * class that once hid 245 suites from CI; this contract makes any
 * new unchained file fail CI until it is wired or quarantined.
 * Quarantine is not a pass claim: these suites are NOT run in CI.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const { extractTestFiles } = require('../scripts/run-tests-resilient');
const chain = new Set(extractTestFiles(pkg.scripts['test:chain']));

// Critical suites wired in this triage; must stay in the chain.
const WIRED_CRITICAL = [
  'ai-providers-budget-gate', 'autonomous-runtime-immunity',
  'autonomous-treasury-and-hardening', 'autonomous-service-provisioning',
  'crypto-bridge-site-proxy', 'deploy-smoke', 'enterprise-contact-quote',
  'index-ledger', 'modular-routes-db', 'module-runtime-load-contract',
  'money-pack-continuum', 'nginx-contract-guard', 'provider-settle-queue',
  'public-nav-ia', 'total-perfection-security-mcp-escrow',
  'unchained-quarantine-contract',
];

const QUARANTINE = {
  'academy-and-site-perfection': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'aethermail-continuum-os': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'ai-dna-engine': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'aios-google-ai-overviews-pr1041': 'PR-specific external SEO surface; not yet proven deterministic in CI',
  'asme2-autonomous-marketing-sales': 'large marketing/sales bundle; overlaps chained growth suites, determinism unproven',
  'autonomous-revenue-steps-4-5-6': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'autonomous-self-evolution': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'autonomous-viral-strategy-avse': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'companion-memory': 'WP-139 companion memory graph suite (COMPANION-MEMORY/1.0 derivation + COMPANION/1.0 integration); new suite — quarantine explicitly, wire into test:chain after a green isolated run',
  'deep-scan': 'DEEP-SCAN/1.0 suite (WP-158: sitemap sampling substrate, JSON-LD / llms-quality / H1-semantics / per-page content detectors, wcag empty-alt class, lang/locale note — end to end through the magnet _runDeepScan with the fetchPublic seam stubbed, the companion merge and selectOffers); new suite — quarantine explicitly, wire into test:chain after a green isolated run',
  'distribution-recovery-mission-control': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'dropship-page-script': 'dropship surface not in canonical 76 catalog; verify product status before wiring',
  'enterprise-standard-os': 'large OS bundle overlapping chained enterprise suites; determinism unproven',
  'fulfil-orders': 'PLATFORM-INTAKE/1.0 core suite (WP-148: canonical platform-order state machine, idempotency, claim path, team-queue dead-letter); new suite — quarantine explicitly, wire into test:chain after a green isolated run',
  'flagship-distribution-and-sscr': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'gsig-google-search-console-pr1040': 'PR-specific external SEO surface; not yet proven deterministic in CI',
  'homepage-hero-vision': 'copy/vision assertions not re-verified against current hero; re-check before wiring',
  'innovations-30y-v2': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'innovations-30y': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'launch-multiplier-suite': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'native-stripe-and-ecosystem-perfection': 'perfection bundle overlapping chained payment suites; split critical assertions before wiring',
  'neural-swarm-and-client-magnet': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'obme-backlink-magnets-pr1042': 'PR-specific backlink/marketing surface; not yet proven deterministic in CI',
  'omniscient-chatbot': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'orchestrator-autonomy': 'overlaps chained autonomy/guardian suites; determinism unproven',
  'platform-foundation-os': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'platform-adapters-gumroad': 'PLATFORM-INTAKE/1.0 Gumroad adapter suite (WP-149: ping trigger + API read-back verification, idempotency, revoke, fail-closed when unarmed); new suite — quarantine explicitly, wire into test:chain after a green isolated run',
  'platform-adapters-whop': 'PLATFORM-INTAKE/1.0 Whop adapter suite (WP-150: Standard Webhooks signature verification, payment/membership alias collapse, claim path, revoke); new suite — quarantine explicitly, wire into test:chain after a green isolated run',
  'pnl-time-machine': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'profit-autopilot': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'revenue-acquisition-engine': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'singularity-innovations': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'site-deepseek-cockpit': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'site-instant-nav': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'site-page-logic-repair': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'site-perfection-and-ai-xray': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'social-orchestrator': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'synaptic-hyper-mesh': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'telegram-world-spread': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'unicorn-76-sku-bundle-marketplace': 'stale claim: asserts 84+ unified SKUs vs canonical catalog 76; fix counts before wiring',
  'unicorn-site-synaptic-bridge': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'unified-orchestrator': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'verifiable-academy': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'viral-growth-innovations': 'experimental/OS bundle overlapping chained coverage; not yet proven deterministic in CI — quarantine explicitly, wire after a green isolated run',
  'world-profit-os': 'large profit OS bundle; overlaps chained money suites, determinism unproven',
  'world-viral-graph-pr1039': 'PR-specific viral graph; overlaps chained viral suites, determinism unproven',
};

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }

check('critical triage suites are wired in CI', () => {
  for (const s of WIRED_CRITICAL) {
    assert.ok(chain.has(`test/${s}.test.js`), `${s}.test.js must be in test:chain`);
  }
});

check('every test file is chained or explicitly quarantined', () => {
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js'));
  const silent = files.filter((f) => !chain.has(`test/${f}`) && !QUARANTINE[f.slice(0, -8)]);
  assert.deepEqual(silent, [], `silently unchained suites: ${silent.join(', ')}`);
});

check('quarantine entries exist, are unchained, and carry a reason', () => {
  for (const [name, reason] of Object.entries(QUARANTINE)) {
    assert.ok(fs.existsSync(path.join(__dirname, `${name}.test.js`)), `quarantined ${name} missing on disk`);
    assert.ok(!chain.has(`test/${name}.test.js`), `${name} is both chained and quarantined`);
    assert.ok(typeof reason === 'string' && reason.length >= 20, `${name} needs an honest reason`);
  }
});

check('every chained test file exists on disk', () => {
  // Reverse gap of the checks above: a suite wired into test:chain and later
  // deleted or renamed must fail here with a precise message, not surface as
  // an opaque mid-chain ENOENT (or be silently dropped by an extractor edit).
  const missing = [...chain].filter((f) => !fs.existsSync(path.join(ROOT, f)));
  assert.deepEqual(missing, [], `test:chain references missing files: ${missing.join(', ')}`);
});

console.log(`\nunchained-quarantine-contract: ${passed} checks passed (${chain.size} chained, ${Object.keys(QUARANTINE).length} quarantined)\n`);
