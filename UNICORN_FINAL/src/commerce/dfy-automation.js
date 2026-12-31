'use strict';

/**
 * DFY Automation — DFYWATCH/1.0
 *
 * Removes the last operator steps from the Done-For-You Fix SKUs
 * (instant-dfy-fix-starter / -growth / -scale) and from the $19 AI Fix
 * Pack (unicorn:ai-fix-pack, WP-063 PR A):
 *
 *   1. Deploy bundle: the exact fix files for the gaps measured on the
 *      buyer's domain (same FIX_FILES selection as money-services),
 *      rendered as clean deployable files, plus a one-command deploy
 *      script (deploy.sh) and a sha256 manifest. Deployment itself runs
 *      on the buyer's infrastructure, executed by the buyer/host with
 *      that script — ZeusAI never asks for or uses client credentials.
 *   2. Rescan watcher: enrollments persisted like MONSCHED/1.0. On each
 *      due tick the watcher takes a fresh dated scan; every baseline gap
 *      that flipped FAIL -> PASS gets a signed Proof-of-Fix receipt and
 *      the buyer is emailed automatically. When every baseline gap is
 *      verified closed, the enrollment completes with a final summary.
 *      If the window (45 days) expires with gaps still open, the
 *      enrollment is recorded expired_unverified — never marked fixed.
 *
 * The watcher never invents a scan: a failed scan is recorded with its
 * reason and no receipt or confirmation is issued from it.
 *
 * Fix Pack enrollments start in `awaiting_install` — the honest
 * "customer action required" state: the buyer still has to install the
 * bundle files. The watcher keeps polling on schedule; the enrollment
 * moves to `watching` on the first measured gap flip, and to `verified`
 * only when every baseline gap is verified closed. DFY enrollments
 * start in `watching` exactly as before.
 *
 * Install signal (WP-063 PR B): every enrollment carries an
 * unguessable per-enrollment token (HMAC-derived from a watcher-store
 * secret; only its sha256 is stored on the record). The buyer's
 * deploy.sh sends it after its own live checks pass, and the delivery
 * documents carry it as a "Verify my install" link, both hitting
 * POST/GET https://zeusai.pro/dfy/installed. A valid signal stamps
 * `installSignalledAt` + `installDetected`, moves an `awaiting_install`
 * enrollment to `watching` immediately, and pulls its next re-scan
 * forward to now. The signal never marks anything fixed: receipts
 * still come only from measured flips in runDue(). The scheduled poll
 * remains the fallback for buyers who never signal.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'DFYWATCH/1.0';
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const SIGNAL_PATH = '/dfy/installed';
const DAY_MS = 24 * 3600 * 1000;
const CHECK_EVERY_MS = 3 * DAY_MS;
const WINDOW_MS = 45 * DAY_MS;
const FIX_PACK_SERVICE_ID = 'unicorn:ai-fix-pack';
const SUPPORTED = {
  'instant-dfy-fix-starter': { maxGaps: 5 },
  'instant-dfy-fix-growth': { maxGaps: 12 },
  'instant-dfy-fix-scale': { maxGaps: 20 },
  // WP-063 PR A: the $19 Fix Pack joins the same watcher loop. Its
  // enrollments wait for the customer to install the bundle first.
  [FIX_PACK_SERVICE_ID]: { maxGaps: 5, awaitingInstall: true },
};
const FILE_PATHS = {
  llms: 'llms.txt',
  robots: 'robots.txt',
  jsonld: 'snippets/schema-org-jsonld.html',
  headers: 'config/security-headers.nginx.conf',
  sitemap: 'sitemap.xml',
  ghaction: '.github/workflows/zeus-ai-readiness.yml',
};

/**
 * The Fix Pack's fifth delivered artefact: the GitHub Action CI quality
 * gate (fulfillment-engine Fix Pack doc, item 5). It is part of the
 * product regardless of which gaps a scan measured, so it is not a
 * gap-driven money-services FIX_FILES entry; buildDeployBundle appends
 * it for Fix Pack orders only. DFY bundles are unchanged.
 */
const GH_ACTION_FILE = {
  key: 'ghaction',
  title: 'GitHub Action CI Quality Gate (.github/workflows/zeus-ai-readiness.yml)',
  file: (host) => [
    '```yaml',
    'name: AI-Readiness Gate',
    'on: [pull_request, push]',
    'permissions:',
    '  contents: read',
    '  pull-requests: write',
    'jobs:',
    '  ai-readiness:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: ruffy80/zeusai-audit-action@v1',
    '        with:',
    "          url: 'https://" + host + "'",
    "          min-score: '80'",
    '```',
  ],
};

function storeDir() {
  const dir = process.env.DFY_WATCHER_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'dfy-watcher') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'dfy-watcher') : null)
    || path.join(__dirname, '..', '..', 'data', 'dfy-watcher');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }
function bundlesDir() { return path.join(storeDir(), 'bundles'); }

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function enrollmentId(serviceId, orderId, domain) {
  return 'dfy_' + sha256(String(serviceId) + '|' + String(orderId) + '|' + String(domain)).slice(0, 16);
}

/**
 * Install-signal token machinery (WP-063 PR B). The plaintext token is
 * never stored and never logged: it is derived by HMAC from a
 * watcher-store secret, and only its sha256 lives on the enrollment
 * record. Verification is a pure hash comparison, so the verify path
 * never needs the secret. The token is printed only in the buyer's own
 * delivery artefacts (deploy.sh, DEPLOY.md, the Fix Pack delivery
 * document). Re-issue rotates by bumping signalTokenVersion — tokens
 * derived from older versions stop verifying.
 */
