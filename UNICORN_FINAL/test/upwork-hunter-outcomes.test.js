'use strict';

/**
 * upwork-hunter-outcomes.test.js — OUTCOME-FOLD/1.0 (WP-161, atlas F-1)
 *
 * Deterministic: the catalog is an injected fixture at the real
 * public prices; the hunter ledger and the MLL store live in per-run
 * temp dirs; MLL emission is observed through an injected fake for
 * the fold checks and through the REAL MLL module + store for the
 * format check. Covers the markOutcome fold (full vocabulary,
 * idempotency per (job, outcome), history preservation), the named
 * dead-letter state for unknown jobs, the per-(serviceId, channel)
 * MLL emission, and the buildOutcomeSummary read model.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upwork-hunter-outcomes-'));
process.env.COMMERCE_DATA_DIR = dataDir;
const mllDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mll-outcomes-'));
process.env.MARKETING_LEDGER_DATA_DIR = mllDir;

const hunter = require('../src/commerce/upwork-hunter');
const mll = require('../backend/lib/marketing-learning-ledger');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log('ok -', name); }); }

const CATALOG = {
  'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19 },
  'instant-website-audit': { id: 'instant-website-audit', title: 'Instant Website SEO, AI-Search & Security Audit', priceUSD: 49 },
  'instant-llms-express': { id: 'instant-llms-express', title: 'Express /llms.txt + AI-Crawler robots.txt Starter Pack', priceUSD: 9 },
  'instant-seo-content-pack': { id: 'instant-seo-content-pack', title: 'Publish-Ready SEO, AEO & AI-Search Content Pack', priceUSD: 79 },
  'instant-eaa-wcag-fix-kit': { id: 'instant-eaa-wcag-fix-kit', title: 'EAA / BFSG & WCAG 2.2 AA Quick-Fix CLI Kit', priceUSD: 79 },
  'instant-security-headers-pqc-kit': { id: 'instant-security-headers-pqc-kit', title: 'HTTP Security Headers & PQC TLS Readiness Hardening Kit', priceUSD: 99 },
  'instant-citation-monitor-starter': { id: 'instant-citation-monitor-starter', title: 'AI Citation & Competitor Monitor — Starter', priceUSD: 99, billing: 'monthly' },
  'instant-brand-monitor-starter': { id: 'instant-brand-monitor-starter', title: 'Brand Impersonation & Phishing Monitor — Starter', priceUSD: 349, billing: 'monthly' },
};
const catalogById = (id) => CATALOG[id] || null;
const NOW = () => '2027-01-01T09:00:00.000Z';
const LEDGER = path.join(dataDir, 'upwork-hunter-decisions.jsonl');
const ledgerLines = () => fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean);

function fakeMll() {
  const calls = [];
  return {
    calls,
    recordEvent(raw, opts) {
      calls.push({ raw, opts });
      return { recorded: true, duplicate: false, event: raw };
    },
  };
}

// The real 2027-01-01 Beach Boho job (WP-154 fixture): BORDERLINE by
// rating, owner-approved, proposal submitted — matched SKUs are the
// Fix Pack + the Audit.
const beachBohoJob = {
  id: '~022138847250612877246',
  title: 'SEO for Website',
  description: 'We need SEO for our Shopify store beachboho.com.au — waterproof jewellery, handmade, sterling silver 925. Improve our visibility in Google and AI search results.',
  budgetType: 'fixed',
  budgetAmount: 200,
  client: { paymentVerified: true, rating: 2.0, totalSpent: 62, hireRate: 0.5 },
  clientName: 'Kathleen',
  domain: 'beachboho.com.au',
  url: 'https://www.upwork.com/jobs/~022138847250612877246',
};

const rowFor = (summary, serviceId, channel) =>
  summary.rows.find((r) => r.serviceId === serviceId && r.channel === channel);

(async () => {
  const fake = fakeMll();

  await check('Beach Boho: submit -> viewed -> replied -> hired credits BOTH matched SKUs and emits one MLL event per SKU per fold', async () => {
    hunter._resetForTests();
    const { record } = hunter.processJob(beachBohoJob, { catalogById, now: NOW });
    assert.deepEqual(record.matchedSkus, ['instant-ai-fix-pack', 'instant-website-audit']);
    hunter.markSubmitted(record.jobId, { connectsSpent: 10, proposalUrl: 'https://www.upwork.com/nx/proposals/2138891879591845889' });

    const folds = [
      hunter.markOutcome(record.jobId, 'viewed', '2027-01-02T09:00:00.000Z', { mll: fake }),
      hunter.markOutcome(record.jobId, 'replied', '2027-01-03T09:00:00.000Z', { mll: fake }),
      hunter.markOutcome(record.jobId, 'hired', '2027-01-04T09:00:00.000Z', { mll: fake }),
    ];
    for (const f of folds) {
      assert.equal(f.ok, true);
      assert.equal(f.duplicate, false);
      assert.equal(f.channel, 'upwork', 'default channel is the marketplace of origin');
      assert.equal(f.mll.emitted, 2, 'one MLL event per matched SKU');
    }
    assert.equal(fake.calls.length, 6, '3 folds x 2 SKUs');
    for (const c of fake.calls) {
      assert.equal(c.raw.channel, 'marketplace_fiverr_upwork', 'MLL registered marketplace channel');
      assert.equal(c.raw.type, 'agent_event');
      assert.ok(['instant-ai-fix-pack', 'instant-website-audit'].includes(c.raw.serviceId));
      assert.ok(c.raw.sourceRef.startsWith('upwork-hunter:upwork:~022138847250612877246:'), 'origin + job + outcome ride in sourceRef');
      assert.ok(c.raw.dedupKey.includes(c.raw.serviceId), 'dedupKey keys the (serviceId, channel) pair');
      assert.equal(c.opts.deduplicate, true, 'emission is dedup-guarded at the MLL layer too');
    }
    assert.deepEqual(
      fake.calls.map((c) => c.raw.sourceRef.split(':').pop()),
      ['viewed', 'viewed', 'replied', 'replied', 'hired', 'hired'],
    );

    assert.deepEqual(hunter.getOutcomes(record.jobId).map((e) => e.outcome), ['viewed', 'replied', 'hired']);
    const folded = hunter.listDecisions().find((r) => r.jobId === record.jobId);
    assert.equal(folded.state, 'submitted');
    assert.equal(folded.latestOutcome, 'hired');
    assert.equal(folded.outcomes.length, 3);

    const summary = hunter.outcomeSummary();
    assert.equal(summary.rows.length, 2, 'one row per (serviceId, channel)');
    for (const sku of ['instant-ai-fix-pack', 'instant-website-audit']) {
      const row = rowFor(summary, sku, 'upwork');
      assert.ok(row, 'row exists for ' + sku);
      assert.equal(row.submitted, 1);
      assert.equal(row.viewed, 1);
      assert.equal(row.replied, 1);
      assert.equal(row.interviews, 0);
      assert.equal(row.hired, 1);
      assert.equal(row.viewRate, 1);
      assert.equal(row.replyRate, 1);
      assert.equal(row.hireRate, 1);
    }
    assert.equal(summary.totals.submitted, 2, 'totals count per-service credits');
    assert.equal(summary.totals.hired, 2);
  });

  await check('duplicate outcome folds are idempotent: no ledger line, no MLL event, first observation stands', async () => {
    const jobId = beachBohoJob.id;
    const linesBefore = ledgerLines().length;
    const callsBefore = fake.calls.length;
    const dup = hunter.markOutcome(jobId, 'viewed', '2027-01-05T09:00:00.000Z', { mll: fake });
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);
    assert.equal(dup.at, '2027-01-02T09:00:00.000Z', 'the original observation time stands');
    assert.equal(dup.mll.emitted, 0);
    assert.equal(ledgerLines().length, linesBefore, 'nothing appended');
    assert.equal(fake.calls.length, callsBefore, 'nothing emitted');
    assert.equal(hunter.getOutcomes(jobId).filter((e) => e.outcome === 'viewed').length, 1);
  });

  await check('an outcome for an unknown job goes to the named dead-letter state and invents nothing', async () => {
    const linesBefore = ledgerLines().length;
    const res = hunter.markOutcome('~099999999999999999999', 'viewed', '2027-01-05T10:00:00.000Z', { mll: fake });
    assert.equal(res.ok, false);
    assert.equal(res.state, 'dead_letter');
    assert.equal(res.state, hunter.OUTCOME_DEAD_LETTER_STATE);
    assert.equal(res.reason, 'UNKNOWN_JOB');
    assert.equal(res.reason, hunter.OUTCOME_UNKNOWN_JOB_REASON);
    assert.equal(res.mll.emitted, 0);
    const dead = hunter.listOutcomeDeadLetters();
    assert.equal(dead.length, 1);
    assert.equal(dead[0].jobId, '~099999999999999999999');
    assert.equal(dead[0].outcome, 'viewed');
    assert.equal(hunter.listDecisions().some((r) => r.jobId === '~099999999999999999999'), false, 'no record invented');
    assert.equal(hunter.outcomeSummary().rows.length, 2, 'no service credited for a job that does not exist');
    const lines = ledgerLines();
    assert.equal(lines.length, linesBefore + 1, 'exactly the dead-letter line was appended');
    const last = JSON.parse(lines[lines.length - 1]);
    assert.equal(last.kind, 'outcome');
    assert.equal(last.state, 'dead_letter');
  });

  await check('declined does not erase the viewed history (full history kept, in order)', async () => {
    hunter._resetForTests();
    const job = {
      id: '~022200000000000000001',
      title: 'Harden our security headers and CSP',
      description: 'Our site is missing HSTS and a CSP header set; we need the security headers fixed and verified.',
      budgetType: 'fixed',
      budgetAmount: 300,
      client: { paymentVerified: true, rating: 4.9, totalSpent: 1200, hireRate: 0.8 },
    };
    const { record } = hunter.processJob(job, { catalogById, now: NOW });
    assert.deepEqual(record.matchedSkus, ['instant-ai-fix-pack', 'instant-security-headers-pqc-kit']);
    hunter.markSubmitted(record.jobId, { connectsSpent: 11 });
    hunter.markOutcome(record.jobId, 'viewed', '2027-01-02T11:00:00.000Z', { mll: fake });
    hunter.markOutcome(record.jobId, 'interview', '2027-01-03T11:00:00.000Z', { mll: fake });
    hunter.markOutcome(record.jobId, 'declined', '2027-01-06T11:00:00.000Z', { mll: fake });
    assert.deepEqual(
      hunter.getOutcomes(record.jobId).map((e) => e.outcome),
      ['viewed', 'interview', 'declined'],
      'the viewed + interview history survives the decline',
    );
    const folded = hunter.listDecisions().find((r) => r.jobId === record.jobId);
    assert.equal(folded.latestOutcome, 'declined');
    const summary = hunter.outcomeSummary();
    for (const sku of ['instant-ai-fix-pack', 'instant-security-headers-pqc-kit']) {
      const row = rowFor(summary, sku, 'upwork');
      assert.equal(row.submitted, 1);
      assert.equal(row.viewed, 1, 'viewed still counted after the decline');
      assert.equal(row.interviews, 1);
      assert.equal(row.declined, 1);
      assert.equal(row.hired, 0);
      assert.equal(row.hireRate, 0);
    }
  });

  await check('expired folds; an invalid outcome value throws and appends nothing', async () => {
    const job = {
      id: '~022200000000000000002',
      title: 'Write FAQ and product descriptions',
      description: 'We need publish-ready content: an FAQ block and product descriptions for our store.',
      budgetType: 'fixed',
      budgetAmount: 150,
      client: { paymentVerified: true, rating: 4.7, totalSpent: 800, hireRate: 0.6 },
    };
    const { record } = hunter.processJob(job, { catalogById, now: NOW });
    assert.deepEqual(record.matchedSkus, ['instant-seo-content-pack']);
    hunter.markSubmitted(record.jobId, { connectsSpent: 9 });
    const f = hunter.markOutcome(record.jobId, 'expired', '2027-01-20T09:00:00.000Z', { mll: fake });
    assert.equal(f.ok, true);
    const row = rowFor(hunter.outcomeSummary(), 'instant-seo-content-pack', 'upwork');
    assert.equal(row.submitted, 1);
    assert.equal(row.expired, 1);
    assert.equal(row.viewRate, 0, 'a real zero, not null, once submissions exist');
    const linesBefore = ledgerLines().length;
    assert.throws(() => hunter.markOutcome(record.jobId, 'ghosted'), /invalid_outcome:ghosted/);
    assert.equal(ledgerLines().length, linesBefore);
  });

  await check('a future channel tag (fiverr) folds and groups separately — no code change needed', async () => {
    const job = {
      id: 'fiverr-brief-0001',
      title: 'Set up llms.txt and AI crawler access for our store',
      description: 'We want an llms.txt file and the AI-crawler robots.txt block set up for our shop.',
      budgetType: 'fixed',
      budgetAmount: 100,
      client: { paymentVerified: true, rating: 5.0, totalSpent: 300, hireRate: 1 },
    };
    const { record } = hunter.processJob(job, { catalogById, now: NOW });
    assert.deepEqual(record.matchedSkus, ['instant-ai-fix-pack', 'instant-llms-express']);
    hunter.markSubmitted(record.jobId, { connectsSpent: 0 });
    const v = hunter.markOutcome(record.jobId, 'viewed', '2027-01-07T09:00:00.000Z', { mll: fake, channel: 'fiverr' });
    assert.equal(v.event.channel, 'fiverr');
    assert.ok(v.mll.events.every((e) => e.sourceRef.startsWith('upwork-hunter:fiverr:')), 'origin tag rides into the MLL event');
    hunter.markOutcome(record.jobId, 'replied', '2027-01-08T09:00:00.000Z', { mll: fake, channel: 'fiverr' });
    const summary = hunter.outcomeSummary();
    const fiverrRow = rowFor(summary, 'instant-llms-express', 'fiverr');
    assert.ok(fiverrRow, 'the (service, fiverr) row exists');
    assert.equal(fiverrRow.submitted, 1);
    assert.equal(fiverrRow.viewed, 1);
    assert.equal(fiverrRow.replied, 1);
    assert.equal(rowFor(summary, 'instant-llms-express', 'upwork'), undefined, 'no upwork row for a fiverr job');
    const fixFiverr = rowFor(summary, 'instant-ai-fix-pack', 'fiverr');
    const fixUpwork = rowFor(summary, 'instant-ai-fix-pack', 'upwork');
    assert.ok(fixFiverr && fixUpwork && fixFiverr !== fixUpwork, 'same service, two channels, two rows');
  });

  await check('the REAL MLL store receives the events in its own format — no parallel store', async () => {
    const job = {
      id: '~022200000000000000003',
      title: 'SEO audit for our online store',
      description: 'We need an SEO audit and schema fixes for our store, with a written report.',
      budgetType: 'fixed',
      budgetAmount: 500,
      client: { paymentVerified: true, rating: 4.8, totalSpent: 4200, hireRate: 0.9 },
    };
    const { record } = hunter.processJob(job, { catalogById, now: NOW });
    assert.deepEqual(record.matchedSkus, ['instant-ai-fix-pack', 'instant-website-audit']);
    hunter.markSubmitted(record.jobId, { connectsSpent: 11 });
    const f = hunter.markOutcome(record.jobId, 'viewed', '2027-01-09T09:00:00.000Z');
    assert.equal(f.ok, true);
    assert.equal(f.mll.emitted, 2, 'both matched SKUs landed in the real MLL');
    assert.equal(f.mll.error, undefined);

    const eventsFile = path.join(mllDir, 'events.jsonl');
    const lines = fs.readFileSync(eventsFile, 'utf8').trim().split('\n').filter(Boolean);
    assert.equal(lines.length, 2);
    const events = lines.map((l) => JSON.parse(l));
    for (const e of events) {
      assert.equal(e.protocol, 'MLL/1.0');
      assert.equal(e.channel, 'marketplace_fiverr_upwork');
      assert.equal(e.type, 'agent_event');
      assert.ok(e.sourceRef.endsWith(':viewed'));
      assert.ok(e.dedupKey && e.dedupKey.startsWith('hunter_outcome:upwork:'));
    }
    assert.deepEqual(events.map((e) => e.serviceId).sort(), ['instant-ai-fix-pack', 'instant-website-audit']);

    const summary = mll.buildChannelSummary(mll.readEvents());
    const bucket = summary.channels.find((c) => c.channel === 'marketplace_fiverr_upwork');
    assert.equal(bucket.agentEvents, 2, 'the WP-098 summary reads the outcome events without transcription');

    const replay = mll.recordEvent({
      at: events[0].at, channel: events[0].channel, type: events[0].type,
      serviceId: events[0].serviceId, sourceRef: events[0].sourceRef, dedupKey: events[0].dedupKey,
    }, { deduplicate: true });
    assert.equal(replay.duplicate, true, 'the MLL layer itself dedupes a replayed outcome');
    assert.equal(fs.readFileSync(eventsFile, 'utf8').trim().split('\n').filter(Boolean).length, 2);
  });

  await check('folds survive a reload: outcome lines never clobber the decision record', async () => {
    const hunterPath = require.resolve('../src/commerce/upwork-hunter');
    delete require.cache[hunterPath];
    const fresh = require('../src/commerce/upwork-hunter');
    const bb = fresh.listDecisions().find((r) => r.jobId === '~022200000000000000003');
    assert.ok(bb, 'the decision record is intact after reload');
    assert.equal(bb.state, 'submitted');
    assert.deepEqual(fresh.getOutcomes(bb.jobId).map((e) => e.outcome), ['viewed']);
    assert.equal(bb.latestOutcome, 'viewed');
    const summary = fresh.outcomeSummary();
    assert.ok(rowFor(summary, 'instant-website-audit', 'upwork'), 'the read model rebuilds from the file alone');
  });

  console.log('\nupwork-hunter-outcomes: ' + passed + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
