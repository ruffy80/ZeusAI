'use strict';

/**
 * Enterprise pipeline (ENTPIPE/1.0) — hermetic test.
 * Verifies: enrollment only for the kickoff SKU, portfolio scans with a
 * per-domain failure recorded (never fabricated), proposal pack + PDF +
 * pilot checklist generated, pipeline parked at the owner legal gate,
 * markSigned refused before the gate and accepted after it, activation
 * pack generated from the stored baseline gaps, and the PDF writer
 * producing a valid multi-page document.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ENTERPRISE_PIPELINE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'entpipe-'));

const pipe = require('../src/commerce/enterprise-pipeline');

(async () => {
  // PDF writer sanity.
  const pdf = pipe.textToPdf('Title', 'line one\n' + 'long line '.repeat(60) + '\n' + 'x\n'.repeat(120));
  assert.ok(pdf.slice(0, 5).toString('utf8') === '%PDF-', 'pdf header');
  assert.ok(pdf.toString('utf8').includes('%%EOF'), 'pdf trailer');
  assert.ok((pdf.toString('utf8').match(/\/Type \/Page[^s]/g) || []).length >= 3, 'multi-page pdf');

  // Enrollment scope.
  assert.strictEqual(pipe.enroll({ serviceId: 'instant-website-audit', orderId: 'X' }), null);
  const rec = pipe.enroll({
    serviceId: 'ent-engagement-kickoff', orderId: 'FIXTURE-ENT-1',
    email: 'cto@example.com', company: 'Fixture Group',
    domains: ['https://example.com/a', 'fail.example.com', 'shop.example.com'],
  });
  assert.ok(rec && rec.status === 'enrolled');
  assert.deepStrictEqual(rec.domains, ['example.com', 'fail.example.com', 'shop.example.com']);

  // markSigned before the gate: refused.
  const early = await pipe.markSigned(rec.pipelineId, { by: 'owner', deps: { sendMail: async () => ({ ok: true }) } });
  assert.strictEqual(early.ok, false);

  const audits = {
    'example.com': {
      host: 'example.com', score: 42, scannedAt: '2026-12-24T00:00:00.000Z',
      checks: [{ id: 'llms_txt_present', pass: false }],
      detectedGaps: [{ id: 'llms_txt_present', issue: 'missing llms.txt' }],
    },
    'shop.example.com': {
      host: 'shop.example.com', score: 83, scannedAt: '2026-12-24T00:00:00.000Z',
      checks: [], detectedGaps: [],
    },
  };
  const sent = [];
  const deps = {
    getAudit: (d) => audits[d] || null,
    scan: async (d) => (d === 'fail.example.com' ? { ok: false, error: 'target_unreachable' } : { ok: true, liveScore: audits[d].score }),
    proposalDocument: () => ({ ok: true, content: '# Engagement proposal\n\nFixture proposal body.' }),
    renderPack: () => 'PACK TEXT',
    generatePack: () => ({ packId: 'pack_fixture123', documents: [] }),
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const results = await pipe.runDue({ force: true, deps });
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].ok, true);
  assert.strictEqual(results[0].packId, 'pack_fixture123');
  assert.ok(results[0].pdfBytes > 500, 'pdf generated');
  const byDomain = Object.fromEntries(results[0].portfolio.map((p) => [p.domain, p]));
  assert.strictEqual(byDomain['example.com'].ok, true);
  assert.strictEqual(byDomain['fail.example.com'].ok, false, 'failed domain recorded, not fabricated');

  const after = pipe.listPipelines().find((p) => p.pipelineId === rec.pipelineId);
  assert.strictEqual(after.status, 'awaiting_owner_signature', 'parked at the legal gate');
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('pilot checklist') || sent[0].text.includes('Pilot checklist'), 'checklist emailed');

  // Files on disk: pdf + checklist with measured baseline.
  const dir = path.join(process.env.ENTERPRISE_PIPELINE_DIR, rec.pipelineId);
  const pdfOnDisk = fs.readFileSync(path.join(dir, 'proposal.pdf'));
  assert.ok(pdfOnDisk.slice(0, 5).toString('utf8') === '%PDF-');
  const checklist = fs.readFileSync(path.join(dir, 'pilot-checklist.md'), 'utf8');
  assert.ok(checklist.includes('example.com — score 42/100') && checklist.includes('missing llms.txt'));
  assert.ok(checklist.includes('scan failed (scan_failed:target_unreachable); no score claimed'));
  assert.ok(checklist.includes('SOW review, negotiation and signature — the owner signs'));

  // After the owner signs: activation pack from the stored baseline.
  const signed = await pipe.markSigned(rec.pipelineId, { by: 'owner', deps });
  assert.strictEqual(signed.ok, true);
  assert.strictEqual(signed.status, 'pilot_ready');
  const activation = fs.readFileSync(path.join(dir, 'activation-pack.md'), 'utf8');
  assert.ok(activation.includes('Sprint 1 — example.com') && activation.includes('missing llms.txt'));
  assert.ok(activation.includes('shop.example.com — no open gaps'));
  assert.strictEqual(sent.length, 2, 'activation email sent');

  console.log('enterprise-pipeline.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
