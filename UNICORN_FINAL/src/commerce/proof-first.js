'use strict';

/**
 * PROOF-FIRST/1.0 (WP-172) — the offer a client cannot refuse, built
 * only from mechanisms that already exist (owner innovation directive
 * 2027-01-02: maximum productivity on applications + an innovation
 * that makes clients unable to refuse).
 *
 * For a prospect whose domain ZeusAI has already scanned, the $19 Fix
 * Pack's file-type fixes are PRE-BUILT from that scan — rendered by
 * the exact delivery machinery that fulfils a paid order
 * (money-services FIX_FILES, rendered through dfy-automation's
 * extractFileContent + FILE_PATHS, the same rendering
 * buildDeployBundle ships) — and SEALED: the pack content stays
 * server-side, undelivered, and the only things the client ever sees
 * before payment are
 *
 *   - the pack's SHA-256 fingerprint (over the canonical file set:
 *     path + per-file sha256, domain-bound), and
 *   - the exact scan checks the pack turns green on the verification
 *     re-scan — projected ONLY for the six canonical checks whose
 *     pass condition is the presence/content of a delivered file
 *     (llms_txt_present, robots_txt_ai_crawlers, structured_jsonld,
 *     security_hsts, security_csp, sitemap_present).
 *
 * Honesty invariants (suite-pinned in test/proof-first.test.js):
 *   - A pack is generated ONLY from measured findings in those six
 *     classes. Theme-edit, copy and schema-merge gaps
 *     (schema_product_split, single_h1, thin_content_no_faq,
 *     meta_description, canonical_present, ...) NEVER enter a pack
 *     and are NEVER projected green — they stay instruction-delivered
 *     through the DFY checklist, exactly as the standing scope
 *     caveat has always said.
 *   - No fix content leaks: the record and the offer block carry file
 *     titles, byte counts and hashes — never file bodies — and
 *     nothing beyond what the public scan report already shows.
 *   - The fix-or-refund guarantee line exists ONLY for the SKUs the
 *     FULFIL/1.0 acceptance gate actually judges (the DFYWATCH/1.0
 *     enrollment set: the Fix Pack + the DFY Fix tiers). The gate
 *     renders its verdict from the post-install re-scan
 *     (fulfil-acceptance.evaluateAcceptance over DFYWATCH re-scans);
 *     a fix that does not verify is, under the standing site
 *     fix-or-refund policy, a deliverable materially not as
 *     described. No gate coverage -> no guarantee line, ever.
 *   - Generation is deterministic local rendering: zero LLM, zero
 *     network, zero variable cost — the COST-CAP/1.0 convention for a
 *     zero-cost generator is a hard work bound (<= 5 files,
 *     <= 256 KB rendered) and fail-soft behaviour: any failure yields
 *     NO record and NO offer lines, never a broken offer.
 *   - The fingerprint is a pure function of (domain, rendered file
 *     set): identical scan inputs seal to the identical fingerprint,
 *     across processes and restarts.
 *
 * Records are append-only JSONL (proof-first-packs.jsonl in the
 * shared commerce data dir) written and read ONLY through
 * backend/lib/jsonl-store (WP-105: no sync whole-file reads anywhere
 * in this module). Sealing the same scan twice appends nothing: the
 * existing record for (domain, fingerprint) is returned.
 *
 * Consumers: UPWORK-HUNTER/1.0 annotates the Fix Pack offer in a
 * proposal draft with the sealed-pack block (never in a NEEDS_SCAN
 * draft — no scan, no fingerprint), and COMPANION/1.0 annotates its
 * Fix Pack offer with the same record inside the existing max-3
 * offer cap (an annotation, never a fourth offer).
 */

const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'PROOF-FIRST/1.0';
const FIX_PACK_SERVICE_ID = 'instant-ai-fix-pack';
const AUDIT_SERVICE_ID = 'instant-website-audit';
const UNLOCK_SERVICE_ID = FIX_PACK_SERVICE_ID;

/**
 * The ONLY checks a sealed pack may project green, in ACME canonical
 * order (evidence-catalog FIXABLE_ACME_GAPS). Each maps to the
 * FIX_FILES key whose delivered file the check measures:
 *   llms_txt_present       <- /llms.txt (key 'llms')
 *   robots_txt_ai_crawlers <- the AI-crawler block in /robots.txt ('robots')
 *   sitemap_present        <- /sitemap.xml ('sitemap')
 *   structured_jsonld      <- the Organization + WebSite JSON-LD
 *                             snippet ('jsonld')
 *   security_hsts          <- the security-headers config ('headers')
 *   security_csp           <- the security-headers config ('headers')
 * Labels mirror the ACME CANONICAL_CHECKS labels.
 */
