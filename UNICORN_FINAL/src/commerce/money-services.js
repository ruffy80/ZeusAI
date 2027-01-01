'use strict';

/**
 * Money services (PR-A + PR-B) — deterministic deliverable generators for the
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

const AUDIT_MONITOR_TIERS = Object.freeze({
  'instant-website-audit-monitor': { priceUSD: 49, sites: 1, cadence: 'weekly' },
});
const AGENCY_TIERS = Object.freeze({
  'instant-agency-audit-5': { sites: 5, priceUSD: 149 },
  'instant-agency-audit-20': { sites: 20, priceUSD: 299 },
  'instant-agency-audit-50': { sites: 50, priceUSD: 745 },
});
const DFY_TIERS = Object.freeze({
  'instant-dfy-fix-starter': { priceUSD: 299, scope: 'single site, up to 5 audit gaps' },
  'instant-dfy-fix-growth': { priceUSD: 599, scope: 'single site, up to 12 audit gaps incl. templates' },
  'instant-dfy-fix-scale': { priceUSD: 999, scope: 'single site, up to 20 audit gaps + up to 3 page templates (larger custom rollouts quoted separately)' },
});
const CITATION_TIERS = Object.freeze({
  'instant-citation-monitor-starter': { priceUSD: 59, queries: 10, competitors: 3 },
  'instant-citation-monitor-growth': { priceUSD: 99, queries: 30, competitors: 5 },
  'instant-citation-monitor-scale': { priceUSD: 179, queries: 75, competitors: 10 },
});

const HOSTED_AGENT_TIERS = Object.freeze({
  'instant-hosted-agent-starter': { priceUSD: 99, agents: 1, runsPerMonth: 70 },
  'instant-hosted-agent-growth': { priceUSD: 399, agents: 5, runsPerMonth: 1000 },
  'instant-hosted-agent-scale': { priceUSD: 1299, agents: 25, runsPerMonth: 5000 },
});
const RAG_HOSTED_TIERS = Object.freeze({
  'instant-rag-hosted-starter': { priceUSD: 99, pages: 500, refresh: 'monthly' },
  'instant-rag-hosted-growth': { priceUSD: 199, pages: 2500, refresh: 'weekly' },
  'instant-rag-hosted-scale': { priceUSD: 349, pages: 10000, refresh: 'daily' },
});
const BRAND_MONITOR_TIERS = Object.freeze({
  'instant-brand-monitor-starter': { priceUSD: 199, brandDomains: 1, variants: 200, cadence: 'weekly' },
  'instant-brand-monitor-growth': { priceUSD: 449, brandDomains: 3, variants: 1000, cadence: 'weekly' },
  'instant-brand-monitor-scale': { priceUSD: 999, brandDomains: 10, variants: 5000, cadence: 'daily' },
});
const MCP_CREDIT_TIERS = Object.freeze({
  'instant-mcp-credits-starter': { priceUSD: 49, credits: 500 },
  'instant-mcp-credits-growth': { priceUSD: 149, credits: 2000 },
  'instant-mcp-credits-scale': { priceUSD: 499, credits: 10000 },
});
const CONTENT_AUTOPILOT_TIERS = Object.freeze({
  'instant-content-autopilot': { priceUSD: 149, pagesPerCycle: 4, cadence: 'monthly' },
});

function familyOf(serviceId) {
  const id = String(serviceId || '');
  if (AUDIT_MONITOR_TIERS[id]) return 'audit-monitor';
  if (AGENCY_TIERS[id]) return 'agency';
  if (DFY_TIERS[id]) return 'dfy';
  if (CITATION_TIERS[id]) return 'citation';
  if (HOSTED_AGENT_TIERS[id]) return 'hosted-agent';
  if (RAG_HOSTED_TIERS[id]) return 'rag-hosted';
  if (BRAND_MONITOR_TIERS[id]) return 'brand-monitor';
  if (MCP_CREDIT_TIERS[id]) return 'mcp-credits';
  if (CONTENT_AUTOPILOT_TIERS[id]) return 'content-autopilot';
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

/**
 * BILLSEM/1.0: the runMode printed on a deliverable must name the
 * mechanism that actually runs that family — never another family's
 * scheduler. Before this map, every family printed MONSCHED/1.0,
 * including families MONSCHED does not serve (citation, hosted, brand)
 * and the one family no scheduler serves yet (RAG), whose honest
 * label is founding-assisted.
 */
