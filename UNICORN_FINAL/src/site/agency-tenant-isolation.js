'use strict';

/**
 * AGENCY TENANT ISOLATION — ATEN/1.0
 *
 * Minimal real tenant isolation for the agency white-label offer:
 * a strict tenant-scoped guard + scoped client-record store.
 *
 * Inspected tenant surface (~10 files): tenant-manager, tenant-engine,
 * tenant-gateway, tenant-billing, tenant-analytics, tenant-provisioning,
 * iak/tenant-queue, improvements-pack/tenant-key-rotation and the
 * tenantBilling/tenantProvisioning alias shims. Those modules exist but
 * gatewayMiddleware/isolationMiddleware are not wired into src/index.js,
 * and the gateway isolation check lets the default tenant bypass
 * cross-tenant denial. Wiring that whole stack to checkout/accounts in
 * one step would be unsafe, so this module ships the guard itself:
 *
 *   - assertTenantAccess(actor, resource): exact tenant match only.
 *     No default-tenant bypass, no wildcard, missing ids denied.
 *   - createClientRecord / getClientRecord / listClientRecords:
 *     records live under exactly one tenant namespace; reads/writes
 *     from another tenant are denied (403-shaped error), and listing
 *     can only ever enumerate the actor's own namespace.
 *   - isolationMiddleware(req,res,next): same check for Express-style
 *     routes carrying req.tenantId + req.params.tenantId.
 *
 * Honest limits: the store is in-memory (not a durable multi-client
 * database), tenant provisioning/onboarding is founding-assisted and
 * manual, and no self-serve multi-client dashboard is claimed. The
 * only buying path is the canonical agency white-label SKU from
 * BUYMAP/1.0 (instant-agency-audit-5 cluster entry); this module
 * invents no SKU, price or checkout.
 */

const PROTOCOL = 'ATEN/1.0';
const AGENCY_CLUSTER_ID = 'agency-white-label';
const FALLBACK_ENTRY_SKU = 'instant-agency-audit-5';

class TenantAccessError extends Error {
  constructor(message) {
    super(message || 'Cross-tenant access denied');
    this.name = 'TenantAccessError';
    this.status = 403;
    this.code = 'cross_tenant_access_denied';
  }
}

function normId(v) {
  const s = String(v == null ? '' : v).trim();
  return s ? s.slice(0, 128) : null;
}

/** Exact-match tenant guard. Returns true or throws TenantAccessError. */
function assertTenantAccess(actorTenantId, resourceTenantId) {
  const actor = normId(actorTenantId);
  const resource = normId(resourceTenantId);
  if (!actor || !resource || actor !== resource) {
    throw new TenantAccessError();
  }
  return true;
}

function canAccessTenant(actorTenantId, resourceTenantId) {
  try { return assertTenantAccess(actorTenantId, resourceTenantId); }
  catch (_) { return false; }
}

// tenantId -> Map(clientId -> record). One namespace per tenant; a
// record is only reachable through its own tenant's namespace.
const _tenants = new Map();

function namespace(tenantId) {
  if (!_tenants.has(tenantId)) _tenants.set(tenantId, new Map());
  return _tenants.get(tenantId);
}

function createClientRecord(actorTenantId, record) {
  const tenantId = normId(actorTenantId);
  if (!tenantId) throw new TenantAccessError('Tenant context required');
  const r = record || {};
  // A record may declare its tenant, but it must be the actor's own.
  if (r.tenantId != null) assertTenantAccess(tenantId, r.tenantId);
  const clientId = normId(r.clientId || r.id);
  if (!clientId) throw new Error('clientId required');
  const stored = {
    clientId,
    tenantId,
    label: String(r.label || '').slice(0, 200),
    domain: String(r.domain || '').slice(0, 253),
    createdAt: new Date().toISOString(),
  };
  namespace(tenantId).set(clientId, stored);
  return { ...stored };
}

function getClientRecord(actorTenantId, ownerTenantId, clientId) {
  assertTenantAccess(actorTenantId, ownerTenantId);
  const rec = namespace(normId(ownerTenantId)).get(normId(clientId));
  return rec ? { ...rec } : null;
}

function listClientRecords(actorTenantId, ownerTenantId) {
  assertTenantAccess(actorTenantId, ownerTenantId);
  return Array.from(namespace(normId(ownerTenantId)).values()).map((r) => ({ ...r }));
}

function deleteClientRecord(actorTenantId, ownerTenantId, clientId) {
  assertTenantAccess(actorTenantId, ownerTenantId);
  return namespace(normId(ownerTenantId)).delete(normId(clientId));
}

/** Express-style guard: req.tenantId must match req.params.tenantId. */
function isolationMiddleware(req, res, next) {
  const paramId = req && req.params ? req.params.tenantId : null;
  if (!paramId) return next();
  const actor = req.tenantId || (req.tenant && req.tenant.id);
  if (!actor) return res.status(401).json({ ok: false, error: 'tenant_context_required' });
  if (!canAccessTenant(actor, paramId)) {
    return res.status(403).json({ ok: false, error: 'cross_tenant_access_denied' });
  }
  return next();
}

