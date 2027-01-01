// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-14T17:36:39.248Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// MULTI-MODEL ROUTER — Zeus AI Unicorn
// Fallback automat între 14 provideri AI cu routing inteligent,
// optimizare de cost, caching și raportare de performanță.
//
// Provideri: DeepSeek, Mistral, Groq, Gemini, Claude, Cohere,
//            OpenAI, OpenRouter, Perplexity, HuggingFace, Together,
//            Fireworks, SambaNova, NVIDIA NIM
// =====================================================================
'use strict';

const axios = require('axios');

// ─── Constante ──────────────────────────────────────────────────────────────
const RETRY_MAX     = parseInt(process.env.AI_RETRY_MAX     || '2', 10);
const RETRY_BASE_MS = parseInt(process.env.AI_RETRY_BASE_MS || '400', 10);
const CACHE_TTL_MS  = parseInt(process.env.AI_CACHE_TTL_MS  || '60000', 10);
const COST_SPIKE_MULTIPLIER = 3; // dacă costul curent > 3x media → comută provider

const SYSTEM_PROMPT =
  'You are Zeus AI Assistant, an expert in business automation, AI, blockchain, ' +
  'payments, and enterprise solutions. Be concise and helpful. ' +
  'You can also respond in Romanian if the user writes in Romanian.';

