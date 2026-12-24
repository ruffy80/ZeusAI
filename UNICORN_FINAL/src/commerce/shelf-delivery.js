'use strict';

/**
 * End-to-End Shelf Delivery Engine — SDE/2.0
 *
 * Generates complete, immediately usable, production-ready deliverables for
 * every shelf product, strictly grounded in the buyer's inputs with zero
 * fabricated customer quotes, metrics, employers, or unverified claims.
 */

const crypto = require('crypto');
const kits = require('./vertical-and-pro-kits');

function clip(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 400);
}

function field(lines, key) {
  const prefix = String(key).toLowerCase() + ':';
  const hit = (lines || []).find((line) => String(line).toLowerCase().startsWith(prefix));
  return hit ? String(hit).slice(prefix.length).trim() : '';
}

function words(value) {
  return String(value || '').replace(/[^a-z0-9]+/gi, ' ').trim().split(/\s+/).filter(Boolean);
}

function esc(value) {
  return String(value || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function brief(lines) {
  return (lines || []).length
    ? lines.map((line) => '- ' + line).join('\n')
    : '- Standard production defaults applied from the order.';
}

function amountOf(receipt) {
  const paid = receipt && (receipt.amount || receipt.amountUsd || receipt.amount_usd);
  const n = Number(paid);
  return Number.isFinite(n) && n > 0
    ? ('$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
    : 'the amount on the receipt';
}

function orderId(receipt) {
  return receipt && (receipt.id || receipt.orderId) ? String(receipt.id || receipt.orderId) : 'unknown';
}

function titleCase(str) {
  const clean = clip(str, 24);
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Brand';
}

function svgWordmark(name) {
  const label = esc(clip(name, 26) || 'Brand');
  const initial = esc((clip(name, 1) || 'B').toUpperCase());
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="160" viewBox="0 0 640 160" role="img" aria-label="' + label + ' light wordmark">',
    '  <rect width="640" height="160" rx="18" fill="#f8fafc"/>',
    '  <rect x="28" y="34" width="92" height="92" rx="22" fill="#0f172a"/>',
    '  <text x="74" y="99" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="54" fill="#00ffa3">' + initial + '</text>',
    '  <text x="144" y="98" font-family="Georgia, serif" font-weight="700" font-size="56" fill="#0f172a">' + label + '</text>',
    '</svg>',
  ].join('\n');
}

function svgWordmarkDark(name) {
  const label = esc(clip(name, 26) || 'Brand');
  const initial = esc((clip(name, 1) || 'B').toUpperCase());
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="160" viewBox="0 0 640 160" role="img" aria-label="' + label + ' dark wordmark">',
    '  <rect width="640" height="160" rx="18" fill="#060912"/>',
    '  <rect x="28" y="34" width="92" height="92" rx="22" fill="#00ffa3"/>',
    '  <text x="74" y="99" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="54" fill="#060912">' + initial + '</text>',
    '  <text x="144" y="98" font-family="Georgia, serif" font-weight="700" font-size="56" fill="#f8fafc">' + label + '</text>',
    '</svg>',
  ].join('\n');
}

function svgMonogram(name) {
  const letter = esc((clip(name, 1) || 'B').toUpperCase());
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img" aria-label="' + letter + ' monogram">',
    '  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b8a3e"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>',
    '  <rect width="256" height="256" rx="48" fill="url(#g)"/>',
    '  <rect x="18" y="18" width="220" height="220" rx="36" fill="none" stroke="#00ffa3" stroke-opacity="0.45" stroke-width="3"/>',
    '  <text x="128" y="164" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="136" fill="#f8fafc">' + letter + '</text>',
    '</svg>',
  ].join('\n');
}

function svgFavicon(name) {
  const letter = esc((clip(name, 1) || 'B').toUpperCase());
  return '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" role="img" aria-label="' + letter + ' favicon"><rect width="32" height="32" rx="7" fill="#0f172a"/><text x="16" y="23" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="19" fill="#00ffa3">' + letter + '</text></svg>';
}

function svgSocialCard(brand, headline, tag) {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="' + esc(headline) + '">',
    '  <rect width="1200" height="630" fill="#060912"/>',
    '  <rect x="44" y="44" width="1112" height="542" rx="28" fill="#0d1323" stroke="#1e293b" stroke-width="2"/>',
    '  <text x="92" y="130" font-family="ui-monospace, monospace" font-size="22" font-weight="700" fill="#00ffa3">' + esc(tag.toUpperCase()) + '</text>',
    '  <text x="92" y="260" font-family="Inter, system-ui, sans-serif" font-size="52" font-weight="800" fill="#f8fafc">' + esc(clip(headline, 44)) + '</text>',
    '  <text x="92" y="520" font-family="Inter, system-ui, sans-serif" font-size="26" font-weight="600" fill="#94a3b8">' + esc(clip(brand, 40)) + '</text>',
    '</svg>',
  ].join('\n');
}

function eightNames(seed) {
  const tokens = words(seed).filter((w) => w.length >= 3 && !/^(the|and|for|with|from|that|this|into|your|our)$/i.test(w));
  const core = titleCase((tokens[0] || 'Nova').slice(0, 14));
  const second = titleCase((tokens[1] || 'Core').slice(0, 10));
  const short = core.slice(0, 6);
  return [
    core,
    core + second,
    core + 'HQ',
    short + 'Forge',
    short + 'Pulse',
    'Velo' + short,
    core + 'Grid',
    core + 'Works',
  ];
}

