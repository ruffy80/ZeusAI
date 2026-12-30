'use strict';

/**
 * Public shelf — the one commercial contract for SSR and /api/shelf.
 * Curated instant, professional, and enterprise offers only.
 * Prices, delivery clocks, and buy/reserve/proposal buttons come from
 * the same record the checkout page reads.
 */

const LANES = [
  { keys: ['content autopilot', 'ai content', 'seo content', 'blog autopilot', 'content subscription', 'soro', 'autopilot'], ids: ['instant-content-autopilot'], also: ['instant-seo-content-pack', 'instant-website-audit-monitor'] },
  { keys: ['resume', 'cv', 'linkedin', 'curriculum', 'job hunt', 'angajare', 'loc de munca', 'loc de muncă'], ids: ['instant-resume-makeover'], also: ['instant-brand-voice', 'professional-investor-package'] },
  { keys: ['logo', 'brand', 'naming', 'nume de produs', 'identitate'], ids: ['instant-logo-kit', 'instant-product-naming', 'instant-brand-voice'], also: ['instant-social-media-kit'] },
  { keys: ['seo', 'audit', 'keywords', 'cuvinte cheie'], ids: ['instant-website-audit', 'instant-website-audit-monitor'], also: ['instant-seo-content-pack', 'instant-landing-page'] },
  { keys: ['agency', 'white-label audit', 'white label audit', 'client sites', 'resell audit'], ids: ['instant-agency-audit-20'], also: ['instant-agency-audit-5', 'instant-website-audit'] },
  { keys: ['done for you', 'done-for-you', 'fix my site', 'fix implementation', 'implement the fixes'], ids: ['instant-dfy-fix-growth'], also: ['instant-dfy-fix-starter', 'instant-website-audit'] },
  { keys: ['citation monitor', 'competitor monitor', 'track citations', 'ai citations', 'competitor duel'], ids: ['instant-citation-monitor-growth'], also: ['instant-citation-monitor-starter', 'instant-website-audit'] },
  { keys: ['hosted agent', 'agent runtime', 'run my agent', 'host an agent'], ids: ['instant-hosted-agent-growth'], also: ['instant-hosted-agent-starter', 'professional-ai-agent'] },
  { keys: ['rag hosting', 'hosted rag', 'chatbot hosting', 'host my chatbot', 'corpus refresh'], ids: ['instant-rag-hosted-growth'], also: ['instant-rag-hosted-starter', 'professional-ai-chatbot'] },
  { keys: ['brand impersonation', 'phishing monitor', 'typosquat', 'fake domain', 'impersonation monitor'], ids: ['instant-brand-monitor-growth'], also: ['instant-brand-monitor-starter', 'instant-website-audit'] },
  { keys: ['mcp credits', 'api credits', 'bulk audit credits', 'mcp api pricing'], ids: ['instant-mcp-credits-growth'], also: ['instant-mcp-credits-starter', 'instant-website-audit'] },
  { keys: ['landing', 'homepage', 'website', 'site web', 'pagina', 'pagină', 'site'], ids: ['instant-landing-page', 'instant-website-audit'], also: ['instant-seo-content-pack', 'professional-ai-chatbot'] },
  { keys: ['social', 'instagram', 'postari', 'postări', 'posts'], ids: ['instant-social-media-kit'], also: ['professional-ai-marketing', 'instant-email-sequence'] },
  { keys: ['email', 'newsletter', 'onboarding'], ids: ['instant-email-sequence'], also: ['professional-ai-marketing'] },
  { keys: ['pitch', 'investor', 'investitor', 'deck', 'funding', 'seed round'], ids: ['instant-pitch-deck', 'professional-investor-package'], also: ['instant-product-naming'] },
  { keys: ['saas', 'mvp', 'startup'], ids: ['professional-saas-mvp'], also: ['instant-landing-page', 'professional-ai-agent'] },
  { keys: ['mobile', 'ios', 'android'], ids: ['professional-mobile-app'], also: ['professional-saas-mvp'] },
  { keys: ['chatbot', 'rag', 'agent ai', 'ai agent', 'asistent', 'clinic', 'clinica', 'clinică', 'patient', 'pacient', 'questions', 'întrebări', 'intrebari'], ids: ['professional-ai-chatbot', 'professional-ai-agent'], also: ['instant-landing-page', 'instant-website-audit'] },
  { keys: ['magazin', 'ecommerce', 'e-commerce', 'shopify', 'store', 'shop'], ids: ['professional-ecommerce-store'], also: ['instant-landing-page', 'instant-seo-content-pack', 'professional-ai-chatbot'] },
  { keys: ['pipeline', 'dashboard', 'warehouse', 'kpi'], ids: ['professional-data-pipeline'], also: ['instant-website-audit'] },
  { keys: ['marketing', 'leads', 'campanie', 'clienți', 'clienti'], ids: ['professional-ai-marketing', 'instant-email-sequence'], also: ['instant-landing-page', 'instant-social-media-kit'] },
  { keys: ['enterprise', 'licen', 'license', 'acquisition', 'achiziti', 'achiziți', 'source code', 'white-label', 'white label', 'on-prem', 'sovereign', 'suveran', 'private cloud', 'transformare'], ids: ['ent-engagement-kickoff'], also: ['instant-website-audit', 'professional-saas-mvp', 'instant-security-program'] },
  { keys: ['dropship', 'printful', 'cj dropshipping', 'supplier feed', 'furnizor', 'listing desk'], ids: ['dropship-listing-desk'], also: [] },
  { keys: ['frontier', 'refund shield', 'aura feed', 'bandit transparency'], ids: ['frontier-refund-shield'], also: ['frontier-aura-feed', 'frontier-bandit-transparency'] },
  { keys: ['penetration testing', 'penetration test', 'pentest'], ids: ['instant-security-test-brief'], also: ['instant-security-program'] },
  { keys: ['security audit', 'nis2', 'dora', 'hipaa', 'pci dss', 'cmmc', 'compliance'], ids: ['instant-control-evidence'], also: ['instant-security-program', 'health-os'] },
  { keys: ['endpoint', 'patch management', 'tanium'], ids: ['instant-endpoint-ledger'], also: ['instant-security-program'] },
  { keys: ['security operations', 'soc'], ids: ['instant-operations-watch'], also: ['instant-security-program'] },
  { keys: ['network security', 'segmentation', 'firewall'], ids: ['instant-network-partition'], also: ['instant-security-program'] },
  { keys: ['incident', 'ransomware', 'breach'], ids: ['instant-incident-clock'], also: ['instant-operations-watch', 'instant-security-program'] },
  { keys: ['end-to-end protection', 'security program', 'cybersecurity'], ids: ['instant-security-program'], also: ['instant-control-evidence', 'instant-endpoint-ledger'] },
  { keys: ['security headers', 'csp', 'hsts', 'x25519mlkem768', 'tls readiness'], ids: ['instant-security-headers-pqc-kit'], also: ['instant-security-pqc-governance-bundle', 'instant-dfy-fix-starter'] },
  { keys: ['post-quantum', 'post quantum', 'ml-dsa', 'fips 204', 'hybrid-pq', 'anti-downgrade', 'signing kit'], ids: ['instant-hybrid-pq-attest-kit'], also: ['instant-security-pqc-governance-bundle', 'instant-dgg-proof-governance-kit'] },
  { keys: ['dgg-proof', 'anti-oscillation', 'agent governance', 'counterfactual', 'decision ledger'], ids: ['instant-dgg-proof-governance-kit'], also: ['instant-security-pqc-governance-bundle', 'professional-ai-agent'] },
  { keys: ['security bundle', 'pqc bundle', 'all 3 kits', 'governance bundle', 'security governance suite'], ids: ['instant-security-pqc-governance-bundle'], also: ['instant-security-program', 'ent-engagement-kickoff'] },
  { keys: ['ai skill', 'skill safety', 'mcp safety', 'malicious skill', 'skill.md', 'skillsafe', 'shadow ai'], ids: ['instant-ai-skill-safety-kit'], also: ['instant-security-pqc-governance-bundle', 'instant-dgg-proof-governance-kit'] },
  { keys: ['scam shield', 'clone shield', 'phishing link', 'lookalike', 'homograph', 'punycode', 'cloneshield', 'fake site'], ids: ['instant-scam-clone-shield-kit'], also: ['instant-brand-monitor-starter', 'instant-security-headers-pqc-kit'] },
  { keys: ['eaa', 'bfsg', 'wcag', 'accessibility', 'accesibilitate', 'european accessibility act', 'aria', 'contrast'], ids: ['instant-eaa-wcag-fix-kit'], also: ['instant-dfy-fix-starter', 'instant-website-audit-monitor'] },
  { keys: ['fintech'], ids: ['fintech-os'], also: ['health-os'] },
  { keys: ['healthtech', 'health-os', 'health os'], ids: ['health-os'], also: ['fintech-os'] },
  { keys: ['govtech'], ids: ['govtech-os'], also: ['legaltech-os'] },
  { keys: ['architecture pack', 'pachet de industrie', 'industry os', 'industrie'], ids: ['fintech-os'], also: ['health-os', 'retail-os'] },
];

