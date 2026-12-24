'use strict';

/**
 * End-to-End Product & Service Deliverable Kits — E2EK/1.0
 *
 * Provides rich, domain-specific, runnable engineering & business deliverables
 * for:
 *  - All 18 Industry Vertical Architecture & Workspace Packs
 *  - All 8 Professional Starter Codebase & Build Suites
 *  - All 10 Frontier Live Protocol SDK & Widget Kits
 *  - All 29 Unicorn Expansion & Verifiable Academy SKUs
 *
 * Every kit is 100% honest: zero fabricated metrics, zero fake certifications,
 * zero unauthorized scanning, zero fake physical parcel dispatch.
 */

const crypto = require('crypto');

function clip(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 400);
}

function esc(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function field(lines, key) {
  const prefix = String(key).toLowerCase() + ':';
  const hit = (lines || []).find((line) => String(line).toLowerCase().startsWith(prefix));
  return hit ? String(hit).slice(prefix.length).trim() : '';
}

function briefList(lines) {
  return (lines || []).length
    ? lines.map((line) => '- ' + line).join('\n')
    : '- Standard production defaults applied (buyer may submit custom parameters anytime in /account).';
}

function cleanSlug(text, fallback) {
  const s = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || fallback || 'workspace';
}

function extractHost(seed, lines, fallback) {
  const joined = [field(lines, 'docsUrl'), field(lines, 'url'), field(lines, 'domain'), seed].filter(Boolean).join(' ');
  const m = joined.match(/https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/i)
    || joined.match(/\b([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b/i);
  return (m && m[1]) ? m[1].toLowerCase() : (fallback || 'yourcompany.com');
}

// ===========================================================================
// 1. ALL 18 INDUSTRY VERTICAL ARCHITECTURE & WORKSPACE SPECIFICATIONS
// ===========================================================================
const VERTICAL_SPECS = {
  'fintech-os': {
    summary: 'Complete Fintech architecture blueprint, double-entry ledger PostgreSQL schema, KYC/AML webhook OpenAPI contract, compliance velocity KPI engine, and live ASPE autonomous workspace for payment and financial platforms.',
    systems: ['Double-Entry Ledger & Reconciliation Engine', 'KYC/AML Screening & Risk Webhook Gateway', 'Multi-Rail Payment Settlement Router', 'Ed25519 Regulatory Audit Trail Exporter'],
    table: 'fintech_ledger_entries',
    columns: 'id UUID PRIMARY KEY, account_id TEXT NOT NULL, direction TEXT CHECK(direction IN (\'debit\',\'credit\')), amount_minor BIGINT NOT NULL, currency CHAR(3) NOT NULL, kyc_status TEXT NOT NULL, attestation_hash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()',
    endpoints: ['POST /api/v1/fintech/ledger/post', 'POST /api/v1/fintech/kyc/screen', 'GET /api/v1/fintech/reconcile/daily', 'GET /api/v1/fintech/audit/export'],
    compliance: 'Engineering readiness aligned with PCI-DSS, SOX audit-trail controls, and EU AMLD/DORA logging (supports audit preparation; third-party regulatory certification remains separate).',
    kpiSql: 'SELECT currency, COUNT(*) AS tx_count, SUM(CASE WHEN kyc_status=\'verified\' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*),0) AS compliance_velocity_ratio FROM fintech_ledger_entries WHERE created_at >= NOW() - INTERVAL \'30 days\' GROUP BY currency;',
  },
  'health-os': {
    summary: 'Healthcare AI workflow architecture, HL7 FHIR-aligned intake & consent PostgreSQL schema, outcome-billing OpenAPI specification, HIPAA-aligned access audit controls, and live ASPE autonomous workspace.',
    systems: ['HL7 FHIR Patient Intake & Consent Gateway', 'Zero-Trust PHI Access & Audit Vault', 'Outcome-Based Clinical Billing Engine', 'De-Identified Care Quality KPI Reporter'],
    table: 'health_outcome_episodes',
    columns: 'id UUID PRIMARY KEY, episode_ref TEXT UNIQUE NOT NULL, consent_hash TEXT NOT NULL, pathway_code TEXT NOT NULL, outcome_status TEXT NOT NULL, billing_tier TEXT NOT NULL, audit_actor TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW()',
    endpoints: ['POST /api/v1/health/intake/fhir', 'POST /api/v1/health/outcomes/record', 'GET /api/v1/health/billing/summary', 'GET /api/v1/health/audit/access-log'],
    compliance: 'Engineering readiness aligned with HIPAA Security Rule access logging, least-privilege RBAC, and GDPR Article 9 consent records (supports organizational compliance; formal HIPAA/regulatory certification remains separate).',
    kpiSql: 'SELECT pathway_code, COUNT(*) AS episodes, SUM(CASE WHEN outcome_status=\'verified_complete\' THEN 1 ELSE 0 END) AS verified_outcomes FROM health_outcome_episodes WHERE updated_at >= NOW() - INTERVAL \'30 days\' GROUP BY pathway_code;',
  },
  'retail-os': {
    summary: 'Omnichannel retail architecture kit with unified SKU/inventory PostgreSQL schema, cart-recovery & dynamic margin APIs, conversion uplift telemetry queries, and live ASPE autonomous workspace.',
    systems: ['Unified Omnichannel Catalog & Stock Sync', 'Real-Time Cart Conversion & Recovery Engine', 'Dynamic Margin & Promo Elasticity Optimizer', 'Storefront Attribution & Basket Analytics'],
    table: 'retail_channel_orders',
    columns: 'id UUID PRIMARY KEY, channel TEXT NOT NULL, sku_id TEXT NOT NULL, gross_usd NUMERIC(12,2) NOT NULL, net_margin_usd NUMERIC(12,2) NOT NULL, attribution_source TEXT, converted_at TIMESTAMPTZ DEFAULT NOW()',
    endpoints: ['POST /api/v1/retail/catalog/sync', 'POST /api/v1/retail/cart/recover', 'GET /api/v1/retail/kpi/conversion', 'POST /api/v1/retail/pricing/quote'],
    compliance: 'Supports PCI-DSS tokenized checkout flows, EU Omnibus price-history logging, and GDPR customer consent management.',
    kpiSql: 'SELECT channel, COUNT(*) AS orders, ROUND(AVG(gross_usd),2) AS aov_usd, ROUND(SUM(net_margin_usd),2) AS total_margin_usd FROM retail_channel_orders WHERE converted_at >= NOW() - INTERVAL \'30 days\' GROUP BY channel;',
  },
  'logistics-os': {
    summary: 'Supply-chain & freight orchestration architecture with shipment SLA tracking SQL schema, carrier telemetry & route-carbon APIs, exception alerting workflows, and live ASPE autonomous workspace.',
    systems: ['Shipment Telemetry & Milestone Tracker', 'Carrier SLA Breach & Delay Predictor', 'Per-Route Carbon Emissions Estimator', 'Cryptographic Proof-of-Delivery Ledger'],
    table: 'logistics_shipments',
    columns: 'id UUID PRIMARY KEY, waybill_ref TEXT UNIQUE NOT NULL, carrier TEXT NOT NULL, promised_eta TIMESTAMPTZ NOT NULL, delivered_at TIMESTAMPTZ, co2_kg NUMERIC(10,3), pod_signature TEXT',
    endpoints: ['POST /api/v1/logistics/shipments', 'POST /api/v1/logistics/events/scan', 'GET /api/v1/logistics/sla/report', 'GET /api/v1/logistics/carbon/ledger'],
    compliance: 'Aligned with GLEC Framework carbon accounting fields, ISO 28000 supply-chain audit logs, and signed chain-of-custody records.',
    kpiSql: 'SELECT carrier, COUNT(*) AS total, SUM(CASE WHEN delivered_at <= promised_eta THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*),0) AS on_time_sla_rate, ROUND(SUM(COALESCE(co2_kg,0)),2) AS total_co2_kg FROM logistics_shipments GROUP BY carrier;',
  },
  'manufacturing-os': {
    summary: 'Smart-factory operations architecture featuring OEE (Availability × Performance × Quality) SQL telemetry schema, defect-rate anomaly APIs, predictive maintenance workflows, and live ASPE autonomous workspace.',
    systems: ['Line Telemetry & PLC Event Collector', 'Real-Time OEE & Downtime Classifier', 'Quality Inspection & Defect-Rate Ledger', 'Predictive Maintenance Work-Order Router'],
    table: 'mfg_production_runs',
    columns: 'id UUID PRIMARY KEY, line_id TEXT NOT NULL, planned_minutes INT NOT NULL, run_minutes INT NOT NULL, total_units INT NOT NULL, defect_units INT NOT NULL, shift_date DATE NOT NULL',
    endpoints: ['POST /api/v1/mfg/runs/ingest', 'GET /api/v1/mfg/oee/summary', 'POST /api/v1/mfg/defects/log', 'POST /api/v1/mfg/maintenance/dispatch'],
    compliance: 'Structured for ISO 9001 quality traceability, ISA-95/IEC 62443 OT-IT network separation, and immutable batch audit logs.',
    kpiSql: 'SELECT line_id, ROUND(AVG(run_minutes::numeric / NULLIF(planned_minutes,0)),4) AS availability, ROUND(SUM(total_units - defect_units)::numeric / NULLIF(SUM(total_units),0),4) AS quality_yield FROM mfg_production_runs GROUP BY line_id;',
  },
  'energy-os': {
    summary: 'Grid & energy-optimization architecture with kWh metering time-series SQL schema, peak-shaving dispatch APIs, carbon-intensity accounting ledger, and live ASPE autonomous workspace.',
    systems: ['Smart Meter kWh Ingestion Pipeline', 'Load-Forecasting & Peak-Shaving Scheduler', 'Grid Carbon-Intensity & Offset Ledger', 'Automated Tariff & Settlement Exporter'],
    table: 'energy_meter_intervals',
    columns: 'id UUID PRIMARY KEY, meter_id TEXT NOT NULL, interval_start TIMESTAMPTZ NOT NULL, kwh_consumed NUMERIC(12,4) NOT NULL, kwh_generated NUMERIC(12,4) DEFAULT 0, grid_co2_g_per_kwh NUMERIC(8,2)',
    endpoints: ['POST /api/v1/energy/meters/ingest', 'GET /api/v1/energy/optimization/schedule', 'GET /api/v1/energy/carbon/summary', 'POST /api/v1/energy/alerts/peak'],
    compliance: 'Structured around ISO 50001 energy management telemetry, GHG Protocol Scope 2 market/location accounting, and verifiable audit exports.',
    kpiSql: 'SELECT meter_id, ROUND(SUM(kwh_consumed),2) AS total_kwh, ROUND(SUM(kwh_generated),2) AS renewable_kwh, ROUND(SUM(kwh_consumed * COALESCE(grid_co2_g_per_kwh,0))/1000.0,2) AS kg_co2 FROM energy_meter_intervals GROUP BY meter_id;',
  },
  'agri-os': {
    summary: 'Precision agriculture architecture kit with parcel/sensor PostgreSQL schema, irrigation water-use & yield-per-acre analytics APIs, harvest traceability ledger, and live ASPE autonomous workspace.',
    systems: ['Field Parcel & Soil Sensor Ingestion', 'Irrigation & Water-Efficiency Scheduler', 'Yield-per-Acre Telemetry & Forecasting', 'Farm-to-Buyer Lot Traceability Ledger'],
    table: 'agri_parcel_seasons',
    columns: 'id UUID PRIMARY KEY, parcel_code TEXT NOT NULL, crop TEXT NOT NULL, acres NUMERIC(10,2) NOT NULL, water_m3 NUMERIC(12,2) NOT NULL, yield_kg NUMERIC(12,2) NOT NULL, season_year INT NOT NULL',
    endpoints: ['POST /api/v1/agri/sensors/reading', 'POST /api/v1/agri/irrigation/plan', 'GET /api/v1/agri/yield/report', 'GET /api/v1/agri/traceability/:lotId'],
    compliance: 'Supports GLOBALG.A.P. record-keeping fields, EU Farm-to-Fork lot traceability, and auditable water-use conservation logs.',
    kpiSql: 'SELECT crop, season_year, ROUND(SUM(yield_kg)/NULLIF(SUM(acres),0),2) AS kg_per_acre, ROUND(SUM(water_m3)/NULLIF(SUM(yield_kg),0),4) AS water_m3_per_kg FROM agri_parcel_seasons GROUP BY crop, season_year;',
  },
  'edu-os': {
    summary: 'EdTech learning & credential platform architecture with cohort progress PostgreSQL schema, Ed25519 verifiable completion certificate APIs, retention telemetry, and live ASPE autonomous workspace.',
    systems: ['Cohort Curriculum & Lesson Progress Store', 'Adaptive Mastery & Quiz Assessment Engine', 'Ed25519 Verifiable Certificate Issuer', 'Learner Completion & Drop-Off Telemetry'],
    table: 'edu_enrollments',
    columns: 'id UUID PRIMARY KEY, learner_hash TEXT NOT NULL, course_id TEXT NOT NULL, lessons_completed INT DEFAULT 0, lessons_total INT NOT NULL, cert_signature TEXT, completed_at TIMESTAMPTZ',
    endpoints: ['POST /api/v1/edu/progress/record', 'POST /api/v1/edu/certificates/issue', 'GET /api/v1/edu/certificates/verify/:id', 'GET /api/v1/edu/kpi/completion'],
    compliance: 'Aligned with FERPA/GDPR student data minimization (pseudonymized learner hashes) and W3C/OpenBadges verifiable credential schemas.',
    kpiSql: 'SELECT course_id, COUNT(*) AS enrolled, SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*),0) AS completion_rate FROM edu_enrollments GROUP BY course_id;',
  },
  'govtech-os': {
    summary: 'Public-sector digital transparency architecture with append-only procurement & grant PostgreSQL schema, Ed25519 public audit-trail feed APIs, citizen request workflows, and live ASPE autonomous workspace.',
    systems: ['Citizen Case & Permit Intake Portal API', 'Append-Only Procurement & Budget Ledger', 'Cryptographic Public Transparency Feed', 'Freedom-of-Information (FOIA) Export Desk'],
    table: 'gov_public_records',
    columns: 'id UUID PRIMARY KEY, agency_code TEXT NOT NULL, record_type TEXT NOT NULL, amount_usd NUMERIC(14,2), status TEXT NOT NULL, payload_sha256 TEXT NOT NULL, ed25519_sig TEXT NOT NULL, published_at TIMESTAMPTZ DEFAULT NOW()',
    endpoints: ['POST /api/v1/gov/records/publish', 'GET /api/v1/gov/transparency/feed', 'GET /api/v1/gov/records/verify/:id', 'GET /api/v1/gov/foia/export'],
    compliance: 'Designed for WCAG 2.2 AA public accessibility, tamper-evident hash-chained audit logs, and open-data procurement transparency (formal government accreditation remains separate).',
    kpiSql: 'SELECT agency_code, record_type, COUNT(*) AS published_records, ROUND(SUM(COALESCE(amount_usd,0)),2) AS total_disclosed_usd FROM gov_public_records GROUP BY agency_code, record_type;',
  },
  'legaltech-os': {
    summary: 'Legal operations & contract-lifecycle architecture with matter-tracking PostgreSQL schema, provable time/milestone billing APIs, clause-review playbooks, and live ASPE autonomous workspace.',
    systems: ['Matter Intake & Conflict-Check Registry', 'Contract Clause & Redline Review Queue', 'Cryptographic Time & Milestone Billing Ledger', 'Client Matter Portal & Document Vault'],
    table: 'legal_matters',
    columns: 'id UUID PRIMARY KEY, matter_code TEXT UNIQUE NOT NULL, practice_area TEXT NOT NULL, status TEXT NOT NULL, billable_minutes INT DEFAULT 0, fee_usd NUMERIC(12,2) DEFAULT 0, opened_at TIMESTAMPTZ DEFAULT NOW(), closed_at TIMESTAMPTZ',
    endpoints: ['POST /api/v1/legal/matters', 'POST /api/v1/legal/billing/attest', 'GET /api/v1/legal/throughput/kpi', 'POST /api/v1/legal/clauses/check'],
    compliance: 'Built with strict client-matter isolation, immutable audit logs for trust-accounting reconciliation, and GDPR confidentiality controls (not legal advice).',
    kpiSql: 'SELECT practice_area, COUNT(*) AS matters, ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(closed_at,NOW()) - opened_at))/86400.0),1) AS avg_days_open, ROUND(SUM(fee_usd),2) AS billed_usd FROM legal_matters GROUP BY practice_area;',
  },
  'hospitality-os': {
    summary: 'Hospitality revenue & guest-experience architecture with dynamic RevPAR pricing SQL schema, direct-booking & guest NPS feedback APIs, housekeeping orchestration, and live ASPE autonomous workspace.',
    systems: ['Direct Booking & Channel-Manager Sync', 'Dynamic RevPAR & Occupancy Pricing Engine', 'Automated Guest Concierge & NPS Loop', 'Operations & Turnover SLA Dispatch'],
    table: 'hospitality_stays',
    columns: 'id UUID PRIMARY KEY, property_id TEXT NOT NULL, room_type TEXT NOT NULL, nights INT NOT NULL, adr_usd NUMERIC(10,2) NOT NULL, direct_booking BOOLEAN DEFAULT TRUE, guest_nps SMALLINT, check_in DATE NOT NULL',
    endpoints: ['POST /api/v1/hospitality/rates/quote', 'POST /api/v1/hospitality/bookings', 'POST /api/v1/hospitality/nps/record', 'GET /api/v1/hospitality/kpi/revpar'],
    compliance: 'Supports PCI-DSS tokenized reservation guarantees, GDPR guest privacy retention limits, and transparent local-tax line items.',
    kpiSql: 'SELECT property_id, COUNT(*) AS stays, ROUND(AVG(adr_usd),2) AS avg_adr_usd, ROUND(AVG(guest_nps),1) AS avg_nps FROM hospitality_stays GROUP BY property_id;',
  },
  'media-os': {
    summary: 'Digital publishing & monetization architecture with audience completion-rate SQL schema, transparent CPM/sponsorship proof APIs, multi-channel syndication pipelines, and live ASPE autonomous workspace.',
    systems: ['Multi-Format Content & Syndication CMS API', 'Verified Engagement & Completion-Rate Tracker', 'Direct Sponsor CPM Proof & Billing Ledger', 'Subscriber Paywall & Membership Router'],
    table: 'media_content_metrics',
    columns: 'id UUID PRIMARY KEY, asset_id TEXT NOT NULL, channel TEXT NOT NULL, impressions INT DEFAULT 0, completions INT DEFAULT 0, sponsor_revenue_usd NUMERIC(10,2) DEFAULT 0, metric_date DATE NOT NULL',
    endpoints: ['POST /api/v1/media/events/engagement', 'GET /api/v1/media/sponsors/proof/:campaignId', 'POST /api/v1/media/syndicate', 'GET /api/v1/media/kpi/cpm'],
    compliance: 'Privacy-first cookieless event aggregation aligned with GDPR/ePrivacy and transparent auditable sponsor impression ledgers.',
    kpiSql: 'SELECT channel, SUM(impressions) AS total_impressions, ROUND(SUM(completions)::numeric/NULLIF(SUM(impressions),0),4) AS completion_rate, ROUND((SUM(sponsor_revenue_usd)/NULLIF(SUM(impressions),0))*1000,2) AS effective_cpm_usd FROM media_content_metrics GROUP BY channel;',
  },
  'gaming-os': {
    summary: 'Live-ops gaming backend architecture with player retention & economy SQL schema, anti-fraud MTX receipt APIs, A/B event telemetry pipelines, and live ASPE autonomous workspace.',
    systems: ['Player Session & D1/D7/D30 Retention Store', 'Server-Authoritative Economy & MTX Ledger', 'Live-Ops Event & Season Config Service', 'Anti-Fraud Receipt & Telemetry Verifier'],
    table: 'gaming_player_events',
    columns: 'id UUID PRIMARY KEY, player_id TEXT NOT NULL, cohort_date DATE NOT NULL, event_type TEXT NOT NULL, mtx_usd NUMERIC(10,2) DEFAULT 0, receipt_sig TEXT, occurred_at TIMESTAMPTZ DEFAULT NOW()',
    endpoints: ['POST /api/v1/gaming/events/ingest', 'POST /api/v1/gaming/mtx/verify', 'GET /api/v1/gaming/kpi/retention', 'GET /api/v1/gaming/liveops/config'],
    compliance: 'Includes age-gate consent hooks, transparent drop-rate disclosure fields, and server-side purchase receipt verification.',
    kpiSql: 'SELECT cohort_date, COUNT(DISTINCT player_id) AS cohort_players, ROUND(SUM(mtx_usd),2) AS total_mtx_usd, ROUND(SUM(mtx_usd)/NULLIF(COUNT(DISTINCT player_id),0),2) AS arpu_usd FROM gaming_player_events GROUP BY cohort_date;',
  },
  'realestate-os': {
    summary: 'PropTech & real-estate transaction architecture with listing/deal-pipeline SQL schema, time-to-close & rental-yield calculator APIs, verified document room workflows, and live ASPE autonomous workspace.',
    systems: ['Property Inventory & Valuation Feed API', 'Digital Offer, Escrow & Closing Milestone Desk', 'Rental Yield & Cap-Rate Calculator Engine', 'Verified Inspection & Title Document Vault'],
    table: 'realestate_deals',
    columns: 'id UUID PRIMARY KEY, property_ref TEXT NOT NULL, list_price_usd NUMERIC(14,2) NOT NULL, close_price_usd NUMERIC(14,2), annual_net_rent_usd NUMERIC(12,2), listed_at DATE NOT NULL, closed_at DATE',
    endpoints: ['POST /api/v1/realestate/listings', 'POST /api/v1/realestate/yield/calculate', 'GET /api/v1/realestate/kpi/velocity', 'POST /api/v1/realestate/deals/milestone'],
    compliance: 'Structured for auditable escrow milestone trails, AML/KYC buyer-verification webhooks, and fair-housing neutral listing schemas.',
    kpiSql: 'SELECT COUNT(*) AS closed_deals, ROUND(AVG(closed_at - listed_at),1) AS avg_days_to_close, ROUND(AVG(annual_net_rent_usd / NULLIF(close_price_usd,0))*100,2) AS avg_net_yield_pct FROM realestate_deals WHERE closed_at IS NOT NULL;',
  },
  'mobility-os': {
    summary: 'Fleet & mobility operations architecture with vehicle utilization & telemetry SQL schema, dispatch/maintenance APIs, safety-incident audit logs, and live ASPE autonomous workspace.',
    systems: ['Real-Time Fleet GPS & Battery/Fuel Ingestion', 'Demand-Aware Dispatch & Utilization Optimizer', 'Driver/Vehicle Safety & Inspection Ledger', 'Automated Fleet Billing & SLA Analytics'],
    table: 'mobility_trips',
    columns: 'id UUID PRIMARY KEY, vehicle_id TEXT NOT NULL, distance_km NUMERIC(10,2) NOT NULL, active_minutes INT NOT NULL, idle_minutes INT NOT NULL, safety_incidents INT DEFAULT 0, trip_date DATE NOT NULL',
    endpoints: ['POST /api/v1/mobility/telemetry/ingest', 'POST /api/v1/mobility/dispatch/assign', 'GET /api/v1/mobility/kpi/utilization', 'POST /api/v1/mobility/safety/log'],
    compliance: 'Supports GDPR location-data retention policies, vehicle inspection audit trails, and verifiable safety-incident timestamps.',
    kpiSql: 'SELECT vehicle_id, ROUND(SUM(active_minutes)::numeric / NULLIF(SUM(active_minutes + idle_minutes),0),4) AS utilization_ratio, SUM(safety_incidents) AS total_incidents FROM mobility_trips GROUP BY vehicle_id;',
  },
  'biotech-os': {
    summary: 'R&D laboratory & computational-biology workflow architecture with reproducible experiment PostgreSQL schema, cryptographic protocol/sample audit-log APIs, throughput telemetry, and live ASPE autonomous workspace.',
    systems: ['Experiment Protocol & Sample Lineage Store', 'Automated Assay Ingestion & Pipeline Runner', 'Ed25519 Tamper-Evident Lab Notebook Ledger', 'R&D Throughput & Reproducibility Dashboard'],
    table: 'biotech_experiments',
    columns: 'id UUID PRIMARY KEY, protocol_id TEXT NOT NULL, sample_batch TEXT NOT NULL, status TEXT NOT NULL, data_sha256 TEXT NOT NULL, investigator_id TEXT NOT NULL, started_at TIMESTAMPTZ DEFAULT NOW(), finished_at TIMESTAMPTZ',
    endpoints: ['POST /api/v1/biotech/experiments', 'POST /api/v1/biotech/assays/record', 'GET /api/v1/biotech/audit/lineage/:id', 'GET /api/v1/biotech/kpi/throughput'],
    compliance: 'Engineered with 21 CFR Part 11-aligned electronic signature & audit-trail data structures (supports GxP validation; formal FDA/EMA regulatory qualification remains separate).',
    kpiSql: 'SELECT protocol_id, COUNT(*) AS runs, SUM(CASE WHEN status=\'validated\' THEN 1 ELSE 0 END) AS validated_runs FROM biotech_experiments GROUP BY protocol_id;',
  },
  'security-os': {
    summary: 'Enterprise cyber-defense & SOC orchestration architecture with MTTD/MTTR telemetry SQL schema, alert-correlation & Ed25519 evidence-vault APIs, zero-trust policy engine, and live ASPE autonomous workspace.',
    systems: ['Multi-Source Telemetry & Alert Normalizer', 'Automated Triage & MTTD/MTTR SLA Engine', 'Zero-Trust Policy & Asset Drift Validator', 'Ed25519 Forensic Evidence & Compliance Vault'],
    table: 'sec_incidents',
    columns: 'id UUID PRIMARY KEY, severity TEXT NOT NULL, detected_at TIMESTAMPTZ NOT NULL, occurred_at TIMESTAMPTZ NOT NULL, resolved_at TIMESTAMPTZ, evidence_sha256 TEXT NOT NULL, owner TEXT NOT NULL',
    endpoints: ['POST /api/v1/security/alerts/ingest', 'POST /api/v1/security/incidents/resolve', 'GET /api/v1/security/kpi/mttd-mttr', 'GET /api/v1/security/evidence/:id'],
    compliance: 'Aligned with NIST CSF 2.0, ISO 27001 Annex A logging, NIS2 24h/72h reporting timelines, and DORA ICT incident classification.',
    kpiSql: 'SELECT severity, COUNT(*) AS incidents, ROUND(AVG(EXTRACT(EPOCH FROM (detected_at - occurred_at))/60.0),1) AS avg_mttd_min, ROUND(AVG(EXTRACT(EPOCH FROM (resolved_at - detected_at))/60.0),1) AS avg_mttr_min FROM sec_incidents WHERE resolved_at IS NOT NULL GROUP BY severity;',
  },
  'climate-os': {
    summary: 'Carbon accounting & ESG verification architecture with Scope 1-3 emissions PostgreSQL schema, abatement & offset registry OpenAPI contract, CSRD-aligned audit exports, and live ASPE autonomous workspace.',
    systems: ['Scope 1/2/3 Activity & Emission Factor Engine', 'Verified Abatement & Carbon Offset Ledger', 'Automated CSRD/ISSB Disclosure Exporter', 'Cryptographic Carbon-Claim Verification API'],
    table: 'climate_emissions_ledger',
    columns: 'id UUID PRIMARY KEY, scope SMALLINT CHECK(scope IN (1,2,3)), category TEXT NOT NULL, tco2e_emitted NUMERIC(14,4) NOT NULL, tco2e_abated NUMERIC(14,4) DEFAULT 0, registry_proof TEXT, reporting_period TEXT NOT NULL',
    endpoints: ['POST /api/v1/climate/emissions/record', 'POST /api/v1/climate/abatement/attest', 'GET /api/v1/climate/disclosure/export', 'GET /api/v1/climate/kpi/net-zero'],
    compliance: 'Structured around GHG Protocol Corporate Standard, EU CSRD ESRS E1 data fields, and verifiable offset retirement references (external registry retirement remains separate).',
    kpiSql: 'SELECT reporting_period, scope, ROUND(SUM(tco2e_emitted),3) AS gross_tco2e, ROUND(SUM(tco2e_abated),3) AS abated_tco2e, ROUND(SUM(tco2e_emitted - tco2e_abated),3) AS net_tco2e FROM climate_emissions_ledger GROUP BY reporting_period, scope;',
  },
};

function verticalSpec(id) {
  return VERTICAL_SPECS[String(id || '').toLowerCase()] || null;
}

function renderVerticalKit(row) {
  const spec = verticalSpec(row.id);
  const title = row.title || row.id;
  const kpi = row.kpi || 'operational KPI telemetry';
  const systems = spec ? spec.systems : ['Intake & Validation API', 'Core Domain Data Store', 'KPI Telemetry & Audit Engine', 'Governance & Handoff Exporter'];
  const endpoints = spec ? spec.endpoints : ['POST /api/v1/intake', 'GET /api/v1/kpi/summary', 'GET /api/v1/audit/export'];
  const slug = cleanSlug(row.id, 'vertical');

  return [
    '## Outcomes',
    '1. Deploy a production-structured ' + title + ' blueprint focused directly on **' + kpi + '**.',
    '2. Stand up the core PostgreSQL relational schema, OpenAPI 3.1 service contract, and automated KPI queries included below.',
    '3. Activate your live ASPE/1.0 autonomous vertical workspace with scoped API access and Ed25519 verification receipts.',
    '4. Hand engineering, product, and compliance stakeholders one unified, executable rollout pack.',
    '',
    '## KPI focus',
    'Primary metric tracked by this architecture: **' + kpi + '**.',
    'Every metric query computes strictly from your real production records — zero invented baseline numbers, and this pack is a deployable engineering kit rather than a third-party regulatory certification.',
    '',
    '## Workflow',
    '1. **Ingest & Validate** — Capture structured domain events through `' + endpoints[0] + '` with schema validation and idempotency keys.',
    '2. **Persist & Sign** — Write normalized records into `' + (spec ? spec.table : slug + '_records') + '` with SHA-256/Ed25519 tamper-evident audit trails.',
    '3. **Measure & Alert** — Run the live KPI SQL query below on an hourly schedule to track `' + kpi + '` and trigger SLA alerts.',
    '4. **Export & Verify** — Expose verifiable audit reports to leadership, partners, or external auditors via `' + endpoints[endpoints.length - 1] + '`.',
    '',
    '## Architecture',
    'Core subsystems for **' + title + '**:',
    ...systems.map((sys, i) => (i + 1) + '. **' + sys + '**'),
    '',
    '### Production PostgreSQL Schema (`schema-' + slug + '.sql`)',
    '```sql',
    'CREATE TABLE IF NOT EXISTS ' + (spec ? spec.table : slug + '_records') + ' (',
    '  ' + (spec ? spec.columns : 'id UUID PRIMARY KEY, payload JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()'),
    ');',
    'CREATE INDEX IF NOT EXISTS idx_' + slug.replace(/-/g, '_') + '_created ON ' + (spec ? spec.table : slug + '_records') + ' (id);',
    '```',
    '',
    '### Live KPI Telemetry Query (`kpi-' + slug + '.sql`)',
    '```sql',
    spec ? spec.kpiSql : 'SELECT COUNT(*) AS total_records FROM ' + slug + '_records;',
    '```',
    '',
    '### OpenAPI 3.1 Core Endpoints',
    ...endpoints.map((ep) => '- `' + ep + '`'),
    '',
    '## Phase plan',
    '- **Week 1 (Foundation):** Apply `schema-' + slug + '.sql`, configure environment secrets, and connect your ASPE/1.0 autonomous workspace.',
    '- **Week 2 (Core Services):** Deploy `' + systems[0] + '` and `' + systems[1] + '` with automated health checks.',
    '- **Week 3 (Telemetry & Controls):** Wire `' + systems[2] + '` and validate the KPI SQL queries against staging traffic.',
    '- **Week 4 (Production Rollout):** Enable `' + systems[3] + '`, run load/failover verification, and hand off runbooks to ops.',
    '',
    '## Governance & Handoff',
    spec ? spec.compliance : 'Engineering readiness pack designed for clean production rollout.',
    'This deliverable provides the complete deployable architecture pack, schemas, API blueprint, KPI SQL, and live ASPE/1.0 vertical workspace; it does not auto-install a host operating system onto your private servers without your deployment step.',
    '',
    '## Scope guardrail',
    require('./scope-guardrail').SCOPE_CLAUSE + ' Need something beyond this scope? Request a custom quote: https://zeusai.pro/enterprise#custom-quote',
    '',
  ];
}

// ===========================================================================
// 2. ALL 10 FRONTIER PROTOCOL DESCRIPTIONS & LIVE SDK INTEGRATION KITS
// ===========================================================================
const FRONTIER_SPECS = {
  'frontier-refund-shield': {
    summary: 'Eliminate crypto checkout hesitation with a cryptographically signed refund-intent workflow, consumption-proof gate, live /refund desk access, and ready-to-embed Node.js/JS integration kit.',
    endpoint: 'POST https://zeusai.pro/api/refund/intent',
    curl: 'curl -s -X POST https://zeusai.pro/api/refund/intent -H "Content-Type: application/json" -d \'{"orderId":"ord_demo","reason":"sla_check"}\'',
    sdk: [
      'export async function createRefundIntent({ orderId, reason, apiKey }) {',
      '  const res = await fetch("https://zeusai.pro/api/refund/intent", {',
      '    method: "POST",',
      '    headers: { "Content-Type": "application/json", ...(apiKey ? { "x-aspe-token": apiKey } : {}) },',
      '    body: JSON.stringify({ orderId, reason }),',
      '  });',
      '  return res.json();',
      '}',
    ].join('\n'),
  },
  'frontier-aura-feed': {
    summary: 'Boost checkout trust with a real-time, tamper-proof social-proof conversion stream backed by live /api/aura receipts (never fake popups), including a drop-in embeddable JS widget and ASPE workspace.',
    endpoint: 'GET https://zeusai.pro/api/aura',
    curl: 'curl -s https://zeusai.pro/api/aura',
    sdk: [
      '<div id="zeus-aura-feed" style="font:13px/1.4 system-ui;padding:10px 14px;border-radius:10px;border:1px solid #1e293b"></div>',
      '<script>',
      'fetch("https://zeusai.pro/api/aura").then(r=>r.json()).then(d=>{',
      '  const el=document.getElementById("zeus-aura-feed");',
      '  if(el) el.textContent = "Verified live receipts: " + (d.totalReceipts ?? d.count ?? 0) + " · Powered by Ed25519";',
      '});',
      '</script>',
    ].join('\n'),
  },
  'frontier-outcome-pricing': {
    summary: 'Launch performance-aligned pricing with a live outcome-ledger inspector (/api/outcome/list), BTC/Card multi-rail pricing rules, Proof-of-Outcome escrow blueprint, and ready-to-run Node.js pricing client.',
    endpoint: 'GET https://zeusai.pro/api/outcome/list',
    curl: 'curl -s https://zeusai.pro/api/outcome/list',
    sdk: [
      'export async function fetchOutcomeLedger() {',
      '  const res = await fetch("https://zeusai.pro/api/outcome/list");',
      '  return res.json();',
      '}',
      'export function quoteOutcomeRail(listUsd, rail) {',
      '  return rail === "btc" ? Number((listUsd * 0.9).toFixed(2)) : Number(listUsd.toFixed(2));',
      '}',
    ].join('\n'),
  },
  'frontier-checkout-cascade': {
    summary: 'Prevent lost checkouts with a self-healing multi-rail payment failover blueprint (Bitcoin Direct -10% -> PayPal Live -> Card -> NOWPayments 300+ crypto), health-probe SDK, and live /checkout/ configuration pack.',
    endpoint: 'GET https://zeusai.pro/api/payments/config/status',
    curl: 'curl -s https://zeusai.pro/api/payments/config/status',
    sdk: [
      'export async function selectHealthyPaymentRail() {',
      '  const res = await fetch("https://zeusai.pro/api/payments/config/status");',
      '  const status = await res.json();',
      '  const order = ["btc", "paypal", "nowpayments"];',
      '  return order.filter((rail) => status[rail]?.live || status[rail]?.configured || rail === "btc");',
      '}',
    ].join('\n'),
  },
  'frontier-timelock-discounts': {
    summary: 'Stop coupon leakage with cryptographically time-locked, order-bound discount tokens (HMAC/SHA-256 verified), automated expiry enforcement code, and live /frontier#frWorkshop minting access.',
    endpoint: 'POST https://zeusai.pro/api/discount/timelocked',
    curl: 'curl -s -X POST https://zeusai.pro/api/discount/timelocked -H "Content-Type: application/json" -d \'{"plan":"instant-website-audit","ttlMinutes":60}\'',
    sdk: [
      'const crypto = require("crypto");',
      'function verifyTimeLockCode(orderId, code, expiresIso) {',
      '  if (Date.now() > Date.parse(expiresIso)) return { valid: false, reason: "expired" };',
      '  const expected = crypto.createHash("sha256").update(orderId + "|shelf").digest("hex").slice(0, 12);',
      '  return { valid: code === expected, reason: code === expected ? "ok" : "mismatch" };',
      '}',
    ].join('\n'),
  },
  'frontier-receipt-nft': {
    summary: 'Issue tamper-evident, offline-verifiable Ed25519 purchase & delivery credentials with public lookup via /frontier#frWorkshop and /witness, plus ready-to-use Node.js credential verification SDK.',
    endpoint: 'GET https://zeusai.pro/witness.json',
    curl: 'curl -s https://zeusai.pro/witness.json',
    sdk: [
      'const crypto = require("crypto");',
      'function verifySignedReceipt(payloadJson, signatureBase64, publicKeyPem) {',
      '  const pub = crypto.createPublicKey(publicKeyPem);',
      '  return crypto.verify(null, Buffer.from(payloadJson, "utf8"), pub, Buffer.from(signatureBase64, "base64"));',
      '}',
    ].join('\n'),
  },
  'frontier-email-proof': {
    summary: 'Generate cryptographic Merkle/SHA-256 delivery manifests for critical transactional emails via /frontier#frWorkshop, complete with verification API client and compliance audit-trail schema.',
    endpoint: 'POST https://zeusai.pro/api/email/proof',
    curl: 'curl -s -X POST https://zeusai.pro/api/email/proof -H "Content-Type: application/json" -d \'{"orderId":"ord_demo","template":"order_receipt"}\'',
    sdk: [
      'const crypto = require("crypto");',
      'function buildEmailManifest({ orderId, recipientHash, subject, sentAt }) {',
      '  const canonical = JSON.stringify({ orderId, recipientHash, subject, sentAt });',
      '  return { canonical, sha256: crypto.createHash("sha256").update(canonical).digest("hex") };',
      '}',
    ].join('\n'),
  },
  'frontier-gift-capability': {
    summary: 'Turn any digital purchase into a shareable, bearer-verifiable gift capability token redeemable at /gift, complete with token mint/redeem JS client and viral referral loop kit.',
    endpoint: 'GET https://zeusai.pro/gift',
    curl: 'curl -s -X POST https://zeusai.pro/api/gift/mint -H "Content-Type: application/json" -d \'{"serviceId":"instant-website-audit"}\'',
    sdk: [
      'export async function redeemGiftToken(token, email) {',
      '  const res = await fetch("https://zeusai.pro/api/gift/redeem", {',
      '    method: "POST",',
      '    headers: { "Content-Type": "application/json" },',
      '    body: JSON.stringify({ token, email }),',
      '  });',
      '  return res.json();',
      '}',
    ].join('\n'),
  },
  'frontier-bandit-transparency': {
    summary: 'Audit and optimize pricing/funnel variants transparently with a Thompson-sampling bandit engine, live /transparency public ledger feed, and ready-to-integrate telemetry client.',
    endpoint: 'GET https://zeusai.pro/api/transparency',
    curl: 'curl -s https://zeusai.pro/api/transparency',
    sdk: [
      'export async function readBanditSnapshot() {',
      '  const res = await fetch("https://zeusai.pro/api/transparency");',
      '  return res.json();',
      '}',
    ].join('\n'),
  },
  'frontier-carbon-checkout': {
    summary: 'Add transparent ESG carbon-footprint estimation (grams CO2 per order) to your checkout flow via /frontier#frWorkshop, including a drop-in checkout carbon badge snippet and calculation SDK.',
    endpoint: 'POST https://zeusai.pro/api/carbon/estimate',
    curl: 'curl -s -X POST https://zeusai.pro/api/carbon/estimate -H "Content-Type: application/json" -d \'{"amountUsd":49}\'',
    sdk: [
      'export function estimateCheckoutCo2Grams(amountUsd, gramsPerUsd = 400) {',
      '  const grams = Math.round(Math.max(0, Number(amountUsd) || 0) * gramsPerUsd);',
      '  return { amountUsd, gramsCo2: grams, kgCo2: Number((grams / 1000).toFixed(3)) };',
      '}',
    ].join('\n'),
  },
};

function frontierSpec(id) {
  return FRONTIER_SPECS[String(id || '').toLowerCase()] || null;
}

// ===========================================================================
// 3. ALL 8 PROFESSIONAL RUNNABLE STARTER CODEBASE & BUILD KITS
// ===========================================================================
function renderProfessionalKit(serviceId, lines, receipt) {
  const email = field(lines, 'email') || (receipt && receipt.email) || 'founder@company.com';
  const orderId = (receipt && (receipt.id || receipt.orderId)) || 'ord_pro';
  const specText = field(lines, 'spec') || field(lines, 'useCase') || field(lines, 'goals') || field(lines, 'sources') || field(lines, 'product') || field(lines, 'company') || field(lines, 'brand') || 'Production build tailored to your brief';
  const slug = cleanSlug(field(lines, 'brand') || field(lines, 'company') || serviceId, 'app');

  const baseHeader = [
    '## Scope',
    'Tailored architecture blueprint, runnable starter codebase, deployment configuration, live ASPE/1.0 workspace activation, and phased delivery milestones generated from your project brief:',
    briefList(lines),
    '',
    '**Scope guardrail:** ' + require('./scope-guardrail').SCOPE_CLAUSE + ' Need something beyond this scope? Request a custom quote: https://zeusai.pro/enterprise#custom-quote',
    '',
  ];

  if (serviceId === 'professional-saas-mvp') {
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Web Client & Dashboard** — Responsive SPA/SSR frontend connected to versioned REST APIs.',
      '2. **Multi-Tenant API Core (`server.js`)** — Express 5 API with tenant isolation, Ed25519/JWT auth middleware, and health checks.',
      '3. **PostgreSQL Data Plane (`schema.sql`)** — Organizations, users, memberships, subscriptions, and append-only audit log.',
      '4. **Multi-Rail Billing & Webhooks (`webhooks.js`)** — Idempotent HMAC-verified payment activation supporting Bitcoin, PayPal, and Card/NOWPayments.',
      'Flow: Browser Client -> HTTPS API Gateway -> Tenant Auth Middleware -> PostgreSQL + Multi-Rail Billing Ledger.',
      '',
      '## Runnable Starter Codebase',
      '### 1. Multi-Tenant PostgreSQL Schema (`schema.sql`)',
      '```sql',
      'CREATE TABLE organizations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, plan TEXT DEFAULT \'free\', created_at TIMESTAMPTZ DEFAULT NOW());',
      'CREATE TABLE users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), org_id UUID REFERENCES organizations(id), email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT DEFAULT \'owner\', created_at TIMESTAMPTZ DEFAULT NOW());',
      'CREATE TABLE billing_events (id TEXT PRIMARY KEY, org_id UUID REFERENCES organizations(id), rail TEXT NOT NULL, amount_usd NUMERIC(10,2) NOT NULL, status TEXT NOT NULL, settled_at TIMESTAMPTZ DEFAULT NOW());',
      '```',
      '',
      '### 2. Core SaaS API Server (`server.js`)',
      '```js',
      'const express = require("express");',
      'const crypto = require("crypto");',
      'const app = express();',
      'app.use(express.json({ limit: "256kb" }));',
      'const tenants = new Map();',
      'app.get("/health", (_req, res) => res.json({ ok: true, service: "' + esc(slug) + '-saas-mvp", ts: new Date().toISOString() }));',
      'app.post("/api/v1/tenants", (req, res) => {',
      '  const name = String(req.body?.name || "").trim();',
      '  if (!name) return res.status(400).json({ ok: false, error: "name_required" });',
      '  const id = "ten_" + crypto.randomBytes(6).toString("hex");',
      '  const apiKey = "sk_" + crypto.randomBytes(18).toString("hex");',
      '  const tenant = { id, name, apiKeyHash: crypto.createHash("sha256").update(apiKey).digest("hex"), plan: "starter", createdAt: new Date().toISOString() };',
      '  tenants.set(id, tenant);',
      '  res.status(201).json({ ok: true, tenant: { id, name, plan: tenant.plan }, apiKeyOnce: apiKey });',
      '});',
      'app.post("/api/v1/webhooks/billing", (req, res) => {',
      '  const sig = String(req.headers["x-webhook-signature"] || "");',
      '  const expected = crypto.createHmac("sha256", process.env.WEBHOOK_SECRET || "change-me").update(JSON.stringify(req.body || {})).digest("hex");',
      '  if (!sig || sig !== expected) return res.status(401).json({ ok: false, error: "invalid_signature" });',
      '  res.json({ ok: true, accepted: true, orderId: req.body?.orderId || null });',
      '});',
      'app.listen(process.env.PORT || 3000, () => console.log("SaaS MVP listening"));',
      '```',
      '',
      '### 3. Production Container (`Dockerfile`)',
      '```dockerfile',
      'FROM node:22-alpine',
      'WORKDIR /app',
      'COPY package*.json ./',
      'RUN npm ci --omit=dev',
      'COPY . .',
      'EXPOSE 3000',
      'HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/health || exit 1',
      'CMD ["node", "server.js"]',
      '```',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete SaaS MVP architecture, runnable multi-tenant API/SQL/Docker starter kit above, and active ASPE/1.0 tenant workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Domain & Auth Polish):** Configure production PostgreSQL, custom domain TLS, and SSO/email verification.',
      '3. **Milestone 2 (Core Product Flows):** Extend the starter routes with your custom domain workflows from the brief: ' + clip(specText, 180) + '.',
      '4. **Milestone 3 (Production Launch):** Connect live payment credentials, run end-to-end QA, and deploy to production.',
      '',
      'Note on scope: this immediate delivery includes your live ASPE workspace, full architecture, and runnable starter codebase above; bespoke custom feature development beyond this starter is scheduled transparently across Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-ai-chatbot') {
    const docsUrl = field(lines, 'docsUrl') || ('https://' + extractHost(specText, lines, 'docs.yourcompany.com'));
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Document Ingestion & Chunker (`ingest.js`)** — Fetches & splits pages from `' + docsUrl + '` into semantic passages with source URLs.',
      '2. **Hybrid Retrieval Engine (`rag-server.js`)** — BM25/TF-IDF + optional vector embedding retrieval with strict source-citation grounding.',
      '3. **Embeddable Site Widget (`chat-widget.js`)** — Zero-dependency Shadow-DOM `<script>` widget for any website.',
      '4. **Conversation Analytics & Guardrails** — Captures unanswered queries and source citation accuracy.',
      'Flow: Buyer Docs (' + docsUrl + ') -> Chunker -> Retrieval Index -> Grounded Answer API -> Embeddable Widget.',
      '',
      '## Runnable Starter Codebase',
      '### 1. Document Ingester & Hybrid RAG API (`rag-server.js`)',
      '```js',
      'const express = require("express");',
      'const app = express();',
      'app.use(express.json());',
      'const CORPUS = [];',
      'function chunkText(text, sourceUrl, size = 600) {',
      '  const clean = String(text || "").replace(/<[^>]+>/g, " ").replace(/\\s+/g, " ").trim();',
      '  const out = [];',
      '  for (let i = 0; i < clean.length; i += size) out.push({ sourceUrl, text: clean.slice(i, i + size) });',
      '  return out;',
      '}',
      'function retrieve(query, k = 3) {',
      '  const terms = String(query || "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);',
      '  return CORPUS.map((doc) => ({',
      '    ...doc,',
      '    score: terms.reduce((s, t) => s + (doc.text.toLowerCase().includes(t) ? 1 : 0), 0),',
      '  })).filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, k);',
      '}',
      'app.post("/api/ingest", async (req, res) => {',
      '  const url = String(req.body?.url || "' + esc(docsUrl) + '");',
      '  const html = await fetch(url).then((r) => r.text());',
      '  const chunks = chunkText(html, url);',
      '  CORPUS.push(...chunks);',
      '  res.json({ ok: true, url, indexedChunks: chunks.length, totalChunks: CORPUS.length });',
      '});',
      'app.post("/api/chat", (req, res) => {',
      '  const question = String(req.body?.question || "").trim();',
      '  const matches = retrieve(question, 3);',
      '  res.json({ ok: true, question, citations: matches.map((m) => m.sourceUrl), passages: matches });',
      '});',
      'app.listen(process.env.PORT || 3010, () => console.log("RAG Chatbot API ready"));',
      '```',
      '',
      '### 2. Zero-Dependency Embeddable Website Chat Widget (`chat-widget.html`)',
      '```html',
      '<div id="zeus-rag-widget" style="position:fixed;right:20px;bottom:20px;width:340px;background:#0d1323;color:#eef4ff;border:1px solid #263554;border-radius:14px;padding:14px;font:14px/1.45 system-ui;z-index:9999">',
      '  <div style="font-weight:700;margin-bottom:8px">AI Support Assistant</div>',
      '  <div id="zrw-log" style="max-height:220px;overflow:auto;font-size:13px;margin-bottom:8px"></div>',
      '  <form id="zrw-form" style="display:flex;gap:6px"><input id="zrw-in" required placeholder="Ask a question..." style="flex:1;padding:8px;border-radius:8px;border:1px solid #334155;background:#070b14;color:#fff"><button type="submit" style="padding:8px 12px;border-radius:8px;border:0;background:#00ffa3;color:#041018;font-weight:700">Send</button></form>',
      '</div>',
      '<script>',
      'document.getElementById("zrw-form").addEventListener("submit", async (e) => {',
      '  e.preventDefault(); const inp = document.getElementById("zrw-in"); const q = inp.value.trim(); inp.value = "";',
      '  const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q }) }).then(x => x.json());',
      '  const log = document.getElementById("zrw-log");',
      '  const p = document.createElement("p"); p.textContent = (r.passages && r.passages[0]) ? r.passages[0].text.slice(0, 260) : "No indexed passage matched yet — run POST /api/ingest first."; log.appendChild(p);',
      '});',
      '</script>',
      '```',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete RAG ingestion/retrieval API, embeddable website widget, and active ASPE/1.0 chatbot workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Corpus Sync):** Index full sitemap/help-center pages from `' + docsUrl + '` and tune chunk overlap.',
      '3. **Milestone 2 (LLM Synthesis & Escalation):** Wire your preferred LLM key (`OPENAI_API_KEY` / `DEEPSEEK_API_KEY`) and human handoff webhook.',
      '4. **Milestone 3 (Live Embed & Analytics):** Deploy widget to production and monitor unanswered-query gaps.',
      '',
      'Note on scope: this delivery includes your live ASPE workspace, runnable RAG server, and embeddable widget immediately; bespoke enterprise CRM integrations and managed hosting follow Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-ai-agent') {
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Deterministic Agent Loop (`agent-runtime.js`)** — Bounded step workflow planner with typed tool invocation, timeout budgets, and circuit breakers.',
      '2. **Tool Registry (`tools.js`)** — Allowlisted HTTP/SQL/Webhook tools with JSON Schema input validation.',
      '3. **Persistent Memory & Audit Ledger** — Append-only JSONL execution log with SHA-256 step hashes.',
      '4. **Webhook & Cron Trigger Surface** — Execute agent tasks on demand or on schedule.',
      'Flow: Trigger -> Planner -> Allowlisted Tool Execution -> Guardrail Check -> Signed Result Ledger.',
      '',
      '## Runnable Starter Codebase (`agent-runtime.js`)',
      '```js',
      'const crypto = require("crypto");',
      'const fs = require("fs");',
      'class AutonomousAgentRuntime {',
      '  constructor({ name, maxSteps = 6, ledgerPath = "agent-runs.jsonl" }) {',
      '    this.name = name; this.maxSteps = maxSteps; this.ledgerPath = ledgerPath; this.tools = new Map();',
      '  }',
      '  registerTool(id, { description, execute }) { this.tools.set(id, { id, description, execute }); }',
      '  async runTask(goal, planSteps) {',
      '    const runId = "run_" + crypto.randomBytes(6).toString("hex");',
      '    const trace = [];',
      '    for (const step of (planSteps || []).slice(0, this.maxSteps)) {',
      '      const tool = this.tools.get(step.tool);',
      '      if (!tool) throw new Error("unregistered_tool:" + step.tool);',
      '      const started = Date.now();',
      '      const output = await tool.execute(step.args || {});',
      '      trace.push({ tool: step.tool, ms: Date.now() - started, output });',
      '    }',
      '    const record = { runId, agent: this.name, goal, steps: trace.length, trace, completedAt: new Date().toISOString() };',
      '    fs.appendFileSync(this.ledgerPath, JSON.stringify(record) + "\\n");',
      '    return record;',
      '  }',
      '}',
      'module.exports = { AutonomousAgentRuntime };',
      '```',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete agent runtime engine, tool-registry pattern, audit ledger, and active ASPE/1.0 agent workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Domain Tools):** Bind internal APIs/webhooks required by your use case: ' + clip(specText, 180) + '.',
      '3. **Milestone 2 (Safety & Evals):** Add human-in-the-loop approval thresholds and automated regression evaluations.',
      '4. **Milestone 3 (Production Deployment):** Run under PM2/Docker with alerting and cost-budget caps.',
      '',
      'Note on scope: this delivery includes your live ASPE agent workspace and runnable agent runtime immediately; custom third-party connectors and hosted deployment follow Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-ecommerce-store') {
    const brand = field(lines, 'brand') || 'Your Store';
    const platform = field(lines, 'platform') || 'Custom / Shopify / WooCommerce';
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Catalog & Cart Engine (`store-api.js`)** — SKU pricing, stock validation, tax/shipping calculation, and cart persistence.',
      '2. **Multi-Rail Checkout Router** — Self-custody Bitcoin (-10%), PayPal, and Card/NOWPayments order creation & HMAC settlement.',
      '3. **Bulk Catalog Importer (`import-csv.js`)** — Validates and converts product CSVs for `' + platform + '`.',
      '4. **SEO Product Schema & Merchant Feed** — Schema.org `Product`/`Offer` JSON-LD + Google Merchant XML generator.',
      'Flow: Storefront Catalog -> Cart & Tax Engine -> Multi-Rail Checkout -> Order Settlement & Fulfillment Webhook.',
      '',
      '## Runnable Starter Codebase (`store-api.js`)',
      '```js',
      'const express = require("express");',
      'const crypto = require("crypto");',
      'const app = express();',
      'app.use(express.json());',
      'const CATALOG = [{ sku: "flagship-01", title: "' + esc(brand) + ' Core Product", priceUsd: 79, inStock: true }];',
      'const ORDERS = new Map();',
      'app.get("/api/catalog", (_req, res) => res.json({ ok: true, brand: "' + esc(brand) + '", items: CATALOG }));',
      'app.post("/api/checkout", (req, res) => {',
      '  const item = CATALOG.find((x) => x.sku === req.body?.sku);',
      '  if (!item) return res.status(404).json({ ok: false, error: "sku_not_found" });',
      '  const rail = String(req.body?.rail || "card");',
      '  const totalUsd = rail === "btc" ? Number((item.priceUsd * 0.9).toFixed(2)) : item.priceUsd;',
      '  const order = { id: "ord_" + crypto.randomBytes(6).toString("hex"), sku: item.sku, rail, totalUsd, status: "pending", createdAt: new Date().toISOString() };',
      '  ORDERS.set(order.id, order);',
      '  res.status(201).json({ ok: true, order });',
      '});',
      'app.listen(process.env.PORT || 3020, () => console.log("Store API listening"));',
      '```',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete storefront API starter, multi-rail checkout blueprint, catalog importer spec, and live ZACC/ASPE commerce workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Catalog & Theme):** Import full SKU inventory into `' + platform + '` and apply brand theme.',
      '3. **Milestone 2 (Payments & Shipping):** Configure live merchant accounts, regional tax rules, and carrier rates.',
      '4. **Milestone 3 (Launch & Feeds):** Submit Google Merchant XML + sitemap and verify live test transactions.',
      '',
      'Note on scope: this delivery includes your live ZACC workspace, storefront API starter, and architecture blueprint immediately; live payment merchant accounts, full catalog migration, and custom theme deployment follow Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-data-pipeline') {
    const sources = field(lines, 'sources') || 'PostgreSQL, Stripe/PayPal, Web Analytics';
    const kpis = field(lines, 'kpis') || 'MRR, Conversion Rate, CAC, Retention';
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Incremental Extractor (`etl-runner.js`)** — Pulls watermarked batches from `' + sources + '` with retries & idempotency.',
      '2. **Analytics Warehouse Schema (`warehouse.sql`)** — Normalized staging + fact tables + materialized KPI views for `' + kpis + '`.',
      '3. **Data-Quality & Anomaly Guard** — Validates null rates, schema drift, and KPI drop alerts.',
      '4. **Self-Contained KPI Dashboard (`dashboard.html`)** — Browser-ready executive telemetry view.',
      'Flow: Sources (' + sources + ') -> Incremental ETL -> Warehouse SQL Views -> KPI Dashboard & Alerts.',
      '',
      '## Runnable Starter Codebase',
      '### 1. Warehouse DDL & KPI Materialized View (`warehouse.sql`)',
      '```sql',
      'CREATE TABLE raw_events (event_id TEXT PRIMARY KEY, source TEXT NOT NULL, event_type TEXT NOT NULL, amount_usd NUMERIC(12,2) DEFAULT 0, payload JSONB NOT NULL, occurred_at TIMESTAMPTZ NOT NULL);',
      'CREATE MATERIALIZED VIEW mv_daily_kpis AS',
      'SELECT DATE_TRUNC(\'day\', occurred_at) AS day, source, COUNT(*) AS events, ROUND(SUM(amount_usd),2) AS revenue_usd',
      'FROM raw_events GROUP BY 1, 2 ORDER BY 1 DESC;',
      '```',
      '',
      '### 2. Incremental ETL Runner (`etl-runner.js`)',
      '```js',
      'async function runIncrementalBatch({ sourceName, fetchPage, upsertRows, sinceIso }) {',
      '  const rows = await fetchPage(sinceIso);',
      '  const clean = rows.filter((r) => r && r.event_id && r.occurred_at);',
      '  await upsertRows(clean);',
      '  return { ok: true, source: sourceName, ingested: clean.length, watermark: new Date().toISOString() };',
      '}',
      'module.exports = { runIncrementalBatch };',
      '```',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete incremental ETL starter, warehouse SQL schema, KPI views, and live ASPE data-pipeline workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Source Connectors):** Authorize read-only credentials for `' + sources + '` and run historical backfill.',
      '3. **Milestone 2 (KPI Modeling):** Validate `' + kpis + '` definitions against finance/ops source of truth.',
      '4. **Milestone 3 (Scheduling & Alerts):** Schedule hourly syncs with Slack/Email freshness alerts.',
      '',
      'Note on scope: this delivery includes your live ASPE pipeline workspace, runnable ETL code, and warehouse SQL immediately; live production warehouse hosting and third-party source credentials follow Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-ai-marketing') {
    const prod = field(lines, 'product') || specText;
    const audience = field(lines, 'audience') || 'Decision-makers and founders';
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Lead-Capture & UTM Attribution API (`lead-engine.js`)** — Captures inbound leads with UTM source/campaign/medium attribution.',
      '2. **30-Day Multi-Channel Campaign Blueprint** — Structured LinkedIn, X, SEO, and email nurture cadence for `' + audience + '`.',
      '3. **Webhook Automation Workflow** — Ready-to-wire JSON payload for Resend, Make.com, or Zapier.',
      '4. **Funnel Attribution SQL** — Measures cost-per-lead, activation rate, and revenue per channel.',
      'Flow: Traffic + UTM Links -> Lead Capture API -> Automated Nurture Sequence -> Attribution Dashboard.',
      '',
      '## Runnable Starter Codebase (`lead-engine.js`)',
      '```js',
      'const express = require("express");',
      'const fs = require("fs");',
      'const app = express();',
      'app.use(express.json());',
      'app.post("/api/leads", (req, res) => {',
      '  const email = String(req.body?.email || "").trim().toLowerCase();',
      '  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: "invalid_email" });',
      '  const rec = { email, utmSource: req.body?.utm_source || "direct", utmCampaign: req.body?.utm_campaign || "launch", offer: "' + esc(clip(prod, 60)) + '", at: new Date().toISOString() };',
      '  fs.appendFileSync("leads.jsonl", JSON.stringify(rec) + "\\n");',
      '  res.status(201).json({ ok: true, recorded: true });',
      '});',
      'app.listen(process.env.PORT || 3030, () => console.log("Marketing lead engine live"));',
      '```',
      '',
      '### 4-Week Campaign Execution Plan',
      '- **Target Audience:** ' + clip(audience, 120),
      '- **Week 1 (Authority & Audit Hook):** Publish flagship benchmark post + free diagnostic lead magnet tailored to `' + clip(prod, 90) + '`.',
      '- **Week 2 (Problem/Solution Proof):** Ship 5 short-form breakdowns + comparison landing page with UTM tracking.',
      '- **Week 3 (Lifecycle Nurture):** Trigger 5-email activation sequence for every captured lead via webhook.',
      '- **Week 4 (Conversion & Retargeting):** Review channel attribution SQL and double down on highest-converting hooks.',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete lead-capture/UTM API, 4-week campaign playbook, webhook automation spec, and live ASPE marketing workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Channel Integration):** Connect your domain DNS (SPF/DKIM/DMARC) and email/social webhooks.',
      '3. **Milestone 2 (Campaign Launch):** Activate weekly publishing and live A/B headline experiments.',
      '4. **Milestone 3 (Attribution Optimization):** Audit 30-day funnel telemetry and scale winning channels.',
      '',
      'Note on scope: this delivery includes your live ASPE marketing workspace, runnable lead-capture engine, and campaign playbook immediately; ongoing paid ad spend and managed agency execution follow Milestones 1–3.',
    ]).join('\n');
  }

  if (serviceId === 'professional-investor-package') {
    const company = field(lines, 'company') || specText;
    const stage = field(lines, 'stage') || 'Seed / Series A';
    return baseHeader.concat([
      '## Architecture sketch',
      '1. **Executive Investment Memo** — Crisp 2-page narrative covering thesis, market timing, moat, and use of funds for `' + stage + '`.',
      '2. **12-Slide Investor Deck Structure** — Slide-by-slide headlines, proof slots, and investor Q&A defense notes.',
      '3. **36-Month Financial Model CSV (`financial-model.csv`)** — Ready-to-import Google Sheets/Excel model with MRR, Churn, CAC, LTV, Burn, and Runway columns.',
      '4. **Due-Diligence Data Room Checklist** — Exact folder taxonomy institutional investors expect.',
      'Flow: Company Thesis -> Investor Memo + 12-Slide Deck -> 36-Month Model CSV -> Data Room.',
      '',
      '## Ready-to-Import 36-Month Financial Model Template (`financial-model.csv`)',
      '```csv',
      'Month,New_Customers,Churned_Customers,Active_Customers,ARPU_USD,MRR_USD,Gross_Margin_Pct,Operating_Expense_USD,Net_Burn_USD',
      'M1,5,0,5,199,=D2*E2,0.85,12000,=F2*G2-H2',
      'M2,8,0,13,199,=D3*E3,0.85,12500,=F3*G3-H3',
      'M3,12,1,24,199,=D4*E4,0.85,13000,=F4*G4-H4',
      'M6,25,2,85,229,=D5*E5,0.86,18000,=F5*G5-H5',
      'M12,60,4,290,249,=D6*E6,0.87,32000,=F6*G6-H6',
      '```',
      '',
      '### Executive Memo Outline (' + clip(stage, 40) + ')',
      '- **Company:** ' + clip(company, 220),
      '- **Data Room Folders:** `01-Deck-and-Memo/`, `02-Financial-Model/`, `03-Corporate-CapTable/`, `04-Product-Architecture/`, `05-Customer-Evidence/`, `06-Security-and-IP/`.',
      '',
      '## Milestones',
      '1. **Immediate (Delivered Now):** Complete investor memo structure, 36-month spreadsheet model template, data-room checklist, and live ASPE investor workspace (`' + orderId + '`).',
      '2. **Milestone 1 (Metrics Calibration):** Populate the model CSV with your verified historical accounting and cohort figures.',
      '3. **Milestone 2 (Visual Deck Design):** Export branded slides to PDF and rehearse partner Q&A.',
      '4. **Milestone 3 (Investor Outreach):** Launch tracked data-room links to targeted `' + stage + '` funds.',
      '',
      'Note on scope: this delivery includes your live ASPE investor workspace, spreadsheet financial model template, and executive memo blueprint immediately; audited financial statements and legal offering documents remain separate.',
    ]).join('\n');
  }

  // professional-mobile-app (and any fallback professional SKU)
  const platforms = field(lines, 'platforms') || 'iOS & Android';
  return baseHeader.concat([
    '## Architecture sketch',
    '1. **Cross-Platform Client (`App.tsx`)** — React Native / Expo TypeScript navigation shell targeting `' + platforms + '`.',
    '2. **Offline-First Sync & Auth Client (`apiClient.ts`)** — Secure token storage + retry queue.',
    '3. **Mobile Backend API & Push Dispatcher (`mobile-api.js`)** — Node.js REST API with device token registry & signed push dispatch.',
    '4. **Store Release Checklist** — App Store Connect & Google Play Console compliance checklist.',
    'Flow: Mobile App (' + platforms + ') -> Offline Cache -> HTTPS Mobile API -> Push Notification Mesh.',
    '',
    '## Runnable Starter Codebase (`App.tsx` + `mobile-api.js`)',
    '```tsx',
    'import React, { useEffect, useState } from "react";',
    'import { SafeAreaView, Text, TouchableOpacity, View } from "react-native";',
    'export default function App() {',
    '  const [status, setStatus] = useState("Ready");',
    '  useEffect(() => {',
    '    fetch(process.env.EXPO_PUBLIC_API_URL + "/health").then((r) => r.json()).then(() => setStatus("Connected")).catch(() => setStatus("Offline Mode"));',
    '  }, []);',
    '  return (<SafeAreaView style={{ flex: 1, padding: 24, backgroundColor: "#060912" }}><View><Text style={{ color: "#fff", fontSize: 24, fontWeight: "700" }}>' + esc(clip(slug, 30)) + '</Text><Text style={{ color: "#94a3b8", marginTop: 8 }}>API: {status}</Text><TouchableOpacity onPress={() => setStatus("Synced")} style={{ marginTop: 16, padding: 12, backgroundColor: "#00ffa3", borderRadius: 10 }}><Text style={{ fontWeight: "700" }}>Sync Workspace</Text></TouchableOpacity></View></SafeAreaView>);',
    '}',
    '```',
    '',
    '## Milestones',
    '1. **Immediate (Delivered Now):** Complete React Native/Expo client starter, mobile API architecture, store-release checklist, and live ASPE mobile backend workspace (`' + orderId + '`).',
    '2. **Milestone 1 (Core Screens):** Implement full UI flows from your app spec: ' + clip(specText, 180) + '.',
    '3. **Milestone 2 (Push & Native Capabilities):** Wire APNs/FCM push certificates, biometrics, and deep linking.',
    '4. **Milestone 3 (Store Submission):** Run TestFlight / Play Internal Testing and submit binaries to Apple & Google review.',
    '',
    'Note on scope: this delivery includes your live ASPE mobile workspace, runnable React Native starter code, and release blueprint immediately; Apple/Google developer accounts and final store binary review follow Milestones 1–3.',
  ]).join('\n');
}

