'use strict';

/**
 * REGIONAL-EAA/1.0 — Localized EN / DE / FR / ES / RO public messaging &
 * checklist packs for the EU EAA/BFSG wedge (`instant-eaa-wcag-fix-kit`).
 *
 * Strictly honest: every language carries the automated-HTML-signals-only
 * disclaimer (never claims manual legal/EAA/VPAT certification).
 * Prices are always read live from public-shelf.js.
 */

const PROTOCOL = 'REGIONAL-EAA/1.0';
const SERVICE_ID = 'instant-eaa-wcag-fix-kit';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const PACKS = Object.freeze({
  en: Object.freeze({
    lang: 'en',
    region: 'EU / Global',
    headline: 'Fix basic HTML accessibility gaps fast (EAA/WCAG pre-check)',
    summary: 'Automated HTML check for missing lang attributes, missing image alt text, empty alt on content images, and unlabeled form inputs — delivered with a zero-dependency CLI fix kit.',
    ctaLabel: 'Run free scan',
    honestyNote: 'Basic automated HTML signals only; self-serve CLI kit, not manual legal or EAA certification.',
    checklist: ['Set a valid <html lang="..."> attribute', 'Add descriptive alt text to content images', 'Associate <label for="..."> or aria-label with form inputs'],
  }),
  de: Object.freeze({
    lang: 'de',
    region: 'DE / AT (BFSG)',
    headline: 'Basis-HTML-Barrierefreiheitslücken schnell beheben (BFSG/EAA-Vorprüfung)',
    summary: 'Automatisierte HTML-Prüfung auf fehlendes lang-Attribut, fehlende Bild-alt-Texte, leere alt-Attribute bei Inhaltsbildern und unbeschriftete Formularfelder — inkl. CLI-Fix-Kit ohne Abhängigkeiten.',
    ctaLabel: 'Kostenlos scannen',
    honestyNote: 'Nur automatisierte Basis-HTML-Signale; Self-Serve-CLI-Kit, keine manuelle Rechts- oder BFSG/EAA-Zertifizierung.',
    checklist: ['Gültiges <html lang="de">-Attribut setzen', 'Aussagekräftige alt-Texte für Inhaltsbilder ergänzen', '<label for="..."> oder aria-label an Formularfeldern verknüpfen'],
  }),
  fr: Object.freeze({
    lang: 'fr',
    region: 'FR / BE (EAA)',
    headline: 'Corrigez rapidement les erreurs HTML d’accessibilité de base (pré-contrôle EAA)',
    summary: 'Contrôle HTML automatisé : attribut lang manquant, textes alternatifs d’images absents ou vides et champs de formulaire sans étiquette — livré avec un kit CLI autonome.',
    ctaLabel: 'Lancer le scan gratuit',
    honestyNote: 'Signaux HTML automatisés de base uniquement ; kit CLI autonome, pas de certification juridique ou EAA manuelle.',
    checklist: ['Définir un attribut <html lang="fr"> valide', 'Ajouter des textes alt descriptifs aux images de contenu', 'Associer <label for="..."> ou aria-label aux champs de formulaire'],
  }),
  es: Object.freeze({
    lang: 'es',
    region: 'ES / EU (EAA)',
    headline: 'Corrige rápido fallos básicos de accesibilidad HTML (revisión previa EAA)',
    summary: 'Comprobación HTML automatizada de atributo lang ausente, textos alt faltantes o vacíos y campos de formulario sin etiqueta — con kit CLI sin dependencias.',
    ctaLabel: 'Ejecutar escaneo gratis',
    honestyNote: 'Solo señales HTML automatizadas básicas; kit CLI autónomo, no certificación legal o EAA manual.',
    checklist: ['Establecer <html lang="es"> válido', 'Añadir texto alt descriptivo en imágenes de contenido', 'Asociar <label for="..."> o aria-label a cada campo'],
  }),
  ro: Object.freeze({
    lang: 'ro',
    region: 'RO / EU (EAA)',
    headline: 'Repară rapid lipsurile de bază HTML pentru accesibilitate (pre-verificare EAA)',
    summary: 'Verificare HTML automată pentru atributul lang lipsă, texte alt lipsă/goale pe imagini de conținut și câmpuri de formular fără etichetă — livrată cu kit CLI fără dependențe.',
    ctaLabel: 'Rulează scanarea gratuită',
    honestyNote: 'Doar semnale HTML automate de bază; kit CLI self-serve, nu certificare juridică sau EAA manuală.',
    checklist: ['Setează un atribut <html lang="ro"> valid', 'Adaugă text alt descriptiv imaginilor de conținut', 'Asociază <label for="..."> sau aria-label câmpurilor de formular'],
  }),
});

function listSupportedLanguages() {
  return Object.keys(PACKS);
}

function getRegionalPack(langInput, opts = {}) {
  const norm = String(langInput || 'en').trim().toLowerCase().slice(0, 2);
  const pack = PACKS[norm] || PACKS.en;
  let listPriceUsd = null;
  let btcPriceUsd = null;
  let checkoutUrl = `${PUBLIC_ORIGIN}/checkout/?plan=${encodeURIComponent(SERVICE_ID)}`;
  try {
    const shelf = Array.isArray(opts.shelf) ? opts.shelf : require('./public-shelf').publicShelf();
    const row = shelf.find((r) => r && r.id === SERVICE_ID);
    if (row) {
      listPriceUsd = Number(row.priceUsd != null ? row.priceUsd : row.priceUSD) || null;
      btcPriceUsd = Number.isFinite(Number(row.priceBtcPayUsd)) ? Number(row.priceBtcPayUsd) : null;
      if (row.ctaHref) checkoutUrl = `${PUBLIC_ORIGIN}${row.ctaHref}`;
    }
  } catch (_) { /* keep null price rather than hardcoding */ }

  return {
    ok: true,
    protocol: PROTOCOL,
    serviceId: SERVICE_ID,
    supportedLanguages: listSupportedLanguages(),
    ...pack,
    listPriceUsd,
    btcPriceUsd,
    scanUrl: `${PUBLIC_ORIGIN}/accessibility-audit`,
    checkoutUrl,
  };
}

module.exports = {
  PROTOCOL,
  SERVICE_ID,
  PACKS,
  listSupportedLanguages,
  getRegionalPack,
};
