'use strict';

/**
 * CLONESHIELD/1.0 — Scam, Phishing & Lookalike Domain Checker.
 *
 * Pure, stateless, zero-dependency offline analysis engine (zero outbound
 * fetches, zero SSRF, zero side effects on require()).
 *
 * Inspects a suspicious URL, domain, or payment link against objective risk
 * signals:
 *   - IDN homograph / punycode (`xn--`) and mixed Unicode scripts (Cyrillic/Greek)
 *   - credential-masking `@` tricks inside URLs (`https://bank.com@evil.xyz`)
 *   - raw IP-address hosts & non-HTTPS payment/login paths
 *   - excessive subdomains impersonating known brands (`paypal.com.verify.zip`)
 *   - Levenshtein typosquatting against caller-supplied official domain or major brands
 *   - high-abuse disposable TLDs & urgent lure keywords
 *   - generates ready-to-host `/.well-known/zeusai-official-domain.json` snippet
 *
 * Honest scope: heuristic check only — never guarantees a URL is 100% safe or
 * proves a site is fraudulent without independent verification.
 */

const crypto = require('crypto');

const PROTOCOL = 'CLONESHIELD/1.0';

const HIGH_ABUSE_TLDS = new Set([
  'zip', 'mov', 'click', 'top', 'xyz', 'tk', 'ml', 'ga', 'cf', 'gq',
  'icu', 'vip', 'shop', 'buzz', 'rest', 'work', 'support', 'cam', 'monster',
]);

const KNOWN_BRANDS = Object.freeze([
  'paypal.com',
  'stripe.com',
  'google.com',
  'apple.com',
  'microsoft.com',
  'amazon.com',
  'binance.com',
  'coinbase.com',
  'kraken.com',
  'metamask.io',
  'ledger.com',
  'revolut.com',
  'wise.com',
  'dhl.com',
  'ups.com',
  'fedex.com',
  'github.com',
  'cloudflare.com',
  'shopify.com',
  'facebook.com',
  'instagram.com',
  'whatsapp.com',
  'telegram.org',
  'zeusai.pro',
]);

const SHORTENER_HOSTS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 'ow.ly', 'goo.gl',
]);

const URGENT_LURE_RE = /(?:verify|suspend|locked|urgent|kyc|refund|claim|airdrop|wallet|seed|signin|login|password|invoice|secure|update|billing|recovery|2fa|confirm)/i;

function sha256(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function levenshtein(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const prev = new Array(t.length + 1);
  const curr = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j += 1) prev[j] = curr[j];
  }
  return prev[t.length];
}

function normalizeHost(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    return new URL(s).hostname.replace(/^www\./, '').toLowerCase();
  } catch (_) {
    return String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#:].*$/, '');
  }
}

