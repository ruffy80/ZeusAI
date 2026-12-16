'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('AVSE/1.0: covers all 6 product pillars with live data, UTM attribution & zero "0 paid humans" slop', () => {
  const dir = tmpDir('avse-pillars-');
  const stateFile = path.join(dir, 'avse-state.json');
  const avse = require('../backend/modules/autonomous-viral-strategy-os');

  const fakeAiwi = {
    getLeaderboard: () => ({
      entries: [
        { host: 'ebay.com', status: 'scanned', score: 17, hasLlmsTxt: false, aiBotsBlocked: ['gptbot'], hasJsonLd: false },
      ],
    }),
  };

  const seenPillars = new Set();
  for (const p of avse.PILLARS) {
    const post = avse.composeStrategicPost('telegram', { stateFile, pillar: p.id, aiwi: fakeAiwi });
    assert.equal(post.protocol, 'AVSE/1.0');
    assert.equal(post.pillar, p.id);
    assert.ok(post.url.includes('utm_source=telegram'));
    assert.ok(post.url.includes('utm_campaign=avse_' + p.id + '_'));
    assert.ok(!/0 paid humans/i.test(post.text), 'Must never emit old 0 paid humans slop');
    seenPillars.add(post.pillar);
  }
  assert.equal(seenPillars.size, 6);
});

test('AVSE/1.0: KPIOS closed-loop bandit shifts to highest-converting pillar automatically', () => {
  const dir = tmpDir('avse-bandit-');
  const stateFile = path.join(dir, 'avse-state.json');
  const kpiFile = path.join(dir, 'daily-kpi.json');
  const avse = require('../backend/modules/autonomous-viral-strategy-os');
  const kpiOs = require('../backend/modules/autonomous-kpi-os');
  kpiOs._resetCacheForTests();

  const nowMs = Date.now();
  const chromeUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36';

  // Seed 2 posts per pillar to exit cold start
  for (const p of avse.PILLARS) {
    avse.recordOutcome({ channel: 'telegram', pillar: p.id, angle: 'data_proof', success: true, text: 'p1 ' + p.id, nowMs: nowMs - 86400000 * 3 }, { stateFile });
    avse.recordOutcome({ channel: 'discord', pillar: p.id, angle: 'builder_utility', success: true, text: 'p2 ' + p.id, nowMs: nowMs - 86400000 * 2 }, { stateFile });
  }

  // Simulate real human visits + checkout + paid order attributed to verifiable_academy!
  kpiOs.recordVisit({ ip: '5.5.5.5', ua: chromeUa, path: '/academy', utmSource: 'x', utmCampaign: 'avse_verifiable_academy_data_proof', nowMs }, { kpiFile });
  kpiOs.recordCheckout({ ua: chromeUa, sku: 'academy:all-access', rail: 'card', source: 'x', utmCampaign: 'avse_verifiable_academy_data_proof', nowMs }, { kpiFile });
  kpiOs.recordPaidOrder({ sku: 'academy:all-access', rail: 'paddle', amountUsd: 49, source: 'x', utmCampaign: 'avse_verifiable_academy_data_proof', email: 'real@founder.io', nowMs }, { kpiFile });

  const kpiSnap = kpiOs.getWeeklySnapshot({ nowMs, kpiFile });
  assert.ok(kpiSnap.last30d.campaigns.avse_verifiable_academy_data_proof.paidOrders === 1);

  const chosen = avse.composeStrategicPost('x', { stateFile, kpiSnapshot: kpiSnap, random: () => 0.1 });
  assert.equal(chosen.pillar, 'verifiable_academy');
  assert.equal(chosen.selectionMode, 'kpi_exploit_winner');
  assert.ok(chosen.text.length <= 290, 'Short channel post stays within 290 chars');
});

test('AVSE/1.0: Anti-Suspension Quarantine pauses suspended/flagged/email-unverified channels & respects daily caps', () => {
  const dir = tmpDir('avse-quarantine-');
  const stateFile = path.join(dir, 'avse-state.json');
  const avse = require('../backend/modules/autonomous-viral-strategy-os');
  const nowMs = Date.now();

  // Mastodon suspended -> 72h quarantine
  avse.recordOutcome({ channel: 'mastodon', pillar: 'mcp_devtools', success: false, error: 'HTTP 403 Account suspended', nowMs }, { stateFile });
  const mGate = avse.canPostToChannel('mastodon', { stateFile, nowMs: nowMs + 60_000 });
  assert.equal(mGate.ok, false);
  assert.ok(mGate.reason.includes('account_suspended_or_flagged'));

  // Bluesky email unverified -> 48h quarantine
  avse.recordOutcome({ channel: 'bluesky', pillar: 'ai_readiness_index', success: false, error: 'Please verify email before posting', nowMs }, { stateFile });
  const bGate = avse.canPostToChannel('bluesky', { stateFile, nowMs: nowMs + 60_000 });
  assert.equal(bGate.ok, false);
  assert.ok(bGate.reason.includes('email_verification_required'));

  // Healthy channel still allowed, then gated by adaptive cadence after 1 post
  assert.equal(avse.canPostToChannel('telegram', { stateFile, nowMs }).ok, true);
  avse.recordOutcome({ channel: 'telegram', pillar: 'mcp_devtools', success: true, text: 'Fresh live post', nowMs }, { stateFile });
  const tWait = avse.canPostToChannel('telegram', { stateFile, nowMs: nowMs + 60_000 });
  assert.equal(tWait.ok, false);
  assert.equal(tWait.reason, 'adaptive_cadence_wait');

  // Jaccard similarity guard catches repetitive copy
  assert.ok(avse.jaccardSimilarity('Check ebay.com AI-readiness score 17/100 free', 'Check ebay.com AI-readiness score 17/100 free now') > 0.7);
  assert.ok(avse.jaccardSimilarity('DeFi AMM constant product math on Academy', '27 live MCP tools npm CLI for developers') < 0.2);

  // Ready-to-publish pack covers all 6 non-API platforms (incl. Facebook Page)
  const status = avse.getStrategyStatus({ stateFile, nowMs });
  assert.equal(status.ok, true);
  assert.equal(status.readyToPublishPack.length, 6);
  assert.ok(status.readyToPublishPack.some((p) => p.channel === 'facebook'));
  assert.equal(status.socialEcosystem.facebook, 'https://www.facebook.com/zeusaiunicorn');
  assert.ok(status.quarantinedChannels.mastodon);
  assert.ok(status.quarantinedChannels.bluesky);
});
