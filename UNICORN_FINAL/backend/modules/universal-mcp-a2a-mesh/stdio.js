#!/usr/bin/env node
'use strict';

/**
 * ZeusAI MCP stdio transport (for Glama / local MCP clients).
 *
 * The production MCP endpoint is Streamable HTTP at https://zeusai.pro/api/mcp.
 * Glama's server check instead builds a container and speaks MCP over stdio:
 * it only needs the server to start with no secrets and answer introspection
 * requests (initialize, tools/list, resources/list, prompts/list, ping).
 *
 * This wrapper reuses the exact same zero-dependency mesh module that backs
 * /api/mcp, so the tool list Glama scores is the live one. Discovery is
 * zero-auth; paid execution tools still return their normal payment
 * challenge when called without a paid order.
 *
 * Protocol: newline-delimited JSON-RPC 2.0 on stdin/stdout.
 * All diagnostics go to stderr; stdout carries JSON-RPC only.
 */

const readline = require('readline');
const mesh = require('./index.js');

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let payload;
  try {
    payload = JSON.parse(trimmed);
  } catch (_) {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      }) + '\n'
    );
    return;
  }
  // Notifications (e.g. notifications/initialized) never get a response.
  const isNotification =
    !Array.isArray(payload) &&
    payload &&
    typeof payload === 'object' &&
    payload.id === undefined;
  try {
    const { body } = await mesh.handleJsonRpc(payload);
    if (!isNotification && body !== null && body !== undefined) {
      process.stdout.write(JSON.stringify(body) + '\n');
    }
  } catch (err) {
    process.stderr.write(`zeusai-mcp-stdio error: ${err && err.message}\n`);
    if (!isNotification && payload && payload.id !== undefined) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: payload.id,
          error: { code: -32603, message: 'Internal error' },
        }) + '\n'
      );
    }
  }
}

process.stdout.on('error', () => process.exit(0)); // client closed the pipe
const rl = readline.createInterface({ input: process.stdin, terminal: false });
// Serialize handling so responses stay in request order.
let queue = Promise.resolve();
rl.on('line', (line) => {
  queue = queue.then(() => handleLine(line));
});
rl.on('close', () => {
  queue.then(() => process.exit(0));
});
