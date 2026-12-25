'use strict';

/**
 * ZeusAI 8-Language Global Native Acquisition Doors (/lang/:code)
 *
 * Standalone native landing doors for ES, DE, FR, PT, RO, IT, JA, and AR (RTL)
 * capturing global non-English search & AI-assistant buyer intent without
 * touching the English '/' homepage invariants (one-homepage.test.js).
 *
 * Each door includes:
 *   - Native copy for ZeusAI's Top 3 Flagship AI Solutions
 *   - Live embedded 12-point AI-Readiness & Security Scanner (/api/magnet/instant-audit-teaser)
 *   - Instant 3-rail checkout: Bitcoin Direct (-10%), PayPal, NOWPayments (Card & 300+ Crypto)
 *   - Cross-language switcher & links to Global World Index, MCP Installer, and catalog Store
 *
 * Trusted Types & strict CSP nonce compliant.
 */

const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const LANG_DOORS = {
  es: {
    code: 'es',
    nativeName: 'Español',
    flag: '🇪🇸',
    dir: 'ltr',
    title: 'ZeusAI en Español — Auditoría AI-Search Gratis y {{count}} Servicios IA',
    description: 'Analiza tu web gratis en 12 puntos de IA (ChatGPT, Perplexity, /llms.txt, SEO y Seguridad) y activa módulos autónomos con Bitcoin (-10%), PayPal o NOWPayments (Tarjeta y 300+ Cripto).',
    kicker: 'Plataforma IA Global · Entrega según servicio (instantáneo o founding-assisted)',
    h1: 'Prueba Gratis Antes de Pagar. Activa servicios IA con prueba Ed25519.',
    sub: 'Escanea tu sitio web en vivo para ChatGPT Search, Perplexity y Claude, recibe el código de corrección listo para desplegar y activa cualquiera de los {{count}} servicios del catálogo Unicorn con recibos criptográficos Ed25519.',
    scanTitle: 'Escáner Gratuito de 12 Puntos AI-Search y Seguridad',
    scanPlaceholder: 'https://tu-sitio-web.com',
    scanBtn: 'Escanear Gratis Ahora →',
    scanningMsg: 'Ejecutando escaneo en vivo de 12 puntos…',
    railsLabel: '3 Métodos Activos: Bitcoin Directo (-10%) · PayPal · NOWPayments (Tarjeta y 300+ Cripto)',
    cards: [
      { badge: '#1 · AUDITORÍA + PACK LISTO', title: 'Auditoría AI-Search / SEO / Seguridad + Fix Pack Desplegable', desc: 'Recibe tu archivo /llms.txt a medida, robots.txt para bots IA, Schema JSON-LD, OpenGraph y cabeceras HSTS/CSP listas para producción.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · SUITE INGRESOS B2B', title: 'AI CFO + AI SDR — Suite Autónoma de Ingresos y Finanzas', desc: 'Agente financiero de P&L + agente comercial outbound en paquete sellado (-15% combo + -10% Bitcoin directo).', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · API PARA AGENTES IA', title: 'API MCP (28 Herramientas) + Recibos Criptográficos Ed25519', desc: 'Firma, verifica y expone tus servicios a ChatGPT, Claude y Cursor mediante JSON-RPC 2.0 MCP y recibos públicos Ed25519.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Pagar con Bitcoin (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Tarjeta / NOWPayments',
    exploreLabel: 'Explorar Ecosistema Completo',
  },
  de: {
    code: 'de',
    nativeName: 'Deutsch',
    flag: '🇩🇪',
    dir: 'ltr',
    title: 'ZeusAI auf Deutsch — Kostenloser KI-Audit & {{count}} KI-Services',
    description: 'Prüfe deine Website kostenlos in 12 Punkten für ChatGPT, Perplexity, /llms.txt, SEO & Sicherheit. Sofortige Aktivierung mit Bitcoin (-10%), PayPal oder NOWPayments (Karte & 300+ Krypto).',
    kicker: 'Souveräne EU-Infrastruktur (Hetzner) · Lieferung je nach Service (instant oder founding-assisted)',
    h1: 'Erst Live Testen, Dann Zahlen. KI-Services mit Ed25519-Nachweis.',
    sub: 'Analysiere deine Website live für ChatGPT Search, Perplexity & Claude, erhalte fertige Fix-Dateien und aktiviere {{count}} Unicorn-Services aus dem Katalog mit kryptografischen Ed25519-Nachweisen.',
    scanTitle: 'Kostenloser 12-Punkte AI-Search- & Sicherheits-Scanner',
    scanPlaceholder: 'https://deine-website.de',
    scanBtn: 'Jetzt Kostenlos Scannen →',
    scanningMsg: 'Live-12-Punkte-Scan läuft…',
    railsLabel: '3 Aktive Zahlungswege: Bitcoin Direkt (-10%) · PayPal · NOWPayments (Karte & 300+ Krypto)',
    cards: [
      { badge: '#1 · SOFORT-AUDIT + FIX PACK', title: 'AI-Search, SEO & Security Audit + Produktions-Fix-Pack', desc: 'Maßgeschneiderte /llms.txt, AI-Crawler robots.txt, Schema JSON-LD, OpenGraph & Nginx/Cloudflare-Sicherheitsheader.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · B2B UMSATZ-SUITE', title: 'Autonomer AI CFO + AI SDR Umsatz-Bundle', desc: 'Live-Finanz-Agent + Outbound-Vertriebs-Agent als versiegeltes Bundle (-15% Bundle + -10% Bitcoin).', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · MCP & ED25519 API', title: 'Souveräne MCP-API (27 Tools) & Ed25519-Beweisnotar', desc: 'Verbinde ChatGPT, Claude & Cursor direkt über MCP JSON-RPC 2.0 mit öffentlich verifizierbaren Ed25519-Zertifikaten.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Mit Bitcoin Zahlen (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Karte / NOWPayments',
    exploreLabel: 'Gesamtes Ökosystem Entdecken',
  },
  fr: {
    code: 'fr',
    nativeName: 'Français',
    flag: '🇫🇷',
    dir: 'ltr',
    title: 'ZeusAI en Français — Audit IA Gratuit & {{count}} Services IA',
    description: 'Testez gratuitement votre site sur 12 critères ChatGPT, Perplexity, /llms.txt, SEO et sécurité. Paiement instantané Bitcoin (-10%), PayPal ou NOWPayments (Carte & 300+ Crypto).',
    kicker: 'Plateforme IA Souveraine UE · Livraison selon service (instantané ou founding-assisted)',
    h1: 'Testez en Direct Avant de Payer. Activez des services IA avec preuves Ed25519.',
    sub: 'Auditez votre site en temps réel pour ChatGPT Search, Perplexity et Claude, obtenez votre pack de correction prêt à déployer et activez {{count}} services du catalogue avec preuves Ed25519.',
    scanTitle: 'Scanner Gratuit 12 Points AI-Search & Sécurité',
    scanPlaceholder: 'https://votre-site.fr',
    scanBtn: 'Lancer le Scan Gratuit →',
    scanningMsg: 'Analyse en direct sur 12 points en cours…',
    railsLabel: '3 Moyens Actifs : Bitcoin Direct (-10%) · PayPal · NOWPayments (Carte & 300+ Crypto)',
    cards: [
      { badge: '#1 · AUDIT + FIX PACK', title: 'Audit AI-Search / SEO / Sécurité + Pack Prêt à Déployer', desc: 'Génération sur mesure de /llms.txt, robots.txt IA, Schema JSON-LD, OpenGraph et en-têtes HSTS/CSP.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · SUITE REVENUS B2B', title: 'Suite Autonome AI CFO + AI SDR (Bundle Scellé)', desc: 'Agent financier + agent commercial IA combinés avec -15% de remise bundle + -10% en Bitcoin direct.', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · API AGENTS & MCP', title: 'API Souveraine MCP (28 Outils) & Preuves Ed25519', desc: 'Connectez ChatGPT, Claude et Cursor à vos workflows avec des reçus cryptographiques vérifiables hors ligne.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Payer en Bitcoin (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Carte / NOWPayments',
    exploreLabel: 'Explorer l’Écosystème Complet',
  },
  pt: {
    code: 'pt',
    nativeName: 'Português',
    flag: '🇧🇷',
    dir: 'ltr',
    title: 'ZeusAI em Português — Auditoria IA Grátis e {{count}} Serviços IA',
    description: 'Escaneie seu site grátis em 12 pontos para ChatGPT, Perplexity, /llms.txt, SEO e Segurança. Ativação imediata com Bitcoin (-10%), PayPal ou NOWPayments (Cartão e 300+ Cripto).',
    kicker: 'Plataforma Global de IA · Entrega conforme o serviço (instantâneo ou founding-assisted)',
    h1: 'Teste ao Vivo Antes de Pagar. Ative serviços IA com recibos Ed25519.',
    sub: 'Verifique a prontidão do seu site para ChatGPT Search, Perplexity e Claude, receba correções prontas para publicar e ative {{count}} serviços do catálogo com recibos criptográficos Ed25519.',
    scanTitle: 'Scanner Gratuito de 12 Pontos AI-Search e Segurança',
    scanPlaceholder: 'https://seu-site.com.br',
    scanBtn: 'Escanear Grátis Agora →',
    scanningMsg: 'Executando auditoria ao vivo de 12 pontos…',
    railsLabel: '3 Meios Ativos: Bitcoin Direto (-10%) · PayPal · NOWPayments (Cartão e 300+ Cripto)',
    cards: [
      { badge: '#1 · AUDITORIA + FIX PACK', title: 'Auditoria AI-Search / SEO / Segurança + Pacote de Correção', desc: '/llms.txt personalizado, robots.txt para bots de IA, Schema JSON-LD, OpenGraph e cabeçalhos HSTS/CSP prontos.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · SUITE RECEITA B2B', title: 'AI CFO + AI SDR — Suite Autônoma de Receita e Finanças', desc: 'Agente financeiro + agente de vendas outbound em pacote selado (-15% combo + -10% Bitcoin direto).', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · API MCP + ED25519', title: 'API MCP (28 Ferramentas) + Notário Criptográfico Ed25519', desc: 'Integre ChatGPT, Claude e Cursor via JSON-RPC 2.0 MCP com recibos públicos Ed25519 verificáveis.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Pagar com Bitcoin (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Cartão / NOWPayments',
    exploreLabel: 'Explorar Todo o Ecossistema',
  },
  ro: {
    code: 'ro',
    nativeName: 'Română',
    flag: '🇷🇴',
    dir: 'ltr',
    title: 'ZeusAI în Română — Audit AI-Search Gratuit & {{count}} Servicii AI',
    description: 'Scanează-ți gratuit site-ul în 12 puncte pentru ChatGPT, Perplexity, /llms.txt, SEO și Securitate. Livrare în funcție de serviciu (instant sau founding-assisted) cu Bitcoin (-10%), PayPal sau NOWPayments (Card & 300+ Crypto).',
    kicker: 'Ecosistem AI Suveran 24/7 · Livrare în funcție de serviciu',
    h1: 'Testezi Live Înainte să Plătești. Activezi servicii AI cu dovezi Ed25519.',
    sub: 'Verifică live cum văd ChatGPT Search, Perplexity și Claude site-ul tău, primești pachetul de remediere gata de pus pe server și poți activa oricare dintre cele {{count}} de servicii din catalogul Unicorn cu dovezi criptografice Ed25519.',
    scanTitle: 'Scanner Gratuit 12 Puncte AI-Search, SEO & Securitate',
    scanPlaceholder: 'https://site-ul-tau.ro',
    scanBtn: 'Scanează Gratuit Live →',
    scanningMsg: 'Se rulează scanarea live în 12 puncte…',
    railsLabel: '3 Metode Active: Bitcoin Direct (-10%) · PayPal · NOWPayments (Card & 300+ Crypto)',
    cards: [
      { badge: '#1 · AUDIT + FIX PACK', title: 'Audit AI-Search / SEO / Securitate + Pachet Gata de Deploy', desc: 'Primești /llms.txt personalizat, robots.txt pentru crawlere AI, Schema JSON-LD, OpenGraph și headere HSTS/CSP.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · SUITĂ VENITURI B2B', title: 'AI CFO + AI SDR — Suită Autonomă Financiară și Vânzări', desc: 'Agent financiar P&L + agent outbound de vânzări în pachet sigilat (-15% bundle + -10% Bitcoin direct).', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · API MCP & ED25519', title: 'API Suveran MCP (28 Unelte) + Dovadă Criptografică Ed25519', desc: 'Conectezi ChatGPT, Claude și Cursor direct prin MCP JSON-RPC 2.0 cu chitanțe publice verificabile Ed25519.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Plătește cu Bitcoin (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Card / NOWPayments',
    exploreLabel: 'Explorează Întregul Ecosistem',
  },
  it: {
    code: 'it',
    nativeName: 'Italiano',
    flag: '🇮🇹',
    dir: 'ltr',
    title: 'ZeusAI in Italiano — Audit AI Gratuito & {{count}} Servizi AI',
    description: 'Analizza gratis il tuo sito su 12 criteri ChatGPT, Perplexity, /llms.txt, SEO e Sicurezza. Attivazione immediata con Bitcoin (-10%), PayPal o NOWPayments (Carta & 300+ Crypto).',
    kicker: 'Piattaforma AI Sovrana UE · Consegna secondo servizio (istantaneo o founding-assisted)',
    h1: 'Prova Live Prima di Pagare. Attiva servizi AI con ricevute Ed25519.',
    sub: 'Scansiona il tuo sito in tempo reale per ChatGPT Search, Perplexity e Claude, scarica il pacchetto di correzione pronto al deploy e attiva {{count}} servizi del catalogo con ricevute Ed25519.',
    scanTitle: 'Scanner Gratuito 12 Punti AI-Search & Sicurezza',
    scanPlaceholder: 'https://tuo-sito.it',
    scanBtn: 'Scansiona Gratis Ora →',
    scanningMsg: 'Scansione live a 12 punti in corso…',
    railsLabel: '3 Metodi Attivi: Bitcoin Diretto (-10%) · PayPal · NOWPayments (Carta & 300+ Crypto)',
    cards: [
      { badge: '#1 · AUDIT + FIX PACK', title: 'Audit AI-Search / SEO / Sicurezza + Fix Pack Pronto', desc: 'File /llms.txt su misura, robots.txt per bot AI, Schema JSON-LD, OpenGraph e header HSTS/CSP pronti.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · SUITE RICAVI B2B', title: 'AI CFO + AI SDR — Suite Autonoma Finanza e Vendite', desc: 'Agente finanziario + agente vendite in bundle sigillato (-15% bundle + -10% Bitcoin diretto).', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · API MCP & ED25519', title: 'API Sovrana MCP (28 Strumenti) & Notaio Ed25519', desc: 'Collega ChatGPT, Claude e Cursor tramite MCP JSON-RPC 2.0 con prove crittografiche verificabili.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Paga con Bitcoin (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'Carta / NOWPayments',
    exploreLabel: 'Esplora l’Ecosistema Completo',
  },
  ja: {
    code: 'ja',
    nativeName: '日本語',
    flag: '🇯🇵',
    dir: 'ltr',
    title: 'ZeusAI 日本語 — 無料AI検索診断 & {{count}}のAIサービス',
    description: 'ChatGPT・Perplexity・Claude対応の12項目無料診断（/llms.txt・AIクローラー・JSON-LD・セキュリティ）。Bitcoin(-10%)・PayPal・NOWPayments(カード＆300+暗号資産)で即時稼働。',
    kicker: 'AIプラットフォーム · 納期はサービスにより異なります（即時／founding-assisted）',
    h1: '購入前にライブ検証。Ed25519証明付きAIサービスを導入。',
    sub: 'ChatGPT Search・Perplexity・Claude向けの12項目ライブ診断を無料で実行。そのまま使える修正パックとEd25519暗号証明付きのカタログの{{count}}サービスを即時導入できます。',
    scanTitle: '無料 12項目 AI検索＆セキュリティ ライブ診断',
    scanPlaceholder: 'https://your-company.jp',
    scanBtn: '今すぐ無料診断 →',
    scanningMsg: '12項目のライブ診断を実行中…',
    railsLabel: '対応決済: Bitcoin直接(-10%) · PayPal · NOWPayments(カード＆300+暗号資産)',
    cards: [
      { badge: '#1 · 診断 + 即時修正パック', title: 'AI検索・SEO・セキュリティ診断 & デプロイ修正パック', desc: '専用/llms.txt、AIクローラー対応robots.txt、Schema JSON-LD、OpenGraph、HSTS/CSP設定を一括提供。', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · B2B収益スイート', title: '自律型 AI CFO + AI SDR 収益バンドル', desc: '財務分析エージェント＋営業エージェントのバンドル（-15%割引＋Bitcoin追加-10%）。', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · MCP & Ed25519 API', title: 'MCPサーバーAPI (24ツール) & Ed25519 検証証明', desc: 'ChatGPT・Claude・CursorからJSON-RPC 2.0 MCPで直接接続し、改ざん不能なEd25519証明を発行。', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ Bitcoin決済 (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'カード / NOWPayments',
    exploreLabel: '全エコシステムを見る',
  },
  ar: {
    code: 'ar',
    nativeName: 'العربية',
    flag: '🇦🇪',
    dir: 'rtl',
    title: 'ZeusAI بالعربية — فحص جاهزية الذكاء الاصطناعي مجاناً و {{count}} خدمة ذكاء اصطناعي',
    description: 'افحص موقعك مجاناً في 12 معياراً لـ ChatGPT وPerplexity و/llms.txt والأمان. تفعيل فوري عبر Bitcoin (-10%) وPayPal وNOWPayments (البطاقة و300+ عملة رقمية).',
    kicker: 'منصة ذكاء اصطناعي · التسليم حسب الخدمة (فوري أو founding-assisted)',
    h1: 'جرّب مباشرة قبل الدفع. فعّل خدمات ذكاء اصطناعي بإثباتات Ed25519.',
    sub: 'افحص جاهزية موقعك لـ ChatGPT Search وPerplexity وClaude، واحصل على حزمة الإصلاح الجاهزة للنشر، وفعّل أياً من {{count}} خدمة من الكتالوج بإثباتات تشفير Ed25519.',
    scanTitle: 'فاحص مجاني من 12 نقطة لجاهزية البحث بالذكاء الاصطناعي والأمان',
    scanPlaceholder: 'https://your-website.com',
    scanBtn: 'افحص موقعك مجاناً الآن ←',
    scanningMsg: 'جاري الفحص المباشر لـ 12 نقطة…',
    railsLabel: '3 طرق دفع نشطة: بيتكوين مباشر (-10%) · PayPal · NOWPayments (بطاقة و300+ عملة رقمية)',
    cards: [
      { badge: '#1 · فحص + حزمة إصلاح جاهزة', title: 'فحص جاهزية الذكاء الاصطناعي والأمان + حزمة الإصلاح الفورية', desc: 'ملف /llms.txt مخصص، وإعدادات robots.txt لبوتات الذكاء الاصطناعي، وSchema JSON-LD، وترويسات الحماية HSTS/CSP.', price: '$49', btc: '$44.10 BTC (-10%)', plan: 'instant-website-audit' },
      { badge: '#2 · حزمة إيرادات الأعمال', title: 'حزمة AI CFO + AI SDR المستقلة للمبيعات والمالية', desc: 'وكيل مالي ووكيل مبيعات في باقة موحدة بخصم -15% بالإضافة إلى -10% عند الدفع بالبيتكوين.', price: '$678', btc: '$572.22 BTC', plan: 'unicorn:ai-cfo-agent', add: 'unicorn:ai-sdr-sales-agent' },
      { badge: '#3 · واجهة MCP و Ed25519', title: 'واجهة MCP المستقلة (27 أداة) وتوثيق Ed25519 التشفيري', desc: 'اربط ChatGPT وClaude وCursor مباشرة عبر MCP JSON-RPC 2.0 مع إيصالات تشفير قابلة للتحقق علناً.', price: '$79', btc: '$71.10 BTC (-10%)', plan: 'unicorn:witness-notary-api' },
    ],
    ctaBtc: '⚡ الدفع بالبيتكوين (-10%)',
    ctaPp: 'PayPal',
    ctaNow: 'بطاقة / NOWPayments',
    exploreLabel: 'استكشف المنظومة الكاملة',
  },
};

function serviceCount() {
  try {
    const shelf = require('../commerce/public-shelf').publicShelf();
    return Array.isArray(shelf) && shelf.length ? shelf.length : null;
  } catch (_) { return null; }
}

function getSupportedLangDoorCodes() {
  return Object.keys(LANG_DOORS);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHreflangCluster() {
  return Object.values(LANG_DOORS)
    .map((l) => `<link rel="alternate" hreflang="${esc(l.code)}" href="${esc(DOMAIN)}/lang/${esc(l.code)}">`)
    .concat([
      `<link rel="alternate" hreflang="en" href="${esc(DOMAIN)}/flagship">`,
      `<link rel="alternate" hreflang="x-default" href="${esc(DOMAIN)}/flagship">`,
    ])
    .join('\n');
}

function renderLangDoorHtml(rawCode, nonce = '') {
  const code = String(rawCode || '').trim().toLowerCase();
  const lang = LANG_DOORS[code];
  if (!lang) return null;

  const count = serviceCount();
  const fill = (v) => String(v == null ? '' : v).replace(/\{\{count\}\}/g, count ? String(count) : '');
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const canonicalUrl = `${DOMAIN}/lang/${lang.code}`;
  const ogImg = `${DOMAIN}/og/default.png`;
  const hreflangLinks = renderHreflangCluster();

  const langSwitcher = Object.values(LANG_DOORS)
    .map((l) => `<a class="lchip ${l.code === lang.code ? 'active' : ''}" href="/lang/${l.code}">${l.flag} ${esc(l.nativeName)}</a>`)
    .join('')
    + '<a class="lchip" href="/flagship">🇬🇧 English</a>';

  const cardsHtml = lang.cards.map((c) => {
    const qBase = `/checkout/?plan=${encodeURIComponent(c.plan)}${c.add ? `&add=${encodeURIComponent(c.add)}` : ''}`;
    return `<article class="card">
      <span class="badge">${esc(c.badge)}</span>
      <h2>${esc(c.title)}</h2>
      <p class="mut">${esc(c.desc)}</p>
      <div class="price-row">
        <div class="price">${esc(c.price)} <small>USD</small></div>
        <div class="btc-note">${esc(c.btc)}</div>
      </div>
      <div class="rails">
        <a class="btn btn-acc" href="${esc(qBase + '&rail=btc')}">${esc(lang.ctaBtc)}</a>
        <div class="rails-sub">
          <a class="btn btn-pp" href="${esc(qBase + '&rail=paypal')}">${esc(lang.ctaPp)}</a>
          <a class="btn btn-now" href="${esc(qBase + '&rail=nowpayments')}">${esc(lang.ctaNow)}</a>
        </div>
      </div>
    </article>`;
  }).join('\n');

  const webPageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: fill(lang.title),
    description: fill(lang.description),
    url: canonicalUrl,
    inLanguage: lang.code,
    publisher: { '@type': 'Organization', name: 'ZeusAI', url: DOMAIN },
  };

  return `<!DOCTYPE html>
<html lang="${esc(lang.code)}" dir="${esc(lang.dir)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>${esc(fill(lang.title))}</title>
<meta name="description" content="${esc(fill(lang.description))}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(canonicalUrl)}">
${hreflangLinks}
<meta property="og:title" content="${esc(fill(lang.title))}">
<meta property="og:description" content="${esc(fill(lang.description))}">
<meta property="og:url" content="${esc(canonicalUrl)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(webPageLd)}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:76px}
  a{color:var(--blue);text-decoration:none}
  a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1180px;margin:0 auto;padding:24px 18px}
  .lang-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
  .lchip{padding:6px 11px;border-radius:999px;background:#0d1426;border:1px solid var(--line);color:var(--mut);font-size:12.5px;font-weight:700}
  .lchip.active{background:rgba(0,255,163,.14);color:var(--acc);border-color:rgba(0,255,163,.45)}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(56,189,248,.1));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(25px,3.8vw,40px);line-height:1.18}
  .hero p{margin:0 0 14px;color:var(--mut);max-width:820px;font-size:15.5px}
  .rail-pill{display:inline-block;background:#0b1120;border:1px solid var(--line);border-radius:10px;padding:8px 13px;font-size:13px;color:#d6e4ff}
  .panel{background:var(--card);border:1px solid rgba(0,255,163,.35);border-radius:18px;padding:20px;margin-bottom:22px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:220px;padding:12px 14px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14.5px}
  .grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:22px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;display:flex;flex-direction:column;gap:12px}
  .badge{display:inline-block;width:fit-content;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;background:rgba(0,255,163,.12);color:var(--acc);border:1px solid rgba(0,255,163,.3)}
  .card h2{margin:0;font-size:19.5px;line-height:1.3}
  .mut{color:var(--mut);font-size:13.5px;margin:0}
  .price-row{display:flex;justify-content:space-between;align-items:baseline;margin-top:auto;padding-top:6px}
  .price{font-size:26px;font-weight:900;color:#fff}
  .price small{font-size:12px;color:var(--mut)}
  .btc-note{font-size:12.5px;color:var(--acc);font-weight:700}
  .rails{display:grid;gap:8px}
  .rails-sub{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .btn{display:inline-flex;justify-content:center;align-items:center;padding:10px 14px;border-radius:10px;font-weight:800;font-size:13px;border:0;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI ${lang.flag} ${esc(lang.nativeName)}</a>
  <nav class="nav">
    <a href="/flagship">⭐ Top 3 Flagship</a>
    <a href="/index/ai-readiness">🌍 World Index</a>
    <a href="/install/mcp">🤖 MCP (28 Tools)</a>
    <a href="/marketplace/unicorn">Unicorn Store (${count || ''})</a>
    <a href="/services">Services</a>
  </nav>
</header>

<main class="wrap">
  <div class="lang-bar">${langSwitcher}</div>

  <section class="hero">
    <span class="kicker">${esc(fill(lang.kicker))}</span>
    <h1>${esc(fill(lang.h1))}</h1>
    <p>${esc(fill(lang.sub))}</p>
    <div class="rail-pill">${esc(lang.railsLabel)}</div>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px;font-size:19px">⚡ ${esc(lang.scanTitle)}</h2>
    <form id="langScanForm" class="row">
      <input id="langScanInput" class="inp" type="text" required placeholder="${esc(lang.scanPlaceholder)}">
      <button class="btn btn-acc" type="submit">${esc(lang.scanBtn)}</button>
    </form>
    <div id="langScanOut" style="margin-top:12px;font-size:13.5px;color:#cbd5e1"></div>
  </section>

  <section class="grid3">${cardsHtml}</section>

  <section class="card" style="flex-direction:row;justify-content:space-between;align-items:center;flex-wrap:wrap">
    <b>${esc(lang.exploreLabel)}:</b>
    <div class="row">
      <a class="btn btn-ghost" href="/index/ai-readiness">🌍 Global AI-Readiness World Index</a>
      <a class="btn btn-ghost" href="/install/mcp">🤖 Install MCP (28 Live Tools)</a>
      <a class="btn btn-ghost" href="/marketplace/unicorn">⚡ All ${count || ''} Catalog Services</a>
      <a class="btn btn-ghost" href="/academy">🎓 Verifiable Academy</a>
    </div>
  </section>
</main>

<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}
  var form = document.getElementById('langScanForm');
  var inp = document.getElementById('langScanInput');
  var out = document.getElementById('langScanOut');
  var scanningTxt = ${JSON.stringify(lang.scanningMsg)};
  function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  if(form && inp && out){
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var u = String(inp.value||'').trim();
      if(!u) return;
      if(!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
      out.textContent = scanningTxt;
      fetch('/api/magnet/instant-audit-teaser', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: u })
      }).then(function(r){return r.json();}).then(function(d){
        if(!d || !d.ok){ out.textContent = 'Error: ' + escH(d && d.error || 'unreachable'); return; }
        var coBtc = '/checkout/?plan=instant-website-audit&url=' + encodeURIComponent(d.url) + '&rail=btc';
        out.innerHTML = '<div style="padding:12px;border-radius:12px;background:#090e1c;border:1px solid rgba(0,255,163,.35)">'
          + '<b style="color:#00ffa3;font-size:16px">' + escH(d.host) + ' · ' + d.liveScore + '/100 (' + d.checksPassed + '/' + d.checksTotal + ')</b><br/>'
          + '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">'
          + '<a class="btn btn-acc" href="' + coBtc + '">⚡ Full Audit BTC ($44.10 · -10%)</a>'
          + '<a class="btn btn-ghost" href="/audit/' + encodeURIComponent(d.host) + '">Report &amp; OG Card →</a>'
          + '</div></div>';
      }).catch(function(){ out.textContent = 'Network error — retry.'; });
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = {
  LANG_DOORS,
  serviceCount,
  getSupportedLangDoorCodes,
  renderHreflangCluster,
  renderLangDoorHtml,
};