const FILE_CHECKS = Object.freeze([
  { checkId: 'llms_txt_present', fixKey: 'llms', cls: 'llms', label: 'AI Agent Readiness (/llms.txt)' },
  { checkId: 'robots_txt_ai_crawlers', fixKey: 'robots', cls: 'llms', label: 'AI Crawler Access (/robots.txt)' },
  { checkId: 'sitemap_present', fixKey: 'sitemap', cls: 'sitemap', label: 'XML Sitemap (/sitemap.xml)' },
  { checkId: 'structured_jsonld', fixKey: 'jsonld', cls: 'schema', label: 'AEO/GEO Schema.org JSON-LD' },
  { checkId: 'security_hsts', fixKey: 'headers', cls: 'security', label: 'HTTPS Strict-Transport-Security (HSTS)' },
  { checkId: 'security_csp', fixKey: 'headers', cls: 'security', label: 'Security Headers (CSP / X-Frame-Options)' },
]);
const CHECK_BY_ID = new Map(FILE_CHECKS.map((c) => [c.checkId, c]));

/**
 * SKUs whose delivery verdict is rendered by the FULFIL/1.0
 * acceptance gate — exactly the DFYWATCH/1.0 SUPPORTED enrollment
 * set (the Fix Pack enrolls as unicorn:ai-fix-pack; its catalog id
 * is instant-ai-fix-pack). The guarantee line is emitted only for
 * these; every other SKU gets no guarantee line from this module.
 */
const GATE_COVERED_SERVICE_IDS = Object.freeze([
  'instant-ai-fix-pack', 'unicorn:ai-fix-pack',
  'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
]);

const GUARANTEE_LINE = 'Fix-or-refund, enforced by measurement, not by a person: after you install the pack, the FULFIL acceptance gate verifies every one of these fixes from a fresh dated re-scan — if that re-scan does not verify them, the Fix Pack price is refunded in full under the site fix-or-refund policy.';

const MAX_PACK_FILES = 5;
const MAX_PACK_BYTES = 256 * 1024;

/* ------------------------------------------------------------------ */
/* Store (jsonl-store only — WP-105)                                   */
/* ------------------------------------------------------------------ */

function dataDir() {
  return process.env.UNICORN_COMMERCE_DIR
    || process.env.COMMERCE_DATA_DIR
    || path.join(__dirname, '..', '..', 'data', 'commerce');
}

function storeFile() { return path.join(dataDir(), 'proof-first-packs.jsonl'); }

function _store() { return require('../../backend/lib/jsonl-store'); }

function _parseLine(line) {
  try {
    const rec = JSON.parse(line);
    return rec && rec.protocol === PROTOCOL && rec.domain && rec.fingerprint ? rec : null;
  } catch (_) { return null; }
}

/** Latest sealed record per domain, folded from the append-only log. */
function _foldLatest(records) {
  const byDomain = new Map();
  for (const rec of Array.isArray(records) ? records : []) {
    if (rec) byDomain.set(rec.domain, rec);
  }
  return byDomain;
}

/**
 * The latest sealed record for a domain, or null. Sync read through
 * the jsonl-store incremental parsed cache (the sanctioned WP-105
 * surface — never a whole-file read). Fail-soft: any store error
 * reads as "no record", so an offer path is never broken by it.
 */
function findSealedForDomain(domain) {
  const d = normalizeDomain(domain);
  if (!d) return null;
  try {
    const records = _store().readParsedCached(storeFile(), PROTOCOL, _parseLine);
    return _foldLatest(records).get(d) || null;
  } catch (_) { return null; }
}

/** All latest-per-domain sealed records (inspection / tests). */
function listSealed() {
  try {
    const records = _store().readParsedCached(storeFile(), PROTOCOL, _parseLine);
    return Array.from(_foldLatest(records).values());
  } catch (_) { return []; }
}

/* ------------------------------------------------------------------ */
/* Pure pack building                                                  */
/* ------------------------------------------------------------------ */

/** Same normalization contract as DFYWATCH's normalizeDomain. */
function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

/**
 * Normalized measured findings of a scan record, richest shape
 * first: scan.findings [{gapId|id, issue}], scan.detectedGaps
 * [{id, issue}], or scan.checks [{id, pass}] (failing checks only).
 */
