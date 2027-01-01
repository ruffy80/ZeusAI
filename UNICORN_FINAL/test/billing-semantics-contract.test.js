'use strict';

/**
 * BILLSEM/1.0 — billing-semantics contract over the whole shelf
 * (owner directive 2027-01-01: nothing runs forever after one
 * payment; one-time SKUs follow one-time logic; subscription-labelled
 * SKUs follow prepaid-term logic — paid-through, renewal invoice,
 * grace, pause at non-payment).
 *
 * The registry (src/commerce/billing-semantics.js) is the ONE
 * declarative place this contract reads. This suite fails when:
 *   - a shelf SKU is not registered, or a registered SKU leaves the
 *     shelf (a new recurring SKU can never slip in unregistered);
 *   - a registry price drifts from the catalog price;
 *   - the catalog billing label contradicts the archetype
 *     (billing:'monthly' <=> subscription_monthly);
 *   - a subscription SKU has neither a registered term-enforcement
 *     mechanism nor an explicit declaration;
 *   - a one_time SKU names a perpetual mechanism (only NONE or a
 *     bounded window — DFYWATCH 45d verification, MONSCHED 30d
 *     included — are lawful), or a per_access SKU is not on the
 *     credit-metering mechanism;
 *   - a cadence promise is unbacked by a mechanism (the
 *     LABEL_CORRECTION_REQUIRED exception set is EMPTY since the
 *     audit's included weekly regression monitor landed; the
 *     bookkeeping remains so a future defect must register visibly
 *     instead of slipping in);
 *   - the code disagrees with the registry: MONSCHED's SUPPORTED set
 *     must equal the MONBILL set plus the included-window SKU, the
 *     HAGENT tiers must equal the
 *     hosted set, the MCP credit packs must equal the per_access
 *     set, DFYWATCH's supported catalog SKUs must be one_time with
 *     the bounded window;
 *   - the term machine's parameters drift from the registry
 *     (30d/T-7 monthly defaults; a 365d/T-14 annual term runs on the
 *     same machine, renewals extend by the stored term);
 *   - the Hosted Agent gate misbehaves (paid-through admits, past
 *     grace refuses, renewal reopens, duplicates never double-extend,
 *     legacy workspaces backfill);
 *   - an annual variant breaks the price rule (10x monthly, or its
 *     own declared annual price), is listed, or loses its family's
 *     enforcement/declaration;
 *   - a deliverable prints another family's runMode (the pre-BILLSEM
 *     bug: citation/hosted/RAG/brand all claimed MONSCHED/1.0).
 *
 * Hermetic: temp state dirs only, injected timestamps everywhere.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.MONITOR_SCHEDULER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'billsem-mon-'));
process.env.HOSTED_AGENT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'billsem-hagent-'));

const billsem = require('../src/commerce/billing-semantics');
const instant = require('../src/commerce/instant-catalog');
const enterprise = require('../src/commerce/enterprise-catalog');
const moneyCatalog = require('../src/commerce/money-catalog');
const realPrice = require('../src/commerce/real-price');
const money = require('../src/commerce/money-services');
const scheduler = require('../src/commerce/monitor-scheduler');
const supervisor = require('../src/commerce/hosted-agent-supervisor');
const credits = require('../src/commerce/mcp-credits');
const dfy = require('../src/commerce/dfy-automation');

const DAY = 24 * 3600 * 1000;
const T0 = Date.parse('2027-01-01T00:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }
async function acheck(name, fn) { await fn(); passed += 1; console.log('ok -', name); }

/* The shelf, composed exactly as public-shelf composes it (instant +
 * enterprise minus contract figures + money-catalog rows), minus the
 * pricing decoration that is irrelevant to billing semantics. */
function shelfRows() {
  const rows = new Map();
  for (const p of instant.all()) rows.set(p.id, { id: p.id, priceUSD: p.priceUSD, billing: p.billing || null });
  for (const p of enterprise.all()) {
    if (realPrice.isContractFigure(p.id)) continue;
    rows.set(p.id, { id: p.id, priceUSD: p.priceUSD, billing: p.billing || null });
  }
  for (const p of moneyCatalog.shelfRows()) rows.set(p.id, { id: p.id, priceUSD: p.priceUSD, billing: p.billing || null });
  return rows;
}

const shelf = shelfRows();
const reg = billsem.SKUS;
const regIds = Object.keys(reg).sort();
const shelfIds = [...shelf.keys()].sort();

