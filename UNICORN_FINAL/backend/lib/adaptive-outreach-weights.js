'use strict';

/**
 * WP-100 — Adaptive Outreach Weighting (AOW/1.0).
 *
 * Scores outreach segments (vertical, gapType, subjectPattern, channel) using
 * real measured reply, bounce, opt-out, and paid-order outcomes with Laplace
 * smoothing. Enforces permanent exclusion gates from COMMERCIAL_LESSONS_WP088.md
 * and #1089 (Gmail-verified DSN bounces, opt-outs, definitive declines) plus
 * local business-hour and holiday-reopening dispatch checks.
 *
 * Pure and side-effect-free on require(). NEVER auto-sends emails or messages.
 */

const PROTOCOL = 'AOW/1.0';

// Verified permanent exclusions (COMMERCIAL_LESSONS_WP088.md + #1089 through 2026-12-30).
const PERMANENT_EXCLUDED_DOMAINS = Object.freeze([
  'yoast.com',
  'kinsta.com',
  'shblawyers.com',
  'wdseo.co.uk',
  'bytecore.com.cy',
  'noorclinics.nl',
]);

const PERMANENT_EXCLUDED_EMAILS = Object.freeze([
  'info@bytecore.com.cy',
  'info@noorclinics.nl',
]);

const PERMANENT_EXCLUDED_NAMES = Object.freeze([
  'pensiunea warthe',
]);

// Real documented WP-088 / #1089 wave aggregates (2026-12-20..2026-12-28).
// Explicitly aggregate-only — never presented as synthetic row-level emails.
const DOCUMENTED_WP088_PRIORS = Object.freeze([
  {
    source: 'COMMERCIAL_LESSONS_WP088.md#2026-12-20..24',
    vertical: 'seo_hosting_platform',
    gapType: 'distribution_partnership',
    subjectPattern: 'direct_partnership_pitch',
    channel: 'outreach_email',
    sends: 7,
    replies: 0,
    declines: 2,
    bounces: 0,
    optOuts: 0,
    paidOrders: 0,
    note: 'Yoast & Kinsta declined permanently; rest unanswered after 1 follow-up (2026-12-27).',
  },
  {
    source: 'COMMERCIAL_LESSONS_WP088.md#2026-12-24..26',
    vertical: 'agency_and_smb_cold',
    gapType: 'ai_readiness_missing_headers_llms',
    subjectPattern: 'dossier_link_49_audit',
    channel: 'outreach_email',
    sends: 67,
    replies: 0,
    declines: 0,
    bounces: 2,
    optOuts: 1,
    paidOrders: 0,
    note: 'SG 7 + CH 7 + US 5 + UK 19 + IN 15 + DXB-MC 14 = 67 emails; 0 substantial replies, hard bounces (shblawyers.com, wdseo.co.uk), opt-out (Pensiunea Warthe).',
  },
  {
    source: 'COMMERCIAL_LESSONS_WP088.md#2026-12-27',
    vertical: 'multi_sku_portfolio_spray',
    gapType: 'broad_33_of_78_skus',
    subjectPattern: 'wide_portfolio_pitch',
    channel: 'outreach_email',
    sends: 65,
    replies: 0,
    declines: 0,
    bounces: 0,
    optOuts: 0,
    paidOrders: 0,
    note: '65 emails covering 33/78 SKUs: 0 orders (#1089, 2026-12-27). Stop dispersing; focus on Fix + Signed Proof ($49 / $299 DFY) and Monitor ($49/mo).',
  },
  {
    source: 'issue#1089#2026-12-30',
    vertical: 'agency_followups_phase1',
    gapType: 'verified_bounce_cleanup',
    subjectPattern: 'phase1_followup',
    channel: 'outreach_email',
    sends: 2,
    replies: 0,
    declines: 0,
    bounces: 2,
    optOuts: 0,
    paidOrders: 0,
    note: 'Gmail-verified final DSN failures 2026-12-30: info@bytecore.com.cy (ATTR5) and info@noorclinics.nl.',
  },
]);

const COUNTRY_TZ_OFFSET_HOURS = Object.freeze({
  RO: 2,
  CH: 1,
  DE: 1,
  NL: 1,
  FR: 1,
  IT: 1,
  ES: 1,
  UK: 0,
  GB: 0,
  US: -5,
  CA: -5,
  AE: 4,
  SG: 8,
  IN: 5.5,
  MC: 1,
});

