'use strict';

/**
 * gsc-diag.test.js — GSC-DIAG/1.0 (WP-156)
 *
 * Deterministic fixtures, no network, no Google credentials:
 *   - a plumbing-site export with an indexing-drop pattern (dated
 *     rows declining period-over-period, coverage classes, a
 *     canonical/redirect conflict, a sitemap-vs-indexed gap, and a
 *     CTR-collapse page measured against the export's own baseline);
 *   - a clean export -> zero findings;
 *   - no export -> the named no_export state, no diagnosis;
 *   - malformed rows / broken CSV -> fail-soft named parse states,
 *     never a throw and never an invented finding.
 * Honesty invariants pinned throughout: every finding cites export
 * rows/counts and carries the export date range; the basis line
 * states the export is the only evidence and that ZeusAI has no
 * live Search Console access.
 */

const assert = require('node:assert/strict');

const gsc = require('../src/commerce/gsc-diag');

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }

/* ---------- fixture builders ---------- */

function isoDay(offset) {
  const d = new Date(Date.UTC(2026, 10, 2) + offset * 86400000); // 2026-11-02 + n
  return d.toISOString().slice(0, 10);
}

function plumbingExport() {
  const dates = [];
  const long = [];
  const pages = [
    { path: 'https://plumb.example/drain-cleaning', first: 40, second: 10 },
    { path: 'https://plumb.example/blocked-drains', first: 20, second: 8 },
    { path: 'https://plumb.example/hot-water', first: 10, second: 9 },
  ];
  for (let day = 0; day < 56; day += 1) {
    const date = isoDay(day);
    let dayClicks = 0; let dayImpr = 0;
    for (const p of pages) {
      const clicks = day < 28 ? p.first : p.second;
      const impressions = clicks * 20;
      dayClicks += clicks; dayImpr += impressions;
      long.push({ Date: date, 'Top pages': p.path, Clicks: clicks, Impressions: impressions, CTR: '5%', Position: 4 });
    }
    dates.push({ Date: date, Clicks: dayClicks, Impressions: dayImpr, CTR: '5%', Position: 4 });
  }
  const queryLong = [];
  const queries = [
    { q: 'drain cleaning brisbane', first: 15, second: 3 },
    { q: 'drain cleaning near me', first: 12, second: 4 },
    { q: 'blocked drain plumber', first: 9, second: 8 },
  ];
  for (let day = 0; day < 56; day += 1) {
    for (const item of queries) {
      queryLong.push({ Date: isoDay(day), 'Top queries': item.q, Clicks: day < 28 ? item.first : item.second, Impressions: 300, CTR: '4%', Position: 5 });
    }
  }
  const coverage = [];
  for (let i = 0; i < 34; i += 1) coverage.push({ Issue: 'Crawled - currently not indexed', URL: `https://plumb.example/old-page-${i}` });
  for (let i = 0; i < 12; i += 1) coverage.push({ Issue: 'Duplicate without user-selected canonical', URL: `https://plumb.example/dup-${i}` });
  for (let i = 0; i < 6; i += 1) coverage.push({ Issue: 'Page with redirect', URL: `https://plumb.example/redir-${i}` });
  for (let i = 0; i < 3; i += 1) coverage.push({ Issue: 'Not found (404)', URL: `https://plumb.example/gone-${i}` });
  for (let i = 0; i < 5; i += 1) coverage.push({ Issue: 'Submitted and indexed', URL: `https://plumb.example/ok-${i}` });
  const pagesAgg = [];
  for (let i = 0; i < 4; i += 1) {
    pagesAgg.push({ 'Top pages': `https://plumb.example/healthy-${i}`, Clicks: 30, Impressions: 500, CTR: '6%', Position: 3 });
  }
  pagesAgg.push({ 'Top pages': 'https://plumb.example/emergency-plumber', Clicks: 8, Impressions: 2000, CTR: '0.4%', Position: 3 });
  return {
    domain: 'plumb.example',
    performance: { dates, pages: pagesAgg, long: [...long, ...queryLong] },
    coverage,
    sitemaps: [{ Sitemap: 'https://plumb.example/sitemap.xml', Submitted: 120, Indexed: 41 }],
  };
}

