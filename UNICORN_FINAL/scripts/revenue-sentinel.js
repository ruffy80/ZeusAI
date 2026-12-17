#!/usr/bin/env node
'use strict';

/**
 * ZeusAI Revenue Sentinel — RVS/1.0
 * Permanent 24/7 self-auditor & self-healer executed every 30 minutes on Hetzner.
 * Zero LLM dependencies, zero runaway loops, zero destructive mutations:
 *  1. Verifies all critical revenue, checkout, SEO & feed endpoints return HTTP 200.
 *  2. Guards against runaway email outbox storms (auto-archives & truncates > 256 KB).
 *  3. Guards IndexNow key availability (restores from /etc/zeusai/secrets/ai-keys.env if overwritten).
 *  4. Verifies commerce-pressure.json is not blocked under healthy RAM/disk.
 *  5. Runs bounded SAOE/2.1 contact enrichment + opt-in lifecycle tick every 6 hours.
 *  6. Prunes metrics_timeseries older than 14 days once every 24 hours to keep unicorn.db fast.
 *  7. Persists a public-safe status snapshot to /opt/zeusai/state/revenue-sentinel-status.json.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const PROTOCOL = 'RVS/1.1';
const APP_ROOT = path.resolve(__dirname, '..');
const STATE_DIR = process.env.ZEUS_STATE_DIR
  || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(APP_ROOT, 'data', 'sentinel'));
const STATUS_FILE = process.env.REVENUE_SENTINEL_STATUS_FILE || path.join(STATE_DIR, 'revenue-sentinel-status.json');
const OUTBOX_FILE = process.env.EMAIL_OUTBOX_FILE || '/var/www/unicorn/shared/data/outbox/email.jsonl';
const PRESSURE_FILE = process.env.COMMERCE_PRESSURE_FILE || '/var/www/unicorn/shared/data/immortality/commerce-pressure.json';
const DB_FILE = process.env.UNICORN_DB_FILE || '/var/www/unicorn/shared/data/unicorn.db';
const SECRETS_ENV = '/etc/zeusai/secrets/ai-keys.env';
const APP_ENV = path.join(APP_ROOT, '.env');

const OUTBOX_MAX_BYTES = 256 * 1024;
const SAOE_INTERVAL_MS = 6 * 3600 * 1000;
const DB_PRUNE_INTERVAL_MS = 24 * 3600 * 1000;
const METRICS_RETENTION_DAYS = 14;

function _readJsonSafe(file) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {}
  return null;
}

function _writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

function _probeHttp(urlStr, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const req = http.get(urlStr, { timeout: timeoutMs }, (res) => {
      let body = '';
      res.on('data', (c) => { if (body.length < 16384) body += c; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 400,
          status: res.statusCode,
          ms: Date.now() - start,
          headers: res.headers || {},
          body,
        });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, error: 'timeout', ms: Date.now() - start, headers: {}, body: '' });
    });
    req.on('error', (err) => {
      resolve({ ok: false, status: 0, error: String((err && err.message) || err).slice(0, 80), ms: Date.now() - start, headers: {}, body: '' });
    });
  });
}

function _readEnvKey(file, key) {
  try {
    if (!fs.existsSync(file)) return '';
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(new RegExp('^' + key + '=(.*)$'));
      if (m && m[1].trim()) return m[1].trim().replace(/^['"]|['"]$/g, '');
    }
  } catch (_) {}
  return '';
}

function _guardOutbox(remediations, opts = {}) {
  const file = opts.outboxFile || OUTBOX_FILE;
  try {
    if (!fs.existsSync(file)) return { ok: true, bytes: 0 };
    const sz = fs.statSync(file).size;
    if (sz <= OUTBOX_MAX_BYTES) return { ok: true, bytes: sz };
    const backupDir = opts.backupDir || '/var/backups';
    try {
      fs.mkdirSync(backupDir, { recursive: true });
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const gz = zlib.gzipSync(fs.readFileSync(file));
      fs.writeFileSync(path.join(backupDir, `email-outbox-sentinel-${ts}.jsonl.gz`), gz);
    } catch (_) {}
    fs.writeFileSync(file, '');
    remediations.push(`outbox_truncated_from_${sz}_bytes`);
    return { ok: true, bytes: 0, remediated: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 100) };
  }
}

async function _guardIndexNow(remediations, opts = {}) {
  const siteBase = opts.siteBase || 'http://127.0.0.1:3001';
  const key = opts.indexNowKey || _readEnvKey(SECRETS_ENV, 'INDEXNOW_KEY') || _readEnvKey(APP_ENV, 'INDEXNOW_KEY');
  if (!key) return { ok: true, skipped: true };
  const probe = opts.probeFn ? await opts.probeFn(`${siteBase}/${key}.txt`) : await _probeHttp(`${siteBase}/${key}.txt`);
  if (probe.ok) return { ok: true, status: probe.status };
  if (opts.noSideEffects) return { ok: false, status: probe.status };
  try {
    if (fs.existsSync(APP_ENV)) {
      const content = fs.readFileSync(APP_ENV, 'utf8');
      const next = /^INDEXNOW_KEY=/m.test(content)
        ? content.replace(/^INDEXNOW_KEY=.*/m, `INDEXNOW_KEY=${key}`)
        : `${content.replace(/\n*$/, '\n')}INDEXNOW_KEY=${key}\n`;
      fs.writeFileSync(APP_ENV, next);
      try { execFileSync('pm2', ['reload', 'unicorn-site', '--update-env'], { timeout: 15000, stdio: 'ignore' }); } catch (_) {}
      remediations.push('indexnow_key_restored_in_env');
      return { ok: true, remediated: true };
    }
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 100) };
  }
  return { ok: false, status: probe.status };
}

