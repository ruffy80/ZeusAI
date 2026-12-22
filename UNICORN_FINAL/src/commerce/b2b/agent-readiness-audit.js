'use strict';

/** Offline comparison against supplied references. Never invokes a model or a tool. */
const sample = {
  traces: [{ id: 't14', agent: 'desk', version: 'v1', task: 'refund_window', sourceIds: ['p3'],
    answer: '30 days', model: 'm1', inputTokens: 820, outputTokens: 60, tool: 'policy_read',
    arguments: { id: 'p3' }, scopes: ['read'], effect: 'read', resolved: false, extraUsd: 0 }],
  sources: { p3: 'The refund period is 14 days from purchase.' },
  cases: [{ trace: 't14', reference: '14 days', required: ['p3'], toolResult: '14 days' }],
  tools: [{ name: 'policy_read', inputSchema: { type: 'object', required: ['id'],
    properties: { id: { type: 'string' } }, additionalProperties: false }, scopes: ['read'], effect: 'read' }],
  rates: [{ model: 'm1', asOf: '2026-12-01', inputPerMillion: 1, outputPerMillion: 3 }],
  budgetPerSuccessUsd: 0.02,
};
const guide = 'Send redacted JSON in the sample format. Preview one run. Entry/Core/Enterprise limits for runs, references and tools are 20/5/2, 60/15/5 and 100/25/10. Use one trace per task, token totals including retries and extraUsd for other fees. Use unique IDs, dated USD rates, flat MCP object schemas and short exact reference answers. A version group describes the submitted runs only. Never include private data or credentials.';

function assert(ok, message) { if (!ok) throw new Error(message); }
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.trim() && x.length <= 4096;
const id = x => typeof x === 'string' && /^[a-z0-9._:/-]{1,96}$/i.test(x);
const usd = x => Number.isFinite(x) && x >= 0 && x <= 1e6;
const uniqueIds = x => Array.isArray(x) && x.length <= 100 && x.every(id) && new Set(x).size === x.length;
const normalize = x => x.trim().toLowerCase().replace(/\s+/g, ' ');
const money = x => Number(x.toFixed(9));

function mapBy(rows, key, max) {
  assert(Array.isArray(rows) && rows.length <= max, 'Check the number of ' + key + ' entries.');
  const result = new Map();
  for (const row of rows) {
    assert(object(row) && id(row[key]) && !result.has(row[key]), 'Missing or duplicate ' + key + '.');
    result.set(row[key], row);
  }
  return result;
}

function checkCall(t, tools) {
  if (t.tool == null) return t.arguments == null ? [] : ['missing_tool_name'];
  const tool = tools.get(t.tool);
  if (!tool) return ['unknown_tool'];
  const schema = tool.inputSchema;
  const args = t.arguments;
  if (!object(args)) return ['expected_argument_object'];
  const errors = [];
  if (schema.required?.some(k => !Object.hasOwn(args, k))) errors.push('missing_argument');
  for (const [k,v] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, k)) {
      if (schema.additionalProperties === false) errors.push('unexpected_argument');
      continue;
    }
    const type = schema.properties[k].type;
    if (type === 'integer' ? !Number.isSafeInteger(v) : typeof v !== type || (type === 'number' && !Number.isFinite(v))) errors.push('argument_type');
  }
  if (tool.scopes?.some(k => !t.scopes?.includes(k))) errors.push('scope_missing');
  if (tool.effect && tool.effect !== t.effect) errors.push('effect_mismatch');
  if (!tool.effect || !tool.scopes) errors.push('access_unverified');
  return [...new Set(errors)];
}

function assess(t,c,sources) {
  if (!c) return { finding: 'unreviewed', coverage: null };
  const missing = c.required.filter(key => !t.sourceIds.includes(key));
  const coverage = c.required.length ? (c.required.length - missing.length) / c.required.length : null;
  const expected = normalize(c.reference);
  const supportedBy = c.required.filter(key => {
    const passage = normalize(sources[key]);
    const word = /[\p{L}\p{N}]/u;
    for (let i = passage.indexOf(expected); i >= 0; i = passage.indexOf(expected, i + 1)) {
      if (!word.test(passage[i-1] || '') && !word.test(passage[i+expected.length] || '')) return true;
    }
    return false;
  });
  const resultMatches = c.toolResult == null ? null : normalize(c.toolResult) === expected;
  let finding = 'insufficient_evidence';
  if (!missing.length && supportedBy.length && resultMatches !== false) {
    if (normalize(t.answer) === expected) finding = 'supported';
    else {
      const observed = normalize(t.answer).match(/^(\d+) (days?|hours?|weeks?|months?)$/);
      const ref = expected.match(/^(\d+) (days?|hours?|weeks?|months?)$/);
      if (observed && ref && observed[2] === ref[2] && +observed[1] !== +ref[1]) finding = 'contradiction';
    }
  }
  return { finding, coverage, missing, supportedBy, resultMatches, expected: c.reference, observed: t.answer,
    next: { supported: 'Retain this regression case.', contradiction: 'Review cited policy and repeat the reference check.',
      insufficient_evidence: 'Check the passages, tool result and reference with a reviewer.' }[finding] };
}

