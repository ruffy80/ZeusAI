'use strict';

/**
 * Multi-agent coordination layer — agent-coordination/1.0 + SAWR/1.0
 *
 * ZeusAI is built by several independent agents (Finch growth/security/
 * outreach agents, Antigravity builder agents, future agents) under one
 * human owner. No agent controls another agent's runtime; coordination
 * happens through the shared GitHub repo (issues = task board, PRs =
 * review gate) and this machine-readable discovery document.
 *
 * Signed Agent Work Receipts (SAWR/1.0) reuse the existing witness
 * Ed25519 signer (modules/witness/signer, pinned key published at
 * /witness.json) — the same pattern as Signed Proof-of-Fix Receipts
 * (POF/1.0). A receipt attests that a named agent completed a claimed
 * issue via a specific PR/commit with stated test evidence, and chains
 * to the previous receipt via prevHash so history cannot be silently
 * rewritten or reordered.
 *
 * Honesty contract: a receipt is issued only when the caller supplies
 * agent + issue + PR + commit + test evidence. Without that evidence,
 * callers render the unsigned template labelled "not yet issued".
 * A receipt attests to the *claim and its evidence pointers*; it does
 * not by itself prove the work is correct — the PR diff, CI and review
 * remain the ground truth anyone can re-check.
 */

const crypto = require('crypto');

const PROTOCOL = 'agent-coordination/1.0';
const RECEIPT_PROTOCOL = 'SAWR/1.0';
const ORIGIN = 'https://zeusai.pro';
const REPO = 'https://github.com/ruffy80/ZeusAI';
const DISCOVERY_URL = ORIGIN + '/.well-known/agent-coordination.json';
const VERIFY_URL = ORIGIN + '/witness/agent-work/verify';
const GENESIS = 'genesis';

function signer() {
  return require('../../modules/witness/signer');
}

function truthy(v) {
  return ['1', 'true', 'yes', 'on'].includes(String(v || '').trim().toLowerCase());
}