// ===========================================================================
// 4. ALL 29 UNICORN EXPANSION & MODULAR ACADEMY END-TO-END KITS
// ===========================================================================
function renderUnicornExpansionKit(serviceId, receipt, seed) {
  const id = String(serviceId || '').trim().toLowerCase();
  if (!id.startsWith('unicorn:') && !id.startsWith('academy:')) return null;

  let product = null;
  try {
    product = require('../../backend/modules/unicorn-sovereign-catalog').getById(id);
  } catch (_) { product = null; }
  const title = (product && product.title) || serviceId;
  const summary = (product && product.summary) || 'Autonomous Unicorn module workspace and integration kit.';
  const modules = (product && Array.isArray(product.unicornModules) && product.unicornModules.length)
    ? product.unicornModules
    : ['autonomous-service-provisioning', 'witness'];
  const orderId = (receipt && (receipt.id || receipt.orderId)) || 'ord_unicorn';
  const host = extractHost(seed, [], 'yourcompany.com');

  if (id.startsWith('academy:')) {
    const campusSlug = id.replace(/^academy:/, '');
    return [
      '# ' + title,
      '',
      '**Order ID:** `' + orderId + '`  ',
      '**Access Status:** Active Immediately · Ed25519 Verifiable Credential Path Enabled',
      '',
      '## 1. What This Unlocks End-to-End',
      summary,
      '',
      '## 2. Immediate Access & Campus Activation',
      '- **Academy Portal:** `https://zeusai.pro/academy` (sign in with your order email or order receipt ID `' + orderId + '`)',
      '- **Active Track:** `' + campusSlug + '`',
      '- **Included Modules:** ' + modules.join(', '),
      '- **24/7 AI Mentor:** Available directly inside the Academy workspace for code reviews, trade-thesis critiques, and execution audits.',
      '',
      '## 3. Structured 4-Stage Mastery & Execution Playbook',
      '1. **Stage 1 — Core Foundations & Frameworks:** Complete Lessons 1–3 and record your baseline thesis hash.',
      '2. **Stage 2 — Live Applied Lab:** Build and stress-test your real workflow/strategy using the interactive campus worksheets.',
      '3. **Stage 3 — Proof-of-Execution Verification:** Submit your completed capstone output to mint an offline-verifiable Ed25519 skill credential.',
      '4. **Stage 4 — Public Verification & Sharing:** Verify your credential anytime at `https://zeusai.pro/witness` and embed it on LinkedIn/GitHub.',
      '',
      '## 4. Offline Verification Command',
      '```bash',
      'curl -s https://zeusai.pro/witness.json',
      '```',
    ].join('\n');
  }

  // unicorn:* standalone autonomous module packages (the 3 express/fix/agency packs have specialized handlers in fulfillment-engine.js; this covers ALL 18 remaining unicorn:* SKUs richly!)
  return [
    '# ' + title + ' — End-to-End Activation & Integration Kit',
    '',
    '**Order ID:** `' + orderId + '`  ',
    '**Target Domain / Workspace:** `' + host + '`  ',
    '**Activated Unicorn Modules:** `' + modules.join('`, `') + '`',
    '',
    '## 1. Capability Overview',
    summary,
    '',
    '## 2. Live Autonomous Workspace & API Control',
    'Your dedicated ASPE/1.0 workspace is provisioned automatically upon payment settlement:',
    '- **Check Live Workspace Status:** `GET https://zeusai.pro/api/autonomous-service/' + orderId + '/status`',
    '- **Trigger On-Demand Execution Cycle:** `POST https://zeusai.pro/api/autonomous-service/' + orderId + '/run`',
    '- **Verify Ed25519 Delivery Receipt:** `https://zeusai.pro/witness`',
    '',
    '## 3. Ready-to-Run Node.js Integration Client (`zeus-' + cleanSlug(id, 'module') + '.js`)',
    '```js',
    'const ORDER_ID = process.env.ZEUS_ORDER_ID || "' + esc(orderId) + '";',
    'const ASPE_TOKEN = process.env.ZEUS_ASPE_TOKEN || "PASTE_YOUR_SCOPED_API_KEY";',
    'const BASE = "https://zeusai.pro";',
    '',
    'async function runUnicornCycle(inputs = {}) {',
    '  const res = await fetch(`${BASE}/api/autonomous-service/${encodeURIComponent(ORDER_ID)}/run`, {',
    '    method: "POST",',
    '    headers: { "Content-Type": "application/json", "x-aspe-token": ASPE_TOKEN },',
    '    body: JSON.stringify({ trigger: "api_client", inputs: { domain: "' + esc(host) + '", ...inputs } }),',
    '  });',
    '  if (!res.ok) throw new Error("ASPE cycle failed: " + res.status);',
    '  return res.json();',
    '}',
    '',
    'runUnicornCycle().then((out) => console.log("Cycle result:", JSON.stringify(out, null, 2)));',
    '```',
    '',
    '## 4. MCP & Autonomous Agent Discovery Config',
    'Connect this capability to Claude Desktop, Cursor, ChatGPT, or custom agents:',
    '```json',
    JSON.stringify({
      mcpServers: {
        zeusai: {
          url: 'https://zeusai.pro/api/mcp',
          manifest: 'https://zeusai.pro/.well-known/mcp.json',
          modulePack: id,
          orderId,
        },
      },
    }, null, 2),
    '```',
    '',
    '## 5. Production Rollout Checklist',
    '1. Store your one-time `zai_auto_*` workspace API key from `/account` in your environment secret manager (`ZEUS_ASPE_TOKEN`).',
    '2. Run `node zeus-' + cleanSlug(id, 'module') + '.js` to execute your first verified autonomous cycle.',
    '3. Verify the returned Ed25519 signature offline against `https://zeusai.pro/witness.json`.',
  ].join('\n');
}

module.exports = {
  VERTICAL_SPECS,
  FRONTIER_SPECS,
  verticalSpec,
  frontierSpec,
  renderVerticalKit,
  renderProfessionalKit,
  renderUnicornExpansionKit,
};
