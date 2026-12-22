'use strict';

// AIWI score integrity: a displayed world-index score must always equal
// round(passedCount / checksTotal * 100) — the only formula the live
// 12-check scanner produces. A persisted score that disagrees with its
// own counts (e.g. 97 with 12/12, impossible from the scanner) came from
// a stale/divergent store and must be derived from the counts, never
// displayed raw. Regression test for the live observation of the index
// showing zeusai.pro at 97/100 while its scan proved 100/100 (12/12).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-aiwi-score-'));
process.env.NODE_ENV = 'test';
process.env.ZEUS_STATE_DIR = TMP_DIR;
process.env.ACME_DATA_DIR = path.join(TMP_DIR, 'client-magnet');
process.env.AIWI_DATA_DIR = path.join(TMP_DIR, 'client-magnet');

const aiwi = require('../backend/modules/ai-readiness-world-index');

test('AIWI score integrity: inconsistent persisted score is derived from check counts', () => {
  const r = aiwi.ingestLiveAudit({
    host: 'score-integrity-demo.dev',
    url: 'https://score-integrity-demo.dev',
    title: 'Score Integrity Demo',
    score: 97, // impossible from the 12-check scanner with 12/12 passed
    passedCount: 12,
    checksTotal: 12,
    detectedGaps: [],
    aiBotsBlocked: [],
    scannedAt: '2026-12-22T10:00:00.000Z',
  }, { countDemand: false });
  assert.equal(r.ok, true);

  const rec = aiwi.getDomainRecord('score-integrity-demo.dev');
  assert.ok(rec, 'record must exist');
  assert.equal(rec.score, 100, 'score must be derived as 12/12 = 100, not the raw persisted 97');
  assert.equal(rec.passedCount, 12);
  assert.equal(rec.checksTotal, 12);
});

test('AIWI score integrity: partial pass derives the scanner value (11/12 = 92)', () => {
  const r = aiwi.ingestLiveAudit({
    host: 'score-integrity-partial.dev',
    url: 'https://score-integrity-partial.dev',
    title: 'Score Integrity Partial',
    score: 97, // also inconsistent with 11/12
    passedCount: 11,
    checksTotal: 12,
    detectedGaps: [{ id: 'security_csp', issue: 'CSP', remediation: 'Add CSP' }],
    aiBotsBlocked: [],
    scannedAt: '2026-12-22T10:00:00.000Z',
  }, { countDemand: false });
  assert.equal(r.ok, true);

  const rec = aiwi.getDomainRecord('score-integrity-partial.dev');
  assert.ok(rec, 'record must exist');
  assert.equal(rec.score, 92, 'score must be derived as round(11/12*100) = 92');
});

test('AIWI score integrity: leaderboard never shows a score its counts do not prove', () => {
  const lb = aiwi.getLeaderboard({ limit: 1000, scannedOnly: true });
  for (const e of lb.entries) {
    if (e && e.status === 'scanned' && Number.isFinite(Number(e.passedCount)) && Number(e.checksTotal) > 0) {
      assert.equal(
        e.score,
        Math.round((Number(e.passedCount) / Number(e.checksTotal)) * 100),
        `${e.host}: displayed score ${e.score} disagrees with ${e.passedCount}/${e.checksTotal}`,
      );
    }
  }
});
