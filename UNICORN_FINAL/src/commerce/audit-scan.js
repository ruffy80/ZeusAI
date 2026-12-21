'use strict';

const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const net = require('net');
const { URL } = require('url');

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function loopbackAllowed() {
  return process.env.AUDIT_SCAN_ALLOW_LOOPBACK === '1';
}

// Own canonical domain: on the production host, zeusai.pro often resolves
// via /etc/hosts / split-horizon DNS to 127.0.0.1 (or hairpin to the
// server's own public IP fails), so the generic SSRF guard correctly
// rejected the self-scan as blocked_host -> target_unreachable. The fix
// is narrow: for the canonical own host only, resolve through public DNS
// (dns.resolve4/6 bypass the hosts file) and pin the connection to that
// public address. If public resolution or the pinned connection fails,
// fall back to loopback ONLY for the public scan paths below, with Host
// and TLS SNI still pinned to the canonical name and ports 80/443 only.
// No other hostname gains any private-address access.
const OWN_CANONICAL_HOSTS = new Set(['zeusai.pro', 'www.zeusai.pro']);
const OWN_LOOPBACK_PATHS = new Set(['/', '/robots.txt', '/llms.txt', '/sitemap.xml']);

function ownHosts() {
  const hosts = new Set(OWN_CANONICAL_HOSTS);
  try {
    const configured = new URL(String(process.env.PUBLIC_APP_URL || '').trim()).hostname
      .toLowerCase().replace(/\.$/, '');
    // Server-configured canonical host only; never an IP or local name.
    if (configured.includes('.') && !net.isIP(configured)
      && configured !== 'localhost' && !configured.endsWith('.local')
      && !configured.endsWith('.internal')) hosts.add(configured);
  } catch (_) { /* unset/invalid PUBLIC_APP_URL: canonical set stands */ }
  return hosts;
}

function isOwnHost(hostname) {
  return ownHosts().has(hostNameLiteral(hostname));
}

function ownLoopbackAllowed(url) {
  if (!url || !isOwnHost(url.hostname)) return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '80' && url.port !== '443') return false;
  return OWN_LOOPBACK_PATHS.has(url.pathname || '/');
}

function isPrivateIp(ip) {
  const kind = net.isIP(String(ip || ''));
  if (kind === 4) {
    const parts = String(ip).split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (kind === 6) {
    const n = String(ip).toLowerCase();
    if (n === '::1' || n === '::') return true;
    if (n.startsWith('fe80:') || n.startsWith('fc') || n.startsWith('fd')) return true;
    if (n.startsWith('::ffff:')) return isPrivateIp(n.slice(7));
    return false;
  }
  return true;
}

function hostNameLiteral(hostname) {
  const name = String(hostname || '').toLowerCase().replace(/\.$/, '');
  // URL.hostname retains IPv6 brackets, net.isIP expects the literal.
  return name.startsWith('[') && name.endsWith(']') ? name.slice(1, -1) : name;
}

function hostBlocked(hostname) {
  const name = hostNameLiteral(hostname);
  if (!name) return 'blocked_host';
  if (name === 'localhost' || name.endsWith('.localhost') || name.endsWith('.local')) return 'blocked_host';
  if (name === 'metadata.google.internal') return 'blocked_host';
  if (net.isIP(name)) {
    if (isPrivateIp(name)) {
      if (loopbackAllowed() && (name === '127.0.0.1' || name === '::1')) return null;
      return 'blocked_host';
    }
  }
  return null;
}

function normalizePublicUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return { ok: false, reason: 'audit_url_required' };
  if (text.length > 300) return { ok: false, reason: 'invalid_url' };
  let candidate = text;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) candidate = 'https://' + candidate;
  let parsed;
  try { parsed = new URL(candidate); } catch (_) {
    return { ok: false, reason: 'invalid_url' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'unsupported_protocol' };
  }
  if (parsed.username || parsed.password) return { ok: false, reason: 'credentials_in_url' };
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443'
    && !(loopbackAllowed() && (parsed.hostname === '127.0.0.1' || parsed.hostname === '::1'))) {
    return { ok: false, reason: 'non_standard_port_blocked' };
  }
  const blocked = hostBlocked(parsed.hostname);
  if (blocked) return { ok: false, reason: blocked };
  parsed.hash = '';
  return { ok: true, url: parsed.toString() };
}

