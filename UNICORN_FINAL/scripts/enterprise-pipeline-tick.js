#!/usr/bin/env node
'use strict';

/**
 * Enterprise pipeline tick — run by cron every 6 hours.
 * Runs due kickoff pipelines (portfolio scan -> proposal -> pack ->
 * PDF -> checklist -> email) and parks them at the owner legal gate.
 * It never signs anything: node scripts/enterprise-pipeline-tick.js [--force]
 */

const path = require('path');

function importCustomQuotes(pipe) {
  // Reuse the existing lead capture: the Custom Quote form posts to
  // /api/lead (source "custom-quote"), which appends to the inbound
  // leads file. Import those into the enterprise pipeline state as
  // custom_quote records. Fail-safe: a missing/unreadable leads file
  // imports nothing and never blocks the pipeline run.
  const fs = require('fs');
  const candidates = [
    process.env.INBOUND_LEADS_FILE,
    process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'leads', 'inbound-leads.jsonl') : null,
    path.join(process.cwd(), 'data', 'leads', 'inbound-leads.jsonl'),
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      const lines = fs.readFileSync(file, 'utf8').split('\n').slice(-2000);
      const leads = lines.map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
      return pipe.importCustomQuoteLeads(leads).length;
    } catch (_) { /* try next candidate */ }
  }
  return 0;
}

async function main() {
  const pipe = require(path.join(__dirname, '..', 'src', 'commerce', 'enterprise-pipeline'));
  const force = process.argv.includes('--force');
  const customQuotesImported = importCustomQuotes(pipe);
  const results = await pipe.runDue({ force });
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    protocol: pipe.PROTOCOL,
    at: new Date().toISOString(),
    pipelines: pipe.listPipelines().length,
    customQuotesImported,
    runs: results.length,
    failed: failed.length,
    results,
  }, null, 2));
}

main().catch((err) => {
  console.error('[enterprise-pipeline-tick]', err && err.message);
  process.exit(1);
});
