// test/graceful-shutdown-contract.test.js
// -----------------------------------------------------------------------------
// Contract for the backend graceful shutdown (backend/index.js, block "C9").
//
// Measured root cause (production lag diagnosis, 2026-12-30): PM2 is
// configured with kill_timeout 8000ms for unicorn-backend, but the old drain
// waited 2s, called server.close() with NO connection teardown, and allowed
// a 30s hard-exit ceiling. Every PM2 stop therefore burned the full 8s,
// ended in SIGKILL ("failed to kill — still alive after 8000ms"), and left
// /api/mcp degraded ~14s per restart — which broke the MCP conformance gate
// whenever a run overlapped a deploy window.
//
// This test pins the invariants that keep a stop fast:
//   1. SIGTERM and SIGINT handlers are registered on the backend entrypoint.
//   2. The shutdown path tears connections down (closeIdleConnections +
//      closeAllConnections), so keep-alive / SSE sockets cannot hold
//      server.close() open.
//   3. The default hard-exit ceiling (GRACEFUL_SHUTDOWN_MAX_MS default) is
//      strictly below the unicorn-backend kill_timeout in
//      ecosystem.config.js, so the process exits by itself before PM2
//      escalates to SIGKILL.
//   4. The pre-close drain delay default is short (<= 500ms): nginx proxies
//      directly and does not poll /health/ready, so a long drain wait only
//      extends the dead window.
// It is a static contract test (same family as topology / nginx-contract):
// it does not boot the backend.
// -----------------------------------------------------------------------------
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const backendSrc = fs.readFileSync(path.join(ROOT, 'backend', 'index.js'), 'utf8');
const ecosystemSrc = fs.readFileSync(path.join(ROOT, 'ecosystem.config.js'), 'utf8');

// Isolate the C9 shutdown block: from its header to the SIGINT registration.
const blockStart = backendSrc.indexOf('C9: Graceful shutdown');
assert.ok(blockStart > -1, 'backend/index.js must contain the C9 graceful shutdown block');
const blockEnd = backendSrc.indexOf("process.on('SIGINT'", blockStart);
assert.ok(blockEnd > blockStart, 'C9 block must end at the SIGINT registration');
const block = backendSrc.slice(blockStart, blockEnd);

// 1. Both signal handlers registered.
assert.ok(
  backendSrc.includes("process.on('SIGTERM', () => _gracefulShutdown('SIGTERM'));"),
  'backend/index.js must register a SIGTERM handler that runs the graceful shutdown'
);
assert.ok(
  backendSrc.includes("process.on('SIGINT',  () => _gracefulShutdown('SIGINT'));"),
  'backend/index.js must register a SIGINT handler that runs the graceful shutdown'
);

// 2. Connection teardown is part of the shutdown path.
assert.ok(block.includes('_httpServer.close('), 'shutdown must close the HTTP server');
assert.ok(
  block.includes('closeIdleConnections'),
  'shutdown must call closeIdleConnections() so idle keep-alive sockets cannot hold it open'
);
assert.ok(
  block.includes('closeAllConnections'),
  'shutdown must call closeAllConnections() so long-lived (SSE) sockets cannot hold it open'
);

// 3. Hard-exit ceiling default < unicorn-backend kill_timeout.
const ceilingMatch = block.match(/GRACEFUL_SHUTDOWN_MAX_MS \|\| (\d+)\)/);
assert.ok(ceilingMatch, 'shutdown ceiling must have a numeric GRACEFUL_SHUTDOWN_MAX_MS default');
const ceilingMs = Number(ceilingMatch[1]);

const backendAppStart = ecosystemSrc.indexOf("name: 'unicorn-backend'");
assert.ok(backendAppStart > -1, 'ecosystem.config.js must define unicorn-backend');
const killMatch = ecosystemSrc.slice(backendAppStart, backendAppStart + 2000)
  .match(/kill_timeout:\s*(\d+)/);
assert.ok(killMatch, 'unicorn-backend must declare kill_timeout in ecosystem.config.js');
const killTimeoutMs = Number(killMatch[1]);

assert.ok(
  ceilingMs < killTimeoutMs,
  `graceful shutdown ceiling (${ceilingMs}ms) must stay below PM2 kill_timeout (${killTimeoutMs}ms), ` +
  'otherwise every PM2 stop burns the full kill timeout and ends in SIGKILL'
);

// 4. Drain delay default is short.
const drainMatch = block.match(/GRACEFUL_DRAIN_MS \|\| (\d+)\)/);
assert.ok(drainMatch, 'drain delay must have a numeric GRACEFUL_DRAIN_MS default');
const drainMs = Number(drainMatch[1]);
assert.ok(drainMs <= 500, `drain delay default (${drainMs}ms) must be <= 500ms`);

// 5. The old slow constants must not creep back into the shutdown block.
assert.ok(!block.includes('30_000'), 'the old 30s ceiling must not return to the shutdown block');
assert.ok(!block.includes('max 30s'), 'stale "max 30s" wording must not return to the shutdown block');

console.log(
  `graceful-shutdown contract passed (ceiling ${ceilingMs}ms < kill_timeout ${killTimeoutMs}ms, drain ${drainMs}ms)`
);
process.exit(0);
