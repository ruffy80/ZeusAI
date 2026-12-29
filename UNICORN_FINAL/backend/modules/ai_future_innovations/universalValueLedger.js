// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Universal Autonomous Value Ledger (UAVL) Module
// Upgraded: real SHA-256 hash-chained local ledger with strict amount validation
// and honest status reporting (never claims external 'success' when adapter fails).
const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);
const chain = [];

function hashEntry(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj, Object.keys(obj).sort()), 'utf8').digest('hex');
}

function verifyChain() {
  for (let i = 0; i < chain.length; i += 1) {
    const rec = chain[i];
    const expectedPrev = i === 0 ? GENESIS_HASH : chain[i - 1].entryHash;
    if (rec.seq !== i || rec.prevHash !== expectedPrev) {
      return { ok: false, reason: 'chain_link_mismatch', index: i };
    }
    const recomputed = hashEntry({
      seq: rec.seq,
      txId: rec.txId,
      from: rec.from,
      to: rec.to,
      asset: rec.asset,
      amount: rec.amount,
      prevHash: rec.prevHash,
      timestamp: rec.timestamp,
    });
    if (recomputed !== rec.entryHash) {
      return { ok: false, reason: 'entry_hash_mismatch', index: i };
    }
  }
  return { ok: true, length: chain.length, headHash: chain.length ? chain[chain.length - 1].entryHash : GENESIS_HASH };
}

function getBalance(account, asset) {
  const acct = String(account || '');
  const a = String(asset || '');
  let total = 0;
  for (const rec of chain) {
    if (rec.asset !== a) continue;
    if (rec.to === acct) total += rec.amount;
    if (rec.from === acct) total -= rec.amount;
  }
  return Math.round(total * 1e8) / 1e8;
}

module.exports = {
  id: 'universal-value-ledger',
  name: 'Universal Autonomous Value Ledger',
  description: 'Hash-chained local value ledger with finite-amount validation and honest broadcast status.',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    // Register value transfer logic. Guard the hook registry (issue #1329):
    // engines without a registerHook function (e.g. a standard Tier-1
    // fixture) must not make init() throw — registration is skipped and
    // reported instead.
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('valueTransfer', this.transfer);
    return { registered: true };
  },
  verifyChain,
  getBalance,
  async transfer(from, to, asset, amount, opts = {}) {
    const numAmount = Number(amount);
    if (!from || !to || !asset) {
      throw new Error('from, to, and asset are required');
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      throw new Error('amount must be a finite positive number');
    }
    const seq = chain.length;
    const prevHash = seq === 0 ? GENESIS_HASH : chain[seq - 1].entryHash;
    const timestamp = opts.timestamp || Date.now();
    let txId = `UAVL-${seq}-${crypto.randomBytes(6).toString('hex')}`;
    let status = 'recorded_local';
    let blockchain = null;

    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (opts.broadcast === true) {
      try {
        const { sendTransaction } = require('./blockchainAdapter');
        blockchain = await sendTransaction({ from, to, asset, amount: numAmount });
        if (blockchain && blockchain.txId) txId = blockchain.txId;
        if (blockchain && blockchain.status) status = blockchain.status;
      } catch (e) {
        blockchain = { ok: false, error: e && e.message };
        status = 'recorded_local_broadcast_failed';
      }
    }

    const core = { seq, txId, from: String(from), to: String(to), asset: String(asset), amount: numAmount, prevHash, timestamp };
    const entryHash = hashEntry(core);
    const entry = { ...core, entryHash, status, blockchain };
    chain.push(entry);

    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('transfer', entry);
      } catch (_) {}
    }
    return entry;
  },
};
