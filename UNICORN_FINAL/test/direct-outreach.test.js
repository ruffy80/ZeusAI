'use strict';

/**
 * direct-outreach.test.js — DIRECT-OUTREACH/1.0 (WP-174).
 *
 * Pins the lane's contract:
 *   1. no scan, or a scan with no measured gap -> no email, ever;
 *   2. the exclusion join: documented permanent exclusions (AOW/1.0
 *      + lane additions), active-Upwork domains (circumvention
 *      guard), China (PIPL), non-public email sources, watchlist
 *      opt-outs, lane-ledger opt-outs/bounces;
 *   3. dedupe + crash safety: reserve is written BEFORE the send,
 *      sent AFTER; a second cycle never re-sends; an active
 *      reservation blocks, a stale one is surfaced for review and
 *      never auto-resent; a failed send is review-only;
 *   4. the per-run cap (default 10) and the DA-QUEUE segment gate;
 *   5. the sealed-content rule: the email carries the diagnosis
 *      (score + gap issue lines) and NEVER remediation content,
 *      code, or fix files (PAYDISC discipline);
 *   6. the standing template: sender identity, the registered
 *      autonomous-choice framing line, measured findings first, the
 *      evidence-matched ladder at live prices with the Fix Pack
 *      credit line, the audit-report link, the permanent opt-out;
 *   7. outcomes fold back as MLL/1.0 events keyed by serviceId
 *      (WP-161 path) and into the exclusion join;
 *   8. PROMISE/1.0 registration for the lane's three claims.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');

const lane = require('../src/commerce/direct-outreach');
const aow = require('../backend/lib/adaptive-outreach-weights');
const registry = require('../src/commerce/promissory-claims');

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('  ✓', name);
  } catch (e) {
    console.error('  ✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

const NOW = '2027-01-05T10:00:00.000Z'; // Tuesday; RO business hours, outside the holiday guard
const REMEDIATION_MARKER = 'SEALED_REMEDIATION_CONTENT_9f3c';

const AUDIT = {
  host: 'shop.example', score: 62, passedCount: 7, checksTotal: 12, scannedAt: '2027-01-04T09:00:00.000Z',
};
const FINDINGS = [
  { gapId: 'llms_txt_present', issue: 'llms.txt missing (measured 404)', remediation: REMEDIATION_MARKER + ' write this file' },
  { gapId: 'security_hsts', issue: 'HSTS header missing (measured)', remediation: REMEDIATION_MARKER + ' add this header' },
];
const OFFERS = [
  { serviceId: 'instant-ai-fix-pack', title: 'AI-Readiness Fix Pack', priceUSD: 19, checkoutUrl: 'https://zeusai.pro/checkout/instant-ai-fix-pack', coversGapIds: ['llms_txt_present', 'security_hsts'] },
  { serviceId: 'instant-website-audit', title: 'Instant Website SEO, AI-Search & Security Audit', priceUSD: 49, checkoutUrl: 'https://zeusai.pro/checkout/instant-website-audit', coversGapIds: [] },
];

function candidate(over) {
  return Object.assign({
    domain: 'shop.example',
    email: 'hello@shop.example',
    emailSource: 'site',
    sourceUrl: 'https://shop.example/contact',
    country: 'RO',
    businessName: 'Shop Example SRL',
  }, over || {});
}

function makeDeps(over) {
  const ledger = [];
  const sentMail = [];
  const mllEvents = [];
  const deps = {
    getLatestAudit: (domain) => (domain === 'shop.example' ? AUDIT : null),
    findingsFromAudit: () => FINDINGS,
    selectOffers: () => OFFERS,
    buildComparison: () => ({ rows: [] }),
    assessSubscriptionFit: () => ({ fits: [] }),
    catalogById: () => null,
    getUpworkActiveDomains: () => ['upworkactive.example'],
    isPermanentlyExcluded: (input) => aow.isPermanentlyExcluded(input, {
      emails: lane.DIRECT_EXCLUDED_EMAILS, domains: lane.DIRECT_EXCLUDED_DOMAINS,
    }),
    checkDispatchWindow: (input) => aow.checkDispatchWindow(input),
    noColdOutreachCountries: () => ['CN'],
    getServiceWorkQueue: () => [{
      serviceId: 'instant-ai-fix-pack', channel: 'outreach_email',
      atlasPlanVersion: '2027-01-01.1', atlasChannel: 'SO',
    }],
    killSwitchActive: () => false,
    isWatchlistOptedOut: () => false,
    buildUnsubscribeUrl: () => '',
    sendMail: async (mail) => {
      // crash-safety probe: at send time the reservation MUST
      // already be the latest ledger row for this prospect.
      const last = ledger[ledger.length - 1];
      assert.ok(last && last.state === 'reserved', 'reserve is written BEFORE the send');
      sentMail.push(mail);
      return { ok: true };
    },
    recordMllEvent: (event) => { mllEvents.push(event); return { recorded: true }; },
    readLedger: () => ledger.slice(),
    appendLedger: (record) => { ledger.push(record); return record; },
    readSeeds: () => [],
    now: () => NOW,
    sleep: () => Promise.resolve(),
  };
  Object.assign(deps, over || {});
  return { deps, ledger, sentMail, mllEvents };
}

(async () => {
  await check('require() isolation: zero timers/handles on plain import', () => {
    const script = `
      require(${JSON.stringify(path.resolve(__dirname, '../src/commerce/direct-outreach.js'))});
      const active = process._getActiveHandles ? process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length : 0;
      console.log(JSON.stringify({ ok: true, timerHandles: active }));
    `;
    const out = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 10_000 }).trim();
    const parsed = JSON.parse(out.split(/\r?\n/).pop());
    assert.strictEqual(parsed.timerHandles, 0);
  });

  await check('no scan -> no email; scan with no measured gap -> no email', async () => {
    const a = makeDeps();
    const r1 = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate({ domain: 'unknown.example', email: 'hi@unknown.example' })] }, a.deps);
    assert.strictEqual(r1.composed.length, 0);
    assert.strictEqual(r1.blocked[0].reason, 'no_scan');

    const b = makeDeps({ findingsFromAudit: () => [] });
    const r2 = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate()] }, b.deps);
    assert.strictEqual(r2.composed.length, 0);
    assert.strictEqual(r2.blocked[0].reason, 'no_measured_gap');
    assert.strictEqual(b.sentMail.length, 0);
  });

  await check('exclusion join: permanent, lane additions, Upwork-active, CN/PIPL, non-public source, watchlist', async () => {
    const cases = [
      [candidate({ domain: 'bytecore.com.cy', email: 'info@bytecore.com.cy' }), /permanent/],
      [candidate({ domain: 'onemoreeurope.nl', email: 'info@onemoreeurope.nl' }), /permanent/],
      [candidate({ domain: 'upworkactive.example', email: 'hi@upworkactive.example' }), 'upwork_active_relationship'],
      [candidate({ domain: 'shop.example', country: 'CN' }), 'cn_pipl_no_cold_outreach'],
      [candidate({ domain: 'cn-shop.cn', email: 'hi@cn-shop.cn', country: 'RO' }), 'cn_pipl_no_cold_outreach'],
      [candidate({ emailSource: 'purchased_list', sourceUrl: '' }), 'email_not_publicly_sourced'],
    ];
    for (const [cand, expected] of cases) {
      const m = makeDeps();
      const r = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [cand] }, m.deps);
      assert.strictEqual(r.composed.length, 0, JSON.stringify(cand));
      const reason = r.blocked[0] && r.blocked[0].reason;
      if (expected instanceof RegExp) assert.ok(expected.test(reason), `${reason} matches ${expected}`);
      else assert.strictEqual(reason, expected);
    }
    const w = makeDeps({ isWatchlistOptedOut: () => true });
    const rw = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate()] }, w.deps);
    assert.strictEqual(rw.blocked[0].reason, 'watchlist_opt_out');
  });

  await check('dry-run composes the standing template, diagnosis only, and writes/sends nothing', async () => {
    const m = makeDeps();
    const r = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate()] }, m.deps);
    assert.strictEqual(r.composed.length, 1);
    assert.strictEqual(m.sentMail.length, 0);
    assert.strictEqual(m.ledger.length, 0, 'dry-run writes no ledger rows');
    const body = r.composed[0].text;
    assert.ok(body.includes(lane.SENDER_IDENTITY), 'sender identity line');
    assert.ok(body.includes(lane.DIRECT_OUTREACH_FRAMING_LINE), 'autonomous-choice framing line');
    assert.ok(body.includes('62/100'), 'measured score');
    assert.ok(body.includes('llms.txt missing (measured 404)'), 'measured finding');
    assert.ok(body.includes('$19') && body.includes('$49'), 'ladder at live prices');
    assert.ok(body.includes('credited in full'), 'Fix Pack credit line');
    assert.ok(body.includes('https://zeusai.pro/audit/shop.example'), 'own audit report link');
    assert.ok(body.includes(lane.OPT_OUT_LINE), 'permanent opt-out line');
    assert.ok(!body.includes(REMEDIATION_MARKER), 'remediation content stays sealed');
    assert.ok(!body.includes('```'), 'no code blocks in the email body');
    assert.ok(!body.includes('<script'), 'no markup payloads in the email body');
    assert.ok(r.composed[0].subject.includes('shop.example'));
  });

  await check('live run: reserve -> send -> sent, MLL outreach_send keyed by serviceId, dedupe on the next cycle', async () => {
    const m = makeDeps();
    const r = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, m.deps);
    assert.strictEqual(r.sent.length, 1);
    assert.strictEqual(m.sentMail.length, 1);
    assert.deepEqual(m.ledger.map((x) => x.state), ['reserved', 'sent']);
    const ev = m.mllEvents.find((e) => e.type === 'outreach_send');
    assert.ok(ev && ev.serviceId === 'instant-ai-fix-pack' && ev.channel === 'outreach_email');

    const r2 = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, m.deps);
    assert.strictEqual(r2.sent.length, 0);
    assert.strictEqual(r2.blocked[0].reason, 'already_sent');
    assert.strictEqual(m.sentMail.length, 1, 'never double-sends');
  });

  await check('crash safety: an active reservation blocks; a stale one is surfaced, never auto-resent; a failed send is review-only', async () => {
    const fresh = makeDeps();
    fresh.ledger.push({ kind: 'send', state: 'reserved', at: '2027-01-05T09:30:00.000Z', domain: 'shop.example', email: 'hello@shop.example' });
    const r1 = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, fresh.deps);
    assert.strictEqual(r1.blocked[0].reason, 'reservation_active');
    assert.strictEqual(fresh.sentMail.length, 0);

    const stale = makeDeps();
    stale.ledger.push({ kind: 'send', state: 'reserved', at: '2027-01-05T01:00:00.000Z', domain: 'shop.example', email: 'hello@shop.example' });
    const r2 = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, stale.deps);
    assert.strictEqual(r2.blocked[0].reason, 'reservation_stale_review');
    assert.strictEqual(r2.staleReservations.length, 1);
    assert.strictEqual(stale.sentMail.length, 0, 'stale reservations are never auto-resent');

    const failed = makeDeps();
    failed.ledger.push({ kind: 'send', state: 'reserved', at: '2027-01-05T08:00:00.000Z', domain: 'shop.example', email: 'hello@shop.example' });
    failed.ledger.push({ kind: 'send', state: 'send_failed', at: '2027-01-05T08:00:05.000Z', domain: 'shop.example', email: 'hello@shop.example' });
    const r3 = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, failed.deps);
    assert.strictEqual(r3.blocked[0].reason, 'send_failed_review');
    assert.strictEqual(failed.sentMail.length, 0);
  });

  await check('per-run cap (10) and the DA-QUEUE segment gate hold in dry-run and live modes', async () => {
    const many = [];
    for (let i = 0; i < 12; i += 1) {
      many.push(candidate({ domain: 'shop.example', email: `owner${i}@shop.example` }));
    }
    const m = makeDeps();
    const dry = await lane.runDirectOutreachCycle({ dryRun: true, candidates: many }, m.deps);
    assert.strictEqual(dry.composed.length, 10, 'dry-run composes up to the cap');
    assert.strictEqual(dry.deferred.filter((d) => d.reason === 'run_cap_reached').length, 2);

    const live = makeDeps();
    const r = await lane.runDirectOutreachCycle({ dryRun: false, candidates: many }, live.deps);
    assert.strictEqual(r.sent.length, 10);
    assert.strictEqual(live.sentMail.length, 10);
    assert.strictEqual(r.deferred.filter((d) => d.reason === 'run_cap_reached').length, 2);

    const off = makeDeps({
      selectOffers: () => [{ serviceId: 'instant-seo-content-pack', title: 'SEO Content Pack', priceUSD: 79, checkoutUrl: 'https://zeusai.pro/checkout/instant-seo-content-pack', coversGapIds: ['llms_txt_present'] }],
    });
    const rOff = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate()] }, off.deps);
    assert.strictEqual(rOff.composed.length, 0);
    assert.strictEqual(rOff.deferred[0].reason, 'outside_active_segment');
  });

  await check('dispatch window and kill switch defer/stop live sends without writing reservations', async () => {
    const sunday = makeDeps({ now: () => '2027-01-10T10:00:00.000Z' });
    const r = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, sunday.deps);
    assert.strictEqual(r.sent.length, 0);
    assert.strictEqual(r.deferred[0].reason, 'weekend_local_time');
    assert.strictEqual(sunday.ledger.length, 0);

    const ks = makeDeps({ killSwitchActive: () => true });
    const rk = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, ks.deps);
    assert.strictEqual(rk.skipped, true);
    assert.strictEqual(rk.reason, 'autonomy_kill_switch');
  });

  await check('outcomes fold: opt_out and bounce exclude the domain forever and emit MLL events; duplicates fold once', async () => {
    const m = makeDeps();
    await lane.runDirectOutreachCycle({ dryRun: false, candidates: [candidate()] }, m.deps);
    const rec = lane.recordOutcome({ domain: 'shop.example', outcome: 'opt_out' }, m.deps);
    assert.strictEqual(rec.recorded, true);
    assert.ok(m.mllEvents.some((e) => e.type === 'outreach_optout' && e.serviceId === 'instant-ai-fix-pack'));
    const dup = lane.recordOutcome({ domain: 'shop.example', outcome: 'opt_out' }, m.deps);
    assert.strictEqual(dup.recorded, false);
    assert.strictEqual(dup.reason, 'duplicate_outcome');

    const other = candidate({ email: 'other@shop.example' });
    const r = await lane.runDirectOutreachCycle({ dryRun: false, candidates: [other] }, m.deps);
    assert.strictEqual(r.sent.length, 0);
    assert.strictEqual(r.blocked[0].reason, 'lane_outcome_excluded:opt_out');

    const b = makeDeps();
    lane.recordOutcome({ domain: 'shop.example', outcome: 'bounced' }, b.deps);
    const rb = await lane.runDirectOutreachCycle({ dryRun: true, candidates: [candidate()] }, b.deps);
    assert.strictEqual(rb.blocked[0].reason, 'lane_outcome_excluded:bounced');
  });

  await check('segment rotation is deterministic and wraps the queue', () => {
    const queue = [1, 2, 3, 4, 5].map((i) => ({ serviceId: 'svc-' + i, channel: 'outreach_email' }));
    assert.deepEqual(lane.segmentForCycle(queue, { segmentSize: 2, cycleIndex: 0 }).serviceIds, ['svc-1', 'svc-2']);
    assert.deepEqual(lane.segmentForCycle(queue, { segmentSize: 2, cycleIndex: 1 }).serviceIds, ['svc-2', 'svc-3']);
    assert.deepEqual(lane.segmentForCycle(queue, { segmentSize: 2, cycleIndex: 4 }).serviceIds, ['svc-5', 'svc-1']);
  });

  await check('PROMISE/1.0: the lane\'s three claims are registered against this module', () => {
    const claims = registry.claimsFor('instant-ai-fix-pack');
    for (const id of ['direct_outreach_autonomous_choice', 'direct_outreach_measured_findings', 'direct_outreach_opt_out_honoured']) {
      assert.ok(claims[id], id + ' is registered');
      assert.strictEqual(claims[id].backing.module, 'src/commerce/direct-outreach.js');
    }
  });

  console.log(`\ndirect-outreach: ${passed} checks passed`);
  process.exit(0);
})().catch((e) => { console.error((e && e.stack) || e); process.exit(1); });
