'use strict';

/**
 * ATLAS-CORE/1.0 — Machine-readable SERVICE-CLIENT ATLAS for ALL 87 buyable SKUs.
 *
 * Mirrors docs/agents/SERVICE_CLIENT_ATLAS_2027-01-01.md (Lane R, WP-160) so
 * AI agents, directories, MLL/1.0 weekly reallocation (WP-162), DA-QUEUE/1.0
 * per-service dispatch (WP-163), the WP-164 coverage guard, and the storefront
 * matcher all consume ONE structured source of truth — zero parallel tables.
 *
 * Binding rules:
 *   1. Evidence-only: no outreach/offer without a measured trigger or stated signal.
 *   2. Legitimacy carve-out: never targets paid mentions, fake proof, or manual certs.
 *   3. Compliance: CN (PIPL) is directory/agent-surface only — never cold outreach;
 *      B2C resume makeover, Family K HUM builds ($1,499+), and first-party-only MCP
 *      credits disallow cold outreach.
 *   4. Honest readiness: SUP / FA / HUM / KIT labels match actual delivery reality.
 *   5. Zero timers, zero network calls, zero side effects on require().
 */

const ATLAS_PROTOCOL = 'ATLAS-CORE/1.0';
const ATLAS_VERSION = '2027-01-01.1';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const CHANNEL_CODES = Object.freeze({
  UW: Object.freeze({ code: 'UW', mllChannel: 'marketplace_fiverr_upwork', label: 'Upwork active-demand job classes', outbound: false }),
  FV: Object.freeze({ code: 'FV', mllChannel: 'marketplace_fiverr_upwork', label: 'Fiverr inbound search gigs', outbound: false }),
  SO: Object.freeze({ code: 'SO', mllChannel: 'outreach_email', label: 'Scan-led evidence-only outreach', outbound: true }),
  DIR: Object.freeze({ code: 'DIR', mllChannel: 'directory', label: 'MCP & AI agent directories', outbound: false }),
  PT: Object.freeze({ code: 'PT', mllChannel: 'directory', label: 'Partner, agency & community surfaces', outbound: false }),
  RF: Object.freeze({ code: 'RF', mllChannel: 'arp', label: 'Referral loop (ARP/1.0)', outbound: false }),
  CT: Object.freeze({ code: 'CT', mllChannel: 'organic_scan', label: 'Open scan-data content flywheel', outbound: false }),
  LC: Object.freeze({ code: 'LC', mllChannel: 'direct', label: 'Existing-client lifecycle (CLIENT-SIGNAL / SUBFIT)', outbound: false }),
});

const READINESS_CODES = Object.freeze(['AUTO', 'AUTO-R', 'KIT', 'SUP', 'FA', 'HUM']);

const NO_COLD_OUTREACH_COUNTRIES = Object.freeze(['CN']);

const GEO_PRIORITIES = Object.freeze({
  global_smb: Object.freeze({ label: 'Worldwide SMB (US/UK/AU/EU/IN)', markets: ['US', 'GB', 'AU', 'EU', 'IN'] }),
  eu_compliance: Object.freeze({ label: 'EU / EEA deadline markets (DE/AT/FR/ES/RO/BE/IT/NL)', markets: ['DE', 'AT', 'FR', 'ES', 'RO', 'BE', 'IT', 'NL', 'EU'] }),
  high_ticket: Object.freeze({ label: 'High-ticket hubs (UAE/MC/SG/CH/US)', markets: ['AE', 'MC', 'SG', 'CH', 'US'] }),
  volume_and_global: Object.freeze({ label: 'Volume-first India + worldwide', markets: ['IN', 'US', 'GB', 'AU', 'EU'] }),
  agent_ecosystem: Object.freeze({ label: 'Global AI/MCP builder ecosystem', markets: ['US', 'EU', 'GB', 'SG', 'JP', 'IN'] }),
  ecommerce_global: Object.freeze({ label: 'Worldwide e-commerce storefronts', markets: ['US', 'GB', 'AU', 'CA', 'EU', 'IN'] }),
});

const BANNED_CLAIM_PATTERNS = Object.freeze([
  /\bworld[- ]?first\b/i,
  /\bsuperintelligence\b/i,
  /\bag[iI]\b/,
  /\bguaranteed\s+(rankings?|sales?|revenue|compliance)\b/i,
  /\b100%\s+compliant\b/i,
  /\bmanual\s+pentest\s+included\b/i,
  /\bmillions?\s+of\s+users\b/i,
  /\bfake\s+(reviews?|proof|citations?)\b/i,
]);