function canonicalAgencyLink() {
  try {
    const sheet = require('../commerce/buyable-mapping').sheet();
    const cluster = (sheet.clusters || []).find((c) => c.id === AGENCY_CLUSTER_ID);
    if (cluster && cluster.bundleCheckoutHref) {
      return {
        cluster: AGENCY_CLUSTER_ID,
        entrySku: cluster.entrySku,
        checkoutHref: cluster.bundleCheckoutHref,
        sampleHref: cluster.sampleHref || '/samples',
        foundingAssisted: cluster.foundingAssisted === true,
        source: 'BUYMAP/1.0 canonical shelf',
      };
    }
  } catch (_) { /* honest fallback below */ }
  return {
    cluster: AGENCY_CLUSTER_ID,
    entrySku: FALLBACK_ENTRY_SKU,
    checkoutHref: '/checkout/?plan=' + FALLBACK_ENTRY_SKU,
    sampleHref: '/samples',
    foundingAssisted: true,
    source: 'BUYMAP/1.0 agency cluster entry SKU (fallback)',
  };
}

function status() {
  const buyableVia = canonicalAgencyLink();
  return {
    ok: true,
    protocol: PROTOCOL,
    status: 'founding-assisted',
    label: 'Founding-assisted — tenant provisioning is operator-reviewed; not claimed fully automated or self-serve.',
    guard: {
      exactTenantMatchOnly: true,
      defaultTenantBypass: false,
      crossTenantAccess: 'denied_403',
      missingTenantContext: 'denied',
      scopedStore: 'in-memory per-tenant namespace',
      durableMultiClientDatabase: false,
      selfServeDashboard: false,
    },
    inspectedTenantModules: [
      'tenant-manager', 'tenant-engine', 'tenant-gateway', 'tenant-billing',
      'tenant-analytics', 'tenant-provisioning', 'iak/tenant-queue',
      'improvements-pack/tenant-key-rotation', 'tenantBilling (shim)',
      'tenantProvisioning (shim)',
    ],
    wiringNote: 'Existing tenant gateway/manager modules are not wired into src/index.js and the gateway isolation check allows a default-tenant bypass; ATEN/1.0 ships the strict guard + scoped store instead of claiming that stack is live.',
    buyableVia,
    checkoutHref: buyableVia.checkoutHref,
    pageHref: '/agency-tenants',
    generatedAt: new Date().toISOString(),
  };
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function pageHtml() {
  const s = status();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI Agency Tenants — tenant isolation, founding-assisted</title>
<meta name="description" content="Agency white-label multi-client tenant isolation: strict exact-match tenant guard, cross-tenant access denied, founding-assisted provisioning.">
<link rel="canonical" href="https://zeusai.pro/agency-tenants"></head>
<body style="font-family:system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px;line-height:1.5">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/modules">Module registry</a> · <a href="/agency-tenants" aria-current="page">Agency tenants</a></nav>
<main><h1>Agency tenants: multi-client isolation</h1>
<p><strong>Founding-assisted.</strong> Tenant provisioning is operator-reviewed; this is not claimed as a fully automated or self-serve multi-client dashboard.</p>
<h2>What is real</h2>
<ul>
<li>Strict tenant guard (${esc(s.protocol)}): a client record is reachable only from its own tenant namespace; cross-tenant reads, writes, lists and deletes are denied (403).</li>
<li>No default-tenant bypass and no wildcard access; missing tenant context is denied.</li>
<li>Machine-readable status: <a href="/.well-known/agency-tenants.json">agency-tenants.json</a>.</li>
</ul>
<h2>Honest limits</h2>
<ul>
<li>The scoped store is in-memory, not a durable multi-client database.</li>
<li>Existing tenant gateway/manager modules are not wired into the public site routes; we do not claim that stack is live.</li>
<li>Onboarding each agency tenant is manual/founding-assisted until durable provisioning is verified.</li>
</ul>
<h2>Buy</h2>
<p>Agency white-label audit + monitor is buyable only through the canonical shelf entry <strong>${esc(s.buyableVia.entrySku)}</strong>:
<a href="${esc(s.buyableVia.sampleHref)}">Sample</a> · <a href="${esc(s.buyableVia.checkoutHref)}">Checkout</a></p>
<p>Generated ${esc(s.generatedAt)} · Protocol ${esc(s.protocol)}</p>
</main></body></html>`;
}

function llmsLines(domain) {
  const d = String(domain || 'https://zeusai.pro').replace(/\/+$/, '');
  return [
    `- Agency tenant isolation (ATEN/1.0, founding-assisted, strict exact-match tenant guard, cross-tenant access denied, in-memory scoped store — not a durable self-serve multi-client database; buyable only via canonical agency white-label SKU): ${d}/agency-tenants — JSON ${d}/.well-known/agency-tenants.json`,
  ];
}

function _resetForTests() { _tenants.clear(); }

module.exports = {
  PROTOCOL, TenantAccessError, assertTenantAccess, canAccessTenant,
  createClientRecord, getClientRecord, listClientRecords, deleteClientRecord,
  isolationMiddleware, canonicalAgencyLink, status, pageHtml, llmsLines,
  _resetForTests,
};