async function resolveOwnPublic(hostname) {
  // Public DNS only (no /etc/hosts): a hosts-file entry pointing the own
  // domain at loopback must not turn into a blocked_host self-scan.
  const settled = await Promise.allSettled([
    dns.resolve4(hostname),
    dns.resolve6(hostname),
  ]);
  const addresses = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) addresses.push(...r.value);
  }
  const publicAddresses = addresses.filter((a) => net.isIP(a) && !isPrivateIp(a));
  if (!publicAddresses.length) {
    const err = new Error(addresses.length ? 'blocked_host' : 'dns_failed');
    err.code = err.message;
    throw err;
  }
  return publicAddresses.find((a) => net.isIP(a) === 4) || publicAddresses[0];
}

async function resolvePublic(hostname) {
  hostname = hostNameLiteral(hostname);
  const blocked = hostBlocked(hostname);
  if (blocked) {
    const err = new Error(blocked);
    err.code = blocked;
    throw err;
  }
  if (net.isIP(hostname)) return hostname;
  if (isOwnHost(hostname)) return resolveOwnPublic(hostname);
  let records = [];
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch (_) {
    const err = new Error('dns_failed');
    err.code = 'dns_failed';
    throw err;
  }
  if (!records.length) {
    const err = new Error('dns_failed');
    err.code = 'dns_failed';
    throw err;
  }
  for (const rec of records) {
    if (isPrivateIp(rec.address) && !(loopbackAllowed() && (rec.address === '127.0.0.1' || rec.address === '::1'))) {
      const err = new Error('blocked_host');
      err.code = 'blocked_host';
      throw err;
    }
  }
  // Prefer IPv4: CI/prod egress often lacks IPv6, and a v6-first answer
  // would make an otherwise public site unreachable (fetch() happy-
  // eyeballs masked this). All records were already private-checked.
  const v4 = records.find((r) => r.family === 4);
  return (v4 || records[0]).address;
}

// Candidate addresses for one hop: the pinned public address first; for
// the own canonical host on a public scan path, loopback second (covers
// hairpin-NAT failure). Every other host gets exactly one public address.
async function candidateAddresses(url) {
  const candidates = [];
  let resolveError = null;
  try {
    candidates.push(await resolvePublic(url.hostname));
  } catch (err) {
    resolveError = err;
  }
  if (ownLoopbackAllowed(url) && !candidates.includes('127.0.0.1')) {
    candidates.push('127.0.0.1');
  }
  if (!candidates.length) throw resolveError || Object.assign(new Error('dns_failed'), { code: 'dns_failed' });
  return candidates;
}

