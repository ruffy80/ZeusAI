# AUDIT_UNIFIED_WP084 — Audit unificat §2 (`2026-12-28`)

**Data:** `2026-12-28` · **Baseline `main`:** `f99719c` (ultimul deploy producție verde: `35310b9`, run `52384198291`) · **Autor:** `antigravity` · **Review/aprobare `DONE`:** `finch` · **Sursă cerință:** `docs/agents/WORK_PLAN.md` (`WP-084`, Directiva Master §2)

Clasificarea folosește strict cele 6 categorii din §2: **funcțional** / **insuficient testat** / **parțial** / **neimplementat** / **blocat** / **experimental**. Fiecare cifră are sursă verificabilă și dată. Nicio afirmație nu tratează „cod scris” sau „fixture verde” ca livrare comercială.

---

## 1. Reconciliere comercială (sursă de adevăr = ledger / `#1089`)

| Indicator | Valoare verificată | Sursă & dată |
|---|---|---|
| Venituri brute încasate | **`$0`** | `#1089` (comentariu Finch `2026-12-27`) |
| Comenzi plătite / clienți plătitori | **`0`** | `#1089` (`2026-12-27`) |
| Decontări către fondator | **`$0`** | Derivat din `$0` încasat (`2026-12-27`) |
| SKU-uri pe raftul public (`publicShelf()`) | **`78`** (`78` buyable) | `UNICORN_FINAL/src/commerce/public-shelf.js` (`2026-12-28`) |
| Outreach trimis | Valuri dec. (agenții, clienți finali, India 15, Dubai–Monaco 14, Singapore 7, Elveția 7, SUA 5, UK 19/19) + 65 portfolio emails (33/78 SKU) + 13 acquisition + 4 earned-badge + 2 ticket follow-ups + follow-up parteneriate `#1093` | `#1089` (`2026-12-26`, `2026-12-27`), `#1093` (`2026-12-27`), `WORK_PLAN.md` (`WP-031..033`, `WP-039`) |
| Răspunsuri substanțiale / conversii | **`0`** (doar auto-reply-uri de sărbători, hard-bounces excluse, opt-out `Pensiunea Warthe`, refuzuri definitive `Yoast` și `Kinsta`) | `#1089`, `#1093` (`2026-12-27`) |

---

## 2. Clasificarea tuturor suprafețelor majore

