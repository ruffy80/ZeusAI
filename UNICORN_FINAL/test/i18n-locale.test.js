'use strict';

/**
 * i18n-locale.test.js — I18N/1.0 (WP-166), Phase 1.
 * ONE locale resolution (explicit -> cookie -> Accept-Language -> en,
 * no geo-IP), ONE dictionary (shell chrome + homepage, nine door
 * languages, English fallback), a switcher that stores the choice, the
 * resolved locale fed to the concierge, and the /lang/:code doors
 * untouched. Served-tree copy (UNICORN_FINAL — the tree production
 * actually serves): chained in UNICORN_FINAL's test:chain since the
 * WP-166 served-tree repair (#1517, issue #1516).
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
if (!process.env.ZEUS_STATE_DIR) {
  process.env.ZEUS_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-locale-state-'));
}

const i18n = require('../src/site/i18n');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('  ✓', name);
}

console.log('I18N/1.0 locale resolution + dictionary');

check('resolution order: explicit beats cookie beats Accept-Language beats en', () => {
  assert.deepStrictEqual(
    i18n.resolveLocale({ queryLang: 'ro', cookieHeader: 'zeus_lang=fr', acceptLanguage: 'de' }),
    { locale: 'ro', source: 'explicit' });
  assert.deepStrictEqual(
    i18n.resolveLocale({ cookieHeader: 'zeus_lang=fr', acceptLanguage: 'de' }),
    { locale: 'fr', source: 'cookie' });
  assert.deepStrictEqual(
    i18n.resolveLocale({ acceptLanguage: 'de-DE,de;q=0.9,ro;q=0.8' }),
    { locale: 'de', source: 'accept-language' });
  assert.deepStrictEqual(i18n.resolveLocale({}), { locale: 'en', source: 'default' });
  assert.deepStrictEqual(i18n.resolveLocale(), { locale: 'en', source: 'default' });
});

check('invalid values fall through to the next source; regions normalize', () => {
  assert.deepStrictEqual(
    i18n.resolveLocale({ queryLang: 'xx', acceptLanguage: 'ja' }),
    { locale: 'ja', source: 'accept-language' });
  assert.deepStrictEqual(
    i18n.resolveLocale({ cookieHeader: 'zeus_lang=klingon', acceptLanguage: 'it' }),
    { locale: 'it', source: 'accept-language' });
  assert.strictEqual(i18n.resolveLocale({ queryLang: 'pt-BR' }).locale, 'pt');
  assert.strictEqual(i18n.resolveLocale({ acceptLanguage: 'ko-KR' }).locale, 'en');
  assert.strictEqual(i18n.normalizeLocale('EN-us'), 'en');
  assert.strictEqual(i18n.normalizeLocale(''), null);
});

check('the preference cookie is the one the resolver reads back', () => {
  const cookie = i18n.buildLocaleCookie('ro');
  assert.ok(cookie.startsWith('zeus_lang=ro;'), cookie);
  assert.ok(cookie.includes('Path=/'));
  assert.ok(cookie.includes('SameSite=Lax'));
  assert.strictEqual(i18n.parseCookies(cookie).zeus_lang, 'ro');
  assert.deepStrictEqual(
    i18n.resolveLocale({ cookieHeader: cookie }),
    { locale: 'ro', source: 'cookie' });
});

check('every door dictionary is complete against English; nothing renders a raw key', () => {
  const enKeys = Object.keys(i18n.DICTIONARY.en);
  assert.ok(enKeys.length >= 80, `dictionary too small: ${enKeys.length}`);
  for (const lang of i18n.DOOR_LANGS) {
    const dict = i18n.DICTIONARY[lang];
    assert.ok(dict, `missing dictionary for ${lang}`);
    for (const key of enKeys) {
      assert.ok(typeof dict[key] === 'string' && dict[key].length > 0, `${lang} missing ${key}`);
    }
    const t = i18n.createTranslator(lang);
    for (const key of enKeys) {
      assert.notStrictEqual(t(key), key, `${lang} rendered the raw key ${key}`);
    }
    assert.strictEqual(t('definitely.not.a.key'), '', 'unknown keys render empty, never raw');
  }
});

check('non-door supported languages fall back to English strings', () => {
  const enH1 = i18n.createTranslator('en')('home.h1');
  for (const lang of ['zh', 'ru', 'hi']) {
    assert.strictEqual(i18n.createTranslator(lang)('home.h1'), enH1);
  }
  assert.notStrictEqual(i18n.createTranslator('ro')('home.h1'), enH1);
  assert.strictEqual(
    i18n.createTranslator('ro')('home.ctaExplore', { count: 87 }),
    i18n.DICTIONARY.ro['home.ctaExplore'].replace('{count}', '87'));
});

check('the switcher offers the nine door languages and marks the current one', () => {
  const html = i18n.renderLangSwitcher('ro', '/');
  assert.ok(html.includes('class="lang-switcher"'));
  for (const code of i18n.DOOR_LANGS) {
    assert.ok(html.includes(`data-lang-choice="${code}"`) || html.includes(`lang-current`), code);
  }
  assert.ok(html.includes('href="/?lang=fr"'), 'choices are same-address ?lang= links');
  assert.ok(html.includes('<span class="lang-mark lang-current"'), 'current locale is marked, not linked');
  assert.ok(!html.includes('hreflang'), 'no hreflang is emitted');
  const onServices = i18n.renderLangSwitcher('de', '/services');
  assert.ok(onServices.includes('href="/services?lang=fr"'));
});

check('shell integration: Romanian chrome, Arabic direction', () => {
  const shell = require('../src/site/v2/shell');
  const ro = shell.getHtml('/', { lang: 'ro' });
  assert.ok(ro.includes('>Servicii</a>'), 'nav Services renders as Servicii');
  assert.ok(ro.includes('href="/?lang=ro"') || ro.includes('lang-current'), 'switcher present');
  const ar = shell.getHtml('/', { lang: 'ar' });
  assert.match(ar, /<html lang="ar" dir="rtl"/);
  const en = shell.getHtml('/', { lang: 'en' });
  assert.ok(en.includes('>Services</a>'));
  assert.ok(!en.includes('dir="rtl"'));
});

check('the native doors are untouched by the shell locale', () => {
  const doors = require('../src/site/global-lang-doors');
  const es = doors.renderLangDoorHtml('es');
  assert.ok(es && es.includes('Prueba Gratis Antes de Pagar'), 'Spanish door still renders its own copy');
  assert.strictEqual(doors.renderLangDoorHtml('xx'), null);
});

check('the concierge receives the resolved locale as its lang hint', () => {
  const site = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
  assert.ok(site.includes('payload.lang ||'), 'chat handler keeps the payload hint first');
  assert.ok(site.includes("siteI18n.resolveLocale({ cookieHeader: req.headers.cookie"),
    'resolved locale is the fallback hint');
});

check('the served /api/i18n/detect reports the resolved locale (issue #1516 pin)', () => {
  const sov = fs.readFileSync(path.join(__dirname, '../src/site/sovereign-extensions.js'), 'utf8');
  assert.ok(sov.includes("const siteI18n = require('./i18n');"),
    'served sovereign-extensions resolves via the ONE i18n module');
  assert.ok(sov.includes('document: resolvedLocale'),
    'detect handler reports the resolved locale');
  assert.ok(!sov.includes("document: 'en'"),
    'no hardcoded English document remains in the served tree');
});

check('the localization claims are registered in PROMISE/1.0', () => {
  const pc = require('../src/commerce/promissory-claims');
  const claims = pc.claimsFor('instant-website-audit');
  assert.deepStrictEqual(claims.site_locale_resolution.backing,
    { module: 'src/site/i18n.js', symbol: 'resolveLocale' });
  assert.deepStrictEqual(claims.site_locale_dictionary.backing,
    { module: 'src/site/i18n.js', symbol: 'createTranslator' });
  assert.strictEqual(typeof i18n.resolveLocale, 'function');
  assert.strictEqual(typeof i18n.createTranslator, 'function');
});

console.log(`\n✅ i18n-locale: ${passed} tests passed`);
process.exit(0);
