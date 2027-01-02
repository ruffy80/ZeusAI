#!/usr/bin/env node
'use strict';

/**
 * Direct-outreach tick — run by the scheduled lane (WP-174 ·
 * DIRECT-OUTREACH/1.0, owner decision 2027-01-02).
 *
 *   node scripts/direct-outreach-tick.js [--dry-run] [--max-sends 10]
 *       [--segment-size 3] [--seeds <path>] [--show-bodies]
 *   node scripts/direct-outreach-tick.js --record-outcome
 *       --domain <d> --email <e> --outcome replied|bounced|opt_out|converted
 *
 * Default mode is --dry-run: discovery -> gates -> scan -> composed
 * offers, with NOTHING written and NOTHING sent. A live run sends
 * through the module's injected sender under the per-run cap; the
 * scheduled Gmail session drives the same reserve -> send -> mark
 * primitives from src/commerce/direct-outreach.js and folds replies,
 * bounces and opt-outs back with --record-outcome.
 * Exit code is 0 even when the kill switch or a guard skips the
 * cycle; skips and blocks are reported honestly in the JSON summary.
 */

const fs = require('fs');
const path = require('path');

function argValue(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : null;
}

function parsePositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

async function main() {
  const lane = require(path.join(__dirname, '..', 'src', 'commerce', 'direct-outreach'));
  const argv = process.argv.slice(2);

  if (argv.includes('--record-outcome')) {
    const res = lane.recordOutcome({
      domain: argValue(argv, '--domain'),
      email: argValue(argv, '--email'),
      outcome: argValue(argv, '--outcome'),
      note: argValue(argv, '--note'),
    });
    console.log(JSON.stringify({ protocol: lane.PROTOCOL, workPlanItem: lane.WORK_PLAN_ITEM, ...res }, null, 2));
    return;
  }

  const dryRun = argv.includes('--dry-run') || !argv.includes('--live');
  const seedsPath = argValue(argv, '--seeds');
  const deps = {};
  if (seedsPath) deps.readSeeds = () => lane.defaultReadSeeds(seedsPath);

  let candidates;
  const candidatesPath = argValue(argv, '--candidates');
  if (candidatesPath) {
    candidates = JSON.parse(fs.readFileSync(candidatesPath, 'utf8'));
  }

  const result = await lane.runDirectOutreachCycle({
    dryRun,
    candidates,
    maxSends: parsePositiveInt(argValue(argv, '--max-sends'), lane.DEFAULT_MAX_SENDS_PER_RUN),
    segmentSize: parsePositiveInt(argValue(argv, '--segment-size'), lane.DEFAULT_SEGMENT_SIZE),
    transport: 'gmail_session',
  }, deps);

  const out = { ...result };
  if (!argv.includes('--show-bodies')) {
    out.composed = (result.composed || []).map(({ text, ...rest }) => ({ ...rest, bodyChars: text ? text.length : 0 }));
  }
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error('[direct-outreach-tick]', err && err.message);
  process.exit(1);
});