const MONITOR_RUN_MODES = Object.freeze({
  'audit-monitor': 'autonomous weekly re-scan (monitor-scheduler MONSCHED/1.0: audit engine + permanent reports); each run is dated and labelled, cached results are never presented as fresh',
  agency: 'autonomous weekly re-scan (monitor-scheduler MONSCHED/1.0: audit engine + permanent reports); each run is dated and labelled, cached results are never presented as fresh',
  citation: 'autonomous scheduled citation-readiness checks (citation-runner CITRUN/1.0); each run is dated and labelled, cached results are never presented as fresh',
  'hosted-agent': 'metered workspace supervision (hosted-agent-supervisor HAGENT/1.0): agent runs are executed by the ASPE runtime and every run is metered at its real cost; the workspace is a prepaid term and run admission is gated on paid-through status (BILLSEM/1.0)',
  'rag-hosted': 'RAGREFRESH/1.0 prepaid-term runner — content-addressed SHA-256 corpus snapshots, dated change manifest, honest groundedness eval only after real corpus ingestion, MONBILL/1.0 term machine, and COST-CAP/1.0 fail-closed budget guard',
  'brand-monitor': 'autonomous scheduled brand-presence checks (brand-runner BRANDRUN/1.0: tier-capped typosquat/lookalike variants probed on the tier cadence — weekly, daily on Scale — with baseline diffing and emailed run reports); each run is dated and labelled, cached results are never presented as fresh',
});
const MONITOR_RUN_MODE_FALLBACK = 'scheduled delivery as declared for this service; each run is dated and labelled, cached results are never presented as fresh';

function monitorRunModeFor(serviceId) {
  return MONITOR_RUN_MODES[familyOf(serviceId)] || MONITOR_RUN_MODE_FALLBACK;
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
      runMode: monitorRunModeFor(serviceId),
    }, null, 2),
    '```',
    '',
    'Billing is a prepaid 30-day term (MONBILL/1.0): ZeusAI stores no payment mandate and cannot rebill you — renewal is manual by emailed invoice before the term ends, with a 7-day grace period, and the service pauses if a term is unpaid. To stop, simply do not renew. Reports already delivered stay yours.',
  ];
}

/* ------------- Signed Proof-of-Fix Receipts (innovation) ------------- */

/**
 * Issue signed receipts only from measured before/after evidence:
 * opts.proofs = [{domain, gapId, before, after, rescanScore}], or a
 * rescan audit (opts.rescans[domain]) whose checks flip FAIL -> PASS
 * versus the recorded audit. Otherwise the unsigned template renders.
 */
function proofOfFixLines(serviceId, receipt, domain, opts) {
  const out = ['## Signed Proof-of-Fix Receipts', ''];
  const issued = [];
  try {
    const pof = require('./proof-of-fix');
    const proofs = (opts && Array.isArray(opts.proofs)) ? opts.proofs : [];
    for (const proof of proofs) {
      if (domain && proof.domain && normalizeDomain(proof.domain) !== domain) continue;
      const r = pof.issueReceipt(Object.assign({}, proof, {
        orderId: orderIdOf(receipt), serviceId,
      }));
      if (r) issued.push(r);
    }
    const rescans = (opts && opts.rescans) || {};
    const rescan = domain ? rescans[domain] : null;
    const before = domain ? auditFor(domain, opts && opts.audits) : null;
    if (rescan && before && Array.isArray(rescan.checks) && Array.isArray(before.checks)) {
      for (const check of rescan.checks) {
        const prev = before.checks.find((c) => c && c.id === check.id);
        if (prev && !prev.pass && check.pass) {
          const r = pof.issueReceipt({
            domain, gapId: check.id, before: prev, after: check,
            rescanScore: rescan.score, orderId: orderIdOf(receipt), serviceId,
          });
          if (r) issued.push(r);
        }
      }
    }
    if (issued.length) {
      for (const r of issued) out.push(...pof.receiptLines(r), '');
      return out;
    }
    out.push(...pof.templateLines(domain), '');
    return out;
  } catch (_) {
    out.push('Signed Proof-of-Fix Receipts: issued after the verification rescan shows a gap flipped from FAIL to PASS; no receipt is signed over an unmeasured fix.', '');
    return out;
  }
}

/* ------------- Auto-viral artifacts in deliverables ------------- */

function agencyLeaderboardLines(agencyName, brandColor, domains, audits) {
  try {
    const av = require('./auto-viral');
    const entries = (domains || []).map((d) => {
      const a = auditFor(d, audits);
      return a ? Object.assign({ host: d, status: 'scanned' }, a) : { host: d, status: 'queued' };
    });
    const board = av.agencyLeaderboard(entries, { agency: agencyName, color: brandColor, domains });
    const out = [
      '## Agency Leaderboard Widget (white-label embed)',
      '',
      'Embed your client leaderboard on your agency site under your own branding. '
        + 'Scores are persisted dated scans only; unscanned clients show "not measured".',
      '',
      '```html',
      av.leaderboardEmbedSnippet({ agency: agencyName, color: brandColor, domains }),
      '```',
      '',
    ];
    for (const row of board.entries) {
      out.push('- ' + row.host + ': ' + (row.score == null ? 'not measured' : row.score + '/100')
        + (row.scannedAt ? ' (scanned ' + row.scannedAt + ')' : ''));
    }
    out.push('');
    return out;
  } catch (_) {
    return ['## Agency Leaderboard Widget', '', 'Embed: https://zeusai.pro/agency-leaderboard', ''];
  }
}

