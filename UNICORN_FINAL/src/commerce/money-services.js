'use strict';

/**
 * Money services (PR-A) — deterministic deliverable generators for the three
 * audit-adjacent services sold next to the $49 Website Audit hero:
 *
 *   1. Agency White-Label Audit + Monitor  (instant-agency-audit-*)
 *   2. Done-For-You Fix Implementation     (instant-dfy-fix-*)
 *   3. AI Citation & Competitor Monitor    (instant-citation-monitor-*)
 *
 * Honesty contract (same as public-samples / four-engine-xray):
 *   - Scores and engine statuses come only from a real persisted audit
 *     record (autonomous-client-magnet) or from audit data passed in by
 *     the caller. No record -> "not yet scanned / not measured", never an
 *     invented number, citation, or ranking.
 *   - The DFY pack is exact files/snippets + verification. It never claims
 *     site access or autonomous deployment; the human/founding-assisted
 *     step is labelled, and credentials are never requested.
 *   - Monthly monitors deliver the first bundle + an enrollment record
 *     immediately; the weekly re-scan run is founding-assisted until a
 *     scheduler owns it, and the deliverable says so.
 */

const crypto = require('crypto');

const REFUND_LINE = 'Fix-or-refund within 14 days if the paid deliverable is not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded. See /refund.';

const AGENCY_TIERS = Object.freeze({
  'instant-agency-audit-5': { sites: 5, priceUSD: 149 },
  'instant-agency-audit-20': { sites: 20, priceUSD: 299 },
  'instant-agency-audit-50': { sites: 50, priceUSD: 499 },
});
const DFY_TIERS = Object.freeze({
  'instant-dfy-fix-starter': { priceUSD: 299, scope: 'single site, up to 5 audit gaps' },
  'instant-dfy-fix-growth': { priceUSD: 599, scope: 'single site, up to 12 audit gaps incl. templates' },
  'instant-dfy-fix-scale': { priceUSD: 999, scope: 'single site, all audit gaps + multi-template rollout' },
});
const CITATION_TIERS = Object.freeze({
  'instant-citation-monitor-starter': { priceUSD: 79, queries: 10, competitors: 3 },
  'instant-citation-monitor-growth': { priceUSD: 149, queries: 30, competitors: 5 },
  'instant-citation-monitor-scale': { priceUSD: 249, queries: 75, competitors: 10 },
});

function familyOf(serviceId) {
  const id = String(serviceId || '');
  if (AGENCY_TIERS[id]) return 'agency';
  if (DFY_TIERS[id]) return 'dfy';
  if (CITATION_TIERS[id]) return 'citation';
  return null;
}

function clip(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 400);
}

function field(lines, key) {
  const prefix = String(key).toLowerCase() + ':';
  const hit = (lines || []).find((line) => String(line).toLowerCase().startsWith(prefix));
  return hit ? String(hit).slice(prefix.length).trim() : '';
}

function parseList(raw, max) {
  return String(raw || '')
    .split(/[\n,;]+/)
    .map((s) => clip(s, 200))
    .filter(Boolean)
    .slice(0, max || 50);
}

function normalizeDomain(raw) {
  const s = clip(raw, 200).toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#\s]/)[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$/.test(s) ? s : '';
}

function parseDomains(raw, max) {
  const out = [];
  for (const part of parseList(raw, (max || 50) * 2)) {
    const d = normalizeDomain(part);
    if (d && !out.includes(d)) out.push(d);
    if (out.length >= (max || 50)) break;
  }
  return out;
}

