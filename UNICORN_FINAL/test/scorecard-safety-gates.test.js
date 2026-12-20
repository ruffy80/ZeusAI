'use strict';

// Scorecard criticals PR-1 (CI re-trigger after cancelled run): idempotent starters, fail-closed viralizer
// router, master kill switch, social auto-post default OFF, outbound
// default dry-run. Negative tests: no token/no env = no post.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';
delete process.env.ZEUS_SOCIAL_AUTO_POST;
delete process.env.OUTBOUND_LIVE;
delete process.env.AUTONOMY_KILL_SWITCH;
delete process.env.UNICORN_AUTONOMY;

const assert = require('assert');
const http = require('http');

const { autonomyKillSwitch, socialAutoPostEnabled } = require('../backend/modules/autonomy-kill-switch');
const viralizer = require('../backend/modules/socialMediaViralizer');
const taac = require('../backend/modules/total-autonomy-activation-continuum');
const aacos = require('../backend/modules/autonomy-action-continuum-os');
const vuk = require('../backend/modules/viral-unification-os');
const outbound = require('../backend/modules/marketing-innovations/outbound-publisher');

let passed = 0;
async function check(name, fn) {
  try { await fn(); console.log('  ✅ ' + name); passed += 1; }
  catch (e) { console.error('  ❌ ' + name + ': ' + (e && e.stack || e)); process.exit(1); }
}

function request(app, method, path) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const port = server.address().port;
      const req = http.request({ host: '127.0.0.1', port, method, path }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => { server.close(); resolve({ status: res.statusCode, body }); });
      });
      req.on('error', (e) => { server.close(); reject(e); });
      req.end();
    });
  });
}

