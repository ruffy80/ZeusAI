'use strict';

/**
 * DOC-RADAR/1.0 — Demand-Driven Official Documentation & Spec Discovery Radar.
 *
 * Watches a curated allowlist of official, public HTTPS primary-source feeds
 * (MCP spec, OpenAI Agents SDK, Node.js LTS/security releases, Hugging Face
 * models, Schema.org, W3C WCAG, OWASP Cheat Sheets) selected dynamically
 * from real current needs (EVOLVE-PIPE/1.0 proposals, ACME/1.0 failing gaps,
 * ZEUS-LEARN/1.0 regressions, or explicit topic queries).
 *
 * Feeds every parsed, dated, primary-source release straight into
 * WORLD-INTEL/1.0 (`world-intel-bus.js`) -> EVOLVE-PIPE/1.0, ETL/1.0, and
 * ZEUS-LEARN/1.0 forward radar.
 *
 * Hard safety contract:
 *   - Pure on require(): zero timers, zero network calls, zero disk writes on import.
 *   - Uses audit-scan.js#fetchPublic (anti-SSRF, maxBytes 128 KB, deadline 8s).
 *   - Allowlist-only: arbitrary caller URLs are never fetched.
 *   - Cooldown-gated (15m per source) and capped (max 3 sources per poll).
 *   - Never invents releases, dates, or URLs; never bypasses auth/CAPTCHAs.
 */

const fs = require('fs');
const path = require('path');

const wib = require('./world-intel-bus');

const PROTOCOL = 'DOC-RADAR/1.0';
const COOLDOWN_MS = 15 * 60 * 1000;
const MAX_SOURCES_PER_POLL = 3;
const MAX_BYTES = 128 * 1024;
const DEADLINE_MS = 8000;

const OFFICIAL_DOC_SOURCES = Object.freeze([
  {
    id: 'mcp-spec',
    name: 'Model Context Protocol (MCP) Releases',
    url: 'https://api.github.com/repos/modelcontextprotocol/modelcontextprotocol/releases?per_page=5',
    format: 'github_releases',
    category: 'standards_update',
    confidence: 'primary',
    topics: ['mcp', 'agent', 'agentic', 'oauth', 'protocol', 'tools', 'a2a'],
    affectedGapIds: ['agentic_manifest_present'],
    serviceIds: ['instant-ai-skill-safety-kit', 'instant-dgg-proof-governance-kit'],
    targetPaths: ['UNICORN_FINAL/src/commerce/evidence-catalog.js'],
  },
  {
    id: 'openai-agents-sdk',
    name: 'OpenAI Agents SDK Releases',
    url: 'https://api.github.com/repos/openai/openai-agents-python/releases?per_page=5',
    format: 'github_releases',
    category: 'standards_update',
    confidence: 'primary',
    topics: ['openai', 'a2a', 'agent', 'sdk', 'mcp', 'interoperability'],
    affectedGapIds: ['agentic_manifest_present'],
    serviceIds: ['instant-dgg-proof-governance-kit'],
    targetPaths: ['docs/agents/WORK_PLAN.md'],
  },
  {
    id: 'nodejs-releases',
    name: 'Node.js Official Releases & Security Lines',
    url: 'https://nodejs.org/dist/index.json',
    format: 'nodejs_index',
    category: 'security_advisory',
    confidence: 'primary',
    topics: ['node', 'nodejs', 'runtime', 'security', 'lts', 'event_loop_lag', 'performance'],
    affectedGapIds: [],
    serviceIds: [],
    targetPaths: ['UNICORN_FINAL/package.json'],
  },
  {
    id: 'huggingface-models',
    name: 'Hugging Face Newly Released Open Models',
    url: 'https://huggingface.co/api/models?sort=createdAt&direction=-1&limit=10',
    format: 'hf_models',
    category: 'ai_model_release',
    confidence: 'primary',
    topics: ['llm', 'model', 'models', 'inference', 'ai', 'cost_cap', 'earn_then_lease', 'weights'],
    affectedGapIds: [],
    serviceIds: ['instant-content-autopilot', 'instant-hosted-agent-starter'],
    targetPaths: ['UNICORN_FINAL/backend/modules/earn-then-lease.js'],
  },
  {
    id: 'schemaorg-releases',
    name: 'Schema.org Vocabulary Releases',
    url: 'https://api.github.com/repos/schemaorg/schemaorg/releases?per_page=5',
    format: 'github_releases',
    category: 'standards_update',
    confidence: 'primary',
    topics: ['schema', 'jsonld', 'json-ld', 'structured', 'seo', 'aeo', 'geo', 'faq'],
    affectedGapIds: ['structured_jsonld', 'thin_content_no_faq'],
    serviceIds: ['instant-ai-fix-pack', 'instant-seo-content-pack'],
    targetPaths: ['UNICORN_FINAL/src/commerce/evidence-catalog.js'],
  },
  {
    id: 'wcag-w3c',
    name: 'W3C WCAG Accessibility Standard Releases',
    url: 'https://api.github.com/repos/w3c/wcag/releases?per_page=5',
    format: 'github_releases',
    category: 'standards_update',
    confidence: 'primary',
    topics: ['wcag', 'eaa', 'accessibility', 'a11y', 'bfsg', 'lang', 'alt', 'label'],
    affectedGapIds: ['wcag_missing_lang', 'wcag_missing_img_alt', 'wcag_unlabeled_inputs'],
    serviceIds: ['instant-eaa-wcag-fix-kit'],
    targetPaths: ['UNICORN_FINAL/src/commerce/evidence-catalog.js'],
  },
  {
    id: 'owasp-cheat-sheets',
    name: 'OWASP Cheat Sheet Series Releases',
    url: 'https://api.github.com/repos/OWASP/CheatSheetSeries/releases?per_page=5',
    format: 'github_releases',
    category: 'security_advisory',
    confidence: 'primary',
    topics: ['owasp', 'security', 'hsts', 'csp', 'headers', 'xss', 'ssrf', 'tls'],
    affectedGapIds: ['security_hsts', 'security_csp'],
    serviceIds: ['instant-security-headers-pqc-kit'],
    targetPaths: ['UNICORN_FINAL/src/commerce/evidence-catalog.js'],
  },
]);

