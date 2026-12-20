'use strict';

/**
 * Brand Impersonation & Phishing Monitor — variant generation + lawful
 * public presence checks.
 *
 * Variants are deterministic typosquat permutations of a brand domain:
 * homoglyph, hyphen insertion, TLD swap, keyword append, character
 * omission/transposition/doubling. Presence checks use only public
 * signals: DNS resolution and an HTTP HEAD status. Response bodies of
 * suspected phishing sites are never fetched or stored, and no takedown
 * is claimed — alerts report evidence for the brand owner's own process.
 */

const dns = require('dns');

const TLDS = ['com', 'net', 'org', 'io', 'co', 'xyz', 'top', 'site', 'online', 'info', 'biz', 'app'];
const KEYWORDS = ['login', 'secure', 'support', 'verify', 'account', 'billing', 'auth', 'help', 'official', 'wallet'];
const HOMOGLYPHS = { o: '0', l: '1', i: '1', e: '3', a: '4', s: '5', t: '7' };

function splitDomain(domain) {
  const clean = String(domain || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0];
  const parts = clean.split('.').filter(Boolean);
  if (parts.length < 2) return null;
  return { name: parts.slice(0, -1).join('.'), tld: parts[parts.length - 1], full: clean };
}

function variantsFor(domain, opts) {
  const parsed = splitDomain(domain);
  if (!parsed) return [];
  const max = Math.max(1, Number(opts && opts.max) || 200);
  const keywords = (opts && Array.isArray(opts.keywords) && opts.keywords.length)
    ? opts.keywords.map((k) => String(k).toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean)
    : KEYWORDS;
  const out = [];
  const seen = new Set([parsed.full]);
  const push = (variant, kind) => {
    const v = String(variant || '').toLowerCase();
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$/.test(v)) return;
    if (seen.has(v) || out.length >= max) return;
    seen.add(v);
    out.push({ domain: v, kind, brandDomain: parsed.full });
  };
  const { name, tld } = parsed;
  // TLD swap
  for (const t of TLDS) if (t !== tld) push(name + '.' + t, 'tld-swap');
  // Keyword append (hyphen + concatenated)
  for (const k of keywords) {
    push(name + '-' + k + '.' + tld, 'keyword-append');
    push(name + k + '.' + tld, 'keyword-append');
    push(k + '-' + name + '.' + tld, 'keyword-append');
  }
  // Homoglyph substitutions (one position at a time)
  for (let i = 0; i < name.length; i += 1) {
    const sub = HOMOGLYPHS[name[i]];
    if (sub) push(name.slice(0, i) + sub + name.slice(i + 1) + '.' + tld, 'homoglyph');
  }
  if (name.includes('rn')) push(name.replace('rn', 'm') + '.' + tld, 'homoglyph');
  if (name.includes('m')) push(name.replace('m', 'rn') + '.' + tld, 'homoglyph');
  if (name.includes('w')) push(name.replace('w', 'vv') + '.' + tld, 'homoglyph');
  // Hyphen insertion between characters
  for (let i = 1; i < name.length; i += 1) {
    if (name[i] !== '-' && name[i - 1] !== '-') push(name.slice(0, i) + '-' + name.slice(i) + '.' + tld, 'hyphen');
  }
  // Omission, transposition, doubling
  for (let i = 0; i < name.length; i += 1) {
    push(name.slice(0, i) + name.slice(i + 1) + '.' + tld, 'omission');
    push(name.slice(0, i) + name[i] + name.slice(i) + '.' + tld, 'doubling');
    if (i + 1 < name.length) {
      push(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2) + '.' + tld, 'transposition');
    }
  }
  return out.slice(0, max);
}

/**
 * Lawful public presence check for one variant domain. Injectable
 * resolver/head for tests. Returns status signals only — never body
 * content. `present` means DNS resolves; `httpStatus` is the HEAD
 * status code or null.
 */
async function checkPresence(domain, opts) {
  const o = opts || {};
  const resolve = o.resolve || ((d) => dns.promises.resolve4(d));
  const head = o.head || null;
  let addresses = [];
  try {
    addresses = await resolve(domain);
  } catch (_) {
    return { domain, present: false, addresses: [], httpStatus: null, checkedAt: new Date().toISOString() };
  }
  let httpStatus = null;
  if (head && Array.isArray(addresses) && addresses.length) {
    try {
      const res = await head('https://' + domain + '/');
      httpStatus = res && Number(res.status) ? Number(res.status) : null;
    } catch (_) { httpStatus = null; }
  }
  return {
    domain,
    present: Array.isArray(addresses) && addresses.length > 0,
    addresses: Array.isArray(addresses) ? addresses.slice(0, 4) : [],
    httpStatus,
    checkedAt: new Date().toISOString(),
  };
}

module.exports = { TLDS, KEYWORDS, splitDomain, variantsFor, checkPresence };
