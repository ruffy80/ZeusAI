'use strict';

/**
 * Public sample deliverables — the honest reference for the refund policy.
 *
 * The refund policy promises fix-or-refund within 14 days when a paid
 * deliverable is materially not as described/sampled. That promise is only
 * meaningful if a buyer can read a sample BEFORE paying, so every offer at
 * $349+ (plus the $49 Website Audit hero) links to a static, dated,
 * clearly-labelled sample excerpt in the same structure as the paid
 * deliverable. Samples are excerpts, not the full paid file, and they make
 * no unmeasured result claims.
 *
 * Sample files live in UNICORN_FINAL/samples/<category>/sample.md and are
 * served at /samples/<category> (index at /samples).
 */

const fs = require('fs');
const path = require('path');

const SAMPLE_DATE = '2026-12-19';
const FIX_OR_REFUND_LINE = 'Fix-or-refund within 14 days if the paid deliverable is not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded. See /refund.';

const SAMPLES = Object.freeze([
  {
    id: 'website-audit',
    title: 'Instant Website SEO, AI-Search & Security Audit — sample report',
    priceLabel: '$49',
    source: 'Excerpt in the paid audit structure, generated from a public scan of zeusai.pro on the sample date. No customer data.',
    redacted: 'Nothing redacted; the audited domain is our own. Paid reports audit the buyer domain and include the full fix list.',
  },
  {
    id: 'rag-chatbot',
    title: 'RAG Knowledge Chatbot — sample deliverable',
    priceLabel: '$1,499',
    source: 'Excerpt built on a small fictional sample corpus (labelled as such in the file) so the structure, citations and guardrails can be inspected without customer documents.',
    redacted: 'No customer documents exist in this sample. Paid delivery ingests the buyer corpus; API keys and workspace credentials are never in samples.',
  },
  {
    id: 'unicorn-agent',
    title: 'Unicorn AI Agent (AI CFO example) — sample blueprint',
    priceLabel: '$149–$449 agents · $2,999 runtime',
    source: 'Blueprint excerpt with illustrative input figures, labelled as example inputs, not measured results.',
    redacted: 'Example figures only. Paid delivery wires the buyer inputs, workspace and API access; credentials are never in samples.',
  },
  {
    id: 'industry-os',
    title: 'Industry OS Architecture Kit (FinTech OS example) — sample excerpt',
    priceLabel: '$2,499–$5,999',
    source: 'Table of contents plus one module section from the FinTech OS kit structure.',
    redacted: 'Full schema, OpenAPI contract, KPI SQL and rollout plan are in the paid kit; this excerpt shows structure and depth of one section.',
  },
  {
    id: 'enterprise-sandbox',
    title: 'Enterprise Sovereign Sandbox + Engagement Kickoff — sample SOW',
    priceLabel: '$2,500 kickoff',
    source: 'Sample statement of work with milestone and per-milestone refund structure. Party names are placeholders.',
    redacted: 'Names, figures and dates are placeholders. A signed SOW replaces every placeholder before work starts.',
  },
  {
    id: 'professional-kit',
    title: 'Professional Kit (SaaS MVP example) — sample excerpt',
    priceLabel: '$1,799–$4,499',
    source: 'Excerpt of the professional-kit deliverable structure: contents, architecture, API contract sample, milestone plan.',
    redacted: 'Starter codebase, workspace and full contracts are in the paid kit; this excerpt shows structure and depth.',
  },
  {
    id: 'website-audit-monitor',
    title: 'Website Audit Monthly Monitor — sample weekly drift report',
    priceLabel: '$49/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid weekly drift-report structure with an example domain, labelled as such in the file. No customer data.',
    redacted: 'Example domain only. Paid reports use dated scans of the buyer domain; drift needs two dated scans and is never estimated.',
  },
  {
    id: 'agency-audit-monitor',
    title: 'Agency White-Label Audit + Monitor — sample bundle',
    priceLabel: '$149–$499/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid bundle structure with a fictional agency name and example client domains, labelled as such in the file. No customer data.',
    redacted: 'Agency and client names are examples. Paid bundles carry the buyer agency branding and real dated scans per client domain.',
  },
  {
    id: 'dfy-fix-implementation',
    title: 'Done-For-You Fix Implementation — sample pack',
    priceLabel: '$299–$999',
    date: '2026-12-20',
    source: 'Excerpt in the paid implementation-pack structure for an example domain, labelled as such in the file.',
    redacted: 'Example domain only. Paid packs are generated from the buyer domain audit gaps; no credentials are ever collected.',
  },
  {
    id: 'citation-competitor-monitor',
    title: 'AI Citation & Competitor Monitor — sample weekly report',
    priceLabel: '$99–$249/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid weekly-report structure with example queries and competitors, labelled as such in the file.',
    redacted: 'Example inputs only. Paid reports use dated scans; actual AI citations are labelled not measured.',
  },
  {
    id: 'hosted-agent-runtime',
    title: 'Hosted Agent Runtime — sample workspace pack',
    priceLabel: '$99–$999/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid workspace-pack structure with a fictional agent name, labelled as such in the file.',
    redacted: 'Example workspace only. Paid packs carry the buyer agent config, limits and run log.',
  },
  {
    id: 'rag-hosted',
    title: 'RAG Chatbot Hosted — sample corpus + eval report',
    priceLabel: '$149–$499/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid monthly-report structure with example corpus and questions, labelled as such in the file.',
    redacted: 'Example inputs only. Paid reports measure the buyer corpus; unanswered questions stay unanswered.',
  },
  {
    id: 'brand-impersonation-monitor',
    title: 'Brand Impersonation & Phishing Monitor — sample report',
    priceLabel: '$349–$1,299/mo',
    date: '2026-12-20',
    source: 'Excerpt in the paid monitor-report structure with example brand domains, labelled as such in the file.',
    redacted: 'Example domains only. Paid reports check the buyer brand variants with dated public signals.',
  },
  {
    id: 'mcp-api-credits',
    title: 'MCP API Paid Credits — sample account pack',
    priceLabel: '$49–$499',
    date: '2026-12-20',
    source: 'Excerpt in the paid credit-pack structure with an example account id, labelled as such in the file.',
    redacted: 'Example account only. Paid packs carry the buyer credit account record and ledger.',
  },
]);

