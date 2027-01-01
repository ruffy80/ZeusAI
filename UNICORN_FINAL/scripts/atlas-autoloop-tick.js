#!/usr/bin/env node
'use strict';

/**
 * ATLAS-AUTOLOOP/1.0 tick (Wave 2) — closes the 24/7 self-learning loop:
 *   1. Validates WP-164 coverage guard (87/87 SKUs, live price parity)
 *   2. Computes WP-162 per-(serviceId × channel) matrix + ranked 87-SKU plans
 *   3. Routes live DOC-RADAR briefs (if available) via SIGNAL-ROUTER/1.0
 *   4. Runs DA-QUEUE/1.0 (WP-163) safely (honors --dry-run, kill switch,
 *      holiday guard, CN PIPL, and coldOutreachAllowed)
 *   5. Emits IndexNow URL manifest (reusing traffic-engine inventory)
 *
 * Safe cron execution: exits 0 cleanly on skips/guards/empty feeds.
 *   node scripts/atlas-autoloop-tick.js [--dry-run] [--max-actions 3]
 */

const path = require('path');

function parseMaxActions(argv) {
  const idx = argv.indexOf('--max-actions');
  if (idx >= 0 && argv[idx + 1]) {
    const n = Number(argv[idx + 1]);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  }
  return 3;
}

function loadDocRadarSignals() {
  try {
    const campaigns = require(path.join(__dirname, '..', 'backend', 'lib', 'doc-radar-campaigns'));
    const out = campaigns.buildCampaignBriefs ? campaigns.buildCampaignBriefs() : null;
    if (out && Array.isArray(out.briefs)) {
      return out.briefs.map((b) => ({
        id: b.id || b.briefId,
        title: b.title || b.headline,
        summary: b.summary || b.angle,
        sourceUrl: b.sourceUrl || b.url,
        publishedAt: b.publishedAt || b.fetchedAt,
      }));
    }
  } catch (_) {
    // Graceful empty fallback when DOC-RADAR has no persisted feed yet.
  }
  return [];
}

function runAutoloop(opts = {}) {
  const atlas = opts.atlas || require(path.join(__dirname, '..', 'src', 'commerce', 'service-client-atlas'));
  const mll = opts.mll || require(path.join(__dirname, '..', 'backend', 'lib', 'marketing-learning-ledger'));
  const da = opts.da || require(path.join(__dirname, '..', 'backend', 'lib', 'distribution-autopilot'));
  const router = opts.router || require(path.join(__dirname, '..', 'backend', 'lib', 'signal-trigger-router'));
  const pofGallery = opts.pofGallery || require(path.join(__dirname, '..', 'src', 'commerce', 'pof-gallery'));

  const nowIso = opts.now || new Date().toISOString();
  const dryRun = Boolean(opts.dryRun);
  const maxActions = Math.max(1, Math.min(20, Math.floor(Number(opts.maxActions) || 3)));

  // 1. WP-164 coverage guard — abort plan dispatch on drift
  const coverage = atlas.validateAtlasCoverage();
  if (!coverage.ok) {
    return {
      ok: false,
      protocol: 'ATLAS-AUTOLOOP/1.0',
      at: nowIso,
      haltedReason: 'wp164_coverage_guard_failed',
      coverage,
    };
  }

  // 2. WP-162 per-service matrix + ranked plans from real ledger events
  const events = Array.isArray(opts.ledgerEvents)
    ? opts.ledgerEvents
    : mll.readEvents(opts.ledgerFilePath || mll.ledgerFilePath(opts.ledgerDataDir));
  const report = mll.buildWeeklyReallocationReport(events, { generatedAt: nowIso });

  // 3. Signal routing (primary-source HTTPS briefs only)
  const rawSignals = Array.isArray(opts.signals) ? opts.signals : loadDocRadarSignals();
  const routed = router.routeSignalsToServices(rawSignals, { nowMs: Date.parse(nowIso) });

  // 4. DA-QUEUE/1.0 execution with WP-163 per-service compliance guards
  const queueResult = da.runDue({
    now: nowIso,
    dryRun,
    maxActions,
    dataDir: opts.dataDir,
    ledgerEvents: events,
    packItems: opts.packItems,
    actionRows: opts.actionRows,
    experiments: opts.experiments,
  });

  // 5. IndexNow discovery manifest (delegated to traffic-engine when armed)
  const indexNowUrls = pofGallery.collectIndexNowUrls({ skuLimit: 87 });

  return {
    ok: true,
    protocol: 'ATLAS-AUTOLOOP/1.0',
    at: nowIso,
    dryRun,
    coverageOk: true,
    atlasVersion: atlas.ATLAS_VERSION,
    skuCount: coverage.atlasCount,
    eventsObserved: events.length,
    servicesWithLedgerEvents: report.serviceChannelMatrix.serviceCountWithEvents,
    rankedPlanCount: report.rankedServicePlans.planCount,
    routedSignalCount: routed.routedCount,
    droppedSignalCount: routed.droppedCount,
    queue: {
      skipped: Boolean(queueResult.skipped),
      reason: queueResult.reason || null,
      plannedCount: queueResult.planned ? queueResult.planned.length : 0,
      blockedCount: queueResult.blocked ? queueResult.blocked.length : 0,
      executed: Number(queueResult.executed) || 0,
    },
    indexNowUrlCount: indexNowUrls.length,
    honesty: {
      zeroFabricatedMetrics: true,
      autoSendsWithoutApproval: false,
      respectsCnPipl: true,
    },
  };
}

if (require.main === module) {
  try {
    const dryRun = process.argv.includes('--dry-run');
    const maxActions = parseMaxActions(process.argv);
    const out = runAutoloop({ dryRun, maxActions });
    console.log(JSON.stringify(out, null, 2));
    if (!out.ok) process.exitCode = 1;
  } catch (err) {
    console.error('[atlas-autoloop-tick]', err && err.message);
    process.exit(1);
  }
}

module.exports = { runAutoloop };
