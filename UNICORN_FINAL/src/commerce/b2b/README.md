# ZeusAI business tools

The public release covers free previews, signature verification, JSON downloads, MCP and assisted project requests. The six estimates are separate from the instant purchase shelf. A lead, preview or operator reference grants no entitlement. Existing payments and prices are unchanged.

## Site and API

Open /services#project-tools or /pricing. Each /services/{id} page accepts its own redacted JSON example. The example is embedded in the page and remains editable. Clients should exclude personal information, secrets and confidential documents. Credential screening is limited. The gateway processes preview input in memory. Public feeds have a separate bounded cache.

Send JSON by POST to the site origin. Use a maximum body of 512 KiB.

| Path | Request | Result |
| --- | --- | --- |
| /project-tools/preview | service ID in service, redacted object in input | result, receipt and signature |
| /project-tools/verify | complete downloaded JSON in original property order | valid boolean for the signature and result digest |
| /project-tools/request | service, tier, name, email | saved enterprise lead reference, HTTP 201 |
| /project-tools/mcp | JSON-RPC initialize, notifications/initialized, ping, tools/list or tools/call | stateless JSON responses, POST only |

Each MCP tool uses the ID with underscores and accepts the engine input directly. The preview handler fixes entry scope. Verify against the same deployment. The digest covers JSON.stringify output. Signature verification establishes integrity only. No raw customer input is copied into the enterprise lead. Review new requests via the existing admin-only enterprise leads view. A quote needs human review. Keep the existing commerce signing key and enterprise lead storage persistent across deployments.

## Operator reports

After independently verifying the customer, order, scope and tier, use a protected local directory. Run from UNICORN_FINAL with an unused output path.

    node src/commerce/b2b/fulfill.js --service agent-readiness-audit --tier entry --approved-order REF --input redacted.json --output ./private-report

The command writes JSON, printable HTML, CSV and a SHA-256 manifest. Treat outputs as private. For vertical-data-mcp and ai-readiness-index explicitly add --allow-public-source. Only the two fixed feeds are supported. All six engines expose sample, guide and run. The example for one tier may need expanding to meet another tier's input requirements.

For repeated public imports set ZEUS_STATE_DIR to a protected absolute persistent path. Run the following once per scheduled invocation without overlap. Supply a JSON file with organisations (numeric Planning Data IDs) and/or cohorts (objects with tier and hosts). The combined maximum is ten entries. For example, {"organisations":[336]}.

    node src/commerce/b2b/snapshots.js /absolute/path/config.json

Check the exit code and job statuses. The first AIWI capture establishes a baseline. Subsequent comparable scans write a difference CSV. A changed method or category requires a new baseline. Brownfield changes require two full snapshot IDs for the same authority. Monitor disk use and apply the approved retention policy. No scheduler is installed automatically.

## Boundaries and verification

- Agent evidence checks use supplied traces. Compliance evidence requires specialist review.
- Workflow replay uses normalized exports and makes zero external writes. Document matching uses scoped text, extracted pages and plain email. The request's group is a filter over its own documents, never a grant to a shared corpus.
- The readiness index uses recent scans from the local public leaderboard or the fixed public API. Missing observations and feed outages must remain visible.
- Before enabling paid orders, validate authenticated ownership, paid and refunded states, price and tier matching, tenant isolation, duplicate callbacks, fulfillment retries and private delivery. Live connectors, recurring billing, OCR and scheduled notifications are outside this release.
- Run node test/b2b-services.test.js for dedicated tests and npm test for regression coverage. Check /, /services and /pricing in a browser. Open each card, restore the example, preview, verify and download. Test lead submission only in an isolated environment.
