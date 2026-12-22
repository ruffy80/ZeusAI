'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const replay = require('./cross-workflow-agent');
const rescue = require('./unstructured-data-rescue');

test('offline replay is deterministic, read only and deduplicates events', async () => {
  const x = structuredClone(replay.sample);
  x.tickets.push({ ...x.tickets[0] });
  const result = await replay.run(x);
  assert.deepEqual(result, await replay.run(x));
  assert.deepEqual(result.summary, { received: 3, unique: 2, duplicates: 1, ready: 1, review: 1, tested: 2, mismatches: 0 });
  assert.equal(result.writes, 0);
  assert.match(result.exceptionsCsv, /T4,O9,cancelled_but_invoiced/);
  assert.ok(result.cases.every(c => !c.written));
  x.tickets[2].orderId = 'O8';
  await assert.rejects(replay.run(x), /Conflicting/);
});

test('bad links and ambiguous orders never produce a ready note', async () => {
  const x = structuredClone(replay.sample);
  x.orders.push(x.orders[0]);
  x.orders[1].currency = 'USD';
  const { cases } = await replay.run(x);
  assert.deepEqual(cases.map(c => c.reason), ['ambiguous_order','currency_mismatch']);
  assert.ok(cases.every(c => !c.proposedPrivateNote));
  x.tickets[0].ticketId = '=FORMULA';
  await assert.rejects(replay.run(x), /Invalid ticket/);
});

test('four source replay requires full matching invoice and account linkage', async () => {
  const x = structuredClone(replay.sample);
  x.accounts = [{ accountId: 'A7' }];
  x.invoices = x.orders.map((o, i) => {
    o.invoiceId = x.tickets[i].invoiceId = 'inv' + i;
    return { ...o, status: o.invoiceStatus };
  });
  const options = { tier: 'core', preview: false };
  await assert.rejects(replay.run(x), /Core/);
  assert.equal((await replay.run(x, options)).summary.ready, 1);
  x.invoices[1].accountId = 'other';
  assert.equal((await replay.run(x, options)).cases[1].reason, 'invoice_link_mismatch');
});

test('restricted passages and metadata are excluded on search and citation lookup', async () => {
  const x = structuredClone(rescue.sample);
  x.documents.push({ ...x.documents[0], path: 'hidden.pdf', group: 'other' });
  const result = await rescue.run(x);
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].page, 2);
  assert.doesNotMatch(JSON.stringify(result), /hidden/);
  x.ref = result.hits[0].ref;
  assert.equal((await rescue.run(x)).hits[0].excerpt, result.hits[0].excerpt);
  x.group = 'other';
  assert.deepEqual((await rescue.run(x)).hits, []);
  await assert.rejects(rescue.run(x, { scope: { group: 'bid-team', project: 'BR7' } }), /Access denied/);
});

test('duplicate documents, pinned evidence and ambiguous versions', async () => {
  const x = structuredClone(rescue.sample);
  x.documents.push({ ...x.documents[0], path: 'copy.pdf' });
  x.checks = [{ query: x.query, path: 'terms.pdf', version: 3, excerpt: '14 days' }];
  const result = await rescue.run(x);
  assert.deepEqual(result.units, { submitted: 5, indexed: 3, duplicates: 2 });
  assert.equal(result.checks.found, 1);
  assert.equal(result.checks.thresholdMet, null);
  x.documents.push({ ...x.documents[0], pages: ['different'] });
  await assert.rejects(rescue.run(x), /Conflicting/);
});

test('plain email excludes headers, rejects multipart and scans', async () => {
  const x = structuredClone(rescue.sample);
  const doc = { path: 'mail.eml', project: x.project, group: x.group, version: 1,
    eml: 'Subject: hidden\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nnotice period' };
  x.documents = [doc];
  assert.equal((await rescue.run(x)).hits[0].excerpt, 'notice period');
  doc.eml = 'Content-Type: multipart/mixed\n\nnotice period';
  await assert.rejects(rescue.run(x), /single-part/);
  x.documents = [{ ...rescue.sample.documents[0], pages: [''] }];
  await assert.rejects(rescue.run(x), /OCR/);
});

test('preview caps apply across tiers', async () => {
  const workflow = { ...replay.sample, tickets: Array(6).fill(replay.sample.tickets[0]) };
  const documents = { ...rescue.sample, documents: Array(6).fill(rescue.sample.documents[0]) };
  await assert.rejects(replay.run(workflow, { tier: 'enterprise' }), /1 to 5/);
  await assert.rejects(rescue.run(documents, { tier: 'core' }), /Too many/);
  assert.equal((await rescue.run(documents, { preview: false })).units.indexed, 2);
});
