// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — AI-Generated Educational Signals
// Clearly marked "AI-generated, not financial advice" & Ed25519 signed
// =====================================================================

'use strict';

const crypto = require('crypto');
const { signContract, verifyContract } = require('../witness/signer');
const { LEGAL_DISCLAIMER } = require('./lessons');

function getEducationalSignals({ btcUsdRate = null } = {}) {
  const rate = Number(btcUsdRate) > 0 ? Number(btcUsdRate) : null;
  const generatedAt = new Date().toISOString();
  const signals = [
    {
      id: 'sig-btc-risk-regime',
      asset: 'BTC/USD',
      category: 'AI-generated educational market structure brief (not financial advice)',
      reference_price_usd: rate,
      methodology: 'Volatility & fixed-fractional 1% risk-sizing framework',
      educational_note: rate
        ? `Live reference BTC price $${rate.toLocaleString('en-US', { maximumFractionDigits: 0 })}. Example 1% risk sizing: on a $10,000 account ($100 max risk) with a 4% invalidation stop, max notional is $2,500.`
        : 'Live BTC rate loading — apply fixed 1% max risk per trade: Position Size = (Equity * 0.01) / |Entry - Stop|.',
      guaranteed: false,
      not_financial_advice: true,
    },
    {
      id: 'sig-onchain-hygiene',
      asset: 'ON-CHAIN / DEFI',
      category: 'AI-generated educational on-chain checklist (not financial advice)',
      methodology: 'Mempool fee percentile + smart-contract admin key verification',
      educational_note: 'Before bridging or providing liquidity, verify contract source, timelock delay >= 24h, and calculate impermanent loss across +-30% price moves.',
      guaranteed: false,
      not_financial_advice: true,
    },
  ];

  const contentHash = crypto.createHash('sha256').update(JSON.stringify(signals)).digest('hex');
  const payload = {
    type: 'academy_educational_signals',
    generated_at: generatedAt,
    content_hash: contentHash,
    label: 'AI-generated, not financial advice',
    disclaimer: LEGAL_DISCLAIMER,
    signal_count: signals.length,
  };
  // Graceful degradation (Wave 4 Cluster F, #1335): when the witness
  // signing key is unavailable (e.g. snm_private.key missing and the state
  // dir cannot be created/read), return the signals unsigned with an
  // explicit unavailable witness instead of throwing ENOENT.
  let signed = null;
  let signingError = null;
  try {
    signed = signContract(payload);
  } catch (err) {
    signingError = err;
  }

  return {
    ok: true,
    label: 'AI-generated, not financial advice',
    disclaimer: LEGAL_DISCLAIMER,
    generated_at: generatedAt,
    signals,
    witness: signed
      ? {
        payload: signed.payload,
        signature: signed.signature,
        pubkey: signed.pubkey,
        signed_at: signed.signed_at,
        verified: verifyContract(signed),
      }
      : {
        payload,
        signature: null,
        pubkey: null,
        signed_at: null,
        verified: false,
        signed: false,
        unavailable: true,
        reason: (signingError && signingError.code) || 'signing_unavailable',
      },
  };
}

module.exports = {
  getEducationalSignals,
};