function round4(n) {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function normalizeDomain(input) {
  const s = String(input || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('@')) return s.split('@')[1].replace(/^www\./, '').replace(/\/.*$/, '');
  return s.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
}

function isPermanentlyExcluded(target, extraExclusions) {
  const t = target && typeof target === 'object' ? target : {};
  const email = String(t.email || '').trim().toLowerCase();
  const domain = normalizeDomain(t.domain || email);
  const name = String(t.name || t.company || '').trim().toLowerCase();

  const extra = extraExclusions && typeof extraExclusions === 'object' ? extraExclusions : {};
  const excludedEmails = new Set([...PERMANENT_EXCLUDED_EMAILS, ...(extra.emails || []).map((x) => String(x).toLowerCase())]);
  const excludedDomains = new Set([...PERMANENT_EXCLUDED_DOMAINS, ...(extra.domains || []).map((x) => normalizeDomain(x))]);
  const excludedNames = [...PERMANENT_EXCLUDED_NAMES, ...(extra.names || []).map((x) => String(x).toLowerCase())];

  if (email && excludedEmails.has(email)) return { excluded: true, reason: `permanent_email_exclusion:${email}` };
  if (domain) {
    for (const d of excludedDomains) {
      if (domain === d || domain.endsWith('.' + d)) {
        return { excluded: true, reason: `permanent_domain_exclusion:${d}` };
      }
    }
  }
  if (name) {
    for (const n of excludedNames) {
      if (n && name.includes(n)) return { excluded: true, reason: `permanent_name_exclusion:${n}` };
    }
  }
  return { excluded: false, reason: null };
}

function emptyStats() {
  return { sends: 0, replies: 0, declines: 0, bounces: 0, optOuts: 0, paidOrders: 0 };
}

function addStats(map, key, rec) {
  const k = String(key || 'unknown').trim().toLowerCase() || 'unknown';
  if (!map[k]) map[k] = emptyStats();
  const b = map[k];
  b.sends += Math.max(0, Number(rec.sends) || 0);
  b.replies += Math.max(0, Number(rec.replies) || 0);
  b.declines += Math.max(0, Number(rec.declines) || 0);
  b.bounces += Math.max(0, Number(rec.bounces) || 0);
  b.optOuts += Math.max(0, Number(rec.optOuts) || 0);
  b.paidOrders += Math.max(0, Number(rec.paidOrders) || 0);
}

function computeWeight(stats) {
  // Laplace-smoothed response score with explicit bounce, opt-out, and decline penalties.
  const n = Math.max(0, stats.sends);
  const smoothedReply = (stats.replies + 0.5) / (n + 10);
  const smoothedPaid = (stats.paidOrders + 0.1) / (n + 10);
  const bounceRate = n > 0 ? stats.bounces / n : 0;
  const optOutRate = n > 0 ? stats.optOuts / n : 0;
  const declineRate = n > 0 ? stats.declines / n : 0;

  let weight = 0.75 + smoothedReply * 4.0 + smoothedPaid * 8.0;
  if (n >= 20 && stats.replies === 0 && stats.paidOrders === 0) weight *= 0.6;
  weight *= Math.max(0.15, 1 - bounceRate * 2.0);
  weight *= Math.max(0.25, 1 - optOutRate * 2.5);
  weight *= Math.max(0.25, 1 - declineRate * 1.5);
  weight = Math.max(0.05, Math.min(2.0, weight));

  return {
    ...stats,
    replyRate: n > 0 ? round4(stats.replies / n) : null,
    bounceRate: n > 0 ? round4(bounceRate) : null,
    optOutRate: n > 0 ? round4(optOutRate) : null,
    declineRate: n > 0 ? round4(declineRate) : null,
    weight: round4(weight),
  };
}

function scoreMap(rawMap) {
  const out = {};
  for (const [k, stats] of Object.entries(rawMap)) out[k] = computeWeight(stats);
  return out;
}

/**
 * Scores segments by vertical, gapType, subjectPattern, and channel.
 * Defaults to the real documented WP-088 priors unless `includePriors: false`.
 */
function scoreSegments(records, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const all = [
    ...(o.includePriors === false ? [] : DOCUMENTED_WP088_PRIORS),
    ...(Array.isArray(records) ? records : []),
  ];

  const byVertical = {};
  const byGapType = {};
  const bySubjectPattern = {};
  const byChannel = {};
  let totalSends = 0;
  let totalReplies = 0;
  let totalBounces = 0;
  let totalOptOuts = 0;
  let totalPaidOrders = 0;

  for (const rec of all) {
    if (!rec || typeof rec !== 'object') continue;
    addStats(byVertical, rec.vertical, rec);
    addStats(byGapType, rec.gapType, rec);
    addStats(bySubjectPattern, rec.subjectPattern, rec);
    addStats(byChannel, rec.channel, rec);
    totalSends += Math.max(0, Number(rec.sends) || 0);
    totalReplies += Math.max(0, Number(rec.replies) || 0);
    totalBounces += Math.max(0, Number(rec.bounces) || 0);
    totalOptOuts += Math.max(0, Number(rec.optOuts) || 0);
    totalPaidOrders += Math.max(0, Number(rec.paidOrders) || 0);
  }

  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-100',
    priorsIncluded: o.includePriors !== false,
    totals: {
      sends: totalSends,
      replies: totalReplies,
      bounces: totalBounces,
      optOuts: totalOptOuts,
      paidOrders: totalPaidOrders,
    },
    vertical: scoreMap(byVertical),
    gapType: scoreMap(byGapType),
    subjectPattern: scoreMap(bySubjectPattern),
    channel: scoreMap(byChannel),
  };
}

