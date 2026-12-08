'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const ussb = require('../backend/modules/unicorn-site-synaptic-bridge');
const sal = require('../backend/modules/sovereign-autonomy-loop');

test('USSB/1.0 unifies all 55 publicShelf + 18 verticals + 3 Academy tiers with 100% buyability', () => {
  const unified = ussb.getUnifiedCatalog();
  assert.ok(unified.items.length >= 58, `Expected >= 58 unified SKUs, got ${unified.items.length}`);
  const unbuyable = unified.items.filter((i) => !i.buyable);
  assert.equal(unbuyable.length, 0, `Unbuyable SKUs found: ${JSON.stringify(unbuyable)}`);
  assert.ok(unified.items.some((i) => i.id === 'academy:pro' && i.priceUsd === 99));
  assert.ok(unified.items.some((i) => i.id === 'fintech-os' && i.priceUsd === 4999));
  assert.ok(unified.mappedUnicornModules.length >= 5);
});

test('USSB/1.0 synaptic sync probes Site↔Backend link and feeds Singularity Matrix catalogItems', async () => {
  const st = await ussb.runSynapticSync({
    fetchImpl: async () => ({ ok: true, status: 200 }),
  });
  assert.equal(st.ok, true);
  assert.equal(st.protocol, 'USSB/1.0');
  assert.equal(st.sync.siteLinkOk, true);
  assert.equal(st.buyabilityRatio, 100);

  const matrix = sal.getSingularityMatrix();
  assert.ok(matrix.agentEconomy.catalogItems >= 58, `Singularity Matrix catalogItems should be >= 58, got ${matrix.agentEconomy.catalogItems}`);
});