function findingsOf(scan) {
  if (!scan || typeof scan !== 'object') return [];
  const out = [];
  const push = (id, issue) => {
    const gapId = String(id || '');
    if (gapId && !out.some((f) => f.gapId === gapId)) out.push({ gapId, issue: String(issue || gapId) });
  };
  if (Array.isArray(scan.findings)) {
    for (const f of scan.findings) if (f) push(f.gapId || f.id, f.issue);
  }
  if (Array.isArray(scan.detectedGaps)) {
    for (const g of scan.detectedGaps) if (g) push(g.id, g.issue || g.label);
  }
  if (Array.isArray(scan.checks)) {
    for (const c of scan.checks) if (c && !c.pass) push(c.id, c.label);
  }
  return out;
}

/** The findings a sealed pack may cover: the six file checks only. */
function coveredFindingsFor(scan) {
  return findingsOf(scan).filter((f) => CHECK_BY_ID.has(f.gapId));
}

/**
 * The exact checks a pack built from this scan projects green on the
 * verification re-scan, in canonical order. Pure projection over the
 * measured findings — a check appears only when its gap was measured
 * AND its fix is a delivered file (the FILE_CHECKS map is the whole
 * law here).
 */
function projectedGreenChecksFor(scan) {
  const covered = new Set(coveredFindingsFor(scan).map((f) => f.gapId));
  return FILE_CHECKS.filter((c) => covered.has(c.checkId)).map((c) => c.checkId);
}

/**
 * Build the sealed-pack record for a persisted scan result
 * ({ domain, score?, scannedAt?, findings|detectedGaps|checks }).
 * Pure and deterministic: the fingerprint depends only on the domain
 * and the rendered file set. Returns null — never a partial record —
 * when the domain is unusable, when no measured finding is
 * file-fixable, when the rendered pack exceeds the work bound, or on
 * any generation error (fail-soft by construction).
 */
function buildSealedPack(scan, opts) {
  try {
    const o = opts || {};
    const domain = normalizeDomain(scan && scan.domain);
    if (!domain) return null;
    const covered = coveredFindingsFor(scan);
    if (!covered.length) return null;
    const projected = projectedGreenChecksFor(scan);
    const fixKeys = [];
    for (const c of FILE_CHECKS) {
      if (projected.includes(c.checkId) && !fixKeys.includes(c.fixKey)) fixKeys.push(c.fixKey);
    }
    // Render with the delivery machinery itself: money-services
    // FIX_FILES generators + dfy-automation's extractFileContent and
    // FILE_PATHS — byte-identical to what buildDeployBundle ships.
    const money = require('./money-services');
    const dfy = require('./dfy-automation');
    const files = [];
    let totalBytes = 0;
    for (const entry of money.FIX_FILES) {
      if (!fixKeys.includes(entry.key)) continue;
      const rel = dfy.FILE_PATHS[entry.key];
      if (!rel) continue;
      const content = dfy.extractFileContent(entry.file(domain));
      const bytes = Buffer.byteLength(content, 'utf8');
      totalBytes += bytes;
      files.push({ path: rel, title: entry.title, bytes, sha256: sha256(content) });
    }
    if (!files.length || files.length > MAX_PACK_FILES || totalBytes > MAX_PACK_BYTES) return null;
    files.sort((a, b) => a.path.localeCompare(b.path));
    const fingerprint = sha256(JSON.stringify({
      v: 1, domain, files: files.map((f) => [f.path, f.sha256]),
    }));
    const classes = [];
    for (const c of FILE_CHECKS) {
      if (projected.includes(c.checkId) && !classes.includes(c.cls)) classes.push(c.cls);
    }
    return {
      protocol: PROTOCOL,
      kind: 'sealed_pack',
      domain,
      scanAt: scan.scannedAt ? String(scan.scannedAt) : null,
      scanScore: scan.score != null && Number.isFinite(Number(scan.score)) ? Number(scan.score) : null,
      coveredGapIds: covered.map((f) => f.gapId),
      gapClasses: classes,
      fixKeys,
      files,
      projectedGreenChecks: projected,
      fingerprint,
      fingerprintShort: fingerprint.slice(0, 16),
      unlockServiceId: UNLOCK_SERVICE_ID,
      createdAt: (typeof o.now === 'function' ? o.now() : new Date().toISOString()),
    };
  } catch (_) {
    return null;
  }
}

/**
 * Build + persist the sealed record for a scan. Idempotent per
 * (domain, fingerprint): re-sealing an unchanged scan returns the
 * stored record and appends nothing. Fail-soft: any error -> null,
 * and no partial line is ever appended.
 */