function esc(value) {
  return String(value || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function safeColor(raw) {
  const s = clip(raw, 32);
  return /^#[0-9a-f]{3,8}$/i.test(s) || /^[a-z]{3,20}$/i.test(s) ? s : '#111827';
}

function safeLogoUrl(raw) {
  const s = clip(raw, 300);
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
}

function orderIdOf(receipt) {
  return receipt && (receipt.id || receipt.orderId) ? String(receipt.id || receipt.orderId) : 'unknown';
}

function enrollmentId(serviceId, receipt, subject) {
  return 'mon_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + orderIdOf(receipt) + '|' + String(subject || ''))
    .digest('hex').slice(0, 16);
}

/**
 * Real persisted audit for a domain, or null. Never fabricates: callers
 * render "not yet scanned" when this returns null. `injected` lets tests
 * and async callers pass audit records they already hold.
 */
function auditFor(domain, injected) {
  if (injected && typeof injected === 'object') {
    const hit = injected[domain] || injected['www.' + domain];
    if (hit) return hit;
  }
  try {
    const magnet = require('../../backend/modules/autonomous-client-magnet');
    if (magnet && typeof magnet.getPersistedAudit === 'function') {
      return magnet.getPersistedAudit(domain) || null;
    }
  } catch (_) { /* audit store unavailable in this process */ }
  return null;
}

function enginesFor(audit) {
  try {
    return require('../site/four-engine-xray').computeFourEngineXray(audit || {});
  } catch (_) {
    return [];
  }
}

function gapsOf(audit) {
  if (!audit) return [];
  if (Array.isArray(audit.detectedGaps) && audit.detectedGaps.length) {
    return audit.detectedGaps.map((g) => ({
      id: String((g && g.id) || ''),
      issue: clip((g && (g.issue || g.label)) || 'gap', 160),
      fix: clip((g && (g.fix || g.remediation)) || '', 300),
    }));
  }
  if (Array.isArray(audit.checks)) {
    return audit.checks.filter((c) => c && !c.pass).map((c) => ({
      id: String(c.id || ''),
      issue: clip(c.label || c.id || 'gap', 160),
      fix: clip(c.fix || '', 300),
    }));
  }
  return [];
}

function auditSummaryLines(domain, audit) {
  if (!audit) {
    return [
      '- **' + domain + '** — not yet scanned in the audit store. First scan is queued by this enrollment; the permanent report will live at https://zeusai.pro/audit/' + domain + ' . No score is claimed until that scan runs.',
    ];
  }
  const score = Number(audit.score != null ? audit.score : audit.liveScore);
  const engines = enginesFor(audit)
    .map((e) => e.name + ' ' + e.status)
    .join(' · ');
  const gaps = gapsOf(audit);
  return [
    '- **' + domain + '** — ' + (Number.isFinite(score) ? score + '/100' : 'score not recorded')
      + (audit.scannedAt ? ' (scanned ' + clip(audit.scannedAt, 40) + ')' : '')
      + ' · permanent report: https://zeusai.pro/audit/' + domain,
    '  - Engines: ' + (engines || 'not measured'),
    '  - Open gaps: ' + (gaps.length ? gaps.map((g) => g.issue).join('; ') : 'none recorded'),
  ];
}

function monitorEnrollment(serviceId, receipt, subject, cadence, alertRules) {
  return [
    '## Monitor enrollment record',
    '',
    '```json',
    JSON.stringify({
      enrollmentId: enrollmentId(serviceId, receipt, subject),
      serviceId,
      orderId: orderIdOf(receipt),
      subject,
      cadence,
      alertRules,
      status: 'enrolled',
      enrolledAt: new Date().toISOString(),
      runMode: 'founding-assisted weekly re-scan (audit engine + permanent reports); each run is dated and labelled, cached results are never presented as fresh',
    }, null, 2),
    '```',
    '',
    'Cancel any time from /cancel; cancelling stops future monthly billing and future reports. Reports already delivered stay yours.',
  ];
}

/* ---------------- 1. Agency White-Label Audit + Monitor ---------------- */

function agencyBundle(serviceId, lines, receipt, opts) {
  const tier = AGENCY_TIERS[serviceId];
  const agencyName = clip(field(lines, 'agencyName') || 'Your Agency', 80);
  const logoUrl = safeLogoUrl(field(lines, 'logoUrl'));
  const brandColor = safeColor(field(lines, 'brandColor'));
  const domains = parseDomains(field(lines, 'clientDomains'), tier.sites);
  const audits = opts && opts.audits;
  const out = [
    '## White-label report bundle — ' + agencyName,
    '',
    'Branding applied to every client report in this bundle:',
    '- Agency name: **' + agencyName + '**',
    '- Logo URL: ' + (logoUrl || '(none supplied — reports render the agency name as text; add a logo URL on the next order or reply to the delivery email)'),
    '- Brand color: `' + brandColor + '`',
    '- Plan: ' + tier.sites + ' client sites · $' + tier.priceUSD + '/month · client domains enrolled: ' + domains.length + ' of ' + tier.sites,
    '',
    'No ZeusAI branding appears on the client-facing report structure below; the audit engine and permanent report URLs are the measurement source.',
    '',
    '## Client domains',
    '',
  ];
  if (!domains.length) {
    out.push('No valid client domains were on the order. Reply to the delivery email with up to ' + tier.sites + ' client domains and this bundle is re-issued with them enrolled — no score is invented in the meantime.');
  }
  for (const domain of domains) {
    out.push('### ' + agencyName + ' — AI-Search Readiness Report: ' + domain, '');
    if (logoUrl) out.push('<img src="' + esc(logoUrl) + '" alt="' + esc(agencyName) + '" height="40">', '');
    out.push('<div style="border-top:4px solid ' + brandColor + '"></div>', '');
    out.push(...auditSummaryLines(domain, auditFor(domain, audits)), '');
  }
  out.push(
    '## What repeats monthly',
    '',
    '- Weekly re-scan of every enrolled client domain with the same 12-check audit engine; score, engine status (ChatGPT Search, Perplexity, Claude Search, Google Gemini) and gap changes are reported per client.',
    '- A client report is only ever as fresh as its scan timestamp; stale/cached results are labelled with their date.',
    '',
    ...monitorEnrollment(serviceId, receipt, domains.join(','), 'weekly', [
      'score_drop >= 10 points on any client domain',
      'any engine flips to BLOCKED',
      'new gap appears that was passing last run',
    ]),
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 2. Done-For-You Fix Implementation ---------------- */

const FIX_FILES = [
  {
    key: 'llms', gapRe: /llms/i, title: '/llms.txt — AI-search discovery file',
    file: (host) => [
      '```markdown',
      '# ' + host,
      '',
      '> Official overview, key pages and verified public endpoints for ' + host + '.',
      '',
      '## Key resources',
      '- [Home](https://' + host + '/)',
      '- [Sitemap](https://' + host + '/sitemap.xml)',
      '',
      '## AI search policy',
      '- Citation access granted to OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot and Google-Extended.',
      '```',
      'Deploy at: `https://' + host + '/llms.txt` (web root).',
    ],
  },
  {
    key: 'robots', gapRe: /robots|crawler/i, title: '/robots.txt — AI crawler allow block',
    file: (host) => [
      '```txt',
      'User-agent: OAI-SearchBot', 'Allow: /', '',
      'User-agent: GPTBot', 'Allow: /', '',
      'User-agent: PerplexityBot', 'Allow: /', '',
      'User-agent: ClaudeBot', 'Allow: /', '',
      'User-agent: Google-Extended', 'Allow: /', '',
      'Sitemap: https://' + host + '/sitemap.xml',
      '```',
      'Merge into the existing `https://' + host + '/robots.txt`; do not delete existing Disallow rules for private paths.',
    ],
  },
  {
    key: 'jsonld', gapRe: /json-?ld|schema|structured/i, title: 'Schema.org JSON-LD — Organization + WebSite',
    file: (host) => [
      '```html',
      '<script type="application/ld+json">',
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: host,
        url: 'https://' + host + '/',
      }, null, 2),
      '</' + 'script>',
      '```',
      'Paste into the `<head>` of the homepage template. Replace `name` with the real business name before publishing — no other field is invented for you.',
    ],
  },
  {
    key: 'headers', gapRe: /hsts|csp|security header|x-frame/i, title: 'Security headers — HSTS, CSP, X-Content-Type-Options, Referrer-Policy',
    file: () => [
      '```nginx',
      'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
      'add_header Content-Security-Policy "default-src \'self\'; frame-ancestors \'none\'; base-uri \'self\';" always;',
      'add_header X-Content-Type-Options "nosniff" always;',
      'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
      '```',
      'Nginx form shown; the same four headers apply in Apache (.htaccess), Cloudflare Transform Rules, or Vercel/Netlify header config. Test CSP in report-only mode first if the site loads third-party scripts.',
    ],
  },
  {
    key: 'sitemap', gapRe: /sitemap/i, title: '/sitemap.xml — reachable XML sitemap',
    file: (host) => [
      '```xml',
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url><loc>https://' + host + '/</loc></url>',
      '</urlset>',
      '```',
      'Starter file with the homepage only — add one `<url>` per public page (or enable your CMS sitemap generator) and reference it from robots.txt as shown above.',
    ],
  },
];

function dfyPack(serviceId, lines, receipt, opts) {
  const tier = DFY_TIERS[serviceId];
  const domain = normalizeDomain(field(lines, 'domain') || field(lines, 'url')) || 'your-domain.com';
  const handoff = clip(field(lines, 'handoffMethod'), 300);
  const audit = auditFor(domain, opts && opts.audits);
  const gaps = gapsOf(audit);
  const gapText = gaps.map((g) => g.id + ' ' + g.issue).join(' ');
  // With a real audit, ship files for the gaps it found. Without one, ship
  // the full five-area pack labelled verify-first — never claim a gap that
  // was not measured.
  const selected = audit
    ? FIX_FILES.filter((f) => f.gapRe.test(gapText))
    : FIX_FILES.slice();
  const out = [
    '## Done-For-You Fix Implementation pack — ' + domain,
    '',
    'Scope: ' + tier.scope + ' · $' + tier.priceUSD + ' one-time.',
    '',
    '### How the handoff works (no credentials, ever)',
    '',
    '- We never ask for passwords, hosting logins, or API keys, and this pack does not access your site.',
    '- You (or your host) publish the exact files/snippets below via your normal route: file upload to the web root, CMS template edit, DNS/hosting panel, or a pull request in your repo.',
    '- Handoff method noted on your order: ' + (handoff || '(none noted — reply to the delivery email with your preferred route: file upload, CMS, repo PR, or hosting panel)'),
    '- Founding/manual-assisted step, labelled honestly: a human reviews your verification rescan with you and fixes anything in this pack that does not verify. Autonomous deployment to your site does not exist and is not claimed.',
    '',
    '## Fix checklist',
    '',
  ];
  if (audit) {
    out.push('Generated from the recorded audit of ' + domain + (audit.scannedAt ? ' (' + clip(audit.scannedAt, 40) + ')' : '') + ': ' + gaps.length + ' open gap(s).', '');
    for (const g of gaps) out.push('- [ ] ' + g.issue + (g.fix ? ' — ' + g.fix : ''));
    if (!gaps.length) out.push('- [x] No open gaps recorded on the last scan. The verification rescan below is the deliverable check; reply if a gap appears and the pack is extended under the fix-or-refund promise.');
  } else {
    out.push('No recorded audit for ' + domain + ' yet, so no gap is claimed. Verify-first checklist — run the free scan or the $49 audit, then apply only the files for checks that fail:', '');
    for (const f of FIX_FILES) out.push('- [ ] Verify: ' + f.title);
  }
  out.push('', '## Implementation files', '');
  if (!selected.length) {
    out.push('No file pack needed for the recorded gaps; the checklist above plus the verification rescan are the implementation record.');
  }
  for (const f of selected) {
    out.push('### ' + f.title, '', ...f.file(domain), '');
  }
  out.push(
    '## Verification rescan',
    '',
    '1. Publish the files above.',
    '2. Re-run the scan: https://zeusai.pro/audit/' + domain + ' (permanent report; use its rescan option so the result is fresh, not cached).',
    '3. Expected result: each applied fix flips its check to PASS and the engine statuses update from the new scan. A score is only claimed from that dated rescan — not promised in advance.',
    '4. Send the rescan link back on the delivery email thread; the founding-assisted review confirms each checklist item or issues a corrected file.',
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 3. AI Citation & Competitor Monitor ---------------- */

function citationReport(serviceId, lines, receipt, opts) {
  const tier = CITATION_TIERS[serviceId];
  const domain = normalizeDomain(field(lines, 'domain') || field(lines, 'url')) || 'your-domain.com';
  const queries = parseList(field(lines, 'trackedQueries'), tier.queries);
  const competitors = parseDomains(field(lines, 'competitors'), tier.competitors);
  const audits = opts && opts.audits;
  const own = auditFor(domain, audits);
  const out = [
    '## AI Citation & Competitor Monitor — ' + domain,
    '',
    'Plan: up to ' + tier.queries + ' tracked queries/topics · up to ' + tier.competitors + ' competitors · $' + tier.priceUSD + '/month.',
    '',
    '## Tracked queries/topics',
    '',
  ];
  if (queries.length) queries.forEach((q, i) => out.push((i + 1) + '. ' + q));
  else out.push('No tracked queries were on the order. Reply to the delivery email with up to ' + tier.queries + ' queries/topics; until then only the measured signals below are reported.');
  out.push(
    '',
    'Citation honesty: whether an AI engine actually cites you for a query is **not measured** by this monitor and is never fabricated. What is measured weekly is the machine-readable readiness that gates citation: crawler access per engine, /llms.txt, JSON-LD, and the 12-check audit score — for you and each competitor, from dated scans.',
    '',
    '## Four-engine xray — ' + domain,
    '',
  );
  if (own) {
    for (const e of enginesFor(own)) {
      out.push('- ' + e.name + ' (' + e.bot + '): **' + e.status + '** — ' + e.summary);
    }
    out.push('', ...auditSummaryLines(domain, own));
  } else {
    out.push('- Not yet scanned: no engine status is claimed for ' + domain + ' until the first dated scan runs. Permanent report: https://zeusai.pro/audit/' + domain);
  }
  out.push('', '## Competitor duel', '');
  if (!competitors.length) {
    out.push('No competitors were on the order. Reply with up to ' + tier.competitors + ' competitor domains to start the duel table.');
  } else {
    out.push('| Domain | Score | ChatGPT | Perplexity | Claude | Gemini |', '|---|---|---|---|---|---|');
    const rowFor = (d) => {
      const a = auditFor(d, audits);
      if (!a) return '| ' + d + ' | not measured | — | — | — | — |';
      const score = Number(a.score != null ? a.score : a.liveScore);
      const byId = {};
      for (const e of enginesFor(a)) byId[e.id] = e.status;
      return '| ' + d + ' | ' + (Number.isFinite(score) ? score + '/100' : 'not recorded')
        + ' | ' + (byId.chatgpt || '—') + ' | ' + (byId.perplexity || '—')
        + ' | ' + (byId.claude || '—') + ' | ' + (byId.gemini || '—') + ' |';
    };
    out.push(rowFor(domain));
    for (const c of competitors) out.push(rowFor(c));
    out.push('', 'Scores are compared only between dated scans; a competitor with no scan shows "not measured", never an estimated score.');
  }
  out.push(
    '',
    '## Weekly report structure',
    '',
    '1. Score + four-engine status for ' + domain + ' (dated scan, cached results labelled).',
    '2. Competitor duel table with week-over-week movement.',
    '3. Tracked queries list with readiness changes that affect them (crawler blocked, llms.txt/JSON-LD lost). Actual AI citations: not measured, labelled as such.',
    '4. Alerts fired this week (below) and the exact fix for each.',
    '',
    '## Alert rules',
    '',
    '- **Score drop:** audit score falls >= 10 points week-over-week.',
    '- **Engine blocked:** any of ChatGPT Search, Perplexity, Claude Search, Google Gemini flips to BLOCKED.',
    '- **Competitor overtakes:** a tracked competitor score passes yours on dated scans.',
    '- **Signal lost:** /llms.txt, JSON-LD, or sitemap that was passing starts failing.',
    '',
    ...monitorEnrollment(serviceId, receipt, domain, 'weekly', [
      'score_drop >= 10',
      'engine_blocked',
      'competitor_overtakes',
      'signal_lost',
    ]),
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

function write(serviceId, lines, receipt, opts) {
  const family = familyOf(serviceId);
  if (family === 'agency') return agencyBundle(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'dfy') return dfyPack(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'citation') return citationReport(serviceId, lines || [], receipt || {}, opts || {});
  return null;
}

const FILE_SECTIONS = Object.freeze(Object.assign(
  {},
  ...Object.keys(AGENCY_TIERS).map((id) => ({ [id]: ['White-label report bundle', 'Client domains', 'Monitor enrollment record'] })),
  ...Object.keys(DFY_TIERS).map((id) => ({ [id]: ['Fix checklist', 'Implementation files', 'Verification rescan'] })),
  ...Object.keys(CITATION_TIERS).map((id) => ({ [id]: ['Tracked queries/topics', 'Four-engine xray', 'Competitor duel', 'Alert rules'] })),
));

module.exports = {
  AGENCY_TIERS,
  DFY_TIERS,
  CITATION_TIERS,
  REFUND_LINE,
  FILE_SECTIONS,
  familyOf,
  write,
  agencyBundle,
  dfyPack,
  citationReport,
  parseDomains,
  normalizeDomain,
};
