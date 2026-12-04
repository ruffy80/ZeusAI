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
    'Before entering any trade or deploying an AI automation, hash your thesis (entry, invalidation, risk) with SHA-256 and record it. Every lesson and certificate in ZeusAI Academy is signed with Ed25519 so you can independently verify delivery at `https://zeusai.pro/witness.json`.',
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

  const codeBlock = campus.id === 'ai-automation-business'
    ? [
      '### Working Implementation Blueprint (Node.js — Zero Dependencies)',
      '```javascript',
      '// Production-ready verifiable delivery snippet for ' + lesson.id,
      "const crypto = require('crypto');",
      'function signDeliverable(payload, privateKeyPem) {',
      '  const canonical = JSON.stringify(payload, Object.keys(payload).sort());',
      "  const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');",
      "  const sig = crypto.sign(null, Buffer.from(canonical), privateKeyPem).toString('base64');",
      '  return { sha256, signature: sig, signedAt: new Date().toISOString() };',
      '}',
      '```',
    ].join('\n')
    : [
      '### Quantitative Execution Formula & Audit Checklist',
      '```text',
      '1. Max_Risk_USD   = Account_Equity * (Risk_Pct / 100)   // Keep <= 1.0%',
      '2. Stop_Distance  = |Planned_Entry - Invalidation_Stop|',
      '3. Position_Units = Max_Risk_USD / Stop_Distance',
      '4. Expectancy_R   = (Win_Rate * Avg_Win_R) - ((1 - Win_Rate) * 1.0)',
      '5. Pre-Trade Hash = SHA256(Asset + Direction + Entry + Stop + Target + UTC)',
      '```',
    ].join('\n');

  const markdown = [
    `# ${campus.name} — ${lesson.title}`,
    '',
    `> **RISK DISCLAIMER:** ${LEGAL_DISCLAIMER}`,
    '',
    `## Lesson ID: \`${lesson.id}\` · Campus: \`${campus.id}\``,
    '',
    '### Core Objective',
    lesson.summary,
    '',
    codeBlock,
    '',
    '### Verification & Action Step',
    '1. Apply the formula or code template above to a real test case (zero hindsight editing).',
    '2. Record your pre-execution parameters using the Ed25519 Thesis Notary on `/academy`.',
    '3. Mark this lesson complete to mint your publicly verifiable Ed25519 certificate at `/witness/:id`.',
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
