'use strict';

/**
 * WP-102 — Distribution Autopilot (DA-QUEUE/1.0).
 *
 * Scheduled, ledger-driven distribution queue built strictly on existing
 * ZeusAI modules:
 *   - backend/lib/marketing-learning-ledger.js (WP-098 MLL/1.0 signals + write-back)
 *   - backend/lib/adaptive-outreach-weights.js (WP-100 AOW/1.0 holiday/hour guard)
 *   - backend/lib/distribution-experiments.js  (WP-103 SIL-DIST/1.0 modifiers)
 *   - backend/modules/autonomy-kill-switch.js  (master kill switch + social opt-in)
 *   - docs/agents/MARKETPLACE_LAUNCH_PACKS_2026-12-29.md (approved pack copy)
 *   - docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md            (approved draft copy)
 *
 * Hard guardrails:
 *   - Zero side effects, timers, writes, or network calls on require().
 *   - Respects autonomyKillSwitch() dynamically on every cycle.
 *   - Per-channel weekly allocation caps derived from WP-098 ledger report.
 *   - Cold `outreach_email` blocked during WP-100 holiday window (Dec 23–Jan 3),
 *     weekends, and outside local 09:00–17:00.
 *   - Never auto-publishes externally unless standing owner approval env is set
 *     (ZEUS_DISTRIBUTION_APPROVED=1, plus ZEUS_SOCIAL_AUTO_POST=1 for social_meta).
 *   - Canonical figures enforced: 87 SKUs / 45 instant / 28 MCP tools.
 *   - Prep-only rows never pollute MLL/1.0 conversion denominators or demote
 *     `marketplace_fiverr_upwork` from priority #1 while unmeasured.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const jsonlStore = require('./jsonl-store');
const mll = require('./marketing-learning-ledger');
const aow = require('./adaptive-outreach-weights');
const sil = require('./distribution-experiments');
const { autonomyKillSwitch, socialAutoPostEnabled } = require('../modules/autonomy-kill-switch');

const PROTOCOL = 'DA-QUEUE/1.0';
const SECURITY_KIT_IDS = Object.freeze([
  'instant-security-headers-pqc-kit',
  'instant-hybrid-pq-attest-kit',
  'instant-dgg-proof-governance-kit',
  'instant-security-pqc-governance-bundle',
]);

function computeCanonicalCounts() {
  try {
    const shelf = require('../../src/commerce/public-shelf').publicShelf() || [];
    if (shelf.length > 0) {
      const instantAll = shelf.filter((r) => r && r.tier === 'instant');
      const instantSecurityKits = instantAll.filter((r) => SECURITY_KIT_IDS.includes(r.id)).length;
      return Object.freeze({
        skus: shelf.length,
        instantSkus: instantAll.length,
        instantCoreSkus: instantAll.length - instantSecurityKits,
        instantSecurityKits,
        mcpTools: 28,
      });
    }
  } catch (_) {
    // Fallback below only if shelf module cannot load.
  }
  return Object.freeze({
    skus: 87,
    instantSkus: 49,
    instantCoreSkus: 45,
    instantSecurityKits: 4,
    mcpTools: 28,
  });
}

const CANONICAL_COUNTS = computeCanonicalCounts();

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const DEFAULT_MARKETPLACE_PACK = path.join(REPO_ROOT, 'docs', 'agents', 'MARKETPLACE_LAUNCH_PACKS_2026-12-29.md');
const DEFAULT_SOCIAL_PACK = path.join(REPO_ROOT, 'docs', 'agents', 'SOCIAL_LAUNCH_DRAFTS_PGM.md');

// Deterministic weekly cap per WP-098 reallocation action.
const WEEKLY_CAP_BY_ACTION = Object.freeze({
  scale_verified_winner: 10,
  prioritize_active_demand_test: 5,
  optimize_conversion_closing: 4,
  maintain_measured_inbound: 3,
  strengthen_proof_before_pay_cta: 3,
  insufficient_data_keep_small_test: 2,
  reduce_and_retarget: 1,
  pause_and_clean: 0,
});

function defaultDataDir() {
  return process.env.DISTRIBUTION_QUEUE_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'distribution-autopilot') : null)
    || path.join(path.resolve(__dirname, '..', '..'), 'data', 'distribution-autopilot');
}

function actionsFilePath(dataDir) {
  return path.join(dataDir || defaultDataDir(), 'actions.jsonl');
}

function isStandingApprovalGranted(env) {
  const e = env || process.env;
  const v = String(e.ZEUS_DISTRIBUTION_APPROVED || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

function canAutoPublishChannel(channel, env) {
  const e = env || process.env;
  if (autonomyKillSwitch(e)) return false;
  if (!isStandingApprovalGranted(e)) return false;
  if (channel === 'social_meta') return socialAutoPostEnabled(e);
  return true;
}

function weeklyCapForRecommendation(rec) {
  if (!rec || !rec.action) return 0;
  return WEEKLY_CAP_BY_ACTION[rec.action] != null ? WEEKLY_CAP_BY_ACTION[rec.action] : 1;
}

const RANKED_PLAN_ARTIFACT = 'WP-162-RANKED-PLAN/1.0';

/**
 * WP-163 (Atlas F-3): DA-QUEUE consumes the WP-162 ranked-plan JSON
 * (report.rankedServicePlans, artifact WP-162-RANKED-PLAN/1.0) as its
 * per-service work source. For every atlas service the queue entry is
 * the plan's top-ranked channel action FOR THAT SERVICE: the first
 * ranked channel whose kill threshold is not crossed (WP-162 demotes
 * crossed channels to the bottom of their own service's ranking, so
 * the first live entry is the current one; a service whose channels
 * are ALL crossed is blocked, never queued). Every entry carries
 * serviceId + atlasPlanVersion — the queue is rebuilt from the
 * CURRENT report on every cycle, so no action ever executes against
 * a superseded plan version — and the WP-098 MLL intent row for its
 * channel (WP-111 conformance: no intent row, no queue entry).
 * Weekly caps are the same WP-098 recommendation rows the channel
 * plan already enforces.
 */
