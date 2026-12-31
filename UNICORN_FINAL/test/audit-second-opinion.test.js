'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');

const referee = require('../backend/lib/audit-second-opinion');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zero timers/handles on plain import', () => {
    const modPath = path.resolve(__dirname, '../backend/lib/audit-second-opinion.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('classifies confirmed, contradicted, stale, and unverifiable strictly from measured audits', () => {
    const auditText = [
      '- Missing /llms.txt file for AI assistants.',
      '- HSTS security header is not configured.',
      '- XML sitemap.xml is missing.',
      '- Guaranteed #1 ChatGPT citations if you buy our retainer!',
    ].join('\n');

    const freshAudit = {
      domain: 'acme.example',
      score: 83,
      scannedAt: '2026-12-31T15:00:00Z',
      checks: [
        { id: 'llms_txt_present', pass: false },
        { id: 'security_hsts', pass: true },
        { id: 'sitemap_present', pass: true },
      ],
    };
    const priorAudit = {
      domain: 'acme.example',
      score: 70,
      scannedAt: '2026-11-15T10:00:00Z',
      checks: [
        { id: 'llms_txt_present', pass: false },
        { id: 'security_hsts', pass: true },
        { id: 'sitemap_present', pass: false },
      ],
    };

    const res = referee.evaluateSecondOpinion({
      domain: 'https://www.acme.example/pricing',
      auditText,
      freshAudit,
      priorAudit,
      shelf,
    });

    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.protocol, 'SECOND-OPINION/1.0');
    assert.strictEqual(res.domain, 'acme.example');
    assert.deepStrictEqual(res.counts, { confirmed: 1, contradicted: 1, stale: 1, unverifiable: 1 });
    assert.strictEqual(res.measurableTotal, 3);
    assert.strictEqual(res.accuracyPct, 33);
    assert.deepStrictEqual(res.confirmedCheckIds, ['llms_txt_present']);

    // WP-134 evidence rule: single llms_txt_present maps to cheapest live SKU ($9 instant-llms-express).
    assert.ok(res.offer);
    assert.strictEqual(res.offer.sku, 'instant-llms-express');
    assert.strictEqual(res.offer.listPriceUsd, 9);
    assert.strictEqual(res.offer.btcPriceUsd, 8.1);
    assert.ok(!/world[- ]first/i.test(res.shareText));
    assert.ok(res.honestyNote.includes('do not guarantee AI citations'));
  });

  await check('maps mixed confirmed AI-readiness gaps to $19 instant-ai-fix-pack (and HSTS to $99 kit)', () => {
    const aiOffer = referee.selectEvidenceOffer(['llms_txt_present', 'structured_jsonld', 'sitemap_present'], shelf);
    assert.ok(aiOffer);
    assert.strictEqual(aiOffer.sku, 'instant-ai-fix-pack');
    assert.strictEqual(aiOffer.listPriceUsd, 19);
    assert.strictEqual(aiOffer.btcPriceUsd, 17.1);

    const secOffer = referee.selectEvidenceOffer(['security_hsts', 'security_csp'], shelf);
    assert.ok(secOffer);
    assert.strictEqual(secOffer.sku, 'instant-security-headers-pqc-kit');
    assert.strictEqual(secOffer.listPriceUsd, 99);
  });

  await check('zero upsell when 0 claims are confirmed (pay $0) and detects >30d stale audit date', () => {
    const res = referee.evaluateSecondOpinion({
      domain: 'clean.example',
      auditText: 'Missing llms.txt and missing JSON-LD schema.',
      auditDate: '2026-10-01',
      nowMs: Date.parse('2026-12-31T15:00:00Z'),
      freshAudit: {
        domain: 'clean.example',
        score: 100,
        checks: [
          { id: 'llms_txt_present', pass: true },
          { id: 'structured_jsonld', pass: true },
        ],
      },
      shelf,
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.counts.confirmed, 0);
    assert.strictEqual(res.counts.stale, 2);
    assert.strictEqual(res.offer, null, 'must never upsell when 0 issues confirmed');
    assert.ok(res.shareText.includes('pay $0'));
  });

  await check('fails closed on invalid domain, empty text, or missing measured audit', () => {
    assert.strictEqual(referee.evaluateSecondOpinion({ domain: 'not-a-domain', auditText: 'Missing llms.txt', freshAudit: {} }).error, 'invalid_domain');
    assert.strictEqual(referee.evaluateSecondOpinion({ domain: 'acme.example', auditText: '   ', freshAudit: {} }).error, 'empty_audit_text');
    assert.strictEqual(referee.evaluateSecondOpinion({ domain: 'acme.example', auditText: 'Missing llms.txt', freshAudit: null }).error, 'no_measured_audit');
  });

  console.log(`✅ audit-second-opinion: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
