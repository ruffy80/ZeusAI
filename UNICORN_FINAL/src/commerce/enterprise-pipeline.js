'use strict';

/**
 * Enterprise Pipeline — ENTPIPE/1.0
 *
 * Automates everything around the enterprise kickoff
 * (ent-engagement-kickoff, $2,500) except the one step that is the
 * owner's by law — the SOW signature:
 *
 *   automated: portfolio scan of every buyer domain -> proposal
 *   document (fulfillment-engine proposalDocument) -> full commercial
 *   pack (enterprise-proposal-pack: MSA, SOW, technical appendix,
 *   security pack, timeline, payment schedule) -> proposal PDF ->
 *   pilot checklist generated from the measured portfolio gaps ->
 *   delivery email to the buyer -> pipeline record parked at the
 *   legal gate (awaiting_owner_signature).
 *
 *   owner-only: negotiating/signing the SOW. Nothing in this module
 *   signs, accepts or binds anything.
 *
 *   automated after the gate: markSigned() (called once the owner has
 *   signed, by the owner's own action) activates the pilot: onboarding
 *   pack with per-domain fix sprints from the measured gaps, weekly
 *   rescan cadence enrolment record, and the buyer activation email.
 *
 * A failed domain scan is recorded per domain and never blocks or
 * fabricates the rest of the portfolio evidence.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'ENTPIPE/1.0';
const SERVICE_ID = 'ent-engagement-kickoff';
const PILOT_DAYS = 90;

function storeDir() {
  const dir = process.env.ENTERPRISE_PIPELINE_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'enterprise-pipeline') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'enterprise-pipeline') : null)
    || path.join(__dirname, '..', '..', 'data', 'enterprise-pipeline');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'pipelines.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function pipelineId(orderId) {
  return 'ent_' + crypto.createHash('sha256').update(String(orderId)).digest('hex').slice(0, 16);
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.pipelines)) return parsed;
  } catch (_) { /* missing/corrupt -> empty */ }
  return { protocol: PROTOCOL, pipelines: [] };
}

function saveState(state) {
  const file = stateFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function appendRun(record) {
  try { fs.appendFileSync(runsFile(), JSON.stringify(record) + '\n', 'utf8'); } catch (_) { /* best effort */ }
}

function gapsOf(audit) {
  if (!audit) return [];
  if (Array.isArray(audit.detectedGaps) && audit.detectedGaps.length) {
    return audit.detectedGaps.map((g) => ({ id: String((g && g.id) || ''), issue: String((g && g.issue) || '') })).filter((g) => g.id || g.issue);
  }
  if (Array.isArray(audit.checks)) {
    return audit.checks.filter((c) => c && !c.pass).map((c) => ({ id: String(c.id || ''), issue: String(c.id || '') })).filter((g) => g.id);
  }
  return [];
}

function enroll(input) {
  const opts = input || {};
  if (String(opts.serviceId || '') !== SERVICE_ID) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const id = pipelineId(orderId);
  const state = loadState();
  const existing = state.pipelines.find((p) => p.pipelineId === id);
  if (existing) return existing;
  const domains = (Array.isArray(opts.domains) ? opts.domains : [])
    .map(normalizeDomain).filter(Boolean).slice(0, 20);
  const now = new Date().toISOString();
  const record = {
    pipelineId: id,
    serviceId: SERVICE_ID,
    orderId,
    email: opts.email ? String(opts.email) : null,
    company: opts.company ? String(opts.company).slice(0, 120) : null,
    domains,
    status: 'enrolled',
    enrolledAt: now,
    nextRunAt: now,
    proposalAt: null,
    packId: null,
    signedAt: null,
    runs: 0,
  };
  state.pipelines.push(record);
  saveState(state);
  return record;
}

function splitList(raw) {
  if (Array.isArray(raw)) return raw;
  return String(raw || '').split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean);
}

function enrollFromReceipt(receipt, serviceId) {
  try {
    if (!receipt || String(serviceId || '') !== SERVICE_ID) return null;
    const bags = [receipt.inputs, receipt.meta && receipt.meta.inputs, receipt.buyer && receipt.buyer.inputs]
      .filter((b) => b && typeof b === 'object');
    const pick = (keys) => {
      for (const bag of bags) for (const k of keys) if (bag[k]) return bag[k];
      return '';
    };
    return enroll({
      serviceId,
      orderId: receipt.id || receipt.orderId,
      email: receipt.customerEmail || receipt.email || (receipt.meta && receipt.meta.email) || null,
      company: pick(['company', 'legalEntity', 'organization']) || null,
      domains: splitList(pick(['portfolioDomains', 'domains', 'domain', 'url', 'website'])),
    });
  } catch (_) { return null; }
}

function listPipelines() { return loadState().pipelines; }