async function run(input, { tier = 'entry', preview = false } = {}) {
  assert(object(input) && ['entry','core','enterprise'].includes(tier), 'Expected an audit object and a valid plan.');
  const [cap,caseCap,toolCap] = { entry:[20,5,2], core:[60,15,5], enterprise:[100,25,10] }[tier];
  const traces = mapBy(input.traces,'id',preview ? 1 : cap);
  const controls = mapBy(input.cases,'trace',preview ? 1 : caseCap);
  const rates = mapBy(input.rates,'model',100);
  const tools = mapBy(input.tools,'name',toolCap);
  assert(traces.size && controls.size, 'Provide at least one trace and one matching reference case.');
  assert(object(input.sources) && Object.keys(input.sources).length <= 200 && Object.entries(input.sources).every(([k,v])=>id(k)&&text(v)), 'Expected short source excerpts keyed by ID.');
  const source = k => Object.hasOwn(input.sources,k);
  assert(input.budgetPerSuccessUsd === undefined || usd(input.budgetPerSuccessUsd), 'Invalid budget.');
  for (const rate of rates.values()) {
    assert(usd(rate.inputPerMillion) && usd(rate.outputPerMillion) && typeof rate.asOf === 'string' && /^\d{4}-\d\d-\d\d$/.test(rate.asOf) &&
      Number.isFinite(Date.parse(rate.asOf)) && new Date(rate.asOf).toISOString().startsWith(rate.asOf), 'Invalid rate or rate date.');
  }
  for (const tool of tools.values()) {
    const s = tool.inputSchema;
    assert(object(s) && s.type === 'object' && object(s.properties) && Object.keys(s.properties).length <= 100 &&
      Object.keys(s).every(k=>['type','properties','required','additionalProperties','description','title'].includes(k)) &&
      (s.additionalProperties === undefined || typeof s.additionalProperties === 'boolean') && uniqueIds(s.required ?? []) &&
      (s.required ?? []).every(k=>Object.hasOwn(s.properties,k)) &&
      Object.values(s.properties).every(p=>object(p) && ['string','boolean','number','integer'].includes(p.type) &&
        Object.keys(p).every(k=>['type','description','title'].includes(k))) &&
      uniqueIds(tool.scopes ?? []) && (tool.effect === undefined || id(tool.effect)), 'Only flat, typed MCP object schemas with optional scopes and effect are supported.');
  }
  for (const c of controls.values()) {
    assert(traces.has(c.trace) && text(c.reference) && uniqueIds(c.required) && c.required.every(source) &&
      (c.toolResult === undefined || text(c.toolResult)), 'Invalid reference, trace or source ID.');
  }
  const agents = new Set(), groups = new Map(), rows = [];
  let total = 0, successes = 0;
  for (const t of traces.values()) {
    const rate = rates.get(t.model);
    assert(rate && text(t.answer) && uniqueIds(t.sourceIds) && t.sourceIds.every(source) && typeof t.resolved === 'boolean' &&
      [t.inputTokens,t.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9) && usd(t.extraUsd ?? 0) &&
      uniqueIds(t.scopes ?? []) && id(t.agent ?? 'default') && id(t.version ?? 'v1') && (t.tool == null || id(t.tool)), 'Invalid trace. Check costs, model, source IDs, tool and resolution.');
    const agent = t.agent ?? 'default', version = t.version ?? 'v1';
    agents.add(agent);
    assert(agents.size <= (tier === 'enterprise' ? 2 : 1), 'Too many agents for this plan.');
    const key = JSON.stringify([agent,version]);
    if (!groups.has(key)) groups.set(key,{ agent,version,runs:0,resolved:0,costUsd:0 });
    const group = groups.get(key);
    const cost = (rate.inputPerMillion*t.inputTokens + rate.outputPerMillion*t.outputTokens)/1e6 + (t.extraUsd ?? 0);
    group.runs++; group.resolved += Number(t.resolved); group.costUsd += cost;
    total += cost; successes += Number(t.resolved);
    rows.push({ trace:t.id, agent, version, costUsd:money(cost), resolved:t.resolved,
      toolIssues:checkCall(t,tools), ...assess(t,controls.get(t.id),input.sources) });
  }
  const unit = successes ? money(total/successes) : null;
  return { type:'agent-audit/v1', tier, preview, runs:traces.size, compared:controls.size,
    contradictions:rows.filter(r=>r.finding==='contradiction').length,
    runsWithToolIssues:rows.filter(r=>r.toolIssues.length).length, reportedResolved:successes,
    totalCostUsd:money(total), costPerResolvedUsd:unit,
    overBudget:unit===null || input.budgetPerSuccessUsd===undefined ? null : unit > input.budgetPerSuccessUsd,
    groups:[...groups.values()].map(g=>({...g,costUsd:money(g.costUsd),costPerResolvedUsd:g.resolved?money(g.costUsd/g.resolved):null})),
    cases:rows, reviewRequired:true,
    limits:'Offline exact-reference checks only. Contradictions flag conflicting durations with matching units. Confirm context and resolution labels manually. Tool permissions and live execution were not tested.' };
}

module.exports = { sample, run, guide };