function _stateFile(overrideDir) {
  const dir = overrideDir || process.env.DOC_RADAR_DIR
    || path.join(process.env.UNICORN_COMMERCE_DIR || path.resolve(__dirname, '..', '..', 'data'), 'world-intel');
  return path.join(dir, 'doc-radar-state.json');
}

function _loadState(overrideDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(_stateFile(overrideDir), 'utf8'));
    return (raw && typeof raw === 'object' && raw.lastPolled) ? raw : { lastPolled: {} };
  } catch (_) {
    return { lastPolled: {} };
  }
}

function _saveState(state, overrideDir) {
  try {
    const file = _stateFile(overrideDir);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
    return true;
  } catch (_) {
    return false;
  }
}

function _tokenizeNeeds(needs) {
  const list = Array.isArray(needs) ? needs : (needs ? [needs] : []);
  const tokens = new Set();
  for (const item of list) {
    const text = typeof item === 'string'
      ? item
      : [item && item.title, item && item.category, item && item.gapId, item && item.detail].filter(Boolean).join(' ');
    for (const tok of String(text || '').toLowerCase().split(/[^a-z0-9_-]+/)) {
      if (tok.length >= 2) tokens.add(tok);
    }
  }
  return tokens;
}

/**
 * Select official documentation sources matched to current measured needs.
 * If no needs are supplied, returns the highest-signal default set (capped).
 */
function selectSourcesForNeed(needs, opts = {}) {
  const max = Math.max(1, Math.min(OFFICIAL_DOC_SOURCES.length, Number(opts.maxSources) || MAX_SOURCES_PER_POLL));
  const tokens = _tokenizeNeeds(needs);
  if (tokens.size === 0) return OFFICIAL_DOC_SOURCES.slice(0, max);

  const scored = OFFICIAL_DOC_SOURCES.map((src) => {
    let score = 0;
    for (const t of src.topics) {
      if (tokens.has(t)) score += 2;
      else {
        for (const tok of tokens) {
          if (tok.includes(t) || t.includes(tok)) { score += 1; break; }
        }
      }
    }
    for (const g of src.affectedGapIds || []) {
      if (tokens.has(g.toLowerCase())) score += 3;
    }
    if (tokens.has(src.id)) score += 5;
    return { src, score };
  });

  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.src);
}

/**
 * Parse a raw official feed body into WORLD-INTEL/1.0 signal candidates.
 * Strictly extracts real titles, URLs, and dates — never invents values.
 */