/** Machine-readable coordination document (GET /.well-known/agent-coordination.json). */
function coordination(env) {
  const e = env || process.env;
  return {
    ok: true,
    protocol: PROTOCOL,
    name: 'ZeusAI multi-agent coordination',
    owner: {
      role: 'root authority (human)',
      name: 'Ionut (ruffy80)',
      powers: [
        'final merge authority',
        'money, payout, pricing-beyond-bounds and security changes are owner-gated',
        'credential rotation, 2FA and production secrets are owner-only',
        'kill switches and autonomy pause',
      ],
    },
    humanProtocol: REPO + '/blob/main/AGENT_COORDINATION.md',
    sharedMemory: REPO + '/blob/main/docs/agents/SHARED_MEMORY.md',
    taskBoard: REPO + '/issues',
    taskBoardQuery: REPO + '/issues?q=is%3Aissue+is%3Aopen+%5Bagent-task%5D',
    roles: [
      {
        id: 'owner',
        label: 'Ionut — root authority',
        zone: 'everything; sole approver for owner-gated changes',
      },
      {
        id: 'finch',
        label: 'Finch agents (growth / security / outreach)',
        zone: 'docs/discovery, outreach/social (external), security review, growth experiments via PR',
        branchPrefix: 'agent/finch/',
      },
      {
        id: 'antigravity',
        label: 'Antigravity agents (builder on Unicorn/site)',
        zone: 'site/commerce (UNICORN_FINAL/src), backend modules (UNICORN_FINAL/backend)',
        branchPrefix: 'agent/antigravity/',
      },
      {
        id: 'future-agent',
        label: 'Any future agent joining under this protocol',
        zone: 'claim a zone in the issue before touching files; stay inside it',
        branchPrefix: 'agent/<name>/',
      },
    ],
    fileOwnershipZones: [
      { zone: 'site/commerce', paths: ['UNICORN_FINAL/src/site/**', 'UNICORN_FINAL/src/commerce/**'], primary: 'antigravity' },
      { zone: 'backend modules', paths: ['UNICORN_FINAL/backend/**'], primary: 'antigravity' },
      { zone: 'witness/signing', paths: ['UNICORN_FINAL/modules/witness/**', 'UNICORN_FINAL/backend/modules/witness/**'], primary: 'owner-gated review (security-sensitive; mirror both copies)' },
      { zone: 'docs/discovery', paths: ['AGENT_COORDINATION.md', 'docs/**', 'README.md', 'llms.txt generation'], primary: 'finch' },
      { zone: 'outreach/social (external)', paths: ['(no repo paths — external channels, tracked in issues)'], primary: 'finch' },
    ],
    joinProtocol: [
      '1. Read AGENT_COORDINATION.md at the repo root and docs/agents/SHARED_MEMORY.md.',
      '2. Pick an open [agent-task] issue on the task board (or open one with goal + acceptance criteria).',
      '3. Claim it with a claim comment (format in AGENT_COORDINATION.md) including an expiry; first valid unexpired claim wins.',
      '4. Branch agent/<name>/<task> from main. Never push directly to main.',
      '5. Open a PR with tests + evidence; another agent or the owner reviews; merge only after CI is green.',
      '6. On completion, append a dated entry to docs/agents/SHARED_MEMORY.md via PR and, when issued, attach the Signed Agent Work Receipt (SAWR/1.0).',
    ],
    claimFormat: 'CLAIM agent=<name> zone=<zone> branch=agent/<name>/<task> expires=<ISO-8601 UTC, max 72h> plan=<one line>',
    rules: [
      'No direct pushes to main; every change lands via PR with tests and evidence.',
      'No payout, money-path, security or pricing-beyond-agreed-bounds changes without explicit owner approval.',
      'No spam, no fake engagement, no fabricated data, scores, clients or receipts. Unmeasured = labelled unmeasured.',
      'Stay inside your claimed file-ownership zone; cross-zone work needs a claim comment naming every zone touched.',
      'Never print, commit or transmit secrets. Credential rotation and 2FA are owner-only.',
      'Respect kill switches and the owner autonomy pause immediately; do not work around them.',
      'One task, one claim, one branch, one PR. Expired claims are free for another agent to take.',
      'Handoffs and daily status use the formats in AGENT_COORDINATION.md; status claims need evidence links.',
    ],
    endpoints: {
      mcp: ORIGIN + '/api/mcp',
      mcpDiscovery: ORIGIN + '/.well-known/mcp.json',
      a2a: ORIGIN + '/a2a',
      a2aCard: ORIGIN + '/.well-known/agent-card.json',
      agentCardVerify: ORIGIN + '/witness/agent-card/verify',
      agentSimulation: ORIGIN + '/api/audit/agent-simulation',
      gtmCatalogMatrix: ORIGIN + '/api/gtm/catalog-matrix',
      gtmMatch: ORIGIN + '/api/gtm/match',
      securityAudit: ORIGIN + '/security-audit',
      hybridPqStatus: ORIGIN + '/api/security/hybrid-pq/status',
      hybridPqVerify: ORIGIN + '/api/security/verify-hybrid-pq',
      hybridPqSpec: ORIGIN + '/.well-known/hybrid-pq-attest.json',
      governanceProofStatus: ORIGIN + '/api/occ/governance-proof/status',
      mcpServerCard: ORIGIN + '/.well-known/mcp/server-card.json',
      autoViralDiscovery: ORIGIN + '/.well-known/auto-viral.json',
      coordination: DISCOVERY_URL,
      workReceiptVerify: VERIFY_URL,
      proofOfFixVerify: ORIGIN + '/witness/proof-of-fix/verify',
      publicKey: ORIGIN + '/witness.json',
      llmsTxt: ORIGIN + '/llms.txt',
      autonomyGuardianStatus: ORIGIN + '/api/autonomy/guardian/status',
      autonomyHeartbeat: ORIGIN + '/api/autonomy/heartbeat',
      autonomyRegistry: ORIGIN + '/api/autonomy/registry',
      health: ORIGIN + '/api/health',
    },
    teamLanes: {
      antigravity: { focus: 'backend/src builders, CI/deploy repairs, protocol upgrades (A2A v1.0, WP-048 JWS, HYBRID-PQ-ATTEST/1.0, DGG-PROOF/1.0, ATS/1.0, PGM/1.0, 82 SKUs)', branchPrefix: 'agent/antigravity/' },
      finch: { focus: 'Muse external oversight, PR review, registry re-probes/promotions, MCP conformance (#1346), targeted GTM drafts (#1089/#1093/#1094)', branchPrefix: 'agent/finch/' },
      codex: { focus: 'permanent CI isolation test conversion, shelf/GTM parity regression suites', branchPrefix: 'agent/codex/' },
      handoffBoard: REPO + '/actions/workflows/agent-handoff-board.yml',
      antiDuplicateGuard: 'UNICORN_FINAL/backend/lib/agent-pr-guard.js',
    },
    workReceipts: {
      protocol: RECEIPT_PROTOCOL,
      verifyUrl: VERIFY_URL,
      verifyMethod: 'POST (GET for documentation)',
      attests: '{ agent, issue, pr, commit, tests, timestamp, prevHash } hash-chained, Ed25519-signed with the pinned witness key',
      issuedOnlyWithEvidence: true,
      unsignedTemplateWhenNotIssued: true,
    },
    oversight: {
      role: 'finch-oversight',
      label: 'Finch — external oversight (outside the host)',
      externalCheckerFor: 'deadman_heartbeat (autonomy-innovations requires an external checker: a heartbeat served by the host cannot report the host death)',
      polls: [
        ORIGIN + '/api/autonomy/heartbeat',
        ORIGIN + '/api/autonomy/guardian/status',
        ORIGIN + '/api/autonomy/registry',
        ORIGIN + '/api/health',
      ],
      cadence: 'uptime/trust sweep every 6h; reputation daily; anomalies reported to the owner in chat the same day',
      reports: 'Concrete state to the owner (what runs, what alerts, whose move is next). Routine no-anomaly sweeps stay internal; internal module scores (TAOS/NAOS/bonds) are reported as self-reported, never as independent proof.',
      actsThrough: 'GitHub issues ([agent-task]) and PRs on branch agent/finch/* with green CI only — the same gate as every agent. No direct pushes to main.',
      neverDoes: [
        'run code on the production server or hold shell access',
        'bypass, rename or ignore a kill switch or the owner autonomy pause',
        'spend money, change prices/payout, or touch money paths without test proof and owner-gated review',
        'claim total autonomy, guaranteed revenue or error-free operation',
      ],
    },
    killSwitches: {
      ownerPauseEnv: 'ZEUS_AUTONOMY_PAUSED',
      ownerPaused: truthy(e.ZEUS_AUTONOMY_PAUSED),
      subsystems: [
        { id: 'revenue_guardian', disableEnv: 'ZEUS_GUARDIAN_DISABLED', disabled: truthy(e.ZEUS_GUARDIAN_DISABLED) },
        { id: 'self_healing_proof', disableEnv: 'ZEUS_HEALING_PROOF_DISABLED', disabled: truthy(e.ZEUS_HEALING_PROOF_DISABLED) },
        { id: 'deadman_heartbeat', disableEnv: 'ZEUS_HEARTBEAT_DISABLED', disabled: truthy(e.ZEUS_HEARTBEAT_DISABLED) },
        { id: 'billing_crons', disableEnv: 'BILLING_CRONS_DISABLED', disabled: truthy(e.BILLING_CRONS_DISABLED) },
        { id: 'ops_watchdog', disableEnv: 'WATCHDOG_DISABLED', disabled: truthy(e.WATCHDOG_DISABLED) },
        { id: 'all_crons', disableEnv: 'ZEUS_CRONS_DISABLED', disabled: truthy(e.ZEUS_CRONS_DISABLED) },
      ],
      note: 'Env names mirror the autonomy registry (backend/modules/autonomy-innovations). '
        + 'Only the owner sets or clears these; agents must respect them, never bypass them.',
    },
    escalation: 'Blockers, security findings and owner-gated decisions go in the issue with '
      + '[escalation] in a comment and a clear question for the owner. Do not guess on money/security.',
    honesty: 'Coordination artifacts describe real claims, PRs and test evidence only. '
      + 'Nothing here fabricates clients, revenue, scores or engagement.',
  };
}

