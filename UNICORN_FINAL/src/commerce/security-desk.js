'use strict';

/**
 * Security Desk — End-to-End Security Engineering Deliverables (SD/2.0)
 *
 * Produces concrete, immediately usable security engineering packs:
 *  - Endpoint & Patch Governance Ledger (Markdown + CSV + passive inventory commands)
 *  - Compliance Control Evidence Matrix (NIS2, DORA, HIPAA, CMMC, PCI DSS)
 *  - Zero-Trust Network Partition Architecture (Zone matrix + YAML firewall policy)
 *  - Security Test Brief & Rules of Engagement (OWASP/PTES scope + finding template)
 *  - 24/7 Operations Watch Pack (SOC runbook + Alertmanager YAML + first-hour triage)
 *  - Incident Response Clock (NIST SP 800-61 timeline + chain-of-custody + comms)
 *  - Full Security Program Suite (all 6 security engineering packs combined)
 *
 * Strict safety guarantees: zero unauthorized scanning, zero exploit payloads,
 * zero agent installation, zero invented machines/breaches, zero fake certifications.
 */

const FRAMEWORKS = ['NIS2', 'DORA', 'HIPAA', 'CMMC', 'PCI DSS'];

function field(lines, key) {
  const prefix = String(key).toLowerCase() + ':';
  const hit = (lines || []).find((line) => String(line).toLowerCase().startsWith(prefix));
  return hit ? String(hit).slice(prefix.length).trim() : '';
}

