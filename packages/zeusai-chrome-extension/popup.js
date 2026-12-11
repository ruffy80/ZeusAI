'use strict';

const API_BASE = 'https://zeusai.pro';

async function runAudit() {
  const statusEl = document.getElementById('status');
  const resultEl = document.getElementById('result');
  const hostEl = document.getElementById('hostName');
  const passedEl = document.getElementById('passedSummary');
  const scoreEl = document.getElementById('scoreVal');
  const listEl = document.getElementById('checksList');
  const btnFull = document.getElementById('btnFullReport');
  const btnFix = document.getElementById('btnFixPack');

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const rawUrl = tabs && tabs[0] && tabs[0].url ? String(tabs[0].url) : '';
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_) { parsed = null; }
    if (!parsed || !/^https?:$/i.test(parsed.protocol) || parsed.hostname === 'localhost') {
      statusEl.textContent = 'Open any public http(s) website to run a live 12-point AI-Readiness scan.';
      return;
    }

    const host = parsed.hostname;
    statusEl.textContent = `Auditing ${host} across 12 AI-Search checks…`;

    const res = await fetch(`${API_BASE}/api/magnet/instant-audit-teaser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: parsed.origin }),
    });
    const data = await res.json();
    if (!res.ok || !data || !data.ok) {
      statusEl.textContent = `Scan unavailable (${(data && data.error) || res.status}).`;
      return;
    }

    const score = Number(data.liveScore != null ? data.liveScore : (data.score || 0));
    const checks = Array.isArray(data.checks) ? data.checks : [];
    const passed = checks.filter((c) => c && c.pass).length;

    hostEl.textContent = data.host || host;
    passedEl.textContent = `${passed} / ${checks.length || 12} checks passed`;
    scoreEl.textContent = `${score}/100`;
    scoreEl.classList.remove('warn', 'bad');
    if (score < 60) scoreEl.classList.add('bad');
    else if (score < 85) scoreEl.classList.add('warn');

    listEl.textContent = '';
    for (const c of checks) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.textContent = c.label || c.id || 'Check';
      const right = document.createElement('span');
      right.textContent = c.pass ? 'PASS' : 'GAP';
      right.className = c.pass ? 'tag-ok' : 'tag-gap';
      li.appendChild(left);
      li.appendChild(right);
      listEl.appendChild(li);
    }

    const cleanHost = encodeURIComponent(data.host || host);
    btnFull.href = `${API_BASE}/audit/${cleanHost}`;
    btnFix.href = `${API_BASE}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(parsed.origin)}&rail=btc`;

    statusEl.hidden = true;
    resultEl.hidden = false;
  } catch (err) {
    statusEl.textContent = `Could not reach ZeusAI scanner: ${err && err.message ? err.message : 'network error'}`;
  }
}

document.addEventListener('DOMContentLoaded', runAudit);
