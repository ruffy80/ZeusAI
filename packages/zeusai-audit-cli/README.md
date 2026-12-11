# ⚡ zeusai-audit

[![ZeusAI AI-Readiness 100/100](https://zeusai.pro/badge/zeusai.pro.svg)](https://zeusai.pro/audit/zeusai.pro)

**Free 12-point CLI scanner for AI-Search Readiness (`/llms.txt`, `OAI-SearchBot`/`GPTBot`/`PerplexityBot`/`ClaudeBot` `robots.txt`, Schema.org JSON-LD, OpenGraph PNG cards, HSTS & CSP security headers).**

Zero API key. Zero signup. Built for developers, SEO/GEO engineers, CI/CD gates, and AI agents.

## Quick Start

```bash
# Run instant 12-point AI-Readiness & Security audit
npx zeusai-audit yourdomain.com

# Preview generated /llms.txt & AI-crawler robots.txt right in your terminal
npx zeusai-audit yourdomain.com --fix

# Run a head-to-head AI-Readiness battle against a competitor
npx zeusai-audit yourdomain.com --vs openai.com

# Enforce a minimum AI-Readiness score in GitHub Actions / CI
npx zeusai-audit yourdomain.com --fail-under 80

# Machine-readable JSON output for pipelines & agents
npx zeusai-audit yourdomain.com --json
```

## Embed a Live Score Badge in Your GitHub README

Every scan prints a copy-paste live SVG badge pointing to your verified scorecard:

```markdown
[![ZeusAI AI-Readiness](https://zeusai.pro/badge/yourdomain.com.svg)](https://zeusai.pro/audit/yourdomain.com)
```

## Free Web Tools & Remote MCP Server (27 Live Tools)

- **Free Instant `/llms.txt` Generator:** https://zeusai.pro/tools/llms-txt-generator
- **Global AI-Readiness World Index (73+ Leaders):** https://zeusai.pro/index/ai-readiness
- **Live 73-Site Benchmark Study:** https://zeusai.pro/press/ai-readiness-study
- **Remote Streamable-HTTP MCP Server (Claude / Cursor / ChatGPT):** `https://zeusai.pro/api/mcp` ([Setup Guide](https://zeusai.pro/install/mcp))

## License

MIT — Powered by [ZeusAI](https://zeusai.pro)
