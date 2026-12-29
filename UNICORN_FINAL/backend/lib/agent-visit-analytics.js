'use strict';

/**
 * WP-042 / WP-066: Agent-Visit Analytics Log Parser (pure, zero side effects).
 *
 * Parses standard nginx/Apache combined access logs and reports STRICTLY
 * OBSERVED AI crawler & agent requests — never inflated counts, never
 * inferred rankings or citation claims.
 */
const PROTOCOL = 'AGENT-VISITS/1.0';

const BOT_PATTERNS = Object.freeze([
  ['OAI-SearchBot', /OAI-SearchBot/i],
  ['ChatGPT-User', /ChatGPT-User/i],
  ['GPTBot', /GPTBot/i],
  ['Perplexity-User', /Perplexity-User/i],
  ['PerplexityBot', /PerplexityBot/i],
  ['ClaudeBot', /ClaudeBot/i],
  ['Claude-Web', /Claude-Web/i],
  ['Anthropic-AI', /anthropic-ai/i],
  ['Google-Extended', /Google-Extended/i],
  ['Applebot-Extended', /Applebot-Extended/i],
  ['Meta-ExternalAgent', /Meta-ExternalAgent/i],
  ['Bytespider', /Bytespider/i],
  ['Amazonbot', /Amazonbot/i],
  ['Bingbot', /bingbot/i],
]);

// Combined log format:
// IP - user [date] "METHOD /path HTTP/1.1" STATUS BYTES "referer" "user-agent"
const COMBINED_RE = /^\S+\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+)\s+(\S+)\s+[^"]+"\s+(\d{3})\s+(\S+)\s+"[^"]*"\s+"([^"]*)"/;

function classifyBot(userAgent) {
  const ua = String(userAgent || '');
  if (!ua) return null;
  for (const [name, re] of BOT_PATTERNS) {
    if (re.test(ua)) return name;
  }
  return null;
}

function parseAgentVisits(logText, opts = {}) {
  const maxLines = Math.max(1, Math.min(50000, Number(opts.maxLines) || 20000));
  const rawLines = String(logText || '').split(/\r?\n/);
  const lines = rawLines.slice(0, maxLines);
  let parsed = 0;
  let malformed = 0;
  let agentHits = 0;
  const byBot = {};
  const byPath = {};
  const byStatus = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(COMBINED_RE);
    if (!m) {
      malformed += 1;
      continue;
    }
    parsed += 1;
    const [, , , reqPath, statusStr, , ua] = m;
    const bot = classifyBot(ua);
    if (!bot) continue;

    agentHits += 1;
    const cleanPath = String(reqPath || '/').split('?')[0].slice(0, 200);
    const status = Number(statusStr);
    const statusBucket = String(Math.floor(status / 100)) + 'xx';

    if (!byBot[bot]) byBot[bot] = { hits: 0, paths: new Set(), status: {} };
    byBot[bot].hits += 1;
    byBot[bot].paths.add(cleanPath);
    byBot[bot].status[statusBucket] = (byBot[bot].status[statusBucket] || 0) + 1;

    byPath[cleanPath] = (byPath[cleanPath] || 0) + 1;
    byStatus[statusBucket] = (byStatus[statusBucket] || 0) + 1;
  }

  const bots = Object.entries(byBot)
    .map(([name, info]) => ({
      name,
      hits: info.hits,
      uniquePaths: info.paths.size,
      status: info.status,
    }))
    .sort((a, b) => b.hits - a.hits);

  const topPaths = Object.entries(byPath)
    .map(([path, hits]) => ({ path, hits }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 20);

  return {
    protocol: PROTOCOL,
    methodology: 'observed_access_log_only',
    truncated: rawLines.length > maxLines,
    linesParsed: parsed,
    linesMalformed: malformed,
    totalAgentHits: agentHits,
    uniqueBotsObserved: bots.length,
    bots,
    byStatus,
    topPaths,
    honestyNote: 'Reports strictly observed HTTP requests matching known AI/search user-agent strings in the supplied log. User-agents can be spoofed; bot visits do not prove citations or human clicks.',
  };
}

module.exports = {
  PROTOCOL,
  classifyBot,
  parseAgentVisits,
};
