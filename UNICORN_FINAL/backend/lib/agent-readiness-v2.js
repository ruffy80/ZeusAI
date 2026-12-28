'use strict';

/**
 * WP-094: Agent-readiness checks v2 (pure, zero side effects on require).
 *
 * Evaluates deterministic, verifiable signals that shopping/browser AI agents
 * rely on without fabricating rankings, citations, or policy claims:
 *   1. Standard `autocomplete` attributes on login/checkout/contact inputs.
 *   2. Accessible labels (<label for>, wrapping <label>, aria-label, aria-labelledby).
 *   3. `/.well-known/change-password` status (only when measured & supplied).
 *   4. Commercial facts (total/price, shipping, returns) in HTML + Product/Offer JSON-LD.
 *   5. Optional GBP local suspension-risk note (strictly framed as "reported risk",
 *      never claimed as official Google policy — passes WP-081 honesty gate).
 */

const AUTOCOMPLETE_SENSITIVE = /(email|e-mail|password|pass|pwd|name|first|last|phone|tel|address|street|city|zip|postal|country|state|card|cc-|cvv|cvc|exp|iban|billing|shipping)/i;
const SKIP_INPUT_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);

function stripScriptsAndComments(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b(?![^>]*application\/ld\+json)[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
}

function getAttr(tag, name) {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = String(tag || '').match(re);
  if (!m) return '';
  return String(m[1] ?? m[2] ?? m[3] ?? '').trim();
}

function extractJsonLdObjects(html) {
  const out = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      if (Array.isArray(parsed)) out.push(...parsed);
      else if (parsed && Array.isArray(parsed['@graph'])) out.push(...parsed['@graph']);
      else if (parsed && typeof parsed === 'object') out.push(parsed);
    } catch (_) { /* ignore malformed JSON-LD */ }
  }
  return out;
}

function hasProductFact(nodes, checkFn) {
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const t = String(node['@type'] || '');
    if (/Product|Offer|Service/i.test(t) && checkFn(node)) return true;
    if (node.offers) {
      const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
      if (offers.some((o) => o && typeof o === 'object' && checkFn(o))) return true;
    }
  }
  return false;
}

function checkAutocomplete(html) {
  const inputRe = /<input\b[^>]*>/gi;
  let relevant = 0;
  let withAutocomplete = 0;
  const missing = [];
  let m;
  while ((m = inputRe.exec(html)) !== null) {
    const tag = m[0];
    const type = (getAttr(tag, 'type') || 'text').toLowerCase();
    if (SKIP_INPUT_TYPES.has(type)) continue;
    const hint = `${type} ${getAttr(tag, 'name')} ${getAttr(tag, 'id')} ${getAttr(tag, 'placeholder')}`;
    if (!AUTOCOMPLETE_SENSITIVE.test(hint)) continue;
    relevant += 1;
    const ac = getAttr(tag, 'autocomplete');
    if (ac && ac.toLowerCase() !== 'off') withAutocomplete += 1;
    else missing.push(getAttr(tag, 'name') || getAttr(tag, 'id') || type);
  }
  if (relevant === 0) {
    return {
      id: 'autocomplete_attributes',
      status: 'not_applicable',
      evidence: 'No login/checkout/contact inputs detected.',
      fix: null,
    };
  }
  const ok = missing.length === 0;
  return {
    id: 'autocomplete_attributes',
    status: ok ? 'pass' : 'fail',
    evidence: `${withAutocomplete}/${relevant} sensitive inputs carry standard autocomplete tokens${missing.length ? ` (missing: ${missing.slice(0, 5).join(', ')})` : ''}.`,
    fix: ok ? null : 'Add standard HTML autocomplete attributes (e.g. autocomplete="email", "current-password", "street-address", "cc-number") so browsers and agents fill forms reliably.',
  };
}

function checkLabelledForms(html) {
  const forIds = new Set();
  const labelRe = /<label\b[^>]*>/gi;
  let lm;
  while ((lm = labelRe.exec(html)) !== null) {
    const f = getAttr(lm[0], 'for');
    if (f) forIds.add(f);
  }
  // Collect controls nested directly inside <label>...</label>.
  const wrappedIds = new Set();
  const wrappedSnippets = html.match(/<label\b[^>]*>[\s\S]*?<\/label>/gi) || [];
  let wrappedCount = 0;
  for (const snippet of wrappedSnippets) {
    if (/<(?:input|select|textarea)\b/i.test(snippet)) {
      wrappedCount += 1;
      const inner = snippet.match(/<(?:input|select|textarea)\b[^>]*>/i);
      if (inner) {
        const innerId = getAttr(inner[0], 'id');
        if (innerId) wrappedIds.add(innerId);
      }
    }
  }

  const ctrlRe = /<(input|select|textarea)\b[^>]*>/gi;
  let total = 0;
  let labelled = 0;
  const unlabelled = [];
  let cm;
  while ((cm = ctrlRe.exec(html)) !== null) {
    const tag = cm[0];
    const kind = cm[1].toLowerCase();
    const type = kind === 'input' ? (getAttr(tag, 'type') || 'text').toLowerCase() : kind;
    if (SKIP_INPUT_TYPES.has(type)) continue;
    total += 1;
    const id = getAttr(tag, 'id');
    const aria = getAttr(tag, 'aria-label') || getAttr(tag, 'aria-labelledby');
    const isLabelled = Boolean(aria || (id && (forIds.has(id) || wrappedIds.has(id))));
    if (isLabelled) labelled += 1;
    else unlabelled.push(id || getAttr(tag, 'name') || type);
  }
  // When anonymous controls are wrapped in <label>, credit up to anonymousWrapped.
  const anonymousWrapped = Math.max(0, wrappedCount - wrappedIds.size);
  if (unlabelled.length > 0 && anonymousWrapped > 0) {
    const bonus = Math.min(unlabelled.length, anonymousWrapped);
    labelled += bonus;
    unlabelled.splice(0, bonus);
  }
  if (total === 0) {
    return {
      id: 'labelled_forms',
      status: 'not_applicable',
      evidence: 'No interactive form fields detected.',
      fix: null,
    };
  }
  const ok = unlabelled.length === 0;
  return {
    id: 'labelled_forms',
    status: ok ? 'pass' : 'fail',
    evidence: `${labelled}/${total} form controls have an explicit label or aria-label${unlabelled.length ? ` (missing: ${unlabelled.slice(0, 5).join(', ')})` : ''}.`,
    fix: ok ? null : 'Associate every <input>, <select>, and <textarea> with a <label for="id"> or descriptive aria-label.',
  };
}

