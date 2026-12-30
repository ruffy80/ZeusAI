'use strict';

/**
 * AUTOINSTALL/1.0 — Universal Zero-Password Auto-Install Adapter Pack.
 *
 * Generates ready-to-deploy platform adapters inside every Fix Pack / DFY
 * deploy bundle so buyers on ANY major stack can apply fixes in one simple
 * authorized step without handing over CMS/SSH passwords:
 *   1. adapters/cloudflare-worker.js        — edge auto-fix for any site behind Cloudflare
 *   2. adapters/cloudflare-wrangler.toml    — wrangler deploy config
 *   3. adapters/github-actions-auto-install.yml — PR-safe GitHub Actions installer
 *   4. adapters/shopify-theme-snippet.liquid    — paste-ready Shopify <head> snippet
 *   5. INSTALL_ANY_PLATFORM.md              — 10-second platform router (incl. WP plugin)
 *
 * Pure and side-effect-free on require(). Honest boundary: ZeusAI never
 * accesses a customer server without owner authorization; the buyer installs
 * ONE adapter once, then re-scan + Ed25519 Proof-of-Fix run automatically.
 */

const PROTOCOL = 'AUTOINSTALL/1.0';

function safeDomain(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
    .replace(/[^a-z0-9.-]/g, '');
}

function findFileContent(files, targetPath) {
  const row = (Array.isArray(files) ? files : []).find((f) => f && f.path === targetPath);
  return row && typeof row.content === 'string' ? row.content : '';
}

function buildDefaultJsonLd(domain) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `https://${domain}/#organization`,
        name: domain,
        url: `https://${domain}/`,
      },
      {
        '@type': 'WebSite',
        '@id': `https://${domain}/#website`,
        url: `https://${domain}/`,
        name: domain,
        publisher: { '@id': `https://${domain}/#organization` },
      },
    ],
  }, null, 2);
}

function buildCloudflareWorker(domain, files, signalUrl) {
  const llmsTxt = findFileContent(files, 'llms.txt');
  const robotsTxt = findFileContent(files, 'robots.txt');
  const sitemapXml = findFileContent(files, 'sitemap.xml');
  const jsonLdHtml = findFileContent(files, 'snippets/schema-org-jsonld.html');
  const extractedJsonLd = (() => {
    const m = jsonLdHtml.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
    if (m && m[1] && m[1].trim()) return m[1].trim();
    return buildDefaultJsonLd(domain);
  })();

  const workerSlug = domain.replace(/[^a-z0-9-]/g, '-');
  const safeSignal = signalUrl ? JSON.stringify(String(signalUrl)) : 'null';

  return `/**
 * ZeusAI AUTOINSTALL/1.0 — Cloudflare Worker Edge Auto-Fixer
 * Domain: ${domain}
 *
 * Works on ANY stack behind Cloudflare (WordPress, Webflow, Wix, Shopify,
 * React, PHP, custom). Zero passwords or origin SSH access required.
 *
 * Safe defaults:
 *  - Never logs cookies, Authorization headers, or request bodies.
 *  - Never overwrites existing /sitemap.xml or /robots.txt Disallow rules.
 *  - Leaves Content-Security-Policy opt-in (ENABLE_CSP_HEADER="1") so your
 *    existing checkout/analytics scripts cannot break unexpectedly.
 *  - Injects JSON-LD only when no <script type="application/ld+json"> is seen.
 *
 * Deploy: npx wrangler deploy -c adapters/cloudflare-wrangler.toml
 */

const DOMAIN = ${JSON.stringify(domain)};
const LLMS_TXT = ${JSON.stringify(llmsTxt || '')};
const ROBOTS_ADDITION = ${JSON.stringify(robotsTxt || 'User-agent: OAI-SearchBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\n')};
const SITEMAP_FALLBACK = ${JSON.stringify(sitemapXml || '')};
const JSON_LD_PAYLOAD = ${JSON.stringify(extractedJsonLd)};
const VERIFY_SIGNAL_URL = ${safeSignal};

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
};

function mergeRobots(upstreamText) {
  const base = String(upstreamText || '');
  if (/OAI-SearchBot/i.test(base)) return base;
  const trimmed = base.endsWith('\\n') || !base ? base : base + '\\n';
  return trimmed + '\\n# ZeusAI AI-crawler readiness\\n' + ROBOTS_ADDITION.trim() + '\\n';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Optional manual trigger to ping ZeusAI for an immediate re-scan.
    if (pathname === '/__zeusai/verify' && VERIFY_SIGNAL_URL) {
      const r = await fetch(VERIFY_SIGNAL_URL, { method: 'GET' });
      return new Response(JSON.stringify({ ok: r.ok, status: r.status, domain: DOMAIN }), {
        status: r.ok ? 200 : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    // Serve /llms.txt when included in the bundle and missing upstream.
    if (pathname === '/llms.txt' && LLMS_TXT) {
      const upstream = await fetch(request);
      if (upstream.status === 200) return upstream;
      return new Response(LLMS_TXT, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    // Merge AI-crawler allow rules into /robots.txt without deleting Disallow rules.
    if (pathname === '/robots.txt') {
      const upstream = await fetch(request);
      const upstreamText = upstream.ok ? await upstream.text() : '';
      const merged = mergeRobots(upstreamText);
      return new Response(merged, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    // Serve /sitemap.xml fallback only if upstream returns 404.
    if (pathname === '/sitemap.xml' && SITEMAP_FALLBACK) {
      const upstream = await fetch(request);
      if (upstream.status !== 404) return upstream;
      return new Response(SITEMAP_FALLBACK, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    const originRes = await fetch(request);
    const headers = new Headers(originRes.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      if (!headers.has(k)) headers.set(k, v);
    }
    if (env && env.ENABLE_CSP_HEADER === '1' && !headers.has('Content-Security-Policy')) {
      headers.set('Content-Security-Policy', "default-src 'self' https:; img-src 'self' https: data:; script-src 'self' https: 'unsafe-inline'; style-src 'self' https: 'unsafe-inline'");
    }

    const contentType = headers.get('Content-Type') || '';
    const isHtml = contentType.includes('text/html');
    const patched = new Response(originRes.body, {
      status: originRes.status,
      statusText: originRes.statusText,
      headers,
    });

    if (!isHtml || originRes.status !== 200 || !JSON_LD_PAYLOAD || typeof HTMLRewriter === 'undefined') {
      return patched;
    }

    let hasJsonLd = false;
    return new HTMLRewriter()
      .on('script[type="application/ld+json"]', {
        element() { hasJsonLd = true; },
      })
      .on('head', {
        element(el) {
          el.onEndTag(() => {
            if (!hasJsonLd) {
              el.append('<script type="application/ld+json">' + JSON_LD_PAYLOAD.replace(/<\\//g, '<\\\\/') + '</script>', { html: true });
            }
          });
        },
      })
      .transform(patched);
  },
};
// Worker slug: zeusai-autofix-${workerSlug}
`;
}

