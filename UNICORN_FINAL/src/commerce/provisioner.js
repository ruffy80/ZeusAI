// commerce/provisioner.js
// Marks an order paid (via webhook or admin) and triggers activation hooks.
// Lazy-requires portal + notifier so import order is irrelevant.
//
// handleWebhookSettle({orderId, txRef}) → updated order
// markPaidManual(orderId, note?)        → updated order

const path = require('path');
const fs = require('fs');

function lazyPortal() {
  try { return require('./customer-portal'); } catch (_) { return null; }
}
function lazyNotifier() {
  try { return require('./notifier'); } catch (_) { return null; }
}
function lazyProductEngine() {
  try { return require('./product-engine'); } catch (_) { return null; }
}

function nowIso() { return new Date().toISOString(); }

function settleOrder(order, txRef, source) {
  const ts = nowIso();
  if (order.status !== 'paid' && order.status !== 'delivered') {
    order.status = 'paid';
    order.paidAt = ts;
    order.txRef = txRef || order.txRef || null;
    order.paymentSource = source || order.paymentSource || null;
  }
  return order;
}

function autoDeliver(order) {
  // Best-effort: produce a default receipt-style deliverable so downloads have at least one artifact.
  const eng = lazyProductEngine();
  if (!eng) return;
  try {
    const existing = eng.listDeliverables(order.id);
    if (existing.length > 0) {
      order.deliverables = existing.map(name => ({
        name,
        url: '/api/customer/deliverable/' + order.id + '/' + encodeURIComponent(name)
      }));
      return;
    }
    const summary = {
      orderId: order.id,
      productId: order.productId,
      paidAt: order.paidAt,
      txRef: order.txRef || null,
      priceUSD: order.priceUSD,
      btcAmount: order.btcAmount || null,
      issuedAt: nowIso()
    };
    eng.writeDeliverable(order.id, 'receipt.json', JSON.stringify(summary, null, 2));
    const starter = starterPackFor(order.productId);
    if (starter) {
      eng.writeDeliverable(order.id, starter.filename, starter.body);
      order.deliverables = [
        { name: 'receipt.json', url: '/api/customer/deliverable/' + order.id + '/receipt.json' },
        { name: starter.filename, url: '/api/customer/deliverable/' + order.id + '/' + encodeURIComponent(starter.filename) },
      ];
      order.summary = 'Auto-issued receipt + starter pack for ' + order.productId + '. TX: ' + (order.txRef || '—');
    } else {
      order.deliverables = [{ name: 'receipt.json', url: '/api/customer/deliverable/' + order.id + '/receipt.json' }];
      order.summary = 'Auto-issued receipt. Product: ' + order.productId + '. TX: ' + (order.txRef || '—');
    }
  } catch (e) {
    // Don't fail webhook on delivery errors.
    console.warn('[provisioner] autoDeliver failed:', e.message);
  }
}

