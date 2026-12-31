'use strict';

/**
 * COMPANION MEMORY — COMPANION-MEMORY/1.0 (WP-139) — hermetic test.
 *
 * Verifies the client memory graph: the per-domain timeline derived
 * ONLY from the existing stores (ACME audits.jsonl history, DFYWATCH
 * enrollments, FULFIL acceptance verdicts, MONSCHED enrollments).
 * Covered: timeline correctness across three dated scans, score
 * delta computation (since first / since previous), gap appeared /
 * resolved / reappeared / persistent classification between the last
 * two scans, dedup of re-persisted scans, verdict + enrollment
 * events on the merged timeline, empty history for unknown domains
 * (nothing invented), the real audits.jsonl read path, and the
 * COMPANION/1.0 integration — buildContext carries the memory
 * section, next actions and offers cite recorded history.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const memory = require('../src/commerce/companion-memory');
const companion = require('../src/commerce/client-companion');

function gap(id) { return { id, issue: id, remediation: 'fix ' + id }; }
function check(id, pass) { return { id, label: id, pass, fix: 'fix ' + id }; }
function audit(at, score, gapIds) {
  return {
    host: 'example.com', score, passedCount: 12 - gapIds.length, checksTotal: 12,
    scannedAt: at, stale: false,
    checks: gapIds.map((id) => check(id, false)),
    detectedGaps: gapIds.map(gap),
  };
}

// Three dated scans: llms + canonical close, then llms REAPPEARS.
const S1 = '2026-12-20T10:00:00.000Z';
const S2 = '2026-12-27T10:00:00.000Z';
const S3 = '2027-01-03T10:00:00.000Z';
const scan1 = audit(S1, 40, ['llms_txt_present', 'security_hsts', 'canonical_present']);
const scan2 = audit(S2, 72, ['security_hsts']);
const scan3 = audit(S3, 64, ['security_hsts', 'llms_txt_present']);

const dfyEnrollment = {
  enrollmentId: 'enr_mem', serviceId: 'unicorn:ai-fix-pack', orderId: 'ORD-2001',
  email: 'buyer@example.com', domain: 'example.com', status: 'verified',
  baselineGaps: ['llms_txt_present', 'security_hsts', 'canonical_present'], baselineScore: 40,
  baselineAt: S1, verifiedGaps: ['llms_txt_present', 'canonical_present'],
  enrolledAt: '2026-12-21T09:00:00.000Z', expiresAt: '2027-02-04T09:00:00.000Z',
};

const acceptanceRec = {
  protocol: 'FULFIL/1.0', acceptanceId: 'acc_mem', serviceId: 'unicorn:ai-fix-pack',
  orderId: 'ORD-2001', domain: 'example.com', verdict: 'PASS', reason: 'all_claimed_closed',
  claimedGaps: ['llms_txt_present', 'canonical_present'], closedGaps: ['llms_txt_present', 'canonical_present'],
  residualGaps: [], beforeScore: 40, afterScore: 72,
  deltaReceiptId: 'pofd_mem_1', evaluatedAt: '2026-12-28T09:00:00.000Z',
};

const monitorEnrollment = {
  enrollmentId: 'mon_mem', serviceId: 'instant-website-audit-monitor', orderId: 'ORD-2002',
  email: 'buyer@example.com', domains: ['example.com'], status: 'enrolled',
  enrolledAt: '2026-12-29T09:00:00.000Z', lastRunAt: '2027-01-02T09:00:00.000Z',
  nextRunAt: '2027-01-09T09:00:00.000Z', runs: 2,
};

function stores(overrides) {
  return Object.assign({
    audits: [scan1, scan2, scan3],
    dfyEnrollments: [dfyEnrollment],
    acceptance: [acceptanceRec],
    monitorEnrollments: [monitorEnrollment],
  }, overrides || {});
}

(() => {
  // --- Timeline correctness across three scans ---
  let mem = memory.deriveMemory('example.com', stores());
  assert.strictEqual(mem.protocol, 'COMPANION-MEMORY/1.0');
  assert.strictEqual(mem.hasHistory, true);
  assert.strictEqual(mem.scanCount, 3);
  assert.deepStrictEqual(mem.scans.map((s) => s.score), [40, 72, 64], 'scans are chronological with their scores');
  assert.deepStrictEqual(mem.scans[0].gapIds, ['canonical_present', 'llms_txt_present', 'security_hsts']);
  assert.strictEqual(mem.firstSeenAt, S1, 'first seen is the earliest recorded event');
  assert.strictEqual(mem.lastActivityAt, S3, 'last activity is the latest recorded event');
  assert.deepStrictEqual(mem.timeline.map((e) => e.kind),
    ['scan', 'enrollment', 'scan', 'verdict', 'monitor_enrollment', 'scan'],
    'merged timeline interleaves scans, enrollment, verdict and monitor by date');

  // --- Delta computation ---
  assert.strictEqual(mem.score.first, 40);
  assert.strictEqual(mem.score.previous, 72);
  assert.strictEqual(mem.score.latest, 64);
  assert.strictEqual(mem.score.deltaSinceFirst, 24, 'latest - first = 64 - 40');
  assert.strictEqual(mem.score.deltaSincePrevious, -8, 'latest - previous = 64 - 72');

  // --- Gap classification between the last two scans ---
  assert.deepStrictEqual(mem.gapChanges.reappeared, ['llms_txt_present'],
    'llms measured closed on scan 2 and is open again on scan 3: reappeared');
  assert.deepStrictEqual(mem.gapChanges.appeared, [], 'a reappeared gap is not double-counted as new');
  assert.deepStrictEqual(mem.gapChanges.resolved, []);
  assert.deepStrictEqual(mem.gapChanges.persistent, ['security_hsts']);

  // Two-scan history: the pair delta and the resolved set.
  mem = memory.deriveMemory('example.com', stores({ audits: [scan1, scan2] }));
  assert.strictEqual(mem.scanCount, 2);
  assert.strictEqual(mem.score.deltaSinceFirst, 32);
  assert.strictEqual(mem.score.deltaSincePrevious, 32);
  assert.deepStrictEqual(mem.gapChanges.resolved, ['canonical_present', 'llms_txt_present']);
  assert.deepStrictEqual(mem.gapChanges.reappeared, []);
  assert.deepStrictEqual(mem.gapChanges.persistent, ['security_hsts']);

  // One scan: history exists, but no delta and no gap changes are claimed.
  mem = memory.deriveMemory('example.com', stores({ audits: [scan1], dfyEnrollments: [], acceptance: [], monitorEnrollments: [] }));
  assert.strictEqual(mem.hasHistory, true);
  assert.strictEqual(mem.scanCount, 1);
  assert.strictEqual(mem.score.deltaSinceFirst, null);
  assert.strictEqual(mem.gapChanges, null);

  // --- Fixes and enrollments are carried with their recorded data ---
  mem = memory.deriveMemory('example.com', stores());
  assert.strictEqual(mem.fixes.length, 1);
  assert.strictEqual(mem.fixes[0].verdict, 'PASS');
  assert.strictEqual(mem.fixes[0].scoreDelta, 32, 'verdict delta = afterScore - beforeScore');
  assert.deepStrictEqual(mem.fixes[0].closedGaps, ['llms_txt_present', 'canonical_present']);
  assert.strictEqual(mem.fixes[0].deltaReceiptId, 'pofd_mem_1');
  assert.ok(!('orderId' in mem.fixes[0]), 'memory keeps the public trust level: no order id');
  assert.strictEqual(mem.enrollments.length, 2);
  assert.strictEqual(mem.enrollments.find((e) => e.kind === 'monitor').runs, 2);

  // --- Dedup: a re-persisted scan (same host + scannedAt) counts once ---
  mem = memory.deriveMemory('example.com', stores({ audits: [scan1, scan2, scan2, scan3] }));
  assert.strictEqual(mem.scanCount, 3, 'duplicate rows for one scan are deduped by scannedAt');

  // --- Rows for other hosts never leak into a domain's memory ---
  const other = audit(S2, 10, ['sitemap_present']);
  other.host = 'other-site.com';
  mem = memory.deriveMemory('example.com', stores({ audits: [scan1, other, scan2, scan3] }));
  assert.strictEqual(mem.scanCount, 3);
  assert.strictEqual(mem.score.latest, 64);

  // --- Empty history for unknown domains: stated, never invented ---
  mem = memory.deriveMemory('unknown-domain.com', stores());
  assert.strictEqual(mem.hasHistory, false);
  assert.strictEqual(mem.scanCount, 0);
  assert.strictEqual(mem.firstSeenAt, null);
  assert.strictEqual(mem.gapChanges, null);
  assert.deepStrictEqual(mem.timeline, []);
  mem = memory.buildMemory('unknown-domain.com', {
    getAuditHistory: () => [], listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [], listAcceptance: () => [],
  });
  assert.strictEqual(mem.hasHistory, false, 'buildMemory agrees: no rows -> no history');

  // --- The real audits.jsonl read path (ACME_DATA_DIR) ---
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companion-memory-'));
  const rows = [
    Object.assign({}, scan1, { host: 'file-host.com' }),
    Object.assign({}, scan2, { host: 'file-host.com' }),
    Object.assign({}, scan3, { host: 'someone-else.com' }),
  ];
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'audits.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const prevEnv = process.env.ACME_DATA_DIR;
  process.env.ACME_DATA_DIR = tmp;
  try {
    const hist = memory.readAuditHistory('file-host.com');
    assert.strictEqual(hist.length, 2, 'history read returns only the requested host');
    const fm = memory.buildMemory('file-host.com', {
      listDfyEnrollments: () => [], listMonitorEnrollments: () => [], listAcceptance: () => [],
    });
    assert.strictEqual(fm.scanCount, 2);
    assert.strictEqual(fm.score.deltaSinceFirst, 32);
  } finally {
    if (prevEnv == null) delete process.env.ACME_DATA_DIR; else process.env.ACME_DATA_DIR = prevEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // --- COMPANION/1.0 integration: context carries and cites memory ---
  const CATALOG = {
    'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19, billing: null, checkoutPlan: 'unicorn:ai-fix-pack' },
    'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'Done-For-You Fix — Starter', priceUSD: 299, billing: null },
    'instant-website-audit-monitor': { id: 'instant-website-audit-monitor', title: 'Website Audit Monthly Monitor', priceUSD: 49, billing: 'monthly' },
  };
  const ctx = companion.buildContext({ domain: 'example.com' }, {
    getAudit: () => scan3,
    getAuditHistory: () => [scan1, scan2, scan3],
    listDfyEnrollments: () => [dfyEnrollment],
    listMonitorEnrollments: () => [monitorEnrollment],
    listAcceptance: () => [acceptanceRec],
    catalogById: (id) => CATALOG[id] || null,
    signalUrlFor: () => null,
  });
  assert.ok(ctx, 'context builds');
  assert.strictEqual(ctx.memory.scanCount, 3, 'context carries the memory section');
  assert.strictEqual(ctx.memory.score.deltaSinceFirst, 24);
  assert.deepStrictEqual(ctx.memory.gapChanges.reappeared, ['llms_txt_present']);
  assert.strictEqual(ctx.card.memory.scanCount, 3, 'card summary carries the memory digest');
  assert.deepStrictEqual(ctx.card.memory.reappearedGapIds, ['llms_txt_present']);

  const reappearedAction = ctx.nextActions.find((a) => a.kind === 'history' && a.gapId === 'llms_txt_present');
  assert.ok(reappearedAction, 'a next action names the reappeared gap');
  assert.ok(reappearedAction.title.includes('reappeared'));
  assert.ok(reappearedAction.detail.includes('2026-12-27') && reappearedAction.detail.includes('2027-01-03'),
    'the reappeared action cites the two recorded scan dates');
  const progressAction = ctx.nextActions.find((a) => a.kind === 'history' && !a.gapId);
  assert.ok(progressAction, 'a next action summarises measured movement');
  assert.ok(progressAction.title.includes('+24'), 'movement cites the recorded delta');
  assert.ok(progressAction.detail.includes('AI-Readiness Drop-In Fix Pack'),
    'movement names the purchased service behind the latest verified fix');

  const fixPackOffer = ctx.offers.find((o) => o.serviceId === 'instant-ai-fix-pack');
  assert.ok(fixPackOffer, 'fix pack is offered against the current measured gaps');
  assert.ok(fixPackOffer.historyNote && fixPackOffer.historyNote.includes('llms_txt_present'),
    'the offer history note names the reappeared gap');
  assert.ok(fixPackOffer.historyNote.includes('2026-12-27') && fixPackOffer.historyNote.includes('2027-01-03'),
    'the offer history note carries the recorded dates');

  const reply = companion.renderReply(ctx, 'en');
  assert.ok(reply.includes('Measured history: score 40 -> 64 (+24'), 'chat reply opens with the recorded delta');
  assert.ok(reply.includes('reappeared: llms_txt_present'), 'chat reply names the reappeared gap');

  // Unknown domain through the full context: no history is invented.
  const emptyCtx = companion.buildContext({ domain: 'unknown-domain.com' }, {
    getAudit: () => null,
    getAuditHistory: () => [],
    listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [],
    listAcceptance: () => [],
    catalogById: (id) => CATALOG[id] || null,
    signalUrlFor: () => null,
  });
  assert.strictEqual(emptyCtx.memory.hasHistory, false);
  assert.deepStrictEqual(emptyCtx.offers, [], 'evidence rule intact: no history and no audit -> no offers');

  console.log('companion-memory.test.js: all assertions passed');
})();