// ─── Catalog provideri ──────────────────────────────────────────────────────
// cost = USD per 1K tokens (estimat); lower = mai ieftin
// taskTypes: ce task-uri suportă providerul
const PROVIDER_CATALOG = [
  // ── Tier 1: cheapest / general (ideal pentru task-uri simple) ──
  {
    name: 'groq',
    envKey: 'GROQ_API_KEY',
    tier: 'cheap',
    type: 'openai-compat',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama3-8b-8192',
    costPer1KTokens: 0.00007,
    speedScore: 0.99,   // ultra-fast inference
    taskTypes: ['chat', 'simple', 'code'],
    timeout: 15000,
  },
  {
    name: 'deepseek',
    envKey: 'DEEPSEEK_API_KEY',
    tier: 'cheap',
    type: 'openai-compat',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    costPer1KTokens: 0.00027,
    speedScore: 0.90,
    taskTypes: ['chat', 'simple', 'code', 'reasoning'],
    timeout: 30000,
  },
  {
    name: 'mistral',
    envKey: 'MISTRAL_API_KEY',
    tier: 'cheap',
    type: 'openai-compat',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    model: 'mistral-small-latest',
    costPer1KTokens: 0.001,
    speedScore: 0.88,
    taskTypes: ['chat', 'simple', 'reasoning'],
    timeout: 25000,
  },
  {
    name: 'together',
    envKey: 'TOGETHER_API_KEY',
    tier: 'cheap',
    type: 'openai-compat',
    endpoint: 'https://api.together.xyz/v1/chat/completions',
    model: 'meta-llama/Llama-3-8b-chat-hf',
    costPer1KTokens: 0.0002,
    speedScore: 0.85,
    taskTypes: ['chat', 'simple', 'code'],
    timeout: 30000,
  },
  {
    name: 'fireworks',
    envKey: 'FIREWORKS_API_KEY',
    tier: 'cheap',
    type: 'openai-compat',
    endpoint: 'https://api.fireworks.ai/inference/v1/chat/completions',
    model: 'accounts/fireworks/models/llama-v3-8b-instruct',
    costPer1KTokens: 0.0002,
    speedScore: 0.87,
    taskTypes: ['chat', 'simple', 'embedding'],
    timeout: 25000,
  },
  // ── Tier 2: mid-range (bun compromis cost/calitate) ──
  {
    name: 'gemini',
    envKey: 'GEMINI_API_KEY',
    tier: 'mid',
    type: 'google',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent',
    model: 'gemini-1.5-flash',
    costPer1KTokens: 0.00035,
    speedScore: 0.92,
    taskTypes: ['chat', 'complex', 'reasoning', 'search'],
    timeout: 25000,
  },
  {
    name: 'cohere',
    envKey: 'COHERE_API_KEY',
    tier: 'mid',
    type: 'cohere',
    endpoint: 'https://api.cohere.com/v1/chat',
    model: 'command-r',
    costPer1KTokens: 0.0005,
    speedScore: 0.85,
    taskTypes: ['chat', 'embedding', 'search'],
    timeout: 25000,
  },
  {
    name: 'huggingface',
    envKey: 'HUGGINGFACE_API_KEY',
    tier: 'mid',
    type: 'huggingface',
    endpoint: 'https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3',
    model: 'Mistral-7B-Instruct-v0.3',
    costPer1KTokens: 0.0002,
    speedScore: 0.75,
    taskTypes: ['chat', 'simple', 'embedding'],
    timeout: 30000,
  },
  {
    name: 'sambanova',
    envKey: 'SAMBANOVA_API_KEY',
    tier: 'mid',
    type: 'openai-compat',
    endpoint: 'https://fast-api.snova.ai/v1/chat/completions',
    model: 'Meta-Llama-3.1-8B-Instruct',
    costPer1KTokens: 0.0002,
    speedScore: 0.90,
    taskTypes: ['chat', 'simple', 'reasoning'],
    timeout: 25000,
  },
  {
    name: 'nvidia-nim',
    envKey: 'NVIDIA_NIM_API_KEY',
    tier: 'mid',
    type: 'openai-compat',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    model: 'meta/llama3-8b-instruct',
    costPer1KTokens: 0.0002,
    speedScore: 0.92,
    taskTypes: ['chat', 'simple', 'code'],
    timeout: 25000,
  },
  // ── Tier 3: premium (task-uri complexe, search cu reasoning) ──
  {
    name: 'openai',
    envKey: 'OPENAI_API_KEY',
    tier: 'premium',
    type: 'openai-compat',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    costPer1KTokens: 0.00015,
    speedScore: 0.90,
    taskTypes: ['chat', 'complex', 'code', 'reasoning'],
    timeout: 25000,
  },
  {
    name: 'perplexity',
    envKey: 'PERPLEXITY_API_KEY',
    tier: 'premium',
    type: 'openai-compat',
    endpoint: 'https://api.perplexity.ai/chat/completions',
    model: 'llama-3.1-sonar-small-128k-online',
    costPer1KTokens: 0.0002,
    speedScore: 0.85,
    taskTypes: ['search', 'reasoning', 'complex'],
    timeout: 30000,
  },
  {
    name: 'openrouter',
    envKey: 'OPENROUTER_API_KEY',
    tier: 'premium',
    type: 'openai-compat',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.1-8b-instruct:free',
    costPer1KTokens: 0.0,
    speedScore: 0.80,
    taskTypes: ['chat', 'simple', 'complex', 'reasoning'],
    timeout: 30000,
    extraHeaders: { 'HTTP-Referer': 'https://zeus-ai.app', 'X-Title': 'Zeus AI Unicorn' },
  },
  {
    name: 'claude',
    envKey: 'ANTHROPIC_API_KEY',
    tier: 'premium',
    type: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    model: 'claude-3-5-haiku-20241022',
    costPer1KTokens: 0.0008,
    speedScore: 0.90,
    taskTypes: ['complex', 'reasoning', 'code', 'chat'],
    timeout: 30000,
  },
];

// ─── Routing strategy per task-type ──────────────────────────────────────────
// Definește ordinea preferată de providers pentru fiecare tip de task
const TASK_ROUTING = {
  chat:      ['groq', 'deepseek', 'mistral', 'together', 'gemini', 'openai', 'openrouter', 'claude'],
  simple:    ['groq', 'deepseek', 'mistral', 'fireworks', 'together', 'sambanova', 'nvidia-nim', 'openrouter'],
  complex:   ['claude', 'gemini', 'openai', 'perplexity', 'deepseek', 'mistral'],
  code:      ['deepseek', 'groq', 'openai', 'claude', 'nvidia-nim', 'fireworks'],
  reasoning: ['deepseek', 'perplexity', 'claude', 'gemini', 'mistral', 'sambanova'],
  search:    ['perplexity', 'gemini', 'cohere', 'openai'],
  embedding: ['cohere', 'fireworks', 'huggingface', 'openai'],
  rare:      ['openrouter', 'together', 'huggingface'],
  llama:     ['sambanova', 'nvidia-nim', 'groq', 'together'],
};

