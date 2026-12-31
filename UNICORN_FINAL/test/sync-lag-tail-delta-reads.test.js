'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-lag-tail-delta-'));
process.env.ACME_DATA_DIR = tmp;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const spine = require('../backend/modules/autonomy-spine');
const acme = require('../backend/modules/autonomous-client-magnet');

function main() {
  let passed = 0;
  function check(name, fn) {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  check('autonomy-spine _readTailLine reads O(1) trailing chunk on >200 KB ledger', () => {
    const ledger = path.join(tmp, 'big-spine.jsonl');
    const chunks = [];
    for (let i = 1; i <= 400; i += 1) {
      chunks.push(JSON.stringify({ seq: i, payloadHash: 'h' + i, pad: 'x'.repeat(500) }));
    }
    fs.writeFileSync(ledger, chunks.join('\n') + '\n', 'utf8');
    assert.ok(fs.statSync(ledger).size > 200_000);

    let bytesRequested = 0;
    const origReadSync = fs.readSync;
    fs.readSync = function patched(fd, buf, offset, length, position) {
      bytesRequested += length;
      return origReadSync.call(fs, fd, buf, offset, length, position);
    };
    let tail;
    try {
      tail = spine._readTailLine(ledger);
    } finally {
      fs.readSync = origReadSync;
    }
    const parsed = JSON.parse(tail);
    assert.strictEqual(parsed.seq, 400);
    assert.strictEqual(parsed.payloadHash, 'h400');
    assert.ok(bytesRequested <= 16_384, `expected <= 16 KB tail read, got ${bytesRequested}`);
  });

  check('autonomy-spine _readTailLine expands cleanly when last line exceeds 16 KB', () => {
    const ledger = path.join(tmp, 'wide-line.jsonl');
    const wide = JSON.stringify({ seq: 9, payloadHash: 'wide9', blob: 'z'.repeat(24_000) });
    fs.writeFileSync(ledger, '{"seq":1,"payloadHash":"h1"}\n' + wide + '\n', 'utf8');
    const parsed = JSON.parse(spine._readTailLine(ledger));
    assert.strictEqual(parsed.seq, 9);
    assert.strictEqual(parsed.payloadHash, 'wide9');
    assert.strictEqual(parsed.blob.length, 24_000);
  });

  check('ACME _syncAuditsFromDisk reads only appended bytes, buffers split UTF-8, and resets on truncate', () => {
    const auditsFile = path.join(tmp, 'audits.jsonl');
    const first = JSON.stringify({ host: 'one.example', score: 70, note: 'init' }) + '\n';
    const filler = JSON.stringify({ host: 'fill.example', score: 60, note: 'a'.repeat(50_000) }) + '\n';
    fs.writeFileSync(auditsFile, first + filler, 'utf8');
    acme._syncAuditsFromDisk();
    assert.strictEqual(acme.recentAudits.get('one.example').score, 70);

    // No-change sync reads zero bytes.
    let deltaBytes = 0;
    const origReadSync = fs.readSync;
    fs.readSync = function patched(fd, buf, offset, length, position) {
      deltaBytes += length;
      return origReadSync.call(fs, fd, buf, offset, length, position);
    };
    try {
      acme._syncAuditsFromDisk();
      assert.strictEqual(deltaBytes, 0);

      // Append a single line with multi-byte UTF-8 split across two writes.
      const lineBuf = Buffer.from(JSON.stringify({ host: 'two.example', score: 91, note: 'café' }) + '\n', 'utf8');
      const splitIdx = lineBuf.indexOf(0xc3) + 1;
      fs.appendFileSync(auditsFile, lineBuf.subarray(0, splitIdx));
      acme._syncAuditsFromDisk();
      assert.strictEqual(acme.recentAudits.has('two.example'), false, 'incomplete line stays buffered');

      fs.appendFileSync(auditsFile, lineBuf.subarray(splitIdx));
      acme._syncAuditsFromDisk();
      assert.strictEqual(acme.recentAudits.get('two.example').score, 91);
      assert.strictEqual(acme.recentAudits.get('two.example').note, 'café');
      assert.ok(deltaBytes < 1024, `expected small delta read, got ${deltaBytes} bytes`);
    } finally {
      fs.readSync = origReadSync;
    }

    // Truncation / rotation resets map cleanly.
    fs.writeFileSync(auditsFile, JSON.stringify({ host: 'fresh.example', score: 88 }) + '\n', 'utf8');
    acme._syncAuditsFromDisk();
    assert.strictEqual(acme.recentAudits.has('one.example'), false);
    assert.strictEqual(acme.recentAudits.get('fresh.example').score, 88);
  });

  console.log(`✅ sync-lag-tail-delta-reads: ${passed} tests passed`);
}

main();
