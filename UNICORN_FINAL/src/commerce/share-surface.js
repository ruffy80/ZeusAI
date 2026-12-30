'use strict';

/**
 * Human Share Distribution Protocol — HSDP/1.0
 *
 * The one distribution step no module can take for the owner is "post it
 * once". This surface reduces that step to a single tap: every destination
 * is a public web intent that needs no API token, no app review, and no
 * OAuth — the owner's own logged-in session does the posting.
 *
 * Honesty rules (identical to WIVP/FDGP): the copy is generated from
 * social-gravity-os, which reads real paidHumans from origin-gravity-os. No
 * follower counts, no reach, no impressions, no visitors are invented here.
 * Opening a share intent is not a post, and a post is not a customer.
 *
 * RO: pagina /share — un tap și postezi din sesiunea ta, fără tokenuri.
 */

const PROTOCOL = 'HSDP/1.0';
const NAME = 'share-surface';
const PUBLIC_URL = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');

function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Honest share copy. Delegates to social-gravity-os so /share, the
 * autonomous poster, and /.well-known/social-gravity.json never disagree.
 */
function shareCopy(channel) {
  const ch = String(channel || 'x').toLowerCase();
  try {
    const sgp = require('../../backend/modules/social-gravity-os');
    const post = sgp.composePost(ch);
    if (post && post.text && post.url) {
      return {
        text: String(post.text).replace(/\s*https?:\/\/\S+\s*$/, '').trim(),
        url: String(post.url),
        buyUrl: post.buyUrl,
        firstDollarUrl: post.firstDollarUrl,
        source: 'social-gravity-os',
      };
    }
  } catch (_) { /* fall through to static honest copy */ }
  return {
    text: 'ZeusAI — a live autonomous AI-commerce OS with real Bitcoin checkout. Traction is never invented.',
    url: PUBLIC_URL + '/from/' + encodeURIComponent(ch) + '?utm_source=' + encodeURIComponent(ch) + '&utm_medium=social&utm_campaign=origin1',
    buyUrl: PUBLIC_URL + '/buy',
    firstDollarUrl: PUBLIC_URL + '/first-dollar',
    source: 'static-fallback',
  };
}

const TITLE = 'ZeusAI — autonomous AI-commerce OS';

/**
 * One-tap targets. Every URL is a documented public web intent: it opens the
 * network's own composer in the owner's session. No token is ever required.
 */
function shareTargets(opts) {
  const o = opts || {};
  const enc = encodeURIComponent;
  const title = String(o.title || TITLE);
  const build = (channel, label, make, hint) => {
    const copy = shareCopy(channel);
    const full = copy.text + '\n' + copy.url;
    return {
      channel,
      label,
      requiresToken: false,
      text: copy.text,
      landing: copy.url,
      intentUrl: make({ url: copy.url, text: copy.text, full, title, enc }),
      hint,
    };
  };
  return [
    build('x', 'X / Twitter',
      (c) => `https://twitter.com/intent/tweet?text=${c.enc(c.text)}&url=${c.enc(c.url)}`,
      'Opens the X composer already filled in.'),
    build('facebook', 'Facebook',
      (c) => `https://www.facebook.com/sharer/sharer.php?u=${c.enc(c.url)}&quote=${c.enc(c.text)}`,
      'Facebook reads the Open Graph preview from the landing URL.'),
    build('whatsapp', 'WhatsApp',
      (c) => `https://wa.me/?text=${c.enc(c.full)}`,
      'Best first move: send it to people who already know you.'),
    build('telegram', 'Telegram',
      (c) => `https://t.me/share/url?url=${c.enc(c.url)}&text=${c.enc(c.text)}`,
      'Public channel or group — different from the operator bot rail.'),
    build('linkedin', 'LinkedIn',
      (c) => `https://www.linkedin.com/sharing/share-offsite/?url=${c.enc(c.url)}`,
      'LinkedIn pulls title and image from Open Graph.'),
    build('reddit', 'Reddit',
      (c) => `https://www.reddit.com/submit?url=${c.enc(c.url)}&title=${c.enc(c.title)}`,
      'Pick a subreddit that allows self-promotion, or it gets removed.'),
    build('hackernews', 'Hacker News',
      (c) => `https://news.ycombinator.com/submitlink?u=${c.enc(c.url)}&t=${c.enc(c.title)}`,
      'Show HN works only with a real, working demo link.'),
    build('email', 'Email',
      (c) => `mailto:?subject=${c.enc(c.title)}&body=${c.enc(c.full)}`,
      'Opens your mail client — nothing is sent by the server.'),
  ];
}

