'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const xray = require('../backend/lib/event-loop-xray');
const { createBridge } = require('../src/autonomy/resident-bridge');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zero timers/handles, not armed, zero fs patching on plain import', () => {
    const modPath = path.resolve(__dirname, '../backend/lib/event-loop-xray.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `const x = require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ armed: x.getStatus().armed, handles: n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    const parsed = JSON.parse(out.split(/\r?\n/).pop());
    assert.strictEqual(parsed.armed, false);
    assert.strictEqual(parsed.handles, 0);
  });

  await check('arm() attributes slow sync fs calls with caller frame, sanitized target, and remediation hint; disarm() restores cleanly', () => {
    xray.reset();
    const origReadFileSync = fs.readFileSync;
    const fakeFs = {
      readFileSync() {
        const end = process.hrtime.bigint() + BigInt(12 * 1e6); // 12ms synthetic slow read
        while (process.hrtime.bigint() < end) { /* measure in isolated test stub */ }
        return 'ok';
      },
    };
    xray.arm({ slowMs: 5, fsModule: fakeFs });
    try {
      const val = fakeFs.readFileSync('/secret/home/dir/data/audits.jsonl', 'utf8');
      assert.strictEqual(val, 'ok');
      const st = xray.getStatus();
      assert.strictEqual(st.armed, true);
      assert.strictEqual(st.totalSlowCalls, 1);
      assert.strictEqual(st.topCulprits.length, 1);
      const c = st.topCulprits[0];
      assert.strictEqual(c.api, 'readFileSync');
      assert.strictEqual(c.target, 'data/audits.jsonl', 'must sanitize absolute prefix');
      assert.ok(c.caller.includes('event-loop-xray.test.js'), `expected caller frame, got ${c.caller}`);
      assert.ok(c.suggestedFix.includes('jsonl-store.js'));
      assert.ok(!c.target.includes('/secret/'));
    } finally {
      xray.disarm();
    }
    assert.strictEqual(xray.getStatus().armed, false);
    assert.strictEqual(fs.readFileSync, origReadFileSync);
  });

  await check('formatBridgeEvent honestly reports cpu_or_external_wait when zero slow fs calls occurred', () => {
    xray.reset();
    const evt = xray.formatBridgeEvent({ lagMs: 2500, lagP95Ms: 2450, thresholdMs: 400, windowMs: 300_000 });
    assert.strictEqual(evt.source, 'never-down-kernel');
    assert.strictEqual(evt.type, 'event_loop_lag');
    assert.strictEqual(evt.severity, 'warn');
    assert.strictEqual(evt.evidence.rootCauseClass, 'cpu_or_external_wait');
    assert.strictEqual(evt.evidence.autoMutated, false);
    assert.deepStrictEqual(evt.evidence.topCulprits, []);
  });

  await check('WP-106 end-to-end: emitBridgeLagEvent writes inbox.jsonl with cooldown and resident-bridge drains it into queue.jsonl + digest.md', async () => {
    xray.reset();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-xray-bridge-'));
    try {
      const inboxFile = path.join(tmp, 'inbox.jsonl');
      const nowMs = Date.parse('2026-12-31T15:00:00Z');
      const r1 = await xray.emitBridgeLagEvent({
        inboxFile, lagMs: 3100, lagP95Ms: 3200, thresholdMs: 400, windowMs: 300_000, nowMs,
      });
      assert.strictEqual(r1.ok, true);
      assert.strictEqual(r1.emitted, true);
      assert.strictEqual(r1.event.severity, 'critical');

      // Second call within 15m cooldown is skipped.
      const r2 = await xray.emitBridgeLagEvent({
        inboxFile, lagMs: 2800, lagP95Ms: 2900, thresholdMs: 400, windowMs: 300_000, nowMs: nowMs + 60_000,
      });
      assert.strictEqual(r2.skipped, 'cooldown');

      const bridge = createBridge({
        dir: tmp,
        baseUrl: 'https://fixture.invalid',
        now: () => nowMs + 1000,
        tickDirs: {},
        tickLogs: {},
        env: {},
        fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{"ok":true}' }),
      });
      const polled = await bridge.pollOnce();
      const lagEvents = polled.events.filter((e) => e.type === 'event_loop_lag');
      assert.strictEqual(lagEvents.length, 1, 'BRIDGE must drain exactly 1 event_loop_lag event');
      assert.strictEqual(lagEvents[0].source, 'module:never-down-kernel');
      const digestMd = fs.readFileSync(path.join(tmp, 'digest.md'), 'utf8');
      assert.ok(digestMd.includes('event_loop_lag'), 'digest.md must surface event_loop_lag');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('never-down-kernel exposes xray status and neverKill remains true', () => {
    const ndk = require('../backend/modules/never-down-kernel');
    const st = ndk.getStatus();
    assert.strictEqual(st.neverKill, true);
    assert.ok(st.xray && st.xray.protocol === 'LOOPGUARD-XRAY/1.0');
  });

  await check('unicornGuardian appendLedger caches guardian-ledger.json by (size, mtimeMs)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-ug-cache-'));
    const ledgerPath = path.join(tmp, 'guardian-ledger.json');
    process.env.UNICORN_GUARDIAN_DATA_DIR = tmp;
    process.env.UNICORN_GUARDIAN_LEDGER_PATH = ledgerPath;
    try {
      const ug = require('../backend/modules/unicornGuardian');
      ug.intelligenceHub.decide({ probe: 1 }); // warm cache
      let reads = 0;
      const origRead = fs.readFileSync;
      fs.readFileSync = function patched(...args) {
        if (args[0] === ledgerPath) reads += 1;
        return origRead.apply(fs, args);
      };
      try {
        ug.intelligenceHub.decide({ probe: 2 });
      } finally {
        fs.readFileSync = origRead;
      }
      assert.strictEqual(reads, 0, `expected 0 redundant reads on cached guardian ledger, got ${reads}`);
    } finally {
      delete process.env.UNICORN_GUARDIAN_DATA_DIR;
      delete process.env.UNICORN_GUARDIAN_LEDGER_PATH;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  console.log(`✅ event-loop-xray: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
