// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.005Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Global Value Ledger — Append-only SHA-256 hash-chained value ledger with balance aggregation & tamper verification.
const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);

function hashRecord(payload) {
  const keys = Object.keys(payload).sort();
  const canon = JSON.stringify(payload, keys);
  return crypto.createHash('sha256').update(canon, 'utf8').digest('hex');
}

const ledger = [];

function record(entry) {
  if (!entry || typeof entry !== 'object') {
    throw new Error('Ledger entry must be an object');
  }
  if (entry.amount !== undefined && (typeof entry.amount !== 'number' || !Number.isFinite(entry.amount) || entry.amount < 0)) {
    throw new Error('Ledger amount must be a finite non-negative number');
  }
  const seq = ledger.length;
  const prevHash = seq === 0 ? GENESIS_HASH : ledger[seq - 1].entryHash;
  const id = entry.id || `vl-${seq}-${crypto.randomBytes(6).toString('hex')}`;
  const timestamp = entry.timestamp || new Date().toISOString();
  const core = {
    seq,
    id,
    timestamp,
    prevHash,
    from: entry.from !== undefined ? String(entry.from) : null,
    to: entry.to !== undefined ? String(entry.to) : null,
    asset: entry.asset !== undefined ? String(entry.asset) : 'credit',
    amount: entry.amount !== undefined ? entry.amount : 0,
    kind: entry.kind ? String(entry.kind) : 'entry',
    note: entry.note ? String(entry.note) : null,
  };
  const entryHash = hashRecord(core);
  const full = { ...entry, ...core, entryHash };
  ledger.push(full);
  return full;
}

function verifyChain() {
  for (let i = 0; i < ledger.length; i += 1) {
    const rec = ledger[i];
    if (rec.seq !== i) return { ok: false, reason: 'seq_mismatch', index: i };
    const expectedPrev = i === 0 ? GENESIS_HASH : ledger[i - 1].entryHash;
    if (rec.prevHash !== expectedPrev) return { ok: false, reason: 'prev_hash_mismatch', index: i };
    const recomputed = hashRecord({
      seq: rec.seq,
      id: rec.id,
      timestamp: rec.timestamp,
      prevHash: rec.prevHash,
      from: rec.from,
      to: rec.to,
      asset: rec.asset,
      amount: rec.amount,
      kind: rec.kind,
      note: rec.note,
    });
    if (recomputed !== rec.entryHash) return { ok: false, reason: 'entry_hash_mismatch', index: i };
  }
  return {
    ok: true,
    length: ledger.length,
    headHash: ledger.length ? ledger[ledger.length - 1].entryHash : GENESIS_HASH,
  };
}

function getBalance(account, asset = 'credit') {
  const acct = String(account || '');
  const a = String(asset || 'credit');
  let balance = 0;
  for (const rec of ledger) {
    if (rec.asset !== a) continue;
    if (rec.to === acct) balance += rec.amount;
    if (rec.from === acct) balance -= rec.amount;
  }
  return Math.round(balance * 1e8) / 1e8;
}

function getById(id) {
  return ledger.find((e) => e.id === id) || null;
}

function getAll() {
  return ledger.slice();
}

module.exports = {
  id: 'globalValueLedger',
  title: 'Global Value Ledger',
  description: 'Registru valoric append-only cu lanț SHA-256 verificabil și agregare deterministă a soldurilor.',
  getStatus: () => ({
    ok: true,
    status: 'operational',
    universal: false,
    transparent: true,
    planetary: false,
    length: ledger.length,
    integrity: verifyChain().ok,
    headHash: ledger.length ? ledger[ledger.length - 1].entryHash : GENESIS_HASH,
    honesty: { inMemoryHashChain: true, externalSettlement: false },
  }),
  ledger,
  record,
  verifyChain,
  getBalance,
  getById,
  getAll,
};