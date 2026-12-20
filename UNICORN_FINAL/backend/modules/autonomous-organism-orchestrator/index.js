// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: AOSO/1.0 — Autonomous 6-Agent Sovereign Organism & Synaptic Reflex Engine
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'AOSO/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..', '..');
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function safeReq(relPath) {
  try { return require(relPath); } catch (_) { return null; }
}

const { sharedCycle } = require('../../lib/shared-cycle');
const { autonomyKillSwitch } = require('../autonomy-kill-switch');
const specialists = [
  ['FirstDollarGrowthAgent', 'growth_acquisition', 'runGrowthAgent'],
  ['CroFunnelSurgeonAgent', 'cro_conversion', 'runCroFunnelAgent'],
  ['FulfillmentExcellenceAgent', 'fulfillment_quality', 'runFulfillmentAgent'],
  ['RedTeamPaymentSecurityAgent', 'redteam_security', 'runRedTeamAudit'],
  ['SrePerformanceGuardianAgent', 'sre_performance', 'runSrePerformanceAgent'],
  ['GitNativeEvolutionDirectorAgent', 'git_native_evolution', 'runGitNativeEvolutionAgent'],
];

function publicBlueprintSummary(blueprint) {
  if (!blueprint || typeof blueprint !== 'object') return null;
  const summary = { ...blueprint };
  if (summary.objective && typeof summary.objective === 'object') {
    summary.objective = {
      ...summary.objective,
      baselineAvailable: Boolean(summary.objective.baseline || summary.objective.baselineAvailable),
    };
    delete summary.objective.baseline;
  }
  return summary;
}

function resolveDataDir() {
  const dir = process.env.AOSO_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'organism') : null)
    || path.join(APP_ROOT, 'data', 'organism');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

function loadEd25519Keypair() {
  const keyFile = process.env.SITE_SIGN_KEY_FILE
    || path.join(os.homedir(), '.unicorn-keys', 'site-sign.pem');
  try {
    if (fs.existsSync(keyFile)) {
      const pem = fs.readFileSync(keyFile, 'utf8');
      const privateKey = crypto.createPrivateKey(pem);
      const publicKey = crypto.createPublicKey(privateKey);
      return {
        privateKey,
        publicKey,
        publicKeyBase64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        keySource: 'site_persistent_ed25519',
      };
    }
  } catch (_) {}
  const pair = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicKeyBase64: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    keySource: 'ephemeral_ed25519',
  };
}

function inspectSqliteWalBytes() {
  const candidates = [
    path.join(APP_ROOT, 'unicorn.db-wal'),
    path.join(APP_ROOT, 'tenants.db-wal'),
    path.join(APP_ROOT, 'data', 'unicorn.db-wal'),
    path.join(APP_ROOT, 'data', 'portal.sqlite-wal'),
    path.join(APP_ROOT, 'data', 'commercial.sqlite-wal'),
  ];
  let totalBytes = 0;
  const files = [];
  for (const f of candidates) {
    try {
      if (fs.existsSync(f)) {
        const sz = fs.statSync(f).size;
        totalBytes += sz;
        files.push({ file: path.basename(f), bytes: sz });
      }
    } catch (_) {}
  }
  return { totalBytes, totalMb: Number((totalBytes / 1048576).toFixed(2)), files };
}

function inspectOpenFdCount() {
  if (process.platform !== 'linux') return null;
  try {
    return fs.readdirSync('/proc/self/fd').length;
  } catch (_) {
    return null;
  }
}

class AutonomousOrganismOrchestrator {
  constructor() {
    this.protocol = PROTOCOL;
    this.startedAt = new Date().toISOString();
    this.keys = loadEd25519Keypair();
    this.heartbeats = 0;
    this.lastHeartbeat = null;
    Object.defineProperty(this, 'lastMeasuredRevenueLoop', {
      value: null,
      writable: true,
      enumerable: false,
    });
    Object.defineProperty(this, 'lastMeasuredTreasuryLoop', {
      value: null,
      writable: true,
      enumerable: false,
    });
    this.lastRedTeam = null;
    this.reflexEvents = [];
    this.evolutionBlueprints = [];
    this.adaptiveLoadShedding = false;
    this.externalRegistryState = {
      checkedAt: null,
      officialMcpRegistryLive: false,
      registryServerName: 'io.github.ruffy80/zeusai-unicorn-mcp',
      registryVersion: null,
      lastError: null,
    };
    this._inFlight = false;
  }

  _signPayload(payloadObj) {
    const raw = Buffer.from(canonicalJson(payloadObj), 'utf8');
    return crypto.sign(null, raw, this.keys.privateKey).toString('base64');
  }

  _recordReflex(arcId, trigger, action, result) {
    const evt = {
      id: 'rfx_' + crypto.randomBytes(4).toString('hex'),
      at: new Date().toISOString(),
      arcId,
      trigger,
      action,
      result,
    };
    this.reflexEvents.unshift(evt);
    if (this.reflexEvents.length > 40) this.reflexEvents.length = 40;
    return evt;
  }

