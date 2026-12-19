// A2A (Agent2Agent) protocol 0.2.5 — JSON-RPC 2.0 `message/send` handler.
//
// Scope is deliberately narrow and honest: the only execution an
// unauthenticated A2A caller can trigger is the existing public, free
// 12-point website AI-readiness audit (the same engine behind
// POST /api/magnet/instant-audit-teaser). No arbitrary MCP tool invocation,
// no paid/expensive work, no streaming, no push notifications, no task
// persistence — capabilities the Agent Card therefore does not claim.
//
// Safety: strict JSON-RPC validation, capped message size, per-client rate
// limit, and domain validation delegated to the audit engine's own
// SSRF guards (validatePublicBattleHost + isSafePublicUrl via
// runProofBeforePayTeaser), so this surface cannot reach private hosts
// that the REST audit endpoint would reject.
'use strict';

const crypto = require('crypto');

const A2A_PROTOCOL_VERSION = '0.2.5';
const A2A_PATH = '/a2a';
const SUPPORTED_METHODS = Object.freeze(['message/send']);
const MAX_PARTS = 20;
const MAX_TEXT_CHARS = 4000;
const MAX_ID_CHARS = 128;

// Per-client audit budget. An audit fans out to up to 4 outbound fetches,
// so the unauthenticated A2A door is tighter than a plain read endpoint.
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_KEYS = 10000;

function createRateLimiter({ max = RATE_LIMIT_MAX, windowMs = RATE_LIMIT_WINDOW_MS } = {}) {
  const hits = new Map(); // clientKey -> number[] (timestamps, ascending)
  return {
    // Returns { ok:true } and records the hit, or { ok:false, retryAfterSeconds }.
    check(key, now = Date.now()) {
      const k = String(key || 'unknown').slice(0, 128);
      const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
      if (arr.length >= max) {
        hits.set(k, arr);
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((arr[0] + windowMs - now) / 1000)) };
      }
      arr.push(now);
      hits.set(k, arr);
      if (hits.size > RATE_LIMIT_MAX_KEYS) {
        // Evict oldest-inserted keys; bounded memory under key-spray.
        for (const oldest of hits.keys()) {
          if (hits.size <= RATE_LIMIT_MAX_KEYS) break;
          hits.delete(oldest);
        }
      }
      return { ok: true };
    },
    _size() { return hits.size; },
  };
}

const defaultRateLimiter = createRateLimiter();

function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id: id === undefined ? null : id, error };
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id: id === undefined ? null : id, result };
}

function agentMessage(text, { contextId, taskId } = {}) {
  const msg = {
    kind: 'message',
    messageId: crypto.randomUUID(),
    role: 'agent',
    parts: [{ kind: 'text', text }],
  };
  if (contextId) msg.contextId = contextId;
  if (taskId) msg.taskId = taskId;
  return msg;
}

