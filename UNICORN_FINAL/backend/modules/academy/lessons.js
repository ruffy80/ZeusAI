// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Lessons & Signed Sample Delivery
// =====================================================================

'use strict';

const crypto = require('crypto');
const { signContract, verifyContract } = require('../witness/signer');

const LEGAL_DISCLAIMER = 'This is educational content, not financial advice. Trading involves risk of loss. Past performance does not guarantee future results. ZeusAI does not guarantee any financial outcome.';

const CAMPUSES = [
  {
    id: 'crypto-trading-fundamentals',
    name: 'Crypto Trading Fundamentals',
    lessonCount: 10,
    tier: 'starter',
    priceUsd: 29,
    deliverable: '10 cryptographically signed technical lessons, AI-generated educational signal feeds (not financial advice), and an interactive position sizing & risk calculator.',
    lessons: [
      { id: 'ctf-01', title: 'Order Books, Liquidity Depth & Slippage Math', freePreview: true, summary: 'How limit order books match, calculating real execution slippage before placing any order, and reading bid/ask imbalances.' },
      { id: 'ctf-02', title: 'Deterministic Position Sizing & Fixed-Fractional Risk', freePreview: true, summary: 'Exact formula: Position Size = (Account * Risk%) / |Entry - Stop|. Zero guesswork, zero over-leverage.' },
      { id: 'ctf-03', title: 'Market Structure: Trends, Ranges & Volatility Regimes', freePreview: true, summary: 'Quantifying volatility with ATR(14) and separating trending regimes from mean-reverting chop.' },
      { id: 'ctf-04', title: 'Funding Rates, Open Interest & Liquidation Cascades', freePreview: false, summary: 'Reading perpetual futures funding and OI divergence to identify crowded positioning.' },
      { id: 'ctf-05', title: 'Multi-Timeframe Execution Checklists', freePreview: false, summary: 'Structured pre-trade and post-trade checklists signed with SHA-256 to eliminate emotional overrides.' },
      { id: 'ctf-06', title: 'Fee Drag, Spread Costs & Maker vs Taker Math', freePreview: false, summary: 'Why high-frequency retail over-trading loses to exchange fees and how to compute breakeven expectancy.' },
      { id: 'ctf-07', title: 'Backtesting Without Look-Ahead Bias', freePreview: false, summary: 'Out-of-sample splits, walk-forward validation, and avoiding curve-fit indicators.' },
      { id: 'ctf-08', title: 'AI-Assisted Signal Triage (Not Financial Advice)', freePreview: false, summary: 'Using quantitative AI summaries as a research filter while keeping strict human risk limits.' },
      { id: 'ctf-09', title: 'Drawdown Recovery Math & Daily Loss Circuit Breakers', freePreview: false, summary: 'Why a 50% drawdown requires a 100% gain to recover and how hard daily stop rules protect capital.' },
      { id: 'ctf-10', title: 'Cryptographic Trade Journal & Verifiable Audit Trail', freePreview: false, summary: 'Signing pre-trade hypotheses with Ed25519 so your own trading record is tamper-evident.' },
    ],
  },
  {
    id: 'ai-automation-business',
    name: 'AI Automation for Business',
    lessonCount: 8,
    tier: 'starter',
    priceUsd: 29,
    deliverable: '8 production-ready code templates (Node.js & Python), working MCP tool blueprints, and automated client delivery pipelines — zero theory.',
    lessons: [
      { id: 'aab-01', title: 'Zero-Dependency Multi-LLM Router Architecture', freePreview: true, summary: 'Working Node.js code to route simple prompts to low-cost models and complex reasoning to frontier models.' },
      { id: 'aab-02', title: 'Building an MCP 2025-03-26 Streamable HTTP Server', freePreview: false, summary: 'Complete JSON-RPC 2.0 template to expose your business tools to Claude, Cursor, and VS Code.' },
      { id: 'aab-03', title: 'Automated Website Audit & Lead Magnet Pipeline', freePreview: false, summary: 'SSRF-safe live URL scanner template that delivers instant proof before asking for payment.' },
      { id: 'aab-04', title: 'Ed25519 Cryptographic Receipt & Proof-of-Delivery System', freePreview: false, summary: 'Signing every client deliverable with Ed25519 and publishing a public verification endpoint.' },
      { id: 'aab-05', title: 'Multi-Rail Payment Automation (Bitcoin, PayPal, Webhooks)', freePreview: false, summary: 'Idempotent webhook verification, constant-time token checks, and instant digital fulfillment.' },
      { id: 'aab-06', title: 'AEO/GEO Visibility: /llms.txt, JSON-LD & AI Crawler Engineering', freePreview: false, summary: 'Structuring any business site so ChatGPT, Perplexity, and Claude cite it accurately.' },
      { id: 'aab-07', title: 'Automated Drift Watch & Recurring Client Monitoring', freePreview: false, summary: 'Scheduled re-crawl diffing that alerts clients to regressions and drives recurring renewals.' },
      { id: 'aab-08', title: 'Zero-Downtime Deployment, Canary Rollback & Encrypted Backups', freePreview: false, summary: 'Production systemd/PM2 hygiene, AES-256 backups, and automated rollback scripts.' },
    ],
  },
  {
    id: 'defi-onchain-analysis',
    name: 'DeFi & On-Chain Analysis',
    lessonCount: 6,
    tier: 'pro',
    priceUsd: 99,
    deliverable: '6 hands-on guides to reading real blockchain data: mempool, UTXO flows, DEX liquidity math, and smart-contract risk verification.',
    lessons: [
      { id: 'doa-01', title: 'Reading Bitcoin UTXO Flows & Mempool Fee Dynamics', freePreview: true, summary: 'Querying public mempool APIs to inspect real transaction confirmations, fee percentiles, and UTXO consolidation.' },
      { id: 'doa-02', title: 'AMM Constant-Product Math (x * y = k) & Impermanent Loss', freePreview: false, summary: 'Exact mathematical derivation of slippage and impermanent loss in Uniswap-style liquidity pools.' },
      { id: 'doa-03', title: 'Smart Contract Verification & Admin Key Risk Audits', freePreview: false, summary: 'Checking proxy upgradability, timelocks, and multisig signers before interacting with any protocol.' },
      { id: 'doa-04', title: 'Stablecoin Peg Mechanics & Reserve Attestation Checks', freePreview: false, summary: 'Evaluating collateral ratios, redemption liquidity, and de-peg tail risks.' },
      { id: 'doa-05', title: 'On-Chain Whale & Exchange Netflow Interpretation', freePreview: false, summary: 'Distinguishing internal exchange wallet shuffles from genuine spot inflows and outflows.' },
      { id: 'doa-06', title: 'Building an Automated On-Chain Alert Script', freePreview: false, summary: 'Working Node.js watcher that monitors real addresses and logs signed event snapshots.' },
    ],
  },
  {
    id: 'risk-management',
    name: 'Risk Management',
    lessonCount: 5,
    tier: 'starter',
    priceUsd: 29,
    deliverable: '5 quantitative risk modules + interactive position sizing calculator, Kelly fraction math, and portfolio correlation limits — no vague advice.',
    lessons: [
      { id: 'rm-01', title: 'The 1% Rule & Exact Position Sizing Formula', freePreview: true, summary: 'Calculating exact unit size from account equity, max risk percentage, entry price, and invalidation stop.' },
      { id: 'rm-02', title: 'Expectancy, Win Rate vs Payoff Ratio Matrix', freePreview: false, summary: 'Computing mathematical expectancy E = (Win% * AvgWin) - (Loss% * AvgLoss) before risking capital.' },
      { id: 'rm-03', title: 'Fractional Kelly Criterion & Variance Control', freePreview: false, summary: 'Why full Kelly causes extreme drawdowns and how 0.25x Kelly stabilizes long-term compounding.' },
      { id: 'rm-04', title: 'Portfolio Correlation & Hidden Beta Exposure', freePreview: false, summary: 'Why holding 5 correlated altcoins is actually one oversized bet — measuring true portfolio risk.' },
      { id: 'rm-05', title: 'Hard Kill-Switches & Automated Loss Limits', freePreview: false, summary: 'Implementing non-negotiable daily/weekly drawdown halts and verifiable post-mortem reviews.' },
    ],
  },
  {
    id: 'ai-agency-client-acquisition',
    name: 'AI Agency & Client Acquisition',
    lessonCount: 8,
    tier: 'starter',
    priceUsd: 29,
    deliverable: '8 end-to-end B2B client acquisition playbooks: Proof-Before-Pay outreach scripts, fixed-scope proposals, GDPR/SLA enterprise packs, and recurring retainer automation.',
    lessons: [
      { id: 'aca-01', title: 'Proof-Before-Pay Outreach: Closing Clients With Live Audits', freePreview: true, summary: 'How to scan a prospect domain live, deliver 1 concrete code fix upfront, and convert cold leads without hype.' },
      { id: 'aca-02', title: 'High-Margin Service Packaging: Audits, Packs & Monthly Retainers', freePreview: true, summary: 'Structuring $49 entry offers, $199-$499 fixed implementations, and $299+/mo autonomous monitoring retainers.' },
      { id: 'aca-03', title: 'Cold Email Infrastructure: SPF, DKIM, DMARC & Deliverability Math', freePreview: false, summary: 'Setting up authenticated sending domains, bounce caps, and reply-rate tracking without burning reputation.' },
      { id: 'aca-04', title: 'Enterprise B2B Procurement: DPA, SLA & Printable Tax Invoices', freePreview: false, summary: 'Why companies refuse informal payments and how standardized compliance packs unlock corporate budgets.' },
      { id: 'aca-05', title: 'White-Label MCP Agents: Selling 24/7 AI Tools to SMBs', freePreview: false, summary: 'Packaging custom Streamable HTTP MCP tools for Claude/Cursor/VS Code clients at recurring monthly fees.' },
      { id: 'aca-06', title: 'Automated Client Onboarding & Ed25519 Proof-of-Delivery', freePreview: false, summary: 'Eliminating scope disputes by signing every milestone delivery cryptographically with public verification.' },
      { id: 'aca-07', title: 'Weekly Drift-Watch Upsell Engine for Compounding MRR', freePreview: false, summary: 'Automatically detecting SEO/security regressions on client sites to trigger proactive retainer renewals.' },
      { id: 'aca-08', title: 'Scaling With 20% Verifiable Partner Affiliates', freePreview: false, summary: 'Recruiting technical creators and agencies with deterministic referral attribution and transparent payouts.' },
    ],
  },
  {
    id: 'ecommerce-automated-storefronts',
    name: 'E-Commerce & Automated Storefronts',
    lessonCount: 8,
    tier: 'starter',
    priceUsd: 29,
    deliverable: '8 conversion & automation blueprints: multi-rail checkout (BTC/PayPal/Card/Crypto), AEO/GEO product schema, bundle math, and automated fulfillment.',
    lessons: [
      { id: 'eas-01', title: 'Conversion-First Product Architecture & 3-Second Value Clarity', freePreview: true, summary: 'Structuring hero value props, concrete deliverables, and zero-friction checkout buttons above the fold.' },
      { id: 'eas-02', title: 'Multi-Rail Payment Stack: BTC (-10%), PayPal, Card & 300+ Crypto', freePreview: true, summary: 'Eliminating checkout abandonment by giving every buyer their preferred payment rail with instant settlement.' },
      { id: 'eas-03', title: 'Unit Economics, CAC/LTV & Contribution Margin Calculator', freePreview: false, summary: 'Exact spreadsheet formulas for gross margin, payment fees, refund reserve, and profitable ad spend caps.' },
      { id: 'eas-04', title: 'Server-Side Bundles (-15%/-20%) & Annual Billing (-25%)', freePreview: false, summary: 'Increasing Average Order Value and upfront cashflow mathematically without misleading countdown timers.' },
      { id: 'eas-05', title: 'AI-Search E-Commerce: Product JSON-LD, /llms.txt & AI Crawlers', freePreview: false, summary: 'Making your storefront discoverable and citable by ChatGPT, Perplexity, Claude, and Google AI Overviews.' },
      { id: 'eas-06', title: 'Automated Digital & Physical Fulfillment Webhooks', freePreview: false, summary: 'Idempotent webhook verification, instant entitlement issuance, and zero-touch customer delivery.' },
      { id: 'eas-07', title: 'Abandoned Checkout Recovery & UCB1 Conversion Testing', freePreview: false, summary: 'Running honest multi-armed bandit experiments on real revenue outcomes to compound conversion rates.' },
      { id: 'eas-08', title: 'Zero-Downtime Storefront Operations & Encrypted Backups', freePreview: false, summary: 'Protecting live commerce state with WAL checkpoints, AES-256 backups, and 5-minute canary auto-rollback.' },
    ],
  },
];

