'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { evaluateAgentReadinessV2 } = require('../backend/lib/agent-readiness-v2');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓', name);
}

check('passes complete accessible checkout HTML with commercial facts and change-password', () => {
  const html = `
    <html><head>
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Audit',
        offers: {
          '@type': 'Offer',
          price: 49,
          priceCurrency: 'USD',
          shippingDetails: { '@type': 'OfferShippingDetails' },
          hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy' },
        },
      })}</script>
    </head><body>
      <form>
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="email" />
        <label for="pw">Password</label>
        <input id="pw" name="password" type="password" autocomplete="current-password" />
        <button type="submit">Continue</button>
      </form>
    </body></html>`;
  const r = evaluateAgentReadinessV2({ html, changePasswordStatus: 302 });
  assert.strictEqual(r.score, 100);
  assert.strictEqual(r.measuredChecks, 4);
  assert.strictEqual(r.passedChecks, 4);
  assert.ok(/does not guarantee/i.test(r.honestyNote));
});

check('fails missing autocomplete, missing labels, 404 change-password, and missing commercial facts', () => {
  const html = `<form><input name="email" type="email" /><input name="cc-number" autocomplete="off" /></form>`;
  const r = evaluateAgentReadinessV2({ html, changePasswordStatus: 404 });
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.strictEqual(byId.autocomplete_attributes.status, 'fail');
  assert.strictEqual(byId.labelled_forms.status, 'fail');
  assert.strictEqual(byId.well_known_change_password.status, 'fail');
  assert.strictEqual(byId.commercial_facts_present.status, 'fail');
  assert.strictEqual(r.score, 0);
});

check('marks unprobed change-password as not_checked and keeps score null when nothing measured', () => {
  const r = evaluateAgentReadinessV2({ html: '<html><body><p>Hello world</p></body></html>' });
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.strictEqual(byId.well_known_change_password.status, 'not_checked');
  assert.strictEqual(byId.autocomplete_attributes.status, 'not_applicable');
  assert.strictEqual(byId.labelled_forms.status, 'not_applicable');
  assert.strictEqual(byId.commercial_facts_present.status, 'fail');
  assert.strictEqual(r.measuredChecks, 1);
  assert.strictEqual(r.score, 0);
});

check('accepts wrapped labels and aria-label controls cleanly', () => {
  const html = `<form><label>Work email <input type="email" name="email" autocomplete="email" /></label><input type="text" aria-label="Company website" /></form>`;
  const r = evaluateAgentReadinessV2({ html });
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.strictEqual(byId.labelled_forms.status, 'pass');
  assert.strictEqual(byId.autocomplete_attributes.status, 'pass');
});

check('GBP shared/virtual-office flag uses strictly honest "reported risk" framing', () => {
  const r = evaluateAgentReadinessV2({
    html: '<p>$49 digital delivery, 14-day refund policy</p>',
    hasDisplayedAddress: true,
    isSharedOrVirtualOffice: true,
  });
  const gbp = r.checks.find((c) => c.id === 'gbp_local_risk_flag');
  assert.ok(gbp);
  assert.strictEqual(gbp.status, 'fail');
  assert.ok(/reported risk/i.test(gbp.fix));
  assert.ok(/not confirmed google policy/i.test(gbp.fix));
});

console.log(`\n✅ agent-readiness-v2: ${passed} tests passed`);