function buildServiceWorkQueue(report, recByChannel) {
  const queue = [];
  const blocked = [];
  const ranked = report && report.rankedServicePlans && typeof report.rankedServicePlans === 'object'
    ? report.rankedServicePlans : null;
  const plans = ranked && Array.isArray(ranked.plans) ? ranked.plans : [];
  const atlasVersion = ranked ? (ranked.atlasVersion || null) : null;
  for (const plan of plans) {
    if (!plan || !plan.serviceId) continue;
    if (plan.atlasPlanVersion && atlasVersion && plan.atlasPlanVersion !== atlasVersion) {
      blocked.push({ serviceId: plan.serviceId, atlasPlanVersion: plan.atlasPlanVersion, reason: 'superseded_atlas_plan_version' });
      continue;
    }
    const planVersion = atlasVersion || plan.atlasPlanVersion || null;
    const channels = Array.isArray(plan.rankedChannels) ? plan.rankedChannels : [];
    const top = channels.find((c) => c && c.killThresholdCrossed !== true) || null;
    if (!top) {
      blocked.push({ serviceId: plan.serviceId, atlasPlanVersion: planVersion, reason: 'all_plan_channels_kill_threshold_crossed' });
      continue;
    }
    const chInfo = recByChannel ? recByChannel[top.mllChannel] : null;
    if (!chInfo) {
      blocked.push({ serviceId: plan.serviceId, atlasPlanVersion: planVersion, channel: top.mllChannel, reason: 'missing_mll_intent_row' });
      continue;
    }
    if (chInfo.weeklyRemaining <= 0) {
      blocked.push({
        serviceId: plan.serviceId,
        atlasPlanVersion: planVersion,
        channel: top.mllChannel,
        reason: chInfo.weeklyCap === 0 ? `channel_paused:${chInfo.action}` : 'weekly_allocation_cap_reached',
      });
      continue;
    }
    queue.push({
      serviceId: plan.serviceId,
      atlasPlanVersion: planVersion,
      channel: top.mllChannel,
      atlasChannel: top.atlasChannel,
      planRank: top.rank != null ? top.rank : null,
      evidenceTier: top.evidenceTier != null ? top.evidenceTier : 0,
      hasData: top.hasData === true,
      coldOutreachAllowed: plan.coldOutreachAllowed !== false,
      weeklyCap: chInfo.weeklyCap,
      weeklyRemaining: chInfo.weeklyRemaining,
      effectivePriority: chInfo.effectivePriority,
      mllIntentRow: {
        channel: chInfo.channel,
        action: chInfo.action,
        basePriority: chInfo.basePriority,
        weeklyCap: chInfo.weeklyCap,
      },
    });
  }
  queue.sort((a, b) => (b.effectivePriority - a.effectivePriority) || a.serviceId.localeCompare(b.serviceId));
  return { queue, blocked, atlasVersion };
}

