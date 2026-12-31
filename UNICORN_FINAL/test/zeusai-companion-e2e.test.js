'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const zeusLearn = require('../src/commerce/zeusai-learning-loop');
const companion = require('../src/commerce/client-companion');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zeusai-learning-loop.js spawns zero timers/handles', () => {
    const modPath = path.resolve(__dirname, '../src/commerce/zeusai-learning-loop.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('ZEUS-LEARN/1.0: records measured outcomes & computes clamped Bayesian weights [0.5, 1.5] with zero PII', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeusai-learn-'));
    try {
      assert.strictEqual(zeusLearn.recordOutcome({ kind: 'invalid', serviceId: 'x' }, { dir: tmp }).ok, false);
      assert.strictEqual(zeusLearn.recordOutcome({ kind: 'recommendation_feedback', rating: 0, serviceId: 'x' }, { dir: tmp }).ok, false);

      for (let i = 0; i < 6; i += 1) {
        assert.strictEqual(zeusLearn.recordOutcome({
          kind: 'gap_rescan_outcome',
          gapId: 'llms_txt_present',
          serviceId: 'instant-llms-express',
          result: 'flipped_closed',
          email: 'secret@never-stored.example',
        }, { dir: tmp }).ok, true);
      }
      assert.strictEqual(zeusLearn.recordOutcome({
        kind: 'recommendation_feedback',
        gapId: 'security_hsts',
        serviceId: 'instant-security-headers-pqc-kit',
        rating: -1,
      }, { dir: tmp }).ok, true);

      const raw = fs.readFileSync(path.join(tmp, 'outcomes.jsonl'), 'utf8');
      assert.ok(!raw.includes('secret@never-stored.example'), 'zero PII stored in outcomes.jsonl');

      const outcomes = zeusLearn.readOutcomes({ dir: tmp });
      assert.strictEqual(outcomes.length, 7);
      const weights = zeusLearn.computeWeights(outcomes);
      const winKey = 'llms_txt_present::instant-llms-express';
      const lossKey = 'security_hsts::instant-security-headers-pqc-kit';
      assert.ok(weights[winKey].weight > 1.2 && weights[winKey].weight <= 1.5);
      assert.ok(weights[lossKey].weight < 1.0 && weights[lossKey].weight >= 0.5);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('WP-140 forward radar: warns ONLY when dated external change matches an open measured finding', () => {
    const findings = [{ gapId: 'security_hsts', issue: 'Missing HSTS' }];
    const changes = [
      { id: 'c1', date: '2026-12-31', title: 'Unrelated CMS update', affectedGapIds: ['wordpress_plugin'] },
      { id: 'c2', date: '2027-01-15', title: 'Browser HSTS preload enforcement update', affectedGapIds: ['security_hsts'] },
    ];
    const warnings = zeusLearn.buildForwardRadarWarnings(findings, changes);
    assert.strictEqual(warnings.length, 1);
    assert.strictEqual(warnings[0].id, 'c2');
    assert.deepStrictEqual(warnings[0].matchedGapIds, ['security_hsts']);
    assert.deepStrictEqual(zeusLearn.buildForwardRadarWarnings([], changes), []);
  });

  await check('WP-141 proof timeline & WP-136 milestone check-ins (respects optOut) & WP-142 RO detection', () => {
    const tl = zeusLearn.buildProofTimeline('acme.example', [
      { domain: 'other.example', evaluatedAt: '2026-12-20T00:00:00Z', verdict: 'PASS' },
      { domain: 'acme.example', evaluatedAt: '2026-12-25T00:00:00Z', verdict: 'PARTIAL', beforeScore: 50, afterScore: 75, closedGaps: ['llms_txt_present'] },
      { domain: 'acme.example', evaluatedAt: '2026-12-30T00:00:00Z', verdict: 'PASS', beforeScore: 75, afterScore: 100, closedGaps: ['security_hsts'] },
    ], { name: 'Alpha Agency', color: '#112233' });
    assert.strictEqual(tl.events.length, 2);
    assert.strictEqual(tl.brand.whiteLabel, true);
    assert.strictEqual(tl.brand.name, 'Alpha Agency');
    assert.strictEqual(tl.events[0].verdict, 'PARTIAL');
    assert.strictEqual(tl.events[1].verdict, 'PASS');

    const url = zeusLearn.companionAccessUrl('acme.example', 'ORD-99');
    assert.ok(url.includes('domain=acme.example') && url.includes('order=ORD-99'));
    assert.strictEqual(zeusLearn.buildMilestoneCheckin({ domain: 'acme.example', status: 'verified' }, { optOut: true }), null);
    const msg = zeusLearn.buildMilestoneCheckin({ domain: 'acme.example', orderId: 'ORD-99', status: 'verified' });
    assert.ok(msg && msg.subject.includes('ZeusAI') && msg.companionUrl === url);

    assert.strictEqual(zeusLearn.detectReplyLanguage('Salut, verifică site-ul meu!'), 'ro');
    assert.strictEqual(zeusLearn.detectReplyLanguage('Please check my website'), 'en');
  });

  await check('ZeusAI branding + Detectors 1-4 end-to-end inside client-companion.js', () => {
    const audit = {
      host: 'zeus-test.example',
      score: 92,
      checksTotal: 12,
      scannedAt: '2026-12-31T22:00:00Z',
      checks: [{ id: 'llms_txt_present', label: 'llms.txt', pass: true }],
      detectedGaps: [],
      wcagGaps: [{ gapId: 'wcag_missing_lang', issue: 'Missing lang', remediation: 'Add lang' }],
      agenticManifests: [{ gapId: 'agentic_manifest_present', issue: 'MCP manifest', remediation: 'Scan it' }],
      contentSignals: [{ gapId: 'thin_content_no_faq', issue: 'Thin content', remediation: 'Add FAQ' }],
      portfolioDomains: ['a.example', 'b.example', 'c.example'],
    };
    const ctx = companion.buildContext({
      domain: 'zeus-test.example',
      externalChanges: [{ id: 'r1', date: '2027-02-01', title: 'Agent manifest check', affectedGapIds: ['agentic_manifest_present'] }],
    }, {
      getAudit: () => audit,
      listDfyEnrollments: () => [],
      listMonitorEnrollments: () => [],
      listAcceptance: () => [],
      catalogById: (id) => shelf.find((s) => s.id === id) || null,
      signalUrlFor: () => null,
    });
    assert.strictEqual(ctx.assistantName, 'ZeusAI');
    assert.strictEqual(ctx.card.assistantName, 'ZeusAI');
    assert.ok(ctx.card.title.startsWith('ZeusAI — '));
    assert.ok(ctx.findings.some((f) => f.gapId === 'wcag_missing_lang'));
    assert.ok(ctx.findings.some((f) => f.gapId === 'agentic_manifest_present'));
    assert.ok(ctx.findings.some((f) => f.gapId === 'thin_content_no_faq'));
    assert.ok(ctx.findings.some((f) => f.gapId === 'multi_domain_portfolio'));
    assert.strictEqual(ctx.forwardRadar.length, 1);
    assert.ok(ctx.offers.length > 0 && ctx.offers.length <= 3);
    assert.ok(companion.renderReply(ctx, 'ro').includes('ZeusAI'));
  });

  await check('Wiring contracts: client.js handles event: companion & autoScan, ACME persists Detectors 1-3, index.js wires WP-135 & learning feedback', () => {
    const clientJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'client.js'), 'utf8');
    const indexJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
    const acmeJs = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'autonomous-client-magnet', 'index.js'), 'utf8');

    assert.ok(clientJs.includes("event === 'companion'"), 'SSE handler catches companion event');
    assert.ok(clientJs.includes('function renderCompanion('), 'client renders dedicated ZeusAI companion card');
    assert.ok(clientJs.includes('autoScan: true'), 'UI button invokes WP-135 autoScan');
    assert.ok(indexJs.includes('p.autoScan === true'), 'server supports opt-in WP-135 autoScan');
    assert.ok(indexJs.includes('zeusai-learning-loop'), 'server records feedback into ZEUS-LEARN/1.0');
    assert.ok(acmeJs.includes('inspectWcagBasics(html)'), 'ACME persists Detector 1');
    assert.ok(acmeJs.includes('inspectAgenticManifests'), 'ACME persists Detector 2');
    assert.ok(acmeJs.includes('inspectContentSignals(html)'), 'ACME persists Detector 3');
  });

  console.log(`✅ zeusai-companion-e2e: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