function citationAlertSection(domain, competitors, audits) {
  try {
    const av = require('./auto-viral');
    const rival = (competitors || [])[0];
    if (!rival) {
      return [
        '## Citation Theft Alert (shareable artifact)',
        '',
        'Name a competitor to generate the shareable alert at '
          + 'https://zeusai.pro/citation-alert/' + domain + '-vs-<competitor>. '
          + 'Citations are claimed only from measured evidence; otherwise the alert '
          + 'is readiness-based and labels citations not measured.',
        '',
      ];
    }
    const alert = av.citationTheftAlert({
      domain, competitor: rival,
      own: auditFor(domain, audits), rival: auditFor(rival, audits),
    });
    return av.citationAlertLines(alert);
  } catch (_) {
    return [];
  }
}

function competitorCreditSection(serviceId, receipt, domain, competitor) {
  try {
    const av = require('./auto-viral');
    return av.competitorCreditLines({
      orderId: orderIdOf(receipt) === 'unknown' ? '' : orderIdOf(receipt),
      serviceId, domain, competitor: competitor || '',
    });
  } catch (_) {
    return [];
  }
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
    '- Plan: ' + tier.sites + ' client sites · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, monitoring pauses if a term is unpaid (MONBILL/1.0) · client domains enrolled: ' + domains.length + ' of ' + tier.sites,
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
    ...agencyLeaderboardLines(agencyName, brandColor, domains, audits),
    ...competitorCreditSection(serviceId, receipt, domains[0] || ''),
    ...proofOfFixLines(serviceId, receipt, domains[0] || '', opts),
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 2. Done-For-You Fix Implementation ---------------- */

const FIX_FILES = [
  {
    key: 'llms', gapRe: /llms/i, title: '/llms.txt — AI agent-readiness file',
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
    '- Automated delivery and verification (DFYWATCH/1.0): a one-command deploy bundle (deploy.sh + the exact files below + a sha256 manifest) is generated for your order, and after you publish, the autonomous DFY watcher re-scans your domain on schedule, verifies each fix from dated scans, issues signed Proof-of-Fix receipts and emails the confirmation — no operator step. Deployment runs on your infrastructure with your deploy command; we never hold your credentials.',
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
    '4. No reply is needed: DFYWATCH/1.0 re-scans automatically (first check within a day, then every 3 days for 45 days) and emails each verified item with its signed Proof-of-Fix receipt; anything that does not verify is reported with the exact failing check and a corrected file is re-issued under the fix-or-refund promise.',
    '',
    ...proofOfFixLines(serviceId, receipt, domain, opts),
    '## Scope guardrail',
    '',
    'Scope of this tier: ' + tier.scope + '. ' + require('./scope-guardrail').SCOPE_CLAUSE + ' Need something beyond this scope? Request a custom quote: https://zeusai.pro/enterprise#custom-quote',
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 3. AI Citation & Competitor Monitor ---------------- */


/* ------------- Website Audit Monthly Monitor (hero recurrence) ------------- */

function websiteAuditMonitorReport(serviceId, lines, receipt, opts) {
  const tier = AUDIT_MONITOR_TIERS[serviceId];
  const domain = normalizeDomain(field(lines, 'domain') || field(lines, 'url')) || 'your-domain.com';
  const rawThreshold = parseInt(field(lines, 'alertThreshold'), 10);
  const threshold = Number.isFinite(rawThreshold) ? Math.max(1, Math.min(50, rawThreshold)) : 10;
  const audits = opts && opts.audits;
  const current = auditFor(domain, audits);
  const previous = (opts && opts.previousAudits && opts.previousAudits[domain]) || (opts && opts.previousAudit) || null;
  const out = [
    '## Website Audit Monthly Monitor — ' + domain,
    '',
    'Plan: 1 website · weekly re-audit of the 12-check SEO, AI-search and security audit · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, monitoring pauses if a term is unpaid (MONBILL/1.0).',
    '',
    '## Baseline audit',
    '',
  ];
  if (current) {
    for (const e of enginesFor(current)) out.push('- ' + e.name + ' (' + e.bot + '): **' + e.status + '** — ' + e.summary);
    out.push('', ...auditSummaryLines(domain, current));
  } else {
    out.push('- **' + domain + '** — not yet scanned: no score or engine status is claimed until the first dated scan runs. Permanent report: https://zeusai.pro/audit/' + domain);
  }
  out.push('', '## Drift versus previous dated scan', '');
  const curScore = current ? Number(current.score != null ? current.score : current.liveScore) : NaN;
  const prevScore = previous ? Number(previous.score != null ? previous.score : previous.liveScore) : NaN;
  if (Number.isFinite(curScore) && Number.isFinite(prevScore)) {
    const delta = curScore - prevScore;
    out.push('- Score: ' + prevScore + '/100 → ' + curScore + '/100 (' + (delta >= 0 ? '+' : '') + delta + ' points)'
      + (previous.scannedAt ? ', previous scan ' + clip(previous.scannedAt, 40) : '')
      + (current.scannedAt ? ', current scan ' + clip(current.scannedAt, 40) : '') + '.');
    const prevGaps = gapsOf(previous).map((g) => g.id || g.issue);
    const curGaps = gapsOf(current);
    const opened = curGaps.filter((g) => !prevGaps.includes(g.id || g.issue));
    const closed = gapsOf(previous).filter((g) => !curGaps.some((c) => (c.id || c.issue) === (g.id || g.issue)));
    out.push('- Gaps opened since previous scan: ' + (opened.length ? opened.map((g) => g.issue).join('; ') : 'none'));
    out.push('- Gaps closed since previous scan: ' + (closed.length ? closed.map((g) => g.issue).join('; ') : 'none'));
    if (delta <= -threshold) out.push('- **Alert fired: score drop of ' + Math.abs(delta) + ' points meets your ' + threshold + '-point threshold.**');
  } else {
    out.push('- Drift is **not measured** yet: it needs two dated scans. This enrollment queues the baseline; the first weekly re-audit produces the first drift comparison. No movement is estimated.');
  }
  out.push(
    '',
    '## Weekly report structure',
    '',
    '1. Score + four-engine status for ' + domain + ' (dated scan, cached results labelled, never presented as fresh).',
    '2. Drift versus the previous dated scan: score movement, gaps opened, gaps closed.',
    '3. Alerts fired this week (below) and the exact fix for each.',
    '4. Signed Proof-of-Fix Receipts for gaps that flip FAIL to PASS on a dated rescan.',
    '',
    '## Alert rules',
    '',
    '- **Score drop:** audit score falls >= ' + threshold + ' points week-over-week.',
    '- **Engine blocked:** any of ChatGPT Search, Perplexity, Claude Search, Google Gemini flips to BLOCKED.',
    '- **Signal lost:** /llms.txt, JSON-LD, sitemap, HSTS or CSP that was passing starts failing.',
    '- **New gap:** a check that passed on the previous dated scan starts failing.',
    '',
    'Automation labelling: weekly re-audit runs are executed by the autonomous monitor scheduler (MONSCHED/1.0) — scan, drift report, Proof-of-Fix on measured flips and email delivery with zero human steps; every report is dated and cached results are never presented as fresh.',
    '',
    ...monitorEnrollment(serviceId, receipt, domain, 'weekly', [
      'score_drop >= ' + threshold,
      'engine_blocked',
      'signal_lost',
      'new_gap',
    ]),
    '',
    ...proofOfFixLines(serviceId, receipt, domain, opts),
    REFUND_LINE,
  );
  return out.join('\n');
}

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
    'Plan: up to ' + tier.queries + ' tracked queries/topics · up to ' + tier.competitors + ' competitors · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, monitoring pauses if a term is unpaid (MONBILL/1.0).',
    '',
    '## Tracked queries/topics',
    '',
  ];
  if (queries.length) queries.forEach((q, i) => out.push((i + 1) + '. ' + q));
  else out.push('No tracked queries were on the order. Reply to the delivery email with up to ' + tier.queries + ' queries/topics; until then only the measured signals below are reported.');
  out.push(
    '',
    'Citation honesty: whether an AI engine actually cites you for a query is **not measured** by this monitor and is never fabricated. What is measured weekly is the machine-readable readiness signals: crawler access per engine, /llms.txt, JSON-LD, and the 12-check audit score (the presence of these signals does not guarantee citation) — for you and each competitor, from dated scans.',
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
    ...citationAlertSection(domain, competitors, audits),
    ...competitorCreditSection(serviceId, receipt, domain, competitors[0] || ''),
    '',
    '## Alert resolution',
    '',
    'When an alert clears on a dated rescan (score recovered, engine unblocked, competitor no longer ahead), the resolution is recorded with the before/after scan evidence below. An alert is never marked resolved without that rescan.',
    '',
    ...proofOfFixLines(serviceId, receipt, domain, opts),
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 4. Hosted Agent Runtime ---------------- */

function hostedAgentPack(serviceId, lines, receipt, opts) {
  const tier = HOSTED_AGENT_TIERS[serviceId];
  const agentName = clip(field(lines, 'agentName') || 'hosted-agent', 80);
  const useCase = clip(field(lines, 'useCase'), 500);
  const tools = parseList(field(lines, 'toolsAllowlist'), 25);
  const workspaceId = 'agent_' + enrollmentId(serviceId, receipt, agentName).slice(4);
  const config = {
    workspaceId,
    agentName,
    serviceId,
    orderId: orderIdOf(receipt),
    limits: { agents: tier.agents, runsPerMonth: tier.runsPerMonth },
    toolsAllowlist: tools,
    status: 'enrolled',
    runMode: 'automated supervision (HAGENT/1.0): provisioning and configuration are automatic from the order inputs; every run is metered with its real USD cost from the platform ai-cost ledger and supervised automatically (run-cap and margin alerts); every run is logged below, none is claimed before it runs',
  };
  const out = [
    '## Hosted Agent Runtime workspace — ' + agentName,
    '',
    'Plan: up to ' + tier.agents + ' agent(s) · up to ' + tier.runsPerMonth + ' runs/month · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, the workspace pauses if a term is unpaid (MONBILL/1.0).',
    '',
    'Use case on the order: ' + (useCase || '(none supplied — reply to the delivery email with the agent job description; the workspace below is enrolled either way)'),
    '',
    '## Runtime workspace config',
    '',
    '```json',
    JSON.stringify(config, null, 2),
    '```',
    '',
    '## Usage limits',
    '',
    '- Agents: ' + tier.agents + ' concurrent agent definition(s) in this workspace.',
    '- Runs: ' + tier.runsPerMonth + ' runs per month; a run is one queued agent execution with a run-log entry.',
    '- Tools: only the allowlisted tools above may be called; anything else is refused and logged.',
    '- Over-limit runs queue to the next month or a higher tier — they are never silently dropped or billed.',
    '',
    '## Run log',
    '',
    'Every run appends one entry in this structure (JSONL). No entry exists for a run that did not happen:',
    '',
    '```json',
    JSON.stringify({
      runId: 'run_<id>', workspaceId, agentName, queuedAt: '<iso>', startedAt: '<iso|null>',
      finishedAt: '<iso|null>', status: 'queued|running|done|failed|refused',
      toolsCalled: [], outputSummary: '<text|null>', error: '<text|null>',
    }, null, 2),
    '```',
    '',
    '## Status and next steps',
    '',
    '- Workspace status and run log: sign in at https://zeusai.pro/account with the delivery email; reference workspace ' + workspaceId + '.',
    '- Automated supervision labelling: provisioning, configuration, run metering and supervision are automatic under HAGENT/1.0 — real per-run USD costs from the ai-cost ledger, with run-cap and margin alerts. The config, limits and run-log above are the real deliverable issued now.',
    '- Billing is a prepaid 30-day term (MONBILL/1.0): no auto-charge and nothing to cancel — to stop, simply do not renew. Run logs already delivered stay yours.',
    '',
    ...monitorEnrollment(serviceId, receipt, workspaceId, 'monthly', [
      'runs_used >= 80% of monthly limit',
      'run_failed',
      'tool_refused_not_allowlisted',
    ]),
    '',
    REFUND_LINE,
  ];
  return out.join('\n');
}

/* ---------------- 5. RAG Chatbot Hosted (add-on) ---------------- */

function ragHostedReport(serviceId, lines, receipt, opts) {
  const tier = RAG_HOSTED_TIERS[serviceId];
  const corpus = clip(field(lines, 'corpusSource') || field(lines, 'docsUrl'), 300);
  const questions = parseList(field(lines, 'evalQuestions'), 25);
  const cadence = clip(field(lines, 'refreshCadence'), 60) || tier.refresh;
  const evalRows = (opts && Array.isArray(opts.evalRows)) ? opts.evalRows : [];
  const out = [
    '## RAG Chatbot Hosted — corpus update + eval report',
    '',
    'Plan: up to ' + tier.pages + ' corpus pages · ' + tier.refresh + ' refresh · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, corpus hosting pauses if a term is unpaid (MONBILL/1.0). This is the hosted add-on to the $1,499 RAG Chatbot setup (professional-ai-chatbot); the setup itself is not included in this price.',
    '',
    '## Corpus intake',
    '',
    '- Corpus source on the order: ' + (corpus || '(none supplied — reply with a public docs URL or sitemap; no corpus is invented)'),
    '- Refresh cadence: ' + cadence + ' (plan default: ' + tier.refresh + '). Each refresh records pages added/changed/removed with a dated manifest.',
    '- No secrets: never send API keys, passwords or private documents through intake. Public URLs and sitemaps only; private corpus transfer is arranged separately over a secure channel.',
    '- Corpus status: ' + (evalRows.length ? 'eval rows supplied with this report (below)' : 'awaiting first ingestion — no answer quality is claimed until the eval below runs on the real corpus'),
    '',
    '## Eval report',
    '',
  ];
  if (evalRows.length) {
    out.push('| Question | Answer grounded | Citations |', '|---|---|---|');
    for (const row of evalRows.slice(0, 50)) {
      out.push('| ' + clip(row.question, 120) + ' | ' + (row.grounded ? 'yes' : 'no')
        + ' | ' + (Array.isArray(row.citations) && row.citations.length ? row.citations.map((c) => clip(c, 120)).join('; ') : 'none') + ' |');
    }
    const unanswered = evalRows.filter((r) => !r.grounded);
    out.push('', 'Unanswered / ungrounded: ' + unanswered.length + ' of ' + evalRows.length
      + (unanswered.length ? ' — ' + unanswered.map((r) => clip(r.question, 80)).join('; ') : ''));
  } else {
    out.push('Eval structure (populated from the real corpus after ingestion; nothing is scored before then):');
    out.push('');
    const qs = questions.length ? questions : ['<your eval question 1>', '<your eval question 2>'];
    qs.forEach((q, i) => out.push((i + 1) + '. ' + q + ' — answer: not yet measured · citations: pending ingestion'));
    out.push('', 'Unanswered questions are reported as unanswered, never filled with invented citations.');
  }
  out.push(
    '',
    '## What repeats each prepaid term',
    '',
    '- Corpus refresh on the cadence above with a dated change manifest.',
    '- Eval re-run on the same question set; grounded rate and unanswered list compared with the previous dated report.',
    '- Runner ownership (RAGREFRESH/1.0): refreshes run on the enrolled cadence with content-addressed SHA-256 snapshots and a dated change manifest; each report is dated and cached results are never presented as fresh.',
    '',
    ...monitorEnrollment(serviceId, receipt, corpus || serviceId, tier.refresh, [
      'corpus_refresh_failed',
      'grounded_rate_drop >= 10 points',
      'new_unanswered_question',
    ]),
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 6. Brand Impersonation & Phishing Monitor ---------------- */

function brandMonitorReport(serviceId, lines, receipt, opts) {
  const tier = BRAND_MONITOR_TIERS[serviceId];
  const brandName = clip(field(lines, 'brandName') || 'Your Brand', 80);
  const domains = parseDomains(field(lines, 'brandDomains'), tier.brandDomains);
  const keywords = parseList(field(lines, 'keywords'), 10);
  const presence = (opts && opts.presence) || {};
  const brand = require('./brand-impersonation');
  const out = [
    '## Brand Impersonation & Phishing Monitor — ' + brandName,
    '',
    'Plan: up to ' + tier.brandDomains + ' brand domain(s) · up to ' + tier.variants + ' variants checked · ' + tier.cadence + ' checks · $' + tier.priceUSD + ' per prepaid 30-day term · no auto-charge: renewal is manual by emailed invoice before the term ends, 7-day grace, monitoring pauses if a term is unpaid (MONBILL/1.0).',
    '',
    '## Brand domains and keywords',
    '',
    '- Brand domains enrolled: ' + (domains.length ? domains.join(', ') : '(none supplied — reply with your real brand domains; no variant is generated for a domain we do not have)'),
    '- Keywords watched in variants: ' + (keywords.length ? keywords.join(', ') : 'login, secure, support, verify, account, billing (defaults)'),
    '',
    '## Typosquat variants checked',
    '',
  ];
  let totalVariants = 0;
  const alerts = [];
  for (const domain of domains) {
    const variants = brand.variantsFor(domain, {
      max: Math.floor(tier.variants / Math.max(1, domains.length)),
      keywords: keywords.length ? keywords : undefined,
    });
    totalVariants += variants.length;
    out.push('### ' + domain + ' — ' + variants.length + ' variants', '');
    const byKind = {};
    for (const v of variants) byKind[v.kind] = (byKind[v.kind] || 0) + 1;
    out.push('- Variant kinds: ' + Object.keys(byKind).map((k) => k + ' ' + byKind[k]).join(' · '));
    out.push('- Sample variants: ' + variants.slice(0, 12).map((v) => v.domain).join(', '));
    for (const v of variants) {
      const hit = presence[v.domain];
      if (hit && hit.present) alerts.push({ variant: v, hit });
    }
    out.push('');
  }
  out.push(
    'Total variants in this check set: ' + totalVariants + '.',
    '',
    '## Presence alerts',
    '',
  );
  if (alerts.length) {
    out.push('| Variant | Kind | DNS present | HTTP status | Checked |', '|---|---|---|---|---|');
    for (const a of alerts) {
      out.push('| ' + a.variant.domain + ' | ' + a.variant.kind + ' | yes | '
        + (a.hit.httpStatus == null ? 'not checked' : a.hit.httpStatus) + ' | ' + clip(a.hit.checkedAt, 40) + ' |');
    }
  } else {
    out.push('No presence result is claimed in this first report: variants above are the generated check set, and the first dated DNS/HTTP-status check runs on enrollment. A variant with no DNS record is reported absent; a resolving variant is reported with its status signal only.');
  }
  out.push(
    '',
    '## Method and limits',
    '',
    '- Lawful public signals only: DNS resolution and HTTP HEAD status. Suspected phishing page content is never fetched, stored or reproduced.',
    '- No takedown is claimed or promised: alerts give you dated evidence for your own registrar/host abuse process.',
    '- Run labelling: checks run autonomously on the tier cadence (brand-runner BRANDRUN/1.0: weekly, daily on Scale) from the enrollment baseline; every alert is dated, cached results are never presented as fresh.',
    '',
    ...monitorEnrollment(serviceId, receipt, domains.join(','), tier.cadence, [
      'variant_dns_present',
      'variant_http_200',
      'new_variant_resolving',
    ]),
    '',
    REFUND_LINE,
  );
  return out.join('\n');
}

/* ---------------- 7. MCP API Paid Credits ---------------- */

function mcpCreditsPack(serviceId, lines, receipt, opts) {
  const tier = MCP_CREDIT_TIERS[serviceId];
  const mcpClient = clip(field(lines, 'mcpClient'), 80);
  const useCase = clip(field(lines, 'useCase'), 400);
  const credits = require('./mcp-credits');
  const account = credits.createAccount(serviceId, orderIdOf(receipt));
  const costs = credits.OPERATION_COSTS;
  const out = [
    '## MCP API Paid Credits — account record',
    '',
    'Pack: ' + tier.credits + ' credits · $' + tier.priceUSD + ' one-time. Credits meter bulk operations on the ZeusAI MCP server; they do not expire while the account is active.',
    '',
    '```json',
    JSON.stringify(account, null, 2),
    '```',
    '',
    '## Credit costs',
    '',
    '| Operation | Credits |',
    '|---|---|',
    '| Single-domain audit (zero-auth free tool) | ' + costs.single_audit + ' |',
    '| /llms.txt generation (zero-auth free tool) | ' + costs.llms_txt_generate + ' |',
    '| Bulk audit, per domain | ' + costs.bulk_audit_per_domain + ' |',
    '| Competitor duel | ' + costs.competitor_duel + ' |',
    '| Drift check, per domain | ' + costs.drift_check_per_domain + ' |',
    '| Citation snapshot | ' + costs.citation_snapshot + ' |',
    '',
    'Free tier: ' + credits.FREE_TIER.note,
    '',
    '## API usage instructions',
    '',
    '- MCP endpoint: POST https://zeusai.pro/api/mcp (Streamable HTTP, JSON-RPC 2.0). Discovery: https://zeusai.pro/.well-known/mcp.json .',
    '- Reference account ' + account.accountId + ' on bulk-operation requests' + (mcpClient ? ' from your ' + mcpClient + ' client' : '') + '; each debit is idempotent per operation id, so retries never double-charge.',
    '- Use case on the order: ' + (useCase || '(none supplied)'),
    '- Balance and ledger: the account record above is the opening ledger; debits append dated entries and the balance never goes negative — insufficient credits refuse the bulk operation, free tools keep working.',
    '- Founding-assisted labelling: credit activation and bulk-operation metering are operator-reviewed founding-assisted until the gateway enforces balances automatically; the metering counter and ledger structure above are real, and enforcement on the free zero-auth tools is not claimed.',
    '',
    REFUND_LINE,
  ];
  return out.join('\n');
}

function contentAutopilotReport(serviceId, lines, receipt, opts) {
  const tier = CONTENT_AUTOPILOT_TIERS[serviceId];
  const domain = normalizeDomain(field(lines, 'domain') || field(lines, 'url') || field(lines, 'website'));
  const siteName = clip(field(lines, 'siteName'), 120);
  const publishRoute = clip(field(lines, 'publishRoute') || 'bundle', 200);
  const audit = domain ? auditFor(domain, opts && opts.audits) : null;
  const capwatch = require('./content-autopilot-service');
  const capEnrollmentId = domain ? capwatch.enrollmentIdFor(serviceId, orderIdOf(receipt), domain) : null;
  const signalUrl = domain ? capwatch.signalUrlForOrder({ serviceId, orderId: orderIdOf(receipt), domain }) : '';
  const out = [
    '## Content Autopilot enrollment record',
    '',
    '```json',
    JSON.stringify({
      enrollmentId: capEnrollmentId,
      serviceId,
      orderId: orderIdOf(receipt),
      domain: domain || null,
      siteName: siteName || null,
      publishRoute,
      priceUSD: tier.priceUSD,
      billing: 'prepaid_30d_term',
      pagesPerCycle: tier.pagesPerCycle,
      status: 'awaiting_install',
      enrolledAt: new Date().toISOString(),
      runMode: 'autonomous monthly cycle (content-autopilot-service CAPWATCH/1.0): pages generated from the dated scan of the enrolled domain, delivered as an install-ready bundle; the customer publishes the files (the one self-serve step, no credentials ever requested); the watcher then re-scans, verifies each page live and issues signed provenance records',
    }, null, 2),
    '```',
    '',
    'Billing is a prepaid 30-day term (MONBILL/1.0): ZeusAI stores no payment mandate and cannot rebill you — renewal is manual by emailed invoice before the term ends, with a 7-day grace period, and content cycles pause if a term is unpaid. To stop, simply do not renew. Pages and reports already delivered stay yours.',
    '',
  ];
  out.push('## Baseline audit', '', ...auditSummaryLines(domain, audit));
  out.push('', '## Your pages this cycle', '');
  if (!domain) {
    out.push('- No domain was supplied with this order, so no pages could be generated. Reply with the exact domain to enroll; no page is ever generated from invented data.');
  } else if (!audit) {
    out.push('- ' + domain + ' has not been scanned yet. The watcher takes the baseline scan first, then generates this cycle\'s pages from that dated scan and emails the bundle. Nothing is generated before the scan exists.');
  } else {
    const built = capwatch.buildPages(audit, { siteName });
    if (!built.pages.length) {
      out.push('- The quality gate held every candidate page for this cycle (each number must trace to the dated scan of ' + domain + '). The watcher retries on the next scan; a held page is never delivered.');
      for (const held of built.held) out.push('- Held: `' + held.path + '` — ' + held.reasons.join(', '));
    } else {
      out.push('Generated from the dated scan of ' + domain + ' (' + String(audit.scannedAt || '').slice(0, 10) + ', score ' + audit.score + '/100). Every figure traces to that scan; the same files are in the deploy bundle on the watcher.', '');
      for (const page of built.pages) {
        out.push('### `' + page.path + '` — ' + page.title, '', '```' + (page.path.endsWith('.txt') ? 'text' : 'html'), page.content, '```', '');
      }
      for (const held of built.held) out.push('- Held by the quality gate: `' + held.path + '` — ' + held.reasons.join(', '));
    }
  }
  out.push(
    '',
    '## How publishing works (your one step)',
    '',
    'ZeusAI never asks for CMS or hosting credentials. Publishing is yours and takes about five minutes:',
    '',
    '1. Upload the page files above to the root of ' + (domain || 'your domain') + ' (the bundle also ships a one-command `deploy.sh`).',
    '2. Signal the install — deploy.sh does it automatically once every page verifies live; or open:',
    '',
    signalUrl ? '   ' + signalUrl : '   (the signal link is issued with the watcher bundle for this order)',
    '',
    '## Verification, provenance and monthly report',
    '',
    '- After the signal, the watcher re-scans ' + (domain || 'your domain') + ' and fetches each page live. A page counts as published only when it returns HTTP 200 with its content marker.',
    '- Each verified page receives an Ed25519-signed, hash-chained provenance record, public at https://zeusai.pro/api/content-autopilot-service/provenance/' + (capEnrollmentId || '<enrollment>') + '.',
    '- Measured gap flips earn Signed Proof-of-Fix Receipts (below). A cycle report email follows each verification run: pages verified, score drift versus the baseline, gaps opened/closed.',
    '- The next monthly cycle generates the next pages from the freshest scan. Whether AI engines cite the pages is not measured and is never claimed.',
    '',
  );
  out.push(...proofOfFixLines(serviceId, receipt, domain, opts));
  out.push('', REFUND_LINE);
  return out.join('\n');
}

function write(serviceId, lines, receipt, opts) {
  const family = familyOf(serviceId);
  if (family === 'audit-monitor') return websiteAuditMonitorReport(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'agency') return agencyBundle(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'dfy') return dfyPack(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'citation') return citationReport(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'hosted-agent') return hostedAgentPack(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'rag-hosted') return ragHostedReport(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'brand-monitor') return brandMonitorReport(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'mcp-credits') return mcpCreditsPack(serviceId, lines || [], receipt || {}, opts || {});
  if (family === 'content-autopilot') return contentAutopilotReport(serviceId, lines || [], receipt || {}, opts || {});
  return null;
}

const FILE_SECTIONS = Object.freeze(Object.assign(
  {},
  ...Object.keys(AUDIT_MONITOR_TIERS).map((id) => ({ [id]: ['Baseline audit', 'Drift versus previous dated scan', 'Alert rules', 'Monitor enrollment record', 'Signed Proof-of-Fix Receipts'] })),
  ...Object.keys(AGENCY_TIERS).map((id) => ({ [id]: ['White-label report bundle', 'Client domains', 'Monitor enrollment record', 'Signed Proof-of-Fix Receipts'] })),
  ...Object.keys(DFY_TIERS).map((id) => ({ [id]: ['Fix checklist', 'Implementation files', 'Verification rescan', 'Signed Proof-of-Fix Receipts'] })),
  ...Object.keys(CITATION_TIERS).map((id) => ({ [id]: ['Tracked queries/topics', 'Four-engine xray', 'Competitor duel', 'Alert rules', 'Alert resolution', 'Signed Proof-of-Fix Receipts'] })),
  ...Object.keys(HOSTED_AGENT_TIERS).map((id) => ({ [id]: ['Runtime workspace config', 'Usage limits', 'Run log', 'Status and next steps'] })),
  ...Object.keys(RAG_HOSTED_TIERS).map((id) => ({ [id]: ['Corpus intake', 'Eval report', 'What repeats each prepaid term'] })),
  ...Object.keys(BRAND_MONITOR_TIERS).map((id) => ({ [id]: ['Brand domains and keywords', 'Typosquat variants checked', 'Presence alerts', 'Method and limits'] })),
  ...Object.keys(MCP_CREDIT_TIERS).map((id) => ({ [id]: ['MCP API Paid Credits — account record', 'Credit costs', 'API usage instructions'] })),
  ...Object.keys(CONTENT_AUTOPILOT_TIERS).map((id) => ({ [id]: ['Content Autopilot enrollment record', 'Baseline audit', 'Your pages this cycle', 'How publishing works', 'Verification, provenance and monthly report', 'Signed Proof-of-Fix Receipts'] })),
));

module.exports = {
  FIX_FILES,
  AUDIT_MONITOR_TIERS,
  AGENCY_TIERS,
  DFY_TIERS,
  CITATION_TIERS,
  HOSTED_AGENT_TIERS,
  RAG_HOSTED_TIERS,
  BRAND_MONITOR_TIERS,
  MCP_CREDIT_TIERS,
  CONTENT_AUTOPILOT_TIERS,
  REFUND_LINE,
  FILE_SECTIONS,
  familyOf,
  write,
  websiteAuditMonitorReport,
  agencyBundle,
  dfyPack,
  citationReport,
  hostedAgentPack,
  ragHostedReport,
  brandMonitorReport,
  mcpCreditsPack,
  contentAutopilotReport,
  proofOfFixLines,
  parseDomains,
  normalizeDomain,
};
