'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('no synchronous busy-spin loops remain in transactional-email.js or commerce-bond-loop-os.js', () => {
    const tx = fs.readFileSync(path.join(ROOT, 'src/commerce/transactional-email.js'), 'utf8');
    assert.ok(!/while\s*\(\s*Date\.now\(\)\s*</.test(tx), 'transactional-email.js must not busy-spin');
    assert.ok(tx.includes('async function _withQuotaLock'), '_withQuotaLock must be async');
    assert.ok(tx.includes('await fs.promises.mkdir(lock)'), '_withQuotaLock must use fs.promises');

    const cblos = fs.readFileSync(path.join(ROOT, 'backend/modules/commerce-bond-loop-os.js'), 'utf8');
    assert.ok(!/while\s*\(\s*Date\.now\(\)\s*</.test(cblos), 'commerce-bond-loop-os.js must not busy-spin');
    assert.ok(!cblos.includes('_sleepMs'), '_sleepMs busy-spin helper must be removed');
    assert.ok(cblos.includes('setTimeout(() => { _withBeatsLock'), 'contended lock must yield via setTimeout');
  });

  await check('backend/email.js replayOutbox uses async fs.promises and atomic temp+rename', async () => {
    const emailSrc = fs.readFileSync(path.join(ROOT, 'backend/email.js'), 'utf8');
    assert.ok(emailSrc.includes('_fs.promises.readFile(outboxFile'), 'replayOutbox must read asynchronously');
    assert.ok(emailSrc.includes('_fs.promises.rename(tmpOut, outboxFile)'), 'replayOutbox must write atomically');

    let emailMod = null;
    try {
      emailMod = require('../backend/email');
    } catch (e) {
      if (e && e.code === 'MODULE_NOT_FOUND' && /nodemailer/.test(String(e.message))) {
        console.log('  (skipping live replayOutbox call locally — nodemailer not installed; runs in CI)');
        return;
      }
      throw e;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-outbox-async-'));
    try {
      const outbox = path.join(tmp, 'email.jsonl');
      const row = { to: 'buyer@example.com', subject: 'Test', text: 'hi', at: new Date().toISOString(), retries: 0 };
      fs.writeFileSync(outbox, JSON.stringify(row) + '\n', 'utf8');
      const sent = [];
      const res = await emailMod.replayOutbox({
        outboxFile: outbox,
        sendFn: async (m) => { sent.push(m); return { ok: true, messageId: 'm1' }; },
      });
      assert.strictEqual(res.ok, true);
      assert.strictEqual(res.replayed, 1);
      assert.strictEqual(res.remaining, 0);
      assert.strictEqual(sent.length, 1);
      assert.strictEqual(fs.readFileSync(outbox, 'utf8'), '');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('unicornSelfHealer healerCore caches unchanged files by (size, mtimeMs)', () => {
    const healer = require('../backend/modules/unicornSelfHealer');
    try {
      healer.moduleScanner();
      healer.healerCore(); // warm cache

      let reads = 0;
      const origRead = fs.readFileSync;
      fs.readFileSync = function patched(...args) {
        if (typeof args[0] === 'string' && args[0].includes(`${path.sep}backend${path.sep}modules${path.sep}`) && args[0].endsWith('.js')) {
          reads += 1;
        }
        return origRead.apply(fs, args);
      };
      try {
        healer.healerCore();
      } finally {
        fs.readFileSync = origRead;
      }
      assert.strictEqual(reads, 0, `expected 0 re-reads on unchanged modules, got ${reads}`);
    } finally {
      if (typeof healer.stop === 'function') healer.stop();
    }
  });

  await check('sovereign-commerce boot hydration streams orders/exceptions in 64 KB chunks', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/site/sovereign-commerce.js'), 'utf8');
    assert.ok(src.includes('function _forEachJsonlLineSync'), 'missing chunked JSONL reader');
    assert.ok(!src.includes('fs.readFileSync(ORDERS_FILE'), 'must not whole-file read ORDERS_FILE');
    assert.ok(!src.includes('fs.readFileSync(EXCEPTIONS_FILE'), 'must not whole-file read EXCEPTIONS_FILE');
  });

  await check('unicornSovereignty & autonomy-spine memoize verifyChain by (size, mtimeMs)', () => {
    const sov = fs.readFileSync(path.join(ROOT, 'backend/modules/unicornSovereignty.js'), 'utf8');
    assert.ok(sov.includes('_verifyChainCache'), 'unicornSovereignty must memoize verifyChain');
    const spine = fs.readFileSync(path.join(ROOT, 'backend/modules/autonomy-spine.js'), 'utf8');
    assert.ok(spine.includes('this._verifyCache'), 'autonomy-spine must memoize verifyChain');
  });

  console.log(`✅ no-sync-busy-spins: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
