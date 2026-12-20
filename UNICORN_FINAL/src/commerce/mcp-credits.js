'use strict';

/**
 * MCP API Paid Credits — metering structure for bulk/paid operations.
 *
 * The zero-auth free MCP tools at https://zeusai.pro/api/mcp stay free
 * and rate-limited; credits meter bulk operations (bulk audit,
 * competitor duel, drift check) that cost real scan capacity. This
 * module is the metering counter: credit packs, per-operation costs,
 * idempotent debits and a ledger. Enforcement wiring on the free tools
 * is deliberately not claimed — credit activation is founding-assisted
 * until the gateway enforces balances, and deliverables say so.
 */

const crypto = require('crypto');

const PACKS = Object.freeze({
  'instant-mcp-credits-starter': { priceUSD: 49, credits: 500 },
  'instant-mcp-credits-growth': { priceUSD: 149, credits: 2000 },
  'instant-mcp-credits-scale': { priceUSD: 499, credits: 10000 },
});

// Credits per unit. Free tier: single-domain zero-auth tools cost 0
// credits and stay rate-limited per IP; bulk units below are metered.
const OPERATION_COSTS = Object.freeze({
  single_audit: 0,
  llms_txt_generate: 0,
  bulk_audit_per_domain: 10,
  competitor_duel: 15,
  drift_check_per_domain: 5,
  citation_snapshot: 15,
});

const FREE_TIER = Object.freeze({
  credits: 0,
  note: 'Zero-auth single-domain MCP tools remain free and rate-limited; credits meter bulk operations only.',
});

function costOf(operation, units) {
  const per = OPERATION_COSTS[String(operation || '')];
  if (per == null) return null;
  return per * Math.max(1, Number(units) || 1);
}

function accountIdFor(serviceId, orderId) {
  return 'mcp_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + String(orderId || 'unknown'))
    .digest('hex').slice(0, 16);
}

function createAccount(serviceId, orderId) {
  const pack = PACKS[serviceId];
  if (!pack) return null;
  return {
    accountId: accountIdFor(serviceId, orderId),
    serviceId,
    orderId: orderId ? String(orderId) : null,
    creditsGranted: pack.credits,
    balance: pack.credits,
    ledger: [{ type: 'grant', credits: pack.credits, at: new Date().toISOString(), operationId: 'grant:' + accountIdFor(serviceId, orderId) }],
    status: 'founding-assisted activation',
  };
}

/** Idempotent debit: replaying the same operationId never double-charges. */
function debit(account, operation, units, operationId) {
  if (!account || typeof account !== 'object') return { ok: false, reason: 'missing_account' };
  const cost = costOf(operation, units);
  if (cost == null) return { ok: false, reason: 'unknown_operation' };
  const opId = String(operationId || '');
  if (!opId) return { ok: false, reason: 'missing_operation_id' };
  const existing = (account.ledger || []).find((e) => e.operationId === opId);
  if (existing) return { ok: true, duplicate: true, cost: existing.credits, balance: account.balance };
  if (account.balance < cost) return { ok: false, reason: 'insufficient_credits', cost, balance: account.balance };
  account.balance -= cost;
  account.ledger.push({
    type: 'debit', operation: String(operation), units: Math.max(1, Number(units) || 1),
    credits: cost, operationId: opId, at: new Date().toISOString(),
  });
  return { ok: true, duplicate: false, cost, balance: account.balance };
}

module.exports = { PACKS, OPERATION_COSTS, FREE_TIER, costOf, accountIdFor, createAccount, debit };