const LIMITS = [
  {
    keys: ['orbital', 'implant', 'neural implant', 'quantum channel', 'quantum blockchain', 'canal cuantic', 'cuantic'],
    href: '/frontier',
    titleEn: 'Orbital compute, a neural implant, and a quantum channel are not products',
    titleRo: 'Calculul orbital, un implant neural și un canal cuantic nu sunt produse',
    noteEn: 'The priced frontier tools are on the shelf. This desk does not sell orbital compute, a neural implant, or a quantum channel.',
    noteRo: 'Uneltele frontier cu preț sunt pe raft. Acest birou nu vinde calcul orbital, un implant neural sau un canal cuantic.',
    ctaEn: 'See the tool packs',
    ctaRo: 'Vezi pachetele de unelte',
  },
];

// Bitcoin pays COMMERCE_BTC_DISCOUNT_PCT under the list price (default
// 10%), matching checkout in sovereign-commerce.js. priceBtc is the
// amount payable, never the full-list conversion.
const BTC_DISCOUNT_PCT = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));
function btcPayUsd(listUsd) {
  const cents = Math.round(Number(listUsd) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round(cents * (100 - BTC_DISCOUNT_PCT) / 100) / 100;
}

function spotUsd() {
  try {
    const cache = global.__btcSpotCache || global._btcSpotCache;
    if (cache && Number(cache.usdPerBtc) > 0) return Number(cache.usdPerBtc);
  } catch (_) { /* fallback */ }
  return 95000;
}

function money(n) {
  const price = Number(n) || 0;
  const frac = Number.isFinite(price) && Math.abs(price - Math.round(price)) > 0.0049;
  return '$' + price.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
}

function clockOf(raw) {
  const id = String((raw && raw.id) || '');
  const tier = String((raw && raw.tier) || '');
  if (tier === 'enterprise' || /^ent-/i.test(id)) return 'contract';
  const days = Number(raw && raw.deliveryDays);
  const mins = Number(raw && raw.deliveryMinutes);
  if (days > 0 && !(mins > 0)) return 'days';
  return 'minutes';
}

function whenOf(raw) {
  const id = String((raw && raw.id) || '');
  try {
    const money = require('./money-catalog').byId(id);
    if (money && money.when) return money.when;
  } catch (_) { /* shelf clocks below */ }
  try {
    const row = require('./instant-catalog').byId(id);
    if (row && row.when) return row.when;
  } catch (_) { /* shelf clocks below */ }
  if (id === 'ent-engagement-kickoff') return 'Instant Sovereign Sandbox + proposal suite · 100% credited to SOW';
  if (/^ent-/i.test(id)) {
    try { return require('./enterprise-catalog').ENGAGEMENT_PACK_WHEN; } catch (_) { /* seed copy below */ }
    return 'Instant Enterprise Engagement Suite + live sandbox onboarding';
  }
  const clock = clockOf(raw);
  if (clock === 'contract') return 'Instant enterprise proposal download · custom SOW milestones';
  const mins = Number(raw && raw.deliveryMinutes);
  if (mins > 0) return 'Live delivery in ~' + mins + ' min after payment';
  const days = Number(raw && raw.deliveryDays);
  if (days > 0) return 'Instant starter codebase & ASPE workspace + phased milestones';
  if (clock === 'days') return 'Instant starter codebase & ASPE workspace + phased milestones';
  return 'Instant activation after payment';
}

function livePrice(id, floor) {
  try {
    const dp = require('../../backend/modules/dynamic-pricing');
    if (dp && typeof dp.registerService === 'function' && floor > 0) {
      try { dp.registerService(id, floor, { force: false }); } catch (_) {}
    }
    if (dp && typeof dp.getPrice === 'function') {
      const got = dp.getPrice(id, floor > 0 ? { basePrice: floor } : {});
      if (got && Number(got.finalPrice) > 0 && got.baseSource !== 'fallback-default') {
        return { priceUsd: Number(got.finalPrice), livePrice: true };
      }
    }
  } catch (_) { /* seed price */ }
  return { priceUsd: floor, livePrice: false };
}

function toRecord(raw) {
  const floor = Number(raw.priceUSD != null ? raw.priceUSD : raw.priceUsd || 0);
  const priced = livePrice(String(raw.id), floor);
  const record = {
    id: String(raw.id),
    title: String(raw.title || raw.id),
    description: String(raw.description || ''),
    tier: String(raw.tier || 'instant'),
    clock: clockOf(raw),
    when: whenOf(raw),
    priceUsd: priced.priceUsd,
    priceFloorUsd: floor,
    billing: raw.billing || null,
    revenueShare: raw.revenueShare != null ? Number(raw.revenueShare) : null,
    deliveryMinutes: raw.deliveryMinutes != null ? Number(raw.deliveryMinutes) : null,
    deliveryDays: raw.deliveryDays != null ? Number(raw.deliveryDays) : null,
    livePrice: priced.livePrice,
    checkoutPlan: raw.checkoutPlan ? String(raw.checkoutPlan) : null,
    priceBtcPayUsd: btcPayUsd(priced.priceUsd),
    priceBtc: priced.priceUsd > 0 ? Number((btcPayUsd(priced.priceUsd) / spotUsd()).toFixed(8)) : 0,
    listPriceBtc: priced.priceUsd > 0 ? Number((priced.priceUsd / spotUsd()).toFixed(8)) : 0,
    // Public sample deliverable (refund-policy reference). Every $349+
    // offer and the $49 audit resolve to a dated sample excerpt.
    sampleCategory: require('./public-samples').sampleCategoryForSku(String(raw.id), priced.priceUsd),
    sampleUrl: require('./public-samples').sampleUrlForSku(String(raw.id), priced.priceUsd),
  };
  let assessed = { mode: 'unavailable', buyable: false, ctaLabel: 'Unavailable', ctaHref: null };
  try {
    assessed = require('./commerce-buyability').assessBuyability(record);
  } catch (_) { /* keep unavailable */ }
  record.mode = assessed.mode;
  record.buyable = assessed.buyable === true;
  record.ctaHref = assessed.ctaHref || null;
  record.ctaLabel = assessed.mode === 'contact' ? 'Request a proposal →' : (assessed.ctaLabel || 'Buy → choose payment');
  return record;
}

let _shelfCache = null;
let _shelfMapCache = null;
let _shelfCacheAt = 0;
let _shelfCacheSpot = 0;
const SHELF_CACHE_TTL_MS = 5000;

function invalidateShelfCache() {
  _shelfCache = null;
  _shelfMapCache = null;
  _shelfCacheAt = 0;
}

function publicShelf() {
  const now = Date.now();
  const currentSpot = spotUsd();
  if (
    _shelfCache
    && process.env.PUBLIC_SHELF_NO_CACHE !== '1'
    && (now - _shelfCacheAt) < SHELF_CACHE_TTL_MS
    && _shelfCacheSpot === currentSpot
  ) {
    return _shelfCache;
  }
  const seen = new Set();
  const rows = [];
  let instant = [];
  let enterprise = [];
  try { instant = require('./instant-catalog').all() || []; } catch (_) { instant = []; }
  try { enterprise = require('./enterprise-catalog').all() || []; } catch (_) { enterprise = []; }
  let money = [];
  try { money = require('./money-catalog').shelfRows() || []; } catch (_) { money = []; }
  for (const raw of instant.concat(enterprise, money)) {
    if (!raw || !raw.id || seen.has(String(raw.id))) continue;
    if (require('./real-price').isContractFigure(raw.id)) continue;
    seen.add(String(raw.id));
    rows.push(toRecord(raw));
  }
  const rank = { minutes: 0, days: 1, contract: 2 };
  rows.sort((a, b) => {
    const c = (rank[a.clock] || 0) - (rank[b.clock] || 0);
    if (c) return c;
    if (a.id === 'ent-engagement-kickoff') return -1;
    if (b.id === 'ent-engagement-kickoff') return 1;
    return Number(a.priceUsd || 0) - Number(b.priceUsd || 0);
  });
  _shelfCache = rows;
  _shelfMapCache = new Map(rows.map((p) => [p.id, p]));
  _shelfCacheAt = now;
  _shelfCacheSpot = currentSpot;
  return rows;
}

function byId(id) {
  const key = String(id || '');
  if (!key) return null;
  publicShelf();
  if (_shelfMapCache) return _shelfMapCache.get(key) || null;
  return (_shelfCache || []).find((p) => p.id === key) || null;
}

function langOf(text) {
  return /[ăâîșțĂÂÎȘȚ]|\b(vreau|vrea|fac|faci|pentru|companie|clinica|clinică|am nevoie|ajuta|ajută|oferă|pret|preț|magazin)\b/i.test(text) ? 'ro' : 'en';
}

function whenLang(item, lang) {
  if (lang !== 'ro') return item.when;
  if (item.tier === 'frontier') return 'Activare instantă SDK + rută live și workspace ASPE';
  if (item.tier === 'industry') return 'Arhitectură completă + schemă SQL/OpenAPI & workspace ASPE';
  if (item.tier === 'dropship') return 'Catalog curat cu marje + CSV import magazin & workspace ZACC';
  if (item.id === 'ent-engagement-kickoff') return 'Sandbox Enterprise live + propunere & SOW · creditat 100%';
  if (/^ent-/i.test(item.id)) return 'Pachet complet Enterprise (MSA, SOW, Arhitectură, Securitate)';
  if (item.clock === 'contract') return 'Propunere comercială instantă · livrare pe etape SOW';
  const mins = Number(item.deliveryMinutes);
  if (mins > 0) return 'Livrare live în ~' + mins + ' min după confirmarea plății';
  const days = Number(item.deliveryDays);
  if (days > 0) return 'Cod starter rulabil + workspace ASPE imediat + etape custom';
  if (item.clock === 'days') return 'Cod starter rulabil + workspace ASPE imediat + etape custom';
  return 'Activare instantă după confirmarea plății';
}

function strategy(item, lang) {
  const price = money(item.priceUsd);
  const per = item.billing === 'annual' ? (lang === 'ro' ? '/an' : '/yr') : (item.billing === 'monthly' ? '/mo' : '');
  const when = whenLang(item, lang);
  if (item.tier === 'frontier' && item.mode !== 'contact') {
    return lang === 'ro'
      ? `Plătești ${price}. Primești ${item.title}: acces API live, cod SDK/widget gata de integrat și workspace ASPE/1.0 (nu vinde calcul orbital, implant neural sau canal cuantic).`
      : `Pay ${price}. Activate ${item.title}: live route & API access, runnable SDK/widget code, and ASPE/1.0 workspace (does not sell orbital compute, neural implants, or quantum channels).`;
  }
  if (item.tier === 'industry' && item.mode !== 'contact') {
    return lang === 'ro'
      ? `Plătești ${price}. Primești suita completă ${item.title}: arhitectură, schemă PostgreSQL, contract OpenAPI, interogări KPI, plan în 4 faze și workspace ASPE live (kit gata de deploy; nu instalează automat un OS pe servere terțe și nu înlocuiește certificarea unui auditor extern).`
      : `Pay ${price}. Receive ${item.title}: production architecture, PostgreSQL schema, OpenAPI 3.1 contract, KPI SQL queries, 4-week phase plan, and live ASPE workspace (deployable engineering kit; does not auto-install a host OS or substitute for third-party regulatory certification).`;
  }
  if (item.tier === 'dropship' && item.mode !== 'contact') {
    return lang === 'ro'
      ? `Plătești ${price}. Primești catalogul curat de produse cu cost unitar, transport, calcul de marjă 2.5x, CSV gata de import Shopify/WooCommerce și workspace ZACC (expedierea fizică a coletelor se activează după conectarea propriei chei API CJ, Printful sau Printify).`
      : `Pay ${price}. Receive the curated product listing sheets with landed costs, 2.5x margin tables, Shopify/WooCommerce-ready import CSV, and live ZACC workspace (physical parcel dispatch activates once you connect your own CJ, Printful, or Printify API key).`;
  }
  if (item.id === 'ent-engagement-kickoff') {
    return lang === 'ro'
      ? `Plătești ${price}. Activezi imediat Sovereign Enterprise Sandbox live (23 module) + Discovery Brief, Propunere Comercială și Draft SOW — creditat 100% într-un contract Enterprise semnat (licența, codul sursă și cloud-ul privat se livrează după semnarea SOW).`
      : `Pay ${price}. Immediately activate your live Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal, and Draft Statement of Work — credited 100% toward a signed engagement (full license, source, and private cloud follow signed SOW milestones).`;
  }
  if (/^ent-/i.test(item.id) && item.mode !== 'contact') {
    return lang === 'ro'
      ? `Plătești ${price}${per}. Primești suita completă de angajament Enterprise (MSA, SOW, Anexă Tehnică, Pachet Securitate, Calendar și Grafic Plăți); licența, sursa și cloud-ul privat se livrează pe etapele din SOW.`
      : `Pay ${price}${per}. Receive the complete 6-document Enterprise Engagement Suite (MSA, SOW, Technical Appendix, Security Pack, Timeline, Payment Schedule); license, source, and private cloud execute on signed SOW milestones.`;
  }
  if (item.mode === 'contact') {
    return lang === 'ro'
      ? `Valoarea estimată a contractului este ${price}${per}. Descarcă propunerea comercială acum; licența, sursa și cloud-ul privat urmează semnarea SOW. ${when}.`
      : `Estimated contract value is ${price}${per}. Download the commercial proposal now; license, source, and private cloud follow SOW execution. ${when}.`;
  }
  if (item.tier === 'professional' || item.clock === 'days') {
    return lang === 'ro'
      ? `Plătești ${price}. Primești imediat workspace-ul live ASPE/1.0, arhitectura personalizată, codul starter rulabil + Docker/SQL și planul pe etape pentru dezvoltarea custom.`
      : `Pay ${price}. Immediately unlock your live ASPE/1.0 workspace, tailored architecture blueprint, runnable starter codebase, and phased milestone delivery plan.`;
  }
  return lang === 'ro'
    ? `Plătești ${price}${per}. Primești ${item.title} complet end-to-end + workspace live ASPE și chitanță Ed25519. ${when}. Plată live prin Bitcoin (-10%), Card, PayPal sau NOWPayments.`
    : `Pay ${price}${per}. Receive ${item.title} end-to-end plus live ASPE workspace and Ed25519 receipt. ${item.when}. Live checkout with Bitcoin (-10%), Card, PayPal, or NOWPayments.`;
}

function roleLabel(role, lang) {
  if (role === 'aside') return lang === 'ro' ? 'Nu este de vânzare' : 'Not for sale';
  if (role === 'unasked') return lang === 'ro' ? 'Nu ai cerut asta' : 'You did not ask for this';
  if (role === 'start') return lang === 'ro' ? 'O ușă reală' : 'A real door';
  return lang === 'ro' ? 'Potrivit cu ce ai spus' : 'Matched to what you said';
}

function limitView(limit, lang) {
  const ro = lang === 'ro';
  return {
    id: null,
    title: ro ? limit.titleRo : limit.titleEn,
    description: ro ? limit.noteRo : limit.noteEn,
    strategy: ro ? limit.noteRo : limit.noteEn,
    role: 'aside',
    roleLabel: roleLabel('aside', lang),
    priced: false,
    priceUsd: null,
    priceLabel: '',
    priceBtc: 0,
    mode: 'unavailable',
    buyable: false,
    ctaLabel: ro ? limit.ctaRo : limit.ctaEn,
    ctaHref: limit.href,
  };
}

function matchedLimits(text, lang) {
  const hay = String(text || '').toLowerCase();
  const out = [];
  for (const limit of LIMITS) {
    if (!limit.keys.some((key) => hay.includes(key))) continue;
    out.push(limitView(limit, lang));
  }
  return out;
}

function offerView(item, lang, role) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    clock: item.clock,
    when: item.when,
    priceUsd: item.priceUsd,
    priceLabel: money(item.priceUsd) + (item.billing === 'monthly' ? '/mo' : ''),
    sampleUrl: item.sampleUrl || null,
    priceBtc: item.priceBtc,
    billing: item.billing,
    mode: item.mode,
    buyable: item.buyable,
    ctaLabel: item.ctaLabel,
    ctaHref: item.ctaHref,
    strategy: strategy(item, lang),
    role,
    roleLabel: roleLabel(role, lang),
  };
}