let cachedSignalSecret = null;
function signalSecret() {
  if (cachedSignalSecret) return cachedSignalSecret;
  if (process.env.DFY_SIGNAL_SECRET) {
    cachedSignalSecret = String(process.env.DFY_SIGNAL_SECRET);
    return cachedSignalSecret;
  }
  if (process.env.NODE_ENV === 'test') {
    // Hermetic tests: per-process secret, nothing written to disk.
    cachedSignalSecret = crypto.randomBytes(32).toString('hex');
    return cachedSignalSecret;
  }
  const file = path.join(storeDir(), 'signal-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) { cachedSignalSecret = existing; return cachedSignalSecret; }
  } catch (_) { /* created below */ }
  cachedSignalSecret = crypto.randomBytes(32).toString('hex');
  try { fs.writeFileSync(file, cachedSignalSecret, { encoding: 'utf8', mode: 0o600 }); } catch (_) { /* per-process fallback */ }
  return cachedSignalSecret;
}

function deriveSignalToken(enrollmentIdValue, version) {
  return crypto.createHmac('sha256', signalSecret())
    .update('dfy-install-signal|' + String(enrollmentIdValue) + '|' + String(version || 1), 'utf8')
    .digest('hex');
}

/** Ensure the record carries a current signal-token hash; returns the plaintext token. */
function ensureSignalToken(rec) {
  if (!rec || !rec.enrollmentId) return null;
  if (!Number.isFinite(Number(rec.signalTokenVersion)) || Number(rec.signalTokenVersion) < 1) {
    rec.signalTokenVersion = 1;
  }
  const token = deriveSignalToken(rec.enrollmentId, rec.signalTokenVersion);
  rec.signalTokenHash = sha256(token);
  return token;
}

function buildSignalUrl(id, token) {
  return PUBLIC_ORIGIN + SIGNAL_PATH + '?e=' + encodeURIComponent(String(id)) + '&t=' + String(token);
}

function signalUrlFor(rec) {
  if (!rec || !rec.enrollmentId) return null;
  return buildSignalUrl(rec.enrollmentId, ensureSignalToken(rec));
}

/**
 * The signal URL for an order whose enrollment is created by the
 * fulfillment fan-out moments after the delivery document renders:
 * enrollmentId is a pure function of serviceId|orderId|domain and a
 * fresh enrollment always starts at token version 1, so the derived
 * token matches the hash enroll() stores. (After a rotation the bundle
 * built by enrollFromReceipt is authoritative.) Returns null when the
 * inputs cannot identify an enrollment.
 */
function signalUrlForOrder(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  if (!SUPPORTED[serviceId]) return null;
  const orderId = String(opts.orderId || '');
  const domain = normalizeDomain(opts.domain);
  if (!orderId || !domain) return null;
  const id = enrollmentId(serviceId, orderId, domain);
  return buildSignalUrl(id, deriveSignalToken(id, 1));
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.enrollments)) return parsed;
  } catch (_) { /* missing/corrupt -> empty state, never fabricated */ }
  return { protocol: PROTOCOL, enrollments: [] };
}