// ─── Retry cu exponential backoff ─────────────────────────────────────────────
async function withBackoff(fn, maxAttempts, baseMs) {
  let lastErr;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      if (status && status >= 400 && status < 500 && status !== 429) throw err;
      if (attempt < maxAttempts - 1) {
        const delay = baseMs * Math.pow(2, attempt) + Math.random() * 100;
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

// ─── Construcție mesaje OpenAI-compatibil ─────────────────────────────────────
function buildMessages(message, history, systemPrompt) {
  const sys = systemPrompt || SYSTEM_PROMPT;
  return [
    { role: 'system', content: sys },
    ...history.slice(-6).map(m => ({ role: m.role, content: String(m.content) })),
    { role: 'user', content: String(message) },
  ];
}

// ─── Apel provider specific ───────────────────────────────────────────────────
async function callProvider(provider, message, history, systemPrompt, maxTokens) {
  const key = process.env[provider.envKey];
  if (!key || key.length < 8 || key.includes('your_')) return null;

  const msgs = buildMessages(message, history, systemPrompt);
  const tokens = maxTokens || 500;

  // ── OpenAI-compatible ──
  if (provider.type === 'openai-compat') {
    const headers = {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...(provider.extraHeaders || {}),
    };
    let modelId = provider.model;
    if (provider.name === 'openrouter') {
      try {
        const leased = require('./model-lease-os').resolveOpenRouterModel();
        if (leased) modelId = leased;
      } catch (_) { /* keep catalog default */ }
    }
    const resp = await axios.post(
      provider.endpoint,
      { model: modelId, messages: msgs, max_tokens: tokens, temperature: 0.7 },
      { headers, timeout: provider.timeout }
    );
    const text = resp.data.choices?.[0]?.message?.content || '';
    return { reply: text, model: provider.name + ':' + modelId };
  }

  // ── Anthropic Claude ──
  if (provider.type === 'anthropic') {
    const userMessages = [
      ...history.slice(-6).map(m => ({ role: m.role, content: String(m.content) })),
      { role: 'user', content: String(message) },
    ];
    const resp = await axios.post(
      provider.endpoint,
      { model: provider.model, system: systemPrompt || SYSTEM_PROMPT, messages: userMessages, max_tokens: tokens },
      {
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
        timeout: provider.timeout,
      }
    );
    return { reply: resp.data.content?.[0]?.text || '', model: provider.name + ':' + provider.model };
  }

  // ── Google Gemini ──
  if (provider.type === 'google') {
    const contents = [
      ...history.slice(-6).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content) }],
      })),
      { role: 'user', parts: [{ text: String(message) }] },
    ];
    const resp = await axios.post(
      `${provider.endpoint}?key=${key}`,
      {
        system_instruction: { parts: [{ text: systemPrompt || SYSTEM_PROMPT }] },
        contents,
        generationConfig: { maxOutputTokens: tokens, temperature: 0.7 },
      },
      { headers: { 'Content-Type': 'application/json' }, timeout: provider.timeout }
    );
    const text = resp.data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { reply: text, model: provider.name + ':' + provider.model };
  }

  // ── Cohere ──
  if (provider.type === 'cohere') {
    const chatHistory = history.slice(-6).map(m => ({
      role: m.role === 'assistant' ? 'CHATBOT' : 'USER',
      message: String(m.content),
    }));
    const resp = await axios.post(
      provider.endpoint,
      {
        model: provider.model,
        message: String(message),
        chat_history: chatHistory,
        preamble: systemPrompt || SYSTEM_PROMPT,
        max_tokens: tokens,
        temperature: 0.7,
      },
      { headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, timeout: provider.timeout }
    );
    return { reply: resp.data.text || '', model: provider.name + ':' + provider.model };
  }

  // ── HuggingFace Inference API ──
  if (provider.type === 'huggingface') {
    const prompt = `<s>[INST] ${String(message)} [/INST]`;
    const resp = await axios.post(
      provider.endpoint,
      { inputs: prompt, parameters: { max_new_tokens: tokens, temperature: 0.7 } },
      { headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, timeout: provider.timeout }
    );
    const text = Array.isArray(resp.data) ? (resp.data[0]?.generated_text || '') : (resp.data?.generated_text || '');
    // Elimină promptul din răspuns dacă e inclus
    const clean = text.replace(prompt, '').trim();
    return { reply: clean, model: provider.name + ':' + provider.model };
  }

  return null;
}