/**
 * REM-DAG/1.0 cheapest-sufficient SKU recommendation for a target's gap.
 */
function recommendCheapestOffer(gapType) {
  const g = String(gapType || '').toLowerCase();
  if (g.includes('pqc') || g.includes('attest') || g.includes('governance')) {
    return 'instant-security-pqc-governance-bundle';
  }
  if (g.includes('headers') && !g.includes('llms') && !g.includes('audit')) {
    return 'instant-security-headers-pqc-kit';
  }
  if (g.includes('fix_pack') || g.includes('llms_only')) {
    return 'instant-fix-pack';
  }
  if (g.includes('monitor') || g.includes('drift')) {
    return 'instant-website-audit-monitor';
  }
  return 'instant-website-audit';
}

function rankTargets(candidates, scores, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const sc = scores || scoreSegments();
  const excluded = [];
  const eligible = [];

  for (const cand of Array.isArray(candidates) ? candidates : []) {
    const check = isPermanentlyExcluded(cand, o.extraExclusions);
    if (check.excluded) {
      excluded.push({ candidate: cand, reason: check.reason });
      continue;
    }
    const vKey = String(cand.vertical || 'unknown').toLowerCase();
    const gKey = String(cand.gapType || 'unknown').toLowerCase();
    const sKey = String(cand.subjectPattern || 'unknown').toLowerCase();
    const cKey = String(cand.channel || 'outreach_email').toLowerCase();

    const vW = sc.vertical[vKey] ? sc.vertical[vKey].weight : 0.85;
    const gW = sc.gapType[gKey] ? sc.gapType[gKey].weight : 0.85;
    const sW = sc.subjectPattern[sKey] ? sc.subjectPattern[sKey].weight : 0.85;
    const cW = sc.channel[cKey] ? sc.channel[cKey].weight : 0.85;

    // Bonus for active-demand channels (non-cold) where user explicitly asks for help.
    const activeDemandBoost = cKey === 'marketplace_fiverr_upwork' || cKey === 'directory' ? 1.25 : 1.0;
    const compositeScore = round4(vW * gW * sW * cW * activeDemandBoost);

    eligible.push({
      ...cand,
      weightBreakdown: { vertical: vW, gapType: gW, subjectPattern: sW, channel: cW, activeDemandBoost },
      compositeScore,
      recommendedOffer: cand.recommendedOffer || recommendCheapestOffer(cand.gapType),
    });
  }

  eligible.sort((a, b) => b.compositeScore - a.compositeScore || String(a.domain || '').localeCompare(String(b.domain || '')));
  return {
    protocol: PROTOCOL,
    eligible,
    excluded,
    summary: {
      inputCount: (candidates || []).length,
      eligibleCount: eligible.length,
      excludedCount: excluded.length,
    },
  };
}