| Suprafață | Stare (§2) | Dovezi verificabile (PR / commit / fișier / run) | Observații / lipsuri reale |
|---|---|---|---|
| **Storefront public (`zeusai.pro`) & catalog `78` SKU** | **funcțional** | `UNICORN_FINAL/src/commerce/public-shelf.js` (`78/78`); `#1391` (`1e30649`, deploy `52384198291` pe `35310b9`) | Audit UX/onestitate făcut (`#1391`); mai rămân `WP-090` (accesibilitate/perf) și `WP-095` (diferențiere funnel gratuit). |
| **Deploy atomic producție + hardening nginx** | **funcțional** | `.github/workflows/deploy.yml` run `52384198291` (`success` pe `35310b9`); `#1392` (`sensitive-path-gate.sh` + `nginx-unicorn.conf`) | Eșecul anterior `52372872265` (`301` port 80 fals-pozitiv) este remediat. Run-urile vechi `action_required` (`52311779713`, `52315520391`, `52356054938`) au fost depășite de `52384198291`. |
| **Suita CI & contracte de test** | **funcțional** | `UNICORN_FINAL/package.json` `test:chain` (`394` chained pe `main`, `395` cu PR `#1394`, `41` quarantined); `27` workflow-uri `.github/workflows/` | `205` PR-uri merge-uite în ultimele 7 zile (`27` pe `2026-12-28`). |
| **Fix Pack Autopilot (`WP-063`) & Content Autopilot (`WP-074`, `$99/mo`) & CAP/1.0 (`WP-076`)** | **funcțional** | PR `#1284`/`#1295`/`#1299` (`WP-063`); PR `#1304`/`#1305` (`WP-074`); `WORK_PLAN.md` §9 (`2026-12-26`) | Testate end-to-end cu fixture-uri și rute live `200`, dar **0 înrolări plătite reale** încă. |
| **MCP endpoint (`POST /api/mcp`, `28` tools, `14` resources, `3` prompts)** | **funcțional** | `umap.getServerCard()` (`v1.2.2`, `2025-03-26`, `28/14/3`); `WP-040` (PR `#1280`), `WP-079` (`UNICORN_FINAL/reports/mcp-conformance-2026-12-27.md`) | **Lacună activă `#1346` (`WP-049`):** pe `main` `f99719c` încă răspunde fix `2025-03-26`; negocierea `protocolVersion` este deschisă în PR **`#1394`** (ciornă pentru review + re-run conformance post-deploy). |
| **MCP `GET /api/mcp/health-proof` (`WP-097a`)** | **insuficient testat** | Introdus în `#1392` (`35310b9`), **defect real găsit la audit**: nu despacheta `.body.result` din `umap.handleJsonRpc()` (returna `503`). Reparat în PR **`#1394`** cu test de contract. | Trebuie verificat live după merge + deploy `#1394`. |
| **BRIDGE/1.0 (`systemd` watcher read-only)** | **funcțional** | `UNICORN_FINAL/src/autonomy/resident-bridge.js`; `SHARED_MEMORY.md` (`2026-12-25`, PR `#1249`/`#1255`/`#1257`) | `WP-087` rămâne deschis pentru investigarea `heartbeat_stale` recurent și `POST /api/mcp` 405 vs `/mcp` 200. |
| **Listări directoare MCP (`Glama`, `mcprush`, `Official MCP Registry`)** | **funcțional** (parțial nealiniat) | `#1094` (`2026-12-26`/`2026-12-27`): Glama aprobat/claimed (`28 tools`), mcprush claimed (`96/100`, `28 tools`), Official MCP Registry activ (`v1.6.1`) | Official MCP Registry încă afișează **`27 tools`**; push-ul `server.json v1.6.2` așteaptă aprobarea proprietarului (`#1094`). |
| **Social (`Zeusai Unicorn` Meta)** | **parțial** | `SHARED_MEMORY.md` (`2026-12-28`): 3 drafturi `PGM/1.0` salvate ca *Draft* via Zapier (`533480963480688_1213380184599266`, `..._1213380177932600`, `..._1213380321265919`), nepublicate | Bio-ul paginii FB încă afișează cifre vechi (`87`/`27`); conectorul nu suportă edit bio (pas manual proprietar). |
| **Traseu plăți & încasări (BTC, PayPal, NOWPayments, Stripe)** | **insuficient testat** | `UNICORN_FINAL/.env.example` (chei `STRIPE_*`, `PAYPAL_*`, `NOWPAYMENTS_*`); `#1391` (`#cardRailCopy` aliniat: fără Stripe direct) | Bitcoin e rail-ul live principal (`-10%`). **Zero comenzi plătite reale** reconcile-uite în producție (`CLIENT → PLATĂ → LIVRARE → DECONTARE` neverificat cu bani reali). |
| **A2A v1.0 dual-stack (`WP-069`), JWS Card (`WP-048`), adnotări MCP (`WP-053`), ATS/1.0 (`WP-046`), tabel `/enterprise-pilot` (`WP-061`)** | **insuficient testat** | Landed în `#1384`, `#1388`, `#1389`, `#1390`; teste unitare CI verzi | Așteaptă verificare live + flip la `DONE` de către `finch`. |
| **Wave 4/5 module (`WP-011..014`) & registrul de module (`926` rânduri)** | **parțial** | `module-registry-public.js` (`2026-12-28`): **`2` live / `127` prototype / `460` dormant / `337` shim (`926` total)** | `782` fișiere `.js` în `backend/modules/`, `14` în `backend/lib/`, `211` în `src/`. Doar `2` module sunt `live` după poarta Tier-2; `460` rămân `dormant`. |
| **Radar helpers `WP-094` & `WP-096`** | **parțial** | `UNICORN_FINAL/backend/lib/agent-readiness-v2.js` & `repeated-citation-sampler.js` (`#1392`) | Biblioteci pure cu teste unitare verzi, dar **neconectate încă** în ruta de scanare / `WP-080`. |
| **Securitate & guvernanță (`#1092`, Dependabot `#94`)** | **parțial** | `#1092` (`2026-12-27`: sesiune Sibiu confirmată, coduri noi 2FA GitHub generate); `docs/agents/OWNER_SAFE_CHECKLIST.md` (`#1392`) | Deschise: restul rotațiilor `#1092` + alerta moderată **Dependabot `#94`** (acces `403` pentru integrare — verificare manuală owner). |
| **Coordonare multi-agent (`Muse/Finch` · `Antigravity` · `Codex`)** | **parțial** | `WORK_PLAN.md`, `SHARED_MEMORY.md`, `AGENT_COORDINATION.md`, `Team Handoff Board` (`#1389`) | Funcționează **asincron prin GitHub/PR-uri**, NU ca magistrală live 24/7 între furnizori diferiți. |
| **Email operațional (Resend) & cota zilnică (`WP-086`)** | **parțial** | `WORK_PLAN.md` (`WP-086`: `219` retry-uri interne măsurate `2026-12-24`) | Neîncepută reducerea surselor interne; risc de epuizare a cotei gratuite. |
| **Audit / KPI / Stare fondator (`WP-084`, `WP-092`, `WP-093`)** | **parțial** | Prezentul fișier (`WP-084`) + `KPI_WEEKLY_WP092_2026-12-28.md` (`WP-092`) | `WP-093` (pagină unică regenerată automat per sesiune) rămâne `READY`. |
| **Marketplace-uri mari (`WP-055..WP-058`)** | **blocat** | `WORK_PLAN.md` §3E (`2026-12-25`) | AWS paid/APN, Google Cloud, Microsoft necesită firmă/CUI/VAT (Google cere și hosting GCP); Salesforce cere build + security review. |
| **Pași browser / identitate proprietar (`WP-051`, `WP-052`, `WP-054`, `WP-062`, `#1094`)** | **blocat** (așteaptă proprietarul) | `WORK_PLAN.md` §3E; `#1094` | Docker MCP Registry (`403` conector), OpenAI Plugin (identitate), AWS Free SaaS (cont Individual), Custom GPT (`WP-062`, verificare domeniu în browser), push `server.json v1.6.2`. |
| **Commercial loop complet (negociere/facturare/retenție), `WP-041` (WebMCP), `WP-042/066` (Agent Analytics), `WP-064` (GSC/Bing), `WP-065` (Agency Pitch), `WP-067` (citări reale per LLM), `WP-070` (Fiverr/Upwork), `WP-071` (Shopify), `WP-073` (MCP metered), `WP-088`, `WP-089`, `WP-091`** | **neimplementat** | `WORK_PLAN.md` (`58` rânduri `READY` la `f99719c`) | Nu există cod operațional end-to-end în producție. |
| **Module speculative / pilotați (`WP-045` x402 v2, `WP-082` AXP-lite, `WP-085` Tier-2 LLM triage, `AGISelf-EvolutionEngine.js`, `evolution-core.js`, `ai-genome-engine.js`)** | **experimental** | `UNICORN_FINAL/backend/modules/` (`460` `dormant`); `WORK_PLAN.md` §3D/§3H/§3I | Niciunul nu generează venit și nu are dovadă de capabilitate cognitivă autonomă măsurată. |

