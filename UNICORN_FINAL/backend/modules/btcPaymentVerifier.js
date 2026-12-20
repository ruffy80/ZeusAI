// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-26T18:29:34.662Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

/**
 * btcPaymentVerifier — polls mempool.space for incoming transactions to
 * ADMIN_OWNER_BTC and matches them against pending invoices by exact sats value.
 *
 * Match rule: transaction output to PAYOUT_ADDRESS with value === invoice.amountSats.
 * Marks invoice as paid after >=1 confirmation (or 0 conf if BTC_ACCEPT_UNCONFIRMED=1).
 *
 * Emits via callback so backend / ZAC / mesh can react (e.g. activate service,
 * fire Discord alert).
 */
const https = require('https');
const fs = require('fs');
const path = require('path');

const ledger = require('./btcInvoiceLedger');

const MEMPOOL_API   = process.env.BTC_MEMPOOL_API || 'https://mempool.space/api';
const FALLBACK_APIS = (process.env.BTC_MEMPOOL_FALLBACKS || 'https://blockstream.info/api,https://mempool.emzy.de/api')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const PROVIDER_URLS = Array.from(new Set([MEMPOOL_API.replace(/\/+$/, ''), ...FALLBACK_APIS]));
const POLL_INTERVAL = parseInt(process.env.BTC_POLL_INTERVAL || '30000', 10); // 30s
const MIN_CONF      = parseInt(process.env.BTC_MIN_CONFIRMATIONS || '1', 10);
const ACCEPT_UNCONF = process.env.BTC_ACCEPT_UNCONFIRMED === '1';

function fetchJSON(url, timeoutMs = 8000, { silent = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const req = https.get(url, {
      timeout: timeoutMs,
      agent: false, // Dedicated fresh socket prevents stale keep-alive 'socket hang up'
      headers: {
        'User-Agent': 'ZeusAI-BTC-Verifier/2.0 (+https://zeusai.pro)',
        'Accept': 'application/json',
        'Connection': 'close',
      },
    }, (res) => {
      if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
        res.resume();
        return finish(null);
      }
      let buf = ''; res.setEncoding('utf8');
      res.on('data', (c) => { buf += c; });
      res.on('end', () => { try { finish(JSON.parse(buf)); } catch { finish(null); } });
      res.on('error', () => finish(null));
    });
    req.on('timeout', () => {
      req.destroy();
      finish(null);
    });
    req.on('error', (e) => {
      if (!settled && !silent) {
        console.warn('[btcPaymentVerifier] fetchJSON network error:', e.message);
      }
      finish(null);
    });
  });
}

async function fetchAddressTxs(address, stats) {
  let lastFail = null;
  for (let i = 0; i < PROVIDER_URLS.length; i++) {
    const base = PROVIDER_URLS[i];
    const isLast = i === PROVIDER_URLS.length - 1;
    const confirmed = await fetchJSON(`${base}/address/${address}/txs`, 8000, { silent: !isLast });
    if (Array.isArray(confirmed)) {
      if (stats) {
        stats.activeProvider = base;
        if (i > 0) stats.providerFailovers = (stats.providerFailovers || 0) + 1;
      }
      return confirmed;
    }
    lastFail = base;
  }
  if (stats) stats.lastFailedProvider = lastFail;
  return [];
}

function txOutputsToAddress(tx, address) {
  if (!tx || !Array.isArray(tx.vout)) return [];
  const out = [];
  tx.vout.forEach((o, index) => {
    if (o && o.scriptpubkey_address === address) out.push({ out: o, index });
  });
  return out;
}

// Replay guard: a settled (txid, vout) output must never pay a second
// invoice, even if a later invoice reuses the same exact sats amount.
// Seen outputs persist on disk and are also rebuilt from paid invoices.
function seenKey(txid, voutIndex) { return String(txid || '') + ':' + String(voutIndex); }

function seenFile() {
  const dir = (ledger && ledger.DATA_DIR) || process.env.BTC_INVOICE_DATA_DIR || path.join(__dirname, '..', '..', 'data', 'invoices');
  return path.join(dir, '_seen-outputs.jsonl');
}

function loadSeenOutputs() {
  const seen = new Set();
  try {
    for (const line of fs.readFileSync(seenFile(), 'utf8').split('\n').filter(Boolean)) {
      try { const r = JSON.parse(line); if (r && r.txid != null) seen.add(seenKey(r.txid, r.vout)); } catch (_) {}
    }
  } catch (_) { /* first run */ }
  try {
    for (const inv of ledger.listInvoices({ status: 'paid', limit: 10000 })) {
      if (inv && inv.txid) seen.add(seenKey(inv.txid, inv.voutIndex != null ? inv.voutIndex : '*'));
    }
  } catch (_) {}
  return seen;
}

