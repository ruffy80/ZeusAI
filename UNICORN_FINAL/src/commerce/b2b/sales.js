'use strict';

// Only one-time automated reports. Never issue an invoice for a scope request,
// monthly service, sample-only run or human review.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { digest } = require('./public-source');
const offers = require('./offers.json');
const { render } = require('./fulfill');
const plans = ['entry', 'core', 'enterprise'];
const days = 86400000;
const retention = 90 * days;
const prefix = 'project-report:';
const catalog = new Map([
  ['agent-readiness-audit', ['entry', 'core']],
  ['ai-readiness-index', plans],
]);
const available = service => catalog.get(service) || [];
const paused = () => ['ZEUS_AUTONOMY_PAUSED', 'BILLING_CRONS_DISABLED', 'ZEUS_CRONS_DISABLED',
  'PROJECT_REPORT_SALES_DISABLED'].some(k => /^(1|true|yes|on)$/i.test(process.env[k] || ''));

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function keyOf(body) {
  if (typeof body.key !== 'string' || !/^[a-f0-9]{64}$/.test(body.key))
    reject(400, 'A private recovery code is required.');
  return digest(['project-report-v1', body.key]);
}

const root = () => process.env.COMMERCE_DATA_DIR || path.join(process.cwd(), 'data', 'commerce');
let store, location;
function db() {
  const dir = path.join(root(), 'project-reports');
  if (store && location === dir) return store;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new (require('better-sqlite3'))(path.join(dir, 'orders.sqlite'));
  sql.pragma('synchronous = FULL');
  sql.exec('CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, sku TEXT UNIQUE, service TEXT, tier TEXT, price REAL, fingerprint TEXT, created INTEGER, payload BLOB)');
  store = sql;
  location = dir;
  return sql;
}

// Read only sovereign orders. Settlement and revocation may be recorded by
// another process. Consume complete appended records before each disclosure.
let journal;
function latest(sku) {
  const file = path.join(root(), 'orders.jsonl');
  const fd = fs.openSync(file, 'r');
  try {
    const stat = fs.fstatSync(fd);
    if (!journal || journal.ino !== stat.ino || journal.file !== file || stat.size < journal.offset ||
        (stat.size === journal.offset && stat.mtimeMs !== journal.mtime)) {
      journal = { ino: stat.ino, file, offset: 0, orders: new Map() };
    }
    const chunk = Buffer.alloc(65536);
    let remaining = Buffer.alloc(0);
    while (journal.offset < stat.size) {
      const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, stat.size - journal.offset), journal.offset);
      if (!n) throw new Error('Ledger changed');
      journal.offset += n;
      let start = 0;
      for (let end = 0; end < n; end++) {
        if (chunk[end] !== 10) continue;
        const line = Buffer.concat([remaining, chunk.subarray(start, end)]);
        remaining = Buffer.alloc(0);
        start = end + 1;
        if (!line.includes(prefix)) continue;
        const order = JSON.parse(line.toString('utf8'));
        if (typeof order.serviceId === 'string' && order.serviceId.startsWith(prefix)) {
          const prior = journal.orders.get(order.serviceId);
          if (prior && prior.orderId !== order.orderId) throw new Error('Conflicting order');
          journal.orders.set(order.serviceId, order);
        }
      }
      remaining = Buffer.concat([remaining, chunk.subarray(start, n)]);
    }
    if (remaining.length) throw new Error('Incomplete ledger write');
    journal.mtime = stat.mtimeMs;
    return journal.orders.get(sku);
  } catch (e) {
    journal = null;
    throw e;
  } finally { fs.closeSync(fd); }
}

function seal(result, key, sku) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
  cipher.setAAD(Buffer.from(sku));
  const content = Buffer.concat([cipher.update(JSON.stringify(result)), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), content]);
}
function open(row, key) {
  const data = row.payload;
  const cipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(row.sku));
  cipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8'));
}

function lookup(id) {
  return db().prepare('SELECT * FROM reports WHERE id = ?').get(id);
}