/** Static starter packs when AI fulfillment keys are unarmed — real files, not empty receipts. */
function starterPackFor(productId) {
  const id = String(productId || '').toLowerCase();
  if (id === 'instant-security-headers-pqc-kit') {
    return {
      filename: 'security-headers-pqc-hardening-kit.md',
      body: [
        '# ZeusAI HTTP Security Headers & PQC TLS Readiness Hardening Kit',
        '',
        'Interactive free tester: https://zeusai.pro/security-audit',
        '',
        '## 1. Nginx hardened headers block',
        '```nginx',
        'add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;',
        'add_header Content-Security-Policy "default-src \'self\'; frame-ancestors \'none\'; base-uri \'self\'; object-src \'none\'" always;',
        'add_header X-Content-Type-Options "nosniff" always;',
        'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
        'add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;',
        'add_header Cross-Origin-Opener-Policy "same-origin" always;',
        'add_header Cross-Origin-Resource-Policy "same-origin" always;',
        'server_tokens off;',
        '```',
        '',
        '## 2. TLS 1.3 + Hybrid Post-Quantum Key Exchange (X25519MLKEM768)',
        '```nginx',
        'ssl_protocols TLSv1.3;',
        'ssl_prefer_server_ciphers off;',
        '# OpenSSL 3.5+ / Cloudflare / modern nginx:',
        'ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;',
        '```',
        '',
        '## 3. Express / Helmet configuration',
        '```js',
        'app.disable("x-powered-by");',
        'app.use(helmet({',
        '  hsts: { maxAge: 63072000, includeSubDomains: true },',
        '  referrerPolicy: { policy: "strict-origin-when-cross-origin" },',
        '  crossOriginOpenerPolicy: { policy: "same-origin" },',
        '  crossOriginResourcePolicy: { policy: "same-origin" },',
        '}));',
        '```',
        '',
        '## 4. Verification checklist',
        '1. Paste your live response headers into https://zeusai.pro/security-audit (or POST /api/security/headers-audit).',
        '2. Target Grade A+ (100/100) with zero Server version or X-Powered-By leakage.',
        '3. Confirm TLS 1.3 and hybrid PQ group (X25519MLKEM768) negotiation at your edge terminator.',
        '',
        'Honesty note: classical HTTP hardening + standardized hybrid TLS guidance. No quantum hardware is claimed.',
        '',
      ].join('\n'),
    };
  }
  if (id === 'instant-hybrid-pq-attest-kit') {
    let kitCode = '';
    try {
      kitCode = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'lib', 'hybrid-pq-attest.js'), 'utf8');
    } catch (_) {
      kitCode = '// Install @noble/post-quantum and see https://zeusai.pro/.well-known/hybrid-pq-attest.json\n';
    }
    return {
      filename: 'hybrid-pq-attest-kit.js',
      body: [
        '/**',
        ' * ZeusAI HYBRID-PQ-ATTEST/1.0 Developer Kit (self-contained)',
        ' * Requires Node.js >= 22. For post-quantum ML-DSA-65 run: npm install @noble/post-quantum',
        ' * Spec: https://zeusai.pro/.well-known/hybrid-pq-attest.json',
        ' * Verifier: https://zeusai.pro/security-audit',
        ' */',
        'const __nodeCrypto = require("crypto");',
        'const __b64u = (b) => Buffer.from(b).toString("base64").replace(/=+$/,"").replace(/\\+/g,"-").replace(/\\//g,"_");',
        'const __b64uD = (s) => { const x = String(s).replace(/-/g,"+").replace(/_/g,"/"); return Buffer.from(x + (x.length%4?"=".repeat(4-x.length%4):""),"base64"); };',
        'const __u8 = (b) => { const x = Buffer.isBuffer(b)?b:Buffer.from(b); return new Uint8Array(x.buffer,x.byteOffset,x.byteLength); };',
        'const __cryptoAgility = {',
        '  ALG: { ED25519: "ed25519", ML_DSA_65: "ml-dsa-65" },',
        '  isAvailable(alg) { if (alg === "ed25519") return true; if (alg === "ml-dsa-65") { try { require("@noble/post-quantum/ml-dsa.js"); return true; } catch (_) { return false; } } return false; },',
        '  generateKeyPair(alg) {',
        '    if (alg === "ed25519") { const kp = __nodeCrypto.generateKeyPairSync("ed25519"); return { alg, publicKey: kp.publicKey.export({type:"spki",format:"pem"}), privateKey: kp.privateKey.export({type:"pkcs8",format:"pem"}), createdAt: new Date().toISOString() }; }',
        '    const pq = require("@noble/post-quantum/ml-dsa.js"); const keys = pq.ml_dsa65.keygen(__u8(__nodeCrypto.randomBytes(32)));',
        '    return { alg, publicKey: __b64u(keys.publicKey), privateKey: __b64u(keys.secretKey), createdAt: new Date().toISOString() };',
        '  },',
        '  sign(data, o) {',
        '    const p = Buffer.isBuffer(data)?data:Buffer.from(typeof data==="string"?data:JSON.stringify(data),"utf8");',
        '    if (o.alg === "ed25519") return { alg: o.alg, sig: __b64u(__nodeCrypto.sign(null, p, __nodeCrypto.createPrivateKey(o.privateKey))) };',
        '    const pq = require("@noble/post-quantum/ml-dsa.js"); return { alg: o.alg, sig: __b64u(pq.ml_dsa65.sign(__u8(p), __u8(__b64uD(o.privateKey)))) };',
        '  },',
        '  verify(data, s, o) {',
        '    const p = Buffer.isBuffer(data)?data:Buffer.from(typeof data==="string"?data:JSON.stringify(data),"utf8");',
        '    const sig = __b64uD(s.sig);',
        '    if (s.alg === "ed25519") { try { return __nodeCrypto.verify(null, p, __nodeCrypto.createPublicKey(o.publicKey), sig); } catch (_) { return false; } }',
        '    try { const pq = require("@noble/post-quantum/ml-dsa.js"); return !!pq.ml_dsa65.verify(__u8(sig), __u8(p), __u8(__b64uD(o.publicKey))); } catch (_) { return false; }',
        '  },',
        '};',
        kitCode.replace("const cryptoAgility = require('../modules/innovations-50y/crypto-agility');", 'const cryptoAgility = __cryptoAgility;'),
      ].join('\n'),
    };
  }
  if (id === 'instant-dgg-proof-governance-kit') {
    let kitCode = '';
    try {
      kitCode = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'lib', 'governance-proof-ledger.js'), 'utf8');
    } catch (_) {
      kitCode = '// See https://zeusai.pro/api/occ/governance-proof/status\n';
    }
    const hybridShim = [
      'function __stableStringify(v) {',
      '  if (v === null || typeof v !== "object") return JSON.stringify(v);',
      '  if (Array.isArray(v)) return "[" + v.map(__stableStringify).join(",") + "]";',
      '  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + __stableStringify(v[k])).join(",") + "}";',
      '}',
      'let __hybridPq;',
      'try {',
      '  __hybridPq = require("./hybrid-pq-attest");',
      '} catch (_) {',
      '  __hybridPq = {',
      '    stableStringify: __stableStringify,',
      '    getStatus: () => ({ pqAvailable: false, mode: "standalone-no-companion-signer" }),',
      '    signHybrid: () => { throw new Error("Place hybrid-pq-attest.js beside this file to enable Ed25519+ML-DSA-65 signing."); },',
      '    verifyHybrid: () => ({ ok: false, reason: "hybrid_pq_companion_missing" }),',
      '  };',
      '}',
    ].join('\n');
    const standaloneBody = kitCode.replace("const hybridPq = require('./hybrid-pq-attest');", `${hybridShim}\nconst hybridPq = __hybridPq;`);
    return {
      filename: 'dgg-proof-governance-kit.js',
      body: [
        '/**',
        ' * ZeusAI DGG-PROOF/1.0 AI Agent Governance & Anti-Oscillation Safety Kit',
        ' * Runs 100% standalone on Node.js >= 22 (zero npm dependencies required for core ledger).',
        ' * Optional: place hybrid-pq-attest.js beside this file to enable Ed25519+ML-DSA-65 signing.',
        ' * Status reference: https://zeusai.pro/api/occ/governance-proof/status',
        ' */',
        standaloneBody,
      ].join('\n'),
    };
  }
  if (id === 'instant-security-pqc-governance-bundle') {
    const p1 = starterPackFor('instant-security-headers-pqc-kit');
    const p2 = starterPackFor('instant-hybrid-pq-attest-kit');
    const p3 = starterPackFor('instant-dgg-proof-governance-kit');
    return {
      filename: 'security-pqc-governance-suite.md',
      body: [
        '# ZeusAI Security, Hybrid PQC & Agent Governance Suite (All 3 Kits)',
        '',
        'Included standalone artifacts (save $148 vs buying $99 + $249 + $299 separately):',
        '1. `security-headers-pqc-hardening-kit.md` — HTTP headers + TLS 1.3 `X25519MLKEM768` checklist',
        '2. `hybrid-pq-attest.js` — Node.js `HYBRID-PQ-ATTEST/1.0` (`Ed25519 + ML-DSA-65`) SDK',
        '3. `dgg-proof-governance-kit.js` — Node.js `DGG-PROOF/1.0` governance ledger & oscillation breaker',
        '',
        '### One-command unpack (Node.js >= 22)',
        '```bash',
        "node -e \"const fs=require('fs'),s=fs.readFileSync('security-pqc-governance-suite.md','utf8');for(const m of s.matchAll(/<!-- FILE: ([^ ]+) -->\\n\\x60\\x60\\x60\\x60[a-z]*\\n([\\s\\S]*?)\\n\\x60\\x60\\x60\\x60/g)){fs.writeFileSync(m[1],m[2]+'\\n');console.log('Extracted',m[1],m[2].length,'bytes');}\"",
        '```',
        'Optional for post-quantum `ML-DSA-65` signing: `npm install @noble/post-quantum`.',
        '',
        '---',
        '## Kit 1 — `security-headers-pqc-hardening-kit.md`',
        '',
        '<!-- FILE: security-headers-pqc-hardening-kit.md -->',
        '````markdown',
        p1.body,
        '````',
        '',
        '---',
        '## Kit 2 — `hybrid-pq-attest.js`',
        '',
        '<!-- FILE: hybrid-pq-attest.js -->',
        '````js',
        p2.body,
        '````',
        '',
        '---',
        '## Kit 3 — `dgg-proof-governance-kit.js`',
        '',
        '<!-- FILE: dgg-proof-governance-kit.js -->',
        '````js',
        p3.body,
        '````',
        '',
      ].join('\n'),
    };
  }
  if (id === 'instant-ai-skill-safety-kit') {
    const fs = require('fs');
    const path = require('path');
    const engineSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'lib', 'ai-skill-safety-scanner.js'), 'utf8');
    const cliTail = [
      '',
      '// ── CLI entry: node ai-skill-safety-gate.js <path-to-skill-or-mcp-json> ──',
      'if (require.main === module) {',
      '  const target = process.argv[2];',
      '  if (!target) { console.error("Usage: node ai-skill-safety-gate.js <file>"); process.exitCode = 2; }',
      '  else {',
      '    const text = require("fs").readFileSync(target, "utf8");',
      '    const report = scanSkillContent(text, { label: target });',
      '    process.stdout.write(JSON.stringify(report, null, 2) + "\\n");',
      '    if (report.riskLevel === "high" || report.riskLevel === "critical") process.exitCode = 1;',
      '  }',
      '}',
      '',
    ].join('\n');
    return {
      filename: 'ai-skill-safety-gate.js',
      body: [
        '/**',
        ' * ZeusAI AI Skill & MCP Safety Scanner CLI Kit (SKILLSAFE/1.0)',
        ' * Zero npm dependencies. Node.js >= 18.',
        ' * Usage: node ai-skill-safety-gate.js ./SKILL.md',
        ' * Free online tester: https://zeusai.pro/ai-skill-safety',
        ' */',
        engineSrc,
        cliTail,
      ].join('\n'),
    };
  }
  if (id === 'instant-scam-clone-shield-kit') {
    const fs = require('fs');
    const path = require('path');
    const engineSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'lib', 'scam-clone-shield.js'), 'utf8');
    const cliTail = [
      '',
      '// ── CLI entry: node scam-clone-shield-kit.js <suspect-url> [official-domain] ──',
      'if (require.main === module) {',
      '  const url = process.argv[2];',
      '  const officialDomain = process.argv[3] || "";',
      '  if (!url) { console.error("Usage: node scam-clone-shield-kit.js <suspect-url> [official-domain]"); process.exitCode = 2; }',
      '  else {',
      '    const report = checkLink({ url, officialDomain });',
      '    process.stdout.write(JSON.stringify(report, null, 2) + "\\n");',
      '    if (report.verdict === "high_risk") process.exitCode = 1;',
      '  }',
      '}',
      '',
    ].join('\n');
    return {
      filename: 'scam-clone-shield-kit.js',
      body: [
        '/**',
        ' * ZeusAI Scam & Clone Anti-Impersonation Kit (CLONESHIELD/1.0)',
        ' * Zero npm dependencies. Offline (zero SSRF). Node.js >= 18.',
        ' * Usage: node scam-clone-shield-kit.js "https://suspect.example" "yourbrand.com"',
        ' * Free online tester: https://zeusai.pro/scam-shield',
        ' */',
        engineSrc,
        cliTail,
      ].join('\n'),
    };
  }
  if (id === 'instant-eaa-wcag-fix-kit') {
    const fs = require('fs');
    const path = require('path');
    const engineSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'lib', 'eaa-accessibility-scanner.js'), 'utf8');
    const cliTail = [
      '',
      '// ── CLI entry: node eaa-wcag-fix-kit.js <path-to-html> [fgHex] [bgHex] ──',
      'if (require.main === module) {',
      '  const target = process.argv[2];',
      '  if (!target) { console.error("Usage: node eaa-wcag-fix-kit.js <file.html> [fgHex] [bgHex]"); process.exitCode = 2; }',
      '  else {',
      '    const html = require("fs").readFileSync(target, "utf8");',
      '    const report = auditHtml({ html, fgColor: process.argv[3] || "", bgColor: process.argv[4] || "" });',
      '    process.stdout.write(JSON.stringify(report, null, 2) + "\\n");',
      '    if (report.counts.high > 0) process.exitCode = 1;',
      '  }',
      '}',
      '',
    ].join('\n');
    return {
      filename: 'eaa-wcag-fix-kit.js',
      body: [
        '/**',
        ' * ZeusAI EAA / BFSG & WCAG 2.2 AA Quick-Fix CLI Kit (EAA-CHECK/1.0)',
        ' * Zero npm dependencies. Source-code checks & patches only (zero fake overlay).',
        ' * Not legal advice or certification of EAA compliance.',
        ' * Usage: node eaa-wcag-fix-kit.js ./index.html "#333333" "#ffffff"',
        ' * Free online tester: https://zeusai.pro/accessibility-audit',
        ' */',
        engineSrc,
        cliTail,
      ].join('\n'),
    };
  }
  if (/seo|content-pack|keyword/.test(id)) {
    return {
      filename: 'seo-starter-pack.md',
      body: [
        '# ZeusAI SEO Starter Pack',
        '',
        '## Primary keywords',
        '- autonomous AI commerce',
        '- BTC checkout SaaS',
        '- AI dropshipping OS',
        '',
        '## Title formulas',
        '- {Product} that ships itself — ZeusAI',
        '- Buy {Outcome} with BTC in under 60 seconds',
        '',
        '## Next steps',
        '1. Map keywords to one landing intent each',
        '2. Publish IndexNow ping after deploy',
        '3. Measure CTR → upgrade with AI fulfillment when keys are armed',
        '',
      ].join('\n'),
    };
  }
  if (/landing|website|page|audit/.test(id)) {
    return {
      filename: 'landing-starter.html',
      body: '<!doctype html><html><head><meta charset="utf-8"><title>ZeusAI Landing Starter</title>'
        + '<style>body{font-family:system-ui;margin:0;background:#0b1220;color:#e8f0ff}'
        + 'main{max-width:720px;margin:10vh auto;padding:24px}a{color:#2de2e6}</style></head>'
        + '<body><main><h1>Ship the offer.</h1><p>Replace this copy with your BTC offer. Generated by ZeusAI provisioner.</p>'
        + '<p><a href="https://zeusai.pro/checkout">Open checkout →</a></p></main></body></html>\n',
    };
  }
  if (/agent|sdr|resume|linkedin|copilot/.test(id)) {
    return {
      filename: 'activation-checklist.md',
      body: [
        '# Activation checklist',
        '',
        '1. Confirm BTC payment receipt',
        '2. Share goals + constraints with ZeusAI concierge',
        '3. Receive first deliverable within the SLA window',
        '',
        'This starter ships when AI fulfillment is unarmed so every paid order has a real artifact.',
        '',
      ].join('\n'),
    };
  }
  return null;
}

