'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const mll = require('../backend/lib/marketing-learning-ledger');
const aow = require('../backend/lib/adaptive-outreach-weights');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

check('MLL/1.0 records events, validates channels/types, and computes exact zero-honest totals', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mll-test-'));
  assert.throws(() => mll.recordEvent({ channel: 'bogus', type: 'scan' }, { dataDir: dir }), /invalid_channel/);
  assert.throws(() => mll.recordEvent({ channel: 'mcp', type: 'bogus' }, { dataDir: dir }), /invalid_event_type/);

  const r1 = mll.recordEvent({
    channel: 'outreach_email',
    type: 'outreach_send',
    count: 65,
    basis: 'documented_aggregate_wp088',
    sourceRef: 'COMMERCIAL_LESSONS_WP088.md#2026-12-27',
    at: '2026-12-27T10:00:00Z',
    dedupKey: 'wp088:2026-12-27:sends',
  }, { dataDir: dir, deduplicate: true });
  assert.strictEqual(r1.recorded, true);

  const dup = mll.recordEvent({
    channel: 'outreach_email',
    type: 'outreach_send',
    count: 65,
    dedupKey: 'wp088:2026-12-27:sends',
  }, { dataDir: dir, deduplicate: true });
  assert.strictEqual(dup.duplicate, true);
  assert.strictEqual(dup.recorded, false);

  mll.recordEvent({
    channel: 'outreach_email',
    type: 'outreach_bounce',
    count: 2,
    basis: 'observed_event',
    at: '2026-12-30T03:31:00Z',
  }, { dataDir: dir });

  const events = mll.readEvents(mll.ledgerFilePath(dir));
  assert.strictEqual(events.length, 2);

  const summary = mll.buildChannelSummary(events);
  assert.strictEqual(summary.totals.sends, 65);
  assert.strictEqual(summary.totals.bounces, 2);
  assert.strictEqual(summary.totals.replies, 0);
  assert.strictEqual(summary.totals.paidOrders, 0);
  assert.strictEqual(summary.totals.revenueUsd, 0);

  const report = mll.buildWeeklyReallocationReport(events, { generatedAt: '2026-12-30T10:00:00Z' });
  assert.strictEqual(report.honesty.zeroFabricatedMetrics, true);
  assert.strictEqual(report.honesty.autoSends, false);
  const emailRec = report.recommendations.find((r) => r.channel === 'outreach_email');
  assert.strictEqual(emailRec.action, 'reduce_and_retarget');
  const mktRec = report.recommendations.find((r) => r.channel === 'marketplace_fiverr_upwork');
  assert.strictEqual(mktRec.action, 'prioritize_active_demand_test');

  const md = mll.formatReportMarkdown(report);
  assert.ok(md.includes('revenue=`$0.00`'));
  assert.ok(md.includes('reduce_and_retarget'));

  fs.rmSync(dir, { recursive: true, force: true });
});

check('MLL/1.0 flags bounce-heavy cold channel >= 10% as pause_and_clean & scales verified paid winners', () => {
  const events = [
    mll.normalizeEvent({ channel: 'outreach_email', type: 'outreach_send', count: 10 }),
    mll.normalizeEvent({ channel: 'outreach_email', type: 'outreach_bounce', count: 2 }),
    mll.normalizeEvent({ channel: 'mcp', type: 'order_paid', amountUsd: 49 }),
  ];
  const report = mll.buildWeeklyReallocationReport(events);
  assert.strictEqual(report.recommendations.find((r) => r.channel === 'outreach_email').action, 'pause_and_clean');
  const mcpRec = report.recommendations.find((r) => r.channel === 'mcp');
  assert.strictEqual(mcpRec.action, 'scale_verified_winner');
  assert.strictEqual(mcpRec.metrics.revenueUsd, 49);
});

check('MLL/1.0 idempotently ingests WP-099 MCP attribution JSONL events', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mll-ingest-'));
  const srcFile = path.join(dir, 'attribution-events.jsonl');
  const targetFile = path.join(dir, 'events.jsonl');
  const lines = [
    JSON.stringify({ protocol: 'AGENT-ATTRIBUTION/1.0', at: '2026-12-30T08:00:00Z', type: 'initialize', client: { name: 'claude-desktop', version: '1.0' }, attributionBasis: 'initialize' }),
    JSON.stringify({ protocol: 'AGENT-ATTRIBUTION/1.0', at: '2026-12-30T08:01:00Z', type: 'free_scan', tool: 'zeus_live_website_audit', domain: 'example.com', ok: true, client: { name: 'claude-desktop' }, attributionBasis: 'recent_initialize' }),
    '{bad-json',
  ];
  fs.writeFileSync(srcFile, lines.join('\n') + '\n', 'utf8');

  const first = mll.ingestMcpAttributionEvents({ sourcePath: srcFile, filePath: targetFile });
  assert.strictEqual(first.ingested, 2);
  assert.strictEqual(first.malformed, 1);
  assert.strictEqual(first.duplicates, 0);

  const second = mll.ingestMcpAttributionEvents({ sourcePath: srcFile, filePath: targetFile });
  assert.strictEqual(second.ingested, 0);
  assert.strictEqual(second.duplicates, 2);

  const st = mll.getStatus({ filePath: targetFile });
  assert.strictEqual(st.totals.agentEvents, 1);
  assert.strictEqual(st.totals.scans, 1);

  fs.rmSync(dir, { recursive: true, force: true });
});

