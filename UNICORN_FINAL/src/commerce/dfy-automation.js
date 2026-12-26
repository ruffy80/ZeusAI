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
 * moves to `watching` on the first measured gap flip (a later pass adds
 * an explicit install signal), and to `verified` only when every
 * baseline gap is verified closed. DFY enrollments start in `watching`
 * exactly as before.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'DFYWATCH/1.0';
const DAY_MS = 24 * 3600 * 1000;
const CHECK_EVERY_MS = 3 * DAY_MS;
const WINDOW_MS = 45 * DAY_MS;
const FIX_PACK_SERVICE_ID = 'unicorn:ai-fix-pack';
const SUPPORTED = {
  'instant-dfy-fix-starter': { maxGaps: 5 },
  'instant-dfy-fix-growth': { maxGaps: 12 },
  'instant-dfy-fix-scale': { maxGaps: Infinity },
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

function deployScript(domain, fixKeys) {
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
    'for u in "https://' + domain + '/llms.txt" "https://' + domain + '/sitemap.xml" "https://' + domain + '/robots.txt"; do',
    '  code=$(curl -s -o /dev/null -w "%{http_code}" "$u" || echo "000")',
    '  echo "  $u -> HTTP $code"',
    'done',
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
  files.push({ path: 'deploy.sh', title: 'One-command deploy script', content: deployScript(domain, fixKeys) });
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
    ...(serviceId === FIX_PACK_SERVICE_ID
      ? ['',
        'Status: awaiting_install — customer action required. Nothing is marked fixed, and no receipt is issued, until the files above are installed and a scheduled re-scan measures a gap closed.']
      : []),
    'Live report: https://zeusai.pro/audit/' + domain,
    '',
    'No credentials: ZeusAI never asks for passwords, hosting logins or API keys, and this bundle does not access your site.',
    '',
  ].join('\n');
  files.push({ path: 'DEPLOY.md', title: 'Deploy instructions', content: deployDoc });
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
    if (opts.email && !existing.email) { existing.email = String(opts.email); saveState(state); }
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
    enrolledAt: now,
    lastRunAt: null,
    nextRunAt: now,
    expiresAt: new Date(Date.now() + WINDOW_MS).toISOString(),
    runs: 0,
  };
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
        });
        if (bundle) {
          const state = loadState();
          const rec = state.enrollments.find((e) => e.enrollmentId === enrolled.enrollmentId);
          if (rec) {
            rec.bundleId = bundle.bundleId;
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
        const remaining = rec.baselineGaps.filter((g) => !rec.verifiedGaps.includes(g));
        run.remainingGaps = remaining;
        if (flips.length && rec.email) {
          const done = remaining.length === 0;
          const mail = await deps.sendMail({
            to: rec.email,
            subject: done
              ? 'ZeusAI DFY — all fixes verified for ' + rec.domain
              : 'ZeusAI DFY — ' + flips.length + ' fix(es) verified for ' + rec.domain,
            text: 'Automatic verification by DFYWATCH/1.0 from the dated rescan of ' + rec.domain
              + ' (' + run.ranAt.slice(0, 10) + ', score ' + (run.score == null ? 'not recorded' : run.score + '/100') + ').'
              + '\n\nVerified closed this run: ' + flips.join(', ')
              + '\nSigned Proof-of-Fix receipts: ' + run.receipts.join(', ')
              + '\nVerify any receipt at https://zeusai.pro/witness/proof-of-fix/verify'
              + '\nStill open: ' + (remaining.join(', ') || 'none — every baseline gap is verified closed.')
              + '\nLive report: https://zeusai.pro/audit/' + rec.domain,
          });
          run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        } else {
          run.email = rec.email ? 'no_flips' : 'skipped_no_email';
        }
        if (remaining.length === 0 && rec.baselineGaps.length > 0) rec.status = 'verified';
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
  buildDeployBundle, enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  normalizeDomain, extractFileContent, _loadState: loadState,
};
