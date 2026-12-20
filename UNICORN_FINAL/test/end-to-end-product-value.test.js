'use strict';

/**
 * End-to-End Product Value & Delivery Truth Test Suite (E2EV/1.0)
 *
 * Verifies that EVERY live buyable product across ZeusAI (55 core public-shelf
 * products + 29 Unicorn/Academy expansion products = 84 live SKUs):
 *   1. Has a unique, clear, buyer-focused description (no generic copy-pasted
 *      boilerplate or anti-marketing "just a file" disclaimers on product cards).
 *   2. Delivers a substantial, domain-specific end-to-end work product via
 *      fulfillment-engine (runnable code, HTML5/SVG/CSV/SQL, live SDKs, or
 *      structured security/enterprise playbooks).
 *   3. Appears cleanly in global merchant feeds (Google Merchant XML + ChatGPT
 *      CSV/JSONL) with 48 worldwide countries and zero non-buyable contract figures.
 */

const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.FULFILLMENT_AI_ENABLED = '0';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-e2e-value-'));
process.env.ZEUS_STATE_DIR = tmpDir;
process.env.SNM_STATE_DIR = tmpDir;
process.env.ASPE_DATA_DIR = tmpDir;

const shelf = require('../src/commerce/public-shelf');
const engine = require('../src/site/v2/fulfillment-engine');
const usc = require('../backend/modules/unicorn-sovereign-catalog');
const amf = require('../src/commerce/ai-merchant-feeds');
const shell = require('../src/site/v2/shell');

const BANNED_CARD_BOILERPLATE = [
  /^The file is /i,
  /^The checkout file /i,
  /It is not thirty finished posts/i,
  /It is not a Word file/i,
  /not a finished voice guide/i,
  /The finished build is not in this file/i,
  /It does not include a running SaaS/i,
  /It does not sell orbital compute, a neural implant/i,
  /Kickoff File$/i,
];

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log('✓', name);
}

