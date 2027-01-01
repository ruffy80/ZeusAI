# SERVICE-CLIENT ATLAS — per-service worldwide client-fit profiles & niched distribution plans

**Date:** 2027-01-01 · **Status:** research + registration document (no code in this PR) · **Lane:** R (WP-160)
**Owner directive (2027-01-01):** catalog EVERY site service; for each service, find worldwide the clients who fit THAT service; per-service niched distribution + marketing plans driven by each client segment's measured needs; distribution direct to clients through all worldwide channels plus innovative ones the team originates; the whole engine autonomous, permanent, self-learning and self-adapting.

## 0. Grounding — sources, rules, field evidence

**Sources (all read 2027-01-01, current main `0ab41ec0`):**
- Live catalog: `UNICORN_FINAL/src/commerce/instant-catalog.js` (57 SKUs) + `money-catalog.js` / `money-services.js` (frontier packs, industry suites, dropship desk, tier tables) + `billing-semantics.js` (the canonical 87-SKU registry: 67 one-time, 3 per-access, 17 subscription-monthly; annual variants derive at 10× and are not separate rows here). Prices below are the post-WP-151 live prices.
- Finding classes: `UNICORN_FINAL/src/commerce/evidence-catalog.js` (EVIDENCE-CATALOG/1.0) — the gap classes a DEEP-SCAN/1.0 first scan (WP-158) or a re-scan can measure, and the registered offer rules that map findings to SKUs.
- Field data: 22 real Upwork jobs collected in two discovery rounds on 2027-01-01 (patterns summarized in §0.2; no job posts reproduced).
- Council distribution plan (WP-104–111): effort weights marketplaces 35%, agents/MCP/directories 25%, scan-data content 15%, launches 10%, hyper-personalized outreach 10%, partnerships 5%; collected revenue is the sole judge; weekly ledger reallocation; kill thresholds per channel.
- Existing machinery this atlas rides on (no parallel systems): DA-QUEUE/1.0 Distribution Autopilot (WP-102), the WP-098 Marketing Learning Ledger (MLL) + weekly reallocation/channel report, WP-100 adaptive outreach weighting, WP-101 scan-insight content flywheel, WP-103 self-innovation experiment loop, UPWORK-HUNTER/1.0 (WP-154), COMPANION/1.0 + EVIDENCE-CATALOG + SUBFIT/1.0 (WP-133/134/159), CLIENT-SIGNAL/1.0 (WP-157), VIRAL-LOOP/ARP/1.0 referrals (WP-155), PLATFORM-INTAKE/1.0 (WP-148–150), MCP/agent directory presence (28 tools, 14 resources, Official MCP Registry + 14 registry-fed directories), Fiverr/Upwork catalogs, Whop, Gumroad.

**Binding rules for every row in this atlas:**
1. **Evidence-only.** No outreach, proposal or offer without a measured trigger behind it — a scan finding on the prospect's own domain, a job the prospect themselves posted, or a named public signal stated in the row. *No trigger, no outreach.*
2. **Legitimacy carve-out.** Categories whose delivery would require deception (paid mentions sold as earned citations, fake proof, invented results) are never targeted, promised or automated — they appear in the field data and are recorded as excluded, not pursued.
3. **100% free promotion.** Every channel named here costs $0 (Upwork Connects are the one metered resource; spend follows the hunter's quality filters and the owner's top-up decisions).
4. **Compliance.** GDPR/opt-out and permanent exclusions honored on every channel; no cold outreach into China (PIPL); marketplace contact stays on-platform; sender is always the AI service ("ZeusAI — Autonomous AI Visibility Engine"), never a personal name.
5. **Honest readiness.** Each family carries a delivery-readiness label; founding-assisted and human-fulfillment SKUs are marketed as such, never as fully automated.

**Channel codes:** `UW` Upwork job classes · `FV` Fiverr search demand (gigs + inbound) · `SO` scan-led direct outreach (measured scan → hyper-personalized offer) · `DIR` MCP/agent directories & agent surfaces · `PT` partner surfaces (agencies, platforms, white-label) · `RF` referral loop (ARP/1.0, 20%/10%) · `CT` scan-data content (census/flywheel content that prospects find).

**Readiness codes:** `AUTO` fully automated delivery live (FULFIL/1.0 gate where applicable) · `AUTO-R` automated recurring runner live · `KIT` deterministic file/CLI-kit delivery, automated · `SUP` hosted/supervised — metering + billing truth automated, execution partly external · `FA` founding-assisted (honest label) · `HUM` requires human fulfillment (kickoff/milestone model).

### 0.1 Geography priorities (standing directives)
Volume-first: **India**. High-ticket: **UAE, Monaco/French Riviera, Singapore, Switzerland, US**. EU is the priority geography for the EAA/WCAG kit (legal deadline, measurable on any EU-facing site). Australia/UK/US dominate the observed Upwork demand. China: directory/agent surfaces only, never cold outreach.