function saveState(state) {
  const file = stateFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function appendRun(record) {
  try { fs.appendFileSync(runsFile(), JSON.stringify(record) + '\n', 'utf8'); } catch (_) { /* best effort */ }
}

function gapsOf(audit) {
  if (!audit) return [];
  if (Array.isArray(audit.detectedGaps) && audit.detectedGaps.length) {
    return audit.detectedGaps.map((g) => String((g && g.id) || '')).filter(Boolean);
  }
  if (Array.isArray(audit.checks)) {
    return audit.checks.filter((c) => c && !c.pass).map((c) => String(c.id || '')).filter(Boolean);
  }
  return [];
}

/** Extract the deployable content between the first pair of code fences. */
function extractFileContent(lines) {
  const arr = Array.isArray(lines) ? lines : [];
  const start = arr.findIndex((l) => /^```/.test(String(l)));
  if (start < 0) return arr.join('\n');
  const rest = arr.slice(start + 1);
  const end = rest.findIndex((l) => String(l).trim() === '```');
  return (end < 0 ? rest : rest.slice(0, end)).join('\n') + '\n';
}

function deployScript(domain, fixKeys, signal) {
  const lines = [
    '#!/bin/sh',
    '# ZeusAI DFY one-command deploy — ' + domain,
    '# Usage: sh deploy.sh [WEBROOT]   (default WEBROOT = current directory)',
    '# Copies the web-root files from this bundle, then verifies them live.',
    '# Snippet files (snippets/, config/) are printed with placement notes:',
    '# they go into your template <head> / server config, not the web root.',
    'set -eu',
    'WEBROOT="${1:-.}"',
    'BUNDLE_DIR="$(cd "$(dirname "$0")" && pwd)"',
    'echo "Deploying ZeusAI DFY bundle for ' + domain + ' into $WEBROOT"',
  ];
  for (const key of fixKeys) {
    const p = FILE_PATHS[key];
    if (!p) continue;
    if (p.includes('/')) {
      lines.push('echo "MANUAL PLACEMENT (one paste): ' + p + ' — see DEPLOY.md"');
    } else if (key === 'robots') {
      lines.push(
        'if [ -f "$WEBROOT/robots.txt" ]; then cp "$WEBROOT/robots.txt" "$WEBROOT/robots.txt.bak-zeusai";'
        + ' grep -q "OAI-SearchBot" "$WEBROOT/robots.txt" || cat "$BUNDLE_DIR/robots.txt" >> "$WEBROOT/robots.txt";'
        + ' else cp "$BUNDLE_DIR/robots.txt" "$WEBROOT/robots.txt"; fi',
        'echo "robots.txt: AI crawler allow block present"',
      );
    } else {
      lines.push('cp "$BUNDLE_DIR/' + p + '" "$WEBROOT/' + p + '"');
      lines.push('echo "' + p + ': deployed"');
    }
  }
  lines.push(
    'echo "Verifying live URLs:"',
    'verify_fail=0',
    'for u in "https://' + domain + '/llms.txt" "https://' + domain + '/sitemap.xml" "https://' + domain + '/robots.txt"; do',
    '  code=$(curl -s -o /dev/null -w "%{http_code}" "$u" || echo "000")',
    '  echo "  $u -> HTTP $code"',
    '  if [ "$code" != "200" ]; then verify_fail=1; fi',
    'done',
  );
  if (signal && signal.enrollmentId && signal.token) {
    // WP-063 PR B: after a fully successful local verification, tell
    // ZeusAI the install is in place so the re-scan runs now instead
    // of on schedule. A failed verification sends nothing.
    lines.push(
      'if [ "$verify_fail" = "0" ]; then',
      '  echo "All bundle URLs verified live — signalling ZeusAI to re-scan ' + domain + ' now:"',
      '  curl -s -X POST "' + PUBLIC_ORIGIN + SIGNAL_PATH + '" -H "Content-Type: application/json"'
        + ' -d "{\\"enrollmentId\\":\\"' + signal.enrollmentId + '\\",\\"token\\":\\"' + signal.token + '\\"}"'
        + ' || echo "  (signal could not be sent — the scheduled re-scan still applies)"',
      '  echo ""',
      'else',
      '  echo "Some URLs did not verify above, so the install signal was NOT sent."',
      '  echo "Fix the failing URLs and re-run deploy.sh, or open the Verify link in DEPLOY.md."',
      'fi',
    );
  }
  lines.push(
    'echo "Done. ZeusAI DFYWATCH/1.0 re-scans ' + domain + ' automatically and emails"',
    'echo "your signed Proof-of-Fix receipts as each fix verifies. Live report:"',
    'echo "  https://zeusai.pro/audit/' + domain + '"',
    '',
  );
  return lines.join('\n');
}

/**
 * Build the deploy bundle for a DFY order. `audit` is the measured audit
 * for the domain (or null -> full verify-first pack, same rule as
 * money-services: no gap is claimed without a scan). Files are written
 * under the watcher store's bundles dir and a manifest with sha256
 * hashes is returned.
 */
function buildDeployBundle(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const spec = SUPPORTED[serviceId];
  if (!spec) return null;
  const domain = normalizeDomain(opts.domain);
  if (!domain) return null;
  const money = require('./money-services');
  const audit = opts.audit || null;
  const gaps = gapsOf(audit);
  const gapText = audit && Array.isArray(audit.detectedGaps)
    ? audit.detectedGaps.map((g) => String((g && g.id) || '') + ' ' + String((g && g.issue) || '')).join(' ')
    : gaps.join(' ');
  let selected = audit
    ? money.FIX_FILES.filter((f) => f.gapRe.test(gapText)).slice(0, spec.maxGaps === Infinity ? undefined : spec.maxGaps)
    : money.FIX_FILES.slice();
  if (serviceId === FIX_PACK_SERVICE_ID && !selected.some((f) => f.key === GH_ACTION_FILE.key)) {
    selected = selected.concat(GH_ACTION_FILE);
  }
  const bundleId = 'bundle_' + sha256(serviceId + '|' + String(opts.orderId || '') + '|' + domain).slice(0, 16);
  const files = [];
  for (const f of selected) {
    const rel = FILE_PATHS[f.key];
    if (!rel) continue;
    files.push({ path: rel, title: f.title, content: extractFileContent(f.file(domain)) });
  }
  const fixKeys = selected.map((f) => f.key).filter((k) => FILE_PATHS[k]);
  // WP-063 PR B: when the caller supplies the enrollment's signal
  // token, deploy.sh calls back after a clean local verification and
  // DEPLOY.md carries the same signal as a "Verify my install" link.
  const signal = (opts.enrollmentId && opts.signalToken)
    ? { enrollmentId: String(opts.enrollmentId), token: String(opts.signalToken) } : null;
  const signalUrl = signal ? buildSignalUrl(signal.enrollmentId, signal.token) : null;
  files.push({ path: 'deploy.sh', title: 'One-command deploy script', content: deployScript(domain, fixKeys, signal) });
  const deployDoc = [
    '# DFY deploy bundle — ' + domain,
    '',
    'Order: ' + String(opts.orderId || '') + ' · Service: ' + serviceId + ' · Protocol: ' + PROTOCOL,
    '',
    audit
      ? 'Generated from the recorded audit of ' + domain + ': ' + gaps.length + ' open gap(s). Files cover only the gaps that scan measured.'
      : 'No recorded audit for ' + domain + ' yet: verify-first bundle with the full five-area file set. Apply only the files for checks that fail on your scan — no gap is claimed for your site.',
    '',
    '## One command',
    '',
    '```sh',
    'sh deploy.sh /path/to/webroot',
    '```',
    '',
    'Web-root files (llms.txt, robots.txt, sitemap.xml) are copied by the script.',
    'Snippet/config files need one paste each, where your stack keeps them:',
    '',
    '- snippets/schema-org-jsonld.html → into the `<head>` of your homepage template.',
    '- config/security-headers.nginx.conf → into your nginx server block (Apache/Cloudflare/Vercel equivalents are listed inside the file pack).',
    ...(fixKeys.includes('ghaction')
      ? ['- .github/workflows/zeus-ai-readiness.yml → commit it into your repository; it gates pull requests on the AI-readiness score.']
      : []),
    '',
    '## Automatic verification',
    '',
    'After deployment, DFYWATCH/1.0 re-scans ' + domain + ' on schedule (first check within a day, then every 3 days, up to 45 days).',
    'Every fix that verifies on a dated rescan produces a signed Proof-of-Fix receipt, emailed automatically.',
    ...(signalUrl
      ? ['',
        '## Verify my install (immediate re-scan)',
        '',
        'Installed the files and want verification now instead of waiting for the schedule? Open this private link once:',
        '',
        signalUrl,
        '',
        'It stamps your install as signalled and queues an immediate re-scan of ' + domain + '. deploy.sh sends the same signal automatically when its live checks all pass. Keep the link private — it carries your install token. Receipts are still issued only for fixes the re-scan measures closed; the link never marks anything fixed by itself.']
      : []),
    ...(serviceId === FIX_PACK_SERVICE_ID
      ? ['',
        'Status: awaiting_install — customer action required. Nothing is marked fixed, and no receipt is issued, until the files above are installed and a re-scan measures a gap closed.'
        + (signalUrl
          ? ' Signal the install (Verify link above, or deploy.sh after a clean run) for an immediate re-scan, or wait for the scheduled one.'
          : ' A scheduled re-scan runs either way.')]
      : []),
    'Live report: https://zeusai.pro/audit/' + domain,
    '',
    'No credentials: ZeusAI never asks for passwords, hosting logins or API keys, and this bundle does not access your site.',
    '',
    '## Don\'t use SSH? Pick your platform in 10 seconds',
    '',
    'See `INSTALL_ANY_PLATFORM.md` for ready-to-use zero-password adapters:',
    '- Cloudflare Worker (`adapters/cloudflare-worker.js` — works on any stack behind Cloudflare)',
    '- WordPress plugin (`packages/zeusai-wordpress-plugin/` / `zeusai-ai-readiness`)',
    '- Shopify Liquid snippet (`adapters/shopify-theme-snippet.liquid`)',
    '- GitHub Actions PR-safe installer (`adapters/github-actions-auto-install.yml`)',
    '',
  ].join('\n');
  files.push({ path: 'DEPLOY.md', title: 'Deploy instructions', content: deployDoc });
  try {
    const autoInstall = require('./auto-install-pack');
    const adapters = autoInstall.buildAutoInstallAdapters({ domain, files, signalUrl });
    for (const adapter of adapters) {
      if (!files.some((f) => f.path === adapter.path)) files.push(adapter);
    }
  } catch (_) {
    // Keep core deploy bundle working even if adapter pack fails to load.
  }
  const manifest = {
    protocol: PROTOCOL,
    bundleId,
    serviceId,
    orderId: String(opts.orderId || ''),
    domain,
    generatedAt: new Date().toISOString(),
    baselineGaps: gaps,
    files: files.map((f) => ({ path: f.path, title: f.title, bytes: Buffer.byteLength(f.content, 'utf8'), sha256: sha256(f.content) })),
  };
  files.push({ path: 'manifest.json', title: 'Bundle manifest (sha256)', content: JSON.stringify(manifest, null, 2) + '\n' });
  const dir = path.join(bundlesDir(), bundleId);
  try {
    for (const f of files) {
      const dest = path.join(dir, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content, 'utf8');
      if (f.path === 'deploy.sh') { try { fs.chmodSync(dest, 0o755); } catch (_) { /* fs may not support */ } }
    }
  } catch (err) {
    return { bundleId, domain, serviceId, manifest, written: false, error: String(err && err.message || err).slice(0, 160) };
  }
  return { bundleId, domain, serviceId, manifest, written: true, dir };
}

function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const spec = SUPPORTED[serviceId];
  if (!spec) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const domain = normalizeDomain(opts.domain);
  if (!domain) return null;
  const id = enrollmentId(serviceId, orderId, domain);
  const state = loadState();
  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) {
    let dirty = false;
    if (!existing.signalTokenHash) { ensureSignalToken(existing); dirty = true; }
    if (opts.email && !existing.email) { existing.email = String(opts.email); dirty = true; }
    if (dirty) saveState(state);
    return existing;
  }
  const now = new Date().toISOString();
  const baseline = opts.baselineAudit || null;
  const record = {
    enrollmentId: id,
    serviceId,
    orderId,
    email: opts.email ? String(opts.email) : null,
    domain,
    status: spec.awaitingInstall ? 'awaiting_install' : 'watching',
    baselineGaps: baseline ? gapsOf(baseline) : null, // null = baseline not captured yet
    baselineAudit: baseline || null,
    baselineScore: baseline && Number.isFinite(Number(baseline.score)) ? Number(baseline.score) : null,
    baselineAt: baseline ? (baseline.scannedAt || now) : null,
    verifiedGaps: [],
    receipts: [],
    installDetected: false,
    installSignalledAt: null,
    signalTokenVersion: 1,
    signalTokenHash: null, // set by ensureSignalToken below — hash only, never the token
    enrolledAt: now,
    lastRunAt: null,
    nextRunAt: now,
    expiresAt: new Date(Date.now() + WINDOW_MS).toISOString(),
    runs: 0,
  };
  ensureSignalToken(record);
  state.enrollments.push(record);
  saveState(state);
  return record;
}