function parseFeed(source, rawBody) {
  let data;
  try {
    data = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
  } catch (_) {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const items = [];

  if (source.format === 'github_releases') {
    for (const rel of data.slice(0, 5)) {
      if (!rel || rel.draft || !rel.html_url || !rel.published_at) continue;
      const name = String(rel.name || rel.tag_name || '').trim();
      if (!name) continue;
      items.push({
        title: `${source.name}: ${name}`.slice(0, 180),
        summary: String(rel.body || '').replace(/\r?\n+/g, ' ').trim().slice(0, 360),
        sourceUrl: String(rel.html_url),
        publishedAt: String(rel.published_at),
        category: source.category,
        confidence: source.confidence,
        affectedGapIds: source.affectedGapIds,
        serviceIds: source.serviceIds,
        targetPaths: source.targetPaths,
      });
    }
  } else if (source.format === 'nodejs_index') {
    // Only take the 3 newest LTS / security releases.
    const picked = data.filter((r) => r && r.version && r.date && (r.lts || r.security)).slice(0, 3);
    for (const r of picked) {
      const label = r.security ? 'SECURITY' : 'LTS';
      items.push({
        title: `Node.js ${r.version} (${label})`,
        summary: `Official Node.js release ${r.version} (LTS: ${r.lts || 'false'}, security: ${Boolean(r.security)}).`,
        sourceUrl: `https://nodejs.org/en/blog/release/${encodeURIComponent(String(r.version))}`,
        publishedAt: String(r.date),
        category: r.security ? 'security_advisory' : 'standards_update',
        confidence: 'primary',
        targetPaths: source.targetPaths,
      });
    }
  } else if (source.format === 'hf_models') {
    for (const m of data.slice(0, 5)) {
      const id = String((m && m.id) || '').trim();
      const createdAt = m && m.createdAt;
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(id) || !createdAt) continue;
      items.push({
        title: `Hugging Face model release: ${id}`,
        summary: `Newly published open model ${id}${m.pipeline_tag ? ` (${m.pipeline_tag})` : ''}.`,
        sourceUrl: `https://huggingface.co/${id}`,
        publishedAt: String(createdAt),
        category: 'ai_model_release',
        confidence: 'primary',
        serviceIds: source.serviceIds,
        targetPaths: source.targetPaths,
      });
    }
  }

  return items;
}

function _defaultFetcher() {
  return require('../../src/commerce/audit-scan').fetchPublic;
}

/**
 * Derive current needs automatically from EVOLVE-PIPE/1.0 queue (fail-soft).
 */
function deriveCurrentNeeds(opts = {}) {
  try {
    const pipe = require('./safe-evolution-pipeline');
    const q = pipe.buildEvolutionQueue({ worldSignals: [] });
    return (q.topProposals || []).slice(0, 8);
  } catch (_) {
    return Array.isArray(opts.fallbackNeeds) ? opts.fallbackNeeds : [];
  }
}

/**
 * Demand-driven, cooldown-gated, anti-SSRF poll of official documentation sources.
 * Records every validated release into WORLD-INTEL/1.0.
 */
async function pollSources(opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const maxSources = Math.max(1, Math.min(MAX_SOURCES_PER_POLL, Number(opts.maxSources) || MAX_SOURCES_PER_POLL));
  const needs = opts.needs != null ? opts.needs : deriveCurrentNeeds();
  const selected = selectSourcesForNeed(needs, { maxSources });
  const state = _loadState(opts.stateDir);
  const fetcher = typeof opts.fetcher === 'function' ? opts.fetcher : _defaultFetcher();

  const results = [];
  let recordedCount = 0;
  let deduplicatedCount = 0;
  let skippedCooldown = 0;

  for (const src of selected) {
    const lastMs = Number(state.lastPolled[src.id] || 0);
    if (!opts.ignoreCooldown && lastMs > 0 && (nowMs - lastMs) < COOLDOWN_MS) {
      skippedCooldown += 1;
      results.push({ id: src.id, status: 'skipped_cooldown' });
      continue;
    }
    try {
      const resp = await fetcher(src.url, { maxBytes: MAX_BYTES, deadlineMs: DEADLINE_MS });
      if (!resp || !resp.ok || Number(resp.status) < 200 || Number(resp.status) >= 300) {
        results.push({ id: src.id, status: 'fetch_failed', httpStatus: resp ? resp.status : null });
        continue;
      }
      const candidates = parseFeed(src, resp.body);
      let added = 0;
      let dup = 0;
      for (const c of candidates) {
        const rec = wib.recordSignal(c, { dir: opts.worldIntelDir, nowMs, persist: opts.persist });
        if (rec.ok) {
          if (rec.deduplicated) dup += 1;
          else added += 1;
        }
      }
      recordedCount += added;
      deduplicatedCount += dup;
      state.lastPolled[src.id] = nowMs;
      results.push({ id: src.id, status: 'ok', parsed: candidates.length, added, deduplicated: dup });
    } catch (err) {
      results.push({ id: src.id, status: 'error', error: String((err && err.message) || err).slice(0, 120) });
    }
  }

  if (opts.persist !== false) _saveState(state, opts.stateDir);

  return {
    ok: true,
    protocol: PROTOCOL,
    polledAt: new Date(nowMs).toISOString(),
    selectedIds: selected.map((s) => s.id),
    recordedCount,
    deduplicatedCount,
    skippedCooldown,
    results,
  };
}

