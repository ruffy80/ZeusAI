'use strict';

/**
 * QUANTUM RESEARCH — QRES/1.0 (prototype / research, honest by construction)
 *
 * What this is: a deterministic CLASSICAL SIMULATION of Grover search
 * (statevector linear algebra in this Node.js process) benchmarked
 * against a classical linear-search baseline on the SAME fixtures.
 *
 * What this is NOT: quantum hardware. No quantum processor, quantum
 * channel or entanglement is used or claimed anywhere on this surface.
 * The simulation itself costs O(N) classical amplitude updates per
 * Grover iteration, so it is NOT faster than classical search on this
 * machine — the query-count column is algorithm theory (oracle queries
 * a real quantum device would need), never a measured speedup.
 * No wall-clock speedup is claimed; timings are deliberately excluded
 * from the hashed result so the experiment is bit-reproducible.
 *
 * Status: prototype/research. Waitlist/quote only, NO checkout.
 * Quantum-named modules stay `prototype` in MREG/1.0.
 */

const crypto = require('crypto');

const PROTOCOL = 'QRES/1.0';
const QUOTE_HREF = '/enterprise#enterprise-contact';

// Fixed fixtures: search-space size N and the single marked index.
// Changing any fixture changes fixtureHash/resultHash — that is the point.
const FIXTURES = Object.freeze([
  Object.freeze({ id: 'grover-n16', n: 16, marked: 5 }),
  Object.freeze({ id: 'grover-n64', n: 64, marked: 37 }),
  Object.freeze({ id: 'grover-n256', n: 256, marked: 201 }),
  Object.freeze({ id: 'grover-n1024', n: 1024, marked: 733 }),
]);

// Quantum-named backend modules inspected for this sheet (2026-12-21).
// Classification is what the code actually does, not what the name says.
const MODULE_INVENTORY = Object.freeze([
  { path: 'backend/modules/QuantumMachineLearningCore.js', reality: 'classical-simulation', note: '2-qubit statevector (H/X/CNOT as linear algebra) + perceptron. No quantum processor attached.' },
  { path: 'backend/modules/QuantumInternetProtocol.js', reality: 'classical-crypto', note: 'X25519 secret + HMAC-SHA256 sealed packets. No quantum channel is opened.' },
  { path: 'backend/modules/quantumVault.js', reality: 'classical-crypto', note: 'PBKDF2 + AES-256 secret storage with hardware fingerprint.' },
  { path: 'backend/modules/innovation/quantumMemory.js', reality: 'classical-crypto', note: 'AES-256-GCM encrypted key/value memory with integrity tag.' },
  { path: 'backend/modules/quantumIntegrityShield.js', reality: 'classical-integrity', note: 'Hash/signature/runtime integrity validation; watchdog for system corruption.' },
  { path: 'backend/modules/QuantumSecurityLayer.js', reality: 'classical-security', note: 'Classical security layer; no quantum hardware or post-quantum algorithm claimed here.' },
  { path: 'backend/modules/quantumResistantBaaS.js', reality: 'simulation', note: 'Simulated private blockchains; SHA3-256 hashing, explicitly not quantum-resistant on its own.' },
  { path: 'backend/modules/quantumBlockchain.js', reality: 'classical-ledger', note: 'Hash-chained classical ledger code under a quantum name.' },
  { path: 'backend/modules/quantumResilienceCore.js', reality: 'simulation', note: 'Simulated entanglement/resilience constructs in-process (Math.random); no physical entanglement.' },
  { path: 'backend/modules/quantumPaymentNexus.js', reality: 'classical-payments', note: 'Multi-channel payment routing (BTC/card/mobile/BNPL) under a quantum name; money path untouched by QRES.' },
  { path: 'backend/modules/ai_future_innovations/quantumIdentityMesh.js', reality: 'prototype-stub', note: 'Small quantum-resilient identity stub; no measured public proof.' },
  { path: 'backend/modules/sovereign_innovations/quantumResilientPrivacyLayer.js', reality: 'prototype-stub', note: 'Small quantum-safe privacy stub; no measured public proof.' },
  { path: 'backend/modules/quantumSecurity.js', reality: 'alias', note: 'Registry alias delegating to quantumIntegrityShield.' },
  { path: 'backend/modules/unicorn-quantum-watchdog.js', reality: 'alias', note: 'Registry alias delegating to quantumIntegrityShield.' },
  { path: 'backend/modules/quantum-healing.js', reality: 'alias', note: 'Alias delegating to supreme-self-healer-adapter.' },
].map((m) => Object.freeze({ ...m, status: 'prototype', checkoutHref: null, quoteHref: QUOTE_HREF })));