/**
 * Checks whether a cold outreach dispatch window is open:
 *   - Blocks winter holiday window (Dec 23 – Jan 3 inclusive) unless overridden
 *   - Blocks Saturday / Sunday local time
 *   - Allows local business hours 09:00–16:59 based on country UTC offset
 */
function checkDispatchWindow(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const now = o.now ? new Date(o.now) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error('invalid_date');
  const country = String(o.country || 'RO').toUpperCase();
  const offsetHours = COUNTRY_TZ_OFFSET_HOURS[country] != null ? COUNTRY_TZ_OFFSET_HOURS[country] : 0;
  const localMs = now.getTime() + offsetHours * 3600 * 1000;
  const local = new Date(localMs);

  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  const dow = local.getUTCDay(); // 0=Sun, 6=Sat
  const hour = local.getUTCHours();

  const isWinterHoliday = (month === 12 && day >= 23) || (month === 1 && day <= 3);
  if (isWinterHoliday && !o.allowHolidayOverride) {
    return {
      open: false,
      reason: 'holiday_reopening_guard_dec23_jan03',
      country,
      localIso: local.toISOString().replace('Z', ''),
      nextRecommended: `${month === 12 ? local.getUTCFullYear() + 1 : local.getUTCFullYear()}-01-05T09:00:00 local`,
    };
  }
  if (dow === 0 || dow === 6) {
    return { open: false, reason: 'weekend_local_time', country, localIso: local.toISOString().replace('Z', '') };
  }
  if (hour < 9 || hour >= 17) {
    return { open: false, reason: 'outside_business_hours_09_17', country, localHour: hour, localIso: local.toISOString().replace('Z', '') };
  }
  return { open: true, reason: 'business_hours_open', country, localHour: hour, localIso: local.toISOString().replace('Z', '') };
}

function formatSelectionCitation(ranked, scores) {
  const sc = scores || scoreSegments();
  const r = ranked || { eligible: [], excluded: [] };
  const lines = [
    `## Adaptive Outreach Weighting Citation (${PROTOCOL} · WP-100)`,
    '',
    `- **Prior basis:** ${sc.priorsIncluded ? 'WP-088 / #1089 documented aggregates' : 'observed records only'} (sends=\`${sc.totals.sends}\`, replies=\`${sc.totals.replies}\`, bounces=\`${sc.totals.bounces}\`, optOuts=\`${sc.totals.optOuts}\`, paidOrders=\`${sc.totals.paidOrders}\`)`,
    `- **Permanent exclusions enforced:** ${PERMANENT_EXCLUDED_DOMAINS.map((d) => '`' + d + '`').join(', ')} · names: ${PERMANENT_EXCLUDED_NAMES.map((n) => '`' + n + '`').join(', ')}`,
    `- **Filtered candidates:** eligible=\`${r.eligible.length}\`, excluded=\`${r.excluded.length}\``,
    '',
  ];
  if (r.eligible.length > 0) {
    lines.push('| Rank | Target | Vertical | Gap | Channel | Score | Recommended SKU |');
    lines.push('|---:|---|---|---|---|---:|---|');
    r.eligible.slice(0, 20).forEach((t, idx) => {
      lines.push(`| ${idx + 1} | \`${t.domain || t.name || t.email || 'unknown'}\` | \`${t.vertical || 'unknown'}\` | \`${t.gapType || 'unknown'}\` | \`${t.channel || 'outreach_email'}\` | ${t.compositeScore.toFixed(4)} | \`${t.recommendedOffer}\` |`);
    });
  }
  return lines.join('\n') + '\n';
}

module.exports = {
  PROTOCOL,
  PERMANENT_EXCLUDED_DOMAINS,
  PERMANENT_EXCLUDED_EMAILS,
  PERMANENT_EXCLUDED_NAMES,
  DOCUMENTED_WP088_PRIORS,
  isPermanentlyExcluded,
  scoreSegments,
  recommendCheapestOffer,
  rankTargets,
  checkDispatchWindow,
  formatSelectionCitation,
};
