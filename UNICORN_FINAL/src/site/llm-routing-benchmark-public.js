'use strict';

/**
 * LLM ROUTING BENCHMARK (PUBLIC FIXTURES) — LRB/1.0
 *
 * Publishes the reproducible fixture benchmark from NSC/1.0
 * benchmarkRouting (PR #1132) as a public page/API.
 *
 * Honesty contract:
 *   - Fixtures are fixed, published inputs below. No provider is
 *     called (providerCalled: false); latencyMs values are fixture
 *     inputs, not measured production latency.
 *   - Scores come from the swarm's deliverable-quality scorer over
 *     the fixture text only. The winner is "best fixture text under
 *     that scorer", not a claim about any real provider/model.
 *   - No savings claim: savingsClaim is null, savingsBasis is
 *     not_measured_fixture_only. No cost, speed or quality claim
 *     about live providers is made or implied.
 *   - Reproducible: identical fixtures always yield the identical
 *     sha256 fixtureHash, scoreboard and winner; anyone can re-run
 *     benchmarkRouting(FIXTURES) and compare.
 */

const PROTOCOL = 'LRB/1.0';

const FIXTURES = Object.freeze([
  Object.freeze({
    provider: 'fixture-alpha', model: 'fixture-a', latencyMs: 420,
    content: '# Audit plan\n- Implement HTTPS and verify API latency 120ms.\n- Configure SEO, AEO and GEO checks and deploy the fix.\n- Measure the audit score and automate regression tests at $49.\n'.repeat(2),
  }),
  Object.freeze({
    provider: 'fixture-beta', model: 'fixture-b', latencyMs: 900,
    content: '# Plan\n- Implement HTTPS and verify API latency 120ms.\n- Configure SEO, AEO and GEO checks and deploy the fix.\n- Measure the audit score and automate regression tests at $49.\n'.repeat(2),
  }),
  Object.freeze({
    provider: 'fixture-gamma', model: 'fixture-c', latencyMs: 100,
    content: 'Local draft with some structure.\n- Implement one step.',
  }),
  Object.freeze({
    provider: 'fixture-delta', model: 'fixture-d', latencyMs: 250,
    content: 'Short answer without structure or numbers.',
  }),
]);

function runBenchmark() {
  const swarm = require('../../backend/modules/neural-swarm-llm-cascade');
  return swarm.benchmarkRouting(FIXTURES.map((f) => ({ ...f })));
}

function report() {
  const bench = runBenchmark();
  return {
    ok: bench.ok === true,
    protocol: PROTOCOL,
    sourceProtocol: bench.protocol || 'NSC/1.0',
    source: 'neural-swarm-llm-cascade benchmarkRouting (PR #1132)',
    mode: 'fixture-benchmark',
    providerCalled: false,
    reproducible: true,
    fixtureHash: bench.fixtureHash || null,
    fixtures: FIXTURES.map((f) => ({ ...f })),
    scoreboard: bench.scoreboard || [],
    winner: bench.winner || null,
    winnerMeaning: 'Highest fixture-text quality score under the swarm scorer; not a claim about any real provider or model.',
    savingsClaim: null,
    savingsBasis: 'not_measured_fixture_only',
    honesty: {
      liveProviderCalled: false,
      latencyMeasured: false,
      costMeasured: false,
      savingsClaimed: false,
      providerRankingClaimed: false,
    },
    pageHref: '/llm-routing-benchmark',
    swarmStatusHref: '/.well-known/llm-swarm.json',
    generatedAt: new Date().toISOString(),
  };
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function pageHtml() {
  const r = report();
  const rows = r.scoreboard.map((s) =>
    `<tr><td>${esc(s.provider)}</td><td>${esc(s.model)}</td><td>${esc(s.latencyMs)} ms (fixture input)</td><td>${esc(s.score)}</td><td>${esc(s.grade)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI LLM Routing Benchmark — reproducible fixtures, no savings claim</title>
<meta name="description" content="Public reproducible LLM routing fixture benchmark (LRB/1.0): fixed published fixtures, sha256 fixture hash, no provider called, no savings claim.">
<link rel="canonical" href="https://zeusai.pro/llm-routing-benchmark"></head>
<body style="font-family:system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px;line-height:1.5">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/modules">Module registry</a> · <a href="/llm-routing-benchmark" aria-current="page">LLM routing benchmark</a></nav>
<main><h1>LLM routing benchmark (fixtures)</h1>
<p>This is a <strong>reproducible fixture benchmark</strong>, not a live provider comparison. No provider was called; the latency values are fixture inputs, not measured production latency, and <strong>no savings claim</strong> is made (savingsClaim: null).</p>
<p>Fixture hash (sha256): <code>${esc(r.fixtureHash)}</code> · Machine-readable, with the full published fixtures so anyone can re-run and compare: <a href="/.well-known/llm-routing-benchmark.json">llm-routing-benchmark.json</a> · Swarm status: <a href="/.well-known/llm-swarm.json">llm-swarm.json</a></p>
<table><thead><tr><th>Fixture provider</th><th>Fixture model</th><th>Latency</th><th>Quality score</th><th>Grade</th></tr></thead><tbody>${rows}</tbody></table>
<p>Winner: <strong>${esc(r.winner ? r.winner.provider : 'none')}</strong> — ${esc(r.winnerMeaning)}</p>
<h2>How to reproduce</h2>
<p>Take the <code>fixtures</code> array from the JSON, pass it to <code>benchmarkRouting(fixtures)</code> in <code>backend/modules/neural-swarm-llm-cascade</code>, and compare the fixtureHash, scoreboard and winner. Identical fixtures always produce identical output.</p>
<p>Generated ${esc(r.generatedAt)} · Protocol ${esc(r.protocol)} over ${esc(r.sourceProtocol)}</p>
</main></body></html>`;
}

function llmsLines(domain) {
  const d = String(domain || 'https://zeusai.pro').replace(/\/+$/, '');
  return [
    `- LLM routing benchmark (LRB/1.0, reproducible published fixtures over NSC/1.0 benchmarkRouting, no provider called, latency is fixture input not measured, NO savings claim): ${d}/llm-routing-benchmark — JSON ${d}/.well-known/llm-routing-benchmark.json`,
  ];
}

module.exports = { PROTOCOL, FIXTURES, runBenchmark, report, pageHtml, llmsLines };