function enrollFromReceipt(receipt, serviceId) {
  try {
    if (!receipt || !SUPPORTED[String(serviceId || '')]) return null;
    const bags = [receipt.inputs, receipt.meta && receipt.meta.inputs, receipt.buyer && receipt.buyer.inputs]
      .filter((b) => b && typeof b === 'object');
    const pick = (keys) => {
      for (const bag of bags) for (const k of keys) if (bag[k]) return bag[k];
      return '';
    };
    const enrolled = enroll({
      serviceId,
      orderId: receipt.id || receipt.orderId,
      email: receipt.customerEmail || receipt.email || (receipt.meta && receipt.meta.email) || null,
      domain: pick(['domain', 'url', 'website', 'site']),
    });
    if (enrolled && !enrolled.bundleId) {
      try {
        let baselineAudit = null;
        try {
          baselineAudit = require('../../backend/modules/autonomous-client-magnet').getPersistedAudit(enrolled.domain);
        } catch (_) { /* baseline is then set by the first watcher run */ }
        const bundle = buildDeployBundle({
          serviceId, orderId: enrolled.orderId, domain: enrolled.domain, audit: baselineAudit,
          enrollmentId: enrolled.enrollmentId, signalToken: ensureSignalToken(enrolled),
        });
        if (bundle) {
          const state = loadState();
          const rec = state.enrollments.find((e) => e.enrollmentId === enrolled.enrollmentId);
          if (rec) {
            rec.bundleId = bundle.bundleId;
            rec.bundleManifestSha256 = sha256(JSON.stringify(bundle.manifest));
            rec.bundleWritten = bundle.written === true;
            if (baselineAudit && !Array.isArray(rec.baselineGaps)) {
              rec.baselineGaps = gapsOf(baselineAudit);
              rec.baselineAudit = baselineAudit;
              rec.baselineScore = Number.isFinite(Number(baselineAudit.score)) ? Number(baselineAudit.score) : null;
              rec.baselineAt = baselineAudit.scannedAt || rec.enrolledAt;
            }
            saveState(state);
          }
        }
      } catch (_) { /* bundle is best-effort; the watcher still verifies */ }
    }
    return enrolled;
  } catch (_) { return null; }
}

