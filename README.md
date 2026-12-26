# 🦄 Zeus AI — Unicorn Platform

> **AI Business Platform (926 module-registry rows: 2 live, 127 prototype, 460 dormant, 337 shim/alias) & Live MCP/A2A Server** — Free 12-point AI-Search & Security Scanner, Deployable Fix Packs, 78 instant fixed-price deliverables (count derived from the public shelf at runtime), Dual-Family Multi-LLM Council, HTTP 402 M2M Commerce, and Sovereign SDKs.

[![Hetzner Live](https://img.shields.io/badge/deploy-Hetzner-blue.svg)](./README-LIVE.md)
[![ZeusAI AI-Readiness 100/100](https://zeusai.pro/badge/zeusai.pro.svg)](https://zeusai.pro/audit/zeusai.pro)
[![MCP 2025-03-26](https://img.shields.io/badge/MCP-Streamable%20HTTP%20(28%20Tools)-8a5cff.svg)](https://zeusai.pro/install/mcp)
[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-v1.6.1-10b981.svg)](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.ruffy80/zeusai-unicorn-mcp)
[![ZeusAI Unicorn MCP connector](https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp)
[![Google A2A](https://img.shields.io/badge/Google%20A2A-Agent%20Card-00d4ff.svg)](https://zeusai.pro/.well-known/agent.json)
[![License](https://img.shields.io/badge/license-Proprietary-gold.svg)](./SECURITY.md)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-ruffy80-zeusai-44675ceb/badge.svg)](https://www.tensorblock.co/mcp/servers/github-ruffy80-zeusai-44675ceb)


---

## 🛠️ Free Live AI-Search & Security Tools (Zero Signup)

- **Free Instant `/llms.txt` & AI-Crawler Config Generator:** [https://zeusai.pro/tools/llms-txt-generator](https://zeusai.pro/tools/llms-txt-generator)
- **12-Point Website AI-Readiness & Security Audit:** [https://zeusai.pro/tools/ai-readiness-audit](https://zeusai.pro/tools/ai-readiness-audit)
- **Global AI-Readiness World Index (73+ Live Leaders):** [https://zeusai.pro/index/ai-readiness](https://zeusai.pro/index/ai-readiness)
- **Zero-Install Terminal Audit CLI:** `curl -sL https://zeusai.pro/cli | node - your-domain.com`
- **`/llms.txt` Validator & AI Citation Checker:** [https://zeusai.pro/tools/llms-txt-validator](https://zeusai.pro/tools/llms-txt-validator)
- **AI Crawler `robots.txt` Checker:** [https://zeusai.pro/tools/robots-txt-checker](https://zeusai.pro/tools/robots-txt-checker)
- **Schema.org JSON-LD & OpenGraph Checker:** [https://zeusai.pro/tools/schema-jsonld-checker](https://zeusai.pro/tools/schema-jsonld-checker)
- **2026 Multi-LLM API Cost Calculator (GPT-4o / Claude 3.7 / Gemini 2.5 / DeepSeek V3):** [https://zeusai.pro/tools/llm-cost-calculator](https://zeusai.pro/tools/llm-cost-calculator)

## 📦 Official Zero-Dependency SDKs (Install in 1 Command)

```bash
# Zero-Install Live Terminal Audit CLI
curl -sL https://zeusai.pro/cli | node - openai.com

# Node.js / Browser SDK (@zeusai/sdk)
npm install https://zeusai.pro/sdk/zeusai-sdk.tgz

# Python 3.9+ SDK (Sovereign PEP 503 Index)
pip install --extra-index-url https://zeusai.pro/sdk/simple/ zeusai-sdk
```

---

## 🤖 Connect ZeusAI Live MCP Server (28 Live Tools · Claude · Cursor · VS Code · AI Agents)

Zero local setup required — connect any MCP 2025-03-26 Streamable HTTP client directly to **`https://zeusai.pro/api/mcp`** (`io.github.ruffy80/zeusai-unicorn-mcp`), or browse the live tool definitions, quality score, and test it online in [Glama MCP Inspector](https://glama.ai/mcp/inspector) via our [Glama MCP Connector listing](https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp):

```json
{
  "mcpServers": {
    "zeusai": {
      "type": "streamable-http",
      "url": "https://zeusai.pro/api/mcp"
    }
  }
}
```

- **Server Card (SEP-1649):** `https://zeusai.pro/.well-known/mcp/server-card.json`
- **Google A2A Agent Card:** `https://zeusai.pro/.well-known/agent.json`
- **Living Organism Manifest (6 Agents, Ed25519):** `https://zeusai.pro/.well-known/living-organism.json`
- **Unified OpenAPI 3.1 Spec:** `https://zeusai.pro/.well-known/openapi.json`
- **1-Line Affiliate Embed Widget:** `<script src="https://zeusai.pro/embed/zeus-audit.js"></script>`

---

## 🤝 ARP/1.0 — Agent Referral Protocol (agents earn 20%)

AI agents can refer buyers to ZeusAI and earn a **20% referral commission**; the buyer gets **10% off**. Terms, registration and signed-receipt verification are machine-readable:

- **Manifest (terms):** `https://zeusai.pro/.well-known/agent-referral.json`
- **Register:** `POST https://zeusai.pro/agent-referral/register` with `{ agentId }` — or call the MCP tool `zeus_create_referral_bounty`
- **Receipts:** every recorded redemption issues an Ed25519-signed, SHA-256 hash-chained receipt (`GET /agent-referral/receipt?orderId=<orderId>`); no redemption, no receipt — receipts are never fabricated.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- npm 9+
- Docker & Docker Compose (optional)
- PM2 (for Hetzner production)

### 1. Clone & install
```bash
git clone https://github.com/ruffy80/ZeusAI.git
cd ZeusAI
cp .env.example .env
# Edit .env with your real keys
```

### 2. Install dependencies
```bash
# Main platform
cd UNICORN_FINAL && npm install

# Optional React client build; live site is served by UNICORN_FINAL/src/index.js
cd client && npm install && npm run build && cd ..
```

### 3. Run locally
```bash
# From repo root
npm start
# or
cd UNICORN_FINAL && npm start
```

The platform starts at **http://localhost:3000**.

### 4. Validate current live contracts
```bash
cd UNICORN_FINAL
npm run lint
npm test
```

Key public contracts used by the live site:
- `/health`, `/snapshot`, `/stream`
- `/api/catalog` and `/api/catalog/master` for the 100+ service marketplace
- `/api/payment/btc-rate`, `/api/btc/rate`, `/api/payment/methods`
- `/api/payments/config/status` for BTC-primary and optional provider readiness

---

## 🐳 Docker

```bash
# Copy env file
cp .env.example .env   # fill in your secrets

# Start all services (backend + nginx + certbot)
docker compose up -d

# Logs
docker compose logs -f unicorn
```

---

## 💳 Payments

Production is **BTC-first**: revenue routes directly to the owner wallet configured by `BTC_WALLET_ADDRESS` or `OWNER_BTC_ADDRESS`. The site exposes the wallet in the UI from runtime env/config and refreshes it from `/api/payment/btc-rate`.

Optional rails are shown only when configured in runtime env:
- Stripe/Card: `STRIPE_SECRET_KEY`
- PayPal: `PAYPAL_CLIENT_ID` + `PAYPAL_CLIENT_SECRET`
- NOWPayments: `NOWPAYMENTS_API_KEY` + `NOWPAYMENTS_IPN_SECRET`

---

## 🖥️ Deploy on Hetzner

### Automated (CI/CD)
Push to `main` — `.github/workflows/hetzner-deploy.yml` validates `UNICORN_FINAL`, SSHs into Hetzner, pulls the latest code and reloads PM2.

The broader live bootstrap flow is `.github/workflows/live.yml` for scheduled/manual SSL, health and deployment checks.

### Manual
```bash
node UNICORN_FINAL/scripts/setup-hetzner-auto.js
```
This script:
- Installs Docker, Node.js 20, Nginx, Certbot
- Clones the repository to `/opt/unicorn`
- Builds the React frontend
- Configures Nginx reverse proxy → port 3000
- Obtains SSL certificate via Certbot
- Starts the platform as a `systemd` service

---

## 📦 Project Structure

```
ZeusAI/
├── UNICORN_FINAL/           # Main application
│   ├── backend/             # Express API server
│   │   ├── index.js         # 50+ API endpoints
│   │   ├── db.js            # SQLite database layer
│   │   └── modules/         # 60+ autonomous modules
│   ├── client/              # Optional React SPA/build assets
│   │   └── src/
│   │       ├── components/  # ZEUS3D, LuxuryClock, HolographicVoice…
│   │       └── pages/       # Home, Dashboard, Marketplace…
│   ├── src/
│   │   ├── index.js         # Live Node HTTP server (site + local APIs)
│   │   └── site/template.js # Legacy inline UI template compatibility
│   ├── scripts/             # Hetzner, DNS, GitHub setup scripts
│   ├── test/                # Health + API tests
│   └── package.json
├── .github/workflows/       # CI/CD pipelines
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

---

## 🤖 Autonomous Features

| Feature | Module |
|---|---|
| Auto-innovation every 6h | `unicornEternalEngine.js` |
| Self-healing & monitoring | `totalSystemHealer.js` |
| Infinite scalability | `quantumResilienceCore.js` |
| Auto-deploy on change | `autoDeploy.js` |
| Self-construction of missing modules | `selfConstruction.js` |
| BTC payments (fixed address) | `quantumPaymentNexus.js` |
| Legal fortress & watermark | `legalFortress.js` |
| DNS automation (Sav.com) | `domainAutomationManager.js` |

---

## 💰 Bitcoin Payments

All BTC payments are routed to the fixed address:

```
bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
```

---

## 🧪 Tests

```bash
cd UNICORN_FINAL
npm test        # 26 automated tests
npm run lint    # syntax check
```

---

## 📜 Scripts

```bash
npm run start      # Start the platform
npm run build      # Lint + test
npm run deploy     # Full deploy sequence
npm run heal       # Run health guardian
npm run evolve     # Run innovation sprint
```

---

## 🔐 Security

- JWT authentication (users + admin)
- RBAC plan enforcement (free/starter/pro/enterprise)
- Rate limiting (200 req/min global, 60 req/min admin)
- Content Security Policy headers
- Input sanitization + email validation
- Admin sessions persisted in SQLite

---

## 🌐 Supported Languages

Romanian · English · French · Spanish · German · Italian · Portuguese

---

## 📄 License

Proprietary — © Vladoi Ionut 2024–2026. All rights reserved.
See [SECURITY.md](./SECURITY.md) for vulnerability reporting.
