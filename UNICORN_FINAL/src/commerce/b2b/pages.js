'use strict';

const offers = require('./offers.json');
const { find, tiers } = require('./gateway');
const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const price = (o, i) => '$' + o.priceUSD[i].toLocaleString('en-US') + (o.billing === 'month' ? '/month' : ' once');
const grid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:16px';
const field = 'width:100%;padding:12px;border:1px solid #57728c;background:#0b1524;color:#edf6ff;border-radius:10px';
const scopes = [
  ['20 traces', '60 traces', '100 traces'],
  ['Single authority', 'CSV exports', 'Extended coverage'],
  ['20 ticket events · two sources', '50 events · up to four sources', '100 events · up to four sources'],
  ['2,000 text extracts', '8,000 text extracts', '20,000 text extracts'],
  ['1 system', '3 systems', '6 systems'],
  ['10 domains · 1 category', '25 domains · 2 categories', '50 domains · 5 categories']
];

function cards(home = false) {
  return `<section id="project-tools" style="scroll-margin-top:100px;padding:32px 0">
    <span class="kicker">Business tools · Free previews</span>
    <h2>${home ? 'Check your agent or benchmark your site' : 'Start with your own evidence'}</h2>
    <div style="${grid}">${offers.filter((o, i) => !home || i === 0 || i === 5).map(o => `
      <article class="card" style="padding:22px;display:grid;grid-template-rows:auto 1fr auto">
        <h3><a href="${o.slug}">${escape(o.name)}</a></h3><p>${escape(o.description)}</p>
        <div>Project estimates from ${price(o, 0)}<br><a class="chip" href="${o.slug}">Try a sample →</a></div>
      </article>`).join('')}</div>
    ${home ? '<p><a href="/services#project-tools">Explore all six business tools →</a></p>' : ''}
  </section>`;
}

function detail(o) {
  const { sample, guide } = require('./' + o.id);
  return `<section data-project="${o.id}" style="padding-top:130px;max-width:1080px;margin:auto;overflow-wrap:anywhere">
    <a href="/services#project-tools">← Business tools</a>
    <p class="kicker" style="display:block;margin:16px 0">${escape(o.name)} · Free preview</p>
    <h1 style="font-size:clamp(34px,5vw,64px);line-height:1.12">${escape(o.h1)}</h1>
    <p>${escape(o.description)}</p>
    <div style="${grid};align-items:start">
      <div class="card" style="padding:20px;min-width:0">
        <h2>1. Prepare a sample</h2>
        <p>Use the example or replace it with redacted JSON. Remove personal data, secrets and confidential text. Your input is sent to ZeusAI for analysis. The quote form sends only contact details and plan.</p>
        <details><summary>Input guide and limits</summary><p>${escape(guide)}</p></details>
        <label>Load JSON (up to 512 KiB) <input style="max-width:100%" type="file" accept=".json,application/json"></label>
        <textarea aria-label="Preview input" rows="13" spellcheck="false" style="${field};margin:12px 0;font:14px/1.5 monospace">${escape(JSON.stringify(sample, null, 2))}</textarea>
        <button class="btn primary" type="button" data-run>Run free preview</button>
        <button class="chip" type="button" data-reset>Restore example</button>
      </div>
      <div class="card" style="padding:20px;min-width:0">
        <h2>2. Inspect the evidence</h2>
        <p role="status" data-status>Run the sample to see results here.</p>
        <div data-report hidden>
          <p data-findings style="border-left:3px solid #61e2be;padding:10px 14px;line-height:1.55"></p>
          <details open><summary>Report details</summary>
          <pre style="max-height:460px;overflow:auto;white-space:pre-wrap;font-size:14px"></pre></details>
          <button type="button" class="chip" data-save>Download signed JSON</button>
          <button type="button" class="chip" data-check>Verify report</button>
          <p>Verification checks origin and integrity. Review findings before acting.</p>
        </div>
        <details><summary>Use an MCP client</summary><p>Connect via Streamable HTTP at <code>https://zeusai.pro/project-tools/mcp</code>. Call <code>${o.id.replace(/-/g, '_')}</code> with the example JSON. Public access is limited to previews.</p></details>
      </div>
    </div>
    <h2>3. Request a project estimate</h2>
    <p>Indicative USD pricing. Scope, access and availability must be confirmed before work begins. No payment or subscription starts here.</p>
    <form method="post" action="/project-tools/request">
      <div style="${grid}">${tiers.map((t, i) => `<label class="card" style="padding:20px;cursor:pointer">
        <input type="radio" name="tier" value="${t}" ${i === 0 ? 'checked' : ''}> <strong>${t.toUpperCase()} · ${price(o, i)}</strong>
        <p>${scopes[offers.indexOf(o)][i]}</p>
        ${o.optionalMonthlyUSD[i] ? 'Optional follow-up $' + o.optionalMonthlyUSD[i] + '/month' : ''}
        ${o.optionalApiMonthlyUSD ? '<br>Optional API $' + o.optionalApiMonthlyUSD[i] + '/month' : ''}
        ${o.optionalPerCallUSD ? 'Alternative usage rate $' + o.optionalPerCallUSD + '/call' : ''}
      </label>`).join('')}</div>
      <div style="${grid};margin:16px 0">
        <label>Name <input required name="name" maxlength="180" autocomplete="name" style="${field}"></label>
        <label>Work email <input required name="email" type="email" maxlength="180" autocomplete="email" style="${field}"></label>
      </div>
      <button class="btn primary" type="submit">Request scope and pricing</button>
      <p role="status" data-request></p>
    </form>
  </section>`;
}

module.exports = { find, cards, detail };