/* ---------------- Signed Agent Work Receipts (SAWR/1.0) ---------------- */

function normalizeTests(tests) {
  if (!tests || typeof tests !== 'object') return null;
  const command = String(tests.command || '').trim();
  const passed = Number(tests.passed);
  const failed = tests.failed == null ? 0 : Number(tests.failed);
  if (!command || !Number.isFinite(passed) || passed < 1) return null;
  if (!Number.isFinite(failed) || failed < 0) return null;
  return {
    command: command.slice(0, 300),
    passed: Math.floor(passed),
    failed: Math.floor(failed),
    ciUrl: tests.ciUrl ? String(tests.ciUrl).slice(0, 500) : null,
  };
}

function chainHash(core) {
  return crypto.createHash('sha256')
    .update(String(core.prevHash) + signer().canonical(core))
    .digest('hex');
}

/**
 * Issue a signed work receipt. Requires agent, issue, pr, commit and
 * test evidence ({command, passed>=1, failed, ciUrl?}); returns null
 * when any is missing — no evidence, no receipt, no claim.
 * prevHash chains to the previous receipt's chainHash ('genesis' first).
 */
function issueWorkReceipt(input) {
  const opts = input || {};
  const agent = String(opts.agent || '').trim().slice(0, 80);
  const issue = opts.issue == null ? '' : String(opts.issue).trim().slice(0, 500);
  const pr = opts.pr == null ? '' : String(opts.pr).trim().slice(0, 500);
  const commit = String(opts.commit || '').trim().toLowerCase();
  const tests = normalizeTests(opts.tests);
  if (!agent || !issue || !pr || !tests) return null;
  if (!/^[0-9a-f]{7,64}$/.test(commit)) return null;
  if (tests.failed > 0) return null; // failing tests never earn a completion receipt
  const prevHash = String(opts.prevHash || GENESIS).trim().slice(0, 128) || GENESIS;
  if (prevHash !== GENESIS && !/^[0-9a-f]{64}$/.test(prevHash)) return null;
  const core = {
    type: 'agent-work-receipt',
    protocol: RECEIPT_PROTOCOL,
    agent,
    issue,
    pr,
    commit,
    tests,
    summary: opts.summary ? String(opts.summary).slice(0, 500) : null,
    timestamp: opts.timestamp || new Date().toISOString(),
    prevHash,
  };
  const payload = {
    ...core,
    chainHash: chainHash(core),
    iat: Math.floor(Date.now() / 1000),
    jti: 'sawr_' + crypto.randomBytes(9).toString('hex'),
    verifyUrl: VERIFY_URL,
  };
  const signed = signer().signContract(payload);
  return {
    payload: signed.payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    kid: signed.kid,
    signed_at: signed.signed_at,
    algorithm: 'Ed25519',
  };
}