function scoreLane(text, lane) {
  const hay = text.toLowerCase();
  let score = 0;
  for (const key of lane.keys) {
    if (hay.includes(key)) score += key.length;
  }
  return score;
}

function scopeOf(lane) {
  const id = String((lane && lane.ids && lane.ids[0]) || '');
  if (id.startsWith('ent-')) return 'platform';
  if (id.startsWith('professional-')) return 'build';
  return 'file';
}

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ă/g, 'a')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/[șş]/g, 's')
    .replace(/[țţ]/g, 't');
}

function hasTerm(hay, term) {
  if (term.includes(' ')) return hay.includes(term);
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-z0-9])' + escaped + '([^a-z0-9]|$)').test(hay);
}

const ORGS = [
  { org: 'AWS', keys: ['amazon web services', 'aws'] },
  { org: 'Google', keys: ['google cloud', 'gcp', 'alphabet', 'google'] },
  { org: 'Microsoft', keys: ['azure', 'microsoft'] },
  { org: 'Meta', keys: ['facebook', 'meta'] },
];

const COMPANY_TERMS = ['company', 'companie', 'firma', 'startup', 'enterprise', 'business', 'afacere', 'clinic', 'clinica', 'echipa', 'organization', 'organisation', 'corporatie'];
const PERSON_TERMS = ['resume', 'cv', 'personal', 'freelancer', 'angajare', 'persoana', 'pentru mine', 'for me', 'i am', 'eu sunt'];
const PLATFORM_TERMS = [
  'private cloud', 'cloud privat', 'platform license', 'enterprise license', 'the license', 'o licenta',
  'source code', 'codul sursa', 'white-label', 'white label', 'on-prem', 'on prem', 'sovereign', 'suveran',
  'acquisition', 'achizitie', 'multi-tenant', 'dedicated tenant', 'whole platform', 'entire platform',
  'the platform', 'replace aws', 'replace google', 'landing zone', 'control tower',
];
const SHELF_STOP = new Set([
  'this', 'that', 'with', 'from', 'your', 'have', 'need', 'want', 'help', 'what', 'when', 'where',
  'which', 'about', 'just', 'please', 'pentru', 'vreau', 'vrea', 'nostru', 'noastra', 'suntem',
  'este', 'sunt', 'care', 'ceva', 'something', 'anything', 'customer', 'customers', 'client',
  'clients', 'company', 'google', 'amazon', 'microsoft', 'azure', 'facebook', 'their', 'them',
  'they', 'ours', 'mai', 'dupa', 'unei', 'unui', 'work', 'works', 'make', 'made',
]);

