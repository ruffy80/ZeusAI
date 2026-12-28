#!/usr/bin/env node
'use strict';

/**
 * WP-093 — Zero-manual-number Founder Status Dashboard generator (§19).
 *
 * Reads ONLY live verifiable repo sources:
 *   - src/commerce/public-shelf.js
 *   - src/site/module-registry-public.js
 *   - backend/modules/universal-mcp-a2a-mesh
 *   - package.json (test:chain count)
 *   - docs/agents/WORK_PLAN.md (WP status breakdown)
 *   - optional JSON snapshot via --ledger <path> (never invented!)
 *
 * Usage:
 *   node UNICORN_FINAL/scripts/generate-founder-status.js [--out <path>] [--ledger <path>]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = { out: null, ledger: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out' && argv[i + 1]) { opts.out = argv[i + 1]; i += 1; }
    else if (argv[i] === '--ledger' && argv[i + 1]) { opts.ledger = argv[i + 1]; i += 1; }
  }
  return opts;
}

function summarizeWorkPlan(mdText) {
  const rows = String(mdText || '').split('\n').filter((l) => /^\| WP-\d+ \|/.test(l));
  const counts = { total: rows.length, DONE: 0, IN_PROGRESS: 0, PARKED: 0, LANDED_PENDING_VERIFY: 0, READY: 0 };
  for (const r of rows) {
    const status = (r.split('|')[2] || '').trim();
    if (status.startsWith('DONE')) counts.DONE += 1;
    else if (status.startsWith('IN PROGRESS')) counts.IN_PROGRESS += 1;
    else if (status.startsWith('PARKED')) counts.PARKED += 1;
    else if (/landed/i.test(status)) counts.LANDED_PENDING_VERIFY += 1;
    else counts.READY += 1;
  }
  return counts;
}

function collectSnapshot(opts = {}) {
  const shelf = require(path.join(APP, 'src/commerce/public-shelf')).publicShelf();
  const reg = require(path.join(APP, 'src/site/module-registry-public')).registry();
  const umap = require(path.join(APP, 'backend/modules/universal-mcp-a2a-mesh'));
  const card = umap.getServerCard();
  const pkg = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
  const wpText = fs.readFileSync(path.join(ROOT, 'docs/agents/WORK_PLAN.md'), 'utf8');
  const wp = summarizeWorkPlan(wpText);

  let ledger = null;
  if (opts.ledger && fs.existsSync(opts.ledger)) {
    try { ledger = JSON.parse(fs.readFileSync(opts.ledger, 'utf8')); } catch (_) { ledger = null; }
  }

  return {
    generatedAt: new Date().toISOString(),
    shelfCount: shelf.length,
    moduleCounts: reg.moduleCounts,
    moduleTotal: reg.moduleTotal,
    mcp: {
      version: card.version,
      defaultProtocol: card.protocolVersion,
      tools: card.capabilities.tools,
      resources: card.capabilities.resources,
      prompts: card.capabilities.prompts,
    },
    testChainCount: pkg.scripts && pkg.scripts['test:chain']
      ? pkg.scripts['test:chain'].split('&&').length
      : 0,
    workPlan: wp,
    ledger: ledger && typeof ledger === 'object' ? ledger : null,
  };
}

function renderMarkdown(snap) {
  const rev = snap.ledger && Number.isFinite(Number(snap.ledger.revenueUsd))
    ? '$' + Number(snap.ledger.revenueUsd)
    : 'fără date (trece --ledger <file.json>)';
  const clients = snap.ledger && Number.isFinite(Number(snap.ledger.payingClients))
    ? String(snap.ledger.payingClients)
    : 'fără date (trece --ledger <file.json>)';
  const settled = snap.ledger && Number.isFinite(Number(snap.ledger.settledUsd))
    ? '$' + Number(snap.ledger.settledUsd)
    : 'fără date';
  const mc = snap.moduleCounts || {};
  const wp = snap.workPlan;

  return [
    '# Founder Status Dashboard (WP-093 — auto-generated)',
    '',
    `- **Generated at:** \`${snap.generatedAt}\` (zero manual numbers)`,
    `- **Catalog (` + '`publicShelf()`' + `):** **${snap.shelfCount}** SKU-uri`,
    `- **Module registry (${snap.moduleTotal} rows):** **${mc.live || 0}** live · **${mc.prototype || 0}** prototype · **${mc.dormant || 0}** dormant · **${mc.shim || 0}** shim`,
    `- **MCP live surface:** v${snap.mcp.version} · default \`${snap.mcp.defaultProtocol}\` · **${snap.mcp.tools}** tools · **${snap.mcp.resources}** resources · **${snap.mcp.prompts}** prompts`,
    `- **CI test chain:** **${snap.testChainCount}** chained suites`,
    '',
    '## Work Plan (`docs/agents/WORK_PLAN.md`)',
    '',
    '| Bucket | Count |',
    '|---|---|',
    `| Total | ${wp.total} |`,
    `| DONE | ${wp.DONE} |`,
    `| Landed (pending Finch verify) | ${wp.LANDED_PENDING_VERIFY} |`,
    `| IN PROGRESS | ${wp.IN_PROGRESS} |`,
    `| PARKED | ${wp.PARKED} |`,
    `| READY | ${wp.READY} |`,
    '',
    '## Commercial Ledger (optional `--ledger` input)',
    '',
    '| Metric | Value |',
    '|---|---|',
    `| Revenue collected | ${rev} |`,
    `| Paying clients | ${clients} |`,
    `| Settled to founder | ${settled} |`,
    '',
    '> Source rule: if no live ledger JSON is provided, commercial rows explicitly report `fără date` instead of inventing values.',
    '',
  ].join('\n');
}

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));
  const snap = collectSnapshot(opts);
  const md = renderMarkdown(snap);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(path.resolve(opts.out), md, 'utf8');
    console.log('founder-status written:', opts.out);
  } else {
    process.stdout.write(md);
  }
}

module.exports = { summarizeWorkPlan, collectSnapshot, renderMarkdown };
