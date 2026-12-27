// WP-081 — llms.txt honesty gate.
//
// Google's generative-AI guidance (updated 2026-12-02) states that no new
// machine-readable files, AI text files, special markup or Markdown are
// required to appear in AI Overviews / AI Mode. ZeusAI may therefore
// present /llms.txt ONLY as an agent-readiness surface — never as a
// search-engine requirement, a ranking factor, or a promise of citations
// or recommendations — and a missing llms.txt must not be worded as a
// Google/search-visibility defect in the audit's gap copy.
//
// This gate is deliberately text-level (grep-class), matching the WP-081
// acceptance: it pins the honest framing in the scoring source and keeps
// the banned claim patterns out of every inventoried public surface.
// Inventory + evidence: reports/llms-honesty-audit-2026-12-27.md.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const SURFACES = [
  'backend/modules/autonomous-client-magnet/index.js', // ACME scanner: check label + fix copy (the scoring source)
  'src/commerce/money-services.js', // DFY / Monitor sales documents
  'src/commerce/content-autopilot-service.js', // CAPWATCH deliverable copy
  'src/seo/content-autopilot.js', // CAP/1.0 articles for zeusai.pro itself
  'src/site/audit-dossier.js', // public /audit/<domain> dossier (renders ACME label/fix)
  'src/site/llms-txt-generator-page.js', // public /llms.txt generator tool page
  'src/site/four-engine-xray.js', // four-engine readiness xray copy
  'src/site/v2/seo-surface.js', // v2 SEO surface copy
  'backend/modules/ai-readiness-world-index.js', // world index scoring copy
];

// Claims that must never come back, in any inventoried surface.
const BANNED = [
  /recommend your exact offers/i, // the pre-WP-081 ACME fix promise
  /gates citation/i, // the pre-WP-081 Monitor claim (presence "gating" citation)
  /llms\.txt is required/i,
  /requires? (an?|the) llms\.txt/i,
  /llms\.txt[^"'\n]{0,60}\b(ranking factor|required for|requirement for)\b/i,
  /guaranteed (ai )?(citations?|recommendations?)/i,
  /llms\.txt[^"'\n]{0,60}\bwill (get|make|earn) you\b/i,
];

function read(rel) {
  const p = path.join(ROOT, rel);
  assert.ok(fs.existsSync(p), `inventoried surface missing: ${rel}`);
  return fs.readFileSync(p, 'utf8');
}

(async () => {
  // 1. The scoring source carries the honest framing for llms_txt_present:
  //    agent-readiness label + the no-requirement / no-guarantee fix copy.
  const acme = read('backend/modules/autonomous-client-magnet/index.js');
  // Extract the exact check objects (CANONICAL_CHECKS + the runtime checks
  // array) by their braces, so neighbouring checks are never confused with
  // the llms one and the FIXABLE_GAP_IDS id list is not mistaken for one.
  const llmsEntries = [];
  for (const m of acme.matchAll(/id:\s*'llms_txt_present'/g)) {
    const start = acme.lastIndexOf('{', m.index);
    const end = acme.indexOf('}', m.index);
    assert.ok(start >= 0 && end > start, 'llms_txt_present check object must be extractable');
    llmsEntries.push(acme.slice(start, end + 1));
  }
  assert.ok(llmsEntries.length >= 2, 'ACME must define llms_txt_present in CANONICAL_CHECKS and the runtime checks');
  for (const entry of llmsEntries) {
    assert.ok(/label:/.test(entry), 'llms check object must carry a label');
    assert.ok(/AI Agent Readiness \(\/llms\.txt\)/.test(entry), 'llms check label must be the agent-readiness framing');
    assert.ok(/not a search-engine requirement/.test(entry), 'llms fix copy must state it is not a search-engine requirement');
    assert.ok(/does not guarantee citations or recommendations/.test(entry), 'llms fix copy must state it does not guarantee citations or recommendations');
    assert.ok(/2026-12-02/.test(entry), 'llms fix copy must cite the Google guidance date');
  }

  // 2. No banned claim pattern in any inventoried surface.
  for (const rel of SURFACES) {
    const text = read(rel);
    for (const re of BANNED) {
      assert.ok(!re.test(text), `${rel} contains banned llms.txt claim pattern ${re}`);
    }
  }

  console.log('llms-honesty-gate: PASS — agent-readiness framing pinned, no banned claims in', SURFACES.length, 'surfaces');
})().catch((e) => { console.error(e); process.exit(1); });
