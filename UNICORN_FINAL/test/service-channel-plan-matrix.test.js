'use strict';

/**
 * service-channel-plan-matrix.test.js — WP-162 (Atlas F-2).
 *
 * Proves the WP-098 weekly report's FULL service x channel plan
 * matrix:
 *   1. one plan cell per (service x planned channel) from the
 *      SERVICE-CLIENT ATLAS, for all 87 services;
 *   2. the Beach-Boho-shaped WP-161 outcome folds land in the
 *      marketplace cells of BOTH matched services with correct
 *      attempts / views / replies / hires and rates;
 *   3. a service with no store rows renders no-data cells (null
 *      metrics, never measured-looking zeros) and no ranking claims;
 *   4. the council kill thresholds flag cells per service: 20
 *      marketplace proposals with 0 responses (E1), 50 cold emails
 *      with 0 replies (E2), and a replied cell is never flagged;
 *   5. ranking follows measured conversion evidence and a killed
 *      channel is demoted inside its own service only;
 *   6. CLIENT-SIGNAL offers land on the lifecycle cell and
 *      PLATFORM-INTAKE settlements stay their own observed cells;
 *   7. the machine-readable ranked-plan JSON artifact and the human
 *      markdown agree cell-for-cell, and both artifacts are written
 *      side by side at the MLL data dir.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mll = require('../backend/lib/marketing-learning-ledger');
const hunter = require('../src/commerce/upwork-hunter');
const atlas = require('../src/commerce/service-client-atlas');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓', name);
  } catch (e) {
    console.error('  ✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

const AT = '2027-01-02T10:00:00.000Z';
const ev = (over) => Object.assign({ at: AT, count: 1 }, over);

/* Beach Boho decision views (WP-161 fixture): one submitted job
 * matched to Fix Pack + Audit; viewed, replied, hired folded. */
const beachBohoRecords = [{
  jobId: '~022138847250612877246',
  state: 'submitted',
  channel: 'upwork',
  matchedSkus: ['instant-ai-fix-pack', 'instant-website-audit'],
  outcomes: [
    { outcome: 'viewed', at: '2027-01-02T09:00:00.000Z', channel: 'upwork' },
    { outcome: 'replied', at: '2027-01-03T09:00:00.000Z', channel: 'upwork' },
    { outcome: 'hired', at: '2027-01-04T09:00:00.000Z', channel: 'upwork' },
  ],
}];
const outcomeSummary = hunter.buildOutcomeSummary(beachBohoRecords);

const clientSignals = [{
  kind: 'signal', state: 'sent', domain: 'beachboho.com.au', at: AT,
  offers: [{ serviceId: 'instant-website-audit-monitor', priceUSD: 49 }],
}, {
  kind: 'signal', state: 'team_queue', domain: 'unknown.example', at: AT,
  offers: [{ serviceId: 'instant-website-audit-monitor', priceUSD: 49 }],
}];

const settlements = [
  { platform: 'gumroad', sku: 'instant-ai-fix-pack', state: 'settled', amount: 19 },
  { platform: 'gumroad', sku: 'instant-ai-fix-pack', state: 'delivered', amount: 19 },
  { platform: 'whop', sku: 'instant-ai-fix-pack', state: 'revoked', amount: 19 },
];

const baseEvents = [
  ev({ channel: 'marketplace_fiverr_upwork', type: 'order_paid', serviceId: 'instant-ai-fix-pack', amountUsd: 19 }),
];

const report = mll.buildWeeklyReallocationReport(baseEvents, {
  generatedAt: '2027-01-02T12:00:00.000Z',
  outcomeSummary,
  clientSignals,
  settlements,
});
const matrix = report.serviceChannelPlanMatrix;
const cellFor = (serviceId, channel) =>
  matrix.cells.find((c) => c.serviceId === serviceId && c.channel === channel);

check('plan matrix covers every atlas service x its planned channels (87 services)', () => {
  assert.strictEqual(matrix.atlasVersion, atlas.ATLAS_VERSION);
  const expected = atlas.ATLAS_ROWS.reduce((n, r) => {
    const chans = new Set(r.channels.map((c) => atlas.CHANNEL_CODES[c].mllChannel));
    return n + chans.size;
  }, 0);
  assert.strictEqual(matrix.cells.length, expected);
  assert.strictEqual(new Set(matrix.cells.map((c) => c.serviceId)).size, 87);
  assert.ok(matrix.cells.every((c) => c.planCell === true));
});

