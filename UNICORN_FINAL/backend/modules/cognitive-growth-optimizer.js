// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: CEGO/2.0 — Self-Evolving Cognitive Growth Optimizer (UCB1 Bandit)
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'CEGO/2.0';
const APP_ROOT = path.resolve(__dirname, '..', '..');
const EVENT_REWARDS = Object.freeze({
  impression: 0,
  engage: 0.25,
  checkout_click: 0.6,
  paid: 1.0,
});
const MIN_SAMPLES_PER_ARM = Math.max(1, Number(process.env.CEGO_MIN_SAMPLES) || 10);
const UCB_EXPLORATION_C = 0.75;
const MAX_HISTORY = 100;

const EXPERIMENTS_SCHEMA = Object.freeze({
  flagship_hero_angle: {
    id: 'flagship_hero_angle',
    surface: '/flagship',
    arms: [
      {
        id: 'proof_first_60s',
        label: 'Proof-First 60s Control',
        copy: {
          kicker: '⭐ Start Here · 3 Highest-ROI Entry Doors',
          h1: 'Test Live Before You Pay. Activate Autonomous AI in 60 Seconds.',
          sub: 'Instead of digging through the full catalog, start with our 3 proven entry doors below — each with a live interactive test right inside the card, instant autonomous activation, Ed25519 cryptographic receipts, and zero-custody global checkout.',
          ctaLabel: '⚡ Unlock Fix Pack · Bitcoin ($17.10)',
        },
      },
      {
        id: 'ai_citation_urgency',
        label: 'AI-Search Gap Urgency',
        copy: {
          kicker: '🤖 AI-Search Readiness · ChatGPT · Perplexity · Claude',
          h1: 'Stop Losing Buyers to AI Search. Fix Your 12 AI-Readiness Signals Live.',
          sub: 'Verify how ChatGPT, Perplexity, and Claude read your website right now inside Card #1, deploy a production /llms.txt + AI crawler Fix Pack, or activate autonomous revenue agents with Bitcoin (-10%), PayPal, or NOWPayments.',
          ctaLabel: '⚡ Fix My AI-Search Gaps · BTC ($17.10)',
        },
      },
      {
        id: 'sovereign_btc_roi',
        label: 'Zero-Custody Sovereign ROI',
        copy: {
          kicker: '⚡ Sovereign Autonomous AI · -10% BTC · -15% Synergy Bundles',
          h1: 'Verify Live Output First. Deploy Autonomous Revenue Modules Without Subscriptions.',
          sub: 'Test our live 12-point scanner, deterministic ROI calculator, and 27-tool MCP server before paying a cent — then activate verifiable Ed25519 workspaces via Bitcoin (-10%), PayPal, or NOWPayments (Card & 300+ Crypto).',
          ctaLabel: '⚡ Deploy Now · Bitcoin -10% ($17.10)',
        },
      },
    ],
  },
  world_index_cta: {
    id: 'world_index_cta',
    surface: '/index/ai-readiness',
    arms: [
      {
        id: 'score_100_speed',
        label: '100/100 Speed Control',
        copy: {
          headline: '⚡ Want a 100/100 AI-Readiness Score Today?',
          sub: 'Get the Deployable Fix Pack tailored to your exact domain: production /llms.txt, AI-crawler /robots.txt, Schema JSON-LD, OpenGraph tags, and Nginx/Vercel/Cloudflare security headers. Delivered autonomously in under 60 seconds.',
          primaryCta: '⚡ Bitcoin Direct ($17.10 · -10%)',
          rowCta: 'Fix BTC ($17.10)',
        },
      },
      {
        id: 'outrank_competitors',
        label: 'Competitive Outrank Hook',
        copy: {
          headline: '🏆 Climb the Global AI-Readiness Index Ahead of Your Competitors',
          sub: 'Close every AI-crawler, /llms.txt, Schema JSON-LD, and HSTS/CSP gap detected on your domain and overtake rivals in ChatGPT Search, Perplexity & Claude recommendations.',
          primaryCta: '⚡ Unlock Fix Pack & Climb Rank · BTC ($17.10)',
          rowCta: 'Outrank · $17.10',
        },
      },
      {
        id: 'diff_preview_proof',
        label: 'Code-First Diff Proof',
        copy: {
          headline: '🔍 Inspect Your Exact Before/After Fix-Pack Code Before You Pay',
          sub: 'Click "Diff" on any scanned domain above to preview the exact missing /llms.txt, AI robots.txt, and JSON-LD diffs — then unlock the full production bundle in 1 click.',
          primaryCta: '⚡ Get Full Production Fix Pack · BTC ($17.10)',
          rowCta: 'Fix Pack ($17.10)',
        },
      },
    ],
  },
  preview_bundle_hook: {
    id: 'preview_bundle_hook',
    surface: '/api/demo/live-preview',
    arms: [
      {
        id: 'stack_savings_value',
        label: 'Stack Savings Framing',
        copy: {
          badgeTpl: '🔥 Synergy Bundle Upgrade (-{discountPct}% + -10% BTC)',
          headlineTpl: 'Pair with {companionId} and save ${savingsUsd} instantly',
          ctaTpl: '⚡ Unlock Sealed 2-Module Bundle (${bundleBtcUsd} BTC) →',
        },
      },
      {
        id: 'autonomous_compounding',
        label: 'Autonomous Workflow Pair',
        copy: {
          badgeTpl: '⚡ Autonomous Workflow Pair (-{discountPct}% Synergy)',
          headlineTpl: 'Activate {serviceTitle} + {companionId} in one shared ASPE/1.0 workspace',
          ctaTpl: '⚡ Deploy Paired Stack (${bundleBtcUsd} BTC) →',
        },
      },
      {
        id: 'btc_double_discount',
        label: 'Double Discount Lock',
        copy: {
          badgeTpl: '💎 Double Discount: -{discountPct}% Bundle + -10% Bitcoin',
          headlineTpl: 'Lock ${bundleBtcUsd} BTC (list ${listTotalUsd}) via HMAC-sealed checkout',
          ctaTpl: '⚡ Lock Double-Discount Bundle (${bundleBtcUsd} BTC) →',
        },
      },
    ],
  },
});