function parts(value) {
  return String(value || '')
    .split(/[;|,\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 40);
}

function namedFrameworks(value) {
  const text = String(value || '').toUpperCase();
  if (!text) return FRAMEWORKS.slice();
  const picked = FRAMEWORKS.filter((name) => text.includes(name.toUpperCase()) || (name === 'PCI DSS' && text.includes('PCI')));
  return picked.length ? picked : FRAMEWORKS.slice();
}

function endpointLedger(lines) {
  const org = field(lines, 'orgName') || 'Your Organization';
  const assets = parts(field(lines, 'assets'));
  const rows = assets.length
    ? assets.map((asset, i) => '| AST-' + String(i + 1).padStart(3, '0') + ' | ' + asset + ' | Critical: 24h · High: 7d · Medium: 30d | Pending live check | Assign system owner |')
    : ['| — | No asset was named in the brief. No machine was invented. | Critical: 24h · High: 7d | — | — |'];
  const csvRows = [
    'Asset_ID,Asset_Name,OS_Version,Patch_SLA,Last_Patched_UTC,Owner_Email,MFA_Enforced,Disk_Encrypted',
    ...(assets.length
      ? assets.map((asset, i) => 'AST-' + String(i + 1).padStart(3, '0') + ',"' + asset.replace(/"/g, '""') + '",TBD,Critical-24h/High-7d,TBD,security@company.com,pending,pending')
      : ['AST-001,"add-your-host-here",TBD,Critical-24h/High-7d,TBD,security@company.com,pending,pending']),
  ];
  return [
    '## Endpoint ledger',
    '**Organization:** ' + org + ' · **Named assets:** ' + String(assets.length) + ' (inventory reflects only assets you list; no unauthorized scan is performed and no endpoint agent is installed).',
    '',
    '| ID | Asset | Patch SLA Target | Patch Status | Owner |',
    '| --- | --- | --- | --- | --- |',
    rows.join('\n'),
    '',
    '### Ready-to-Import Asset & Patch Ledger (`endpoint-ledger.csv`)',
    '```csv',
    ...csvRows,
    '```',
    '',
    '### Non-Intrusive Self-Run Inventory Commands (Run Locally on Your Own Hosts)',
    '```bash',
    '# Linux (Debian/Ubuntu): list pending security updates without modifying system',
    'apt list --upgradable 2>/dev/null | grep -i security || true',
    '# macOS: check OS build & pending software updates',
    'sw_vers && softwareupdate -l',
    '```',
  ].join('\n');
}

const CONTROLS = {
  NIS2: [
    ['Art. 21(2)(a) Risk Analysis & InfoSec Policy', 'Approved risk register + annual policy sign-off PDF'],
    ['Art. 21(2)(b) Incident Handling & 24h/72h Reporting', 'Incident runbook + CSIRT notification template + tabletop drill log'],
    ['Art. 21(2)(c) Business Continuity & Backup', 'Encrypted backup restore test log with verified RPO/RTO timestamps'],
    ['Art. 21(2)(d) Supply Chain Security', 'Critical vendor inventory + SBOM/dependency audit export'],
    ['Art. 21(2)(i) Access Control & MFA', 'IdP MFA enforcement screenshot + quarterly privilege review'],
  ],
  DORA: [
    ['Ch. II ICT Risk Management Framework', 'Board-approved ICT risk charter + architecture inventory'],
    ['Ch. III ICT-Related Incident Classification', 'Severity threshold matrix + regulator reporting workflow'],
    ['Ch. IV Digital Operational Resilience Testing', 'Annual vulnerability & failover drill report'],
    ['Ch. V Third-Party ICT Risk Register', 'Register of critical ICT providers + exit-strategy playbook'],
  ],
  HIPAA: [
    ['§164.312(a)(1) Access Control & Unique User IDs', 'RBAC matrix + zero shared-account attestation + automatic session timeout'],
    ['§164.312(b) Audit Controls', 'Immutable access-log retention config (6-year policy) + log review record'],
    ['§164.312(c)(1) Integrity Controls', 'Cryptographic checksum / SHA-256 verification for ePHI records'],
    ['§164.312(e)(1) Transmission Security', 'TLS 1.2+/1.3 cipher verification + HSTS headers across public endpoints'],
  ],
  CMMC: [
    ['AC.L2-3.1.1 Authorized Access Control', 'IAM role catalog + least-privilege access approval tickets'],
    ['IA.L2-3.5.3 Multifactor Authentication', 'Phishing-resistant MFA enforcement report across admin & remote accounts'],
    ['MP.L2-3.8.1 Media Protection', 'Full-disk encryption compliance report + media sanitization SOP'],
    ['SI.L2-3.14.1 Flaw Remediation', 'Patch SLA tracker + vulnerability remediation verification log'],
  ],
  'PCI DSS': [
    ['Req. 1 Network Security Controls', 'Cardholder Data Environment (CDE) segmentation diagram + firewall ruleset'],
    ['Req. 3 Protect Stored Account Data', 'Tokenization architecture confirming zero raw PAN storage'],
    ['Req. 7–8 Restrict Access & Authenticate', 'MFA enforcement + least-privilege DB/cloud role review'],
    ['Req. 10 Log & Monitor All Access', 'Centralized tamper-evident logging + daily alert review evidence'],
  ],
};

function controlEvidence(lines) {
  const org = field(lines, 'orgName') || 'Your Organization';
  const frameworks = namedFrameworks(field(lines, 'frameworks'));
  const blocks = frameworks.map((name) => {
    const rows = (CONTROLS[name] || []).map(([control, artifact]) => (
      '| ' + control + ' | ' + artifact + ' | Owner TBD | Open |'
    ));
    return [
      '### ' + name + ' Evidence Matrix',
      '| Control Reference | Exact Evidence Artifact to Attach | Control Owner | Audit Status |',
      '| --- | --- | --- | --- |',
      rows.join('\n'),
      '*Compliance transparency:* This workbook accelerates engineering & auditor preparation; it does not certify ' + name + ' or replace an accredited external assessor.',
    ].join('\n');
  });
  return [
    '## Control evidence',
    '**Organization:** ' + org + ' · **Frameworks Mapped:** ' + frameworks.join(', '),
    '',
    '## Scope',
    field(lines, 'scopeNote') || 'Core production applications, databases, identity providers, and CI/CD pipelines named by the buyer.',
    '',
    blocks.join('\n\n'),
  ].join('\n');
}

function networkPartition(lines) {
  const sites = field(lines, 'sites') || 'Primary Cloud / Office Environment';
  const systems = parts(field(lines, 'systems'));
  const named = systems.length
    ? systems.map((system) => '- `' + system + '` -> **Zone B: Application Tier** (private subnet, mTLS/TLS required, zero direct public SSH/DB exposure).').join('\n')
    : '- No custom system names were supplied; map each application service into Zone B below.';
  const yamlRules = [
    'version: "1.0"',
    'architecture: zero-trust-4-zone',
    'default_policy: deny_all',
    'zones:',
    '  - name: edge_dmz',
    '    allow_ingress: ["443/tcp from 0.0.0.0/0"]',
    '    allow_egress: ["app_tier:3000-3001/tcp"]',
    '  - name: app_tier',
    '    systems: ' + JSON.stringify(systems.length ? systems : ['web-api', 'worker']),
    '    allow_ingress: ["edge_dmz"]',
    '    allow_egress: ["data_tier:5432/tcp", "https_external:443/tcp"]',
    '  - name: data_tier',
    '    allow_ingress: ["app_tier:5432/tcp"]',
    '    allow_egress: []',
    '  - name: management_bastion',
    '    allow_ingress: ["vpn_cidr:22/tcp (hardware-key MFA)"]',
    '    allow_egress: ["app_tier", "data_tier"]',
  ].join('\n');
  return [
    '## Network partition',
    '**Sites:** ' + sites,
    '',
    '## Zones',
    '- **Zone A — Edge / Users (DMZ):** TLS termination, WAF, rate limiting, reverse proxy only.',
    '- **Zone B — Applications:** Stateless API/web runtimes with least-privilege egress.',
    '- **Zone C — Data Plane:** Databases, secret stores, backups (strictly loopback/private VPC, zero public IP).',
    '- **Zone D — Management:** Bastion/VPN access with hardware MFA and session logging.',
    named,
    '',
    '## Who may talk (Default-Deny Allowlist)',
    '- Users -> Edge DMZ (`443/tcp`) -> Applications (`internal port`).',
    '- Applications -> Data Plane (`5432/tcp` or private socket only).',
    '- Management Bastion -> Applications & Data Plane (MFA + audit logged).',
    '- **Explicitly Blocked:** Users -> Data Plane · Users -> Management · Data Plane -> Public Internet.',
    '',
    '### Declarative Zero-Trust Firewall Spec (`network-policy.yaml`)',
    '```yaml',
    yamlRules,
    '```',
    '*Deployment boundary:* Apply this policy through your own cloud firewall/Terraform/iptables review; this pack does not push live changes onto your devices.',
  ].join('\n');
}

function securityTestBrief(lines) {
  const targets = parts(field(lines, 'targets'));
  const list = targets.length
    ? targets.map((target) => '- `' + target + '`').join('\n')
    : '- [List authorized hostnames, API base URLs, and test accounts here before engagement begins.]';
  return [
    '## Security test brief',
    '## Scope',
    '**Authorized In-Scope Targets:**',
    list,
    '**Strictly Out of Scope:** Any host, third-party SaaS provider, employee device, or social-engineering vector not explicitly enumerated above.',
    '',
    '## Rules (Rules of Engagement — OWASP WSTG / PTES Aligned)',
    '- Written authorization from the asset owner is mandatory prior to any active assessment.',
    '- Zero destructive payloads, zero denial-of-service stress testing, and immediate stop-and-notify on any critical PII exposure.',
    '- **Safety guarantee:** This brief prepares and governs your assessment; it does not scan a network and does not include exploit code.',
    '',
    '## Window & Constraints',
    '- **Authorized Window:** ' + (field(lines, 'window') || 'Define UTC start/end window + emergency kill-switch contact'),
    '- **Operational Constraints:** ' + (field(lines, 'constraints') || 'Rate limit <= 5 req/sec; staging environment preferred for state-changing endpoints'),
    '',
    '## Report headings (Standardized Finding Template)',
    '1. **Finding Title & CVSS v3.1 Severity** (Critical / High / Medium / Low / Info)',
    '2. **Affected In-Scope Asset & Endpoint**',
    '3. **Technical Root Cause & Verified Evidence** (sanitized HTTP request/response)',
    '4. **Concrete Remediation Patch & Retest Verification Note**',
  ].join('\n');
}

function operationsWatch(lines) {
  const org = field(lines, 'orgName') || 'Your Organization';
  const contacts = field(lines, 'contacts') || 'Assign Primary On-Call, Secondary On-Call & Executive Escalation';
  const hours = field(lines, 'hours') || '24/7 Automated Alerting + Business-Hours Triage';
  return [
    '## Operations watch',
    '**Organization:** ' + org + ' · **Coverage Window:** ' + hours,
    '',
    '## What to record',
    'UTC timestamp, affected host/service, alert trigger & metric value, blast radius, mitigation command applied, and on-call engineer.',
    '',
    '## First hour (Triage & Stabilization Checklist)',
    '1. **Minute 0–5 (Acknowledge & Verify):** Confirm alert is live via `/health` and error-rate graphs; silence duplicate alert storms.',
    '2. **Minute 5–15 (Contain Impact):** Check recent deploys, RAM/CPU pressure, DB locks, and upstream payment/API reachability.',
    '3. **Minute 15–30 (Mitigate):** Roll back faulty release or shift traffic; notify contacts listed below with concise status.',
    '4. **Minute 30–60 (Verify & Log):** Confirm error rate & p95 latency recovered; record timeline for blameless post-mortem.',
    '',
    '## Contacts',
    contacts,
    '',
    '### Ready-to-Deploy Alert Rules (`ops-alerts.yml`)',
    '```yaml',
    'groups:',
    '  - name: core_service_health',
    '    rules:',
    '      - alert: HighHttp5xxRate',
    '        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.02',
    '        for: 3m',
    '        labels: { severity: critical }',
    '      - alert: HighMemoryUtilization',
    '        expr: (1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) > 0.88',
    '        for: 5m',
    '        labels: { severity: warning }',
    '```',
    '*Operational note:* Deploy these rules into your own monitoring stack alongside your ASPE workspace watchdog; this pack does not staff a third-party human SOC desk.',
  ].join('\n');
}

function incidentClock(lines) {
  const org = field(lines, 'orgName') || 'Your Organization';
  const happened = field(lines, 'whatHappened') || 'No incident text was on the order. No breach was invented.';
  const contacts = field(lines, 'contacts') || 'No one was named. No one was contacted automatically.';
  return [
    '## Incident clock',
    '**Organization:** ' + org + ' · **Standard:** NIST SP 800-61 & NIS2 24h/72h Reporting Clock',
    '',
    '## Timeline',
    '| UTC Timestamp | Phase | Event / Observation | Recorded By | Evidence Hash (SHA-256) |',
    '| --- | --- | --- | --- | --- |',
    '| T+00:00 | Detection | ' + happened.replace(/\|/g, '/') + ' | Incident Commander | Compute on raw log export |',
    '| T+00:15 | Containment | Isolate affected credentials/hosts; preserve volatile logs | Security Ops | — |',
    '| T+01:00 | Assessment | Confirm scope of impacted systems & data categories | Lead Engineer | — |',
    '| T+24:00 | Early Warning | Regulatory/CSIRT early warning deadline (if NIS2/DORA applies) | Legal / DPO | — |',
    '| T+72:00 | Formal Notice | GDPR Art. 33 / NIS2 formal notification checkpoint | Legal / DPO | — |',
    '',
    '## Who was told',
    contacts,
    '',
    '## Evidence kept',
    'Preserve immutable copies of reverse-proxy logs, auth audit logs, DB snapshots, and SHA-256 digests before rotating hosts. This structured ledger tracks your real response; it does not contact external parties automatically.',
  ].join('\n');
}

function securityHeadersPqcKit(lines) {
  const domain = field(lines, 'domain') || 'your-domain.example';
  const stack = field(lines, 'stack') || 'nginx / Cloudflare / Express';
  return [
    '## HTTP Security Headers & PQC TLS Readiness Hardening Kit',
    '**Target domain:** ' + domain + ' · **Edge stack:** ' + stack,
    '',
    '## Nginx Hardened Security Headers',
    '```nginx',
    'add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;',
    'add_header Content-Security-Policy "default-src \'self\'; frame-ancestors \'none\'; base-uri \'self\'; object-src \'none\'" always;',
    'add_header X-Content-Type-Options "nosniff" always;',
    'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
    'add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;',
    'add_header Cross-Origin-Opener-Policy "same-origin" always;',
    'add_header Cross-Origin-Resource-Policy "same-origin" always;',
    'server_tokens off;',
    '```',
    '',
    '## TLS 1.3 + Hybrid Post-Quantum Key Exchange (X25519MLKEM768)',
    '```nginx',
    'ssl_protocols TLSv1.3;',
    'ssl_prefer_server_ciphers off;',
    'ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;',
    '```',
    '',
    '## Express / Helmet Snippet',
    '```js',
    'app.disable("x-powered-by");',
    'app.use(helmet({',
    '  hsts: { maxAge: 63072000, includeSubDomains: true },',
    '  referrerPolicy: { policy: "strict-origin-when-cross-origin" },',
    '  crossOriginOpenerPolicy: { policy: "same-origin" },',
    '  crossOriginResourcePolicy: { policy: "same-origin" },',
    '}));',
    '```',
    '',
    '## Verification',
    'Paste live response headers into https://zeusai.pro/security-audit (or POST /api/security/headers-audit) to confirm Grade A+ (100/100) and TLS 1.3 hybrid key-exchange readiness. No quantum hardware is claimed.',
  ].join('\n');
}

function hybridPqAttestKit(lines) {
  const useCase = field(lines, 'useCase') || 'API receipts, release artifacts, and webhook signing';
  return [
    '## HYBRID-PQ-ATTEST/1.0 Signing & Anti-Downgrade Kit',
    '**Use case:** ' + useCase + ' · **Algorithms:** Ed25519 (FIPS 186-5) + ML-DSA-65 (FIPS 204)',
    '',
    '## Included Capabilities',
    '- Canonical JSON serialization (`stableStringify`) + domain-separated SHA-256 transcript digest.',
    '- Dual-key fingerprint (`hybridKid`) committing both public keys together.',
    '- Strict anti-downgrade AND-verification (`requireBoth: true` by default; embedded keys untrusted by default).',
    '- Dual-signed key-rotation continuity bridge (`K1 -> K2`).',
    '',
    '## Quick Start (Node.js >= 22)',
    '```bash',
    'npm install @noble/post-quantum',
    '```',
    '- Downloadable runnable kit file: `hybrid-pq-attest-kit.js` (delivered alongside this receipt).',
    '- Machine-readable spec: https://zeusai.pro/.well-known/hybrid-pq-attest.json',
    '- Stateless online verifier: https://zeusai.pro/security-audit (`POST /api/security/verify-hybrid-pq`).',
    '',
    'Honesty note: original ZeusAI composition of standardized FIPS 186-5 and FIPS 204 primitives — not claimed as an IETF RFC or world-first.',
  ].join('\n');
}

function dggProofGovernanceKit(lines) {
  const agentStack = field(lines, 'agentStack') || 'Node.js autonomous agent runtime';
  return [
    '## DGG-PROOF/1.0 AI Agent Governance & Anti-Oscillation Safety Kit',
    '**Target runtime:** ' + agentStack,
    '',
    '## Safety Invariants Enforced Pre-Decision',
    '- `neverRestarts` — rejects `pm2`, `process.exit`, `restart_backend`, `rm -rf` recommendations.',
    '- `neverMutatesMoneyPath` — rejects wallet, payout, beneficiary, or treasury mutation actions.',
    '- `neverExposesSecrets` — rejects secret/private-key material in decision payloads.',
    '',
    '## Counterfactual Scoring & Oscillation Circuit Breaker',
    '- Deterministic score: `urgency*0.45 + reversibility*0.25 - blastRadius*0.20 - userImpact*0.10`.',
    '- Records exact `deltaVsWinner` and `whyRejected` for every rejected alternative.',
    '- Detects `A -> B -> A -> B` flapping in a sliding window and overrides to `freeze_and_escalate`.',
    '- Bounded SHA-256 hash-chained decision receipts with optional `HYBRID-PQ-ATTEST/1.0` signing.',
    '',
    '## Reference & Runnable Artifact',
    '- Downloadable runnable kit file: `dgg-proof-governance-kit.js` (delivered alongside this receipt).',
    '- Live status reference: https://zeusai.pro/api/occ/governance-proof/status',
    '',
    'Honesty note: deterministic auditable safety layer — no AGI claim.',
  ].join('\n');
}

function securityPqcGovernanceBundle(lines) {
  return [
    '## Security, Hybrid PQC & Agent Governance Suite (All 3 Kits — Save $148)',
    'Combined delivery of all 3 standalone ZeusAI security & governance kits (`$99 + $249 + $299 = $647` separately; bundle `$499` list / `$449.10` BTC).',
    '',
    securityHeadersPqcKit(lines),
    '',
    hybridPqAttestKit(lines),
    '',
    dggProofGovernanceKit(lines),
    '',
    'Downloadable bundle file: `security-pqc-governance-suite.md` (delivered alongside this receipt).',
  ].join('\n');
}

function aiSkillSafetyKit(lines) {
  const stack = field(lines, 'stack') || 'MCP / Claude / Cursor / Codex';
  return [
    '## AI Skill & MCP Safety Scanner CLI Kit (`SKILLSAFE/1.0`)',
    `**Runtime stack:** ${stack}`,
    '- Downloadable zero-dependency CLI: `ai-skill-safety-gate.js` (delivered alongside this receipt).',
    '- Usage: `node ai-skill-safety-gate.js ./SKILL.md` (exits non-zero on high/critical findings for CI/CD).',
    '- Free online verifier: https://zeusai.pro/ai-skill-safety',
    '- Honesty note: static heuristic scan only — does not guarantee zero malware or replace sandboxing.',
  ].join('\n');
}

function scamCloneShieldKit(lines) {
  const dom = field(lines, 'officialDomain') || 'your-brand.example';
  return [
    '## Scam & Clone Anti-Impersonation Kit (`CLONESHIELD/1.0`)',
    `**Official domain:** ${dom}`,
    '- Downloadable zero-dependency offline CLI: `scam-clone-shield-kit.js` (delivered alongside this receipt).',
    `- Usage: \`node scam-clone-shield-kit.js "https://suspect.example" "${dom}"\``,
    '- Free online verifier: https://zeusai.pro/scam-shield',
    '- Optional upgrade: continuous monitoring via `instant-brand-monitor-starter` ($349/mo).',
    '- Honesty note: offline heuristic check only (zero SSRF); does not guarantee zero fraud.',
  ].join('\n');
}

function eaaWcagFixKit(lines) {
  const dom = field(lines, 'domain') || 'your-site.example';
  return [
    '## EAA / BFSG & WCAG 2.2 AA Quick-Fix CLI Kit (`EAA-CHECK/1.0`)',
    `**Target domain:** ${dom}`,
    '- Downloadable zero-dependency static HTML/CSS CLI: `eaa-wcag-fix-kit.js` (delivered alongside this receipt).',
    '- Usage: `node eaa-wcag-fix-kit.js ./index.html "#333333" "#ffffff"` (source patches only, zero fake overlays).',
    '- Free online verifier: https://zeusai.pro/accessibility-audit',
    '- Honesty note: automated static checks only; NOT legal advice or certification of EAA/BFSG compliance.',
  ].join('\n');
}

const WRITERS = {
  'instant-endpoint-ledger': endpointLedger,
  'instant-control-evidence': controlEvidence,
  'instant-network-partition': networkPartition,
  'instant-security-test-brief': securityTestBrief,
  'instant-operations-watch': operationsWatch,
  'instant-incident-clock': incidentClock,
  'instant-security-headers-pqc-kit': securityHeadersPqcKit,
  'instant-hybrid-pq-attest-kit': hybridPqAttestKit,
  'instant-dgg-proof-governance-kit': dggProofGovernanceKit,
  'instant-security-pqc-governance-bundle': securityPqcGovernanceBundle,
  'instant-ai-skill-safety-kit': aiSkillSafetyKit,
  'instant-scam-clone-shield-kit': scamCloneShieldKit,
  'instant-eaa-wcag-fix-kit': eaaWcagFixKit,
};

function deliver(serviceId, lines) {
  const id = String(serviceId || '');
  if (id === 'instant-security-program') {
    const org = field(lines, 'orgName') || 'Your Organization';
    const estate = field(lines, 'estate');
    const shared = lines.slice();
    if (estate && !field(lines, 'assets')) shared.push('assets: ' + estate);
    if (estate && !field(lines, 'systems')) shared.push('systems: ' + estate);
    if (estate && !field(lines, 'targets')) shared.push('targets: ' + estate);
    if (estate && !field(lines, 'whatHappened')) shared.push('whatHappened: ' + estate);
    return [
      '## Security program',
      '**Organization:** ' + org,
      'Unified Security Engineering Suite combining all 6 operational packs (Endpoint Ledger, Compliance Control Evidence, Zero-Trust Network Partition, Security Test Brief, 24/7 Operations Watch, and Incident Clock) with shared scope and live ASPE security workspace.',
      '',
      endpointLedger(shared),
      '',
      controlEvidence(shared),
      '',
      networkPartition(shared),
      '',
      securityTestBrief(shared),
      '',
      operationsWatch(shared),
      '',
      incidentClock(shared),
    ].join('\n');
  }
  const write = WRITERS[id];
  if (!write) return '';
  return write(lines || []);
}

module.exports = {
  FRAMEWORKS,
  deliver,
};