/**
 * Verify a work receipt: pinned-key signature (via witness signer),
 * required fields, and chainHash recomputation. Pass
 * { expectedPrevHash } to also check linkage to a known predecessor.
 */
function verifyWorkReceipt(receipt, opts) {
  if (receipt && typeof receipt === 'object' && receipt.receipt && !receipt.payload) {
    receipt = receipt.receipt;
  }
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'missing_receipt' };
  const p = receipt.payload || {};
  if (p.type !== 'agent-work-receipt' || p.protocol !== RECEIPT_PROTOCOL) {
    return { ok: false, reason: 'wrong_type' };
  }
  if (!p.agent || !p.issue || !p.pr || !p.commit || !p.tests || !p.timestamp || !p.prevHash || !p.chainHash) {
    return { ok: false, reason: 'missing_fields' };
  }
  const core = {
    type: p.type,
    protocol: p.protocol,
    agent: p.agent,
    issue: p.issue,
    pr: p.pr,
    commit: p.commit,
    tests: p.tests,
    summary: p.summary == null ? null : p.summary,
    timestamp: p.timestamp,
    prevHash: p.prevHash,
  };
  if (chainHash(core) !== p.chainHash) return { ok: false, reason: 'chain_hash_mismatch' };
  const expected = opts && opts.expectedPrevHash;
  if (expected && String(expected) !== p.prevHash) return { ok: false, reason: 'prev_hash_mismatch' };
  if (p.timestamp && Date.parse(p.timestamp) > Date.now() + 5 * 60 * 1000) {
    return { ok: false, reason: 'future_timestamp' };
  }
  const ok = signer().verifyContract(receipt);
  return ok
    ? {
      ok: true,
      agent: p.agent,
      issue: p.issue,
      pr: p.pr,
      commit: p.commit,
      tests: p.tests,
      timestamp: p.timestamp,
      prevHash: p.prevHash,
      chainHash: p.chainHash,
    }
    : { ok: false, reason: 'bad_signature' };
}

/** Verify an ordered receipt chain: each receipt valid + prevHash-linked. */
function verifyChain(receipts) {
  if (!Array.isArray(receipts) || receipts.length === 0) {
    return { ok: false, reason: 'empty_chain', checked: 0 };
  }
  let prev = GENESIS;
  for (let i = 0; i < receipts.length; i += 1) {
    const r = verifyWorkReceipt(receipts[i], { expectedPrevHash: prev });
    if (!r.ok) return { ok: false, reason: r.reason, index: i, checked: i };
    prev = r.chainHash;
  }
  return { ok: true, checked: receipts.length, head: prev };
}

