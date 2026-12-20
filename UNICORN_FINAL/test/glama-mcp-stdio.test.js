'use strict';

/**
 * Glama readiness: the stdio transport must start with no secrets and answer
 * MCP introspection (initialize + tools/list) exactly like /api/mcp does.
 * Run: node test/glama-mcp-stdio.test.js
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const stdioPath = path.join(
  __dirname,
  '..',
  'backend',
  'modules',
  'universal-mcp-a2a-mesh',
  'stdio.js'
);

function rpcSession(requests) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [stdioPath], {
      env: { PATH: process.env.PATH, NODE_ENV: 'production' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`stdio server timed out. stderr: ${err}`));
    }, 15000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`exit ${code}. stderr: ${err}`));
      const lines = out.split('\n').filter(Boolean);
      try {
        resolve(lines.map((l) => JSON.parse(l)));
      } catch (e) {
        reject(new Error(`stdout was not pure NDJSON: ${out.slice(0, 500)}`));
      }
    });
    for (const r of requests) child.stdin.write(JSON.stringify(r) + '\n');
    child.stdin.end();
  });
}

(async () => {
  const responses = await rpcSession([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'glama-check', version: '0.0.0' },
      },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 3, method: 'ping', params: {} },
  ]);

  assert.strictEqual(responses.length, 3, 'notification must not get a response');
  const [init, tools, ping] = responses;
  assert.strictEqual(init.id, 1);
  assert.ok(init.result && init.result.serverInfo, 'initialize returns serverInfo');
  assert.ok(init.result.capabilities && init.result.capabilities.tools, 'tools capability');
  assert.strictEqual(tools.id, 2);
  assert.ok(Array.isArray(tools.result.tools), 'tools/list returns tools array');
  assert.ok(
    tools.result.tools.length >= 20,
    `expected >=20 tools, got ${tools.result.tools.length}`
  );
  for (const tool of tools.result.tools) {
    assert.ok(tool.name && tool.description, `tool has name+description: ${tool.name}`);
    assert.ok(tool.inputSchema && tool.inputSchema.type === 'object', `tool schema: ${tool.name}`);
  }
  assert.strictEqual(ping.id, 3);
  console.log(
    `glama-mcp-stdio OK: initialize + ${tools.result.tools.length} tools + ping, no secrets`
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
