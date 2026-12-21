# ZeusAI — cum ajungem la jucătorii mari

Data: 2026-12-21. Bază: analiza giganților din aceeași zi, catalog live
77 SKU, zero clienți plătitori documentați, operator independent fără
firmă/CUI/TVA declarate. Numele de companii sunt exemple de potrivire,
nu interes exprimat. Estimările de bani sunt scenarii, nu promisiuni.

## Răspunsul scurt

Nu pitch direct la Fortune 500. Jucătorii mari cumpără risc redus:
furnizor înregistrat, referințe, securitate verificabilă, SLA, ieșire
sigură. ZeusAI intră în trei trepte, în ordine:

1. **Prin canal aprobat** — agenția lor, platforma lor de hosting/CMS,
   marketplace/director MCP. White-label $149/$299/$499/lună, plugin
   WordPress gratuit, MCP 27 unelte. Fără vendor onboarding nou.
2. **Pilot plătit îngust** — o filială, un brand, 20 de domenii,
   90 de zile, succes măsurat înainte/după cu Proof-of-Fix semnat.
   Kickoff $2.500 creditat 100% în SOW + monitorizare listă.
3. **Contract pe portofoliu** — doar după pilot + entitate + pachet
   procurement complet. Realist $2.500–$10.000/lună monitorizare
   multi-brand cu SLA (estimare), nu milioane din prima zi.

## 1. Entitate și facturare (deblochează tot restul)

Owner-only, în această ordine:

- [ ] Alege forma: PFA/SRL în România (cel mai rapid pentru facturare
  UE) sau entitate UE/US dacă un partener o cere explicit. Nu deschide
  entitate străină preventiv — cost fără client.
- [ ] CUI, cont bancar pe firmă, facturare cu TVA/OSS după caz,
  W-8BEN-E pentru clienți US, termeni Net 30.
- [ ] Adresă profesională publică (poate fi spațiu de coworking),
  email pe domeniu pentru procurement (nu Yahoo personal).
- [ ] Asigurare răspundere profesională + cyber de bază, cotată după
  primul pilot, nu înainte.
- [ ] Pagină publică de identitate furnizor: entitate, CUI, contact,
  subprocessori, retenție date. Azi `/trust-safety` spune onest
  independent — se actualizează la înregistrare, nu înainte.

Până la entitate: vânzarea către mari se face prin agenție/platformă
care facturează clientul final. Asta nu e o slăbiciune de ascuns, e
canalul corect de intrare.

## 2. Pachet procurement: DPA, SLA, securitate

Există deja: `/legal/dpa`, `/legal/sla`,
`/.well-known/enterprise-compliance.json`, `security.txt`,
semnături Ed25519 verificabile public, hardening money-path/SSRF,
kill-switch, Revenue Guardian. Lipsesc pentru procurement serios:

- [ ] DPA revizuit juridic (azi: pagină publică, nerevizuită de avocat)
  + listă subprocessori cu locații și scop + termen de notificare
  incident (72h) + ștergere/export la ieșire.
- [ ] SLA cu niveluri reale: azi target 99,9% afișat fără măsurare
  publică de uptime. Corecție: publică uptime măsurat 90 de zile
  înainte să promiți procent; SLA plătit doar cu credite de serviciu
  definite în SOW.
- [ ] Chestionar de securitate completat onest (SIG/CAIQ lite):
  criptare în tranzit/repaus, acces, backup, incident response.
  Fără SOC 2 / ISO 27001 azi — se spune clar, cu roadmap, nu se
  mimează. SOC 2 Type I doar după primul contract enterprise
  (cost și timp mari fără client care-l cere).
- [ ] Pen-test extern de bază + remediere, raport rezumat sub NDA.
- [ ] Backup offsite ≥7 zile verificat + heartbeat extern +
  continuitate: export complet date client, escrow de cod opțional
  la contract mare. (Owner-only deschis azi.)
- [ ] Rotire credențiale din istoricul git + 2FA peste tot.
  (Owner-only deschis azi — înainte de orice chestionar.)

Regula: fiecare afirmație din pachet = dovadă linkabilă sau eticheta
„în curs / nu deținem încă”. Procurement pedepsește exagerarea mai
mult decât lipsa.

## 3. Referințe: dovada care contează

- Ținta 1: 10 clienți plătitori mici (agenții) → 3 studii de caz
  înainte/după cu Proof-of-Fix, testimonial semnat, logo cu permisiune.
- Ținta 2: 1 agenție mijlocie sau platformă care revinde white-label
  → referință de canal, mai valoroasă decât un logo mare fără contract.
- Ținta 3: 1 pilot într-o filială/brand mare → referința enterprise.
- Niciodată: logo fără contract, testimonial inventat, reducere mare
  pentru logo. Un logo neplătit e risc, nu referință.

În curs azi: follow-up agenții 2026-12-24, Explee test în credite
gratuite, parteneriate Duda/Rank Math trimise, Semrush/10Web/
Cloudways/Hostinger/SiteGround în așteptare, Yoast/Kinsta refuz politicos.

## 4. Oferta de pilot (produsul pentru mari)

**Enterprise Pilot — 20 domenii, 90 de zile.**