async function handleWebhookSettle(opts) {
  const orderId = String((opts && opts.orderId) || '');
  const txRef = String((opts && opts.txRef) || '').slice(0, 200);
  if (!orderId) throw new Error('orderId_required');
  const portal = lazyPortal();
  if (!portal) throw new Error('portal_offline');
  const order = portal.getOrder(orderId);
  if (!order) throw new Error('order_not_found');
  settleOrder(order, txRef, 'webhook');
  autoDeliver(order);
  if (order.deliverables && order.deliverables.length && order.status !== 'delivered') {
    order.status = 'delivered';
    order.deliveredAt = nowIso();
  }
  portal.updateOrder(order.id, order);
  // Best-effort activation hook into the host app (chained via global.__USE_ON_RECEIPT__).
  try {
    const hook = global.__USE_ON_RECEIPT__;
    if (typeof hook === 'function') {
      // Resolve customer email via the portal (orders only carry customerId).
      let custEmail = '';
      try {
        if (order.customerId) {
          const c = portal.getById(order.customerId);
          if (c && c.email) custEmail = c.email;
        }
      } catch (_) {}
      hook({ id: order.id, status: order.status, plan: order.productId, services: [order.productId], customerId: order.customerId, email: custEmail, amount: order.priceUSD, currency: 'USD', method: 'WEBHOOK', txid: order.txRef });
    }
  } catch (_) {}
  // Best-effort owner notification.
  try {
    const n = lazyNotifier();
    if (n) n.notifyOwner({ subject: '[UNICORN] Order settled — ' + order.id, body: 'Order: ' + order.id + '\nProduct: ' + order.productId + '\nTX: ' + (order.txRef || '—') + '\nUSD: ' + order.priceUSD, priority: 'low' }).catch(()=>{});
  } catch (_) {}
  return order;
}

