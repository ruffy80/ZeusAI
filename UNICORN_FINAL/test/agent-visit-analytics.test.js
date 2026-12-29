'use strict';

// WP-042 / WP-066: Observed AI crawler & agent-visit log parser.
const assert = require('assert');
const { classifyBot, parseAgentVisits } = require('../backend/lib/agent-visit-analytics');

assert.strictEqual(classifyBot('Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com)'), 'OAI-SearchBot');
assert.strictEqual(classifyBot('PerplexityBot/1.0'), 'PerplexityBot');
assert.strictEqual(classifyBot('ClaudeBot/1.0'), 'ClaudeBot');
assert.strictEqual(classifyBot('Mozilla/5.0 Chrome/130.0'), null);

const sampleLog = [
  '1.2.3.4 - - [29/Dec/2026:07:00:01 +0000] "GET /llms.txt HTTP/1.1" 200 1234 "-" "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)"',
  '1.2.3.5 - - [29/Dec/2026:07:00:02 +0000] "GET /pricing HTTP/1.1" 200 5000 "-" "PerplexityBot/1.0"',
  '1.2.3.4 - - [29/Dec/2026:07:00:03 +0000] "GET /llms.txt?v=2 HTTP/1.1" 200 1234 "-" "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)"',
  '1.2.3.6 - - [29/Dec/2026:07:00:04 +0000] "GET /robots.txt HTTP/1.1" 404 120 "-" "ClaudeBot/1.0"',
  '9.9.9.9 - - [29/Dec/2026:07:00:05 +0000] "GET / HTTP/1.1" 200 8000 "-" "Mozilla/5.0 Chrome/130.0"',
  'not a valid nginx line',
].join('\n');

const out = parseAgentVisits(sampleLog);
assert.strictEqual(out.linesParsed, 5);
assert.strictEqual(out.linesMalformed, 1);
assert.strictEqual(out.totalAgentHits, 4);
assert.strictEqual(out.uniqueBotsObserved, 3);
assert.strictEqual(out.bots[0].name, 'OAI-SearchBot');
assert.strictEqual(out.bots[0].hits, 2);
assert.strictEqual(out.bots[0].uniquePaths, 1, 'query string normalized when counting unique paths');
assert.strictEqual(out.topPaths[0].path, '/llms.txt');
assert.strictEqual(out.topPaths[0].hits, 2);
assert.strictEqual(out.byStatus['2xx'], 3);
assert.strictEqual(out.byStatus['4xx'], 1);
assert.ok(/observed HTTP requests/i.test(out.honestyNote));

console.log('agent-visit-analytics OK: observed AI crawler log parsing verified (WP-042/WP-066)');
