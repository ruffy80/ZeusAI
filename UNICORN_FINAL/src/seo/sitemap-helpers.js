'use strict';

/**
 * SEO sitemap helpers — human-readable XSL + complete public URL inventory.
 * Crawlers get valid XML; humans clicking footer "Sitemap" see a styled desk.
 */

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'SEO/1.0';

/**
 * Public marketing pages a crawler should keep.
 * Homepage, company pages, and the three enterprise module landings.
 * Shelf URLs, insight articles, /origin, /status, and /api stay out of
 * the marketing urlset. /services, /social-network and the free audit
 * tool are discoverable via /sitemap-tools.xml (TOOL_HUB_PAGES) and the
 * services urlset, so the marketing set stays the seven core pages that
 * IndexNow submits (traffic-engine urlsToSubmit).
 */
const MARKETING_PAGES = Object.freeze([
  { path: '/', changefreq: 'weekly', priority: '1.0', source: 'shell' },
  { path: '/about', changefreq: 'monthly', priority: '0.8', source: 'shell' },
  { path: '/pricing', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/contact', changefreq: 'monthly', priority: '0.8', source: 'shell' },
  { path: '/solutions/model-routing', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/solutions/self-healing', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/solutions/autonomous-agents', changefreq: 'weekly', priority: '0.9', source: 'shell' },
]);

const TOOL_HUB_PAGES = Object.freeze([
  { path: '/flagship', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/index/ai-readiness', changefreq: 'daily', priority: '0.95', source: 'shell' },
  { path: '/global', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/india', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/scans', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/india/scans', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/dubai', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/monaco', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/dubai/scans', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/monaco/scans', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/install/mcp', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/install/github-action', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/install/extension', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/partners', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/academy', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/academy/7-day-challenge', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/academy/agency-certification', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/store', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/services', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/social-network', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/samples', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/modules', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/quantum', changefreq: 'weekly', priority: '0.7', source: 'shell' },
  { path: '/security-audit', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/ai-skill-safety', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/scam-shield', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/accessibility-audit', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/agency-tenants', changefreq: 'weekly', priority: '0.8', source: 'shell' },
  { path: '/llm-routing-benchmark', changefreq: 'weekly', priority: '0.8', source: 'shell' },
  { path: '/sdk', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/wizard', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  // /marketplace and /marketplace/unicorn 301 to /services#bundles
  // (marketplace merge); redirect aliases stay out of the sitemap.
  { path: '/verticals', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/docs', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/enterprise', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/solutions/continuous-rd', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/press/ai-readiness-study', changefreq: 'daily', priority: '0.95', source: 'shell' },
  { path: '/research/state-of-ai-search', changefreq: 'daily', priority: '0.95', source: 'shell' },
  { path: '/hall-of-fame', changefreq: 'daily', priority: '0.95', source: 'shell' },
  { path: '/badges', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/certificate', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/score-drops', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/agency-leaderboard', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/scan-my-competitor', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/share', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  // Canonical referral page. /referral itself is a 302 alias to /affiliate
  // (src/index.js aliasMap), so the alias stays out of the sitemap.
  { path: '/affiliate', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/index/category/ai', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/devtools', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/saas', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/crypto', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/commerce', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/enterprise', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/media', changefreq: 'daily', priority: '0.9', source: 'shell' },
  { path: '/index/category/community', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/tools/llms-txt-generator', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/tools/ai-readiness-audit', changefreq: 'weekly', priority: '0.95', source: 'shell' },
  { path: '/tools/llms-txt-validator', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/tools/robots-txt-checker', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/tools/schema-jsonld-checker', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/tools/llm-cost-calculator', changefreq: 'weekly', priority: '0.9', source: 'shell' },
  { path: '/vs/zeusai.pro-vs-openai.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/zeusai.pro-vs-anthropic.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/openai.com-vs-anthropic.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/openai.com-vs-perplexity.ai', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/anthropic.com-vs-mistral.ai', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/perplexity.ai-vs-huggingface.co', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/vercel.com-vs-cloudflare.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/vercel.com-vs-netlify.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/github.com-vs-huggingface.co', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/github.com-vs-gitlab.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/supabase.com-vs-mongodb.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/notion.so-vs-linear.app', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/figma.com-vs-canva.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/slack.com-vs-zoom.us', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/shopify.com-vs-paypal.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/salesforce.com-vs-hubspot.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/datadoghq.com-vs-snowflake.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/ycombinator.com-vs-techcrunch.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/shopify.com-vs-woocommerce.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/cursor.com-vs-github.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/supabase.com-vs-neon.tech', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/webflow.com-vs-framer.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/deepseek.com-vs-openai.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/ahrefs.com-vs-semrush.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/n8n.io-vs-zapier.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/vs/resend.com-vs-sendgrid.com', changefreq: 'daily', priority: '0.85', source: 'shell' },
  { path: '/lang/es', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/de', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/fr', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/pt', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/ro', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/it', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/ja', changefreq: 'weekly', priority: '0.85', source: 'shell' },
  { path: '/lang/ar', changefreq: 'weekly', priority: '0.85', source: 'shell' },
]);

/** Exact paths and prefixes that must never appear in a public sitemap. */
const BLOCKED_EXACT = new Set([
  '/marketplace',
  '/marketplace/unicorn',
  '/status',
  '/health',
  '/origin',
  '/admin',
  '/dashboard',
  '/account',
  '/checkout',
  '/login',
  '/signup',
  '/auth',
  '/operator',
  '/metrics',
  '/internal',
  '/outreach-desk',
  '/api',
]);

const BLOCKED_PREFIXES = [
  '/api/',
  '/admin/',
  '/dashboard/',
  '/account/',
  '/status/',
  '/health/',
  '/origin/',
  '/checkout/',
  '/login/',
  '/signup/',
  '/auth/',
  '/operator/',
  '/metrics/',
  '/internal/',
  '/.well-known/',
];

/** robots.txt Disallow lines. Googlebot gets the same list, because a
 *  more specific user-agent group replaces the * group. */
const ROBOTS_DISALLOW_LINES = Object.freeze([
  'Disallow: /*?lang=',
  'Disallow: /services?buy=',
  'Disallow: /api/',
  'Disallow: /admin',
  'Disallow: /admin/',
  'Disallow: /dashboard',
  'Disallow: /dashboard/',
  'Disallow: /account',
  'Disallow: /status',
  'Disallow: /health',
  'Disallow: /origin',
  'Disallow: /checkout',
  'Disallow: /checkout/',
  'Disallow: /login',
  'Disallow: /signup',
  'Disallow: /auth',
  'Disallow: /operator',
  'Disallow: /outreach-desk',
  'Disallow: /metrics',
  'Disallow: /internal',
  'Disallow: /internal/',
]);

/** Kept so older callers can skip private paths. */
const ROBOTS_DISALLOW = new Set([
  '/dashboard',
  '/account',
  '/admin',
  '/api/admin',
  '/api/admin/',
  '/outreach-desk',
  '/status',
  '/health',
  '/origin',
  '/checkout',
  '/metrics',
  '/internal',
  '/operator',
]);

const SOURCE_FILES = {
  shell: path.join(__dirname, '../site/v2/shell.js'),
  insights: path.join(__dirname, '../site/v2/discover-trust-os.js'),
};

const CATALOG_FILES = [
  'instant-catalog.js',
  'enterprise-catalog.js',
  'money-catalog.js',
].map((name) => path.join(__dirname, '../commerce', name));

function normalizeBase(base) {
  return String(base || 'https://zeusai.pro').replace(/\/+$/, '');
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function escapeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function xmlStylesheetPi() {
  return '<?xml-stylesheet type="text/xsl" href="/seo/sitemap.xsl"?>\n';
}

/**
 * Human-friendly XSL for both urlset and sitemapindex.
 * Browsers apply this when opening sitemap XML; crawlers ignore it.
 */
function sitemapXsl() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"
  exclude-result-prefixes="sm">
  <xsl:output method="html" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width,initial-scale=1"/>
        <title>ZeusAI · Sitemap</title>
        <style>
          :root { color-scheme: dark; --bg:#07090d; --ink:#e9edf5; --muted:#9aa6bd; --line:rgba(160,200,255,.16); --accent:#5eead4; --grad:#3ea0ff; }
          * { box-sizing: border-box; }
          body { margin:0; font:15px/1.55 system-ui,Segoe UI,sans-serif; background:radial-gradient(1200px 600px at 10% -10%,rgba(62,160,255,.18),transparent), var(--bg); color:var(--ink); }
          .wrap { max-width:920px; margin:0 auto; padding:28px 18px 64px; }
          h1 { font-size:clamp(28px,4vw,40px); letter-spacing:-.03em; margin:0 0 8px; }
          .brand { color:var(--accent); }
          .lead { color:var(--muted); margin:0 0 22px; max-width:40rem; }
          .meta { display:flex; flex-wrap:wrap; gap:10px; margin-bottom:22px; }
          .chip { border:1px solid var(--line); border-radius:999px; padding:4px 10px; font-size:12px; color:var(--muted); }
          table { width:100%; border-collapse:collapse; }
          th, td { text-align:left; padding:10px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
          th { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.06em; }
          a { color:var(--grad); text-decoration:none; }
          a:hover { text-decoration:underline; }
          .foot { margin-top:28px; color:var(--muted); font-size:13px; }
        </style>
      </head>
      <body>
        <div class="wrap">
          <h1><span class="brand">ZeusAI</span> Sitemap</h1>
          <p class="lead">Machine-readable map for search engines and AI agents. This styled view is for humans — crawlers read the raw XML.</p>
          <xsl:choose>
            <xsl:when test="sm:sitemapindex">
              <div class="meta">
                <span class="chip">sitemap index</span>
                <span class="chip"><xsl:value-of select="count(sm:sitemapindex/sm:sitemap)"/> child sitemaps</span>
              </div>
              <table>
                <thead><tr><th>Sitemap</th><th>Last modified</th></tr></thead>
                <tbody>
                  <xsl:for-each select="sm:sitemapindex/sm:sitemap">
                    <tr>
                      <td><a href="{sm:loc}"><xsl:value-of select="sm:loc"/></a></td>
                      <td><xsl:value-of select="sm:lastmod"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </xsl:when>
            <xsl:otherwise>
              <div class="meta">
                <span class="chip">urlset</span>
                <span class="chip"><xsl:value-of select="count(sm:urlset/sm:url)"/> URLs</span>
              </div>
              <table>
                <thead><tr><th>URL</th><th>Last modified</th><th>Priority</th></tr></thead>
                <tbody>
                  <xsl:for-each select="sm:urlset/sm:url">
                    <tr>
                      <td><a href="{sm:loc}"><xsl:value-of select="sm:loc"/></a></td>
                      <td><xsl:value-of select="sm:lastmod"/></td>
                      <td><xsl:value-of select="sm:priority"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </xsl:otherwise>
          </xsl:choose>
          <p class="foot">Also: <a href="/seo">/seo desk</a> · <a href="/buy">/buy</a> · <a href="/standard">Merchant Trust Standard</a> · <a href="/robots.txt">robots.txt</a></p>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
`;
}

function normalizePath(pathname) {
  let p = String(pathname || '').trim();
  if (!p) return '';
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p;
}

function isBlockedPath(pathname) {
  const p = normalizePath(pathname);
  if (!p) return true;
  if (BLOCKED_EXACT.has(p) || ROBOTS_DISALLOW.has(p)) return true;
  return BLOCKED_PREFIXES.some((pre) => p.startsWith(pre));
}

/**
 * Single-source-of-truth guard matching shell.js _robotsMeta():
 * returns true for thin/doorway authority & geo routes deliberately marked
 * `noindex, follow` so they NEVER leak into any XML sitemap (GSIG/1.0).
 */
function isNoindexDoorwayPath(pathname) {
  const p = normalizePath(pathname);
  if (!p) return true;
  return /(-alternative|-vs-zeus-ai)$/.test(p)
    || p.indexOf('/best-ai-tool-for/') === 0
    || p.indexOf('/best-code-review-tool-for/') === 0
    || p.indexOf('/best-code-analysis-tool-for/') === 0
    || p === '/ai-readiness-score'
    || p === '/benchmarks'
    || p === '/public-health-scores'
    || p === '/testimonials'
    || p === '/case-studies';
}

function dateFromMtime(file) {
  try {
    const ms = fs.statSync(file).mtimeMs;
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return new Date(ms).toISOString().slice(0, 10);
  } catch (_) {
    return null;
  }
}

function catalogFileForService(id) {
  const key = String(id || '');
  if (!key) return null;
  const needleA = "'" + key + "'";
  const needleB = '"' + key + '"';
  for (const file of CATALOG_FILES) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      if (text.includes(needleA) || text.includes(needleB)) return file;
    } catch (_) { /* next catalog */ }
  }
  return null;
}

function lastmodForEntry(entry) {
  const source = entry && entry.source;
  if (source === 'shell') return dateFromMtime(SOURCE_FILES.shell) || todayDate();
  if (source === 'insights') return dateFromMtime(SOURCE_FILES.insights) || todayDate();
  if (source && source.indexOf('service:') === 0) {
    const id = source.slice('service:'.length);
    const file = catalogFileForService(id) || SOURCE_FILES.shell;
    return dateFromMtime(file) || todayDate();
  }
  return todayDate();
}

function publicBlogEntries() {
  let articles = [];
  try {
    const dto = require('../site/v2/discover-trust-os');
    // allArticles() merges the static owner-written list with the
    // CAP/1.0 data articles the Content Autopilot has published.
    articles = (typeof dto.allArticles === 'function' ? dto.allArticles() : dto.ARTICLES) || [];
  } catch (_) {
    articles = [];
  }
  return articles.filter((article) => article && article.slug).map((article) => ({
    path: '/insights/' + encodeURIComponent(article.slug),
    changefreq: 'monthly',
    priority: '0.6',
    source: 'insights',
    lastmod: article.autopilot && article.updatedAt ? String(article.updatedAt).slice(0, 10) : undefined,
  }));
}

function publicServiceEntries() {
  let rows = [];
  try {
    rows = require('../commerce/public-shelf').publicShelf() || [];
  } catch (_) {
    rows = [];
  }
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const id = row && row.id ? String(row.id) : '';
    if (!id || seen.has(id)) continue;
    if (/^synthetic[_-]/i.test(id) || /^unicorn-(auto-)?module-/i.test(id)) continue;
    const servicePath = '/services/' + encodeURIComponent(id);
    if (isBlockedPath(servicePath)) continue;
    seen.add(id);
    out.push({
      path: servicePath,
      changefreq: 'weekly',
      priority: '0.7',
      source: 'service:' + id,
    });
  }
  return out;
}

function marketingEntries() {
  const seen = new Set();
  const out = [];
  MARKETING_PAGES.forEach((entry) => {
    const p = normalizePath(entry && entry.path);
    if (!p || seen.has(p) || isBlockedPath(p)) return;
    seen.add(p);
    out.push(Object.assign({}, entry, { path: p }));
  });
  return out;
}

function buildUrlsetXml(base, paths, opts) {
  const b = normalizeBase(base);
  const fallbackLastmod = (opts && opts.lastmod) || todayDate();
  const fallbackFreq = (opts && opts.changefreq) || 'weekly';
  const seen = new Set();
  const rows = [];
  for (const raw of paths || []) {
    const fromObject = raw && typeof raw === 'object';
    const p = normalizePath(fromObject ? (raw.path || raw.loc) : raw);
    if (!p || isBlockedPath(p) || seen.has(p)) continue;
    seen.add(p);
    const lastmod = (fromObject && raw.lastmod) || fallbackLastmod;
    const changefreq = (fromObject && raw.changefreq) || fallbackFreq;
    const priority = p === '/'
      ? '1.0'
      : ((fromObject && raw.priority) || (opts && opts.priority) || '0.7');
    rows.push(
      `  <url><loc>${escapeXml(b + p)}</loc><lastmod>${escapeXml(lastmod)}</lastmod><changefreq>${escapeXml(changefreq)}</changefreq><priority>${priority}</priority></url>`
    );
  }
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n`
    + xmlStylesheetPi()
    + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + rows.join('\n')
    + `\n</urlset>`
  );
}

function buildSitemapIndexXml(base, children) {
  const b = normalizeBase(base);
  const lastmod = todayDate();
  const rows = (children || []).map((loc) => {
    const full = String(loc).startsWith('http') ? loc : (b + loc);
    return `<sitemap><loc>${escapeXml(full)}</loc><lastmod>${escapeXml(lastmod)}</lastmod></sitemap>`;
  });
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n`
    + xmlStylesheetPi()
    + `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + rows.map((r) => `  ${r}`).join('\n')
    + `\n</sitemapindex>`
  );
}

function corePublicPaths() {
  return marketingEntries().map((entry) => entry.path);
}

function marketingUrlset(base) {
  const entries = marketingEntries().map((entry) => ({
    path: entry.path,
    lastmod: lastmodForEntry(entry),
    changefreq: entry.changefreq,
    priority: entry.priority,
  }));
  return buildUrlsetXml(base, entries);
}

function insightsUrlset(base) {
  // /insights articles (DTO static list + CAP/1.0 data articles) had
  // entries computed by publicBlogEntries() but no served urlset —
  // WP-076 wires them into the master index so crawlers and AI
  // extractors actually receive them.
  const entries = publicBlogEntries().map((entry) => ({
    path: entry.path,
    lastmod: entry.lastmod || lastmodForEntry(entry),
    changefreq: entry.changefreq,
    priority: entry.priority,
  }));
  return buildUrlsetXml(base, entries);
}

function serviceUrlset(base) {
  const entries = publicServiceEntries().map((entry) => ({
    path: entry.path,
    lastmod: lastmodForEntry(entry),
    changefreq: entry.changefreq,
    priority: entry.priority,
  }));
  return buildUrlsetXml(base, entries);
}

function toolsUrlset(base) {
  // Dynamically read live-scanned AIWI/1.0 + ACME/1.0 domains so /sitemap-tools.xml
  // ONLY emits 100% indexable /audit/:host, /cert/:host & /vs/A-vs-B URLs (zero
  // unscanned `noindex, follow` leaks in Google Search Console).
  let scanned = [];
  let pairs = [];
  const scannedHosts = new Set();
  try {
    const aiwi = require('../../backend/modules/ai-readiness-world-index');
    const lb = aiwi && typeof aiwi.getLeaderboard === 'function'
      ? aiwi.getLeaderboard({ category: 'all', limit: 1000, scannedOnly: true })
      : null;
    scanned = (lb && Array.isArray(lb.entries)) ? lb.entries : [];
    // Only hosts with a real, dated, scored scan may emit /audit + /cert
    // URLs: a 'scanned' status without a score or a scannedAt is not a
    // scan, and its audit page is a noindex doorway that must stay out.
    scanned = scanned.filter((item) => item && item.host
      && item.status === 'scanned'
      && typeof item.score === 'number' && Number.isFinite(item.score)
      && Boolean(item.scannedAt));
    for (const item of scanned) {
      if (item && item.host) scannedHosts.add(String(item.host).toLowerCase());
    }
    pairs = (aiwi && Array.isArray(aiwi.CURATED_BATTLE_PAIRS)) ? aiwi.CURATED_BATTLE_PAIRS : [];
  } catch (_) {}
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    if (acme && typeof acme.listPersistedAudits === 'function') {
      for (const a of acme.listPersistedAudits() || []) {
        if (a && a.host) scannedHosts.add(String(a.host).toLowerCase());
      }
    }
  } catch (_) {}

  const enforceScannedVs = scannedHosts.size > 0;
  const isVsBothScanned = (vsPath) => {
    if (!enforceScannedVs) return true;
    const raw = String(vsPath || '').replace(/^\/vs\//, '').toLowerCase();
    const parts = raw.split('-vs-');
    if (parts.length !== 2) return false;
    return scannedHosts.has(decodeURIComponent(parts[0])) && scannedHosts.has(decodeURIComponent(parts[1]));
  };

  const entries = TOOL_HUB_PAGES
    .filter((entry) => !String(entry.path || '').startsWith('/vs/') || isVsBothScanned(entry.path))
    .map((entry) => ({
      path: entry.path,
      lastmod: lastmodForEntry(entry),
      changefreq: entry.changefreq,
      priority: entry.priority,
    }));

  for (const item of scanned) {
    if (!item || !item.host) continue;
    const hostEnc = encodeURIComponent(String(item.host).toLowerCase());
    const lm = item.scannedAt ? String(item.scannedAt).slice(0, 10) : todayDate();
    entries.push({ path: `/audit/${hostEnc}`, lastmod: lm, changefreq: 'weekly', priority: '0.8' });
    entries.push({ path: `/cert/${hostEnc}`, lastmod: lm, changefreq: 'weekly', priority: '0.75' });
  }
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const a = String(pair[0]).toLowerCase();
    const b = String(pair[1]).toLowerCase();
    if (enforceScannedVs && (!scannedHosts.has(a) || !scannedHosts.has(b))) continue;
    const slug = `${encodeURIComponent(a)}-vs-${encodeURIComponent(b)}`;
    entries.push({ path: `/vs/${slug}`, lastmod: todayDate(), changefreq: 'weekly', priority: '0.8' });
  }
  return buildUrlsetXml(base, entries);
}

function masterSitemapIndexXml(base) {
  // /sitemap.xml is itself the index (marketing + tools + services);
  // authority/geo stay discoverable here and in robots.txt.
  return buildSitemapIndexXml(base, [
    '/sitemap-marketing.xml',
    '/sitemap-tools.xml',
    '/seo/sitemap-services.xml',
    '/sitemap-authority.xml',
    '/sitemap-geo.xml',
    '/sitemap-insights.xml',
  ]);
}
function rootSitemapIndexXml(base) {
  return buildSitemapIndexXml(base, [
    '/sitemap-marketing.xml',
    '/sitemap-tools.xml',
    '/seo/sitemap-services.xml',
  ]);
}

function getSitemapHealthReport(base) {
  const b = normalizeBase(base);
  const countLocs = (xml) => ((String(xml || '').match(/<loc>([^<]+)<\/loc>/g) || []).map((m) => m.slice(5, -6)));
  const authorityXml = (() => { try { return require('../site/v2/authority-desk').urlsetXml(b); } catch (_) { return ''; } })();
  const geoXml = (() => { try { return require('../site/v2/geo-desk').urlsetXml(b); } catch (_) { return ''; } })();
  const sitemaps = {
    '/sitemap-marketing.xml': countLocs(marketingUrlset(b)),
    '/sitemap-tools.xml': countLocs(toolsUrlset(b)),
    '/seo/sitemap-services.xml': countLocs(serviceUrlset(b)),
    '/sitemap-authority.xml': countLocs(authorityXml),
    '/sitemap-geo.xml': countLocs(geoXml),
    '/sitemap-insights.xml': countLocs(insightsUrlset(b)),
  };
  const summary = {};
  let totalUrls = 0;
  let noindexLeaks = 0;
  for (const [key, urls] of Object.entries(sitemaps)) {
    const leaks = urls.filter((u) => {
      const p = u.replace(/^https?:\/\/[^/]+/, '');
      return isBlockedPath(p) || isNoindexDoorwayPath(p);
    });
    summary[key] = { urls: urls.length, noindexLeaks: leaks.length };
    totalUrls += urls.length;
    noindexLeaks += leaks.length;
  }
  return {
    ok: noindexLeaks === 0,
    protocol: 'GSIG/1.0',
    masterIndex: `${b}/sitemap-index.xml`,
    totalUrls,
    noindexLeaks,
    crawlBudgetGuards: ['Disallow: /*?lang=', 'zero_noindex_sitemaps', 'scanned_only_vs_duels'],
    sitemaps: summary,
    generatedAt: new Date().toISOString(),
  };
}

function robotsTxt(base) {
  const b = normalizeBase(base);
  const publicAllows = [
    'Allow: /',
    'Allow: /og/',
    'Allow: /badge/',
    'Allow: /api/og/',
    'Allow: /api/magnet/badge',
    'Allow: /api/mcp',
    'Allow: /api/distribution/feed.json',
    'Allow: /api/research/open-dataset.csv',
    'Allow: /api/research/open-dataset.json',
  ];
  const block = ['User-agent: *'].concat(publicAllows, ROBOTS_DISALLOW_LINES);
  const google = ['User-agent: Googlebot'].concat(publicAllows, ROBOTS_DISALLOW_LINES);
  const aiBots = ['OAI-SearchBot', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended']
    .reduce((acc, bot) => acc.concat(['', 'User-agent: ' + bot], publicAllows, ROBOTS_DISALLOW_LINES), []);
  return block.concat([''], google, aiBots, [
    '',
    'Sitemap: ' + b + '/sitemap-index.xml',
    'Sitemap: ' + b + '/sitemap.xml',
    'Sitemap: ' + b + '/sitemap-tools.xml',
    'Sitemap: ' + b + '/seo/sitemap-services.xml',
    'Sitemap: ' + b + '/sitemap-authority.xml',
    'Sitemap: ' + b + '/sitemap-geo.xml',
    'Sitemap: ' + b + '/sitemap-insights.xml',
    '',
  ]).join('\n');
}

module.exports = {
  PROTOCOL,
  MARKETING_PAGES,
  TOOL_HUB_PAGES,
  ROBOTS_DISALLOW,
  ROBOTS_DISALLOW_LINES,
  normalizeBase,
  todayDate,
  escapeXml,
  xmlStylesheetPi,
  sitemapXsl,
  isBlockedPath,
  isNoindexDoorwayPath,
  publicBlogEntries,
  publicServiceEntries,
  marketingEntries,
  buildUrlsetXml,
  buildSitemapIndexXml,
  masterSitemapIndexXml,
  rootSitemapIndexXml,
  getSitemapHealthReport,
  corePublicPaths,
  marketingUrlset,
  insightsUrlset,
  serviceUrlset,
  toolsUrlset,
  robotsTxt,
};