/* ---------------- minimal deterministic PDF writer ---------------- */

function pdfEscape(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapLine(line, width) {
  const w = Number(width || 92);
  const out = [];
  let rest = String(line || '');
  while (rest.length > w) {
    let cut = rest.lastIndexOf(' ', w);
    if (cut < 20) cut = w;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}

/** Render plain text to a valid multi-page PDF (Helvetica, letter). */
function textToPdf(title, text) {
  const rawLines = (String(title) + '\n\n' + String(text)).split('\n');
  const lines = [];
  for (const l of rawLines) for (const w of wrapLine(l, 92)) lines.push(w);
  const perPage = 46;
  const pages = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (!pages.length) pages.push(['']);
  const objects = [];
  const fontId = 3 + pages.length * 2;
  pages.forEach((pageLines, idx) => {
    const contentId = 3 + idx * 2;
    const pageId = contentId + 1;
    const stream = ['BT', '/F1 10 Tf', '14 TL', '50 742 Td']
      .concat(pageLines.map((l) => '(' + pdfEscape(l) + ') Tj T*'))
      .concat(['ET']).join('\n');
    objects[contentId] = '<< /Length ' + Buffer.byteLength(stream, 'utf8') + ' >>\nstream\n' + stream + '\nendstream';
    objects[pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 '
      + fontId + ' 0 R >> >> /Contents ' + contentId + ' 0 R >>';
  });
  objects[fontId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  const kids = pages.map((_, idx) => (4 + idx * 2) + ' 0 R').join(' ');
  objects[2] = '<< /Type /Pages /Kids [' + kids + '] /Count ' + pages.length + ' >>';
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    if (!objects[id]) continue;
    offsets[id] = Buffer.byteLength(out, 'utf8');
    out += id + ' 0 obj\n' + objects[id] + '\nendobj\n';
  }
  const xrefAt = Buffer.byteLength(out, 'utf8');
  const size = objects.length;
  out += 'xref\n0 ' + size + '\n0000000000 65535 f \n';
  for (let id = 1; id < size; id++) {
    out += String(offsets[id] || 0).padStart(10, '0') + ' 00000 n \n';
  }
  out += 'trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n';
  return Buffer.from(out, 'utf8');
}

/* ---------------- pipeline steps ---------------- */

function pilotChecklist(rec, portfolio) {
  const out = [
    '# Enterprise pilot checklist — ' + (rec.company || rec.orderId),
    '',
    'Protocol: ' + PROTOCOL + ' · Pilot window: ' + PILOT_DAYS + ' days from SOW signature · Portfolio: '
      + portfolio.length + ' domain(s)',
    '',
    '## Automated (done by the pipeline, no operator)',
    '',
    '- [x] Portfolio baseline scans (dated, per domain below)',
    '- [x] Proposal document + commercial pack (MSA, SOW, technical appendix, security pack, timeline, payment schedule)',
    '- [x] Proposal PDF generated',
    '- [x] This pilot checklist generated from the measured gaps',
    '',
    '## Owner-only legal gate',
    '',
    '- [ ] SOW review, negotiation and signature — the owner signs; the pipeline never signs or binds anything.',
    '',
    '## Automated after signature',
    '',
    '- [ ] Pilot activation pack (per-domain fix sprints from the gaps below)',
    '- [ ] Weekly rescan cadence for every portfolio domain during the pilot',
    '- [ ] Proof-of-Fix receipts on every measured FAIL -> PASS flip',
    '- [ ] Day-' + PILOT_DAYS + ' pilot review pack (scores, receipts, drift) generated from dated scans',
    '',
    '## Portfolio baseline (measured)',
    '',
  ];
  for (const row of portfolio) {
    if (!row.audit) {
      out.push('- ' + row.domain + ' — scan failed (' + row.error + '); no score claimed.');
      continue;
    }
    const gaps = gapsOf(row.audit);
    out.push('- ' + row.domain + ' — score ' + (row.audit.score == null ? 'not recorded' : row.audit.score + '/100')
      + ', ' + gaps.length + ' open gap(s)' + (gaps.length ? ': ' + gaps.map((g) => g.issue || g.id).slice(0, 6).join('; ') : ''));
  }
  out.push('');
  return out.join('\n');
}

function activationPack(rec, portfolio) {
  const out = [
    '# Pilot activation pack — ' + (rec.company || rec.orderId),
    '',
    'SOW signed at ' + rec.signedAt + '. Pilot window: ' + PILOT_DAYS + ' days. '
      + 'Weekly rescans run automatically for every domain below; Proof-of-Fix receipts are issued on measured flips only.',
    '',
    '## Fix sprints (from the measured baseline gaps)',
    '',
  ];
  let sprint = 0;
  for (const row of portfolio) {
    const gaps = gapsOf(row.audit);
    if (!gaps.length) { out.push('- ' + row.domain + ' — no open gaps on the baseline scan; monitor only.', ''); continue; }
    sprint++;
    out.push('### Sprint ' + sprint + ' — ' + row.domain, '');
    for (const g of gaps) out.push('- [ ] ' + (g.issue || g.id));
    out.push('');
  }
  return out.join('\n');
}

function defaultDeps() {
  // Lazy requires: building the defaults must not load the scan engine
  // when the caller only needs one dep (e.g. sendMail in markSigned).
  const magnet = () => require('../../backend/modules/autonomous-client-magnet');
  return {
    getAudit: (domain) => magnet().getPersistedAudit(domain),
    scan: async (domain) => magnet().runProofBeforePayTeaser('https://' + domain),
    proposalDocument: (serviceId) => require('../site/v2/fulfillment-engine').proposalDocument(serviceId),
    renderPack: (input) => require('./enterprise-proposal-pack').renderPack(input),
    generatePack: (input) => require('./enterprise-proposal-pack').generatePack(input),
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'enterprise_proposal', userId: String(to), orderId: 'enterprise-pipeline' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'enterprise_proposal', userId: String(to), orderId: 'enterprise-pipeline' });
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['getAudit', 'scan', 'proposalDocument', 'renderPack', 'generatePack', 'sendMail'];
  if (need.some((k) => !d[k])) {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  }
  return d;
}

function dirFor(rec) { return path.join(storeDir(), rec.pipelineId); }

/**
 * Run every due pipeline: portfolio scans -> proposal + pack + PDF +
 * checklist -> email -> park at awaiting_owner_signature.
 */
async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const results = [];
  for (const rec of state.pipelines) {
    if (rec.status !== 'enrolled') continue;
    const due = opts.force === true || !rec.nextRunAt || Date.parse(rec.nextRunAt) <= nowMs;
    if (!due) continue;
    const run = { pipelineId: rec.pipelineId, orderId: rec.orderId, ranAt: new Date(nowMs).toISOString(), ok: false };
    try {
      const portfolio = [];
      for (const domain of rec.domains) {
        const scan = await deps.scan(domain);
        if (scan && scan.ok === true) {
          portfolio.push({ domain, audit: deps.getAudit(domain) || scan, error: null });
        } else {
          portfolio.push({ domain, audit: null, error: 'scan_failed:' + ((scan && (scan.error || scan.reason)) || 'unknown') });
        }
      }
      run.portfolio = portfolio.map((p) => ({ domain: p.domain, ok: !!p.audit, error: p.error }));
      const proposal = deps.proposalDocument(SERVICE_ID);
      const packCtx = {
        dealId: rec.orderId,
        buyer: { email: rec.email, company: rec.company },
        product: { id: SERVICE_ID },
        requirements: { portfolioDomains: rec.domains },
      };
      const pack = deps.generatePack(packCtx);
      rec.packId = pack && pack.packId ? pack.packId : null;
      const checklist = pilotChecklist(rec, portfolio);
      let proposalText = typeof proposal === 'string'
        ? proposal
        : (proposal && (proposal.content || proposal.text)) || '';
      if (!proposalText) {
        try { proposalText = deps.renderPack(packCtx) || ''; } catch (_) { proposalText = ''; }
      }
      const dir = dirFor(rec);
      fs.mkdirSync(dir, { recursive: true });
      const pdf = textToPdf('ZeusAI enterprise proposal — ' + (rec.company || rec.orderId),
        proposalText + '\n\n' + checklist);
      fs.writeFileSync(path.join(dir, 'proposal.pdf'), pdf);
      fs.writeFileSync(path.join(dir, 'pilot-checklist.md'), checklist, 'utf8');
      fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify(portfolio, null, 2), 'utf8');
      run.pdfBytes = pdf.length;
      run.packId = rec.packId;
      rec.proposalAt = run.ranAt;
      rec.status = 'awaiting_owner_signature';
      if (rec.email) {
        const mail = await deps.sendMail({
          to: rec.email,
          subject: 'ZeusAI enterprise proposal + pilot checklist — ' + (rec.company || rec.orderId),
          text: 'Your enterprise kickoff proposal is ready. Attached documents were generated automatically by ENTPIPE/1.0 from dated scans of your portfolio:\n\n'
            + '- Proposal document + commercial pack (MSA, SOW, technical appendix, security pack, timeline, payment schedule), pack reference: ' + (rec.packId || 'n/a') + '\n'
            + '- Proposal PDF (' + pdf.length + ' bytes) and the pilot checklist are stored with your order and available on request on this thread.\n\n'
            + checklist
            + '\nNext step: the SOW signature is the owner step on our side; reply on this thread to start it.',
        });
        run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
      } else {
        run.email = 'skipped_no_email';
      }
      run.ok = true;
    } catch (err) {
      run.error = String(err && err.message || err).slice(0, 200);
    }
    results.push(run); appendRun(run);
    rec.runs = (rec.runs || 0) + 1;
  }
  saveState(state);
  return results;
}