/**
 * Parses real approved items directly from the committed launch packs.
 * Never invents copy, SKUs, prices, or draft IDs.
 */
function parseMarketplacePack(markdown) {
  const text = String(markdown || '');
  const items = [];
  const sectionRegex = /^## (\d+)\.\s+(.+)$/gm;
  const matches = [...text.matchAll(sectionRegex)];

  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i];
    const start = m.index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const heading = m[2].trim();
    const body = text.slice(start, end);

    const isOwnerOnlySplit = /Owner vs Muse/i.test(heading);
    if (isOwnerOnlySplit) continue;

    let channel = 'marketplace_fiverr_upwork';
    let actionPattern = 'marketplace_gig_proof_before_pay';
    let packId = `mp_section_${m[1]}`;

    if (/Stepthrough/i.test(heading)) {
      channel = 'directory';
      actionPattern = 'mcp_reliability_directory_listing';
      packId = 'dir_stepthrough_wp097b';
    } else if (/Custom GPT/i.test(heading)) {
      channel = 'directory';
      actionPattern = 'mcp_reliability_directory_listing';
      packId = 'dir_chatgpt_custom_gpt_wp062';
    } else if (/AWS Marketplace/i.test(heading)) {
      channel = 'directory';
      actionPattern = 'mcp_reliability_directory_listing';
      packId = 'dir_aws_free_saas_wp054';
    } else if (/Product Hunt/i.test(heading)) {
      channel = 'directory';
      actionPattern = 'product_hunt_launch_prep';
      packId = 'dir_product_hunt_wp038';
    } else if (/Direct 1-to-1 Outreach/i.test(heading)) {
      channel = 'outreach_email';
      actionPattern = 'direct_1to1_verified_flip';
      packId = 'outreach_verified_flip_1to1';
    } else if (/Fiverr.*Gig #2/i.test(heading)) {
      packId = 'mp_gig_2_security_pqc';
    } else if (/Gig #3/i.test(heading)) {
      packId = 'mp_gig_3_ai_skill_safety';
    } else if (/Gig #4/i.test(heading)) {
      packId = 'mp_gig_4_scam_shield';
    } else if (/Gig #5/i.test(heading)) {
      packId = 'mp_gig_5_eaa_accessibility';
    } else if (/Upwork Project Catalog/i.test(heading)) {
      packId = 'mp_upwork_project_catalog';
    } else if (/Fiverr Gig/i.test(heading)) {
      packId = 'mp_gig_1_ai_readiness';
    }

    const skuMatch = body.match(/(instant-[a-z0-9-]+)/);
    const urlMatch = body.match(/https:\/\/zeusai\.pro\/[^\s)`]+/);
    let sku = skuMatch ? skuMatch[1] : null;
    if (!sku && packId === 'mp_gig_1_ai_readiness') sku = 'instant-website-audit';
    if (!sku && packId === 'mp_upwork_project_catalog') sku = 'instant-website-audit';

    items.push({
      packId,
      channel,
      sourcePack: 'docs/agents/MARKETPLACE_LAUNCH_PACKS_2026-12-29.md',
      title: heading,
      sku,
      targetUrl: urlMatch ? urlMatch[0] : 'https://zeusai.pro/services',
      actionPattern,
      externalDraftId: null,
      requiresOwnerApproval: true,
    });
  }
  return items;
}

function parseSocialDraftPack(markdown) {
  const text = String(markdown || '');
  const items = [];
  const draftRegex = /^## Draft (\d+)\s+[—-]\s+(.+)$/gm;
  const matches = [...text.matchAll(draftRegex)];

  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i];
    const start = m.index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const heading = m[2].trim();
    const body = text.slice(start, end);

    const skuMatch = body.match(/\*\*SKU:\*\*\s*`([^`]+)`/);
    const urlMatch = body.match(/\*\*Link URL:\*\*\s*`([^`]+)`/);
    const draftIdMatch = body.match(/Draft ID:\s*`([^`]+)`/);

    items.push({
      packId: `social_meta_draft_${m[1]}`,
      channel: 'social_meta',
      sourcePack: 'docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md',
      title: `Draft ${m[1]} — ${heading}`,
      sku: skuMatch ? skuMatch[1] : null,
      targetUrl: urlMatch ? urlMatch[1] : 'https://zeusai.pro/share',
      actionPattern: 'free_scanner_to_manifest_cta',
      externalDraftId: draftIdMatch ? draftIdMatch[1] : null,
      requiresOwnerApproval: true,
    });
  }
  return items;
}