function checkChangePassword(changePasswordStatus) {
  if (changePasswordStatus == null) {
    return {
      id: 'well_known_change_password',
      status: 'not_checked',
      evidence: 'Endpoint /.well-known/change-password was not probed.',
      fix: 'Redirect /.well-known/change-password (HTTP 302/303) to your account password-change URL.',
    };
  }
  const code = Number(changePasswordStatus);
  const ok = code === 200 || code === 301 || code === 302 || code === 303 || code === 307 || code === 308;
  return {
    id: 'well_known_change_password',
    status: ok ? 'pass' : 'fail',
    evidence: `/.well-known/change-password returned HTTP ${Number.isFinite(code) ? code : 'invalid'}.`,
    fix: ok ? null : 'Serve or redirect /.well-known/change-password to your password reset/change page.',
  };
}

function checkCommercialFacts(html, jsonLd) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const hasPrice = hasProductFact(jsonLd, (n) => n.price != null || n.lowPrice != null)
    || /\$\s?\d+(?:[.,]\d{2})?|€\s?\d+|£\s?\d+/i.test(text);
  const hasShipping = hasProductFact(jsonLd, (n) => Boolean(n.shippingDetails))
    || /\b(shipping|delivery|digital delivery|instant download|file delivery)\b/i.test(text);
  const hasReturns = hasProductFact(jsonLd, (n) => Boolean(n.hasMerchantReturnPolicy))
    || /\b(refund|return policy|returns|fix-or-refund)\b/i.test(text);

  const present = [hasPrice && 'price', hasShipping && 'shipping/delivery', hasReturns && 'returns/refund'].filter(Boolean);
  const missing = [!hasPrice && 'price', !hasShipping && 'shipping/delivery', !hasReturns && 'returns/refund'].filter(Boolean);
  const ok = missing.length === 0;
  return {
    id: 'commercial_facts_present',
    status: ok ? 'pass' : 'fail',
    evidence: `Found: ${present.length ? present.join(', ') : 'none'}${missing.length ? `; missing: ${missing.join(', ')}` : ''}.`,
    fix: ok ? null : 'Expose total delivered price, shipping/delivery terms, and return/refund policy in visible HTML and Product/Offer JSON-LD.',
  };
}

function checkGbpLocalRisk(opts) {
  if (!opts || opts.hasDisplayedAddress == null || opts.isSharedOrVirtualOffice == null) {
    return null;
  }
  const atRisk = Boolean(opts.hasDisplayedAddress) && Boolean(opts.isSharedOrVirtualOffice);
  return {
    id: 'gbp_local_risk_flag',
    status: atRisk ? 'fail' : 'pass',
    evidence: atRisk
      ? 'Displayed street address paired with a shared/virtual-office location type.'
      : 'No displayed shared/virtual-office address risk flagged.',
    fix: atRisk
      ? 'Reported risk (practitioner reports, 2026-12-27; not confirmed Google policy): verify Google Business Profile service-area eligibility before displaying a shared/virtual-office address.'
      : null,
  };
}

/**
 * Evaluate WP-094 agent-readiness v2 checks on raw HTML + optional probe inputs.
 */
function evaluateAgentReadinessV2(opts = {}) {
  const rawHtml = String(opts.html || '');
  const cleanHtml = stripScriptsAndComments(rawHtml);
  const jsonLd = extractJsonLdObjects(rawHtml);
  const checks = [
    checkAutocomplete(cleanHtml),
    checkLabelledForms(cleanHtml),
    checkChangePassword(opts.changePasswordStatus),
    checkCommercialFacts(cleanHtml, jsonLd),
  ];
  const gbp = checkGbpLocalRisk(opts);
  if (gbp) checks.push(gbp);

  const measured = checks.filter((c) => c.status === 'pass' || c.status === 'fail');
  const passed = measured.filter((c) => c.status === 'pass').length;
  const score = measured.length ? Math.round((passed / measured.length) * 100) : null;

  return {
    protocol: 'zeusai-agent-readiness-v2/1.0',
    measuredChecks: measured.length,
    passedChecks: passed,
    score,
    checks,
    honestyNote: 'Readiness signals only — passing these checks improves machine legibility but does not guarantee AI recommendations, rankings, or citations.',
  };
}

module.exports = { evaluateAgentReadinessV2 };
