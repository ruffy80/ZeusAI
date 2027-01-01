'use strict';

/**
 * one-homepage.test.js — I18N/1.0 (WP-166) policy reversal.
 * The generic URL is ONE document for every country, presented in the
 * visitor's resolved language: explicit choice -> preference cookie ->
 * Accept-Language -> English (resolved at the SSR entry, src/index.js).
 * It is still not a set of language URLs: the canonical stays the bare
 * URL, no hreflang alternates are emitted, and the hand-written native
 * doors at /lang/:code remain the separate indexable layer.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
if (!process.env.ZEUS_STATE_DIR) {
  process.env.ZEUS_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'one-homepage-state-'));
}

const shell = require('../src/site/v2/shell');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('  ✓', name);
}

console.log('One homepage');

check('a Romanian request receives the same document in Romanian', () => {
  const html = shell.getHtml('/', { lang: 'ro', autoLang: 'ro', country: 'RO' });
  assert.match(html, /<html lang="ro"/);
  assert.match(html, /property="og:locale" content="ro_RO"/);
  assert.ok(html.includes('<h1 id="dtHeroH1">Vezi cum citesc motoarele AI site-ul tău. Repară-l. Dovedește-o semnat.</h1>'));
  assert.ok(html.includes('id="homeLocale"'));
  assert.ok(html.includes('Afișat în română — o poți schimba oricând din meniul de limbă de mai sus. Adresa nu se schimbă.'));
  assert.ok(html.includes('class="lang-switcher"'));
  assert.ok(html.includes('>Servicii</a>'), 'nav chrome renders in Romanian');
  assert.doesNotMatch(html, /hreflang/);
  assert.doesNotMatch(html, /googtrans/);
  assert.doesNotMatch(html, /id="homeAtlas"/);
  assert.match(html, /rel="canonical" href="https:\/\/zeusai\.pro\/"/);
});

check('an unknown locale falls back to the English document', () => {
  const html = shell.getHtml('/', { lang: 'xx' });
  assert.match(html, /<html lang="en"/);
  assert.match(html, /property="og:locale" content="en_US"/);
  assert.ok(html.includes('<h1 id="dtHeroH1">See how AI engines read your site. Fix it. Prove it signed.</h1>'));
  assert.ok(html.includes('Shown in English — change it any time from the language menu above. This address does not change.'));
});

check('a supported non-door language gets its lang tag with English strings', () => {
  const html = shell.getHtml('/', { lang: 'zh' });
  assert.match(html, /<html lang="zh"/);
  assert.ok(html.includes('<h1 id="dtHeroH1">See how AI engines read your site. Fix it. Prove it signed.</h1>'));
  assert.ok(html.includes('class="lang-switcher"'));
});

check('the server resolves the locale once and states it honestly', () => {
  const site = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
  assert.ok(site.includes('siteI18n.resolveLocale'), 'SSR entry resolves via src/site/i18n');
  assert.ok(!site.includes("const lang = 'en';"), 'no hardcoded English document remains');
  assert.ok(!site.includes('COUNTRY_TO_LANG'), 'no geo-IP language mapping was invented');
  assert.ok(site.includes("'Content-Language': lang"));
  assert.ok(!site.includes("'Content-Language': 'en'"));
  assert.ok(site.includes('Accept-Language, Accept-Encoding'), 'Vary carries Accept-Language');
  assert.ok(site.includes('buildLocaleCookie'), 'explicit choice is stored');
  const sov = fs.readFileSync(path.join(__dirname, '../src/site/sovereign-extensions.js'), 'utf8');
  assert.ok(!sov.includes("res.setHeader('X-Unicorn-Lang', 'en')"));
  assert.ok(sov.includes('separate_language_urls: false'));
  assert.ok(sov.includes('supported_langs: SUPPORTED_LANGS'), 'status reports the real supported set');
  assert.ok(!sov.includes("inLanguage: 'en'"), 'WebSite JSON-LD no longer claims English only');
  assert.ok(sov.includes('DOOR_LANGS'), 'JSON-LD inLanguage lists the presentation languages');
});

console.log(`\n✅ one-homepage: ${passed} tests passed`);
process.exit(0);