check('Beach Boho folds land in the marketplace cells of BOTH matched services', () => {
  for (const serviceId of ['instant-ai-fix-pack', 'instant-website-audit']) {
    const cell = cellFor(serviceId, 'marketplace_fiverr_upwork');
    assert.ok(cell, `${serviceId} marketplace cell exists`);
    assert.strictEqual(cell.hasData, true);
    assert.strictEqual(cell.attempts, 1);
    assert.strictEqual(cell.views, 1);
    assert.strictEqual(cell.replies, 1);
    assert.strictEqual(cell.interviews, 0);
    assert.strictEqual(cell.hires, 1);
    assert.strictEqual(cell.viewRate, 1);
    assert.strictEqual(cell.replyRate, 1);
    assert.strictEqual(cell.hireRate, 1);
    assert.strictEqual(cell.killThresholdCrossed, false);
    assert.ok(cell.sources.includes('upwork_hunter'));
  }
  const fixPack = cellFor('instant-ai-fix-pack', 'marketplace_fiverr_upwork');
  assert.strictEqual(fixPack.paidOrders, 1);
  assert.strictEqual(fixPack.revenueUsd, 19);
});

check('a service with no store rows renders no-data cells and no ranking claims', () => {
  const cell = cellFor('instant-logo-kit', 'marketplace_fiverr_upwork');
  assert.ok(cell, 'logo kit marketplace cell exists (FV is in its atlas plan)');
  assert.deepEqual(cell.atlasChannels, ['FV']);
  assert.strictEqual(cell.hasData, false);
  assert.strictEqual(cell.attempts, null);
  assert.strictEqual(cell.views, null);
  assert.strictEqual(cell.replies, null);
  assert.strictEqual(cell.paidOrders, null);
  assert.strictEqual(cell.revenueUsd, null);
  assert.strictEqual(cell.responseRate, null);
  assert.strictEqual(cell.killThresholdCrossed, false);

  const plan = report.rankedServicePlans.plans.find((p) => p.serviceId === 'instant-logo-kit');
  assert.ok(plan.rankedChannels.every((c) => c.evidenceTier === 0));
  assert.ok(plan.rankedChannels.every((c) => c.hasData === false));
  assert.ok(plan.rankedChannels.every((c) => c.killThresholdCrossed === false));
  // no-data channels keep the atlas default order
  const atlasRow = atlas.ATLAS_ROWS.find((r) => r.serviceId === 'instant-logo-kit');
  assert.deepEqual(plan.rankedChannels.map((c) => c.atlasChannel), [...atlasRow.channels]);
});

check('kill thresholds flag per service at the council numbers (E1 = 20 proposals, E2 = n=50 email)', () => {
  // 20 submitted marketplace proposals for llms-express, zero outcomes
  const killRecords = [];
  for (let i = 0; i < 20; i += 1) {
    killRecords.push({
      jobId: `kill-${i}`, state: 'submitted', channel: 'upwork',
      matchedSkus: ['instant-llms-express'], outcomes: [],
    });
  }
  // 19 proposals for the audit — below the E1 threshold
  const underRecords = [];
  for (let i = 0; i < 19; i += 1) {
    underRecords.push({
      jobId: `under-${i}`, state: 'submitted', channel: 'upwork',
      matchedSkus: ['instant-website-audit'], outcomes: [],
    });
  }
  const killSummary = hunter.buildOutcomeSummary([...killRecords, ...underRecords]);
  const killReport = mll.buildWeeklyReallocationReport([], {
    generatedAt: '2027-01-02T12:00:00.000Z', outcomeSummary: killSummary,
  });
  const killed = killReport.serviceChannelPlanMatrix.cells.find(
    (c) => c.serviceId === 'instant-llms-express' && c.channel === 'marketplace_fiverr_upwork'
  );
  assert.strictEqual(killed.attempts, 20);
  assert.strictEqual(killed.killThreshold.attempts, 20);
  assert.strictEqual(killed.killThresholdCrossed, true);
  const under = killReport.serviceChannelPlanMatrix.cells.find(
    (c) => c.serviceId === 'instant-website-audit' && c.channel === 'marketplace_fiverr_upwork'
  );
  assert.strictEqual(under.attempts, 19);
  assert.strictEqual(under.killThresholdCrossed, false);

  // E2: 50 cold sends, 0 replies -> crossed; the same volume WITH a
  // reply is never flagged; 49 sends stay below the frozen sample.
  const emailEvents = [];
  for (let i = 0; i < 50; i += 1) emailEvents.push(ev({ channel: 'outreach_email', type: 'outreach_send', serviceId: 'instant-seo-content-pack' }));
  for (let i = 0; i < 50; i += 1) emailEvents.push(ev({ channel: 'outreach_email', type: 'outreach_send', serviceId: 'instant-ai-fix-pack' }));
  emailEvents.push(ev({ channel: 'outreach_email', type: 'outreach_reply', serviceId: 'instant-ai-fix-pack' }));
  for (let i = 0; i < 49; i += 1) emailEvents.push(ev({ channel: 'outreach_email', type: 'outreach_send', serviceId: 'instant-llms-express' }));
  const emailReport = mll.buildWeeklyReallocationReport(emailEvents, { generatedAt: '2027-01-02T12:00:00.000Z' });
  const cellOf = (sid) => emailReport.serviceChannelPlanMatrix.cells.find(
    (c) => c.serviceId === sid && c.channel === 'outreach_email'
  );
  assert.strictEqual(cellOf('instant-seo-content-pack').killThreshold.attempts, 50);
  assert.strictEqual(cellOf('instant-seo-content-pack').killThresholdCrossed, true);
  assert.strictEqual(cellOf('instant-ai-fix-pack').killThresholdCrossed, false);
  assert.strictEqual(cellOf('instant-llms-express').killThresholdCrossed, false);

  // the main report's replied/hired Beach Boho cell is never flagged
  assert.strictEqual(cellFor('instant-ai-fix-pack', 'marketplace_fiverr_upwork').killThresholdCrossed, false);
});