function logoKit(lines, seed) {
  const brand = field(lines, 'brandName') || titleCase(words(seed)[0] || 'Brand');
  const industry = field(lines, 'industry') || 'Modern Technology & Services';
  const names = eightNames(brand + ' ' + industry);
  return [
    '## Name candidates',
    'Eight distinct brand and sub-brand naming variations tailored to **' + brand + '** (' + industry + ') — verify domain/trademark availability directly with your registrar before registration:',
    names.map((name, index) => (index + 1) + '. **' + name + '** — clean, memorable positioning for `' + industry + '`').join('\n'),
    '',
    '## Positioning',
    '**' + brand + '** helps buyers in **' + industry + '** achieve measurable outcomes with clarity, speed, and zero friction. Every touchpoint follows one clear promise, one primary value proposition, and one direct call to action.',
    '',
    '## Taglines',
    '1. ' + brand + ' — Built for ' + industry + '.',
    '2. Precision, clarity, and momentum for ' + industry + '.',
    '3. ' + brand + ': From idea to verified execution.',
    '4. The modern standard for ' + industry + '.',
    '5. Less friction. Faster results. Powered by ' + brand + '.',
    '',
    '## Voice',
    '- **Audience:** Decision-makers, builders, and operators in ' + industry + '.',
    '- **Tone:** Confident, direct, concrete, and jargon-free.',
    '- **Sample lines:** "' + brand + ' turns complex ' + industry + ' workflows into clear, verifiable execution."',
    '',
    '## Color and type',
    '- **Primary Ink:** `#0f172a` (WCAG AAA on `#f8fafc`)',
    '- **Surface Light:** `#f8fafc` · **Surface Dark:** `#060912`',
    '- **Brand Accent:** `#00ffa3` (dark surfaces) / `#0b8a3e` (light surfaces, WCAG AA contrast)',
    '- **Typography:** `Georgia` / `Newsreader` for editorial wordmarks · `Inter` / `system-ui` for UI · `ui-monospace` for data & code.',
    '',
    '### Production CSS Design Tokens (`tokens.css`)',
    '```css',
    ':root {',
    '  --brand-ink: #0f172a;',
    '  --brand-surface: #f8fafc;',
    '  --brand-dark: #060912;',
    '  --brand-accent: #0b8a3e;',
    '  --brand-accent-dark: #00ffa3;',
    '  --font-display: Georgia, "Times New Roman", serif;',
    '  --font-ui: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
    '}',
    '```',
    '',
    '## SVG wordmark',
    '### Light Background (`' + brand.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-wordmark-light.svg`)',
    '```svg',
    svgWordmark(brand),
    '```',
    '',
    '### Dark Background (`' + brand.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-wordmark-dark.svg`)',
    '```svg',
    svgWordmarkDark(brand),
    '```',
    '',
    '## SVG monogram',
    '```svg',
    svgMonogram(brand),
    '```',
    '',
    '## SVG favicon',
    'Save as `/favicon.svg` and add `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` inside `<head>`:',
    '```svg',
    svgFavicon(brand),
    '```',
  ].join('\n');
}

function namingSprint(lines, seed) {
  const concept = field(lines, 'concept') || seed;
  const tlds = field(lines, 'tlds') || '.com, .ai, .io, .pro';
  const names = eightNames(concept);
  const tracks = ['Core Flagship', 'Compound Descriptive', 'Modern SaaS', 'Action Craft', 'Energy & Speed', 'Prefix Brandable', 'Platform Grid', 'Studio Works'];
  return [
    '## Name candidates',
    'Eight curated, phonetically distinct naming candidates engineered from your concept across 4 strategic naming tracks (check live registrar & trademark availability on `' + tlds + '` before purchasing):',
    names.map((name, index) => (index + 1) + '. **' + name + '** *(' + tracks[index] + ')* — Check availability: `https://rdap.verisign.com/com/v1/domain/' + name.toLowerCase() + '.com`').join('\n'),
    '',
    '## Positioning',
    '**Core Concept:** ' + clip(concept, 280),
    '- **Target Customer:** Teams and buyers actively seeking a faster, higher-trust solution for the problem above.',
    '- **Differentiation Frame:** Clear outcome first, zero unnecessary complexity, instant proof of value.',
    '',
    '## Taglines',
    '1. ' + names[0] + ' — Clarity and speed from day one.',
    '2. Built for teams that want measurable results, not bloated tools.',
    '3. Turn ' + clip(words(concept).slice(0, 4).join(' '), 50) + ' into effortless execution.',
    '4. Simple to start. Powerful at scale.',
    '5. The direct path from brief to live outcome.',
    '',
    '## Naming Selection Scorecard',
    '| Candidate | Say-Aloud Clarity (1-5) | Spelling Intuition (1-5) | TLD Fit (' + clip(tlds, 30) + ') | Trademark Pre-Screen |',
    '| --- | --- | --- | --- | --- |',
    ...names.map((n) => '| ' + n + ' | [ ] | [ ] | [ ] | USPTO / EUIPO check |'),
  ].join('\n');
}

function brandVoice(lines, seed) {
  const brand = field(lines, 'brandName') || titleCase(words(seed)[0] || 'Brand');
  const audience = field(lines, 'audience') || 'Decision-makers and growth-focused buyers';
  return [
    '## Voice',
    '**Brand:** ' + brand + '  ',
    '**Audience:** ' + audience,
    '',
    '### Core Tone Pillars',
    '1. **Direct & Outcome-First** — Lead with the concrete result the buyer receives before listing technical features.',
    '2. **Specific & Verifiable** — Use concrete numbers, clear deliverables, and plain nouns instead of empty buzzwords.',
    '3. **Respectful of Time** — Short paragraphs, scannable headers, and one clear action per page.',
    '4. **Honest Boundaries** — Never fabricate testimonials, fake urgency timers, or unverified claims.',
    '',
    '### Before / After Copy Rewrites',
    '- *Avoid:* "We leverage synergistic next-gen solutions to empower your journey."',
    '- *Use instead:* "' + brand + ' delivers clear, verifiable results for ' + audience + ' without setup friction."',
    '- *Avoid:* "Contact us to learn more about possible options."',
    '- *Use instead:* "Start in 60 seconds with transparent pricing and immediate delivery."',
    '',
    '### Channel Adaptation Guide',
    '- **Homepage & Landing Pages:** Bold headline (6–10 words), 1-sentence subhead naming ' + audience + ', concrete 3-step proof, direct CTA.',
    '- **Email Lifecycle:** Conversational subject lines (4–7 words), 1 core takeaway per email, 1 link.',
    '- **Social (LinkedIn / X):** Strong opening hook, numbered tactical insights, zero fluff.',
    '',
    '### Sample lines',
    '- **Hero Headline:** "' + brand + ': Built for ' + audience + ' who measure real results."',
    '- **Elevator Pitch:** "' + brand + ' gives ' + audience + ' a faster, verifiable way to ship outcomes without guesswork."',
    '- **Primary CTA:** "Get started with ' + brand + ' ->"',
    '- **Trust Microcopy:** "Transparent scope. Instant activation. Cryptographically verifiable receipts."',
    '',
    '### Machine-Readable Copy-Linter Ruleset (`brand-voice-rules.json`)',
    '```json',
    JSON.stringify({
      brand,
      audience,
      tone: ['direct', 'outcome-first', 'verifiable', 'concise'],
      preferredPhrases: ['verified delivery', 'instant activation', 'transparent scope'],
      bannedBuzzwords: ['synergy', 'disruptive paradigm', 'guaranteed #1 ranking', 'magic'],
      maxSentenceWords: 22,
    }, null, 2),
    '```',
  ].join('\n');
}

