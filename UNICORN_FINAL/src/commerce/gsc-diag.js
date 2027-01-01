'use strict';

/**
 * GSC-DIAG/1.0 — diagnosis from client-provided Google Search Console
 * exports (WP-156).
 *
 * Capability gap (2027-01-01): three of the day's ten analyzed Upwork
 * jobs asked for diagnosis based on the client's own Search Console
 * data. The external ZeusAI scan cannot see that data, and ZeusAI
 * holds NO Google API credentials and has NO live access to any
 * client's Search Console. This module is the honest route: the
 * client provides a dated GSC export (upload / attachment), and this
 * pure, deterministic analyzer works over that export only.
 *
 * Intake shapes (all optional; rows may be arrays of objects keyed by
 * the GSC UI / Search Analytics export headers, or raw CSV text):
 *   input = {
 *     domain?: string,
 *     exportedAt?: string,               // echoed, never trusted as data
 *     performance?: {
 *       dates?:   rows | csvText,        // Date, Clicks, Impressions, CTR, Position
 *       pages?:   rows | csvText,        // Top pages, Clicks, Impressions, CTR, Position
 *       queries?: rows | csvText,        // Top queries, Clicks, Impressions, CTR, Position
 *       long?:    rows | csvText,        // dated rows: Date + Page and/or Query + metrics
 *     },
 *     coverage?: rows | csvText,         // issue rows (Issue/Status + URL or Affected pages)
 *     sitemaps?: rows | csvText,         // Sitemap, Submitted, Indexed
 *   }
 *
 * Period-over-period findings (traffic drops by page / query cluster)
 * are computed ONLY from dated rows (the Dates table or long-format
 * rows). An aggregated export without dated rows simply does not
 * produce them — the diagnosis states which analyses ran, and no
 * finding is ever extrapolated from data the export does not carry.
 *
 * Every finding cites the export rows/counts behind it and carries
 * the export's own date range. The client-readable report states the
 * date range and the basis ("the export you provided") in its first
 * line — a GSC-DIAG output can never read as live GSC access.
 *
 * Findings carry an EVIDENCE-CATALOG need class (`gapClass`) and
 * `offerHint.services` (SKU ids only — prices are resolved live by
 * the offer engine, never here). Integration point: a follow-up
 * wiring PR maps these findings into companion/EVIDENCE-CATALOG
 * selectOffers input, the same shape COMPANION/1.0 findings use;
 * this PR deliberately does not edit those shared modules.
 *
 * The diagnosis claims are registered in
 * src/commerce/promissory-claims.js (PROMISE/1.0) against
 * diagnoseGscExport below.
 */

const PROTOCOL = 'GSC-DIAG/1.0';

/* Deterministic thresholds (named so the suite can pin them). */
const MIN_DATED_DAYS_FOR_TREND = 14;
const DROP_LOW = 0.10;          // >=10% period-over-period decline
const DROP_MEDIUM = 0.25;       // >=25%
const DROP_HIGH = 0.50;         // >=50%
const PAGE_DROP_MIN_CLICKS = 10;      // first-half clicks for a page/cluster drop row
const CTR_MIN_IMPRESSIONS = 100;      // a CTR-collapse row needs real volume
const CTR_BUCKET_MIN_SAMPLES = 3;     // export-internal CTR baseline needs samples
const CTR_COLLAPSE_RATIO = 0.5;       // CTR below half the export's own bucket median
const COVERAGE_HIGH_PAGES = 25;
const COVERAGE_MEDIUM_PAGES = 10;
const SITEMAP_GAP_MIN_URLS = 5;
const SITEMAP_GAP_MIN_RATIO = 0.10;
const MAX_EVIDENCE_ROWS = 10;

/* ------------------------------------------------------------------ */
/* CSV parsing (RFC-4180-ish, fail-soft)                               */
/* ------------------------------------------------------------------ */

/**
 * Parse CSV text into header-keyed row objects. Never throws: bad
 * input returns { rows: [], errors: [named states] }.
 */