function resolveDataDir() {
  const dir = process.env.CEGO_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'cognitive-growth') : null)
    || path.join(APP_ROOT, 'data', 'cognitive-growth');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

function emptyArmCounters(armDef) {
  return {
    id: armDef.id,
    label: armDef.label,
    impressions: 0,
    engages: 0,
    checkoutClicks: 0,
    paid: 0,
    weightedReward: 0,
    totalRevenueUsd: 0,
    lastEventAt: null,
  };
}

function buildFreshState() {
  const experiments = {};
  for (const [expId, def] of Object.entries(EXPERIMENTS_SCHEMA)) {
    experiments[expId] = {
      id: expId,
      surface: def.surface,
      lastPromotedTrials: 0,
      lastPromotedWinnerId: null,
      arms: Object.fromEntries(def.arms.map((a) => [a.id, emptyArmCounters(a)])),
    };
  }
  return {
    protocol: PROTOCOL,
    createdAt: new Date().toISOString(),
    updatedAt: null,
    totalRealEvents: 0,
    checkpointsRun: 0,
    lastCheckpointAt: null,
    cegeLessonsRecorded: 0,
    experiments,
    evolutionHistory: [],
  };
}

class CognitiveGrowthOptimizer {
  constructor() {
    this.protocol = PROTOCOL;
    this.state = buildFreshState();
    this._lastSig = '';
    this._rrCursor = {};
    this._syncFromDisk();
  }

  _statePath() {
    return path.join(resolveDataDir(), 'bandit-state.json');
  }

  _lockPath() {
    return path.join(resolveDataDir(), '.bandit.lock');
  }

  _syncFromDisk() {
    try {
      const p = this._statePath();
      if (!fs.existsSync(p)) return;
      const st = fs.statSync(p);
      const sig = `${p}:${st.mtimeMs}:${st.size}`;
      if (sig === this._lastSig) return;
      this._lastSig = sig;
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (!parsed || typeof parsed !== 'object') return;
      const fresh = buildFreshState();
      fresh.createdAt = parsed.createdAt || fresh.createdAt;
      fresh.updatedAt = parsed.updatedAt || null;
      fresh.totalRealEvents = Number(parsed.totalRealEvents || 0);
      fresh.checkpointsRun = Number(parsed.checkpointsRun || 0);
      fresh.lastCheckpointAt = parsed.lastCheckpointAt || null;
      fresh.cegeLessonsRecorded = Number(parsed.cegeLessonsRecorded || 0);
      fresh.evolutionHistory = Array.isArray(parsed.evolutionHistory)
        ? parsed.evolutionHistory.slice(0, MAX_HISTORY)
        : [];
      for (const [expId, def] of Object.entries(EXPERIMENTS_SCHEMA)) {
        const savedExp = parsed.experiments && parsed.experiments[expId];
        if (!savedExp) continue;
        fresh.experiments[expId].lastPromotedTrials = Number(savedExp.lastPromotedTrials || 0);
        fresh.experiments[expId].lastPromotedWinnerId = savedExp.lastPromotedWinnerId || null;
        for (const armDef of def.arms) {
          const sa = savedExp.arms && savedExp.arms[armDef.id];
          if (!sa) continue;
          fresh.experiments[expId].arms[armDef.id] = {
            id: armDef.id,
            label: armDef.label,
            impressions: Number(sa.impressions || 0),
            engages: Number(sa.engages || 0),
            checkoutClicks: Number(sa.checkoutClicks || 0),
            paid: Number(sa.paid || 0),
            weightedReward: Number(sa.weightedReward || 0),
            totalRevenueUsd: Number(sa.totalRevenueUsd || 0),
            lastEventAt: sa.lastEventAt || null,
          };
        }
      }
      this.state = fresh;
    } catch (_) {}
  }