function cleanExport() {
  const dates = [];
  for (let day = 0; day < 28; day += 1) {
    dates.push({ Date: isoDay(day), Clicks: 50, Impressions: 1000, CTR: '5%', Position: 4 });
  }
  return {
    domain: 'clean.example',
    performance: {
      dates,
      pages: [
        { 'Top pages': 'https://clean.example/a', Clicks: 30, Impressions: 500, CTR: '6%', Position: 3 },
        { 'Top pages': 'https://clean.example/b', Clicks: 28, Impressions: 480, CTR: '5.8%', Position: 3 },
        { 'Top pages': 'https://clean.example/c', Clicks: 31, Impressions: 510, CTR: '6.1%', Position: 3 },
        { 'Top pages': 'https://clean.example/d', Clicks: 29, Impressions: 495, CTR: '5.9%', Position: 3 },
      ],
    },
    coverage: [
      { Issue: 'Submitted and indexed', URL: 'https://clean.example/a' },
      { Issue: 'Submitted and indexed', URL: 'https://clean.example/b' },
    ],
    sitemaps: [{ Sitemap: 'https://clean.example/sitemap.xml', Submitted: 50, Indexed: 50 }],
  };
}

/* ---------- the plumbing diagnosis ---------- */

check('plumbing export -> ok state, full evidence basis, no live access claimed', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  assert.equal(d.protocol, 'GSC-DIAG/1.0');
  assert.equal(d.state, 'ok');
  assert.equal(d.evidenceBasis.liveAccess, false);
  assert.equal(d.evidenceBasis.source, 'client-provided Google Search Console export');
  assert.deepEqual(d.evidenceBasis.dateRange, { from: '2026-11-02', to: '2026-12-27' });
  assert.ok(d.report.basis.includes('2026-11-02'));
  assert.ok(d.report.basis.includes('no live access to your Search Console'));
});

check('plumbing export -> traffic drop is high severity with counted halves', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  const f = d.findings.find((x) => x.kind === 'traffic_drop');
  assert.ok(f, 'expected a traffic_drop finding');
  assert.equal(f.severity, 'high');
  assert.equal(f.evidence.firstHalf.clicks, 28 * 70);
  assert.equal(f.evidence.secondHalf.clicks, 28 * 27);
  assert.ok(f.evidence.clicksChangePct <= -50);
});

check('plumbing export -> page and query-cluster drops cite their rows', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  const page = d.findings.find((x) => x.kind === 'page_traffic_drop');
  assert.ok(page);
  assert.equal(page.rows[0].key, 'https://plumb.example/drain-cleaning');
  assert.equal(page.rows[0].firstHalfClicks, 28 * 40);
  assert.ok(!page.rows.some((r) => r.key.endsWith('/hot-water')), 'a 10% dip is not a drop finding');
  const cluster = d.findings.find((x) => x.kind === 'query_cluster_drop');
  assert.ok(cluster);
  assert.equal(cluster.rows[0].key, 'drain cleaning');
});

check('plumbing export -> coverage classes ranked, canonical/redirect split out', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  const cov = d.findings.find((x) => x.kind === 'coverage_issues');
  assert.ok(cov);
  assert.equal(cov.severity, 'high');
  assert.equal(cov.rows[0].issue, 'Crawled - currently not indexed');
  assert.equal(cov.rows[0].affectedPages, 34);
  assert.equal(cov.evidence.totalAffectedPages, 34 + 12 + 6 + 3);
  const conf = d.findings.find((x) => x.kind === 'canonical_redirect_conflict');
  assert.ok(conf);
  assert.equal(conf.evidence.totalAffectedPages, 12 + 6);
});