/**
 * Post-signature activation. Called only after the owner has signed the
 * SOW (the owner's own action, recorded with `by`). Generates the pilot
 * activation pack from the stored baseline portfolio and emails it.
 */
async function markSigned(pipelineIdValue, options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const state = loadState();
  const rec = state.pipelines.find((p) => p.pipelineId === pipelineIdValue);
  if (!rec) return { ok: false, reason: 'pipeline_not_found' };
  if (rec.status !== 'awaiting_owner_signature') return { ok: false, reason: 'not_awaiting_signature:' + rec.status };
  rec.signedAt = new Date().toISOString();
  rec.signedBy = String(opts.by || 'owner');
  rec.status = 'pilot_ready';
  let portfolio = [];
  try { portfolio = JSON.parse(fs.readFileSync(path.join(dirFor(rec), 'portfolio.json'), 'utf8')); } catch (_) { /* pack notes the gap */ }
  const pack = activationPack(rec, portfolio);
  try {
    fs.mkdirSync(dirFor(rec), { recursive: true });
    fs.writeFileSync(path.join(dirFor(rec), 'activation-pack.md'), pack, 'utf8');
  } catch (_) { /* email below still carries it */ }
  let email = 'skipped_no_email';
  if (rec.email) {
    const mail = await deps.sendMail({
      to: rec.email,
      subject: 'ZeusAI enterprise pilot activated — ' + (rec.company || rec.orderId),
      text: pack,
    });
    email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
  }
  saveState(state);
  return { ok: true, pipelineId: rec.pipelineId, status: rec.status, email };
}

