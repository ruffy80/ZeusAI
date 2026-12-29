'use strict';

// #1201. Some modules persist relative to __dirname, others start timers on
// import. Run disposable copies in a child with no inherited service config.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Readable } = require('node:stream');

if (process.env.WAVE1_FIXTURE !== process.cwd()) {
  // WP-005 shares this test:chain entry, with its own disposable child.
  require('./wave3-tier1.js');
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wave1-'));
  try {
    const result = spawnSync(process.execPath, [__filename], {
      cwd, stdio: 'inherit', timeout: 40000,
      env: {
        WAVE1_FIXTURE: cwd, NODE_ENV: 'test', DISABLE_SELF_MUTATION: '1',
        ENABLE_SELF_CONSTRUCTION: '0', SELF_CONSTRUCTION_APPLY: '0',
        UNICORN_RUNTIME_PROFILE: 'safe', ZEUS_STATE_DIR: cwd, SNM_STATE_DIR: cwd,
      },
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.signal || 'Wave 1 failed');
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
  return;
}

// Fail closed if a fixture unexpectedly attempts network or process I/O.
const forbidden = [];
function deny(operation) {
  return () => {
    forbidden.push(operation);
    throw new Error('Unexpected ' + operation);
  };
}
require('node:net').Socket.prototype.connect = deny('network connection');
global.fetch = deny('fetch');
const child = require('node:child_process');
for (const method of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  child[method] = deny(method);
}

const modules = path.resolve('backend/modules');
function fixture(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}
function copy(name) {
  const file = path.join(modules, name + '.js');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '../backend/modules', name + '.js'), file);
  return file;
}
function stub(name, exports) {
  const file = path.join(modules, name + '.js');
  fixture(file, {});
  require.cache[file] = { loaded: true, exports };
}
const covered = new Set();
function load(name) {
  covered.add(name);
  return require(copy(name));
}

const domain = 'example.com';
const url = 'https://' + domain;
const score = { domain, public_slug: 'sample', score_total: 81, sub_scores: {} };
const hex = /^[a-f0-9]{64}$/;

async function clusterA() {
  const world = load('adi-core/world-scanner');
  fixture(world.LEARNED_FILE, { providers: [{ id: domain }] });
  assert.deepEqual(world.getLearned(), [{ id: domain }]);

  const index = load('ai-readiness-world-index');
  assert.equal(index.getDomainRecord('zeusai.pro').host, 'zeusai.pro');
  assert.equal(index.getDomainRecord(domain), null);

  const http = require('node:http');
  const request = http.request;
  try {
    http.request = (options, respond) => ({
      on() { return this; },
      end() { respond({ statusCode: options.path === '/api/tags' ? 200 : 404 }); },
    });
    assert.equal(await load('aposAuditEngine').checkOllama(), true);
  } finally {
    http.request = request;
  }

  fixture('data/blockchain-audit.json', [{ action: 'example' }]);
  assert.deepEqual(load('blockchain-audit').getChain(), [{ action: 'example' }]);
  const audit = load('innovations-50y/tamper-evident-audit');
  const first = audit.append({ domain });
  const second = audit.append({ domain, step: 2 });
  assert.equal(second.prev_hash, first.line_hash);
  assert.deepEqual(audit.verifyChain(), { ok: true, length: 2 });
  assert.equal(audit.verifyProof(audit.proof(first.id), audit.root().root), true);

  stub('node_modules/express', {});
  const market = load('market-scanner-engine').scan({ markets: [{ demand: 10, competition: 2 }] });
  assert.equal(market.opportunities[0].score, 5);
  const seo = load('marketing-innovations/seo-engine');
  assert.ok(seo.expandKeywords('solar').keywords.some(k => k.keyword === 'solar'));
  const page = load('marketing-innovations/programmatic-seo').buildPage({ category: 'Solar', baseUrl: url });
  assert.equal(page.url, url + '/services/solar');
  const verticals = load('programmatic-seo-engine').listVerticals();
  assert.ok(verticals.length && verticals.every(v => v.id && v.title));

  await scores();
  copy('engine-core');
  assert.ok(load('security-scanner').scan({ headers: {} }).findingCount > 0);
  const engine = load('seo-aeo-geo-singularity/index');
  const chunk = engine._createRagChunk('one', 'solar', 'solar energy', ['solar'], url);
  assert.equal(chunk.content, 'solar energy');
  assert.ok(chunk.approxTokens > 0);
  assert.equal(load('seo-optimizer').keywordDensity('solar panels', 'solar'), 50);
  const desk = load('seo-viral-desk').desk();
  assert.equal(desk.ok, true);
  assert.equal(desk.inventsVisitors, false);
  assert.match(load('surgical-audit-outreach').pickBanditVariant({}), /\S/);
  copy('zacc/util');
  const { MarketScanner } = load('zacc/scanner');
  const scanner = new MarketScanner();
  assert.equal(scanner.sourceCount(), 21);
  assert.equal((await scanner.scan(domain)).length, 15);
  autonomousCore();
  assert.equal(covered.size, 31);
}

