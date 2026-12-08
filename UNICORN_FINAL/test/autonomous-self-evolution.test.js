'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

const gaes = require('../scripts/autonomous-evolution-agent');

test('GAES/1.0 Constitutional Firewall strictly blocks payment, secret, auth & deploy paths', () => {
  const forbidden = [
    '.env',
    'UNICORN_FINAL/.env.production',
    'UNICORN_FINAL/src/site/sovereign-commerce.js',
    'UNICORN_FINAL/src/commerce/alt-rails-os.js',
    'UNICORN_FINAL/backend/modules/paymentGateway.js',
    'UNICORN_FINAL/backend/modules/billing-engine.js',
    '.github/workflows/deploy.yml',
    'UNICORN_FINAL/scripts/autonomous-evolution-agent.js',
    '../outside/repo.js',
  ];
  for (const p of forbidden) {
    const res = gaes.isPathAllowedForEvolution(p);
    assert.equal(res.allowed, false, `Expected ${p} to be blocked`);
  }

  const allowed = [
    'UNICORN_FINAL/data/evolution/receipts.jsonl',
    'UNICORN_FINAL/backend/modules/academy/lessons.js',
  ];
  const batch = gaes.validateProposedDiffPaths(allowed);
  assert.equal(batch.ok, true);
  assert.equal(batch.blocked.length, 0);
});

test('GAES/1.0 appends tamper-evident SHA-256 hash-chained evolution receipts', () => {
  const tmpFile = path.join(os.tmpdir(), `gaes-receipts-${Date.now()}.jsonl`);
  try {
    const r1 = gaes.appendEvolutionReceipt({ action: 'cycle_1', findings: [] }, tmpFile);
    assert.equal(r1.prevHash, 'GENESIS_GAES_1_0');
    assert.match(r1.receiptHash, /^[a-f0-9]{64}$/);

    const r2 = gaes.appendEvolutionReceipt({ action: 'cycle_2', findings: [] }, tmpFile);
    assert.equal(r2.prevHash, r1.receiptHash);
    assert.notEqual(r2.receiptHash, r1.receiptHash);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_) {}
  }
});

test('GAES/1.0 dry-run evolution cycle executes cleanly with zero side effects', async () => {
  const res = await gaes.runEvolutionCycle({ dryRun: true, skipPreflight: true });
  assert.equal(res.ok, true);
  assert.equal(res.summary.protocol, 'GAES/1.0');
  assert.equal(res.summary.action, 'healthy_no_mutation_needed');
  assert.match(res.receipt.receiptHash, /^[a-f0-9]{64}$/);
});