check('plumbing export -> sitemap gap folds in the not-indexed coverage count', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  const f = d.findings.find((x) => x.kind === 'sitemap_index_gap');
  assert.ok(f);
  assert.equal(f.evidence.submitted, 120);
  assert.equal(f.evidence.indexed, 41);
  assert.equal(f.evidence.gap, 79);
  assert.equal(f.evidence.notIndexedCoveragePages, 34);
});

check('plumbing export -> CTR collapse measured against the export baseline', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  const f = d.findings.find((x) => x.kind === 'page_ctr_collapse');
  assert.ok(f);
  assert.equal(f.rows[0].page, 'https://plumb.example/emergency-plumber');
  assert.equal(f.rows[0].bucketMedianCtr, 0.06);
  assert.ok(f.rows[0].estimatedLostClicks > 100);
});

check('every finding carries the export date range, evidence and an offer hint', () => {
  const d = gsc.diagnoseGscExport(plumbingExport());
  assert.ok(d.findings.length >= 6);
  for (const f of d.findings) {
    assert.deepEqual(f.dateRange, { from: '2026-11-02', to: '2026-12-27' }, f.id);
    assert.ok(f.evidence && Object.keys(f.evidence).length > 0, f.id);
    assert.ok(Array.isArray(f.offerHint.services) && f.offerHint.services.length > 0, f.id);
    assert.ok(f.gapClass, f.id);
  }
  assert.equal(d.report.sections.length, d.findings.length);
});

/* ---------- clean / empty / malformed ---------- */

check('clean export -> ok state, zero findings', () => {
  const d = gsc.diagnoseGscExport(cleanExport());
  assert.equal(d.state, 'ok');
  assert.deepEqual(d.findings, []);
  assert.deepEqual(d.report.sections, []);
});

check('no export -> no_export state and no diagnosis', () => {
  for (const input of [null, undefined, {}, { performance: {} }]) {
    const d = gsc.diagnoseGscExport(input);
    assert.equal(d.state, 'no_export');
    assert.deepEqual(d.findings, []);
    assert.ok(d.report.basis.includes('no live access'));
  }
});

check('malformed rows -> unparseable state, fail-soft, nothing invented', () => {
  const d = gsc.diagnoseGscExport({
    performance: { dates: [{ Date: 'not-a-date', Clicks: 'abc', Impressions: '' }, { Foo: 'bar' }] },
  });
  assert.equal(d.state, 'unparseable');
  assert.deepEqual(d.findings, []);
  assert.ok(d.parse.skippedRows >= 1);
});

check('broken CSV text -> named parse error, no throw', () => {
  const parsed = gsc.parseCsv('Date,Clicks,Impressions\n"2026-11-02,10,20');
  assert.ok(parsed.errors.includes('unclosed_quote'));
  const d = gsc.diagnoseGscExport({ performance: { dates: 'Date,Clicks,Impressions\n"2026-11-02,10,20' } });
  assert.equal(d.state, 'unparseable');
  assert.deepEqual(d.findings, []);
});

check('CSV input parses quoted commas and percent CTRs', () => {
  const csv = 'Date,Clicks,Impressions,CTR,Position\n2026-11-02,"1,234","20,000",6.2%,3\n2026-11-03,1200,20000,6.0%,3';
  const { rows, errors } = gsc.parseCsv(csv);
  assert.deepEqual(errors, []);
  assert.equal(rows.length, 2);
  const n = gsc.normalizePerfRow(rows[0]);
  assert.equal(n.clicks, 1234);
  assert.equal(n.impressions, 20000);
  assert.equal(n.ctr, 0.062);
});

check('mixed valid + garbage rows -> valid rows still diagnose, garbage counted', () => {
  const input = cleanExport();
  input.coverage.push({ Issue: '', URL: 'https://clean.example/x' });
  input.coverage.push('not-a-row');
  const d = gsc.diagnoseGscExport(input);
  assert.equal(d.state, 'ok');
  assert.ok(d.parse.skippedRows >= 1);
});

console.log(`\ngsc-diag: ${passed} checks passed\n`);