function loadApprovedPackItems(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const mpPath = o.marketplacePackPath || DEFAULT_MARKETPLACE_PACK;
  const socialPath = o.socialPackPath || DEFAULT_SOCIAL_PACK;
  const items = [];

  // WP-105: the packs are static committed documents — read them through
  // the stat-invalidated text cache instead of a fresh sync read per cycle.
  const mpText = jsonlStore.readTextCached(mpPath);
  if (mpText !== null) {
    items.push(...parseMarketplacePack(mpText));
  }
  const socialText = jsonlStore.readTextCached(socialPath);
  if (socialText !== null) {
    items.push(...parseSocialDraftPack(socialText));
  }
  return items;
}

function _parseActionLine(line) {
  const t = line.trim();
  if (!t) return undefined;
  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj === 'object' && obj.packId && obj.channel) return obj;
  } catch (_) {
    // Skip malformed line safely.
  }
  return undefined;
}

function readActionLog(filePath) {
  const fp = filePath || actionsFilePath();
  // WP-105: incremental offset-cached read (jsonl-store) — only bytes
  // appended since the previous call are read and parsed, instead of a
  // whole-file sync scan of the growing actions log on every cycle.
  return jsonlStore.readParsedCached(fp, 'da-actions', _parseActionLine);
}

async function readActionLogAsync(filePath) {
  const fp = filePath || actionsFilePath();
  return jsonlStore.readParsedCachedAsync(fp, 'da-actions', _parseActionLine);
}

function appendActionLog(row, filePath) {
  const fp = filePath || actionsFilePath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.appendFileSync(fp, JSON.stringify(row) + '\n', 'utf8');
}

function countWeeklyActionsByChannel(actionRows, nowMs) {
  const sevenDaysMs = 7 * 24 * 3600 * 1000;
  const counts = {};
  for (const row of Array.isArray(actionRows) ? actionRows : []) {
    if (row.mode === 'skipped') continue;
    const ms = Date.parse(row.at);
    if (!Number.isFinite(ms)) continue;
    if (nowMs - ms > sevenDaysMs || ms > nowMs + 60_000) continue;
    counts[row.channel] = (counts[row.channel] || 0) + 1;
  }
  return counts;
}

function buildEffectiveLedgerEvents(ledgerEvents) {
  // Prep-only audit entries never pollute WP-098 conversion denominators or
  // falsely move unmeasured active-demand channels out of priority #1.
  return (Array.isArray(ledgerEvents) ? ledgerEvents : []).filter((e) => e && e.campaignId !== 'wp102_queue_prep');
}

/**
 * WP-162 (Atlas F-2): fail-soft loads of the outcome stores that
 * already carry serviceId+channel, passed into the WP-098 weekly
 * report so its service x channel plan matrix is computed from real
 * folds — WP-161 hunter outcome summary, CLIENT-SIGNAL ledger rows,
 * PLATFORM-INTAKE order list. Any store that cannot be read simply
 * contributes no rows (the matrix renders those cells as no-data);
 * nothing here may break the planning cycle.
 */
function _parseSignalLine(line) {
  const t = line.trim();
  if (!t) return undefined;
  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj === 'object') return obj;
  } catch (_) {
    // Skip malformed line safely.
  }
  return undefined;
}

function _loadServiceOutcomeStores() {
  const out = {};
  try {
    out.outcomeSummary = require('../../src/commerce/upwork-hunter').outcomeSummary();
  } catch (_) { /* hunter store unavailable — marketplace cells stay no-data */ }
  try {
    const cs = require('../../src/commerce/client-signal');
    if (cs && cs.LEDGER_FILE && fs.existsSync(cs.LEDGER_FILE)) {
      // WP-105: incremental offset-cached read (jsonl-store) — only the
      // bytes appended since the previous call are parsed, never a
      // whole-file sync scan of the growing signal ledger.
      out.clientSignals = jsonlStore.readParsedCached(cs.LEDGER_FILE, 'client-signals', _parseSignalLine);
    }
  } catch (_) { /* client-signal ledger unavailable */ }
  try {
    out.settlements = require('../../src/commerce/fulfil-orders').list({});
  } catch (_) { /* platform-intake store unavailable */ }
  return out;
}

