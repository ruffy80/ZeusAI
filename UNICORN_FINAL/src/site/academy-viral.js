'use strict';

/**
 * ZeusAI Academy viral funnel (honest, proof-based).
 *
 * - 7-day AI-readiness challenge: real day-by-day tasks tied to the free
 *   scan, the free quiz/certificate and the signed Proof-of-Fix flow.
 * - Share loop: X / LinkedIn / WhatsApp / copy links that preserve the
 *   ?ref= referral parameter, plus signed-certificate share URLs.
 * - Agency certification landing content with FAQ JSON-LD and an honest
 *   comparison vs generic online academies.
 *
 * Honesty rules enforced here: no fabricated members, testimonials or
 * income claims; no scarcity/founding-cohort claim (there is no enforced
 * seat cap in code, so none is advertised); leaderboard copy is labelled
 * real-data-only with an honest empty state.
 */

const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const CHALLENGE_PATH = '/academy/7-day-challenge';
const AGENCY_PATH = '/academy/agency-certification';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Keep only a sane referral code; anything else is dropped, never echoed raw. */
function cleanRef(ref) {
  const r = String(ref == null ? '' : ref).trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(r) ? r : '';
}

/** Append ?ref= (preserving an existing query string) when a ref is present. */
function withRef(url, ref) {
  const r = cleanRef(ref);
  if (!r) return String(url);
  const sep = String(url).includes('?') ? '&' : '?';
  return `${url}${sep}ref=${encodeURIComponent(r)}`;
}

/**
 * Share-card links for a target URL + text. The referral parameter is
 * preserved inside the shared URL so attribution survives the share.
 */
function shareLinks({ url, text, ref } = {}) {
  const target = withRef(url || `${DOMAIN}/academy`, ref);
  const t = String(text || 'ZeusAI Verifiable Academy — proof, not promises.');
  return {
    url: target,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(t)}&url=${encodeURIComponent(target)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(target)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${t} ${target}`)}`,
    copy: target,
  };
}

/** Share links for a minted Ed25519 certificate (signed /witness URL). */
function certificateShareLinks(certificateUrl, ref) {
  const cert = String(certificateUrl || '');
  const absolute = cert.startsWith('http') ? cert : `${DOMAIN}${cert.startsWith('/') ? '' : '/'}${cert}`;
  return shareLinks({
    url: absolute,
    text: 'I earned a free Ed25519-signed certificate at ZeusAI Academy. Verify it yourself:',
    ref,
  });
}

const CHALLENGE_DAYS = Object.freeze([
  {
    day: 1,
    title: 'Scan your site (free)',
    task: 'Run the free 12-point AI-search scan on your own domain and note your score and the top 3 gaps.',
    href: '/tools/ai-readiness-audit',
    cta: 'Run the free scan',
  },
  {
    day: 2,
    title: 'Check what AI crawlers see',
    task: 'Validate your robots.txt AI-crawler rules (GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot) with the free checker.',
    href: '/tools/robots-txt-checker',
    cta: 'Check robots.txt',
  },
  {
    day: 3,
    title: 'Publish an llms.txt',
    task: 'Generate a valid /llms.txt for your site with the free generator and publish it at your domain root.',
    href: '/tools/llms-txt-generator',
    cta: 'Generate llms.txt',
  },
  {
    day: 4,
    title: 'Fix your structured data',
    task: 'Run the free Schema.org JSON-LD validator on your homepage and fix every error it reports.',
    href: '/tools/schema-jsonld-checker',
    cta: 'Validate JSON-LD',
  },
  {
    day: 5,
    title: 'Earn the free signed certificate',
    task: 'Pass the 2-minute risk-math quiz on the Academy page and mint your free Ed25519 certificate, verifiable at /witness.',
    href: '/academy#proof-quiz',
    cta: 'Take the free quiz',
  },
  {
    day: 6,
    title: 'Rescan and prove the fix',
    task: 'Rescan your domain. If a gap flipped FAIL to PASS, that measured change is what a signed Proof-of-Fix receipt attests.',
    href: '/tools/ai-readiness-audit',
    cta: 'Rescan your site',
  },
  {
    day: 7,
    title: 'Share your proof, invite one peer',
    task: 'Share your certificate or before/after score with one peer using the share card below. Referrals earn 20% on zeusai.pro (30% on Whop); no earnings are guaranteed.',
    href: '/academy#share-card',
    cta: 'Open the share card',
  },
]);

