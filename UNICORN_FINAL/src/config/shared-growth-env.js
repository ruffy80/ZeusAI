// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Host-durable mode-0600 growth secrets fallback (Resend, Dev.to, Bing, Social)
// =====================================================================
'use strict';

const fs = require('fs');

const DURABLE_FILES = [
  '/var/www/unicorn/shared/growth-secrets.env',
  '/var/www/unicorn/shared/search-console.env',
  '/etc/zeusai/secrets/social.env',
  '/var/www/unicorn/shared/social.env',
];

const PLACEHOLDER_RE = /^(your_|replace_with_|change[-_]?me$|changeme$|placeholder$|skip$|xxx+$|todo$)/i;

let _cacheAt = 0;
let _cacheMap = {};

function _readDurableMap() {
  if (process.env.NODE_ENV === 'test') return {};
  const now = Date.now();
  if (now - _cacheAt < 15000) return _cacheMap;
  const out = {};
  for (const filePath of DURABLE_FILES) {
    try {
      const st = fs.statSync(filePath);
      if (!st.isFile() || (st.mode & 0o077) !== 0) continue;
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf('=');
        if (idx <= 0) continue;
        const k = trimmed.slice(0, idx).trim();
        const v = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!k || !v || PLACEHOLDER_RE.test(v)) continue;
        if (!out[k]) out[k] = v;
      }
    } catch (_) { /* optional host-durable file */ }
  }
  _cacheMap = out;
  _cacheAt = now;
  return out;
}

function getGrowthSecret(name) {
  const envVal = String(process.env[name] || '').trim();
  if (envVal && !PLACEHOLDER_RE.test(envVal)) return envVal;
  const durable = _readDurableMap();
  return String(durable[name] || '').trim();
}

function clearCache() {
  _cacheAt = 0;
  _cacheMap = {};
}

module.exports = {
  getGrowthSecret,
  clearCache,
  DURABLE_FILES,
};
