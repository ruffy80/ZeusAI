// Public AI-Visibility Leaderboards — contract tests (ZPVP/1.0 extension).
// Fixture = the curated pilot records built into global-viral (real
// 2026-12-24 pilot scans). Verifies boards form only from real scan-index
// entries, Dubai dental/aesthetics boards exist, rows link their public
// dossiers, and the climb-the-board ladder is rendered.
'use strict';

const assert = require('assert');
const path = require('path');

const gv = require(path.join(__dirname, '..', 'src', 'site', 'global-viral'));

(() => {
  const idx = gv.buildGlobalScanIndex({ aiwiEntries: [], acmeAudits: [] });
  const boards = gv.buildLeaderboards(idx);
  assert.ok(boards.length >= 10, 'boards form from the pilot scan index: ' + boards.length);

  // No invented entries: every board row is a real scan-index entry.
  const hosts = new Set(idx.entries.map((e) => e.host));
  for (const b of boards) {
    for (const e of b.entries) assert.ok(hosts.has(e.host), 'board entry is a scanned host: ' + e.host);
    assert.ok(b.total >= 1 && b.entries.length === b.total);
    assert.ok(b.entries[0].score === b.topScore, 'board sorted by score, top first');
  }

  // Dubai dental + aesthetics boards (2026-12-24 pilot scans).
  const dubaiDental = gv.findLeaderboard(idx, 'city', 'dubai', 'dental-clinic');
  assert.ok(dubaiDental, 'Dubai dental-clinic board exists');
  assert.ok(dubaiDental.entries.some((e) => e.host === 'drjoydentalclinic.com' && e.score === 25), 'Dr. Joy Dental ranked from its real scan');
  const dubaiAesthetic = gv.findLeaderboard(idx, 'city', 'dubai', 'aesthetic-clinic');
  assert.ok(dubaiAesthetic && dubaiAesthetic.total === 2, 'Dubai aesthetic board: CEIA + CosmeSurge');
  assert.strictEqual(dubaiAesthetic.entries[0].host, 'cosmesurge.com', 'higher real score ranks first (67 > 42)');
  const monacoRe = gv.findLeaderboard(idx, 'city', 'monaco', 'real-estate');
  assert.ok(monacoRe && monacoRe.total === 2, 'Monaco real-estate board from wave-2 pilot rows');

  // Rendering: dossier links + ladder, index lists the boards.
  const html = gv.renderLeaderboardHtml('', { group: dubaiDental });
  assert.ok(html.includes('/audit/drjoydentalclinic.com'), 'row links the public dossier');
  assert.ok(html.includes('25/100'), 'real score rendered');
  assert.ok(html.includes('$49 Instant Audit') && html.includes('Monitor, $49/month'), 'climb-the-board ladder present, $49 audit not the lead');
  const indexHtml = gv.renderLeaderboardsIndexHtml('');
  assert.ok(indexHtml.includes('/leaderboard/city/dubai/dental-clinic'), 'index links the Dubai dental board');
  assert.ok(indexHtml.includes('no invented entries') || indexHtml.includes('actually scanned'), 'honesty framing present');

  console.log('leaderboards.test.js: all assertions passed');
})();