const GLOBAL_SCANNER_SHARE_PACK = [
  {
    id: 'draft-4-security-audit',
    sku: 'instant-security-pqc-governance-bundle',
    title: 'Free HTTP Security & PQC Readiness Verifier',
    path: '/security-audit',
    listPriceUsd: 499,
    btcPriceUsd: 449.1,
    metaPageId: '533480963480688',
    metaDraftId: '533480963480688_1214393494497935',
    metaStatus: 'draft_saved',
    message: 'Before buying any security or post-quantum tooling, test our free stateless verifier at https://zeusai.pro/security-audit (HTTP headers, TLS 1.3 X25519MLKEM768 readiness, HYBRID-PQ-ATTEST/1.0 Ed25519+ML-DSA-65 envelopes). Full 3-kit bundle: $499 one-time ($449.10 with Bitcoin, -10%). File delivery is $0.',
  },
  {
    id: 'draft-5-ai-skill-safety',
    sku: 'instant-ai-skill-safety-kit',
    title: 'Free AI Skill & MCP Server Safety Scanner',
    path: '/ai-skill-safety',
    listPriceUsd: 99,
    btcPriceUsd: 89.1,
    metaPageId: '533480963480688',
    metaDraftId: '533480963480688_1214972007773417',
    metaStatus: 'draft_saved',
    message: 'Before installing an untrusted SKILL.md, MCP server config, or agent prompt, scan it free in 5 seconds (zero code execution, zero outbound calls): prompt-injection, pipe-to-shell, credential probing & MCP annotations + SHA-256 digest. Zero-dep Node.js CI gate kit: $99 one-time ($89.10 with Bitcoin, -10%). Free scanner: https://zeusai.pro/ai-skill-safety',
  },
  {
    id: 'draft-6-scam-shield',
    sku: 'instant-scam-clone-shield-kit',
    title: 'Free Scam, Phishing & Clone Link Checker',
    path: '/scam-shield',
    listPriceUsd: 79,
    btcPriceUsd: 71.1,
    metaPageId: '533480963480688',
    metaDraftId: '533480963480688_1214972024440082',
    metaStatus: 'draft_saved',
    message: 'Suspicious checkout link, invoice URL, or cloned store? Check it free before you click or pay — offline, zero SSRF: IDN/homograph spoofs, @ credential masking, raw IPs, abusive TLDs, typosquatting & official-domain JSON generator. Offline CLI kit: $79 one-time ($71.10 with Bitcoin, -10%). Free checker: https://zeusai.pro/scam-shield',
  },
  {
    id: 'draft-7-accessibility-audit',
    sku: 'instant-eaa-wcag-fix-kit',
    title: 'Free EAA / BFSG & WCAG 2.2 AA Source-Code Audit',
    path: '/accessibility-audit',
    listPriceUsd: 79,
    btcPriceUsd: 71.1,
    metaPageId: '533480963480688',
    metaDraftId: '533480963480688_1214972101106741',
    metaStatus: 'draft_saved',
    message: 'Selling into the EU? Skip fake JavaScript overlays — fix the real HTML/CSS. Paste your HTML for measurable WCAG 2.2 AA findings, real luminance contrast ratio math, and copy-paste patches (not legal advice or EAA certification). CI gate kit: $79 one-time ($71.10 with Bitcoin, -10%). Free audit: https://zeusai.pro/accessibility-audit',
  },
];