async function requestWithCandidates(url, opts) {
  const candidates = await candidateAddresses(url);
  let lastError = null;
  for (let i = 0; i < candidates.length; i += 1) {
    // Keep total time bounded when a loopback fallback follows: the
    // first (public) attempt gets at most half the caller's budget.
    const attemptOpts = (candidates.length > 1 && i === 0 && opts && opts.timeoutMs)
      ? { ...opts, timeoutMs: Math.max(500, Math.floor(opts.timeoutMs / 2)) }
      : opts;
    try {
      return await requestOnce(url, candidates[i], attemptOpts);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || Object.assign(new Error('fetch_failed'), { code: 'fetch_failed' });
}

function clip(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return text.slice(0, max);
}

function decodeBasic(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function attr(tag, name) {
  const re = new RegExp(name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  const match = re.exec(tag);
  return match ? (match[2] || match[3] || match[4] || '') : '';
}

function measure(html, status, headers, finalUrl) {
  const body = String(html || '');
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body);
  const title = clip(decodeBasic(titleMatch ? titleMatch[1] : ''), 180);
  let description = '';
  const metas = body.match(/<meta\b[^>]*>/gi) || [];
  metas.forEach((tag) => {
    const name = attr(tag, 'name').toLowerCase();
    const property = attr(tag, 'property').toLowerCase();
    if (name === 'description' || property === 'og:description') {
      if (!description) description = clip(decodeBasic(attr(tag, 'content')), 220);
    }
  });
  const h1 = (body.match(/<h1\b/gi) || []).length;
  let canonical = '';
  const links = body.match(/<link\b[^>]*>/gi) || [];
  links.forEach((tag) => {
    if (attr(tag, 'rel').toLowerCase().split(/\s+/).includes('canonical') && !canonical) {
      canonical = clip(attr(tag, 'href'), 300);
    }
  });
  const htmlTag = /<html\b[^>]*>/i.exec(body);
  const lang = htmlTag ? clip(attr(htmlTag[0], 'lang'), 16) : '';
  const images = body.match(/<img\b[^>]*>/gi) || [];
  let missingAlt = 0;
  images.forEach((tag) => {
    if (!attr(tag, 'alt')) missingAlt += 1;
  });
  const checks = [
    { id: 'http_status_200', pass: status === 200, evidence: String(status) },
    { id: 'title_present', pass: title.length > 0, evidence: title || 'missing' },
    { id: 'meta_description_present', pass: description.length > 0, evidence: description || 'missing' },
    { id: 'single_h1', pass: h1 === 1, evidence: String(h1) },
    { id: 'canonical_present', pass: canonical.length > 0, evidence: canonical || 'missing' },
    { id: 'html_lang_present', pass: lang.length > 0, evidence: lang || 'missing' },
  ];
  const headerMap = headers || {};
  const hasJsonLd = /<script[^>]+application\/ld\+json/i.test(body);
  const hasOgImage = metas.some((tag) => attr(tag, 'property').toLowerCase() === 'og:image' && attr(tag, 'content'));
  return {
    fetched: true,
    ok: status > 0,
    status,
    finalUrl,
    score: checks.filter((row) => row.pass).length,
    scoreMax: checks.length,
    checks,
    title,
    description,
    h1,
    canonical,
    lang,
    bytes: Buffer.byteLength(body, 'utf8'),
    contentType: clip(headerMap['content-type'] || '', 80),
    cacheControl: clip(headerMap['cache-control'] || '', 80),
    hsts: clip(headerMap['strict-transport-security'] || '', 120),
    csp: clip(headerMap['content-security-policy'] || '', 120),
    xContentTypeOptions: clip(headerMap['x-content-type-options'] || '', 40),
    referrerPolicy: clip(headerMap['referrer-policy'] || '', 60),
    hasJsonLd,
    hasOgImage,
    images: images.length,
    imagesMissingAlt: missingAlt,
    reason: null,
  };
}

function requestOnce(target, address, opts) {
  const maxBytes = Math.max(1024, Math.min(MAX_BYTES, Number(opts && opts.maxBytes) || MAX_BYTES));
  const timeoutMs = Math.max(500, Math.min(TIMEOUT_MS, Number(opts && opts.timeoutMs) || TIMEOUT_MS));
  return new Promise((resolve, reject) => {
    const lib = target.protocol === 'https:' ? https : http;
    const headers = {
      Host: target.host,
      'User-Agent': 'ZeusAI-Audit/1.0',
      Accept: 'text/html,application/xhtml+xml',
    };
    const req = lib.request({
      protocol: target.protocol,
      hostname: address,
      port: target.port || undefined,
      path: (target.pathname || '/') + target.search,
      method: 'GET',
      headers,
      servername: target.hostname,
      timeout: timeoutMs,
      rejectUnauthorized: true,
    }, (res) => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume();
        resolve({ redirect: res.headers.location, status: code });
        return;
      }
      const chunks = [];
      let size = 0;
      let settled = false;
      const finish = (truncated) => {
        if (settled) return;
        settled = true;
        resolve({
          status: code,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
          finalUrl: target.href,
          truncated: !!truncated,
        });
      };
      res.on('data', (buf) => {
        if (settled) return;
        // A large homepage must not fail the whole scan (own domain:
        // 211 KB > the magnet's old 180 KB cap -> body_too_large ->
        // target_unreachable). Keep the first maxBytes - the head/meta
        // signals the checks read - stop the download, and flag the
        // truncation honestly instead of rejecting.
        if (size + buf.length > maxBytes) {
          const keep = maxBytes - size;
          if (keep > 0) chunks.push(buf.subarray(0, keep));
          size = maxBytes;
          finish(true);
          req.destroy();
          return;
        }
        size += buf.length;
        chunks.push(buf);
      });
      res.on('end', () => finish(false));
    });
    req.on('timeout', () => {
      req.destroy();
      reject(Object.assign(new Error('timeout'), { code: 'timeout' }));
    });
    req.on('error', (err) => {
      reject(Object.assign(new Error(err.code || 'fetch_failed'), { code: err.code || 'fetch_failed' }));
    });
    req.end();
  });
}

function validateFetchUrl(u) {
  if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:')) return 'unsupported_protocol';
  if (u.username || u.password) return 'credentials_in_url';
  const blocked = hostBlocked(u.hostname);
  if (blocked) return blocked;
  if (u.port && u.port !== '80' && u.port !== '443'
    && !(loopbackAllowed() && (u.hostname === '127.0.0.1' || u.hostname === '::1'))) {
    return 'non_standard_port_blocked';
  }
  return null;
}

/**
 * Hardened public fetcher shared by score/magnet/llms tools: DNS-resolved
 * private-IP rejection, redirect revalidation, 80/443 only, byte cap,
 * deadline, no URL credentials. Returns {ok,status,headers,body,finalUrl}
 * or {ok:false,reason}.
 */
async function fetchPublic(raw, opts) {
  let current;
  try { current = new URL(String(raw || '').trim()); } catch (_) {
    return { ok: false, reason: 'invalid_url' };
  }
  const deadline = Date.now() + Math.max(500, Math.min(15000, Number(opts && opts.deadlineMs) || TIMEOUT_MS));
  let redirects = 0;
  while (redirects <= MAX_REDIRECTS) {
    const invalid = validateFetchUrl(current);
    if (invalid) return { ok: false, reason: invalid };
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { ok: false, reason: 'timeout' };
    let result;
    try {
      result = await requestWithCandidates(current, { maxBytes: opts && opts.maxBytes, timeoutMs: remaining });
    } catch (err) {
      return { ok: false, reason: err.code || 'fetch_failed' };
    }
    if (result.redirect) {
      redirects += 1;
      if (redirects > MAX_REDIRECTS) return { ok: false, reason: 'too_many_redirects' };
      try { current = new URL(result.redirect, current); } catch (_) {
        return { ok: false, reason: 'bad_redirect' };
      }
      continue; // loop revalidates protocol/credentials/port/host + DNS
    }
    return { ok: true, status: result.status, headers: result.headers, body: result.body, finalUrl: result.finalUrl, truncated: !!result.truncated };
  }
  return { ok: false, reason: 'too_many_redirects' };
}

async function scan(raw) {
  let current;
  try {
    current = new URL(String(raw || '').trim());
  } catch (_) {
    return { fetched: false, score: null, scoreMax: 6, reason: 'invalid_url', checks: [] };
  }
  const invalid = validateFetchUrl(current);
  if (invalid) {
    return { fetched: false, score: null, scoreMax: 6, reason: invalid, checks: [] };
  }
  let redirects = 0;
  while (redirects <= MAX_REDIRECTS) {
    let result;
    try {
      result = await requestWithCandidates(current);
    } catch (err) {
      return { fetched: false, score: null, scoreMax: 6, reason: err.code || 'fetch_failed', checks: [], requestedUrl: current.href };
    }
    if (result.redirect) {
      redirects += 1;
      if (redirects > MAX_REDIRECTS) {
        return { fetched: false, score: null, scoreMax: 6, reason: 'too_many_redirects', checks: [], requestedUrl: current.href };
      }
      try {
        current = new URL(result.redirect, current);
      } catch (_) {
        return { fetched: false, score: null, scoreMax: 6, reason: 'bad_redirect', checks: [] };
      }
      const redirectInvalid = validateFetchUrl(current);
      if (redirectInvalid) {
        return { fetched: false, score: null, scoreMax: 6, reason: redirectInvalid, checks: [] };
      }
      continue;
    }
    const measured = measure(result.body, result.status, result.headers, result.finalUrl);
    measured.truncated = !!result.truncated;
    measured.requestedUrl = String(raw || '').trim();
    return measured;
  }
  return { fetched: false, score: null, scoreMax: 6, reason: 'too_many_redirects', checks: [] };
}

function urlFromReceipt(receipt) {
  const bags = [
    receipt && receipt.meta && receipt.meta.inputs,
    receipt && receipt.buyer && receipt.buyer.inputs,
    receipt && receipt.inputs,
  ];
  for (const bag of bags) {
    if (!bag || typeof bag !== 'object') continue;
    const direct = bag.url || bag.website || bag.site;
    if (direct) return String(direct).trim();
  }
  return '';
}

function line(id, row) {
  return '- ' + id + ': ' + (row && row.pass ? 'pass' : 'fail') + ' (' + (row ? row.evidence : 'missing') + ')';
}

function render(opts) {
  const seed = opts && opts.seed ? opts.seed : '';
  const quoted = Array.isArray(opts && opts.quoted) ? opts.quoted : [];
  const scanResult = opts && opts.scan;
  const urlLine = quoted.map((row) => String(row)).find((row) => /^url:/i.test(row))
    || (scanResult && scanResult.requestedUrl ? ('url: ' + scanResult.requestedUrl) : 'not on the order. No page was fetched.');
  if (!scanResult || scanResult.fetched !== true || scanResult.score == null) {
    const reason = scanResult && scanResult.reason && scanResult.reason !== 'url_missing'
      ? scanResult.reason
      : null;
    return [
      '## Scorecard',
      'Subject: ' + seed,
      'URL: ' + urlLine,
      reason
        ? 'No score is filled in. Fetch failed: ' + reason + '.'
        : 'No score is filled in. This copy did not fetch the page.',
      '',
      '## SEO findings',
      '- Check the title, the meta description, one H1, and the canonical on that URL.',
      '- Check whether the URL is in the sitemap.',
      '',
      '## Performance',
      '- Check the largest image, render-blocking scripts, and cache headers.',
      '',
      '## Accessibility',
      '- Check contrast, labels on form fields, and keyboard focus.',
      '',
      '## 30-day fix plan',
      '1. Week 1: title, meta, and canonical.',
      '2. Week 2: the largest image and cache headers.',
      '3. Week 3: labels and focus.',
      '4. Week 4: repeat the same checks. Do not invent a score.',
    ].join('\n') + require('./paid-measure-carry').carrySection();
  }
  const byId = {};
  (scanResult.checks || []).forEach((row) => { byId[row.id] = row; });
  const failed = (scanResult.checks || []).filter((row) => !row.pass).map((row) => row.id);
  const plan = failed.length
    ? failed.map((id, index) => (index + 1) + '. Fix ' + id + ' on ' + scanResult.finalUrl + '.')
    : ['1. The six checks passed on the fetched page. No extra fix was invented.'];
  const safeUrl = scanResult.finalUrl || urlLine;
  const safeHost = (() => { try { return new URL(safeUrl).hostname; } catch (_) { return seed || 'your-domain.com'; } })();
  const safeOrigin = (() => { try { return new URL(safeUrl).origin; } catch (_) { return 'https://' + safeHost; } })();
  const safeTitle = scanResult.title || (safeHost + ' — Official Website');
  const safeDesc = scanResult.description || ('Official website and services for ' + safeHost + '.');
  const deployableFixPack = [
    '',
    '## Deployable AI-Search & Security Fix Pack (Copy-Paste Ready)',
    '',
    '### 1. Drop-In `/llms.txt` (Place at `' + safeOrigin + '/llms.txt`)',
    '```markdown',
    '# ' + safeTitle,
    '> ' + safeDesc,
    '',
    '## Canonical URL',
    '- ' + safeUrl,
    '- Sitemap: ' + safeOrigin + '/sitemap.xml',
    '```',
    '',
    '### 2. AI-Search Ready `/robots.txt` (Allows Google, ChatGPT, Perplexity & Claude)',
    '```txt',
    'User-agent: *',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'Sitemap: ' + safeOrigin + '/sitemap.xml',
    '```',
    '',
    '### 3. Drop-In `<head>` SEO, Canonical, OpenGraph & Schema.org JSON-LD',
    '```html',
    '<link rel="canonical" href="' + safeUrl + '" />',
    '<meta name="description" content="' + safeDesc.replace(/"/g, '&quot;') + '" />',
    '<meta property="og:title" content="' + safeTitle.replace(/"/g, '&quot;') + '" />',
    '<meta property="og:description" content="' + safeDesc.replace(/"/g, '&quot;') + '" />',
    '<meta property="og:url" content="' + safeUrl + '" />',
    '<script type="application/ld+json">',
    JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: safeTitle,
      url: safeUrl,
      description: safeDesc,
    }, null, 2),
    '</script>',
    '```',
    '',
    '### 4. Production Security Headers (Nginx / Cloudflare `_headers` / Vercel)',
    '```nginx',
    'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;',
    'add_header X-Content-Type-Options "nosniff" always;',
    'add_header X-Frame-Options "SAMEORIGIN" always;',
    'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
    '```',
  ].join('\n');

  return [
    '## Scorecard',
    'Subject: ' + seed,
    'URL: ' + (scanResult.finalUrl || urlLine),
    'Fetched status: ' + scanResult.status,
    'Measured score: ' + scanResult.score + ' of ' + scanResult.scoreMax + ' checks on this URL. The score is the number of checks that passed. It is not a modeled grade.',
    line('http_status_200', byId.http_status_200),
    line('title_present', byId.title_present),
    line('meta_description_present', byId.meta_description_present),
    line('single_h1', byId.single_h1),
    line('canonical_present', byId.canonical_present),
    line('html_lang_present', byId.html_lang_present),
    '',
    '## SEO findings',
    '- Title: ' + (scanResult.title || 'missing'),
    '- Meta description: ' + (scanResult.description || 'missing'),
    '- H1 count: ' + scanResult.h1,
    '- Canonical: ' + (scanResult.canonical || 'missing'),
    '- Schema.org JSON-LD detected: ' + (scanResult.hasJsonLd ? 'yes' : 'missing'),
    '- OpenGraph og:image detected: ' + (scanResult.hasOgImage ? 'yes' : 'missing'),
    '',
    '## Security headers observed',
    '- Strict-Transport-Security (HSTS): ' + (scanResult.hsts || 'missing'),
    '- Content-Security-Policy (CSP): ' + (scanResult.csp ? 'present' : 'missing'),
    '- X-Content-Type-Options: ' + (scanResult.xContentTypeOptions || 'missing'),
    '- Referrer-Policy: ' + (scanResult.referrerPolicy || 'missing'),
    '',
    '## Performance',
    '- Response bytes read: ' + scanResult.bytes,
    '- Content-Type: ' + (scanResult.contentType || 'not set'),
    '- Cache-Control: ' + (scanResult.cacheControl || 'not set'),
    'These are the headers this fetch read. No lab score was invented.',
    '',
    '## Accessibility',
    '- html lang: ' + (scanResult.lang || 'missing'),
    '- Images in the fetched HTML: ' + scanResult.images,
    '- Images missing an alt attribute: ' + scanResult.imagesMissingAlt,
    '',
    '## 30-day fix plan',
    plan.join('\n'),
    deployableFixPack,
  ].join('\n') + require('./paid-measure-carry').carrySection();
}

module.exports = { scan, render, urlFromReceipt, measure, normalizePublicUrl, fetchPublic, validateFetchUrl, isPrivateIp, isOwnHost, ownLoopbackAllowed };
