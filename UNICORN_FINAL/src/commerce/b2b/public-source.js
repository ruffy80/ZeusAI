'use strict';

/** Limited public feeds used by the index and brownfield adapters. */
const { createHash } = require('node:crypto');
const cache = new Map();

function digest(data) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

async function readJson(url, signal) {
  try {
    const response = await fetch(url, {
      signal, redirect: 'error', headers: { Accept: 'application/json' },
    });
    if (!response.ok || !response.body) throw new Error();
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 8 * 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Public source unavailable or unreadable. Retry later.');
  }
}

// Cache only a complete validated public dataset. Never cache client selections.
async function cached(key, ttlMs, load) {
  const prior = cache.get(key);
  if (prior && prior.until > Date.now()) return prior.value;
  cache.delete(key);
  for (const [k, item] of cache) if (item.until < Date.now()) cache.delete(k);
  if (cache.size >= 24) cache.delete(cache.keys().next().value);
  const entry = { until: Date.now() + ttlMs, value: load(AbortSignal.timeout(14000)) };
  cache.set(key, entry);
  try {
    return await entry.value;
  } catch (error) {
    if (cache.get(key) === entry) cache.delete(key);
    throw error;
  }
}

function csv(rows) {
  if (!rows.length) return '';
  const cells = values => values.map(value => {
    const s = Array.isArray(value) ? value.join(' ') : String(value ?? '');
    const safe = typeof value === 'string' && /^\s*[=+@-]/.test(s) ? "'" + s : s;
    return '"' + safe.replace(/"/g, '""') + '"';
  }).join(',');
  const keys = Object.keys(rows[0]);
  return [cells(keys), ...rows.map(row => cells(keys.map(k => row[k])))].join('\r\n');
}

module.exports = { cached, csv, digest, readJson };
