'use strict';

/**
 * Citation runner (CITRUN/1.0) — hermetic test.
 * Verifies: enrollment with queries/competitors capped by tier, result
 * parsing (incl. DuckDuckGo uddg unwrapping), presence measured only
 * from a reachable source, source_unavailable recorded honestly when
 * both sources fail, weekly run = fresh scans + report with a labelled
 * presence section + email, failed own-domain scan recorded with no
 * email. AI citations are never produced by this module.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.CITATION_RUNNER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'citrun-'));

const runner = require('../src/commerce/citation-runner');

const BING_HTML = '<html><body>'
  + '<li class="b_algo"><h2><a href="https://example.com/best-ai-audit">x</a></h2></li>'
  + '<li class="b_algo"><h2><a href="https://www.bing.com/ck/a?u=1">self</a></h2></li>'
  + '<li class="b_algo"><h2><a href="https://rival.com/audit">y</a></h2></li>'
  + '</body></html>';
const DDG_HTML = '<html><body>'
  + '<a href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Frival.com%2Fpage">r</a>'
  + '<a href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpage">e</a>'
  + '</body></html>';

(async () => {
  // --- parsing ---
  assert.deepStrictEqual(runner.parseResultHosts(BING_HTML), ['example.com', 'rival.com']);
  assert.deepStrictEqual(runner.parseResultHosts(DDG_HTML), ['rival.com', 'example.com']);

  // --- presence: measured from Bing ---
  const measured = await runner.measurePresence('best ai audit', ['example.com', 'rival.com', 'absent.com'], {
    fetchText: async (url) => (url.includes('bing.com') ? { ok: true, text: BING_HTML } : { ok: false, reason: 'http_403' }),
  });
  assert.strictEqual(measured.status, 'measured');
  assert.strictEqual(measured.source, 'bing');
  assert.deepStrictEqual(measured.results['example.com'], { present: true, rank: 1 });
  assert.deepStrictEqual(measured.results['rival.com'], { present: true, rank: 2 });
  assert.deepStrictEqual(measured.results['absent.com'], { present: false, rank: null });

  // --- presence: both sources down -> honest unavailable ---
  const unavailable = await runner.measurePresence('q', ['example.com'], {
    fetchText: async () => ({ ok: false, reason: 'timeout' }),
  });
  assert.strictEqual(unavailable.status, 'source_unavailable');
  assert.strictEqual(unavailable.attempts.length, 2);

  // --- enrollment caps by tier (starter: 10 queries, 3 competitors) ---
  const rec = runner.enroll({
    serviceId: 'instant-citation-monitor-starter', orderId: 'FIXTURE-CIT-1',
    email: 'buyer@example.com', domain: 'https://example.com/x',
    queries: Array.from({ length: 12 }, (_, i) => 'query ' + i),
    competitors: ['rival.com', 'a.com', 'b.com', 'c.com'],
  });
  assert.ok(rec);
  assert.strictEqual(rec.domain, 'example.com');
  assert.strictEqual(rec.queries.length, 10);
  assert.strictEqual(rec.competitors.length, 3);
  const again = runner.enroll({ serviceId: 'instant-citation-monitor-starter', orderId: 'FIXTURE-CIT-1', domain: 'example.com' });
  assert.strictEqual(again.enrollmentId, rec.enrollmentId, 'enroll idempotent');
  assert.strictEqual(runner.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'X', domain: 'example.com' }), null);

  // --- weekly run: scans + report + presence + email ---
  const audits = {};
  const sent = [];
  const deps = {
    getAudit: (d) => audits[d] || null,
    scan: async (d) => {
      audits[d] = {
        host: d, score: d === 'example.com' ? 50 : 42, scannedAt: '2026-12-24T00:00:00.000Z',
        checks: [{ id: 'llms_txt_present', pass: true }], detectedGaps: [],
      };
      return { ok: true, liveScore: audits[d].score };
    },
    fetchText: async (url) => (url.includes('bing.com') ? { ok: true, text: BING_HTML } : { ok: false, reason: 'http_403' }),
    renderReport: (serviceId, lines, receipt, opts) => {
      assert.ok(opts.audits['example.com'] && opts.audits['rival.com'], 'own + competitor audits injected');
      return 'CITATION REPORT for ' + lines.join(' ');
    },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const results = await runner.runDue({ force: true, deps });
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].ok, true);
  assert.strictEqual(results[0].presence.length, 10);
  assert.ok(results[0].presence.every((p) => p.status === 'measured' && p.source === 'bing'));
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('Public search presence (measured by CITRUN/1.0'), 'presence section present');
  assert.ok(sent[0].text.includes('example.com present (#1)'), 'measured presence in report');
  assert.ok(sent[0].text.includes('not an AI-answer citation') || sent[0].text.includes('not** an AI-answer citation'), 'presence is not labelled a citation');

  // --- cadence: not due again immediately ---
  assert.strictEqual((await runner.runDue({ deps })).length, 0);

  // --- failed own scan: recorded, no email ---
  const rec2 = runner.enroll({
    serviceId: 'instant-citation-monitor-growth', orderId: 'FIXTURE-CIT-2',
    email: 'fail@example.com', domain: 'fail.example.com', queries: ['q1'],
  });
  assert.ok(rec2);
  const failResults = await runner.runDue({
    force: true,
    deps: Object.assign({}, deps, { scan: async () => ({ ok: false, error: 'target_unreachable' }) }),
  });
  const failRun = failResults.find((r) => r.domain === 'fail.example.com');
  assert.ok(failRun && failRun.ok === false && /scan_failed/.test(failRun.error));
  assert.strictEqual(sent.filter((m) => m.to === 'fail@example.com').length, 0);

  console.log('citation-runner.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
