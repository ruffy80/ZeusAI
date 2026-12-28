'use strict';

/**
 * agent-task-simulation.js — ATS/1.0 (WP-046)
 *
 * Deterministic scripted simulation checking whether an autonomous buyer agent
 * can complete the three money tasks on a website without running arbitrary
 * client-side JavaScript or pretending to be a live LLM agent:
 *   1. find_price            — discover explicit pricing & currency
 *   2. find_checkout_or_lead — discover a purchase, booking, or lead-capture path
 *   3. find_contact          — discover a verifiable contact path
 *
 * Additive innovation:
 *   - Produces a step-by-step Traversal Path (`traversalPath`)
 *   - Produces a Friction Ledger (`blockers`) highlighting exact drop-off causes
 *   - Generates copy-paste Repair Patches (`fixPatches`: JSON-LD Offer/ContactPoint,
 *     llms.txt, robots.txt AI-crawler allow rules) tailored to the target URL
 *   - Computes a canonical SHA-256 `evidenceDigest` of inputs so before/after
 *     rescan diffs can be verified deterministically (pairs with POF/1.0 receipts).
 *
 * Zero require-time side effects. Zero outbound network calls unless caller
 * explicitly provides fetched HTML/text fixtures.
 */

const crypto = require('crypto');

const PROTOCOL = 'ATS/1.0';
const MAX_INPUT_BYTES = 256 * 1024;

function normalizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch (_) {
    return '';
  }
}

function safeOrigin(url) {
  try { return new URL(url).origin; } catch (_) { return 'https://example.com'; }
}

function safeHost(url) {
  try { return new URL(url).hostname; } catch (_) { return 'example.com'; }
}

function stripTags(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractJsonLdObjects(html) {
  const out = [];
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      if (Array.isArray(parsed)) out.push(...parsed);
      else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed['@graph'])) out.push(...parsed['@graph']);
        else out.push(parsed);
      }
    } catch (_) { /* invalid JSON-LD is itself a friction signal */ }
  }
  return out;
}

function hasInvalidJsonLd(html) {
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    try { JSON.parse(m[1].trim()); } catch (_) { return true; }
  }
  return false;
}