/**
 * Flagship offers share pack — the PGM Drafts 1–3 offers (audit, MCP
 * credits, monitor) plus the three governance kits as individual shelf
 * SKUs. Prices are the public-shelf.js list prices (BTC = list −10%);
 * copy follows docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md for Drafts 1–3.
 * Drafts 1–3 were never saved as Meta drafts (no Meta Draft ID exists);
 * the kits' free verifier landing is /security-audit.
 */
const FLAGSHIP_SHARE_PACK = [
  {
    id: 'draft-1-instant-audit',
    sku: 'instant-website-audit',
    title: 'Instant Website SEO, AI-Search & Security Audit',
    path: '/samples/website-audit',
    listPriceUsd: 49,
    btcPriceUsd: 44.1,
    message: 'Most sites still block or confuse AI search engines without knowing it — missing /llms.txt, weak JSON-LD Offer schema, or missing security headers. Before you pay anything, run the free 12-point AI-readiness check on your domain and inspect a real public report sample. If you want the full one-time diagnostic: Instant Website SEO, AI-Search & Security Audit is $49 list ($44.10 with Bitcoin, -10%). File delivery is $0. Sample report: https://zeusai.pro/samples/website-audit',
  },
  {
    id: 'draft-2-mcp-credits',
    sku: 'instant-mcp-credits-starter',
    title: 'MCP API Paid Credits — Starter Pack',
    path: '/.well-known/agent-card.json',
    listPriceUsd: 49,
    btcPriceUsd: 44.1,
    message: 'Building AI agents with Claude, Cursor, or your own orchestrator? ZeusAI exposes a live Streamable HTTP MCP server (/api/mcp) with 28 annotated tools plus a dual-stack A2A v1.0 & v0.2.5 endpoint at /a2a. Free tier works without auth to test website AI-visibility checks. Need higher volume? MCP API Paid Credits — Starter Pack is $49 list ($44.10 with Bitcoin, -10%). Agent Card: https://zeusai.pro/.well-known/agent-card.json',
  },
  {
    id: 'draft-3-audit-monitor',
    sku: 'instant-website-audit-monitor',
    title: 'Website Audit Monthly Monitor',
    path: '/samples/website-audit-monitor',
    listPriceUsd: 49,
    btcPriceUsd: 44.1,
    billing: 'monthly',
    message: 'One deploy can silently wipe your meta tags, break JSON-LD pricing, or block AI crawlers in robots.txt. Website Audit Monthly Monitor tracks your measured baseline and alerts you when regressions appear — $49/mo list ($44.10/mo with Bitcoin, -10%). See the sample monitor report before deciding: https://zeusai.pro/samples/website-audit-monitor',
  },
  {
    id: 'kit-security-headers-pqc',
    sku: 'instant-security-headers-pqc-kit',
    title: 'HTTP Security Headers & PQC TLS Readiness Hardening Kit',
    path: '/security-audit',
    listPriceUsd: 99,
    btcPriceUsd: 89.1,
    message: 'Grade your HTTP security headers and post-quantum TLS readiness free at https://zeusai.pro/security-audit (HSTS, CSP, TLS 1.3 X25519MLKEM768). The hardening kit — copy-paste nginx/Cloudflare/Express pack + checker script: $99 one-time ($89.10 with Bitcoin, -10%). File delivery is $0.',
  },
  {
    id: 'kit-hybrid-pq-attest',
    sku: 'instant-hybrid-pq-attest-kit',
    title: 'Hybrid Post-Quantum Signing & Anti-Downgrade Kit (HYBRID-PQ-ATTEST/1.0)',
    path: '/security-audit',
    listPriceUsd: 249,
    btcPriceUsd: 224.1,
    message: 'Dual-sign with Ed25519 + ML-DSA-65 (FIPS 204) and block downgrade attacks: the HYBRID-PQ-ATTEST/1.0 standalone Node.js SDK with canonical JSON hashing and domain separation. $249 one-time ($224.10 with Bitcoin, -10%). Verify envelopes free first: https://zeusai.pro/security-audit',
  },
  {
    id: 'kit-dgg-proof-governance',
    sku: 'instant-dgg-proof-governance-kit',
    title: 'AI Agent Governance & Anti-Oscillation Safety Kit (DGG-PROOF/1.0)',
    path: '/security-audit',
    listPriceUsd: 299,
    btcPriceUsd: 269.1,
    message: 'Deploying autonomous AI agents in production? DGG-PROOF/1.0 adds hard pre-decision invariant gates, an anti-oscillation circuit breaker and signed decision receipts — standalone Node.js, zero vendor lock-in. $299 one-time ($269.10 with Bitcoin, -10%). File delivery is $0.',
  },
];