async function sealScan(scan, opts) {
  try {
    const rec = buildSealedPack(scan, opts);
    if (!rec) return null;
    const existing = findSealedForDomain(rec.domain);
    if (existing && existing.fingerprint === rec.fingerprint) return existing;
    const store = _store();
    const file = storeFile();
    await store.appendLineQueued(file, JSON.stringify(rec) + '\n');
    await store.flushAppends(file);
    return rec;
  } catch (_) {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Offer surface                                                       */
/* ------------------------------------------------------------------ */

/** True only for SKUs the FULFIL/1.0 acceptance gate judges. */
function guaranteeFor(serviceId) {
  return GATE_COVERED_SERVICE_IDS.includes(String(serviceId || ''));
}

function _defaultCatalogLookup(id) {
  try {
    const shelf = require('./public-shelf').publicShelf() || [];
    const hit = shelf.find((r) => r && r.id === id);
    if (hit) return hit;
  } catch (_) { /* fall through */ }
  try {
    const catalog = require('./unified-catalog');
    return catalog.byId(id) || null;
  } catch (_) {
    return null;
  }
}

function _priceOf(id, lookup) {
  try {
    const raw = lookup(id);
    if (!raw || raw.buyable === false) return null;
    const n = Number(raw.priceUsd != null ? raw.priceUsd : raw.priceUSD);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch (_) { return null; }
}

function _money(n) { return '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2)); }

/**
 * The client-visible PROOF-FIRST block for a sealed record: the
 * fingerprint, the exact projected checks, the unlock step and —
 * only where the FULFIL gate covers the offered SKU — the
 * fix-or-refund guarantee. Prices resolve live from the catalog;
 * when the Fix Pack price cannot be resolved the unlock line (and
 * with it the block) is withheld rather than priced from memory.
 * opts: { catalogById?, serviceId? } — serviceId defaults to the
 * record's unlock SKU. Returns null when no honest block exists.
 */
function offerBlockFor(record, opts) {
  try {
    if (!record || !record.fingerprint || !record.domain) return null;
    const projected = Array.isArray(record.projectedGreenChecks) ? record.projectedGreenChecks : [];
    if (!projected.length) return null;
    const o = opts || {};
    const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
    const serviceId = String(o.serviceId || record.unlockServiceId || UNLOCK_SERVICE_ID);
    const fixPrice = _priceOf(FIX_PACK_SERVICE_ID, lookup);
    if (fixPrice == null) return null;
    const labels = projected
      .map((id) => (CHECK_BY_ID.get(id) || {}).label)
      .filter(Boolean);
    if (labels.length !== projected.length) return null;
    const fileTitles = (Array.isArray(record.files) ? record.files : []).map((f) => f.title).filter(Boolean);
    const lines = [];
    lines.push(
      'Your fix pack already exists: ZeusAI built it from this scan and sealed it before writing to you — '
      + fileTitles.length + ' file(s)' + (fileTitles.length ? ' (' + fileTitles.join('; ') + ')' : '')
      + ', SHA-256 fingerprint ' + String(record.fingerprintShort || record.fingerprint.slice(0, 16)) + '…. '
      + 'The sealed files are released only on unlock; this proposal shows the fingerprint and the checks below, '
      + 'nothing beyond what your public scan report already shows.',
    );
    lines.push(
      'Install the pack and the verification re-scan turns exactly these checks green: '
      + labels.join('; ') + '. No other check is claimed in advance.',
    );
    lines.push('Unlock the sealed pack with the ' + _money(fixPrice) + ' Fix Pack.');
    const guarantee = guaranteeFor(serviceId);
    if (guarantee) lines.push(GUARANTEE_LINE);
    return {
      lines,
      fingerprint: record.fingerprint,
      fingerprintShort: String(record.fingerprintShort || record.fingerprint.slice(0, 16)),
      projectedGreenChecks: projected.slice(),
      guarantee,
    };
  } catch (_) {
    return null;
  }
}

function _resetForTests() {
  try { _store()._resetForTests(); } catch (_) { /* store unavailable */ }
  try { _store().invalidate(storeFile()); } catch (_) { /* ignore */ }
}

module.exports = {
  PROTOCOL,
  FIX_PACK_SERVICE_ID,
  AUDIT_SERVICE_ID,
  UNLOCK_SERVICE_ID,
  FILE_CHECKS,
  GATE_COVERED_SERVICE_IDS,
  GUARANTEE_LINE,
  MAX_PACK_FILES,
  MAX_PACK_BYTES,
  normalizeDomain,
  findingsOf,
  coveredFindingsFor,
  projectedGreenChecksFor,
  buildSealedPack,
  sealScan,
  findSealedForDomain,
  listSealed,
  guaranteeFor,
  offerBlockFor,
  storeFile,
  _resetForTests,
};