check('every shelf SKU is registered and every registered SKU is on the shelf', () => {
  assert.deepEqual(regIds, shelfIds,
    'registry/shelf drift — unregistered: ' + shelfIds.filter((id) => !reg[id]).join(',')
    + ' | orphaned: ' + regIds.filter((id) => !shelf.has(id)).join(','));
  assert.equal(shelfIds.length, 87, 'canonical shelf is 87 SKUs (2027-01-01)');
});

check('registry prices equal catalog prices', () => {
  for (const id of shelfIds) {
    assert.equal(reg[id].priceUSD, Number(shelf.get(id).priceUSD), id + ' price drift');
  }
});

check('catalog billing label matches the archetype', () => {
  for (const id of shelfIds) {
    const billing = shelf.get(id).billing;
    const arch = reg[id].archetype;
    assert.ok(billsem.ARCHETYPES.includes(arch), id + ' unknown archetype ' + arch);
    if (billing === 'monthly') {
      assert.equal(arch, 'subscription_monthly', id + ' labelled monthly but archetype is ' + arch);
    } else {
      assert.ok(arch === 'one_time' || arch === 'per_access',
        id + ' billing=' + billing + ' but archetype is ' + arch);
    }
  }
});

check('every subscription SKU has a term mechanism or an explicit declaration', () => {
  for (const id of shelfIds) {
    const e = reg[id];
    if (e.archetype !== 'subscription_monthly' && e.archetype !== 'subscription_annual') continue;
    assert.ok(billsem.MECHANISMS[e.enforcement], id + ' names unknown mechanism ' + e.enforcement);
    if (e.enforcement === 'NONE') {
      assert.ok(e.declaration && billsem.DECLARATIONS[e.declaration],
        id + ' is a subscription with NO term enforcement and NO declaration — a perpetual-enrollment risk');
    }
    if (e.declaration) {
      assert.ok(billsem.DECLARATIONS[e.declaration], id + ' names unknown declaration ' + e.declaration);
    }
  }
});

check('one_time SKUs carry no perpetual mechanism; per_access SKUs are metered', () => {
  for (const id of shelfIds) {
    const e = reg[id];
    if (e.archetype === 'one_time') {
      const mech = billsem.MECHANISMS[e.enforcement];
      assert.ok(e.enforcement === 'NONE'
        || (mech && (mech.kind === 'bounded_verification_window' || mech.kind === 'bounded_included_window')),
        id + ' is one_time but names mechanism ' + e.enforcement);
      if (e.enforcement !== 'NONE') {
        assert.ok(mech.windowDays <= 45,
          'one-time windows must stay bounded (<= 45 days): ' + e.enforcement);
      }
    }
    if (e.archetype === 'per_access') {
      assert.equal(billsem.MECHANISMS[e.enforcement].kind, 'per_access_metering',
        id + ' is per_access but enforcement ' + e.enforcement + ' does not meter per run');
    }
  }
});

check('unbacked cadence promises do not exist (the label exception set is empty)', () => {
  const exceptions = shelfIds.filter((id) => reg[id].declaration === 'LABEL_CORRECTION_REQUIRED');
  assert.deepEqual(exceptions, [],
    'a SKU registered LABEL_CORRECTION_REQUIRED — the audit exception closed when its included monitor landed; build the mechanism or fix the copy, never let the set grow silently');
  for (const id of shelfIds) {
    const e = reg[id];
    if (e.cadencePromise) {
      assert.ok(e.enforcement === 'NONE' && e.declaration === 'LABEL_CORRECTION_REQUIRED',
        id + ' declares a cadencePromise without the registered exception bookkeeping');
    }
  }
});

check('code agrees with the registry: MONSCHED serves exactly the MONBILL set plus the included window', () => {
  const served = shelfIds.filter((id) => reg[id].enforcement === 'MONBILL' || reg[id].enforcement === 'MONSCHED_INCLUDED_WINDOW').sort();
  assert.deepEqual(Object.keys(scheduler.SUPPORTED).sort(), served);
});

check('code agrees with the registry: HAGENT tiers are exactly the hosted set', () => {
  const hosted = shelfIds.filter((id) => reg[id].enforcement === 'HAGENT_BILLING').sort();
  assert.deepEqual(Object.keys(money.HOSTED_AGENT_TIERS).sort(), hosted);
  assert.deepEqual(Object.keys(supervisor.SUPPORTED).sort(), hosted);
});

check('code agrees with the registry: MCP credit packs are exactly the per_access set', () => {
  const perAccess = shelfIds.filter((id) => reg[id].archetype === 'per_access').sort();
  assert.deepEqual(Object.keys(credits.PACKS).sort(), perAccess);
});

