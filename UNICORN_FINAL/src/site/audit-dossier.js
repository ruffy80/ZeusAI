// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZDOS/1.0 — ZeusAI AI-Visibility Dossier ("Your problems → your
// fix plan") for the public audit page /audit/<domain>.
//   Computed per domain from THAT domain's real ACME/1.0 scan record:
//   (1) the measured problems, enumerated in plain language;
//   (2) only the catalog services those exact gaps justify, with the
//       live catalog prices and checkout links;
//   (3) the $49 Full Audit presented last, as Step 1 — the same
//       mandatory structure as the outreach emails.
//   System voice: the page speaks as the ZeusAI Autonomous Engine that
//   ran the scan. No personal name appears anywhere in this section.
// Honesty contract: a service is recommended only when a measured gap
// justifies it (see SERVICE_MATCH). A domain with no measured gaps gets
// an explicit "no fixes needed" dossier and no fix is pitched.
// =====================================================================
'use strict';

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const PROTOCOL = 'ZDOS/1.0';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------
// Canonical gap catalogue. Each entry maps a scanner gap (by id, with an
// issue-text fallback, the same dual-key pattern four-engine-xray uses)
// to one plain-language problem statement a business owner understands.
// ---------------------------------------------------------------------------
const GAP_DEFS = Object.freeze([
  {
    key: 'llms_txt', ids: ['llms_txt_present'], issueRe: /llms/i, label: '/llms.txt',
    problem: 'No /llms.txt file — the file ChatGPT, Perplexity and Claude read first to learn what your business offers does not exist, so AI answers in your market are written without your own words.',
  },
  {
    key: 'jsonld', ids: ['structured_jsonld'], issueRe: /json-?ld|schema/i, label: 'JSON-LD structured data',
    problem: 'No Schema.org JSON-LD — AI engines receive no machine-readable facts about your business (name, services, location), so there is nothing structured for them to cite.',
  },
  {
    key: 'robots_ai', ids: ['robots_txt_ai_crawlers'], issueRe: /robots|crawler/i, label: 'AI-crawler rules in robots.txt',
    problem: 'AI crawlers are not clearly allowed in robots.txt — some AI engines may skip your site entirely instead of reading it.',
  },
  {
    key: 'meta_description', ids: ['meta_description'], issueRe: /meta description/i, label: 'Meta description',
    problem: 'No meta description — when your site appears in search or AI results, the snippet is improvised by the engine instead of written by you.',
  },
  {
    key: 'title', ids: ['seo_title', 'title_tag', 'page_title'], issueRe: /\btitle\b/i, label: 'SEO title tag',
    problem: 'No proper page title tag — engines have no headline to quote for your business.',
  },
  {
    key: 'single_h1', ids: ['single_h1', 'single_semantic_h1'], issueRe: /\bh1\b/i, label: 'Single H1 heading',
    problem: 'No single clear H1 heading — engines cannot tell what each page is mainly about, so your pages compete with each other instead of ranking.',
  },
  {
    key: 'canonical', ids: ['canonical_url', 'canonical'], issueRe: /canonical/i, label: 'Canonical URL',
    problem: 'No canonical URL — duplicate versions of your pages split the authority that should concentrate on one address.',
  },
  {
    key: 'opengraph', ids: ['open_graph', 'opengraph', 'og_cards'], issueRe: /opengraph|open ?graph|social/i, label: 'OpenGraph social cards',
    problem: 'No OpenGraph cards — links to your site shared on WhatsApp, LinkedIn or X render without title, description or image, so shares convert poorly.',
  },
  {
    key: 'hsts', ids: ['hsts', 'hsts_header'], issueRe: /hsts|strict-transport/i, label: 'HSTS',
    problem: 'No HSTS header — browsers are not forced onto HTTPS, which weakens the trust signals visitors and enterprise buyers check.',
  },
  {
    key: 'security_headers', ids: ['security_headers', 'csp', 'security_headers_csp'], issueRe: /content-security|security headers|\bcsp\b|x-frame/i, label: 'Security headers (CSP / X-Frame-Options)',
    problem: 'Missing Content-Security-Policy / X-Frame-Options — your pages stay exposed to clickjacking and framing attacks.',
  },
  {
    key: 'sitemap', ids: ['sitemap_xml', 'xml_sitemap', 'sitemap'], issueRe: /sitemap/i, label: 'XML sitemap',
    problem: 'No XML sitemap — crawlers must guess your page structure, so new pages are discovered late or never.',
  },
  {
    key: 'reachability', ids: ['http_200', 'reachability', 'http_200_reachability'], issueRe: /reachab|http 200/i, label: 'Clean HTTP 200 reachability',
    problem: 'Your site did not answer with a clean HTTP 200 — visitors and AI crawlers can hit a dead end before they ever see your content.',
  },
]);

