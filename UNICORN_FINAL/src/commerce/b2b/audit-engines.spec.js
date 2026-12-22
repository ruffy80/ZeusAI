'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const agent = require('./agent-readiness-audit');
const compliance = require('./ai-compliance-audit');

test('offline reference audit distinguishes a conflict, a match and absent evidence', async () => {
  const data = structuredClone(agent.sample);
  const initial = await agent.run(data, {preview:true});
  assert.equal(initial.cases[0].finding, 'contradiction');
  assert.equal(initial.totalCostUsd, 0.001);
  assert.equal(initial.costPerResolvedUsd, null);
  const trace = data.traces[0];
  trace.answer = '14 days';
  trace.resolved = true;
  assert.equal((await agent.run(data)).cases[0].finding, 'supported');
  data.sources.p3 = '114 days';
  assert.equal((await agent.run(data)).cases[0].finding, 'insufficient_evidence');
  trace.sourceIds = [];
  assert.equal((await agent.run(data)).cases[0].coverage, 0);
  data.cases[0].required = [];
  assert.equal((await agent.run(data)).cases[0].coverage, null);
});

test('audit checks schema, access and effect and includes failed runs in cost', async () => {
  const data = structuredClone(agent.sample);
  data.traces.push({...data.traces[0], id:'t2', tool:'undeclared', resolved:true, extraUsd:1});
  Object.assign(data.traces[0], {arguments:{id:42}, scopes:[], effect:'write'});
  const audit = await agent.run(data);
  assert.deepEqual(audit.cases[0].toolIssues, ['argument_type','scope_missing','effect_mismatch']);
  assert.deepEqual(audit.cases[1].toolIssues,['unknown_tool']);
  assert.equal(audit.costPerResolvedUsd, 1.002);
  assert.equal(audit.overBudget,true);
  await assert.rejects(agent.run(data,{preview:true}), /number/);
  data.traces[1].id = data.traces[0].id;
  await assert.rejects(agent.run(data), /duplicate/);
});

test('rejects broken citations and invalid rates', async () => {
  const data = structuredClone(agent.sample);
  await assert.rejects(agent.run({...data,sources:{}}), /reference/);
  data.rates[0].asOf = '2026-02-31';
  await assert.rejects(agent.run(data), /rate/);
});

test('compliance draft reports gaps and mismatches without approving evidence', async () => {
  const data = structuredClone(compliance.sample);
  const draft = await compliance.run(data,{preview:true});
  assert.equal(draft.summary.mismatches, 1);
  assert.equal(draft.summary.missing, 6);
  assert.equal(draft.matrix[0].evidenceState,'submitted_unverified');
  assert.ok(draft.matrix.every(row => row.applicability === 'undecided'));
  assert.equal(draft.reviewRequired, true);
  data.systems[0].escalation = true;
  assert.equal((await compliance.run(data)).status, 'specialist_hold');
});

test('evidence stays with the declared vendor and system', async () => {
  const data = structuredClone(compliance.sample);
  data.systems[0].vendors.push('V2','V3');
  data.documents.push({...data.documents[0],id:'D2',control:'vendor',vendor:'V2'});
  await assert.rejects(compliance.run(data), /vendors/);
  const draft = await compliance.run(data,{tier:'core'});
  assert.deepEqual(draft.matrix.filter(row=>row.vendor).map(r=>r.evidence.length),[0,1,0]);
  data.tests[0].source = 'unknown';
  await assert.rejects(compliance.run(data,{tier:'core'}), /grounding/);
});