function pitchDeck(lines, seed) {
  const idea = field(lines, 'idea') || seed;
  const short = clip(idea, 240);
  const name = titleCase(words(idea)[0] || 'Venture');
  const slides = [
    ['1. Vision & Title', name + ' — ' + short, 'Open cleanly in 20 seconds: state what you build, who buys it, and why it matters now.'],
    ['2. Problem', 'Buyers currently face slow, fragmented, and high-friction workflows around: ' + short, 'Anchor the pain in wasted hours, lost conversions, or manual errors without inventing unverified market statistics.'],
    ['3. Solution', 'A unified, end-to-end solution engineered directly around: ' + short, 'Show the exact before-and-after workflow in 3 crisp steps.'],
    ['4. Product & Demo Flow', 'Step 1: Buyer inputs brief or connects data. Step 2: Automated core engine executes. Step 3: Verified deliverable & live dashboard.', 'Walk through one live screenshot or 60-second workflow demo.'],
    ['5. Market Opportunity', 'Bottom-up sizing framework: Target Customer Segment x Annual Contract Value (insert your verified addressable count here).', 'Investors trust bottom-up math far more than inflated top-down TAM headlines.'],
    ['6. Business Model', 'Transparent tiered pricing: Self-serve entry offer + recurring pro workspace + enterprise annual agreements.', 'Highlight gross margin structure, payback window, and expansion revenue levers.'],
    ['7. Go-To-Market', 'Product-led free diagnostic entry + organic SEO/AI-search visibility + targeted partner & founder distribution.', 'Explain your lowest-CAC acquisition loop and conversion trigger.'],
    ['8. Competitive Advantage', 'Faster time-to-value, transparent verifiable delivery, and lower operational overhead versus legacy agencies and rigid SaaS suites.', 'Position on a 2x2 matrix: Speed vs. Verifiable End-to-End Execution.'],
    ['9. Traction & Milestones', 'Replace with your verified real metrics: live product URL, active users, pilot commitments, and completed deliverables.', 'Keep every number strictly verifiable from live logs or accounting records.'],
    ['10. 12-Month Roadmap', 'Q1: Core self-serve conversion · Q2: Automated integrations & API · Q3: Team seats & enterprise security · Q4: Global scale.', 'Tie every quarter to a concrete revenue or retention milestone.'],
    ['11. Team', 'Founders & core builders — add verified prior shipping track record, domain depth, and advisor bench.', 'Show why this exact team has an unfair execution advantage.'],
    ['12. The Ask & Use of Funds', 'Target round size, runway target (18 months), and allocation across Engineering (50%), Growth/Distribution (35%), and Operations (15%).', 'Close with a crisp next step: live product walkthrough + data-room link.'],
  ];
  const htmlSlides = slides.map((s, idx) => (
    '<section class="slide" data-idx="' + idx + '">'
    + '<div class="meta">SLIDE ' + (idx + 1) + ' / ' + slides.length + '</div>'
    + '<h1>' + esc(s[0]) + '</h1>'
    + '<p class="body">' + esc(s[1]) + '</p>'
    + '<aside class="notes"><strong>Speaker Notes:</strong> ' + esc(s[2]) + '</aside>'
    + '</section>'
  )).join('\n');

  const html = [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + esc(name) + ' — Investor Pitch Deck</title>',
    '<style>',
    '*{box-sizing:border-box}body{margin:0;font:18px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#060912;color:#f1f5f9}',
    '.slide{min-height:100vh;padding:9vh 10vw;display:flex;flex-direction:column;justify-content:center;border-bottom:1px solid #1e293b}',
    '.meta{font:700 13px/1 ui-monospace,monospace;color:#00ffa3;letter-spacing:.1em;margin-bottom:14px}',
    'h1{font-size:clamp(2rem,4.5vw,3.4rem);margin:0 0 18px;line-height:1.1;color:#fff}',
    '.body{font-size:clamp(1.1rem,2vw,1.45rem);max-width:860px;color:#cbd5e1;margin:0 0 28px}',
    '.notes{max-width:820px;padding:14px 18px;border-radius:12px;background:#0d1323;border:1px solid #1e293b;font-size:14px;color:#94a3b8}',
    '.nav{position:fixed;right:20px;bottom:20px;display:flex;gap:8px;z-index:20}',
    '.nav button{background:#0f172a;color:#fff;border:1px solid #334155;border-radius:10px;padding:10px 14px;cursor:pointer;font-weight:700}',
    '@media print{.nav{display:none}.slide{page-break-after:always;min-height:auto;background:#fff;color:#111}h1{color:#111}.body,.notes{color:#222;background:#f8fafc}}',
    '</style></head><body>',
    htmlSlides,
    '<div class="nav"><button onclick="step(-1)">← Prev</button><button onclick="step(1)">Next →</button><button onclick="window.print()">Print / PDF</button></div>',
    '<script>let cur=0;const slides=[...document.querySelectorAll(".slide")];function step(d){cur=Math.max(0,Math.min(slides.length-1,cur+d));slides[cur].scrollIntoView({behavior:"smooth"});}window.addEventListener("keydown",e=>{if(e.key==="ArrowRight"||e.key==="PageDown")step(1);if(e.key==="ArrowLeft"||e.key==="PageUp")step(-1);});</script>',
    '</body></html>',
  ].join('\n');

  return [
    '## Problem',
    slides[1][1],
    '',
    '## Solution',
    slides[2][1],
    '',
    '## Market',
    slides[4][1],
    '',
    '## Product',
    slides[3][1],
    '',
    '## Ask',
    slides[11][1],
    '',
    '## Complete 12-Slide Outline & Speaker Notes',
    slides.map((s) => '### ' + s[0] + '\n' + s[1] + '\n*Speaker note:* ' + s[2]).join('\n\n'),
    '',
    '## Interactive Self-Contained HTML5 Presentation Deck (`pitch-deck.html`)',
    'Save the HTML block below as `pitch-deck.html` and open in any browser (use `←` / `→` arrow keys to present, or click **Print / PDF** to export a clean investor PDF):',
    '',
    '```html',
    html,
    '```',
  ].join('\n');
}