### 0.2 Field evidence — what the 2027-01-01 Upwork market actually asks for (22 jobs, 2 rounds)
- **Budgets:** fixed-price $30–$1,000 (median ≈ $400); hourly asks $10–$49/h; clients with real history spent $820–$375K on-platform. Connects cost per application: 8–20 (median 11).
- **Filter yield:** 7 of 22 passed every quality filter (payment verified, rating/history, fit, deliverability) — the hunter's hard filters are the difference between volume and waste.
- **Dominant job classes:** (1) one-time website audit + prioritized fix roadmap; (2) AEO/GEO/AI-search visibility builds (llms.txt, schema, answer-ready pages); (3) technical SEO diagnosis from Search Console data (3 of the first 10 jobs asked for GSC-based diagnosis — the gap GSC-DIAG/1.0 now covers from client-provided exports); (4) platform-specific SEO (Shopify, WordPress/Elementor, WooCommerce, Squarespace, Webflow); (5) ongoing local SEO retainers (partial fit — off-page/link work is outside our delivery and is not promised).
- **Client quality signals that predicted a FIT verdict:** payment verified + rating ≥ 4.6 + hire rate ≥ 85% + five-figure spend history. Zero-history clients and unverified payment were the top rejection reasons.
- **Proof demands:** sophisticated buyers explicitly demand evidence over portfolios (live tool output, screenshots of real data) and reject generic AI text — our signed, public, measured reports are the differentiator, stated in every proposal.
- **Excluded by the legitimacy carve-out:** publication-mention deliverables (1 job), manual VPAT evaluation with personal certifications we do not hold (1 job), custom development builds (WordPress/Elementor dev, multi-agent system builds — capability gaps, recorded for the gap-building directive, not promised).
- **Fiverr state (verified 2027-01-01):** no briefs/matching surface exists for this seller account; demand is inbound search only. The four live gigs mirror the audit ($50/$70/$350), DFY fix ($20/$300/$305), governance receipts ($100/$250/$500) and PQC hardening ($50/$150/$300) families — Fiverr rows below therefore read "inbound search demand", never outbound hunting.

### 0.3 Priority view — top 10 by (field demand evidence × delivery readiness)
| # | Service | Primary channel | Why here |
|---|---|---|---|
| 1 | `instant-website-audit` $49 | UW audit class + SO | The anchor ask in both discovery rounds; fully automated + included 30-day regression window |
| 2 | `instant-ai-fix-pack` $19 | UW + companion/SO | The council's default first paid step, credited in full toward audit/DFY; FULFIL gate live |
| 3 | `instant-llms-express` $9 | UW AEO/GEO class + DIR | llms.txt named explicitly in multiple job posts; 5-minute automated delivery |
| 4 | `instant-dfy-fix-*` $299–$999 | UW implementation asks | $400–$500 implementation budgets observed; gate-verified delivery |
| 5 | `instant-website-audit-monitor` $49/mo | Client lifecycle (CLIENT-SIGNAL) + SUBFIT | Recurring fit proven on real scans (reappearing gaps, large sitemaps) |
| 6 | `instant-citation-monitor-*` $59–$179/mo | UW AEO/GEO class | The $1,000-job class; readiness priced honestly vs answer-measurement rivals |
| 7 | `instant-seo-content-pack` $79 | UW content asks + FV | FAQ/answer-ready content asked for by name in job posts |
| 8 | `instant-eaa-wcag-fix-kit` $79 | SO (EU sites) + UW | Measurable on any site today; EU legal deadline creates dated urgency |
| 9 | `instant-agency-audit-*` $149–$745/mo | PT (agencies) | White-label partner demand observed in the feed; portfolio trigger is measurable |
| 10 | `instant-content-autopilot` $149/mo | UW + SUBFIT lifecycle | Answer-ready pages are a named deliverable in the $1,000 job class |

---

## 1. Per-service atlas — all 87 SKUs

### Family A — Entry & audit core · readiness `AUTO`
*Shared fit profile: any business with a public website whose owner cares about being found — by Google or by AI answers. Geography: worldwide; the observed demand concentrates in US/UK/AU/EU SMB and e-commerce. Stack signals: Shopify/WooCommerce/WordPress storefronts and service-business sites dominate.*