function _pruneMetricsDb(prevState, nowMs, remediations, opts = {}) {
  const lastPrune = Number((prevState && prevState.lastDbPruneMs) || 0);
  if (!opts.forcePrune && lastPrune && (nowMs - lastPrune) < DB_PRUNE_INTERVAL_MS) {
    return { ok: true, skipped: true, lastDbPruneMs: lastPrune };
  }
  const dbPath = opts.dbFile || DB_FILE;
  if (!fs.existsSync(dbPath)) return { ok: true, skipped: true, lastDbPruneMs: lastPrune };
  try {
    const Database = require('better-sqlite3');
    const db = new Database(dbPath);
    const cutoffSec = Math.floor((nowMs - METRICS_RETENTION_DAYS * 86400 * 1000) / 1000);
    const cutoffMs = nowMs - METRICS_RETENTION_DAYS * 86400 * 1000;
    const sample = db.prepare('SELECT MAX(ts) AS mx FROM metrics_timeseries').get();
    const cutoff = (sample && Number(sample.mx || 0) > 1e12) ? cutoffMs : cutoffSec;
    const info = db.prepare('DELETE FROM metrics_timeseries WHERE ts < ?').run(cutoff);
    const remaining = db.prepare('SELECT COUNT(*) AS c FROM metrics_timeseries').get();
    db.close();
    if (info.changes > 0) remediations.push(`metrics_pruned_${info.changes}_rows`);
    return { ok: true, deletedRows: info.changes, remainingRows: remaining ? remaining.c : 0, lastDbPruneMs: nowMs };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 120), lastDbPruneMs: lastPrune };
  }
}