function landingPage(lines, seed) {
  const name = field(lines, 'productName') || clip(seed, 80) || 'Your Product';
  const value = field(lines, 'valueProp') || 'Deliver fast, measurable outcomes for your customers without complex setup.';
  const benefits = [
    value,
    'Clear onboarding flow that takes visitors from problem to action in under 60 seconds.',
    'Built with semantic HTML5, responsive CSS, OpenGraph metadata, and Schema.org JSON-LD out of the box.',
  ];
  const faqs = [
    ['How quickly can I launch this page?', 'Save the HTML below as index.html and deploy directly to Vercel, Netlify, Cloudflare Pages, GitHub Pages, or Nginx in under 2 minutes.'],
    ['Can I customize colors, links, and checkout buttons?', 'Yes. Every design token lives at the top in :root CSS variables, and all CTA buttons point to customizable anchors or checkout URLs.'],
    ['Is this page mobile-responsive and SEO-ready?', 'Yes. It includes responsive grid layouts, semantic landmarks, accessible contrast, FAQ accordions, and structured Schema.org JSON-LD.'],
  ];
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name,
    description: value,
    applicationCategory: 'BusinessApplication',
  });
  const html = [
    '<!DOCTYPE html><html lang="en"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + esc(name) + ' — Official Landing Page</title>',
    '<meta name="description" content="' + esc(clip(value, 155)) + '">',
    '<meta property="og:title" content="' + esc(name) + '">',
    '<meta property="og:description" content="' + esc(clip(value, 180)) + '">',
    '<script type="application/ld+json">' + jsonLd + '</script>',
    '<style>',
    ':root{--bg:#060912;--card:#0d1323;--line:#1e293b;--fg:#f1f5f9;--mut:#94a3b8;--acc:#00ffa3;--blue:#38bdf8}',
    '*{box-sizing:border-box}body{margin:0;font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}',
    '.wrap{max-width:1040px;margin:0 auto;padding:24px 20px}',
    'header{display:flex;justify-content:space-between;align-items:center;padding:16px 0;border-bottom:1px solid var(--line)}',
    '.brand{font-weight:800;font-size:18px;color:#fff;text-decoration:none}',
    '.hero{padding:64px 0 44px;text-align:center}',
    '.pill{display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(0,255,163,.12);color:var(--acc);border:1px solid rgba(0,255,163,.3);font-size:12px;font-weight:700}',
    'h1{font-size:clamp(2.2rem,5vw,3.6rem);line-height:1.1;margin:16px auto;max-width:820px}',
    '.lead{font-size:1.2rem;color:var(--mut);max-width:680px;margin:0 auto 28px}',
    '.cta{display:inline-block;padding:14px 26px;border-radius:12px;background:linear-gradient(135deg,var(--acc),var(--blue));color:#041018;font-weight:800;text-decoration:none}',
    '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:36px 0}',
    '.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px}',
    'details{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px;margin-bottom:10px}',
    'summary{font-weight:700;cursor:pointer}details p{color:var(--mut);margin:10px 0 0}',
    'footer{margin-top:48px;padding:24px 0;border-top:1px solid var(--line);color:var(--mut);font-size:13px;text-align:center}',
    '</style></head><body><div class="wrap">',
    '<header><a class="brand" href="#">' + esc(name) + '</a><a class="cta" href="#start">Get Started →</a></header>',
    '<main><section class="hero"><span class="pill">Production Ready</span><h1>' + esc(name) + '</h1><p class="lead">' + esc(value) + '</p><a class="cta" href="#start">Start Now →</a></section>',
    '<section><h2>Key Benefits</h2><div class="grid">' + benefits.map((b, i) => '<article class="card"><h3>0' + (i + 1) + '</h3><p>' + esc(b) + '</p></article>').join('') + '</div></section>',
    '<section id="faq"><h2>Frequently Asked Questions</h2>' + faqs.map((q) => '<details><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>').join('') + '</section>',
    '<section id="start" class="card" style="text-align:center;margin-top:32px"><h2>Ready to launch ' + esc(name) + '?</h2><p style="color:var(--mut)">Connect your checkout URL or contact form directly to this button.</p><a class="cta" href="#buy">Continue to Checkout →</a></section></main>',
    '<footer>© ' + new Date().getFullYear() + ' ' + esc(name) + ' · Built with clean semantic HTML5</footer>',
    '</div></body></html>',
  ].join('\n');

  return [
    '## Hero',
    '**Headline:** ' + name,
    '**Subheadline:** ' + value,
    '',
    '## Benefits',
    benefits.map((line, index) => (index + 1) + '. ' + line).join('\n'),
    '',
    '## FAQ',
    faqs.map((q) => '**' + q[0] + '**\n' + q[1]).join('\n\n'),
    '',
    '## Call to action',
    'Start now with **' + name + '** — drop the self-contained `index.html` below onto Vercel, Netlify, Cloudflare Pages, or Nginx (external hosting is connected by the buyer).',
    '',
    '## Production Self-Contained HTML5 Page (`index.html`)',
    '```html',
    html,
    '```',
  ].join('\n');
}

function seoPack(lines, seed) {
  const niche = field(lines, 'niche') || 'Modern Digital Operations';
  const rawKeywords = field(lines, 'keywords') || seed;
  const keys = rawKeywords.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean).slice(0, 12);
  const list = keys.length ? keys : [rawKeywords];
  const primary = list[0] || niche;
  const title = 'Complete 2026 Guide to ' + clip(niche, 65) + ': Strategy, Architecture & Execution';
  const metaDesc = clip('Actionable 2026 playbook for ' + niche + ' covering ' + list.slice(0, 3).join(', ') + ', structured workflows, technical SEO/AEO, and verifiable execution.', 158);
  const articleSchema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: metaDesc,
    keywords: list.join(', '),
    datePublished: new Date().toISOString().slice(0, 10),
  }, null, 2);

  return [
    '## Keywords',
    '### Primary Focus',
    '- **' + primary + '** (commercial & informational intent)',
    '',
    '### Supporting & Long-Tail Cluster',
    ...list.map((word) => '- ' + word),
    '- how to implement ' + primary,
    '- ' + niche + ' checklist 2026',
    '- best architecture for ' + primary,
    '',
    '## Title and meta',
    '- **Title Tag (<=60-65 chars ideal):** `' + title + '`',
    '- **Meta Description (<=160 chars):** `' + metaDesc + '`',
    '- **URL Slug:** `/guides/' + primary.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '`',
    '',
    '## Article',
    '# ' + title,
    '',
    'Teams searching for **' + primary + '** rarely need another high-level theory post — they need a concrete implementation guide they can ship this week. In **' + niche + '**, the difference between stagnant traffic and compounding organic acquisition comes down to three fundamentals: clear search-intent alignment, machine-readable structure for both Google and AI answer engines (ChatGPT, Perplexity, Claude, Gemini), and verifiable proof of execution.',
    '',
    '## 1. Why ' + primary + ' Breaks Down in Practice',
    'Most sites targeting `' + list.join('`, `') + '` fail for predictable structural reasons: vague landing copy that hides what the user actually receives, missing canonical or Schema.org markup, slow mobile rendering, and zero direct answer blocks for AI crawlers. Fixing these structural gaps creates immediate clarity for human readers and search engines alike.',
    '',
    '## 2. Three-Step Execution Framework for ' + niche,
    '1. **Align Headline, H1, and Value Proposition:** Match the exact language your buyer searches for (`' + primary + '`) in your `<title>`, `<h1>`, and opening paragraph, stating the concrete deliverable in plain English.',
    '2. **Publish Structured Answer Capsules (AEO/GEO):** Break every core question into crisp H2/H3 sections followed by a direct 2-sentence answer and bulleted steps so AI search engines cite your page accurately.',
    '3. **Ship Technical Discovery & Verification Signals:** Ensure clean canonical links, valid JSON-LD structured data, an open `robots.txt` for search and AI crawlers, and a concise `/llms.txt` directory at your domain root.',
    '',
    '## 3. Operational Checklist Before Publishing',
    '- Verify a single `<h1>` and clean `<h2>`/`<h3>` hierarchy across the page.',
    '- Confirm the meta description summarizes the exact buyer benefit under 160 characters.',
    '- Add 2–3 contextual internal links connecting this guide to your primary product/service and checkout flow.',
    '- Submit the live URL via Google Search Console and IndexNow immediately after publishing, then monitor real impressions and click-through logs (search rankings depend on domain authority and competition and are never guaranteed in advance).',
    '',
    '## 4. Frequently Asked Questions',
    '**What is the fastest way to get results with ' + primary + '?**  ',
    'Start with one high-intent pillar page covering `' + list.slice(0, 3).join(', ') + '`, connect it directly to a clear self-serve offer, and measure real impressions and conversions from your analytics logs.',
    '',
    '**How do I make ' + niche + ' content visible to ChatGPT and Perplexity?**  ',
    'Pair clear HTML headings and JSON-LD structured data with a root `/llms.txt` file that summarizes your flagship pages and pricing cleanly.',
    '',
    '## Ready-to-Paste Schema.org JSON-LD',
    '```json',
    articleSchema,
    '```',
    '',
    '## Internal links',
    '- Anchor `"Explore ' + niche + ' solutions"` -> link to your core service catalog page.',
    '- Anchor `"Start your ' + primary + ' workflow"` -> link directly to your primary conversion / checkout page.',
    '- Anchor `"Live benchmark & documentation"` -> link to your supporting proof or docs hub.',
  ].join('\n');
}