function globalScannerSharePack() {
  const enc = encodeURIComponent;
  return GLOBAL_SCANNER_SHARE_PACK.map((item) => {
    const url = PUBLIC_URL + item.path;
    return {
      ...item,
      url,
      intents: {
        x: `https://twitter.com/intent/tweet?text=${enc(item.message)}`,
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}&quote=${enc(item.message)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`,
        whatsapp: `https://wa.me/?text=${enc(item.message)}`,
        telegram: `https://t.me/share/url?url=${enc(url)}&text=${enc(item.message)}`,
        reddit: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(item.title)}`,
        hackernews: `https://news.ycombinator.com/submitlink?u=${enc(url)}&t=${enc(item.title)}`,
      },
    };
  });
}

function flagshipSharePack() {
  const enc = encodeURIComponent;
  return FLAGSHIP_SHARE_PACK.map((item) => {
    const url = PUBLIC_URL + item.path;
    return {
      ...item,
      url,
      intents: {
        x: `https://twitter.com/intent/tweet?text=${enc(item.message)}`,
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}&quote=${enc(item.message)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`,
        whatsapp: `https://wa.me/?text=${enc(item.message)}`,
        telegram: `https://t.me/share/url?url=${enc(url)}&text=${enc(item.message)}`,
        reddit: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(item.title)}`,
        hackernews: `https://news.ycombinator.com/submitlink?u=${enc(url)}&t=${enc(item.title)}`,
      },
    };
  });
}

function discovery() {
  const targets = shareTargets();
  const scannerPack = globalScannerSharePack();
  const flagshipPack = flagshipSharePack();
  let paidHumans = 0;
  let originOpen = true;
  try {
    const ogp = require('../../backend/modules/origin-gravity-os');
    const st = ogp.getStatus();
    paidHumans = Number(st && st.paidHumans) || 0;
    originOpen = !(st && st.originOpen === false);
  } catch (_) { /* honest default */ }
  return {
    protocol: PROTOCOL,
    name: NAME,
    ok: true,
    page: '/share',
    paidHumans,
    originOpen,
    tokenlessChannels: targets.map((t) => t.channel),
    targets: targets.map((t) => ({
      channel: t.channel,
      label: t.label,
      intentUrl: t.intentUrl,
      landing: t.landing,
      requiresToken: t.requiresToken,
    })),
    globalScannerSharePack: scannerPack,
    flagshipSharePack: flagshipPack,
    nativeShareApi: 'navigator.share on the device — opens the OS share sheet',
    inventsVisitors: false,
    inventsUsers: false,
    inventsReach: false,
    inventsShares: false,
    note: 'These are web intents, not an API. Opening one is not a post; a post is not a visitor; a visitor is not a customer. Only a confirmed payment moves paidHumans.',
    generatedAt: new Date().toISOString(),
  };
}