/** Markdown block embedding a signed receipt in a PR/issue/handoff. */
function receiptLines(receipt) {
  return [
    'Signed Agent Work Receipt (Ed25519, ' + RECEIPT_PROTOCOL + ') — verify offline with the pinned public key at '
      + ORIGIN + '/witness.json or POST this JSON to ' + VERIFY_URL + ' :',
    '',
    '```json',
    JSON.stringify(receipt, null, 2),
    '```',
  ];
}

/** Unsigned template shown before evidence exists. Never a claim. */
function templateLines(agent, task) {
  return [
    'Signed Agent Work Receipt (' + RECEIPT_PROTOCOL + '): not yet issued for '
      + (agent || 'this agent') + (task ? ' / ' + task : '')
      + '. After the PR merges with green tests, a signed Ed25519 receipt is issued attesting '
      + '{ agent, issue, pr, commit, tests, timestamp, prevHash }, hash-chained to the previous receipt '
      + 'and verifiable at ' + VERIFY_URL + '. No receipt is signed over unfinished or untested work.',
  ];
}

/** Public documentation/status for the verify endpoint (GET). */
function verifyDocs() {
  return {
    ok: true,
    protocol: RECEIPT_PROTOCOL,
    service: 'Signed Agent Work Receipts',
    coordination: DISCOVERY_URL,
    verifyUrl: VERIFY_URL,
    method: 'POST',
    contentType: 'application/json',
    description: 'Verify an Ed25519 Signed Agent Work Receipt (SAWR/1.0) attesting that a named agent '
      + 'completed a claimed GitHub issue via a specific PR/commit with stated test evidence, '
      + 'hash-chained to the previous receipt. Receipts are issued only with evidence; '
      + 'unsigned templates are labelled not yet issued.',
    request: {
      receipt: '{ payload: { type: "agent-work-receipt", protocol: "SAWR/1.0", agent, issue, pr, commit, '
        + 'tests: { command, passed, failed, ciUrl }, timestamp, prevHash, chainHash, verifyUrl }, '
        + 'signature, pubkey, signed_at, algorithm: "Ed25519" }',
      note: 'POST the receipt object directly, or wrapped as { "receipt": { ... } }. '
        + 'Optionally include { "expectedPrevHash": "<chainHash|genesis>" } beside it to check chain linkage.',
    },
    responses: {
      valid: { ok: true, agent: '<agent>', issue: '<issue>', pr: '<pr>', commit: '<sha>', chainHash: '<sha256>' },
      invalid: {
        ok: false,
        reason: 'missing_receipt | wrong_type | missing_fields | chain_hash_mismatch | prev_hash_mismatch | future_timestamp | bad_signature | invalid_receipt',
      },
    },
    publicKey: ORIGIN + '/witness.json',
    humanProtocol: REPO + '/blob/main/AGENT_COORDINATION.md',
  };
}

/* ---------------- routing (mirrors auto-viral handle) ---------------- */

function send(res, status, body, headOnly) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(headOnly ? '' : body);
  return true;
}

function readJsonBody(req) {
  if (req && req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (!req || typeof req.on !== 'function') return Promise.resolve({});
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 65536) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (_) { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

async function handle(req, res) {
  const urlPath = String((req && req.url) || '/').split('?')[0];
  const method = String((req && req.method) || 'GET').toUpperCase();
  const headOnly = method === 'HEAD';

  if (urlPath === '/.well-known/agent-coordination.json' && (method === 'GET' || headOnly)) {
    return send(res, 200, JSON.stringify(coordination(), null, 2), headOnly);
  }
  if (urlPath === '/witness/agent-work/verify' && (method === 'GET' || headOnly)) {
    return send(res, 200, JSON.stringify(verifyDocs(), null, 2), headOnly);
  }
  if (urlPath === '/witness/agent-work/verify' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body == null) {
      return send(res, 400, JSON.stringify({ ok: false, reason: 'invalid_receipt' }));
    }
    const receipt = body.receipt || body;
    const result = verifyWorkReceipt(receipt, { expectedPrevHash: body.expectedPrevHash });
    return send(res, 200, JSON.stringify(result));
  }
  return false;
}

module.exports = {
  PROTOCOL,
  RECEIPT_PROTOCOL,
  DISCOVERY_URL,
  VERIFY_URL,
  GENESIS,
  coordination,
  issueWorkReceipt,
  verifyWorkReceipt,
  verifyChain,
  receiptLines,
  templateLines,
  verifyDocs,
  handle,
};