/* ---------------- Custom Quote intake (SCOPE/1.0) ----------------
 * Out-of-scope requests are quoted separately, never absorbed into a
 * package price (scope-guardrail). The public intake form posts to the
 * existing /api/lead capture with source "custom-quote"; the
 * enterprise-pipeline tick imports those leads here, into the same
 * pipeline state, as records with status "custom_quote". runDue()
 * only processes status "enrolled", so custom quotes are never
 * auto-proposed or auto-emailed — a human quotes them separately.
 */

const CUSTOM_QUOTE_SERVICE_ID = 'custom-quote';

function customQuoteId(email, need) {
  return 'cq_' + crypto.createHash('sha256')
    .update(String(email || '').toLowerCase() + '|' + String(need || ''))
    .digest('hex').slice(0, 16);
}

function intakeCustomQuote(input) {
  const opts = input || {};
  const company = String(opts.company || '').trim().slice(0, 120);
  const need = String(opts.need || opts.message || '').trim().slice(0, 1000);
  const email = String(opts.email || '').trim().slice(0, 160);
  if (!company || !need || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  const id = customQuoteId(email, need);
  const state = loadState();
  const existing = state.pipelines.find((p) => p.pipelineId === id);
  if (existing) return existing;
  const record = {
    pipelineId: id,
    kind: 'custom_quote',
    serviceId: CUSTOM_QUOTE_SERVICE_ID,
    orderId: null,
    email,
    company,
    need,
    budgetRange: opts.budgetRange ? String(opts.budgetRange).trim().slice(0, 40) : null,
    sourceServiceId: opts.serviceId ? String(opts.serviceId).slice(0, 80) : null,
    domains: [],
    status: 'custom_quote',
    enrolledAt: new Date().toISOString(),
    nextRunAt: null,
    proposalAt: null,
    packId: null,
    signedAt: null,
    runs: 0,
  };
  state.pipelines.push(record);
  saveState(state);
  return record;
}

/**
 * Import captured leads (objects parsed from the inbound leads file)
 * that are custom-quote submissions. Returns the imported records.
 */
function importCustomQuoteLeads(leads) {
  const imported = [];
  for (const lead of Array.isArray(leads) ? leads : []) {
    if (!lead || typeof lead !== 'object') continue;
    if (lead.source !== 'custom-quote' && lead.interest !== 'custom_quote') continue;
    const rec = intakeCustomQuote(lead);
    if (rec) imported.push(rec);
  }
  return imported;
}

module.exports = {
  PROTOCOL, SERVICE_ID, PILOT_DAYS, CUSTOM_QUOTE_SERVICE_ID,
  enroll, enrollFromReceipt, listPipelines, runDue, markSigned,
  intakeCustomQuote, importCustomQuoteLeads, customQuoteId,
  pilotChecklist, activationPack, textToPdf, normalizeDomain, _loadState: loadState,
};