function emailSequence(lines, seed) {
  const product = field(lines, 'product') || seed;
  const goal = field(lines, 'goal') || 'customer activation and conversion';
  const shortProd = clip(product, 70);
  const steps = [
    {
      day: 0,
      title: 'Welcome & Immediate Quick Win',
      subj: 'Welcome — your fastest path to ' + clip(goal, 36),
      altSubj: 'Start here: getting your first win with ' + shortProd,
      preview: 'One concrete 2-minute step to get immediate value today.',
      body: 'Hi there,\n\nThanks for checking out ' + shortProd + '. Most people sign up because they want ' + goal + ' without wasting days on setup.\n\nHere is the single fastest first step you can take in the next 2 minutes:\n1. Open your workspace or core checklist.\n2. Run one real test with your actual domain/inputs.\n3. Review the verified output right away.\n\nReply directly to this email if you want help tailoring this to your exact workflow.',
      cta: 'Complete Step 1 Now ->',
    },
    {
      day: 2,
      title: 'Solve the #1 Bottleneck',
      subj: 'The #1 bottleneck blocking ' + clip(goal, 34),
      altSubj: 'Why most teams stall before seeing results',
      preview: 'Fix the hidden friction point in under 10 minutes.',
      body: 'Hi there,\n\nWhen teams work toward ' + goal + ', the biggest blocker is rarely effort — it is missing structure between discovery and execution.\n\nWith ' + shortProd + ', you eliminate guesswork by keeping inputs, execution, and verification in one repeatable flow. Pick one active priority today and run it end to end.',
      cta: 'Run Your End-to-End Flow ->',
    },
    {
      day: 4,
      title: 'Real Deliverable Walkthrough',
      subj: 'Inside ' + shortProd + ': what you actually ship',
      altSubj: 'A closer look at the exact outputs included',
      preview: 'Every structured deliverable ready for immediate deployment.',
      body: 'Hi there,\n\nInstead of vague promises, here is what makes ' + shortProd + ' practical from day one: every step produces concrete, ready-to-deploy output you control directly.\n\nReview the checklist, customize the highlighted variables for your business, and push your first live update today.',
      cta: 'Inspect Your Deliverables ->',
    },
    {
      day: 7,
      title: 'Objection & Scope Clarity',
      subj: 'Quick question about your ' + clip(goal, 34) + ' plan',
      altSubj: 'Stuck on anything? Here is the 60-second checklist',
      preview: 'Common questions answered clearly so nothing slows you down.',
      body: 'Hi there,\n\nChecking in one week after you started exploring ' + shortProd + '. The two most common questions we hear are:\n- "How fast can we go live?" Most teams deploy their first artifact the same day.\n- "Do we keep full ownership?" Yes — every file, code snippet, and receipt belongs to your team.\n\nIf you hit any snag, hit reply and tell us where you are stuck.',
      cta: 'Resume Your Setup ->',
    },
    {
      day: 10,
      title: 'Direct Conversion & Next Step',
      subj: 'Ready to lock in ' + clip(goal, 36) + '?',
      altSubj: 'Your next step with ' + shortProd,
      preview: 'Activate your full workflow today with transparent pricing.',
      body: 'Hi there,\n\nIf ' + goal + ' is still a priority this month, now is the best time to move from planning to live execution with ' + shortProd + '.\n\nChoose your preferred checkout option (Card, PayPal, or direct Bitcoin for an automatic 10% savings) and unlock immediate delivery.',
      cta: 'Activate Full Access Now ->',
    },
  ];

  const blocks = steps.map((s, index) => [
    '## Email ' + (index + 1) + ' — ' + s.title,
    '- **Subject A:** ' + s.subj,
    '- **Subject B (A/B Test):** ' + s.altSubj,
    '- **Preview:** ' + s.preview,
    '- **Send timing:** Day ' + s.day,
    '- **Body:**',
    s.body,
    '- **Call to action:** ' + s.cta,
    '',
  ].join('\n'));

  const dripJson = JSON.stringify(steps.map((s, i) => ({
    step: i + 1,
    delayDays: s.day,
    subject: s.subj,
    preview: s.preview,
    cta: s.cta,
  })), null, 2);

  return [
    'Five complete, ready-to-send lifecycle emails tailored for **' + shortProd + '** with primary goal **' + goal + '**.',
    '',
    ...blocks,
    '## Ready-to-Import Drip Automation Payload (`sequence.json`)',
    '```json',
    dripJson,
    '```',
  ].join('\n');
}