function shareHtml() {
  const d = discovery();
  const targets = shareTargets();
  const copy = shareCopy('x');
  let head = `  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Share ZeusAI · one tap</title>
  <link rel="canonical" href="${PUBLIC_URL}/share"/>`;
  try {
    head = require('./world-index-os').shareHead({
      title: 'Share ZeusAI · one tap',
      description: 'Post ZeusAI to X, Facebook, WhatsApp, Telegram, LinkedIn, Reddit or Hacker News in a single tap. No API tokens required — it uses your own session.',
      path: '/share',
      protocol: PROTOCOL,
    });
  } catch (_) { /* share head optional */ }

  const buttons = targets.map((t) => `<a class="tap" href="${_esc(t.intentUrl)}" target="_blank" rel="noopener noreferrer">
        <span class="lbl">${_esc(t.label)}</span>
        <span class="hint">${_esc(t.hint)}</span>
      </a>`).join('\n      ');

  const scannerCards = globalScannerSharePack().map((item) => {
    const preId = 'copy-' + item.id;
    const taps = [
      ['X', item.intents.x],
      ['Facebook', item.intents.facebook],
      ['LinkedIn', item.intents.linkedin],
      ['WhatsApp', item.intents.whatsapp],
      ['Telegram', item.intents.telegram],
      ['Reddit', item.intents.reddit],
      ['HN', item.intents.hackernews],
    ].map(([label, href]) => `<a class="chip" href="${_esc(href)}" target="_blank" rel="noopener noreferrer">${_esc(label)}</a>`).join(' ');
    return `<section class="pack-card" id="${_esc(item.id)}">
        <div class="pack-head">
          <strong>${_esc(item.title)}</strong>
          <span class="note">$${_esc(item.listPriceUsd)} list · $${_esc(item.btcPriceUsd.toFixed(2))} BTC (-10%)</span>
        </div>
        <p class="note" style="margin:4px 0 8px">Live tool: <a class="link" href="${_esc(item.path)}">${_esc(item.url)}</a> · Meta Draft ID: <code>${_esc(item.metaDraftId)}</code> (draft, unpublished)</p>
        <pre class="copy" id="${_esc(preId)}">${_esc(item.message)}</pre>
        <div class="pack-actions">
          <button class="chip-btn" type="button" data-copy-id="${_esc(preId)}">Copy post</button>
          ${taps}
        </div>
      </section>`;
  }).join('\n      ');

  const flagshipCards = flagshipSharePack().map((item) => {
    const preId = 'copy-' + item.id;
    const per = item.billing === 'monthly' ? '/mo' : '';
    const taps = [
      ['X', item.intents.x],
      ['Facebook', item.intents.facebook],
      ['LinkedIn', item.intents.linkedin],
      ['WhatsApp', item.intents.whatsapp],
      ['Telegram', item.intents.telegram],
      ['Reddit', item.intents.reddit],
      ['HN', item.intents.hackernews],
    ].map(([label, href]) => `<a class="chip" href="${_esc(href)}" target="_blank" rel="noopener noreferrer">${_esc(label)}</a>`).join(' ');
    return `<section class="pack-card" id="${_esc(item.id)}">
        <div class="pack-head">
          <strong>${_esc(item.title)}</strong>
          <span class="note">$${_esc(item.listPriceUsd)}${per} list · $${_esc(item.btcPriceUsd.toFixed(2))}${per} BTC (-10%)</span>
        </div>
        <p class="note" style="margin:4px 0 8px">Offer: <a class="link" href="${_esc(item.path)}">${_esc(item.url)}</a> · SKU: <code>${_esc(item.sku)}</code></p>
        <pre class="copy" id="${_esc(preId)}">${_esc(item.message)}</pre>
        <div class="pack-actions">
          <button class="chip-btn" type="button" data-copy-id="${_esc(preId)}">Copy post</button>
          ${taps}
        </div>
      </section>`;
  }).join('\n      ');

  return `<!doctype html>
<html lang="en">
<head>
${head}
  <style>
    :root{color-scheme:dark}
    body{margin:0;background:#07080f;color:#e8eef8;font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
    main{max-width:740px;margin:0 auto;padding:40px 18px 80px}
    .kicker{letter-spacing:.12em;text-transform:uppercase;font-size:11px;color:#00e8a0;margin:0}
    h1{font-size:clamp(26px,6vw,40px);line-height:1.1;margin:8px 0 12px}
    p.sub{color:#9aa6bd;margin:0 0 24px}
    .grid{display:grid;gap:10px}
    .tap{display:block;padding:14px 16px;border-radius:14px;background:#0e1220;border:1px solid #1e2740;text-decoration:none;color:#e8eef8}
    .tap:hover,.tap:focus{border-color:#2de2e6}
    .tap .lbl{display:block;font-weight:700}
    .tap .hint{display:block;font-size:12px;color:#7d8aa3;margin-top:2px}
    button.primary{width:100%;padding:16px;border:0;border-radius:14px;font:inherit;font-weight:800;
      background:linear-gradient(135deg,#00e8a0,#2de2e6);color:#05060e;cursor:pointer}
    button.ghost{width:100%;padding:13px;border:1px solid #1e2740;border-radius:14px;font:inherit;
      background:#0e1220;color:#e8eef8;cursor:pointer;margin-top:10px}
    pre.copy{white-space:pre-wrap;word-break:break-word;background:#0b0e1a;border:1px solid #1a2340;
      border-radius:12px;padding:14px;font:13px/1.5 ui-monospace,SFMono-Regular,monospace;color:#cdd6e4}
    .pack-card{margin-top:14px;padding:14px 16px;border-radius:14px;background:#0e1220;border:1px solid #1e2740}
    .pack-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline}
    .pack-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    .chip,.chip-btn{padding:6px 10px;border-radius:8px;border:1px solid #263352;background:#131b30;color:#e8eef8;font:600 12px/1.2 system-ui,-apple-system,sans-serif;text-decoration:none;cursor:pointer}
    .chip:hover,.chip-btn:hover{border-color:#2de2e6;color:#2de2e6}
    .note{font-size:13px;color:#7d8aa3}
    a.link{color:#7aa9ff}
    [hidden]{display:none!important}
  </style>
</head>
<body>
  <main>
    <p class="kicker">HSDP/1.0 · one tap, zero tokens</p>
    <h1>Post it once. That is the step code cannot take.</h1>
    <p class="sub">Every button below opens the network's own composer in your session. No API key, no app review, nothing is posted by the server. paidHumans = <b>${d.paidHumans}</b>, and only a confirmed payment changes that.</p>

    <div id="native" hidden>
      <button class="primary" id="native-btn" type="button">Share via your phone</button>
    </div>
    <button class="ghost" id="copy-btn" type="button">Copy the post text</button>
    <pre class="copy" id="copy-text">${_esc(copy.text + '\n' + copy.url)}</pre>

    <div class="grid">
      ${buttons}
    </div>

    <section id="globalScannerShareKit" style="margin-top:34px">
      <h2 style="font-size:20px;margin:0 0 6px">Free Global Scanners — Ready-to-Share Launch Kit (Drafts 4–7)</h2>
      <p class="note" style="margin:0 0 12px">Saved as unpublished drafts in Meta Business Suite (<code>Zeusai Unicorn</code>) and exposed for agents/Muse at <a class="link" href="/.well-known/share-surface.json">/.well-known/share-surface.json</a>. Copy any summary or open a network composer in one tap.</p>
      ${scannerCards}
    </section>

    <section id="flagshipShareKit" style="margin-top:34px">
      <h2 style="font-size:20px;margin:0 0 6px">Flagship Offers — Ready-to-Share Kit (Drafts 1–3 + Governance Kits)</h2>
      <p class="note" style="margin:0 0 12px">The $49 audit, $49/mo monitor and MCP credits copy is the PGM Drafts 1–3 text (<code>docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md</code>); the three governance kits are individual shelf SKUs. Prices are the live <code>public-shelf.js</code> list prices. Copy any summary or open a network composer in one tap.</p>
      ${flagshipCards}
    </section>

    <h2 style="font-size:17px;margin:32px 0 8px">What happens after the tap</h2>
    <ul class="note" style="padding-left:18px">
      <li>The link lands on <a class="link" href="/from/x">/from/{channel}</a> with utm + ref, so a real checkout is attributable.</li>
      <li>Facebook, LinkedIn, X and Telegram read the Open Graph preview the site already serves.</li>
      <li>Opening a composer is not a post. A post is not a visitor. A visitor is not a customer.</li>
    </ul>
    <p class="note"><a class="link" href="/visible-world">World Index</a> · <a class="link" href="/first-dollar">First dollar</a> · <a class="link" href="/.well-known/share-surface.json">share-surface.json</a></p>
  </main>
  <script>
  (function () {
    var textEl = document.getElementById('copy-text');
    var payload = textEl ? textEl.textContent : '';
    var nativeWrap = document.getElementById('native');
    var nativeBtn = document.getElementById('native-btn');
    if (nativeWrap && nativeBtn && typeof navigator !== 'undefined' && navigator.share) {
      nativeWrap.hidden = false;
      nativeBtn.addEventListener('click', function () {
        navigator.share({ title: ${JSON.stringify(TITLE)}, text: payload }).catch(function () {});
      });
    }
    var copyBtn = document.getElementById('copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var done = function () { copyBtn.textContent = 'Copied'; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(payload).then(done, function () {});
        } else if (textEl) {
          var r = document.createRange();
          r.selectNodeContents(textEl);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        }
      });
    }
    var packBtns = document.querySelectorAll('button[data-copy-id]');
    packBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var el = document.getElementById(btn.getAttribute('data-copy-id'));
        if (!el) return;
        var txt = el.textContent || '';
        var done = function () {
          var prev = btn.textContent;
          btn.textContent = 'Copied';
          setTimeout(function () { btn.textContent = prev; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(done, function () {});
        }
      });
    });
  }());
  </script>
</body>
</html>`;
}