function readBuyer(text) {
  const hay = fold(text);
  let org = null;
  for (const row of ORGS) {
    if (row.keys.some((key) => hasTerm(hay, key))) { org = row.org; break; }
  }
  const company = COMPANY_TERMS.some((term) => hasTerm(hay, term));
  const person = PERSON_TERMS.some((term) => hasTerm(hay, term)) || hasTerm(hay, 'i') || hasTerm(hay, 'eu');
  let kind = 'unknown';
  if (org && person && !company) kind = 'person';
  else if (org) kind = 'hyperscale';
  else if (company) kind = 'company';
  else if (person) kind = 'person';
  return { kind, org };
}

function explicitPlatform(text) {
  const hay = fold(text);
  return PLATFORM_TERMS.some((term) => hay.includes(term)) || hasTerm(hay, 'licenta');
}

function doorOf(item) {
  if (!item) return 'explore';
  if (item.id === 'ent-engagement-kickoff' || item.clock === 'contract') return 'platform';
  if (item.clock === 'days') return 'build';
  return 'file';
}

function fitQuestion(buyer, door, lang, count, limitNote) {
  const n = count;
  const org = buyer && buyer.org;
  const kind = buyer && buyer.kind;
  const replace = org
    ? (lang === 'ro' ? (' Unicorn nu înlocuiește ' + org + '.') : (' Unicorn does not replace ' + org + '.'))
    : '';
  let who = lang === 'ro' ? 'Te-am auzit.' : 'Heard the request.';
  if (org && kind === 'person') who = lang === 'ro' ? ('Te-am auzit ca persoană de la ' + org + '.') : ('Heard as a person at ' + org + '.');
  else if (org) who = lang === 'ro' ? ('Te-am auzit ca ' + org + '.') : ('Heard as ' + org + '.');
  else if (kind === 'company') who = lang === 'ro' ? 'Te-am auzit ca o companie.' : 'Heard as a company.';
  else if (kind === 'person') who = lang === 'ro' ? 'Te-am auzit ca om.' : 'Heard as a person.';
  let doorLine;
  if (door === 'platform') {
    doorLine = lang === 'ro'
      ? ('Am citit toate cele ' + n + ' oferte publice.' + (org ? '' : ' Unicorn nu înlocuiește un cloud mare.') + ' Începutul mic este kickoff-ul de angajament. Celelalte cifre cumpără pachetul de angajament. Licența, sursa și cloud-ul privat sunt etape în pachet, nu fișierul descărcat.')
      : ('I read all ' + n + ' public offers.' + (org ? '' : ' Unicorn does not replace that cloud.') + ' The payable start is the engagement kickoff. The other contract figures buy the engagement pack. The license, the source, and a private cloud are milestones in that pack, not the download.');
  } else if (door === 'build') {
    doorLine = lang === 'ro'
      ? ('Am citit toate cele ' + n + ' oferte publice. Cererea este un fișier de kickoff, nu licența.')
      : ('I read all ' + n + ' public offers. The request is a kickoff file, not the license.');
  } else if (door === 'file') {
    doorLine = lang === 'ro'
      ? ('Am citit toate cele ' + n + ' oferte publice. Cererea este un fișier, așa că ușa este fișierul potrivit, nu platforma.')
      : ('I read all ' + n + ' public offers. The request is a file, so the door is that file, not the platform.');
  } else {
    doorLine = lang === 'ro'
      ? ('Nu am potrivit o cerere precisă. Am citit toate cele ' + n + ' oferte publice. Astea sunt trei intrări reale: un fișier, o rezervare și kickoff-ul de contract.')
      : ('No precise match. I read all ' + n + ' public offers. These three are real doors: a file, a reservation, and the contract kickoff.');
  }
  return (who + replace + ' ' + doorLine + (limitNote || '')).replace(/\s+/g, ' ').trim();
}