function cancel(enrollmentIdValue) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === enrollmentIdValue);
  if (!rec) return false;
  rec.status = 'cancelled';
  saveState(state);
  return true;
}

function listEnrollments() { return loadState().enrollments; }

function defaultDeps() {
  const magnet = require('../../backend/modules/autonomous-client-magnet');
  return {
    getAudit: (domain) => magnet.getPersistedAudit(domain),
    scan: async (domain) => magnet.runProofBeforePayTeaser('https://' + domain),
    issueReceipt: (input) => require('./proof-of-fix').issueReceipt(input),
    issueDeltaReceipt: (input) => { try { return require('./proof-of-fix-delta').issueDeltaReceipt(input); } catch (_) { return null; } },
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'dfy_verification', userId: String(to), orderId: 'dfy-watcher' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'dfy_verification', userId: String(to), orderId: 'dfy-watcher' });
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const def = (!d.getAudit || !d.scan || !d.issueReceipt || !d.sendMail) ? defaultDeps() : {};
  for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  return d;
}

/**
 * Run every due DFY enrollment. Deps injectable for tests.
 * A run: fresh scan -> flips vs baseline -> signed receipts -> email.
 * Completion only when every baseline gap verified closed on a dated scan.
 */
async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const results = [];
  for (const rec of state.enrollments) {
    if (rec.status !== 'watching' && rec.status !== 'awaiting_install') continue;
    // WP-063 PR B: a targeted pass (install signal) runs one enrollment only.
    if (opts.enrollmentId && rec.enrollmentId !== String(opts.enrollmentId)) continue;
    const due = opts.force === true || !rec.nextRunAt || Date.parse(rec.nextRunAt) <= nowMs;
    if (!due) continue;
    const run = {
      enrollmentId: rec.enrollmentId, serviceId: rec.serviceId, orderId: rec.orderId,
      domain: rec.domain, ranAt: new Date(nowMs).toISOString(), ok: false,
    };
    try {
      if (nowMs > Date.parse(rec.expiresAt)) {
        rec.status = 'expired_unverified';
        run.ok = true; run.expired = true;
        run.remainingGaps = Array.isArray(rec.baselineGaps)
          ? rec.baselineGaps.filter((g) => !rec.verifiedGaps.includes(g)) : null;
        if (rec.email) {
          const mail = await deps.sendMail({
            to: rec.email,
            subject: 'ZeusAI DFY verification window closed — ' + rec.domain,
            text: 'The 45-day automatic verification window for your Done-For-You Fix order ' + rec.orderId
              + ' has closed. Verified closed: ' + (rec.verifiedGaps.join(', ') || 'none')
              + '. Still open on the last dated scan: ' + ((run.remainingGaps || []).join(', ') || 'not measured')
              + '. Nothing unverified is marked fixed. Live report: https://zeusai.pro/audit/' + rec.domain
              + ' — reply to this email and the fix-or-refund promise applies to the open items.',
          });
          run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        }
        // FULFIL/1.0 (WP-125): the acceptance gate renders the final
        // verdict for the closed window from the last measured audit.
        // A FAIL verdict (nothing claimed measures closed, or nothing
        // was ever measured) goes to the team escalation queue instead
        // of waiting on a founding-assisted review.
        try {
          const lastAudit = typeof deps.getAudit === 'function' ? deps.getAudit(rec.domain) : null;
          const acc = await require('./fulfil-acceptance').recordAcceptance({
            serviceId: rec.serviceId, orderId: rec.orderId, domain: rec.domain,
            enrollmentId: rec.enrollmentId,
            claimedGaps: Array.isArray(rec.baselineGaps) ? rec.baselineGaps : [],
            beforeAudit: rec.baselineAudit || { score: rec.baselineScore, scannedAt: rec.baselineAt },
            afterAudit: lastAudit, scanOk: !!lastAudit,
            scanError: lastAudit ? null : 'no_measured_audit_at_window_close',
            bundleManifestSha256: rec.bundleManifestSha256 || null,
          }, { deps });
          if (acc) {
            rec.acceptanceVerdict = acc.verdict;
            rec.acceptanceId = acc.acceptanceId;
            run.acceptance = acc.verdict;
            if (acc.escalated) run.acceptanceEscalated = true;
          }
        } catch (_) { /* best-effort: the expiry record above stands */ }
        results.push(run); appendRun(run);
        continue;
      }
      const scan = await deps.scan(rec.domain);
      if (!scan || scan.ok !== true) {
        run.error = 'scan_failed:' + ((scan && (scan.error || scan.reason)) || 'unknown');
        results.push(run); appendRun(run);
        continue;
      }
      const current = deps.getAudit(rec.domain) || scan;
      run.score = Number.isFinite(Number(current.score != null ? current.score : current.liveScore))
        ? Number(current.score != null ? current.score : current.liveScore) : null;
      if (!Array.isArray(rec.baselineGaps)) {
        rec.baselineGaps = gapsOf(current);
        rec.baselineAudit = current;
        rec.baselineScore = run.score;
        rec.baselineAt = current.scannedAt || run.ranAt;
        run.baselineSet = true;
        run.ok = true;
        results.push(run); appendRun(run);
      } else {
        const curGaps = gapsOf(current);
        const flips = rec.baselineGaps.filter((g) => !curGaps.includes(g) && !rec.verifiedGaps.includes(g));
        run.flips = flips;
        if (flips.length && rec.status === 'awaiting_install') {
          // First measured flip: the customer installed at least one fix.
          rec.status = 'watching';
          run.installDetected = true;
        }
        run.receipts = [];
        for (const gapId of flips) {
          const issued = deps.issueReceipt({
            domain: rec.domain, gapId,
            before: rec.baselineAudit || { score: rec.baselineScore, scannedAt: rec.baselineAt },
            after: current,
            rescanScore: run.score,
            orderId: rec.orderId, serviceId: rec.serviceId,
          });
          if (issued && issued.payload) {
            run.receipts.push(issued.payload.jti);
            rec.verifiedGaps.push(gapId);
            rec.receipts.push(issued.payload.jti);
          }
        }
        // POF-Δ/1.0: one public delta receipt per run that issued
        // POF/1.0 receipts, binding the baseline scan, the delivered
        // bundle manifest and this re-scan. Best-effort; the delta
        // module refuses anything not measured (including a baseline
        // record without per-check data).
        if (run.receipts.length && rec.bundleManifestSha256 && typeof deps.issueDeltaReceipt === 'function') {
          try {
            const delta = deps.issueDeltaReceipt({
              domain: rec.domain, orderId: rec.orderId, serviceId: rec.serviceId,
              enrollmentId: rec.enrollmentId, source: PROTOCOL,
              beforeAudit: rec.baselineAudit || { score: rec.baselineScore, scannedAt: rec.baselineAt },
              afterAudit: current,
              bundleManifestSha256: rec.bundleManifestSha256,
              gapIds: flips.filter((g) => rec.verifiedGaps.includes(g)),
            });
            if (delta && delta.payload) run.deltaReceipt = delta.payload.receiptId;
          } catch (_) { /* delta issuance is best-effort per run */ }
        }
        const remaining = rec.baselineGaps.filter((g) => !rec.verifiedGaps.includes(g));
        const newlyDiscovered = curGaps.filter((g) => !rec.baselineGaps.includes(g));
        run.remainingGaps = remaining;
        run.newlyDiscoveredGaps = newlyDiscovered;
        const extraKey = newlyDiscovered.slice().sort().join(',');
        let extraAlert = null;
        if (newlyDiscovered.length > 0) {
          try {
            const mon = require('./monitor-scheduler');
            const shelfForQuote = Array.isArray(deps.shelf)
              ? deps.shelf
              : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();
            extraAlert = mon.buildRemediationAlert({
              domain: rec.domain,
              curGaps: newlyDiscovered,
              newGaps: newlyDiscovered,
              shelf: shelfForQuote,
            });
          } catch (_) { extraAlert = null; }
        }
        run.upsellRemediation = extraAlert ? {
          sku: extraAlert.sku,
          tier: extraAlert.tier,
          listPriceUsd: extraAlert.listPriceUsd,
          btcPriceUsd: extraAlert.btcPriceUsd,
          checkoutUrl: extraAlert.checkoutUrl,
          stepCount: extraAlert.stepCount,
        } : null;

        if (flips.length && rec.email) {
          const done = remaining.length === 0;
          let retentionBlock = null;
          if (done && !rec.retentionBlockSentAt) {
            try {
              const rgl = require('./retention-growth-loop');
              const shelfForRgl = Array.isArray(deps.shelf)
                ? deps.shelf
                : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();
              retentionBlock = rgl.buildVerifiedRetentionBlock({
                domain: rec.domain,
                email: rec.email,
                baselineScore: rec.baselineScore,
                rescanScore: run.score,
                verifiedFlips: rec.verifiedGaps,
                receiptIds: run.receipts,
                shelf: shelfForRgl,
                getOrCreateCode: deps.getOrCreateCode,
              });
            } catch (_) { retentionBlock = null; }
          }
          run.retentionLoopAttached = Boolean(retentionBlock);
          const extraSuffix = newlyDiscovered.length > 0
            ? ' + ' + newlyDiscovered.length + ' additional issue(s) found'
            : '';
          const mail = await deps.sendMail({
            to: rec.email,
            subject: done
              ? 'ZeusAI DFY — all fixes verified' + extraSuffix + ' for ' + rec.domain
              : 'ZeusAI DFY — ' + flips.length + ' fix(es) verified' + extraSuffix + ' for ' + rec.domain,
            text: 'Automatic verification by DFYWATCH/1.0 from the dated rescan of ' + rec.domain
              + ' (' + run.ranAt.slice(0, 10) + ', score ' + (run.score == null ? 'not recorded' : run.score + '/100') + ').'
              + '\n\nVerified closed this run: ' + flips.join(', ')
              + '\nSigned Proof-of-Fix receipts: ' + run.receipts.join(', ')
              + '\nVerify any receipt at https://zeusai.pro/witness/proof-of-fix/verify'
              + '\nStill open: ' + (remaining.join(', ') || 'none — every baseline gap is verified closed.')
              + '\nLive report: https://zeusai.pro/audit/' + rec.domain
              + (extraAlert ? '\n' + extraAlert.text : '')
              + (retentionBlock ? '\n' + retentionBlock.text : ''),
          });
          if (extraAlert) rec.notifiedExtraGapsKey = extraKey;
          if (retentionBlock) rec.retentionBlockSentAt = run.ranAt;
          run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        } else if (extraAlert && rec.email && rec.notifiedExtraGapsKey !== extraKey) {
          const mail = await deps.sendMail({
            to: rec.email,
            subject: 'ZeusAI alert: ' + newlyDiscovered.length + ' additional issue(s) found — ' + rec.domain,
            text: 'During the scheduled DFYWATCH/1.0 re-scan of ' + rec.domain
              + ' (' + run.ranAt.slice(0, 10) + ', score ' + (run.score == null ? 'not recorded' : run.score + '/100') + '),'
              + ' we detected additional issue(s) outside your original order.'
              + '\nOriginal order gaps still open: ' + (remaining.join(', ') || 'none.')
              + '\n' + extraAlert.text,
          });
          rec.notifiedExtraGapsKey = extraKey;
          run.email = mail && mail.ok ? 'sent_extra_alert' : (mail && mail.queued ? 'queued_extra_alert' : 'attempted_extra_alert');
        } else {
          run.email = rec.email ? 'no_flips' : 'skipped_no_email';
        }
        if (remaining.length === 0 && rec.baselineGaps.length > 0) rec.status = 'verified';
        // FULFIL/1.0 (WP-125): on the verified transition the
        // acceptance gate re-derives the delivery verdict from the
        // baseline and this run's fresh scan and records it — the
        // founding-assisted review is replaced by the measured
        // verdict; a defensive FAIL escalates to the team queue.
        if (rec.status === 'verified' && !rec.acceptanceVerdict) {
          try {
            const acc = await require('./fulfil-acceptance').recordAcceptance({
              serviceId: rec.serviceId, orderId: rec.orderId, domain: rec.domain,
              enrollmentId: rec.enrollmentId,
              claimedGaps: rec.baselineGaps,
              beforeAudit: rec.baselineAudit || { score: rec.baselineScore, scannedAt: rec.baselineAt },
              afterAudit: current, scanOk: true,
              bundleManifestSha256: rec.bundleManifestSha256 || null,
              deltaReceiptId: run.deltaReceipt || null,
            }, { deps });
            if (acc) {
              rec.acceptanceVerdict = acc.verdict;
              rec.acceptanceId = acc.acceptanceId;
              run.acceptance = acc.verdict;
              if (acc.escalated) run.acceptanceEscalated = true;
            }
          } catch (_) { /* best-effort: receipts already issued above */ }
        }
        run.ok = true;
        results.push(run); appendRun(run);
      }
    } catch (err) {
      run.error = String(err && err.message || err).slice(0, 200);
      results.push(run); appendRun(run);
    }
    rec.lastRunAt = new Date(nowMs).toISOString();
    rec.nextRunAt = new Date(nowMs + CHECK_EVERY_MS).toISOString();
    rec.runs = (rec.runs || 0) + 1;
  }
  saveState(state);
  return results;
}