const DEFAULT_LANGS = Object.freeze(['en', 'ro', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ar']);
const EU_LANGS = Object.freeze(['en', 'de', 'fr', 'es', 'ro', 'it', 'pt']);

function row(spec) {
  return Object.freeze({
    serviceId: spec.serviceId,
    family: spec.family,
    atlasPriceUsd: spec.atlasPriceUsd,
    readiness: spec.readiness,
    idealClient: spec.idealClient,
    buyerRoles: Object.freeze(spec.buyerRoles || []),
    industries: Object.freeze(spec.industries || ['general']),
    need: spec.need,
    triggerType: spec.triggerType,
    triggers: Object.freeze(spec.triggers || []),
    keywords: Object.freeze(spec.keywords || []),
    entryOfferId: spec.entryOfferId || null,
    channels: Object.freeze(spec.channels || []),
    primaryMllChannel: CHANNEL_CODES[spec.channels[0]].mllChannel,
    geoPriority: spec.geoPriority || 'global_smb',
    supportedLangs: Object.freeze(spec.supportedLangs || DEFAULT_LANGS),
    coldOutreachAllowed: spec.coldOutreachAllowed !== false,
    honestyNote: spec.honestyNote || null,
  });
}

/**
 * Canonical 87-SKU atlas rows (Families A–N).
 * Every atlasPriceUsd is cross-checked against public-shelf.js by validateAtlasCoverage().
 */
const ATLAS_ROWS = Object.freeze([
  // ── Family A — Entry & audit core (AUTO) ─────────────────────────────
  row({
    serviceId: 'instant-llms-express', family: 'A', atlasPriceUsd: 9, readiness: 'AUTO',
    idealClient: 'SMB or online store owner whose pages are invisible to AI crawlers',
    buyerRoles: ['owner', 'marketer', 'seo', 'founder'],
    industries: ['ecommerce', 'smb', 'saas', 'content', 'general'],
    need: 'Publish a valid llms.txt indexing real store pages so AI engines can discover them.',
    triggerType: 'scan_finding',
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers', 'llms_stub_no_product_links'],
    keywords: ['llms.txt', 'llms', 'chatgpt', 'ai search', 'ai visibility', 'aeo', 'geo', 'vizibilitate ai', 'crawlers', 'ki suche', 'recherche ia'],
    channels: ['UW', 'DIR', 'SO'], geoPriority: 'volume_and_global',
  }),
  row({
    serviceId: 'instant-ai-fix-pack', family: 'A', atlasPriceUsd: 19, readiness: 'AUTO',
    idealClient: 'Site owner with several measured SEO/AI-readiness gaps wanting a low-cost proven fix',
    buyerRoles: ['owner', 'marketer', 'developer', 'seo'],
    industries: ['ecommerce', 'smb', 'saas', 'content', 'general'],
    need: 'Fix up to 5 measured technical SEO and AI-readiness gaps without a retainer.',
    triggerType: 'scan_finding',
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers', 'sitemap_present', 'structured_jsonld', 'canonical_present', 'meta_description', 'title_present', 'single_h1', 'og_social_cards', 'security_hsts', 'security_csp', 'schema_product_split', 'schema_breadcrumb_missing', 'schema_product_incomplete', 'h1_no_text_bearing', 'llms_stub_no_product_links'],
    keywords: ['fix pack', 'quick fix', 'schema', 'json-ld', 'seo fix', 'meta', 'canonical', 'robots.txt', 'repara site', 'bugs seo'],
    channels: ['UW', 'SO', 'RF'], geoPriority: 'volume_and_global',
    honestyNote: 'Credited in full toward the $49 Audit or DFY fix tiers.',
  }),
  row({
    serviceId: 'instant-website-audit', family: 'A', atlasPriceUsd: 49, readiness: 'AUTO',
    idealClient: 'Owner or marketer wanting a full prioritized SEO, AI-search, and security report',
    buyerRoles: ['owner', 'marketer', 'founder', 'seo'],
    industries: ['ecommerce', 'smb', 'saas', 'agency', 'general'],
    need: 'Get a prioritized audit with proof, fix files, and a 30-day weekly regression window.',
    triggerType: 'scan_finding',
    triggers: ['multi_gap_audit', 'llms_txt_present', 'structured_jsonld', 'sitemap_present'],
    keywords: ['audit', 'website audit', 'seo audit', 'audit site', 'site check', 'roadmap', 'website prüfung', 'audit web', 'auditoria web', 'diagnostico'],
    channels: ['UW', 'FV', 'CT', 'SO'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-website-audit-monitor', family: 'A', atlasPriceUsd: 49, readiness: 'AUTO-R',
    idealClient: 'Operator of a live changing site or store who already fixed gaps once',
    buyerRoles: ['owner', 'marketer', 'seo'],
    industries: ['ecommerce', 'content', 'saas', 'smb'],
    need: 'Continuous prepaid monthly monitoring that flags reappearing SEO/AI-readiness regressions.',
    triggerType: 'lifecycle',
    triggers: ['clean_scan', 'verified_fix', 'reappeared_gap'],
    keywords: ['monitor', 'monitoring', 'regression', 'weekly check', 'keep fixed', 'monitorizare', 'alerts'],
    entryOfferId: 'instant-website-audit',
    channels: ['LC', 'SO', 'UW'], geoPriority: 'global_smb',
    honestyNote: 'Prepaid 30-day term; warns on measured regressions.',
  }),

  // ── Family B — Done-For-You fix implementation (AUTO) ────────────────
  row({
    serviceId: 'instant-dfy-fix-starter', family: 'B', atlasPriceUsd: 299, readiness: 'AUTO',
    idealClient: 'Single-site SMB with 1–5 fixable gaps who wants ready-to-deploy verified files',
    buyerRoles: ['owner', 'founder', 'marketer'],
    industries: ['ecommerce', 'smb', 'saas'],
    need: 'Fix 1–5 measured site gaps done-for-you with Proof-of-Fix verification.',
    triggerType: 'scan_finding',
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers', 'sitemap_present', 'structured_jsonld', 'canonical_present', 'meta_description', 'title_present', 'single_h1', 'og_social_cards', 'security_hsts', 'security_csp'],
    keywords: ['dfy', 'done for you', 'implement fixes', 'fix website', 'shopify fix', 'wordpress fix', 'implementare automata'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'FV', 'LC'], geoPriority: 'global_smb',
    honestyNote: 'Buyer publishes delivered verified fix files; FULFIL/1.0 gate checked.',
  }),
  row({
    serviceId: 'instant-dfy-fix-growth', family: 'B', atlasPriceUsd: 599, readiness: 'AUTO',
    idealClient: 'Growing site with 6–12 repeating template-level H1/schema gaps',
    buyerRoles: ['owner', 'head_of_growth', 'developer', 'seo'],
    industries: ['ecommerce', 'content', 'saas', 'smb'],
    need: 'Fix up to 12 gaps including repeating theme/template patterns.',
    triggerType: 'scan_finding',
    triggers: ['schema_product_split', 'h1_no_text_bearing', 'schema_product_incomplete', 'schema_breadcrumb_missing'],
    keywords: ['template fix', 'theme schema', 'dfy growth', 'ecommerce schema', 'multi-gap', 'shopify', 'woocommerce', 'webflow'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'SO', 'LC'], geoPriority: 'ecommerce_global',
    honestyNote: 'Buyer publishes delivered verified fix files; up to 12 gaps incl. templates.',
  }),
  row({
    serviceId: 'instant-dfy-fix-scale', family: 'B', atlasPriceUsd: 999, readiness: 'AUTO',
    idealClient: 'Large storefront (1,000+ URLs) with multi-template gaps across categories',
    buyerRoles: ['vp_marketing', 'cto', 'owner', 'agency_lead'],
    industries: ['ecommerce', 'retail', 'content', 'agency'],
    need: 'Fix 13–20 gaps across up to 3 page templates with signed verification.',
    triggerType: 'scan_finding',
    triggers: ['schema_product_split', 'llms_stub_no_product_links', 'h1_no_text_bearing', 'large_sitemap'],
    keywords: ['large store', 'enterprise seo', 'dfy scale', 'multi-template', '1000 urls', 'catalog fix'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'PT', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Buyer publishes delivered verified fix files; up to 20 gaps + 3 templates.',
  }),

  // ── Family C — Content & brand creative (KIT / AUTO / AUTO-R) ────────
  row({
    serviceId: 'instant-seo-content-pack', family: 'C', atlasPriceUsd: 79, readiness: 'KIT',
    idealClient: 'Store or site owner with thin or FAQ-less product/collection pages',
    buyerRoles: ['marketer', 'owner', 'seo', 'content_lead'],
    industries: ['ecommerce', 'content', 'smb', 'saas'],
    need: 'Publish answer-ready FAQ and collection copy targeting measured thin-content pages.',
    triggerType: 'scan_finding',
    triggers: ['thin_content_no_faq', 'faq_absent', 'collection_description_empty'],
    keywords: ['seo content', 'faq', 'thin content', 'collection description', 'answer ready', 'copywriting', 'continut seo'],
    channels: ['UW', 'SO', 'FV'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-content-autopilot', family: 'C', atlasPriceUsd: 149, readiness: 'AUTO-R',
    idealClient: 'Publisher or store with sitemap >=100 and recurring thin-content gaps',
    buyerRoles: ['marketer', 'head_of_content', 'owner'],
    industries: ['ecommerce', 'content', 'media', 'saas'],
    need: 'Monthly prepaid refresh producing answer-ready pages for thin sections.',
    triggerType: 'lifecycle',
    triggers: ['thin_content_no_faq', 'large_sitemap'],
    keywords: ['content autopilot', 'monthly content', 'blog automation', 'faq refresh', 'answer pages'],
    entryOfferId: 'instant-seo-content-pack',
    channels: ['UW', 'LC', 'SO'], geoPriority: 'global_smb',
    honestyNote: 'Prepaid 30-day term; COST-CAP enforced in-runtime by CAPWATCH.',
  }),
  row({
    serviceId: 'instant-logo-kit', family: 'C', atlasPriceUsd: 99, readiness: 'KIT',
    idealClient: 'New business or rebranding SMB launching without visual identity',
    buyerRoles: ['founder', 'owner'],
    industries: ['smb', 'ecommerce', 'startup', 'general'],
    need: 'Fast, cohesive logo and starter identity kit without agency retainers.',
    triggerType: 'public_signal',
    triggers: ['new_business_launch', 'placeholder_branding'],
    keywords: ['logo', 'brand identity', 'rebrand', 'branding', 'sigla', 'startup launch'],
    channels: ['FV', 'CT', 'RF'], geoPriority: 'volume_and_global',
  }),
  row({
    serviceId: 'instant-pitch-deck', family: 'C', atlasPriceUsd: 499, readiness: 'KIT',
    idealClient: 'Startup founder preparing a fundraising round or accelerator demo day',
    buyerRoles: ['founder', 'ceo'],
    industries: ['startup', 'saas', 'fintech', 'ai', 'general'],
    need: 'Structured investor pitch deck ready quickly before partner meetings.',
    triggerType: 'public_signal',
    triggers: ['fundraising_signal', 'accelerator_cohort'],
    keywords: ['pitch deck', 'investor deck', 'fundraising', 'seed round', 'series a', 'prezentare investitori'],
    channels: ['PT', 'SO', 'UW'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-landing-page', family: 'C', atlasPriceUsd: 499, readiness: 'KIT',
    idealClient: 'Business launching a campaign or product needing one converting page',
    buyerRoles: ['founder', 'marketer', 'owner'],
    industries: ['saas', 'ecommerce', 'smb', 'startup'],
    need: 'A focused conversion landing page ready to publish for a live offer.',
    triggerType: 'public_signal',
    triggers: ['new_offer_launch', 'conversion_gap'],
    keywords: ['landing page', 'sales page', 'conversion page', 'funnel page', 'pagina vanzare'],
    entryOfferId: 'instant-website-audit',
    channels: ['FV', 'UW', 'LC'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-brand-voice', family: 'C', atlasPriceUsd: 129, readiness: 'KIT',
    idealClient: 'Growing business whose messaging sounds inconsistent across site and socials',
    buyerRoles: ['marketer', 'founder', 'brand_lead'],
    industries: ['saas', 'ecommerce', 'agency', 'smb'],
    need: 'One clear brand voice guide and messaging framework across channels.',
    triggerType: 'public_signal',
    triggers: ['inconsistent_messaging'],
    keywords: ['brand voice', 'tone of voice', 'messaging guide', 'copy guide', 'voce brand'],
    channels: ['FV', 'PT', 'RF'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-social-media-kit', family: 'C', atlasPriceUsd: 89, readiness: 'KIT',
    idealClient: 'SMB with a live website and dormant or missing linked social channels',
    buyerRoles: ['owner', 'marketer'],
    industries: ['smb', 'ecommerce', 'hospitality', 'general'],
    need: 'Ready-to-post social templates and campaign calendar to revive dormant channels.',
    triggerType: 'public_signal',
    triggers: ['dormant_social_profiles'],
    keywords: ['social media', 'posts', 'instagram', 'linkedin kit', 'social calendar', 'postari'],
    channels: ['FV', 'RF', 'CT'], geoPriority: 'volume_and_global',
  }),
  row({
    serviceId: 'instant-email-sequence', family: 'C', atlasPriceUsd: 119, readiness: 'KIT',
    idealClient: 'Store or SaaS with signup/checkout but no onboarding or lifecycle emails',
    buyerRoles: ['marketer', 'founder', 'owner'],
    industries: ['ecommerce', 'saas', 'smb'],
    need: 'Lifecycle email sequence covering welcome, activation, and follow-up.',
    triggerType: 'public_signal',
    triggers: ['signup_no_lifecycle_emails'],
    keywords: ['email sequence', 'onboarding emails', 'drip campaign', 'lifecycle email', 'newsletter', 'klaviyo'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'FV', 'LC'], geoPriority: 'ecommerce_global',
  }),
  row({
    serviceId: 'instant-product-naming', family: 'C', atlasPriceUsd: 59, readiness: 'KIT',
    idealClient: 'Founder pre-launch picking a product or brand name',
    buyerRoles: ['founder', 'product_lead'],
    industries: ['startup', 'saas', 'ecommerce'],
    need: 'Shortlist of distinctive product names with positioning rationale.',
    triggerType: 'public_signal',
    triggers: ['prelaunch_waitlist'],
    keywords: ['product name', 'naming', 'brand name', 'startup name', 'nume produs'],
    channels: ['CT', 'PT', 'RF'], geoPriority: 'volume_and_global',
  }),
  row({
    serviceId: 'instant-resume-makeover', family: 'C', atlasPriceUsd: 39, readiness: 'KIT',
    idealClient: 'Individual job seeker needing an ATS-readable resume (inbound B2C only)',
    buyerRoles: ['individual'],
    industries: ['b2c_career'],
    need: 'Clear, ATS-friendly resume structure and rewrite.',
    triggerType: 'inbound_only',
    triggers: ['inbound_request'],
    keywords: ['resume', 'cv', 'ats', 'job application', 'career', 'curriculum vitae'],
    channels: ['FV', 'RF'], geoPriority: 'volume_and_global',
    coldOutreachAllowed: false,
    honestyNote: 'Inbound B2C only; no cold outbound targeting of individuals.',
  }),

  // ── Family D — Security engineering kits (KIT) ───────────────────────
  row({
    serviceId: 'instant-security-headers-pqc-kit', family: 'D', atlasPriceUsd: 99, readiness: 'KIT',
    idealClient: 'Any website operator failing HSTS/CSP security header checks',
    buyerRoles: ['developer', 'security', 'cto', 'owner'],
    industries: ['saas', 'ecommerce', 'fintech', 'smb', 'general'],
    need: 'Drop-in HSTS/CSP header hardening configs and post-quantum readiness checklist.',
    triggerType: 'scan_finding',
    triggers: ['security_hsts', 'security_csp'],
    keywords: ['security headers', 'hsts', 'csp', 'pqc', 'post quantum', 'ssl', 'hardening', 'securitate site'],
    entryOfferId: 'instant-ai-fix-pack',
    channels: ['SO', 'FV', 'UW'], geoPriority: 'global_smb',
    honestyNote: 'Self-serve deterministic hardening kit; not a manual pentest.',
  }),
  row({
    serviceId: 'instant-eaa-wcag-fix-kit', family: 'D', atlasPriceUsd: 79, readiness: 'KIT',
    idealClient: 'EU/EEA-facing business needing basic automated HTML accessibility fixes (EAA/BFSG)',
    buyerRoles: ['owner', 'marketer', 'compliance', 'developer'],
    industries: ['ecommerce', 'retail', 'hospitality', 'finance', 'eu_smb'],
    need: 'Automated HTML pre-check and zero-dependency CLI fix kit for lang, alt, and form labels.',
    triggerType: 'scan_finding',
    triggers: ['wcag_missing_lang', 'wcag_missing_img_alt', 'wcag_unlabeled_inputs', 'wcag_empty_alt_content_image'],
    keywords: ['eaa', 'wcag', 'bfsg', 'accessibility', 'barrierefreiheit', 'accesibilitate', 'accessibilite', 'accesibilidad', 'alt text', 'eu law'],
    channels: ['SO', 'UW', 'CT'], geoPriority: 'eu_compliance', supportedLangs: EU_LANGS,
    honestyNote: 'Basic automated HTML signals only; self-serve CLI kit, not manual legal/EAA/VPAT certification.',
  }),
  row({
    serviceId: 'instant-ai-skill-safety-kit', family: 'D', atlasPriceUsd: 99, readiness: 'KIT',
    idealClient: 'Engineering team shipping AI agents or MCP skills to external users',
    buyerRoles: ['developer', 'cto', 'security', 'ai_engineer'],
    industries: ['ai', 'saas', 'devtools'],
    need: 'Self-serve CLI safety check and guardrails kit for exposed agent manifests and skills.',
    triggerType: 'scan_finding',
    triggers: ['agentic_manifest_present'],
    keywords: ['mcp safety', 'ai skill', 'agent security', 'prompt injection', 'agentic manifest', 'mcp'],
    channels: ['DIR', 'UW', 'CT'], geoPriority: 'agent_ecosystem',
  }),
  row({
    serviceId: 'instant-dgg-proof-governance-kit', family: 'D', atlasPriceUsd: 299, readiness: 'KIT',
    idealClient: 'AI-agent builder needing signed governance receipts and audit trails',
    buyerRoles: ['cto', 'security', 'compliance', 'ai_engineer'],
    industries: ['ai', 'saas', 'fintech', 'enterprise'],
    need: 'Deterministic signed governance receipt architecture for agent actions.',
    triggerType: 'scan_finding',
    triggers: ['agentic_manifest_present'],
    keywords: ['governance', 'ai governance', 'signed receipts', 'agent audit', 'dgg', 'proof receipt'],
    entryOfferId: 'instant-ai-skill-safety-kit',
    channels: ['DIR', 'FV', 'PT'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-scam-clone-shield-kit', family: 'D', atlasPriceUsd: 79, readiness: 'KIT',
    idealClient: 'Brand or online store targeted by clone domains or impersonation ads',
    buyerRoles: ['owner', 'brand_lead', 'security'],
    industries: ['ecommerce', 'fintech', 'retail', 'saas'],
    need: 'Actionable playbook and detection kit when a lookalike domain impersonates a brand.',
    triggerType: 'public_signal',
    triggers: ['lookalike_domain_detected'],
    keywords: ['clone site', 'scam', 'impersonation', 'phishing', 'lookalike', 'typosquat', 'clona site'],
    channels: ['SO', 'FV', 'UW'], geoPriority: 'ecommerce_global',
    honestyNote: 'Detection and playbook kit only; no automated takedowns.',
  }),
  row({
    serviceId: 'instant-hybrid-pq-attest-kit', family: 'D', atlasPriceUsd: 249, readiness: 'KIT',
    idealClient: 'Security-conscious org planning hybrid post-quantum cryptographic attestation',
    buyerRoles: ['security', 'cto', 'architect'],
    industries: ['fintech', 'govtech', 'saas', 'security'],
    need: 'Hybrid PQ signing and attestation blueprint plus verification tooling.',
    triggerType: 'public_signal',
    triggers: ['pqc_roadmap_signal'],
    keywords: ['post quantum', 'pq attestation', 'ml-dsa', 'dilithium', 'kyber', 'crypto migration', 'pqc'],
    entryOfferId: 'instant-security-headers-pqc-kit',
    channels: ['DIR', 'PT', 'UW'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-security-pqc-governance-bundle', family: 'D', atlasPriceUsd: 499, readiness: 'KIT',
    idealClient: 'Organization wanting security headers, PQC attestation, and AI governance together',
    buyerRoles: ['cto', 'security', 'compliance'],
    industries: ['fintech', 'saas', 'enterprise', 'ai'],
    need: 'Combined security hardening, PQC attestation, and governance receipt kits.',
    triggerType: 'lifecycle',
    triggers: ['security_kit_customer', 'agentic_manifest_present'],
    keywords: ['security bundle', 'pqc bundle', 'governance bundle', 'full security kit'],
    entryOfferId: 'instant-security-headers-pqc-kit',
    channels: ['LC', 'SO', 'UW'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-endpoint-ledger', family: 'D', atlasPriceUsd: 79, readiness: 'KIT',
    idealClient: 'IT owner or MSP managing untracked laptops, servers, and patch states',
    buyerRoles: ['it_manager', 'security', 'msp'],
    industries: ['it', 'msp', 'smb', 'enterprise'],
    need: 'Single inventory and patch-tracking ledger template for endpoints.',
    triggerType: 'public_signal',
    triggers: ['it_security_hiring', 'compliance_prep'],
    keywords: ['endpoint inventory', 'asset ledger', 'patch tracking', 'msp', 'it inventory'],
    channels: ['UW', 'PT'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-control-evidence', family: 'D', atlasPriceUsd: 149, readiness: 'KIT',
    idealClient: 'Regulated SMB (finance, health, EU NIS2 scope) preparing audit evidence',
    buyerRoles: ['compliance', 'security', 'cto'],
    industries: ['fintech', 'health', 'energy', 'eu_smb', 'enterprise'],
    need: 'Structured control-to-evidence binder kit for upcoming security audits.',
    triggerType: 'public_signal',
    triggers: ['compliance_deadline', 'audit_prep'],
    keywords: ['nis2', 'dora', 'soc2', 'iso 27001', 'audit evidence', 'compliance', 'conformitate'],
    channels: ['PT', 'UW', 'SO'], geoPriority: 'eu_compliance', supportedLangs: EU_LANGS,
  }),
  row({
    serviceId: 'instant-network-partition', family: 'D', atlasPriceUsd: 129, readiness: 'KIT',
    idealClient: 'Org redesigning cloud or network trust boundaries to stop lateral movement',
    buyerRoles: ['architect', 'devops', 'security'],
    industries: ['saas', 'fintech', 'enterprise', 'it'],
    need: 'Network segmentation blueprint, policy templates, and verification checklist.',
    triggerType: 'public_signal',
    triggers: ['cloud_migration'],
    keywords: ['network segmentation', 'zero trust', 'vpc partition', 'lateral movement', 'firewall architecture'],
    channels: ['PT', 'UW'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-security-test-brief', family: 'D', atlasPriceUsd: 199, readiness: 'KIT',
    idealClient: 'Org scoping a third-party penetration test before spending on engagement hours',
    buyerRoles: ['security', 'cto', 'compliance'],
    industries: ['fintech', 'saas', 'health', 'enterprise'],
    need: 'Clear rules-of-engagement, asset scope, and test brief ready for pentesters.',
    triggerType: 'public_signal',
    triggers: ['security_program_build'],
    keywords: ['pentest scope', 'penetration test brief', 'rules of engagement', 'security brief'],
    channels: ['PT', 'UW'], geoPriority: 'high_ticket',
    honestyNote: 'Scoping brief kit only; does not perform a manual pentest.',
  }),
  row({
    serviceId: 'instant-operations-watch', family: 'D', atlasPriceUsd: 99, readiness: 'KIT',
    idealClient: 'Engineering team running production services without disciplined alerting',
    buyerRoles: ['devops', 'sre', 'cto'],
    industries: ['saas', 'ecommerce', 'devtools'],
    need: 'Buyer-deployed uptime monitoring and alerting starter pack.',
    triggerType: 'public_signal',
    triggers: ['public_status_page', 'incident_history'],
    keywords: ['uptime', 'monitoring', 'alerting', 'on-call', 'sre', 'devops', 'outage alerts'],
    channels: ['UW', 'DIR'], geoPriority: 'global_smb',
    honestyNote: 'Deliverable is buyer-deployed tooling.',
  }),
  row({
    serviceId: 'instant-incident-clock', family: 'D', atlasPriceUsd: 69, readiness: 'KIT',
    idealClient: 'EU NIS2-scope or regulated team needing 24h/72h incident reporting timelines',
    buyerRoles: ['compliance', 'security', 'operations'],
    industries: ['energy', 'logistics', 'health', 'fintech', 'eu_smb'],
    need: 'Incident clock, severity triage, and 24h/72h notification timeline kit.',
    triggerType: 'public_signal',
    triggers: ['nis2_sector_presence'],
    keywords: ['nis2', 'incident response', '24h reporting', '72h notification', 'gdpr breach', 'incident timeline'],
    channels: ['PT', 'SO', 'UW'], geoPriority: 'eu_compliance', supportedLangs: EU_LANGS,
  }),
  row({
    serviceId: 'instant-security-program', family: 'D', atlasPriceUsd: 349, readiness: 'KIT',
    idealClient: 'SMB assembling its first complete baseline security program',
    buyerRoles: ['cto', 'owner', 'security', 'compliance'],
    industries: ['saas', 'fintech', 'smb', 'eu_smb'],
    need: 'Unified bundle combining endpoint, evidence, partition, test brief, ops watch, and incident clock kits.',
    triggerType: 'lifecycle',
    triggers: ['security_kit_customer'],
    keywords: ['security program', 'baseline security', 'full security bundle', 'program securitate'],
    entryOfferId: 'instant-endpoint-ledger',
    channels: ['PT', 'UW', 'LC'], geoPriority: 'high_ticket',
  }),

  // ── Family E — Agency white-label audit + monitor (AUTO-R) ───────────
  row({
    serviceId: 'instant-agency-audit-5', family: 'E', atlasPriceUsd: 149, readiness: 'AUTO-R',
    idealClient: 'Solo SEO consultant or small web agency managing up to 5 client domains',
    buyerRoles: ['agency_owner', 'freelancer', 'seo'],
    industries: ['agency', 'marketing'],
    need: 'White-label recurring client audits for up to 5 sites without hiring an analyst.',
    triggerType: 'portfolio',
    triggers: ['multi_domain_portfolio'],
    keywords: ['agency audit', 'white label', '5 sites', 'seo agency', 'agentie seo', 'client audits'],
    entryOfferId: 'instant-website-audit',
    channels: ['PT', 'UW', 'LC'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'instant-agency-audit-20', family: 'E', atlasPriceUsd: 299, readiness: 'AUTO-R',
    idealClient: 'Web or SEO agency managing 6–20 client domains',
    buyerRoles: ['agency_owner', 'head_of_seo'],
    industries: ['agency', 'marketing'],
    need: 'Automated recurring white-label audits across a 20-site agency roster.',
    triggerType: 'portfolio',
    triggers: ['multi_domain_portfolio'],
    keywords: ['agency', 'white label audit', '20 sites', 'roster', 'multiple domains', 'bulk audit'],
    entryOfferId: 'instant-website-audit',
    channels: ['PT', 'UW', 'LC'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'instant-agency-audit-50', family: 'E', atlasPriceUsd: 745, readiness: 'AUTO-R',
    idealClient: 'Multi-brand operator or large agency network managing 21–50 domains',
    buyerRoles: ['agency_owner', 'vp_marketing', 'cto'],
    industries: ['agency', 'marketing', 'enterprise'],
    need: 'High-volume white-label audit coverage for up to 50 sites ($14.90/site).',
    triggerType: 'portfolio',
    triggers: ['multi_domain_portfolio'],
    keywords: ['50 sites', 'agency network', 'white label scale', 'multi-brand audit', 'portfolio audit'],
    entryOfferId: 'instant-agency-audit-20',
    channels: ['PT', 'LC'], geoPriority: 'high_ticket',
  }),

  // ── Family F — AI citation & competitor monitor (AUTO-R) ─────────────
  row({
    serviceId: 'instant-citation-monitor-starter', family: 'F', atlasPriceUsd: 59, readiness: 'AUTO-R',
    idealClient: 'SMB whose AI-citation readiness surface is open (10 queries, 3 competitors)',
    buyerRoles: ['marketer', 'owner', 'seo'],
    industries: ['ecommerce', 'saas', 'smb', 'content'],
    need: 'Weekly prepaid tracking of AI-citation readiness and presence vs 3 competitors.',
    triggerType: 'scan_finding',
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers'],
    keywords: ['citation monitor', 'ai visibility monitor', 'aeo monitor', 'geo tracking', 'competitor ai'],
    entryOfferId: 'instant-llms-express',
    channels: ['UW', 'LC', 'SO'], geoPriority: 'global_smb',
    honestyNote: 'Tracks weekly citation readiness and presence, not daily live-LLM answers; COST-CAP enforced.',
  }),
  row({
    serviceId: 'instant-citation-monitor-growth', family: 'F', atlasPriceUsd: 99, readiness: 'AUTO-R',
    idealClient: 'Mid-size site in a competitive niche (30 queries, 5 competitors)',
    buyerRoles: ['marketer', 'head_of_seo', 'growth_lead'],
    industries: ['ecommerce', 'saas', 'content', 'agency'],
    need: 'Wider weekly AI-citation readiness watch across 30 queries and 5 rivals.',
    triggerType: 'lifecycle',
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers', 'large_sitemap'],
    keywords: ['citation growth', '30 queries', 'geo monitor', 'ai search tracking'],
    entryOfferId: 'instant-citation-monitor-starter',
    channels: ['UW', 'LC'], geoPriority: 'global_smb',
    honestyNote: 'Tracks weekly citation readiness and presence, not daily live-LLM answers.',
  }),
  row({
    serviceId: 'instant-citation-monitor-scale', family: 'F', atlasPriceUsd: 179, readiness: 'AUTO-R',
    idealClient: 'Large catalog or brand in a contested niche (75 queries, 10 competitors)',
    buyerRoles: ['vp_marketing', 'head_of_seo'],
    industries: ['ecommerce', 'retail', 'media', 'saas'],
    need: 'Category-scale weekly AI-citation readiness tracking across 75 queries and 10 rivals.',
    triggerType: 'lifecycle',
    triggers: ['llms_txt_present', 'large_sitemap'],
    keywords: ['citation scale', '75 queries', 'enterprise geo', 'brand ai watch'],
    entryOfferId: 'instant-citation-monitor-growth',
    channels: ['UW', 'PT', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Tracks weekly citation readiness and presence, not daily live-LLM answers.',
  }),

  // ── Family G — Hosted agent runtime (SUP) ────────────────────────────
  row({
    serviceId: 'instant-hosted-agent-starter', family: 'G', atlasPriceUsd: 99, readiness: 'SUP',
    idealClient: 'Builder with a live agent manifest wanting 1 hosted agent (70 runs/mo)',
    buyerRoles: ['developer', 'ai_engineer', 'founder'],
    industries: ['ai', 'saas', 'devtools'],
    need: 'Supervised hosted runtime for 1 agent without maintaining servers.',
    triggerType: 'scan_finding',
    triggers: ['agentic_manifest_present'],
    keywords: ['hosted agent', 'agent runtime', 'run agent', 'mcp host', 'agent hosting'],
    entryOfferId: 'instant-ai-skill-safety-kit',
    channels: ['DIR', 'LC'], geoPriority: 'agent_ecosystem',
    honestyNote: 'SUP: metering and billing automated; external execution supervised (ASPE admission tracked in #1477).',
  }),
  row({
    serviceId: 'instant-hosted-agent-growth', family: 'G', atlasPriceUsd: 399, readiness: 'SUP',
    idealClient: 'Product team operating up to 5 hosted agents (1,000 runs/mo)',
    buyerRoles: ['cto', 'ai_engineer', 'product_lead'],
    industries: ['ai', 'saas', 'devtools'],
    need: 'Team-scale supervised hosting for 5 AI agents.',
    triggerType: 'public_signal',
    triggers: ['multi_agent_manifest'],
    keywords: ['multi agent hosting', '5 agents', 'agent team', 'supervised runtime'],
    entryOfferId: 'instant-hosted-agent-starter',
    channels: ['DIR', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'SUP: metering and billing automated; external execution supervised.',
  }),
  row({
    serviceId: 'instant-hosted-agent-scale', family: 'G', atlasPriceUsd: 1299, readiness: 'SUP',
    idealClient: 'Agent platform or org running up to 25 hosted agents (5,000 runs/mo)',
    buyerRoles: ['cto', 'vp_engineering'],
    industries: ['ai', 'enterprise', 'saas'],
    need: 'Platform-scale supervised runtime for 25 AI agents.',
    triggerType: 'public_signal',
    triggers: ['agent_platform_traction'],
    keywords: ['agent platform', '25 agents', 'enterprise agent hosting'],
    entryOfferId: 'instant-hosted-agent-growth',
    channels: ['DIR', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'SUP: metering and billing automated; external execution supervised.',
  }),

  // ── Family H — RAG chatbot hosted (FA / RAGREFRESH) ──────────────────
  row({
    serviceId: 'instant-rag-hosted-starter', family: 'H', atlasPriceUsd: 99, readiness: 'FA',
    idealClient: 'Business with up to 500 docs/catalog pages needing an on-site Q&A assistant',
    buyerRoles: ['owner', 'support_lead', 'product_lead'],
    industries: ['saas', 'ecommerce', 'edu', 'smb'],
    need: 'Hosted RAG assistant grounded in up to 500 site pages with monthly refresh.',
    triggerType: 'public_signal',
    triggers: ['large_sitemap_no_assistant'],
    keywords: ['rag chatbot', 'docs chatbot', 'knowledge base bot', 'customer support ai', 'chatbot site'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'FV', 'LC'], geoPriority: 'global_smb',
    honestyNote: 'Prepaid 30-day term; scheduled refresh wired via RAGREFRESH/1.0.',
  }),
  row({
    serviceId: 'instant-rag-hosted-growth', family: 'H', atlasPriceUsd: 199, readiness: 'FA',
    idealClient: 'Publisher or catalog business with 500–2,500 pages needing weekly refresh',
    buyerRoles: ['product_lead', 'support_lead', 'cto'],
    industries: ['ecommerce', 'media', 'saas', 'edu'],
    need: 'Hosted RAG assistant over 2,500 pages with weekly refresh.',
    triggerType: 'public_signal',
    triggers: ['corpus_500_2500'],
    keywords: ['rag growth', '2500 pages', 'weekly refresh chatbot', 'catalog assistant'],
    entryOfferId: 'instant-rag-hosted-starter',
    channels: ['UW', 'LC'], geoPriority: 'global_smb',
    honestyNote: 'Prepaid 30-day term; scheduled refresh wired via RAGREFRESH/1.0.',
  }),
  row({
    serviceId: 'instant-rag-hosted-scale', family: 'H', atlasPriceUsd: 349, readiness: 'FA',
    idealClient: 'Large documentation or catalog estate (>2,500 pages) needing daily refresh',
    buyerRoles: ['cto', 'vp_support', 'product_lead'],
    industries: ['ecommerce', 'enterprise', 'saas', 'media'],
    need: 'Hosted RAG assistant over 10,000 pages with daily refresh.',
    triggerType: 'public_signal',
    triggers: ['corpus_over_2500'],
    keywords: ['rag scale', '10000 pages', 'daily refresh rag', 'enterprise chatbot'],
    entryOfferId: 'instant-rag-hosted-growth',
    channels: ['PT', 'UW', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Prepaid 30-day term; scheduled refresh wired via RAGREFRESH/1.0.',
  }),

  // ── Family I — Brand impersonation & phishing monitor (AUTO-R) ───────
  row({
    serviceId: 'instant-brand-monitor-starter', family: 'I', atlasPriceUsd: 199, readiness: 'AUTO-R',
    idealClient: 'Active brand or store worth cloning (1 domain, 200 lookalike variants weekly)',
    buyerRoles: ['owner', 'brand_lead', 'security'],
    industries: ['ecommerce', 'fintech', 'saas', 'retail'],
    need: 'Weekly lookalike-domain detection alerting when clones appear.',
    triggerType: 'lifecycle',
    triggers: ['lookalike_domain_detected', 'active_commerce_brand'],
    keywords: ['brand monitor', 'phishing monitor', 'clone detection', 'typosquatting monitor', 'protect brand'],
    entryOfferId: 'instant-scam-clone-shield-kit',
    channels: ['SO', 'UW', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Detection and alerting only via BRANDRUN/1.0; no automated takedowns.',
  }),
  row({
    serviceId: 'instant-brand-monitor-growth', family: 'I', atlasPriceUsd: 449, readiness: 'AUTO-R',
    idealClient: 'Multi-brand operator protecting 3 domains (1,000 variants weekly)',
    buyerRoles: ['brand_lead', 'security', 'cto'],
    industries: ['retail', 'ecommerce', 'fintech', 'agency'],
    need: 'Weekly clone/lookalike detection across 3 brand domains.',
    triggerType: 'portfolio',
    triggers: ['multi_brand_portfolio'],
    keywords: ['multi brand protection', 'phishing watch', '3 domains brand monitor'],
    entryOfferId: 'instant-brand-monitor-starter',
    channels: ['PT', 'SO', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Detection and alerting only via BRANDRUN/1.0; no automated takedowns.',
  }),
  row({
    serviceId: 'instant-brand-monitor-scale', family: 'I', atlasPriceUsd: 999, readiness: 'AUTO-R',
    idealClient: 'Franchise or marketplace-scale brand estate (10 domains, 5,000 variants daily)',
    buyerRoles: ['ciso', 'vp_brand', 'cto'],
    industries: ['fintech', 'retail', 'marketplace', 'enterprise'],
    need: 'Daily clone/lookalike monitoring across 10 domains.',
    triggerType: 'portfolio',
    triggers: ['enterprise_brand_estate'],
    keywords: ['enterprise brand monitor', 'daily phishing detection', '10 domains'],
    entryOfferId: 'instant-brand-monitor-growth',
    channels: ['PT', 'LC'], geoPriority: 'high_ticket',
    honestyNote: 'Detection and alerting only via BRANDRUN/1.0; no automated takedowns.',
  }),

  // ── Family J — MCP API paid credits (AUTO, first-party telemetry) ────
  row({
    serviceId: 'instant-mcp-credits-starter', family: 'J', atlasPriceUsd: 49, readiness: 'AUTO',
    idealClient: 'Developer or AI agent already hitting ZeusAI MCP free-tier limits (500 credits)',
    buyerRoles: ['developer', 'ai_engineer'],
    industries: ['ai', 'devtools', 'saas'],
    need: 'Prepaid API/MCP balance for 500 additional tool runs with zero sales calls.',
    triggerType: 'first_party_telemetry',
    triggers: ['mcp_free_tier_limit'],
    keywords: ['mcp credits', 'api credits', '500 credits', 'zeusai mcp', 'tool credits'],
    channels: ['DIR', 'LC'], geoPriority: 'agent_ecosystem', coldOutreachAllowed: false,
    honestyNote: 'Per-access prepaid balance triggered by first-party MCP telemetry only.',
  }),
  row({
    serviceId: 'instant-mcp-credits-growth', family: 'J', atlasPriceUsd: 149, readiness: 'AUTO',
    idealClient: 'Team integrating ZeusAI MCP checks into CI or workflows (2,000 credits)',
    buyerRoles: ['developer', 'cto', 'ai_engineer'],
    industries: ['ai', 'devtools', 'agency', 'saas'],
    need: 'Prepaid 2,000-credit pack for sustained automated MCP tool usage.',
    triggerType: 'first_party_telemetry',
    triggers: ['mcp_sustained_usage'],
    keywords: ['2000 credits', 'mcp api growth', 'bulk mcp credits'],
    entryOfferId: 'instant-mcp-credits-starter',
    channels: ['DIR', 'LC'], geoPriority: 'agent_ecosystem', coldOutreachAllowed: false,
  }),
  row({
    serviceId: 'instant-mcp-credits-scale', family: 'J', atlasPriceUsd: 499, readiness: 'AUTO',
    idealClient: 'Platform embedding ZeusAI checks at high volume (10,000 credits)',
    buyerRoles: ['cto', 'vp_engineering'],
    industries: ['ai', 'devtools', 'enterprise', 'agency'],
    need: 'Prepaid 10,000-credit pack for embedded platform scans.',
    triggerType: 'first_party_telemetry',
    triggers: ['mcp_platform_volume'],
    keywords: ['10000 credits', 'mcp platform credits', 'enterprise api credits'],
    entryOfferId: 'instant-mcp-credits-growth',
    channels: ['DIR', 'PT', 'LC'], geoPriority: 'agent_ecosystem', coldOutreachAllowed: false,
  }),

  // ── Family K — Professional builds (HUM, no cold outreach) ───────────
  row({
    serviceId: 'ent-engagement-kickoff', family: 'K', atlasPriceUsd: 2500, readiness: 'HUM',
    idealClient: 'Company starting a custom milestone build or enterprise architecture engagement',
    buyerRoles: ['cto', 'founder', 'vp_engineering'],
    industries: ['enterprise', 'saas', 'fintech', 'general'],
    need: 'Day-1 scoped kickoff pack, architecture plan, and milestone schedule.',
    triggerType: 'build_posting',
    triggers: ['live_build_conversation'],
    keywords: ['kickoff', 'enterprise kickoff', 'custom build plan', 'discovery phase'],
    channels: ['UW', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone engagement; not instant automation.',
  }),
  row({
    serviceId: 'professional-ai-chatbot', family: 'K', atlasPriceUsd: 1499, readiness: 'HUM',
    idealClient: 'Business wanting a custom-built RAG chatbot it hosts and owns',
    buyerRoles: ['cto', 'founder', 'support_lead'],
    industries: ['saas', 'ecommerce', 'enterprise', 'edu'],
    need: 'Custom self-hosted AI chatbot built over company docs and catalog.',
    triggerType: 'build_posting',
    triggers: ['chatbot_build_job'],
    keywords: ['custom chatbot', 'build rag chatbot', 'ai assistant build', 'enterprise chatbot'],
    entryOfferId: 'instant-rag-hosted-starter',
    channels: ['UW', 'FV', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),
  row({
    serviceId: 'professional-ai-marketing', family: 'K', atlasPriceUsd: 1799, readiness: 'HUM',
    idealClient: 'Business with existing traffic wanting a tailored lead and content engine',
    buyerRoles: ['vp_marketing', 'founder', 'owner'],
    industries: ['ecommerce', 'saas', 'smb', 'agency'],
    need: 'Custom marketing automation pipeline turning organic traffic into qualified leads.',
    triggerType: 'build_posting',
    triggers: ['marketing_engine_job'],
    keywords: ['ai marketing system', 'lead engine', 'marketing automation build', 'growth engine'],
    entryOfferId: 'instant-website-audit',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),
  row({
    serviceId: 'professional-saas-mvp', family: 'K', atlasPriceUsd: 1999, readiness: 'HUM',
    idealClient: 'Founder with a validated idea shipping a first SaaS MVP',
    buyerRoles: ['founder', 'ceo'],
    industries: ['startup', 'saas'],
    need: 'Shippable full-stack SaaS MVP delivered on agreed milestones.',
    triggerType: 'build_posting',
    triggers: ['mvp_build_job', 'fundraising_signal'],
    keywords: ['saas mvp', 'build mvp', 'startup mvp', 'web app mvp'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),
  row({
    serviceId: 'professional-investor-package', family: 'K', atlasPriceUsd: 2299, readiness: 'HUM',
    idealClient: 'Startup founder mid-raise needing memo, model, and data room',
    buyerRoles: ['founder', 'ceo', 'cfo'],
    industries: ['startup', 'fintech', 'saas', 'ai'],
    need: 'Investor-grade memo, financial model, and structured data room.',
    triggerType: 'build_posting',
    triggers: ['fundraising_signal'],
    keywords: ['investor package', 'data room', 'financial model', 'fundraising memo', 'series a'],
    entryOfferId: 'instant-pitch-deck',
    channels: ['PT', 'UW'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone engagement.',
  }),
  row({
    serviceId: 'professional-ecommerce-store', family: 'K', atlasPriceUsd: 2499, readiness: 'HUM',
    idealClient: 'Marketplace seller moving to an owned global storefront',
    buyerRoles: ['owner', 'founder', 'ecommerce_lead'],
    industries: ['ecommerce', 'retail'],
    need: 'Custom owned online storefront with global payment checkout flows.',
    triggerType: 'build_posting',
    triggers: ['storefront_build_job'],
    keywords: ['ecommerce store', 'build online store', 'custom shop', 'magazin online'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'FV', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),
  row({
    serviceId: 'professional-ai-agent', family: 'K', atlasPriceUsd: 2999, readiness: 'HUM',
    idealClient: 'Org commissioning a scoped custom multi-tool AI agent workflow',
    buyerRoles: ['cto', 'vp_engineering', 'ai_engineer'],
    industries: ['ai', 'saas', 'enterprise'],
    need: 'Scoped custom multi-tool agent built for one well-defined business workflow.',
    triggerType: 'build_posting',
    triggers: ['agent_build_job'],
    keywords: ['custom ai agent', 'multi-agent build', 'workflow agent', 'build mcp agent'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'DIR', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: scoped human-fulfilled milestone engagement.',
  }),
  row({
    serviceId: 'professional-data-pipeline', family: 'K', atlasPriceUsd: 3499, readiness: 'HUM',
    idealClient: 'Multi-channel business drowning in manual spreadsheet reporting',
    buyerRoles: ['cto', 'data_lead', 'coo'],
    industries: ['ecommerce', 'logistics', 'fintech', 'enterprise'],
    need: 'Unified automated ETL/data pipeline producing one reliable set of metrics.',
    triggerType: 'build_posting',
    triggers: ['data_pipeline_job'],
    keywords: ['data pipeline', 'etl', 'reporting automation', 'analytics warehouse'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),
  row({
    serviceId: 'professional-mobile-app', family: 'K', atlasPriceUsd: 4499, readiness: 'HUM',
    idealClient: 'Business extending an existing product to iOS/Android mobile',
    buyerRoles: ['founder', 'cto', 'product_lead'],
    industries: ['saas', 'retail', 'hospitality', 'health'],
    need: 'Mobile app with backend API and push notifications built on milestones.',
    triggerType: 'build_posting',
    triggers: ['mobile_app_build_job'],
    keywords: ['mobile app', 'ios app', 'android app', 'react native', 'aplicatie mobila'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket', coldOutreachAllowed: false,
    honestyNote: 'HUM: human-fulfilled milestone build.',
  }),

  // ── Family L — Frontier commerce packs (KIT) ─────────────────────────
  row({
    serviceId: 'frontier-carbon-checkout', family: 'L', atlasPriceUsd: 39, readiness: 'KIT',
    idealClient: 'ESG-positioned storefront displaying footprint transparently at checkout',
    buyerRoles: ['owner', 'sustainability_lead', 'developer'],
    industries: ['ecommerce', 'climate', 'retail'],
    need: 'Transparent per-order carbon estimate widget and SDK for checkout.',
    triggerType: 'public_signal',
    triggers: ['sustainability_storefront'],
    keywords: ['carbon checkout', 'esg ecommerce', 'eco footprint', 'sustainability'],
    channels: ['PT', 'RF'], geoPriority: 'eu_compliance',
  }),
  row({
    serviceId: 'frontier-gift-capability', family: 'L', atlasPriceUsd: 49, readiness: 'KIT',
    idealClient: 'Storefront wanting one-click gifting and built-in buyer referral mechanics',
    buyerRoles: ['owner', 'growth_lead', 'developer'],
    industries: ['ecommerce', 'saas', 'retail'],
    need: 'Gift-a-service checkout and claim flow doubling as an organic referral hook.',
    triggerType: 'public_signal',
    triggers: ['storefront_no_gifting'],
    keywords: ['gift card', 'gift checkout', 'referral gifting', 'send as gift'],
    channels: ['PT', 'RF'], geoPriority: 'ecommerce_global',
  }),
  row({
    serviceId: 'frontier-email-proof', family: 'L', atlasPriceUsd: 79, readiness: 'KIT',
    idealClient: 'Booking or commerce sender facing disputed transactional email delivery',
    buyerRoles: ['developer', 'operations', 'cto'],
    industries: ['ecommerce', 'hospitality', 'fintech', 'saas'],
    need: 'Cryptographically verifiable email delivery proof integration kit.',
    triggerType: 'public_signal',
    triggers: ['transactional_email_disputes'],
    keywords: ['email proof', 'deliverability proof', 'signed email', 'smtp receipt'],
    channels: ['UW', 'PT'], geoPriority: 'global_smb',
  }),
  row({
    serviceId: 'frontier-timelock-discounts', family: 'L', atlasPriceUsd: 99, readiness: 'KIT',
    idealClient: 'Storefront losing margin to leaked or shared public coupon codes',
    buyerRoles: ['owner', 'growth_lead', 'developer'],
    industries: ['ecommerce', 'retail', 'saas'],
    need: 'Time-locked, non-shareable discount tokens preventing coupon leakage.',
    triggerType: 'public_signal',
    triggers: ['public_coupon_leakage'],
    keywords: ['coupon leak', 'discount tokens', 'timelock discount', 'promo abuse'],
    channels: ['PT', 'RF'], geoPriority: 'ecommerce_global',
  }),
  row({
    serviceId: 'frontier-aura-feed', family: 'L', atlasPriceUsd: 149, readiness: 'KIT',
    idealClient: 'Storefront wanting honest social proof backed only by real verified receipts',
    buyerRoles: ['owner', 'marketer', 'developer'],
    industries: ['ecommerce', 'saas'],
    need: 'Embeddable feed streaming strictly verified real order receipts.',
    triggerType: 'public_signal',
    triggers: ['live_storefront_social_proof'],
    keywords: ['social proof', 'verified receipts feed', 'real purchases widget', 'aura feed'],
    channels: ['PT', 'CT'], geoPriority: 'ecommerce_global',
    honestyNote: 'Streams real verified receipts only; never fabricates social proof.',
  }),
  row({
    serviceId: 'frontier-bandit-transparency', family: 'L', atlasPriceUsd: 179, readiness: 'KIT',
    idealClient: 'Storefront testing pricing who wants auditable fairness receipts',
    buyerRoles: ['growth_lead', 'data_lead', 'cto'],
    industries: ['ecommerce', 'saas'],
    need: 'Transparent pricing-experiment SDK with auditable fairness logs.',
    triggerType: 'public_signal',
    triggers: ['visible_price_testing'],
    keywords: ['pricing experiment', 'bandit pricing', 'ab price test', 'fairness receipt'],
    channels: ['PT'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'frontier-refund-shield', family: 'L', atlasPriceUsd: 199, readiness: 'KIT',
    idealClient: 'Crypto-accepting merchant building transparent buyer refund workflows',
    buyerRoles: ['owner', 'operations', 'cto'],
    industries: ['ecommerce', 'crypto', 'saas'],
    need: 'Structured refund-escrow workflow kit for BTC/crypto orders.',
    triggerType: 'public_signal',
    triggers: ['crypto_accepting_store'],
    keywords: ['crypto refund', 'bitcoin refund', 'btc checkout trust', 'refund shield'],
    channels: ['PT'], geoPriority: 'high_ticket',
    honestyNote: 'Workflow kit for refund handling; no third-party insurance/guarantee implied.',
  }),
  row({
    serviceId: 'frontier-checkout-cascade', family: 'L', atlasPriceUsd: 249, readiness: 'KIT',
    idealClient: 'Global multi-region seller losing conversions to payment-rail outages',
    buyerRoles: ['cto', 'ecommerce_lead', 'payments_lead'],
    industries: ['ecommerce', 'saas', 'retail'],
    need: 'Failover checkout cascade routing buyers across configured payment rails.',
    triggerType: 'public_signal',
    triggers: ['multi_region_storefront'],
    keywords: ['checkout failover', 'payment cascade', 'global checkout', 'multi rail payment'],
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'frontier-receipt-nft', family: 'L', atlasPriceUsd: 299, readiness: 'KIT',
    idealClient: 'Digital-goods seller issuing offline-verifiable delivery credentials',
    buyerRoles: ['cto', 'founder', 'product_lead'],
    industries: ['ecommerce', 'media', 'gaming', 'saas'],
    need: 'Cryptographic offline-verifiable purchase and delivery receipt kit.',
    triggerType: 'public_signal',
    triggers: ['digital_goods_seller'],
    keywords: ['receipt credential', 'verifiable receipt', 'offline receipt', 'digital proof'],
    channels: ['PT'], geoPriority: 'high_ticket',
  }),
  row({
    serviceId: 'frontier-outcome-pricing', family: 'L', atlasPriceUsd: 399, readiness: 'KIT',
    idealClient: 'Multi-SKU catalog operator implementing value-anchored outcome pricing',
    buyerRoles: ['founder', 'cfo', 'product_lead'],
    industries: ['saas', 'agency', 'ecommerce'],
    need: 'Outcome-based pricing SDK with measured evidence receipts.',
    triggerType: 'public_signal',
    triggers: ['multi_sku_catalog'],
    keywords: ['outcome pricing', 'value pricing', 'usage pricing', 'performance billing'],
    channels: ['PT'], geoPriority: 'high_ticket',
  }),

  // ── Family M — Industry architecture & workspace suites (KIT) ────────
  row({
    serviceId: 'edu-os', family: 'M', atlasPriceUsd: 2499, readiness: 'KIT',
    idealClient: 'EdTech or training provider building or rebuilding a cohort/course platform',
    buyerRoles: ['cto', 'founder', 'product_lead'],
    industries: ['edu', 'edtech', 'training'],
    need: 'Architecture, SQL, OpenAPI, and workspace kit for course and cohort platforms.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['edu', 'edtech', 'lms', 'courses', 'cohort', 'education platform', 'cursuri'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT', 'CT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'media-os', family: 'M', atlasPriceUsd: 2499, readiness: 'KIT',
    idealClient: 'Publisher or media company rebuilding a paywall/metering publishing stack',
    buyerRoles: ['cto', 'vp_product', 'founder'],
    industries: ['media', 'publishing'],
    need: 'Architecture and workspace kit for publishing, metering, and subscriptions.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['media', 'publisher', 'paywall', 'news platform', 'cms', 'magazine'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT', 'CT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'hospitality-os', family: 'M', atlasPriceUsd: 2799, readiness: 'KIT',
    idealClient: 'Hotel group or booking operator building a direct-booking stack',
    buyerRoles: ['owner', 'cto', 'coo'],
    industries: ['hospitality', 'hotel', 'travel'],
    need: 'Direct-booking architecture kit to reduce reliance on OTA commissions.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['hotel', 'hospitality', 'booking', 'direct booking', 'ota commission', 'travel', 'pensiune', 'cazare'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT', 'CT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'agri-os', family: 'M', atlasPriceUsd: 2999, readiness: 'KIT',
    idealClient: 'AgriTech or farm-management platform building traceability or marketplaces',
    buyerRoles: ['cto', 'founder', 'operations'],
    industries: ['agri', 'agritech', 'food'],
    need: 'Architecture kit for farm operations, lot traceability, and B2B agri marketplaces.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['agritech', 'agriculture', 'farm', 'traceability', 'agricultura', 'food supply'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'gaming-os', family: 'M', atlasPriceUsd: 2999, readiness: 'KIT',
    idealClient: 'Game studio building live-ops, economy, or player storefront infrastructure',
    buyerRoles: ['cto', 'producer', 'founder'],
    industries: ['gaming', 'entertainment'],
    need: 'Architecture kit for game live-ops, item storefronts, and player telemetry.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['gaming', 'game studio', 'live ops', 'game storefront', 'esports'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'realestate-os', family: 'M', atlasPriceUsd: 3299, readiness: 'KIT',
    idealClient: 'PropTech or brokerage network building listing and CRM infrastructure',
    buyerRoles: ['owner', 'cto', 'founder'],
    industries: ['realestate', 'proptech'],
    need: 'Architecture kit for property listings, lead routing, and brokerage CRM.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['real estate', 'proptech', 'brokerage', 'property listings', 'crm', 'imobiliare'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT', 'CT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'legaltech-os', family: 'M', atlasPriceUsd: 3499, readiness: 'KIT',
    idealClient: 'LegalTech team or law-firm network building matter/document management',
    buyerRoles: ['cto', 'managing_partner', 'founder'],
    industries: ['legal', 'legaltech'],
    need: 'Architecture kit for matter workflows, document vaults, and audit logs.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['legaltech', 'law firm', 'matter management', 'legal document', 'avocat', 'juridic'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'retail-os', family: 'M', atlasPriceUsd: 3499, readiness: 'KIT',
    idealClient: 'Retail chain rebuilding omnichannel catalog, inventory, and checkout',
    buyerRoles: ['cto', 'coo', 'ecommerce_lead'],
    industries: ['retail', 'ecommerce'],
    need: 'Architecture kit unifying store POS, web catalog, and omnichannel inventory.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['retail', 'omnichannel', 'pos', 'inventory', 'retail chain', 'comert'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'mobility-os', family: 'M', atlasPriceUsd: 3499, readiness: 'KIT',
    idealClient: 'Mobility or fleet operator building dispatch and routing software',
    buyerRoles: ['cto', 'coo', 'founder'],
    industries: ['mobility', 'transport', 'fleet'],
    need: 'Architecture kit for fleet dispatch, routing, and ride/asset telematics.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['mobility', 'fleet', 'dispatch', 'ride sharing', 'ev fleet', 'transport'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'climate-os', family: 'M', atlasPriceUsd: 3999, readiness: 'KIT',
    idealClient: 'ClimateTech or ESG platform building carbon accounting and reporting stacks',
    buyerRoles: ['cto', 'founder', 'sustainability_lead'],
    industries: ['climate', 'esg', 'energy'],
    need: 'Architecture kit for carbon data ingestion, ESG reporting, and provenance.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['climate', 'climatetech', 'esg', 'carbon accounting', 'csrd', 'emissions'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT', 'CT'], geoPriority: 'eu_compliance', supportedLangs: EU_LANGS,
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'logistics-os', family: 'M', atlasPriceUsd: 3999, readiness: 'KIT',
    idealClient: 'Freight or logistics operator building shipment tracking and dispatch',
    buyerRoles: ['cto', 'coo', 'operations'],
    industries: ['logistics', 'freight', 'supply_chain'],
    need: 'Architecture kit for shipments, carrier tracking, and warehouse dispatch.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['logistics', 'freight', 'shipping', 'tms', 'wms', 'supply chain', 'logistica'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'energy-os', family: 'M', atlasPriceUsd: 4499, readiness: 'KIT',
    idealClient: 'Energy or utility platform building metering, billing, or trading systems',
    buyerRoles: ['cto', 'vp_engineering', 'operations'],
    industries: ['energy', 'utility', 'climate'],
    need: 'Architecture kit for smart metering, settlement, and grid telemetry.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['energy', 'utility', 'solar', 'grid', 'metering', 'energie'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'manufacturing-os', family: 'M', atlasPriceUsd: 4499, readiness: 'KIT',
    idealClient: 'Manufacturer or Industry-4.0 vendor building MES/IoT plant software',
    buyerRoles: ['cto', 'coo', 'plant_lead'],
    industries: ['manufacturing', 'industrial', 'iot'],
    need: 'Architecture kit for production orders, IoT telemetry, and quality tracking.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['manufacturing', 'mes', 'industry 4.0', 'factory', 'iot', 'productie'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'fintech-os', family: 'M', atlasPriceUsd: 4999, readiness: 'KIT',
    idealClient: 'FinTech building payments, ledger, or lending infrastructure',
    buyerRoles: ['cto', 'founder', 'compliance'],
    industries: ['fintech', 'payments', 'banking'],
    need: 'Architecture kit for ledgers, payments, KYC hooks, and compliance evidence.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['fintech', 'payments', 'lending', 'ledger', 'banking', 'dora', 'wallet'],
    entryOfferId: 'instant-control-evidence',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit; pair with Family D evidence kits (not legal advice).',
  }),
  row({
    serviceId: 'health-os', family: 'M', atlasPriceUsd: 4999, readiness: 'KIT',
    idealClient: 'HealthTech operator building patient/clinic workflows in regulated contexts',
    buyerRoles: ['cto', 'founder', 'compliance'],
    industries: ['health', 'healthtech', 'medical'],
    need: 'Architecture kit for patient flows, audit logs, and access boundaries.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['health', 'healthtech', 'clinic', 'patient portal', 'hipaa', 'medical', 'sanatate'],
    entryOfferId: 'instant-control-evidence',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit; not HIPAA/GDPR certification.',
  }),
  row({
    serviceId: 'security-os', family: 'M', atlasPriceUsd: 4999, readiness: 'KIT',
    idealClient: 'Security vendor or MSSP building its own monitoring/posture platform',
    buyerRoles: ['ciso', 'cto', 'founder'],
    industries: ['security', 'mssp', 'saas'],
    need: 'Architecture kit for multi-tenant alerts, evidence stores, and posture views.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['security platform', 'mssp', 'siem', 'posture', 'cybersecurity', 'soc'],
    entryOfferId: 'instant-security-program',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'biotech-os', family: 'M', atlasPriceUsd: 5499, readiness: 'KIT',
    idealClient: 'BioTech or lab operator building sample-tracking and data pipelines',
    buyerRoles: ['cto', 'lab_director', 'founder'],
    industries: ['biotech', 'pharma', 'research'],
    need: 'Architecture kit for LIMS sample lineage, assay data, and audit trails.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build'],
    keywords: ['biotech', 'lims', 'lab data', 'genomics', 'pharma', 'clinical'],
    entryOfferId: 'ent-engagement-kickoff',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),
  row({
    serviceId: 'govtech-os', family: 'M', atlasPriceUsd: 5999, readiness: 'KIT',
    idealClient: 'GovTech supplier preparing a public-sector portal or RFP architecture',
    buyerRoles: ['cto', 'architect', 'bid_lead'],
    industries: ['govtech', 'public_sector'],
    need: 'Architecture kit for citizen portals, records, and procurement auditability.',
    triggerType: 'build_posting', triggers: ['vertical_platform_build', 'public_rfp'],
    keywords: ['govtech', 'government', 'public sector', 'rfp', 'municipality', 'citizen portal'],
    entryOfferId: 'instant-control-evidence',
    channels: ['UW', 'PT'], geoPriority: 'high_ticket',
    honestyNote: 'Architecture & Workspace Kit (SQL/OpenAPI + starter workspace).',
  }),

  // ── Family N — Dropship listing desk (KIT) ───────────────────────────
  row({
    serviceId: 'dropship-listing-desk', family: 'N', atlasPriceUsd: 49, readiness: 'KIT',
    idealClient: 'Dropshipper or marketplace seller scaling a catalog with pasted supplier copy',
    buyerRoles: ['owner', 'seller'],
    industries: ['ecommerce', 'dropshipping', 'retail'],
    need: 'Differentiated product listings and unit-margin worksheets replacing supplier copy.',
    triggerType: 'public_signal',
    triggers: ['duplicate_supplier_copy'],
    keywords: ['dropship', 'dropshipping', 'product listing', 'supplier copy', 'shopify listing', 'margin calculator'],
    channels: ['FV', 'PT', 'SO'], geoPriority: 'volume_and_global',
  }),
]);

const ATLAS_BY_ID = Object.freeze(
  Object.fromEntries(ATLAS_ROWS.map((r) => [r.serviceId, r]))
);

function getAtlas() {
  return {
    ok: true,
    protocol: ATLAS_PROTOCOL,
    version: ATLAS_VERSION,
    skuCount: ATLAS_ROWS.length,
    channelCodes: CHANNEL_CODES,
    readinessCodes: READINESS_CODES,
    geoPriorities: GEO_PRIORITIES,
    noColdOutreachCountries: NO_COLD_OUTREACH_COUNTRIES,
    rows: ATLAS_ROWS,
  };
}

function getAtlasRow(serviceId) {
  if (!serviceId) return null;
  return ATLAS_BY_ID[String(serviceId).trim()] || null;
}

/**
 * WP-164 coverage guard: ensures 1:1 parity between the live BILLSEM registry,
 * public-shelf prices, and ATLAS-CORE rows with zero banned claims.
 */
function validateAtlasCoverage(opts = {}) {
  const billing = opts.billing || require('./billing-semantics');
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();
  const atlasRows = Array.isArray(opts.rows) ? opts.rows : ATLAS_ROWS;

  const shelfById = new Map();
  for (const s of shelfRows) {
    if (s && s.id) shelfById.set(s.id, s);
  }
  const registryIds = Object.keys(billing.SKUS || {});
  const registrySet = new Set(registryIds);

  const errors = [];
  const counts = new Map();
  for (const r of atlasRows) {
    if (!r || !r.serviceId) {
      errors.push('row_missing_serviceId');
      continue;
    }
    counts.set(r.serviceId, (counts.get(r.serviceId) || 0) + 1);
    if (!registrySet.has(r.serviceId)) {
      errors.push(`orphan_atlas_row:${r.serviceId}`);
    }
    if (!READINESS_CODES.includes(r.readiness)) {
      errors.push(`invalid_readiness:${r.serviceId}:${r.readiness}`);
    }
    if (!Array.isArray(r.channels) || r.channels.length === 0) {
      errors.push(`missing_channels:${r.serviceId}`);
    } else {
      for (const ch of r.channels) {
        if (!CHANNEL_CODES[ch]) errors.push(`invalid_channel:${r.serviceId}:${ch}`);
      }
    }
    if (r.entryOfferId && !registrySet.has(r.entryOfferId)) {
      errors.push(`invalid_entry_offer:${r.serviceId}:${r.entryOfferId}`);
    }
    const shelfItem = shelfById.get(r.serviceId);
    if (shelfItem) {
      const livePrice = Number(shelfItem.priceUsd != null ? shelfItem.priceUsd : shelfItem.priceUSD);
      if (Number.isFinite(livePrice) && Math.abs(livePrice - Number(r.atlasPriceUsd)) > 0.001) {
        errors.push(`price_drift:${r.serviceId}:atlas=${r.atlasPriceUsd}:live=${livePrice}`);
      }
    }
    const prose = [r.idealClient, r.need, r.honestyNote || ''].join(' ');
    for (const pat of BANNED_CLAIM_PATTERNS) {
      if (pat.test(prose)) {
        errors.push(`banned_claim:${r.serviceId}:${pat.source}`);
      }
    }
  }

  for (const id of registryIds) {
    const c = counts.get(id) || 0;
    if (c === 0) errors.push(`missing_atlas_row:${id}`);
    else if (c > 1) errors.push(`duplicate_atlas_row:${id}:${c}`);
  }

  return {
    ok: errors.length === 0,
    protocol: ATLAS_PROTOCOL,
    version: ATLAS_VERSION,
    registryCount: registryIds.length,
    atlasCount: atlasRows.length,
    errors,
  };
}

function _normList(input) {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
  }
  return String(input).split(/[,\s;|]+/).map((v) => v.trim().toLowerCase()).filter(Boolean);
}

function _tokenizeText(input) {
  if (!input) return [];
  return String(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}._-]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function _buildShelfMap(opts = {}) {
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();
  const map = new Map();
  for (const s of shelfRows) {
    if (s && s.id) map.set(s.id, s);
  }
  return map;
}

function _formatLiveMoney(rowItem, shelfItem) {
  const listPriceUsd = shelfItem
    ? Number(shelfItem.priceUsd != null ? shelfItem.priceUsd : shelfItem.priceUSD)
    : Number(rowItem.atlasPriceUsd);
  const btcPriceUsd = (shelfItem && Number.isFinite(Number(shelfItem.priceBtcPayUsd)))
    ? Number(shelfItem.priceBtcPayUsd)
    : Math.round(listPriceUsd * 0.9 * 100) / 100;
  const checkoutPath = (shelfItem && shelfItem.ctaHref)
    ? shelfItem.ctaHref
    : `/checkout/?plan=${encodeURIComponent(rowItem.serviceId)}`;
  return {
    title: shelfItem ? String(shelfItem.title || rowItem.serviceId) : rowItem.serviceId,
    listPriceUsd,
    btcPriceUsd,
    checkoutPath,
    checkoutUrl: `${PUBLIC_ORIGIN}${checkoutPath}`,
  };
}

/**
 * Deterministic worldwide matcher: maps a client's real need, industry, role,
 * geography, language, or scan findings to the best-fitting services across
 * ALL 87 SKUs — with exact match reasons and compliance guardrails.
 */
function matchServicesToClient(query = {}, opts = {}) {
  const q = query && typeof query === 'object' ? query : {};
  const needText = String(q.need || q.q || '').trim();
  const tokens = _tokenizeText(needText);
  const industries = _normList(q.industry);
  const roles = _normList(q.role);
  const findings = new Set(_normList(q.findings || q.signals));
  const geoRaw = String(q.geo || q.country || '').trim().toUpperCase();
  const lang = String(q.lang || 'en').trim().toLowerCase().slice(0, 2);
  const channelFilter = String(q.channel || '').trim().toUpperCase();
  const budgetMax = q.budgetMaxUsd != null && q.budgetMaxUsd !== '' && Number.isFinite(Number(q.budgetMaxUsd))
    ? Number(q.budgetMaxUsd)
    : null;
  const limit = Math.max(1, Math.min(20, Math.floor(Number(q.limit) || 5)));

  const isCn = NO_COLD_OUTREACH_COUNTRIES.includes(geoRaw);
  const isEu = ['DE', 'AT', 'FR', 'BE', 'ES', 'RO', 'IT', 'NL', 'EU', 'PL', 'PT', 'SE', 'FI', 'DK', 'IE', 'CZ', 'HU', 'BG', 'GR', 'HR', 'SK', 'SI', 'LT', 'LV', 'EE'].includes(geoRaw);
  const isHighTicketGeo = ['AE', 'MC', 'SG', 'CH', 'US'].includes(geoRaw);
  const shelfMap = _buildShelfMap(opts);

  const scored = [];
  for (const r of ATLAS_ROWS) {
    const money = _formatLiveMoney(r, shelfMap.get(r.serviceId));
    if (budgetMax !== null && money.listPriceUsd > budgetMax) continue;
    if (channelFilter && CHANNEL_CODES[channelFilter] && !r.channels.includes(channelFilter)) continue;

    let score = 0;
    const reasons = [];

    // 1. Exact measured scan finding / public signal trigger (highest signal)
    for (const trig of r.triggers) {
      if (findings.has(String(trig).toLowerCase())) {
        score += 10;
        reasons.push(`trigger:${trig}`);
      }
    }

    // 2. Industry / vertical match
    for (const ind of industries) {
      if (r.industries.includes(ind)) {
        score += 6;
        reasons.push(`industry:${ind}`);
      }
    }

    // 3. Buyer role match
    for (const role of roles) {
      if (r.buyerRoles.includes(role)) {
        score += 3;
        reasons.push(`role:${role}`);
      }
    }

    // 4. Keyword / client-need token match
    if (tokens.length > 0) {
      const loweredNeed = needText.toLowerCase();
      const matchedKw = new Set();
      for (const kw of r.keywords) {
        const kwLower = kw.toLowerCase();
        if (kwLower.includes(' ') && loweredNeed.includes(kwLower)) {
          score += 5;
          matchedKw.add(kw);
        } else if (tokens.includes(kwLower)) {
          score += 3;
          matchedKw.add(kw);
        }
      }
      const idText = `${r.serviceId} ${money.title} ${r.need}`.toLowerCase();
      for (const tok of tokens) {
        if (tok.length >= 4 && !matchedKw.has(tok) && idText.includes(tok)) {
          score += 1;
          matchedKw.add(tok);
        }
      }
      if (matchedKw.size > 0) {
        reasons.push(`keywords:${[...matchedKw].slice(0, 5).join(',')}`);
      }
    }

    if (score === 0) continue;

    // 5. Geo / compliance boost only AFTER a real relevance match exists
    if (isEu && r.geoPriority === 'eu_compliance') {
      score += 2;
      reasons.push(`geo:eu_priority(${geoRaw})`);
    }
    if (isHighTicketGeo && r.geoPriority === 'high_ticket') {
      score += 1;
      reasons.push(`geo:high_ticket(${geoRaw})`);
    }
    if (geoRaw === 'IN' && r.geoPriority === 'volume_and_global') {
      score += 1;
      reasons.push('geo:volume_in');
    }
    if (lang && r.supportedLangs.includes(lang)) {
      reasons.push(`lang:${lang}`);
    }

    const complianceWarnings = [];
    let effectiveColdOutreach = r.coldOutreachAllowed;
    let recommendedChannel = channelFilter && r.channels.includes(channelFilter) ? channelFilter : r.channels[0];
    if (isCn) {
      effectiveColdOutreach = false;
      complianceWarnings.push('cn_pipl_no_cold_outreach');
      recommendedChannel = r.channels.includes('DIR') ? 'DIR' : r.channels.find((c) => !CHANNEL_CODES[c].outbound) || 'DIR';
    }
    if (!r.coldOutreachAllowed) {
      if (r.triggerType === 'inbound_only') complianceWarnings.push('inbound_only_no_outbound');
      else if (r.readiness === 'HUM') complianceWarnings.push('hum_build_no_cold_outreach');
      else if (r.triggerType === 'first_party_telemetry') complianceWarnings.push('first_party_telemetry_only');
      else complianceWarnings.push('cold_outreach_disallowed');
    }

    scored.push({
      serviceId: r.serviceId,
      title: money.title,
      family: r.family,
      matchScore: score,
      matchReasons: reasons,
      listPriceUsd: money.listPriceUsd,
      btcPriceUsd: money.btcPriceUsd,
      readiness: r.readiness,
      triggerType: r.triggerType,
      idealClient: r.idealClient,
      need: r.need,
      entryOfferId: r.entryOfferId,
      recommendedChannel,
      recommendedMllChannel: CHANNEL_CODES[recommendedChannel].mllChannel,
      channels: r.channels,
      geoPriority: r.geoPriority,
      coldOutreachAllowed: effectiveColdOutreach,
      complianceWarnings,
      honestyNote: r.honestyNote,
      checkoutUrl: money.checkoutUrl,
    });
  }

  scored.sort((a, b) => (b.matchScore - a.matchScore) || (a.listPriceUsd - b.listPriceUsd) || a.serviceId.localeCompare(b.serviceId));

  return {
    ok: true,
    protocol: ATLAS_PROTOCOL,
    atlasVersion: ATLAS_VERSION,
    query: {
      need: needText || null,
      industry: industries,
      role: roles,
      findings: [...findings],
      geo: geoRaw || null,
      lang: lang || 'en',
      budgetMaxUsd: budgetMax,
      channel: channelFilter || null,
    },
    compliance: {
      coldOutreachBlockedForGeo: isCn,
      rule: isCn ? 'PIPL: China prospects use directory/agent surfaces only — never cold outreach.' : 'Evidence-only: no trigger, no outreach.',
    },
    matchedCount: scored.length,
    matches: scored.slice(0, limit),
  };
}

function listDistributionPlans(opts = {}) {
  const familyFilter = String(opts.family || '').trim().toUpperCase();
  const channelFilter = String(opts.channel || '').trim().toUpperCase();
  const geoFilter = String(opts.geoPriority || '').trim().toLowerCase();
  const shelfMap = _buildShelfMap(opts);

  const plans = [];
  for (const r of ATLAS_ROWS) {
    if (familyFilter && r.family !== familyFilter) continue;
    if (channelFilter && !r.channels.includes(channelFilter)) continue;
    if (geoFilter && r.geoPriority !== geoFilter) continue;
    const money = _formatLiveMoney(r, shelfMap.get(r.serviceId));
    plans.push({
      serviceId: r.serviceId,
      title: money.title,
      family: r.family,
      readiness: r.readiness,
      listPriceUsd: money.listPriceUsd,
      btcPriceUsd: money.btcPriceUsd,
      triggerType: r.triggerType,
      triggers: r.triggers,
      idealClient: r.idealClient,
      need: r.need,
      entryOfferId: r.entryOfferId,
      channels: r.channels,
      primaryMllChannel: r.primaryMllChannel,
      geoPriority: r.geoPriority,
      coldOutreachAllowed: r.coldOutreachAllowed,
      honestyNote: r.honestyNote,
      checkoutUrl: money.checkoutUrl,
    });
  }

  return {
    ok: true,
    protocol: ATLAS_PROTOCOL,
    atlasVersion: ATLAS_VERSION,
    totalServices: ATLAS_ROWS.length,
    returnedCount: plans.length,
    filters: {
      family: familyFilter || null,
      channel: channelFilter || null,
      geoPriority: geoFilter || null,
    },
    plans,
  };
}

function buildChannelCoverageSummary() {
  const byChannel = {};
  for (const code of Object.keys(CHANNEL_CODES)) byChannel[code] = 0;
  const byFamily = {};
  const byReadiness = {};
  const byTriggerType = {};
  const byGeoPriority = {};
  let coldOutreachEligible = 0;
  let coldOutreachBlocked = 0;

  for (const r of ATLAS_ROWS) {
    for (const code of r.channels) byChannel[code] = (byChannel[code] || 0) + 1;
    byFamily[r.family] = (byFamily[r.family] || 0) + 1;
    byReadiness[r.readiness] = (byReadiness[r.readiness] || 0) + 1;
    byTriggerType[r.triggerType] = (byTriggerType[r.triggerType] || 0) + 1;
    byGeoPriority[r.geoPriority] = (byGeoPriority[r.geoPriority] || 0) + 1;
    if (r.coldOutreachAllowed) coldOutreachEligible += 1;
    else coldOutreachBlocked += 1;
  }

  return {
    protocol: ATLAS_PROTOCOL,
    version: ATLAS_VERSION,
    totalServices: ATLAS_ROWS.length,
    coldOutreachEligible,
    coldOutreachBlocked,
    byChannel,
    byFamily,
    byReadiness,
    byTriggerType,
    byGeoPriority,
  };
}

module.exports = {
  ATLAS_PROTOCOL,
  ATLAS_VERSION,
  CHANNEL_CODES,
  READINESS_CODES,
  GEO_PRIORITIES,
  NO_COLD_OUTREACH_COUNTRIES,
  ATLAS_ROWS,
  getAtlas,
  getAtlasRow,
  validateAtlasCoverage,
  matchServicesToClient,
  listDistributionPlans,
  buildChannelCoverageSummary,
};