// ─── Performance stats ────────────────────────────────────────────────────────
const _stats = {};
PROVIDER_CATALOG.forEach(p => {
  _stats[p.name] = {
    calls: 0,
    successes: 0,
    errors: 0,
    totalLatencyMs: 0,
    totalTokensCost: 0,
    lastError: null,
    lastUsed: null,
    avgLatencyMs: 0,
    errorRate: 0,
  };
});

function _recordSuccess(name, latencyMs, estimatedCost, taskType) {
  const s = _stats[name];
  if (!s) return;
  s.calls++;
  s.successes++;
  s.totalLatencyMs += latencyMs;
  s.totalTokensCost += estimatedCost || 0;
  s.lastUsed = Date.now();
  s.avgLatencyMs = Math.round(s.totalLatencyMs / s.successes);
  s.errorRate = s.errors / s.calls;
  // Per-taskType bookkeeping (additive · #1 conversion-aware scoring source).
  if (taskType) {
    if (!_taskStats[name]) _taskStats[name] = {};
    if (!_taskStats[name][taskType]) _taskStats[name][taskType] = { calls: 0, successes: 0, monetized: 0 };
    _taskStats[name][taskType].calls++;
    _taskStats[name][taskType].successes++;
  }
  // Half-open success → close the breaker.
  const br = _breakers[name];
  if (br && br.state !== 'closed') {
    br.state = 'closed';
    br.failuresInWindow = 0;
    br.openedAt = 0;
  }
}

function _recordError(name, errMsg, taskType) {
  const s = _stats[name];
  if (!s) return;
  s.calls++;
  s.errors++;
  s.lastError = errMsg;
  s.errorRate = s.errors / s.calls;
  if (taskType) {
    if (!_taskStats[name]) _taskStats[name] = {};
    if (!_taskStats[name][taskType]) _taskStats[name][taskType] = { calls: 0, successes: 0, monetized: 0 };
    _taskStats[name][taskType].calls++;
  }
  // ── Circuit-breaker (#4): 5 failures in 60s → open for 5 minutes ──
  const now = Date.now();
  if (!_breakers[name]) _breakers[name] = { state: 'closed', failuresInWindow: 0, windowStart: now, openedAt: 0 };
  const br = _breakers[name];
  if (now - br.windowStart > BREAKER_WINDOW_MS) { br.windowStart = now; br.failuresInWindow = 0; }
  br.failuresInWindow++;
  if (br.state === 'closed' && br.failuresInWindow >= BREAKER_FAIL_THRESHOLD) {
    br.state = 'open';
    br.openedAt = now;
    console.warn(`[MultiRouter] circuit OPEN for ${name} (${BREAKER_FAIL_THRESHOLD} fails in ${BREAKER_WINDOW_MS / 1000}s) — cooldown ${BREAKER_COOLDOWN_MS / 1000}s`);
  }
}

// ── Per-taskType + breaker state (additive · #1 + #4) ────────────────────────
const _taskStats = {}; // { [provider]: { [taskType]: { calls, successes, monetized } } }
const _breakers = {};  // { [provider]: { state, failuresInWindow, windowStart, openedAt } }
const BREAKER_FAIL_THRESHOLD = parseInt(process.env.AI_BREAKER_FAILS || '5', 10);
const BREAKER_WINDOW_MS = parseInt(process.env.AI_BREAKER_WINDOW_MS || '60000', 10);
const BREAKER_COOLDOWN_MS = parseInt(process.env.AI_BREAKER_COOLDOWN_MS || '300000', 10);

function _breakerAllows(name) {
  const br = _breakers[name];
  if (!br) return true;
  if (br.state === 'closed') return true;
  if (br.state === 'open') {
    const elapsed = Date.now() - br.openedAt;
    if (elapsed >= BREAKER_COOLDOWN_MS) {
      // Half-open: allow one canary probe; if it succeeds in _recordSuccess
      // we close the breaker, otherwise _recordError keeps it open.
      br.state = 'half-open';
      return true;
    }
    return false;
  }
  // half-open: one canary already in flight; allow it.
  return true;
}