function buildWranglerToml(domain) {
  const slug = domain.replace(/[^a-z0-9-]/g, '-').slice(0, 40) || 'site';
  return `name = "zeusai-autofix-${slug}"
main = "cloudflare-worker.js"
compatibility_date = "2025-12-01"

# Uncomment after adding your Cloudflare zone:
# routes = [
#   { pattern = "${domain}/*", zone_name = "${domain}" }
# ]

[vars]
# Set to "1" only after testing your checkout & analytics scripts:
ENABLE_CSP_HEADER = "0"
`;
}

function buildGithubActionsWorkflow(domain, signalUrl) {
  const verifyStep = signalUrl
    ? `      - name: Notify ZeusAI for automatic re-scan & Ed25519 receipt
        if: github.event_name == 'workflow_dispatch'
        run: curl -fsSL "${String(signalUrl).replace(/"/g, '')}" || true`
    : `      - name: Re-scan reminder
        run: echo "Inspect live verification at https://zeusai.pro/audit/${domain}"`;

  return `name: ZeusAI Auto-Install Fixes (${domain})

on:
  workflow_dispatch:

permissions:
  contents: write
  pull-requests: write

jobs:
  apply-fixes:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Detect public webroot and copy fix files
        run: |
          WEBROOT="."
          for d in public static dist out webroot; do
            if [ -d "$d" ]; then WEBROOT="$d"; break; fi
          done
          echo "Detected WEBROOT=$WEBROOT"
          BRANCH="zeusai/auto-fix-\${GITHUB_RUN_ID}"
          git checkout -b "$BRANCH"
          for f in llms.txt robots.txt sitemap.xml; do
            if [ -f "zeusai-bundle/$f" ]; then
              cp "zeusai-bundle/$f" "$WEBROOT/$f"
            fi
          done
          git config user.name "zeusai-autofix-bot"
          git config user.email "noreply@zeusai.pro"
          if [ -n "$(git status --porcelain)" ]; then
            git add -A
            git commit -m "fix(ai-readiness): apply ZeusAI Fix Pack for ${domain}"
            git push -u origin "$BRANCH"
            gh pr create --title "ZeusAI Fix Pack for ${domain}" --body "Applies the verified ZeusAI Fix Pack files into $WEBROOT. Zero passwords were shared; review and merge to trigger automatic re-scan." --head "$BRANCH" || true
          else
            echo "All webroot files already match."
          fi
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}

${verifyStep}
`;
}

function buildShopifyLiquidSnippet(domain, files) {
  const jsonLdHtml = findFileContent(files, 'snippets/schema-org-jsonld.html');
  const jsonLd = (() => {
    const m = jsonLdHtml.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
    if (m && m[1] && m[1].trim()) return m[1].trim();
    return buildDefaultJsonLd(domain);
  })();

  return `{%- comment -%}
  ZeusAI AUTOINSTALL/1.0 — Shopify Theme Snippet for ${domain}
  Paste once before </head> in theme.liquid (Online Store -> Themes -> Edit code).
  Note: Shopify serves /llms.txt natively since May 2026; this snippet strengthens
  Organization/WebSite entity JSON-LD without asking for store passwords.
{%- endcomment -%}
{% if request.page_type == 'index' %}
<script type="application/ld+json">
${jsonLd}
</script>
{% endif %}
`;
}