function hashEqual(aHex, bHex) {
  const a = Buffer.from(String(aHex || ''), 'utf8');
  const b = Buffer.from(String(bHex || ''), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Record a customer's install signal (WP-063 PR B). Bearer-token
 * authenticated (the token from the buyer's own bundle/documents),
 * idempotent, and honest: it never marks anything fixed — it stamps
 * the signal, moves an `awaiting_install` enrollment to `watching`,
 * and pulls its next re-scan forward to now. Receipts still come only
 * from measured flips in runDue(). Neither the token nor its hash is
 * ever returned or written to the run log.
 */
function signalInstall(enrollmentIdValue, token, options) {
  const opts = options || {};
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === String(enrollmentIdValue || ''));
  if (!rec) return { ok: false, status: 404, error: 'enrollment_not_found' };
  if (!rec.signalTokenHash) { ensureSignalToken(rec); saveState(state); }
  const presented = String(token || '');
  if (!presented || !hashEqual(sha256(presented), rec.signalTokenHash)) {
    return { ok: false, status: 401, error: 'invalid_signal_token' };
  }
  if (rec.status === 'cancelled' || rec.status === 'verified' || rec.status === 'expired_unverified') {
    return { ok: false, status: 409, error: 'enrollment_closed', enrollmentStatus: rec.status, domain: rec.domain };
  }
  if (rec.installSignalledAt) {
    return {
      ok: true, status: 200, alreadySignalled: true, enrollmentId: rec.enrollmentId,
      enrollmentStatus: rec.status, domain: rec.domain, installSignalledAt: rec.installSignalledAt,
    };
  }
  const at = new Date(nowMs).toISOString();
  rec.installSignalledAt = at;
  rec.installDetected = true;
  if (rec.status === 'awaiting_install') rec.status = 'watching';
  rec.nextRunAt = at; // prioritised: due at the very next watcher pass
  saveState(state);
  appendRun({
    type: 'install_signal', enrollmentId: rec.enrollmentId, serviceId: rec.serviceId,
    orderId: rec.orderId, domain: rec.domain, at,
  });
  return {
    ok: true, status: 200, alreadySignalled: false, enrollmentId: rec.enrollmentId,
    enrollmentStatus: rec.status, domain: rec.domain, installSignalledAt: at, nextRunAt: rec.nextRunAt,
  };
}

/** Re-issue an enrollment's install signal: rotates the token; the old one stops verifying. */
function rotateSignalToken(enrollmentIdValue) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === String(enrollmentIdValue || ''));
  if (!rec) return null;
  rec.signalTokenVersion = (Number(rec.signalTokenVersion) || 1) + 1;
  ensureSignalToken(rec);
  saveState(state);
  return { enrollmentId: rec.enrollmentId, signalUrl: signalUrlFor(rec) };
}