function persistSeenOutput(txid, voutIndex, invoiceId) {
  try {
    fs.mkdirSync(path.dirname(seenFile()), { recursive: true });
    fs.appendFileSync(seenFile(), JSON.stringify({ txid, vout: voutIndex, invoiceId, at: new Date().toISOString() }) + '\n');
  } catch (e) { console.warn('[btcPaymentVerifier] seen-output persist failed:', e.message); }
}

function txTimeMs(tx) {
  const st = (tx && tx.status) || {};
  const sec = Number(st.block_time || (tx && tx.time) || 0);
  return sec > 0 ? sec * 1000 : null;
}

/** Pure eligibility check (exported for negative tests). */
function isEligibleTx(invoice, tx, voutIndex, seen, nowMs) {
  if (!invoice || !tx || !tx.txid) return { ok: false, reason: 'missing_tx' };
  const set = seen || new Set();
  if (set.has(seenKey(tx.txid, voutIndex)) || set.has(seenKey(tx.txid, '*'))) {
    return { ok: false, reason: 'replayed_output' };
  }
  const now = Number(nowMs) || Date.now();
  const createdMs = Date.parse(invoice.createdAt || '');
  const expiresMs = Date.parse(invoice.expiresAt || '');
  const tMs = txTimeMs(tx);
  // A confirmed tx must not predate the invoice it pays (old txs to the
  // same address with a colliding sats amount are not payment).
  if (tMs != null && Number.isFinite(createdMs) && tMs < createdMs) {
    return { ok: false, reason: 'tx_before_invoice' };
  }
  if (Number.isFinite(expiresMs)) {
    if (tMs != null && tMs > expiresMs) return { ok: false, reason: 'tx_after_expiry' };
    if (tMs == null && now > expiresMs) return { ok: false, reason: 'invoice_expired' };
  }
  return { ok: true };
}

function createPaymentVerifier({
  address  = ledger.PAYOUT_ADDRESS,
  onPaid   = () => {},
  onError  = () => {},
  intervalMs = POLL_INTERVAL,
} = {}) {
  let timer = null;
  const stats = { polls: 0, matches: 0, errors: 0, providerFailovers: 0, activeProvider: PROVIDER_URLS[0], lastPoll: null, lastMatch: null };

  async function tick() {
    stats.polls += 1;
    stats.lastPoll = new Date().toISOString();
    const pending = ledger.listPending();
    if (pending.length === 0) return;

    const txs = await fetchAddressTxs(address, stats);
    if (!txs.length) return;

    // Build sats -> [{ tx, vout, index }] map; keep every candidate so a
    // replayed/old output cannot shadow a genuine later payment.
    const matches = new Map();
    for (const tx of txs) {
      for (const { out, index } of txOutputsToAddress(tx, address)) {
        if (!matches.has(out.value)) matches.set(out.value, []);
        matches.get(out.value).push({ tx, vout: out, index });
      }
    }
    const seen = loadSeenOutputs();

    for (const inv of pending) {
      const candidates = matches.get(inv.amountSats) || [];
      for (const m of candidates) {
        const conf = (m.tx.status && m.tx.status.confirmed) ? 1 : 0;
        if (!ACCEPT_UNCONF && conf < MIN_CONF) continue;
        const elig = isEligibleTx(inv, m.tx, m.index, seen);
        if (!elig.ok) continue;
        const updated = ledger.markPaid(inv.id, { txid: m.tx.txid, confirmations: conf });
        if (updated && updated.status === 'paid') {
          seen.add(seenKey(m.tx.txid, m.index));
          persistSeenOutput(m.tx.txid, m.index, inv.id);
          stats.matches += 1;
          stats.lastMatch = new Date().toISOString();
          try { onPaid(updated); } catch (e) { try { onError(e); } catch (cbErr) { console.error('[btcPaymentVerifier] onError callback threw:', cbErr.message); } }
        }
        break;
      }
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => { tick().catch((e) => { stats.errors += 1; console.error('[btcPaymentVerifier] tick error:', e.message); try { onError(e); } catch (cbErr) { console.error('[btcPaymentVerifier] onError callback threw:', cbErr.message); } }); }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    tick().catch((e) => { stats.errors += 1; console.error('[btcPaymentVerifier] initial tick error:', e.message); try { onError(e); } catch (cbErr) { console.error('[btcPaymentVerifier] onError callback threw:', cbErr.message); } });
  }

  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  function getStatus() {
    return {
      running: !!timer,
      address,
      intervalMs,
      minConfirmations: MIN_CONF,
      acceptUnconfirmed: ACCEPT_UNCONF,
      stats,
    };
  }

  return { start, stop, tick, getStatus };
}

module.exports = { createPaymentVerifier, isEligibleTx, seenKey, loadSeenOutputs, txTimeMs };
