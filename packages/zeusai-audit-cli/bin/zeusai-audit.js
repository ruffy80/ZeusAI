#!/usr/bin/env node
'use strict';

const args = process.argv.slice(2);
const flags = new Set();
const flagValues = {};
const positionals = [];

for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--vs' || a === '--fail-under') {
    flagValues[a] = args[i + 1] || '';
    i += 1;
  } else if (a.startsWith('-')) {
    flags.add(a);
  } else {
    positionals.push(a);
  }
}

const target = positionals[0];
if (!target || flags.has('-h') || flags.has('--help')) {
  console.log('\n⚡ zeusai-audit — Free 12-Point AI-Readiness, /llms.txt & Security CLI Scanner\n');
  console.log('Usage:');
  console.log('  npx zeusai-audit yourdomain.com');
  console.log('  npx zeusai-audit yourdomain.com --fix            # Preview generated /llms.txt & robots.txt AI block');
  console.log('  npx zeusai-audit yourdomain.com --vs openai.com  # Head-to-head AI-Readiness battle');
  console.log('  npx zeusai-audit yourdomain.com --fail-under 80  # CI/CD quality gate (exit 3 if below threshold)');
  console.log('  npx zeusai-audit yourdomain.com --json           # Machine-readable JSON output');
  console.log('  curl -sL https://zeusai.pro/cli | node - yourdomain.com\n');
  console.log('Checks: /llms.txt, OAI-SearchBot/GPTBot/PerplexityBot/ClaudeBot robots.txt, JSON-LD Schema, OG, HSTS, CSP, SEO.');
  console.log('World Index (73+ leaders): https://zeusai.pro/index/ai-readiness\n');
  process.exit(target ? 0 : 1);
}

const normalizeUrl = (raw) => (/^https?:\/\//i.test(raw) ? raw : (`https://${raw}`));
const normalized = normalizeUrl(target);
const base = (process.env.ZEUSAI_API_URL || 'https://zeusai.pro').replace(/\/+$/, '');
const jsonMode = flags.has('--json');

async function scanDomain(url) {
  const res = await fetch(`${base}/api/magnet/instant-audit-teaser`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'zeusai-audit-cli/1.1' },
    body: JSON.stringify({ url }),
  });
  const d = await res.json();
  if (!d || !d.ok) throw new Error((d && d.error) || `HTTP ${res.status}`);
  return d;
}

async function generateFixPreview(url) {
  const res = await fetch(`${base}/api/tools/llms-txt-generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'zeusai-audit-cli/1.1' },
    body: JSON.stringify({ url }),
  });
  const d = await res.json();
  if (!d || !d.ok) return null;
  return d;
}

(async () => {
  try {
    const rivalRaw = flagValues['--vs'] || '';
    const [d, rival, fixPreview] = await Promise.all([
      scanDomain(normalized),
      rivalRaw ? scanDomain(normalizeUrl(rivalRaw)).catch(() => null) : Promise.resolve(null),
      flags.has('--fix') ? generateFixPreview(normalized).catch(() => null) : Promise.resolve(null),
    ]);

    const badgeUrl = `${base}/badge/${encodeURIComponent(d.host)}.svg`;
    const auditUrl = `${base}/audit/${encodeURIComponent(d.host)}`;
    const badgeMd = `[![ZeusAI AI-Readiness ${d.liveScore}/100](${badgeUrl})](${auditUrl})`;

    if (jsonMode) {
      console.log(JSON.stringify({
        ok: true,
        host: d.host,
        score: d.liveScore,
        checksPassed: d.checksPassed,
        checksTotal: d.checksTotal,
        latencyMs: d.latencyMs,
        checks: d.checks || [],
        auditUrl,
        badgeUrl,
        badgeMarkdown: badgeMd,
        rival: rival ? { host: rival.host, score: rival.liveScore, battleUrl: `${base}/vs/${encodeURIComponent(d.host)}-vs-${encodeURIComponent(rival.host)}` } : undefined,
        fixPreview: fixPreview ? { existingLlmsTxt: fixPreview.existingLlmsTxt, previewLlmsTxt: fixPreview.previewLlmsTxt, robotsSnippet: fixPreview.robotsSnippet } : undefined,
      }, null, 2));
    } else {
      const green = '\x1b[32m';
      const red = '\x1b[31m';
      const cyan = '\x1b[36m';
      const yellow = '\x1b[33m';
      const bold = '\x1b[1m';
      const reset = '\x1b[0m';

      console.log(`\n${bold}⚡ ZeusAI 12-Point AI-Readiness Report — ${d.host}${reset}`);
      console.log(`${cyan}Score: ${bold}${d.liveScore}/100${reset} (${d.checksPassed}/${d.checksTotal} checks passed in ${d.latencyMs}ms)\n`);
      for (const c of (d.checks || [])) {
        console.log(`  ${c.pass ? green + '✓' : red + '✗'}${reset} ${c.label}`);
      }

      if (rival) {
        const diff = d.liveScore - rival.liveScore;
        const verdict = diff > 0 ? `${green}${d.host} WINS (+${diff} pts)${reset}` : (diff < 0 ? `${red}${rival.host} LEADS (+${Math.abs(diff)} pts)${reset}` : `${yellow}TIE (${d.liveScore}/100)${reset}`);
        console.log(`\n${bold}⚔️  Head-to-Head Battle:${reset} ${d.host} (${d.liveScore}/100) vs ${rival.host} (${rival.liveScore}/100) → ${verdict}`);
        console.log(`${bold}Shareable Duel Card:${reset} ${base}/vs/${encodeURIComponent(d.host)}-vs-${encodeURIComponent(rival.host)}`);
      }

      if (fixPreview) {
        console.log(`\n${bold}🛠️  Generated /llms.txt Preview (${d.host}):${reset}`);
        console.log(fixPreview.previewLlmsTxt);
        console.log(`\n${bold}🤖 Free AI-Crawler robots.txt Block:${reset}`);
        console.log(fixPreview.robotsSnippet);
      }

      console.log(`\n${bold}Shareable Report & PNG Card:${reset} ${auditUrl}`);
      console.log(`${bold}GitHub README Score Badge:${reset}  ${badgeMd}`);
      console.log(`${bold}Free /llms.txt Generator:${reset}   ${base}/tools/llms-txt-generator`);
      console.log(`${bold}Instant 5-File Fix Pack ($19 / $17.10 BTC -10%):${reset} ${base}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(normalized)}&rail=btc\n`);
    }

    if (flagValues['--fail-under']) {
      const min = Number(flagValues['--fail-under'] || 80);
      if (d.liveScore < min) process.exit(3);
    }
  } catch (err) {
    console.error('Scan failed:', err && err.message ? err.message : err);
    process.exit(2);
  }
})();
