'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  // 1. CITRUN/1.0 (citation-runner.js) COST-CAP/1.0 enforcement
  await check('citation-runner.js enforces COST-CAP/1.0 fail-closed and records usage when allowed', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'citrun-costcap-'));
    const prevDir = process.env.CITATION_RUNNER_DIR;
    process.env.CITATION_RUNNER_DIR = tmp;
    try {
      const modPath = require.resolve('../src/commerce/citation-runner');
      delete require.cache[modPath];
      const runner = require('../src/commerce/citation-runner');

      const enrolled = runner.enroll({
        serviceId: 'instant-citation-monitor-starter',
        orderId: 'CAP-TEST-CIT-1',
        domain: 'example.com',
        email: 'buyer@example.com',
      });
      assert.ok(enrolled && enrolled.enrollmentId);

      // Over-cap -> must NOT scan, render, or send email
      let scanned = false;
      const blocked = await runner.runDue({
        force: true,
        nowMs: Date.UTC(2027, 0, 1),
        deps: {
          scan: async () => { scanned = true; return { ok: true }; },
          getAudit: () => null,
          fetchText: async () => ({ ok: false, reason: 'skip' }),
          renderReport: () => 'report',
          sendMail: async () => ({ ok: true }),
          costGuardDeps: { getMonthlySpendUsd: () => 999 },
        },
      });
      assert.strictEqual(scanned, false, 'scan must not run when over cost cap');
      assert.strictEqual(blocked.length, 1);
      assert.strictEqual(blocked[0].ok, false);
      assert.strictEqual(blocked[0].error, 'cost_cap:cap_exceeded');
      assert.strictEqual(blocked[0].mode, 'deterministic_only');

      // Ledger error -> must fail closed
      const ledgerFail = await runner.runDue({
        force: true,
        nowMs: Date.UTC(2027, 0, 1),
        deps: {
          scan: async () => { scanned = true; return { ok: true }; },
          getAudit: () => null,
          fetchText: async () => ({ ok: false, reason: 'skip' }),
          renderReport: () => 'report',
          sendMail: async () => ({ ok: true }),
          costGuardDeps: { getMonthlySpendUsd: () => { throw new Error('disk_err'); } },
        },
      });
      assert.strictEqual(scanned, false);
      assert.strictEqual(ledgerFail[0].error, 'cost_cap:ledger_unavailable');

      // Allowed -> scans, completes, and records usage on canonical key
      const recorded = [];
      const okRuns = await runner.runDue({
        force: true,
        nowMs: Date.UTC(2027, 0, 1),
        deps: {
          scan: async () => { scanned = true; return { ok: true, gaps: [] }; },
          getAudit: () => ({ gaps: [] }),
          fetchText: async () => ({ ok: false, reason: 'skip' }),
          renderReport: () => 'report',
          sendMail: async () => ({ ok: true }),
          costGuardDeps: {
            getMonthlySpendUsd: () => 0,
            ledger: { record: (e) => { recorded.push(e); return e; } },
          },
        },
      });
      assert.strictEqual(scanned, true);
      assert.strictEqual(okRuns[0].ok, true);
      assert.strictEqual(okRuns[0].costRecorded, true);
      assert.strictEqual(recorded.length, 1);
      assert.strictEqual(recorded[0].task, `sub:instant-citation-monitor-starter:${enrolled.enrollmentId.toLowerCase()}`);
      assert.strictEqual(recorded[0].provider, 'citrun-deterministic');
    } finally {
      if (prevDir === undefined) delete process.env.CITATION_RUNNER_DIR;
      else process.env.CITATION_RUNNER_DIR = prevDir;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  // 2. CAPWATCH/1.0 (content-autopilot-service.js) COST-CAP/1.0 enforcement
  await check('content-autopilot-service.js enforces COST-CAP/1.0 fail-closed and records usage when allowed', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'capwatch-costcap-'));
    const prevDir = process.env.CONTENT_AUTOPILOT_SERVICE_DIR;
    process.env.CONTENT_AUTOPILOT_SERVICE_DIR = tmp;
    try {
      const modPath = require.resolve('../src/commerce/content-autopilot-service');
      delete require.cache[modPath];
      const capwatch = require('../src/commerce/content-autopilot-service');

      const rec = capwatch.enroll({
        serviceId: 'instant-content-autopilot',
        orderId: 'CAP-TEST-CAP-1',
        domain: 'example.com',
        email: 'buyer@example.com',
      });
      assert.ok(rec && rec.enrollmentId);

      // Over-cap -> must NOT run enrollment
      let scanned = false;
      const blocked = await capwatch.runDue({
        enrollmentId: rec.enrollmentId,
        ignoreKillSwitch: true,
        nowMs: Date.UTC(2027, 0, 1),
        deps: {
          scan: async () => { scanned = true; return { ok: true, gaps: [] }; },
          getAudit: () => null,
          fetchPage: async () => ({ ok: false }),
          issueReceipt: () => null,
          sendMail: async () => ({ ok: true }),
          renderDoc: () => 'doc',
          costGuardDeps: { getMonthlySpendUsd: () => 999 },
        },
      });
      assert.strictEqual(scanned, false, 'CAPWATCH must not scan when over cost cap');
      assert.strictEqual(blocked.ran, 0);

      // Allowed -> runs and records canonical usage entry
      const recorded = [];
      const okRun = await capwatch.runDue({
        enrollmentId: rec.enrollmentId,
        ignoreKillSwitch: true,
        nowMs: Date.UTC(2027, 0, 1),
        deps: {
          scan: async () => { scanned = true; return { ok: true, domain: 'example.com', scannedAt: '2027-01-01T00:00:00Z', checksTotal: 10, gaps: [] }; },
          getAudit: () => null,
          fetchPage: async () => ({ ok: false }),
          issueReceipt: () => null,
          sendMail: async () => ({ ok: true }),
          renderDoc: () => 'doc',
          costGuardDeps: {
            getMonthlySpendUsd: () => 0,
            ledger: { record: (e) => { recorded.push(e); return e; } },
          },
        },
      });
      assert.strictEqual(okRun.ran, 1);
      assert.strictEqual(scanned, true);
      assert.strictEqual(recorded.length, 1);
      assert.strictEqual(recorded[0].task, `sub:instant-content-autopilot:${rec.enrollmentId.toLowerCase()}`);
      assert.strictEqual(recorded[0].provider, 'capwatch-deterministic');
    } finally {
      if (prevDir === undefined) delete process.env.CONTENT_AUTOPILOT_SERVICE_DIR;
      else process.env.CONTENT_AUTOPILOT_SERVICE_DIR = prevDir;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  // 3. BRANDRUN/1.0 assessment: zero LLM / AI provider calls in runtime
  await check('brand-runner.js assessment: zero LLM provider imports or calls', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'src', 'commerce', 'brand-runner.js'), 'utf8');
    assert.ok(!/require\([^)]*(ai-router|multi-model-router|aiProviders|openai|anthropic)/i.test(src), 'brand-runner must be documented honestly if it starts calling LLMs');
  });

  console.log(`✅ cost-cap-runners: ${passed} tests passed`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
