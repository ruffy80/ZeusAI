#!/usr/bin/env node
'use strict';

const target = process.argv[2];
if (!target || target === '-h' || target === '--help') {
  console.log('\n⚡ zeusai-audit — Free 12-Point AI-Readiness & Security CLI Scanner\n');
  console.log('Usage:\n  npx zeusai-audit https://yourcompany.com\n  curl -sL https://zeusai.pro/cli | node - yourcompany.com\n');
  console.log('Checks: /llms.txt, GPTBot, PerplexityBot, ClaudeBot, Schema JSON-LD, HSTS, CSP, HTTPS, SEO tags.');
  console.log('Web & World Index: https://zeusai.pro/index/ai-readiness\n');
  process.exit(target ? 0 : 1);
}

const normalized = /^https?:\/\//i.test(target) ? target : ('https://' + target);
const base = (process.env.ZEUSAI_API_URL || 'https://zeusai.pro').replace(/\/+$/, '');

(async () => {
  try {
    const res = await fetch(`${base}/api/magnet/instant-audit-teaser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'zeusai-audit-cli/1.0' },
      body: JSON.stringify({ url: normalized }),
    });
    const d = await res.json();
    if (!d || !d.ok) {
      console.error('Scan failed:', (d && d.error) || res.status);
      process.exit(2);
    }
    const green = '\x1b[32m';
    const red = '\x1b[31m';
    const cyan = '\x1b[36m';
    const bold = '\x1b[1m';
    const reset = '\x1b[0m';
    console.log(`\n${bold}⚡ ZeusAI 12-Point AI-Readiness Report — ${d.host}${reset}`);
    console.log(`${cyan}Score: ${bold}${d.liveScore}/100${reset} (${d.checksPassed}/${d.checksTotal} checks passed in ${d.latencyMs}ms)\n`);
    for (const c of (d.checks || [])) {
      console.log(`  ${c.pass ? green + '✓' : red + '✗'}${reset} ${c.label}`);
    }
    console.log(`\n${bold}Shareable Report:${reset} ${base}/audit/${encodeURIComponent(d.host)}`);
    console.log(`${bold}Free /llms.txt Generator:${reset} ${base}/tools/llms-txt-generator`);
    console.log(`${bold}Instant Drop-In Fix Pack ($19 / $17.10 BTC -10%):${reset} ${base}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(normalized)}&rail=btc\n`);
    if (process.argv.includes('--fail-under')) {
      const idx = process.argv.indexOf('--fail-under');
      const min = Number(process.argv[idx + 1] || 80);
      if (d.liveScore < min) process.exit(3);
    }
  } catch (err) {
    console.error('Network error:', err && err.message ? err.message : err);
    process.exit(2);
  }
})();