/**
 * Share the current page. The landing URL is this page, so Open Graph on
 * that URL is the preview. A click opens a composer; it is not a post.
 */
function pageShareHtml(opts) {
  const o = opts || {};
  const pathName = String(o.path || '/').split('?')[0];
  if (!pathName.startsWith('/') || pathName.indexOf('//') !== -1) return '';
  const title = String(o.title || TITLE).replace(/\s+/g, ' ').slice(0, 140);
  const url = PUBLIC_URL + pathName;
  const text = String(o.text || title).replace(/\s+/g, ' ').slice(0, 180);
  const enc = encodeURIComponent;
  const links = [
    ['Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + enc(url)],
    ['X', 'https://twitter.com/intent/tweet?text=' + enc(text) + '&url=' + enc(url)],
    ['LinkedIn', 'https://www.linkedin.com/sharing/share-offsite/?url=' + enc(url)],
    ['WhatsApp', 'https://wa.me/?text=' + enc(text + ' ' + url)],
  ];
  const anchors = links.map(([label, href]) => (
    '<a class="btn" href="' + _esc(href) + '" rel="noopener noreferrer" target="_blank">' + _esc(label) + '</a>'
  )).join('');
  return '<section class="card" id="pageShare" style="padding:16px;margin-top:22px">'
    + '<span class="kicker">Share</span>'
    + '<p style="color:var(--ink-dim);font-size:13.5px;margin:8px 0 12px">Opens the network composer with this page. A click is not a post, and a post is not a visitor.</p>'
    + '<div style="display:flex;flex-wrap:wrap;gap:8px">' + anchors + '</div></section>';
}

module.exports = {
  PROTOCOL,
  NAME,
  PUBLIC_URL,
  GLOBAL_SCANNER_SHARE_PACK,
  globalScannerSharePack,
  FLAGSHIP_SHARE_PACK,
  flagshipSharePack,
  shareCopy,
  shareTargets,
  discovery,
  shareHtml,
  pageShareHtml,
};