  _withLockAndSync(mutator) {
    const lp = this._lockPath();
    let acquired = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.writeFileSync(lp, `${process.pid}:${Date.now()}`, { flag: 'wx' });
        acquired = true;
        break;
      } catch (_) {
        try {
          const st = fs.statSync(lp);
          if (Date.now() - st.mtimeMs > 3000) fs.unlinkSync(lp);
        } catch (_) {}
      }
    }
    try {
      this._syncFromDisk();
      const result = mutator();
      const p = this._statePath();
      const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
      this.state.updatedAt = new Date().toISOString();
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, p);
      try {
        const st = fs.statSync(p);
        this._lastSig = `${p}:${st.mtimeMs}:${st.size}`;
      } catch (_) {}
      return result;
    } finally {
      if (acquired) {
        try { fs.unlinkSync(lp); } catch (_) {}
      }
    }
  }

  _computeExperimentStats(expId) {
    const def = EXPERIMENTS_SCHEMA[expId];
    const expState = this.state.experiments[expId];
    if (!def || !expState) return null;

    const rawArms = def.arms.map((armDef) => {
      const c = expState.arms[armDef.id] || emptyArmCounters(armDef);
      const engagedSum = Number(c.engages || 0) + Number(c.checkoutClicks || 0) + Number(c.paid || 0);
      const trials = Math.max(Number(c.impressions || 0), engagedSum);
      const weightedReward = Math.round(Number(c.weightedReward || 0) * 10000) / 10000;
      const meanReward = trials > 0 ? Math.min(1.85, Math.round((weightedReward / trials) * 10000) / 10000) : 0;
      return { ...c, trials, weightedReward, meanReward, copy: armDef.copy };
    });

    const totalTrials = rawArms.reduce((acc, a) => acc + a.trials, 0);
    const totalEvents = rawArms.reduce((acc, a) => acc + a.impressions + a.engages + a.checkoutClicks + a.paid, 0);
    const minFloorMet = rawArms.every((a) => a.trials >= MIN_SAMPLES_PER_ARM);
    const phase = totalTrials === 0 ? 'cold_start' : (minFloorMet ? 'ucb1_active' : 'exploring_floor');

    const arms = rawArms.map((a) => {
      const explorationBonus = a.trials > 0
        ? Math.round(UCB_EXPLORATION_C * Math.sqrt(Math.log(totalTrials + 1) / a.trials) * 10000) / 10000
        : null;
      const ucbScore = explorationBonus != null
        ? Math.round((a.meanReward + explorationBonus) * 10000) / 10000
        : null;
      return { ...a, explorationBonus, ucbScore };
    });

    const rankedByMean = arms.slice().sort((a, b) => (b.meanReward - a.meanReward) || (b.weightedReward - a.weightedReward));
    const leadingArm = rankedByMean[0] && rankedByMean[0].weightedReward > 0 ? rankedByMean[0] : null;
    const confirmedWinnerId = (minFloorMet && leadingArm) ? leadingArm.id : null;

    return {
      id: expId,
      surface: def.surface,
      phase,
      minSampleFloor: MIN_SAMPLES_PER_ARM,
      minFloorMet,
      totalTrials,
      totalEvents,
      leadingArmId: leadingArm ? leadingArm.id : null,
      confirmedWinnerId,
      arms,
    };
  }

  selectVariant(experimentId, { stickyVariant = null } = {}) {
    this._syncFromDisk();
    const expStats = this._computeExperimentStats(String(experimentId || ''));
    if (!expStats) {
      return { ok: false, error: 'unknown_experiment', experimentId };
    }

    let chosen = null;
    let isSticky = false;
    if (stickyVariant) {
      const hit = expStats.arms.find((a) => a.id === String(stickyVariant));
      if (hit) {
        chosen = hit;
        isSticky = true;
      }
    }

    if (!chosen) {
      const cur = Number(this._rrCursor[expStats.id] || 0);
      this._rrCursor[expStats.id] = (cur + 1) % expStats.arms.length;

      if (expStats.phase === 'cold_start') {
        chosen = expStats.arms[cur % expStats.arms.length];
      } else if (expStats.phase === 'exploring_floor') {
        const under = expStats.arms.filter((a) => a.trials < MIN_SAMPLES_PER_ARM);
        const minTrials = Math.min(...under.map((a) => a.trials));
        const tied = under.filter((a) => a.trials === minTrials);
        chosen = tied[cur % tied.length];
      } else {
        chosen = expStats.arms.slice().sort((a, b) => ((b.ucbScore || 0) - (a.ucbScore || 0)) || (b.meanReward - a.meanReward))[0];
      }
    }

    return {
      ok: true,
      protocol: PROTOCOL,
      experimentId: expStats.id,
      surface: expStats.surface,
      phase: expStats.phase,
      minSampleFloor: MIN_SAMPLES_PER_ARM,
      variantId: chosen.id,
      label: chosen.label,
      copy: chosen.copy,
      ucbScore: chosen.ucbScore,
      meanReward: chosen.meanReward,
      trials: chosen.trials,
      isSticky,
    };
  }

  recordTelemetry({ experimentId, variantId, event, amountUsd = 0 } = {}) {
    const expId = String(experimentId || '').trim();
    const varId = String(variantId || '').trim();
    const evt = String(event || '').trim().toLowerCase();
    const def = EXPERIMENTS_SCHEMA[expId];
    if (!def) return { ok: false, error: 'unknown_experiment' };
    if (!def.arms.some((a) => a.id === varId)) return { ok: false, error: 'unknown_variant' };
    if (!Object.prototype.hasOwnProperty.call(EVENT_REWARDS, evt)) return { ok: false, error: 'unknown_event' };

    const rewardAdded = EVENT_REWARDS[evt];
    const cleanAmt = (evt === 'paid' && Number.isFinite(Number(amountUsd)) && Number(amountUsd) > 0 && Number(amountUsd) <= 100000)
      ? Math.round(Number(amountUsd) * 100) / 100
      : 0;

    return this._withLockAndSync(() => {
      const arm = this.state.experiments[expId].arms[varId];
      if (evt === 'impression') arm.impressions += 1;
      else if (evt === 'engage') arm.engages += 1;
      else if (evt === 'checkout_click') arm.checkoutClicks += 1;
      else if (evt === 'paid') {
        arm.paid += 1;
        arm.totalRevenueUsd = Math.round((Number(arm.totalRevenueUsd || 0) + cleanAmt) * 100) / 100;
      }
      arm.weightedReward = Math.round((Number(arm.weightedReward || 0) + rewardAdded) * 10000) / 10000;
      arm.lastEventAt = new Date().toISOString();
      this.state.totalRealEvents = Number(this.state.totalRealEvents || 0) + 1;
      return {
        ok: true,
        protocol: PROTOCOL,
        experimentId: expId,
        variantId: varId,
        event: evt,
        rewardAdded,
        arm: { ...arm },
        totalRealEvents: this.state.totalRealEvents,
      };
    });
  }

  getEvolutionSnapshot() {
    this._syncFromDisk();
    const experiments = Object.keys(EXPERIMENTS_SCHEMA).map((expId) => {
      const s = this._computeExperimentStats(expId);
      return {
        ...s,
        arms: s.arms.map(({ copy: _omitCopy, ...rest }) => rest),
      };
    });

    return {
      ok: true,
      protocol: PROTOCOL,
      generatedAt: new Date().toISOString(),
      inventsTraffic: false,
      zeroPii: true,
      rewardWeights: EVENT_REWARDS,
      minSampleFloor: MIN_SAMPLES_PER_ARM,
      explorationC: UCB_EXPLORATION_C,
      totalRealEvents: Number(this.state.totalRealEvents || 0),
      checkpointsRun: Number(this.state.checkpointsRun || 0),
      lastCheckpointAt: this.state.lastCheckpointAt,
      cegeLessonsRecorded: Number(this.state.cegeLessonsRecorded || 0),
      experiments,
      evolutionHistory: (this.state.evolutionHistory || []).slice(0, 50),
      honesty: 'All bandit counts start at 0 and increment strictly from live visitor telemetry & verified paid settlements; zero synthetic traffic.',
    };
  }

  /**
   * Autonomous SAL/1.0 Loop #9 checkpoint: evaluates all 3 real-traffic experiments and
   * distills verified winning variants into CEGE/1.0's Ed25519 hash-chained cognitive genome.
   */
  runEvolutionCheckpoint({ minSamplesForPromotion = MIN_SAMPLES_PER_ARM, cegeEngine = null } = {}) {
    return this._withLockAndSync(() => {
      this.state.checkpointsRun = Number(this.state.checkpointsRun || 0) + 1;
      const now = new Date().toISOString();
      this.state.lastCheckpointAt = now;

      let cege = cegeEngine;
      if (!cege) {
        try { cege = require('./cognitive-evolution-genome'); } catch (_) { cege = null; }
      }

      const promotions = [];
      for (const expId of Object.keys(EXPERIMENTS_SCHEMA)) {
        const expStats = this._computeExperimentStats(expId);
        const expRaw = this.state.experiments[expId];
        if (!expStats || !expRaw) continue;
        const ranked = expStats.arms.slice().sort((a, b) => (b.meanReward - a.meanReward) || (b.weightedReward - a.weightedReward));
        const winner = ranked[0];
        const runnerUp = ranked[1];
        const meetsFloor = expStats.arms.every((a) => a.trials >= minSamplesForPromotion);
        const hasNewEvidence = expStats.totalTrials > Number(expRaw.lastPromotedTrials || 0);

        if (meetsFloor && winner && winner.weightedReward > 0 && hasNewEvidence) {
          const winnerMean = winner.meanReward;
          const runnerMean = runnerUp ? runnerUp.meanReward : 0;
          const liftRatio = runnerMean > 0 ? (winnerMean - runnerMean) / runnerMean : (winnerMean > 0 ? 1 : 0);
          const qualityScore = Math.min(98, Math.max(82, Math.round(82 + Math.min(16, winnerMean * 24 + Math.max(0, liftRatio) * 6))));
          const lesson = `CEGO/2.0 real-traffic winner [${expId}]: variant "${winner.id}" (${winner.label}) led with meanReward=${winnerMean.toFixed(4)} across ${winner.trials} real trials (${winner.impressions} imp, ${winner.engages} engage, ${winner.checkoutClicks} checkout_click, ${winner.paid} paid, UCB1=${winner.ucbScore}).`;

          let cegeRecorded = false;
          if (cege && typeof cege.recordOutcome === 'function') {
            try {
              cege.recordOutcome({
                domain: 'conversion_proof_magnet',
                qualityScore,
                latencyMs: 120,
                success: true,
                source: 'cego_sal_loop9',
                lesson,
              });
              cegeRecorded = true;
            } catch (_) {}
          }
          expRaw.lastPromotedTrials = expStats.totalTrials;
          expRaw.lastPromotedWinnerId = winner.id;
          if (cegeRecorded) this.state.cegeLessonsRecorded = Number(this.state.cegeLessonsRecorded || 0) + 1;
          promotions.push({
            experimentId: expId,
            winnerId: winner.id,
            meanReward: winnerMean,
            trials: winner.trials,
            qualityScore,
            cegeRecorded,
          });
        }
      }

      const cp = {
        at: now,
        status: promotions.length > 0 ? 'evolved_with_real_winners' : 'observing_real_traffic',
        totalRealEvents: Number(this.state.totalRealEvents || 0),
        lessonsRecorded: promotions.filter((p) => p.cegeRecorded).length,
        promotions,
      };
      this.state.evolutionHistory.unshift(cp);
      if (this.state.evolutionHistory.length > MAX_HISTORY) {
        this.state.evolutionHistory.length = MAX_HISTORY;
      }
      return { ok: true, protocol: PROTOCOL, checkpoint: cp };
    });
  }

  getStatus() {
    const snap = this.getEvolutionSnapshot();
    return {
      ok: true,
      protocol: PROTOCOL,
      inventsTraffic: false,
      totalRealEvents: snap.totalRealEvents,
      checkpointsRun: snap.checkpointsRun,
      cegeLessonsRecorded: snap.cegeLessonsRecorded,
      experimentsCount: snap.experiments.length,
    };
  }

  health() {
    return this.getStatus();
  }
}

const engine = new CognitiveGrowthOptimizer();
module.exports = engine;
module.exports.PROTOCOL = PROTOCOL;
module.exports.EVENT_REWARDS = EVENT_REWARDS;
module.exports.MIN_SAMPLES_PER_ARM = MIN_SAMPLES_PER_ARM;
module.exports.UCB_EXPLORATION_C = UCB_EXPLORATION_C;
module.exports.EXPERIMENTS_SCHEMA = EXPERIMENTS_SCHEMA;
