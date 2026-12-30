'use strict';

// #1326 WP-005. Run only the WP-003 promotions in a disposable child.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

if (process.env.WAVE3_FIXTURE !== process.cwd()) {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wave3-'));
  try {
    const result = spawnSync(process.execPath, [__filename], {
      cwd, stdio: 'inherit', timeout: 40000,
      env: {
        WAVE3_FIXTURE: cwd, ZEUS_AUTONOMY_PAUSED: '1', ZEUS_CRONS_DISABLED: '1', DISABLE_SELF_MUTATION: '1',
        ENABLE_SELF_CONSTRUCTION: '0', SELF_CONSTRUCTION_APPLY: '0',
        UNICORN_RUNTIME_PROFILE: 'safe', ZEUS_STATE_DIR: cwd, SNM_STATE_DIR: cwd,
      },
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.signal || 'Wave 3 failed');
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
const report = require('../reports/wave3-cluster-e-reprobe-2026-12-26.json');
const targets = report.results.filter(row => row.verdict === 'PASS-F' && report.promoted.includes(row.module));
assert.equal(targets.length, 40);
const loaded = new Map();
const covered = new Set();
function load(name) {
  assert.ok(loaded.has(name), name);
  covered.add(name);
  return loaded.get(name);
}

// Only copied sources and inert fixtures resolve in this tree.
copy('engine-core');
copy('marketing-innovations/content-multichannel');
copy('zacc/util');
stub('node_modules/express', {});
stub('earn-then-lease', {
  rung: () => ({ lane: 'free', maxPromptUsdPerMillion: 0 }),
  isFreeRow: row => row.promptPerM === 0,
});
stub('../../src/frontier-engine', {
  openApiSpec: () => ({ info: { title: 'Fixture' }, paths: { '/health': { get: {} } } }),
});
fs.mkdirSync('data', { recursive: true });
for (const row of targets) copy(row.module.slice(0, -3));

const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (id, ...args) {
  if (/(^|\/)(mysql2|pg|electron)(\/|$)/.test(id)) deny(id)();
  return originalLoad.call(this, id, ...args);
};

function isolation() {
  const restore = [];
  function block(obj, key) {
    const original = obj[key];
    restore.push(() => { obj[key] = original; });
    obj[key] = deny(key);
  }
  try {
    for (const key of ['setTimeout', 'setInterval']) {
      block(global, key);
      block(require('node:timers'), key);
    }
    for (const key of ['writeFile', 'appendFile']) {
      block(fs, key);
      block(fs, key + 'Sync');
      block(fs.promises, key);
    }
    for (const row of targets) {
      const name = row.module.slice(0, -3);
      const file = path.join(modules, row.module);
      delete require.cache[file];
      loaded.set(name, require(file));
      assert.deepEqual(forbidden, [], name);
    }
  } finally {
    for (const undo of restore) undo();
  }
}

async function clusterE() {
  isolation();
  assert.equal(load('NeuralInterfaceAPI').interpret('recall city').key, 'city');
  const evaluator = load('adi-core/evaluator');
  const model = { meta: { tags: ['a', 'b'] } };
  assert.equal(evaluator.score(model, { healthy: true, status: 200 }), 88);
  assert.equal(evaluator.score(model, { healthy: false }), 0);
  const ledger = load('ai-cost-ledger');
  const price = ledger.pricePerMillion('gpt-4o');
  assert.ok(price > 0);
  assert.equal(ledger.estimateCost('gpt-4o', 500000).costUsd, price / 2);
  const crisis = load('ai-crisis-anticipator');
  const scenarios = crisis.getCrisisForecast();
  assert.equal(scenarios.length, 4);
  assert.ok(scenarios[0].id);
  assert.deepEqual(crisis.simulateImpact(scenarios[0].id), crisis.simulateImpact(scenarios[0].id));
  const dna = load('ai-dna-engine');
  const id = dna.ensureDna('sample@example.com').dna.id;
  assert.ok(id);
  assert.equal(dna.ensureDna('sample@example.com').dna.id, id);
  const ethics = load('ai-ethics');
  for (const decision of ['review', 'auto-approve loan']) {
    let result;
    ethics.audit({ body: { decision } }, { json(data) { result = data; } });
    assert.equal(result.compliant, decision === 'review');
  }
  const genome = load('ai-genome-engine');
  const product = genome.registerProduct({ sku: 'sample' });
  assert.equal(genome.getGenome(product.genomeId).genome.sku, 'sample');
  assert.equal(load('ai-provider-health')._keyConfigured('MISSING_KEY'), false);
  const semantic = load('ai-semantic-memory');
  await semantic.upsert('green tea', {}, 'tea');
  await semantic.upsert('orange juice', {}, 'juice');
  assert.equal((await semantic.search('green tea'))[0].id, 'tea');
  const db = load('ai_future_innovations/aiFutureDb');
  db.log('audit', { action: 'sample' });
  assert.equal(db.get('audit')[0].action, 'sample');
  const core = load('autonomous-intelligence-core');
  core.enqueue({ taskId: 't1', agentId: 'test', taskType: 'example' });
  assert.equal(core.dequeue('test').taskId, 't1');
  const fallback = load('chat-keyword-fallback');
  assert.equal(fallback.replyFor('').reply, fallback.DEFAULT_REPLY);
  assert.notEqual(fallback.replyFor('pricing').reply, fallback.DEFAULT_REPLY);
  const optimizer = load('cognitive-growth-optimizer');
  assert.ok(optimizer.selectVariant(Object.keys(optimizer.EXPERIMENTS_SCHEMA)[0]).ok);
  assert.equal(load('content-ai').generate('solar').topic, 'solar');
  const context = load('context-persistence');
  context.store('test', 'user', 'green tea');
  assert.equal(context.recall('test', 'tea')[0].content, 'green tea');
  const feedback = load('feedback-ai');
  feedback.addFeedback('user', 'faster', 'caching');
  assert.equal(feedback.prioritizeFeatures()[0], 'caching');
  assert.ok(Number.isFinite(load('frontierAI').score().score));
  const projection = load('future-state-ai').simulate({ traffic: 150, cost: 10, scaling: 3 });
  assert.equal(projection.projectedCost, 15);
  assert.equal(projection.recommendedScaling, 5);
  const growth = load('growth-brain');
  assert.ok(Number.isFinite(growth.think(growth.observe()).growthScore));
  const host = load('host-llm-fit');
  assert.equal(host.runtimeMb('llama:3b'), 2500);
  assert.equal(host.weightMb('llama:8b'), 4900);
  assert.deepEqual(load('innovations-50y/insight-rag').ask('').hits, []);
  assert.equal(load('integrations/auto-doc-semantic')._runOnce().count, 1);
  const deal = load('integrations/negotiation-chatbot');
  const { quote } = deal.negotiate({ sessionId: 'test', serviceId: 'sample', requestedDiscount: 0.9 });
  assert.ok(quote.discount > 0 && quote.discount <= 0.18);
  const writer = load('marketing-innovations/ai-copywriter');
  const opts = { topic: 'solar', product: 'solar' };
  const first = await writer.generate(opts);
  const second = await writer.generate(opts);
  assert.equal(second.cached, true);
  assert.equal(second.text, first.text);
  const fabric = load('memory-fabric-engine');
  fabric.add('short', { text: 'solar' });
  assert.equal(fabric.query('short', 'solar').length, 1);
  assert.equal(fabric.add('invalid', {}).ok, false);
  const lease = load('model-lease-os');
  lease.ingest([{ id: 'sample:free', pricing: { prompt: '0', completion: '0' } }]);
  assert.equal(lease.currentModelId(), 'sample:free');
  const swarm = load('neural-swarm-llm-cascade/index');
  assert.ok(swarm.scoreDeliverableQuality('').score < swarm.scoreDeliverableQuality('Detailed analysis. '.repeat(30)).score);
  const chat = load('omniscient-chatbot');
  assert.equal(chat.detectLang('Hello, how much does this cost?'), 'en');
  assert.equal(chat.detectLang('Bună ziua, cât costă?'), 'ro');
  const gate = load('public-ai-spend-gate');
  assert.equal(gate.hasAuth({ headers: {} }), false);
  assert.equal(gate.hasAuth({ headers: { authorization: 'Bearer fixture' } }), true);
  let status;
  await load('sovereignOpenAiProxy').handleChatCompletions({ body: {} }, {
    status(code) { status = code; return this; }, json() {},
  });
  assert.equal(status, 400);
  const best = { name: 'winner', signals: { value: 2 } };
  assert.equal(load('unicorn-super-intelligence').decide([{ signals: { value: 1 } }, best]).decision, 'winner');
  const memory = load('unicorn-super-intelligence/memory');
  memory.store('city', 'Paris');
  assert.equal(memory.recall('city')[0].value, 'Paris');
  assert.equal(Object.keys(load('unicorn-super-intelligence/personality').getTraits()).length, 6);
  const reasoning = load('unicorn-super-intelligence/reasoning');
  assert.match(reasoning.infer(['a', 'b'], 'goal').conclusion, /2 premise.*goal/);
  const skills = load('unicorn-super-intelligence/skills');
  skills.addSkill('sample');
  assert.ok(skills.listSkills().includes('sample'));
  const brain = load('unicornBrain');
  brain.forceTick();
  assert.equal(brain.getStatus().mainCycleCount, 1);
  const oracle = load('unicornOracle');
  assert.ok(oracle.forceTick().forced);
  assert.ok(Number.isFinite(oracle.getForecast().riskScore.current));
  const usi = load('usi-memory');
  usi.remember('city', 'Rome');
  assert.equal(usi.recall('city').value, 'Rome');
  assert.equal(load('usi-reasoning').rank(['a', 'longer']).ranked[0].text, 'longer');
  const { IdeaSynthesizer } = load('zacc/synthesizer');
  const ideas = new IdeaSynthesizer();
  const generated = ideas.synthesize(['Solar', 'Wind', 'Hydro'].map(label => ({ label, score: 0.8 })), 3);
  assert.equal(generated.length, 3);
  ideas.setStatus(generated[0].id, 'approved');
  assert.equal(ideas.byStatus('approved').length, 1);
  assert.equal(covered.size, targets.length);
  assert.deepEqual(forbidden, []);
}

clusterE().then(() => {
  console.log('Wave 3 Tier-1: 40 Cluster E modules checked');
  process.exit(0);
}).catch(error => {
  console.error(error);
  process.exit(1);
});