function sha256Hex(s) { return crypto.createHash('sha256').update(s, 'utf8').digest('hex'); }
function round(x, d) { const f = 10 ** d; return Math.round(x * f) / f; }

/**
 * Grover statevector simulation for one marked item.
 * Returns success probability plus the classical cost of simulating:
 * every iteration touches all N amplitudes (oracle flip + diffusion),
 * counted exactly so the simulation cost is measured, not hidden.
 */
function simulateGrover(n, marked) {
  const iterations = Math.max(1, Math.floor((Math.PI / 4) * Math.sqrt(n)));
  const amp = new Float64Array(n).fill(1 / Math.sqrt(n));
  let amplitudeUpdates = 0;
  for (let it = 0; it < iterations; it += 1) {
    amp[marked] = -amp[marked]; // oracle phase flip
    let mean = 0;
    for (let i = 0; i < n; i += 1) mean += amp[i];
    mean /= n;
    for (let i = 0; i < n; i += 1) { amp[i] = 2 * mean - amp[i]; amplitudeUpdates += 1; }
  }
  let norm = 0;
  for (let i = 0; i < n; i += 1) norm += amp[i] * amp[i];
  return {
    iterations,
    successProbability: round(amp[marked] * amp[marked], 6),
    statevectorNorm: round(norm, 9),
    classicalAmplitudeUpdates: amplitudeUpdates,
  };
}

/** Classical baseline on the same fixture: linear search, exact counts. */
function classicalBaseline(n, marked) {
  return {
    algorithm: 'linear-search',
    queriesForThisFixture: marked + 1, // deterministic position of the marked item
    expectedQueries: (n + 1) / 2,
    worstCaseQueries: n,
  };
}

function runExperiment() {
  const results = FIXTURES.map((f) => {
    const sim = simulateGrover(f.n, f.marked);
    const base = classicalBaseline(f.n, f.marked);
    return {
      fixtureId: f.id,
      n: f.n,
      marked: f.marked,
      simulation: {
        kind: 'classical-statevector-simulation',
        quantumHardware: false,
        oracleQueries: sim.iterations,
        successProbability: sim.successProbability,
        statevectorNorm: sim.statevectorNorm,
        classicalAmplitudeUpdates: sim.classicalAmplitudeUpdates,
      },
      classicalBaseline: base,
      interpretation:
        'Oracle-query counts compare algorithm theory only. Simulating those queries classically cost '
        + sim.classicalAmplitudeUpdates + ' amplitude updates on this fixture, so no speedup is claimed or measured.',
    };
  });
  const fixtureHash = sha256Hex(JSON.stringify(FIXTURES));
  const resultHash = sha256Hex(JSON.stringify({ protocol: PROTOCOL, fixtureHash, results }));
  return { fixtureHash, resultHash, results };
}

let _cache = null;
let _cacheAt = 0;

