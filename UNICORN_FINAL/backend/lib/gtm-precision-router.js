'use strict';

/**
 * gtm-precision-router.js — PGM/1.0 (Precision Go-To-Market & Signal-to-SKU Router)
 *
 * Maps EVERY sellable SKU on ZeusAI's canonical public shelf (`public-shelf.js`)
 * to its exact Ideal Customer Profile (ICP), observable buying triggers, primary
 * acquisition channels, Proof-Before-Pay entry wedge, honest proof angle, and
 * upsell ladder.
 *
 * Key innovations:
 *   1. Dynamic shelf binding: reads live prices & BTC (-10%) payable figures
 *      directly from `public-shelf.js` (zero hardcoded price drift).
 *   2. ATS/1.0 closed loop: accepts `blockers` directly from
 *      `agent-task-simulation.js` and routes measured website defects to the
 *      exact smallest-friction SKU + tailored outreach brief.
 *   3. Cold-pitch spam guard (`evaluatePitchReadiness`): refuses cold pitches
 *      of high-ticket SKUs (>= $1,000) without a proof-first entry wedge or
 *      agency/pilot bridge.
 *   4. Honest-claims contract: zero fabricated clients, testimonials, GMV, or
 *      guaranteed rankings/traffic/citations/revenue.
 *
 * Zero require-time side effects. Lives in `backend/lib/` so the canonical
 * 926-row `backend/modules/` census remains unchanged.
 */

const crypto = require('crypto');

