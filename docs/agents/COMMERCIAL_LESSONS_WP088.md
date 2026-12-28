# COMMERCIAL_LESSONS_WP088 — Registru de lecții comerciale & protocol 24h

**Sursă cerință:** `docs/agents/WORK_PLAN.md` (`WP-088`, referință din `WP-030`) · **Baseline:** `2026-12-28` (`$0` încasat / `0` clienți plătitori conform `#1089`).

Regulă: înainte de orice val nou de outreach se consultă acest registru; după fiecare val se adaugă o intrare factuală (fără cifre inventate).

## 1. Intrări retroactive (`2026-12-20` → `2026-12-28`)

| Dată | Val / Canal | Variabilă testată | Rezultat măsurat (sursă) | Decizie pentru următorul val |
|---|---|---|---|---|
| 2026-12-20..24 | Parteneriate distribuție (`#1093`) | Pitch direct către platforme SEO/hosting (Semrush, 10Web, Hostinger, SiteGround, Cloudways, Yoast, Kinsta) | Yoast & Kinsta: **refuz definitiv**. Restul: fără răspuns până la follow-up `2026-12-27`. | Exclude Yoast/Kinsta definitiv; nu trimite mai mult de 1 follow-up pe același thread. |
| 2026-12-24..26 | Agenții + clienți finali (`WP-031..033`, `WP-039`: SG 7, CH 7, US 5, UK 19, IN 15, DXB–MC 14) | Emailuri personalizate în voce de sistem cu link spre `/audit/<domain>` (dosar ZDOS) + oferta `$49` Audit ca pas 1 | `0` răspunsuri substanțiale, `0` comenzi. Doar auto-reply-uri de sărbători + hard-bounces (`shblawyers.com`, `wdseo.co.uk`) + opt-out (`Pensiunea Warthe`). | Păstrează excluderile permanente; nu mai trimite în ferestre de sărbători; testează **canale cu cerere activă** (`WP-070` Fiverr/Upwork) în loc de cold email pur. |
| 2026-12-27 | Portofoliu extins (`65` emailuri / `33/78` SKU + `13` acquisition + `4` badge + `2` ticket follow-ups) | Lărgirea acoperirii SKU dincolo de Audit | `0` comenzi (`#1089`, `2026-12-27`). | Oprește dispersarea pe `33+` SKU-uri simultan; concentrează mesajul pe **Fix + Signed Proof** (`WP-095`) și **Monitor `$49/mo`** (`WP-072`). |
| 2026-12-25..28 | Directoare MCP (`#1094`: Glama, mcprush, Official MCP Registry) | Distribuție agent-native cu date exacte (`28` tools / `78` servicii) | Glama aprobat/claimed (`28` tools), mcprush `96/100`, Registry activ `v1.6.1` (încă `27` tools; `v1.6.2` așteaptă aprobare). | Continuă cu listări gratuite cu trafic real (`WP-097b` Stepthrough); verifică ca numărul de tool-uri să fie identic peste tot. |

## 2. Procedură obligatorie de răspuns în 24h (`WP-030` — primul răspuns substanțial)

1. **Clasificare:** `substanțial` / `auto-reply` / `bounce` / `opt-out`.
   - `opt-out` → excludere permanentă imediată (fără răspuns de vânzare).
   - `bounce` → excludere permanentă imediată.
2. **Răspuns substanțial (< 24h, voce `ZeusAI Autonomous Engine`):**
   - **Confirmă faptele lor** (max 2–3 probleme reale măsurate din dosarul `/audit/<domain>`, fără exagerări).
   - **Mapează cea mai ieftină soluție suficientă** (`REM-DAG/1.0`: nu recomanda `$299` dacă `$19` Fix Pack acoperă tot).
   - **Arată dovada verificabilă:** link spre `/samples/website-audit`, `/witness` sau propriul dosar `/audit/<domain>`.
   - **Un singur pas următor concret:** checkout direct (`Bitcoin −10%`, `PayPal`, `NOWPayments`) sau propunere de Audit `$49` ca pas cu risc minim.
   - **Zero promisiuni false:** menționează explicit că `llms.txt` nu garantează citări AI (`WP-081`).
3. **Logare:** adaugă rezultatul în tabelul de mai sus și actualizează `#1089`.