(async () => {
  await check('kill switch helper: env matrix', () => {
    assert.equal(autonomyKillSwitch({}), false);
    assert.equal(autonomyKillSwitch({ AUTONOMY_KILL_SWITCH: '1' }), true);
    assert.equal(autonomyKillSwitch({ UNICORN_AUTONOMY: 'off' }), true);
    assert.equal(autonomyKillSwitch({ UNICORN_AUTONOMY: 'on' }), false);
    assert.equal(socialAutoPostEnabled({}), false, 'social default OFF');
    assert.equal(socialAutoPostEnabled({ ZEUS_SOCIAL_AUTO_POST: '1' }), true);
    assert.equal(socialAutoPostEnabled({ ZEUS_SOCIAL_AUTO_POST: '1', AUTONOMY_KILL_SWITCH: '1' }), false);
  });

  await check('no env = no post (even with force, without admin auth)', async () => {
    delete process.env.ZEUS_SOCIAL_AUTO_POST;
    const r = await viralizer.postToAllPlatforms({ force: true });
    assert.equal(r._gate.success, false);
    assert.equal(r._gate.reason, 'social_auto_post_disabled');
    const successes = Object.keys(r).filter((k) => r[k] && r[k].success);
    assert.equal(successes.length, 0);
    const thread = await viralizer.createCrossPlatformThread({ part1: 'x' });
    assert.equal(thread[0].success, false);
    assert.equal(thread[0].reason, 'social_auto_post_disabled');
  });

  await check('startAutoPosting blocked without opt-in, no cron stacked', () => {
    delete process.env.ZEUS_SOCIAL_AUTO_POST;
    const r = viralizer.startAutoPosting();
    assert.equal(r.started, false);
    assert.equal(r.reason, 'social_auto_post_disabled');
    assert.equal(viralizer._autoPostingCron, null);
  });

  await check('double start = one cron (idempotent starters)', () => {
    process.env.ZEUS_SOCIAL_AUTO_POST = '1';
    try {
      const first = viralizer.startAutoPosting();
      const cronRef = viralizer._autoPostingCron;
      const second = viralizer.startAutoPosting();
      assert.equal(first.started, true);
      assert.equal(second.alreadyStarted, true);
      assert.equal(viralizer._autoPostingCron, cronRef, 'same single cron job');
      if (cronRef && typeof cronRef.stop === 'function') cronRef.stop();
      const r1 = viralizer.startAutoReply();
      const r2 = viralizer.startAutoReply();
      assert.equal(r1.started, true); assert.equal(r2.alreadyStarted, true);
      const v1 = viralizer.startViralDetector();
      const v2 = viralizer.startViralDetector();
      assert.equal(v1.started, true); assert.equal(v2.alreadyStarted, true);
      const u1 = viralizer.startUGC();
      const u2 = viralizer.startUGCIncentivizer();
      assert.equal(u1.started, true); assert.equal(u2.alreadyStarted, true);
    } finally {
      delete process.env.ZEUS_SOCIAL_AUTO_POST;
      for (const t of [viralizer.autoReplyTimer, viralizer.viralTimer, viralizer.ugcTimer]) {
        if (t) clearInterval(t);
      }
    }
  });

  await check('router without auth middleware is fail-closed 503', async () => {
    const express = require('express');
    const app = express();
    app.use(express.json());
    app.use('/viral', viralizer.getRouter());
    const post = await request(app, 'POST', '/viral/post-now');
    assert.equal(post.status, 503);
    assert.match(post.body, /auth_middleware_required/);
    const cross = await request(app, 'POST', '/viral/cross-thread');
    assert.equal(cross.status, 503);
    const stats = await request(app, 'GET', '/viral/stats');
    assert.equal(stats.status, 503);
  });

  await check('router with auth middleware passes through to auth', async () => {
    const express = require('express');
    const app = express();
    app.use(express.json());
    app.use('/viral', viralizer.getRouter((req, res) => res.status(401).json({ ok: false })));
    const post = await request(app, 'POST', '/viral/post-now');
    assert.equal(post.status, 401);
  });

  await check('master kill switch respected by TAAC/AACOS/VUK/social/outbound', async () => {
    process.env.AUTONOMY_KILL_SWITCH = '1';
    process.env.ZEUS_SOCIAL_AUTO_POST = '1';
    process.env.OUTBOUND_LIVE = '1';
    try {
      assert.equal(taac.start().reason, 'autonomy_kill_switch');
      assert.equal((await taac.tick({ force: true })).reason, 'autonomy_kill_switch');
      assert.equal((await taac.armAll({})).reason, 'autonomy_kill_switch');
      assert.equal(aacos.start({ force: true }).reason, 'autonomy_kill_switch');
      assert.equal((await aacos.tick({ force: true })).reason, 'autonomy_kill_switch');
      const admit = vuk.admit({ channel: 'x', source: 'viralizer', force: true });
      assert.equal(admit.ok, false);
      assert.equal(admit.reason, 'autonomy_kill_switch');
      const post = await viralizer.postToAllPlatforms({ force: true, adminAuthorized: true });
      assert.equal(post._gate.reason, 'autonomy_kill_switch', 'kill switch blocks even admin force');
      const out = await outbound.publish({ platform: 'telegram', body: 'x' });
      assert.equal(out.ok, false);
      assert.equal(out.reason, 'autonomy_kill_switch');
      assert.equal(outbound.status().disabled, true);
      assert.equal(outbound.status().dryRun, true);
    } finally {
      delete process.env.AUTONOMY_KILL_SWITCH;
      delete process.env.ZEUS_SOCIAL_AUTO_POST;
      delete process.env.OUTBOUND_LIVE;
    }
  });

  await check('outbound default dry-run unless OUTBOUND_LIVE=1; DISABLED dynamic', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.OUTBOUND_LIVE;
    delete process.env.OUTBOUND_DRY_RUN;
    try {
      assert.equal(outbound.status().dryRun, true, 'default dry-run in production');
      assert.equal(outbound.status().live, false);
      process.env.OUTBOUND_LIVE = '1';
      assert.equal(outbound.status().dryRun, false, 'explicit OUTBOUND_LIVE=1 goes live');
      assert.equal(outbound.status().live, true);
      delete process.env.OUTBOUND_LIVE;
      process.env.MARKETING_OUTBOUND_DISABLED = '1';
      assert.equal(outbound.status().disabled, true, 'DISABLED read dynamically');
      const r = await outbound.publish({ platform: 'rss', body: 'x' });
      assert.equal(r.ok, false);
      assert.equal(r.reason, 'pack_disabled');
      delete process.env.MARKETING_OUTBOUND_DISABLED;
      assert.equal(outbound.status().disabled, false, 're-enable without reload');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      delete process.env.OUTBOUND_LIVE;
      delete process.env.MARKETING_OUTBOUND_DISABLED;
    }
  });

  console.log('\n✅ scorecard-safety-gates:', passed, 'tests passed');
  process.exit(0);
})();
