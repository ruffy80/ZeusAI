'use strict';

/**
 * CLIENT-SIGNAL/1.0 (WP-157) — hermetic test.
 *
 * Verifies the post-delivery discovery-notification loop and its
 * anti-spam law end to end, over COMPANION-MEMORY's real gap
 * history, EVIDENCE-CATALOG's real selectOffers (live fixture
 * prices) and VALUE-COMPARE's real benchmarks:
 *   - a NEW gap class between two scans -> exactly one signal
 *     email, carrying the measured finding with both scan dates,
 *     the matched service at its live price, the comparison line,
 *     the public report link and the unsubscribe URL; the ledger
 *     records the signal with the price at signal time;
 *   - re-evaluating the same scan cycle is idempotent, and the
 *     same gap persisting into the next scan sends nothing;
 *   - a gap that resolves and then REAPPEARS signals again, and
 *     the second email says so;
 *   - a domain with scans but no client record is never emailed —
 *     the signal lands in the team queue (ledger, email null);
 *   - two new classes in one scan produce ONE email covering
 *     both, with the Fix Pack matched at its live price;
 *   - an opt-out recorded through the unsubscribe path suppresses
 *     all later signals for that client;
 *   - a domain with fewer than two dated scans signals nothing.
 */

const assert = require('assert');

const signal = require('../src/commerce/client-signal');
const companionMemory = require('../src/commerce/companion-memory');
const companion = require('../src/commerce/client-companion');
const evidenceCatalog = require('../src/commerce/evidence-catalog');
const valueCompare = require('../src/commerce/value-compare');

const CATALOG = {
  'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19, billing: null, checkoutPlan: 'unicorn:ai-fix-pack' },
  'instant-llms-express': { id: 'instant-llms-express', title: 'llms.txt Express — AI Catalog Index', priceUSD: 9, billing: null },
  'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'Done-For-You Fix — Starter', priceUSD: 299, billing: null },
  'instant-dfy-fix-growth': { id: 'instant-dfy-fix-growth', title: 'Done-For-You Fix — Growth', priceUSD: 599, billing: null },
  'instant-dfy-fix-scale': { id: 'instant-dfy-fix-scale', title: 'Done-For-You Fix — Scale', priceUSD: 999, billing: null },
  'instant-website-audit-monitor': { id: 'instant-website-audit-monitor', title: 'Website Audit Monthly Monitor', priceUSD: 49, billing: 'monthly' },
  'instant-seo-content-pack': { id: 'instant-seo-content-pack', title: 'SEO Content Pack', priceUSD: 79, billing: null },
  'instant-security-headers-pqc-kit': { id: 'instant-security-headers-pqc-kit', title: 'Security Headers & PQC Kit', priceUSD: 50, billing: null },
  'instant-eaa-wcag-fix-kit': { id: 'instant-eaa-wcag-fix-kit', title: 'EAA / WCAG Fix Kit', priceUSD: 79, billing: null },
  'instant-ai-skill-safety-kit': { id: 'instant-ai-skill-safety-kit', title: 'AI Skill Safety Kit', priceUSD: 99, billing: null },
  'instant-dgg-proof-governance-kit': { id: 'instant-dgg-proof-governance-kit', title: 'Proof Governance Kit', priceUSD: 299, billing: null },
  'instant-agency-audit-5': { id: 'instant-agency-audit-5', title: 'Agency Audit — 5 sites', priceUSD: 149, billing: 'monthly' },
  'instant-agency-audit-20': { id: 'instant-agency-audit-20', title: 'Agency Audit — 20 sites', priceUSD: 299, billing: 'monthly' },
  'instant-agency-audit-50': { id: 'instant-agency-audit-50', title: 'Agency Audit — 50 sites', priceUSD: 699, billing: 'monthly' },
};
const catalogById = (id) => CATALOG[id] || null;