check('code agrees with the registry: DFYWATCH supports only bounded one_time SKUs', () => {
  const supportedCatalog = Object.keys(dfy.SUPPORTED).filter((id) => reg[id]);
  assert.ok(supportedCatalog.length >= 3, 'DFY tiers are in DFYWATCH SUPPORTED');
  for (const id of supportedCatalog) {
    assert.equal(reg[id].archetype, 'one_time', id + ' in DFYWATCH but not one_time');
    assert.equal(reg[id].enforcement, 'DFYWATCH_WINDOW', id + ' in DFYWATCH but registry disagrees');
  }
  assert.equal(dfy.WINDOW_MS, 45 * DAY, 'DFYWATCH window stays 45 days');
});

check('term parameters: registry and MONBILL machine defaults agree', () => {
  assert.deepEqual(scheduler.TERM_PARAMS, billsem.TERM_PARAMS);
  assert.equal(scheduler.TERM_MS, billsem.TERM_PARAMS.subscription_monthly.termDays * DAY);
  assert.equal(scheduler.RENEWAL_REMIND_MS, billsem.TERM_PARAMS.subscription_monthly.remindDays * DAY);
  assert.equal(scheduler.GRACE_MS, billsem.TERM_PARAMS.subscription_monthly.graceDays * DAY);
  assert.equal(supervisor.TERM_MS, scheduler.TERM_MS, 'HAGENT mirrors the monthly term');
  assert.equal(supervisor.GRACE_MS, scheduler.GRACE_MS, 'HAGENT mirrors the monthly grace');
});

check('term machine: monthly default buys exactly 30 days', () => {
  const rec = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor', orderId: 'BILLSEM-M1',
    email: 'buyer@example.com', domains: ['monthly.example'], nowMs: T0,
  });
  assert.ok(rec);
  assert.equal(Date.parse(rec.billing.paidThrough) - T0, 30 * DAY);
  assert.equal(scheduler.billingStatusAt(rec, T0 + 22 * DAY), 'current');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 24 * DAY), 'due_soon');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 33 * DAY), 'grace');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 38 * DAY), 'paused_unpaid');
});

check('term machine: the annual archetype runs on the same machine (365d / T-14)', () => {
  const rec = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor', orderId: 'BILLSEM-A1',
    email: 'buyer@example.com', domains: ['annual.example'], nowMs: T0,
    termDays: 365, remindDays: 14, graceDays: 7,
  });
  assert.ok(rec);
  assert.equal(Date.parse(rec.billing.paidThrough) - T0, 365 * DAY, 'annual term is 365 days');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 350 * DAY), 'current', '15 days out is still current');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 355 * DAY), 'due_soon', 'inside the T-14 reminder window');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 370 * DAY), 'grace');
  assert.equal(scheduler.billingStatusAt(rec, T0 + 373 * DAY), 'paused_unpaid');
  // Renewal extends by the STORED term (365d), from the payment time.
  const renewed = scheduler.recordRenewalPayment(rec.enrollmentId, { orderId: 'BILLSEM-A2', atMs: T0 + 373 * DAY });
  assert.ok(renewed, 'renewal after pause applies');
  assert.equal(Date.parse(renewed.billing.paidThrough) - (T0 + 373 * DAY), 365 * DAY, 'annual renewal buys another 365 days');
});

check('annual variants: declared, unlisted, priced by the 10x rule, same enforcement', () => {
  const monthly = shelfIds.filter((id) => reg[id].archetype === 'subscription_monthly');
  assert.equal(monthly.length, 17, '17 monthly SKUs on the 2027-01-01 shelf');
  assert.deepEqual(Object.keys(billsem.ANNUAL_VARIANTS).sort(),
    monthly.map((id) => id + '-annual').sort(), 'one annual variant per monthly SKU');
  for (const id of monthly) {
    const v = billsem.ANNUAL_VARIANTS[id + '-annual'];
    assert.equal(v.listed, false, id + '-annual must stay unlisted in this PR');
    assert.equal(v.archetype, 'subscription_annual');
    assert.ok(!shelf.has(id + '-annual'), id + '-annual must not exist in any catalog yet');
    if (v.ownAnnualPrice) {
      assert.ok(Number(v.priceUSD) > 0, id + '-annual declares its own annual price');
    } else {
      assert.equal(v.priceUSD, reg[id].priceUSD * billsem.ANNUAL_PRICE_MULTIPLE,
        id + '-annual price must be 10x monthly');
    }
    assert.equal(v.enforcement, reg[id].enforcement, id + '-annual inherits family enforcement');
    assert.equal(v.declaration, reg[id].declaration || null, id + '-annual inherits family declaration');
  }
  assert.deepEqual(billsem.TERM_PARAMS.subscription_annual, { termDays: 365, remindDays: 14, graceDays: 7 });
});