async function markPaidManual(orderId, note) {
  const portal = lazyPortal();
  if (!portal) throw new Error('portal_offline');
  const order = portal.getOrder(String(orderId||''));
  if (!order) throw new Error('order_not_found');
  settleOrder(order, 'manual:' + (note || 'admin'), 'admin');
  autoDeliver(order);
  if (order.deliverables && order.deliverables.length && order.status !== 'delivered') {
    order.status = 'delivered';
    order.deliveredAt = nowIso();
  }
  portal.updateOrder(order.id, order);
  return order;
}

function deliverableManifestFor(serviceId) {
  const pack = starterPackFor(serviceId);
  if (!pack || !pack.body) return null;
  const crypto = require('crypto');
  const buf = Buffer.from(pack.body, 'utf8');
  const lines = pack.body.split(/\r?\n/);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return {
    ok: true,
    protocol: 'zeusai-deliverable-manifest/1.0',
    serviceId: String(serviceId || ''),
    filename: pack.filename,
    byteSize: buf.length,
    lineCount: lines.length,
    sha256,
    selfContained: pack.filename.endsWith('.js') || pack.filename.endsWith('.md'),
    runtime: pack.filename.endsWith('.js') ? 'Node.js >= 22' : 'Any Markdown viewer / editor',
    previewLines: lines.slice(0, 10),
    honestyNote: 'Header preview only (full artifact delivered post-payment). SHA-256 commits exact downloadable bytes.',
  };
}

module.exports = { handleWebhookSettle, markPaidManual, starterPackFor, deliverableManifestFor };
