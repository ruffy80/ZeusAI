// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZPVP/1.0 — ZeusAI Global Viral Distribution + AI-Visibility Passport
//   /global        Global free AI-visibility checker landing (English)
//   /india         India regional landing (INR-aware copy, WhatsApp-first)
//   /dubai         Dubai/UAE regional landing (AED-aware copy, EN)
//   /monaco        Monaco regional landing (EUR-aware copy, FR)
//   /scans         Global public-scans index by country / city / industry
//   /india/scans   India-filtered view of the same index
//   /dubai/scans   UAE-filtered view of the same index
//   /monaco/scans  Monaco-filtered view of the same index
//   /passport/:host.svg  Embeddable signed AI-Visibility Passport badge
// Honesty contract: every score, date and rank rendered here comes from a
// real persisted scan (ACME/1.0) or the live AI-Readiness World Index
// (AIWI/1.0). Geography is never invented: country only from an
// unambiguous ccTLD or curated pilot metadata; city only when curated.
// =====================================================================
'use strict';

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const PROTOCOL = 'ZPVP/1.0';

// ---------------------------------------------------------------------------
// Curated pilot metadata — the ONLY source of city-level geography.
// Scores and failed checks are the measured results of the 2026-12-24
// India pilot scans (see zeusai-india-pilot-val1-2026-12-24.md). These rows
// seed the index so the pilot businesses have passport pages even before
// their records age through the live stores; live scan records with the
// same host always win (newest wins in buildGlobalScanIndex).
// ---------------------------------------------------------------------------
const INDIA_SCANS = Object.freeze([
  { name: 'Jehovah Dental Centre', host: 'jehovahdentalcentre.com', city: 'Chennai', industry: 'Dental clinic', score: 25, failedChecks: ['Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Sri Sai Kirupa Dental Clinic', host: 'srisaikirupadental.com', city: 'Chennai', industry: 'Dental clinic', score: 25, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Thanjai Dental Elite', host: 'thanjaidental.in', city: 'Thanjavur', industry: 'Dental clinic', score: 25, failedChecks: ['Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Kasmanda Palace', host: 'kasmandapalace.com', city: 'Mussoorie', industry: 'Hotel', score: 33, failedChecks: ['Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Primo Legal', host: 'primolegal.in', city: 'Mumbai', industry: 'Law firm', score: 33, failedChecks: ['Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', '/llms.txt', 'XML sitemap'] },
  { name: 'Reveries', host: 'reveries.in', city: 'Rishikesh', industry: 'Hotel', score: 33, failedChecks: ['Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Dutta and Dutta', host: 'duttaandduttaadvocates.com', city: 'Kolkata', industry: 'Law firm', score: 33, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'ASP Advocates', host: 'asplaw.in', city: 'New Delhi', industry: 'Law firm', score: 42, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'Content-Security-Policy', 'XML sitemap'] },
  { name: 'Hotel Ketan', host: 'hotelketan.com', city: 'Pune', industry: 'Hotel', score: 50, failedChecks: ['Meta description', 'Single H1', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'XML sitemap'] },
  { name: 'CPS Legal', host: 'cpslegal.in', city: 'Delhi-NCR / Prayagraj', industry: 'Law firm', score: 50, failedChecks: ['Meta description', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt'] },
  { name: 'Villa Shanti', host: 'lavillashanti.com', city: 'Pondicherry', industry: 'Hotel', score: 50, failedChecks: ['Meta description', 'Single H1', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', '/llms.txt'] },
  { name: "B'Canti Beach Resort", host: 'bcantibeachresort.com', city: 'Varkala', industry: 'Hotel', score: 50, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'HSTS', '/llms.txt'] },
  { name: 'Nada Brahma Beach Resort', host: 'nadabrahmagoa.com', city: 'Goa', industry: 'Hotel', score: 58, failedChecks: ['Single H1', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'ALS Solicitors & Advocates', host: 'alssolicitors.com', city: 'New Delhi', industry: 'Law firm', score: 67, failedChecks: ['Single H1', 'OpenGraph cards', 'HSTS', '/llms.txt'] },
  { name: 'The Tamarind', host: 'thetamarind.com', city: 'Goa', industry: 'Hotel', score: 75, failedChecks: ['JSON-LD structured data', 'OpenGraph cards', '/llms.txt'] },
]);

// Dubai/UAE pilot scans (2026-12-24, live zeus_free_ai_visibility_check).
// Same honesty contract as INDIA_SCANS: measured scores + failed checks only.
const AE_SCANS = Object.freeze([
  { name: 'Armada Avenue Hotel', host: 'armadaavenuehotel.com', city: 'Dubai', industry: 'Hotel', score: 42, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'XML sitemap'] },
  { name: 'Bonnington Tower', host: 'bonningtontower.com', city: 'Dubai', industry: 'Hotel', score: 58, failedChecks: ['Meta description', 'Single H1', 'HSTS', 'Content-Security-Policy', '/llms.txt'] },
  { name: 'Nuran Marina Serviced Residences', host: 'nuran.com', city: 'Dubai', industry: 'Hotel', score: 25, failedChecks: ['SEO Title Tag', 'Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt'] },
  { name: 'Rove Hotels', host: 'rovehotels.com', city: 'Dubai', industry: 'Hotel', score: 92, failedChecks: ['/llms.txt'] },
  { name: 'CosmeSurge', host: 'cosmesurge.com', city: 'Dubai', industry: 'Aesthetic clinic', score: 67, failedChecks: ['Single H1', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'DAMAC Properties', host: 'damacproperties.com', city: 'Dubai', industry: 'Real estate', score: 25, failedChecks: ['HTTP 200 Reachability', 'Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Jumeirah', host: 'jumeirah.com', city: 'Dubai', industry: 'Hotel', score: 92, failedChecks: ['Single H1'] },
  { name: 'Address Hotels', host: 'addresshotels.com', city: 'Dubai', industry: 'Hotel', score: 25, failedChecks: ['HTTP 200 Reachability', 'Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', '/llms.txt', 'XML sitemap'] },
  // Dubai pilot wave 2 (2026-12-24, live zeus_free_ai_visibility_check;
  // measured scores + claimed failed checks only — the scanner's
  // HTTP-200 reachability flag was recorded in the pilot file but is
  // not claimed here, same convention as wave 1).
  { name: 'Dr. Joy Dental Clinic', host: 'drjoydentalclinic.com', city: 'Dubai', industry: 'Dental clinic', score: 25, failedChecks: ['Meta description', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'Driven Properties', host: 'drivenproperties.com', city: 'Dubai', industry: 'Real estate', score: 33, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'XML sitemap'] },
  { name: 'CEIA Clinic', host: 'ceiaclinic.com', city: 'Dubai', industry: 'Aesthetic clinic', score: 42, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'XML sitemap'] },
  { name: 'XVA Art Hotel', host: 'xvahotel.com', city: 'Dubai', industry: 'Hotel', score: 58, failedChecks: ['Single H1', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'AMADÉ Private Concierge', host: 'theamade.com', city: 'Dubai', industry: 'Concierge', score: 58, failedChecks: ['Canonical URL', 'HSTS', 'Content-Security-Policy', '/llms.txt', 'XML sitemap'] },
  { name: 'haus & haus', host: 'hausandhaus.com', city: 'Dubai', industry: 'Real estate', score: 67, failedChecks: ['SEO Title Tag', 'Single H1', 'JSON-LD structured data', '/llms.txt'] },
  { name: 'Orfali Bros Bistro', host: 'orfalibros.com', city: 'Dubai', industry: 'Restaurant', score: 75, failedChecks: ['Single H1', 'HSTS', 'Content-Security-Policy'] },
  { name: 'QOS Concierge', host: 'qosconcierge.com', city: 'Dubai', industry: 'Concierge', score: 92, failedChecks: ['/llms.txt'] },
]);

// Monaco pilot scans (2026-12-24, live zeus_free_ai_visibility_check).
const MC_SCANS = Object.freeze([
  { name: 'Hotel Miramar', host: 'hotelmiramar.mc', city: 'Monaco', industry: 'Hotel', score: 25, failedChecks: ['SEO Title Tag', 'Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', 'XML sitemap'] },
  { name: 'Port Palace', host: 'portpalace.com', city: 'Monaco', industry: 'Hotel', score: 67, failedChecks: ['Meta description', 'Canonical URL', 'Content-Security-Policy', '/llms.txt'] },
  { name: 'Rampoldi Monte-Carlo', host: 'rampoldi.mc', city: 'Monaco', industry: 'Restaurant', score: 42, failedChecks: ['Meta description', 'Single H1', 'Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'XML sitemap'] },
  { name: 'Hotel Metropole Monte-Carlo', host: 'metropole.com', city: 'Monaco', industry: 'Hotel', score: 50, failedChecks: ['Meta description', 'Single H1', 'JSON-LD structured data', 'OpenGraph cards', 'Content-Security-Policy', '/llms.txt'] },
  { name: 'Monte-Carlo SBM', host: 'montecarlosbm.com', city: 'Monaco', industry: 'Hotel', score: 67, failedChecks: ['SEO Title Tag', 'Single H1', 'JSON-LD structured data', '/llms.txt'] },
  // Monaco pilot wave 2 (2026-12-24, live scans; measured scores +
  // claimed failed checks only, same convention as the Dubai rows).
  { name: 'BARNES | Valeri Agency', host: 'valeri-agency.com', city: 'Monaco', industry: 'Real estate', score: 50, failedChecks: ['Canonical URL', 'JSON-LD structured data', 'OpenGraph cards', 'HSTS', 'Content-Security-Policy', '/llms.txt'] },
  { name: "Miells — Christie's International Real Estate", host: 'miells.com', city: 'Monaco', industry: 'Real estate', score: 83, failedChecks: ['Canonical URL', 'AI Crawler Access (/robots.txt)'] },
]);

// All curated regional pilots, one lookup surface for geography + index.
const CURATED_REGIONS = Object.freeze([
  { country: 'India', countryCode: 'IN', rows: INDIA_SCANS },
  { country: 'United Arab Emirates', countryCode: 'AE', rows: AE_SCANS },
  { country: 'Monaco', countryCode: 'MC', rows: MC_SCANS },
]);

// Unambiguous ccTLD -> country. Ambiguous TLDs (ai, io, co, me, tv, gg…)
// are deliberately absent: no geography is inferred from them.
const CCTLD_COUNTRY = Object.freeze({
  in: ['India', 'IN'], uk: ['United Kingdom', 'UK'], pt: ['Portugal', 'PT'], ro: ['Romania', 'RO'],
  de: ['Germany', 'DE'], fr: ['France', 'FR'], es: ['Spain', 'ES'], it: ['Italy', 'IT'],
  nl: ['Netherlands', 'NL'], ie: ['Ireland', 'IE'], au: ['Australia', 'AU'], nz: ['New Zealand', 'NZ'],
  ca: ['Canada', 'CA'], us: ['United States', 'US'], br: ['Brazil', 'BR'], mx: ['Mexico', 'MX'],
  ae: ['United Arab Emirates', 'AE'], sg: ['Singapore', 'SG'], hk: ['Hong Kong', 'HK'], jp: ['Japan', 'JP'],
  kr: ['South Korea', 'KR'], za: ['South Africa', 'ZA'], pk: ['Pakistan', 'PK'], bd: ['Bangladesh', 'BD'],
  lk: ['Sri Lanka', 'LK'], np: ['Nepal', 'NP'], ph: ['Philippines', 'PH'], id: ['Indonesia', 'ID'],
  my: ['Malaysia', 'MY'], th: ['Thailand', 'TH'], vn: ['Vietnam', 'VN'], pl: ['Poland', 'PL'],
  se: ['Sweden', 'SE'], no: ['Norway', 'NO'], dk: ['Denmark', 'DK'], fi: ['Finland', 'FI'],
  ch: ['Switzerland', 'CH'], mc: ['Monaco', 'MC'], at: ['Austria', 'AT'], be: ['Belgium', 'BE'], cz: ['Czechia', 'CZ'],
  gr: ['Greece', 'GR'], tr: ['Türkiye', 'TR'], il: ['Israel', 'IL'], eg: ['Egypt', 'EG'],
  ar: ['Argentina', 'AR'], cl: ['Chile', 'CL'], pe: ['Peru', 'PE'], ke: ['Kenya', 'KE'],
  ng: ['Nigeria', 'NG'], eu: ['European Union', 'EU'],
});

const AIWI_CATEGORY_INDUSTRY = Object.freeze({
  ai: 'AI',
  devtools: 'Developer tools',
  saas: 'SaaS',
  commerce: 'Commerce',
  enterprise: 'Enterprise software',
  crypto: 'Crypto / Web3',
  media: 'Media & publishing',
  community: 'Not classified',
});

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escXml(s) {
  return esc(s);
}

function sanitizeHost(raw) {
  const host = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\.svg$/i, '')
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/[^a-z0-9.-]/g, '')
    .slice(0, 120);
  if (!host || host.length < 3 || !host.includes('.')) return null;
  return host;
}

function classifyHost(rawHost) {
  const host = sanitizeHost(rawHost);
  if (!host) return { country: null, countryCode: null };
  for (const region of CURATED_REGIONS) {
    const curated = region.rows.find((r) => r.host === host);
    if (curated) return { country: region.country, countryCode: region.countryCode, city: curated.city, industry: curated.industry, name: curated.name };
  }
  const tld = host.split('.').pop();
  const hit = CCTLD_COUNTRY[tld];
  if (hit) return { country: hit[0], countryCode: hit[1] };
  return { country: null, countryCode: null };
}

function scoreColor(score) {
  if (!Number.isFinite(Number(score))) return '#64748b';
  const s = Number(score);
  if (s >= 90) return '#059669';
  if (s >= 75) return '#0284c7';
  if (s >= 50) return '#d97706';
  return '#dc2626';
}

function fmtDate(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------
// Index building (pure — unit-testable with fixture inputs)
// ---------------------------------------------------------------------------

function normalizeAiwiEntry(e) {
  if (!e || !e.host) return null;
  const host = sanitizeHost(e.host);
  if (!host || !Number.isFinite(Number(e.score))) return null;
  const geo = classifyHost(host);
  return {
    host,
    name: geo.name || e.label || host,
    country: geo.country,
    countryCode: geo.countryCode,
    city: geo.city || null,
    industry: geo.industry || AIWI_CATEGORY_INDUSTRY[e.category] || 'Not classified',
    score: Math.max(0, Math.min(100, Math.round(Number(e.score)))),
    passedCount: Number.isFinite(Number(e.passedCount)) ? Number(e.passedCount) : null,
    checksTotal: Number.isFinite(Number(e.checksTotal)) ? Number(e.checksTotal) : 12,
    scannedAt: e.scannedAt || null,
    source: 'aiwi',
  };
}

function normalizeAcmeAudit(a) {
  if (!a || !a.host) return null;
  const host = sanitizeHost(a.host);
  const rawScore = a.score != null ? a.score : a.liveScore;
  if (!host || !Number.isFinite(Number(rawScore))) return null;
  const geo = classifyHost(host);
  const checks = Array.isArray(a.checks) ? a.checks : [];
  return {
    host,
    name: geo.name || a.title || host,
    country: geo.country,
    countryCode: geo.countryCode,
    city: geo.city || null,
    industry: geo.industry || 'Not classified',
    score: Math.max(0, Math.min(100, Math.round(Number(rawScore)))),
    passedCount: Number.isFinite(Number(a.passedCount)) ? Number(a.passedCount) : checks.filter((c) => c && (c.pass === true || c.passed === true)).length,
    checksTotal: Number.isFinite(Number(a.checksTotal)) ? Number(a.checksTotal) : (checks.length || 12),
    scannedAt: a.scannedAt || null,
    source: 'acme',
  };
}

function curatedEntry(r, country = 'India', countryCode = 'IN') {
  return {
    host: r.host,
    name: r.name,
    country,
    countryCode,
    city: r.city,
    industry: r.industry,
    score: r.score,
    passedCount: null,
    checksTotal: 12,
    scannedAt: '2026-12-24T00:00:00.000Z',
    source: 'pilot',
    failedChecks: Array.isArray(r.failedChecks) ? r.failedChecks.slice() : [],
  };
}

function computeRanks(entries) {
  const byKey = new Map();
  const push = (key, e) => {
    if (!key) return;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(e);
  };
  for (const e of entries) {
    if (e.city && e.industry) push(`city|${e.city}|${e.industry}`, e);
    if (e.country && e.industry) push(`country|${e.country}|${e.industry}`, e);
  }
  const cmp = (a, b) => (b.score - a.score)
    || ((b.passedCount || 0) - (a.passedCount || 0))
    || String(b.scannedAt || '').localeCompare(String(a.scannedAt || ''));
  const ranks = new Map();
  for (const [key, list] of byKey) {
    const sorted = list.slice().sort(cmp);
    sorted.forEach((e, i) => {
      if (!ranks.has(e.host)) ranks.set(e.host, {});
      const r = ranks.get(e.host);
      if (key.startsWith('city|')) { r.cityRank = i + 1; r.cityTotal = sorted.length; }
      else { r.countryRank = i + 1; r.countryTotal = sorted.length; }
    });
  }
  return entries.map((e) => Object.assign({}, e, ranks.get(e.host) || {}));
}

function buildGlobalScanIndex({ aiwiEntries = [], acmeAudits = [] } = {}) {
  const byHost = new Map();
  const consider = (entry) => {
    if (!entry) return;
    const prev = byHost.get(entry.host);
    if (!prev) { byHost.set(entry.host, entry); return; }
    const prevT = Date.parse(prev.scannedAt || '') || 0;
    const nextT = Date.parse(entry.scannedAt || '') || 0;
    if (nextT >= prevT) byHost.set(entry.host, entry);
  };
  for (const region of CURATED_REGIONS) {
    for (const r of region.rows) consider(curatedEntry(r, region.country, region.countryCode));
  }
  for (const e of aiwiEntries || []) consider(normalizeAiwiEntry(e));
  for (const a of acmeAudits || []) consider(normalizeAcmeAudit(a));
  const entries = computeRanks(Array.from(byHost.values()));
  entries.sort((a, b) => (b.score - a.score) || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
  const countries = new Map();
  const cities = new Map();
  const industries = new Map();
  for (const e of entries) {
    if (e.country) countries.set(e.country, (countries.get(e.country) || 0) + 1);
    if (e.city) cities.set(e.city, (cities.get(e.city) || 0) + 1);
    industries.set(e.industry, (industries.get(e.industry) || 0) + 1);
  }
  return {
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    total: entries.length,
    entries,
    countries: Array.from(countries.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    cities: Array.from(cities.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    industries: Array.from(industries.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    honesty: 'Scores, dates and ranks are computed only from real persisted scans (ACME/1.0), the live AI-Readiness World Index (AIWI/1.0) and the curated 2026-12-24 regional pilot records (India, Dubai/UAE, Monaco). Country is shown only when it comes from an unambiguous ccTLD or curated pilot metadata; city only when curated. Nothing here is estimated.',
  };
}

function collectGlobalScanIndex() {
  let aiwiEntries = [];
  let acmeAudits = [];
  try {
    const aiwi = require('../../backend/modules/ai-readiness-world-index');
    const lb = aiwi.getLeaderboard({ limit: 500, scannedOnly: true });
    aiwiEntries = (lb && Array.isArray(lb.entries)) ? lb.entries : [];
  } catch (_) { /* index still serves ACME + curated rows */ }
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    if (acme && typeof acme.listPersistedAudits === 'function') {
      acmeAudits = acme.listPersistedAudits({ limit: 500, sort: 'recent' }) || [];
    }
  } catch (_) { /* index still serves AIWI + curated rows */ }
  return buildGlobalScanIndex({ aiwiEntries, acmeAudits });
}

function getPassportEntry(host, index) {
  const clean = sanitizeHost(host);
  if (!clean) return null;
  const idx = index || collectGlobalScanIndex();
  return idx.entries.find((e) => e.host === clean) || null;
}

function rankLabel(entry) {
  if (!entry) return null;
  if (entry.cityRank && entry.city) {
    return `#${entry.cityRank} of ${entry.cityTotal} ${String(entry.industry).toLowerCase()}s scanned in ${entry.city}`;
  }
  if (entry.countryRank && entry.country) {
    return `#${entry.countryRank} of ${entry.countryTotal} ${String(entry.industry).toLowerCase()}s scanned in ${entry.country}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Share links (universal: WhatsApp, Telegram, X, LinkedIn, Facebook, copy)
// ---------------------------------------------------------------------------

function buildShareLinks({ url, text }) {
  const u = String(url || '');
  const t = String(text || '');
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${t} ${u}`.trim())}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}`,
    x: `https://x.com/intent/tweet?text=${encodeURIComponent(`${t} ${u}`.trim())}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}&quote=${encodeURIComponent(t)}`,
    copyText: u,
  };
}

function renderShareRowHtml(links, nonce) {
  const N = nonce ? ` nonce="${esc(nonce)}"` : '';
  return `<div class="share-row" role="group" aria-label="Share">
    <a class="share-btn" href="${esc(links.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>
    <a class="share-btn" href="${esc(links.telegram)}" target="_blank" rel="noopener">Telegram</a>
    <a class="share-btn" href="${esc(links.x)}" target="_blank" rel="noopener">X</a>
    <a class="share-btn" href="${esc(links.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>
    <a class="share-btn" href="${esc(links.facebook)}" target="_blank" rel="noopener">Facebook</a>
    <button type="button" class="share-btn" data-copy-link="${esc(links.copyText)}">Copy link</button>
  </div>
  <script${N}>document.addEventListener('click',function(ev){var b=ev.target&&ev.target.closest?ev.target.closest('[data-copy-link]'):null;if(!b)return;var v=b.getAttribute('data-copy-link');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(function(){b.textContent='Copied ✓';setTimeout(function(){b.textContent='Copy link';},1600);});}});</script>`;
}

// ---------------------------------------------------------------------------
// AI-Visibility Passport — signed badge + passport section
// ---------------------------------------------------------------------------

function buildPassportBadgeSvg(entry, cert) {
  const leftText = 'ZeusAI AI-Visibility Passport';
  if (!entry || !Number.isFinite(Number(entry.score))) {
    const rightText = 'Not scanned yet — free check';
    const leftW = Math.max(170, leftText.length * 6.5 + 16);
    const rightW = Math.max(150, rightText.length * 6.5 + 18);
    const totalW = Math.round(leftW + rightW);
    return passportSvg({ leftText, rightText, rightBg: '#0284c7', leftW, rightW, totalW, title: 'ZeusAI AI-Visibility Passport: not scanned yet', meta: null });
  }
  const dateLabel = fmtDate(entry.scannedAt) || 'date not recorded';
  const rightText = `${entry.score}/100 · ${dateLabel}`;
  const leftW = Math.max(170, leftText.length * 6.5 + 16);
  const rightW = Math.max(120, rightText.length * 6.5 + 18);
  const totalW = Math.round(leftW + rightW);
  const meta = {
    protocol: PROTOCOL,
    host: entry.host,
    score: entry.score,
    scannedAt: entry.scannedAt || null,
    auditUrl: `${DOMAIN}/audit/${encodeURIComponent(entry.host)}`,
    certificateUrl: `${DOMAIN}/cert/${encodeURIComponent(entry.host)}`,
    verifyUrl: `${DOMAIN}/witness/certificate/verify`,
    rank: rankLabel(entry),
    signature: cert && cert.signature ? cert.signature : null,
    sha256: cert && cert.sha256 ? cert.sha256 : null,
    signedBy: cert && cert.signature ? 'ZAIC/1.0 Ed25519 (witness key)' : null,
  };
  return passportSvg({
    leftText, rightText, rightBg: scoreColor(entry.score), leftW, rightW, totalW,
    title: `ZeusAI AI-Visibility Passport (${entry.host}): ${entry.score}/100, scanned ${dateLabel}`,
    meta,
  });
}

function passportSvg({ leftText, rightText, rightBg, leftW, rightW, totalW, title, meta }) {
  const leftX = Math.round((leftW / 2) * 10);
  const rightX = Math.round((leftW + rightW / 2) * 10);
  const metaXml = meta ? `\n  <metadata>${escXml(JSON.stringify(meta))}</metadata>` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="22" role="img" aria-label="${escXml(title)}">`,
    `  <title>${escXml(title)}</title>${metaXml}`,
    `  <linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".18"/></linearGradient>`,
    `  <clipPath id="r"><rect width="${totalW}" height="22" rx="4" fill="#fff"/></clipPath>`,
    `  <g clip-path="url(#r)">`,
    `  <rect width="${Math.round(leftW)}" height="22" fill="#0f172a"/>`,
    `  <rect x="${Math.round(leftW)}" width="${Math.round(rightW)}" height="22" fill="${rightBg}"/>`,
    `  <rect width="${totalW}" height="22" fill="url(#s)"/>`,
    `  </g>`,
    `  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">`,
    `  <text x="${leftX}" y="150" fill="#010101" fill-opacity=".35" transform="scale(.1)">${escXml(leftText)}</text>`,
    `  <text x="${leftX}" y="140" fill="#e2e8f0" transform="scale(.1)">${escXml(leftText)}</text>`,
    `  <text x="${rightX}" y="150" fill="#010101" fill-opacity=".35" transform="scale(.1)">${escXml(rightText)}</text>`,
    `  <text x="${rightX}" y="140" fill="#ffffff" font-weight="bold" transform="scale(.1)">${escXml(rightText)}</text>`,
    `  </g>`,
    `</svg>`,
  ].join('');
}

function lookupCert(host) {
  try {
    const certMod = require('./ai-certification-and-xray');
    const acme = require('../../backend/modules/autonomous-client-magnet');
    const rec = acme && typeof acme.getPersistedAudit === 'function' ? acme.getPersistedAudit(host) : null;
    if (!rec) return null;
    const payload = certMod.buildSignedCertificatePayload(host, rec);
    if (payload && payload.issued) return payload;
  } catch (_) { /* unsigned passport: score/date still real, signature absent */ }
  return null;
}

function renderPassportBadgeSvg(rawHost) {
  const host = sanitizeHost(rawHost);
  if (!host) return buildPassportBadgeSvg(null, null);
  const entry = getPassportEntry(host);
  const cert = entry ? lookupCert(host) : null;
  return buildPassportBadgeSvg(entry, cert);
}

function passportEmbedSnippets(host) {
  const clean = sanitizeHost(host);
  if (!clean) return null;
  const badgeUrl = `${DOMAIN}/passport/${encodeURIComponent(clean)}.svg`;
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(clean)}`;
  return {
    badgeUrl,
    auditUrl,
    html: `<a href="${auditUrl}" target="_blank" rel="noopener"><img src="${badgeUrl}" alt="ZeusAI AI-Visibility Passport for ${clean}" height="22"/></a>`,
    markdown: `[![ZeusAI AI-Visibility Passport](${badgeUrl})](${auditUrl})`,
  };
}

// ---------------------------------------------------------------------------
// Earned "AI-Visible by ZeusAI" badge — distinct from the passport badge
// (which any scanned site may embed with its real score). The earned badge
// is unlocked only when the latest real scan is at or above the threshold;
// below it, the SVG honestly says "Not yet earned" and claims nothing.
// The verify URL (/earned-badge/<host>.json) resolves to the same signed
// passport/certificate data as the passport badge.
// ---------------------------------------------------------------------------

const EARNED_BADGE_THRESHOLD = 70;
const EARNED_BADGE_LABEL = 'AI-Visible by ZeusAI';

function earnedBadgeStatus(entry) {
  if (!entry || !Number.isFinite(Number(entry.score))) {
    return { earned: false, threshold: EARNED_BADGE_THRESHOLD, score: null, reason: 'not_scanned' };
  }
  const score = Math.round(Number(entry.score));
  const earned = score >= EARNED_BADGE_THRESHOLD;
  return { earned, threshold: EARNED_BADGE_THRESHOLD, score, reason: earned ? 'threshold_met' : 'below_threshold' };
}

function buildEarnedBadgeSvg(entry, cert) {
  const status = earnedBadgeStatus(entry);
  const leftText = EARNED_BADGE_LABEL;
  const leftW = Math.max(150, leftText.length * 6.5 + 16);
  if (!status.earned) {
    const rightText = entry && status.score != null
      ? `Not yet earned — ${status.score}/100 (needs ${EARNED_BADGE_THRESHOLD}+)`
      : 'Not yet earned — free check';
    const rightW = Math.max(170, rightText.length * 6.5 + 18);
    return passportSvg({
      leftText, rightText, rightBg: '#475569', leftW, rightW, totalW: Math.round(leftW + rightW),
      title: `AI-Visible by ZeusAI: not yet earned${entry ? ` (${entry.host}: ${status.score}/100, threshold ${EARNED_BADGE_THRESHOLD})` : ''}`,
      meta: null,
    });
  }
  const dateLabel = fmtDate(entry.scannedAt) || 'date not recorded';
  const rightText = `Verified ${status.score}/100`;
  const rightW = Math.max(120, rightText.length * 6.5 + 18);
  const meta = {
    protocol: PROTOCOL,
    badge: 'earned-ai-visible',
    host: entry.host,
    score: status.score,
    threshold: EARNED_BADGE_THRESHOLD,
    scannedAt: entry.scannedAt || null,
    auditUrl: `${DOMAIN}/audit/${encodeURIComponent(entry.host)}`,
    verifyUrl: `${DOMAIN}/earned-badge/${encodeURIComponent(entry.host)}.json`,
    certificateUrl: `${DOMAIN}/cert/${encodeURIComponent(entry.host)}`,
    rank: rankLabel(entry),
    signature: cert && cert.signature ? cert.signature : null,
    signedBy: cert && cert.signature ? 'ZAIC/1.0 Ed25519 (witness key)' : null,
  };
  return passportSvg({
    leftText, rightText, rightBg: '#059669', leftW, rightW, totalW: Math.round(leftW + rightW),
    title: `AI-Visible by ZeusAI (${entry.host}): earned — ${status.score}/100, scanned ${dateLabel}`,
    meta,
  });
}

function renderEarnedBadgeSvg(rawHost) {
  const host = sanitizeHost(rawHost);
  if (!host) return buildEarnedBadgeSvg(null, null);
  const entry = getPassportEntry(host);
  const cert = entry ? lookupCert(host) : null;
  return buildEarnedBadgeSvg(entry, cert);
}

function earnedBadgeEmbedSnippets(rawHost) {
  const clean = sanitizeHost(rawHost);
  if (!clean) return null;
  const entry = getPassportEntry(clean);
  const status = earnedBadgeStatus(entry);
  const badgeUrl = `${DOMAIN}/earned-badge/${encodeURIComponent(clean)}.svg`;
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(clean)}`;
  return {
    badgeUrl,
    auditUrl,
    verifyUrl: `${DOMAIN}/earned-badge/${encodeURIComponent(clean)}.json`,
    earned: status.earned,
    threshold: EARNED_BADGE_THRESHOLD,
    score: status.score,
    html: `<a href="${auditUrl}" target="_blank" rel="noopener"><img src="${badgeUrl}" alt="AI-Visible by ZeusAI — earned badge for ${clean}" height="22"/></a>`,
    markdown: `[![AI-Visible by ZeusAI](${badgeUrl})](${auditUrl})`,
  };
}

function earnedBadgeStatusJson(rawHost) {
  const host = sanitizeHost(rawHost);
  if (!host) return { ok: false, reason: 'invalid_host', badge: 'earned-ai-visible', threshold: EARNED_BADGE_THRESHOLD };
  const entry = getPassportEntry(host);
  const status = earnedBadgeStatus(entry);
  const cert = entry ? lookupCert(host) : null;
  return {
    ok: true,
    protocol: PROTOCOL,
    badge: 'earned-ai-visible',
    label: EARNED_BADGE_LABEL,
    host,
    earned: status.earned,
    reason: status.reason,
    threshold: EARNED_BADGE_THRESHOLD,
    score: status.score,
    scannedAt: entry ? (entry.scannedAt || null) : null,
    rank: entry ? rankLabel(entry) : null,
    auditUrl: `${DOMAIN}/audit/${encodeURIComponent(host)}`,
    badgeSvgUrl: `${DOMAIN}/earned-badge/${encodeURIComponent(host)}.svg`,
    certificateUrl: `${DOMAIN}/cert/${encodeURIComponent(host)}`,
    certificateVerifyUrl: `${DOMAIN}/witness/certificate/verify`,
    certificateSigned: Boolean(cert && cert.signature),
    honesty: 'Earned only at or above the threshold on the latest real recorded scan. Below the threshold nothing is claimed; placement and the badge cannot be bought.',
  };
}

function renderPassportSectionHtml(rawHost, opts = {}) {
  const host = sanitizeHost(rawHost);
  if (!host) return '';
  const entry = getPassportEntry(host, opts.index);
  const nonce = String(opts.nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = nonce ? ` nonce="${nonce}"` : '';
  if (!entry) {
    return `<section id="zv-passport" style="margin:18px 0;padding:18px;border-radius:14px;background:rgba(15,23,42,.72);border:1px solid rgba(56,189,248,.32)">
      <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#38bdf8">${PROTOCOL} · AI-Visibility Passport</div>
      <h3 style="margin:6px 0 8px;font-size:18px;color:#fff">No passport yet for ${esc(host)}</h3>
      <p style="margin:0 0 10px;color:#cbd5e1;font-size:13.5px">This domain has no recorded ZeusAI scan, so no score, date or rank is claimed. Run the free check and the passport is issued from the real scan.</p>
      <p style="margin:0"><a href="/global">Run the free AI-visibility check →</a></p>
    </section>`;
  }
  const snippets = passportEmbedSnippets(host);
  const cert = lookupCert(host);
  const rank = rankLabel(entry);
  const dateLabel = fmtDate(entry.scannedAt) || 'date not recorded';
  const share = buildShareLinks({
    url: `${DOMAIN}/audit/${encodeURIComponent(host)}`,
    text: rank
      ? `${host} is ${rank} on the ZeusAI AI-Visibility index — ${entry.score}/100 on ${dateLabel}. Check your own site free:`
      : `${host} scored ${entry.score}/100 on the ZeusAI AI-Visibility scan (${dateLabel}). Check your own site free:`,
  });
  const signedLine = cert && cert.signature
    ? `Ed25519-signed (ZAIC/1.0) · verify at <a href="/witness/certificate/verify">/witness/certificate/verify</a> · certificate: <a href="/cert/${encodeURIComponent(host)}">/cert/${encodeURIComponent(host)}</a>`
    : `Score and date come from the recorded scan above; the Ed25519 certificate for this host is at <a href="/cert/${encodeURIComponent(host)}">/cert/${encodeURIComponent(host)}</a> when issued.`;
  return `<section id="zv-passport" style="margin:18px 0;padding:18px;border-radius:14px;background:rgba(15,23,42,.72);border:1px solid rgba(0,255,163,.35)">
    <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3">${PROTOCOL} · AI-Visibility Passport</div>
    <h3 style="margin:6px 0 8px;font-size:18px;color:#fff">${esc(host)} — ${entry.score}/100 · scanned ${esc(dateLabel)}</h3>
    ${rank ? `<p style="margin:0 0 8px;color:#e2e8f0;font-size:14px">Current standing: <strong>${esc(rank)}</strong>. Fix the gaps, rescan, and the rank and badge update from the new measured scan.</p>` : ''}
    <p style="margin:0 0 10px"><img src="/passport/${encodeURIComponent(host)}.svg" alt="ZeusAI AI-Visibility Passport badge for ${esc(host)}" height="22"/></p>
    <p style="margin:0 0 6px;color:#cbd5e1;font-size:13px">Embed this live badge on your own site — it always shows the latest recorded score and scan date (weekly Monitor rescans refresh it automatically for Monitor customers), and every embed links back to this public passport page:</p>
    <pre style="white-space:pre-wrap;word-break:break-all;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px 12px;font-size:12px;color:#dbeafe">${esc(snippets.html)}</pre>
    ${(() => { const es = earnedBadgeEmbedSnippets(host); if (!es) return ''; return es.earned
      ? `<p style="margin:0 0 6px;color:#a7f3d0;font-size:13px">Earned badge unlocked: at ${entry.score}/100 this site is at or above the ${EARNED_BADGE_THRESHOLD}/100 threshold, so it may also display the <strong>AI-Visible by ZeusAI</strong> earned badge (verify: <a href="/earned-badge/${encodeURIComponent(host)}.json">/earned-badge/${encodeURIComponent(host)}.json</a>):</p><p style="margin:0 0 10px"><img src="/earned-badge/${encodeURIComponent(host)}.svg" alt="AI-Visible by ZeusAI earned badge for ${esc(host)}" height="22"/></p><pre style="white-space:pre-wrap;word-break:break-all;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px 12px;font-size:12px;color:#dbeafe">${esc(es.html)}</pre>`
      : `<p style="margin:0 0 10px;color:#93a8cf;font-size:12.5px">The earned <strong>AI-Visible by ZeusAI</strong> badge unlocks at ${EARNED_BADGE_THRESHOLD}/100 (current: ${entry.score}/100) — fix the gaps in the dossier above and rescan to earn it.</p>`; })()}
    <p style="margin:0 0 10px;color:#93a8cf;font-size:12.5px">${signedLine}</p>
    ${renderShareRowHtml(share, nonce)}
    <style${N}>.share-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.share-btn{padding:6px 11px;font-size:12px;border:1px solid rgba(255,255,255,.25);border-radius:8px;color:#e2e8f0;background:transparent;cursor:pointer;text-decoration:none}</style>
  </section>`;
}

// ---------------------------------------------------------------------------
// Page shell + landings + index pages
// ---------------------------------------------------------------------------

const PAGE_CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#050812;color:#eaf0ff;font:15px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
main{max-width:980px;margin:0 auto;padding:34px 18px 60px}
a{color:#38bdf8}
.kicker{font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#38bdf8}
h1{font-size:clamp(26px,4.5vw,40px);line-height:1.15;margin:8px 0 12px}
h2{font-size:21px;margin:26px 0 10px}
.lede{color:#cbd5e1;font-size:16.5px;max-width:720px}
.card{background:#0c1224;border:1px solid #1d2a44;border-radius:16px;padding:22px;margin:18px 0}
form.scan{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
form.scan input{flex:1 1 280px;padding:12px 14px;border-radius:10px;border:1px solid #2b3c5f;background:#0a0f1f;color:#fff;font-size:15px}
form.scan button{padding:12px 20px;border-radius:10px;border:0;background:#0284c7;color:#fff;font-weight:700;font-size:15px;cursor:pointer}
.btn{display:inline-block;padding:11px 18px;border-radius:10px;background:#059669;color:#fff;font-weight:700;text-decoration:none}
.btn.alt{background:#1e293b;border:1px solid #334155}
#scanStatus{margin-top:12px;color:#cbd5e1;font-size:14px}
.share-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.share-btn{padding:7px 12px;font-size:12.5px;border:1px solid rgba(255,255,255,.25);border-radius:8px;color:#e2e8f0;background:transparent;cursor:pointer;text-decoration:none}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:9px 10px;border-bottom:1px solid #1d2a44;text-align:left;vertical-align:top}
th{color:#93a8cf;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.score{font-weight:800}
.mut{color:#93a8cf;font-size:12.5px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.pill{display:inline-block;padding:2px 9px;border-radius:999px;border:1px solid #2b3c5f;font-size:12px;color:#cbd5e1;margin:0 6px 6px 0}
footer{color:#64748b;font-size:12.5px;margin-top:34px}
`;

function pageShell({ title, description, canonical, nonce, body, jsonLd, lang }) {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const ld = jsonLd ? `<script type="application/ld+json"${N}>${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '';
  return `<!DOCTYPE html>
<html lang="${esc(lang || 'en')}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<style${N}>${PAGE_CSS}</style>
${ld}
</head><body><main>
${body}
<footer>ZeusAI · ${PROTOCOL} — scores, dates and ranks on these pages come only from real recorded scans. No scan, no score. Full index: <a href="/index/ai-readiness">AI-Readiness World Index</a> · <a href="/scans">Global scans index</a> · <a href="/india">India</a> · <a href="/dubai">Dubai</a> · <a href="/monaco">Monaco</a> · <a href="/global">Global checker</a></footer>
</main></body></html>`;
}

function checkerFormHtml(nonce, regionLabel) {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  return `<form class="scan" id="gvScanForm">
    <input id="gvScanInput" type="text" inputmode="url" autocomplete="url" placeholder="your-website.com" aria-label="Website to check">
    <button type="submit">Check my site free</button>
  </form>
  <div id="scanStatus" aria-live="polite"></div>
  <script${N}>
  (function(){
    var form=document.getElementById('gvScanForm');
    var input=document.getElementById('gvScanInput');
    var st=document.getElementById('scanStatus');
    if(!form)return;
    form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var raw=(input.value||'').trim();
      if(!raw){st.textContent='Enter a website address first.';return;}
      var u=raw.indexOf('http')===0?raw:'https://'+raw;
      st.textContent='Scanning '+u+' live — 12 AI-visibility & security checks…';
      fetch('/api/magnet/instant-audit-teaser',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:u})})
      .then(function(r){return r.json();})
      .then(function(d){
        if(!d||!d.ok){st.textContent='Could not scan '+u+' ('+((d&&d.error)||'unreachable')+'). Check the address and retry.';return;}
        var link='/audit/'+encodeURIComponent(d.host);
        st.innerHTML='<b style="color:#00ffa3">'+d.host+' scored '+d.liveScore+'/100 ('+d.checksPassed+'/'+d.checksTotal+' checks)</b> · '
          +'<a href="'+link+'">Open your public passport page →</a> · '
          +'<a href="/tools/llms-txt-generator">Generate your free /llms.txt →</a>';
      })
      .catch(function(){st.textContent='Network error — please retry.';});
    });
  })();
  </script>
  <p class="mut">Free, no signup, no email required. The scan is real: it fetches your public site and checks 12 AI-visibility, discovery and security signals. Your result gets a permanent public page you can share anywhere${regionLabel ? ` — ${esc(regionLabel)}` : ''}.</p>`;
}

function renderGlobalLandingHtml(nonce = '') {
  const url = `${DOMAIN}/global`;
  const share = buildShareLinks({
    url,
    text: 'Free AI-visibility check: see how ChatGPT, Perplexity, Claude & Gemini see your website — 12 real checks, public passport page, no signup:',
  });
  const body = `
  <div class="kicker">ZeusAI · Free for every business, everywhere</div>
  <h1>Can AI search engines see your business?</h1>
  <p class="lede">Run the free ZeusAI AI-visibility check: a real 12-point scan of your public website — AI discovery (/llms.txt, AI crawler access), structured data, social cards and security headers (HSTS/CSP). You get a score, the exact gaps, and a permanent public <strong>AI-Visibility Passport</strong> page with a signed, embeddable badge.</p>
  <section class="card">
    ${checkerFormHtml(nonce, '')}
    ${renderShareRowHtml(share, nonce)}
  </section>
  <h2>Then make AI find you</h2>
  <div class="grid">
    <div class="card"><strong>Free /llms.txt generator</strong><p class="mut">Generate the file AI engines read first, from your real site content.</p><a class="btn alt" href="/tools/llms-txt-generator">Generate /llms.txt free →</a></div>
    <div class="card"><strong>Full audit — $49 one-time</strong><p class="mut">The complete measured audit with fixes and a signed Proof-of-Fix when the gaps close.</p><a class="btn alt" href="/tools/ai-readiness-audit">See the full audit →</a></div>
    <div class="card"><strong>Monitor — $49/month</strong><p class="mut">Weekly rescans; your passport badge and rank update automatically from measured data.</p><a class="btn alt" href="/scans">See live passport rankings →</a></div>
  </div>
  <h2>Premium services for businesses worldwide</h2>
  <div class="grid">
    <div class="card"><strong>AI Citation Monitor — from $99/month</strong><p class="mut">Weekly tracking of your AI-citation readiness and competitors across ChatGPT Search, Perplexity, Claude Search and Google Gemini, with alerts when a competitor overtakes you.</p><a class="btn alt" href="/checkout?serviceId=instant-citation-monitor-starter&plan=instant-citation-monitor-starter">Start Citation Monitor →</a></div>
    <div class="card"><strong>AI Concierge (RAG Hosted) — from $149/month</strong><p class="mut">A hosted AI assistant trained on your own public content that answers customer questions on your site, day and night.</p><a class="btn alt" href="/checkout?serviceId=instant-rag-hosted-starter&plan=instant-rag-hosted-starter">Start AI Concierge →</a></div>
    <div class="card"><strong>Brand Monitor — from $349/month</strong><p class="mut">Continuous watch for impersonation and phishing sites abusing your brand name, with dated evidence for your own registrar process.</p><a class="btn alt" href="/checkout?serviceId=instant-brand-monitor-starter&plan=instant-brand-monitor-starter">Start Brand Monitor →</a></div>
    <div class="card"><strong>Hospitality OS — $2,799 one-time</strong><p class="mut">The full hospitality architecture suite — direct-booking, pricing and guest-experience systems for hotels that want to own their guest journey end to end.</p><a class="btn alt" href="/checkout?serviceId=hospitality-os&plan=hospitality-os">See Hospitality OS →</a></div>
    <div class="card"><strong>Industry OS suites — from $2,499 one-time</strong><p class="mut">Complete vertical operating-system suites for 18 industries, from education and media to healthcare, finance and government.</p><a class="btn alt" href="/pricing">See Industry OS pricing →</a></div>
  </div>
  <h2>For AI agents</h2>
  <p class="mut">Any AI assistant can run this check for its user through the free MCP tool <strong>zeus_free_ai_visibility_check</strong> on <a href="/install/mcp">https://zeusai.pro/api/mcp</a> — free tier, rate-limited, returns the real scan plus the public passport link with ZeusAI attribution.</p>`;
  return pageShell({
    title: 'Free AI-Visibility Check — ZeusAI AI-Visibility Passport',
    description: 'Free, no-signup 12-point AI-visibility scan for any website: real score, exact gaps, public AI-Visibility Passport page and a signed embeddable badge.',
    canonical: url,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Free AI-Visibility Check — ZeusAI',
      url,
      description: 'Free 12-point AI-visibility scan with a public AI-Visibility Passport page.',
    },
  });
}

function renderIndiaLandingHtml(nonce = '') {
  const url = `${DOMAIN}/india`;
  const share = buildShareLinks({
    url,
    text: 'Indian businesses: check free whether ChatGPT, Perplexity & Google AI can find your website — 12 real checks, public score page, no signup:',
  });
  const body = `
  <div class="kicker">ZeusAI · For Indian SMBs — hotels, clinics, law firms, shops</div>
  <h1>Is your business invisible to AI search?</h1>
  <p class="lede">Customers now ask ChatGPT, Perplexity and Google AI where to stay, which clinic to trust, which lawyer to call. If your website misses the signals those engines read, you do not appear — no matter how good your business is. In ZeusAI's measured India pilot (28 live scans, December 2026), <strong>22 of 28 sites had no HSTS security header and 21 of 28 had no /llms.txt</strong> — the file AI engines read first.</p>
  <section class="card">
    ${checkerFormHtml(nonce, 'built for sharing on WhatsApp')}
    ${renderShareRowHtml(share, nonce)}
    <p class="mut">Share your result page with your partners, your web designer, or your customers — the link is public and the score is from a real scan.</p>
  </section>
  <h2>What it costs (honest pricing)</h2>
  <div class="grid">
    <div class="card"><strong>Free</strong><p class="mut">The 12-point check, your public passport page, the signed badge for your site, and the /llms.txt generator.</p><a class="btn alt" href="/tools/llms-txt-generator">Generate /llms.txt free →</a></div>
    <div class="card"><strong>Full audit — $49 one-time</strong><p class="mut">≈ ₹4,550 indicative at 1 USD ≈ ₹92.9 (24 Dec 2026 reference rate; checkout charges USD). Complete fixes + signed Proof-of-Fix.</p><a class="btn alt" href="/tools/ai-readiness-audit">See the full audit →</a></div>
    <div class="card"><strong>Monitor — $49/month</strong><p class="mut">≈ ₹4,550/month indicative. Weekly rescans keep your badge and your India ranking current automatically.</p><a class="btn alt" href="/india/scans">See India rankings →</a></div>
  </div>
  <h2>Premium services for growing Indian businesses</h2>
  <div class="grid">
    <div class="card"><strong>AI Citation Monitor — from $99/month</strong><p class="mut">Weekly tracking of your AI-citation readiness and competitors across ChatGPT Search, Perplexity, Claude Search and Google Gemini, with alerts when a competitor overtakes you.</p><a class="btn alt" href="/checkout?serviceId=instant-citation-monitor-starter&plan=instant-citation-monitor-starter">Start Citation Monitor →</a></div>
    <div class="card"><strong>AI Concierge (RAG Hosted) — from $149/month</strong><p class="mut">A hosted AI assistant trained on your own public content that answers guest, patient and client questions on your site, day and night.</p><a class="btn alt" href="/checkout?serviceId=instant-rag-hosted-starter&plan=instant-rag-hosted-starter">Start AI Concierge →</a></div>
    <div class="card"><strong>Brand Monitor — from $349/month</strong><p class="mut">Continuous watch for impersonation and phishing sites abusing your brand name, with dated evidence for your own registrar process.</p><a class="btn alt" href="/checkout?serviceId=instant-brand-monitor-starter&plan=instant-brand-monitor-starter">Start Brand Monitor →</a></div>
    <div class="card"><strong>Hospitality OS — $2,799 one-time</strong><p class="mut">The full hospitality architecture suite — direct-booking, pricing and guest-experience systems for hotels that want to own their guest journey end to end.</p><a class="btn alt" href="/checkout?serviceId=hospitality-os&plan=hospitality-os">See Hospitality OS →</a></div>
  </div>
  <p class="mut">Payment today is by international card or PayPal at checkout. UPI is not yet a ZeusAI checkout rail — we say so plainly rather than pretend otherwise.</p>
  <h2>Indian businesses already scanned</h2>
  <p class="mut">Dental clinics in Chennai &amp; Thanjavur, hotels in Mussoorie, Pune, Goa, Rishikesh, Pondicherry &amp; Varkala, law firms in Delhi, Mumbai &amp; Kolkata — with real scores and rankings:</p>
  <p><a class="btn" href="/india/scans">Open the India scans index →</a></p>`;
  return pageShell({
    title: 'Free AI-Visibility Check for Indian Businesses — ZeusAI India',
    description: 'Free, no-signup AI-visibility check for Indian hotels, clinics, law firms and SMBs: real 12-point scan, public passport page, WhatsApp sharing, INR-aware pricing.',
    canonical: url,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'ZeusAI India — Free AI-Visibility Check',
      url,
      description: 'Free AI-visibility check for Indian businesses with public passport pages and rankings.',
    },
  });
}

function renderDubaiLandingHtml(nonce = '') {
  const url = `${DOMAIN}/dubai`;
  const share = buildShareLinks({
    url,
    text: 'Dubai & UAE businesses: check free whether ChatGPT, Perplexity & Google AI can find your website — 12 real checks, public score page, no signup:',
  });
  const body = `
  <div class="kicker">ZeusAI · For Dubai &amp; UAE businesses — hotels, clinics, restaurants, real estate</div>
  <h1>Is your business invisible to AI search?</h1>
  <p class="lede">Guests, patients and buyers now ask ChatGPT, Perplexity and Google AI where to stay in Dubai, which clinic to trust, which broker to call. If your website misses the signals those engines read, you do not appear — no matter how strong your brand is offline. In ZeusAI's first measured Dubai sample (8 live scans, December 2026), <strong>6 of 8 sites had no /llms.txt</strong> — the file AI engines read first — and <strong>5 of 8 had no HSTS security header</strong>.</p>
  <section class="card">
    ${checkerFormHtml(nonce, 'built for sharing on WhatsApp')}
    ${renderShareRowHtml(share, nonce)}
    <p class="mut">Share your result page with your partners, your web agency, or your customers — the link is public and the score is from a real scan.</p>
  </section>
  <h2>What it costs (honest pricing)</h2>
  <div class="grid">
    <div class="card"><strong>Free</strong><p class="mut">The 12-point check, your public passport page, the signed badge for your site, and the /llms.txt generator.</p><a class="btn alt" href="/tools/llms-txt-generator">Generate /llms.txt free →</a></div>
    <div class="card"><strong>Full audit — $49 one-time</strong><p class="mut">≈ AED 180 indicative (the dirham is pegged at 3.6725 per USD; checkout charges USD). Complete fixes + signed Proof-of-Fix.</p><a class="btn alt" href="/tools/ai-readiness-audit">See the full audit →</a></div>
    <div class="card"><strong>Monitor — $49/month</strong><p class="mut">≈ AED 180/month indicative. Weekly rescans keep your badge and your Dubai ranking current automatically.</p><a class="btn alt" href="/dubai/scans">See Dubai rankings →</a></div>
  </div>
  <h2>Premium services for Dubai &amp; UAE brands</h2>
  <div class="grid">
    <div class="card"><strong>AI Citation Monitor — from $99/month</strong><p class="mut">Weekly tracking of your AI-citation readiness and competitors across ChatGPT Search, Perplexity, Claude Search and Google Gemini, with alerts when a rival hotel, clinic or brokerage overtakes you.</p><a class="btn alt" href="/checkout?serviceId=instant-citation-monitor-starter&plan=instant-citation-monitor-starter">Start Citation Monitor →</a></div>
    <div class="card"><strong>AI Concierge (RAG Hosted) — from $149/month</strong><p class="mut">A hosted AI assistant trained on your own public content that answers guest, patient and buyer questions on your site instantly, day and night.</p><a class="btn alt" href="/checkout?serviceId=instant-rag-hosted-starter&plan=instant-rag-hosted-starter">Start AI Concierge →</a></div>
    <div class="card"><strong>Brand Monitor — from $349/month</strong><p class="mut">Continuous watch for impersonation and phishing sites abusing your brand — a real risk for Dubai luxury brands, clinics and brokerages — with dated evidence for your own registrar process.</p><a class="btn alt" href="/checkout?serviceId=instant-brand-monitor-starter&plan=instant-brand-monitor-starter">Start Brand Monitor →</a></div>
    <div class="card"><strong>Hospitality OS — $2,799 one-time</strong><p class="mut">The full hospitality architecture suite — dynamic pricing, direct-booking and guest-experience systems for hotels that want to own their guest journey end to end.</p><a class="btn alt" href="/checkout?serviceId=hospitality-os&plan=hospitality-os">See Hospitality OS →</a></div>
    <div class="card"><strong>RealEstate OS — $3,299 one-time</strong><p class="mut">The full real-estate architecture suite — listing and deal-pipeline systems, rental-yield calculators and verified document rooms for brokerages and developers.</p><a class="btn alt" href="/checkout?serviceId=realestate-os&plan=realestate-os">See RealEstate OS →</a></div>
  </div>
  <p class="mut">Payment today is by international card or PayPal at checkout, in USD. ZeusAI does not yet offer AED billing or local UAE payment rails — we say so plainly rather than pretend otherwise. For hotel groups, clinic chains and brokerages, Brand Monitor and the Enterprise pilot build on the same measured scans — start with the free check.</p>
  <h2>Dubai businesses already scanned</h2>
  <p class="mut">Hotels in JLT and Dubai Marina, an aesthetic clinic group, and real-estate names — with real scores and rankings:</p>
  <p><a class="btn" href="/dubai/scans">Open the Dubai scans index →</a></p>`;
  return pageShell({
    title: 'Free AI-Visibility Check for Dubai & UAE Businesses — ZeusAI Dubai',
    description: 'Free, no-signup AI-visibility check for Dubai hotels, clinics, restaurants and real-estate businesses: real 12-point scan, public passport page, AED-aware pricing.',
    canonical: url,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'ZeusAI Dubai — Free AI-Visibility Check',
      url,
      description: 'Free AI-visibility check for Dubai & UAE businesses with public passport pages and rankings.',
    },
  });
}

function renderMonacoLandingHtml(nonce = '') {
  const url = `${DOMAIN}/monaco`;
  const share = buildShareLinks({
    url,
    text: 'Entreprises de Monaco : vérifiez gratuitement si ChatGPT, Perplexity et Google AI peuvent trouver votre site web — 12 contrôles réels, page de score publique, sans inscription :',
  });
  const body = `
  <div class="kicker">ZeusAI · Pour les entreprises de Monaco — hôtels, restaurants, cliniques, services privés</div>
  <h1>Votre entreprise est-elle invisible pour la recherche IA ?</h1>
  <p class="lede">Les clients demandent désormais à ChatGPT, Perplexity et Google AI où séjourner à Monaco, quel restaurant réserver, quelle clinique choisir. Si votre site web ne présente pas les signaux que ces moteurs lisent, vous n'apparaissez pas — quelle que soit votre réputation. Dans le premier échantillon mesuré de ZeusAI à Monaco (5 scans en direct, décembre 2026), <strong>4 sites sur 5 n'avaient pas de données structurées JSON-LD</strong> et <strong>3 sur 5 n'avaient pas de fichier /llms.txt</strong> — le fichier que les moteurs IA lisent en premier.</p>
  <section class="card">
    ${checkerFormHtml(nonce, 'pensé pour le partage sur WhatsApp')}
    ${renderShareRowHtml(share, nonce)}
    <p class="mut">Partagez votre page de résultats avec vos partenaires, votre agence web ou vos clients — le lien est public et le score provient d'un scan réel.</p>
  </section>
  <h2>Les prix, en toute honnêteté</h2>
  <div class="grid">
    <div class="card"><strong>Gratuit</strong><p class="mut">Le contrôle en 12 points, votre page passeport publique, l'insigne signée pour votre site et le générateur /llms.txt.</p><a class="btn alt" href="/tools/llms-txt-generator">Générer /llms.txt gratuitement →</a></div>
    <div class="card"><strong>Audit complet — 49 $ une fois</strong><p class="mut">≈ 47 € indicatif au taux de référence du 24 décembre 2026 ; le paiement se fait en USD. Corrections complètes + Proof-of-Fix signé.</p><a class="btn alt" href="/tools/ai-readiness-audit">Voir l'audit complet →</a></div>
    <div class="card"><strong>Monitor — 49 $/mois</strong><p class="mut">≈ 47 €/mois indicatif. Des rescans hebdomadaires maintiennent automatiquement votre insigne et votre classement à Monaco.</p><a class="btn alt" href="/monaco/scans">Voir le classement de Monaco →</a></div>
  </div>
  <h2>Services premium pour les marques de Monaco</h2>
  <div class="grid">
    <div class="card"><strong>Surveillance des citations IA — à partir de 99 $/mois</strong><p class="mut">Suivi hebdomadaire de votre préparation aux citations IA et de vos concurrents sur ChatGPT Search, Perplexity, Claude Search et Google Gemini, avec alertes lorsqu'un concurrent vous dépasse.</p><a class="btn alt" href="/checkout?serviceId=instant-citation-monitor-starter&plan=instant-citation-monitor-starter">Démarrer la surveillance des citations →</a></div>
    <div class="card"><strong>Concierge IA (RAG hébergé) — à partir de 149 $/mois</strong><p class="mut">Un assistant IA hébergé, entraîné sur votre contenu public, qui répond jour et nuit aux questions de vos clients et de vos hôtes sur votre site.</p><a class="btn alt" href="/checkout?serviceId=instant-rag-hosted-starter&plan=instant-rag-hosted-starter">Démarrer le concierge IA →</a></div>
    <div class="card"><strong>Brand Monitor — à partir de 349 $/mois</strong><p class="mut">Surveillance continue des sites d'usurpation et de phishing qui abusent de votre marque — un risque réel pour les marques de luxe — avec des preuves datées pour votre propre registraire.</p><a class="btn alt" href="/checkout?serviceId=instant-brand-monitor-starter&plan=instant-brand-monitor-starter">Démarrer Brand Monitor →</a></div>
    <div class="card"><strong>Hospitality OS — 2 799 $ une fois</strong><p class="mut">La suite d'architecture hôtelière complète — tarification dynamique, réservation directe et expérience client — pour les hôtels qui veulent maîtriser tout le parcours de leurs hôtes.</p><a class="btn alt" href="/checkout?serviceId=hospitality-os&plan=hospitality-os">Voir Hospitality OS →</a></div>
  </div>
  <p class="mut">Le paiement s'effectue aujourd'hui par carte internationale ou PayPal, en USD. La facturation en euros n'est pas encore proposée par ZeusAI — nous le disons clairement plutôt que de le laisser croire. Pour les groupes hôteliers et les marques de luxe, Brand Monitor et le pilote Enterprise s'appuient sur les mêmes scans mesurés — commencez par le contrôle gratuit.</p>
  <h2>Entreprises de Monaco déjà scannées</h2>
  <p class="mut">Hôtels du Port Hercule et de Monte-Carlo, une table gastronomique — avec des scores et des classements réels :</p>
  <p><a class="btn" href="/monaco/scans">Ouvrir l'index des scans de Monaco →</a></p>`;
  return pageShell({
    title: 'Contrôle gratuit de visibilité IA pour les entreprises de Monaco — ZeusAI Monaco',
    description: 'Contrôle gratuit et sans inscription de la visibilité IA pour les hôtels, restaurants, cliniques et services privés de Monaco : scan réel en 12 points, page passeport publique, prix indicatifs en euros.',
    canonical: url,
    nonce,
    body,
    lang: 'fr',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'ZeusAI Monaco — Contrôle gratuit de visibilité IA',
      url,
      description: 'Contrôle gratuit de visibilité IA pour les entreprises de Monaco, avec pages passeport publiques et classements.',
    },
  });
}

function renderScanRowsHtml(entries) {
  if (!entries.length) return '<p class="mut">No scans recorded in this view yet. Run the free check and the first passport appears here from the real scan.</p>';
  const rows = entries.map((e) => {
    const rank = rankLabel(e);
    const dateLabel = fmtDate(e.scannedAt) || 'date not recorded';
    const geo = [e.city, e.country].filter(Boolean).join(', ') || 'Not recorded';
    return `<tr>
      <td><a href="/audit/${encodeURIComponent(e.host)}">${esc(e.name !== e.host ? e.name : e.host)}</a><div class="mut">${esc(e.host)}</div></td>
      <td>${esc(geo)}</td>
      <td>${esc(e.industry || 'Not classified')}</td>
      <td><span class="score" style="color:${scoreColor(e.score)}">${e.score}/100</span><div class="mut">${esc(dateLabel)}</div></td>
      <td>${rank ? esc(rank) : '<span class="mut">—</span>'}</td>
      <td><img src="/passport/${encodeURIComponent(e.host)}.svg" alt="Passport badge for ${esc(e.host)}" height="22" loading="lazy"></td>
    </tr>`;
  }).join('');
  return `<table><thead><tr><th>Business</th><th>City, Country</th><th>Industry</th><th>Score · Date</th><th>Standing</th><th>Passport badge</th></tr></thead><tbody>${rows}</tbody></table>`;
}

const REGION_SCAN_VIEWS = Object.freeze({
  IN: { place: 'India', path: '/india/scans', landing: '/india', title: 'India Public AI-Visibility Scans — ZeusAI', shareText: 'Live ZeusAI AI-visibility rankings for Indian businesses — real scan scores, dates and standings. Check your own site free:', description: 'Public ZeusAI AI-visibility scan index for India: real scores, scan dates and city/industry standings for Indian hotels, clinics and law firms.' },
  AE: { place: 'Dubai & UAE', path: '/dubai/scans', landing: '/dubai', title: 'Dubai & UAE Public AI-Visibility Scans — ZeusAI', shareText: 'Live ZeusAI AI-visibility rankings for Dubai & UAE businesses — real scan scores, dates and standings. Check your own site free:', description: 'Public ZeusAI AI-visibility scan index for Dubai & the UAE: real scores, scan dates and city/industry standings for hotels, clinics, restaurants and real-estate businesses.' },
  MC: { place: 'Monaco', path: '/monaco/scans', landing: '/monaco', title: 'Monaco Public AI-Visibility Scans — ZeusAI', shareText: 'Live ZeusAI AI-visibility rankings for Monaco businesses — real scan scores, dates and standings. Check your own site free:', description: 'Public ZeusAI AI-visibility scan index for Monaco: real scores, scan dates and city/industry standings for hotels, restaurants and private services.' },
});

function renderGlobalScansHtml(nonce = '', opts = {}) {
  const index = opts.index || collectGlobalScanIndex();
  const indiaOnly = Boolean(opts.indiaOnly);
  const viewCode = indiaOnly ? 'IN' : (opts.countryCode || null);
  const view = viewCode ? REGION_SCAN_VIEWS[viewCode] : null;
  const entries = view ? index.entries.filter((e) => e.countryCode === viewCode) : index.entries;
  const url = view ? `${DOMAIN}${view.path}` : `${DOMAIN}/scans`;
  const title = view ? view.title : 'Global Public AI-Visibility Scans — ZeusAI';
  const share = buildShareLinks({
    url,
    text: view
      ? view.shareText
      : 'Live ZeusAI AI-visibility passport index — real scan scores, dates and city/industry standings from around the world. Check your own site free:',
  });
  const groupPills = (list, label) => list.length
    ? `<h2>${label}</h2><div>${list.map((g) => `<span class="pill">${esc(g.name)} · ${g.count}</span>`).join('')}</div>`
    : '';
  const body = `
  <div class="kicker">${PROTOCOL} · Public scans index</div>
  <h1>${view ? `${view.place} AI-visibility scans` : 'Global AI-visibility scans'}</h1>
  <p class="lede">${entries.length} public passport${entries.length === 1 ? '' : 's'} from real recorded scans${view ? ` in ${view.place}` : ''}. Every score, date and standing below is computed from a measured scan — fix your gaps, rescan, and your standing updates. This index grows with every new scan, worldwide.</p>
  ${renderShareRowHtml(share, nonce)}
  <section class="card">${renderScanRowsHtml(entries)}</section>
  ${view ? '' : groupPills(index.countries, 'Countries')}
  ${groupPills(index.cities, 'Cities with curated records')}
  ${groupPills(index.industries, 'Industries')}
  <h2>Get your passport</h2>
  <p class="mut">Your business is not listed until it has a real scan. The check is free and takes under a minute:</p>
  <p><a class="btn" href="${view ? view.landing : '/global'}">Run the free check →</a></p>
  <p class="mut">${esc(index.honesty)}</p>`;
  return pageShell({
    title,
    description: view
      ? view.description
      : 'Global public ZeusAI AI-visibility scan index by country, city and industry: real scores, scan dates, passport badges and standings.',
    canonical: url,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: title,
      url,
      numberOfItems: entries.length,
      itemListElement: entries.slice(0, 100).map((e, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: `${e.host} — ${e.score}/100`,
        url: `${DOMAIN}/audit/${encodeURIComponent(e.host)}`,
      })),
    },
  });
}

// ---------------------------------------------------------------------------
// Public AI-Visibility Leaderboards — one indexable page per city/industry
// and country/industry group, built ONLY from the real scan index above
// (persisted ACME scans, the live AIWI index, curated pilot records).
// No group exists without at least one real scanned business, and every
// row links to that business's public dossier (/audit/<host>). Businesses
// climb by fixing measured gaps and rescanning — the board is the ladder.
// ---------------------------------------------------------------------------

function slugifyLabel(s) {
  return String(s || '').toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function buildLeaderboards(index) {
  const idx = index || collectGlobalScanIndex();
  const groups = new Map();
  const push = (scope, place, industry, e) => {
    if (!place || !industry || industry === 'Not classified') return;
    const key = `${scope}|${place}|${industry}`;
    if (!groups.has(key)) groups.set(key, { scope, place, industry, entries: [] });
    groups.get(key).entries.push(e);
  };
  for (const e of idx.entries) {
    push('city', e.city, e.industry, e);
    push('country', e.country, e.industry, e);
  }
  const cmp = (a, b) => (b.score - a.score)
    || ((b.passedCount || 0) - (a.passedCount || 0))
    || String(b.scannedAt || '').localeCompare(String(a.scannedAt || ''));
  const out = [];
  for (const g of groups.values()) {
    g.entries = g.entries.slice().sort(cmp);
    g.total = g.entries.length;
    g.topScore = g.entries[0].score;
    g.path = `/leaderboard/${g.scope}/${slugifyLabel(g.place)}/${slugifyLabel(g.industry)}`;
    out.push(g);
  }
  out.sort((a, b) => (b.total - a.total) || (b.topScore - a.topScore) || a.path.localeCompare(b.path));
  return out;
}

function findLeaderboard(index, scope, placeSlug, industrySlug) {
  return buildLeaderboards(index).find((g) => g.scope === scope
    && slugifyLabel(g.place) === placeSlug
    && slugifyLabel(g.industry) === industrySlug) || null;
}

function renderLeaderboardsIndexHtml(nonce = '', opts = {}) {
  const groups = buildLeaderboards(opts.index);
  const cityGroups = groups.filter((g) => g.scope === 'city');
  const countryGroups = groups.filter((g) => g.scope === 'country');
  const list = (list2) => (list2.length
    ? `<ul>${list2.map((g) => `<li><a href="${esc(g.path)}">${esc(g.place)} — ${esc(g.industry)}</a> <span class="mut">${g.total} scanned · top score ${g.topScore}/100</span></li>`).join('')}</ul>`
    : '<p class="mut">No leaderboards in this scope yet — boards appear as soon as real scans exist.</p>');
  const body = `
  <div class="kicker">${PROTOCOL} · Public leaderboards</div>
  <h1>AI-Visibility Leaderboards</h1>
  <p class="lede">Every board below ranks businesses that ZeusAI has actually scanned — real scores, real scan dates, no invented entries. Fix your measured gaps, rescan, and your position updates from the new scan.</p>
  <h2>By city &amp; industry</h2>
  ${list(cityGroups)}
  <h2>By country &amp; industry</h2>
  <div>${list(countryGroups)}</div>
  <h2>Not on a board yet?</h2>
  <p class="mut">Your business appears only after a real scan. The check is free and takes under a minute:</p>
  <p><a class="btn" href="/global">Run the free check →</a></p>
  <p class="mut">Boards are computed live from the same scan index as <a href="/scans">/scans</a>. Geography follows the index honesty rules: city only from curated pilot metadata, country only from curated metadata or an unambiguous ccTLD.</p>`;
  return pageShell({
    title: 'AI-Visibility Leaderboards by City & Industry — ZeusAI',
    description: 'Public ZeusAI AI-visibility leaderboards: businesses ranked per city and industry from real recorded scans, each entry linking to its public scan dossier.',
    canonical: `${DOMAIN}/leaderboards`,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'ZeusAI AI-Visibility Leaderboards',
      url: `${DOMAIN}/leaderboards`,
      numberOfItems: groups.length,
      itemListElement: groups.slice(0, 100).map((g, i) => ({
        '@type': 'ListItem', position: i + 1,
        name: `${g.place} — ${g.industry} AI-Visibility Leaderboard`,
        url: `${DOMAIN}${g.path}`,
      })),
    },
  });
}

function renderLeaderboardHtml(nonce = '', opts = {}) {
  const g = opts.group;
  if (!g) return null;
  const title = `${g.place} ${g.industry} AI-Visibility Leaderboard — ZeusAI`;
  const url = `${DOMAIN}${g.path}`;
  const share = buildShareLinks({
    url,
    text: `The ${g.place} ${String(g.industry).toLowerCase()} AI-visibility leaderboard — real ZeusAI scan scores and standings. Check your own site free:`,
  });
  const body = `
  <div class="kicker">${PROTOCOL} · Leaderboard · ${esc(g.scope === 'city' ? 'City' : 'Country')} / Industry</div>
  <h1>${esc(g.place)} — ${esc(g.industry)}: AI-visibility leaderboard</h1>
  <p class="lede">${g.total} ${g.total === 1 ? 'business' : 'businesses'} ranked from real recorded ZeusAI scans. Every row links to the business's public dossier with its measured gaps. Fix the gaps, rescan, and the standing updates — that is the whole game.</p>
  ${renderShareRowHtml(share, nonce)}
  <section class="card">${renderScanRowsHtml(g.entries)}</section>
  <h2>Climb this board</h2>
  <div class="grid">
    <div class="card"><strong>Step 0 — Free AI-visibility check</strong><p class="mut">See your measured score and gaps in under a minute.</p><a class="btn" href="/global">Run the free check →</a></div>
    <div class="card"><strong>Step 1 — $49 Instant Audit</strong><p class="mut">The full fix plan for your exact gaps, with signed Proof-of-Fix on rescan.</p><a class="btn alt" href="/tools/ai-readiness-audit">See the full audit →</a></div>
    <div class="card"><strong>Step 2 — Monitor, $49/month</strong><p class="mut">Weekly rescans keep your score, passport badge and position on this board current automatically.</p><a class="btn alt" href="/scans">See the global scans index →</a></div>
  </div>
  <p class="mut">Only businesses with a real recorded scan appear here. Scores and dates are never estimated or paid for; placement cannot be bought.</p>`;
  return pageShell({
    title,
    description: `AI-visibility leaderboard for ${String(g.industry).toLowerCase()}s in ${g.place}: ${g.total} businesses ranked by real ZeusAI scan scores, each with a public dossier of measured gaps.`,
    canonical: url,
    nonce,
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: title,
      url,
      numberOfItems: g.entries.length,
      itemListElement: g.entries.slice(0, 100).map((e, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: `${e.host} — ${e.score}/100`,
        url: `${DOMAIN}/audit/${encodeURIComponent(e.host)}`,
      })),
    },
  });
}

module.exports = {
  PROTOCOL,
  DOMAIN,
  INDIA_SCANS,
  AE_SCANS,
  MC_SCANS,
  CURATED_REGIONS,
  REGION_SCAN_VIEWS,
  CCTLD_COUNTRY,
  AIWI_CATEGORY_INDUSTRY,
  esc,
  sanitizeHost,
  classifyHost,
  fmtDate,
  scoreColor,
  buildGlobalScanIndex,
  collectGlobalScanIndex,
  getPassportEntry,
  rankLabel,
  buildShareLinks,
  renderShareRowHtml,
  buildPassportBadgeSvg,
  renderPassportBadgeSvg,
  passportEmbedSnippets,
  renderPassportSectionHtml,
  renderGlobalLandingHtml,
  renderIndiaLandingHtml,
  renderDubaiLandingHtml,
  renderMonacoLandingHtml,
  renderGlobalScansHtml,
  slugifyLabel,
  buildLeaderboards,
  findLeaderboard,
  renderLeaderboardsIndexHtml,
  renderLeaderboardHtml,
  EARNED_BADGE_THRESHOLD,
  EARNED_BADGE_LABEL,
  earnedBadgeStatus,
  buildEarnedBadgeSvg,
  renderEarnedBadgeSvg,
  earnedBadgeEmbedSnippets,
  earnedBadgeStatusJson,
};