(async () => {
  await acheck('hosted gate: paid-through admits, past grace refuses, renewal reopens', async () => {
    const ws = supervisor.enroll({
      serviceId: 'instant-hosted-agent-starter', orderId: 'BILLSEM-H1',
      email: 'buyer@example.com', agentName: 'gate-bot', nowMs: T0,
    });
    assert.ok(ws && ws.billing, 'workspace carries billing from this PR on');
    assert.equal(Date.parse(ws.billing.paidThrough) - T0, 30 * DAY);
    assert.equal(supervisor.admissionStatus(ws.workspaceId, T0).admit, true);
    assert.equal(supervisor.admissionStatus(ws.workspaceId, T0 + 33 * DAY).admit, true, 'grace still admits');
    const paused = supervisor.admissionStatus(ws.workspaceId, T0 + 38 * DAY);
    assert.equal(paused.status, 'paused_unpaid');
    assert.equal(paused.admit, false, 'past grace without payment admits nothing');
    assert.equal(supervisor.admissionStatus('agent_unknown', T0).admit, false, 'unknown workspace fails closed');
    const applied = supervisor.recordRenewalPayment(ws.workspaceId, { orderId: 'BILLSEM-H2', atMs: T0 + 38 * DAY });
    assert.ok(applied, 'renewal payment records');
    assert.equal(Date.parse(applied.paidThrough) - (T0 + 38 * DAY), 30 * DAY, 'renewal buys a full term from payment time');
    assert.equal(supervisor.admissionStatus(ws.workspaceId, T0 + 38 * DAY).admit, true, 'renewed workspace admits again');
    assert.equal(supervisor.recordRenewalPayment(ws.workspaceId, { orderId: 'BILLSEM-H2', atMs: T0 + 39 * DAY }), null,
      'duplicate orderId never double-extends');
    // The supervision sweep surfaces the pause to the owner.
    const ws2 = supervisor.enroll({
      serviceId: 'instant-hosted-agent-growth', orderId: 'BILLSEM-H3',
      email: 'buyer@example.com', agentName: 'old-bot', nowMs: T0,
    });
    assert.ok(ws2);
    const alerts = await supervisor.supervise({ nowMs: T0 + 40 * DAY });
    assert.ok(alerts.some((a) => a.type === 'billing_paused_unpaid' && a.workspaceId === ws2.workspaceId),
      'supervise raises billing_paused_unpaid for the unpaid workspace');
  });

  await acheck('deliverables print the runMode of the family that actually runs them', async () => {
    const receipt = {
      id: 'BILLSEM-R1',
      inputs: { domain: 'example.com', url: 'https://example.com', clientDomains: 'example.com' },
    };
    const citation = money.write('instant-citation-monitor-starter', [], receipt, {});
    assert.ok(citation.includes('CITRUN/1.0'), 'citation deliverable names CITRUN');
    assert.ok(!citation.includes('MONSCHED'), 'citation deliverable must not claim MONSCHED');
    const hosted = money.write('instant-hosted-agent-starter', [], receipt, {});
    assert.ok(hosted.includes('HAGENT/1.0'), 'hosted deliverable names HAGENT');
    assert.ok(!hosted.includes('MONSCHED'), 'hosted deliverable must not claim MONSCHED');
    const rag = money.write('instant-rag-hosted-starter', [], receipt, {});
    assert.ok(rag.includes('RAGREFRESH/1.0'), 'RAG deliverable names RAGREFRESH/1.0 (#1483 built the scheduler)');
    assert.ok(!rag.includes('MONSCHED'), 'RAG deliverable must not claim MONSCHED');
    const brand = money.write('instant-brand-monitor-starter', [], receipt, {});
    assert.ok(brand.includes('BRANDRUN/1.0'), 'brand deliverable names BRANDRUN (PROMISE/1.0 built the scheduler)');
    assert.ok(!brand.includes('MONSCHED'), 'brand deliverable must not claim MONSCHED');
    const monitor = money.write('instant-website-audit-monitor', [], receipt, {});
    assert.ok(monitor.includes('MONSCHED/1.0'), 'monitor deliverable keeps its true MONSCHED label');
    const agency = money.write('instant-agency-audit-5', [], receipt, {});
    assert.ok(agency.includes('MONSCHED/1.0'), 'agency deliverable keeps its true MONSCHED label');
  });

  console.log('billing-semantics-contract.test.js: PASS (' + passed + ' checks)');
})().catch((err) => { console.error(err); process.exit(1); });
