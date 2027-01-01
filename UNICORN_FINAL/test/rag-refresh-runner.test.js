'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  // 1. require() isolation — zero timers or handles on plain import
  await check('require() isolation: zero timers/handles on plain import', () => {
    const modPath = path.resolve(__dirname, '../src/commerce/rag-refresh-runner.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ragrefresh-test-'));
  const prevDir = process.env.RAG_REFRESH_DIR;
  process.env.RAG_REFRESH_DIR = tmp;

  try {
    const modPath = require.resolve('../src/commerce/rag-refresh-runner');
    delete require.cache[modPath];
    const runner = require('../src/commerce/rag-refresh-runner');

    // 2. Anti-SSRF URL validation + honest uningested eval
    await check('rejects non-public/unsafe URLs and never scores an uningested corpus', () => {
      assert.strictEqual(runner.normalizePublicUrl('http://localhost:3000/docs'), '');
      assert.strictEqual(runner.normalizePublicUrl('http://127.0.0.1/docs'), '');
      assert.strictEqual(runner.normalizePublicUrl('http://169.254.169.254/latest'), '');
      assert.strictEqual(runner.normalizePublicUrl('http://192.168.1.10/docs'), '');
      assert.strictEqual(runner.normalizePublicUrl('file:///etc/passwd'), '');
      assert.strictEqual(runner.normalizePublicUrl('https://user:pass@docs.example.com/'), '');
      assert.strictEqual(runner.normalizePublicUrl('https://docs.example.com/sitemap.xml'), 'https://docs.example.com/sitemap.xml');

      assert.strictEqual(runner.enroll({ serviceId: 'instant-rag-hosted-starter', orderId: 'BAD', corpusSource: 'http://127.0.0.1/secret' }), null);
      assert.strictEqual(runner.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'BAD', corpusSource: 'https://docs.example.com/' }), null);

      const uningested = runner.evaluateQuestions(['How do refunds work?'], []);
      assert.strictEqual(uningested.status, 'awaiting_first_ingestion');
      assert.strictEqual(uningested.groundedRate, null);
      assert.deepStrictEqual(uningested.evalRows, []);
    });

    // 3. Enrollment idempotency + renewal folding
    await check('enrollment is idempotent per orderId and folds renewals on matching corpusSource', () => {
      const t0 = Date.UTC(2027, 0, 1);
      const r1 = runner.enroll({
        serviceId: 'instant-rag-hosted-growth',
        orderId: 'RAG-ORD-1',
        corpusSource: 'https://docs.example.com/sitemap.xml',
        evalQuestions: ['How do refunds work?', 'What is the quantum encryption key rotation policy?'],
        email: 'owner@example.com',
        nowMs: t0,
      });
      assert.ok(r1 && r1.enrollmentId.startsWith('rag_'));
      const dup = runner.enroll({
        serviceId: 'instant-rag-hosted-growth',
        orderId: 'RAG-ORD-1',
        corpusSource: 'https://docs.example.com/sitemap.xml',
        nowMs: t0 + 1000,
      });
      assert.strictEqual(dup.enrollmentId, r1.enrollmentId);
      assert.strictEqual(runner.listEnrollments().length, 1);

      const renewed = runner.enroll({
        serviceId: 'instant-rag-hosted-growth',
        orderId: 'RAG-ORD-2',
        corpusSource: 'https://docs.example.com/sitemap.xml',
        nowMs: t0 + 20 * runner.DAY_MS,
      });
      assert.strictEqual(renewed.enrollmentId, r1.enrollmentId);
      assert.strictEqual(runner.listEnrollments().length, 1);
      assert.strictEqual(renewed.billing.payments.length, 2);
    });

    // 4. Sitemap ingestion -> SHA-256 snapshot -> change manifest -> grounded eval
    await check('ingests corpus, builds SHA-256 change manifest across runs, and grounds eval only in real chunks', async () => {
      const t1 = Date.UTC(2027, 0, 2);
      const rec = runner.listEnrollments()[0];
      const pagesV1 = {
        'https://docs.example.com/sitemap.xml': '<urlset><url><loc>https://docs.example.com/refunds</loc></url><url><loc>https://docs.example.com/pricing</loc></url></urlset>',
        'https://docs.example.com/refunds': '<html><body><h1>Refund Policy</h1><p>Full refunds work within 30 days of purchase via support email.</p></body></html>',
        'https://docs.example.com/pricing': '<html><body><h1>Pricing</h1><p>Starter plan costs $99 per prepaid 30-day term.</p></body></html>',
      };
      const mails = [];
      const recorded = [];
      const run1 = await runner.runDue({
        force: true,
        nowMs: t1,
        deps: {
          fetchText: async (url) => pagesV1[url] ? { ok: true, status: 200, text: pagesV1[url] } : { ok: false, reason: '404' },
          sendMail: async (m) => { mails.push(m); return { ok: true }; },
          costGuardDeps: { getMonthlySpendUsd: () => 0, ledger: { record: (e) => { recorded.push(e); return e; } } },
        },
      });
      assert.strictEqual(run1.length, 1);
      assert.strictEqual(run1[0].ok, true);
      assert.strictEqual(run1[0].manifest.pagesFetched, 2);
      assert.strictEqual(run1[0].manifest.added, 2);
      assert.strictEqual(run1[0].manifest.changed, 0);
      assert.strictEqual(run1[0].manifest.removed, 0);
      assert.strictEqual(run1[0].evalStatus, 'evaluated');
      assert.strictEqual(run1[0].groundedRate, 50); // 1 of 2 grounded; quantum question stays unanswered
      assert.strictEqual(run1[0].costRecorded, true);
      assert.strictEqual(recorded.length, 1);
      assert.ok(mails[0].text.includes('Dated corpus change manifest (RAGREFRESH/1.0'));
      assert.ok(mails[0].text.includes('#sha256:'));
      assert.ok(mails[0].text.includes('Unanswered / ungrounded: 1 of 2'));

      // Run 2: modify refunds page, drop pricing page -> changed=1, removed=1
      const pagesV2 = {
        'https://docs.example.com/sitemap.xml': '<urlset><url><loc>https://docs.example.com/refunds</loc></url></urlset>',
        'https://docs.example.com/refunds': '<html><body><h1>Refund Policy</h1><p>Full refunds work within 14 days of purchase via portal.</p></body></html>',
      };
      const run2 = await runner.runDue({
        force: true,
        nowMs: t1 + runner.WEEK_MS,
        deps: {
          fetchText: async (url) => pagesV2[url] ? { ok: true, status: 200, text: pagesV2[url] } : { ok: false, reason: '404' },
          sendMail: async () => ({ ok: true }),
          costGuardDeps: { getMonthlySpendUsd: () => 0, ledger: { record: (e) => e } },
        },
      });
      assert.strictEqual(run2[0].ok, true);
      assert.strictEqual(run2[0].manifest.changed, 1);
      assert.strictEqual(run2[0].manifest.removed, 1);
      assert.strictEqual(run2[0].manifest.added, 0);
      const snap = runner.loadSnapshot(rec.enrollmentId);
      assert.strictEqual(snap.chunks.length, 1);
    });

    // 5. COST-CAP/1.0 fail-closed preserves prior snapshot
    await check('COST-CAP/1.0 fail-closed blocks overrun and preserves last good snapshot', async () => {
      const rec = runner.listEnrollments()[0];
      const before = runner.loadSnapshot(rec.enrollmentId);
      let fetched = false;
      const blocked = await runner.runDue({
        force: true,
        nowMs: Date.UTC(2027, 0, 10),
        deps: {
          fetchText: async () => { fetched = true; return { ok: true, text: 'changed' }; },
          sendMail: async () => ({ ok: true }),
          costGuardDeps: { getMonthlySpendUsd: () => 9999 },
        },
      });
      assert.strictEqual(fetched, false);
      assert.strictEqual(blocked[0].ok, false);
      assert.strictEqual(blocked[0].error, 'cost_cap:cap_exceeded');
      assert.strictEqual(blocked[0].mode, 'deterministic_only');
      assert.strictEqual(runner.loadSnapshot(rec.enrollmentId).snapshotHash, before.snapshotHash);
    });

    // 6. MONBILL/1.0 paused_unpaid never refreshes or emails
    await check('MONBILL/1.0 paused_unpaid enrollments never refresh', async () => {
      let fetched = false;
      const skipped = await runner.runDue({
        force: true,
        nowMs: Date.UTC(2027, 5, 1), // well past 60d paid + 7d grace
        deps: {
          fetchText: async () => { fetched = true; return { ok: true, text: 'x' }; },
          sendMail: async () => ({ ok: true }),
          costGuardDeps: { getMonthlySpendUsd: () => 0, ledger: { record: (e) => e } },
        },
      });
      assert.strictEqual(fetched, false);
      assert.strictEqual(skipped.length, 0);
      assert.strictEqual(runner.billingStatusAt(runner.listEnrollments()[0], Date.UTC(2027, 5, 1)), 'paused_unpaid');
    });
  } finally {
    if (prevDir === undefined) delete process.env.RAG_REFRESH_DIR;
    else process.env.RAG_REFRESH_DIR = prevDir;
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(`✅ rag-refresh-runner: ${passed} tests passed`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