const PROTOCOL = 'PGM/1.0';
const DOMAIN = String(process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');
const BTC_DISCOUNT_PCT = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function getShelf() {
  try {
    return require('../../src/commerce/public-shelf').publicShelf() || [];
  } catch (_) {
    return [];
  }
}

// Explicit per-SKU precision targeting map covering ALL 78 canonical SKUs.
// Format:
//   icp      : exact buyer persona / role / company type
//   triggers : observable buying signals proving need right now
//   channels : best fit, rules-compliant acquisition channels
//   wedge    : Proof-Before-Pay entry SKU or free asset (never cold-pitch blind)
//   upsells  : ordered expansion SKUs
//   tags     : matching signals (persona, industry, blocker, pain)
const SKU_GTM_MAP = {
  // ── Career, Brand & Early-Stage Instant ───────────────────────────────────
  'instant-resume-makeover': {
    icp: 'Job seekers, engineers, operators & executives actively interviewing',
    triggers: ['Open-to-work signal', 'Recent layoff or role transition', 'Posting resume for critique'],
    channels: ['r/resumes (rules-checked)', 'r/jobs (rules-checked)', 'LinkedIn career threads', 'Direct inbound'],
    wedge: 'Sample ATS score checklist & headline rewrite preview',
    upsells: ['instant-social-media-kit', 'instant-landing-page'],
    tags: ['individual_career', 'resume', 'linkedin', 'job_search', 'career'],
  },
  'instant-product-naming': {
    icp: 'Indie founders, product managers & studios launching a new product or feature',
    triggers: ['Pre-launch announcement', 'Asking for product name feedback', 'New repo/domain search'],
    channels: ['Indie Hackers', 'r/SideProject', 'r/startups', 'Founder Discord/Slack groups'],
    wedge: '3-criteria positioning & domain-readiness mini-review',
    upsells: ['instant-logo-kit', 'instant-brand-voice', 'instant-landing-page'],
    tags: ['startup_smb', 'creator_brand', 'naming', 'branding', 'launch'],
  },
  'instant-logo-kit': {
    icp: 'Founders, creators & SMBs shipping a product or rebranding without a design agency',
    triggers: ['Launching MVP with placeholder logo', 'Pre-Product Hunt prep', 'Rebrand thread'],
    channels: ['Indie Hackers', 'r/SideProject', 'r/SaaS', 'X founder builds-in-public'],
    wedge: 'Live brand-kit sample preview before checkout',
    upsells: ['instant-brand-voice', 'instant-social-media-kit', 'instant-landing-page'],
    tags: ['startup_smb', 'creator_brand', 'logo', 'design', 'branding', 'launch'],
  },
  'instant-brand-voice': {
    icp: 'B2B SaaS marketing leads, founders & content teams scaling copy across multiple writers',
    triggers: ['Hiring first content marketer', 'Inconsistent landing/email messaging', 'Multi-channel launch'],
    channels: ['LinkedIn marketing leaders', 'r/SaaS', 'Content marketing communities'],
    wedge: 'Free 5-line copy-consistency critique on their live homepage',
    upsells: ['instant-seo-content-pack', 'instant-email-sequence', 'instant-content-autopilot'],
    tags: ['startup_smb', 'agency_developer', 'copy', 'messaging', 'content', 'marketing'],
  },
  'instant-social-media-kit': {
    icp: 'Founders, solo marketers & creators running a 2-week launch push',
    triggers: ['Upcoming Product Hunt / launch date', 'Stalled X/LinkedIn cadence', 'New feature shipped'],
    channels: ['Product Hunt makers', 'Indie Hackers', 'r/Entrepreneur', 'X/LinkedIn creator groups'],
    wedge: '1 sample launch post tailored to their live URL',
    upsells: ['instant-content-autopilot', 'instant-email-sequence', 'professional-ai-marketing'],
    tags: ['creator_brand', 'startup_smb', 'social', 'launch', 'marketing', 'content'],
  },
  'instant-email-sequence': {
    icp: 'SaaS founders, newsletter operators & e-commerce owners losing trial/lead signups',
    triggers: ['Active signup form with no follow-up', 'High trial drop-off', 'New lead magnet live'],
    channels: ['r/SaaS', 'r/Entrepreneur', 'Indie Hackers', 'Email marketing communities'],
    wedge: 'Subject-line & Day-1 welcome teardown of their real signup flow',
    upsells: ['instant-content-autopilot', 'professional-ai-marketing', 'frontier-email-proof'],
    tags: ['startup_smb', 'ecommerce_retail', 'email', 'conversion', 'onboarding', 'retention'],
  },
  'instant-pitch-deck': {
    icp: 'Pre-seed/seed founders preparing investor meetings or accelerator applications',
    triggers: ['YC/accelerator deadline', 'Fundraising announcement / asking for deck feedback', 'MVP live'],
    channels: ['r/startups', 'Indie Hackers', 'Founder accelerators & angel communities'],
    wedge: 'Slide-by-slide narrative structure outline',
    upsells: ['professional-investor-package', 'instant-landing-page', 'professional-saas-mvp'],
    tags: ['startup_smb', 'fundraising', 'investors', 'pitch_deck', 'startup'],
  },
  'instant-landing-page': {
    icp: 'Founders, consultants & agencies launching a new offer that needs higher clarity',
    triggers: ['Slow/cluttered homepage', 'ATS/1.0 SPA_SHELL_ONLY or NO_ACTION_PATH', 'Launching new SKU'],
    channels: ['r/SaaS', 'r/SideProject', 'Indie Hackers', 'Web dev communities'],
    wedge: 'Free scan showing concrete CTA/schema/HTML conversion blockers',
    upsells: ['instant-dfy-fix-starter', 'instant-seo-content-pack', 'professional-saas-mvp'],
    tags: ['startup_smb', 'agency_developer', 'landing_page', 'conversion', 'SPA_SHELL_ONLY', 'NO_ACTION_PATH'],
  },

  // ── Core SEO, AI-Search, Audit & DFY Fix Ladder ───────────────────────────
  'instant-llms-express': {
    icp: 'Site owners, indie founders & SMBs whose site is invisible to AI search engines',
    triggers: ['Missing /llms.txt', 'AI crawlers blocked or unaddressed in robots.txt'],
    channels: ['Free MCP tool zeus_free_ai_visibility_check', 'Free scan follow-up', 'MCP directories'],
    wedge: 'Free 12-point AI-visibility check showing the missing /llms.txt on their own domain',
    upsells: ['instant-ai-fix-pack', 'instant-website-audit'],
    tags: ['startup_smb', 'ecommerce_retail', 'ai_search', 'llms_txt', 'entry', 'MISSING_LLMS_TXT', 'AI_CRAWLERS_BLOCKED'],
  },
  'instant-ai-fix-pack': {
    icp: 'Site owners with measured AI-readiness gaps from a free scan or audit',
    triggers: ['Free scan reports missing llms.txt / robots / schema / security headers', 'Completed instant-website-audit'],
    channels: ['Post-scan dossier', 'Post-audit upsell', 'Free MCP tool zeus_free_ai_visibility_check'],
    wedge: 'Live fix-preview diff of the exact files for their domain (before/after)',
    upsells: ['instant-website-audit', 'instant-dfy-fix-starter'],
    tags: ['startup_smb', 'ecommerce_retail', 'fix_pack', 'ai_search', 'entry', 'MISSING_LLMS_TXT'],
  },
  'instant-website-audit': {
    icp: 'SMBs, SaaS founders, e-commerce sites & agencies whose site lacks AI-search/security basics',
    triggers: ['Missing /llms.txt', 'Missing JSON-LD Offer/Schema', 'Weak HSTS/CSP', 'ATS/1.0 blockers'],
    channels: ['Free MCP tool zeus_free_ai_visibility_check', 'Targeted agency outreach (#1089)', 'r/SaaS', 'r/smallbusiness', 'SEO communities'],
    wedge: 'Free 12-point AI-visibility check + public passport link (/audit/<domain>)',
    upsells: ['instant-website-audit-monitor', 'instant-dfy-fix-starter', 'instant-agency-audit-5'],
    tags: ['startup_smb', 'ecommerce_retail', 'agency_developer', 'audit', 'seo', 'ai_search', 'MISSING_LLMS_TXT', 'NO_PRICE_FOUND', 'WEAK_PRICE_SIGNAL', 'INVALID_JSON_LD', 'AI_CRAWLERS_BLOCKED', 'NO_CONTACT_PATH', 'SPA_SHELL_ONLY'],
  },
  'instant-website-audit-monitor': {
    icp: 'Site owners who already ran a first audit and want monthly regression/drift alerts',
    triggers: ['Completed instant-website-audit', 'Frequent deploys breaking meta/schema/robots.txt'],
    channels: ['Post-audit checkout upsell', 'Email follow-up to free-scan users', 'MCP zeus_drift_watch_status'],
    wedge: 'First measured audit baseline with exact regressions to watch',
    upsells: ['instant-citation-monitor-starter', 'instant-dfy-fix-starter', 'instant-agency-audit-5'],
    tags: ['startup_smb', 'ecommerce_retail', 'monitor', 'drift', 'seo', 'recurring'],
  },
  'instant-seo-content-pack': {
    icp: 'Content teams, SaaS founders & local businesses targeting AI-answer engines (AEO/GEO)',
    triggers: ['Thin landing pages', 'Missing FAQ/answer blocks', 'Low organic/AI-search readiness'],
    channels: ['SEO/content communities', 'Post-audit upsell', 'LinkedIn content leads'],
    wedge: 'Audit gap showing missing structured answer capsules',
    upsells: ['instant-content-autopilot', 'instant-dfy-fix-starter', 'professional-ai-marketing'],
    tags: ['startup_smb', 'ecommerce_retail', 'seo', 'aeo', 'geo', 'content', 'MISSING_LLMS_TXT'],
  },
  'instant-content-autopilot': {
    icp: 'Operators wanting ongoing AI-quotable articles grounded in real measured scan data',
    triggers: ['Active blog with stale publishing cadence', 'Completed SEO content pack or audit'],
    channels: ['Post-audit upsell', 'Content strategist outreach', 'r/SaaS'],
    wedge: 'Public provenance sample from zeus://insights/data-articles',
    upsells: ['instant-citation-monitor-growth', 'professional-ai-marketing'],
    tags: ['startup_smb', 'creator_brand', 'content', 'subscription', 'recurring', 'aeo', 'geo'],
  },
  'instant-dfy-fix-starter': {
    icp: 'Small business / SaaS owners (1 site) who saw real audit gaps and want copy-paste/applied fixes',
    triggers: ['Score < 70 on live audit', 'Blocked AI crawlers', 'Missing /llms.txt, JSON-LD, HSTS/CSP'],
    channels: ['Post-audit upsell', 'Direct reply to free-scan recipients', 'MCP zeus_fix_pack_diff_preview'],
    wedge: 'Before/after Fix-Pack diff preview + signed Proof-of-Fix receipt sample (/samples)',
    upsells: ['instant-website-audit-monitor', 'instant-dfy-fix-growth', 'instant-citation-monitor-starter'],
    tags: ['startup_smb', 'ecommerce_retail', 'fix', 'dfy', 'MISSING_LLMS_TXT', 'AI_CRAWLERS_BLOCKED', 'INVALID_JSON_LD', 'NO_PRICE_FOUND', 'NO_CONTACT_PATH'],
  },
  'instant-dfy-fix-growth': {
    icp: 'Growing multi-page sites, SaaS products & mid-size stores needing multi-surface AI-search fixes',
    triggers: ['3–10 key templates with schema/robots/security gaps', 'Post-starter expansion'],
    channels: ['Agency partner upsell', 'Post-audit / post-starter follow-up', 'LinkedIn heads of growth'],
    wedge: 'Before/after diff preview across top commercial templates',
    upsells: ['instant-dfy-fix-scale', 'instant-citation-monitor-growth', 'instant-agency-audit-20'],
    tags: ['startup_smb', 'ecommerce_retail', 'agency_developer', 'fix', 'dfy', 'growth'],
  },
  'instant-dfy-fix-scale': {
    icp: 'Large content/commerce sites & small agencies fixing high-value domains at scale',
    triggers: ['Large catalog missing structured Offer/Product schema', 'Enterprise pilot prep'],
    channels: ['Agency partnerships', 'Direct consult from /enterprise', 'Post-growth upsell'],
    wedge: 'Signed Proof-of-Fix receipt sample + scope preview',
    upsells: ['instant-agency-audit-50', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'agency_developer', 'ecommerce_retail', 'fix', 'dfy', 'scale'],
  },

  // ── Agency White-Label Tiers ──────────────────────────────────────────────
  'instant-agency-audit-5': {
    icp: 'Boutique SEO/web agencies managing 2–5 client sites',
    triggers: ['Offering monthly SEO retainers', 'Pitching AI-search audits to SMB prospects'],
    channels: ['Targeted agency outreach (#1089)', 'LinkedIn agency founders', 'SEO agency Slack/Facebook groups'],
    wedge: 'Free 12-point scan of one of their real client domains + white-label sample',
    upsells: ['instant-agency-audit-20', 'instant-dfy-fix-growth'],
    tags: ['agency_developer', 'agency', 'white_label', 'seo', 'monitor', 'recurring'],
  },
  'instant-agency-audit-20': {
    icp: 'Established SEO/digital agencies managing 6–20 client domains',
    triggers: ['Already using 5-site pack or managing 15+ retainer clients', 'Expanding into GEO/AI-search'],
    channels: ['Agency partner follow-ups (#1089/#1093)', 'Direct account expansion'],
    wedge: 'Pilot on 3 real client domains with signed Proof-of-Fix samples',
    upsells: ['instant-agency-audit-50', 'ent-engagement-kickoff'],
    tags: ['agency_developer', 'agency', 'white_label', 'seo', 'monitor', 'recurring'],
  },
  'instant-agency-audit-50': {
    icp: 'Large SEO agencies, web-dev houses & hosting/CMS resellers managing 21–50 client sites',
    triggers: ['Multi-region client roster', 'Productizing AI-readiness checks inside retainers'],
    channels: ['Distribution partnership outreach (#1093)', 'Enterprise agency networks'],
    wedge: 'White-label sample dossier + 20-domain upgrade path',
    upsells: ['ent-engagement-kickoff', 'instant-dfy-fix-scale'],
    tags: ['agency_developer', 'enterprise_industry', 'agency', 'white_label', 'scale', 'recurring'],
  },

  // ── AI Citation & Brand Impersonation Monitors ────────────────────────────
  'instant-citation-monitor-starter': {
    icp: 'Solo SaaS founders & niche brands tracking AI-readiness & competitor deltas',
    triggers: ['Competitor ranks higher on AI-readiness leaderboard', 'Running zeus_competitor_ai_duel'],
    channels: ['Post-duel upsell', 'r/SaaS', 'Founders comparing vs Otterly/Peec pricing'],
    wedge: 'Live head-to-head zeus_competitor_ai_duel score delta',
    upsells: ['instant-citation-monitor-growth', 'instant-dfy-fix-starter'],
    tags: ['startup_smb', 'monitor', 'competitor', 'ai_search', 'recurring'],
  },
  'instant-citation-monitor-growth': {
    icp: 'Growth teams & SMB agencies benchmarking multiple domains & competitors monthly',
    triggers: ['Active SEO/content sprint', 'Needs ongoing competitor readiness tracking'],
    channels: ['Growth leader LinkedIn', 'Post-starter expansion', 'Agency referrals'],
    wedge: 'Live competitor duel + movers seismograph snapshot',
    upsells: ['instant-citation-monitor-scale', 'instant-agency-audit-20'],
    tags: ['startup_smb', 'agency_developer', 'monitor', 'competitor', 'growth', 'recurring'],
  },
  'instant-citation-monitor-scale': {
    icp: 'Multi-brand commerce operators & mid-size agencies tracking large domain sets',
    triggers: ['10+ active domains/competitors', 'Reputation/category visibility KPIs'],
    channels: ['Agency partner upsells', 'Direct outbound to multi-brand teams'],
    wedge: 'Portfolio AI-readiness baseline report',
    upsells: ['instant-brand-monitor-starter', 'ent-engagement-kickoff'],
    tags: ['agency_developer', 'enterprise_industry', 'monitor', 'competitor', 'scale', 'recurring'],
  },
  'instant-brand-monitor-starter': {
    icp: 'Crypto/fintech startups, SaaS brands & e-commerce stores exposed to lookalike domains',
    triggers: ['Active paid ads or brand search volume', 'Recent domain spoofing worry'],
    channels: ['Security/founder communities', 'r/Bitcoin', 'r/SaaS', 'LinkedIn security leads'],
    wedge: 'Domain hygiene & security-header snapshot',
    upsells: ['instant-brand-monitor-growth', 'instant-security-program'],
    tags: ['startup_smb', 'ecommerce_retail', 'security', 'phishing', 'brand', 'monitor'],
  },
  'instant-brand-monitor-growth': {
    icp: 'Scaling fintech, crypto & D2C brands with active customer-facing domains',
    triggers: ['Raising Series A / media spike', 'Support tickets from impersonation attempts'],
    channels: ['CISOs / Heads of Trust on LinkedIn', 'Post-starter expansion'],
    wedge: 'Live lookalike-risk scoping note + starter-to-growth comparison',
    upsells: ['instant-brand-monitor-scale', 'instant-security-program'],
    tags: ['enterprise_industry', 'fintech', 'security', 'phishing', 'brand', 'monitor'],
  },
  'instant-brand-monitor-scale': {
    icp: 'Regulated brands, exchanges & multi-domain enterprises needing broad impersonation watch',
    triggers: ['High phishing volume', 'Multiple regional domains', 'Compliance audit prep'],
    channels: ['Security partner referrals', 'Direct /enterprise inquiry'],
    wedge: 'Scoped brand-protection pilot brief',
    upsells: ['ent-engagement-kickoff', 'security-os'],
    tags: ['enterprise_industry', 'security', 'phishing', 'brand', 'scale'],
  },

  // ── Security & Compliance Packs ───────────────────────────────────────────
  'instant-incident-clock': {
    icp: 'EU SMBs, MSPs & security leads subject to NIS2 24h/72h incident reporting windows',
    triggers: ['NIS2 applicability check', 'Building incident response playbooks', 'Missing timeline template'],
    channels: ['LinkedIn EU security/DPO groups', 'MSP communities', 'DevSecOps forums'],
    wedge: 'Public /trust-safety & NIST/NIS2 timeline checklist preview',
    upsells: ['instant-control-evidence', 'instant-security-program'],
    tags: ['enterprise_industry', 'startup_smb', 'security', 'nis2', 'compliance', 'incident'],
  },
  'instant-endpoint-ledger': {
    icp: 'IT admins, MSPs & engineering managers tracking laptop/server patch governance',
    triggers: ['Upcoming customer security questionnaire', 'Unstructured asset spreadsheet'],
    channels: ['Sysadmin / MSP forums', 'LinkedIn IT managers'],
    wedge: 'Schema preview of asset/patch governance fields',
    upsells: ['instant-control-evidence', 'instant-security-program'],
    tags: ['enterprise_industry', 'startup_smb', 'security', 'endpoints', 'compliance', 'it'],
  },
  'instant-operations-watch': {
    icp: 'DevOps engineers, solo SaaS CTOs & small ops teams without a formal runbook',
    triggers: ['First production outage', 'Scaling past first paying users', 'No first-hour incident SOP'],
    channels: ['r/webdev', 'r/SaaS', 'Hacker News / SRE threads'],
    wedge: 'Alert-rule & first-hour triage checklist sample',
    upsells: ['instant-network-partition', 'instant-security-program'],
    tags: ['startup_smb', 'agency_developer', 'sre', 'devops', 'monitoring', 'security'],
  },
  'instant-network-partition': {
    icp: 'Cloud/infra architects & CTOs hardening VPCs and firewall boundaries',
    triggers: ['Moving to multi-tenant prod', 'Security review flagging flat network'],
    channels: ['DevSecOps communities', 'LinkedIn infra leads', 'Hacker News'],
    wedge: 'Zero-trust segmentation checklist overview',
    upsells: ['instant-security-test-brief', 'instant-security-program'],
    tags: ['enterprise_industry', 'agency_developer', 'security', 'firewall', 'zero_trust', 'infra'],
  },
  'instant-control-evidence': {
    icp: 'Compliance managers & founders answering NIS2/DORA/HIPAA/CMMC/PCI DSS questionnaires',
    triggers: ['Blocked by enterprise security review', 'Audit prep deadline'],
    channels: ['LinkedIn GRC/security leads', 'Compliance Slack communities'],
    wedge: 'Public /.well-known/enterprise-compliance.json honest control map',
    upsells: ['instant-security-program', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'security', 'compliance', 'nis2', 'dora', 'hipaa', 'pci'],
  },
  'instant-security-test-brief': {
    icp: 'CTOs & engineering leads scoping an external OWASP/PTES penetration test',
    triggers: ['Preparing for pentest vendor quotes', 'Need clear Rules of Engagement doc'],
    channels: ['AppSec communities', 'LinkedIn CTOs', 'Startup security groups'],
    wedge: 'Scope checklist preview (in-scope/out-of-scope rules)',
    upsells: ['instant-security-program', 'security-os'],
    tags: ['enterprise_industry', 'startup_smb', 'security', 'pentest', 'owasp'],
  },
  'instant-security-program': {
    icp: 'CTOs, CISOs & MSPs wanting all 6 security/compliance packs bundled cleanly',
    triggers: ['Multiple security gaps at once', 'Enterprise vendor onboarding'],
    channels: ['LinkedIn security leaders', 'Bundle upsell from any single security pack'],
    wedge: 'Single-pack entry ($69 incident clock) + 100%-clear bundle savings breakdown',
    upsells: ['ent-engagement-kickoff', 'security-os'],
    tags: ['enterprise_industry', 'security', 'compliance', 'bundle'],
  },
  'instant-security-headers-pqc-kit': {
    icp: 'DevOps, SaaS founders & web engineers hardening HTTP security headers and TLS 1.3 edge config',
    triggers: ['Low score on /security-audit', 'Missing CSP/HSTS/COOP/CORP headers', 'Checking X25519MLKEM768 readiness'],
    channels: ['Free /security-audit tool', 'DevOps/nginx forums', 'GitHub PR security checklists'],
    wedge: 'Free stateless header & TLS readiness check at https://zeusai.pro/security-audit',
    upsells: ['instant-security-pqc-governance-bundle', 'instant-dfy-fix-starter'],
    tags: ['startup_smb', 'agency_developer', 'security', 'headers', 'tls'],
  },
  'instant-hybrid-pq-attest-kit': {
    icp: 'Backend/security engineers adding hybrid Ed25519 + ML-DSA-65 signing to APIs, receipts & releases',
    triggers: ['Preparing FIPS 204 post-quantum roadmap', 'Need downgrade-resistant dual signatures'],
    channels: ['Free /security-audit verifier', 'r/crypto & AppSec communities', 'LinkedIn Staff Engineers'],
    wedge: 'Public spec at /.well-known/hybrid-pq-attest.json + free online verifier',
    upsells: ['instant-security-pqc-governance-bundle', 'ent-engagement-kickoff'],
    tags: ['agency_developer', 'enterprise_industry', 'security', 'pqc', 'cryptography'],
  },
  'instant-dgg-proof-governance-kit': {
    icp: 'AI engineering teams shipping autonomous agents needing auditable safety invariants & anti-oscillation guards',
    triggers: ['Agents flapping/looping in prod', 'Need tamper-evident counterfactual decision receipts'],
    channels: ['AI engineering communities', 'MCP developer directories', 'LinkedIn AI Platform leads'],
    wedge: 'Public status at /api/occ/governance-proof/status + safety invariant spec',
    upsells: ['instant-security-pqc-governance-bundle', 'professional-ai-agent'],
    tags: ['agency_developer', 'enterprise_industry', 'agents', 'governance', 'safety'],
  },
  'instant-security-pqc-governance-bundle': {
    icp: 'CTOs, security leads & AI platform teams adopting edge hardening, hybrid PQC signing & agent safety together',
    triggers: ['Evaluating 2+ kits on /security-audit', 'Shipping AI agents with security & audit requirements'],
    channels: ['Featured bundle on /security-audit', 'Fiverr/Upwork Security Gig #2', 'LinkedIn Engineering Leaders'],
    wedge: 'Save $148 vs buying $99 + $249 + $299 separately ($499 list / $449.10 BTC) + free /security-audit check',
    upsells: ['instant-security-program', 'ent-engagement-kickoff'],
    tags: ['agency_developer', 'enterprise_industry', 'security', 'pqc', 'governance', 'bundle'],
  },
  'instant-ai-skill-safety-kit': {
    icp: 'Developers, agencies & SMBs installing untrusted AI skills, SKILL.md files or MCP servers',
    triggers: ['Installing third-party MCP servers/skills', 'Shadow AI security review', 'CI/CD supply-chain gate'],
    channels: ['Free /ai-skill-safety scanner', 'MCP directories', 'GitHub/Reddit dev threads', 'Fiverr/Upwork'],
    wedge: 'Free instant scan at https://zeusai.pro/ai-skill-safety + SHA-256 manifest preview before checkout',
    upsells: ['instant-security-pqc-governance-bundle', 'instant-dgg-proof-governance-kit'],
    tags: ['agency_developer', 'startup_smb', 'security', 'mcp', 'ai_safety', 'skills'],
  },
  'instant-scam-clone-shield-kit': {
    icp: 'E-commerce stores, fintech/crypto SMBs & agencies protecting buyers from phishing clones',
    triggers: ['Lookalike domain reports', 'Customer phishing complaints', 'Launching a public checkout'],
    channels: ['Free /scam-shield checker', 'E-commerce & SMB communities', 'LinkedIn founders'],
    wedge: 'Free offline link & homograph check at https://zeusai.pro/scam-shield + official-domain JSON snippet',
    upsells: ['instant-brand-monitor-starter', 'instant-security-headers-pqc-kit'],
    tags: ['startup_smb', 'ecommerce', 'security', 'phishing', 'anti_clone'],
  },
  'instant-eaa-wcag-fix-kit': {
    icp: 'EU and EU-selling SMBs, agencies & online stores preparing for EAA / BFSG / WCAG 2.2 AA',
    triggers: ['EAA / BFSG enforcement exposure', 'Replacing fake accessibility overlays with source fixes'],
    channels: ['Free /accessibility-audit scanner', 'EU agency networks', 'Fiverr/Upwork accessibility gigs'],
    wedge: 'Free static HTML/CSS + contrast scan at https://zeusai.pro/accessibility-audit (zero fake overlays)',
    upsells: ['instant-dfy-fix-starter', 'instant-website-audit-monitor'],
    tags: ['startup_smb', 'ecommerce', 'agency_developer', 'accessibility', 'eaa', 'wcag'],
  },

  // ── MCP Credits, Hosted Agents & RAG Chatbots ─────────────────────────────
  'instant-mcp-credits-starter': {
    icp: 'AI agent builders, Cursor/Claude devs & automation engineers testing ZeusAI MCP tools',
    triggers: ['Connected to /api/mcp', 'Hitting free rate limits on zeus_free_ai_visibility_check'],
    channels: ['Official MCP Registry', 'Glama directory', 'r/LocalLLaMA', 'Hacker News', 'GitHub MCP communities'],
    wedge: 'Free tier on https://zeusai.pro/api/mcp (28 annotated tools, no auth needed to test)',
    upsells: ['instant-mcp-credits-growth', 'instant-hosted-agent-starter'],
    tags: ['agency_developer', 'mcp', 'api', 'agents', 'developer'],
  },
  'instant-mcp-credits-growth': {
    icp: 'Dev teams & boutique automation agencies running recurring MCP audits/workflows',
    triggers: ['Exhausting starter credits', 'Integrating ZeusAI MCP into CI or client dashboards'],
    channels: ['In-API usage notice', 'MCP developer outreach', 'Glama/registry listings'],
    wedge: 'Starter pack + live /sdk documentation',
    upsells: ['instant-mcp-credits-scale', 'instant-hosted-agent-growth'],
    tags: ['agency_developer', 'mcp', 'api', 'agents', 'growth', 'developer'],
  },
  'instant-mcp-credits-scale': {
    icp: 'Platforms, agent networks & high-volume agencies calling ZeusAI MCP programmatically',
    triggers: ['High automated request volume', 'Embedding audit/fix tools into a SaaS product'],
    channels: ['Partner/platform outreach (#1093)', 'Direct developer expansion'],
    wedge: 'Growth pack + honest rate/contract overview',
    upsells: ['ent-engagement-kickoff', 'professional-ai-agent'],
    tags: ['enterprise_industry', 'agency_developer', 'mcp', 'api', 'scale'],
  },
  'instant-hosted-agent-starter': {
    icp: 'Indie builders & small teams wanting a hosted agent runtime without managing VPS infra',
    triggers: ['Struggling with local agent uptime', 'Asking how to deploy an MCP/AI agent'],
    channels: ['r/LocalLLaMA', 'r/SideProject', 'LangChain/MCP developer communities'],
    wedge: 'Live /api/mcp + open tool contract digest demo',
    upsells: ['instant-hosted-agent-growth', 'professional-ai-agent'],
    tags: ['agency_developer', 'startup_smb', 'agents', 'hosting', 'ai'],
  },
  'instant-hosted-agent-growth': {
    icp: 'Startups & agencies running multi-workflow customer or ops agents in production',
    triggers: ['Outgrowing starter runtime limits', 'Need multi-tool orchestration'],
    channels: ['In-product upgrade', 'Agency automation partners'],
    wedge: 'Starter runtime migration checklist',
    upsells: ['instant-hosted-agent-scale', 'professional-ai-agent'],
    tags: ['agency_developer', 'startup_smb', 'agents', 'hosting', 'growth'],
  },
  'instant-hosted-agent-scale': {
    icp: 'Scale-ups & AI-first agencies running high-concurrency autonomous workflows',
    triggers: ['Production SLA/throughput needs across many agents'],
    channels: ['Direct expansion', 'Partner referrals'],
    wedge: 'Architecture brief + Enterprise sandbox option',
    upsells: ['ent-engagement-kickoff', 'professional-ai-agent'],
    tags: ['enterprise_industry', 'agency_developer', 'agents', 'hosting', 'scale'],
  },
  'instant-rag-hosted-starter': {
    icp: 'Small businesses & SaaS sites wanting a docs/FAQ RAG chatbot without vector-DB ops',
    triggers: ['Repetitive support tickets', 'Rich public docs/FAQ page', 'No live answer widget'],
    channels: ['r/SaaS', 'r/smallbusiness', 'WordPress/Shopify builder groups'],
    wedge: 'Demo answering questions over their public FAQ/pricing page',
    upsells: ['instant-rag-hosted-growth', 'professional-ai-chatbot'],
    tags: ['startup_smb', 'ecommerce_retail', 'rag', 'chatbot', 'support', 'ai'],
  },
  'instant-rag-hosted-growth': {
    icp: 'Growing SaaS & support teams needing larger knowledge bases & higher query volume',
    triggers: ['Growing docs library', 'Hitting starter chat volume'],
    channels: ['Post-starter upgrade', 'Support/CS leader LinkedIn'],
    wedge: 'Starter usage snapshot + docs indexing preview',
    upsells: ['instant-rag-hosted-scale', 'professional-ai-chatbot'],
    tags: ['startup_smb', 'rag', 'chatbot', 'support', 'growth'],
  },
  'instant-rag-hosted-scale': {
    icp: 'Multi-product SaaS & mid-market support teams replacing repetitive Tier-1 tickets',
    triggers: ['High ticket volume across multiple help centers'],
    channels: ['Customer-support leadership outreach', 'Direct expansion'],
    wedge: 'Scoped pilot brief + source-citation architecture overview',
    upsells: ['professional-ai-chatbot', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'rag', 'chatbot', 'support', 'scale'],
  },

  // ── Frontier Innovations & Dropship ───────────────────────────────────────
  'frontier-carbon-checkout': {
    icp: 'Sustainability-minded e-commerce brands & climate-tech stores',
    triggers: ['Published ESG/sustainability page', 'Checkout UX overhaul'],
    channels: ['Climate-tech communities', 'E-commerce builder forums', 'LinkedIn sustainability leads'],
    wedge: 'Live carbon-estimate calculation example on sample cart',
    upsells: ['climate-os', 'professional-ecommerce-store'],
    tags: ['ecommerce_retail', 'climate', 'checkout', 'frontier'],
  },
  'frontier-gift-capability': {
    icp: 'Developer tools, digital product stores & SaaS apps wanting giftable capability tokens',
    triggers: ['Launching gift/credit promo', 'Holiday/partner campaign'],
    channels: ['r/SideProject', 'Indie Hackers', 'Developer growth threads'],
    wedge: 'Capability token flow diagram + API preview',
    upsells: ['frontier-timelock-discounts', 'professional-ecommerce-store'],
    tags: ['startup_smb', 'ecommerce_retail', 'growth', 'tokens', 'frontier'],
  },
  'dropship-listing-desk': {
    icp: 'Independent e-commerce & dropship operators validating margin catalogs quickly',
    triggers: ['Launching new niche store', 'Manual spreadsheet margin tracking'],
    channels: ['r/Entrepreneur', 'r/smallbusiness', 'E-commerce Discord groups'],
    wedge: 'Margin-calculator & sample listing output preview',
    upsells: ['instant-landing-page', 'professional-ecommerce-store'],
    tags: ['ecommerce_retail', 'dropship', 'catalog', 'margin'],
  },
  'frontier-email-proof': {
    icp: 'Teams sending transactional/compliance notices that need verifiable delivery manifests',
    triggers: ['Deliverability disputes', 'Audit trail requirements for customer notices'],
    channels: ['DevOps / SaaS engineering forums', 'LegalTech/FinTech communities'],
    wedge: 'Signed manifest JSON schema preview',
    upsells: ['frontier-receipt-nft', 'instant-control-evidence'],
    tags: ['agency_developer', 'enterprise_industry', 'email', 'proof', 'frontier'],
  },
  'frontier-timelock-discounts': {
    icp: 'Digital sellers & SaaS founders running time-bounded launch discounts without fake timers',
    triggers: ['Upcoming product launch', 'Converting free-trial users cleanly'],
    channels: ['Indie Hackers', 'r/SaaS', 'Product Hunt makers'],
    wedge: 'Transparent cryptographic countdown example',
    upsells: ['frontier-outcome-pricing', 'instant-email-sequence'],
    tags: ['startup_smb', 'ecommerce_retail', 'pricing', 'conversion', 'frontier'],
  },
  'frontier-aura-feed': {
    icp: 'Conversion-focused SaaS & digital stores wanting honest live activity signals',
    triggers: ['Low social proof without wanting fake popups', 'CRO audit'],
    channels: ['CRO/growth communities', 'r/SaaS', 'Indie Hackers'],
    wedge: 'Honest-data telemetry preview (zero fake buyers)',
    upsells: ['frontier-bandit-transparency', 'instant-landing-page'],
    tags: ['startup_smb', 'ecommerce_retail', 'cro', 'conversion', 'frontier'],
  },
  'frontier-bandit-transparency': {
    icp: 'Growth engineers & pricing leads running transparent UCB1/A-B pricing experiments',
    triggers: ['Testing multiple price points', 'Need auditable experiment math'],
    channels: ['Growth engineering blogs', 'Hacker News', 'r/SaaS'],
    wedge: 'Live CEGO/2.0 bandit stats via MCP zeus_growth_bandit_telemetry',
    upsells: ['frontier-outcome-pricing', 'professional-ai-marketing'],
    tags: ['agency_developer', 'startup_smb', 'pricing', 'experimentation', 'frontier'],
  },
  'frontier-refund-shield': {
    icp: 'Crypto/BTC merchants & digital sellers reducing buyer hesitation on irreversible rails',
    triggers: ['Accepting BTC/crypto payments', 'High checkout drop-off at payment step'],
    channels: ['r/Bitcoin', 'r/btc', 'Crypto merchant forums'],
    wedge: 'Refund-policy manifest & settlement guarantee preview',
    upsells: ['frontier-receipt-nft', 'frontier-checkout-cascade'],
    tags: ['ecommerce_retail', 'crypto', 'bitcoin', 'refund', 'trust', 'frontier'],
  },
  'frontier-checkout-cascade': {
    icp: 'Multi-rail online merchants losing sales when one payment provider errors or times out',
    triggers: ['Stripe/PayPal/crypto webhook failures', 'International payment rejections'],
    channels: ['r/ecommerce', 'r/SaaS', 'Payment engineering threads'],
    wedge: 'Live BTC/PayPal/NOWPayments fallback flow diagram',
    upsells: ['professional-ecommerce-store', 'frontier-outcome-pricing'],
    tags: ['ecommerce_retail', 'payments', 'checkout', 'conversion', 'frontier'],
  },
  'frontier-receipt-nft': {
    icp: 'Digital sellers, SaaS platforms & audit teams issuing tamper-evident Ed25519 receipts',
    triggers: ['Need publicly verifiable delivery/fix proof', 'Dispute-reduction efforts'],
    channels: ['Web3/crypto dev forums', 'Trust & security communities', 'r/Bitcoin'],
    wedge: 'Public POF/1.0 verification demo at /witness',
    upsells: ['ent-engagement-kickoff', 'instant-control-evidence'],
    tags: ['enterprise_industry', 'crypto', 'proof', 'receipts', 'ed25519', 'frontier'],
  },
  'frontier-outcome-pricing': {
    icp: 'Agencies & B2B SaaS leaders moving from flat retainers toward measurable outcome tiers',
    triggers: ['Prospects pushing back on flat fees', 'Building performance-based offers'],
    channels: ['Agency owner communities', 'B2B pricing LinkedIn threads'],
    wedge: 'Pricing-model template mapped to measurable before/after metrics',
    upsells: ['instant-agency-audit-20', 'ent-engagement-kickoff'],
    tags: ['agency_developer', 'startup_smb', 'pricing', 'agency', 'frontier'],
  },

  // ── Professional Full-Stack Suites ($1,499–$4,499) ────────────────────────
  'professional-ai-chatbot': {
    icp: 'Mid-size SaaS, e-commerce & service businesses automating docs/support chat with API control',
    triggers: ['Evaluating Intercom/Zendesk AI alternatives', 'Custom knowledge-base requirements'],
    channels: ['Warm leads from RAG hosted starter', 'Agency partners', 'LinkedIn ops/CS directors'],
    wedge: 'Start with instant-rag-hosted-starter ($149) or live sample (/samples) — never cold-pitch $1,499 blind',
    upsells: ['professional-ai-agent', 'ent-engagement-kickoff'],
    tags: ['startup_smb', 'enterprise_industry', 'chatbot', 'rag', 'support', 'professional'],
  },
  'professional-ai-marketing': {
    icp: 'Growth leads & SMBs wanting an owned lead-capture API, playbook & automation workspace',
    triggers: ['Outgrowing manual outbound', 'Already bought SEO content pack or email sequence'],
    channels: ['Warm upsell from instant marketing SKUs', 'Agency partner referrals'],
    wedge: 'Start with instant-website-audit ($49) + instant-email-sequence ($119) before pitching $1,799',
    upsells: ['professional-saas-mvp', 'ent-engagement-kickoff'],
    tags: ['startup_smb', 'agency_developer', 'marketing', 'leads', 'automation', 'professional'],
  },
  'professional-saas-mvp': {
    icp: 'Non-technical founders & lean product teams shipping a multi-tenant SaaS MVP fast',
    triggers: ['Validated landing/waitlist', 'Looking for starter stack quotes'],
    channels: ['Warm leads from pitch-deck / landing-page buyers', 'Founder communities (value-first)'],
    wedge: 'Start with instant-landing-page ($499) or architecture blueprint preview',
    upsells: ['professional-mobile-app', 'professional-data-pipeline'],
    tags: ['startup_smb', 'saas', 'mvp', 'multi_tenant', 'professional'],
  },
  'professional-investor-package': {
    icp: 'Seed/Series-A founders building a complete investor memo, 36-month model & data room',
    triggers: ['Active fundraising round', 'Already bought instant-pitch-deck'],
    channels: ['Warm upsell from instant-pitch-deck', 'Startup accelerator mentors'],
    wedge: 'Start with instant-pitch-deck ($499) — prove narrative quality first',
    upsells: ['professional-saas-mvp', 'ent-engagement-kickoff'],
    tags: ['startup_smb', 'fundraising', 'investors', 'data_room', 'professional'],
  },
  'professional-ecommerce-store': {
    icp: 'D2C brands, digital-goods sellers & crypto-friendly merchants needing multi-rail storefronts',
    triggers: ['Launching direct storefront to cut marketplace fees', 'Adding BTC direct (-10%) rail'],
    channels: ['Warm leads from dropship/checkout SKUs', 'E-commerce agencies'],
    wedge: 'Start with instant-website-audit ($49) or frontier-checkout-cascade ($249)',
    upsells: ['professional-ai-marketing', 'retail-os'],
    tags: ['ecommerce_retail', 'storefront', 'payments', 'crypto', 'professional'],
  },
  'professional-ai-agent': {
    icp: 'Engineering leaders & AI agencies deploying a custom multi-tool autonomous agent runtime',
    triggers: ['Already using MCP credits or hosted agent starter', 'Replacing brittle zap/script chains'],
    channels: ['Warm upsell from MCP/hosted-agent SKUs', 'Official MCP Registry leads'],
    wedge: 'Test free /api/mcp tools + instant-hosted-agent-starter ($99) first',
    upsells: ['ent-engagement-kickoff', 'professional-data-pipeline'],
    tags: ['agency_developer', 'enterprise_industry', 'agents', 'mcp', 'automation', 'professional'],
  },
  'professional-data-pipeline': {
    icp: 'Data/ops leads & SaaS CTOs consolidating ETL, warehouse SQL & KPI reporting',
    triggers: ['Fragmented spreadsheets/Stripe/analytics exports', 'Hiring first data engineer'],
    channels: ['Data engineering communities', 'Warm SaaS MVP buyers', 'Partner agencies'],
    wedge: 'Sample warehouse SQL schema & KPI catalog preview',
    upsells: ['fintech-os', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'agency_developer', 'data', 'etl', 'analytics', 'professional'],
  },
  'professional-mobile-app': {
    icp: 'Product teams & funded SMBs shipping a cross-platform mobile companion app + push API',
    triggers: ['Web app live with returning users asking for mobile'],
    channels: ['Warm upsell from professional-saas-mvp', 'Product studio partnerships'],
    wedge: 'Architecture & push-API blueprint sample',
    upsells: ['ent-engagement-kickoff'],
    tags: ['startup_smb', 'mobile', 'app', 'api', 'professional'],
  },

  // ── 18 Vertical Industry OS Suites ($2,499–$5,999) ────────────────────────
  'edu-os': {
    icp: 'EdTech founders, bootcamps & online academies building cohort/learning platforms',
    triggers: ['Outgrowing basic LMS plugins', 'Launching paid technical training'],
    channels: ['EdTech founder communities', 'Agency partner bridge', '/samples/industry-os'],
    wedge: 'Public /samples/industry-os + $49 AI-visibility audit of their academy site',
    upsells: ['professional-ai-chatbot', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'edu', 'edtech', 'industry_os'],
  },
  'media-os': {
    icp: 'Digital publishers, newsletter networks & media operators monetizing multi-channel content',
    triggers: ['Adapting to AI-search referral shifts', 'Launching subscription/syndication stack'],
    channels: ['Media-ops LinkedIn', 'Publishing associations', '/samples/industry-os'],
    wedge: 'Free AI-visibility check + /samples/industry-os preview',
    upsells: ['instant-content-autopilot', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'media', 'publishing', 'industry_os'],
  },
  'hospitality-os': {
    icp: 'Boutique hotel groups, short-stay operators & hospitality tech vendors',
    triggers: ['Reducing OTA commission dependency', 'Modernizing direct booking/concierge flow'],
    channels: ['Hospitality tech partners', 'Direct booking consultants', '/samples/industry-os'],
    wedge: 'Free audit of booking/pricing discoverability (ATS/1.0) + sample blueprint',
    upsells: ['instant-rag-hosted-starter', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'hospitality', 'travel', 'industry_os'],
  },
  'agri-os': {
    icp: 'AgriTech startups, co-ops & supply-chain operators digitizing farm/field telemetry',
    triggers: ['Launching sensor/traceability SaaS', 'EU compliance reporting needs'],
    channels: ['AgriTech accelerators', 'System integrator partners', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + scoped discovery brief',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'agri', 'agritech', 'industry_os'],
  },
  'gaming-os': {
    icp: 'Indie studios, live-ops teams & gaming platform builders',
    triggers: ['Pre-launch backend/economy architecture', 'Adding live-ops telemetry'],
    channels: ['Game-dev tech communities', 'Partner studios', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + instant-security-test-brief ($199)',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'gaming', 'liveops', 'industry_os'],
  },
  'realestate-os': {
    icp: 'PropTech platforms, brokerages & property managers scaling listing/lead automation',
    triggers: ['Manual lead qualification', 'Listings invisible to AI search engines'],
    channels: ['PropTech networks', 'Real-estate digital agencies', '/samples/industry-os'],
    wedge: 'Free AI-visibility + ATS/1.0 scan of their listing pages',
    upsells: ['instant-rag-hosted-starter', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'realestate', 'proptech', 'industry_os'],
  },
  'retail-os': {
    icp: 'Multi-channel retail brands & retail-tech vendors unifying catalog, pricing & ops',
    triggers: ['Poor structured Offer data', 'Multi-store inventory/margin complexity'],
    channels: ['Retail tech agencies', 'E-commerce partner networks', '/samples/industry-os'],
    wedge: 'Free AI-visibility + ATS/1.0 scan of product pages',
    upsells: ['professional-ecommerce-store', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'retail', 'ecommerce_retail', 'industry_os'],
  },
  'legaltech-os': {
    icp: 'LegalTech builders, compliance firms & in-house legal-ops teams',
    triggers: ['Document-workflow automation', 'Client intake & evidence-trail modernization'],
    channels: ['LegalTech communities', 'Bar/legal-ops consultants', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + instant-control-evidence ($149)',
    upsells: ['instant-security-program', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'legaltech', 'legal', 'compliance', 'industry_os'],
  },
  'mobility-os': {
    icp: 'Fleet operators, EV/micromobility startups & transport platforms',
    triggers: ['Real-time dispatch/utilization tracking', 'Scaling beyond MVP spreadsheets'],
    channels: ['Mobility accelerators', 'Engineering consultancies', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + scoped architecture brief',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'mobility', 'fleet', 'industry_os'],
  },
  'logistics-os': {
    icp: '3PLs, freight brokers & supply-chain SaaS builders',
    triggers: ['Shipment visibility gaps', 'Manual customs/invoice workflows'],
    channels: ['Supply-chain integrator partners', 'Logistics tech LinkedIn', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + $49 website/portal audit',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'logistics', 'supply_chain', 'industry_os'],
  },
  'climate-os': {
    icp: 'ClimateTech startups, carbon-accounting platforms & sustainability teams',
    triggers: ['Building MRV/emissions dashboards', 'CSRD/ESG reporting prep'],
    channels: ['ClimateTech networks', 'ESG advisory partners', '/samples/industry-os'],
    wedge: 'frontier-carbon-checkout ($39) + /samples/industry-os preview',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'climate', 'esg', 'carbon', 'industry_os'],
  },
  'manufacturing-os': {
    icp: 'Industrial OEMs, smart-factory startups & manufacturing IT teams',
    triggers: ['OEE/downtime tracking projects', 'Legacy ERP integration modernization'],
    channels: ['Industrial SI partners', 'Manufacturing tech LinkedIn', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + instant-endpoint-ledger ($79)',
    upsells: ['instant-security-program', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'manufacturing', 'industrial', 'industry_os'],
  },
  'energy-os': {
    icp: 'Energy traders, grid-flexibility startups & utility software teams',
    triggers: ['Telemetry/metering data growth', 'Carbon/settlement workflow automation'],
    channels: ['Energy-tech accelerators', 'Utility SI partners', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + scoped architecture brief',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'energy', 'utility', 'industry_os'],
  },
  'fintech-os': {
    icp: 'Fintech startups, payment platforms & embedded-finance engineering teams',
    triggers: ['Double-entry ledger architecture build', 'KYC/AML webhook standardization'],
    channels: ['Fintech builder communities', 'Payment consultancies', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + instant-control-evidence ($149) — never cold-pitch $4,999',
    upsells: ['security-os', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'fintech', 'payments', 'compliance', 'industry_os'],
  },
  'health-os': {
    icp: 'HealthTech startups, digital clinics & medical-ops software teams',
    triggers: ['Patient-intake/workflow digitization', 'HIPAA/GDPR evidence prep'],
    channels: ['HealthTech accelerators', 'Compliance partners', '/samples/industry-os'],
    wedge: 'instant-control-evidence ($149) + /samples/industry-os preview',
    upsells: ['instant-security-program', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'health', 'healthtech', 'hipaa', 'industry_os'],
  },
  'security-os': {
    icp: 'MSSPs, cybersecurity startups & internal security-engineering teams',
    triggers: ['Productizing security posture tooling', 'Consolidating NIS2/DORA/OWASP workflows'],
    channels: ['MSSP partner networks', 'DevSecOps communities', '/samples/industry-os'],
    wedge: 'instant-security-program ($349) + /samples/industry-os preview',
    upsells: ['ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'security', 'cybersecurity', 'compliance', 'industry_os'],
  },
  'biotech-os': {
    icp: 'BioTech R&D startups, CROs & lab-informatics teams',
    triggers: ['Pipeline traceability & audit-log requirements', 'Scaling data workflows'],
    channels: ['BioTech accelerators', 'Research SI partners', '/samples/industry-os'],
    wedge: '/samples/industry-os preview + instant-control-evidence ($149)',
    upsells: ['professional-data-pipeline', 'ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'biotech', 'life_sciences', 'industry_os'],
  },
  'govtech-os': {
    icp: 'GovTech vendors, civic-tech studios & public-sector integrators',
    triggers: ['Tender/NIS2 compliance architecture', 'Audit-ready digital service delivery'],
    channels: ['Authorized public-sector prime contractors', '/enterprise-pilot'],
    wedge: 'Honest /enterprise-pilot sheet + /samples/industry-os preview (via prime/agency)',
    upsells: ['ent-engagement-kickoff'],
    tags: ['enterprise_industry', 'govtech', 'public_sector', 'compliance', 'industry_os'],
  },

  // ── Enterprise Kickoff ────────────────────────────────────────────────────
  'ent-engagement-kickoff': {
    icp: 'Enterprise buyers & large agencies running a 20-domain, 90-day pilot ($2,500 credited 100%)',
    triggers: ['Inbound /enterprise request', '3+ agency/audit engagements completed', 'Procurement review'],
    channels: ['Approved agency/platform bridge', '/enterprise-pilot (honest ERP/1.0 sheet)', 'Warm referrals'],
    wedge: 'Honest /enterprise-pilot sheet + /samples/enterprise-sandbox (zero cold-pitch theatre)',
    upsells: ['instant-agency-audit-50', 'instant-dfy-fix-scale'],
    tags: ['enterprise_industry', 'enterprise', 'pilot', 'sandbox', 'sow'],
  },
};

function enrichSku(item) {
  const meta = SKU_GTM_MAP[item.id] || {
    icp: 'Founders & operators evaluating autonomous workflows',
    triggers: ['Active pain matching service description'],
    channels: ['Free scan / public catalog / warm inbound'],
    wedge: `Preview & checkout at ${DOMAIN}/services`,
    upsells: ['instant-website-audit-monitor'],
    tags: [item.tier || 'general'],
  };
  const listUsd = round2(item.priceUsd);
  const btcUsd = item.priceBtcPayUsd != null
    ? round2(item.priceBtcPayUsd)
    : round2(listUsd * (1 - BTC_DISCOUNT_PCT / 100));
  return {
    id: item.id,
    title: item.title,
    tier: item.tier,
    billing: item.billing || 'one-time',
    priceListUsd: listUsd,
    priceBtcUsd: btcUsd,
    btcDiscountPct: BTC_DISCOUNT_PCT,
    checkoutUrl: `${DOMAIN}${item.ctaHref || ('/checkout/?plan=' + item.id)}`,
    sampleUrl: item.sampleUrl ? `${DOMAIN}${item.sampleUrl}` : null,
    icp: meta.icp,
    triggers: meta.triggers,
    channels: meta.channels,
    entryWedge: meta.wedge,
    upsells: meta.upsells,
    tags: meta.tags,
    coldPitchAllowed: listUsd < 1000,
    coldPitchRule: listUsd < 1000
      ? 'Lead with free proof/preview before sharing checkout link; follow channel rules (no spam).'
      : 'Do NOT cold-pitch directly. Route via entry wedge, approved agency bridge, or warm pilot (/enterprise-pilot).',
  };
}

function getCatalogMatrix() {
  const shelf = getShelf();
  const entries = shelf.map(enrichSku);
  const missingMappings = shelf.filter((s) => !SKU_GTM_MAP[s.id]).map((s) => s.id);
  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(entries.map((e) => ({ id: e.id, priceListUsd: e.priceListUsd, tags: e.tags }))))
    .digest('hex');
  return {
    ok: true,
    protocol: PROTOCOL,
    totalSkus: entries.length,
    mappedCount: entries.length - missingMappings.length,
    missingMappings,
    matrixDigest: digest,
    honestyContract: {
      zeroFabricatedClients: true,
      noGuaranteedOutcomes: true,
      noAutomatedSpam: true,
      btcDiscountPct: BTC_DISCOUNT_PCT,
    },
    products: entries,
  };
}

function getProductGtm(serviceId) {
  const id = String(serviceId || '').trim();
  const item = getShelf().find((s) => s.id === id);
  if (!item) return null;
  return {
    ok: true,
    protocol: PROTOCOL,
    product: enrichSku(item),
  };
}

function evaluatePitchReadiness(product, { warmLead = false, hasProof = false, viaAgencyBridge = false } = {}) {
  const blockers = [];
  if (product.priceListUsd >= 1000 && !warmLead && !viaAgencyBridge) {
    blockers.push('HIGH_TICKET_COLD_PITCH_BLOCKED: Lead with entry wedge or agency/pilot bridge first.');
  }
  if (!hasProof) {
    blockers.push('PROOF_BEFORE_PAY_MISSING: Attach a live free scan, /samples link, or tailored preview before pitching.');
  }
  return {
    readyToSend: blockers.length === 0,
    requiresHumanApproval: true,
    neverAutoSend: true,
    blockers,
  };
}

function buildOutreachBrief(product, { prospectName, company, domain, blockers = [] } = {}) {
  const who = prospectName ? `Hi ${prospectName},` : 'Hi,';
  const org = company || domain || 'your team';
  const blockerLine = blockers.length
    ? `A quick deterministic check on ${domain || org} flagged: ${blockers.slice(0, 3).join(', ')}.`
    : `Looking at ${org}, ${product.triggers[0] ? product.triggers[0].toLowerCase() : 'this workflow'} stood out.`;
  const proofRef = product.sampleUrl || `${DOMAIN}/samples`;
  return {
    subject: `${product.title} — quick proof note for ${org}`,
    draftText: [
      who,
      '',
      blockerLine,
      `We built ${product.title} for ${product.icp.toLowerCase()}.`,
      `Before any payment, start with the proof: ${product.entryWedge} (${proofRef}).`,
      `Transparent pricing: $${product.priceListUsd} list (or $${product.priceBtcUsd} direct BTC, -${BTC_DISCOUNT_PCT}%). File delivery is $0; no ranking, traffic, citation, or revenue guarantees are claimed.`,
      '',
      `Checkout when ready: ${product.checkoutUrl}`,
    ].join('\n'),
    requiresHumanReview: true,
    note: 'Draft only — never auto-sent. Respect channel rules and opt-outs.',
  };
}

function matchBuyerToProducts(input = {}) {
  const persona = String(input.persona || '').trim().toLowerCase();
  const industry = String(input.industry || '').trim().toLowerCase();
  const goal = String(input.goal || '').trim().toLowerCase();
  const budgetUsd = input.budgetUsd != null && Number.isFinite(Number(input.budgetUsd)) ? Number(input.budgetUsd) : null;
  const atsBlockers = Array.isArray(input.blockers)
    ? input.blockers.map((b) => String(typeof b === 'string' ? b : (b && b.code) || '').trim()).filter(Boolean)
    : [];
  const limit = Math.max(1, Math.min(12, Number(input.limit || 5) || 5));

  const queryTokens = new Set(
    [persona, industry, ...atsBlockers, ...goal.split(/[^a-z0-9_]+/i)]
      .map((t) => String(t || '').trim().toLowerCase())
      .filter((t) => t.length >= 2)
  );

  const matrix = getCatalogMatrix();
  const scored = matrix.products.map((p) => {
    let score = 0;
    const reasons = [];
    const tagSet = new Set(p.tags.map((t) => t.toLowerCase()));
    const haystack = `${p.id} ${p.title} ${p.icp} ${p.triggers.join(' ')}`.toLowerCase();

    for (const tok of queryTokens) {
      if (tagSet.has(tok)) {
        score += (tok === tok.toLowerCase() && atsBlockers.some((b) => b.toLowerCase() === tok)) ? 22 : 16;
        reasons.push(`tag:${tok}`);
      } else if (haystack.includes(tok)) {
        score += 6;
        reasons.push(`text:${tok}`);
      }
    }
    if (budgetUsd != null) {
      if (p.priceListUsd <= budgetUsd) {
        score += 10;
        reasons.push('within_budget');
      } else if (p.priceBtcUsd <= budgetUsd) {
        score += 6;
        reasons.push('within_btc_budget');
      } else {
        score -= 8;
      }
    }
    return { product: p, score, reasons };
  });

  scored.sort((a, b) => (b.score - a.score) || (a.product.priceListUsd - b.product.priceListUsd));
  let picks = scored.filter((x) => x.score > 0).slice(0, limit);
  if (picks.length === 0) {
    // Honest Proof-Before-Pay default when no signals matched.
    const fallback = scored.find((x) => x.product.id === 'instant-website-audit') || scored[0];
    picks = fallback ? [{ product: fallback.product, score: 1, reasons: ['default_proof_before_pay_entry'] }] : [];
  }

  const top = picks[0] ? picks[0].product : null;
  const recommendations = picks.map((x) => ({
    ...x.product,
    matchScore: x.score,
    matchReasons: Array.from(new Set(x.reasons)),
    pitchReadiness: evaluatePitchReadiness(x.product, {
      warmLead: Boolean(input.warmLead),
      hasProof: Boolean(input.hasProof || atsBlockers.length > 0),
      viaAgencyBridge: Boolean(input.viaAgencyBridge),
    }),
  }));

  return {
    ok: true,
    protocol: PROTOCOL,
    matchedCount: recommendations.length,
    inputSignals: {
      persona: persona || null,
      industry: industry || null,
      budgetUsd,
      blockers: atsBlockers,
    },
    recommendations,
    outreachBrief: top
      ? buildOutreachBrief(top, {
          prospectName: input.prospectName,
          company: input.company,
          domain: input.domain,
          blockers: atsBlockers,
        })
      : null,
  };
}

function getStatus() {
  const shelf = getShelf();
  const mappedCount = shelf.filter((s) => Boolean(SKU_GTM_MAP[s.id])).length;
  return {
    ok: true,
    module: 'gtm-precision-router',
    protocol: PROTOCOL,
    shelfCount: shelf.length,
    mappedCount,
    coveragePct: shelf.length ? round2((mappedCount / shelf.length) * 100) : 0,
  };
}

module.exports = {
  PROTOCOL,
  SKU_GTM_MAP,
  getCatalogMatrix,
  getProductGtm,
  matchBuyerToProducts,
  evaluatePitchReadiness,
  getStatus,
};