const LABELS = {
  title_present: 'Page title missing or empty',
  llms_txt_present: 'llms.txt missing — AI-search engines cannot index the catalog',
  single_h1: 'Page does not carry exactly one semantic H1',
};
function auditRow(host, scannedAt, score, gapIds) {
  const all = ['title_present', 'llms_txt_present', 'single_h1', 'sitemap_present'];
  return {
    host, scannedAt, score, passedCount: 12 - gapIds.length, checksTotal: 12,
    checks: all.map((id) => ({ id, label: LABELS[id] || id, pass: !gapIds.includes(id), fix: 'fix ' + id })),
    detectedGaps: gapIds.map((id) => ({ id, issue: LABELS[id] || id, remediation: 'fix ' + id })),
  };
}

function makeState() {
  return {
    auditsByDomain: {}, dfy: [], monitor: [], brand: [], citation: [], acceptance: [],
    sent: [], ledger: [], watchlistOptedOut: false,
  };
}

function makeDeps(state) {
  return {
    getAuditHistory: (d) => state.auditsByDomain[d] || [],
    buildMemory: companionMemory.buildMemory,
    listDfyEnrollments: () => state.dfy,
    listMonitorEnrollments: () => state.monitor,
    listBrandEnrollments: () => state.brand,
    listCitationEnrollments: () => state.citation,
    listAcceptance: () => state.acceptance,
    selectOffers: evidenceCatalog.selectOffers,
    buildComparison: valueCompare.buildValueComparison,
    findingsFromAudit: companion.findingsFromAudit,
    catalogById,
    sendMail: async (msg) => { state.sent.push(msg); return { ok: true, provider: 'fake' }; },
    buildUnsubscribeUrl: (id, email) => 'https://zeusai.pro/tools/email-report/unsubscribe?id='
      + encodeURIComponent(id) + '&token=faketoken&email=' + encodeURIComponent(email),
    verifyUnsubscribeToken: (id, email, token) => token === 'good-token',
    isWatchlistOptedOut: () => state.watchlistOptedOut,
    appendLedger: (rec) => { state.ledger.push(rec); return rec; },
    readLedger: () => state.ledger.slice(),
    now: () => '2027-01-01T12:00:00.000Z',
  };
}