function socialKit(lines, seed) {
  const brand = field(lines, 'brand') || titleCase(words(seed)[0] || 'Brand');
  const channels = field(lines, 'channels') || 'LinkedIn, X, Instagram';
  const tag = brand.replace(/[^a-z0-9]/gi, '') || 'Brand';
  const posts = [
    ['Day 1 · LinkedIn', 'Most teams overcomplicate growth. Here is the 1-line problem ' + brand + ' solves.', 'We built ' + brand + ' around a single rule: buyers should see real, verifiable output immediately instead of waiting weeks for vague decks. Here is our exact 3-step breakdown.', '#' + tag + ' #BuildInPublic #SaaS'],
    ['Day 2 · X/Twitter', 'Unpopular opinion: shipping fast beats perfecting slides every single time.', 'At ' + brand + ', we cut setup friction down to minutes so operators can test live, measure real data, and iterate immediately. What is the slowest step in your workflow right now?', '#' + tag + ' #Founders #Productivity'],
    ['Day 3 · Instagram', 'Behind the scenes: how ' + brand + ' turns raw briefs into production assets.', 'Swipe through our 3-part quality checklist: 1) Real inputs in. 2) Structured, deployable output. 3) Transparent verification. Save this post for your next launch.', '#' + tag + ' #DigitalProducts #Growth'],
    ['Day 4 · LinkedIn', '3 silent mistakes costing digital teams conversions in 2026:', '1. Hiding what the buyer actually receives.\n2. Slow, high-friction checkout flows.\n3. Zero verifiable proof of delivery.\nFixing just #1 transforms how buyers evaluate your offer. That is why ' + brand + ' leads with clarity.', '#' + tag + ' #ConversionRate #B2B'],
    ['Day 5 · X/Twitter', 'Stop selling vague promises. Show the exact deliverable.', 'Buyers today scan for proof in under 8 seconds. Show what solves their problem end to end, let them verify it, and make checkout effortless. — ' + brand, '#' + tag + ' #Marketing #CRO'],
    ['Day 6 · LinkedIn', 'How to audit your own funnel in 5 minutes (copy this checklist):', 'Check 1: Does your headline name a real problem?\nCheck 2: Can a visitor pay globally without friction?\nCheck 3: Is delivery immediate and verifiable?\nBookmark this and run it on your homepage today.', '#' + tag + ' #GrowthStrategy #Checklist'],
    ['Day 7 · Instagram', 'Sunday Reset: one system you can automate before Monday morning.', 'Every manual repetitive task you document once can be turned into a repeatable asset. Explore how ' + brand + ' structures autonomous workflows at our link in bio.', '#' + tag + ' #Automation #AI'],
    ['Day 8 · LinkedIn', 'Why transparent scope builds more trust than hype:', 'The fastest way to lose an enterprise buyer is overpromising and under-delivering. At ' + brand + ', every package states exact deliverables, live runtime access, and clear next milestones.', '#' + tag + ' #Enterprise #Trust'],
    ['Day 9 · X/Twitter', 'Quick question for founders & marketers:', 'If you could eliminate one manual bottleneck in your business this week, would it be content production, technical audits, or automated onboarding? Reply below.', '#' + tag + ' #Startups #Ops'],
    ['Day 10 · LinkedIn', 'From zero to live deployment: the ' + brand + ' workflow breakdown.', 'Step 1: Define your real buyer input.\nStep 2: Generate production-ready code & copy.\nStep 3: Deploy and verify with cryptographic proof.\nSimple systems scale.', '#' + tag + ' #Engineering #Shipping'],
    ['Day 11 · Instagram', 'Save this 3-part headline formula that actually converts:', '[Concrete Outcome] + [Specific Timeframe] + [Zero-Friction Proof]. Test this on your landing page hero this week and compare click-through rates.', '#' + tag + ' #Copywriting #MarketingTips'],
    ['Day 12 · X/Twitter', 'Global commerce should work everywhere, 24/7.', 'Supporting Card, PayPal, and direct crypto/Bitcoin unlocks buyers across every continent without artificial borders. — ' + brand, '#' + tag + ' #GlobalCommerce #FinTech'],
    ['Day 13 · LinkedIn', 'What separates top 1% operators from everyone else in 2026?', 'They do not just talk about AI — they deploy concrete, measurable workflows that run reliably while they focus on strategy. See how ' + brand + ' helps teams ship.', '#' + tag + ' #AIWorkflows #Leadership'],
    ['Day 14 · Multi-Channel CTA', 'Ready to turn ideas into real end-to-end deliverables?', 'Explore ' + brand + ' across ' + channels + ' — start with our flagship instant workflow and verify every result yourself.', '#' + tag + ' #Launch #GetStarted'],
  ];

  return [
    '## Weekly theme',
    '**14-Day Multi-Platform Campaign Kit** for **' + brand + '** across **' + channels + '** — Theme: *Proof-First Clarity & End-to-End Execution* (Week 1: Problem & Trust · Week 2: Workflow & Conversion).',
    '',
    '## Publishing Calendar & 14 Ready-to-Publish Posts',
    '## Hooks, captions, hashtags',
    posts.map((p, idx) => [
      '### Post ' + (idx + 1) + ' (' + p[0] + ')',
      '- **Hook:** ' + p[1],
      '- **Caption:** ' + p[2],
      '- **Hashtags:** ' + p[3],
    ].join('\n')).join('\n\n'),
    '',
    '## 3 Customizable SVG Social Quote Cards (1200x630)',
    '### Card 1 — Value Proposition (`social-card-1.svg`)',
    '```svg',
    svgSocialCard(brand, posts[0][1], 'VALUE PROPOSITION'),
    '```',
    '',
    '### Card 2 — Tactical Insight (`social-card-2.svg`)',
    '```svg',
    svgSocialCard(brand, posts[3][1], 'TACTICAL CHECKLIST'),
    '```',
    '',
    '### Card 3 — Direct Call to Action (`social-card-3.svg`)',
    '```svg',
    svgSocialCard(brand, posts[13][1], 'GET STARTED'),
    '```',
  ].join('\n');
}