/**
 * Fixed-window attempt brake for the signal route (process-local, so
 * under cluster mode it is per-worker — a brake, not a proof). Every
 * attempt counts, valid or not, so token guessing is bounded per
 * enrollment and per client IP.
 */
const SIGNAL_RATE_WINDOW_MS = 10 * 60 * 1000;
const SIGNAL_RATE_MAX_PER_ENROLLMENT = 10;
const SIGNAL_RATE_MAX_PER_IP = 30;
const signalAttempts = new Map();
function signalAttemptAllowed(key, max, nowMs) {
  const cutoff = nowMs - SIGNAL_RATE_WINDOW_MS;
  const hits = (signalAttempts.get(key) || []).filter((t) => t > cutoff);
  hits.push(nowMs);
  signalAttempts.set(key, hits);
  return hits.length <= max;
}

function sendSignalJson(res, status, body) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(status);
    if (typeof res.set === 'function') res.set('Cache-Control', 'no-store');
    return res.json(body);
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
  return true;
}

function signalHtml(result) {
  const esc = (s) => String(s || '').replace(/[<>&"]/g, '');
  let title = 'Install signal';
  let body = 'Nothing was recorded.';
  if (result.ok && !result.alreadySignalled) {
    title = 'Install signal received';
    body = 'ZeusAI recorded the install signal for ' + esc(result.domain)
      + ' and queued an immediate verification re-scan. Signed Proof-of-Fix receipts are issued only for fixes the re-scan measures closed — they arrive by email.';
  } else if (result.ok && result.alreadySignalled) {
    title = 'Install already signalled';
    body = 'The install for ' + esc(result.domain) + ' was already signalled at ' + esc(result.installSignalledAt)
      + '. Verification continues — receipts are issued only for fixes a dated re-scan measures closed.';
  } else if (result.status === 401) {
    title = 'Invalid install link';
    body = 'This install link is not valid. Use the exact link from your delivery bundle (DEPLOY.md) or your delivery document, or reply to your delivery email.';
  } else if (result.status === 404) {
    title = 'Enrollment not found';
    body = 'No DFYWATCH enrollment matches this link. Use the exact link from your delivery bundle (DEPLOY.md), or reply to your delivery email.';
  } else if (result.status === 409) {
    title = 'Enrollment already closed';
    body = 'This verification enrollment is already closed (' + esc(result.enrollmentStatus) + '), so no signal was recorded.';
  } else if (result.status === 429) {
    title = 'Too many attempts';
    body = 'Too many install-signal attempts — wait a few minutes and use the exact link from your delivery bundle (DEPLOY.md).';
  }
  const report = result.domain
    ? '<p>Live report: <a href="https://zeusai.pro/audit/' + esc(result.domain) + '">https://zeusai.pro/audit/' + esc(result.domain) + '</a></p>'
    : '';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(title)
    + ' — ZeusAI</title></head><body><h1>' + esc(title) + '</h1><p>' + body + '</p>' + report + '</body></html>';
}

/**
 * HTTP surface for the install signal, mounted by the site server at
 * SIGNAL_PATH (raw node req/res, same style as the witness routes).
 *   POST /dfy/installed  { enrollmentId, token }  -> JSON (deploy.sh)
 *   GET  /dfy/installed?e=<id>&t=<token>          -> small HTML page
 * On a first accepted signal it also kicks off a targeted runDue for
 * that enrollment in the background (options.triggerRescan === false
 * suppresses the kick, e.g. in tests; options.deps is forwarded).
 * Resolves true once the response is written.
 */
function handleInstallSignalHttp(req, res, url, options) {
  const opts = options || {};
  const nowMs = Number(opts.nowMs || Date.now());
  const method = String((req && req.method) || 'GET').toUpperCase();
  const headers = (req && req.headers) || {};
  const ip = String(headers['x-forwarded-for'] || '').split(',')[0].trim()
    || (req && req.socket && req.socket.remoteAddress) || 'unknown';
  const attempt = (enrollmentId) => {
    if (!signalAttemptAllowed('ip:' + ip, SIGNAL_RATE_MAX_PER_IP, nowMs)) return false;
    if (enrollmentId && !signalAttemptAllowed('enr:' + String(enrollmentId), SIGNAL_RATE_MAX_PER_ENROLLMENT, nowMs)) return false;
    return true;
  };
  const finish = (result, asHtml) => {
    if (result.ok && !result.alreadySignalled && opts.triggerRescan !== false) {
      Promise.resolve()
        .then(() => runDue({ enrollmentId: result.enrollmentId, deps: opts.deps }))
        .catch(() => { /* the scheduled watcher remains the fallback */ });
    }
    if (asHtml) {
      res.writeHead(result.status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(signalHtml(result));
    } else {
      sendSignalJson(res, result.status, result.ok
        ? {
          ok: true, protocol: PROTOCOL, enrollmentId: result.enrollmentId, domain: result.domain,
          enrollmentStatus: result.enrollmentStatus, installSignalledAt: result.installSignalledAt,
          alreadySignalled: result.alreadySignalled === true,
          note: 'Signal recorded. Verification is by measured re-scan only; receipts follow measured fixes.',
        }
        : { ok: false, protocol: PROTOCOL, error: result.error || 'signal_failed' });
    }
    return true;
  };
  if (method === 'GET') {
    const enrollmentId = url && url.searchParams ? String(url.searchParams.get('e') || '') : '';
    const token = url && url.searchParams ? String(url.searchParams.get('t') || '') : '';
    if (!attempt(enrollmentId)) return Promise.resolve(finish({ ok: false, status: 429, error: 'rate_limited' }, true));
    return Promise.resolve(finish(signalInstall(enrollmentId, token, { nowMs }), true));
  }
  if (method === 'POST') {
    return new Promise((resolve) => {
      let raw = '';
      let tooBig = false;
      req.on('data', (chunk) => {
        if (tooBig) return;
        raw += chunk;
        if (raw.length > 4096) {
          tooBig = true;
          resolve(finish({ ok: false, status: 413, error: 'body_too_large' }, false));
          try { req.destroy(); } catch (_) { /* noop */ }
        }
      });
      req.on('end', () => {
        if (tooBig) return;
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch (_) {
          resolve(finish({ ok: false, status: 400, error: 'bad_json' }, false));
          return;
        }
        const enrollmentId = String((body && (body.enrollmentId || body.e)) || '');
        const token = String((body && (body.token || body.t)) || '');
        if (!attempt(enrollmentId)) {
          resolve(finish({ ok: false, status: 429, error: 'rate_limited' }, false));
          return;
        }
        resolve(finish(signalInstall(enrollmentId, token, { nowMs }), false));
      });
      req.on('error', () => resolve(true));
    });
  }
  sendSignalJson(res, 405, { ok: false, protocol: PROTOCOL, error: 'method_not_allowed' });
  return Promise.resolve(true);
}

let timer = null;
function start(intervalMs) {
  if (timer) return timer;
  const tick = () => { runDue({}).catch((e) => console.warn('[dfy-watcher]', e && e.message)); };
  timer = setInterval(tick, Number(intervalMs || 6 * 3600 * 1000));
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = {
  PROTOCOL, SUPPORTED, FIX_PACK_SERVICE_ID, WINDOW_MS, CHECK_EVERY_MS, FILE_PATHS,
  PUBLIC_ORIGIN, SIGNAL_PATH,
  buildDeployBundle, enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  signalInstall, rotateSignalToken, signalUrlFor, signalUrlForOrder, handleInstallSignalHttp,
  normalizeDomain, extractFileContent, _loadState: loadState,
};
