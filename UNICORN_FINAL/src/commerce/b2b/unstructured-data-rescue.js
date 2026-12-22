'use strict';

/** Stateless search over a single access partition of supplied text.
 * Without options.scope the caller can only query its own submitted text.
 * When integrating a private store, ALWAYS pass server-authorized scope
 * on every call, including citation lookups. No references grant access.
 */
const { createHash } = require('node:crypto');
const hash = text => createHash('sha256').update(text).digest('hex');
const sample = {
  project: 'BR7', group: 'bid-team',
  documents: [
    { path: 'terms.pdf', project: 'BR7', group: 'bid-team', version: 3,
      pages: ['Standard conditions for the project.', 'The written notice period is 14 days.'] },
    { path: 'minutes.docx', project: 'BR7', group: 'bid-team', version: 1,
      text: 'Bidders should provide evidence of insurance.' },
  ],
  query: 'notice period', limit: 5,
};
const guide = 'Search one project and group in your own redacted English text. Each document needs path, project, group, positive integer version and one of: pages (array of extracted PDF page strings), text (plain text or DOCX export), eml (single-part UTF-8 plain email). No raw PDF, DOCX, attachments or scanned images. Supply query and optional limit (1–5), or ref to reopen a passage in this same input. Optional checks: up to ten {query,path,version,excerpt} pairs. Preview: 5 documents, 25 units. Reports: 2,000/8,000/20,000 units subject to request size. This search does not store a hosted index.';

const name = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(s);
const validText = s => typeof s === 'string' && s.trim() && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
const terms = s => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

function emailBody(eml) {
  if (!validText(eml)) throw new Error('Provide plain email text.');
  const raw = eml.replace(/\r\n/g, '\n');
  const end = raw.indexOf('\n\n');
  if (end < 1 || end > 32768) throw new Error('Email headers and a blank line are required.');
  const headers = raw.slice(0, end).replace(/\n[ \t]+/g, ' ');
  for (const header of headers.split('\n')) {
    if (/^content-type:/i.test(header) && !/^content-type:\s*text\/plain\s*(?:;\s*charset="?utf-8"?)?\s*$/i.test(header) ||
        /^content-transfer-encoding:/i.test(header) && !/^content-transfer-encoding:\s*(7bit|8bit)\s*$/i.test(header) ||
        /^content-disposition:/i.test(header)) throw new Error('Only single-part plain UTF-8 emails without attachments are supported.');
  }
  return raw.slice(end + 2);
}

function extract(d) {
  const size = [d.pages, d.text, d.eml].filter(x => x !== undefined).length;
  if (size !== 1) throw new Error('Each document requires exactly one text representation.');
  if (/\.pdf$/i.test(d.path) && Array.isArray(d.pages) && d.pages.length) return ['page', d.pages];
  if (/\.eml$/i.test(d.path) && d.eml !== undefined) return ['email', [emailBody(d.eml)]];
  if (/\.(txt|docx)$/i.test(d.path) && validText(d.text)) {
    const words = d.text.match(/\S+/gu);
    const blocks = [];
    for (let i = 0; i < words.length; i += 500) blocks.push(words.slice(i, i + 500).join(' '));
    return ['block', blocks];
  }
  throw new Error('Use PDF pages, TXT/DOCX text or a plain EML export.');
}

function search(passages, query, limit) {
  if (!validText(query) || query.length > 200) throw new Error('Supply a query of up to 200 characters.');
  const keys = [...new Set(terms(query))];
  if (!keys.length || keys.length > 16) throw new Error('Use 1 to 16 distinct search terms.');
  const hits = [];
  for (const p of passages) {
    const bag = new Set(terms(p.excerpt));
    if (!keys.every(k => bag.has(k))) continue;
    hits.push({ ...p, phrase: p.excerpt.toLowerCase().includes(query.trim().toLowerCase()) });
  }
  return hits.sort((a,b) => Number(b.phrase) - Number(a.phrase) || b.version - a.version || a.ref.localeCompare(b.ref)).slice(0, limit);
}

