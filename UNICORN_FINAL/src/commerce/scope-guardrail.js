'use strict';

/**
 * Scope Guardrail — SCOPE/1.0 (Ionut order, 2026-12-24)
 *
 * One rule, everywhere a package is sold or delivered:
 *
 *   Any request outside a package's defined scope is quoted separately
 *   before any work begins. The package price never silently absorbs
 *   custom work.
 *
 * This module is the single source of truth for the clause text, the
 * scope boxes rendered on product pages, the scope note embedded in
 * deliverable/terms documents, and the Custom Quote intake form.
 *
 * The Custom Quote path reuses the existing systems only — no parallel
 * pipeline: the form posts to the existing POST /api/lead capture
 * (source "custom-quote"), and the enterprise-pipeline tick imports
 * those leads into the enterprise pipeline state as `custom_quote`
 * records (see enterprise-pipeline.intakeCustomQuote).
 */

const SCOPE_CLAUSE = 'Requests beyond this scope are quoted separately before any work begins – the package price never silently absorbs custom work.';

const CUSTOM_QUOTE_SOURCE = 'custom-quote';
const CUSTOM_QUOTE_INTEREST = 'custom_quote';
const CUSTOM_QUOTE_ANCHOR = '/enterprise#custom-quote';

const BUDGET_RANGES = Object.freeze([
  'under $500',
  '$500 – $2,500',
  '$2,500 – $10,000',
  '$10,000+',
  'not sure yet',
]);

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/**
 * Plain-text scope note for deliverables and terms copy.
 * `included` is an array of short strings naming what the package covers.
 */
function scopeNoteText(included) {
  const items = (Array.isArray(included) ? included : []).map((s) => String(s || '').trim()).filter(Boolean);
  const lines = ['## Scope of this package', ''];
  if (items.length) {
    lines.push('Included:');
    for (const item of items) lines.push('- ' + item);
    lines.push('');
  }
  lines.push(SCOPE_CLAUSE);
  lines.push('Need something beyond this scope? Request a custom quote: https://zeusai.pro' + CUSTOM_QUOTE_ANCHOR + ' — a short intake (company, need, budget range); the request is routed to our enterprise pipeline and answered with a separate quote before any work begins.');
  return lines.join('\n');
}

/**
 * HTML scope box for product pages. Same content as scopeNoteText.
 */
function scopeBoxHtml(included, opts) {
  const o = opts || {};
  const items = (Array.isArray(included) ? included : []).map((s) => String(s || '').trim()).filter(Boolean);
  const list = items.length
    ? '<p style="margin:.25rem 0 .5rem"><strong>What is included:</strong></p><ul style="margin:.25rem 0 .75rem">'
      + items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>'
    : '';
  return '<section class="scope-box" style="border:1px solid #ddd;border-radius:8px;padding:1rem 1.25rem;margin:1.5rem 0">'
    + '<h2 style="margin-top:0">' + esc(o.title || 'Scope of this package') + '</h2>'
    + list
    + '<p style="margin:.25rem 0"><strong>' + esc(SCOPE_CLAUSE) + '</strong></p>'
    + '<p style="margin:.25rem 0">Need something beyond this scope? <a href="' + CUSTOM_QUOTE_ANCHOR + '">Request a custom quote</a> — a short intake (company, need, budget range), answered with a separate quote before any work begins.</p>'
    + '</section>';
}

/**
 * Custom Quote intake form (company, need, budget range, work email).
 * Posts JSON to the existing /api/lead capture with source
 * "custom-quote"; the enterprise-pipeline tick imports those leads
 * into the enterprise pipeline state as `custom_quote` records.
 */
function customQuoteFormHtml(opts) {
  const o = opts || {};
  const serviceId = String(o.serviceId || '');
  const budgetOptions = BUDGET_RANGES.map((r) => '<option value="' + esc(r) + '">' + esc(r) + '</option>').join('');
  return '<section id="custom-quote" class="custom-quote" style="border:1px solid #ddd;border-radius:8px;padding:1rem 1.25rem;margin:1.5rem 0">'
    + '<h2 style="margin-top:0">Request a custom quote</h2>'
    + '<p>For work beyond a package\'s defined scope. ' + esc(SCOPE_CLAUSE) + '</p>'
    + '<form id="cq-form" onsubmit="return submitCustomQuote(event)">'
    + '<p><label>Company<br><input name="company" required maxlength="120" style="width:100%"></label></p>'
    + '<p><label>What do you need?<br><textarea name="need" required maxlength="1000" rows="4" style="width:100%"></textarea></label></p>'
    + '<p><label>Budget range<br><select name="budgetRange" style="width:100%">' + budgetOptions + '</select></label></p>'
    + '<p><label>Work email<br><input name="email" type="email" required maxlength="160" style="width:100%"></label></p>'
    + '<input type="text" name="hp_field" autocomplete="off" tabindex="-1" style="display:none">'
    + '<p><button type="submit">Request custom quote</button> <span id="cq-msg" role="status"></span></p>'
    + '</form>'
    + '<script>'
    + 'function submitCustomQuote(ev){ev.preventDefault();var f=ev.target;var msg=document.getElementById("cq-msg");'
    + 'var data={email:f.email.value,company:f.company.value,need:f.need.value,budgetRange:f.budgetRange.value,'
    + 'hp_field:f.hp_field.value,source:"' + CUSTOM_QUOTE_SOURCE + '",interest:"' + CUSTOM_QUOTE_INTEREST + '",serviceId:' + JSON.stringify(serviceId) + '};'
    + 'if(msg)msg.textContent="Sending…";'
    + 'fetch("/api/lead",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})'
    + '.then(function(r){return r.json();})'
    + '.then(function(j){if(j&&j.ok){if(msg)msg.textContent="✓ Received. Your request was routed to our enterprise pipeline; a separate quote follows before any work begins.";f.reset();}'
    + 'else{if(msg)msg.textContent="✗ "+((j&&j.error)||"Could not save. Try again.");}})'
    + '.catch(function(){if(msg)msg.textContent="✗ Network error.";});'
    + 'return false;}'
    + '</script>'
    + '</section>';
}

module.exports = {
  SCOPE_CLAUSE,
  CUSTOM_QUOTE_SOURCE,
  CUSTOM_QUOTE_INTEREST,
  CUSTOM_QUOTE_ANCHOR,
  BUDGET_RANGES,
  scopeNoteText,
  scopeBoxHtml,
  customQuoteFormHtml,
};