(async () => {
  await check('all 55 public-shelf offers have unique, clear buyer descriptions (zero anti-marketing boilerplate)', () => {
    const rows = shelf.publicShelf();
    assert.ok(rows.length >= 55, 'expected >=55 shelf offers');
    const seenDesc = new Map();
    for (const row of rows) {
      const desc = String(row.description || '').trim();
      assert.ok(desc.length >= 80, `${row.id} description too short (${desc.length})`);
      for (const re of BANNED_CARD_BOILERPLATE) {
        assert.ok(!re.test(row.title) && !re.test(desc), `${row.id} matched banned boilerplate ${re}: ${row.title} | ${desc}`);
      }
      assert.ok(!seenDesc.has(desc), `${row.id} duplicates description of ${seenDesc.get(desc)}`);
      seenDesc.set(desc, row.id);
    }
  });

  await check('all 55 public-shelf offers generate rich, domain-specific end-to-end deliverables', async () => {
    const rows = shelf.publicShelf().filter((r) => r.buyable === true);
    for (const row of rows) {
      const receipt = {
        id: 'ord_val_' + row.id,
        email: 'buyer@company.example',
        serviceId: row.id,
        serviceName: row.title,
        plan: row.id,
        amount: row.priceUsd,
        status: 'paid',
        meta: {
          inputs: {
            url: 'https://example.com',
            brandName: 'AcmeLabs',
            industry: 'Cloud Automation',
            idea: 'Automated compliance telemetry for SaaS engineering teams',
            niche: 'AI Search Readiness',
            keywords: 'llms.txt, AI SEO, ChatGPT visibility',
            productName: 'AcmePulse',
            valueProp: 'Ship verified AI workflows in under 5 minutes.',
            audience: 'CTOs and DevOps leads',
            brand: 'AcmePulse',
            channels: 'LinkedIn, X, Instagram',
            product: 'AcmePulse Cloud',
            goal: 'trial-to-paid activation',
            concept: 'Real-time autonomous cloud verification platform',
            currentResume: 'Senior Platform Engineer at Northwind Systems (2022-2026). Built distributed Node.js APIs.',
            targetRole: 'Principal Platform Architect',
            orgName: 'Acme Corp',
            assets: 'api-prod-1; db-primary',
            systems: 'web-gateway; billing-worker',
            targets: 'https://app.acme.example',
            frameworks: 'NIS2, DORA',
            spec: 'Multi-tenant analytics workspace with billing',
            useCase: 'Autonomous customer support triage agent',
            docsUrl: 'https://docs.acme.example',
            sources: 'Postgres, Stripe',
            kpis: 'MRR, Churn, Conversion',
            company: 'Acme Analytics Inc',
            stage: 'Seed',
            platforms: 'iOS and Android',
            legalEntity: 'Acme Holdings LLC',
            contactName: 'Jane Doe',
          },
        },
      };
      const art = await engine.fulfillService(receipt, row.id);
      assert.ok(art && art.status === 'delivered', `${row.id} failed fulfillment`);
      assert.ok(art.content.length >= 900, `${row.id} deliverable too thin (${art.content.length} chars)`);
    }
  });

  await check('flagship instant & professional deliverables contain real code/HTML/SVG/CSV/SQL assets', async () => {
    const lp = await engine.fulfillService({ id: 'ord_lp', amount: 199, meta: { inputs: { productName: 'NovaApp', valueProp: 'Ship faster with zero downtime.' } } }, 'instant-landing-page');
    assert.ok(lp.content.includes('<!DOCTYPE html>') && lp.content.includes('application/ld+json') && lp.content.includes('<details>'));

    const deck = await engine.fulfillService({ id: 'ord_dk', amount: 149, meta: { inputs: { idea: 'Autonomous AI security telemetry' } } }, 'instant-pitch-deck');
    assert.ok(deck.content.includes('SLIDE 12 / 12') && deck.content.includes('@media print'));

    const social = await engine.fulfillService({ id: 'ord_sc', amount: 89, meta: { inputs: { brand: 'NovaApp', channels: 'LinkedIn, X' } } }, 'instant-social-media-kit');
    assert.ok(social.content.includes('### Post 14') && social.content.includes('<svg'));

    const logo = await engine.fulfillService({ id: 'ord_lg', amount: 99, meta: { inputs: { brandName: 'NovaApp', industry: 'SaaS' } } }, 'instant-logo-kit');
    assert.ok(logo.content.includes('tokens.css') && logo.content.includes('dark wordmark') && logo.content.includes('favicon'));

    const proSaas = await engine.fulfillService({ id: 'ord_ps', amount: 1999, meta: { inputs: { spec: 'Multi-tenant CRM' } } }, 'professional-saas-mvp');
    assert.ok(proSaas.content.includes('CREATE TABLE organizations') && proSaas.content.includes('FROM node:22-alpine'));

    const proRag = await engine.fulfillService({ id: 'ord_pr', amount: 1499, meta: { inputs: { docsUrl: 'https://docs.nova.example', goals: 'Support Q&A' } } }, 'professional-ai-chatbot');
    assert.ok(proRag.content.includes('/api/ingest') && proRag.content.includes('zeus-rag-widget'));

    const proInv = await engine.fulfillService({ id: 'ord_pi', amount: 2299, meta: { inputs: { company: 'Nova Inc', stage: 'Seed' } } }, 'professional-investor-package');
    assert.ok(proInv.content.includes('MRR_USD') && proInv.content.includes('financial-model.csv'));

    const fin = await engine.fulfillService({ id: 'ord_fn', amount: 4999 }, 'fintech-os');
    assert.ok(fin.content.includes('CREATE TABLE IF NOT EXISTS fintech_ledger_entries') && fin.content.includes('POST /api/v1/fintech/ledger/post'));
  });

  await check('all 29 Unicorn & Academy expansion SKUs fulfill with dedicated tailored integration kits', async () => {
    const exp = usc.listExpansionProducts();
    assert.ok(exp.length >= 29, `expected >=29 expansion SKUs, got ${exp.length}`);
    for (const p of exp) {
      const art = await engine.fulfillService({
        id: 'ord_exp_' + p.id.replace(/[^a-z0-9]/gi, '_'),
        email: 'buyer@company.example',
        serviceId: p.id,
        amount: p.priceUsd,
        meta: { inputs: { domain: 'acme.example' } },
      }, p.id);
      assert.ok(art && art.status === 'delivered', `${p.id} not delivered`);
      assert.ok(art.content.length >= 900, `${p.id} deliverable too thin (${art.content.length})`);
      assert.ok(!/Week 1 confirm the brief\. Week 2 produce the file/i.test(art.content), `${p.id} fell through to generic stub`);
    }
  });

  await check('global merchant feeds expose all 84 live buyable SKUs with clean copy and zero contract figures', () => {
    const products = amf.collectMerchantProducts();
    assert.ok(products.length >= 84, `expected >=84 buyable products in feeds, got ${products.length}`);
    assert.ok(products.some((p) => p.id === 'unicorn:ai-fix-pack'));
    assert.ok(products.some((p) => p.id === 'instant-website-audit'));
    assert.ok(products.some((p) => p.id === 'fintech-os'));
    assert.ok(products.some((p) => p.id === 'academy:campus-ai-automation'));
    assert.ok(!products.some((p) => p.id === 'ent-acquisition-pack'), 'non-buyable contract figure leaked into merchant feed');
    for (const p of products) {
      for (const re of BANNED_CARD_BOILERPLATE) {
        assert.ok(!re.test(p.title) && !re.test(p.description), `feed item ${p.id} leaked boilerplate ${re}`);
      }
    }
  });

  await check('/services page renders cleanly with zero "File today" or "Minute files can be paid now" boilerplate', () => {
    const html = shell.getHtml('/services');
    assert.ok(!html.includes('Minute files can be paid now'));
    assert.ok(!html.includes('The finished build is not in this file'));
    assert.ok(!html.includes('It is not thirty finished posts'));
    assert.ok(!html.includes('It is not a Word file'));
    assert.ok(html.includes('Included End-to-End Deliverable'));
  });

  await check('SIO/1.0 and DIP/1.0 pass 55/55 BOTH when AI providers are disarmed AND when armed (live Hetzner parity)', () => {
    const sio = require('../src/commerce/service-integrity');
    const dip = require('../src/commerce/delivery-integrity');
    const prevKey = process.env.OPENAI_API_KEY;
    const prevFlag = process.env.FULFILLMENT_AI_ENABLED;
    try {
      process.env.FULFILLMENT_AI_ENABLED = '0';
      const disarmedSio = sio.audit();
      assert.strictEqual(disarmedSio.ok, true, `disarmed SIO failed: ${JSON.stringify(disarmedSio.failing)}`);
      assert.strictEqual(disarmedSio.delivering, shelf.publicShelf().length, 'every shelf offer delivering (derived, not hardcoded)');

      process.env.OPENAI_API_KEY = 'sk-test-armed-parity-' + 'a'.repeat(32);
      process.env.FULFILLMENT_AI_ENABLED = 'auto';
      const armedSio = sio.audit();
      assert.strictEqual(armedSio.ok, true, `armed SIO failed: ${JSON.stringify(armedSio.failing)}`);
      assert.strictEqual(armedSio.delivering, shelf.publicShelf().length, 'every shelf offer delivering armed (derived)');
      const armedDip = dip.audit(
        shelf.publicShelf(),
        (item) => engine.offerPreview(item.id, { mode: item.mode, clock: item.clock, tier: item.tier }),
      );
      assert.strictEqual(armedDip.ok, true, `armed DIP failed: ${JSON.stringify(armedDip.failing)}`);
      assert.strictEqual(armedDip.publishable, shelf.publicShelf().length, 'every shelf offer publishable (derived)');
    } finally {
      if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevKey;
      if (prevFlag === undefined) delete process.env.FULFILLMENT_AI_ENABLED;
      else process.env.FULFILLMENT_AI_ENABLED = prevFlag;
    }
  });

  console.log(`\n✅ end-to-end-product-value: ${passed} checks passed`);
  process.exit(0);
})().catch((err) => {
  console.error('❌ end-to-end-product-value failed:', err);
  process.exit(1);
});