/**
 * Externally tag a provider response as "monetized" (e.g. resulting offer
 * converted to a paid checkout). Drives #1 conversion-aware scoring without
 * changing the existing TASK_ROUTING fallback chain.
 */
function recordOutcome(provider, taskType, kind) {
  if (!provider || !taskType) return;
  if (!_taskStats[provider]) _taskStats[provider] = {};
  if (!_taskStats[provider][taskType]) _taskStats[provider][taskType] = { calls: 0, successes: 0, monetized: 0 };
  if ((kind || 'monetized') === 'monetized') _taskStats[provider][taskType].monetized++;
}

// ─── Cache inteligent (enhanced via ai-smart-cache) ──────────────────────────
// Lazy load (issue #1292, Tier-1 Rule 2): ai-smart-cache is required on first
// use only, never at import time, so a plain require() of this router cannot
// start cache timers transitively. Falls back to the local cache when the
// module is unavailable.
let _smartCache = null;
let _smartCacheTried = false;
function _getSmartCache() {
  if (!_smartCacheTried) {
    _smartCacheTried = true;
    try { _smartCache = require('./ai-smart-cache'); } catch { /* fallback la cache local */ }
  }
  return _smartCache;
}

const _cache = new Map();

function _cacheKey(message, taskType) {
  return taskType + ':' + String(message).slice(0, 200);
}

function _getCache(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) { _cache.delete(key); return null; }
  return entry.value;
}

function _setCache(key, value) {
  if (_cache.size > 500) {
    // Elimină cel mai vechi entry
    const firstKey = _cache.keys().next().value;
    _cache.delete(firstKey);
  }
  _cache.set(key, { value, ts: Date.now() });
}

// ─── Cost spike detection ─────────────────────────────────────────────────────
const _recentCosts = {}; // name → ultimele 10 costuri
function _isCostSpike(name, currentCost) {
  if (!_recentCosts[name]) _recentCosts[name] = [];
  const arr = _recentCosts[name];
  if (arr.length >= 10) arr.shift();
  arr.push(currentCost);
  if (arr.length < 3) return false;
  const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
  return currentCost > avg * COST_SPIKE_MULTIPLIER;
}

// ─── Selectare providers în ordine pentru task-type ───────────────────────────
function _getOrderedProviders(taskType) {
  const order = TASK_ROUTING[taskType] || TASK_ROUTING.chat;
  const catalog = new Map(PROVIDER_CATALOG.map(p => [p.name, p]));

  // Construiește lista în ordinea definită în routing
  const ordered = order
    .map(name => catalog.get(name))
    .filter(Boolean);

  // Adaugă orice provider necatalogat în routing (safety net)
  const seen = new Set(ordered.map(p => p.name));
  PROVIDER_CATALOG.forEach(p => {
    if (!seen.has(p.name)) ordered.push(p);
  });

  // ── #1 Conversion-aware re-rank ──
  // If any configured provider has historical monetized outcomes for this
  // taskType, sort the routing list (NOT the safety-net tail) by:
  //   monetized DESC, then successRate DESC, then original index ASC.
  // This is purely a re-ordering inside the existing candidate set — no new
  // providers are introduced, no providers are dropped. Backwards-compatible
  // when _taskStats is empty (cold start) since the original order is kept.
  const stats = _taskStats;
  const headLen = order.length;
  const head = ordered.slice(0, headLen);
  const tail = ordered.slice(headLen);
  const hasSignal = head.some(p => {
    const t = stats[p.name] && stats[p.name][taskType];
    return t && (t.monetized > 0 || t.calls >= 5);
  });
  if (hasSignal) {
    const origIdx = new Map(head.map((p, i) => [p.name, i]));
    head.sort((a, b) => {
      const ta = (stats[a.name] && stats[a.name][taskType]) || { calls: 0, successes: 0, monetized: 0 };
      const tb = (stats[b.name] && stats[b.name][taskType]) || { calls: 0, successes: 0, monetized: 0 };
      if (tb.monetized !== ta.monetized) return tb.monetized - ta.monetized;
      const sra = ta.calls ? ta.successes / ta.calls : 0;
      const srb = tb.calls ? tb.successes / tb.calls : 0;
      if (Math.abs(srb - sra) > 0.05) return srb - sra;
      return origIdx.get(a.name) - origIdx.get(b.name);
    });
  }
  return head.concat(tail);
}