function parseCsv(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { rows: [], errors: ['empty_input'] };
  }
  const errors = [];
  const records = [];
  let field = '';
  let record = [];
  let inQuotes = false;
  let sawUnclosedQuote = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 1; } else { inQuotes = false; }
      } else { field += ch; }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      record.push(field); field = '';
      records.push(record); record = [];
    } else { field += ch; }
  }
  if (inQuotes) sawUnclosedQuote = true;
  record.push(field);
  records.push(record);
  if (sawUnclosedQuote) errors.push('unclosed_quote');
  const lines = records.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (lines.length < 2) {
    errors.push('no_data_rows');
    return { rows: [], errors };
  }
  const headers = lines[0].map((h) => String(h).trim());
  const rows = [];
  for (const cells of lines.slice(1)) {
    const row = {};
    headers.forEach((h, idx) => { row[h] = cells[idx] !== undefined ? String(cells[idx]).trim() : ''; });
    rows.push(row);
  }
  return { rows, errors };
}

/* ------------------------------------------------------------------ */
/* Row normalization                                                   */
/* ------------------------------------------------------------------ */

/** Numbers arrive as "1,234", "3.5%", "0.035" or 1234. % and values
 *  > 1 in a CTR column are percents; fractions <= 1 stay fractions. */
function toNumber(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(/,/g, '');
  if (!s) return null;
  const pct = s.endsWith('%');
  const n = Number(pct ? s.slice(0, -1) : s);
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

function toCtr(v) {
  const n = toNumber(v);
  if (n === null) return null;
  return n > 1 ? n / 100 : n; // a bare "3.5" in a CTR column is 3.5%
}

function pickKey(row, aliases) {
  const keys = Object.keys(row);
  const lower = new Map(keys.map((k) => [k.trim().toLowerCase(), k]));
  for (const a of aliases) {
    const hit = lower.get(a.toLowerCase());
    if (hit !== undefined) return hit;
  }
  return null;
}

function pick(row, aliases) {
  const k = pickKey(row, aliases);
  return k === null ? null : row[k];
}

const COL = {
  date: ['Date', 'Day'],
  page: ['Top pages', 'Page', 'URL', 'Landing Page'],
  query: ['Top queries', 'Query', 'Search query'],
  clicks: ['Clicks'],
  impressions: ['Impressions'],
  ctr: ['CTR', 'Ctr'],
  position: ['Position', 'Average position', 'Avg. position'],
  issue: ['Issue', 'Issue name', 'Problem', 'Status', 'Validation state', 'State'],
  affected: ['Affected pages', 'Pages', 'Count', 'URLs', 'Url count'],
  sitemap: ['Sitemap', 'Sitemap URL', 'Sitemap path'],
  submitted: ['URL submitted', 'Submitted', 'URLs submitted', 'Webpages submitted', 'Submitted URLs'],
  indexed: ['Indexed', 'URLs indexed', 'Indexed URLs'],
};

function validDate(s) {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return m[0];
}

/** Normalize one performance row (any of dates/pages/queries/long). */
function normalizePerfRow(row) {
  if (!row || typeof row !== 'object') return null;
  const clicks = toNumber(pick(row, COL.clicks));
  const impressions = toNumber(pick(row, COL.impressions));
  if (clicks === null && impressions === null) return null;
  return {
    date: validDate(pick(row, COL.date)),
    page: (pick(row, COL.page) || '').trim() || null,
    query: (pick(row, COL.query) || '').trim() || null,
    clicks: clicks || 0,
    impressions: impressions || 0,
    ctr: toCtr(pick(row, COL.ctr)),
    position: toNumber(pick(row, COL.position)),
  };
}

function asRows(section) {
  if (Array.isArray(section)) return { rows: section, errors: [] };
  if (typeof section === 'string') return parseCsv(section);
  return { rows: [], errors: [] };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function pctChange(before, after) {
  if (!before) return null;
  return (after - before) / before;
}

function severityForDrop(change) {
  const d = Math.abs(change);
  if (d >= DROP_HIGH) return 'high';
  if (d >= DROP_MEDIUM) return 'medium';
  return 'low';
}

function round2(n) { return Math.round(n * 100) / 100; }
function round4(n) { return Math.round(n * 10000) / 10000; }

/** Deterministic query cluster: the first two significant tokens. */
function queryCluster(query) {
  const tokens = String(query).toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
  return tokens.slice(0, 2).join(' ') || '(empty query)';
}

/* ------------------------------------------------------------------ */
/* Analyses                                                            */
/* ------------------------------------------------------------------ */

function splitHalves(datedRows) {
  const dates = [...new Set(datedRows.map((r) => r.date))].sort();
  if (dates.length < MIN_DATED_DAYS_FOR_TREND) return null;
  const mid = dates[Math.floor(dates.length / 2)];
  return {
    from: dates[0],
    to: dates[dates.length - 1],
    mid,
    first: datedRows.filter((r) => r.date < mid),
    second: datedRows.filter((r) => r.date >= mid),
  };
}

function sumClicks(rows) { return rows.reduce((a, r) => a + r.clicks, 0); }
function sumImpr(rows) { return rows.reduce((a, r) => a + r.impressions, 0); }

/** Site-level period-over-period trend from one dated row set. */
function analyzeSiteTrend(datedRows, dateRange, findings) {
  const halves = splitHalves(datedRows);
  if (!halves) return false;
  const c1 = sumClicks(halves.first); const c2 = sumClicks(halves.second);
  const i1 = sumImpr(halves.first); const i2 = sumImpr(halves.second);
  const clickChange = pctChange(c1, c2);
  const imprChange = pctChange(i1, i2);
  if (clickChange !== null && clickChange <= -DROP_LOW) {
    findings.push({
      id: 'gsc_traffic_drop',
      kind: 'traffic_drop',
      severity: severityForDrop(clickChange),
      gapClass: 'audit',
      title: 'Site clicks fell period-over-period inside the export',
      evidence: {
        firstHalf: { clicks: c1, impressions: i1 },
        secondHalf: { clicks: c2, impressions: i2 },
        clicksChangePct: round2(clickChange * 100),
        impressionsChangePct: imprChange === null ? null : round2(imprChange * 100),
        datedRows: datedRows.length,
      },
      rows: [],
      dateRange,
      offerHint: { services: ['instant-website-audit'] },
    });
  } else if (imprChange !== null && imprChange <= -DROP_MEDIUM) {
    findings.push({
      id: 'gsc_impressions_drop',
      kind: 'impressions_drop',
      severity: severityForDrop(imprChange),
      gapClass: 'audit',
      title: 'Site impressions fell period-over-period inside the export while clicks held',
      evidence: {
        firstHalf: { clicks: c1, impressions: i1 },
        secondHalf: { clicks: c2, impressions: i2 },
        clicksChangePct: clickChange === null ? null : round2(clickChange * 100),
        impressionsChangePct: round2(imprChange * 100),
        datedRows: datedRows.length,
      },
      rows: [],
      dateRange,
      offerHint: { services: ['instant-website-audit'] },
    });
  }
  return true;
}

/** Per-page / per-query-cluster drops from dated long rows. */
function analyzeDimensionDrops(datedRows, dim, dateRange, findings) {
  const halves = splitHalves(datedRows);
  if (!halves) return;
  const keyOf = dim.key === 'page' ? (r) => r.page : (r) => (r.query ? queryCluster(r.query) : null);
  const agg = new Map();
  for (const half of ['first', 'second']) {
    for (const r of halves[half]) {
      const k = keyOf(r);
      if (!k) continue;
      if (!agg.has(k)) agg.set(k, { first: 0, second: 0, impressions: 0 });
      agg.get(k)[half] += r.clicks;
      agg.get(k).impressions += r.impressions;
    }
  }
  const drops = [];
  for (const [k, v] of agg) {
    if (v.first < PAGE_DROP_MIN_CLICKS) continue;
    const change = pctChange(v.first, v.second);
    if (change !== null && change <= -DROP_MEDIUM) {
      drops.push({ key: k, firstHalfClicks: v.first, secondHalfClicks: v.second, changePct: round2(change * 100), lostClicks: v.first - v.second });
    }
  }
  drops.sort((a, b) => b.lostClicks - a.lostClicks);
  if (drops.length) {
    findings.push({
      id: dim.id,
      kind: dim.kind,
      severity: severityForDrop(Math.min(...drops.map((d) => d.changePct / 100))),
      gapClass: 'audit',
      title: `${drops.length} ${dim.label} lost at least 25% of clicks period-over-period`,
      evidence: {
        affectedCount: drops.length,
        totalLostClicks: drops.reduce((a, d) => a + d.lostClicks, 0),
        minFirstHalfClicks: PAGE_DROP_MIN_CLICKS,
      },
      rows: drops.slice(0, MAX_EVIDENCE_ROWS),
      dateRange,
      offerHint: { services: ['instant-website-audit'] },
    });
  }
}

/** CTR collapse vs the export's own position-bucket medians. */
function analyzeCtr(rows, dimKey, dateRange, findings) {
  const usable = rows.filter((r) => r[dimKey] && r.position !== null && r.impressions > 0);
  if (!usable.length) return;
  const withCtr = usable.map((r) => ({
    ...r,
    ctrValue: r.ctr !== null ? r.ctr : (r.impressions ? r.clicks / r.impressions : null),
  })).filter((r) => r.ctrValue !== null);
  const buckets = new Map();
  for (const r of withCtr) {
    if (r.impressions < 20) continue;
    const b = r.position <= 10 ? String(Math.max(1, Math.ceil(r.position))) : '11+';
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(r.ctrValue);
  }
  const bucketMedian = new Map();
  for (const [b, vals] of buckets) {
    if (vals.length >= CTR_BUCKET_MIN_SAMPLES) bucketMedian.set(b, median(vals));
  }
  const collapsed = [];
  for (const r of withCtr) {
    if (r.impressions < CTR_MIN_IMPRESSIONS || r.position > 20) continue;
    const b = r.position <= 10 ? String(Math.max(1, Math.ceil(r.position))) : '11+';
    const expected = bucketMedian.get(b);
    if (expected === undefined || expected < 0.01) continue;
    if (r.ctrValue < CTR_COLLAPSE_RATIO * expected) {
      collapsed.push({
        [dimKey]: r[dimKey],
        impressions: r.impressions,
        clicks: r.clicks,
        ctr: round4(r.ctrValue),
        position: round2(r.position),
        bucketMedianCtr: round4(expected),
        estimatedLostClicks: Math.round(r.impressions * (expected - r.ctrValue)),
      });
    }
  }
  collapsed.sort((a, b) => b.estimatedLostClicks - a.estimatedLostClicks);
  if (!collapsed.length) return;
  const isPage = dimKey === 'page';
  findings.push({
    id: isPage ? 'gsc_page_ctr_collapse' : 'gsc_query_ctr_collapse',
    kind: isPage ? 'page_ctr_collapse' : 'query_ctr_collapse',
    severity: collapsed.length >= COVERAGE_MEDIUM_PAGES ? 'medium' : 'low',
    gapClass: isPage ? 'audit' : 'content',
    title: `${collapsed.length} ${isPage ? 'pages' : 'queries'} earn impressions but click at under half the export's own CTR for their position`,
    evidence: {
      affectedCount: collapsed.length,
      minImpressions: CTR_MIN_IMPRESSIONS,
      collapseRatio: CTR_COLLAPSE_RATIO,
      estimatedLostClicks: collapsed.reduce((a, c) => a + c.estimatedLostClicks, 0),
    },
    rows: collapsed.slice(0, MAX_EVIDENCE_ROWS),
    dateRange,
    offerHint: { services: isPage ? ['instant-website-audit', 'instant-seo-content-pack'] : ['instant-seo-content-pack', 'instant-website-audit'] },
  });
}

const COVERAGE_OK = /submitted and indexed|^indexed\b|valid/i;
const CANONICAL_REDIRECT = /canonical|duplicate|redirect/i;

/** Coverage classes ranked by affected pages + canonical/redirect split. */
function analyzeCoverage(rows, dateRange, findings, parse) {
  const groups = new Map();
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') { parse.skippedRows += 1; continue; }
    const issue = String(pick(raw, COL.issue) || '').trim();
    if (!issue) { parse.skippedRows += 1; continue; }
    const affected = toNumber(pick(raw, COL.affected));
    if (!groups.has(issue)) groups.set(issue, { issue, pages: 0, urlRows: 0 });
    const g = groups.get(issue);
    if (affected !== null) g.pages += affected; else { g.pages += 1; g.urlRows += 1; }
  }
  const problems = [...groups.values()].filter((g) => !COVERAGE_OK.test(g.issue) && g.pages > 0);
  problems.sort((a, b) => b.pages - a.pages);
  if (problems.length) {
    const top = problems[0].pages;
    findings.push({
      id: 'gsc_coverage_issues',
      kind: 'coverage_issues',
      severity: top >= COVERAGE_HIGH_PAGES ? 'high' : (top >= COVERAGE_MEDIUM_PAGES ? 'medium' : 'low'),
      gapClass: 'audit',
      title: 'Coverage issue classes in the export, ranked by affected pages',
      evidence: {
        classes: problems.length,
        totalAffectedPages: problems.reduce((a, g) => a + g.pages, 0),
        coverageRows: rows.length,
      },
      rows: problems.slice(0, MAX_EVIDENCE_ROWS).map((g) => ({ issue: g.issue, affectedPages: g.pages })),
      dateRange,
      offerHint: { services: ['instant-website-audit', 'instant-ai-fix-pack'] },
    });
    const conflicts = problems.filter((g) => CANONICAL_REDIRECT.test(g.issue));
    if (conflicts.length) {
      findings.push({
        id: 'gsc_canonical_redirect_conflicts',
        kind: 'canonical_redirect_conflict',
        severity: conflicts.reduce((a, g) => a + g.pages, 0) >= COVERAGE_MEDIUM_PAGES ? 'medium' : 'low',
        gapClass: 'schema',
        title: 'Canonical / redirect conflict signals in the coverage export',
        evidence: {
          classes: conflicts.length,
          totalAffectedPages: conflicts.reduce((a, g) => a + g.pages, 0),
        },
        rows: conflicts.slice(0, MAX_EVIDENCE_ROWS).map((g) => ({ issue: g.issue, affectedPages: g.pages })),
        dateRange,
        offerHint: { services: ['instant-ai-fix-pack', 'instant-website-audit'] },
      });
    }
  }
  return problems;
}

/** Sitemap submitted-vs-indexed gap (+ not-indexed coverage evidence). */
function analyzeSitemaps(rows, coverageProblems, dateRange, findings, parse) {
  let submitted = 0; let indexed = 0; let counted = 0;
  const perSitemap = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') { parse.skippedRows += 1; continue; }
    const sub = toNumber(pick(raw, COL.submitted));
    const idx = toNumber(pick(raw, COL.indexed));
    if (sub === null || idx === null) { parse.skippedRows += 1; continue; }
    counted += 1;
    submitted += sub; indexed += idx;
    perSitemap.push({ sitemap: String(pick(raw, COL.sitemap) || '').trim() || null, submitted: sub, indexed: idx, gap: sub - idx });
  }
  if (!counted) return;
  const gap = submitted - indexed;
  const notIndexed = (coverageProblems || [])
    .filter((g) => /not indexed/i.test(g.issue))
    .reduce((a, g) => a + g.pages, 0);
  if (gap > 0 && (gap >= SITEMAP_GAP_MIN_URLS || (submitted > 0 && gap / submitted >= SITEMAP_GAP_MIN_RATIO))) {
    findings.push({
      id: 'gsc_sitemap_index_gap',
      kind: 'sitemap_index_gap',
      severity: gap >= COVERAGE_HIGH_PAGES ? 'medium' : 'low',
      gapClass: 'schema',
      title: 'Sitemaps submit more URLs than the export shows as indexed',
      evidence: {
        submitted, indexed, gap,
        gapPct: submitted ? round2((gap / submitted) * 100) : null,
        sitemapsCounted: counted,
        notIndexedCoveragePages: notIndexed,
      },
      rows: perSitemap.filter((s) => s.gap > 0).slice(0, MAX_EVIDENCE_ROWS),
      dateRange,
      offerHint: { services: ['instant-ai-fix-pack', 'instant-website-audit'] },
    });
  }
}

