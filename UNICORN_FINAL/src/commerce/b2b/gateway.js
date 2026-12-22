'use strict';

const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const { isIP } = require('node:net');
const path = require('node:path');
const offers = require('./offers.json');
const { digest } = require('./public-source');
const tiers = ['entry', 'core', 'enterprise'];
const find = id => offers.find(item => item.id === id);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const buckets = new Map();
let busy = 0;
function admit(ip, action) {
  const minute = Math.floor(Date.now() / 60000);
  if (buckets.get('minute') !== minute) {
    buckets.clear();
    buckets.set('minute', minute);
  }
  for (const [key, cap] of [['global', 180], [action + ':' + ip, ['request', 'purchase'].includes(action) ? 4 : 30]]) {
    const count = buckets.get(key) || 0;
    if (count >= cap) return false;
    buckets.set(key, count + 1);
  }
  return busy < 12;
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function bodyOf(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 512 * 1024) fail(413, 'Use a smaller JSON file (512 KiB maximum).');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, 'Invalid JSON.'); }
  if (!object(body)) fail(400, 'Expected a JSON object.');
  return body;
}

function validate(input, depth = 0) {
  if (depth > 20) fail(422, 'Too many nested fields.');
  if (input && typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (/^(?:__proto__|constructor|prototype|password|authorization|api[_-]?key|secret|access[_-]?token|private[_-]?key)$/i.test(key))
        fail(422, 'Remove credential or reserved fields.');
      validate(value, depth + 1);
    }
  } else if (typeof input === 'string' && /-----BEGIN [\w ]*PRIVATE KEY-----|Bearer\s+\S{8}|sk-[a-zA-Z0-9_-]{16}|ghp_\w{20}/i.test(input)) {
    fail(422, 'Remove credentials before submitting.');
  }
}

async function preview(offer, input, commerce) {
  if (!offer || !object(input)) fail(422, 'Choose a service and provide a JSON object.');
  validate(input);
  const engine = require('./' + offer.id);
  let result;
  try {
    result = await engine.run(input, { tier: 'entry', preview: true });
  } catch (error) {
    if (/unavailable|unreadable|timeout|fetch failed/i.test(error.message)) fail(503, 'Public data unavailable. Retry later.');
    if (error.constructor !== Error || error.code) fail(422, 'Check the input against the example.');
    fail(422, error.message.slice(0, 240));
  }
  const receipt = { kind: 'zeusai.project.preview.v1', service: offer.id, createdAt: new Date().toISOString(),
    inputHash: digest(input), resultHash: digest(result) };
  const signature = commerce.sign(receipt);
  if (!signature) fail(503, 'Report signing unavailable.');
  return { receipt, signature, result };
}

async function request(offer, body, directory) {
  const index = tiers.indexOf(body.tier);
  if (!offer || index < 0 || !['name', 'email'].every(k => typeof body[k] === 'string' &&
    body[k].trim() && body[k].length <= 180 && !/[\x00-\x1f<>]/.test(body[k])) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) fail(422, 'Check the name, email and plan.');
  const id = 'ent-' + randomUUID();
  const lead = { id, name: body.name.trim(), email: body.email.trim(), interest: offer.id, source: 'project-tools',
    status: 'new', createdAt: new Date().toISOString(), company: '', phone: '',
    message: [offer.name, body.tier, 'USD ' + offer.priceUSD[index], offer.billing, 'Scope request only'].join(' · ') };
  await fs.mkdir(directory, { recursive: true });
  await fs.appendFile(path.join(directory, 'enterprise-leads.jsonl'), JSON.stringify(lead) + '\n', { mode: 0o600 });
  return { id, status: 'received' };
}