function _keyConfigured(provider) {
  const key = process.env[provider.envKey];
  return Boolean(key && String(key).length >= 8 && !String(key).includes('your_'));
}

/**
 * Pick one provider for a task by catalog cost and speed.
 * Configured keys win over a cheaper provider that has no key.
 * With no keys, the cheapest/fastest catalog match is still returned
 * so the caller can record the choice without pretending an API call ran.
 */
function chooseProvider(taskType = 'simple') {
  const type = TASK_ROUTING[taskType] ? taskType : 'simple';
  const ordered = _getOrderedProviders(type);
  const pool = ordered.filter((p) => Array.isArray(p.taskTypes) && p.taskTypes.includes(type));
  const candidates = pool.length ? pool : ordered;
  const score = (p) => p.costPer1KTokens + (1 - p.speedScore) * 0.001;
  const ranked = candidates.slice().sort((a, b) => score(a) - score(b));
  const configured = ranked.filter(_keyConfigured);
  const winner = (configured.length ? configured : ranked)[0] || null;
  if (!winner) return null;
  return {
    provider: winner.name,
    model: winner.model,
    taskType: type,
    costPer1KTokens: winner.costPer1KTokens,
    speedScore: winner.speedScore,
    configured: _keyConfigured(winner),
    reason: configured.length
      ? 'lowest cost then highest speed among providers with a configured key'
      : 'lowest cost then highest speed in the catalog; no provider key is configured',
  };
}

// ─── API principal: ask() ──────────────────────────────────────────────────────
/**
 * Trimite un mesaj la cel mai bun provider disponibil cu fallback automat.
 *
 * @param {string} message          - Mesajul utilizatorului
 * @param {object} [options]
 * @param {string} [options.taskType='chat'] - 'chat'|'simple'|'complex'|'code'|'reasoning'|'search'|'embedding'|'rare'|'llama'
 * @param {string} [options.systemPrompt]   - Prompt sistem custom
 * @param {number} [options.maxTokens=500]  - Tokeni maximi în răspuns
 * @param {Array}  [options.history=[]]     - Istoricul conversației
 * @param {boolean}[options.useCache=true]  - Activează cache
 * @returns {Promise<{reply:string, model:string, provider:string, latencyMs:number}|null>}
 */