function buildDistributionPlan(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const env = o.env || process.env;
  const nowDate = o.now ? new Date(o.now) : new Date();
  if (Number.isNaN(nowDate.getTime())) throw new Error('invalid_date');
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();
  const country = o.country || 'RO';

  if (autonomyKillSwitch(env)) {
    return {
      ok: true,
      protocol: PROTOCOL,
      workPlanItem: 'WP-102',
      generatedAt: nowIso,
      skipped: true,
      reason: 'autonomy_kill_switch',
      canonicalCounts: CANONICAL_COUNTS,
      planned: [],
      blocked: [],
      serviceWorkQueue: [],
      serviceWorkBlocked: [],
      rankedPlanArtifact: RANKED_PLAN_ARTIFACT,
      rankedPlanVersion: null,
    };
  }

  const rawLedgerEvents = Array.isArray(o.ledgerEvents)
    ? o.ledgerEvents
    : mll.readEvents(o.ledgerFilePath || mll.ledgerFilePath(o.ledgerDataDir));
  const effectiveEvents = buildEffectiveLedgerEvents(rawLedgerEvents);

  const report = mll.buildWeeklyReallocationReport(effectiveEvents, {
    generatedAt: nowIso,
    ..._loadServiceOutcomeStores(),
  });
  const modifiers = sil.buildExperimentModifiers(effectiveEvents, {
    now: nowIso,
    experiments: o.experiments,
    filePath: o.experimentsFilePath,
    dataDir: o.experimentsDataDir,
  });

  const dispatchWindow = aow.checkDispatchWindow({ now: nowIso, country });
  const actionRows = Array.isArray(o.actionRows)
    ? o.actionRows
    : readActionLog(o.actionsFilePath || actionsFilePath(o.dataDir));
  const weeklyUsed = countWeeklyActionsByChannel(actionRows, nowMs);
  const donePackIds = new Set(
    actionRows
      .filter((r) => r.mode === 'dispatched_approved' || r.mode === 'prepared_awaiting_approval')
      .map((r) => r.packId)
  );

  // Merge WP-098 recommendation priorities with Finch-approved WP-103 multipliers.
  const recByChannel = {};
  const rankedChannels = report.recommendations.map((rec) => {
    const expMult = modifiers.channelMultipliers[rec.channel] || 1.0;
    const effectivePriority = Math.round(Math.min(2.0, rec.priorityScore * expMult) * 10000) / 10000;
    const cap = weeklyCapForRecommendation(rec);
    const used = weeklyUsed[rec.channel] || 0;
    const entry = {
      channel: rec.channel,
      action: rec.action,
      basePriority: rec.priorityScore,
      experimentMultiplier: expMult,
      effectivePriority,
      weeklyCap: cap,
      weeklyUsed: used,
      weeklyRemaining: Math.max(0, cap - used),
      rationale: rec.rationale,
    };
    recByChannel[rec.channel] = entry;
    return entry;
  }).sort((a, b) => b.effectivePriority - a.effectivePriority || a.channel.localeCompare(b.channel));

  // WP-163 (Atlas F-3): the per-service work queue is consumed from
  // THIS cycle's WP-162 ranked plan; the same plan also governs the
  // pack candidates below — a channel the plan has killed for a
  // service (kill threshold crossed) never executes for that service.
  const serviceWork = buildServiceWorkQueue(report, recByChannel);
  const planByService = new Map();
  const rankedPlans = report.rankedServicePlans && Array.isArray(report.rankedServicePlans.plans)
    ? report.rankedServicePlans.plans : [];
  for (const plan of rankedPlans) {
    if (!plan || !plan.serviceId) continue;
    const killedChannels = new Set(
      (Array.isArray(plan.rankedChannels) ? plan.rankedChannels : [])
        .filter((c) => c && c.killThresholdCrossed === true)
        .map((c) => c.mllChannel)
    );
    planByService.set(plan.serviceId, { topChannel: plan.topChannel || null, killedChannels });
  }

  const packItems = Array.isArray(o.packItems) ? o.packItems : loadApprovedPackItems(o);
  const blocked = [];
  const candidates = [];

  for (const item of packItems) {
    if (donePackIds.has(item.packId) && !o.allowRepeatPacks) {
      blocked.push({ packId: item.packId, channel: item.channel, reason: 'already_queued_or_dispatched' });
      continue;
    }
    // WP-111(b): permanent exclusions apply on EVERY channel, not just email.
    const excl = aow.isPermanentlyExcluded({
      email: item.targetEmail || item.email,
      domain: item.targetDomain || item.domain,
      name: item.targetRecipient || item.name || item.company,
    }, o.extraExclusions);
    if (excl.excluded) {
      blocked.push({ packId: item.packId, channel: item.channel, reason: excl.reason });
      continue;
    }
    if (modifiers.blockedPatterns.includes(item.actionPattern)) {
      blocked.push({ packId: item.packId, channel: item.channel, reason: `wp103_dropped_pattern:${item.actionPattern}` });
      continue;
    }
    if (item.channel === 'outreach_email' && !dispatchWindow.open) {
      blocked.push({ packId: item.packId, channel: item.channel, reason: dispatchWindow.reason });
      continue;
    }
    // WP-163 (Atlas F-3): per-service atlas compliance & plan-version guards.
    let atlas = null;
    try { atlas = require('../../src/commerce/service-client-atlas'); } catch (_) {}
    const itemServiceId = item.serviceId || item.sku || null;
    const atlasRow = (atlas && itemServiceId) ? atlas.getAtlasRow(itemServiceId) : null;
    const itemGeo = String(item.country || item.geo || country || '').trim().toUpperCase();
    if (atlas && item.atlasPlanVersion && item.atlasPlanVersion !== atlas.ATLAS_VERSION) {
      blocked.push({ packId: item.packId, channel: item.channel, serviceId: itemServiceId, reason: 'superseded_atlas_plan_version' });
      continue;
    }
    if (item.channel === 'outreach_email' && atlas && atlas.NO_COLD_OUTREACH_COUNTRIES.includes(itemGeo)) {
      blocked.push({ packId: item.packId, channel: item.channel, serviceId: itemServiceId, reason: 'cn_pipl_no_cold_outreach' });
      continue;
    }
    if (item.channel === 'outreach_email' && atlasRow && !atlasRow.coldOutreachAllowed) {
      blocked.push({ packId: item.packId, channel: item.channel, serviceId: itemServiceId, reason: 'atlas_cold_outreach_disallowed' });
      continue;
    }
    const svcPlan = itemServiceId ? planByService.get(itemServiceId) : null;
    if (svcPlan && svcPlan.killedChannels.has(item.channel)) {
      blocked.push({ packId: item.packId, channel: item.channel, serviceId: itemServiceId, reason: 'plan_channel_kill_threshold_crossed' });
      continue;
    }
    const chInfo = recByChannel[item.channel];
    if (!chInfo) {
      blocked.push({ packId: item.packId, channel: item.channel, reason: 'missing_mll_intent_row' });
      continue;
    }
    if (chInfo.weeklyRemaining <= 0) {
      blocked.push({
        packId: item.packId,
        channel: item.channel,
        reason: chInfo.weeklyCap === 0 ? `channel_paused:${chInfo.action}` : 'weekly_allocation_cap_reached',
      });
      continue;
    }
    candidates.push({
      ...item,
      atlasRow,
      planTopChannel: svcPlan ? svcPlan.topChannel : null,
      atlasPlanVersion: atlas ? atlas.ATLAS_VERSION : null,
      effectivePriority: chInfo.effectivePriority,
      channelAction: chInfo.action,
      weeklyCap: chInfo.weeklyCap,
      weeklyRemaining: chInfo.weeklyRemaining,
      autoPublishAllowed: canAutoPublishChannel(item.channel, env),
    });
  }

  candidates.sort((a, b) => b.effectivePriority - a.effectivePriority || a.packId.localeCompare(b.packId));

  // Enforce per-channel cap and global per-cycle limit (default 3).
  const maxActions = Math.max(1, Math.min(20, Math.floor(Number(o.maxActions) || 3)));
  const allocatedThisCycle = {};
  const planned = [];

  for (const cand of candidates) {
    if (planned.length >= maxActions) break;
    const chInfo = recByChannel[cand.channel];
    const usedCycle = allocatedThisCycle[cand.channel] || 0;
    if (usedCycle >= chInfo.weeklyRemaining) {
      blocked.push({ packId: cand.packId, channel: cand.channel, reason: 'weekly_allocation_cap_reached' });
      continue;
    }
    allocatedThisCycle[cand.channel] = usedCycle + 1;
    const mode = cand.autoPublishAllowed ? 'dispatched_approved' : 'prepared_awaiting_approval';
    const actionId = 'daq_' + crypto.createHash('sha256')
      .update(`${cand.channel}:${cand.packId}:${nowIso.slice(0, 10)}`)
      .digest('hex')
      .slice(0, 16);

    planned.push({
      actionId,
      at: nowIso,
      packId: cand.packId,
      channel: cand.channel,
      sourcePack: cand.sourcePack,
      title: cand.title,
      sku: cand.sku,
      serviceId: cand.serviceId || cand.sku || null,
      atlasPlanVersion: cand.atlasPlanVersion || null,
      planTopChannel: cand.planTopChannel || null,
      atlasReadiness: cand.atlasRow ? cand.atlasRow.readiness : null,
      atlasChannels: cand.atlasRow ? cand.atlasRow.channels : null,
      targetUrl: cand.targetUrl,
      targetEmail: cand.targetEmail || cand.email || null,
      targetDomain: cand.targetDomain || cand.domain || null,
      targetRecipient: cand.targetRecipient || cand.name || cand.company || null,
      externalDraftId: cand.externalDraftId,
      actionPattern: cand.actionPattern,
      effectivePriority: cand.effectivePriority,
      weeklyCap: chInfo.weeklyCap,
      mllIntentRow: {
        channel: chInfo.channel,
        action: chInfo.action,
        basePriority: chInfo.basePriority,
        weeklyCap: chInfo.weeklyCap,
      },
      mode,
      autoPublished: false, // External connector publishing stays owned by Finch/owner.
      requiresOwnerApproval: !cand.autoPublishAllowed,
      canonicalCounts: CANONICAL_COUNTS,
    });
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    workPlanItem: 'WP-102',
    generatedAt: nowIso,
    skipped: false,
    reason: null,
    canonicalCounts: CANONICAL_COUNTS,
    standingApprovalGranted: isStandingApprovalGranted(env),
    dispatchWindow,
    experimentModifiers: {
      adoptedIds: modifiers.adoptedIds,
      droppedIds: modifiers.droppedIds,
      blockedPatterns: modifiers.blockedPatterns,
      channelMultipliers: modifiers.channelMultipliers,
    },
    rankedChannels,
    planned,
    blocked,
    serviceWorkQueue: serviceWork.queue,
    serviceWorkBlocked: serviceWork.blocked,
    rankedPlanArtifact: RANKED_PLAN_ARTIFACT,
    rankedPlanVersion: serviceWork.atlasVersion,
    honesty: {
      zeroFabricatedMetrics: true,
      autoPublishesWithoutApproval: false,
      respectsHolidayGuard: true,
      worldFirstClaimed: false,
    },
  };
}

