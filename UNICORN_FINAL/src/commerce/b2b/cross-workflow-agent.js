'use strict';

/** Read-only reconciliation of one organization's redacted exports.
 * Only snapshot references are joined. Nothing is dispatched or stored.
 * A ready note is a proposal, never a confirmation from an external API.
 */
const { createHash } = require('node:crypto');

const sample = {
  tickets: [
    { eventId: 'ev-17', version: 3, ticketId: 'T4', accountId: 'A7', orderId: 'O9', currency: 'GBP', expected: 'review' },
    { eventId: 'ev-18', version: 1, ticketId: 'T5', accountId: 'A7', orderId: 'O8', currency: 'GBP', expected: 'ready' },
  ],
  orders: [
    { orderId: 'O9', accountId: 'A7', status: 'cancelled', currency: 'GBP', invoiceStatus: 'open' },
    { orderId: 'O8', accountId: 'A7', status: 'fulfilled', currency: 'GBP', invoiceStatus: 'paid' },
  ],
};
const guide = 'Read-only replay of one redacted export. Supply tickets and orders as in the sample. Use unique eventId + version per ticket event, matching orderId, accountId and 3-letter currency. Order status: confirmed, fulfilled, cancelled or pending. Use invoiceStatus open, paid, void, none or draft. Optional expected is ready or review. Core and Enterprise can also supply both accounts [{accountId}] and invoices [{invoiceId,orderId,accountId,currency,status}], with invoiceId on tickets and orders. Preview up to 5 events. Full limits: 20/50/100. No network actions, notes or payments are sent.';

const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const currency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
const validRow = x => x && typeof x === 'object' && !Array.isArray(x);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validInvoices = new Set(['open', 'paid', 'void', 'none', 'draft']);
const validOrders = new Set(['confirmed', 'fulfilled', 'cancelled', 'pending']);

// Preserve ambiguity. Selecting the first row silently can join different accounts.
function lookup(rows, field, limit) {
  if (!Array.isArray(rows) || rows.length > limit * 2) throw new Error('Provide a bounded array for each source export.');
  const index = new Map();
  for (const row of rows) {
    if (!validRow(row) || !id(row[field])) throw new Error('Each source row needs a valid ' + field + '.');
    index.set(row[field], index.has(row[field]) ? null : row);
  }
  return index;
}

function reconcile(t, sources) {
  const review = reason => ({ decision: 'review', reason });
  const order = sources.orders.get(t.orderId);
  if (!order) return review(order === null ? 'ambiguous_order' : 'missing_order');
  if (order.accountId !== t.accountId) return review('account_mismatch');
  if (order.currency !== t.currency) return review('currency_mismatch');
  if (!validOrders.has(order.status)) return review('unknown_order_status');
  if ((t.invoiceId !== undefined || order.invoiceId !== undefined) &&
      (!id(t.invoiceId) || t.invoiceId !== order.invoiceId)) return review('invoice_id_mismatch');
  let invoiceStatus = order.invoiceStatus;
  if (sources.accounts) {
    const account = sources.accounts.get(t.accountId);
    if (!account) return review(account === null ? 'ambiguous_account' : 'missing_account');
    if (!id(t.invoiceId)) return review('missing_invoice_id');
    const invoice = sources.invoices.get(t.invoiceId);
    if (!invoice) return review(invoice === null ? 'ambiguous_invoice' : 'missing_invoice');
    if (invoice.orderId !== t.orderId || invoice.accountId !== t.accountId) return review('invoice_link_mismatch');
    if (invoice.currency !== t.currency) return review('currency_mismatch');
    if (invoiceStatus !== undefined && invoiceStatus !== invoice.status) return review('invoice_status_conflict');
    invoiceStatus = invoice.status;
  }
  if (!validInvoices.has(invoiceStatus)) return review('unknown_invoice_status');
  if (order.status === 'cancelled' && !['void', 'none'].includes(invoiceStatus)) return review('cancelled_but_invoiced');
  if (order.status === 'pending') return review('pending_order');
  if (order.status !== 'cancelled' && !['open', 'paid'].includes(invoiceStatus)) return review('check_billing_status');
  return {
    decision: 'ready', reason: 'records_match',
    proposedPrivateNote: 'Ticket ' + t.ticketId + ' matches order ' + t.orderId + ' (' + order.status +
      '). Invoice status in export: ' + invoiceStatus + ' (' + t.currency + '). Operator review required before posting.',
  };
}

async function run(input, { tier = 'entry', preview = true } = {}) {
  const quota = new Map([['entry', 20], ['core', 50], ['enterprise', 100]]).get(tier);
  if (!quota) throw new Error('Choose a workflow tier.');
  const limit = preview ? 5 : quota;
  if (!validRow(input) || !Array.isArray(input.tickets) || !input.tickets.length || input.tickets.length > limit) {
    throw new Error('Provide 1 to ' + limit + ' ticket events.');
  }
  const sources = { orders: lookup(input.orders, 'orderId', limit) };
  if (input.accounts !== undefined || input.invoices !== undefined) {
    if (tier === 'entry') throw new Error('Four-source replay requires Core or Enterprise.');
    sources.accounts = lookup(input.accounts, 'accountId', limit);
    sources.invoices = lookup(input.invoices, 'invoiceId', limit);
  }
  const events = new Map();
  for (const t of input.tickets) {
    if (!validRow(t) || ![t.eventId, t.ticketId, t.accountId, t.orderId].every(id) ||
        !Number.isSafeInteger(t.version) || t.version < 1 || !currency(t.currency) ||
        (t.invoiceId !== undefined && !id(t.invoiceId)) ||
        (t.expected !== undefined && !['ready', 'review'].includes(t.expected))) {
      throw new Error('Invalid ticket. Check event, ticket, order and account IDs, positive version, currency and expected decision.');
    }
    const key = digest(['replay/v1', t.eventId, t.version]);
    const old = events.get(key);
    if (old) {
      if (['ticketId','accountId','orderId','currency','invoiceId','expected'].some(k => old[k] !== t[k])) {
        throw new Error('Conflicting rows for the same event and version. Resolve them before replay.');
      }
      continue;
    }
    events.set(key, t);
  }
  const cases = [];
  for (const [runId, t] of events) {
    const result = reconcile(t, sources);
    cases.push({
      runId, eventId: t.eventId, version: t.version, ticketId: t.ticketId, orderId: t.orderId, ...result,
      written: false, matchesExpected: t.expected === undefined ? null : result.decision === t.expected,
    });
  }
  const reviewed = cases.filter(c => c.decision === 'review');
  return {
    mode: 'offline_export_replay', ruleVersion: 'replay/v1', writes: 0,
    mapping: sources.accounts
      ? ['Zendesk.orderId -> Odoo.orderId', 'Zendesk.accountId -> HubSpot.accountId', 'Odoo.invoiceId -> Stripe.invoiceId']
      : ['Zendesk.orderId -> Odoo.orderId', 'Zendesk.accountId -> Odoo.accountId'],
    summary: { received: input.tickets.length, unique: cases.length, duplicates: input.tickets.length - cases.length,
      ready: cases.length - reviewed.length, review: reviewed.length, tested: cases.filter(c => c.matchesExpected !== null).length,
      mismatches: cases.filter(c => c.matchesExpected === false).length },
    cases,
    exceptionsCsv: ['ticketId,orderId,reason', ...reviewed.map(c => [c.ticketId, c.orderId, c.reason].join(','))].join('\n'),
    nextStep: 'Check flagged rows against the source systems. Validate each proposed note manually. Stop by discarding this replay.',
  };
}

module.exports = { sample, guide, run };