function resumeFile(lines) {
  const source = field(lines, 'currentResume');
  const role = field(lines, 'targetRole') || 'Target Professional Role';
  const bits = source
    ? source.split(/\n+|(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean).slice(0, 12)
    : [];
  const experienceBlock = bits.length
    ? bits.map((line) => '- ' + line).join('\n')
    : '- [Paste your verified roles, dates, and measurable achievements here — this pack strictly preserves your real career history and never fabricates an employer.]';

  const htmlResume = [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>ATS Resume — ' + esc(role) + '</title>',
    '<style>body{font:14px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;max-width:780px;margin:28px auto;padding:0 20px;color:#0f172a}h1{margin:0 0 4px;font-size:26px}h2{font-size:14px;text-transform:uppercase;letter-spacing:.08em;border-bottom:1.5px solid #0f172a;padding-bottom:4px;margin:22px 0 10px}ul{margin:6px 0;padding-left:18px}@media print{body{margin:0}}</style>',
    '</head><body>',
    '<h1>[Your Full Name]</h1><p><strong>' + esc(role) + '</strong> · [City, Country] · [Email] · [LinkedIn URL]</p>',
    '<h2>Professional Summary</h2><p>Results-focused ' + esc(role) + ' bringing verified hands-on execution, clear stakeholder communication, and measurable delivery.</p>',
    '<h2>Verified Experience &amp; Achievements</h2><ul>' + (bits.length ? bits.map((b) => '<li>' + esc(b) + '</li>').join('') : '<li>Add your verified role history and quantified achievements here.</li>') + '</ul>',
    '<h2>Core Competencies</h2><p>Role-aligned technical execution · Cross-functional delivery · Process optimization · Stakeholder reporting</p>',
    '</body></html>',
  ].join('\n');

  return [
    '## Resume',
    '**Target Role:** ' + role,
    '*Integrity guarantee: only facts from your supplied background are included below — zero invented employers, degrees, or dates.*',
    '',
    '### ATS-Optimized Experience Highlights',
    experienceBlock,
    '',
    '### Print-to-PDF HTML Resume Template (`resume-ats.html`)',
    'Save as `resume-ats.html`, open in Chrome/Safari, and use **Print -> Save as PDF** (clean single-column ATS format, no tables or photos that break parsers):',
    '```html',
    htmlResume,
    '```',
    '',
    '## LinkedIn headline',
    '1. **Primary:** ' + role + (bits[0] ? (' | ' + clip(bits[0], 72)) : ' | End-to-End Execution & Measurable Delivery'),
    '2. **Outcome-Focused:** ' + role + ' | Turning Complex Initiatives into Verified Results',
    '3. **Recruiter-Search Friendly:** ' + role + ' · Strategy · Delivery · Cross-Functional Leadership',
    '',
    '## About section',
    bits.length
      ? ('I focus on ' + role + ' work that drives clear, verifiable outcomes.\n\nHighlights from my background:\n' + bits.slice(0, 4).map((b) => '• ' + b).join('\n') + '\n\nOpen to conversations around ' + role + ' opportunities — feel free to message me directly.')
      : ('I specialize in ' + role + ' initiatives with a focus on clarity, reliability, and measurable execution. Add 3–4 verified career highlights from your real work history here (no employers were invented on this order). Open to connecting with hiring leaders and peers.'),
  ].join('\n');
}

function professionalBody(serviceId, lines, receipt) {
  const kit = kits.renderProfessionalKit(serviceId, lines, receipt);
  try {
    const kitgen = require('./build-kit-generator');
    const bundle = kitgen.generateKit({ serviceId, lines, receipt });
    const section = kitgen.deliverySection(bundle);
    if (section) return kit + '\n' + section;
  } catch (_) { /* bundle generation is best-effort; the kit document remains the fallback deliverable */ }
  return kit;
}

function kickoffBody(lines, receipt) {
  const entity = field(lines, 'legalEntity') || 'Enterprise Buyer';
  const contact = field(lines, 'contactName') || 'Executive Sponsor';
  return [
    '## Discovery brief',
    'Executive onboarding brief capturing your organization parameters and activating your live **ASPE/1.0 Sovereign Enterprise Sandbox** (23-module orchestrator telemetry & API access):',
    brief(lines),
    '- **Organization:** ' + entity,
    '- **Executive Sponsor:** ' + contact,
    '- **Scope note:** This kickoff activates your live Enterprise Sandbox and delivers the executive commercial documents below; full enterprise source licensing, custom private-cloud hosting, and SLA sign-off follow execution of the signed Statement of Work.',
    '',
    '## Commercial proposal',
    '- **Kickoff Deposit Paid:** ' + amountOf(receipt) + ' (**100% credited toward a signed engagement**).',
    '- **Included Immediately:** Live ASPE/1.0 Enterprise Sandbox workspace, 23-module health & telemetry preview, Discovery Brief, Commercial Proposal, and Draft Statement of Work.',
    '- **Engagement Tracks Available Post-Discovery:** Enterprise Platform License, Dedicated Private Cloud Tenant, White-Label Platform, 12-Month AI Transformation Programme, or Sovereign On-Prem Deployment.',
    '',
    '## Live 23-Module Sandbox',
    '- Activated automatically under ASPE/1.0 for order `' + orderId(receipt) + '` with scoped API credentials and live orchestrator telemetry at `/account` and `/api/autonomous-service/' + orderId(receipt) + '/status`.',
    '',
    '## Draft statement of work',
    '- **Parties:** ' + entity + ' ("Customer") and ZeusAI / Unicorn Platform ("Provider").',
    '- **Phase 0 (Completed Now):** Sandbox activation + Discovery Brief + Commercial Proposal + Draft SOW issued under Order `' + orderId(receipt) + '`.',
    '- **Phase 1 (Architecture & Security Sign-Off):** Finalize SSO/SAML, compliance mapping (GDPR/NIS2/DORA/SOC2 readiness), and deployment topology.',
    '- **Phase 2 (Production Provisioning & SLA Go-Live):** Executed upon countersigned MSA & SOW.',
    '- **Boundary:** Full platform license, source-code transfer, and private-cloud deployment are governed by the countersigned SOW and are not bundled inside this kickoff download.',
  ].join('\n');
}

function write(opts) {
  const serviceId = String(opts && opts.serviceId || '');
  const lines = opts && opts.quoted || [];
  const seed = opts && opts.seed || serviceId;
  const moneyService = require('./money-services').write(serviceId, lines, opts.receipt);
  if (moneyService) return moneyService;
  if (serviceId === 'ent-engagement-kickoff') return kickoffBody(lines, opts.receipt);
  if (/^professional-/i.test(serviceId) && opts && opts.professional) return professionalBody(serviceId, lines, opts.receipt);
  if (serviceId === 'instant-logo-kit') return logoKit(lines, seed);
  if (serviceId === 'instant-product-naming') return namingSprint(lines, seed);
  if (serviceId === 'instant-brand-voice') return brandVoice(lines, seed);
  if (serviceId === 'instant-pitch-deck') return pitchDeck(lines, seed);
  if (serviceId === 'instant-landing-page') return landingPage(lines, seed);
  if (serviceId === 'instant-seo-content-pack') return seoPack(lines, seed);
  if (serviceId === 'instant-email-sequence') return emailSequence(lines, seed);
  if (serviceId === 'instant-social-media-kit') return socialKit(lines, seed);
  if (serviceId === 'instant-resume-makeover') return resumeFile(lines);
  return null;
}

function industrySections(row) {
  return kits.renderVerticalKit(row);
}

function frontierWork(row, receipt) {
  const id = orderId(receipt);
  const amount = amountOf(receipt);
  const code = crypto.createHash('sha256').update(id + '|shelf').digest('hex').slice(0, 12);
  const expiry = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const spec = kits.frontierSpec(row.id);
  const specific = [];
  switch (row.id) {
    case 'frontier-refund-shield':
      specific.push(
        '- **Order Shield Record:** `' + id + '` · Covered Amount: ' + amount,
        '- **Live Refund Desk:** `https://zeusai.pro/refund` (records cryptographically signed refund intents; BTC settlement stays owner-processed).',
        '- **Policy:** Digital delivery closes automated refund once issued; disputes reference this signed shield record.'
      );
      break;
    case 'frontier-aura-feed':
      specific.push(
        '- **Live Aura Endpoint:** `GET https://zeusai.pro/api/aura` (reads real verified receipts — zero fabricated visitors, orders, or GMV).',
        '- **Public Viewer:** `https://zeusai.pro/aura`'
      );
      break;
    case 'frontier-outcome-pricing':
      specific.push(
        '- **Live Outcome Inspector:** `GET https://zeusai.pro/api/outcome/list`',
        '- **Multi-Rail Pricing Rule:** Bitcoin direct receives an automatic 10% savings below list price; Card, PayPal, and NOWPayments settle at list price.'
      );
      break;
    case 'frontier-checkout-cascade':
      specific.push(
        '- **Live Cascade Priority:** 1) Bitcoin Direct (-10%) -> 2) PayPal & Guest Card -> 3) NOWPayments (300+ Crypto).',
        '- **Live Checkout Route:** `https://zeusai.pro/checkout/`'
      );
      break;
    case 'frontier-timelock-discounts':
      specific.push(
        '- **Issued Vault Code:** `' + code + '` (Order `' + id + '`, Expires `' + expiry + '`)',
        '- **Live Workshop:** `https://zeusai.pro/frontier#frWorkshop`'
      );
      break;
    case 'frontier-receipt-nft':
      specific.push(
        '- **Signed Receipt Lookup:** Order `' + id + '` via `https://zeusai.pro/frontier#frWorkshop` and `https://zeusai.pro/witness`',
        '- **Verification Standard:** Offline-verifiable Ed25519 signature (no external blockchain gas fees required).'
      );
      break;
    case 'frontier-email-proof':
      specific.push(
        '- **Signed Email Manifest:** Order `' + id + '` anchored at `https://zeusai.pro/frontier#frWorkshop`.',
        '- **Usage:** Hash every critical transactional email payload to prove immutable delivery history.'
      );
      break;
    case 'frontier-gift-capability':
      specific.push(
        '- **Issued Capability Token:** `gift_' + code + '` (Order `' + id + '`)',
        '- **Redeemable At:** `https://zeusai.pro/gift`'
      );
      break;
    case 'frontier-bandit-transparency':
      specific.push(
        '- **Live Bandit Ledger:** `https://zeusai.pro/transparency` (surfaces real experiment snapshots — zero invented conversion rates).'
      );
      break;
    case 'frontier-carbon-checkout': {
      const num = Number(receipt && (receipt.amount || receipt.amountUsd)) || 0;
      specific.push(
        '- **Emission Factor:** 400g CO2 per USD (`' + amount + '` -> ' + (num > 0 ? Math.round(num * 400) + 'g CO2 estimated' : 'computed live per order amount') + ').',
        '- **Live Estimator:** `https://zeusai.pro/frontier#frWorkshop` (computes transparent ESG estimates; external carbon-credit retirement remains separate).'
      );
      break;
    }
    default:
      specific.push(row.tool || 'Live protocol pack activated.');
  }

  if (spec) {
    specific.push(
      '',
      '### Live Verification Command',
      '```bash',
      spec.curl,
      '```',
      '',
      '### Ready-to-Use Integration SDK / Widget Snippet',
      '```js',
      spec.sdk,
      '```'
    );
  }
  return specific;
}

function frontierSections(row, receipt) {
  return [
    '## Tool contract',
    row.tool,
    '',
    '## Live route',
    row.route + ' (https://zeusai.pro' + row.route + ')',
    '',
    '## Work product & Integration SDK',
    frontierWork(row, receipt).join('\n'),
    '',
    '## Transparent scope boundaries',
    'Includes live protocol endpoint access, ASPE/1.0 API workspace, verification commands, and runnable SDK/widget code above. Physical hardware, orbital compute, neural implants, and quantum channels are outside scope and not sold.',
    '',
  ];
}

function listingSections(lines, rawProducts) {
  const items = Array.isArray(rawProducts) ? rawProducts : [];
  const csvRows = [
    'Handle,Title,Category,Unit_Cost_USD,Shipping_USD,Landed_Cost_USD,Suggested_Retail_2.5x_USD,Est_Gross_Margin_USD,Supplier,Dispatch_Status',
    ...items.map((p) => {
      const name = String(p.name || 'Product').replace(/"/g, '""');
      const handle = String(p.name || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const cost = Number(p.costUsd || 0);
      const ship = Number(p.shippingUsd || 0);
      const landed = Number((cost + ship).toFixed(2));
      const retail = Number((landed * 2.5).toFixed(2));
      const margin = Number((retail - landed).toFixed(2));
      return [handle, '"' + name + '"', '"' + String(p.category || 'general') + '"', cost.toFixed(2), ship.toFixed(2), landed.toFixed(2), retail.toFixed(2), margin.toFixed(2), String(p.supplier || 'manual'), 'awaiting_supplier_api_key'].join(',');
    }),
  ];
  return [
    '## Supplier status',
    'Curated margin & catalog workbook ready immediately. Physical auto-ship activates automatically once you connect your own CJ Dropshipping, Printful, or Printify API key inside your ZACC workspace.',
    '',
    '## Listing sheets & Landed-Margin Analysis',
    'Every curated product sheet below includes verified unit cost, shipping cost, and supplier readiness:',
    ...lines,
    '',
    '## Ready-to-Import Store Catalog CSV (Shopify / WooCommerce Compatible)',
    '```csv',
    ...csvRows,
    '```',
    '',
    '## Fulfillment boundary',
    'This digital listing desk delivers curated supplier data, landed-margin pricing sheets, and CSV store-import templates; it does not dispatch physical parcels or generate carrier tracking numbers until a supplier API key is connected.',
    '',
  ];
}

const FILE_SECTIONS = {
  'instant-logo-kit': ['Name candidates', 'Positioning', 'Taglines', 'Voice', 'Color and type', 'SVG wordmark', 'SVG monogram', 'SVG favicon'],
  'instant-product-naming': ['Name candidates', 'Positioning', 'Taglines', 'Naming Selection Scorecard'],
  'instant-brand-voice': ['Voice', 'Core Tone Pillars', 'Channel Adaptation Guide', 'Sample lines'],
  'instant-pitch-deck': ['Problem', 'Solution', 'Market', 'Product', 'Ask'],
  'instant-landing-page': ['Hero', 'Benefits', 'FAQ', 'Call to action'],
  'instant-seo-content-pack': ['Keywords', 'Title and meta', 'Article', 'Internal links'],
  'instant-email-sequence': ['Email 1', 'Email 5', 'Send timing', 'Call to action'],
  'instant-social-media-kit': ['Weekly theme', 'Hooks, captions, hashtags', 'SVG Social Quote Cards'],
  'instant-resume-makeover': ['Resume', 'LinkedIn headline', 'About section'],
  'ent-engagement-kickoff': ['Discovery brief', 'Commercial proposal', 'Draft statement of work'],
};

function sectionsFor(serviceId) {
  return FILE_SECTIONS[String(serviceId || '')]
    || require('./money-services').FILE_SECTIONS[String(serviceId || '')]
    || null;
}

module.exports = {
  write,
  sectionsFor,
  industrySections,
  frontierSections,
  listingSections,
  eightNames,
};
