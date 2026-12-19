# Glama server listing — ZeusAI

ZeusAI has two different Glama listings; do not confuse them:

| Listing | What it is | Status |
| --- | --- | --- |
| Connector | Hosted endpoint `https://zeusai.pro/api/mcp` | Live: https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp (badge already in README) |
| Server | This repository, built and run by Glama from a Dockerfile | Needed for the awesome-mcp-servers badge; steps below |

The connector listing does **not** satisfy punkpeye/awesome-mcp-servers:
its bot requires a Glama **server** score badge
(`https://glama.ai/mcp/servers/OWNER/REPO/badges/score.svg`).

## What is already in this repo

- `glama.json` at the root with `"maintainers": ["ruffy80"]` (claim file).
- `Dockerfile.glama` — builds only the zero-dependency MCP mesh module and
  runs it over stdio (`mesh/stdio.js`). Starts with **no secrets** and answers
  `initialize` / `tools/list` introspection. The root `Dockerfile` is the
  production site image and is unchanged.
- Test: `UNICORN_FINAL/test/glama-mcp-stdio.test.js` spawns the stdio server
  with an empty environment and asserts `initialize` + `tools/list` + `ping`.
  (A dedicated workflow that also docker-builds `Dockerfile.glama` still needs
  to be added via the GitHub web UI — the automation token has no `workflows`
  permission. Until then run the test file directly.)

## Remaining steps (account owner only, in order)

1. Go to https://glama.ai/mcp/servers and sign in with GitHub as **ruffy80**
   (same username as in `glama.json`).
2. Click **Add Server**, choose the "runs from source" / repository option,
   and submit `https://github.com/ruffy80/ZeusAI`.
3. Open the new server page → **Admin → Claim ownership**. Because the repo is
   under a personal account and `glama.json` lists `ruffy80`, the claim
   should succeed; if it does not, re-run the claim flow after confirming
   `glama.json` is on `main` (Glama re-reads it on claim/sync).
4. In **Admin → Dockerfile**, paste the exact contents of `Dockerfile.glama`
   from this repo (do not use the root site `Dockerfile`), then save / trigger
   the build check. It must start and answer introspection with no env vars.
5. Wait until Glama shows an evaluated **quality score** (any grade) on
   `https://glama.ai/mcp/servers/ruffy80/ZeusAI` — a listing without a score
   is not enough for awesome-mcp-servers.
6. Only then update punkpeye/awesome-mcp-servers PR #23355: insert the badge
   immediately after the GitHub link in the existing entry, i.e. change

   `- [ruffy80/ZeusAI](https://github.com/ruffy80/ZeusAI) 📇 ☁️ 🏠 🍎 🪟 🐧 - ...`

   to

   `- [ruffy80/ZeusAI](https://github.com/ruffy80/ZeusAI) [![ruffy80/ZeusAI MCP server](https://glama.ai/mcp/servers/ruffy80/ZeusAI/badges/score.svg)](https://glama.ai/mcp/servers/ruffy80/ZeusAI) 📇 ☁️ 🏠 🍎 🪟 🐧 - ...`

   (Use the exact Glama path shown on the listing if it differs in case.)
   The bot should then swap `missing-glama` for `has-glama`. Do not add this
   badge before the listing and score actually exist.
