// commerce/instant-catalog.js
// Curated instant, security-engineering, and professional build catalog.
// Every product has typed inputs validated on checkout and pairs with live
// ASPE/1.0 workspace activation + complete end-to-end deliverables.
//
// Exports: byId(id), publicView(), all()

const SEED = [
  // ---------- INSTANT (10) — end-to-end deliverables & live ASPE workspace in minutes ----------
  {
    id: 'instant-website-audit',
    title: 'Instant Website SEO, AI-Search & Security Audit',
    tier: 'instant',
    priceUSD: 49,
    deliveryMinutes: 5,
    description: 'Live HTTP crawl and technical diagnostic of your website covering SEO metadata, canonical/H1 structure, HSTS/CSP security headers, and AI-search readiness — delivered with a ready-to-deploy /llms.txt, AI robots.txt, JSON-LD fix pack, 30-day roadmap, and weekly ASPE regression monitor.',
    inputs: [
      { key: 'url', label: 'Website URL', required: true, type: 'url' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-website-audit-monitor',
    title: 'Website Audit Monthly Monitor',
    tier: 'instant',
    priceUSD: 49,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'First drift report + monitor enrollment in ~5 min · weekly re-audits',
    description: 'Weekly re-audit and drift monitor for one website: the 12-check SEO, AI-search and security audit re-run every week, four-engine status (ChatGPT Search, Perplexity, Claude Search, Google Gemini), score and gap drift versus the previous dated scan, and alerts on score drop, engine blocked, or signal lost. First report and enrollment record delivered immediately after payment; weekly runs are executed by the autonomous monitor scheduler (MONSCHED/1.0), labelled honestly in the deliverable, and cached results are never presented as fresh. Resolved gaps earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . $49/month, cancel any time.',
    inputs: [
      { key: 'domain', label: 'Website domain to monitor', required: true, type: 'url' },
      { key: 'alertThreshold', label: 'Score-drop alert threshold in points (optional, default 10)', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-logo-kit',
    title: 'Complete Brand Identity & Vector Logo Suite',
    tier: 'instant',
    priceUSD: 99,
    deliveryMinutes: 10,
    description: 'Complete launch-ready visual identity tailored to your brand and industry: 4 scalable vector SVG assets (light wordmark, dark wordmark, geometric monogram, 32x32 favicon), WCAG-checked palette with CSS design tokens, positioning, 5 taglines, voice guidelines, and 8 naming variations.',
    inputs: [
      { key: 'brandName', label: 'Brand Name', required: true, type: 'text' },
      { key: 'industry', label: 'Industry', required: true, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-pitch-deck',
    title: 'Interactive 12-Slide Investor Pitch Deck (HTML5 + PDF)',
    tier: 'instant',
    priceUSD: 499,
    deliveryMinutes: 8,
    description: 'Self-contained, interactive 12-slide HTML5 investor presentation built from your brief with keyboard navigation, print-to-PDF export styling, and slide-by-slide speaker notes covering Problem, Solution, Market Sizing Framework, Product, Business Model, GTM, Competition, Traction, Roadmap, Team, Financials, and Ask.',
    inputs: [
      { key: 'idea', label: 'Startup Idea (1 paragraph)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-seo-content-pack',
    title: 'Publish-Ready SEO, AEO & AI-Search Content Pack',
    tier: 'instant',
    priceUSD: 79,
    deliveryMinutes: 12,
    description: 'Complete organic acquisition package tailored to your niche and keywords: primary and long-tail keyword cluster, click-optimized Title and Meta Description, structured 1,100+ word SEO/AEO pillar guide with FAQ block, copy-paste Schema.org Article JSON-LD, and internal-linking blueprint.',
    inputs: [
      { key: 'niche', label: 'Niche / Industry', required: true, type: 'text' },
      { key: 'keywords', label: 'Target keywords (comma-separated)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-landing-page',
    title: 'Conversion-Engineered Landing Page (Responsive HTML5 + CSS)',
    tier: 'instant',
    priceUSD: 499,
    deliveryMinutes: 15,
    description: 'Production-ready, mobile-responsive HTML5 landing page engineered from your offer brief: high-contrast Hero, benefits grid, interactive FAQ accordion, conversion CTA, OpenGraph tags, and Schema.org JSON-LD — ready to deploy immediately on Vercel, Netlify, Cloudflare Pages, or Nginx.',
    inputs: [
      { key: 'productName', label: 'Product / Service Name', required: true, type: 'text' },
      { key: 'valueProp', label: 'Value proposition (1–2 sentences)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-brand-voice',
    title: 'Brand Voice, Messaging Playbook & Copy-Linter System',
    tier: 'instant',
    priceUSD: 129,
    deliveryMinutes: 10,
    description: 'Complete messaging system aligned to your target audience: 4 core tone pillars, Before/After copy rewrites, channel adaptation rules (Web, Email, Social), ready-to-use hero headlines, elevator pitches, CTAs, and a machine-readable JSON copy-linter ruleset with live ASPE workspace.',
    inputs: [
      { key: 'brandName', label: 'Brand Name', required: true, type: 'text' },
      { key: 'audience', label: 'Target audience', required: true, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-social-media-kit',
    title: '14-Day Multi-Platform Social Media Campaign & Visual Kit',
    tier: 'instant',
    priceUSD: 89,
    deliveryMinutes: 12,
    description: 'Two full weeks of ready-to-publish social growth content tailored to your brand and channels: 14 platform-adapted posts across LinkedIn, X, and Instagram (hooks, full captions, CTAs, targeted hashtags), structured publishing calendar, and 3 customizable 1200x630 SVG social quote cards.',
    inputs: [
      { key: 'brand', label: 'Brand / Company', required: true, type: 'text' },
      { key: 'channels', label: 'Primary channels', required: true, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-email-sequence',
    title: '5-Email Lifecycle Onboarding & Conversion Sequence',
    tier: 'instant',
    priceUSD: 119,
    deliveryMinutes: 12,
    description: 'Complete 5-part automated lifecycle email campaign built for your product and conversion goal: A/B subject lines, preview text, full persuasive email copy, exact day-by-day send timing, clear CTAs, and a ready-to-import JSON drip payload for Resend, Make, or Zapier.',
    inputs: [
      { key: 'product', label: 'Product description', required: true, type: 'textarea' },
      { key: 'goal', label: 'Primary goal (activation, upsell, retention…)', required: true, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-product-naming',
    title: 'Strategic Product Naming & Positioning Sprint',
    tier: 'instant',
    priceUSD: 59,
    deliveryMinutes: 8,
    description: 'Eight phonetically distinct, brandable product names engineered across 4 strategic naming tracks from your concept, paired with a sharp positioning framework, 5 taglines, direct RDAP domain-lookup links, and a trademark selection scorecard.',
    inputs: [
      { key: 'concept', label: 'Concept (1 paragraph)', required: true, type: 'textarea' },
      { key: 'tlds', label: 'Preferred TLDs', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-resume-makeover',
    title: 'ATS-Optimized Resume & LinkedIn Profile Makeover',
    tier: 'instant',
    priceUSD: 39,
    deliveryMinutes: 10,
    description: 'Complete career upgrade tailored to your target role while preserving 100% of your verified work history: clean ATS-ready Markdown resume, print-to-PDF HTML resume template, 3 recruiter-searchable LinkedIn headlines, and a high-clarity LinkedIn About section.',
    inputs: [
      { key: 'currentResume', label: 'Current resume text', required: true, type: 'textarea' },
      { key: 'targetRole', label: 'Target role / industry', required: true, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },

  // ---------- SECURITY ENGINEERING DESK (7) — real governance, compliance & SRE kits ----------
  {
    id: 'instant-endpoint-ledger',
    title: 'Endpoint Asset & Patch Governance Ledger',
    tier: 'instant',
    priceUSD: 79,
    deliveryMinutes: 5,
    description: 'Structured endpoint inventory and patch-SLA tracker built from your named assets: Markdown governance table, import-ready CSV ledger, critical/high patch SLAs, non-intrusive local Linux/macOS update audit commands, and live ASPE security workspace.',
    inputs: [
      { key: 'orgName', label: 'Organization', required: false, type: 'text' },
      { key: 'assets', label: 'Assets, separated by semicolons', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-control-evidence',
    title: 'NIS2, DORA, HIPAA, CMMC & PCI DSS Compliance Evidence Suite',
    tier: 'instant',
    priceUSD: 149,
    deliveryMinutes: 8,
    description: 'Audit-ready compliance evidence matrix mapping NIS2, DORA, HIPAA, CMMC, and PCI DSS articles directly to exact engineering artifacts, control owners, and sign-off status — accelerating audit readiness alongside your live ASPE evidence workspace (external certification remains separate).',
    inputs: [
      { key: 'orgName', label: 'Organization', required: false, type: 'text' },
      { key: 'frameworks', label: 'Frameworks to include', required: false, type: 'text' },
      { key: 'scopeNote', label: 'Scope note', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-network-partition',
    title: 'Zero-Trust Network Segmentation & Firewall Policy Blueprint',
    tier: 'instant',
    priceUSD: 129,
    deliveryMinutes: 8,
    description: 'Complete 4-zone Zero-Trust architecture (Edge DMZ, Applications, Private Data Plane, Bastion Management) mapping every system you name to explicit ingress/egress allowlists plus a declarative YAML firewall policy ready for Terraform, cloud security groups, or iptables review.',
    inputs: [
      { key: 'sites', label: 'Sites', required: false, type: 'text' },
      { key: 'systems', label: 'Systems, separated by semicolons', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-security-test-brief',
    title: 'Penetration Test Rules of Engagement & Scope Brief (OWASP/PTES)',
    tier: 'instant',
    priceUSD: 199,
    deliveryMinutes: 10,
    description: 'Complete authorization and Rules-of-Engagement package for safe, compliant security assessments: exact in-scope/out-of-scope boundaries, rate-limit and safety constraints, maintenance windows, and CVSS v3.1 finding report templates (non-intrusive preparation; zero exploit payloads).',
    inputs: [
      { key: 'targets', label: 'In-scope names, separated by semicolons', required: false, type: 'textarea' },
      { key: 'window', label: 'Window', required: false, type: 'text' },
      { key: 'constraints', label: 'Constraints', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-operations-watch',
    title: '24/7 Operations Watch, Alert Rules & First-Hour Runbook',
    tier: 'instant',
    priceUSD: 99,
    deliveryMinutes: 6,
    description: 'Actionable SRE and security monitoring suite: minute-by-minute first-hour incident triage checklist, escalation contact roster, ready-to-deploy Prometheus/Alertmanager YAML rules for 5xx spikes and memory pressure, and live ASPE operations watchdog workspace.',
    inputs: [
      { key: 'orgName', label: 'Organization', required: false, type: 'text' },
      { key: 'hours', label: 'Hours', required: false, type: 'text' },
      { key: 'contacts', label: 'Contacts', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-incident-clock',
    title: 'NIST & NIS2 24h/72h Incident Response Timeline & Evidence Log',
    tier: 'instant',
    priceUSD: 69,
    deliveryMinutes: 5,
    description: 'Structured NIST SP 800-61 and NIS2/GDPR 24h/72h incident-response command log: UTC timeline ledger, SHA-256 evidence preservation checklist, stakeholder notification tracker, and live ASPE cryptographic incident ledger.',
    inputs: [
      { key: 'orgName', label: 'Organization', required: false, type: 'text' },
      { key: 'whatHappened', label: 'What happened', required: false, type: 'textarea' },
      { key: 'contacts', label: 'Who should be named', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },
  {
    id: 'instant-security-program',
    title: 'Complete Enterprise Security Engineering Suite (All 6 Packs)',
    tier: 'instant',
    priceUSD: 349,
    deliveryMinutes: 12,
    description: 'Unified cybersecurity governance and engineering bundle combining all 6 operational kits — Endpoint Ledger, Compliance Evidence Matrix, Zero-Trust Network Policy, OWASP Test Brief, 24/7 Operations Watch, and Incident Clock — unified around your estate at 50%+ bundle savings with live ASPE SOC workspace.',
    inputs: [
      { key: 'orgName', label: 'Organization', required: false, type: 'text' },
      { key: 'estate', label: 'Systems, separated by semicolons', required: false, type: 'textarea' },
      { key: 'frameworks', label: 'Frameworks to include', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: false, type: 'email' }
    ]
  },


  // ---------- MONEY SERVICES (9) — audit-adjacent recurring + DFY (PR-A) ----------
  {
    id: 'instant-agency-audit-5',
    title: 'Agency White-Label Audit + Monitor — 5 Client Sites',
    tier: 'instant',
    priceUSD: 149,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'White-label bundle + monitor enrollment in ~5 min · weekly re-scans',
    description: 'White-label AI-search audit + monitor for agencies: your agency name, logo and brand color on client-ready audit reports for up to 5 client sites, weekly re-scans with the 12-check engine, permanent report per client, and score-drop / engine-blocked alerts. $149/month, cancel any time. First bundle and enrollment record delivered immediately after payment. Fixed gaps earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify .',
    inputs: [
      { key: 'agencyName', label: 'Agency name (shown on client reports)', required: true, type: 'text' },
      { key: 'logoUrl', label: 'Logo URL (https, optional)', required: false, type: 'url' },
      { key: 'brandColor', label: 'Brand color (e.g. #2563eb)', required: false, type: 'text' },
      { key: 'clientDomains', label: 'Client domains (comma-separated, up to 5)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-agency-audit-20',
    title: 'Agency White-Label Audit + Monitor — 20 Client Sites',
    tier: 'instant',
    priceUSD: 299,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'White-label bundle + monitor enrollment in ~5 min · weekly re-scans',
    description: 'White-label AI-search audit + monitor for agencies: your agency name, logo and brand color on client-ready audit reports for up to 20 client sites, weekly re-scans with the 12-check engine, permanent report per client, and score-drop / engine-blocked alerts. $299/month, cancel any time. First bundle and enrollment record delivered immediately after payment. Fixed gaps earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify .',
    inputs: [
      { key: 'agencyName', label: 'Agency name (shown on client reports)', required: true, type: 'text' },
      { key: 'logoUrl', label: 'Logo URL (https, optional)', required: false, type: 'url' },
      { key: 'brandColor', label: 'Brand color (e.g. #2563eb)', required: false, type: 'text' },
      { key: 'clientDomains', label: 'Client domains (comma-separated, up to 20)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-agency-audit-50',
    title: 'Agency White-Label Audit + Monitor — 50 Client Sites',
    tier: 'instant',
    priceUSD: 499,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'White-label bundle + monitor enrollment in ~5 min · weekly re-scans',
    description: 'White-label AI-search audit + monitor for agencies: your agency name, logo and brand color on client-ready audit reports for up to 50 client sites, weekly re-scans with the 12-check engine, permanent report per client, and score-drop / engine-blocked alerts. $499/month, cancel any time. First bundle and enrollment record delivered immediately after payment. Fixed gaps earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify .',
    inputs: [
      { key: 'agencyName', label: 'Agency name (shown on client reports)', required: true, type: 'text' },
      { key: 'logoUrl', label: 'Logo URL (https, optional)', required: false, type: 'url' },
      { key: 'brandColor', label: 'Brand color (e.g. #2563eb)', required: false, type: 'text' },
      { key: 'clientDomains', label: 'Client domains (comma-separated, up to 50)', required: true, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-dfy-fix-starter',
    title: 'Done-For-You AI-Search Fix Implementation — Starter',
    tier: 'instant',
    priceUSD: 299,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    when: 'Implementation pack in ~5 min · founding-assisted verification review',
    description: 'Done-for-you fix implementation for one site (up to 5 audit gaps): exact ready-to-publish files and snippets for the gaps your audit found — /llms.txt, AI-crawler robots.txt, Schema.org JSON-LD, security headers, sitemap — plus a verification rescan, founding-assisted review of the result, and Signed Proof-of-Fix Receipts (Ed25519, POF/1.0) for gaps that flip FAIL to PASS, publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . No credentials are ever requested and we do not access your site: you publish via file upload, CMS, repo PR, or hosting panel. $299 one-time.',
    inputs: [
      { key: 'domain', label: 'Domain to fix', required: true, type: 'url' },
      { key: 'handoffMethod', label: 'Handoff method (file upload / CMS / repo PR / hosting panel — never passwords)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-dfy-fix-growth',
    title: 'Done-For-You AI-Search Fix Implementation — Growth',
    tier: 'instant',
    priceUSD: 599,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    when: 'Implementation pack in ~5 min · founding-assisted verification review',
    description: 'Done-for-you fix implementation for one site (up to 12 audit gaps incl. templates): exact ready-to-publish files and snippets for the gaps your audit found — /llms.txt, AI-crawler robots.txt, Schema.org JSON-LD, security headers, sitemap — plus a verification rescan, founding-assisted review of the result, and Signed Proof-of-Fix Receipts (Ed25519, POF/1.0) for gaps that flip FAIL to PASS, publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . No credentials are ever requested and we do not access your site: you publish via file upload, CMS, repo PR, or hosting panel. $599 one-time.',
    inputs: [
      { key: 'domain', label: 'Domain to fix', required: true, type: 'url' },
      { key: 'handoffMethod', label: 'Handoff method (file upload / CMS / repo PR / hosting panel — never passwords)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-dfy-fix-scale',
    title: 'Done-For-You AI-Search Fix Implementation — Scale',
    tier: 'instant',
    priceUSD: 999,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    when: 'Implementation pack in ~5 min · founding-assisted verification review',
    description: 'Done-for-you fix implementation for one site (all audit gaps + multi-template rollout): exact ready-to-publish files and snippets for the gaps your audit found — /llms.txt, AI-crawler robots.txt, Schema.org JSON-LD, security headers, sitemap — plus a verification rescan, founding-assisted review of the result, and Signed Proof-of-Fix Receipts (Ed25519, POF/1.0) for gaps that flip FAIL to PASS, publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . No credentials are ever requested and we do not access your site: you publish via file upload, CMS, repo PR, or hosting panel. $999 one-time.',
    inputs: [
      { key: 'domain', label: 'Domain to fix', required: true, type: 'url' },
      { key: 'handoffMethod', label: 'Handoff method (file upload / CMS / repo PR / hosting panel — never passwords)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-citation-monitor-starter',
    title: 'AI Citation & Competitor Monitor — Starter',
    tier: 'instant',
    priceUSD: 99,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'First report + monitor enrollment in ~5 min · weekly reports',
    description: 'Weekly AI citation-readiness and competitor monitor: up to 10 tracked queries/topics and 3 competitors, four-engine status (ChatGPT Search, Perplexity, Claude Search, Google Gemini), competitor duel table from dated scans, and alerts on score drop, engine blocked, or a competitor overtaking you. Measured readiness signals only — actual AI citations are labelled not measured, never fabricated. Resolved alerts earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . $99/month, cancel any time.',
    inputs: [
      { key: 'domain', label: 'Your domain', required: true, type: 'url' },
      { key: 'trackedQueries', label: 'Tracked queries/topics (comma-separated, up to 10)', required: true, type: 'textarea' },
      { key: 'competitors', label: 'Competitor domains (comma-separated, up to 3)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-citation-monitor-growth',
    title: 'AI Citation & Competitor Monitor — Growth',
    tier: 'instant',
    priceUSD: 149,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'First report + monitor enrollment in ~5 min · weekly reports',
    description: 'Weekly AI citation-readiness and competitor monitor: up to 30 tracked queries/topics and 5 competitors, four-engine status (ChatGPT Search, Perplexity, Claude Search, Google Gemini), competitor duel table from dated scans, and alerts on score drop, engine blocked, or a competitor overtaking you. Measured readiness signals only — actual AI citations are labelled not measured, never fabricated. Resolved alerts earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . $149/month, cancel any time.',
    inputs: [
      { key: 'domain', label: 'Your domain', required: true, type: 'url' },
      { key: 'trackedQueries', label: 'Tracked queries/topics (comma-separated, up to 30)', required: true, type: 'textarea' },
      { key: 'competitors', label: 'Competitor domains (comma-separated, up to 5)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-citation-monitor-scale',
    title: 'AI Citation & Competitor Monitor — Scale',
    tier: 'instant',
    priceUSD: 249,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'First report + monitor enrollment in ~5 min · weekly reports',
    description: 'Weekly AI citation-readiness and competitor monitor: up to 75 tracked queries/topics and 10 competitors, four-engine status (ChatGPT Search, Perplexity, Claude Search, Google Gemini), competitor duel table from dated scans, and alerts on score drop, engine blocked, or a competitor overtaking you. Measured readiness signals only — actual AI citations are labelled not measured, never fabricated. Resolved alerts earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0), publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify . $249/month, cancel any time.',
    inputs: [
      { key: 'domain', label: 'Your domain', required: true, type: 'url' },
      { key: 'trackedQueries', label: 'Tracked queries/topics (comma-separated, up to 75)', required: true, type: 'textarea' },
      { key: 'competitors', label: 'Competitor domains (comma-separated, up to 10)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },

  // ---------- MONEY SERVICES B (12) — hosted runtime, RAG hosting, brand monitor, MCP credits (PR-B) ----------
  {
    id: 'instant-hosted-agent-starter',
    title: 'Hosted Agent Runtime — Starter',
    tier: 'instant',
    priceUSD: 99,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Runtime workspace config + enrollment in ~5 min · founding-assisted runs',
    description: 'Hosted agent runtime workspace for 1 agent and up to 100 runs/month: runtime workspace config with tool allowlist, usage limits, run-log structure and status instructions issued immediately. Execution is founding-assisted and operator-reviewed, labelled honestly in the deliverable. $99/month, cancel any time.',
    inputs: [
      { key: 'agentName', label: 'Agent name', required: true, type: 'text' },
      { key: 'useCase', label: 'Agent job / use case', required: true, type: 'textarea' },
      { key: 'toolsAllowlist', label: 'Allowed tools (comma-separated)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-hosted-agent-growth',
    title: 'Hosted Agent Runtime — Growth',
    tier: 'instant',
    priceUSD: 299,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Runtime workspace config + enrollment in ~5 min · founding-assisted runs',
    description: 'Hosted agent runtime workspace for up to 5 agents and 1,000 runs/month: runtime workspace config with tool allowlist, usage limits, run-log structure and status instructions issued immediately. Execution is founding-assisted and operator-reviewed, labelled honestly in the deliverable. $299/month, cancel any time.',
    inputs: [
      { key: 'agentName', label: 'Agent name', required: true, type: 'text' },
      { key: 'useCase', label: 'Agent job / use case', required: true, type: 'textarea' },
      { key: 'toolsAllowlist', label: 'Allowed tools (comma-separated)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-hosted-agent-scale',
    title: 'Hosted Agent Runtime — Scale',
    tier: 'instant',
    priceUSD: 999,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Runtime workspace config + enrollment in ~5 min · founding-assisted runs',
    description: 'Hosted agent runtime workspace for up to 25 agents and 10,000 runs/month: runtime workspace config with tool allowlist, usage limits, run-log structure and status instructions issued immediately. Execution is founding-assisted and operator-reviewed, labelled honestly in the deliverable. $999/month, cancel any time.',
    inputs: [
      { key: 'agentName', label: 'Agent name', required: true, type: 'text' },
      { key: 'useCase', label: 'Agent job / use case', required: true, type: 'textarea' },
      { key: 'toolsAllowlist', label: 'Allowed tools (comma-separated)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-rag-hosted-starter',
    title: 'RAG Chatbot Hosted — Starter',
    tier: 'instant',
    priceUSD: 149,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Corpus intake + eval structure in ~5 min · monthly refresh',
    description: 'Hosted add-on to the $1,499 RAG Chatbot setup: corpus hosting for up to 500 pages with monthly refresh, dated change manifest, and an eval report with citations and unanswered questions measured on your real corpus. No secrets in intake — public docs URLs only. $149/month, cancel any time.',
    inputs: [
      { key: 'corpusSource', label: 'Corpus source (public docs URL or sitemap — no secrets)', required: true, type: 'url' },
      { key: 'evalQuestions', label: 'Eval questions (comma-separated)', required: false, type: 'textarea' },
      { key: 'refreshCadence', label: 'Refresh cadence note (optional)', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-rag-hosted-growth',
    title: 'RAG Chatbot Hosted — Growth',
    tier: 'instant',
    priceUSD: 299,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Corpus intake + eval structure in ~5 min · weekly refresh',
    description: 'Hosted add-on to the $1,499 RAG Chatbot setup: corpus hosting for up to 2,500 pages with weekly refresh, dated change manifest, and an eval report with citations and unanswered questions measured on your real corpus. No secrets in intake — public docs URLs only. $299/month, cancel any time.',
    inputs: [
      { key: 'corpusSource', label: 'Corpus source (public docs URL or sitemap — no secrets)', required: true, type: 'url' },
      { key: 'evalQuestions', label: 'Eval questions (comma-separated)', required: false, type: 'textarea' },
      { key: 'refreshCadence', label: 'Refresh cadence note (optional)', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-rag-hosted-scale',
    title: 'RAG Chatbot Hosted — Scale',
    tier: 'instant',
    priceUSD: 499,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Corpus intake + eval structure in ~5 min · daily refresh',
    description: 'Hosted add-on to the $1,499 RAG Chatbot setup: corpus hosting for up to 10,000 pages with daily refresh, dated change manifest, and an eval report with citations and unanswered questions measured on your real corpus. No secrets in intake — public docs URLs only. $499/month, cancel any time.',
    inputs: [
      { key: 'corpusSource', label: 'Corpus source (public docs URL or sitemap — no secrets)', required: true, type: 'url' },
      { key: 'evalQuestions', label: 'Eval questions (comma-separated)', required: false, type: 'textarea' },
      { key: 'refreshCadence', label: 'Refresh cadence note (optional)', required: false, type: 'text' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-brand-monitor-starter',
    title: 'Brand Impersonation & Phishing Monitor — Starter',
    tier: 'instant',
    priceUSD: 349,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Variant check set + monitor enrollment in ~5 min · weekly checks',
    description: 'Brand impersonation monitor for 1 brand domain: up to 200 typosquat variants (homoglyph, hyphen, TLD swap, keyword append) checked weekly with lawful public DNS and HTTP-status signals only, dated presence alerts, and evidence for your own registrar process. No takedown is claimed. $349/month, cancel any time.',
    inputs: [
      { key: 'brandName', label: 'Brand name', required: true, type: 'text' },
      { key: 'brandDomains', label: 'Brand domains (comma-separated, up to 1)', required: true, type: 'textarea' },
      { key: 'keywords', label: 'Keywords to watch (comma-separated, optional)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-brand-monitor-growth',
    title: 'Brand Impersonation & Phishing Monitor — Growth',
    tier: 'instant',
    priceUSD: 699,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Variant check set + monitor enrollment in ~5 min · weekly checks',
    description: 'Brand impersonation monitor for up to 3 brand domains: up to 1,000 typosquat variants (homoglyph, hyphen, TLD swap, keyword append) checked weekly with lawful public DNS and HTTP-status signals only, dated presence alerts, and evidence for your own registrar process. No takedown is claimed. $699/month, cancel any time.',
    inputs: [
      { key: 'brandName', label: 'Brand name', required: true, type: 'text' },
      { key: 'brandDomains', label: 'Brand domains (comma-separated, up to 3)', required: true, type: 'textarea' },
      { key: 'keywords', label: 'Keywords to watch (comma-separated, optional)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-brand-monitor-scale',
    title: 'Brand Impersonation & Phishing Monitor — Scale',
    tier: 'instant',
    priceUSD: 1299,
    billing: 'monthly',
    deliveryMinutes: 5,
    when: 'Variant check set + monitor enrollment in ~5 min · daily checks',
    description: 'Brand impersonation monitor for up to 10 brand domains: up to 5,000 typosquat variants (homoglyph, hyphen, TLD swap, keyword append) checked daily with lawful public DNS and HTTP-status signals only, dated presence alerts, and evidence for your own registrar process. No takedown is claimed. $1299/month, cancel any time.',
    inputs: [
      { key: 'brandName', label: 'Brand name', required: true, type: 'text' },
      { key: 'brandDomains', label: 'Brand domains (comma-separated, up to 10)', required: true, type: 'textarea' },
      { key: 'keywords', label: 'Keywords to watch (comma-separated, optional)', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-mcp-credits-starter',
    title: 'MCP API Paid Credits — Starter Pack',
    tier: 'instant',
    priceUSD: 49,
    deliveryMinutes: 5,
    when: 'Credit account record + API instructions in ~5 min',
    description: '500 MCP API credits for bulk operations on the ZeusAI MCP server (bulk audit, competitor duel, drift check) with an idempotent metering ledger and API usage instructions. Zero-auth single-domain tools stay free and rate-limited. $49 one-time.',
    inputs: [
      { key: 'mcpClient', label: 'MCP client (Claude, Cursor, ChatGPT, other)', required: false, type: 'text' },
      { key: 'useCase', label: 'Bulk operations you plan to run', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-mcp-credits-growth',
    title: 'MCP API Paid Credits — Growth Pack',
    tier: 'instant',
    priceUSD: 149,
    deliveryMinutes: 5,
    when: 'Credit account record + API instructions in ~5 min',
    description: '2,000 MCP API credits for bulk operations on the ZeusAI MCP server (bulk audit, competitor duel, drift check) with an idempotent metering ledger and API usage instructions. Zero-auth single-domain tools stay free and rate-limited. $149 one-time.',
    inputs: [
      { key: 'mcpClient', label: 'MCP client (Claude, Cursor, ChatGPT, other)', required: false, type: 'text' },
      { key: 'useCase', label: 'Bulk operations you plan to run', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'instant-mcp-credits-scale',
    title: 'MCP API Paid Credits — Scale Pack',
    tier: 'instant',
    priceUSD: 499,
    deliveryMinutes: 5,
    when: 'Credit account record + API instructions in ~5 min',
    description: '10,000 MCP API credits for bulk operations on the ZeusAI MCP server (bulk audit, competitor duel, drift check) with an idempotent metering ledger and API usage instructions. Zero-auth single-domain tools stay free and rate-limited. $499 one-time.',
    inputs: [
      { key: 'mcpClient', label: 'MCP client (Claude, Cursor, ChatGPT, other)', required: false, type: 'text' },
      { key: 'useCase', label: 'Bulk operations you plan to run', required: false, type: 'textarea' },
      { key: 'email', label: 'Delivery Email', required: true, type: 'email' }
    ]
  },

  // ---------- PROFESSIONAL (8) — live ASPE workspace + runnable starter codebase + milestone build ----------
  {
    id: 'professional-saas-mvp',
    title: 'SaaS MVP Starter Stack, Multi-Tenant API & Live Workspace',
    tier: 'professional',
    priceUSD: 1999,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Launch your SaaS faster with an immediately provisioned ASPE/1.0 workspace, tailored system architecture, runnable Node.js multi-tenant API & billing-webhook server, PostgreSQL schema, Dockerfile, and phased custom-engineering milestone roadmap.',
    inputs: [
      { key: 'spec', label: 'Product Spec', required: true, type: 'textarea' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-ai-agent',
    title: 'Autonomous Multi-Tool AI Agent Runtime & Workspace',
    tier: 'professional',
    priceUSD: 2999,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Build production AI workflows with an immediately activated ASPE/1.0 agent workspace, runnable Node.js deterministic agent loop with allowlisted tool registry, JSONL audit ledger, architecture blueprint, and phased integration milestones.',
    inputs: [
      { key: 'useCase', label: 'Use Case', required: true, type: 'textarea' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-mobile-app',
    title: 'Cross-Platform Mobile App Starter, Backend API & Push Kit',
    tier: 'professional',
    priceUSD: 4499,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Kickstart iOS and Android delivery with an immediately provisioned ASPE/1.0 mobile API workspace, runnable React Native/Expo TypeScript starter app, offline-sync auth architecture, App Store/Play release checklist, and milestone build plan.',
    inputs: [
      { key: 'spec', label: 'App spec / wireframe', required: true, type: 'textarea' },
      { key: 'platforms', label: 'Platforms (iOS, Android, both)', required: true, type: 'text' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-ecommerce-store',
    title: 'Multi-Rail E-Commerce Storefront API, Catalog Kit & Workspace',
    tier: 'professional',
    priceUSD: 2499,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Accelerate global e-commerce launch with an immediately active ZACC/ASPE commerce workspace, runnable multi-rail storefront checkout API (Bitcoin -10%, PayPal, Card), catalog importer blueprint, SEO product schema, and milestone rollout plan.',
    inputs: [
      { key: 'brand', label: 'Brand / Niche', required: true, type: 'text' },
      { key: 'platform', label: 'Preferred platform (Shopify, WooCommerce, custom)', required: true, type: 'text' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-ai-chatbot',
    title: 'RAG Knowledge AI Chatbot API, Embeddable Widget & Workspace',
    tier: 'professional',
    priceUSD: 1499,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Turn your documentation into a 24/7 grounded assistant with an immediately active ASPE/1.0 chatbot workspace, runnable document-chunking & retrieval API targeting your docs URL, zero-dependency embeddable website chat widget, and phased rollout milestones.',
    inputs: [
      { key: 'docsUrl', label: 'Docs URL / corpus location', required: true, type: 'url' },
      { key: 'goals', label: 'Use-case goals', required: true, type: 'textarea' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-data-pipeline',
    title: 'Data Pipeline ETL Starter, Warehouse SQL & KPI Suite',
    tier: 'professional',
    priceUSD: 3499,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Unify your business analytics with an immediately provisioned ASPE/1.0 data workspace, runnable incremental ETL pipeline code, normalized PostgreSQL warehouse DDL with materialized KPI views, anomaly-guard blueprint, and milestone rollout plan.',
    inputs: [
      { key: 'sources', label: 'Data sources (e.g. Stripe, Postgres, GA)', required: true, type: 'textarea' },
      { key: 'kpis', label: 'KPIs to track', required: true, type: 'textarea' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-ai-marketing',
    title: 'AI Marketing Engine — Lead Capture API, Playbook & Workspace',
    tier: 'professional',
    priceUSD: 1799,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Build a measurable acquisition engine with an immediately provisioned ASPE/1.0 growth workspace, runnable UTM lead-capture API, 4-week multi-channel campaign blueprint tailored to your offer and audience, webhook nurture specs, and milestone plan.',
    inputs: [
      { key: 'product', label: 'Product / Offer', required: true, type: 'textarea' },
      { key: 'audience', label: 'Target audience', required: true, type: 'text' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  },
  {
    id: 'professional-investor-package',
    title: 'Investor Fundraising Suite — Memo, 36-Month Model & Data Room',
    tier: 'professional',
    priceUSD: 2299,
    deliveryMinutes: 5,
    requiresHumanFulfillment: true,
    description: 'Prepare confidently for institutional fundraising with an immediately activated ASPE/1.0 investor workspace, executive investment memo framework, 36-month Google Sheets/Excel financial model CSV (MRR, churn, burn, runway formulas), 12-slide deck blueprint, and due-diligence data-room index.',
    inputs: [
      { key: 'company', label: 'Company / Idea (1 paragraph)', required: true, type: 'textarea' },
      { key: 'stage', label: 'Funding stage (pre-seed, seed, A…)', required: true, type: 'text' },
      { key: 'email', label: 'Project Email', required: true, type: 'email' }
    ]
  }
];

const _byId = new Map(SEED.map(p => [p.id, p]));

function all() { return SEED.slice(); }
function byId(id) { return _byId.get(String(id || '')) || null; }
function publicView() {
  return SEED.map(p => ({
    id: p.id, title: p.title, tier: p.tier || 'instant',
    priceUSD: p.priceUSD, currency: 'USD', billing: p.billing || null, when: p.when || null,
    deliveryMinutes: p.deliveryMinutes, deliveryDays: p.deliveryDays,
    description: p.description,
    inputs: p.inputs || []
  }));
}

module.exports = { all, byId, publicView };
