# Contributing to ZeusAI

ZeusAI is built and maintained by its owner with a small team of coordinated
agents. External contributions are welcome as issues and pull requests.

## Before you start

- The single registry of planned work is `docs/agents/WORK_PLAN.md`. Check it
  before proposing new work — if your idea is already tracked, comment on the
  existing row or issue instead of opening a duplicate.
- For security problems, do **not** open a public issue. Follow
  [SECURITY.md](SECURITY.md) instead.

## Pull requests

- Branch from a fresh `main` (less than 24 hours old) if your change touches
  `docs/agents/WORK_PLAN.md`, shared memory/coordination files, or
  `package.json`.
- Keep each PR to one purpose. Describe what changed, why, and how you
  verified it.
- All CI checks must pass, including the `guard` check. Do not merge with
  failing checks.
- Never commit secrets, credentials, tokens, or private data. Push protection
  is enabled and will block the push.
- Public numbers (service count, MCP tool count) must match the live site at
  https://zeusai.pro — verify before writing them anywhere.

## Issues

Use the issue templates. A good report includes the page or endpoint, what
you expected, what happened, and the date/time you observed it.

## Conduct

Participation is covered by the [Code of Conduct](CODE_OF_CONDUCT.md).