/* ------------------------------------------------------------------ */
/* Diagnosis                                                           */
/* ------------------------------------------------------------------ */

function diagnoseGscExport(input, opts = {}) {
  const empty = (state, parse) => ({
    protocol: PROTOCOL,
    state,
    domain: (input && input.domain) || null,
    evidenceBasis: {
      source: 'client-provided Google Search Console export',
      liveAccess: false,
      dateRange: null,
      sectionsPresent: [],
      rowCounts: {},
      analysesRun: [],
    },
    parse,
    findings: [],
    report: {
      title: 'Search Console diagnosis',
      basis: 'No usable Search Console export was provided, so no diagnosis was produced. ZeusAI has no live access to your Search Console; a diagnosis is only ever computed from a dated export you provide.',
      sections: [],
    },
  });

  if (!input || typeof input !== 'object') {
    return empty('no_export', { skippedRows: 0, errors: ['no_input'] });
  }
  const perf = (input.performance && typeof input.performance === 'object') ? input.performance : {};
  const sections = {
    dates: asRows(perf.dates),
    pages: asRows(perf.pages),
    queries: asRows(perf.queries),
    long: asRows(perf.long),
    coverage: asRows(input.coverage),
    sitemaps: asRows(input.sitemaps),
  };
  const parse = { skippedRows: 0, errors: [] };
  let totalRows = 0;
  for (const [name, s] of Object.entries(sections)) {
    totalRows += s.rows.length;
    for (const e of s.errors) parse.errors.push(`${name}:${e}`);
  }
  if (totalRows === 0) {
    return empty(parse.errors.length ? 'unparseable' : 'no_export', parse);
  }

  const norm = {};
  for (const name of ['dates', 'pages', 'queries', 'long']) {
    norm[name] = [];
    for (const raw of sections[name].rows) {
      const r = normalizePerfRow(raw);
      if (r) norm[name].push(r); else parse.skippedRows += 1;
    }
  }
  const recognized = norm.dates.length + norm.pages.length + norm.queries.length + norm.long.length
    + sections.coverage.rows.length + sections.sitemaps.rows.length;
  if (recognized === 0) {
    return empty('unparseable', parse);
  }

  // Dated rows: the Dates table, or long rows that carry a date.
  // Site totals come from the Dates table when present, else from
  // page long rows, else from query long rows — never summed across
  // dimensions, so one export cannot double-count itself.
  const datedTable = norm.dates.filter((r) => r.date);
  const datedPageRows = norm.long.filter((r) => r.date && r.page);
  const datedQueryRows = norm.long.filter((r) => r.date && r.query && !r.page);
  const allDates = [...datedTable, ...norm.long.filter((r) => r.date)].map((r) => r.date).sort();
  const dateRange = allDates.length ? { from: allDates[0], to: allDates[allDates.length - 1] } : null;

  const findings = [];
  const analysesRun = [];
  const trendRows = datedTable.length ? datedTable : (datedPageRows.length ? datedPageRows : datedQueryRows);
  if (trendRows.length && analyzeSiteTrend(trendRows, dateRange, findings)) analysesRun.push('period_over_period_trend');
  if (datedPageRows.length) {
    analyzeDimensionDrops(datedPageRows, { key: 'page', kind: 'page_traffic_drop', id: 'gsc_page_traffic_drop', label: 'pages' }, dateRange, findings);
    analysesRun.push('page_period_over_period');
  }
  if (datedQueryRows.length) {
    analyzeDimensionDrops(datedQueryRows, { key: 'cluster', kind: 'query_cluster_drop', id: 'gsc_query_cluster_drop', label: 'query clusters' }, dateRange, findings);
    analysesRun.push('query_cluster_period_over_period');
  }
  if (norm.pages.length) { analyzeCtr(norm.pages, 'page', dateRange, findings); analysesRun.push('page_ctr_vs_export_baseline'); }
  if (norm.queries.length) { analyzeCtr(norm.queries, 'query', dateRange, findings); analysesRun.push('query_ctr_vs_export_baseline'); }
  let coverageProblems = [];
  if (sections.coverage.rows.length) {
    coverageProblems = analyzeCoverage(sections.coverage.rows, dateRange, findings, parse);
    analysesRun.push('coverage_classes');
  }
  if (sections.sitemaps.rows.length) {
    analyzeSitemaps(sections.sitemaps.rows, coverageProblems, dateRange, findings, parse);
    analysesRun.push('sitemap_vs_indexed');
  }

  const sectionsPresent = Object.entries(sections).filter(([, s]) => s.rows.length).map(([n]) => n);
  const rowCounts = {};
  for (const [n, s] of Object.entries(sections)) if (s.rows.length) rowCounts[n] = s.rows.length;

  const rangeText = dateRange ? `${dateRange.from} to ${dateRange.to}` : 'no dated rows in the export';
  const basis = `Based solely on the Google Search Console export you provided (covering ${rangeText}). `
    + 'ZeusAI has no live access to your Search Console and holds no Google API credentials for it; '
    + 'every figure below is counted from that export, and the export date range travels with every finding.';
  const report = {
    title: `Search Console diagnosis${input.domain ? ` — ${input.domain}` : ''}`,
    basis,
    sections: findings.map((f) => ({
      findingId: f.id,
      severity: f.severity,
      headline: f.title,
      evidenceLine: evidenceLine(f),
      dateRange: f.dateRange,
    })),
  };

  return {
    protocol: PROTOCOL,
    state: 'ok',
    domain: input.domain || null,
    evidenceBasis: {
      source: 'client-provided Google Search Console export',
      liveAccess: false,
      dateRange,
      sectionsPresent,
      rowCounts,
      analysesRun,
    },
    parse,
    findings,
    report,
  };
}

function evidenceLine(f) {
  const e = f.evidence || {};
  const parts = [];
  if (e.firstHalf && e.secondHalf) {
    parts.push(`clicks ${e.firstHalf.clicks} -> ${e.secondHalf.clicks} (${e.clicksChangePct}%), impressions ${e.firstHalf.impressions} -> ${e.secondHalf.impressions}`);
  }
  if (e.affectedCount !== undefined) parts.push(`${e.affectedCount} affected, counted in the export`);
  if (e.totalAffectedPages !== undefined) parts.push(`${e.totalAffectedPages} affected pages across ${e.classes} issue classes`);
  if (e.submitted !== undefined) parts.push(`${e.submitted} submitted vs ${e.indexed} indexed (gap ${e.gap})`);
  if (e.estimatedLostClicks !== undefined) parts.push(`estimated lost clicks ${e.estimatedLostClicks} vs the export's own position baseline`);
  return parts.join('; ') || 'counted from the export rows cited with this finding';
}

module.exports = { PROTOCOL, diagnoseGscExport, parseCsv, normalizePerfRow };
