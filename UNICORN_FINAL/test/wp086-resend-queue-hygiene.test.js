'use strict';

// WP-086: Resend retry-queue hygiene (TTL, max-attempts, non-tx cap so internal
// alerts never starve customer transactional mail).
// WP-087: resident-bridge heartbeat_stale threshold matches the 1h cache + 30m grace.
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-wp086-'));
process.env.ZEUS_STATE_DIR = tmp;
process.env.RESEND_API_KEY = 'fixture-resend-key';
process.env.RESEND_DAILY_LIMIT = '1';
process.env.RESEND_TRANSACTIONAL_RESERVE = '1';
for (const k of ['BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MAILERSEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) {
  delete process.env[k];
}

const mail = require('../src/commerce/transactional-email');
const { createBridge } = require('../src/autonomy/resident-bridge');

function jsonRes(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

(async () => {
  mail._setDeps({
    httpsJson: async () => ({ ok: false, status: 429, body: { message: 'daily quota exceeded' } }),
    alertOwner: () => {},
  });

  // Seed queue with stale non-tx (>24h), exhausted non-tx (attempts >= 3),
  // 60 fresh non-tx (exceeds 50 cap), and 1 fresh transactional customer email.
  const queueFile = path.join(tmp, 'email', 'resend-retry-queue.json');
  fs.mkdirSync(path.dirname(queueFile), { recursive: true });
  const now = Date.now();
  const seeded = [
    { id: 'old-nontx', category: 'non_transactional', to: 'owner@example.com', subject: 'old', text: 'x', attempts: 0, queuedAt: new Date(now - 26 * 3600 * 1000).toISOString() },
    { id: 'max-nontx', category: 'non_transactional', to: 'owner@example.com', subject: 'max', text: 'x', attempts: 3, queuedAt: new Date(now).toISOString() },
    { id: 'tx-buyer', category: 'transactional', to: 'buyer@example.com', subject: 'receipt', text: 'x', attempts: 0, queuedAt: new Date(now - 48 * 3600 * 1000).toISOString() },
  ];
  for (let i = 0; i < 60; i += 1) {
    seeded.push({
      id: 'fresh-nontx-' + i,
      category: 'non_transactional',
      to: 'owner@example.com',
      subject: 'alert-' + i,
      text: 'x',
      attempts: 0,
      queuedAt: new Date(now).toISOString(),
    });
  }
  fs.writeFileSync(queueFile, JSON.stringify(seeded, null, 2));

  // Exhaust quota directly via explicit drain first (deterministic before sendRaw's
  // opportunistic drain), then verify final queue contents.
  const drain = await mail.processEmailRetryQueue();
  const after = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
  assert.ok(drain.pruned >= 12, `expected stale/exhausted/excess non-tx pruned, got ${drain.pruned}`);
  assert.ok(!after.some((i) => i.id === 'old-nontx'), 'stale non-tx (>24h) must be pruned');
  assert.ok(!after.some((i) => i.id === 'max-nontx'), 'exhausted non-tx (attempts>=3) must be pruned');
  assert.ok(after.some((i) => i.id === 'tx-buyer'), 'customer transactional email must survive pruning');
  assert.ok(after.filter((i) => i.category === 'non_transactional').length <= 50, 'non-tx queue capped at 50');

  // WP-087: resident-bridge heartbeat_stale window (45m OK, 95m stale)
  const bridgeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-wp087-'));
  let hbAgeMin = 45;
  const nowMs = Date.parse('2026-12-28T12:00:00Z');
  const bridge = createBridge({
    dir: bridgeDir,
    baseUrl: 'https://fixture.invalid',
    now: () => nowMs,
    tickDirs: {},
    tickLogs: {},
    env: {},
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.endsWith('/api/health')) return jsonRes(200, { ok: true, buildSha: 'sha-1' });
      if (u.endsWith('/api/autonomy/dashboard')) return jsonRes(200, { revenue: { ordersPaid: 0 } });
      if (u.endsWith('/api/autonomy/guardian/status')) return jsonRes(200, { status: 'ok', rulesFired: [] });
      if (u.endsWith('/api/autonomy/heartbeat')) {
        return jsonRes(200, { attestedAt: new Date(nowMs - hbAgeMin * 60 * 1000).toISOString() });
      }
      if (u.endsWith('/llms.txt')) return jsonRes(200, 'ZeusAI');
      return jsonRes(404, {});
    },
  });

  const p1 = await bridge.pollOnce();
  assert.ok(!p1.events.some((e) => e.type === 'heartbeat_stale'), '45m cached heartbeat must NOT trigger heartbeat_stale');

  hbAgeMin = 95;
  const p2 = await bridge.pollOnce();
  assert.ok(p2.events.some((e) => e.type === 'heartbeat_stale'), '95m heartbeat MUST trigger heartbeat_stale');

  console.log('wp086-wp087 ops hardening OK: queue hygiene + heartbeat cache window verified');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