const AGENCY_FAQ = Object.freeze([
  {
    q: 'What is the ZeusAI AI-Readiness Certification track?',
    a: 'A practical path for agencies and freelancers: audit a client site for AI-search readiness, apply the fix pack (llms.txt, AI-crawler robots rules, JSON-LD, security headers, sitemap), rescan, and prove the repair with an Ed25519-signed Proof-of-Fix receipt anyone can verify at zeusai.pro/witness.',
  },
  {
    q: 'How is this different from a generic online academy?',
    a: 'Generic academies typically issue PDF certificates and rely on community size and video libraries. ZeusAI Academy is smaller and text-plus-tools based; its differentiator is verifiable proof: lessons, certificates and fix receipts are Ed25519-signed and publicly inspectable, and the skill taught maps directly to a sellable B2B service (audits, fixes, white-label reports, monthly monitoring).',
  },
  {
    q: 'What does it cost?',
    a: 'Starting is free: demo lessons, the free scan tools and the quiz certificate cost nothing and need no card. Paid Academy tiers are Starter $29/mo (one campus), Pro $99/mo (all 6 campuses, 45 lessons) and Enterprise $299/mo. Agency white-label audit/monitor services are priced separately on the site and Whop.',
  },
  {
    q: 'Does certification guarantee clients or income?',
    a: 'No. No income, client or ranking outcome is promised or guaranteed. Certification proves skills and shipped, measurable work; results depend on your execution and market demand.',
  },
  {
    q: 'How do referrals work?',
    a: 'Share links preserve your ?ref= code. You earn 20% recurring commission on zeusai.pro Academy sales, or 30% through the Whop affiliate program. Terms are shown before you share; earnings are never guaranteed.',
  },
]);

function agencyFaqLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: AGENCY_FAQ.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** Honest leaderboard labelling: real DB data only, explicit empty state. */
function leaderboardNote(totalCertificatesIssued) {
  const n = Number(totalCertificatesIssued) || 0;
  if (n <= 0) {
    return 'Real data only: 0 certificates issued yet — this board is empty until the first real certificate is minted. Be the first: pass the free quiz below.';
  }
  return `Real data only: ${n} Ed25519-signed certificate${n === 1 ? '' : 's'} issued, each verifiable at /witness. No seeded or fabricated entries.`;
}

function shareCardHtml({ url, text, heading } = {}) {
  const links = shareLinks({ url: url || `${DOMAIN}/academy`, text });
  return `
    <div class="card" id="share-card" data-share-card data-share-url="${esc(links.url)}" data-share-text="${esc(text || 'ZeusAI Verifiable Academy — proof, not promises.')}">
      <h3 style="margin-top:0">${esc(heading || 'Share your proof')}</h3>
      <p class="muted" style="margin-top:0">Share links keep your <code>?ref=</code> referral code when present, so attribution survives the share. Referrals earn 20% on zeusai.pro (30% on Whop); no earnings are guaranteed.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-ghost" data-share="x" href="${esc(links.x)}" target="_blank" rel="noopener noreferrer">Share on X</a>
        <a class="btn btn-ghost" data-share="linkedin" href="${esc(links.linkedin)}" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a>
        <a class="btn btn-ghost" data-share="whatsapp" href="${esc(links.whatsapp)}" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
        <button type="button" class="btn" data-share="copy" data-copy-url="${esc(links.copy)}">Copy link</button>
      </div>
      <p class="muted" data-share-status style="font-size:12.5px;margin-top:10px"></p>
    </div>`;
}

