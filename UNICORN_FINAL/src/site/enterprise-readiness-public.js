'use strict';
/**
 * ENTERPRISE READINESS + PILOT — ERP/1.0
 * Honest procurement sheet for large buyers: what exists, what is
 * missing, what is not held yet. No invented entity, references,
 * certifications, SLA measurement or customer logos.
 */
const PROTOCOL = 'ERP/1.0';
function report() {
  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    operator: {
      name: 'Vladoi Ionut (ZeusAI)',
      entityStatus: 'independent_no_registered_company_declared',
      note: 'No registered company, CUI/VAT or public professional address declared yet. Large-buyer entry today is via an approved agency/platform channel that invoices the end client, or a narrow paid pilot.',
      contactHref: '/contact',
      trustHref: '/trust-safety',
    },
    references: {
      documentedPayingClients: 0,
      caseStudies: 0,
      note: 'Zero documented paying clients at publication. No logos or testimonials are claimed. Dated samples are public at /samples.',
      samplesHref: '/samples',
    },
    certifications: {
      soc2: 'not_held',
      iso27001: 'not_held',
      note: 'No SOC 2 or ISO 27001 certification is claimed. Security controls below are linkable evidence, not certification.',
    },
    procurementPack: [
      { item: 'DPA page', status: 'public_not_legally_reviewed', href: '/legal/dpa' },
      { item: 'SLA page', status: 'public_target_not_measured_uptime_guarantee', href: '/legal/sla' },
      { item: 'Enterprise compliance JSON', status: 'public', href: '/.well-known/enterprise-compliance.json' },
      { item: 'security.txt', status: 'public', href: '/.well-known/security.txt' },
      { item: 'Signed Proof-of-Fix receipts (Ed25519, public verify)', status: 'live', href: '/samples' },
      { item: 'Module registry honest taxonomy', status: 'live', href: '/modules' },
      { item: 'MCP discovery (28 tools)', status: 'live', href: '/.well-known/mcp.json' },
      { item: 'Registered entity + company invoicing', status: 'missing_owner_step', href: null },
      { item: 'External penetration test report', status: 'missing', href: null },
      { item: 'Offsite backup >=7 days + external heartbeat', status: 'missing_owner_step', href: null },
      { item: 'Professional/cyber insurance', status: 'missing', href: null },
      { item: 'Measured AI citations', status: 'not_measured_labelled_honestly', href: null },
    ],
    pilot: {
      name: 'Enterprise Pilot — 20 domains, 90 days',
      kickoffUsd: 2500,
      kickoffCreditedToNextContract: true,
      monitorListUsdPerDomainMonth: 49,
      domains: 20,
      days: 90,
      scope: 'Public domains only. No internal-system access, no sensitive data. Weekly report, drift alerts, signed Proof-of-Fix for verified repairs, final signed report.',
      successDefinedBeforeStart: ['AI-readiness scores before/after', 'drift caught and repaired', 'response time', 'final signed report'],
      exit: 'Full export, data deletion on request, no automatic renewal without signature.',
      notPromised: ['rankings', 'traffic', 'AI citations', 'revenue'],
      contactHref: '/enterprise#enterprise-contact',
    },
    channels: [
      { tier: 'A', channel: 'SEO agencies (white-label $149/$299/$499/mo)', status: 'active_outreach' },
      { tier: 'A', channel: 'Hosting/CMS platforms (WordPress plugin + white-label)', status: 'partner_outreach' },
      { tier: 'A', channel: 'MCP/A2A directories and agent platforms', status: 'listed_and_submitting' },
      { tier: 'B', channel: 'Agency networks / regional subsidiaries pilot', status: 'after_3_case_studies' },
      { tier: 'C', channel: 'Direct large-enterprise contract', status: 'after_entity_references_and_pilot' },
    ],
    marketplaceStatuses: [
      { ecosystem: 'Docker MCP Catalog', status: 'prepared_browser_pr_step', detail: 'Entry files ready; upstream fork+PR blocked via integration connector (403).' },
      { ecosystem: 'OpenAI ChatGPT Plugin Directory', status: 'open_owner_browser_step', detail: 'Free/read v1 only; individual identity verification accepted.' },
      { ecosystem: 'ChatGPT Custom GPT (GPT Store)', status: 'schema_live_owner_browser_step', detail: 'Minimal read-only schema live at /openapi-gpt.json; domain verification by owner.' },
      { ecosystem: 'AWS Marketplace (Free SaaS)', status: 'open_owner_account_plus_build', detail: 'Individual seller accepted for free SaaS; requires fulfillment endpoint build.' },
      { ecosystem: 'AWS Marketplace (Paid / AI Agents / APN)', status: 'gated_on_entity_and_vat', detail: 'Requires business verification / VAT registration.' },
      { ecosystem: 'Google Cloud Marketplace + Partner Network', status: 'gated_on_entity_and_gcp_hosting', detail: 'Requires incorporated org and primary GCP hosting (currently on Hetzner).' },
      { ecosystem: 'Microsoft Marketplace (Azure / M365 / Copilot)', status: 'gated_on_registered_company', detail: 'Commercial publishing requires a verified Company account.' },
      { ecosystem: 'Salesforce AgentExchange', status: 'gated_on_build_and_security_review', detail: 'Requires built Salesforce package/API integration + security review + PADA.' },
      { ecosystem: 'Shopify App Store', status: 'open_signup_gated_on_app_build', detail: 'Solo signup open; gated on app build, $19 fee, and submission ID check.' },
      { ecosystem: 'Wix App Market', status: 'open_signup_gated_on_app_build', detail: 'Dev account free; gated on Wix SDK app build and portal submission.' },
    ],
    limits: [
      'Founding-assisted delivery where labelled; not a critical-production SLA today.',
      'AI citations are not measured yet and are labelled as such.',
      'No ranking, traffic, citation or revenue guarantee.',
    ],
  };
}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function pageHtml(){
  const r=report();
  const rows=r.procurementPack.map(p=>`<tr><td>${esc(p.item)}</td><td>${esc(p.status)}</td><td>${p.href?`<a href="${esc(p.href)}">Evidence</a>`:'—'}</td></tr>`).join('');
  const channels=r.channels.map(c=>`<tr><td>${esc(c.tier)}</td><td>${esc(c.channel)}</td><td>${esc(c.status)}</td></tr>`).join('');
  const marketplaces=r.marketplaceStatuses.map(m=>`<tr><td>${esc(m.ecosystem)}</td><td><code>${esc(m.status)}</code></td><td>${esc(m.detail)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI Enterprise Pilot — honest procurement readiness</title>
<meta name="description" content="ZeusAI enterprise pilot: 20 domains, 90 days, $2,500 kickoff credited. Honest procurement status: independent operator, zero documented paying clients yet, no SOC 2 claimed.">
<link rel="canonical" href="https://zeusai.pro/enterprise-pilot"></head>
<body style="font-family:system-ui,sans-serif;max-width:1000px;margin:0 auto;padding:24px;line-height:1.55">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/samples">Samples</a> · <a href="/trust-safety">Trust</a> · <a href="/enterprise-pilot" aria-current="page">Enterprise pilot</a></nav>
<main><h1>Enterprise pilot, without the theatre</h1>
<p>Large buyers buy reduced risk. This page states exactly where ZeusAI stands: <strong>independent operator, no registered company declared yet, zero documented paying clients, no SOC 2 or ISO 27001 claimed</strong>. Entry today is through an approved agency/platform channel, or the narrow paid pilot below.</p>
<h2>Pilot: 20 domains, 90 days</h2>
<ul><li>Kickoff <strong>$2,500</strong>, credited 100% to the next contract.</li>
<li>Monitoring list <strong>$49/domain/month</strong>, weekly report, drift alerts.</li>
<li>Public domains only — no internal access, no sensitive data.</li>
<li>Signed Proof-of-Fix (Ed25519) for every verified repair; final signed report.</li>
<li>Success defined before start; full export and deletion on exit; no automatic renewal without signature.</li>
<li>Not promised: rankings, traffic, AI citations (not measured yet), revenue.</li></ul>
<p><a href="/enterprise#enterprise-contact">Request the pilot</a> · <a href="/samples">Dated samples</a> · Machine-readable: <a href="/.well-known/enterprise-readiness.json">enterprise-readiness.json</a></p>
<h2>Procurement pack status</h2>
<table><thead><tr><th>Item</th><th>Status</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Channels</h2>
<table><thead><tr><th>Tier</th><th>Channel</th><th>Status</th></tr></thead><tbody>${channels}</tbody></table>
<h2>Verified marketplace &amp; ecosystem status</h2>
<table><thead><tr><th>Ecosystem</th><th>Status</th><th>Honest detail</th></tr></thead><tbody>${marketplaces}</tbody></table>
<p>Protocol ${esc(r.protocol)} · Generated ${esc(r.generatedAt)}</p>
</main></body></html>`;
}
function llmsLines(domain){
  const d=String(domain||'https://zeusai.pro').replace(/\/+$/,'');
  return [`- Enterprise pilot + honest procurement readiness (ERP/1.0; independent operator, zero documented paying clients yet, no SOC 2 claimed; 20-domain 90-day pilot, $2,500 kickoff credited): ${d}/enterprise-pilot — JSON ${d}/.well-known/enterprise-readiness.json`];
}
module.exports={PROTOCOL,report,pageHtml,llmsLines};