/**
 * WP-111 executor guard: an action without a valid MLL intent row, or aimed
 * at a permanently excluded recipient, or violating the kill switch/holiday
 * window NEVER reaches the executor or writes to disk.
 */
function executeActionSafely(act, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const env = o.env || process.env;
  if (autonomyKillSwitch(env)) return { executed: false, reason: 'autonomy_kill_switch' };
  if (!act || typeof act !== 'object') return { executed: false, reason: 'invalid_action' };
  if (!act.mllIntentRow || typeof act.mllIntentRow !== 'object' || act.mllIntentRow.channel !== act.channel || Number(act.mllIntentRow.weeklyCap) <= 0) {
    return { executed: false, reason: 'missing_mll_intent_row' };
  }
  const excl = aow.isPermanentlyExcluded({
    email: act.targetEmail || act.email,
    domain: act.targetDomain || act.domain,
    name: act.targetRecipient || act.name || act.company,
  }, o.extraExclusions);
  if (excl.excluded) return { executed: false, reason: excl.reason };
  if (act.channel === 'outreach_email') {
    const win = aow.checkDispatchWindow({ now: o.now || act.at || new Date().toISOString(), country: o.country || 'RO' });
    if (!win.open) return { executed: false, reason: win.reason };
  }

  const actionsPath = o.actionsFilePath || actionsFilePath(o.dataDir);
  const ledgerPath = o.ledgerFilePath || mll.ledgerFilePath(o.ledgerDataDir);
  appendActionLog(act, actionsPath);

  const isPrep = act.mode !== 'dispatched_approved';
  const ledgerRes = mll.recordEvent({
    at: act.at,
    channel: act.channel,
    type: 'agent_event',
    campaignId: isPrep ? 'wp102_queue_prep' : 'wp102_da_queue',
    serviceId: act.sku || null,
    sourceRef: `wp102:${act.actionId}:${act.packId}:${act.mode}`,
    dedupKey: `wp102:${act.actionId}`,
    basis: 'observed_event',
  }, { filePath: ledgerPath, deduplicate: true });

  return { executed: true, reason: null, ledgerRecorded: ledgerRes.recorded };
}