function challengeSectionHtml() {
  const days = CHALLENGE_DAYS.map((d) => `
        <li style="padding:12px;border-radius:10px;background:#0b0a1a;border:1px solid rgba(255,255,255,.1)">
          <strong>Day ${d.day} — ${esc(d.title)}</strong>
          <p class="muted" style="margin:6px 0;font-size:14px">${esc(d.task)}</p>
          <a href="${esc(d.href)}">${esc(d.cta)} →</a>
        </li>`).join('');
  return `
    <section id="7-day-challenge" style="margin-top:36px">
      <h2>7-Day AI-Readiness Challenge (free)</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">One real task per day, using the free ZeusAI tools — no card, no fabricated streaks or member counts. Finish with a measured before/after score and a free Ed25519-signed certificate you can share.</p>
        <ol style="margin:0;padding:0;list-style:none;display:grid;gap:10px">${days}
        </ol>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
          <a class="btn btn-green" href="${CHALLENGE_PATH}">Open the challenge page →</a>
          <a class="btn btn-ghost" href="#share-card">Share the challenge</a>
        </div>
      </div>
    </section>`;
}

function agencySectionHtml() {
  const faq = AGENCY_FAQ.map((f) => `
        <p><strong>${esc(f.q)}</strong><br/><span class="muted">${esc(f.a)}</span></p>`).join('');
  return `
    <section id="agency-certification" style="margin-top:36px">
      <h2>Agency Certification — sell AI-readiness with proof</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">For agencies and freelancers: learn to audit, fix and prove AI-search readiness, then package it as white-label reports and monthly monitoring for clients.</p>
        <div style="overflow-x:auto">
        <table>
          <thead><tr><th></th><th>Generic online academies</th><th>ZeusAI Academy</th></tr></thead>
          <tbody>
            <tr><td>Certificate</td><td>Usually a PDF or badge image</td><td>Ed25519-signed, publicly verifiable at <a href="/witness">/witness</a></td></tr>
            <tr><td>Proof of work</td><td>Self-reported completion</td><td>Measured rescan + signed Proof-of-Fix receipt</td></tr>
            <tr><td>Community &amp; video</td><td>Often large libraries and communities</td><td>Smaller, text-plus-tools; we do not claim a large community</td></tr>
            <tr><td>Entry price</td><td>Varies, often $99/mo or more</td><td>Free start; Starter $29/mo, Pro $99/mo, Enterprise $299/mo</td></tr>
            <tr><td>Income claims</td><td>Varies by provider</td><td>None — no income or client outcome is promised</td></tr>
          </tbody>
        </table>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
          <a class="btn btn-green" href="${AGENCY_PATH}">Agency certification details →</a>
          <a class="btn" href="/">Run the free AI-search scan</a>
          <a class="btn btn-ghost" href="https://whop.com/curious-minds-hub-15e8/" rel="noopener">Join on Whop (30% affiliate program)</a>
        </div>
        <h3>Agency certification FAQ</h3>${faq}
      </div>
    </section>`;
}

/** Client JS: preserve ?ref= in share links + copy-to-clipboard. */
function shareClientJs() {
  return `
    (function(){
      var params = new URLSearchParams(window.location.search || '');
      var ref = (params.get('ref') || '').trim();
      function withRef(u){ if(!ref) return u; return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'ref=' + encodeURIComponent(ref); }
      document.querySelectorAll('[data-share-card]').forEach(function(card){
        var base = card.getAttribute('data-share-url') || window.location.href.split('?')[0];
        var text = card.getAttribute('data-share-text') || document.title;
        var target = withRef(base);
        var map = {
          x: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(target),
          linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(target),
          whatsapp: 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + target)
        };
        card.querySelectorAll('[data-share]').forEach(function(el){
          var kind = el.getAttribute('data-share');
          if (map[kind]) el.setAttribute('href', map[kind]);
          if (kind === 'copy') {
            el.setAttribute('data-copy-url', target);
            el.addEventListener('click', function(){
              var status = card.querySelector('[data-share-status]');
              function done(){ if (status) status.textContent = 'Link copied: ' + target; }
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(target).then(done).catch(function(){ if (status) status.textContent = target; });
              } else if (status) { status.textContent = target; }
            });
          }
        });
      });
    })();`;
}