- Kickoff $2.500, creditat 100% în contractul următor (SKU existent).
- Monitorizare 20 domenii × $49/lună listă, raport săptămânal,
  alerte drift, Proof-of-Fix semnat la fiecare reparație verificată.
- Brand/phishing monitor opțional $349–$1.299/lună.
- Succes definit înainte: scoruri AI-readiness înainte/după, drift
  prins și reparat, timp de răspuns, raport final semnat.
- Fără acces la sisteme interne, fără date sensibile, doar domenii
  publice — asta taie jumătate din chestionarul de securitate.
- Ieșire: export complet, ștergere date, fără reînnoire automată
  fără semnătură.
- Citări AI: etichetate „not measured” până la măsurare reală îngustă;
  pilotul vinde readiness + reparație + dovadă, nu citări promise.

Pagina publică a pilotului + JSON machine-readable sunt livrate în
acest pachet (`/enterprise-pilot`,
`/.well-known/enterprise-readiness.json`) cu status onest de
procurement: ce există, ce lipsește, ce nu deținem încă.

## 5. Canale partenere (ordinea de atac)

| Tier | Canal | Ofertă | Stare 2026-12-21 |
|---|---|---|---|
| A | Agenții SEO mijlocii (UK/US/EU) | White-label $149–$499/lună | Outreach + follow-up 24.12, Explee test |
| A | Hosting/CMS: Hostinger, Cloudways, SiteGround, 10Web, Duda, Kinsta, Webflow | Plugin WP + white-label pentru clienții lor | Contactate; Duda/Rank Math confirmate; Kinsta refuz; Webflow cere app construită |
| A | Directoare MCP/A2A: registry oficial, Glama, mcp.so, awesome lists | MCP 27 unelte, credite $49–$499 | Registry live; Glama în așteptare; 11 PR-uri awesome |
| B | Platforme SEO: Semrush, Ahrefs, Yoast, Rank Math | Date/API, certificare, white-label | Semrush în așteptare; Yoast refuz; Rank Math trimis |
| B | Rețele de agenții mari (WPP/Publicis tip) | Pilot prin agenția locală, nu HQ | După 3 studii de caz agenții |
| C | Directoare enterprise/marketplace cloud | Listare după entitate + securitate | După pachet procurement |
| D | Direct Fortune 500 | Doar cu introducere caldă + pilot | Nu acum |

## 6. Lista țintă pe niveluri (exemple de potrivire)

- **Tier 1 — canal, acum:** agenții SEO 5–50 oameni UK/US/EU;
  hosting/CMS de mai sus; directoare MCP.
- **Tier 2 — pilot, după 3 referințe:** filiale/branduri regionale de
  retail, travel, media, telecom, bănci — echipe GEO/SEO locale cu
  buget de pilot, nu HQ global.
- **Tier 3 — contract, după pilot reușit:** portofolii multi-brand,
  brand protection la bănci/crypto/e-commerce, echipe GEO globale
  (doar cu citări măsurate real).
- **Nu țintim:** Industry OS ca soluție enterprise, compliance
  certificat, RAG pe date interne sensibile fără SOC 2/DPA.

## 7. Secvența de outreach (fără spam)

1. Scanare reală a domeniului țintă (dovadă, nu pitch).
2. Mesaj scurt: scor, 2–3 goluri concrete, link raport, ofertă pilot
   sau white-label, opt-out. Un singur follow-up.
3. Conversație 20 min: succes definit, domenii, termen, ieșire.
4. Pilot semnat mic → raport final semnat → studiu de caz cu permisiune.
5. Extindere portofoliu / introducere în rețeaua agenției.

Giganții nu răspund la cold email de la necunoscut; secvența de mai
sus e pentru Tier 1–2 și pentru introduceri calde, nu blast Fortune 500.

## 8. Calendar realist

- **Zilele 1–14:** primul client plătitor agenție; follow-up 24.12;
  Explee în credite gratuite; pagina pilot live (acest pachet).
- **Zilele 15–45:** 3–10 clienți agenții, 1–3 studii de caz,
  decizie entitate PFA/SRL, DPA revizuit juridic, uptime public măsurat.
- **Zilele 46–90:** 1 partener canal care revinde; pilot Tier 2
  propus cu referințe; pen-test de bază; citări AI măsurate îngust.
- **După 90:** contract portofoliu sau licență distribuție, doar cu
  dovada de mai sus. Fără dovadă, rămânem pe canal — nu forțăm direct.

## Ce s-a executat în acest pachet

- Pagină publică `/enterprise-pilot` + JSON
  `/.well-known/enterprise-readiness.json`: ofertă pilot, status
  procurement onest (entitate, referințe, certificări — ce lipsește
  e scris, nu ascuns), canale, contact.
- Linie în `llms.txt` pentru descoperire de către agenți AI.
- Test în lanțul CI care păzește onestitatea afirmațiilor.
- Acest plan ca document de lucru.

Owner-only rămâne: entitate/CUI/cont, semnături juridice, asigurare,
rotire credențiale + 2FA, backup offsite, heartbeat extern, decizii
de preț enterprise peste lista curentă.