function buildPlatformRouterDoc(domain, signalUrl) {
  const verifyLine = signalUrl
    ? `4. Open your private **Verify my install** link once to trigger an immediate re-scan & Ed25519 Proof-of-Fix receipt:\n   \`${signalUrl}\``
    : `4. DFYWATCH/1.0 re-scans \`https://zeusai.pro/audit/${domain}\` automatically and emails your Ed25519 Signed Proof-of-Fix receipt once checks flip \`FAIL -> PASS\`.`;

  return `# Install on ANY Platform — ${domain} (\`${PROTOCOL}\`)

> **Honest boundary:** ZeusAI never asks for your CMS/SSH password and never logs into your site silently. Pick **ONE** adapter below, install it once (1–3 minutes), and verification + Ed25519 Proof-of-Fix run automatically.

| Your Website Platform | Fastest Adapter | Effort | What Gets Fixed Automatically |
|---|---|---|---|
| **Any site behind Cloudflare** (WordPress, Webflow, Wix, custom) | \`adapters/cloudflare-worker.js\` + \`adapters/cloudflare-wrangler.toml\` | ~2 min | \`/llms.txt\`, \`/robots.txt\` (safe merge), \`/sitemap.xml\` fallback, security headers, missing JSON-LD |
| **WordPress** | Free plugin \`zeusai-ai-readiness\` (\`packages/zeusai-wordpress-plugin/\`) | ~2 min | Admin-triggered scan, \`/llms.txt\`, AI-crawler robots guidance, JSON-LD helper, badge |
| **Shopify** | \`adapters/shopify-theme-snippet.liquid\` (paste before \`</head>\`) | ~1 min | Organization/WebSite JSON-LD (Shopify already serves \`/llms.txt\` natively) |
| **GitHub / Vercel / Netlify / Astro / Next.js** | \`adapters/github-actions-auto-install.yml\` | ~2 min | Opens a safe reviewable PR copying \`llms.txt\`, \`robots.txt\`, \`sitemap.xml\` (never force-pushes \`main\`) |
| **VPS / Nginx / Apache** | \`sh deploy.sh /path/to/webroot\` | ~1 min | Copies webroot files, verifies live URLs, triggers \`/dfy/installed\` automatically |

## Quick steps (Cloudflare — works on almost every site)
1. Install Wrangler: \`npm i -g wrangler\` (or paste \`adapters/cloudflare-worker.js\` directly in Cloudflare Dashboard → Workers & Pages).
2. Edit \`adapters/cloudflare-wrangler.toml\` to uncomment your route for \`${domain}/*\`.
3. Run \`npx wrangler deploy -c adapters/cloudflare-wrangler.toml\`.
${verifyLine}

## Need help?
ZeusAI never claims a fix succeeded until a live re-scan measures \`FAIL -> PASS\`. If an eligible file fix does not verify after install, check your platform headers/CDN cache or reply to your order email.
`;
}

function recommendAdapter(hints) {
  const h = hints && typeof hints === 'object' ? hints : {};
  if (h.cloudflare) return 'cloudflare_worker';
  if (h.shopify) return 'shopify_liquid';
  if (h.wordpress) return 'wordpress_plugin';
  if (h.github) return 'github_actions';
  if (h.ssh || h.vps) return 'deploy_sh';
  return 'cloudflare_worker';
}

function buildAutoInstallAdapters(input) {
  const opts = input && typeof input === 'object' ? input : {};
  const domain = safeDomain(opts.domain);
  if (!domain) return [];
  const files = Array.isArray(opts.files) ? opts.files : [];
  const signalUrl = opts.signalUrl || null;

  return [
    {
      path: 'adapters/cloudflare-worker.js',
      title: 'Cloudflare Worker edge auto-fixer (any stack behind Cloudflare)',
      content: buildCloudflareWorker(domain, files, signalUrl),
    },
    {
      path: 'adapters/cloudflare-wrangler.toml',
      title: 'Cloudflare Wrangler deploy config',
      content: buildWranglerToml(domain),
    },
    {
      path: 'adapters/github-actions-auto-install.yml',
      title: 'GitHub Actions PR-safe auto-installer',
      content: buildGithubActionsWorkflow(domain, signalUrl),
    },
    {
      path: 'adapters/shopify-theme-snippet.liquid',
      title: 'Shopify theme.liquid JSON-LD snippet',
      content: buildShopifyLiquidSnippet(domain, files),
    },
    {
      path: 'INSTALL_ANY_PLATFORM.md',
      title: 'Universal 10-second platform install router',
      content: buildPlatformRouterDoc(domain, signalUrl),
    },
  ];
}

module.exports = {
  PROTOCOL,
  recommendAdapter,
  buildAutoInstallAdapters,
};