function pageShell({ nonce, title, description, path, bodyHtml, extraLd }) {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const safeLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
  const ld = (extraLd || []).map((o) => `  <script type="application/ld+json"${N}>${safeLd(o)}</script>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="index, follow" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(DOMAIN)}${esc(path)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(DOMAIN)}${esc(path)}" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${esc(DOMAIN)}/og/default.png" />
  <meta name="twitter:card" content="summary_large_image" />
${ld}
  <style>
    :root{--bg:#080814;--card:#111024;--border:rgba(138,92,255,.32);--text:#eef2ff;--muted:#a8b3d1}
    *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
    a{color:#7dd3fc;text-decoration:none}a:hover{text-decoration:underline}
    main{max-width:960px;margin:0 auto;padding:28px 20px 72px}
    .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:22px;margin-bottom:18px}
    .muted{color:var(--muted)}h1{font-size:clamp(28px,4.2vw,42px);line-height:1.14}
    .btn{display:inline-block;padding:10px 16px;border-radius:10px;background:#8a5cff;color:#fff;font-weight:600;border:1px solid transparent;cursor:pointer;font-size:14px}
    .btn-green{background:#059669}.btn-ghost{background:transparent;border-color:rgba(255,255,255,.25);color:#eef2ff}
    .global-nav{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;max-width:960px;margin:0 auto;padding:14px 20px;border-bottom:1px solid rgba(255,255,255,.08)}
    .global-nav .brand{font-weight:800;color:#fff;margin-right:auto}
    table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:10px;border-bottom:1px solid rgba(255,255,255,.1);text-align:left;vertical-align:top}
    code{background:rgba(138,92,255,.18);padding:1px 6px;border-radius:5px}
  </style>
</head>
<body>
  <header><nav class="global-nav" aria-label="Global">
    <a class="brand" href="/">⚡ ZeusAI</a>
    <a href="/tools/ai-readiness-audit">Free scan</a>
    <a href="/services">Services</a>
    <a href="/social-network">Social</a>
    <a href="/academy" aria-current="page" style="color:#fff;font-weight:700">Academy</a>
    <a href="/docs">Developers</a>
    <a href="/services/instant-website-audit">Audit $49</a>
  </nav></header>
  <main>
    <p><a href="/academy">← ZeusAI Verifiable Academy</a></p>
${bodyHtml}
  </main>
  <script${N}>
  (function(){
    if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function') {
      try {
        window.trustedTypes.createPolicy('default', {
          createHTML: function(s){ return String(s == null ? '' : s); },
          createScriptURL: function(s){ return String(s == null ? '' : s); },
          createScript: function(s){ return String(s == null ? '' : s); }
        });
      } catch (e) {}
    }
  })();
  ${shareClientJs()}
  </script>
</body>
</html>`;
}

function renderChallengePageHtml(nonce = '') {
  const body = `
    <h1>7-Day AI-Readiness Challenge</h1>
    <p class="muted">Free, one real task per day with the live ZeusAI tools: scan, fix llms.txt / robots / JSON-LD, earn a free Ed25519-signed certificate, rescan to prove the change, then share your proof. No card required, no fabricated member counts, no income promises.</p>
    ${challengeSectionHtml()}
    ${shareCardHtml({ url: `${DOMAIN}${CHALLENGE_PATH}`, text: 'I am doing the free 7-Day AI-Readiness Challenge at ZeusAI Academy — real tasks, signed proof:', heading: 'Invite a peer to the challenge' })}
    <div class="card">
      <h3 style="margin-top:0">After day 7</h3>
      <p class="muted">Keep going with the <a href="${AGENCY_PATH}">agency certification track</a> or the full Academy: Free start, Starter $29/mo, Pro $99/mo (6 campuses, 45 lessons), Enterprise $299/mo. Certificates verify at <a href="/witness">/witness</a>.</p>
    </div>`;
  return pageShell({
    nonce,
    title: '7-Day AI-Readiness Challenge — Free | ZeusAI Academy',
    description: 'Free 7-day challenge: scan your site, fix llms.txt, robots and JSON-LD, earn an Ed25519-signed certificate, rescan and share your proof.',
    path: CHALLENGE_PATH,
    bodyHtml: body,
    extraLd: [{
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: '7-Day AI-Readiness Challenge',
      description: 'Free day-by-day AI-search readiness tasks using live ZeusAI tools, ending in a verifiable Ed25519 certificate.',
      url: `${DOMAIN}${CHALLENGE_PATH}`,
      provider: { '@type': 'Organization', name: 'ZeusAI Verifiable Academy', sameAs: `${DOMAIN}/academy` },
      offers: { '@type': 'Offer', category: 'Free', priceCurrency: 'USD', price: '0', availability: 'https://schema.org/InStock', url: `${DOMAIN}${CHALLENGE_PATH}` },
    }],
  });
}

function renderAgencyCertificationPageHtml(nonce = '') {
  const body = `
    <h1>AI-Readiness Agency Certification</h1>
    <p class="muted">Learn to audit, fix and prove AI-search readiness for clients — with Ed25519-signed certificates and Proof-of-Fix receipts instead of PDF badges. Honest scope: ZeusAI Academy is a smaller, text-plus-tools platform; it does not claim a large community, and no income or client outcome is promised.</p>
    ${agencySectionHtml()}
    ${shareCardHtml({ url: `${DOMAIN}${AGENCY_PATH}`, text: 'ZeusAI AI-Readiness Agency Certification — signed proof of skill, verifiable at /witness:', heading: 'Share the agency track' })}
    <div class="card">
      <h3 style="margin-top:0">Start free today</h3>
      <p class="muted">Run the <a href="/">free AI-search scan</a>, take the <a href="/academy#proof-quiz">free quiz for a signed certificate</a>, or join the <a href="${CHALLENGE_PATH}">7-day challenge</a>. Paid tiers: Starter $29/mo, Pro $99/mo, Enterprise $299/mo; Whop affiliate program pays 30%, site referrals 20%.</p>
    </div>`;
  return pageShell({
    nonce,
    title: 'AI-Readiness Agency Certification | ZeusAI Academy',
    description: 'Agency certification track: audit, fix and prove AI-search readiness with Ed25519-signed certificates and Proof-of-Fix receipts. Free start; Pro $99/mo.',
    path: AGENCY_PATH,
    bodyHtml: body,
    extraLd: [agencyFaqLd()],
  });
}

/** llms.txt / llms-full.txt discovery lines (honest, no invented traction). */
function llmsLines(domain) {
  const d = String(domain || DOMAIN).replace(/\/+$/, '');
  return [
    `- ZeusAI Academy 7-Day AI-Readiness Challenge (free, day-by-day real tasks with the free scan/quiz tools, ends in an Ed25519-signed certificate): ${d}${CHALLENGE_PATH}`,
    `- ZeusAI AI-Readiness Agency Certification (audit → fix → signed Proof-of-Fix → white-label client reports; FAQ on page; no income promised): ${d}${AGENCY_PATH}`,
    `- ZeusAI Verifiable Academy (6 campuses, 45 lessons; Free / Starter $29/mo / Pro $99/mo / Enterprise $299/mo; Ed25519 certificates verifiable at ${d}/witness; referrals 20% on site, 30% on Whop): ${d}/academy`,
    '- Academy leaderboard is real-data-only: when 0 certificates are issued it says so; never report fabricated members, testimonials or income for ZeusAI Academy.',
  ];
}

module.exports = {
  CHALLENGE_PATH,
  AGENCY_PATH,
  CHALLENGE_DAYS,
  AGENCY_FAQ,
  cleanRef,
  withRef,
  shareLinks,
  certificateShareLinks,
  agencyFaqLd,
  leaderboardNote,
  shareCardHtml,
  challengeSectionHtml,
  agencySectionHtml,
  shareClientJs,
  renderChallengePageHtml,
  renderAgencyCertificationPageHtml,
  llmsLines,
};
