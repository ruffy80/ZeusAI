// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-10T18:51:01.986Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

/**
 * QuantumSecurityLayer — Classical Edge Security Auditor & Post-Quantum Readiness Checker.
 *
 * Upgraded from stub to real, stateless, zero-timer security functions:
 *   - scoreSecurityHeaders(headers): grades HTTP security response headers.
 *   - inspectRequest({ path, headers, body }): delegates dead-runtime / sensitive-path
 *     checks to src/security/request-edge.js and adds traversal, prototype-pollution,
 *     and injection signal detection.
 *   - assessTlsReadiness({ tlsVersion, kexGroup, hstsHeader }): checks TLS 1.3 and
 *     hybrid post-quantum key exchange (X25519MLKEM768) readiness.
 *
 * Honesty: no quantum hardware is attached or claimed. Post-quantum signing lives
 * in backend/lib/hybrid-pq-attest.js + backend/modules/innovations-50y/crypto-agility.js.
 */

const requestEdge = require('../../src/security/request-edge');
const cryptoAgility = require('./innovations-50y/crypto-agility');

const PROTO_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)|%2e%2e|%252e%252e/i;
const SQLI_RE = /(?:\bunion\s+(?:all\s+)?select\b|\bor\s+1\s*=\s*1\b|;\s*drop\s+table\b|\bwaitfor\s+delay\b|\bpg_sleep\s*\()/i;
const XSS_RE = /(?:<\s*script\b|javascript\s*:|\bon(?:error|load|click|mouseover)\s*=)/i;

const HEADER_RULES = Object.freeze([
  { name: 'strict-transport-security', weight: 20, label: 'HSTS', check: (v) => /max-age=\d+/i.test(v) && Number((v.match(/max-age=(\d+)/i) || [])[1] || 0) >= 15552000 },
  { name: 'content-security-policy', weight: 25, label: 'CSP', check: (v) => v.length > 0 && !/default-src\s+\*(?:\s|;|$)/i.test(v) },
  { name: 'x-content-type-options', weight: 10, label: 'X-Content-Type-Options', check: (v) => v.toLowerCase().trim() === 'nosniff' },
  { name: 'referrer-policy', weight: 10, label: 'Referrer-Policy', check: (v) => /no-referrer|same-origin|strict-origin/i.test(v) },
  { name: 'permissions-policy', weight: 10, label: 'Permissions-Policy', check: (v) => v.length > 0 },
  { name: 'cross-origin-opener-policy', weight: 10, label: 'COOP', check: (v) => /same-origin/i.test(v) },
  { name: 'cross-origin-resource-policy', weight: 5, label: 'CORP', check: (v) => /same-origin|same-site|cross-origin/i.test(v) },
]);

const PQ_KEX_GROUPS = Object.freeze(['X25519MLKEM768', 'X25519Kyber768Draft00', 'SecP256r1MLKEM768', 'SecP384r1MLKEM1024']);

function normalizeHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined || v === null) continue;
    out[String(k).toLowerCase()] = Array.isArray(v) ? v.join('; ') : String(v);
  }
  return out;
}