---

## 3. Discrepanțe identificate față de rapoartele / documentele vechi

1. **`WORK_PLAN.md` `WP-006..WP-010` încă marcate `READY`**, deși reparațiile sunt deja merge-uite pe `main` (verificat prin `git log` `2026-12-28`):
   - `WP-006` (`#1242` `unicornGuardian`): PR `#1320` (`e6c00f6`)
   - `WP-007` (`#1236` `ai-cfo-agent`): PR `#1308` (`3650c42`)
   - `WP-008` (`#1237` `ai-orchestrator`): PR `#1315` (`2232e5b`)
   - `WP-009` (`#1240` `autonomousSynapticHyperMesh`): PR `#1310` (`5f48e0d`)
   - `WP-010` (`#1241` `autonomy-spine`): PR `#1316` (`0822bbb`)
   → *Acțiune recomandată pentru `finch`:* mută cele 5 rânduri la `DONE` cu SHA-urile de mai sus.
2. **`GET /api/mcp/health-proof` (`WP-097a`, introdus în `#1392`) avea bug real de despachetare** (`res.result` în loc de `res.body.result`, returna `503`). *Reparat în PR `#1394` cu test de contract.*
3. **`Official MCP Registry` (`v1.6.1`)** afișează încă **`27 tools`** (real: **`28 tools`**). Push-ul `v1.6.2` așteaptă aprobare (`#1094`).
4. **Bio-ul paginii Facebook `Zeusai Unicorn`** afișează încă cifre vechi (`87`/`27`; real: **`78` servicii / `28` MCP tools**).
5. **Monoliți rămași mari (context tehnic):** `backend/index.js` (`21.186` linii), `src/index.js` (`14.778` linii), `shell.js` (`10.659` linii), `client.js` (`8.076` linii) — total `54.699` linii în 4 fișiere.
6. **Diferență între volumul de PR-uri (`205` în 7 zile) și tracțiunea comercială (`$0`):** munca inginerească avansează rapid, dar nu există încă nicio conversie reală plătită.