// Gaps a generated file bundle can close (the Fix Pack / DFY territory).
const FILE_FIXABLE = new Set([
  'llms_txt', 'jsonld', 'robots_ai', 'meta_description', 'title', 'single_h1',
  'canonical', 'opengraph', 'sitemap', 'hsts', 'security_headers',
]);

function classifyGap(gap) {
  const id = String((gap && gap.id) || '').toLowerCase();
  const issue = String((gap && (gap.issue || gap.label)) || '');
  for (const def of GAP_DEFS) {
    if (id && def.ids.includes(id)) return def;
  }
  for (const def of GAP_DEFS) {
    if (issue && def.issueRe.test(issue)) return def;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Catalog services (ids + prices verified against live /api/catalog).
// A service enters the plan only through the matching rules below.
// ---------------------------------------------------------------------------
const SERVICES = Object.freeze({
  fixPack: {
    plan: 'unicorn:ai-fix-pack', name: 'Instant Fix Pack — 5 production files',
    priceLabel: '$19 one-time',
  },
  dfy: {
    plan: 'instant-dfy-fix-starter', name: 'Done-For-You Fix Implementation — Starter',
    priceLabel: '$299 one-time',
  },
  citation: {
    plan: 'instant-citation-monitor-starter', name: 'AI Citation & Competitor Monitor — Starter',
    priceLabel: '$99/month',
  },
  brand: {
    plan: 'instant-brand-monitor-starter', name: 'Brand Impersonation & Phishing Monitor — Starter',
    priceLabel: '$349/month',
  },
  monitor: {
    plan: 'instant-website-audit-monitor', name: 'Weekly Monitor',
    priceLabel: '$49/month',
  },
  audit: {
    plan: 'instant-website-audit', name: 'Full AI-Search & Security Audit',
    priceLabel: '$49 one-time',
  },
});

function checkoutUrl(plan, targetUrl, rail) {
  return `/checkout/?plan=${encodeURIComponent(plan)}&url=${encodeURIComponent(targetUrl)}&rail=${rail || 'paypal'}&go=1`;
}

function gapNames(problems, keys) {
  return problems.filter((p) => keys.includes(p.key)).map((p) => p.label);
}

// ---------------------------------------------------------------------------
// Dossier model (pure — unit-testable with fixture scan records)
// ---------------------------------------------------------------------------
function buildDossierModel(auditRecord, opts = {}) {
  const host = String(opts.host || auditRecord.host || '')
    .trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/[^a-z0-9.-]/g, '');
  const score = Math.max(0, Math.min(100, Number(auditRecord.score || 0)));
  const rawGaps = Array.isArray(auditRecord.detectedGaps) ? auditRecord.detectedGaps : [];

  const problems = [];
  const seen = new Set();
  for (const g of rawGaps) {
    const def = classifyGap(g);
    if (def) {
      if (seen.has(def.key)) continue;
      seen.add(def.key);
      problems.push({ key: def.key, label: def.label, problem: def.problem });
    } else {
      const issue = String((g && (g.issue || g.label)) || '').trim();
      if (!issue) continue;
      const remediation = String((g && g.remediation) || '').trim();
      problems.push({
        key: 'other',
        label: issue,
        problem: remediation ? `${issue} — ${remediation}` : issue,
      });
    }
  }
  // Present problems in catalogue impact order, unknown gaps last.
  const order = new Map(GAP_DEFS.map((d, i) => [d.key, i]));
  problems.sort((a, b) => (order.has(a.key) ? order.get(a.key) : 99) - (order.has(b.key) ? order.get(b.key) : 99));

  const keys = problems.map((p) => p.key);
  const perfect = score >= 100 || problems.length === 0;

  const services = [];
  if (!perfect) {
    const fixable = keys.filter((k) => FILE_FIXABLE.has(k));
    if (fixable.length) {
      const names = gapNames(problems, fixable);
      services.push(Object.assign({}, SERVICES.fixPack, {
        why: `Production files generated from this exact scan that close: ${names.join(', ')}. Deploy them yourself in minutes.`,
      }));
      services.push(Object.assign({}, SERVICES.dfy, {
        why: `The same fixes implemented for you: you publish the bundle via file upload, CMS, repo PR or hosting panel, and a dated rescan verifies every gap flips to PASS — each flip earns a signed Proof-of-Fix receipt.`,
      }));
    }
    if (keys.includes('llms_txt') || keys.includes('jsonld')) {
      const missing = [
        keys.includes('llms_txt') ? 'the /llms.txt AI engines read first' : null,
        keys.includes('jsonld') ? 'structured data they can cite' : null,
      ].filter(Boolean).join(' and ');
      services.push(Object.assign({}, SERVICES.citation, {
        why: `Your site is missing ${missing}, so there is no AI-answer presence to build on yet. This tracks your citation readiness and up to 3 competitors weekly across ChatGPT Search, Perplexity, Claude Search and Google Gemini, and alerts you when a competitor overtakes you.`,
      }));
    }
    if (keys.includes('jsonld')) {
      services.push(Object.assign({}, SERVICES.brand, {
        why: 'With no structured brand identity published, your brand is undefined to machines. Brand Monitor watches continuously for impersonation and phishing sites abusing your name, with dated evidence for your own registrar process.',
      }));
    }
    services.push(Object.assign({}, SERVICES.monitor, {
      why: 'Weekly rescans of all 12 checks on this domain: every fix is verified on a dated scan, and any drift — a future deploy dropping a file or a header — triggers an alert instead of silently costing you visibility.',
    }));
  }

  return {
    protocol: PROTOCOL,
    host,
    score,
    scannedAt: auditRecord.scannedAt || null,
    passedCount: Number(auditRecord.passedCount || 0),
    checksTotal: Number(auditRecord.checksTotal || 12),
    perfect,
    problems,
    services,
    step1: perfect ? null : Object.assign({}, SERVICES.audit, {
      why: 'Step 1 — start here: a deeper crawl of your whole site, the complete fix files for every problem above, a 30-day roadmap, and a signed Proof-of-Fix receipt after deployment. Every service in this plan builds on it.',
    }),
  };
}

// ---------------------------------------------------------------------------
// Dossier section HTML for the audit page.
// opts: { host, targetUrl, rankLabel, hasPassport, suppressServices }
// ---------------------------------------------------------------------------
function renderDossierSectionHtml(auditRecord, opts = {}) {
  if (!auditRecord) return '';
  const model = buildDossierModel(auditRecord, opts);
  if (!model.host) return '';
  const targetUrl = String(opts.targetUrl || auditRecord.url || `https://${model.host}`);
  const dateLabel = fmtDate(model.scannedAt);
  const rank = String(opts.rankLabel || '').trim();
  const passportLine = opts.hasPassport
    ? ` · <a href="#zv-passport" style="color:#00ffa3">signed AI-Visibility Passport below ↓</a>`
    : '';

  const head = `
  <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#38bdf8">${PROTOCOL} · AI-Visibility Dossier</div>
  <h3 style="margin:6px 0 8px;font-size:19px;color:#fff">Your problems → your fix plan, ${esc(model.host)}</h3>
  <p class="muted" style="margin:0 0 6px;font-size:13.5px">This dossier was computed and written by the <strong style="color:#e2e8f0">ZeusAI Autonomous Engine</strong> from the live 12-point scan of ${esc(model.host)}${dateLabel ? ` on ${esc(dateLabel)}` : ''} — the same engine that re-scans, verifies and signs the proof when the gaps close. No salesperson and no generic template: every problem below was measured on your site, and every service is matched to those exact gaps.</p>
  <p style="margin:0 0 12px;color:#e2e8f0;font-size:13.5px">Measured score: <strong>${model.score}/100</strong> (${model.passedCount} of ${model.checksTotal} checks passed)${rank ? ` · Current standing: <strong>${esc(rank)}</strong>` : ''}${passportLine}</p>`;

  if (model.perfect) {
    return `<section id="zv-dossier" style="margin:18px 0;padding:18px;border-radius:14px;background:linear-gradient(135deg,rgba(2,132,199,.10),rgba(0,255,163,.06));border:1px solid rgba(0,255,163,.4)">
    ${head}
    <h4 style="margin:10px 0 6px;color:#6ee7b7">✅ No fixes needed</h4>
    <p class="muted" style="margin:0;font-size:13.5px">All ${model.checksTotal} measured checks pass for ${esc(model.host)}. This dossier pitches no fix, because there is nothing measured to fix — if a future deploy breaks a signal, a fresh scan here will show it as a dated gap.</p>
  </section>`;
  }

  const problemsHtml = model.problems
    .map((p, i) => `<li style="margin-bottom:7px"><strong style="color:#fca5a5">${i + 1}. ${esc(p.label)}.</strong> <span style="color:#cbd5e1">${esc(p.problem)}</span></li>`)
    .join('');

  const suppress = opts.suppressServices === true;
  const servicesHtml = suppress ? '' : model.services.map((s) => `
    <div style="padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(148,163,184,.25)">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <strong style="color:#fff;font-size:14.5px">${esc(s.name)}</strong>
        <span style="font-weight:800;color:#00ffa3;font-size:14px">${esc(s.priceLabel)}</span>
      </div>
      <p class="muted" style="margin:6px 0 10px;font-size:13px">${esc(s.why)}</p>
      <a class="btn btn-ghost" href="${esc(checkoutUrl(s.plan, targetUrl, 'paypal'))}">Start ${esc(s.name.split('—')[0].trim())} →</a>
    </div>`).join('');

  const step1 = model.step1;
  const step1Html = suppress ? '' : `
    <div style="margin-top:14px;padding:14px;border-radius:12px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.45)">
      <div style="font-weight:800;color:#6ee7b7;font-size:14.5px">Step 1 — ${esc(step1.name)} · ${esc(step1.priceLabel)}</div>
      <p class="muted" style="margin:6px 0 10px;font-size:13px">${esc(step1.why)}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-green" href="${esc(checkoutUrl(step1.plan, targetUrl, 'paypal'))}">Start the $49 Audit →</a>
        <a class="btn btn-ghost" href="${esc(checkoutUrl(step1.plan, targetUrl, 'btc'))}">₿ Bitcoin</a>
        <a class="btn btn-ghost" href="${esc(checkoutUrl(step1.plan, targetUrl, 'card'))}">💳 Card</a>
      </div>
    </div>`;

  return `<section id="zv-dossier" style="margin:18px 0;padding:18px;border-radius:14px;background:linear-gradient(135deg,rgba(2,132,199,.10),rgba(0,255,163,.06));border:1px solid rgba(56,189,248,.4)">
    ${head}
    <h4 style="margin:10px 0 6px;color:#fff">What the scan measured — your problems</h4>
    <ol style="margin:0 0 14px;padding-left:18px;font-size:13.5px">${problemsHtml}</ol>
    ${suppress ? '' : `<h4 style="margin:10px 0 8px;color:#fff">Your fix plan — services matched to these exact gaps</h4>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px">${servicesHtml}</div>
    ${step1Html}`}
    <p class="muted" style="margin:12px 0 0;font-size:12px">Prices are the live ZeusAI catalog prices in USD. Only the services your measured gaps justify are listed — nothing else is pitched in this dossier. Full catalog: <a href="/pricing">/pricing</a>.</p>
  </section>`;
}

module.exports = {
  PROTOCOL,
  DOMAIN,
  GAP_DEFS,
  SERVICES,
  esc,
  fmtDate,
  classifyGap,
  buildDossierModel,
  renderDossierSectionHtml,
};
