'use strict';

/**
 * REM-DAG/1.0 — Minimal-Diff Remediation DAG & Honest Cost-Ceiling Planner
 * (pure helper under UNICORN_FINAL/backend/lib/; zero timers, zero I/O).
 *
 * Maps real failing check IDs (ACME/1.0 + WP-094) to a topologically ordered,
 * dependency-aware remediation plan and matches the CHEAPEST sufficient offer
 * from the live public shelf — never upselling $299 DFY when a $19 Fix Pack or
 * free manual step closes every gap.
 *
 * Honesty note: WP-081 aligned; does not claim fixes guarantee AI citations.
 */
const PROTOCOL = 'REM-DAG/1.0';

const LAYER_ORDER = Object.freeze({
  static_file: 1,
  schema: 2,
  html_form: 3,
  server_header: 4,
  manual_policy: 5,
});

const RULES = Object.freeze({
  robots_txt_present: {
    layer: 'static_file',
    effort: 'low',
    reversibility: 'high',
    deps: [],
    summary: 'Publish /robots.txt allowing intended crawlers and referencing /sitemap.xml.',
    skuClass: 'file_pack',
  },
  sitemap_present: {
    layer: 'static_file',
    effort: 'low',
    reversibility: 'high',
    deps: ['robots_txt_present'],
    summary: 'Publish valid /sitemap.xml with canonical public URLs.',
    skuClass: 'file_pack',
  },
  llms_txt_present: {
    layer: 'static_file',
    effort: 'low',
    reversibility: 'high',
    deps: ['sitemap_present'],
    summary: 'Publish /llms.txt as an optional AI agent-readiness index (not a search-engine requirement; does not guarantee citations).',
    skuClass: 'express',
  },
  structured_jsonld: {
    layer: 'schema',
    effort: 'medium',
    reversibility: 'high',
    deps: [],
    summary: 'Add Organization/Product JSON-LD matching visible HTML prices, shipping, and returns.',
    skuClass: 'file_pack',
  },
  form_labels: {
    layer: 'html_form',
    effort: 'low',
    reversibility: 'high',
    deps: [],
    summary: 'Label all login/checkout controls with <label for>, aria-label, or wrapping <label>.',
    skuClass: 'manual_or_dfy',
  },
  form_autocomplete: {
    layer: 'html_form',
    effort: 'low',
    reversibility: 'high',
    deps: ['form_labels'],
    summary: 'Add standard autocomplete tokens on email/password/address checkout inputs.',
    skuClass: 'manual_or_dfy',
  },
  change_password_well_known: {
    layer: 'server_header',
    effort: 'low',
    reversibility: 'high',
    deps: [],
    summary: 'Serve or redirect /.well-known/change-password to the account password page.',
    skuClass: 'file_pack',
  },
  security_headers: {
    layer: 'server_header',
    effort: 'medium',
    reversibility: 'medium',
    deps: [],
    summary: 'Add HSTS, X-Content-Type-Options, and Referrer-Policy at nginx/edge.',
    skuClass: 'dfy',
  },
  gbp_location_consistency: {
    layer: 'manual_policy',
    effort: 'medium',
    reversibility: 'high',
    deps: [],
    summary: 'Owner manually verifies displayed address / office type (reported suspension risk, not confirmed policy change).',
    skuClass: 'free_manual',
  },
});

function planRemediation({ domain, failingCheckIds, shelf } = {}) {
  const uniqueIds = Array.from(new Set(
    (Array.isArray(failingCheckIds) ? failingCheckIds : [])
      .map((x) => String(x || '').trim())
      .filter(Boolean)
  ));
  const idSet = new Set(uniqueIds);

  const steps = uniqueIds.map((id) => {
    const rule = RULES[id] || {
      layer: 'manual_policy',
      effort: 'medium',
      reversibility: 'medium',
      deps: [],
      summary: 'Inspect failing check "' + id + '" manually and verify after remediation.',
      skuClass: 'audit',
    };
    return {
      id,
      layer: rule.layer,
      effort: rule.effort,
      reversibility: rule.reversibility,
      dependsOn: rule.deps.filter((d) => idSet.has(d)),
      summary: rule.summary,
      skuClass: rule.skuClass,
    };
  });

  // Stable topological sort ordered by layer then check id.
  const ordered = [];
  const done = new Set();
  const remaining = steps.slice().sort((a, b) => {
    const la = LAYER_ORDER[a.layer] || 99;
    const lb = LAYER_ORDER[b.layer] || 99;
    if (la !== lb) return la - lb;
    return a.id.localeCompare(b.id);
  });

  while (remaining.length > 0) {
    let progressed = false;
    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      if (candidate.dependsOn.every((d) => done.has(d))) {
        ordered.push(candidate);
        done.add(candidate.id);
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
    }
    if (!progressed) {
      ordered.push(remaining.shift());
    }
  }

  // Honest cost-ceiling match: recommend the CHEAPEST tier covering every gap.
  const classes = new Set(ordered.map((s) => s.skuClass));
  const hasShelfPrice = (id, fallback) => {
    if (!Array.isArray(shelf)) return fallback;
    const hit = shelf.find((s) => s && s.id === id && Number.isFinite(Number(s.priceUsd)));
    return hit ? Number(hit.priceUsd) : fallback;
  };

  let recommendation;
  if (ordered.length === 0) {
    recommendation = { tier: 'none', listPriceUsd: 0, reason: 'No failing checks supplied — no paid fix needed.' };
  } else if (Array.from(classes).every((c) => c === 'free_manual')) {
    recommendation = { tier: 'free_manual', listPriceUsd: 0, reason: 'All flagged items require owner verification only; no paid artefact needed.' };
  } else if (Array.from(classes).every((c) => c === 'express')) {
    recommendation = { tier: 'unicorn:llms-express', listPriceUsd: hasShelfPrice('unicorn:llms-express', 9), reason: 'Only /llms.txt is missing — cheapest sufficient option is the $9 Express pack (or write it manually for free).' };
  } else if (!classes.has('dfy') && !classes.has('audit') && !classes.has('manual_or_dfy')) {
    recommendation = { tier: 'fix-pack', listPriceUsd: 19, reason: 'All gaps are static/schema/well-known files — Fix Pack ($19) covers them without needing $299 DFY.' };
  } else if (classes.has('audit') && !classes.has('dfy')) {
    recommendation = { tier: 'instant-website-audit', listPriceUsd: hasShelfPrice('instant-website-audit', 49), reason: 'Includes unmapped/custom checks — start with the $49 Audit before committing to done-for-you work.' };
  } else {
    recommendation = { tier: 'dfy-starter', listPriceUsd: hasShelfPrice('dfy-starter', 299), reason: 'Includes server headers or HTML/form edits requiring hands-on deployment.' };
  }

  return {
    protocol: PROTOCOL,
    domain: domain ? String(domain).trim().toLowerCase() : null,
    stepCount: ordered.length,
    steps: ordered.map((s, idx) => ({ order: idx + 1, ...s })),
    recommendation,
    honestyNote: 'Plans minimal technical remediation only; never upsells above the cheapest sufficient tier and does not guarantee AI citations or rankings.',
  };
}

module.exports = {
  PROTOCOL,
  LAYER_ORDER,
  planRemediation,
};