function registrableLabel(host) {
  const parts = String(host || '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  return parts.slice(-2).join('.');
}

function sldOf(domain) {
  const parts = registrableLabel(domain).split('.');
  return parts[0] || '';
}

function detectMixedScript(text) {
  const hasLatin = /[a-z]/i.test(text);
  const hasCyrillic = /[\u0400-\u04FF]/.test(text);
  const hasGreek = /[\u0370-\u03FF]/.test(text);
  return hasLatin && (hasCyrillic || hasGreek);
}

function isIpHost(host) {
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || /^\[[0-9a-f:]+\]$/i.test(host);
}

function buildOfficialDomainManifest(officialDomain) {
  const dom = normalizeHost(officialDomain) || 'your-brand.example';
  return {
    protocol: 'zeusai-official-domain/1.0',
    officialDomain: dom,
    verifiedPath: `https://${dom}/.well-known/zeusai-official-domain.json`,
    allowedCheckoutDomains: [dom],
    publicVerifier: 'https://zeusai.pro/scam-shield',
    generatedAt: new Date().toISOString(),
    note: 'Host this JSON at /.well-known/zeusai-official-domain.json and optionally dual-sign it with HYBRID-PQ-ATTEST/1.0 (Ed25519 + ML-DSA-65).',
  };
}

function checkLink(input) {
  const rawInput = typeof input === 'string'
    ? input.trim()
    : String((input && (input.url || input.link || input.domain)) || '').trim();
  const officialRaw = input && typeof input === 'object' ? String(input.officialDomain || '').trim() : '';

  if (!rawInput) {
    return { ok: false, error: 'empty_url', message: 'Paste a URL or domain to inspect.' };
  }

  const candidateUrl = /^https?:\/\//i.test(rawInput) ? rawInput : 'https://' + rawInput;
  const hasExplicitHttp = /^http:\/\//i.test(rawInput);
  let parsed = null;
  try {
    parsed = new URL(candidateUrl);
  } catch (_) {
    parsed = null;
  }

  const host = parsed ? parsed.hostname.toLowerCase().replace(/^www\./, '') : normalizeHost(rawInput);
  const baseDomain = registrableLabel(host);
  const tld = host.includes('.') ? host.split('.').pop() : '';
  const pathAndQuery = parsed ? (parsed.pathname + parsed.search) : '';
  const flags = [];
  let riskScore = 0;

  const addFlag = (id, severity, weight, title, detail) => {
    flags.push({ id, severity, weight, title, detail });
    riskScore += weight;
  };

  // 1. Credential-masking @ inside authority (`https://paypal.com@evil.xyz`).
  if (/^https?:\/\/[^/?#]*@/i.test(rawInput) || (parsed && (parsed.username || parsed.password))) {
    addFlag(
      'authority_at_mask',
      'critical',
      45,
      'URL uses "@" userinfo masking trick',
      'Text before "@" is ignored by browsers as a username; the real destination is the host after "@".'
    );
  }

  // 2. Punycode / IDN homograph & mixed Unicode scripts.
  if (host.includes('xn--') || rawInput.toLowerCase().includes('xn--')) {
    addFlag(
      'punycode_idn',
      'high',
      30,
      'Punycode / internationalized domain (xn--)',
      `Host "${host}" uses Punycode encoding, commonly used to imitate familiar letters.`
    );
  }
  if (detectMixedScript(rawInput)) {
    addFlag(
      'mixed_unicode_script',
      'critical',
      42,
      'Mixed Latin + Cyrillic/Greek homograph characters',
      'The link mixes alphabets to visually impersonate a trusted domain.'
    );
  }

  // 3. IP-literal host.
  if (isIpHost(host)) {
    addFlag(
      'ip_literal_host',
      'high',
      32,
      'Raw IP address instead of a brand domain',
      `Host "${host}" bypasses normal domain reputation and brand verification.`
    );
  }

  // 4. Explicit unencrypted HTTP.
  if (hasExplicitHttp) {
    addFlag(
      'unencrypted_http',
      'medium',
      18,
      'Unencrypted HTTP link (no TLS)',
      'Never enter passwords, card details, or personal data over plain http://.'
    );
  }

  // 5. URL shortener masking true destination.
  if (SHORTENER_HOSTS.has(host)) {
    addFlag(
      'url_shortener',
      'medium',
      20,
      'URL shortener hides final destination',
      `Shortener "${host}" obscures where the click actually lands; verify before opening.`
    );
  }

  // 6. Excessive subdomain nesting.
  const dotParts = host.split('.').filter(Boolean);
  if (dotParts.length >= 4 && !isIpHost(host)) {
    addFlag(
      'excessive_subdomains',
      'medium',
      18,
      'Deeply nested subdomains',
      `Host has ${dotParts.length} labels (${host}). Phishing links frequently place a brand name in subdomains.`
    );
  }

  // 7. Brand impersonation inside subdomain or typosquat distance.
  const compareTargets = [...KNOWN_BRANDS];
  const officialHost = officialRaw ? normalizeHost(officialRaw) : '';
  const officialBase = officialHost ? registrableLabel(officialHost) : '';
  if (officialBase && !compareTargets.includes(officialBase)) compareTargets.unshift(officialBase);

  const hostSld = sldOf(baseDomain);
  let matchedOfficialExact = false;
  if (officialBase && (baseDomain === officialBase || host === officialHost)) {
    matchedOfficialExact = true;
  }

  for (const target of compareTargets) {
    const tBase = registrableLabel(target);
    const tSld = sldOf(tBase);
    if (!tSld || baseDomain === tBase) continue;
    const isCallerOfficial = Boolean(officialBase && tBase === officialBase);

    // Brand name embedded in subdomain or host path while baseDomain differs.
    if (tSld.length >= 4 && host.includes(tSld)) {
      addFlag(
        isCallerOfficial ? 'official_brand_impersonation' : 'brand_name_in_wrong_domain',
        'critical',
        isCallerOfficial ? 45 : 34,
        `Mentions "${tBase}" on unrelated domain "${baseDomain}"`,
        `The real domain owner is "${baseDomain}", not "${tBase}".`
      );
      break;
    }

    // Typosquatting Levenshtein distance 1-2 on SLD (length >= 5 to avoid noisy short-word matches).
    if (tSld.length >= 5 && hostSld.length >= 4) {
      const dist = levenshtein(hostSld, tSld);
      if (dist > 0 && dist <= 2) {
        addFlag(
          isCallerOfficial ? 'official_domain_typosquat' : 'known_brand_typosquat',
          'high',
          isCallerOfficial ? 40 : 30,
          `Lookalike typosquat of "${tBase}" (edit distance ${dist})`,
          `"${baseDomain}" differs from "${tBase}" by only ${dist} character(s).`
        );
        break;
      }
    }
  }

  // 8. High-abuse TLD.
  if (tld && HIGH_ABUSE_TLDS.has(tld)) {
    addFlag(
      'high_abuse_tld',
      'low',
      12,
      `Frequently abused TLD (.${tld})`,
      `Domains ending in .${tld} appear disproportionately in short-lived scam campaigns; verify independently.`
    );
  }

  // 9. Urgent lure keywords in domain or path.
  const lureMatch = URGENT_LURE_RE.exec(host + ' ' + pathAndQuery);
  if (lureMatch && !KNOWN_BRANDS.includes(baseDomain) && !matchedOfficialExact) {
    addFlag(
      'urgent_lure_keyword',
      'low',
      10,
      `Sensitive action keyword ("${lureMatch[0]}") in link`,
      'Phishing links commonly combine login/refund/airdrop/KYC terms with newly registered or lookalike domains.'
    );
  }

  // 10. Suspicious double-hyphen or long random token subdomain.
  if (/(?:--[a-z0-9]{4,}|[a-z0-9]{24,})/i.test(host)) {
    addFlag(
      'suspicious_host_pattern',
      'low',
      8,
      'Unusual long or generated hostname pattern',
      `Host "${host}" contains a long generated-looking segment.`
    );
  }

  const finalRisk = Math.max(0, Math.min(100, riskScore));
  let verdict = 'no_obvious_signals';
  if (finalRisk >= 55 || flags.some((f) => f.severity === 'critical')) verdict = 'high_risk';
  else if (finalRisk >= 22) verdict = 'caution';

  const reportDigest = sha256(JSON.stringify({
    protocol: PROTOCOL,
    host,
    baseDomain,
    officialBase: officialBase || null,
    finalRisk,
    verdict,
    flagIds: flags.map((f) => f.id),
  }));

  return {
    ok: true,
    protocol: PROTOCOL,
    checkedAt: new Date().toISOString(),
    inputUrl: rawInput.slice(0, 300),
    host,
    baseDomain,
    tld: tld || null,
    officialDomain: officialBase || null,
    matchesCallerOfficialDomain: matchedOfficialExact,
    riskScore: finalRisk,
    trustScore: 100 - finalRisk,
    verdict,
    reportDigest,
    flags,
    officialDomainSnippet: officialBase ? buildOfficialDomainManifest(officialBase) : buildOfficialDomainManifest(baseDomain),
    honestyNote: 'Offline heuristic link check only (zero outbound requests to the target URL, zero SSRF). A low risk score does not guarantee a site is legitimate, and a flag does not prove fraud. Verify directly via official bookmarks.',
    upgradePath: {
      kitSku: 'instant-scam-clone-shield-kit',
      kitPriceUsd: 79,
      monitorSku: 'instant-brand-monitor-starter',
      monitorPriceUsd: 349,
      checkoutUrl: '/checkout/?plan=instant-scam-clone-shield-kit',
    },
  };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    knownBrandsChecked: KNOWN_BRANDS.length,
    stateless: true,
    outboundFetches: false,
    honesty: {
      worldFirstClaimed: false,
      guaranteesZeroFraud: false,
    },
  };
}

module.exports = {
  PROTOCOL,
  KNOWN_BRANDS,
  levenshtein,
  normalizeHost,
  buildOfficialDomainManifest,
  checkLink,
  getStatus,
};