async function purchase(body, commerce) {
  const id = keyOf(body);
  const { service, tier, input } = body;
  if (paused()) reject(503, 'New report sales are paused.');
  if (body.accepted !== true || !available(service).includes(tier) || !input || typeof input !== 'object' || Array.isArray(input))
    reject(422, 'Choose an automated plan, provide report data and confirm the scope.');
  const offer = offers.find(o => o.id === service);
  const price = offer.priceUSD[plans.indexOf(tier)];
  const fingerprint = digest([service, tier, input]);
  const existing = lookup(id);
  if (existing) {
    if (existing.fingerprint !== fingerprint) reject(409, 'Private code already assigned to another report.');
    return retrieve(body, commerce);
  }
  if (service === 'agent-readiness-audit' && (!Array.isArray(input.traces) || input.traces.length < 2))
    reject(422, 'For a single trace use the free preview. A paid report requires at least two traces.');
  const engine = require('./' + service);
  let result;
  try {
    result = await engine.run(input, { tier, preview: false });
  } catch (e) {
    if (/unavailable|unreadable|timeout/i.test(e.message)) reject(503, 'Source temporarily unavailable. No invoice created.');
    reject(422, e.constructor === Error && !e.code ? e.message.slice(0, 240) : 'Check your report data.');
  }
  if (result.preview !== false || !commerce.sign({ kind: 'zeusai.report.readiness.v1' }))
    reject(503, 'Report not ready. No invoice created.');
  const sku = prefix + crypto.randomUUID();
  const created = Date.now();
  const payload = seal(result, body.key, sku);
  const sql = db();
  sql.prepare('DELETE FROM reports WHERE created < ?').run(created - retention);
  const saved = sql.prepare('INSERT OR IGNORE INTO reports VALUES (?,?,?,?,?,?,?,?)')
    .run(id, sku, service, tier, price, fingerprint, created, payload);
  if (!saved.changes) {
    if (lookup(id)?.fingerprint !== fingerprint) reject(409, 'Recovery code already used.');
    return retrieve(body, commerce);
  }
  const item = { id: sku, name: offer.name + ' · ' + tier + ' · automated report',
    tier: 'instant', price, fulfillmentRecipe: 'project-report' };
  const minted = await commerce.createOrder({ buildSnapshot: () => ({ services: [item] }) },
    { serviceId: sku, rail: 'btc', qty: 1, currency: 'USD' });
  if (!minted.order) {
    sql.prepare('DELETE FROM reports WHERE id=? AND sku=?').run(id, sku);
    reject(503, 'Invoice unavailable. No payment requested. Retry later.');
  }
  return retrieve(body, commerce);
}

async function retrieve(body, commerce) {
  const row = lookup(keyOf(body));
  if (!row || row.service !== body.service) reject(404, 'No report found for this code and service.');
  if (Date.now() >= row.created + retention) reject(410, 'Recovery window ended.');
  const order = latest(row.sku);
  if (!order) reject(409, 'Invoice not confirmed. Retry recovery before starting another order.');
  const { orderId, serviceId, amount_sats, receive_address, created_at, expires_at } = order;
  if (!commerce.verify({ orderId, serviceId, amount_sats, receive_address, created_at, expires_at }, order.signature) ||
      order.currency !== 'USD' || order.qty !== 1 || order.preorder || order.unit_price_full_fiat !== row.price ||
      order.subtotal_fiat !== Number((row.price * ((100 - order.btc_discount_pct) / 100)).toFixed(2)) ||
      !(order.subtotal_fiat > 0) || !Number.isSafeInteger(amount_sats) || amount_sats <= 0 ||
      !Number.isFinite(Date.parse(expires_at))) reject(503, 'Order verification unavailable.');
  if (['refunded', 'revoked'].includes(order.status)) return { orderId, status: order.status };
  if (order.status === 'expired' || (order.status === 'pending' && !order.tx_seen && Date.parse(expires_at) <= Date.now()))
    return { orderId, status: 'expired' };
  if (order.status === 'pending') {
    if (order.tx_seen) return { orderId, status: 'pending', seen: true };
    if (paused()) reject(503, 'Payments paused. Do not send funds.');
    return { orderId, status: 'pending', tier: row.tier, amountSats: amount_sats, address: receive_address,
      totalUsd: order.subtotal_fiat, listUsd: row.price, nonceSats: order.nonce, expiresAt: expires_at };
  }
  if (order.status !== 'paid' || order.paid_via !== 'btc' || !order.entitlement_id ||
      !Number.isFinite(Date.parse(order.paid_at)) || order.paid_sats_observed !== amount_sats ||
      !Number.isInteger(order.confs_required) || order.confs_required < 1 ||
      !Number.isInteger(order.confirmations) || order.confirmations < order.confs_required ||
      !order.txids?.some(tx => /^[0-9a-f]{64}$/i.test(tx))) reject(409, 'Waiting for verified Bitcoin settlement.');
  const result = open(row, body.key);
  const files = render({ name: offers.find(o => o.id === row.service).name, service: row.service,
    tier: row.tier, order: orderId, generatedAt: new Date(row.created).toISOString(),
    listPriceUSD: row.price, paidUSD: order.subtotal_fiat, billing: 'one_time', result });
  const receipt = { kind: 'zeusai.project.delivery.v1', orderId, service: row.service, tier: row.tier,
    paidAt: order.paid_at, sha256: Object.fromEntries(Object.entries(files).map(([file, value]) =>
      [file, crypto.createHash('sha256').update(value).digest('hex')])) };
  const signature = commerce.sign(receipt);
  if (!signature) reject(503, 'Signature temporarily unavailable. Keep your recovery code.');
  return { orderId, status: 'paid', files, receipt, signature };
}

async function availability(commerce) {
  if (paused()) return { ready: false, plans: [] };
  const price = await commerce.getBtcPrice({ fast: true });
  const challenge = { kind: 'zeusai.report.readiness.v1' };
  const ready = commerce.verify(challenge, commerce.sign(challenge)) && Boolean(db().open);
  const supported = [];
  if (ready) for (const [service, tiers] of catalog) {
    const offer = offers.find(o => o.id === service);
    for (const tier of tiers) {
      const usd = offer.priceUSD[plans.indexOf(tier)];
      if (commerce.reportQuoteReady(price, usd)) supported.push({ service, tier, usd });
    }
  }
  return { ready: supported.length > 0, plans: supported };
}

module.exports = { available, paused, purchase, retrieve, availability };