check('AOW/1.0 enforces permanent exclusions from WP-088 and #1089 (2026-12-30)', () => {
  assert.strictEqual(aow.isPermanentlyExcluded({ domain: 'yoast.com' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ domain: 'sub.kinsta.com' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ email: 'info@bytecore.com.cy' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ email: 'info@noorclinics.nl' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ domain: 'wdseo.co.uk' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ domain: 'shblawyers.com' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ name: 'Pensiunea Warthe Brasov' }).excluded, true);
  assert.strictEqual(aow.isPermanentlyExcluded({ domain: 'fresh-agency.example' }).excluded, false);
});

check('AOW/1.0 scores segments, down-weights 0-reply spray waves, and ranks active-demand first', () => {
  const scores = aow.scoreSegments();
  assert.strictEqual(scores.totals.paidOrders, 0);
  assert.strictEqual(scores.totals.replies, 0);
  assert.ok(scores.vertical.multi_sku_portfolio_spray.weight < 0.65, 'spray wave penalized');
  assert.ok(scores.vertical.agency_followups_phase1.weight < 0.3, '100% bounce wave penalized heavily');

  const ranked = aow.rankTargets([
    { domain: 'yoast.com', vertical: 'seo_hosting_platform', gapType: 'distribution_partnership', channel: 'outreach_email' },
    { domain: 'info@bytecore.com.cy', email: 'info@bytecore.com.cy', vertical: 'agency_followups_phase1', gapType: 'audit', channel: 'outreach_email' },
    { domain: 'cold-spray.example', vertical: 'multi_sku_portfolio_spray', gapType: 'broad_33_of_78_skus', channel: 'outreach_email' },
    { domain: 'fiverr-lead.example', vertical: 'agency_focused', gapType: 'pqc_governance', channel: 'marketplace_fiverr_upwork' },
  ], scores);
  assert.strictEqual(ranked.excluded.length, 2);
  assert.strictEqual(ranked.eligible.length, 2);
  assert.strictEqual(ranked.eligible[0].domain, 'fiverr-lead.example');
  assert.strictEqual(ranked.eligible[0].recommendedOffer, 'instant-security-pqc-governance-bundle');
  assert.strictEqual(aow.recommendCheapestOffer('llms_only'), 'instant-fix-pack');

  const cite = aow.formatSelectionCitation(ranked, scores);
  assert.ok(cite.includes('WP-100'));
  assert.ok(cite.includes('bytecore.com.cy'));
  assert.ok(cite.includes('fiverr-lead.example'));
});

check('AOW/1.0 blocks winter holiday window, weekends, and off-hours dispatch', () => {
  const holiday = aow.checkDispatchWindow({ now: '2026-12-30T10:00:00Z', country: 'RO' });
  assert.strictEqual(holiday.open, false);
  assert.strictEqual(holiday.reason, 'holiday_reopening_guard_dec23_jan03');

  const weekend = aow.checkDispatchWindow({ now: '2027-01-10T10:00:00Z', country: 'RO' });
  assert.strictEqual(weekend.open, false);
  assert.strictEqual(weekend.reason, 'weekend_local_time');

  const night = aow.checkDispatchWindow({ now: '2027-01-12T02:00:00Z', country: 'RO' });
  assert.strictEqual(night.open, false);
  assert.strictEqual(night.reason, 'outside_business_hours_09_17');

  const openRo = aow.checkDispatchWindow({ now: '2027-01-12T09:00:00Z', country: 'RO' });
  assert.strictEqual(openRo.open, true);
  assert.strictEqual(openRo.localHour, 11);
});

check('package.json test:chain includes marketing-learning-ledger-and-outreach-weights.test.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('marketing-learning-ledger-and-outreach-weights.test.js'));
});

console.log(`✅ marketing-learning-ledger-and-outreach-weights: ${passed} tests passed`);
process.exit(0);