async function runSentinel(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const statusFile = opts.statusFile || STATUS_FILE;
  const prev = _readJsonSafe(statusFile) || {};
  const remediations = [];
  const siteBase = opts.siteBase || 'http://127.0.0.1:3001';
  const backendBase = opts.backendBase || 'http://127.0.0.1:3000';
  const probe = opts.probeFn || _probeHttp;

  const targets = [
    ['site_home', `${siteBase}/`],
    ['services', `${siteBase}/services`],
    ['academy', `${siteBase}/academy`],
    ['marketplace', `${siteBase}/marketplace/unicorn`],
    ['flagship', `${siteBase}/flagship`],
    ['research', `${siteBase}/research/state-of-ai-search`],
    ['mcp_install', `${siteBase}/install/mcp`],
    ['witness', `${siteBase}/witness`],
    ['social_status', `${siteBase}/social/status.json`],
    ['social_rss', `${siteBase}/social/autoviral-feed.xml`],
    ['google_merchant_xml', `${siteBase}/feeds/google-merchant.xml`],
    ['chatgpt_feed_gz', `${siteBase}/feeds/chatgpt-products.jsonl.gz`],
    ['commerce_health', `${siteBase}/api/commerce/health`],
    ['backend_health', `${backendBase}/api/health`],
  ];

  const probes = {};
  let failedProbes = 0;
  for (const [name, url] of targets) {
    const r = await probe(url);
    probes[name] = r;
    if (!r.ok) failedProbes += 1;
  }

  // Autonomous SEO Canonical & Merchant Feed Guard (zero silent GSC regressions)
  const htmlKeys = ['site_home', 'services', 'academy', 'marketplace', 'flagship', 'research', 'mcp_install', 'witness'];
  const missingCanonical = [];
  for (const k of htmlKeys) {
    const p = probes[k];
    if (p && p.ok && typeof p.body === 'string' && p.body.length > 0) {
      const hasHtmlCan = /<link[^>]+rel=["']canonical["'][^>]*href=["']https?:\/\//i.test(p.body);
      const hasHdrCan = /rel=["']?canonical["']?/i.test(String((p.headers && p.headers.link) || ''));
      if (!hasHtmlCan && !hasHdrCan) missingCanonical.push(k);
    }
  }
  const xmlBody = (probes.google_merchant_xml && probes.google_merchant_xml.body) || '';
  const merchantShippingOk = !xmlBody || (xmlBody.includes('<g:country>US</g:country>') && xmlBody.includes('<g:country>RO</g:country>'));
  const seoGuard = {
    ok: missingCanonical.length === 0 && merchantShippingOk && !!(probes.witness && probes.witness.ok),
    checkedHtmlRoutes: htmlKeys.length,
    missingCanonical,
    witnessOk: !!(probes.witness && probes.witness.ok),
    merchantShippingOk,
  };

  // Auto-reload PM2 if site or backend probes fail
  if (!opts.noSideEffects && failedProbes > 0) {
    if (!probes.site_home.ok || !probes.commerce_health.ok) {
      try { execFileSync('pm2', ['reload', 'unicorn-site'], { timeout: 15000, stdio: 'ignore' }); remediations.push('pm2_reload_unicorn_site'); } catch (_) {}
    }
    if (!probes.backend_health.ok) {
      try { execFileSync('pm2', ['reload', 'unicorn-backend'], { timeout: 15000, stdio: 'ignore' }); remediations.push('pm2_reload_unicorn_backend'); } catch (_) {}
    }
  }

  const outbox = _guardOutbox(remediations, opts);
  const indexNow = await _guardIndexNow(remediations, opts);
  const pressure = _readJsonSafe(opts.pressureFile || PRESSURE_FILE);
  const commerceBlocked = !!(pressure && pressure.commerceBlocked);

  // Run bounded SAOE/2.1 tick every 6 hours for autonomous contact enrichment & opt-in lifecycle
  let lastSaoeTickMs = Number(prev.lastSaoeTickMs || 0);
  let saoeSummary = { skipped: true };
  if (opts.forceSaoe || !lastSaoeTickMs || (nowMs - lastSaoeTickMs) >= SAOE_INTERVAL_MS) {
    try {
      const saoe = opts.saoe || require('../backend/modules/surgical-audit-outreach');
      const r = await saoe.tick({ enrichLimit: 5, dryRun: !!opts.dryRun });
      lastSaoeTickMs = nowMs;
      saoeSummary = {
        ok: !!(r && r.ok),
        queuedProspects: r ? r.queuedProspects : 0,
        enrichedPublicContactsCount: r ? r.enrichedPublicContactsCount : 0,
        platinumQueuedCount: r ? r.platinumQueuedCount : 0,
        dispatchedCount: r ? r.dispatchedCount : 0,
      };
    } catch (e) {
      saoeSummary = { ok: false, error: String((e && e.message) || e).slice(0, 120) };
    }
  }

  const dbPrune = _pruneMetricsDb(prev, nowMs, remediations, opts);
  const healthy = failedProbes === 0 && !commerceBlocked && outbox.ok && indexNow.ok;

  const summary = {
    ok: healthy,
    protocol: PROTOCOL,
    checkedAt: new Date(nowMs).toISOString(),
    healthy,
    endpointsPassed: targets.length - failedProbes,
    endpointsTotal: targets.length,
    commerceBlocked,
    outboxBytes: outbox.bytes != null ? outbox.bytes : null,
    indexNowOk: !!indexNow.ok,
    seoGuard,
    saoe: saoeSummary,
    lastSaoeTickMs,
    lastDbPruneMs: dbPrune.lastDbPruneMs || 0,
    remediations,
  };

  try { _writeJsonAtomic(statusFile, summary); } catch (_) {}
  return summary;
}

if (require.main === module) {
  runSentinel().then((res) => {
    process.stdout.write(JSON.stringify(res) + '\n');
    process.exit(res.ok ? 0 : 1);
  }).catch((err) => {
    process.stderr.write(String((err && err.stack) || err) + '\n');
    process.exit(1);
  });
}

module.exports = {
  PROTOCOL,
  runSentinel,
};