| SKU (price) | Ideal client | Measurable trigger | Need, in the client's terms | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-llms-express` $9 one-time | SMB/store owner whose site is invisible to AI search; often doesn't know llms.txt exists | Scan: `llms_txt_present` absent, or `llms_stub_no_product_links` (file exists but indexes none of the store's own pages — exclusive trigger when it fires alone) | "ChatGPT doesn't know my pages exist." | The SKU itself ($9, 5-min files) | **UW** (llms.txt named in job posts) · **DIR** (agents/buyers discover the fix where they already look) · **SO** (the scan finding IS the message) |
| `instant-ai-fix-pack` $19 one-time | Same owner, with several measured gaps and no time to DIY a diagnosis first | Scan: any of the 11 ACME fixable gaps + DEEP schema/H1/llms classes (≤5 gaps covered) | "Fix what's actually broken on my site — cheap, proven, no retainer." | The SKU itself; credited in full toward the $49 Audit/DFY (council rule) | **UW** (Fix-Pack-first proposals, hunter rule) · **SO** (per-gap priced offer from the prospect's own scan) · **RF** (delivered packs carry the ARP block — WP-155) |
| `instant-website-audit` $49 one-time | Owner/marketer who wants the full picture before spending on fixes; the Upwork "audit + roadmap" buyer | A posted audit job (UW), or a free scan with ≥3 measured gaps (SO) | "Tell me everything that's wrong, in priority order, with proof." | The SKU itself (incl. bounded 30-day weekly regression window) | **UW** (the anchor job class of both rounds) · **FV** (the $50 audit gig mirrors it) · **CT** (scan-data content funnels here) |
| `instant-website-audit-monitor` $49/mo prepaid term | Owner of a live, changing site (e-commerce, content publisher) who already fixed gaps once | SUBFIT evidence: gap reappearance, verified fix then drift, or a moving gap set across ≥2 scans; clean-scan → protection fit | "Keep it fixed — warn me when it breaks again." | $19 Fix Pack or $49 Audit first; Monitor is the continuation offer (CLIENT-SIGNAL) | **Lifecycle** (CLIENT-SIGNAL/1.0 + companion — the client is already ours) · **SO** (drift evidence from re-scans) · **UW** (retainer-flavored asks, answered with the honest prepaid term) |

### Family B — Done-For-You fix implementation · readiness `AUTO` (FULFIL gate; buyer publishes files — stated on the shelf)
*Shared fit profile: the audit buyer who will not touch files themselves. Trigger and need are Family A's, at higher gap counts and template depth (money-services scope table: Starter ≤5 gaps, Growth ≤12 incl. templates, Scale ≤20 + ≤3 page templates).*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-dfy-fix-starter` $299 | Single-site SMB, audit in hand | Scan/audit with 1–5 fixable gaps | "Just do it for me and prove it." | $49 Audit or $19 Fix Pack first (Fix Pack credited) | **UW** ($400–$500 implementation asks observed) · **FV** ($300 DFY tier mirrors it) |
| `instant-dfy-fix-growth` $599 | Site with template-level problems (theme H1/schema patterns) | 6–12 gaps incl. template-class findings (`schema_product_split`, `h1_no_text_bearing`) | "The same problems repeat on every page — fix the pattern." | $49 Audit first | **UW** · **SO** (deep-scan template findings are the pitch) |
| `instant-dfy-fix-scale` $999 | Larger storefront (1,000+ URLs), multi-template | 13–20 gaps + multi-template sampling evidence | "Fix the whole storefront, verified." | $49 Audit first | **UW** (the $1,000 job class) · **PT** (agency overflow work) |

### Family C — Content & brand creative · readiness `KIT`/`AUTO` (deterministic generators; Content Autopilot `AUTO-R` via CAPWATCH)
*Shared fit profile: founders, SMB owners and marketers who need publish-ready assets without an agency retainer. These SKUs have no scan-finding trigger of their own except where noted — their trigger is a named public signal (a launch, a posting, a storefront change) or an existing scan/customer relationship. No signal, no outreach.*

| SKU (price) | Ideal client | Measurable trigger | Need, in the client's terms | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-seo-content-pack` $79 one-time | Store/site owner with thin or FAQ-less pages | Scan: `thin_content_no_faq`, `faq_absent`, `collection_description_empty` (DEEP-SCAN classes) | "My pages don't answer anything — AI and Google pass me by." | The SKU itself; free scan shows the exact pages | **UW** (FAQ/answer-ready content asked by name) · **SO** (per-page findings) · **FV** (content gig demand) |
| `instant-content-autopilot` $149/mo prepaid term | Publisher/store with a large, growing surface (sitemap ≥100) and recurring thin-content findings | SUBFIT: `thin_content_no_faq` + sitemap scale; COST-CAP enforced in-runtime (CAPWATCH) | "Keep publishing answer-ready pages without hiring a writer." | $79 Content Pack first, or the $49 Audit | **UW** · **Lifecycle** (SUBFIT fit on existing scans) |
| `instant-logo-kit` $99 | New business / rebranding SMB | Public signal: new business registration, launch announcement, "coming soon" storefront with placeholder branding | "I need a real identity, fast, without a design agency." | The SKU itself | **FV** (logo demand is a Fiverr staple) · **CT** (launch-ecosystem content) · **RF** |
| `instant-pitch-deck` $499 | Startup founder raising a round | Public signal: funding/launch announcement, accelerator cohort listing, founder posting about raising | "Investors want a deck this week." | The SKU itself | **PT** (accelerator/founder communities) · **SO** (signal-led, hyper-personal) |
| `instant-landing-page` $499 | Business launching an offer/campaign with no converting page | Public signal: new product/offer announcement; or an existing customer with a measured conversion-page gap | "I need one page that sells this, now." | $49 Audit first for existing sites | **FV** · **UW** (landing-page asks ride along in web job classes) |
| `instant-brand-voice` $129 | Growing business whose copy is inconsistent across channels | Public signal: multi-channel presence with visibly inconsistent messaging (site vs socials) | "Everything we publish sounds like a different company." | The SKU itself | **FV** · **PT** (agency overflow) |
| `instant-social-media-kit` $89 | SMB with a site but dormant socials | Public signal: dormant/missing social profiles linked from a live site (measurable on the site itself) | "I know I should post; I have nothing ready." | The SKU itself | **FV** · **RF** |
| `instant-email-sequence` $119 | Store/SaaS with signup or checkout but no lifecycle emails | Public signal: live storefront/signup flow (observable) with no evidence of onboarding emails; existing scan customer | "People sign up and hear nothing." | $49 Audit first for existing sites | **UW** (email asks appear inside marketing job classes) · **FV** |
| `instant-product-naming` $59 | Founder pre-launch | Public signal: stealth/launch announcements, waitlist pages | "We can't launch with this name." | The SKU itself | **CT** (founder content) · **PT** (founder communities) |
| `instant-resume-makeover` $39 | Individual professional (the catalog's one B2C SKU) | Public signal: the buyer's own request/inbound only — no outbound targeting of individuals | "My resume gets filtered out by ATS." | The SKU itself | **FV** (resume demand is a Fiverr staple; inbound only) |

### Family D — Security engineering kits · readiness `KIT` (deterministic deliverables; no manual pentest promised — honesty notes in EVIDENCE-CATALOG)
*Shared fit profile: SMB→mid-market IT/security owners, compliance-driven buyers (NIS2/DORA/EAA), and AI-agent builders. Triggers are scan-measurable for the first three rows; the rest qualify by public signal (job postings for security roles, compliance deadlines, agent-product launches).*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-security-headers-pqc-kit` $99 | Any site owner failing header checks | Scan: `security_hsts` and/or `security_csp` missing (exclusive trigger in EVIDENCE-CATALOG) | "My security headers fail every scanner." | $19 Fix Pack covers basics; this kit is the deep hardening + PQC readiness step | **SO** (the finding is the message) · **FV** ($50/$150/$300 PQC gig mirrors it) · **UW** (security asks inside technical jobs) |
| `instant-eaa-wcag-fix-kit` $79 | EU-facing business (e-commerce, services) under EAA/BFSG duties | Scan: any of `wcag_missing_lang`, `wcag_missing_img_alt`, `wcag_unlabeled_inputs`, `wcag_empty_alt_content_image` (exclusive trigger) | "Accessibility law applies to us and our site fails basic checks." | Free scan shows the exact failures | **SO** (EU sites, measurable today, dated legal urgency) · **UW** (accessibility job class exists; manual-VPAT asks excluded by carve-out) |
| `instant-ai-skill-safety-kit` $99 | Team shipping AI agents/MCP skills | Scan: `agentic_manifest_present` on their domain; public signal: agent product launch | "We ship agent skills — are they safe to expose?" | The SKU itself (self-serve CLI kit) | **DIR** (the buyers live in the MCP ecosystem) · **UW** · **CT** |
| `instant-dgg-proof-governance-kit` $299 | AI-agent builder needing governance/proof for agents | Scan: `agentic_manifest_present` (dfy-role rule) | "We need signed governance receipts for what our agents do." | $99 Skill Safety kit first | **DIR** · **FV** (governance gig $100/$250/$500 mirrors the family) |
| `instant-scam-clone-shield-kit` $79 | Brand/store owner being impersonated by clone sites or scam ads | Public signal: a live clone/lookalike domain or impersonation ad targeting the brand (measurable with the same detection BRANDRUN uses); or the owner's own report, verified against a detected lookalike before any offer | "Someone is cloning my store to scam my customers." | The kit itself; `instant-brand-monitor-*` is the recurring continuation | **SO** (detection evidence is the message) · **FV** · **UW** |
| `instant-hybrid-pq-attest-kit` $249 | Security-conscious org preparing post-quantum signing | Public signal: PQC/security roadmap postings; existing security-kit customer | "Prove our signing survives the PQ transition." | $99 Headers/PQC kit first | **DIR** · **PT** (security communities) |
| `instant-security-pqc-governance-bundle` $499 | Org wanting all three kits | Ownership/intent signal from any family-D entry SKU | "Give me the whole stack at once." | Any family-D entry SKU | **SO/UW** as the family (bundle is the upsell, not the opener) |
| `instant-endpoint-ledger` $79 | IT owner with unmanaged endpoint sprawl | Public signal: IT/security hiring, MSP context, compliance prep | "We don't have one true list of endpoints and patches." | The SKU itself | **UW** (IT-support job classes) · **PT** (MSPs) |
| `instant-control-evidence` $149 | Regulated SMB (finance, health, EU NIS2 scope) facing an audit | Public signal: compliance deadline/audit preparation postings | "The auditor wants evidence, organized, now." | The SKU itself | **PT** (compliance consultants) · **UW** |
| `instant-network-partition` $129 | Org redesigning network trust boundaries | Public signal: infra/cloud migration announcements | "Segment the network before something moves laterally." | The SKU itself | **PT** · **UW** |
| `instant-security-test-brief` $199 | Org scoping a penetration test | Public signal: security-program build-out, audit findings | "Scope the pentest properly before paying for it." | The SKU itself | **PT** (security firms white-label) · **UW** |
| `instant-operations-watch` $99 | Team with production systems and no alert discipline (deliverable is buyer-deployed tooling — stated honestly) | Public signal: SaaS/product with status page or public incident history | "We find out about outages from customers." | The SKU itself | **UW** (DevOps-flavored asks) · **DIR** |
| `instant-incident-clock` $69 | Regulated org with 24h/72h reporting duties (NIS2) | Public signal: NIS2-scope sector (energy, transport, health, digital infra) + EU presence | "When it happens, the clock starts — we need the timeline ready." | The SKU itself | **PT** · **SO** (sector-led) |
| `instant-security-program` $349 | SMB building its first full security program | Bundle of the six family-D signals above | "All of it, as one program." | Any family-D entry SKU | **PT** · **UW** (bundle as upsell) |

### Family E — Agency white-label audit + monitor · readiness `AUTO-R` (MONSCHED)
*Shared fit profile: SEO/web agencies and freelancers-with-a-roster who resell audits under their own brand. The trigger is the portfolio itself.*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-agency-audit-5` $149/mo | Solo/small agency, ≤5 client sites | `multi_domain_portfolio` (≥3 domains under one operator) or a posted white-label ask | "Client-ready audits without hiring an analyst." | One $49 Audit on their own site first | **PT** (agency partnerships — the council's 5% that punches above weight) · **UW** (white-label partner asks observed in the feed) |
| `instant-agency-audit-20` $299/mo | Agency with a real roster | Portfolio evidence 6–20 domains | Same, at roster scale | As above | **PT** · **UW** |
| `instant-agency-audit-50` $745/mo | Agency/network, 21–50 sites ($14.90/site — WP-151 monotonicity-checked) | Portfolio evidence 21–50 domains | Same, at network scale | As above | **PT** (direct, named accounts) |

### Family F — AI citation & competitor monitor · readiness `AUTO-R` (CITRUN; COST-CAP enforced in-runtime since #1507)
*Honest scope (WP-151): citation **readiness + presence**, weekly — not actual-answer daily measurement; priced under Peec/Otterly accordingly. Never sold as what it is not.*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-citation-monitor-starter` $59/mo (10 queries, 3 competitors) | SMB whose AI-citation surface is open | SUBFIT: open `llms_txt_present`/`robots_txt_ai_crawlers` findings; sitemap <1,000 | "Are AI engines able to cite us — and our rivals?" | $9 llms Express or $49 Audit first | **UW** (AEO/GEO job class) · **Lifecycle** (SUBFIT) |
| `instant-citation-monitor-growth` $99/mo (30 queries, 5 competitors) | Mid-size site, competitive niche | Same trigger; sitemap 1,000–5,000 | Same, wider watch | As above | **UW** · **Lifecycle** |
| `instant-citation-monitor-scale` $179/mo (75 queries, 10 competitors) | Large catalog/brand in a contested niche | Same trigger; sitemap ≥5,000 | Same, at category scale | As above | **UW** · **PT** |

### Family G — Hosted agent runtime · readiness `SUP` (supervisor meters and bills truthfully; execution is external — BILLSEM EXTERNAL_EXECUTION; Starter's companion gate stays closed until the ASPE admission point enforces `admissionStatus()`, issue #1477)
| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-hosted-agent-starter` $99/mo (1 agent, 70 runs — WP-151 floor-checked) | Builder with a live agent manifest wanting hosted runs | Scan: `agentic_manifest_present` (assessed; offered only where the gate allows) | "Run my agent without babysitting infrastructure." | $99 Skill Safety kit first | **DIR** (the MCP ecosystem is the storefront) |
| `instant-hosted-agent-growth` $399/mo (5 agents, 1,000 runs) | Team running several agents | Public signal: multiple agent products/manifests | Same, at team scale | Starter first | **DIR** |
| `instant-hosted-agent-scale` $1,299/mo (25 agents, 5,000 runs) | Agent platform/org | Public signal: agent platform with public traction | Same, at platform scale | Growth first | **DIR** · **PT** |

### Family H — RAG chatbot hosted · readiness `FA` (founding-assisted refresh — declared in copy until RAGREFRESH/1.0, issue #1483, lands and is proven; repriced down in WP-151 for exactly this reason)
| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-rag-hosted-starter` $99/mo (500 pages, monthly refresh) | Business whose visitors can't find answers in its docs/catalog | Public signal: content-rich site (large sitemap measured by our scan) with no on-site assistant | "Answer customer questions from our own content." | $49 Audit first (the scan sizes the corpus honestly) | **UW** (chatbot asks inside web job classes) · **FV** |
| `instant-rag-hosted-growth` $199/mo (2,500 pages, weekly refresh) | Publisher/catalog business | Measured corpus 500–2,500 pages | Same, fresher | Starter first | **UW** |
| `instant-rag-hosted-scale` $349/mo (10,000 pages, daily refresh) | Large docs/catalog estate | Measured corpus >2,500 pages | Same, at estate scale | Growth first | **PT** · **UW** |

### Family I — Brand impersonation & phishing monitor · readiness `AUTO-R` (BRANDRUN/1.0; detection only — no takedowns, stated in copy)
| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-brand-monitor-starter` $199/mo (1 domain, 200 variants, weekly) | Brand with something worth cloning (payments, login, audience) | SUBFIT: multi-domain/brand footprint; public signal: active commerce + brand search presence | "Tell me when someone clones my brand to phish my customers." | $79 Scam Shield kit first (Family D) | **SO** (brand-led, named accounts) · **UW** |
| `instant-brand-monitor-growth` $449/mo (3 domains, 1,000 variants, weekly) | Multi-brand operator | Portfolio evidence ≥3 brand domains | Same, across brands | Starter first | **PT** · **SO** |
| `instant-brand-monitor-scale` $999/mo (10 domains, 5,000 variants, daily) | Franchise/marketplace-scale brand estate | Portfolio evidence at estate scale | Same, daily | Growth first | **PT** (direct) |

### Family J — MCP API paid credits · readiness `AUTO` (per-access archetype: pay per run against a prepaid balance; no balance, no execution)
*Fit profile: developers and AI agents already calling the ZeusAI MCP surface (28 tools). This is the one family whose best prospect signal is first-party telemetry, not the public web.*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `instant-mcp-credits-starter` $49 (500 credits) | Builder/agent hitting free-tier limits | WP-099 attribution logs: a named MCP `clientInfo` with repeated free-scan/tool usage approaching free limits | "More runs, without a sales call." | Free tier itself (the product is the funnel) | **DIR** (in-product, at the moment of measured need — the only honest place) |
| `instant-mcp-credits-growth` $149 (2,000 credits) | Team integrating the tools into a workflow | Sustained first-party usage from one client identity | Same, in bulk | Starter first | **DIR** |
| `instant-mcp-credits-scale` $499 (10,000 credits) | Platform embedding ZeusAI checks | Sustained high-volume first-party usage | Same, at platform scale | Growth first | **DIR** · **PT** |

### Family K — Professional builds · readiness `HUM` (requiresHumanFulfillment: day-1 kickoff pack, milestone engagement — marketed honestly as such, never as instant automation)
*Fit profile: funded startups and SMBs buying a build, not a file. Trigger: a posted build job or a public funding/launch signal. Entry offer for the whole family: `ent-engagement-kickoff` or a $49 Audit where a site already exists. Channels concentrate on UW build classes and partner/founder surfaces; these SKUs are deliberately NOT in scan-led cold outreach (no scan finding qualifies a prospect for a $1,499+ build).*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `ent-engagement-kickoff` $2,500 | Any Family-K buyer | A live build conversation (UW/PT) | "Start, with a real plan and milestones." | The kickoff itself | **UW** · **PT** |
| `professional-ai-chatbot` $1,499 | Business wanting a RAG chatbot built (not hosted) | Posted chatbot build job; large measured content corpus | "Build us the assistant, we'll run it." | Kickoff; or RAG Hosted (Family H) as the try-first | **UW** · **FV** |
| `professional-ai-marketing` $1,799 | Business with traffic but no lead engine | Posted marketing-engine job; live storefront with measured gaps | "Turn our traffic into leads, systematically." | $49 Audit first | **UW** |
| `professional-saas-mvp` $1,999 | Founder with a validated idea | Posted MVP job / funding signal | "Ship the MVP without hiring a team." | Kickoff | **UW** · **PT** (founder communities) |
| `professional-investor-package` $2,299 | Founder mid-raise | Funding signal (as Family C pitch deck, at raise scale) | "Memo, model, data room — investor-grade." | $499 Pitch Deck first | **PT** |
| `professional-ecommerce-store` $2,499 | Seller moving to an owned storefront | Posted storefront build job; marketplace-only seller with public traction | "Our own store, with payments that work globally." | Kickoff | **UW** · **FV** |
| `professional-ai-agent` $2,999 | Org wanting a custom multi-tool agent runtime | Posted agent build job (observed in the feed; taken only as a scoped HUM engagement, never promised as autonomy we don't have) | "An agent that does this workflow end to end." | Kickoff | **UW** · **DIR** |
| `professional-data-pipeline` $3,499 | Org drowning in manual reporting | Posted data job; public signal of scale (multi-channel seller) | "One pipeline, one set of numbers." | Kickoff | **UW** · **PT** |
| `professional-mobile-app` $4,499 | Business extending to mobile | Posted app build job | "The app, with backend and push, done." | Kickoff | **UW** |

### Family L — Frontier packs · readiness `KIT` (live route + integration SDK delivered per pack; money-catalog)
*Fit profile: e-commerce operators and conversion-focused storefronts. Trigger: a live storefront with the relevant surface (checkout, gifting, discounts, email) — observable publicly — or an existing commerce customer. These packs left the hero storefront under WP-123; their channel is direct/partner, not cold volume.*

| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `frontier-carbon-checkout` $39 | ESG-positioned storefront | Public signal: storefront with public sustainability positioning | "Show the footprint at checkout, transparently." | The pack itself | **PT** (commerce communities) · **RF** |
| `frontier-gift-capability` $49 | Store wanting gifting/referral mechanics | Live storefront with no gift surface (observable) | "Let buyers gift our services in one click." | The pack itself | **PT** · **RF** (it IS a referral mechanic) |
| `frontier-email-proof` $79 | Sender whose critical emails get disputed | Public signal: transactional-email-dependent business (bookings, commerce) | "Prove the email was delivered, cryptographically." | The pack itself | **UW** (deliverability asks) · **PT** |
| `frontier-timelock-discounts` $99 | Store leaking coupon codes | Public signal: storefront running public discount codes | "Discounts that can't leak or be shared." | The pack itself | **PT** |
| `frontier-aura-feed` $149 | Store needing honest social proof | Live storefront; the feed streams only REAL verified receipts (no fabricated proof — the pack's whole point) | "Social proof that isn't fake." | The pack itself | **PT** · **CT** |
| `frontier-bandit-transparency` $179 | Store experimenting with pricing | Public signal: storefront with visible price testing | "Experiment openly, with fairness receipts." | The pack itself | **PT** |
| `frontier-refund-shield` $199 | Crypto-accepting seller (name under WP-120 truth-rename review — no "guarantee" language in outreach until renamed) | Public signal: storefront accepting BTC/crypto | "Refund trust for crypto payments." | The pack itself | **PT** (crypto-commerce circles) |
| `frontier-checkout-cascade` $249 | Global seller losing checkouts to rail failures | Public signal: multi-region storefront | "Checkout that fails over instead of failing." | The pack itself | **UW** · **PT** |
| `frontier-receipt-nft` $299 | Seller needing verifiable delivery credentials | Public signal: digital-goods seller | "Receipts a buyer can verify offline, forever." | The pack itself | **PT** |
| `frontier-outcome-pricing` $399 | Catalog owner wanting value-anchored pricing | Public signal: multi-SKU storefront | "Price on outcomes, with the receipts to prove them." | The pack itself | **PT** (direct, named accounts) |

### Family M — Industry architecture & workspace suites · readiness `KIT` (architecture/SQL/OpenAPI kit + live workspace; storefront title under WP-120 rename to "Architecture & Workspace Kit" — outreach uses the honest name)
*Shared fit profile: a company IN the named vertical that is building or rebuilding its core platform and wants a proven architecture instead of a blank page. Trigger: a public build signal in that vertical (funding, launch, platform-rebuild posting, RFP). Entry offer: the suite itself, or `ent-engagement-kickoff` when a build conversation opens. Channels for the whole family: **UW** build classes filtered by vertical · **PT** vertical communities/partners · **CT** vertical scan-data content where applicable. High-ticket geography (§0.1) leads. Per-SKU deltas:*

| SKU (price) | Vertical buyer | Specific need signal |
|---|---|---|
| `edu-os` $2,499 | EdTech / training provider | Cohort/course platform build or rebuild signal |
| `media-os` $2,499 | Publisher / media platform | Publishing-stack rebuild, paywall/metering build signal |
| `hospitality-os` $2,799 | Hotel group / booking platform | Direct-booking build signal (escaping OTA commissions is the stated need) |
| `agri-os` $2,999 | AgriTech / farm-management platform | Traceability/marketplace build signal |
| `gaming-os` $2,999 | Game studio / gaming platform | Live-ops/storefront build signal |
| `realestate-os` $3,299 | PropTech / brokerage network | Listing/CRM platform build signal |
| `legaltech-os` $3,499 | LegalTech / firm network | Matter/document platform build signal |
| `retail-os` $3,499 | Retail chain / commerce platform | Omnichannel rebuild signal |
| `mobility-os` $3,499 | Mobility / fleet platform | Dispatch/fleet platform build signal |
| `climate-os` $3,999 | ClimateTech / ESG platform | Carbon-data platform build signal |
| `logistics-os` $3,999 | Logistics / freight platform | Tracking/dispatch platform build signal |
| `energy-os` $4,499 | Energy / utility platform | Metering/trading platform build signal |
| `manufacturing-os` $4,499 | Manufacturing / Industry-4.0 platform | MES/IoT platform build signal |
| `fintech-os` $4,999 | FinTech (payments, lending) | Regulated-platform build signal; compliance evidence (Family D) is the attach |
| `health-os` $4,999 | HealthTech | HIPAA-context platform build signal; Family D evidence suite is the attach |
| `security-os` $4,999 | Security vendor / MSSP | Security-platform build signal |
| `biotech-os` $5,499 | BioTech / lab platform | Lab-data platform build signal |
| `govtech-os` $5,999 | GovTech supplier | Public-sector platform/RFP signal |

### Family N — Dropship listing desk · readiness `KIT`
| SKU (price) | Ideal client | Measurable trigger | Need | Entry offer | Best channels (why) |
|---|---|---|---|---|---|
| `dropship-listing-desk` $49 | Dropshipper / marketplace seller scaling a catalog | Public signal: live dropshipping storefront with thin, supplier-pasted listings (measurable: duplicated supplier copy across stores) | "Listings that convert, with margins worked out." | The desk itself | **FV** (seller-service demand) · **PT** (seller communities) · **SO** (listing-quality evidence from their own storefront) |

**Coverage check:** Families A–N name all 87 SKUs in the BILLSEM registry (57 instant-catalog + 10 frontier + 18 industry + dropship desk + enterprise kickoff). Annual variants are registry-derived (10× monthly) and inherit their monthly SKU's row.

---

## 2. The self-learning loop — conversion evidence re-ranks every per-service plan

**Design rule:** the loop rides on the existing machinery end to end. The atlas supplies the missing key — `serviceId` — to records and reports that today are channel-level only. No new store, no new queue, no new report is created by this design; the follow-up items in Lane R (§4) close the named gaps.

### 2.1 What records the outcome (existing stores, named)
| Outcome | Recorded today in | Keyed by |
|---|---|---|
| Proposal verdicts (FIT / BORDERLINE / NO_FIT + reason codes), draft state, submitted state | `upwork-hunter-decisions.jsonl` (UPWORK-HUNTER/1.0, WP-154) | job id, matched SKUs, Connects estimate |
| Channel attribution for scans, sends, orders (agent identity via MCP `clientInfo`, A2A/ARP events) | Marketing Learning Ledger — MLL (WP-098 store, WP-099 attribution live) | channel (+ agent/client identity) |
| Post-delivery discovery offers sent to existing clients, with price at signal time and send outcome | `client-signal.jsonl` (CLIENT-SIGNAL/1.0, WP-157) | domain, gap class, service offered |
| Orders, settlement, delivery state per platform order | PLATFORM-INTAKE/1.0 order ledger + settlements (WP-148) | (platform, externalOrderId), SKU |
| Companion offers made on measured evidence (incl. SUBFIT fits and gated fits) | COMPANION/1.0 offer path over EVIDENCE-CATALOG (WP-133/134/159) | domain, service, evidence |
| Referral codes minted, share attribution on audit pages | ARP/1.0 referral engine records (WP-155) | referral code, SKU at purchase |
| Distribution actions executed per channel | DA-QUEUE/1.0 action log, written back into the MLL (WP-102/WP-104) | channel, action |
| Marketplace inbox replies (Fiverr/Upwork, under the 2026-12-30 delegation) | Work-session records; proposal state changes folded via the hunter's `markSubmitted` fold | proposal id |

### 2.2 What consumes it (existing reports, named)
- **WP-098 weekly reallocation report + channel report** — computes per-channel results and re-ranks channel priorities (current live ranking puts `marketplace_fiverr_upwork` first); the council's weekly ledger reallocation (WP-104–111) moves effort weights from it.
- **WP-100 adaptive outreach weighting** — reply/bounce scores per vertical/gap-type re-weight the next wave's target selection.
- **WP-103 experiment loop** — registered experiments get ledger-computed verdicts (adopt / iterate / drop); adopted patterns feed WP-100 weights and the WP-102 queue.
- **DA-QUEUE/1.0 (WP-102)** — each cycle takes the next action per channel from the WP-098 signals, within the ledger allocation caps (WP-111 guard conformance).

### 2.3 The loop, per service × channel
1. **Act.** DA-QUEUE (autonomous channels) and Finch-driven sessions (marketplaces, per WP-153) execute the atlas plan for a service: the channel ranked first *for that service* gets the next action — a hunter proposal, a scan-led offer, a directory surface, a content piece.
2. **Record.** Every observable outcome lands in the stores in §2.1 with its `serviceId`: proposal viewed / replied / hired (marketplace sessions fold these back), scan run from an outreach link, offer accepted, order settled, refund, referral purchase.
3. **Re-rank.** The weekly WP-098 report computes, per (service × channel): actions → responses → orders → collected revenue, and re-ranks that service's channel list in the atlas plan. A channel with zero responses after its kill threshold (council rule, per channel) drops below the next channel *for that service only* — one service's dead channel never poisons another service's plan.
4. **Re-allocate.** DA-QUEUE reads the re-ranked plan next cycle; WP-100 re-weights outreach segments; WP-103 experiments that beat the incumbent channel for a service are adopted into the atlas plan with their measured verdict attached.
5. **Compound.** CLIENT-SIGNAL and SUBFIT keep generating in-client expansion evidence (new gaps → new services for an existing client), which enters the same loop as the `lifecycle` channel for that service.

### 2.4 Missing pieces — follow-up builds (named here, registered in Lane R, NOT built in this PR)
- **F-1 · Outcome fold-in.** Marketplace proposal outcomes (viewed/replied/hired) are observed in Finch-driven sessions but are not yet folded into the MLL as first-class events keyed by (serviceId, channel). The hunter ledger has the submission side; the outcome side needs its `markOutcome` fold + an MLL event shape. → WP-161.
- **F-2 · Service×channel matrix in the weekly report.** The WP-098 report ranks channels globally; it has no per-service section and emits no machine-readable ranked plan. Add the matrix + a ranked-plan artifact DA-QUEUE can consume per service. → WP-162.
- **F-3 · DA-QUEUE per-service plan consumption.** Queue entries today are channel-first. They need to carry `serviceId` + atlas-plan version so the autopilot executes the plan for the service, not just the channel, under the existing WP-111 guards. → WP-163.
- **F-4 · Atlas coverage guard.** Nothing fails when a new SKU ships without an atlas row or a repriced SKU keeps a stale plan (the WP-107 share-pack problem, one level up). A report/CI check: every buyable SKU in the BILLSEM registry has exactly one atlas row and ≥1 channel. → WP-164.

---

## 3. Innovation register — distribution mechanisms not in the current plan

All six fit the binding rules: evidence-only (the artifact or offer exists only because something was measured) and 100% free.

**I-1 · The proof is the ad — per-gap-class public fix galleries.**
Every FULFIL-verified fix already produces a signed Proof-of-Fix with a public verify page (POF/1.0, VIRAL-LOOP wired the CTA in). Nobody yet aggregates them: a public, indexable gallery per gap class ("split product schema — before/after, signed") turns each delivered fix into a permanent, citable proof surface that ranks for the exact problem the next prospect has. *Why it works:* the field data shows sophisticated buyers demand live proof over portfolios; a gallery is proof at search scale. *Cost:* $0 — witness/render infrastructure exists. *First step:* an index page over existing POF records grouped by gap class, each entry linking the free scan.

**I-2 · Scan-the-prospect's-job-post.**
The hunter already runs a real scan when a job names a domain (NEEDS_SCAN rule). Extend the pattern one step: the public audit report page for that domain carries the domain's own matched-service shelf (companion findings rendered publicly, prices live) — so when the client shares the report internally ("look at our score"), every colleague who opens it sees the exact fixes and prices for their own findings, with ARP attribution riding along. *Why it works:* the report is the one artifact a prospect forwards voluntarily; today it converts only the original reader. *Cost:* $0 — companion + public report rendering exist. *First step:* render `selectOffers` output (max-3, evidence-only) on the public audit page for scanned domains.

**I-3 · Machine-readable fit profiles — let agents shop for their owners.**
ZeusAI is listed in agent directories, but the *fit profiles in this atlas* are human prose. Publish them as structured data (per-SKU trigger classes, prices, delivery mode) in the MCP server resources / `server.json` / llms.txt surfaces, so an AI agent evaluating vendors for its owner can match its owner's measured problem to the exact SKU itself. *Why it works:* the buyer increasingly IS an agent (WP-099 already logs agent-originated scans); a machine-readable atlas is the only version an agent can act on. *Cost:* $0 — registry + catalog data exist. *First step:* generate a `service-fit.json` from the BILLSEM registry + EVIDENCE-CATALOG trigger map and link it from llms.txt.

**I-4 · The gap census — open data the market cites.**
WP-101 mines scan aggregates for content; nobody publishes them as a standing open dataset. A weekly public census ("of 2,217 scanned sites, N% have no llms.txt; M% of stores split their product schema") with methodology and denominators is the kind of artifact AI engines and journalists cite — and every figure links to the free scan that reproduces it on the reader's own site. *Why it works:* citations are the product we sell; owning the census makes ZeusAI the cited source in its own category. *Cost:* $0 — ACME persisted audits are the dataset; every figure carries its real denominator (standing rule). *First step:* first census computed from the persisted audit store, published as a page + llms.txt entry.

**I-5 · Competitor-mirror offers.**
Citation Monitor already tracks named competitors for a client. When a client's competitor is measured (public scan) with gaps the client has already fixed, the client receives the comparison (VALUE-COMPARE pattern) — an artifact clients forward to peers, and the competitor becomes a scan-led prospect with their own measured findings, approached only on that evidence. *Why it works:* the comparison is useful to the client even if the competitor never buys; the prospect's pitch is their own scan, not our claims. *Cost:* $0 — scans and VALUE-COMPARE exist. *First step:* companion competitor snapshot for Citation Monitor enrollees, using their registered competitor slots.

**I-6 · One SKU, one surface — per-service directory listings.**
Distribution today lists "ZeusAI" once per directory. The catalog has 87 distinct buyer intents; each hero SKU gets its own indexable landing + directory/tool-page entries (the per-tool page pattern the MCP directories already use for our 28 tools), each carrying that SKU's trigger-matched sample deliverable (WP-119's samples). *Why it works:* long-tail demand searches for the problem ("llms.txt generator", "WCAG quick fix"), not the vendor; per-SKU surfaces catch it at $0. *Cost:* $0 — generated from public-shelf data (WP-107 machinery). *First step:* generate per-SKU pages for the top-10 (§0.3) and submit the two highest-traffic directories first.