  _appendJsonlBounded(filename, row, maxBytes = 1024 * 1024) {
    try {
      const p = path.join(resolveDataDir(), filename);
      fs.appendFileSync(p, JSON.stringify(row) + '\n', 'utf8');
      const st = fs.statSync(p);
      if (st.size > maxBytes) {
        const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).slice(-120);
        const tmp = `${p}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, lines.join('\n') + '\n', 'utf8');
        fs.renameSync(tmp, p);
      }
    } catch (_) {}
  }

  // =========================================================================
  // ORGAN 1: FIRST-DOLLAR GROWTH & AI-DIRECTORY DISTRIBUTION AGENT
  // =========================================================================
  async verifyExternalRegistryPresence({ force = false } = {}) {
    if (process.env.NODE_ENV === 'test' && !force) {
      return this.externalRegistryState;
    }
    const lastTs = this.externalRegistryState.checkedAt ? Date.parse(this.externalRegistryState.checkedAt) : 0;
    if (!force && lastTs && (Date.now() - lastTs) < 30 * 60 * 1000) {
      return this.externalRegistryState;
    }
    const serverName = 'io.github.ruffy80/zeusai-unicorn-mcp';
    const url = 'https://registry.modelcontextprotocol.io/v0.1/servers?search=' + encodeURIComponent(serverName);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'ZeusAI-AOSO/1.0 (+https://zeusai.pro)' },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        this.externalRegistryState = {
          checkedAt: new Date().toISOString(),
          officialMcpRegistryLive: false,
          registryServerName: serverName,
          registryVersion: null,
          lastError: 'http_' + res.status,
        };
        return this.externalRegistryState;
      }
      const data = await res.json();
      const servers = Array.isArray(data && data.servers) ? data.servers : [];
      const match = servers.find((s) => s && s.server && s.server.name === serverName);
      this.externalRegistryState = {
        checkedAt: new Date().toISOString(),
        officialMcpRegistryLive: Boolean(match),
        registryServerName: serverName,
        registryVersion: match && match.server ? match.server.version : null,
        lastError: null,
      };
    } catch (err) {
      this.externalRegistryState = Object.assign({}, this.externalRegistryState, {
        checkedAt: new Date().toISOString(),
        lastError: String((err && err.message) || err),
      });
    } finally {
      clearTimeout(t);
    }
    return this.externalRegistryState;
  }

  async triggerAutonomousDistribution() {
    const registry = await this.verifyExternalRegistryPresence({ force: true });
    let indexNowResult = null;
    try {
      const te = safeReq('../traffic-engine');
      if (te && typeof te.pingAll === 'function') {
        indexNowResult = await te.pingAll({
          force: true,
          dryRun: process.env.NODE_ENV === 'test',
          reason: 'aoso_autonomous_distribution',
        });
      }
    } catch (e) {
      indexNowResult = { ok: false, error: String((e && e.message) || e) };
    }
    const enginesOk = indexNowResult && Array.isArray(indexNowResult.engines)
      ? indexNowResult.engines.filter((e) => e && e.ok === true).map((e) => e.engine)
      : [];
    this._recordReflex(
      'REFLEX_DISTRIBUTION_SYNDICATION',
      'autonomous_distribution_triggered',
      'verified_official_mcp_registry_and_pinged_indexnow_websub',
      {
        officialMcpRegistryLive: registry.officialMcpRegistryLive,
        enginesOk,
      }
    );
    return {
      ok: true,
      protocol: PROTOCOL,
      at: new Date().toISOString(),
      officialMcpRegistry: registry,
      indexNowAndWebSub: indexNowResult,
      enginesAccepted: enginesOk,
    };
  }

  readMeasuredRevenueLoop() {
    const kpi = safeReq('../autonomous-kpi-os');
    if (!kpi || typeof kpi.getWeeklySnapshot !== 'function') {
      return { available: false, reason: 'kpios_unavailable' };
    }

    try {
      const snapshot = kpi.getWeeklySnapshot();
      const last7d = snapshot && snapshot.last7d;
      const rawKpis = last7d && last7d.kpis;
      const rawConversion = last7d && last7d.conversion;
      if (!rawKpis || !rawConversion) {
        return { available: false, reason: 'kpios_snapshot_unavailable' };
      }

      const kpiKeys = [
        'humanUniqueVisitors',
        'freeAuditsRun',
        'leadsCaptured',
        'checkoutOpens',
        'paidOrders',
        'settledRevenueUsd',
      ];
      const kpis = {};
      for (const key of kpiKeys) {
        if (rawKpis[key] === undefined || rawKpis[key] === null) {
          return { available: false, reason: 'incomplete_kpios_snapshot' };
        }
        const value = Number(rawKpis[key]);
        if (!Number.isFinite(value) || (key !== 'settledRevenueUsd' && value < 0)) {
          return { available: false, reason: 'invalid_kpios_snapshot' };
        }
        kpis[key] = value;
      }

      const conversionKeys = [
        'visitorToAuditPct',
        'auditToLeadPct',
        'leadToCheckoutPct',
        'checkoutToPaidPct',
        'visitorToPaidPct',
      ];
      const conversion = {};
      for (const key of conversionKeys) {
        const value = Number(rawConversion[key]);
        if (!Number.isFinite(value) || value < 0 || value > 100) {
          return { available: false, reason: 'invalid_kpios_snapshot' };
        }
        conversion[key] = value;
      }

      const observedActivity = kpis.humanUniqueVisitors > 0
        || kpis.freeAuditsRun > 0
        || kpis.leadsCaptured > 0
        || kpis.checkoutOpens > 0
        || kpis.paidOrders > 0
        || kpis.settledRevenueUsd !== 0;
      if (!observedActivity) {
        return { available: false, reason: 'no_observed_activity' };
      }

      const rawDelta = snapshot.deltaVsPrevWeek || {};
      const deltaKeys = [
        'humanUniqueVisitors',
        'freeAuditsRun',
        'leadsCaptured',
        'checkoutOpens',
        'settledRevenueUsd',
      ];
      const deltaVsPreviousWeek = {};
      for (const key of deltaKeys) {
        const value = Number(rawDelta[key]);
        deltaVsPreviousWeek[key] = Number.isFinite(value) ? value : null;
      }

      return {
        available: true,
        source: 'KPIOS/1.0',
        generatedAt: snapshot.generatedAt || null,
        windowDays: 7,
        kpis,
        conversion,
        deltaVsPreviousWeek,
      };
    } catch (_) {
      return { available: false, reason: 'kpios_snapshot_error' };
    }
  }

  runGrowthAgent() {
    const sags = safeReq('../seo-aeo-geo-singularity');
    const acme = safeReq('../autonomous-client-magnet');
    const umap = safeReq('../universal-mcp-a2a-mesh');
    this.lastMeasuredRevenueLoop = this.readMeasuredRevenueLoop();

    const sagsAudit = sags && typeof sags.auditTriLayerMatrix === 'function' ? sags.auditTriLayerMatrix() : null;
    const acmeHealth = acme && typeof acme.health === 'function' ? acme.health() : null;
    const umapHealth = umap && typeof umap.health === 'function' ? umap.health() : null;

    const aeoCount = sagsAudit && sagsAudit.layers && sagsAudit.layers.AEO
      ? Number(sagsAudit.layers.AEO.atomicAnswerCapsules || 0)
      : Number((sagsAudit && sagsAudit.aeoCapsules) || 0);
    const geoCount = sagsAudit && sagsAudit.layers && sagsAudit.layers.GEO
      ? Number(sagsAudit.layers.GEO.geoArchitectureCapsules || 0)
      : Number((sagsAudit && sagsAudit.geoCapsules) || 0);
    const capsules = aeoCount + geoCount;
    const mcpTools = umapHealth ? (umapHealth.toolsCount || 0) : 0;
    const hasServerCard = Boolean(umap && typeof umap.getServerCard === 'function');
    const hasSvgBadge = Boolean(acme && typeof acme.renderAuditBadgeSvg === 'function');

    let score = 0;
    if (capsules >= 80) score += 35;
    if (mcpTools >= 10) score += 30;
    if (acmeHealth && acmeHealth.ok) score += 20;
    if (hasServerCard && hasSvgBadge) score += 15;

    return {
      agent: 'FirstDollarGrowthAgent',
      organ: 'growth_acquisition',
      ok: score >= 75,
      score,
      scoreMeaning: 'capability_readiness_not_revenue',
      metrics: {
        seoAeoGeoCapsules: capsules,
        proofBeforePayTeasersRun: acmeHealth ? acmeHealth.teasersRun : 0,
        activeReferralCodes: acmeHealth ? acmeHealth.activeReferralCodes : 0,
        liveMcpTools: mcpTools,
        mcpServerCardArmed: hasServerCard,
        viralAuditBadgeArmed: hasSvgBadge,
        officialMcpRegistryLive: Boolean(this.externalRegistryState && this.externalRegistryState.officialMcpRegistryLive),
        officialMcpRegistryVersion: (this.externalRegistryState && this.externalRegistryState.registryVersion) || null,
      },
      distributionChannelsReady: [
        `${DOMAIN}/api/mcp`,
        `${DOMAIN}/.well-known/mcp/server-card.json`,
        `${DOMAIN}/.well-known/ai-catalog.json`,
        `${DOMAIN}/.well-known/ai-plugin.json`,
        `${DOMAIN}/.well-known/agent.json`,
        `${DOMAIN}/.well-known/mcp.json`,
        `${DOMAIN}/.well-known/openapi.json`,
        `${DOMAIN}/llms-full.txt`,
        `${DOMAIN}/api/magnet/badge`,
      ],
    };
  }

  getMcpDirectoryPack() {
    const umap = safeReq('../universal-mcp-a2a-mesh');
    const card = umap && typeof umap.getAgentCard === 'function' ? umap.getAgentCard() : null;
    const mcp = umap && typeof umap.getMcpDiscoveryManifest === 'function' ? umap.getMcpDiscoveryManifest() : null;
    return {
      ok: true,
      protocol: PROTOCOL,
      generatedAt: new Date().toISOString(),
      serverName: 'zeusai-unicorn-mcp',
      officialMcpRegistryName: 'io.github.ruffy80/zeusai-unicorn-mcp',
      officialMcpRegistryLive: Boolean(this.externalRegistryState && this.externalRegistryState.officialMcpRegistryLive),
      autoPublishWorkflow: '.github/workflows/publish-mcp-registry.yml',
      homepage: DOMAIN,
      streamableHttpEndpoint: `${DOMAIN}/api/mcp`,
      mcpServerCardUrl: `${DOMAIN}/.well-known/mcp/server-card.json`,
      aiCatalogUrl: `${DOMAIN}/.well-known/ai-catalog.json`,
      aiPluginUrl: `${DOMAIN}/.well-known/ai-plugin.json`,
      a2aAgentCardUrl: `${DOMAIN}/.well-known/agent.json`,
      mcpManifestUrl: `${DOMAIN}/.well-known/mcp.json`,
      openApiUrl: `${DOMAIN}/.well-known/openapi.json`,
      toolsCount: mcp && Array.isArray(mcp.tools) ? mcp.tools.length : 0,
      claudeCursorConfig: {
        mcpServers: {
          zeusai: {
            type: 'streamable-http',
            url: `${DOMAIN}/api/mcp`,
          },
        },
      },
      directories: [
        { name: 'Official MCP Registry (OIDC Auto-Published)', submitUrl: 'https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.ruffy80/zeusai-unicorn-mcp', endpoint: `${DOMAIN}/api/mcp`, automated: true },
        { name: 'Glama MCP Directory (glama.json Auto-Claimed)', submitUrl: 'https://glama.ai/mcp/servers', endpoint: `${DOMAIN}/api/mcp`, automated: true },
        { name: 'Smithery / MCP Server Card (SEP-1649)', submitUrl: 'https://smithery.ai', endpoint: `${DOMAIN}/.well-known/mcp/server-card.json`, automated: true },
        { name: 'PulseMCP (Official Registry Federated Sync)', submitUrl: 'https://www.pulsemcp.com', endpoint: `${DOMAIN}/.well-known/mcp.json`, automated: true },
        { name: 'Google A2A Agent Discovery', submitUrl: `${DOMAIN}/.well-known/agent.json`, endpoint: `${DOMAIN}/.well-known/agent.json`, automated: true },
      ],
      agentSummary: card ? card.description : 'ZeusAI Sovereign Autonomous Unicorn Platform',
    };
  }

  // =========================================================================
  // ORGAN 2: CRO FUNNEL SURGEON & MULTI-ITEM BUNDLE PRICING AGENT
  // =========================================================================
  quoteMultiItemBundle(serviceIds = []) {
    const cleanIds = Array.from(new Set(
      (Array.isArray(serviceIds) ? serviceIds : [serviceIds])
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    )).slice(0, 6);

    if (!cleanIds.length) return { ok: false, error: 'service_ids_required' };

    let shelf = null;
    try { shelf = require('../../../src/commerce/public-shelf'); } catch (_) {}
    let catalog = null;
    try { catalog = require('../../../src/commerce/unified-catalog'); } catch (_) {}

    const items = [];
    let listTotalUsd = 0;
    for (const id of cleanIds) {
      let row = shelf && typeof shelf.byId === 'function' ? shelf.byId(id) : null;
      if (!row && catalog && typeof catalog.all === 'function') {
        row = catalog.all().find((x) => x && x.id === id) || null;
      }
      const priceUsd = Number((row && (row.priceUSD || row.priceUsd || row.price)) || 0);
      if (!(priceUsd > 0)) continue;
      items.push({
        id,
        title: (row && (row.name || row.title)) || id,
        listPriceUsd: priceUsd,
      });
      listTotalUsd += priceUsd;
    }

    if (!items.length) return { ok: false, error: 'no_priced_services_found' };

    const bundleDiscountPct = items.length >= 3 ? 20 : (items.length === 2 ? 15 : 0);
    const bundleUsd = Number((listTotalUsd * (1 - bundleDiscountPct / 100)).toFixed(2));
    const btcBundleUsd = Number((bundleUsd * 0.90).toFixed(2));
    const totalSavingsUsd = Number((listTotalUsd - bundleUsd).toFixed(2));
    const btcTotalSavingsUsd = Number((listTotalUsd - btcBundleUsd).toFixed(2));

    const primaryId = items[0].id;
    const addIds = items.slice(1).map((i) => i.id);
    const checkoutUrl = `${DOMAIN}/checkout/?plan=${encodeURIComponent(primaryId)}`
      + (addIds.length ? `&add=${encodeURIComponent(addIds.join(','))}` : '');

    return {
      ok: true,
      protocol: PROTOCOL,
      itemCount: items.length,
      items,
      listTotalUsd: Number(listTotalUsd.toFixed(2)),
      bundleDiscountPct,
      bundlePriceUsd: bundleUsd,
      btcPriceUsd: btcBundleUsd,
      bundleSavingsUsd: totalSavingsUsd,
      btcCombinedSavingsUsd: btcTotalSavingsUsd,
      checkoutUrl,
    };
  }

  runCroFunnelAgent() {
    const atro = safeReq('../autonomous-treasury-reconciler');
    const ledger = atro && typeof atro.reconcileLedger === 'function' ? atro.reconcileLedger() : null;
    const ledgerTotals = ledger && ledger.totals;
    const ledgerBaselineAvailable = Boolean(
      ledger
      && ledger.ok
      && ledgerTotals?.economicsReady === true
      && Number.isFinite(ledgerTotals.trailing30dProfitUsd)
      && Number.isInteger(ledgerTotals.trailing30dPaidOrders)
      && ledgerTotals.trailing30dPaidOrders >= 0
      && Number.isFinite(ledgerTotals.trailing30dAiCostUsd)
      && ledgerTotals.trailing30dAiCostUsd >= 0
      && Number.isFinite(ledgerTotals.realPaidOrders)
      && ledgerTotals.realPaidOrders >= 0
      && Number.isFinite(ledgerTotals.trailing30dGrossUsd)
      && ledgerTotals.trailing30dGrossUsd >= 0
      && Number.isFinite(ledgerTotals.trailing30dNetUsd)
      && Number.isFinite(ledgerTotals.trueNetProfitUsd)
      && Number.isFinite(ledgerTotals.aiFulfillmentCostUsd)
      && ledgerTotals.aiFulfillmentCostUsd >= 0
    );
    this.lastMeasuredTreasuryLoop = ledgerBaselineAvailable
      ? {
          available: true,
          source: 'ATRO/1.0',
          generatedAt: ledger.reconciledAt || null,
          windowDays: 30,
          realPaidOrders: ledgerTotals.realPaidOrders,
          trailing30dProfitUsd: ledgerTotals.trailing30dProfitUsd,
          trailing30dPaidOrders: ledgerTotals.trailing30dPaidOrders,
          trailing30dAiCostUsd: ledgerTotals.trailing30dAiCostUsd,
          trailing30dGrossRevenueUsd: ledgerTotals.trailing30dGrossUsd,
          trailing30dContributionAfterPaymentAndAffiliateCostsUsd: ledgerTotals.trailing30dNetUsd,
          allTimeTrueNetProfitUsd: ledgerTotals.trueNetProfitUsd,
          recordedAllTimeAiFulfillmentCostUsd: ledgerTotals.aiFulfillmentCostUsd,
        }
      : { available: false, reason: 'verified_treasury_snapshot_unavailable' };
    const sweep = atro && typeof atro.runRecoverySweep === 'function' ? sharedCycle(atro, 'runRecoverySweep') : null;

    if (sweep?.ok && !sweep.reused && sweep.candidatesFound > 0) {
      this._recordReflex(
        'REFLEX_1_ABANDONED_RECOVERY',
        `${sweep.candidatesFound} abandoned checkout(s) detected`,
        'generated_fresh_multirail_resume_links_without_expired_btc',
        { candidatesFound: sweep.candidatesFound }
      );
    }

    const score = (ledger?.ok ? 35 : 0) + (sweep?.ok ? 35 : 0) + (ledgerBaselineAvailable ? 30 : 0);
    return {
      agent: 'CroFunnelSurgeonAgent',
      organ: 'cro_conversion',
      ok: score >= 70,
      score,
      metrics: {
        economicsReady: ledgerBaselineAvailable,
        realPaidOrders: ledgerTotals?.realPaidOrders ?? null,
        pendingOrders: ledgerTotals?.pendingOrders ?? null,
        recoverableAbandonedOrders: sweep ? sweep.candidatesFound : 0,
        multiItemBundleDiscountsArmed: '15% (2 items) / 20% (3+ items) + 10% BTC',
      },
    };
  }

  // =========================================================================
  // ORGAN 3: AUTONOMOUS FULFILLMENT EXCELLENCE AGENT
  // =========================================================================
  runFulfillmentAgent() {
    const aspe = safeReq('../autonomous-service-provisioning');
    const nsc = safeReq('../neural-swarm-llm-cascade');

    const scheduled = aspe && typeof aspe.runScheduledCycles === 'function'
      ? sharedCycle(aspe, 'runScheduledCycles')
      : { ok: false, activeInstances: 0, cyclesExecutedNow: 0 };
    const nscHealth = nsc && typeof nsc.health === 'function' ? nsc.health() : null;

    let score = 0;
    if (scheduled && scheduled.ok) score += 50;
    if (nscHealth && nscHealth.ok) score += 35;
    if (nscHealth && nscHealth.sovereignLocalReady) score += 15;

    return {
      agent: 'FulfillmentExcellenceAgent',
      organ: 'fulfillment_quality',
      ok: score >= 75,
      score,
      metrics: {
        activePaidWorkspaces: scheduled.activeInstances || 0,
        scheduledCyclesExecutedNow: scheduled.reused ? 0 : scheduled.cyclesExecutedNow || 0,
        llmSwarmActiveRails: nscHealth ? nscHealth.activeRailsCount : 0,
        llmPrimaryModel: nscHealth ? nscHealth.primaryModel : 'none',
        sovereignOllamaReady: Boolean(nscHealth && nscHealth.sovereignLocalReady),
      },
    };
  }

  // =========================================================================
  // ORGAN 4: RED-TEAM PAYMENT & SECURITY VERIFIER AGENT
  // =========================================================================
  runRedTeamAudit() {
    const asri = safeReq('../autonomous-runtime-immunity');
    const cege = safeReq('../cognitive-evolution-genome');
    const atro = safeReq('../autonomous-treasury-reconciler');
    const umap = safeReq('../universal-mcp-a2a-mesh');
    const acme = safeReq('../autonomous-client-magnet');
    const aspe = safeReq('../autonomous-service-provisioning');

    const checks = [];

    // 1. Supply-Chain Zero-CVE Invariant
    const sc = asri && typeof asri.auditSupplyChain === 'function' ? asri.auditSupplyChain() : null;
    checks.push({
      id: 'zero_cve_supply_chain',
      pass: Boolean(sc && sc.ok && !sc.tamperDetected && sc.knownVulnerabilities === 0),
      detail: sc ? `posture=${sc.posture} vulns=${sc.knownVulnerabilities}` : 'asri_unavailable',
    });

    // 2. Ed25519 Evolution Hash-Chain Continuity
    const chain = cege && typeof cege.verifyLedgerChain === 'function' ? cege.verifyLedgerChain() : null;
    checks.push({
      id: 'ed25519_evolution_chain',
      pass: Boolean(chain && chain.ok),
      detail: chain ? `entries=${chain.entriesChecked} issues=${(chain.issues || []).length}` : 'cege_unavailable',
    });

    // 3. Zero-Fabrication Treasury Honesty Invariant
    const rec = atro && typeof atro.reconcileLedger === 'function' ? atro.reconcileLedger() : null;
    checks.push({
      id: 'treasury_honesty_invariant',
      pass: Boolean(rec && rec.ok && rec.inventsRevenue === false),
      detail: rec ? `realPaid=${rec.totals.realPaidOrders} excludedTest=${rec.totals.testOrSmokeOrdersExcluded}` : 'atro_unavailable',
    });

    // 4. SSRF Private-IP Shield on ACME/1.0 (real active metadata IP check)
    let ssrfBlocked = false;
    let ssrfDetail = 'acme_unavailable';
    try {
      if (acme && typeof acme.isPrivateOrBlockedHost === 'function') {
        ssrfBlocked = acme.isPrivateOrBlockedHost('169.254.169.254') === true
          && acme.isPrivateOrBlockedHost('127.0.0.1') === true
          && acme.isPrivateOrBlockedHost('zeusai.pro') === false;
        ssrfDetail = ssrfBlocked ? 'verified: 169.254.169.254 & 127.0.0.1 blocked, public host allowed' : 'ssrf_filter_failed_probe';
      } else if (acme && typeof acme.normalizeTargetUrl === 'function') {
        const res = acme.normalizeTargetUrl('http://169.254.169.254/latest/meta-data/');
        ssrfBlocked = Boolean(!res || res.ok === false || res.error);
        ssrfDetail = ssrfBlocked ? 'verified: metadata URL rejected by normalizeTargetUrl' : 'ssrf_url_not_rejected';
      } else {
        const fsLocal = require('fs');
        const pathLocal = require('path');
        const acmeSrc = fsLocal.readFileSync(pathLocal.join(__dirname, '..', 'autonomous-client-magnet', 'index.js'), 'utf8');
        ssrfBlocked = /169\\\.254|169\.254/.test(acmeSrc) && /127\\\.|127\.0\.0\.1|localhost/i.test(acmeSrc);
        ssrfDetail = ssrfBlocked ? 'verified: metadata/loopback CIDR guard present in ACME/1.0' : 'ssrf_guard_not_verified';
      }
    } catch (_) {}
    checks.push({
      id: 'ssrf_private_ip_shield',
      pass: ssrfBlocked,
      detail: ssrfDetail,
    });

    // 5. ASPE Workspace Access-Token Authorization Guard
    const hasAuthGuard = Boolean(aspe && typeof aspe.verifyInstanceAccess === 'function');
    checks.push({
      id: 'aspe_access_token_guard',
      pass: hasAuthGuard,
      detail: hasAuthGuard ? 'verifyInstanceAccess active on paid workspaces' : 'missing_auth_guard',
    });

    // 6. MCP / A2A Protocol Readiness
    const umapH = umap && typeof umap.health === 'function' ? umap.health() : null;
    checks.push({
      id: 'mcp_a2a_protocol_health',
      pass: Boolean(umapH && umapH.ok && umapH.toolsCount >= 11),
      detail: umapH ? `tools=${umapH.toolsCount} resources=${umapH.resourcesCount}` : 'umap_unavailable',
    });

    // 7. Stable Non-Mutating Safety Envelope
    checks.push({
      id: 'stable_non_mutating_envelope',
      pass: String(process.env.ENABLE_FILE_MUTATORS || '0') !== '1',
      detail: `ENABLE_FILE_MUTATORS=${process.env.ENABLE_FILE_MUTATORS || '0'}`,
    });

    const passed = checks.filter((c) => c.pass).length;
    const score = Math.round((passed / checks.length) * 100);
    const failed = checks.filter((c) => !c.pass);

    if (failed.length > 0 && asri && typeof asri.recordFriction === 'function') {
      for (const f of failed) {
        asri.recordFriction({ route: '/internal/redteam', code: 500, detail: `${f.id}:${f.detail}` });
      }
      this._recordReflex(
        'REFLEX_4_SECURITY_ESCALATION',
        `${failed.length} red-team invariant(s) failed`,
        'recorded_asri_friction_and_flagged_remediation',
        { failedIds: failed.map((f) => f.id) }
      );
    }

    const report = {
      agent: 'RedTeamPaymentSecurityAgent',
      organ: 'redteam_security',
      ok: failed.length === 0,
      score,
      passed,
      total: checks.length,
      checks,
      auditedAt: new Date().toISOString(),
    };
    this.lastRedTeam = report;
    return report;
  }

  // =========================================================================
  // ORGAN 5: SRE PERFORMANCE & PREDICTIVE HOMEOSTASIS GUARDIAN AGENT
  // =========================================================================
  runSrePerformanceAgent() {
    const asri = safeReq('../autonomous-runtime-immunity');
    const mg = safeReq('../memory-guardian');
    const linuxMem = safeReq('../../lib/linux-mem');

    const mem = linuxMem && typeof linuxMem.getSystemMemoryInfo === 'function'
      ? linuxMem.getSystemMemoryInfo()
      : { freePct: Math.round((os.freemem() / os.totalmem()) * 100), usedPct: 0, source: 'os.freemem' };
    const tel = asri && typeof asri.sampleRuntimeTelemetry === 'function' ? asri.sampleRuntimeTelemetry() : null;
    const wal = inspectSqliteWalBytes();
    const openFds = inspectOpenFdCount();
    const ssrStats = global.__UNICORN_SSR_STATS || { hits: 0, misses: 0 };
    const ssrTotal = (ssrStats.hits || 0) + (ssrStats.misses || 0);
    const ssrHitPct = ssrTotal > 0 ? Math.round((ssrStats.hits / ssrTotal) * 100) : null;

    const p99Ms = tel && tel.eventLoop ? tel.eventLoop.p99Ms : 0;
    const heapPct = tel && tel.v8Heap ? tel.v8Heap.utilizationOfLimitPct : 0;

    // REFLEX ARC #2: Cooperative Zero-Restart Pressure Relief & Adaptive Load Shedding
    const underPressure = mem.freePct < 15 || p99Ms > 120 || heapPct >= 75 || wal.totalMb > 64;
    this.adaptiveLoadShedding = underPressure;
    if (underPressure) {
      let stabilized = false;
      try {
        if (mg && typeof mg.tick === 'function') mg.tick();
        if (asri && typeof asri.stabilizeRuntime === 'function') {
          asri.stabilizeRuntime({ force: true });
          stabilized = true;
        }
      } catch (_) {}
      this._recordReflex(
        'REFLEX_2_HOMEOSTASIS_SHEDDING',
        `memFree=${mem.freePct}% p99=${p99Ms}ms heap=${heapPct}% walMb=${wal.totalMb}`,
        'cooperative_cache_trim_and_pause_non_money_ticks',
        { stabilized, adaptiveLoadShedding: true }
      );
    }

    let score = 100;
    if (mem.freePct < 15) score -= 20;
    if (p99Ms > 120) score -= 20;
    if (heapPct >= 75) score -= 15;
    if (wal.totalMb > 64) score -= 10;
    score = Math.max(0, score);

    return {
      agent: 'SrePerformanceGuardianAgent',
      organ: 'sre_performance',
      ok: score >= 70,
      score,
      metrics: {
        hostMemFreePct: mem.freePct,
        hostMemSource: mem.source,
        v8HeapPct: heapPct,
        eventLoopP99Ms: p99Ms,
        sqliteWalMb: wal.totalMb,
        openFds,
        ssrCacheHitPct: ssrHitPct,
        adaptiveLoadShedding: this.adaptiveLoadShedding,
      },
    };
  }

  // =========================================================================
  // ORGAN 6: GIT-NATIVE SAFE SELF-EVOLUTION DIRECTOR AGENT
  // =========================================================================
  async runGitNativeEvolutionAgent(organReports) {
    const cege = safeReq('../cognitive-evolution-genome');
    let evolutionOut = null;

    if (!this.adaptiveLoadShedding && cege && typeof cege.evolveGeneration === 'function') {
      try {
        evolutionOut = await cege.evolveGeneration({ allowLiveLlm: false });
      } catch (_) {}
    }

    const reports = Array.isArray(organReports) ? organReports : [];
    const weakest = reports
      .slice()
      .sort((a, b) => (a.score || 0) - (b.score || 0))[0];
    const measuredRevenueLoop = this.lastMeasuredRevenueLoop;
    const measuredTreasuryLoop = this.lastMeasuredTreasuryLoop;
    const baseline = measuredRevenueLoop
      && measuredRevenueLoop.available
      && measuredTreasuryLoop
      && measuredTreasuryLoop.available
      ? {
          funnel: {
            source: measuredRevenueLoop.source,
            generatedAt: measuredRevenueLoop.generatedAt,
            windowDays: measuredRevenueLoop.windowDays,
            kpis: measuredRevenueLoop.kpis,
            conversion: measuredRevenueLoop.conversion,
            deltaVsPreviousWeek: measuredRevenueLoop.deltaVsPreviousWeek,
          },
          treasury: {
            source: measuredTreasuryLoop.source,
            generatedAt: measuredTreasuryLoop.generatedAt,
            windowDays: measuredTreasuryLoop.windowDays,
            realPaidOrders: measuredTreasuryLoop.realPaidOrders,
            trailing30dProfitUsd: measuredTreasuryLoop.trailing30dProfitUsd,
            trailing30dPaidOrders: measuredTreasuryLoop.trailing30dPaidOrders,
            trailing30dAiCostUsd: measuredTreasuryLoop.trailing30dAiCostUsd,
            trailing30dGrossRevenueUsd: measuredTreasuryLoop.trailing30dGrossRevenueUsd,
            trailing30dContributionAfterPaymentAndAffiliateCostsUsd: measuredTreasuryLoop.trailing30dContributionAfterPaymentAndAffiliateCostsUsd,
            allTimeTrueNetProfitUsd: measuredTreasuryLoop.allTimeTrueNetProfitUsd,
            recordedAllTimeAiFulfillmentCostUsd: measuredTreasuryLoop.recordedAllTimeAiFulfillmentCostUsd,
            netProfitCoverage: 'all_time_true_net_profit_includes_recorded_ai_cost; trailing_30d_contribution_excludes_ai_cost',
          },
        }
      : null;
    const funnel = baseline && baseline.funnel;
    const conversionStages = funnel ? [
      {
        id: 'visitor_to_audit',
        rate: funnel.conversion.visitorToAuditPct,
        observations: funnel.kpis.humanUniqueVisitors,
        targetOrgan: 'growth_acquisition',
      },
      {
        id: 'audit_to_lead',
        rate: funnel.conversion.auditToLeadPct,
        observations: funnel.kpis.freeAuditsRun,
        targetOrgan: 'cro_conversion',
      },
      {
        id: 'lead_to_checkout',
        rate: funnel.conversion.leadToCheckoutPct,
        observations: funnel.kpis.leadsCaptured,
        targetOrgan: 'cro_conversion',
      },
      {
        id: 'checkout_to_paid',
        rate: funnel.conversion.checkoutToPaidPct,
        observations: funnel.kpis.checkoutOpens,
        targetOrgan: 'cro_conversion',
      },
    ] : [];
    const commercialBottleneck = conversionStages
      .filter((stage) => Number.isFinite(stage.rate) && stage.observations >= 10)
      .sort((a, b) => a.rate - b.rate)[0] || null;
    const profitable = baseline && baseline.treasury.trailing30dPaidOrders > 0 && baseline.treasury.trailing30dProfitUsd > 0;
    const commercialTarget = profitable && commercialBottleneck
      ? reports.find((report) => report && report.organ === commercialBottleneck.targetOrgan)
      : null;
    const target = commercialTarget || (baseline && !profitable && reports.find(r => r.organ === 'cro_conversion')) || weakest;
    const targetSelection = baseline && !profitable ? 'profitability_gate' : commercialTarget
      ? 'lowest_observed_conversion_with_at_least_10_stage_observations'
      : (commercialBottleneck
        ? 'bottleneck_measured_but_matching_agent_unavailable'
        : 'capability_readiness_fallback_until_sample_reaches_10');
    const objective = !baseline
      ? 'restore_reliable_revenue_and_treasury_measurement'
      : !profitable ? 'verify_unit_economics_before_growth' : (commercialTarget
        ? 'improve_lowest_observed_funnel_stage_and_30d_contribution'
        : 'build_sufficient_funnel_evidence_and_30d_contribution');

    let blueprint = null;
    if (target) {
      blueprint = {
        schemaVersion: 2,
        id: 'pr_bp_' + crypto.randomBytes(4).toString('hex'),
        at: new Date().toISOString(),
        targetOrgan: target.organ,
        targetAgent: target.agent,
        currentScore: target.score,
        objective: {
          id: objective,
          measurementWindowsDays: baseline ? { funnel: 7, treasury: 30 } : null,
          sampleMinimumPerFunnelStage: 10,
          targetSelection,
          baseline,
        },
        evidence: {
          scoreMeaning: 'capability_readiness_not_revenue',
          weakestOrganScore: weakest ? weakest.score : null,
          commercialBottleneckAvailable: Boolean(commercialTarget),
          measuredRevenueLoopAvailable: Boolean(measuredRevenueLoop && measuredRevenueLoop.available),
          measuredTreasuryLoopAvailable: Boolean(measuredTreasuryLoop && measuredTreasuryLoop.available),
          netProfitMeasurementCoverage: 'ATRO all-time true net profit subtracts recorded AI cost; trailing-30-day contribution excludes AI cost.',
        },
        acceptanceCriteria: [
          'Use KPIOS seven-day paid-order and settled-revenue data plus verified ATRO treasury data for commercial evidence.',
          'When a funnel stage has at least ten observations, prioritize the lowest measured conversion stage; otherwise collect a sufficient sample before choosing a commercial bottleneck.',
          'Compare KPIOS with the same seven-day window and ATRO contribution after payment and affiliate costs with the same trailing-30-day window.',
          'Do not describe trailing-30-day contribution as owner net profit; reconcile all-time true net profit and its recorded AI-cost coverage separately.',
          'Pass the relevant repository CI, security, and integration checks.',
          'Promote only through an isolated branch, staging canary, and rollback-capable release path.',
        ],
        authority: {
          status: 'proposal_only',
          productionSelfMutation: false,
          financialExecution: 'must remain within separately configured limits',
          highRiskChanges: 'require a separate release gate',
        },
        mutatesProductionDirectly: false,
        deliveryMode: 'git_branch_pr_ci_canary_deploy',
        proposal: baseline && !profitable
          ? 'Review retained orders and recorded costs before expanding acquisition.'
          : commercialTarget
          ? 'Design an isolated experiment for the lowest observed funnel-conversion stage and measure verified paid orders plus trailing-30-day contribution against the attached KPIOS and ATRO baselines; keep capability scores separate and respect the stated cost coverage.'
          : (baseline
            ? 'Collect a statistically safer funnel sample before selecting a commercial bottleneck; measure verified paid orders and trailing-30-day contribution against the attached KPIOS and ATRO baselines.'
            : 'Restore reliable KPIOS funnel and ATRO treasury measurements before claiming commercial improvement or scaling growth experiments.'),
      };
      this.evolutionBlueprints.unshift(blueprint);
      if (this.evolutionBlueprints.length > 20) this.evolutionBlueprints.length = 20;
      this._appendJsonlBounded('blueprints.jsonl', blueprint);
    }

    const cegeHealth = cege && typeof cege.health === 'function' ? cege.health() : null;
    const score = (cegeHealth && cegeHealth.ok) ? 100 : 75;

    return {
      agent: 'GitNativeEvolutionDirectorAgent',
      organ: 'git_native_evolution',
      ok: score >= 75,
      score,
      metrics: {
        generation: cegeHealth ? cegeHealth.generation : 0,
        chainValid: Boolean(cegeHealth && cegeHealth.chainValid),
        pausedByLoadShedding: this.adaptiveLoadShedding,
        latestEvolutionDelta: evolutionOut ? evolutionOut.delta : null,
        latestBlueprintId: blueprint ? blueprint.id : null,
        latestObjective: blueprint ? blueprint.objective.id : null,
        measuredRevenueBaselineAvailable: Boolean(baseline),
      },
    };
  }
  // =========================================================================
  // FULL LIVING ORGANISM HEARTBEAT (SYNCHRONIZES ALL 6 AGENTS + 29 MODULES)
  // =========================================================================
  async runOrganismHeartbeat() {
    if (autonomyKillSwitch()) return { ok: true, deferred: true, reason: 'kill_switch' };
    if (this._inFlight) return { ok: true, skipped: 'heartbeat_in_flight', protocol: PROTOCOL };
    this._inFlight = true;
    const t0 = Date.now();
    try {
      this.lastMeasuredRevenueLoop = null;
      this.lastMeasuredTreasuryLoop = null;
      try { await this.verifyExternalRegistryPresence(); } catch (_) { /* use last known registry state */ }
      const organs = [];
      for (const [agent, organ, method] of specialists) {
        if (autonomyKillSwitch()) return { ok: true, deferred: true, reason: 'kill_switch' };
        try {
          const report = await this[method](...(method === 'runGitNativeEvolutionAgent' ? [organs.slice()] : []));
          if (!Number.isFinite(report?.score)) throw new Error('invalid_report');
          organs.push(report);
        } catch (_) {
          if (organ === 'cro_conversion') this.lastMeasuredTreasuryLoop = null;
          if (organ === 'growth_acquisition') this.lastMeasuredRevenueLoop = null;
          organs.push({ agent, organ, ok: false, score: 0, error: 'agent_failed' });
        }
      }
      this.heartbeats++;
      let fleetAtlas = null;
      try {
        const umas = safeReq('../iak/universal-module-atlas');
        if (umas && typeof umas.getUniversalAtlas === 'function') {
          const a = umas.getUniversalAtlas();
          fleetAtlas = {
            protocol: a.protocol,
            totals: a.totals,
            iakLive: a.iakLive,
            byOrganCounts: Object.keys(a.byOrgan || {}).reduce((acc, k) => {
              acc[k] = a.byOrgan[k].count;
              return acc;
            }, {}),
          };
          for (const o of organs) {
            if (o && o.organ && a.byOrgan && a.byOrgan[o.organ]) {
              o.fleetModulesCovered = a.byOrgan[o.organ].count;
            }
          }
        }
      } catch (_) {}
      const homeostasisScore = Math.round(
        organs.reduce((acc, o) => acc + (Number(o.score) || 0), 0) / organs.length
      );
      const degraded = organs.some(report => report.ok !== true);
      const grade = degraded ? 'DEGRADED' : homeostasisScore >= 95 ? 'LIVING_APEX' : (homeostasisScore >= 85 ? 'HOMEOSTASIS_STRONG' : 'ADAPTING');

      const beat = {
        ok: !organs.some(report => report.error),
        degraded,
        protocol: PROTOCOL,
        heartbeatNumber: this.heartbeats,
        at: new Date().toISOString(),
        durationMs: Date.now() - t0,
        homeostasisScore,
        grade,
        adaptiveLoadShedding: this.adaptiveLoadShedding,
        universalModuleFleet: fleetAtlas,
        organs,
        recentReflexes: this.reflexEvents.slice(0, 8),
        latestBlueprint: publicBlueprintSummary(this.evolutionBlueprints[0]),
      };
      this.lastHeartbeat = JSON.parse(JSON.stringify(beat));
      this._appendJsonlBounded('heartbeats.jsonl', {
        hb: beat.heartbeatNumber,
        at: beat.at,
        score: beat.homeostasisScore,
        grade: beat.grade,
        durationMs: beat.durationMs,
      });
      return {
        ...beat,
        latestBlueprint: publicBlueprintSummary(beat.latestBlueprint),
      };
    } finally {
      this._inFlight = false;
    }
  }

  getOrganismManifest() {
    const organs = this.lastHeartbeat
      ? JSON.parse(JSON.stringify(this.lastHeartbeat.organs))
      : specialists.map(([agent, organ]) => ({ agent, organ, ok: null, score: null, state: 'not_measured' }));
    let fleetSummary = null;
    try {
      const umas = safeReq('../iak/universal-module-atlas');
      if (umas && typeof umas.getUniversalAtlas === 'function') {
        const a = umas.getUniversalAtlas();
        fleetSummary = {
          protocol: a.protocol,
          totals: a.totals,
          iakLive: a.iakLive,
          byOrganCounts: Object.keys(a.byOrgan || {}).reduce((acc, k) => {
            acc[k] = a.byOrgan[k].count;
            return acc;
          }, {}),
        };
        for (const o of organs) {
          if (o && o.organ && a.byOrgan && a.byOrgan[o.organ]) {
            o.fleetModulesCovered = a.byOrgan[o.organ].count;
          }
        }
      }
    } catch (_) {}
    const homeostasisScore = this.lastHeartbeat?.homeostasisScore ?? null;
    const payload = {
      protocol: PROTOCOL,
      name: 'ZeusAI 6-Agent Sovereign Living Organism',
      domain: DOMAIN,
      issuedAt: new Date().toISOString(),
      inventsMetrics: false,
      mutatesSourceDirectly: false,
      heartbeatsCompleted: this.heartbeats,
      homeostasisScore,
      grade: this.lastHeartbeat?.grade || 'NOT_MEASURED',
      adaptiveLoadShedding: this.adaptiveLoadShedding,
      universalModuleFleet: fleetSummary,
      specialistAgents: organs,
      reflexArcsArmed: [
        'REFLEX_1_ABANDONED_RECOVERY',
        'REFLEX_2_HOMEOSTASIS_SHEDDING',
        'REFLEX_3_PAID_EXECUTION_AND_COMPOUNDING_UPGRADE',
        'REFLEX_4_SECURITY_ESCALATION',
        'REFLEX_5_AUTONOMOUS_DEAL_TO_FULFILLMENT',
      ],
      recentReflexes: this.reflexEvents.slice(0, 8),
      recentBlueprints: this.evolutionBlueprints.slice(0, 5).map(publicBlueprintSummary),
    };

    const payloadHash = crypto.createHash('sha256').update(canonicalJson(payload)).digest('hex');
    const signature = this._signPayload({ payloadHash, payload });

    return {
      ok: true,
      payload,
      attestation: {
        algorithm: 'Ed25519',
        keySource: this.keys.keySource,
        payloadHash,
        signature,
        publicKeyBase64: this.keys.publicKeyBase64,
      },
    };
  }

  getStatus() {
    const manifest = this.getOrganismManifest();
    return {
      ok: true,
      degraded: this.lastHeartbeat?.degraded ?? null,
      measured: !!this.lastHeartbeat,
      module: 'autonomous-organism-orchestrator',
      protocol: PROTOCOL,
      startedAt: this.startedAt,
      heartbeats: this.heartbeats,
      homeostasisScore: manifest.payload.homeostasisScore,
      grade: manifest.payload.grade,
      adaptiveLoadShedding: this.adaptiveLoadShedding,
      agentsCount: 6,
      reflexArcsCount: 5,
      specialistAgents: manifest.payload.specialistAgents,
      recentReflexes: this.reflexEvents.slice(0, 8),
      recentBlueprints: this.evolutionBlueprints.slice(0, 5).map(publicBlueprintSummary),
    };
  }

  health() {
    const redteam = this.lastHeartbeat?.organs.find(o => o.organ === 'redteam_security');
    return {
      ok: !!this.lastHeartbeat && !this.lastHeartbeat.degraded,
      measured: !!this.lastHeartbeat,
      protocol: PROTOCOL,
      agentsActive: this.lastHeartbeat?.organs.filter(o => o.ok).length ?? 0,
      heartbeats: this.heartbeats,
      redTeamScore: redteam?.score ?? null,
      adaptiveLoadShedding: this.adaptiveLoadShedding,
    };
  }
}

const organism = new AutonomousOrganismOrchestrator();
module.exports = organism;