// Extract candidate audit targets from free text, in order of appearance.
// Returns { url } for the first plausible public target, { invalid } when
// the text clearly names a target we must reject (localhost / private IP /
// non-http scheme), or {} when no target is present.
function extractTarget(text) {
  const s = String(text || '');

  const schemeMatch = s.match(/\b([a-z][a-z0-9+.-]*):\/\/([^\s<>"')\]]+)/i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const rest = schemeMatch[2].replace(/[.,;:!?]+$/, '');
    if (scheme !== 'http' && scheme !== 'https') {
      return { invalid: 'only http/https URLs can be audited' };
    }
    return { url: `${scheme}://${rest}` };
  }

  // Explicit private/loopback targets must be rejected, not silently
  // treated as "no domain given".
  if (/\b(localhost|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|0\.0\.0\.0|\[::1\])\b/i.test(s)) {
    return { invalid: 'private or loopback hosts cannot be audited' };
  }

  const bare = s.match(/\b((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})(?![a-z0-9-])(?::\d{1,5})?(?:\/[^\s<>"')\]]*)?/i);
  if (bare) {
    const host = bare[1].toLowerCase();
    // Sentence fragments like "e.g. this" do not match (single-char labels
    // still can, e.g. "a.bc"); require a plausible registrable shape.
    const tld = host.split('.').pop();
    if (!['txt', 'json', 'xml', 'md', 'html', 'js', 'css'].includes(tld) && host.length >= 4) {
      return { url: `https://${host}` };
    }
  }
  return {};
}

function collectText(message) {
  const parts = message && Array.isArray(message.parts) ? message.parts : null;
  if (!parts || parts.length === 0) return { error: 'params.message.parts must be a non-empty array' };
  if (parts.length > MAX_PARTS) return { error: `params.message.parts exceeds ${MAX_PARTS} parts` };
  const texts = [];
  for (const part of parts) {
    if (!part || typeof part !== 'object') return { error: 'each part must be an object' };
    const kind = part.kind || part.type; // tolerate pre-0.2 `type` spelling
    if (kind === 'text') {
      if (typeof part.text !== 'string') return { error: 'text part requires a string `text`' };
      texts.push(part.text);
    } else if (kind === 'data') {
      const data = part.data && typeof part.data === 'object' ? part.data : {};
      const candidate = data.url || data.domain || data.host;
      if (typeof candidate === 'string' && candidate.trim()) texts.push(candidate.trim());
    }
    // file/other parts are ignored: this agent only consumes text/data.
  }
  const text = texts.join('\n').trim();
  if (!text) return { error: 'message contains no text or data part with a domain' };
  if (text.length > MAX_TEXT_CHARS) return { error: `message text exceeds ${MAX_TEXT_CHARS} characters` };
  return { text };
}

function cleanId(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_ID_CHARS) return null;
  return value;
}

const HELP_TEXT = [
  'ZeusAI A2A agent (protocol 0.2.5). One unauthenticated skill is executable via message/send:',
  'the free 12-point website AI-readiness audit (SEO/AEO/GEO/security).',
  'Send a message naming a public domain, e.g. "Audit https://example.com",',
  'and you receive a completed Task with the score, detected gaps, and the permanent report URL.',
  'Streaming, push notifications, and paid services are not available over A2A;',
  'see the Agent Card at /.well-known/agent-card.json and the MCP server at /api/mcp.',
].join(' ');

function auditSummaryText(out) {
  const gaps = Array.isArray(out.detectedGaps) ? out.detectedGaps : [];
  const lines = [
    `AI-readiness audit for ${out.host}: ${out.liveScore}/100 (${out.checksPassed}/${out.checksTotal} checks passed).`,
  ];
  if (gaps.length) {
    lines.push(`Detected gaps (${gaps.length}):`);
    for (const gap of gaps.slice(0, 12)) {
      lines.push(`- ${gap.issue || gap.id}${gap.remediation ? ` — ${gap.remediation}` : ''}`);
    }
  } else {
    lines.push('No gaps detected across the 12 checks.');
  }
  if (out.shareableReportUrl) lines.push(`Permanent report: ${out.shareableReportUrl}`);
  return lines.join('\n');
}

/**
 * Handle one parsed A2A JSON-RPC request.
 * @returns {Promise<{statusCode:number, body:object}>}
 * Options exist for tests: runAudit(url) and rateLimiter are injectable;
 * production defaults call the real audit engine and the shared limiter.
 */
async function handleA2aRpc(payload, options = {}) {
  const rateLimiter = options.rateLimiter || defaultRateLimiter;
  const clientKey = options.clientKey || 'unknown';

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { statusCode: 400, body: rpcError(null, -32600, 'Invalid Request: expected a single JSON-RPC 2.0 object (batch is not supported)') };
  }
  const id = payload.id === undefined ? null : payload.id;
  if (payload.jsonrpc !== '2.0' || typeof payload.method !== 'string' || !payload.method) {
    return { statusCode: 400, body: rpcError(id, -32600, 'Invalid Request: jsonrpc must be "2.0" and method a non-empty string') };
  }
  if (id !== null && typeof id !== 'string' && typeof id !== 'number') {
    return { statusCode: 400, body: rpcError(null, -32600, 'Invalid Request: id must be a string, number, or null') };
  }
  if (!SUPPORTED_METHODS.includes(payload.method)) {
    return {
      statusCode: 200,
      body: rpcError(id, -32601, `Method not found: ${payload.method}`, { supportedMethods: [...SUPPORTED_METHODS] }),
    };
  }

  const params = payload.params;
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    return { statusCode: 200, body: rpcError(id, -32602, 'Invalid params: params.message is required') };
  }
  const message = params.message;
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return { statusCode: 200, body: rpcError(id, -32602, 'Invalid params: params.message is required') };
  }
  if (message.role !== undefined && message.role !== 'user') {
    return { statusCode: 200, body: rpcError(id, -32602, 'Invalid params: params.message.role must be "user"') };
  }
  const contextId = cleanId(message.contextId);
  const taskIdIn = cleanId(message.taskId);
  if (contextId === null || taskIdIn === null) {
    return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: contextId/taskId must be strings of at most ${MAX_ID_CHARS} characters`) };
  }

  const collected = collectText(message);
  if (collected.error) {
    return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: ${collected.error}`) };
  }

  const target = extractTarget(collected.text);
  if (target.invalid) {
    return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: ${target.invalid}`) };
  }
  if (!target.url) {
    if (/\b(help|capabilit\w*|skills?|what can you do|hello|hi|hey)\b/i.test(collected.text)) {
      return { statusCode: 200, body: rpcResult(id, agentMessage(HELP_TEXT, { contextId })) };
    }
    return {
      statusCode: 200,
      body: rpcError(id, -32602, 'Invalid params: no public domain or URL found in message; send e.g. "Audit https://example.com"'),
    };
  }

  // Reuse the audit engine's own host validation before spending a fetch:
  // rejects private/blocked hosts, bad labels, and non-public TLDs exactly
  // like the REST audit endpoint.
  const acme = options.auditEngine || require('../autonomous-client-magnet');
  let host = '';
  try { host = new URL(target.url).hostname; } catch (_) { host = ''; }
  if (typeof acme.validatePublicBattleHost === 'function') {
    const verdict = acme.validatePublicBattleHost(host);
    if (!verdict.ok) {
      return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: domain rejected (${verdict.error})`) };
    }
    host = verdict.host;
  }
  if (typeof acme.isSafePublicUrl === 'function') {
    const verdict = acme.isSafePublicUrl(target.url);
    if (!verdict.ok) {
      return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: URL rejected (${verdict.error})`) };
    }
  }

  const gate = rateLimiter.check(clientKey, options.now);
  if (!gate.ok) {
    return {
      statusCode: 429,
      body: rpcError(id, -32029, 'Rate limit exceeded for unauthenticated A2A audits; retry later', {
        retryAfterSeconds: gate.retryAfterSeconds,
        limit: RATE_LIMIT_MAX,
        windowSeconds: RATE_LIMIT_WINDOW_MS / 1000,
      }),
    };
  }

  const runAudit = options.runAudit || ((url) => acme.runProofBeforePayTeaser(url));
  let out;
  try {
    out = await runAudit(`https://${host}`);
  } catch (_) {
    out = { ok: false, error: 'audit_failed' };
  }

  const taskId = taskIdIn || crypto.randomUUID();
  const ctx = contextId || crypto.randomUUID();
  const timestamp = new Date().toISOString();

  if (!out || out.ok !== true) {
    const reason = (out && out.error) || 'audit_failed';
    if (reason === 'private_host_blocked' || reason === 'invalid_url' || reason === 'http_or_https_required') {
      return { statusCode: 200, body: rpcError(id, -32602, `Invalid params: domain rejected (${reason})`) };
    }
    const failed = {
      kind: 'task',
      id: taskId,
      contextId: ctx,
      status: {
        state: 'failed',
        timestamp,
        message: agentMessage(`Audit of ${host} could not be completed (${reason}). The target may be unreachable; retry later or check the domain.`, { contextId: ctx, taskId }),
      },
      artifacts: [],
      history: [],
    };
    return { statusCode: 200, body: rpcResult(id, failed) };
  }

  const summary = auditSummaryText(out);
  const task = {
    kind: 'task',
    id: taskId,
    contextId: ctx,
    status: {
      state: 'completed',
      timestamp,
      message: agentMessage(summary, { contextId: ctx, taskId }),
    },
    artifacts: [
      {
        artifactId: crypto.randomUUID(),
        name: 'ai-readiness-audit',
        description: `Free 12-point AI-readiness audit for ${out.host || host}`,
        parts: [
          { kind: 'text', text: summary },
          {
            kind: 'data',
            data: {
              host: out.host || host,
              url: out.url || `https://${host}`,
              score: out.liveScore,
              checksPassed: out.checksPassed,
              checksTotal: out.checksTotal,
              detectedGaps: Array.isArray(out.detectedGaps) ? out.detectedGaps : [],
              reportUrl: out.shareableReportUrl || null,
              scannedAt: out.scannedAt || timestamp,
            },
          },
        ],
      },
    ],
    history: [],
  };
  return { statusCode: 200, body: rpcResult(id, task) };
}

module.exports = {
  A2A_PROTOCOL_VERSION,
  A2A_PATH,
  SUPPORTED_METHODS,
  MAX_PARTS,
  MAX_TEXT_CHARS,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  createRateLimiter,
  extractTarget,
  handleA2aRpc,
};