check('ranking follows measured evidence and demotes a killed channel inside its own service only', () => {
  // EAA kit: paid order on outreach (SO) outranks its other channels
  const eaaEvents = [ev({ channel: 'outreach_email', type: 'order_paid', serviceId: 'instant-eaa-wcag-fix-kit', amountUsd: 79 })];
  const eaaReport = mll.buildWeeklyReallocationReport(eaaEvents, { generatedAt: '2027-01-02T12:00:00.000Z' });
  const eaaPlan = eaaReport.rankedServicePlans.plans.find((p) => p.serviceId === 'instant-eaa-wcag-fix-kit');
  assert.strictEqual(eaaPlan.topChannel, 'SO');
  assert.strictEqual(eaaPlan.rankedChannels[0].evidenceTier, 3);
  assert.strictEqual(eaaPlan.rankedChannels[0].paidOrders, 1);

  // llms-express: marketplace killed (20 proposals, 0 responses) ->
  // demoted below its non-killed channels; other services unaffected
  const killRecords = [];
  for (let i = 0; i < 20; i += 1) {
    killRecords.push({
      jobId: `demote-${i}`, state: 'submitted', channel: 'upwork',
      matchedSkus: ['instant-llms-express'], outcomes: [],
    });
  }
  const demoteReport = mll.buildWeeklyReallocationReport([], {
    generatedAt: '2027-01-02T12:00:00.000Z',
    outcomeSummary: hunter.buildOutcomeSummary(killRecords),
  });
  const llmsPlan = demoteReport.rankedServicePlans.plans.find((p) => p.serviceId === 'instant-llms-express');
  const last = llmsPlan.rankedChannels[llmsPlan.rankedChannels.length - 1];
  assert.strictEqual(last.mllChannel, 'marketplace_fiverr_upwork');
  assert.strictEqual(last.killThresholdCrossed, true);
  const auditPlan = demoteReport.rankedServicePlans.plans.find((p) => p.serviceId === 'instant-website-audit');
  assert.ok(auditPlan.rankedChannels.every((c) => c.killThresholdCrossed === false));
});

check('CLIENT-SIGNAL offers land on the lifecycle cell; settlements stay observed platform cells', () => {
  const monitor = cellFor('instant-website-audit-monitor', 'direct');
  assert.ok(monitor, 'monitor lifecycle cell exists');
  assert.strictEqual(monitor.offersSent, 1, 'only the sent signal counts, not the team_queue one');
  assert.strictEqual(monitor.attempts, 1);
  assert.ok(monitor.sources.includes('client_signal'));

  assert.strictEqual(matrix.settlementCells.length, 2);
  const gumroad = matrix.settlementCells.find((s) => s.channel === 'gumroad');
  assert.strictEqual(gumroad.serviceId, 'instant-ai-fix-pack');
  assert.strictEqual(gumroad.planCell, false);
  assert.strictEqual(gumroad.orders, 2);
  assert.strictEqual(gumroad.settled, 1);
  assert.strictEqual(gumroad.delivered, 1);
  assert.strictEqual(gumroad.amountUsd, 38);
  const whop = matrix.settlementCells.find((s) => s.channel === 'whop');
  assert.strictEqual(whop.revoked, 1);
  assert.strictEqual(whop.amountUsd, 0);
  // settlements are never forced into a plan cell
  assert.ok(!matrix.cells.some((c) => c.channel === 'gumroad' || c.channel === 'whop'));
});