async function run(input, { tier = 'entry', preview = true, scope } = {}) {
  const cap = new Map([['entry', 2000], ['core', 8000], ['enterprise', 20000]]).get(tier);
  if (!cap) throw new Error('Choose a document tier.');
  const maxUnits = preview ? 25 : cap;
  if (!input || !name(input.project) || !name(input.group) || !Array.isArray(input.documents)) throw new Error('Project, group and documents are required.');
  if (scope !== undefined && (!scope || scope.group !== input.group || scope.project !== input.project)) throw new Error('Access denied.');
  const { project, group, limit = 5, query, ref, checks = [] } = input;
  if (!Number.isInteger(limit) || limit < 1 || limit > 5 || !Array.isArray(checks) || checks.length > 10) throw new Error('Use a limit of 1–5 and at most ten checks.');
  // Never score, hash, return diagnostics for or count other partitions.
  const docs = input.documents.filter(d => d && d.project === project && d.group === group);
  if (!docs.length) throw new Error('No accessible documents for this project and group.');
  if (docs.length > (preview ? 5 : maxUnits)) throw new Error('Too many documents for this request.');
  const passages = [];
  const inventory = [];
  const unique = new Map();
  const identities = new Map();
  let units = 0, bytes = 0, duplicates = 0;
  for (const d of docs) {
    if (typeof d.path !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,149}$/u.test(d.path) ||
        !Number.isSafeInteger(d.version) || d.version < 1) throw new Error('Use a file name without folders and a positive integer version.');
    const [unit, parts] = extract(d);
    units += parts.length;
    if (units > maxUnits) throw new Error('Unit limit exceeded.');
    for (const part of parts) {
      if (!validText(part) || /^\s*(%PDF-|PK\x03\x04|JVBERi0|UEsDB)/.test(part)) throw new Error('Each unit needs extracted text. Scans require OCR before import.');
      bytes += Buffer.byteLength(part);
      if (bytes > (preview ? 256000 : 5000000)) throw new Error('Extracted text exceeds the request budget.');
    }
    const fingerprint = hash(JSON.stringify([unit, parts]));
    const identity = JSON.stringify([d.path, d.version]);
    if (identities.has(identity) && identities.get(identity) !== fingerprint) throw new Error('Conflicting content at the same path and version.');
    identities.set(identity, fingerprint);
    const row = { path: d.path, version: d.version, units: parts.length, unit, fingerprint };
    inventory.push(row);
    if (unique.has(fingerprint)) {
      row.duplicateOf = unique.get(fingerprint);
      duplicates += parts.length;
      continue;
    }
    unique.set(fingerprint, { path: d.path, version: d.version });
    parts.forEach((text, index) => {
      // Retain a small overlap so a search crossing a chunk boundary still has context.
      for (let start = 0; start < text.length; start += 640) {
        const excerpt = text.slice(start, start + 800);
        const citation = hash(JSON.stringify([project, group, identity, fingerprint, index, start]));
        passages.push({ doc: d.path, version: d.version, [unit]: index + 1, start, ref: citation, excerpt });
        if (start + 800 >= text.length) break;
      }
    });
  }
  const hits = ref === undefined ? search(passages, query, limit) : passages.filter(p => p.ref === ref);
  const tests = checks.map(c => {
    if (!c || !validText(c.excerpt) || c.excerpt.length > 800 || typeof c.path !== 'string' || !Number.isSafeInteger(c.version)) throw new Error('Each check needs a path, version, query and excerpt.');
    const match = search(passages, c.query, 5).find(p => p.doc === c.path && p.version === c.version && p.excerpt.includes(c.excerpt));
    return { found: Boolean(match), ref: match ? match.ref : null };
  });
  const found = tests.filter(t => t.found).length;
  return { mode: 'request_scoped_text_search', project, group,
    units: { submitted: units, indexed: units - duplicates, duplicates },
    inventory, hits, checks: { total: tests.length, found, thresholdMet: tests.length === 10 ? found >= 8 : null, results: tests } };
}

module.exports = { sample, guide, run };
