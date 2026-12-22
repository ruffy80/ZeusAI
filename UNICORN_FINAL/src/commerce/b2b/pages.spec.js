'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const offers = require('./offers.json');
const pages = require('./pages');

test('each preview has a reachable card, valid sample, three plans and a separate inquiry', () => {
  assert.equal(new Set(offers.map(o => o.id)).size, 6);
  assert.equal(pages.find('../index'), undefined);
  const cards = pages.cards();
  const home = pages.cards(true);
  for (const [i, offer] of offers.entries()) {
    assert.equal(offer.slug, '/services/' + offer.id);
    assert.ok(cards.includes('href="' + offer.slug + '"'));
    assert.equal(home.includes(offer.slug), i === 0 || i === 5);
    const page = pages.detail(pages.find(offer.id));
    assert.ok(page.includes('data-project="' + offer.id + '"'));
    assert.match(page, /data-findings/);
    assert.match(page, /method="post" action="\/project-tools\/request"/);
    assert.doesNotMatch(page, /\/checkout|<script/);
    assert.equal((page.match(/name="tier"/g) || []).length, 3);
    for (const price of offer.priceUSD) assert.ok(page.includes('$' + price.toLocaleString('en-US')));
    const sample = page.match(/<textarea[^>]*>([^<]*)<\/textarea>/)[1];
    const json = sample.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    assert.deepEqual(JSON.parse(json), require('./' + offer.id).sample);
  }
});
