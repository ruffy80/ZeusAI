'use strict';

/**
 * BRIDGE/1.0 fixture test.
 *
 * Simulates, against injected fakes (no network, no production state):
 *  1. a NEW guardian alert appearing on the second poll, and
 *  2. a MISSED automation tick (MONSCHED runs log 10h old),
 * and proves both land in the hash-chained queue and in the digest.
 * Also proves: first-poll baseline alert is recorded once (no duplicate
 * on re-poll), the counter-divergence detector fires (llms.txt claims 27,
 * live MCP reports 28), a module inbox event is drained into the queue,
 * and the kill-switch makes pollOnce a no-op.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createBridge } = require(path.join(__dirname, '..', 'src', 'autonomy', 'resident-bridge'));

function jsonRes(status, obj) {
  return {
    status,
    text: async () => (typeof obj === 'string' ? obj : JSON.stringify(obj)),
    json: async () => (typeof obj === 'string' ? JSON.parse(obj) : obj),
  };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'resident-bridge-test-'));
  const bridgeDir = path.join(tmp, 'bridge');
  const tickRoot = path.join(tmp, 'ticks');
  const nowMs = Date.parse('2026-12-25T10:00:00.000Z');

  // Tick fixtures: MONSCHED stale (10h, entry AND mtime backdated),
  // DFYWATCH fresh+ok, CITRUN stale entry but a FRESH cron log — the tick
  // ran on schedule and simply had no work, so it must NOT be flagged.
  const monschedDir = path.join(tickRoot, 'monitor-scheduler');
  const dfyDir = path.join(tickRoot, 'dfy-watcher');
  const citrunDir = path.join(tickRoot, 'citation-runner');
  fs.mkdirSync(monschedDir, { recursive: true });
  fs.mkdirSync(dfyDir, { recursive: true });
  fs.mkdirSync(citrunDir, { recursive: true });
  const staleRuns = path.join(monschedDir, 'runs.jsonl');
  fs.writeFileSync(staleRuns,
    JSON.stringify({ ranAt: new Date(nowMs - 10 * 3600 * 1000).toISOString(), ok: true, failed: 0 }) + '\n');
  const staleDate = new Date(nowMs - 10 * 3600 * 1000);
  fs.utimesSync(staleRuns, staleDate, staleDate);
  fs.writeFileSync(path.join(dfyDir, 'runs.jsonl'),
    JSON.stringify({ ranAt: new Date(nowMs - 3600 * 1000).toISOString(), ok: true, failed: 0 }) + '\n');
  const citrunRuns = path.join(citrunDir, 'runs.jsonl');
  fs.writeFileSync(citrunRuns,
    JSON.stringify({ ranAt: new Date(nowMs - 10 * 3600 * 1000).toISOString(), ok: true, failed: 0 }) + '\n');
  fs.utimesSync(citrunRuns, staleDate, staleDate);
  const citrunLog = path.join(tickRoot, 'unicorn-citation-runner.log');
  fs.writeFileSync(citrunLog, JSON.stringify({ at: new Date(nowMs - 1800 * 1000).toISOString(), runs: 0, failed: 0 }) + '\n');

  let pollCount = 0;
  const fetchImpl = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/api/health')) return jsonRes(200, { ok: true, buildSha: 'build-aaa' });
    if (u.endsWith('/api/autonomy/dashboard')) {
      return jsonRes(200, { revenue: { ordersPaid: 0, ordersDelivered: 0 }, health: { guardian: { status: 'alert', rulesFired: ['stuck_payment'] } } });
    }
    if (u.endsWith('/api/autonomy/guardian/status')) {
      // Live shape (verified 2026-12-25): status + rulesFired, no alerts[].
      pollCount += 1;
      const rulesFired = ['stuck_payment'];
      if (pollCount >= 2) rulesFired.push('fresh_rule');
      return jsonRes(200, { service: 'zeus.revenue_guardian', status: 'alert', rulesFired });
    }
    if (u.endsWith('/api/autonomy/heartbeat')) return jsonRes(200, { ts: new Date(nowMs).toISOString() });
    if (u.endsWith('/llms.txt')) return jsonRes(200, 'ZeusAI — 27 Live MCP Tools, 77 services');
    if (u.endsWith('/api/mcp')) {
      return jsonRes(200, { jsonrpc: '2.0', id: 1, result: { tools: Array.from({ length: 28 }, (_, i) => ({ name: 'tool_' + i })) } });
    }
    throw new Error('unexpected fetch: ' + u);
  };

  const bridge = createBridge({
    dir: bridgeDir,
    baseUrl: 'https://fixture.invalid',
    fetchImpl,
    now: () => nowMs,
    tickDirs: { MONSCHED: monschedDir, DFYWATCH: dfyDir, CITRUN: citrunDir },
    tickLogs: { CITRUN: citrunLog },
    env: {},
  });

  // Module inbox drop before the first poll.
  fs.mkdirSync(bridgeDir, { recursive: true });
  fs.appendFileSync(path.join(bridgeDir, 'inbox.jsonl'),
    JSON.stringify({ source: 'fixture-module', type: 'module_note', severity: 'info', summary: 'fixture module event' }) + '\n');

  // Poll 1: baseline alert + missed tick + divergence + inbox event.
  const r1 = await bridge.pollOnce();
  const types1 = r1.events.map((e) => e.type);
  assert.ok(types1.includes('guardian_alert_new'), 'poll1: baseline guardian alert recorded');
  assert.ok(types1.includes('tick_missed'), 'poll1: missed MONSCHED tick detected');
  assert.ok(types1.includes('counter_divergence'), 'poll1: 27 claimed vs 28 live divergence detected');
  assert.ok(types1.includes('module_note'), 'poll1: module inbox event drained');
  assert.ok(!r1.events.some((e) => e.type === 'tick_missed' && /DFYWATCH/.test(e.summary)),
    'poll1: fresh DFYWATCH tick not flagged');
  assert.ok(!r1.events.some((e) => e.type === 'tick_missed' && /CITRUN/.test(e.summary)),
    'poll1: CITRUN with fresh cron log not flagged despite stale runs entry');

  // Poll 2: the NEW guardian alert must appear exactly once.
  const r2 = await bridge.pollOnce();
  const fresh = r2.events.filter((e) => e.type === 'guardian_alert_new');
  assert.strictEqual(fresh.length, 1, 'poll2: exactly one new guardian alert event');
  assert.ok(/fresh_rule/.test(fresh[0].summary), 'poll2: new alert is the fresh one');

  // Queue integrity + contents.
  const chain = bridge.verifyChain();
  assert.ok(chain.ok, 'queue hash chain verifies');
  const all = bridge.readQueueTail(100);
  assert.ok(all.some((e) => e.type === 'guardian_alert_new' && /fresh_rule/.test(e.summary)),
    'queue contains the simulated new guardian alert');
  assert.ok(all.some((e) => e.type === 'tick_missed' && /MONSCHED/.test(e.summary)),
    'queue contains the simulated missed tick');

  // Digest contains both fixture events.
  const digestMd = fs.readFileSync(path.join(bridgeDir, 'digest.md'), 'utf8');
  assert.ok(digestMd.includes('guardian_alert_new'), 'digest.md mentions guardian_alert_new');
  assert.ok(digestMd.includes('tick_missed'), 'digest.md mentions tick_missed');
  const digestJson = JSON.parse(fs.readFileSync(path.join(bridgeDir, 'digest.json'), 'utf8'));
  assert.strictEqual(digestJson.protocol, 'BRIDGE/1.0');
  assert.ok(digestJson.last24h.total >= all.length - 1, 'digest counts recent events');

  // Kill-switch: paused bridge is a no-op.
  const pausedBridge = createBridge({
    dir: path.join(tmp, 'bridge-paused'),
    baseUrl: 'https://fixture.invalid',
    fetchImpl,
    now: () => nowMs,
    tickDirs: { MONSCHED: monschedDir },
    env: { ZEUS_AUTONOMY_PAUSED: '1' },
  });
  const rp = await pausedBridge.pollOnce();
  assert.strictEqual(rp.skipped, 'paused', 'kill-switch pauses the bridge');
  assert.ok(!fs.existsSync(path.join(tmp, 'bridge-paused', 'queue.jsonl')),
    'paused bridge writes no queue');

  console.log('resident-bridge.test.js OK — guardian alert + missed tick in queue and digest; chain verified; kill-switch respected');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