async function ask(message, options = {}) {
  const {
    taskType = 'chat',
    systemPrompt,
    maxTokens = 500,
    history = [],
    useCache = true,
    subscriber = null,
    costGuardDeps = null,
  } = options;

  // COST-CAP/1.0: fail-closed per-subscriber budget check before any LLM work.
  if (subscriber && typeof subscriber === 'object') {
    let costGuard;
    try {
      costGuard = (costGuardDeps && costGuardDeps.guard) || require('../../src/commerce/subscriber-cost-guard');
    } catch (_) {
      const err = new Error('cost_guard_unavailable');
      err.code = 'cost_guard_unavailable';
      err.mode = 'deterministic_only';
      throw err;
    }
    const nextCallEstUsd = subscriber.nextCallEstUsd != null
      ? Number(subscriber.nextCallEstUsd)
      : (maxTokens / 1000) * 0.001;
    const budget = costGuard.checkSubscriberBudget(
      { ...subscriber, nextCallEstUsd },
      costGuardDeps || undefined
    );
    if (!budget || !budget.allowed) {
      const err = new Error('cost_cap_exceeded');
      err.code = 'cost_cap_exceeded';
      err.mode = 'deterministic_only';
      err.budget = budget;
      throw err;
    }
  }

  // Cache check (doar pentru răspunsuri non-history)
  if (useCache && history.length === 0) {
    // Prefer smart cache (mai inteligent + LRU + cost tracking)
    const smartCache = _getSmartCache();
    if (smartCache) {
      const sc = smartCache.get(message, { taskType });
      if (sc) return { ...sc, fromCache: true };
    } else {
      const ck = _cacheKey(message, taskType);
      const cached = _getCache(ck);
      if (cached) return { ...cached, fromCache: true };
    }
  }

  const providers = _getOrderedProviders(taskType);
  const skipped = [];

  for (const provider of providers) {
    // Verifică dacă cheia e configurată
    const key = process.env[provider.envKey];
    if (!key || key.length < 8 || key.includes('your_')) continue;

    // Evită provideri cu rata de eroare > 80% (circuit breaker simplu)
    const st = _stats[provider.name];
    if (st && st.calls >= 5 && st.errorRate > 0.8) {
      skipped.push(provider.name);
      continue;
    }

    // ── #4 Circuit-breaker: skip providers in OPEN state until cooldown ──
    if (!_breakerAllows(provider.name)) {
      skipped.push(provider.name + ':breaker-open');
      continue;
    }

    const t0 = Date.now();
    try {
      const result = await withBackoff(
        () => callProvider(provider, message, history, systemPrompt, maxTokens),
        RETRY_MAX,
        RETRY_BASE_MS
      );

      if (!result || !result.reply) continue;

      const latencyMs = Date.now() - t0;
      const estimatedCost = (maxTokens / 1000) * provider.costPer1KTokens;

      // Cost spike → log avertisment dar continuă (deja am răspuns)
      if (_isCostSpike(provider.name, estimatedCost)) {
        console.warn(`[MultiRouter] Cost spike detectat la ${provider.name}: ${estimatedCost.toFixed(6)} USD`);
      }

      _recordSuccess(provider.name, latencyMs, estimatedCost, taskType);

      let costRecorded;
      if (subscriber && typeof subscriber === 'object') {
        try {
          const costGuard = (costGuardDeps && costGuardDeps.guard) || require('../../src/commerce/subscriber-cost-guard');
          costGuard.recordSubscriberUsage({
            skuId: subscriber.skuId,
            subscriberId: subscriber.subscriberId,
            provider: provider.name,
            model: result.model,
            tokens: maxTokens,
            costUsd: subscriber.actualCostUsd != null ? Number(subscriber.actualCostUsd) : estimatedCost,
          }, costGuardDeps || undefined);
          costRecorded = true;
        } catch (_) {
          costRecorded = false;
        }
      }

      const response = {
        reply: result.reply,
        model: result.model,
        provider: provider.name,
        taskType,
        latencyMs,
        estimatedCostUSD: estimatedCost,
        fromCache: false,
        ...(costRecorded !== undefined ? { costRecorded } : {}),
      };

      // Pune în cache dacă nu are history
      if (useCache && history.length === 0) {
        const smartCacheForSet = _getSmartCache();
        if (smartCacheForSet) {
          smartCacheForSet.set(message, { taskType }, response, {
            costUsd:   estimatedCost,
            latencyMs: latencyMs,
          });
        } else {
          _setCache(_cacheKey(message, taskType), response);
        }
      }

      return response;

    } catch (err) {
      const latencyMs = Date.now() - t0;
      const errMsg = err.response?.data?.error?.message || err.message || 'unknown';
      _recordError(provider.name, errMsg, taskType);
      console.error(`[MultiRouter] ${provider.name} eșuat (${latencyMs}ms): ${errMsg}`);
      // Continuă cu următorul provider
    }
  }

  // Toți providerii au eșuat. Throttle the warning so a misconfigured runtime
  // (no API keys, no Ollama) does not flood the log every minute.
  const _now = Date.now();
  if (!global.__mrFailLog) global.__mrFailLog = new Map();
  const _last = global.__mrFailLog.get(taskType) || 0;
  if (_now - _last > 60_000) {
    global.__mrFailLog.set(taskType, _now);
    console.warn(`[MultiRouter] Toți providerii au eșuat pentru taskType=${taskType}. Skipped: ${skipped.join(', ')}`);
  }
  return null;
}

// ─── Raport de performanță ────────────────────────────────────────────────────
/**
 * Generează un raport detaliat al performanței pentru toți providerii.
 */
