'use strict';

/**
 * COMP-MIRROR/1.0 (Atlas I-5) — Competitor-Mirror comparison builder.
 *
 * Compares real measured audit findings between a client domain and a
 * competitor domain. Pure function — zero scraping, zero invented gaps.
 *   - clientAdvantage: gaps fixed on client, still open on competitor (shareable!)
 *   - clientOpportunities: gaps fixed on competitor, still open on client (upgrade!)
 *   - Enforces CN PIPL block (never recommends cold outreach to CN domains).
 */

const PROTOCOL = 'COMP-MIRROR/1.0';

function normSet(list) {
  return new Set(
    (Array.isArray(list) ? list : [])
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );
}

function cleanDomain(d) {
  return String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].slice(0, 120);
}

function compareMeasuredAudits(input = {}, opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const clientDomain = cleanDomain(input.clientDomain);
  const competitorDomain = cleanDomain(input.competitorDomain);
  if (!clientDomain || !competitorDomain || clientDomain === competitorDomain) {
    return { ok: false, error: 'two_distinct_domains_required' };
  }

  const clientOpen = normSet(input.clientOpenFindings);
  const competitorOpen = normSet(input.competitorOpenFindings);
  const competitorGeo = String(input.competitorGeo || '').trim().toUpperCase();
  const isCn = atlas.NO_COLD_OUTREACH_COUNTRIES.includes(competitorGeo);

  // Gaps competitor has open while client does not (shareable client edge)
  const clientAdvantage = [...competitorOpen].filter((f) => !clientOpen.has(f)).sort();
  // Gaps client has open while competitor does not (evidence-backed upgrade)
  const clientOpportunities = [...clientOpen].filter((f) => !competitorOpen.has(f)).sort();
  // Gaps both share
  const sharedOpenGaps = [...clientOpen].filter((f) => competitorOpen.has(f)).sort();

  const clientUpgradeMatches = clientOpportunities.length
    ? atlas.matchServicesToClient({ findings: clientOpportunities, geo: input.clientGeo || '', limit: 3 }).matches
    : [];
  const competitorOutreachMatches = (!isCn && clientAdvantage.length)
    ? atlas.matchServicesToClient({ findings: clientAdvantage, geo: competitorGeo, limit: 3 }).matches
    : [];

  return {
    ok: true,
    protocol: PROTOCOL,
    clientDomain,
    competitorDomain,
    measuredOnly: true,
    clientAdvantage,
    clientOpportunities,
    sharedOpenGaps,
    clientUpgradeMatches,
    competitorProspecting: {
      eligible: !isCn && clientAdvantage.length > 0,
      reason: isCn
        ? 'cn_pipl_no_cold_outreach'
        : (clientAdvantage.length === 0 ? 'no_measured_competitor_gap' : 'measured_evidence_available'),
      matchedOffers: competitorOutreachMatches,
    },
    honesty: {
      zeroFabricatedFindings: true,
      note: 'Derived strictly from caller-supplied measured audit findings; no external scraping or invented scores.',
    },
  };
}

module.exports = {
  PROTOCOL,
  compareMeasuredAudits,
};
