'use strict';

/**
 * SDK DOCS / EXAMPLES — SDKD/1.0
 *
 * Public docs page for the ZeusAI SDKs. Verified facts only:
 *   - Python: zeusai-sdk 1.1.0 on PyPI (pip install zeusai-sdk),
 *     source packages/zeusai-python (pyproject version 1.1.0).
 *   - MCP: 28 tools at https://zeusai.pro/api/mcp (Streamable HTTP,
 *     JSON-RPC 2.0), discovery /.well-known/mcp.json, install page
 *     /install/mcp. Tool names below mirror that discovery document.
 *   - Audit example uses the documented Python quick-start
 *     (ZeusAI().audit_website) from packages/zeusai-python/README.md.
 *
 * Honest limits: the free audit is a diagnostic, not a guarantee of
 * ranking/citation outcomes; paid services are founding-assisted
 * where labelled on the shelf; SDK calls hit the live zeusai.pro API
 * (network + rate limits apply); no offline mode is claimed.
 */

const PROTOCOL = 'SDKD/1.0';

const MCP_TOOLS = Object.freeze([
  'zeus_live_website_audit', 'zeus_list_autonomous_services',
  'zeus_service_blueprint', 'zeus_payment_route',
  'zeus_create_referral_bounty', 'zeus_llm_swarm_status',
  'zeus_runtime_immunity', 'zeus_evolution_ledger',
  'zeus_seo_aeo_geo_graph', 'zeus_cognitive_advisor',
  'zeus_treasury_autonomy', 'zeus_living_organism',
  'zeus_bundle_quote', 'zeus_negotiate_deal',
  'zeus_create_live_checkout', 'zeus_execute_paid_service',
  'zeus_unicorn_module_atlas', 'zeus_universal_solution_finder',
  'zeus_enroll_affiliate', 'zeus_drift_watch_status',
  'zeus_embed_widget_generator', 'zeus_world_ai_readiness_leaderboard',
  'zeus_competitor_ai_duel', 'zeus_live_service_preview',
  'zeus_world_index_movers', 'zeus_fix_pack_diff_preview',
  'zeus_growth_bandit_telemetry', 'zeus_free_ai_visibility_check',
]);

const PYTHON_EXAMPLE = [
  'pip install zeusai-sdk',
  '',
  'from zeusai import ZeusAI',
  '',
  'client = ZeusAI()',
  'audit = client.audit_website("https://example.com")',
  'print(audit["liveScore"], audit["checksPassed"], audit["checksTotal"])',
].join('\n');

const MCP_EXAMPLE = [
  'curl -sS -X POST https://zeusai.pro/api/mcp \\',
  "  -H 'Content-Type: application/json' \\",
  '  -d \'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\'',
].join('\n');

function report() {
  return {
    ok: true,
    protocol: PROTOCOL,
    python: {
      package: 'zeusai-sdk',
      version: '1.1.0',
      registry: 'PyPI',
      install: 'pip install zeusai-sdk',
      sourceInRepo: 'packages/zeusai-python',
      example: PYTHON_EXAMPLE,
    },
    mcp: {
      toolsCount: MCP_TOOLS.length,
      tools: [...MCP_TOOLS],
      endpoint: 'https://zeusai.pro/api/mcp',
      transport: 'streamable-http',
      discoveryHref: '/.well-known/mcp.json',
      installHref: '/install/mcp',
      example: MCP_EXAMPLE,
    },
    limits: [
      'Free audit is a diagnostic; no ranking or AI-citation outcome is guaranteed.',
      'Paid services are founding-assisted where labelled on the canonical shelf.',
      'SDK/MCP calls use the live zeusai.pro API: network access and rate limits apply; no offline mode is claimed.',
      'Tool list mirrors /.well-known/mcp.json at publish time; that discovery document is the live source of truth.',
    ],
    pageHref: '/sdk',
    generatedAt: new Date().toISOString(),
  };
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function pageHtml() {
  const r = report();
  const tools = r.mcp.tools.map((t) => `<li><code>${esc(t)}</code></li>`).join('');
  const limits = r.limits.map((l) => `<li>${esc(l)}</li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI SDK Docs — Python zeusai-sdk 1.1.0 + 28 MCP tools</title>
<meta name="description" content="ZeusAI SDK documentation: pip install zeusai-sdk (1.1.0 on PyPI), audit example, and the 28 MCP tools at zeusai.pro/api/mcp, with honest limits.">
<link rel="canonical" href="https://zeusai.pro/sdk"></head>
<body style="font-family:system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px;line-height:1.5">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/modules">Module registry</a> · <a href="/sdk" aria-current="page">SDK docs</a></nav>
<main><h1>ZeusAI SDK docs &amp; examples</h1>
<h2>Python SDK (PyPI)</h2>
<p><code>zeusai-sdk</code> <strong>1.1.0</strong> on PyPI; source in repo at <code>packages/zeusai-python</code>.</p>
<pre>${esc(r.python.example)}</pre>
<h2>MCP — ${esc(r.mcp.toolsCount)} tools</h2>
<p>Streamable-HTTP JSON-RPC endpoint <code>${esc(r.mcp.endpoint)}</code> · discovery <a href="/.well-known/mcp.json">mcp.json</a> · <a href="/install/mcp">install guide</a> · machine-readable docs <a href="/.well-known/sdk.json">sdk.json</a></p>
<pre>${esc(r.mcp.example)}</pre>
<ol>${tools}</ol>
<h2>Honest limits</h2>
<ul>${limits}</ul>
<p>Generated ${esc(r.generatedAt)} · Protocol ${esc(r.protocol)}</p>
</main></body></html>`;
}

function llmsLines(domain) {
  const d = String(domain || 'https://zeusai.pro').replace(/\/+$/, '');
  return [
    `- SDK docs/examples (SDKD/1.0, Python zeusai-sdk 1.1.0 on PyPI: pip install zeusai-sdk; 28 MCP tools at /api/mcp; audit example; honest limits): ${d}/sdk — JSON ${d}/.well-known/sdk.json`,
  ];
}

module.exports = { PROTOCOL, MCP_TOOLS, PYTHON_EXAMPLE, MCP_EXAMPLE, report, pageHtml, llmsLines };