function getPerformanceReport() {
  const providerReports = PROVIDER_CATALOG.map(p => {
    const key = process.env[p.envKey];
    const configured = Boolean(key && key.length >= 8 && !key.includes('your_'));
    const s = _stats[p.name] || {};

    return {
      provider: p.name,
      tier: p.tier,
      configured,
      taskTypes: p.taskTypes,
      costPer1KTokens: p.costPer1KTokens,
      costPer1MTokens: p.costPer1KTokens * 1000,
      speedScore: p.speedScore,
      // Runtime stats
      totalCalls: s.calls || 0,
      successRate: s.calls ? ((s.successes / s.calls) * 100).toFixed(1) + '%' : 'N/A',
      errorRate: s.calls ? ((s.errors / s.calls) * 100).toFixed(1) + '%' : 'N/A',
      avgLatencyMs: s.avgLatencyMs || 0,
      totalCostUSD: (s.totalTokensCost || 0).toFixed(6),
      lastError: s.lastError || null,
      lastUsed: s.lastUsed ? new Date(s.lastUsed).toISOString() : null,
      // Scor combinat (lower = better pentru routing)
      routingScore: configured
        ? (p.costPer1KTokens * 10 + (1 - p.speedScore) + (s.errorRate || 0) * 5).toFixed(4)
        : '∞',
    };
  });

  // Sortare după routing score (mai mic = prioritate mai mare)
  const sorted = [...providerReports]
    .filter(r => r.configured)
    .sort((a, b) => parseFloat(a.routingScore) - parseFloat(b.routingScore));

  const totalConfigured = providerReports.filter(r => r.configured).length;
  const cacheHits = [..._cache.values()].length;

  return {
    timestamp: new Date().toISOString(),
    summary: {
      totalProviders: PROVIDER_CATALOG.length,
      configuredProviders: totalConfigured,
      cacheEntries: cacheHits,
      cacheTTLSeconds: Math.round(CACHE_TTL_MS / 1000),
    },
    routing: {
      cheapTier: PROVIDER_CATALOG.filter(p => p.tier === 'cheap').map(p => p.name),
      midTier:   PROVIDER_CATALOG.filter(p => p.tier === 'mid').map(p => p.name),
      premiumTier: PROVIDER_CATALOG.filter(p => p.tier === 'premium').map(p => p.name),
      taskRouting: TASK_ROUTING,
    },
    recommendations: sorted.slice(0, 3).map(r => ({
      provider: r.provider,
      reason: `Cost: $${r.costPer1MTokens}/1M tokens, Latency: ${r.avgLatencyMs}ms, Errors: ${r.errorRate}`,
    })),
    providers: providerReports,
    profitOptimization: {
      enabled: true,
      simpleTaskProviders: ['groq', 'deepseek', 'mistral'],
      complexTaskProviders: ['claude', 'gemini'],
      embeddingProviders:   ['cohere', 'fireworks'],
      searchProviders:      ['perplexity'],
      rareModelProviders:   ['openrouter'],
      llamaProviders:       ['sambanova', 'nvidia-nim'],
    },
  };
}

// ─── Status rapid ─────────────────────────────────────────────────────────────
function getStatus() {
  return {
    active: true,
    totalProviders: PROVIDER_CATALOG.length,
    configuredProviders: PROVIDER_CATALOG.filter(p => {
      const k = process.env[p.envKey];
      return k && k.length >= 8 && !k.includes('your_');
    }).length,
    providers: PROVIDER_CATALOG.map(p => {
      const k = process.env[p.envKey];
      const configured = Boolean(k && k.length >= 8 && !k.includes('your_'));
      const s = _stats[p.name] || {};
      return {
        name: p.name,
        tier: p.tier,
        configured,
        taskTypes: p.taskTypes,
        costPer1MTokens: p.costPer1KTokens * 1000,
        calls: s.calls || 0,
        errorRate: s.calls ? ((s.errors / s.calls) * 100).toFixed(1) + '%' : '0%',
        avgLatencyMs: s.avgLatencyMs || 0,
      };
    }),
    cacheSize: _cache.size,
    timestamp: new Date().toISOString(),
  };
}

// ─── Resetare statistici ──────────────────────────────────────────────────────
function resetStats() {
  PROVIDER_CATALOG.forEach(p => {
    _stats[p.name] = {
      calls: 0, successes: 0, errors: 0,
      totalLatencyMs: 0, totalTokensCost: 0,
      lastError: null, lastUsed: null,
      avgLatencyMs: 0, errorRate: 0,
    };
  });
  _cache.clear();
}

// ─── Export ────────────────────────────────────────────────────────────────────
module.exports = {
  ask,
  chooseProvider,
  getStatus,
  getPerformanceReport,
  resetStats,
  recordOutcome,
  PROVIDER_CATALOG,
  TASK_ROUTING,
};
