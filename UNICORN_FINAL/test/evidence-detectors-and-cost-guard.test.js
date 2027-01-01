'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');

const evidenceCatalog = require('../src/commerce/evidence-catalog');
const costGuard = require('../src/commerce/subscriber-cost-guard');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: subscriber-cost-guard.js spawns zero timers/handles', () => {
    const modPath = path.resolve(__dirname, '../src/commerce/subscriber-cost-guard.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('Detector 2 (agentic manifests): detects probe 200 & <link rel="mcp">, maps to $99 safety + $299 governance', () => {
    assert.deepStrictEqual(evidenceCatalog.inspectAgenticManifests({ html: '<html><body>hi</body></html>', probeResults: { '/.well-known/mcp.json': 404 } }), []);

    const gaps = evidenceCatalog.inspectAgenticManifests({
      html: '<link rel="mcp" href="/.well-known/mcp.json">',
      probeResults: { '/.well-known/ai-plugin.json': 200, '/.well-known/mcp.json': 404 },
    });
    assert.strictEqual(gaps.length, 1);
    assert.strictEqual(gaps[0].gapId, 'agentic_manifest_present');
    assert.ok(gaps[0].manifests.includes('/.well-known/ai-plugin.json'));
    assert.ok(gaps[0].manifests.includes('<link rel="mcp">'));

    const offers = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T18:00:00Z' },
      findings: gaps,
      shelf,
    });
    assert.deepStrictEqual(offers.map((o) => o.serviceId), [
      'instant-ai-skill-safety-kit',
      'instant-dgg-proof-governance-kit',
    ]);
    assert.strictEqual(offers[0].listPriceUsd, 99);
    assert.strictEqual(offers[1].listPriceUsd, 299);
    assert.ok(offers[0].honestyNote.includes('not a manual penetration test'));
    assert.ok(!offers.some((o) => o.serviceId === 'instant-hosted-agent-starter'), 'hosted agent remains gated off');
  });

  await check('Detector 3 (thin content / FAQ): flags short or FAQ-less pages -> $79 one-time pack (autopilot rule flag enforced)', () => {
    const thin = '<html><body><nav>home pricing docs about</nav><h1>Hello</h1><p>Short page text here.</p><footer>copyright</footer></body></html>';
    const gaps = evidenceCatalog.inspectContentSignals(thin);
    assert.strictEqual(gaps.length, 1);
    assert.strictEqual(gaps[0].gapId, 'thin_content_no_faq');
    assert.strictEqual(gaps[0].hasFaq, false);

    const offers = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T18:00:00Z' },
      findings: gaps,
      shelf,
    });
    assert.strictEqual(offers.length, 1);
    assert.strictEqual(offers[0].serviceId, 'instant-seo-content-pack');
    assert.strictEqual(offers[0].listPriceUsd, 79);
    const apRule = evidenceCatalog.EVIDENCE_RULES.find((r) => r.serviceId === 'instant-content-autopilot');
    assert.strictEqual(apRule.costCapEnforced, true);

    const filler = Array.from({ length: 300 }, (_, i) => `word${i}`).join(' ');
    const withFaq = `<html><body><p>${filler}</p><h2>How does it work?</h2></body></html>`;
    assert.deepStrictEqual(evidenceCatalog.inspectContentSignals(withFaq), []);
    const withoutFaqMedium = `<html><body><p>${filler}</p></body></html>`;
    assert.strictEqual(evidenceCatalog.inspectContentSignals(withoutFaqMedium).length, 1);
  });

  await check('Detector 4 (multi-domain portfolio): >=3 unique domains maps to sized agency tier with MONBILL/1.0 copy', () => {
    assert.deepStrictEqual(evidenceCatalog.inspectPortfolioDomains(['a.example', 'www.a.example', 'b.example']), []);

    const p4 = evidenceCatalog.inspectPortfolioDomains(['a.example', 'b.example', 'c.example', 'd.example', 'www.a.example']);
    assert.strictEqual(p4.length, 1);
    assert.strictEqual(p4[0].domainCount, 4);
    const o5 = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T18:00:00Z' },
      findings: p4,
      shelf,
    });
    assert.strictEqual(o5[0].serviceId, 'instant-agency-audit-5');
    assert.strictEqual(o5[0].billingModel, 'prepaid_30d_term');
    assert.ok(o5[0].honestyNote.includes('MONBILL/1.0'));
    assert.ok(!/cancel any time/i.test(o5[0].honestyNote));

    const many = Array.from({ length: 8 }, (_, i) => `site${i}.example`);
    const o20 = evidenceCatalog.selectOffers({
      audit: { checksTotal: 12, scannedAt: '2026-12-31T18:00:00Z' },
      findings: evidenceCatalog.inspectPortfolioDomains(many),
      shelf,
    });
    assert.strictEqual(o20[0].serviceId, 'instant-agency-audit-20');
  });

  await check('COST-CAP/1.0: allows within 40% of net@floor, degrades fail-closed at cap or ledger error', () => {
    // instant-content-autopilot ($149/mo since SUBSCRIPTION-REPRICE/1.0, WP-151; usesLlm=true): 80% floor = $119.20, net@20% ref = $95.36, 40% cap = $38.14
    const cap = costGuard.capForSku('instant-content-autopilot', 149);
    assert.strictEqual(cap.floorUsd, 119.2);
    assert.strictEqual(cap.netAtFloorUsd, 95.36);
    assert.strictEqual(cap.maxVariableCostUsd, 38.14);

    const ok = costGuard.checkSubscriberBudget(
      { skuId: 'instant-content-autopilot', subscriberId: 'sub_1', listPriceUsd: 149, nextCallEstUsd: 0.5 },
      { getMonthlySpendUsd: () => 37.0 },
    );
    assert.strictEqual(ok.allowed, true);
    assert.strictEqual(ok.mode, 'llm_allowed');
    // remainingUsd is cap - spent by definition in subscriber-cost-guard
    // (the next-call estimate gates admission, it is not subtracted from
    // the remainder): 38.14 - 37.0 = 1.14. The first WP-151 edit asserted
    // 0.64 (cap - spent - nextCall), which contradicts the guard.
    assert.strictEqual(ok.remainingUsd, 1.14);

    const over = costGuard.checkSubscriberBudget(
      { skuId: 'instant-content-autopilot', subscriberId: 'sub_1', listPriceUsd: 149, nextCallEstUsd: 2.0 },
      { getMonthlySpendUsd: () => 37.0 },
    );
    assert.strictEqual(over.allowed, false);
    assert.strictEqual(over.mode, 'deterministic_only');
    assert.strictEqual(over.reason, 'cap_exceeded');

    const failClosed = costGuard.checkSubscriberBudget(
      { skuId: 'instant-content-autopilot', subscriberId: 'sub_1', listPriceUsd: 149, nextCallEstUsd: 0.01 },
      { getMonthlySpendUsd: () => { throw new Error('disk_err'); } },
    );
    assert.strictEqual(failClosed.allowed, false);
    assert.strictEqual(failClosed.mode, 'deterministic_only');
    assert.strictEqual(failClosed.reason, 'ledger_unavailable');

    const badSpend = costGuard.checkSubscriberBudget(
      { skuId: 'instant-content-autopilot', subscriberId: 'sub_1', listPriceUsd: 149 },
      { getMonthlySpendUsd: () => NaN },
    );
    assert.strictEqual(badSpend.allowed, false);
    assert.strictEqual(badSpend.reason, 'invalid_spend_reading');

    // recordSubscriberUsage routes canonical task key into injected ledger
    const recorded = [];
    costGuard.recordSubscriberUsage(
      { skuId: 'instant-content-autopilot', subscriberId: 'Sub_1', provider: 'deepseek', model: 'deepseek-chat', tokens: 1000, costUsd: 0.00014 },
      { ledger: { record: (r) => { recorded.push(r); return r; } } },
    );
    assert.strictEqual(recorded.length, 1);
    assert.strictEqual(recorded[0].task, 'sub:instant-content-autopilot:sub_1');
  });

  console.log(`✅ evidence-detectors-and-cost-guard: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