function getCampuses() {
  return CAMPUSES.map((c) => ({
    id: c.id,
    name: c.name,
    lessonCount: c.lessonCount,
    tier: c.tier,
    priceUsd: c.priceUsd,
    deliverable: c.deliverable,
  }));
}

function getCampusById(campusId) {
  const id = String(campusId || '').trim().toLowerCase();
  return CAMPUSES.find((c) => c.id === id) || null;
}

function getLessonsForCampus(campusId, { authorized = false } = {}) {
  const campus = getCampusById(campusId);
  if (!campus) return null;
  return {
    ok: true,
    campus: {
      id: campus.id,
      name: campus.name,
      lessonCount: campus.lessonCount,
      tier: campus.tier,
      priceUsd: campus.priceUsd,
      deliverable: campus.deliverable,
    },
    authorized: Boolean(authorized),
    disclaimer: LEGAL_DISCLAIMER,
    lessons: campus.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      freePreview: l.freePreview,
      locked: !authorized && !l.freePreview,
      summary: (authorized || l.freePreview) ? l.summary : 'Subscribe to unlock this signed lesson and earn a verifiable Ed25519 certificate.',
    })),
  };
}

function buildSampleLessonMarkdown() {
  return [
    '# ZeusAI Verifiable Academy — Signed Sample Lesson',
    '',
    '> **RISK DISCLAIMER:** ' + LEGAL_DISCLAIMER,
    '',
    '## Lesson 1: Deterministic Position Sizing & Cryptographic Trade Journaling',
    '',
    'Most education platforms sell vague hype ("buy the dip", "trust the signal"). ZeusAI Academy teaches verifiable math and auditable execution.',
    '',
    '### 1. The Exact Position Sizing Formula',
    'Never pick a trade size by emotion. Fix your maximum loss per trade (typically 0.5% to 1.0% of total equity) **before** entering:',
    '',
    '```text',
    'Risk_USD       = Account_Equity * (Risk_Percent / 100)',
    'Stop_Distance  = |Entry_Price - Stop_Loss_Price|',
    'Position_Units = Risk_USD / Stop_Distance',
    'Notional_USD   = Position_Units * Entry_Price',
    '```',
    '',
    '#### Worked Example',
    '- Account Equity: $5,000',
    '- Max Risk per Trade: 1.0% ($50)',
    '- Planned Entry: $100.00 | Invalidation Stop: $95.00 (Stop Distance = $5.00)',
    '- Exact Position Size: `$50 / $5 = 10 units` ($1,000 notional)',
    '- Result: Even if stopped out, your maximum loss is strictly capped at $50 (1%).',
    '',
    '### 2. Expectancy Math (Why Win Rate Alone Is Meaningless)',
    '```text',
    'Expectancy = (Win_Rate * Avg_Win) - ((1 - Win_Rate) * Avg_Loss)',
    '```',
    'A strategy with a 40% win rate and 2.5R average reward has positive expectancy: `(0.40 * 2.5) - (0.60 * 1.0) = +0.40R` per trade. A 70% win rate with 0.3R average reward has negative expectancy: `(0.70 * 0.3) - (0.30 * 1.0) = -0.09R`.',
    '',
    '### 3. Verifiable Execution Habit',
    'Before entering any trade or deploying an AI automation, hash your thesis (entry, invalidation, risk) with SHA-256 and record it. Every lesson and certificate in ZeusAI Academy is signed with Ed25519 so you can independently verify delivery at `https://zeusai.pro/witness`.',
    '',
    '---',
    '*' + LEGAL_DISCLAIMER + '*',
  ].join('\n');
}