/**
 * Executes one distribution-autopilot cycle.
 * In dry-run mode (default false in tick, true in HTTP GET previews) no files
 * are written. Every queued action is recorded to actions.jsonl, and every
 * attribution event is written idempotently back into MLL/1.0 (WP-098) under
 * `campaignId: 'wp102_queue_prep'` (or `'wp102_da_queue'` when approved).
 */
function runDue(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const plan = buildDistributionPlan(o);
  if (plan.skipped || o.dryRun) {
    return { ...plan, dryRun: Boolean(o.dryRun), executed: 0, ledgerLogged: 0 };
  }

  const actionsPath = o.actionsFilePath || actionsFilePath(o.dataDir);
  const ledgerPath = o.ledgerFilePath || mll.ledgerFilePath(o.ledgerDataDir);
  let executed = 0;
  let ledgerLogged = 0;
  const recordedActions = [];

  for (const act of plan.planned) {
    const res = executeActionSafely(act, { ...o, actionsFilePath: actionsPath, ledgerFilePath: ledgerPath });
    if (!res.executed) {
      plan.blocked.push({ packId: act.packId, channel: act.channel, reason: res.reason });
      continue;
    }
    executed += 1;
    recordedActions.push(act);
    if (res.ledgerRecorded) ledgerLogged += 1;
  }

  return {
    ...plan,
    dryRun: false,
    executed,
    ledgerLogged,
    recordedActions,
    actionsPath,
    ledgerPath,
  };
}