function detectSpaShellOnly(html, visibleText) {
  const hasRoot = /<div[^>]+id\s*=\s*["'](root|app|__next|__nuxt)["'][^>]*>/i.test(String(html || ''));
  const scriptCount = (String(html || '').match(/<script\b/gi) || []).length;
  return hasRoot && scriptCount >= 1 && visibleText.length < 160;
}

function analyzeRobotsAiAccess(robotsTxt) {
  const raw = String(robotsTxt || '');
  if (!raw.trim()) return { present: false, blockedBots: [], allowed: true };
  const bots = ['gptbot', 'claudebot', 'perplexitybot', 'google-extended', 'oai-searchbot'];
  const blocks = raw.split(/\n(?=\s*user-agent\s*:)/i);
  const blockedBots = [];
  for (const bot of bots) {
    for (const block of blocks) {
      const uaMatch = block.match(/^\s*user-agent\s*:\s*([^\r\n#]+)/im);
      if (!uaMatch) continue;
      const ua = uaMatch[1].trim().toLowerCase();
      if (ua === bot || ua === '*') {
        if (/^\s*disallow\s*:\s*\/\s*(?:$|\r?\n|#)/im.test(block) && ua === bot) {
          blockedBots.push(bot);
        }
      }
    }
  }
  return {
    present: true,
    blockedBots: Array.from(new Set(blockedBots)),
    allowed: blockedBots.length === 0,
  };
}

function buildFixPatches({ url, host, origin, tasks, llmsPresent, robotsInfo }) {
  const patches = [];
  if (tasks.find_price.status !== 'PASS') {
    patches.push({
      id: 'add-jsonld-offer',
      task: 'find_price',
      format: 'html',
      title: 'Publish machine-readable pricing (JSON-LD Offer)',
      estimatedUplift: tasks.find_price.status === 'FAIL' ? 30 : 12,
      snippet: `<script type="application/ld+json">\n${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Offer',
        name: `${host} Service`,
        url: url || `${origin}/pricing`,
        price: '49.00',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      }, null, 2)}\n</script>`,
    });
  }
  if (tasks.find_checkout_or_lead.status !== 'PASS') {
    patches.push({
      id: 'add-static-action-link',
      task: 'find_checkout_or_lead',
      format: 'html',
      title: 'Expose a static checkout or lead-capture path in initial HTML',
      estimatedUplift: tasks.find_checkout_or_lead.status === 'FAIL' ? 30 : 12,
      snippet: `<nav aria-label="Primary action">\n  <a href="${origin}/services">Browse Services &amp; Pricing</a>\n  <a href="${origin}/checkout" rel="nofollow">Start Checkout</a>\n</nav>`,
    });
  }
  if (tasks.find_contact.status !== 'PASS') {
    patches.push({
      id: 'add-contact-point',
      task: 'find_contact',
      format: 'html',
      title: 'Expose a verifiable contact link and schema ContactPoint',
      estimatedUplift: tasks.find_contact.status === 'FAIL' ? 25 : 10,
      snippet: `<a href="mailto:support@${host}">support@${host}</a>\n<script type="application/ld+json">\n${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: host,
        url: origin,
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer support',
          email: `support@${host}`,
          url: `${origin}/contact`,
        },
      }, null, 2)}\n</script>`,
    });
  }
  if (!llmsPresent) {
    patches.push({
      id: 'add-llms-txt',
      task: 'machine_discovery',
      format: 'text',
      title: 'Publish /llms.txt agent discovery summary',
      estimatedUplift: 8,
      snippet: `# ${host}\n\n> Replace with a concise one-line summary of what you sell.\n\n- Pricing & services: ${origin}/services\n- Contact: ${origin}/contact`,
    });
  }
  if (robotsInfo.blockedBots.length > 0) {
    patches.push({
      id: 'unblock-ai-crawlers',
      task: 'machine_discovery',
      format: 'text',
      title: 'Allow AI discovery crawlers in /robots.txt',
      estimatedUplift: 7,
      snippet: robotsInfo.blockedBots.map((b) => `User-agent: ${b}\nAllow: /`).join('\n\n'),
    });
  }
  return patches;
}

function simulateAgentTasks(input = {}) {
  const url = normalizeUrl(input.url || 'https://example.com');
  const origin = safeOrigin(url || 'https://example.com');
  const host = safeHost(url || 'https://example.com');
  const html = String(input.html || '').slice(0, MAX_INPUT_BYTES);
  const llmsTxt = String(input.llmsTxt || '').slice(0, MAX_INPUT_BYTES);
  const robotsTxt = String(input.robotsTxt || '').slice(0, MAX_INPUT_BYTES);

  const visibleText = stripTags(html);
  const jsonLd = extractJsonLdObjects(html);
  const invalidJsonLd = hasInvalidJsonLd(html);
  const spaShellOnly = detectSpaShellOnly(html, visibleText);

  const evidenceDigest = crypto
    .createHash('sha256')
    .update(JSON.stringify({ protocol: PROTOCOL, url, html, llmsTxt, robotsTxt }))
    .digest('hex');

  // ── Task 1: find_price (0–30 pts) ─────────────────────────────────────────
  const hasJsonLdPrice = jsonLd.some((obj) => {
    const type = String(obj['@type'] || '');
    if (obj.price != null && obj.priceCurrency) return true;
    if (obj.offers && (obj.offers.price != null || (Array.isArray(obj.offers) && obj.offers.some((o) => o && o.price != null)))) return true;
    return /Offer|AggregateOffer/i.test(type) && (obj.price != null || obj.lowPrice != null);
  });
  const hasMicrodataPrice = /itemprop\s*=\s*["']price["']/i.test(html);
  const hasVisiblePrice = /(?:[$€£]\s*\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?\s*(?:USD|EUR|GBP|BTC|sats))/i.test(visibleText);
  const hasPricingLink = /<a[^>]+href\s*=\s*["'][^"']*\/(?:pricing|plans|services|tariffs|prices)(?:[/?#"']|$)/i.test(html);

  let priceScore = 0;
  let priceStatus = 'FAIL';
  const priceSignals = [];
  if (hasJsonLdPrice) { priceSignals.push('jsonld_offer_price'); priceScore += 16; }
  if (hasMicrodataPrice) { priceSignals.push('microdata_itemprop_price'); priceScore += 8; }
  if (hasVisiblePrice) { priceSignals.push('visible_currency_amount'); priceScore += 14; }
  if (hasPricingLink) { priceSignals.push('pricing_or_services_link'); priceScore += 6; }
  priceScore = Math.min(30, priceScore);
  if (priceScore >= 20 || (hasJsonLdPrice && hasVisiblePrice)) priceStatus = 'PASS';
  else if (priceScore > 0) priceStatus = 'PARTIAL';

  // ── Task 2: find_checkout_or_lead (0–30 pts) ──────────────────────────────
  const hasCheckoutLink = /<a[^>]+href\s*=\s*["'][^"']*(?:checkout|buy|order|book|demo|signup|register|get-started|start)(?:[/?#"']|$)/i.test(html);
  const hasForm = /<form\b[^>]*>/i.test(html);
  const hasPostForm = /<form\b[^>]*method\s*=\s*["']post["']/i.test(html);
  const hasApiCheckoutHint = /\/api\/(?:checkout|orders|leads|quote)/i.test(html);

  let actionScore = 0;
  let actionStatus = 'FAIL';
  const actionSignals = [];
  if (hasCheckoutLink) { actionSignals.push('static_action_link'); actionScore += 16; }
  if (hasForm) { actionSignals.push('html_form'); actionScore += 10; }
  if (hasPostForm) { actionSignals.push('html_post_form'); actionScore += 6; }
  if (hasApiCheckoutHint) { actionSignals.push('api_action_endpoint'); actionScore += 8; }
  actionScore = Math.min(30, actionScore);
  if (actionScore >= 20 || (hasCheckoutLink && (hasForm || hasApiCheckoutHint))) actionStatus = 'PASS';
  else if (actionScore > 0) actionStatus = 'PARTIAL';

  // ── Task 3: find_contact (0–25 pts) ───────────────────────────────────────
  const hasMailto = /href\s*=\s*["']mailto:[^"'\s]+["']/i.test(html);
  const hasTel = /href\s*=\s*["']tel:[^"'\s]+["']/i.test(html);
  const hasContactLink = /<a[^>]+href\s*=\s*["'][^"']*\/(?:contact|support|help|enterprise)(?:[/?#"']|$)/i.test(html);
  const hasJsonLdContact = jsonLd.some((obj) => Boolean(obj.contactPoint || obj.email || obj.telephone));

  let contactScore = 0;
  let contactStatus = 'FAIL';
  const contactSignals = [];
  if (hasMailto) { contactSignals.push('mailto_link'); contactScore += 12; }
  if (hasTel) { contactSignals.push('tel_link'); contactScore += 5; }
  if (hasContactLink) { contactSignals.push('contact_page_link'); contactScore += 8; }
  if (hasJsonLdContact) { contactSignals.push('jsonld_contact_point'); contactScore += 10; }
  contactScore = Math.min(25, contactScore);
  if (contactScore >= 18 || (hasMailto && (hasContactLink || hasJsonLdContact))) contactStatus = 'PASS';
  else if (contactScore > 0) contactStatus = 'PARTIAL';

  // ── Machine discovery bonus (0–15 pts) ────────────────────────────────────
  const llmsPresent = llmsTxt.trim().length > 20;
  const robotsInfo = analyzeRobotsAiAccess(robotsTxt);
  let discoveryScore = 0;
  if (llmsPresent) discoveryScore += 8;
  if (robotsInfo.allowed) discoveryScore += 7;

  const score = Math.min(100, priceScore + actionScore + contactScore + discoveryScore);

  const tasks = {
    find_price: {
      status: priceStatus,
      score: priceScore,
      maxScore: 30,
      signals: priceSignals,
    },
    find_checkout_or_lead: {
      status: actionStatus,
      score: actionScore,
      maxScore: 30,
      signals: actionSignals,
    },
    find_contact: {
      status: contactStatus,
      score: contactScore,
      maxScore: 25,
      signals: contactSignals,
    },
  };

  const blockers = [];
  if (spaShellOnly) blockers.push({ code: 'SPA_SHELL_ONLY', severity: 'high', message: 'Page appears to be an empty JS shell; non-executing agents see almost no content.' });
  if (invalidJsonLd) blockers.push({ code: 'INVALID_JSON_LD', severity: 'medium', message: 'At least one application/ld+json block failed JSON parsing.' });
  if (priceStatus === 'FAIL') blockers.push({ code: 'NO_PRICE_FOUND', severity: 'high', message: 'No visible or structured price/currency or pricing link found.' });
  if (priceStatus === 'PARTIAL') blockers.push({ code: 'WEAK_PRICE_SIGNAL', severity: 'medium', message: 'Price signal is incomplete; add structured JSON-LD Offer + visible currency.' });
  if (actionStatus === 'FAIL') blockers.push({ code: 'NO_ACTION_PATH', severity: 'high', message: 'No static checkout, booking, demo, or lead-capture path found.' });
  if (contactStatus === 'FAIL') blockers.push({ code: 'NO_CONTACT_PATH', severity: 'high', message: 'No mailto:, tel:, /contact link, or schema ContactPoint found.' });
  if (!llmsPresent) blockers.push({ code: 'MISSING_LLMS_TXT', severity: 'low', message: 'No /llms.txt agent discovery summary provided.' });
  if (robotsInfo.blockedBots.length > 0) blockers.push({ code: 'AI_CRAWLERS_BLOCKED', severity: 'medium', message: `robots.txt blocks AI discovery bots: ${robotsInfo.blockedBots.join(', ')}.` });

  const traversalPath = [
    { step: 1, node: 'fetch_html', status: html.trim() ? 'PASS' : 'FAIL', detail: html.trim() ? `${html.length} bytes HTML` : 'Empty HTML' },
    { step: 2, node: 'find_price', status: priceStatus, detail: priceSignals.join(', ') || 'missing' },
    { step: 3, node: 'find_checkout_or_lead', status: actionStatus, detail: actionSignals.join(', ') || 'missing' },
    { step: 4, node: 'find_contact', status: contactStatus, detail: contactSignals.join(', ') || 'missing' },
    { step: 5, node: 'verify_agent_discovery', status: llmsPresent && robotsInfo.allowed ? 'PASS' : (llmsPresent || robotsInfo.allowed ? 'PARTIAL' : 'FAIL'), detail: `llmsTxt=${llmsPresent}, aiBotsAllowed=${robotsInfo.allowed}` },
  ];

  const fixPatches = buildFixPatches({ url, host, origin, tasks, llmsPresent, robotsInfo });
  const rawUplift = fixPatches.reduce((sum, p) => sum + (p.estimatedUplift || 0), 0);
  const projectedScoreAfterFixes = Math.min(100, score + rawUplift);

  return {
    ok: true,
    protocol: PROTOCOL,
    mode: 'deterministic_scripted_simulation',
    isLiveLlmAgent: false,
    disclosure: 'Deterministic scripted probe over provided HTML/robots.txt/llms.txt — not a live LLM agent session.',
    url,
    host,
    evidenceDigest,
    score,
    scoreMax: 100,
    projectedScoreAfterFixes,
    projectedLabel: 'projected_deterministic_estimate',
    machineDiscovery: {
      score: discoveryScore,
      maxScore: 15,
      llmsTxtPresent: llmsPresent,
      robotsTxtPresent: robotsInfo.present,
      blockedAiBots: robotsInfo.blockedBots,
      spaShellOnly,
      invalidJsonLd,
    },
    tasks,
    traversalPath,
    blockers,
    fixPatches,
    allMoneyTasksPass: priceStatus === 'PASS' && actionStatus === 'PASS' && contactStatus === 'PASS',
  };
}

function getStatus() {
  return {
    ok: true,
    module: 'agent-task-simulation',
    protocol: PROTOCOL,
    mode: 'deterministic_scripted_simulation',
    isLiveLlmAgent: false,
  };
}

module.exports = {
  PROTOCOL,
  simulateAgentTasks,
  getStatus,
};