async function scores() {
  stub('../../src/commerce/audit-scan', {
    fetchPublic: async () => ({ ok: true, status: 200, body: '<html><title>Example</title></html>' }),
  });
  const analyzer = load('score/analyzer');
  const report = await analyzer.analyze(url);
  assert.ok(Number.isFinite(report.score_total));
  assert.ok(Object.keys(report.sub_scores).length);
  assert.ok(Array.isArray(report.recommendations));
  assert.match(analyzer.reportHash(report), hex);
  assert.match(load('score/badge').badgeSvg(score), /81\/100/);
  assert.match(load('score/ogImage').cardSvg(score, url), /81\/100/);
  assert.match(load('score/render').ledgerPage([{ id: 'sample' }], 1), /href="\/ledger\/sample"/);

  // No price service, signing keys, contracts or database.
  stub('priceNegotiator', {});
  assert.deepEqual(await load('score/priceBridge').upgradePrices(domain),
    { ok: false, report: null, audit: null });
  stub('witness/contracts', { saveSigned: record => ({ contract: { id: record.domain } }) });
  assert.equal(load('score/witnessBridge').attach(score).url, '/witness/' + domain);
  stub('witness/signer', { publicKeyBase64: () => 'fixture' });
  const limit = load('score/rateLimit');
  const hash = limit.hashIp('192.0.2.1');
  assert.match(hash, hex);
  for (const used of [0, 3]) {
    const db = { prepare: () => ({ get: () => ({ n: used }) }) };
    assert.deepEqual(limit.allow(db, hash), { ok: used === 0, used, max: 3 });
  }
  stub('score/ledgerBridge', {});
  stub('score/snmBridge', {});
  assert.match(load('score/index').pack(score, {}).report_url, /\/score\/sample$/);
}

function autonomousCore() {
  const core = name => load('zeusAutonomousCore/' + name);
  assert.ok(core('ecosystemScanner').classify('healer.js').healing > 0);
  // Construct only. Never start workers or execute maintenance actions.
  const profit = core('profitMaximizer').createProfitMaximizer();
  const developer = core('selfDeveloper').createSelfDeveloper();
  const healer = core('selfHealer').createSelfHealer();
  const innovator = core('selfInnovator').createSelfInnovator();
  const bridge = core('siteSyncBridge').createSiteSyncBridge();
  assert.equal(developer.getStatus().queueDepth, 0);
  for (const instance of [profit, healer, innovator, bridge]) {
    assert.equal(instance.getStatus().running, false);
  }
  fs.mkdirSync('public');
  assert.equal(core('siteCompleter').detectStaticPath(process.cwd()), path.resolve('public'));
  fixture('sample/healer.js', {});
  assert.equal(core('index').scan({ roots: [path.resolve('sample')] }).moduleCount, 1);
}

async function clusterG() {
  const flags = load('FeatureFlagManager');
  for (const enabled of [true, false]) {
    flags.setFlag('fixture', enabled);
    assert.equal(flags.isEnabled('fixture'), enabled);
    assert.equal(flags.getAllFlags().fixture.enabled, enabled);
  }
  assert.equal((await load('TemporalDataProcessor').process(domain)).input, domain);
  const decision = load('ab-test-engine').evaluate({
    impression: { A: 10000, B: 10000 }, conversion: { A: 2, B: 5 },
  });
  assert.equal(decision.winner, 'B');
  assert.equal(decision.promoted, false);
  const experiment = load('ab-testing');
  const input = { action: 'assign', experiment: 'sample', subjectId: domain };
  const { result } = await experiment.process(input);
  assert.ok(['control', 'treatment'].includes(result.variant));
  assert.deepEqual((await experiment.process(input)).result, result);
  assert.equal(load('analytics').analyze({ events: [2, 4] }).overall.avg, 3);

  const req = Object.assign(Readable.from([Buffer.from('{}')]), { method: 'POST', url: '/api/csp-report' });
  let status;
  const res = { writeHead(code) { status = code; }, end() {} };
  assert.equal(await load('improvements-pack/csp-report').handle(req, res), true);
  assert.equal(status, 204);
  const tracking = load('integrations/ab-test-engine');
  assert.equal(tracking.trackImpression('sample', 'A').impressions, 1);
  assert.equal(tracking.trackConversion('sample', 'A').conversions, 1);
  const kpi = load('kpi-analytics');
  assert.equal(kpi.increment('fixture', 7), 7);
  assert.equal(kpi.get('fixture'), 7);
  fs.mkdirSync('logs');
  fs.writeFileSync('logs/sample.log', 'ERROR fixture failure');
  assert.equal((await load('log-monitor').run()).stats.errorCount, 1);
  assert.equal(load('performance-monitor').latencyStats([30, 10, 20]).p50, 20);
  stub('../lib/settlements', { resolveCommerceDir: () => process.cwd() });
  assert.deepEqual(load('reality-metrics')._leadStats(), { total: 0, last24h: 0 });
  assert.ok(Number.isFinite((await load('resource-monitor').run()).metrics.memFreeMB));

  // Upgraded temporalDataSovereignty now persists and returns custom policies.
  const temporal = load('sovereign_innovations/temporalDataSovereignty');
  const standard = temporal.setPolicy('fixture', 'standard', 'default');
  assert.equal(temporal.getPolicy(standard.dataId).policy, standard.policy);
  const saved = temporal.setPolicy('fixture', domain, 'private');
  assert.equal(saved.policy, 'private');
  assert.equal(saved.dataId, domain);
  const read = temporal.getPolicy(saved.dataId);
  assert.equal(read.dataId, domain);
  assert.equal(read.policy, 'private');

  stub('tenant-manager', { listTenants: () => [{ id: domain, status: 'active', plan: 'test' }] });
  assert.equal(load('tenant-analytics').getGlobalDashboard().summary.activeTenants, 1);
  assert.equal(covered.size, 45);
  assert.deepEqual(forbidden, []);
}

clusterA().then(clusterG).then(() => {
  console.log('Wave 1 Tier-1: 31 Cluster A + 14 Cluster G modules checked');
  process.exit(0);
}).catch(error => {
  console.error(error);
  process.exit(1);
});