async function main() {
  /* ---- Scenario A: a NEW gap appears -> one signal email ------- */
  const A = 'shop.example.com';
  const stA = makeState();
  stA.dfy.push({ domain: A, email: 'owner@shop.example.com', serviceId: 'instant-ai-fix-pack', status: 'verified', orderId: 'ord_a1' });
  stA.auditsByDomain[A] = [
    auditRow(A, '2026-12-20T10:00:00.000Z', 70, ['title_present']),
    auditRow(A, '2026-12-27T10:00:00.000Z', 64, ['title_present', 'llms_txt_present']),
  ];
  const depsA = makeDeps(stA);
  const rA = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rA.signalled, true, 'A: new gap signals');
  assert.strictEqual(rA.state, 'sent', 'A: state sent');
  assert.strictEqual(stA.sent.length, 1, 'A: exactly one email');
  const mailA = stA.sent[0];
  assert.strictEqual(mailA.to, 'owner@shop.example.com', 'A: emailed to the buyer email on the enrollment record');
  assert.ok(mailA.text.includes('llms.txt missing'), 'A: email states the measured finding');
  assert.ok(mailA.text.includes('2026-12-20') && mailA.text.includes('2026-12-27'), 'A: email carries both scan dates');
  assert.ok(mailA.text.includes('instant-llms-express') || mailA.text.includes('llms.txt Express'), 'A: matched service named');
  assert.ok(mailA.text.includes('$9'), 'A: live price of the matched service ($9 llms express)');
  assert.ok(mailA.text.includes('https://zeusai.pro/audit/' + A), 'A: public report link present');
  assert.ok(mailA.text.includes('/tools/email-report/unsubscribe?id=cs_'), 'A: unsubscribe URL with the signal id present');
  assert.ok(mailA.text.includes('FOR REFERENCE'), 'A: value-compare line present for the fix class');
  const ledA = stA.ledger.filter((r) => r.kind === 'signal');
  assert.strictEqual(ledA.length, 1, 'A: one ledger signal record');
  assert.strictEqual(ledA[0].state, 'sent', 'A: ledger state sent');
  assert.deepStrictEqual(ledA[0].gapClasses, [{ gapId: 'llms_txt_present', state: 'new' }], 'A: ledger gap class + state');
  assert.ok(ledA[0].offers.some((o) => o.serviceId === 'instant-llms-express' && o.priceUSD === 9),
    'A: ledger records the offered service with its price at signal time');
  assert.strictEqual(ledA[0].prevScanAt, '2026-12-20T10:00:00.000Z', 'A: ledger previous scan date');
  assert.strictEqual(ledA[0].latestScanAt, '2026-12-27T10:00:00.000Z', 'A: ledger latest scan date');

  // Re-evaluating the same cycle is idempotent (one email per cycle).
  const rA2 = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rA2.signalled, false, 'A2: same cycle does not re-signal');
  assert.strictEqual(rA2.state, 'already_signalled_this_cycle', 'A2: idempotent state');
  assert.strictEqual(stA.sent.length, 1, 'A2: still one email');
  assert.strictEqual(stA.ledger.filter((r) => r.kind === 'signal').length, 1, 'A2: still one ledger record');

  /* ---- The same gap persists -> no second email ---------------- */
  stA.auditsByDomain[A].push(auditRow(A, '2027-01-03T10:00:00.000Z', 64, ['title_present', 'llms_txt_present']));
  const rA3 = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rA3.signalled, false, 'A3: persistent gap does not re-signal');
  assert.strictEqual(rA3.state, 'no_new_findings', 'A3: persistent is not a candidate');
  assert.strictEqual(stA.sent.length, 1, 'A3: still one email');

  /* ---- Resolves, then REAPPEARS -> a new signal ---------------- */
  stA.auditsByDomain[A].push(auditRow(A, '2027-01-10T10:00:00.000Z', 78, ['title_present']));
  const rA4 = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rA4.signalled, false, 'A4: a resolution alone sends nothing');
  assert.strictEqual(stA.sent.length, 1, 'A4: still one email');
  stA.auditsByDomain[A].push(auditRow(A, '2027-01-17T10:00:00.000Z', 66, ['title_present', 'llms_txt_present']));
  const rA5 = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rA5.signalled, true, 'A5: reappearance signals again');
  assert.strictEqual(stA.sent.length, 2, 'A5: second email sent');
  assert.ok(stA.sent[1].text.includes('reappeared'), 'A5: second email states the gap reappeared');
  assert.deepStrictEqual(
    stA.ledger.filter((r) => r.kind === 'signal' && r.state === 'sent').map((r) => r.gapClasses[0].state),
    ['new', 'reappeared'],
    'A5: ledger shows new then reappeared',
  );

  /* ---- Opt-out suppresses every later signal ------------------- */
  const signalId = stA.ledger.find((r) => r.kind === 'signal' && r.state === 'sent').signalId;
  assert.ok(signalId && signalId.startsWith('cs_'), 'E: signal id minted');
  const badOpt = signal.recordOptOut(signalId, 'wrong-token', depsA);
  assert.strictEqual(badOpt.ok, false, 'E: bad token rejected');
  const goodOpt = signal.recordOptOut(signalId, 'good-token', depsA);
  assert.strictEqual(goodOpt.ok, true, 'E: valid unsubscribe token records the opt-out');
  assert.strictEqual(goodOpt.host, A, 'E: opt-out resolves to the client domain');
  stA.auditsByDomain[A].push(auditRow(A, '2027-01-24T10:00:00.000Z', 80, ['title_present']));
  await signal.evaluateClientSignal(A, depsA);
  stA.auditsByDomain[A].push(auditRow(A, '2027-01-31T10:00:00.000Z', 65, ['title_present', 'single_h1']));
  const rE = await signal.evaluateClientSignal(A, depsA);
  assert.strictEqual(rE.signalled, false, 'E: opted-out client is not emailed');
  assert.strictEqual(rE.state, 'suppressed_opt_out', 'E: suppression state recorded');
  assert.strictEqual(stA.sent.length, 2, 'E: no third email after opt-out');

  /* ---- No client record -> team queue, never an email ---------- */
  const C = 'ghost.example.com';
  const stC = makeState();
  stC.auditsByDomain[C] = [
    auditRow(C, '2026-12-20T10:00:00.000Z', 70, ['title_present']),
    auditRow(C, '2026-12-27T10:00:00.000Z', 60, ['title_present', 'single_h1']),
  ];
  const rC = await signal.evaluateClientSignal(C, makeDeps(stC));
  assert.strictEqual(rC.signalled, false, 'C: no client, no signal email');
  assert.strictEqual(rC.state, 'team_queue', 'C: queued for the team');
  assert.strictEqual(stC.sent.length, 0, 'C: nothing emailed');
  const ledC = stC.ledger.filter((r) => r.kind === 'signal');
  assert.strictEqual(ledC.length, 1, 'C: one ledger record');
  assert.strictEqual(ledC[0].state, 'team_queue', 'C: ledger state team_queue');
  assert.strictEqual(ledC[0].email, null, 'C: no invented contact in the ledger');
  assert.strictEqual(ledC[0].reason, 'no_client_record', 'C: queue reason recorded');

  /* ---- Two new classes in one scan -> ONE email covering both - */
  const D = 'multi.example.com';
  const stD = makeState();
  stD.monitor.push({ domains: [D], email: 'ops@multi.example.com', serviceId: 'instant-website-audit-monitor', status: 'enrolled', orderId: 'ord_d1' });
  stD.auditsByDomain[D] = [
    auditRow(D, '2026-12-20T10:00:00.000Z', 72, ['title_present']),
    auditRow(D, '2026-12-27T10:00:00.000Z', 58, ['title_present', 'llms_txt_present', 'single_h1']),
  ];
  const rD = await signal.evaluateClientSignal(D, makeDeps(stD));
  assert.strictEqual(rD.signalled, true, 'D: two new classes signal');
  assert.strictEqual(stD.sent.length, 1, 'D: exactly one email for the whole scan');
  assert.ok(stD.sent[0].text.includes('llms.txt missing'), 'D: email covers the first class');
  assert.ok(stD.sent[0].text.includes('exactly one semantic H1'), 'D: email covers the second class');
  assert.ok(stD.sent[0].text.includes('$19'), 'D: Fix Pack matched at its live price');
  const ledD = stD.ledger.filter((r) => r.kind === 'signal' && r.state === 'sent');
  assert.strictEqual(ledD.length, 1, 'D: one ledger record');
  assert.strictEqual(ledD[0].gapClasses.length, 2, 'D: ledger carries both gap classes');
  assert.ok(ledD[0].offers.some((o) => o.serviceId === 'instant-ai-fix-pack' && o.priceUSD === 19),
    'D: ledger records the Fix Pack offer at $19');
  assert.ok(!ledD[0].offers.some((o) => o.serviceId === 'instant-website-audit-monitor'),
    'D: an enrolled monitor client is not re-offered the monitor');

  /* ---- Fewer than two scans -> nothing ------------------------- */
  const F = 'fresh.example.com';
  const stF = makeState();
  stF.dfy.push({ domain: F, email: 'new@fresh.example.com', serviceId: 'instant-ai-fix-pack', status: 'watching', orderId: 'ord_f1' });
  stF.auditsByDomain[F] = [auditRow(F, '2026-12-27T10:00:00.000Z', 55, ['title_present', 'llms_txt_present'])];
  const rF = await signal.evaluateClientSignal(F, makeDeps(stF));
  assert.strictEqual(rF.signalled, false, 'F: a first scan is a baseline, not a signal');
  assert.strictEqual(rF.state, 'insufficient_history', 'F: insufficient history state');
  assert.strictEqual(stF.sent.length, 0, 'F: nothing emailed');
  assert.strictEqual(stF.ledger.length, 0, 'F: nothing ledgered');

  console.log('client-signal: ALL PASS');
}

main().then(
  () => {},
  (e) => { console.error('client-signal: FAIL —', e && e.message); process.exit(1); },
);