function getSignedSampleLesson() {
  const markdown = buildSampleLessonMarkdown();
  const contentHash = crypto.createHash('sha256').update(markdown, 'utf8').digest('hex');
  const payload = {
    type: 'academy_sample_lesson',
    lesson_id: 'ctf-sample-01',
    campus: 'crypto-trading-fundamentals',
    title: 'Deterministic Position Sizing & Cryptographic Trade Journaling',
    content_hash: contentHash,
    issued_at: new Date().toISOString(),
    disclaimer: LEGAL_DISCLAIMER,
  };
  const signed = signContract(payload);
  return {
    ok: true,
    lesson_id: payload.lesson_id,
    campus: payload.campus,
    title: payload.title,
    format: 'markdown',
    content_hash: contentHash,
    markdown,
    disclaimer: LEGAL_DISCLAIMER,
    witness: {
      payload: signed.payload,
      signature: signed.signature,
      pubkey: signed.pubkey,
      signed_at: signed.signed_at,
      verified: verifyContract(signed),
      verify_endpoint: 'https://zeusai.pro/witness.json',
    },
  };
}

function getFullSignedLesson(campusId, lessonId, { authorized = false } = {}) {
  const campus = getCampusById(campusId);
  if (!campus) return { ok: false, error: 'campus_not_found', status: 404 };
  const lesson = campus.lessons.find((l) => l.id === String(lessonId || '').trim());
  if (!lesson) return { ok: false, error: 'lesson_not_found', status: 404 };
  if (!authorized && !lesson.freePreview) {
    return { ok: false, error: 'subscription_required', status: 403, requiredTier: campus.tier };
  }

  let workedExample = '';
  let codeBlock = '';
  if (campus.id === 'ai-automation-business') {
    workedExample = [
      '### 3. Worked Real-World Architecture (' + lesson.title + ')',
      '- **Routing Baseline:** Send 80% of classification/extraction calls to fast sub-$0.15/1M-token models (Groq / DeepSeek) and escalate only complex reasoning to frontier LLMs.',
      '- **Latency & Cost Control:** Enforce hard per-request token budgets, retry with exponential backoff, and log exact USD spend per customer workspace.',
      '- **Verifiable Delivery:** Sign every generated client deliverable with Ed25519 so B2B buyers verify authenticity independently at `/witness`.',
    ].join('\n');
    codeBlock = [
      '### 4. Working Implementation Blueprint (Node.js Multi-LLM Router & Ed25519 Signer)',
      '```javascript',
      '// Zero-dependency cost-cascade router + Ed25519 proof for ' + lesson.id,
      "const crypto = require('crypto');",
      'function selectModelTier(prompt) {',
      '  const len = String(prompt || "").length;',
      '  const needsReasoning = /architect|audit|legal|security|math|debug/i.test(prompt);',
      '  if (!needsReasoning && len < 1200) return { tier: "fast", model: "llama-3.3-70b-versatile", estPer1M: 0.15 };',
      '  return { tier: "frontier", model: "deepseek-reasoner", estPer1M: 0.55 };',
      '}',
      'function signDeliverable(payload, privateKeyPem) {',
      '  const canonical = JSON.stringify(payload, Object.keys(payload).sort());',
      "  const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');",
      "  const sig = crypto.sign(null, Buffer.from(canonical), privateKeyPem).toString('base64');",
      '  return { sha256, signature: sig, signedAt: new Date().toISOString() };',
      '}',
      '```',
    ].join('\n');
  } else if (campus.id === 'defi-onchain-analysis') {
    workedExample = [
      '### 3. Worked On-Chain Data Walkthrough (' + lesson.title + ')',
      '- **Mempool & UTXO Inspection:** Query live recommended sat/vB fees (`fastestFee`, `halfHourFee`, `economyFee`) before consolidating UTXOs — avoiding 3x-5x fee spikes during congestion.',
      '- **DEX Pool Math (`x * y = k`):** In a 50/50 constant-product pool, a `2x` relative price change causes `5.72%` Impermanent Loss (`IL = 2*sqrt(r)/(1+r) - 1`); always compare expected fee APR against exact IL.',
      '- **Smart Contract Hygiene:** Verify proxy implementation address, owner timelock delay (`>= 48h`), and multisig threshold (`>= 3-of-5`) directly on-chain before depositing liquidity.',
    ].join('\n');
    codeBlock = [
      '### 4. Live Bitcoin Mempool & AMM Impermanent Loss Script (Node.js)',
      '```javascript',
      '// On-chain fee + AMM impermanent loss verifier for ' + lesson.id,
      'async function inspectBitcoinMempool() {',
      "  const res = await fetch('https://mempool.space/api/v1/fees/recommended');",
      '  const fees = await res.json(); // { fastestFee, halfHourFee, hourFee, economyFee }',
      '  return { satPerVbyteFast: fees.fastestFee, satPerVbyteEconomy: fees.economyFee };',
      '}',
      'function impermanentLossPct(priceRatio) {',
      '  const r = Number(priceRatio);',
      '  return Number((((2 * Math.sqrt(r)) / (1 + r) - 1) * 100).toFixed(2));',
      '}',
      '// Example: 2x price move => -5.72% IL; 4x price move => -20.00% IL',
      '```',
    ].join('\n');
  } else if (campus.id === 'risk-management') {
    workedExample = [
      '### 3. Worked Quantitative Risk Breakdown (' + lesson.title + ')',
      '- **Account & Cap:** `$10,000` equity with a strict `1.0%` (`$100`) per-trade risk ceiling and a hard `3.0%` daily circuit breaker.',
      '- **Fractional Kelly Scaling:** If `Win% = 45%` and `Payoff = 2.2R`, Full Kelly is `0.45 - (0.55 / 2.2) = 20.0%` (far too volatile); `0.25x Kelly` caps variance cleanly while preserving compounding.',
      '- **Drawdown Symmetry:** A `25%` drawdown requires `+33.3%` to break even; a `50%` drawdown requires `+100%` — prevention always dominates recovery.',
    ].join('\n');
    codeBlock = [
      '### 4. Quantitative Risk, Kelly & Drawdown Recovery Formulas',
      '```text',
      '1. Max_Risk_USD      = Account_Equity * (Risk_Pct / 100)       // Cap <= 1.0%',
      '2. Position_Units    = Max_Risk_USD / |Entry_Price - Stop_Loss|',
      '3. Expectancy_R      = (Win_Rate * Avg_Win_R) - ((1 - Win_Rate) * 1.0)',
      '4. Fractional_Kelly  = 0.25 * (Win_Rate - ((1 - Win_Rate) / Avg_Win_R))',
      '5. Recovery_Gain_Pct = (Drawdown / (1 - Drawdown)) * 100',
      '```',
    ].join('\n');
  } else if (campus.id === 'ai-agency-client-acquisition') {
    workedExample = [
      '### 3. Worked B2B Proof-Before-Pay Funnel (' + lesson.title + ')',
      '- **Step 1 (Automated Prospect Audit):** Run a live 12-point AI-Search scan on the prospect domain (`npx zeusai-audit prospect.com`) to capture exact missing files (`/llms.txt`, JSON-LD, HSTS/CSP).',
      '- **Step 2 (Value-First Fix):** Send 1 concrete, ready-to-deploy snippet upfront — proving technical competence in 30 seconds without hype.',
      '- **Step 3 (Fixed-Scope Ladder):** Convert at `$49-$199` implementation pack + `$299/mo` automated weekly drift-watch retainer with B2B tax invoice.',
    ].join('\n');
    codeBlock = [
      '### 4. Copy-Paste B2B Proof-Before-Pay Outreach & Scope Template',
      '```markdown',
      'Subject: Found 3 verifiable AI-Search & Security gaps on {{domain}} (free fix attached)',
      '',
      'Hi {{first_name}},',
      'I ran a live 12-point scan on {{domain}} and noticed: (1) missing /llms.txt, (2) missing Schema.org JSON-LD, (3) missing HSTS/CSP headers.',
      'Here is a ready-to-paste <head> fix you can deploy today at zero cost. If you want the complete Deployable Fix Pack + weekly drift monitoring, we deliver fixed-scope with an Ed25519-signed receipt and B2B tax invoice.',
      '```',
    ].join('\n');
  } else if (campus.id === 'ecommerce-automated-storefronts') {
    workedExample = [
      '### 3. Worked Storefront Conversion & Margin Math (' + lesson.title + ')',
      '- **Unit Economics:** `$49.00` offer − `$2.00` COGS/compute − `$1.70` payment processing − `$2.45` 5% refund reserve = `$42.85` Contribution Margin (`87.4%`).',
      '- **Multi-Rail Checkout Lift:** Offering BTC Direct (`-10%`), PayPal, Card, and 300+ Crypto recovers international buyers blocked by single-processor declines.',
      '- **AI-Search Discovery:** Publishing `/llms.txt` + `Product` JSON-LD lets ChatGPT Search and Perplexity cite exact product pricing and availability directly.',
    ].join('\n');
    codeBlock = [
      '### 4. Drop-In E-Commerce Product JSON-LD & Unit Economics Formula',
      '```html',
      '<script type="application/ld+json">',
      '{"@context":"https://schema.org","@type":"Product","name":"Your Offer","offers":{"@type":"Offer","price":"49.00","priceCurrency":"USD","availability":"https://schema.org/InStock"}}',
      '</script>',
      '```',
      '```text',
      'Contribution_Margin = Price - COGS - Payment_Fee - Refund_Reserve',
      'Max_Profitable_CAC  = Contribution_Margin * 0.40',
      '```',
    ].join('\n');
  } else {
    workedExample = [
      '### 3. Worked Execution & Liquidity Walkthrough (' + lesson.title + ')',
      '- **Order Book & Slippage Check:** Before executing a `$1,000` market order, sum top-of-book depth across bid/ask levels; if top-3 depth `< 5x` order size, switch to post-only limit orders to eliminate taker slippage.',
      '- **Fee Drag Control:** Round-trip taker fees (`0.10%`–`0.20%`) compound rapidly on short timeframes; compute breakeven R-multiple after fees before entering.',
      '- **Pre-Trade Notarization:** Hash Entry, Invalidation Stop, Target, and UTC timestamp with Ed25519 at `/academy#thesis-notary` before risking capital.',
    ].join('\n');
    codeBlock = [
      '### 4. Quantitative Execution Formula — Order Book Slippage, Sizing & Breakeven',
      '```text',
      '1. Slippage_Bps   = ((Avg_Fill_Price - Mid_Price) / Mid_Price) * 10000',
      '2. Max_Risk_USD   = Account_Equity * (Risk_Pct / 100)   // Keep <= 1.0%',
      '3. Position_Units = Max_Risk_USD / |Planned_Entry - Invalidation_Stop|',
      '4. Net_Expectancy = (Win_Rate * Avg_Win_R) - ((1 - Win_Rate) * 1.0) - Fee_Drag_R',
      '5. Pre-Trade Hash = SHA256(Asset + Direction + Entry + Stop + Target + UTC)',
      '```',
    ].join('\n');
  }

  const markdown = [
    `# ${campus.name} — ${lesson.title}`,
    '',
    `> **RISK DISCLAIMER:** ${LEGAL_DISCLAIMER}`,
    '',
    `## Lesson ID: \`${lesson.id}\` · Campus: \`${campus.id}\``,
    '',
    '### 1. Executive Objective & Concrete Deliverable',
    lesson.summary,
    '',
    '### 2. Step-by-Step Execution Framework',
    '1. **Baseline Measurement:** Capture your starting state, live metrics, or current configuration before changing anything.',
    '2. **Deterministic Setup:** Apply the exact formula, script, or checklist below without skipping validation.',
    '3. **Bounded Dry-Run:** Test on a strictly bounded unit (staging endpoint, paper calculation, or small cap) and verify every output independently.',
    '4. **Cryptographic Proof:** Timestamp your parameters or shipped artifact at `/witness` so your progress is publicly verifiable.',
    '',
    workedExample,
    '',
    codeBlock,
    '',
    '### 5. Common Pitfalls & Failure Modes to Avoid',
    '- **Hindsight Bias:** Never edit your thesis or metrics after the outcome; sign parameters BEFORE execution.',
    '- **Over-Sizing / Over-Complexity:** Keep risk per decision bounded and ship working minimum viable assets first.',
    '- **Unverified Claims:** Always validate with live HTTP checks, real math, or SHA-256 hashes.',
    '',
    '### 6. Verification & Mastery Action Step',
    '1. Ask the **24/7 AI Mentor** on `/academy` any specific question about applying this lesson to your exact situation.',
    '2. Submit your live work artifact in the **Proof-of-Execution Challenge** to mint an employer/client-verifiable `/witness/exec_…` credential.',
    '3. Mark this lesson complete to issue your Ed25519 completion certificate at `/witness/:id`.',
    '',
    '---',
    '*' + LEGAL_DISCLAIMER + '*',
  ].join('\n');

  const contentHash = crypto.createHash('sha256').update(markdown, 'utf8').digest('hex');
  const payload = {
    type: 'academy_lesson_delivery',
    campus: campus.id,
    lesson_id: lesson.id,
    title: lesson.title,
    content_hash: contentHash,
    issued_at: new Date().toISOString(),
    disclaimer: LEGAL_DISCLAIMER,
  };
  const signed = signContract(payload);
  return {
    ok: true,
    campus: campus.id,
    campusName: campus.name,
    lesson_id: lesson.id,
    title: lesson.title,
    freePreview: lesson.freePreview,
    content_hash: contentHash,
    markdown,
    disclaimer: LEGAL_DISCLAIMER,
    witness: {
      payload: signed.payload,
      signature: signed.signature,
      pubkey: signed.pubkey,
      signed_at: signed.signed_at,
      verified: verifyContract(signed),
    },
  };
}

module.exports = {
  LEGAL_DISCLAIMER,
  CAMPUSES,
  getCampuses,
  getCampusById,
  getLessonsForCampus,
  getFullSignedLesson,
  getSignedSampleLesson,
};