const BY_ID = new Map(SAMPLES.map((s) => [s.id, s]));

function samplePath(id) {
  return path.join(__dirname, '..', '..', 'samples', String(id || ''), 'sample.md');
}

function getSample(id) {
  const meta = BY_ID.get(String(id || ''));
  if (!meta) return null;
  let text = '';
  try { text = fs.readFileSync(samplePath(meta.id), 'utf8'); } catch (_) { text = ''; }
  if (!text) return null;
  return Object.assign({}, meta, {
    date: meta.date || SAMPLE_DATE,
    url: '/samples/' + meta.id,
    file: 'samples/' + meta.id + '/sample.md',
    text,
  });
}

function listSamples() {
  return SAMPLES.map((s) => getSample(s.id)).filter(Boolean);
}

/**
 * Map a SKU to its sample category. Every shelf offer at $349+ must resolve;
 * the $49 Website Audit resolves too (hero product). Returns null only for
 * cheaper offers without a category sample.
 */
function sampleCategoryForSku(id, priceUsd) {
  const sku = String(id || '').toLowerCase();
  const price = Number(priceUsd) || 0;
  if (!sku) return null;
  if (sku === 'instant-website-audit') return 'website-audit';
  if (sku === 'instant-website-audit-monitor') return 'website-audit-monitor';
  if (sku.startsWith('instant-agency-audit-')) return 'agency-audit-monitor';
  if (sku.startsWith('instant-dfy-fix-')) return 'dfy-fix-implementation';
  if (sku.startsWith('instant-citation-monitor-')) return 'citation-competitor-monitor';
  if (sku.startsWith('instant-hosted-agent-')) return 'hosted-agent-runtime';
  if (sku.startsWith('instant-rag-hosted-')) return 'rag-hosted';
  if (sku.startsWith('instant-brand-monitor-')) return 'brand-impersonation-monitor';
  if (sku.startsWith('instant-mcp-credits-')) return 'mcp-api-credits';
  if (sku === 'professional-ai-chatbot' || /(^|[-:])rag([-:]|$)/.test(sku) || sku.includes('chatbot')) return 'rag-chatbot';
  if (sku.startsWith('ent-')) return 'enterprise-sandbox';
  if (/-os$/.test(sku) || sku.includes('industry')) return 'industry-os';
  if (sku.startsWith('unicorn:') || sku === 'professional-ai-agent' || sku.includes('mcp')) return 'unicorn-agent';
  if (sku.startsWith('professional-')) return 'professional-kit';
  if (price >= 349) return 'professional-kit';
  return null;
}

function sampleForSku(id, priceUsd) {
  const category = sampleCategoryForSku(id, priceUsd);
  return category ? getSample(category) : null;
}

function sampleUrlForSku(id, priceUsd) {
  const category = sampleCategoryForSku(id, priceUsd);
  return category ? '/samples/' + category : null;
}

module.exports = {
  SAMPLE_DATE,
  FIX_OR_REFUND_LINE,
  SAMPLES,
  getSample,
  listSamples,
  sampleCategoryForSku,
  sampleForSku,
  sampleUrlForSku,
};