function scoreToGrade(score) {
  if (score >= 95) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function hasProtoPollutionKey(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return false;
  for (const key of Object.keys(obj)) {
    if (PROTO_POLLUTION_KEYS.has(key)) return true;
    const val = obj[key];
    if (val && typeof val === 'object' && hasProtoPollutionKey(val, depth + 1)) return true;
  }
  return false;
}

class QuantumSecurityLayer {
  constructor() {
    this.name = 'QuantumSecurityLayer';
    this.builtAt = new Date().toISOString();
    this.futureReady = true;
  }

  scoreSecurityHeaders(rawHeaders) {
    const headers = normalizeHeaders(rawHeaders);
    let score = 0;
    const checks = {};
    const findings = [];
    const recommendations = [];

    for (const rule of HEADER_RULES) {
      const value = headers[rule.name] || '';
      const ok = value ? Boolean(rule.check(value)) : false;
      checks[rule.name] = { present: Boolean(value), ok, weight: rule.weight };
      if (ok) {
        score += rule.weight;
      } else {
        findings.push({
          severity: rule.weight >= 20 ? 'high' : 'medium',
          header: rule.name,
          issue: value ? `${rule.label} header is weak or misconfigured` : `${rule.label} header is missing`,
        });
        recommendations.push(`Configure a strong ${rule.label} (${rule.name}) header.`);
      }
    }

    // Frame protection counts via either X-Frame-Options or CSP frame-ancestors.
    const xfo = headers['x-frame-options'] || '';
    const csp = headers['content-security-policy'] || '';
    const frameOk = /deny|sameorigin/i.test(xfo) || /frame-ancestors\s+(?!\*)/i.test(csp);
    checks['frame-protection'] = { present: Boolean(xfo || /frame-ancestors/i.test(csp)), ok: frameOk, weight: 10 };
    if (frameOk) {
      score += 10;
    } else {
      findings.push({ severity: 'medium', header: 'x-frame-options', issue: 'Clickjacking protection missing (set X-Frame-Options or CSP frame-ancestors)' });
      recommendations.push("Add X-Frame-Options: DENY or CSP frame-ancestors 'none'.");
    }

    // Minor penalties for unnecessary server fingerprinting.
    if (headers['x-powered-by']) {
      score = Math.max(0, score - 5);
      findings.push({ severity: 'low', header: 'x-powered-by', issue: 'X-Powered-By leaks runtime stack' });
      recommendations.push('Disable X-Powered-By header.');
    }
    if (headers.server && /\d+\.\d+/.test(headers.server)) {
      score = Math.max(0, score - 3);
      findings.push({ severity: 'low', header: 'server', issue: 'Server header exposes software version' });
      recommendations.push('Strip version numbers from the Server header.');
    }

    score = Math.max(0, Math.min(100, score));
    return {
      ok: true,
      score,
      grade: scoreToGrade(score),
      checks,
      findings,
      recommendations,
    };
  }

  inspectRequest(input = {}) {
    const reqPath = String(input.path || '/');
    const headers = normalizeHeaders(input.headers);
    const signals = [];
    let riskScore = 0;

    const edgeKind = requestEdge.classify(reqPath);
    if (edgeKind) {
      signals.push({ kind: edgeKind === 'sensitive' ? 'sensitive_path' : 'dead_runtime', detail: edgeKind, weight: 90 });
      riskScore += 90;
    }

    if (TRAVERSAL_RE.test(reqPath)) {
      signals.push({ kind: 'path_traversal', detail: 'dot-dot traversal sequence detected', weight: 80 });
      riskScore += 80;
    }

    const bodyText = typeof input.body === 'string'
      ? input.body
      : (input.body && typeof input.body === 'object' ? JSON.stringify(input.body) : '');

    if (input.body && typeof input.body === 'object' && hasProtoPollutionKey(input.body)) {
      signals.push({ kind: 'prototype_pollution', detail: 'dangerous object key detected', weight: 85 });
      riskScore += 85;
    }

    const combined = reqPath + '\n' + bodyText;
    if (SQLI_RE.test(combined)) {
      signals.push({ kind: 'sqli_pattern', detail: 'SQL injection pattern detected', weight: 70 });
      riskScore += 70;
    }
    if (XSS_RE.test(combined)) {
      signals.push({ kind: 'xss_pattern', detail: 'XSS pattern detected', weight: 65 });
      riskScore += 65;
    }

    const headerCount = Object.keys(headers).length;
    if (headerCount > 80) {
      signals.push({ kind: 'header_flood', detail: `excessive header count (${headerCount})`, weight: 40 });
      riskScore += 40;
    }

    riskScore = Math.min(100, riskScore);
    return {
      ok: true,
      blocked: riskScore >= 65,
      riskScore,
      edgeKind: edgeKind || null,
      signals,
      storesPaths: false,
      storesQuery: false,
    };
  }

  assessTlsReadiness(input = {}) {
    const tlsVersion = String(input.tlsVersion || '').trim();
    const kexGroup = String(input.kexGroup || '').trim();
    const hsts = String(input.hstsHeader || '').trim();
    const isTls13 = /^tls\s*1\.3$|^tlsv1\.3$|^1\.3$/i.test(tlsVersion);
    const hybridPqKex = PQ_KEX_GROUPS.some((g) => g.toLowerCase() === kexGroup.toLowerCase());
    const hstsStrong = /max-age=\d+/i.test(hsts) && Number((hsts.match(/max-age=(\d+)/i) || [])[1] || 0) >= 31536000;
    const mlDsaAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);

    const status = isTls13 && hybridPqKex
      ? 'hybrid-pqc-edge-ready'
      : (isTls13 ? 'classical-tls13-only' : 'upgrade-required');

    const recommendations = [];
    if (!isTls13) recommendations.push('Enable TLS 1.3 at the edge (nginx/CDN).');
    if (!hybridPqKex) recommendations.push('Enable X25519MLKEM768 hybrid key exchange at the TLS terminator (OpenSSL 3.5+/Cloudflare/nginx).');
    if (!hstsStrong) recommendations.push('Set Strict-Transport-Security with max-age>=31536000.');

    return {
      ok: true,
      status,
      tls13: isTls13,
      hybridPqKex,
      recognizedPqGroups: PQ_KEX_GROUPS,
      hstsStrong,
      mlDsa65SigningAvailable: mlDsaAvailable,
      recommendations,
      honesty: { quantumHardware: false },
    };
  }

  async process(input) {
    if (input && typeof input === 'object') {
      if (input.action === 'headers-audit' || (input.headers && !input.path && !input.tlsVersion)) {
        return { status: 'operational', component: this.name, ...this.scoreSecurityHeaders(input.headers) };
      }
      if (input.action === 'tls-readiness' || input.tlsVersion || input.kexGroup) {
        return { status: 'operational', component: this.name, ...this.assessTlsReadiness(input) };
      }
      if (input.action === 'inspect-request' || input.path) {
        return { status: 'operational', component: this.name, ...this.inspectRequest(input) };
      }
    }
    return {
      status: 'operational',
      component: this.name,
      futureReady: true,
      capabilities: ['scoreSecurityHeaders', 'inspectRequest', 'assessTlsReadiness'],
      honesty: { quantumHardware: false },
      input,
    };
  }

  getStatus() {
    return {
      ok: true,
      name: this.name,
      builtAt: this.builtAt,
      futureReady: this.futureReady,
      capabilities: ['scoreSecurityHeaders', 'inspectRequest', 'assessTlsReadiness'],
      crypto: cryptoAgility.status(),
      honesty: {
        quantumHardware: false,
        note: 'Real classical edge security auditor + TLS/PQC readiness checker. Asymmetric PQC signing uses ML-DSA-65 via crypto-agility.js.',
      },
    };
  }
}

module.exports = new QuantumSecurityLayer();