// ─── Opt-in periodic scheduler (pure on require; never starts on import) ────
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const _sched = {
  timer: null,
  running: false,
  inFlight: false,
  intervalMs: DEFAULT_INTERVAL_MS,
  lastRunAt: null,
  lastOk: null,
  lastRecordedCount: 0,
  lastError: null,
  runCount: 0,
};

function getSchedulerStatus() {
  return {
    enabled: process.env.DISABLE_DOC_RADAR_SCHEDULER !== '1',
    running: _sched.running,
    inFlight: _sched.inFlight,
    intervalMs: _sched.intervalMs,
    lastRunAt: _sched.lastRunAt,
    lastOk: _sched.lastOk,
    lastRecordedCount: _sched.lastRecordedCount,
    lastError: _sched.lastError,
    runCount: _sched.runCount,
  };
}

async function _runScheduledTick(opts = {}) {
  if (_sched.inFlight) return { ok: false, skipped: 'in_flight' };
  _sched.inFlight = true;
  try {
    const out = await pollSources(opts);
    _sched.lastRunAt = out.polledAt;
    _sched.lastOk = Boolean(out.ok);
    _sched.lastRecordedCount = Number(out.recordedCount) || 0;
    _sched.lastError = null;
    _sched.runCount += 1;
    return out;
  } catch (err) {
    _sched.lastRunAt = new Date().toISOString();
    _sched.lastOk = false;
    _sched.lastError = String((err && err.message) || err).slice(0, 120);
    _sched.runCount += 1;
    return { ok: false, error: _sched.lastError };
  } finally {
    _sched.inFlight = false;
  }
}

function startScheduler(opts = {}) {
  if (process.env.DISABLE_DOC_RADAR_SCHEDULER === '1') {
    return { started: false, reason: 'disabled_by_env', ...getSchedulerStatus() };
  }
  if (_sched.running && _sched.timer) {
    return { started: false, reason: 'already_running', ...getSchedulerStatus() };
  }
  const envMs = parseInt(process.env.DOC_RADAR_INTERVAL_MS || '', 10);
  const rawMs = opts.intervalMs != null ? Number(opts.intervalMs) : (Number.isFinite(envMs) ? envMs : DEFAULT_INTERVAL_MS);
  const intervalMs = Math.max(60 * 1000, Number.isFinite(rawMs) ? rawMs : DEFAULT_INTERVAL_MS);
  _sched.intervalMs = intervalMs;
  _sched.running = true;

  const tick = () => {
    Promise.resolve(_runScheduledTick(opts)).catch(() => {});
  };
  _sched.timer = setInterval(tick, intervalMs);
  if (_sched.timer && typeof _sched.timer.unref === 'function') _sched.timer.unref();
  if (opts.runImmediately === true) tick();

  return { started: true, ...getSchedulerStatus() };
}

function stopScheduler() {
  if (_sched.timer) {
    clearInterval(_sched.timer);
    _sched.timer = null;
  }
  _sched.running = false;
  return getSchedulerStatus();
}

module.exports = {
  PROTOCOL,
  COOLDOWN_MS,
  DEFAULT_INTERVAL_MS,
  MAX_SOURCES_PER_POLL,
  OFFICIAL_DOC_SOURCES,
  selectSourcesForNeed,
  parseFeed,
  deriveCurrentNeeds,
  pollSources,
  startScheduler,
  stopScheduler,
  getSchedulerStatus,
};