function wordMatchesStem(word, stem) {
  if (!word || stem.length < 4) return false;
  if (word.startsWith(stem) && word.length - stem.length <= 4) return true;
  // "names" stems to "name"; the shelf word is "naming" (silent e before -ing).
  return stem.endsWith('e') && word === stem.slice(0, -1) + 'ing';
}

function rankShelf(text, shelf) {
  const tokens = fold(text).split(/[^a-z0-9]+/).filter((tok) => tok.length >= 4 && !SHELF_STOP.has(tok));
  const ranked = [];
  for (const item of shelf) {
    const hay = fold(item.title + ' ' + String(item.id || '').replace(/-/g, ' '));
    const words = hay.split(/[^a-z0-9]+/).filter(Boolean);
    let score = 0;
    for (const tok of tokens) {
      const stem = tok.endsWith('s') && tok.length >= 5 ? tok.slice(0, -1) : tok;
      const hit = hay.includes(tok) || words.some((word) => wordMatchesStem(word, stem));
      if (hit) score += tok.length;
    }
    if (score >= 8) ranked.push({ item, score });
  }
  ranked.sort((a, b) => b.score - a.score || Number(a.item.priceUsd || 0) - Number(b.item.priceUsd || 0));
  return ranked;
}

function advise(text) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  const lang = langOf(raw);
  const shelf = publicShelf();
  const by = new Map(shelf.map((p) => [p.id, p]));
  const buyer = readBuyer(raw);
  const emptyQuestion = lang === 'ro'
    ? 'Spune ce faci și ce vrei să existe după plată. Răspunsul vine doar din raftul public.'
    : 'Say what you do and what you want to exist after you pay. The answer comes only from the public shelf.';
  const limits = matchedLimits(raw, lang);
  const base = { ok: true, lang, buyer, knownOffers: shelf.length, limits };
  if (!raw) {
    return Object.assign({}, base, { heard: '', primary: null, also: [], question: emptyQuestion });
  }
  const limitNote = limits[0] ? (' ' + limits[0].strategy) : '';
  const platformLane = LANES.find((lane) => scopeOf(lane) === 'platform') || null;
  const platformAsk = explicitPlatform(raw);
  let best = null;
  let bestScore = 0;
  for (const lane of LANES) {
    const score = scoreLane(raw, lane);
    if (score > bestScore) { best = lane; bestScore = score; }
  }
  // Agency white-label audit is a shelf service, not the enterprise
  // white-label platform license — do not hijack that lane.
  if (platformAsk && platformLane && !(best && best.ids[0] && best.ids[0].startsWith('instant-agency-'))) best = platformLane;
  const heard = raw.slice(0, 180);
  if (!best) {
    const ranked = rankShelf(raw, shelf);
    if (ranked.length) {
      let top = ranked[0].item;
      const also = [];
      if (top.clock === 'contract' && top.id !== 'ent-engagement-kickoff') {
        const kick = by.get('ent-engagement-kickoff');
        if (kick) {
          also.push(offerView(top, lang, 'match'));
          top = kick;
        }
      }
      const second = ranked.find((row) => row.item.id !== top.id && !also.some((x) => x.id === row.item.id));
      if (second) also.push(offerView(second.item, lang, 'match'));
      if (!also.some((x) => x.role === 'unasked')) {
        const neighbor = shelf.find((item) => item.id !== top.id && item.clock !== top.clock && !also.some((x) => x.id === item.id));
        if (neighbor) also.push(offerView(neighbor, lang, 'unasked'));
      }
      const primary = offerView(top, lang, 'match');
      return Object.assign({}, base, {
        heard,
        primary,
        also,
        question: fitQuestion(buyer, doorOf(top), lang, shelf.length, limitNote),
      });
    }
    if (buyer.kind === 'hyperscale' && platformLane) best = platformLane;
  }
  if (!best) {
    const starters = ['instant-website-audit', 'professional-ai-chatbot', 'ent-engagement-kickoff']
      .map((id) => by.get(id)).filter(Boolean).map((item) => offerView(item, lang, 'start'));
    return Object.assign({}, base, {
      heard,
      primary: starters[0] || null,
      also: starters.slice(1),
      question: fitQuestion(buyer, 'explore', lang, shelf.length, limitNote),
    });
  }
  const primaryItem = best.ids.map((id) => by.get(id)).find(Boolean) || null;
  const scored = LANES
    .map((lane) => ({ lane, score: scoreLane(raw, lane) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  const also = [];
  const pushAlso = (id, role) => {
    if (!primaryItem || id === primaryItem.id || also.some((x) => x.id === id)) return;
    const item = by.get(id);
    if (!item) return;
    also.push(offerView(item, lang, role));
  };
  const named = [];
  for (const row of scored.slice(1)) {
    for (const id of row.lane.ids) {
      if (primaryItem && id !== primaryItem.id && by.has(id) && !named.includes(id)) named.push(id);
    }
  }
  if (named[0]) pushAlso(named[0], 'match');
  const surprise = best.also.find((id) => !named.includes(id) && !scored.some((row) => row.lane.ids.includes(id)));
  if (surprise) pushAlso(surprise, 'unasked');
  else {
    for (const id of best.also) {
      pushAlso(id, 'unasked');
      if (also.some((x) => x.role === 'unasked')) break;
    }
  }
  if (platformAsk) {
    for (const id of best.also) {
      pushAlso(id, 'match');
      if (also.some((x) => x.mode === 'contact')) break;
    }
  }
  const primary = primaryItem ? offerView(primaryItem, lang, 'match') : null;
  return Object.assign({}, base, {
    heard,
    primary,
    also,
    question: fitQuestion(buyer, platformAsk ? 'platform' : doorOf(primaryItem), lang, shelf.length, limitNote),
  });
}

module.exports = { publicShelf, byId, advise, strategy, money, PROTOCOL: 'SHELF/1.0' };