function report() {
  if (_cache && Date.now() - _cacheAt < 60000) return _cache;
  const exp = runExperiment();
  _cache = {
    ok: true,
    protocol: PROTOCOL,
    status: 'prototype',
    stage: 'research',
    title: 'ZeusAI Quantum Research — classical simulation benchmark',
    honesty: {
      quantumHardware: false,
      quantumChannel: false,
      entanglement: false,
      speedupClaimed: false,
      speedupMeasured: false,
      checkout: false,
      statement:
        'Everything measured here runs as classical linear algebra in a Node.js process. '
        + 'No quantum hardware is used, and the simulation is not faster than the classical baseline. '
        + 'Quantum-named modules are prototype/research, waitlist/quote only, with no checkout.',
    },
    experiment: {
      name: 'grover-statevector-simulation-vs-linear-search',
      method:
        'For each fixed fixture (N, marked index), simulate Grover iterations on a full statevector, '
        + 'record success probability, oracle-query count and the exact classical amplitude-update cost; '
        + 'compare against linear search on the identical fixture. Deterministic: same fixtures, same hashes.',
      fixtures: FIXTURES,
      fixtureHash: exp.fixtureHash,
      resultHash: exp.resultHash,
      hashAlgorithm: 'sha256(canonical JSON of protocol + fixtureHash + results; timings excluded)',
      results: exp.results,
      reproduce: 'GET /.well-known/quantum-research.json — fixtureHash and resultHash must match this sheet; test/quantum-research-public.test.js re-derives them.',
    },
    moduleInventory: MODULE_INVENTORY,
    moduleCount: MODULE_INVENTORY.length,
    waitlistHref: QUOTE_HREF,
    checkoutHref: null,
    proofLinks: [
      { label: 'This research sheet (JSON)', href: '/.well-known/quantum-research.json' },
      { label: 'Module registry (MREG/1.0)', href: '/modules' },
      { label: 'Module registry (JSON)', href: '/.well-known/module-registry.json' },
      { label: 'Waitlist / quote', href: QUOTE_HREF },
    ],
    generatedAt: new Date().toISOString(),
  };
  _cacheAt = Date.now();
  return _cache;
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function pageHtml() {
  const r = report();
  const rows = r.experiment.results.map((x) =>
    `<tr><td>${esc(x.fixtureId)}</td><td>${esc(x.n)}</td><td>${esc(x.marked)}</td>`
    + `<td>${esc(x.simulation.oracleQueries)}</td><td>${esc(x.simulation.successProbability)}</td>`
    + `<td>${esc(x.simulation.classicalAmplitudeUpdates)}</td>`
    + `<td>${esc(x.classicalBaseline.queriesForThisFixture)} (expected ${esc(x.classicalBaseline.expectedQueries)}, worst ${esc(x.classicalBaseline.worstCaseQueries)})</td></tr>`).join('');
  const mods = r.moduleInventory.map((m) =>
    `<tr><td>${esc(m.path)}</td><td>${esc(m.reality)}</td><td>prototype</td><td>${esc(m.note)}</td>`
    + `<td><a href="${esc(m.quoteHref)}">Waitlist / quote</a></td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI Quantum Research — classical simulation, honestly labelled</title>
<meta name="description" content="Prototype/research: deterministic classical simulation of Grover search benchmarked against linear search on fixed fixtures, with reproducible hashes. No quantum hardware, no speedup claim, no checkout.">
<link rel="canonical" href="https://zeusai.pro/quantum"></head>
<body style="font-family:system-ui,sans-serif;max-width:1100px;margin:0 auto;padding:24px;line-height:1.5">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/modules">Module registry</a> · <a href="/quantum" aria-current="page">Quantum research</a></nav>
<main><h1>Quantum research <small>(prototype)</small></h1>
<p><strong>Honest label:</strong> this is a <strong>classical simulation</strong> running as linear algebra in a Node.js process.
<strong>No quantum hardware</strong>, no quantum channel and no entanglement are used or claimed, and
<strong>no speedup is claimed or measured</strong> — simulating Grover classically costs O(N) amplitude updates per iteration,
which the table counts exactly. Quantum-named modules are prototype/research: <strong>waitlist/quote only, no checkout</strong>.</p>
<h2>Experiment: Grover simulation vs linear search (same fixtures)</h2>
<p>Deterministic fixtures, reproducible hashes. Fixture hash <code>${esc(r.experiment.fixtureHash)}</code> ·
Result hash <code>${esc(r.experiment.resultHash)}</code> · Machine-readable:
<a href="/.well-known/quantum-research.json">quantum-research.json</a>.</p>
<table><thead><tr><th>Fixture</th><th>N</th><th>Marked</th><th>Simulated oracle queries</th><th>Success probability</th><th>Classical amplitude updates (simulation cost)</th><th>Linear-search queries</th></tr></thead>
<tbody>${rows}</tbody></table>
<p>Oracle-query counts are algorithm theory — what a real quantum device would need — not a measured advantage on this machine.</p>
<h2>Quantum-named modules, classified by what the code does</h2>
<table><thead><tr><th>Module</th><th>Reality</th><th>Status</th><th>Note</th><th>Path</th></tr></thead><tbody>${mods}</tbody></table>
<p><a href="${esc(r.waitlistHref)}">Join the waitlist / request a quote</a> · Generated ${esc(r.generatedAt)} · Protocol ${esc(r.protocol)}</p>
</main></body></html>`;
}

function llmsLines(domain) {
  const d = String(domain || 'https://zeusai.pro').replace(/\/+$/, '');
  return [
    `- Quantum research (QRES/1.0, prototype/research; deterministic CLASSICAL simulation of Grover search vs linear-search baseline on hashed fixtures; NOT quantum hardware, no speedup claimed or measured, waitlist/quote only, no checkout): ${d}/quantum — JSON ${d}/.well-known/quantum-research.json`,
  ];
}

module.exports = { PROTOCOL, FIXTURES, MODULE_INVENTORY, simulateGrover, classicalBaseline, runExperiment, report, pageHtml, llmsLines };