check('ranked-plan JSON artifact and human markdown agree cell-for-cell; artifacts written side by side', () => {
  const artifact = mll.buildRankedPlanArtifact(report);
  assert.strictEqual(artifact.artifact, 'WP-162-RANKED-PLAN/1.0');
  assert.strictEqual(artifact.matrix.cells.length, matrix.cells.length);
  assert.deepEqual(artifact.plans, report.rankedServicePlans);

  const md = mll.formatReportMarkdown(report);
  const sectionStart = md.indexOf('### Atlas plan matrix');
  assert.ok(sectionStart > 0, 'markdown carries the plan matrix section');
  const section = md.slice(sectionStart, md.indexOf('### Platform settlements', sectionStart));
  const rows = section.split('\n').filter((l) => l.startsWith('| `'));
  assert.strictEqual(rows.length, matrix.cells.length, 'one markdown row per JSON cell');
  const fmtNum = (v) => (v == null ? 'no data' : String(v));
  const fmtMoney = (v) => (v == null ? 'no data' : `$${Number(v).toFixed(2)}`);
  const fmtRate = (v) => (v == null ? 'no data' : Number(v).toFixed(4));
  for (const row of rows) {
    const parts = row.split('|').map((s) => s.trim());
    // parts: ['', `service`, `channel`, attempts, views, replies, interviews, hires, orders, paid, revenue, rate, kill, '']
    const serviceId = parts[1].replace(/`/g, '');
    const channel = parts[2].replace(/`/g, '');
    const cell = artifact.matrix.cells.find((c) => c.serviceId === serviceId && c.channel === channel);
    assert.ok(cell, `JSON cell exists for ${serviceId} x ${channel}`);
    assert.strictEqual(parts[3], fmtNum(cell.attempts), `${serviceId} attempts agree`);
    assert.strictEqual(parts[4], fmtNum(cell.views), `${serviceId} views agree`);
    assert.strictEqual(parts[5], fmtNum(cell.replies), `${serviceId} replies agree`);
    assert.strictEqual(parts[6], fmtNum(cell.interviews), `${serviceId} interviews agree`);
    assert.strictEqual(parts[7], fmtNum(cell.hires), `${serviceId} hires agree`);
    assert.strictEqual(parts[8], fmtNum(cell.orders), `${serviceId} orders agree`);
    assert.strictEqual(parts[9], fmtNum(cell.paidOrders), `${serviceId} paidOrders agree`);
    assert.strictEqual(parts[10], fmtMoney(cell.revenueUsd), `${serviceId} revenue agrees`);
    assert.strictEqual(parts[11], fmtRate(cell.responseRate), `${serviceId} responseRate agrees`);
    assert.strictEqual(parts[12], cell.killThresholdCrossed ? 'CROSSED' : (cell.killThreshold ? `≥${cell.killThreshold.attempts}` : '—'), `${serviceId} kill agrees`);
  }
  // no-data renders as the literal words, never as 0
  const logoRow = rows.find((r) => r.includes('instant-logo-kit') && r.includes('marketplace_fiverr_upwork'));
  assert.ok(logoRow.includes('no data'));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp162-artifacts-'));
  const written = mll.writeWeeklyReportArtifacts(report, { dataDir: dir });
  assert.ok(fs.existsSync(written.markdownPath));
  assert.ok(fs.existsSync(written.jsonPath));
  const parsed = JSON.parse(fs.readFileSync(written.jsonPath, 'utf8'));
  assert.deepEqual(parsed.matrix.cells, artifact.matrix.cells);
  assert.strictEqual(fs.readFileSync(written.markdownPath, 'utf8'), md);
  fs.rmSync(dir, { recursive: true, force: true });
});

console.log(`\nservice-channel-plan-matrix: ${passed} checks passed`);
process.exit(0);
