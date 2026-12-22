'use strict';

// Local operator job. Run once per invocation under a non-overlapping scheduler.
const fs = require('node:fs/promises');
const path = require('node:path');
const land = require('./vertical-data-mcp');
const index = require('./ai-readiness-index');
const { digest, csv } = require('./public-source');

function changes(before, after) {
  const prior = new Map(before.rows.map(r => [r.host, r]));
  if (before.method !== after.method || prior.size !== after.rows.length ||
      after.rows.some(r => prior.get(r.host)?.checksTotal !== r.checksTotal ||
        prior.get(r.host)?.category !== r.category)) return null;
  return after.rows.map(r => {
    const old = prior.get(r.host);
    if (Date.parse(old.scannedAt) > Date.parse(r.scannedAt)) throw new Error('Regressed scan date.');
    return { host: r.host, previousScan: old.scannedAt, currentScan: r.scannedAt,
      previousScore: old.score, currentScore: r.score, changePoints: r.score - old.score,
      resolved: old.gapIds.filter(g => !r.gapIds.includes(g)),
      introduced: r.gapIds.filter(g => !old.gapIds.includes(g)) };
  });
}

async function saveIndex(root, cohort) {
  const { tier, hosts } = cohort;
  const report = await index.run({ hosts }, { tier, preview: false });
  const dir = path.join(root, 'aiwi-v1', digest(cohort));
  const latest = path.join(dir, 'latest');
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const from = await fs.readFile(latest, 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e;
  });
  const to = report.reportId;
  let diff;
  if (from) {
    if (!/^[a-f0-9]{64}$/.test(from)) throw new Error('Invalid baseline pointer.');
    const prior = JSON.parse(await fs.readFile(path.join(dir, from + '.json'), 'utf8'));
    if (digest(prior.rows) !== from) throw new Error('Invalid baseline.');
    if (from === to) return { to, status: 'unchanged' };
    diff = changes(prior, report);
  }
  async function write(file, value) {
    const temp = path.join(dir, file + '.' + process.pid + '.tmp');
    await fs.writeFile(temp, value, { mode: 0o600 });
    await fs.rename(temp, path.join(dir, file));
  }
  await write(to + '.json', JSON.stringify(report));
  await write(to + '.csv', report.csv);
  if (diff) await write(from + '-' + to + '.csv', csv(diff));
  await write('latest', to);
  return { from, to, status: diff ? 'compared' : from ? 'incomparable' : 'baseline' };
}

async function capture(config) {
  const root = process.env.ZEUS_STATE_DIR;
  const { organisations = [], cohorts = [] } = config || {};
  if (!root || !path.isAbsolute(root) || !Array.isArray(organisations) || !Array.isArray(cohorts) ||
      organisations.length + cohorts.length < 1 || organisations.length + cohorts.length > 10 ||
      organisations.some(n => !Number.isSafeInteger(n) || n < 1)) throw new Error('Invalid snapshot configuration.');
  const groups = cohorts.map(c => ({ tier: c?.tier, hosts: index.selection(c, c?.tier).hosts.sort() }));
  const jobs = [
    ...new Set(organisations),
    ...new Map(groups.map(c => [digest(c), c])).values(),
  ];
  const results = [];
  for (const job of jobs) {
    try {
      if (typeof job === 'number') {
        const { snapshot, count } = await land.run({ organisation: job }, { preview: false });
        results.push({ organisation: job, snapshot, count });
      } else results.push(await saveIndex(root, job));
    } catch { results.push({ failed: true, job: results.length + 1 }); }
  }
  return results;
}

if (require.main === module) {
  (async () => {
    const file = process.argv[2];
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > 65536) throw new Error();
    const results = await capture(JSON.parse(await fs.readFile(file, 'utf8')));
    console.log(JSON.stringify(results));
    if (results.some(r => r.failed)) process.exitCode = 1;
  })().catch(() => {
    console.error('Check ZEUS_STATE_DIR and the local snapshot JSON configuration.');
    process.exitCode = 2;
  });
}
module.exports = { capture, changes };