async function rpc(body, commerce) {
  const { method, params, id } = body;
  const error = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  if (body.jsonrpc !== '2.0' || typeof method !== 'string' ||
      (id !== undefined && !['string', 'number'].includes(typeof id))) return error(-32600, 'Invalid request');
  if (id === undefined) return null;
  let result;
  if (method === 'initialize') {
    const versions = ['2025-06-18', '2025-03-26'];
    result = { protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities: { tools: {} }, serverInfo: { name: 'zeusai-project-previews', version: '1.0.0' } };
  } else if (method === 'ping') result = {};
  else if (method === 'tools/list') result = { tools: offers.map(offer => {
    const { guide, sample } = require('./' + offer.id);
    return { name: offer.id.replace(/-/g, '_'), description: offer.description + ' Preview only. ' + guide,
      inputSchema: { type: 'object', examples: [sample], properties: Object.fromEntries(Object.keys(sample).map(k =>
        [k, { type: Array.isArray(sample[k]) ? 'array' : typeof sample[k] }])) } };
  }) };
  else if (method === 'tools/call') {
    const offer = offers.find(o => o.id.replace(/-/g, '_') === params?.name);
    if (!offer) return error(-32602, 'Unknown tool');
    try {
      const report = await preview(offer, params.arguments, commerce);
      result = { content: [{ type: 'text', text: JSON.stringify(report) }] };
    } catch (e) {
      if (!e.status) throw e;
      result = { isError: true, content: [{ type: 'text', text: e.message }] };
    }
  } else return error(-32601, 'Unknown method');
  return { jsonrpc: '2.0', id, result };
}

async function handle(req, res, urlPath, directory = path.resolve(__dirname, '../../../data')) {
  const send = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', Allow: 'POST' });
    res.end(data ? JSON.stringify(data) : '');
  };
  const action = urlPath.slice('/project-tools/'.length);
  if (!['preview', 'request', 'verify', 'mcp', 'purchase', 'retrieve', 'availability'].includes(action)) return send(404, { error: 'Unknown action.' });
  if (req.method !== 'POST') return send(405, { error: 'POST only.' });
  if (req.headers.origin && !['https://zeusai.pro', 'https://www.zeusai.pro'].includes(req.headers.origin) &&
      !(process.env.NODE_ENV === 'test' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin)))
    return send(403, { error: 'Origin rejected.' });
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(415, { error: 'Use JSON.' });
  const peer = req.socket.remoteAddress;
  // The local nginx proxy overwrites X-Real-IP. Never trust a direct remote peer.
  const real = req.headers['x-real-ip'];
  const ip = ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(peer) && isIP(real) ? real : peer;
  if (!admit(ip, action)) return send(429, { error: 'Busy. Retry in a minute.' });
  busy++;
  try {
    const body = await bodyOf(req);
    const offer = find(body.service);
    if (action === 'request') return send(201, await request(offer, body, directory));
    const commerce = require('../../site/sovereign-commerce');
    if (action === 'availability') return send(200, await require('./sales').availability(commerce));
    if (action === 'purchase' || action === 'retrieve') {
      if (action === 'purchase') validate(body.input);
      const sales = require('./sales');
      return send(200, await sales[action](body, commerce));
    }
    if (action === 'mcp') {
      const reply = await rpc(body, commerce);
      return send(reply ? 200 : 202, reply);
    }
    if (action === 'verify') {
      const { receipt, signature } = body;
      if (receipt?.kind === 'zeusai.project.delivery.v1') {
        return send(200, { valid: Boolean(find(receipt.service) && typeof signature === 'string' &&
          commerce.verify(receipt, signature)) });
      }
      return send(200, { valid: Boolean(receipt?.kind === 'zeusai.project.preview.v1' &&
        find(receipt.service) && typeof signature === 'string' && commerce.verify(receipt, signature) &&
        object(body.result) && receipt.resultHash === digest(body.result)) });
    }
    return send(200, await preview(offer, body.input, commerce));
  } catch (e) {
    return send(e.status || 503, { error: e.status ? e.message : 'Service unavailable. Please retry.' });
  } finally { busy--; }
}

module.exports = { handle, find, tiers };
