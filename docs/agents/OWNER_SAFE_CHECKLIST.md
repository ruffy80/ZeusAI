# OWNER_SAFE_CHECKLIST.md — pașii fără risc pentru Vladoi Ionut

Acest ghid strânge **doar** acțiunile pe care un agent nu are voie (sau nu poate) să le facă în locul tău, în ordinea sigură ca să nu te blochezi pe dinafară și să nu pierzi bani sau timp.

---

## 1. `#1092` — Rotație credențiale & 2FA (P0, ordinea sigură)

> **Regulă de aur:** nu șterge o cheie veche până nu confirmi că cheia nouă funcționează.

1. **Activează 2FA mai întâi** (aplicație authenticator + salvează backup codes offline):
   - GitHub → Settings → Password and authentication
   - Hetzner Cloud / Robot → Security
   - Domain registrar (`zeusai.pro`) → Security
   - Emailul de cont (`vladoi_ionut@yahoo.com`)
   - PayPal / NOWPayments / Whop (unde ai conturi active)
2. **Rotește cheile pe rând (câte una odată):**
   - Creează cheia nouă → actualizeaz-o în GitHub Secrets (și în `/etc/zeusai/secrets/` pe server dacă e cazul) → verifică un deploy / health check verde → abia apoi revocă cheia veche.
3. **Verifică alerta Dependabot #94** (1 alertă moderată pe `main`):
   - Deschide `GitHub → ruffy80/ZeusAI → Security → Dependabot` și apasă „Create Dependabot security update” dacă este sigur (CI trebuie să fie verde înainte de merge).

---

## 2. Comercial — primul client plătitor (`#1089`, `#1093`, `#1094`)

1. **Trimite mesajele doar după ce aprobi textul exact.**
   - Cele 3 draft-uri pentru pagina de Facebook `Zeusai Unicorn` sunt deja pregătite (nepublicate) în `docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md`.
   - Pentru agenții (`#1089`): oferă **un scan gratuit real** al site-ului lor și un link către un exemplu datat (`/samples/website-audit`), **nu** promisiuni de citări garantate.
2. **Directoare (`#1094`):** trimite câte 1 listare pe rând, cu cifre reale măsurate (28 MCP tools, 14 resources, link `https://zeusai.pro/api/mcp`). Nu pretinde protocol `2026-07-28` cât timp `initialize` răspunde `2025-03-26`.
3. **Opțional (`WP-062`):** pașii din browser pentru listarea în Custom GPT Store.

---

## 3. Reguli simple ca să nu faci nicio greșeală

1. **Nu lipi niciodată parole, tokenuri sau chei private în chat** (folosește GitHub Secrets sau prompt-ul securizat de credențiale).
2. **Nu da merge la un PR cu CI roșu** (mai ales `guard`, `Application tests` sau `No-Downgrade Guard`).
3. **Dacă rulezi backend-ul local**, folosește întotdeauna `DISABLE_SELF_MUTATION=1` ca să nu rescrie fișiere sursă.
4. **Nu comite niciodată `UNICORN_FINAL/data/**`.**
5. **Concentrează-te pe o ofertă simplă** pentru primul client: Scan gratuit → Audit \$49 → Fix \$149 / Monitor \$49/mo (Bitcoin `-10%`, plus PayPal / card / NOWPayments la prețul de listă).
