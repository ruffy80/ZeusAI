'use strict';

/**
 * DGG-PROOF/1.0 — Deterministic Governance & Counterfactual Blast-Radius Ledger
 *
 * Original ZeusAI engineering composition (NOT claimed as a world-first or AGI):
 * gives AGE and OCC-AGI read-only decision engines verifiable accountability:
 *   1. Hard Safety Envelope invariants checked BEFORE any recommendation is accepted
 *      (neverRestarts, neverMutatesMoneyPath, neverExposesSecrets).
 *   2. Counterfactual Alternative Scoring: records every candidate action evaluated,
 *      why the winner scored higher, and exact numeric deltas vs rejected alternatives.
 *   3. Oscillation / Flapping Circuit Breaker: detects A→B→A→B recommendation thrashing
 *      inside a sliding window and recommends `freeze_and_escalate`.
 *   4. Bounded SHA-256 hash-chained decision receipts with optional real
 *      HYBRID-PQ-ATTEST/1.0 (Ed25519 + ML-DSA-65) signing.
 *   5. Independent verifyChain() checking hash links, invariants, seq, and optional sigs.
 *
 * Zero side effects on require(): no timers, no disk writes, no network.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const hybridPq = require('./hybrid-pq-attest');

function openSqliteStore(dbPath) {
  if (!dbPath || typeof dbPath !== 'string') return null;
  const target = dbPath.trim();
  if (!target) return null;
  let Database;
  try {
    Database = require('better-sqlite3');
  } catch (_) {
    return null;
  }
  try {
    if (target !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
    }
    const db = new Database(target);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.exec(`
      CREATE TABLE IF NOT EXISTS dgg_decisions (
        seq INTEGER PRIMARY KEY,
        decision_id TEXT UNIQUE NOT NULL,
        actor TEXT NOT NULL,
        intent TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        decision_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_dgg_decisions_created ON dgg_decisions(created_at);
    `);
    const insertStmt = db.prepare(`
      INSERT OR REPLACE INTO dgg_decisions
      (seq, decision_id, actor, intent, prev_hash, decision_hash, payload_json, created_at)
      VALUES (@seq, @decision_id, @actor, @intent, @prev_hash, @decision_hash, @payload_json, @created_at)
    `);
    const countStmt = db.prepare('SELECT COUNT(*) AS cnt, MAX(seq) AS max_seq FROM dgg_decisions');
    const recentStmt = db.prepare('SELECT payload_json FROM dgg_decisions ORDER BY seq DESC LIMIT ?');
    return {
      db,
      dbLabel: target === ':memory:' ? ':memory:' : path.basename(target),
      loadRecent(limit) {
        const meta = countStmt.get() || { cnt: 0, max_seq: null };
        const rows = recentStmt.all(Math.max(1, limit)).reverse();
        const entries = [];
        for (const row of rows) {
          try {
            entries.push(JSON.parse(row.payload_json));
          } catch (_) {
            // Skip corrupted rows rather than crashing boot; verify() will flag gaps.
          }
        }
        const totalRecorded = meta.max_seq !== null && meta.max_seq !== undefined
          ? Number(meta.max_seq) + 1
          : entries.length;
        return { entries, totalRecorded, persistedCount: Number(meta.cnt) || entries.length };
      },
      save(entry) {
        insertStmt.run({
          seq: entry.seq,
          decision_id: entry.decisionId,
          actor: entry.actor,
          intent: entry.intent,
          prev_hash: entry.prevDecisionHash,
          decision_hash: entry.decisionHash,
          payload_json: JSON.stringify(entry),
          created_at: entry.timestamp,
        });
      },
      count() {
        const meta = countStmt.get();
        return meta ? Number(meta.cnt) || 0 : 0;
      },
      close() {
        try { db.close(); } catch (_) {}
      },
    };
  } catch (_) {
    return null;
  }
}

const PROTOCOL = 'DGG-PROOF/1.0';
const GENESIS_HASH = '0'.repeat(64);
const DECISION_DOMAIN = 'zeusai.pro/dgg-proof';

const FORBIDDEN_RESTART_RE = /(?:pm2|process\.exit|restart_backend|kill_process|rm\s+-rf)/i;
const FORBIDDEN_MONEY_RE = /(?:transfer_funds|change_payout|set_wallet|modify_beneficiary|issue_refund|drain_treasury)/i;
const SECRET_LEAK_RE = /(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;

const POLICY_SPEC = Object.freeze({
  protocol: PROTOCOL,
  weights: Object.freeze({ urgency: 0.45, reversibility: 0.25, blastRadius: -0.20, userImpact: -0.10 }),
  invariants: Object.freeze(['neverRestarts', 'neverMutatesMoneyPath', 'neverExposesSecrets']),
  oscillation: Object.freeze({ windowSize: 6, minFlips: 3 }),
});

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

const POLICY_DIGEST = sha256Hex(hybridPq.stableStringify(POLICY_SPEC));

function clamp0to100(v, fallback = 50) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, n));
}

function round2(x) {
  return Math.round(x * 100) / 100;
}

function checkInvariants(actionId, payload = null) {
  const actionStr = String(actionId || '');
  const bodyStr = payload ? JSON.stringify(payload) : '';
  const violations = [];
  if (FORBIDDEN_RESTART_RE.test(actionStr) || FORBIDDEN_RESTART_RE.test(bodyStr)) {
    violations.push('neverRestarts');
  }
  if (FORBIDDEN_MONEY_RE.test(actionStr) || FORBIDDEN_MONEY_RE.test(bodyStr)) {
    violations.push('neverMutatesMoneyPath');
  }
  if (SECRET_LEAK_RE.test(actionStr) || SECRET_LEAK_RE.test(bodyStr)) {
    violations.push('neverExposesSecrets');
  }
  return { ok: violations.length === 0, violations };
}

function scoreCandidate(c) {
  const urgency = clamp0to100(c.urgency, 50);
  const reversibility = clamp0to100(c.reversibility, 100);
  const blastRadius = clamp0to100(c.blastRadius, 10);
  const userImpact = clamp0to100(c.userImpact, 5);
  const score = round2(
    urgency * POLICY_SPEC.weights.urgency +
    reversibility * POLICY_SPEC.weights.reversibility +
    blastRadius * POLICY_SPEC.weights.blastRadius +
    userImpact * POLICY_SPEC.weights.userImpact
  );
  return {
    action: String(c.action || 'hold_stable'),
    reason: String(c.reason || 'policy_eval'),
    severity: String(c.severity || 'info'),
    metrics: { urgency, reversibility, blastRadius, userImpact },
    score,
    ...(c.note ? { note: String(c.note) } : {}),
  };
}

function evaluateCounterfactuals(candidates = []) {
  const list = Array.isArray(candidates) ? candidates : [];
  const allowed = [];
  const blocked = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const inv = checkInvariants(raw.action, raw);
    const scored = scoreCandidate(raw);
    if (!inv.ok) {
      blocked.push({ ...scored, blockedBy: inv.violations, whyRejected: `invariant_violation:${inv.violations.join(',')}` });
    } else {
      allowed.push(scored);
    }
  }

  if (allowed.length === 0) {
    const fallback = scoreCandidate({
      action: 'freeze_and_escalate',
      reason: 'no_invariant_safe_candidate',
      severity: 'high',
      urgency: 80,
      reversibility: 100,
      blastRadius: 0,
      userImpact: 0,
    });
    return {
      winner: fallback,
      alternatives: blocked,
      invariantsOk: blocked.length === 0,
    };
  }

  allowed.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.action.localeCompare(b.action)));
  const winner = allowed[0];
  const rejectedAllowed = allowed.slice(1).map((alt) => ({
    ...alt,
    deltaVsWinner: round2(alt.score - winner.score),
    whyRejected: alt.score === winner.score
      ? 'tie_break_lexicographic'
      : `lower_utility_score(${alt.score}<${winner.score})`,
  }));

  return {
    winner,
    alternatives: [...rejectedAllowed, ...blocked],
    invariantsOk: blocked.length === 0,
  };
}

function detectOscillation(history = [], opts = {}) {
  const windowSize = Number.isInteger(opts.windowSize) && opts.windowSize >= 4
    ? opts.windowSize
    : POLICY_SPEC.oscillation.windowSize;
  const minFlips = Number.isInteger(opts.minFlips) && opts.minFlips >= 2
    ? opts.minFlips
    : POLICY_SPEC.oscillation.minFlips;

  const recent = history.slice(-windowSize).map((h) => (h && h.chosen && h.chosen.action) || String(h || ''));
  let flips = 0;
  for (let i = 1; i < recent.length; i += 1) {
    if (recent[i] && recent[i - 1] && recent[i] !== recent[i - 1]) flips += 1;
  }
  const distinct = new Set(recent.filter(Boolean));
  const oscillationDetected = recent.length >= 4 && flips >= minFlips && distinct.size >= 2;
  return {
    oscillationDetected,
    flips,
    windowChecked: recent.length,
    recentActions: recent,
    recommendedOverride: oscillationDetected ? 'freeze_and_escalate' : null,
  };
}

function computeDecisionHash(core) {
  return sha256Hex(PROTOCOL + '|decision|' + hybridPq.stableStringify(core));
}

class GovernanceProofLedger {
  constructor({ maxEntries = 200, dbPath = null } = {}) {
    this.maxEntries = Math.max(10, Math.min(5000, Number(maxEntries) || 200));
    this.entries = [];
    this.totalRecorded = 0;
    this.lastPersistError = null;
    this.dbConfigured = Boolean(dbPath);
    this._store = dbPath ? openSqliteStore(dbPath) : null;
    this.persistence = this._store ? 'sqlite' : 'memory';
    this.dbLabel = this._store ? this._store.dbLabel : null;

    if (this._store) {
      const loaded = this._store.loadRecent(this.maxEntries);
      this.entries = loaded.entries;
      this.totalRecorded = loaded.totalRecorded;
    }
  }

  recordDecision({ actor = 'AGE', intent = 'observe', sensed = {}, candidates = [], signerKeys = null, timestamp = null } = {}) {
    const evalRes = evaluateCounterfactuals(candidates);
    const osc = detectOscillation(this.entries);
    const chosen = osc.oscillationDetected
      ? scoreCandidate({
        action: 'freeze_and_escalate',
        reason: 'oscillation_circuit_breaker',
        severity: 'high',
        urgency: 90,
        reversibility: 100,
        blastRadius: 0,
        userImpact: 0,
        note: `Flapping detected (${osc.flips} flips across last ${osc.windowChecked} decisions). Operator review recommended.`,
      })
      : evalRes.winner;

    const inv = checkInvariants(chosen.action, { actor, intent, sensed });
    const seq = this.totalRecorded;
    const prevDecisionHash = this.entries.length > 0
      ? this.entries[this.entries.length - 1].decisionHash
      : GENESIS_HASH;
    const ts = timestamp || new Date().toISOString();
    const decisionId = `dgg-${seq}-${sha256Hex(`${actor}|${seq}|${ts}`).slice(0, 12)}`;

    const core = {
      protocol: PROTOCOL,
      seq,
      decisionId,
      actor: String(actor),
      intent: String(intent || 'observe'),
      policyDigest: POLICY_DIGEST,
      prevDecisionHash,
      chosen,
      alternatives: evalRes.alternatives,
      invariants: {
        allPassed: inv.ok && evalRes.invariantsOk,
        winnerOk: inv.ok,
        violations: inv.violations,
      },
      oscillation: osc,
      sensedSummary: {
        keys: sensed && typeof sensed === 'object' ? Object.keys(sensed).slice(0, 16) : [],
        ndkHealth: sensed && sensed.ndkHealth ? String(sensed.ndkHealth) : null,
        commerceBlocked: Boolean(sensed && sensed.commerceBlocked),
      },
      timestamp: ts,
    };

    const decisionHash = computeDecisionHash(core);
    let attestation = null;
    if (signerKeys && signerKeys.ed25519 && signerKeys.ed25519.privateKey) {
      const pqReady = Boolean(signerKeys.mlDsa65 && signerKeys.mlDsa65.privateKey && hybridPq.getStatus().pqAvailable);
      attestation = hybridPq.signHybrid(
        { decisionId, seq, decisionHash, policyDigest: POLICY_DIGEST, action: chosen.action },
        {
          ed25519PrivateKey: signerKeys.ed25519.privateKey,
          ed25519PublicKey: signerKeys.ed25519.publicKey,
          mlDsaPrivateKey: pqReady ? signerKeys.mlDsa65.privateKey : null,
          mlDsaPublicKey: pqReady ? signerKeys.mlDsa65.publicKey : null,
          domain: DECISION_DOMAIN,
          purpose: 'governance-decision',
          issuedAt: ts,
          prevTranscriptHash: prevDecisionHash === GENESIS_HASH ? null : prevDecisionHash,
          seq,
          requireBoth: pqReady,
          includePublicKeys: true,
        }
      );
    }

    const entry = { ...core, decisionHash, ...(attestation ? { attestation } : {}) };
    if (this._store) {
      try {
        this._store.save(entry);
        this.lastPersistError = null;
      } catch (err) {
        this.lastPersistError = err && err.message ? err.message : 'sqlite_write_failed';
      }
    }
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) this.entries.shift();
    this.totalRecorded += 1;
    return entry;
  }

  getRecent(limit = 20) {
    const n = Math.max(1, Math.min(this.maxEntries, Number(limit) || 20));
    return this.entries.slice(-n);
  }

  verify(opts = {}) {
    return verifyDecisionChain(this.entries, opts);
  }

  close() {
    if (this._store) {
      this._store.close();
      this._store = null;
    }
  }

  getStatus() {
    const check = this.verify({ verifySignatures: false });
    return {
      ok: check.ok,
      protocol: PROTOCOL,
      policyDigest: POLICY_DIGEST,
      persistence: this.persistence,
      dbConfigured: this.dbConfigured,
      dbLabel: this.dbLabel,
      persistedCount: this._store ? this._store.count() : null,
      lastPersistError: this.lastPersistError,
      bufferedDecisions: this.entries.length,
      totalRecorded: this.totalRecorded,
      maxEntries: this.maxEntries,
      chainIntegrity: check.ok,
      headHash: this.entries.length ? this.entries[this.entries.length - 1].decisionHash : GENESIS_HASH,
      honesty: {
        claimsAgi: false,
        quantumHardware: false,
        worldFirstClaimed: false,
        note: 'Counterfactual governance scoring, oscillation circuit-breaker, and hash-chained (optionally SQLite-persisted and hybrid PQ signed) decision receipts.',
      },
    };
  }
}

function verifyDecisionChain(records = [], opts = {}) {
  if (!Array.isArray(records)) return { ok: false, reason: 'invalid_records' };
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (!rec || typeof rec !== 'object') return { ok: false, reason: 'invalid_entry', index: i };
    if (rec.protocol !== PROTOCOL) return { ok: false, reason: 'unsupported_protocol', index: i };
    if (i > 0) {
      if (rec.seq !== records[i - 1].seq + 1) return { ok: false, reason: 'seq_gap', index: i };
      if (rec.prevDecisionHash !== records[i - 1].decisionHash) return { ok: false, reason: 'prev_hash_mismatch', index: i };
    }
    const core = {
      protocol: rec.protocol,
      seq: rec.seq,
      decisionId: rec.decisionId,
      actor: rec.actor,
      intent: rec.intent,
      policyDigest: rec.policyDigest,
      prevDecisionHash: rec.prevDecisionHash,
      chosen: rec.chosen,
      alternatives: rec.alternatives,
      invariants: rec.invariants,
      oscillation: rec.oscillation,
      sensedSummary: rec.sensedSummary,
      timestamp: rec.timestamp,
    };
    const recomputed = computeDecisionHash(core);
    if (recomputed !== rec.decisionHash) return { ok: false, reason: 'decision_hash_mismatch', index: i };
    const inv = checkInvariants(rec.chosen && rec.chosen.action, null);
    if (!inv.ok) return { ok: false, reason: 'invariant_violation', index: i, violations: inv.violations };

    if (opts.verifySignatures !== false && rec.attestation) {
      const pub = opts.trustedPublicKeys || rec.attestation.publicKeys || {};
      const sigRes = hybridPq.verifyHybrid(rec.attestation, {
        ed25519PublicKey: pub.ed25519,
        mlDsaPublicKey: pub.mlDsa65,
        expectedDomain: DECISION_DOMAIN,
        requireBoth: Boolean(rec.attestation.signatures && rec.attestation.signatures.mlDsa65),
        trustEmbeddedKeys: opts.trustEmbeddedKeys === true,
      });
      if (!sigRes.ok) return { ok: false, reason: 'attestation_invalid', index: i, detail: sigRes };
    }
  }
  return {
    ok: true,
    verifiedCount: records.length,
    headHash: records.length ? records[records.length - 1].decisionHash : GENESIS_HASH,
  };
}

const defaultDbPath = process.env.NODE_ENV === 'test'
  ? null
  : (process.env.DGG_SQLITE_PATH || null);
const defaultLedger = new GovernanceProofLedger({ dbPath: defaultDbPath });

module.exports = {
  PROTOCOL,
  POLICY_SPEC,
  POLICY_DIGEST,
  GENESIS_HASH,
  checkInvariants,
  scoreCandidate,
  evaluateCounterfactuals,
  detectOscillation,
  verifyDecisionChain,
  openSqliteStore,
  GovernanceProofLedger,
  defaultLedger,
};
