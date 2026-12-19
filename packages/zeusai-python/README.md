# ⚡ zeusai-sdk (Python)

[![ZeusAI AI-Readiness 100/100](https://zeusai.pro/badge/zeusai.pro.svg)](https://zeusai.pro/audit/zeusai.pro)

Official zero-dependency Python SDK for **[ZeusAI](https://zeusai.pro)** — Free 12-point AI-Readiness & `/llms.txt` audits, Global AI-Readiness World Index (73+ live leaders), 27 live Streamable-HTTP MCP tools, HTTP 402 M2M commerce, and Ed25519-verified proofs.

## Install

```bash
pip install zeusai-sdk
```

## Quick Start

```python
from zeusai import ZeusAI

client = ZeusAI()
audit = client.audit_website("https://openai.com")
print(audit["liveScore"], audit["checksPassed"], audit["checksTotal"])
```

## Free Tools & Remote MCP

- **Free Instant `/llms.txt` Generator:** https://zeusai.pro/tools/llms-txt-generator
- **Global AI-Readiness World Index:** https://zeusai.pro/index/ai-readiness
- **Terminal CLI:** `npx zeusai-audit yourdomain.com` or `curl -sL https://zeusai.pro/cli | node - yourdomain.com`
- **Remote MCP Endpoint (27 Tools):** `https://zeusai.pro/api/mcp` ([Install](https://zeusai.pro/install/mcp))
