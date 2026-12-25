#!/usr/bin/env node
'use strict';

/**
 * Resident bridge daemon — BRIDGE/1.0, Phase 1 (read-only + alerting).
 *
 * Run as its OWN supervised process (separate PM2 app), never inside the
 * live backend/site apps:
 *   pm2 start scripts/resident-bridge.js --name zeus-resident-bridge
 *
 * Loop: poll every BRIDGE_POLL_MS (default 60s) via
 * src/autonomy/resident-bridge.js. Also serves the authenticated module
 * inbox on 127.0.0.1:BRIDGE_INBOX_PORT (default 4577) when
 * BRIDGE_INBOX_TOKEN is set: POST /inbox with header x-bridge-token and a
 * JSON body {source, type, severity, summary, evidence} appends the event
 * to the bridge inbox file, which the next poll drains into the queue.
 * Modules may also append the same JSON shape directly to
 * <RESIDENT_BRIDGE_DIR>/inbox.jsonl.
 *
 * The bridge writes ONLY inside its data dir. It respects the existing
 * autonomy kill-switch (ZEUS_AUTONOMY_PAUSED / pause flag file): while
 * paused, polls are skipped and nothing is written to the queue.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');

const bridge = require(path.join(__dirname, '..', 'src', 'autonomy', 'resident-bridge'));

const POLL_MS = Math.max(10_000, Number(process.env.BRIDGE_POLL_MS || 60_000) || 60_000);
const INBOX_PORT = Number(process.env.BRIDGE_INBOX_PORT || 4577);
const INBOX_TOKEN = process.env.BRIDGE_INBOX_TOKEN || '';

const instance = bridge.createBridge({});

function log(obj) {
  console.log(JSON.stringify(Object.assign({ protocol: bridge.PROTOCOL, at: new Date().toISOString() }, obj)));
}

async function tick() {
  try {
    const r = await instance.pollOnce();
    if (r.skipped) {
      log({ tick: 'skipped', reason: r.reason });
    } else {
      log({ tick: 'poll', events: r.events.length, types: r.events.map((e) => e.type) });
    }
  } catch (err) {
    log({ tick: 'error', error: String((err && err.message) || err) });
  }
}

function tokenOk(given) {
  if (!INBOX_TOKEN || !given) return false;
  const a = Buffer.from(String(given));
  const b = Buffer.from(INBOX_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function startInbox() {
  if (!INBOX_TOKEN) {
    log({ inbox: 'disabled', reason: 'BRIDGE_INBOX_TOKEN not set (file-drop inbox still active)' });
    return null;
  }
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/inbox') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'not_found' }));
      return;
    }
    if (!tokenOk(req.headers['x-bridge-token'])) {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) req.destroy();
    });
    req.on('end', () => {
      let evt = null;
      try { evt = JSON.parse(body); } catch (_) { /* handled below */ }
      if (!evt || typeof evt !== 'object' || !evt.type) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'invalid_event' }));
        return;
      }
      try {
        fs.mkdirSync(path.dirname(instance.inboxFile), { recursive: true });
        fs.appendFileSync(instance.inboxFile, JSON.stringify({
          source: String(evt.source || 'unknown'),
          type: String(evt.type),
          severity: evt.severity || 'info',
          summary: String(evt.summary || ''),
          evidence: evt.evidence && typeof evt.evidence === 'object' ? evt.evidence : {},
        }) + '\n');
        res.writeHead(202, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, queued: 'inbox' }));
      } catch (err) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }));
      }
    });
  });
  server.listen(INBOX_PORT, '127.0.0.1', () => log({ inbox: 'listening', port: INBOX_PORT }));
  return server;
}

async function main() {
  log({ start: true, dir: instance.dir, pollMs: POLL_MS });
  startInbox();
  await tick();
  const timer = setInterval(tick, POLL_MS);
  const stop = () => {
    clearInterval(timer);
    log({ stop: true });
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((err) => {
  console.error('[resident-bridge]', err && err.message);
  process.exit(1);
});
