'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const radar = require('../backend/lib/doc-radar');
const wib = require('../backend/lib/world-intel-bus');
const pipe = require('../backend/lib/safe-evolution-pipeline');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: doc-radar.js spawns zero timers/handles', () => {
    const modPath = path.resolve(__dirname, '../backend/lib/doc-radar.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('all allowlisted doc sources are valid public HTTPS URLs', () => {
    assert.ok(radar.OFFICIAL_DOC_SOURCES.length >= 6);
    for (const src of radar.OFFICIAL_DOC_SOURCES) {
      assert.strictEqual(wib.isSafeHttpsUrl(src.url), true, `unsafe URL for ${src.id}: ${src.url}`);
      assert.ok(Array.isArray(src.topics) && src.topics.length > 0);
    }
  });

  await check('selectSourcesForNeed matches real measured gaps and needs deterministically', () => {
    const sec = radar.selectSourcesForNeed(['security_hsts csp headers']);
    assert.strictEqual(sec[0].id, 'owasp-cheat-sheets');

    const a11y = radar.selectSourcesForNeed([{ gapId: 'wcag_missing_img_alt', title: 'Missing alt' }]);
    assert.strictEqual(a11y[0].id, 'wcag-w3c');

    const mcp = radar.selectSourcesForNeed(['agentic_manifest_present oauth mcp']);
    assert.strictEqual(mcp[0].id, 'mcp-spec');
  });

  await check('pollSources parses releases, feeds WORLD-INTEL/1.0 -> EVOLVE-PIPE/1.0, deduplicates, and honors 15m cooldown', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-radar-'));
    const nowMs = Date.parse('2026-12-31T23:45:00Z');
    let fetches = 0;
    const mockFetcher = async (url) => {
      fetches += 1;
      if (url.includes('modelcontextprotocol')) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify([
            { tag_name: '2026-12-20', name: 'MCP Spec 2026-12-20', html_url: 'https://github.com/modelcontextprotocol/modelcontextprotocol/releases/tag/2026-12-20', published_at: '2026-12-20T12:00:00Z', body: 'Updated OAuth tasks spec.', draft: false },
            { tag_name: 'draft-1', html_url: 'https://github.com/modelcontextprotocol/modelcontextprotocol/releases/tag/draft-1', published_at: '2026-12-21T00:00:00Z', draft: true },
          ]),
        };
      }
      if (url.includes('nodejs.org')) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify([
            { version: 'v22.22.0', date: '2026-12-18', lts: 'Jod', security: true },
          ]),
        };
      }
      if (url.includes('huggingface.co')) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify([
            { id: 'org/open-model-2026', createdAt: '2026-12-29T00:00:00Z', pipeline_tag: 'text-generation' },
          ]),
        };
      }
      return { ok: true, status: 200, body: '[]' };
    };

    try {
      const first = await radar.pollSources({
        needs: ['mcp oauth', 'nodejs security'],
        maxSources: 2,
        fetcher: mockFetcher,
        worldIntelDir: tmp,
        stateDir: tmp,
        nowMs,
      });
      assert.strictEqual(first.ok, true);
      assert.ok(fetches === 2);
      assert.ok(first.recordedCount >= 1);

      // Second call within 15m cooldown skips upstream fetch.
      const second = await radar.pollSources({
        needs: ['mcp oauth', 'nodejs security'],
        maxSources: 2,
        fetcher: mockFetcher,
        worldIntelDir: tmp,
        stateDir: tmp,
        nowMs: nowMs + 60_000,
      });
      assert.strictEqual(fetches, 2, 'must honor 15m per-source cooldown');
      assert.strictEqual(second.skippedCooldown, 2);

      // Verify end-to-end flow into WORLD-INTEL/1.0 -> EVOLVE-PIPE/1.0.
      const signals = wib.readSignals({ dir: tmp, nowMs });
      assert.ok(signals.some((s) => s.sourceUrl.includes('modelcontextprotocol')));
      assert.ok(!signals.some((s) => s.title.includes('draft-1')), 'draft releases ignored');
      const q = pipe.buildEvolutionQueue({
        verdicts: [], saosPatches: [], bridgeEvents: [], learningWeights: {}, evidenceRules: [],
        worldIntelDir: tmp,
      });
      assert.ok(q.topProposals.some((p) => p.source === 'WORLD-INTEL/1.0'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('backend/index.js exposes /api/doc-radar/sources and /api/doc-radar/poll', () => {
    const backendSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
    assert.ok(backendSrc.includes("'/api/doc-radar/sources'"));
    assert.ok(backendSrc.includes("'/api/doc-radar/poll'"));
  });

  console.log(`✅ doc-radar: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
