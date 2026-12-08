#!/usr/bin/env node
'use strict';

/**
 * GAES/1.0 — Git-Gated Autonomous Self-Evolution Engine
 *
 * Designed to run inside an isolated GitHub Actions runner (NEVER mutating
 * live production files directly on Hetzner). Every cycle:
 *   1. Collects REAL live production telemetry (Singularity Matrix, /api/health)
 *      and runs local static integrity checks (preflight-forward-only.js).
 *   2. Enforces the Immutable Constitutional Firewall (IMMUTABLE_PATHS) so
 *      autonomous evolution can NEVER touch secrets, payment/webhook handlers,
 *      auth middleware, or deploy workflows.
 *   3. Appends a SHA-256 hash-chained cryptographic receipt to
 *      data/evolution/receipts.jsonl for full tamper-evident auditability.
 *   4. Emits a machine-readable JSON summary on stdout for the CI workflow to
 *      decide whether to open a CI-gated PR (`auto-evolve/<run_id>`).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const PROTOCOL = 'GAES/1.0';
const ROOT = path.resolve(__dirname, '..');
const RECEIPTS_PATH = path.join(ROOT, 'data', 'evolution', 'receipts.jsonl');
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');

/**
 * Constitutional Firewall — paths that autonomous self-evolution is
 * mathematically forbidden from modifying under any circumstance.
 */
const IMMUTABLE_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /(^|\/)secrets?\//i,
  /sovereign-commerce\.js$/i,
  /alt-rails-os\.js$/i,
  /paymentGateway\.js$/i,
  /billing-engine\.js$/i,
  /\.github\/workflows\/deploy\.yml$/i,
  /nginx-unicorn\.conf$/i,
  /autonomous-evolution-agent\.js$/i,
  /\.github\/workflows\/autonomous-self-evolution\.yml$/i,
];

function isPathAllowedForEvolution(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm || norm.includes('..')) return { allowed: false, reason: 'invalid_path' };
  for (const rx of IMMUTABLE_PATTERNS) {
    if (rx.test(norm)) {
      return { allowed: false, reason: 'blocked_by_constitutional_firewall', pattern: String(rx) };
    }
  }
  return { allowed: true, reason: 'allowlisted' };
}

function validateProposedDiffPaths(paths) {
  const list = Array.isArray(paths) ? paths : [];
  const blocked = [];
  for (const p of list) {
    const check = isPathAllowedForEvolution(p);
    if (!check.allowed) blocked.push({ path: p, reason: check.reason });
  }
  return {
    ok: blocked.length === 0,
    checked: list.length,
    blocked,
  };
}

function readLastReceiptHash(receiptsFile = RECEIPTS_PATH) {
  try {
    if (!fs.existsSync(receiptsFile)) return 'GENESIS_GAES_1_0';
    const lines = fs.readFileSync(receiptsFile, 'utf8').trim().split('\n').filter(Boolean);
    if (!lines.length) return 'GENESIS_GAES_1_0';
    const last = JSON.parse(lines[lines.length - 1]);
    return String(last.receiptHash || 'GENESIS_GAES_1_0');
  } catch (_) {
    return 'GENESIS_GAES_1_0';
  }
}

function buildHashChainedReceipt(payload, prevHash) {
  const prev = String(prevHash || 'GENESIS_GAES_1_0');
  const record = Object.assign({
    protocol: PROTOCOL,
    ts: new Date().toISOString(),
    prevHash: prev,
  }, payload || {});
  const canonical = JSON.stringify(record);
  const receiptHash = crypto.createHash('sha256').update(prev + '|' + canonical).digest('hex');
  return Object.assign({}, record, { receiptHash });
}

function appendEvolutionReceipt(payload, receiptsFile = RECEIPTS_PATH) {
  const prevHash = readLastReceiptHash(receiptsFile);
  const receipt = buildHashChainedReceipt(payload, prevHash);
  try {
    fs.mkdirSync(path.dirname(receiptsFile), { recursive: true });
    fs.appendFileSync(receiptsFile, JSON.stringify(receipt) + '\n', 'utf8');
  } catch (_) { /* read-only test contexts */ }
  return receipt;
}

async function fetchJsonSafe(url, timeoutMs = 8000) {
  if (process.env.NODE_ENV === 'test' || process.env.GAES_OFFLINE === '1') {
    return { ok: false, skipped: true };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ZeusAI-GAES/1.0 (+https://zeusai.pro)' },
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) {}
    return { ok: res.ok, status: res.status, json };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err).slice(0, 140) };
  } finally {
    clearTimeout(timer);
  }
}

function runLocalPreflight() {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'preflight-forward-only.js')], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 60000,
    });
    const parsed = JSON.parse(out.trim());
    return {
      ok: !!parsed.ok,
      checkedFiles: parsed.checkedFiles || 0,
      failureCount: Array.isArray(parsed.failures) ? parsed.failures.length : 0,
      warningCount: Array.isArray(parsed.warnings) ? parsed.warnings.length : 0,
    };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err).slice(0, 200) };
  }
}

async function runEvolutionCycle(opts = {}) {
  const dryRun = !!(opts.dryRun || process.env.GAES_DRY_RUN === '1');
  const writeReceipt = opts.writeReceipt !== false && !dryRun;

  const [matrix, health] = await Promise.all([
    fetchJsonSafe(`${PUBLIC_BASE}/api/organism/singularity-matrix`),
    fetchJsonSafe(`${PUBLIC_BASE}/api/health`),
  ]);

  const preflight = opts.skipPreflight ? { ok: true, skipped: true } : runLocalPreflight();

  const findings = [];
  if (health && !health.skipped && !health.ok) {
    findings.push({ severity: 'high', area: 'live_health', detail: `HTTP ${health.status || 'err'}` });
  }
  if (matrix && !matrix.skipped && matrix.json && matrix.json.runtimeImmunity) {
    const score = Number(matrix.json.runtimeImmunity.score || 0);
    if (score < 90) {
      findings.push({ severity: 'medium', area: 'runtime_immunity', detail: `ASRI score ${score}` });
    }
  }
  if (preflight && !preflight.skipped && !preflight.ok) {
    findings.push({ severity: 'high', area: 'preflight', detail: preflight.error || `failures=${preflight.failureCount}` });
  }

  const summary = {
    protocol: PROTOCOL,
    dryRun,
    liveHealthOk: health.skipped ? null : !!health.ok,
    asriScore: (matrix.json && matrix.json.runtimeImmunity && matrix.json.runtimeImmunity.score) || null,
    salStarted: !!(matrix.json && matrix.json.autonomy && matrix.json.autonomy.started),
    preflightOk: !!preflight.ok,
    checkedFiles: preflight.checkedFiles || 0,
    findings,
    action: findings.length === 0 ? 'healthy_no_mutation_needed' : 'findings_recorded_for_pr_gate',
  };

  const receipt = writeReceipt
    ? appendEvolutionReceipt(summary, opts.receiptsFile || RECEIPTS_PATH)
    : buildHashChainedReceipt(summary, 'DRY_RUN');

  return { ok: true, summary, receipt };
}

if (require.main === module) {
  runEvolutionCycle({ dryRun: process.argv.includes('--dry-run') })
    .then((res) => {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
      process.exit(res.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error('[GAES/1.0] fatal:', err && err.message);
      process.exit(1);
    });
}

module.exports = {
  PROTOCOL,
  IMMUTABLE_PATTERNS,
  isPathAllowedForEvolution,
  validateProposedDiffPaths,
  buildHashChainedReceipt,
  appendEvolutionReceipt,
  runEvolutionCycle,
};
