'use strict';

/**
 * mcp-tool-annotations.test.js — WP-053 + toolContractDigest guard.
 *
 * Verifies:
 *   1. tools/list returns exactly 28 tools;
 *   2. ALL 28 tools carry complete, truthful annotations (title + boolean
 *      readOnlyHint, destructiveHint, idempotentHint, openWorldHint);
 *   3. mutating/checkout/enrollment tools are never mislabelled readOnlyHint: true;
 *   4. live external-scan tools carry openWorldHint: true;
 *   5. tools/list _meta.zeusai carries a deterministic 64-char SHA-256
 *      toolContractDigest matching getToolContractSummary() and counts add up.
 */

const assert = require('assert');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');

(async () => {
  const res = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
  assert.strictEqual(res.statusCode, 200);
  const result = res.body && res.body.result;
  assert.ok(result && Array.isArray(result.tools), 'tools/list returns tools array');
  assert.strictEqual(result.tools.length, 28, 'must keep exactly 28 tools');

  for (const t of result.tools) {
    assert.ok(t.annotations && typeof t.annotations === 'object', `${t.name} missing annotations`);
    assert.ok(typeof t.annotations.title === 'string' && t.annotations.title.length >= 3, `${t.name} missing title`);
    for (const flag of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) {
      assert.strictEqual(typeof t.annotations[flag], 'boolean', `${t.name}.${flag} must be boolean`);
    }
    assert.strictEqual(t.annotations.destructiveHint, false, `${t.name} must not be destructive`);
  }

  const byName = Object.fromEntries(result.tools.map((t) => [t.name, t.annotations]));
  for (const mutating of [
    'zeus_create_referral_bounty',
    'zeus_negotiate_deal',
    'zeus_create_live_checkout',
    'zeus_execute_paid_service',
    'zeus_enroll_affiliate',
    'zeus_drift_watch_status',
  ]) {
    assert.strictEqual(byName[mutating].readOnlyHint, false, `${mutating} must be readOnlyHint: false`);
  }
  for (const liveExternal of [
    'zeus_live_website_audit',
    'zeus_free_ai_visibility_check',
    'zeus_competitor_ai_duel',
    'zeus_fix_pack_diff_preview',
    'zeus_create_live_checkout',
    'zeus_execute_paid_service',
  ]) {
    assert.strictEqual(byName[liveExternal].openWorldHint, true, `${liveExternal} must be openWorldHint: true`);
  }

  const meta = result._meta && result._meta.zeusai;
  assert.ok(meta, 'tools/list _meta.zeusai must exist');
  assert.strictEqual(meta.toolCount, 28);
  assert.strictEqual(meta.annotatedCount, 28);
  assert.strictEqual(meta.readOnlyCount + meta.mutatingCount, 28);
  assert.strictEqual(meta.mutatingCount, 6);
  assert.strictEqual(meta.readOnlyCount, 22);
  assert.strictEqual(meta.openWorldCount, 6);
  assert.match(meta.toolContractDigest, /^[a-f0-9]{64}$/, 'toolContractDigest must be SHA-256 hex');

  const summary = umap.getToolContractSummary();
  assert.deepStrictEqual(summary, meta, 'getToolContractSummary() matches tools/list _meta.zeusai');
  assert.strictEqual(umap.getStatus().toolContractDigest, meta.toolContractDigest);

  // Confirm determinism across repeated calls.
  const res2 = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  assert.strictEqual(res2.body.result._meta.zeusai.toolContractDigest, meta.toolContractDigest);

  console.log(`✅ mcp-tool-annotations: passed (28/28 annotated, digest=${meta.toolContractDigest.slice(0, 12)}…)`);
})().catch((err) => {
  console.error(err && err.stack || err);
  process.exit(1);
});