function getStatus(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const actions = readActionLog(o.actionsFilePath || actionsFilePath(o.dataDir));
  const nowMs = o.now ? Date.parse(o.now) : Date.now();
  return {
    ok: true,
    protocol: PROTOCOL,
    workPlanItem: 'WP-102',
    killSwitchActive: autonomyKillSwitch(o.env || process.env),
    standingApprovalGranted: isStandingApprovalGranted(o.env || process.env),
    totalRecordedActions: actions.length,
    weeklyUsedByChannel: countWeeklyActionsByChannel(actions, nowMs),
    canonicalCounts: CANONICAL_COUNTS,
    honesty: {
      zeroFabricatedMetrics: true,
      autoPublishesWithoutApproval: false,
      respectsHolidayGuard: true,
      worldFirstClaimed: false,
    },
  };
}

async function getStatusAsync(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const actions = await readActionLogAsync(o.actionsFilePath || actionsFilePath(o.dataDir));
  const nowMs = o.now ? Date.parse(o.now) : Date.now();
  return {
    ok: true,
    protocol: PROTOCOL,
    workPlanItem: 'WP-102',
    killSwitchActive: autonomyKillSwitch(o.env || process.env),
    standingApprovalGranted: isStandingApprovalGranted(o.env || process.env),
    totalRecordedActions: actions.length,
    weeklyUsedByChannel: countWeeklyActionsByChannel(actions, nowMs),
    canonicalCounts: CANONICAL_COUNTS,
    honesty: {
      zeroFabricatedMetrics: true,
      autoPublishesWithoutApproval: false,
      respectsHolidayGuard: true,
      worldFirstClaimed: false,
    },
  };
}

module.exports = {
  PROTOCOL,
  RANKED_PLAN_ARTIFACT,
  buildServiceWorkQueue,
  SECURITY_KIT_IDS,
  CANONICAL_COUNTS,
  WEEKLY_CAP_BY_ACTION,
  computeCanonicalCounts,
  actionsFilePath,
  isStandingApprovalGranted,
  canAutoPublishChannel,
  weeklyCapForRecommendation,
  parseMarketplacePack,
  parseSocialDraftPack,
  loadApprovedPackItems,
  readActionLog,
  readActionLogAsync,
  buildEffectiveLedgerEvents,
  buildDistributionPlan,
  executeActionSafely,
  runDue,
  getStatus,
  getStatusAsync,
};
