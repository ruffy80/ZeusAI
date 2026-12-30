'use strict';

/**
 * EAA-CHECK/1.0 — European Accessibility Act (EAA / BFSG) & WCAG 2.2 AA
 * Static Source-Code Auditor & Fix-Patch Generator.
 *
 * Pure, stateless, zero-dependency static HTML/CSS auditor (zero outbound
 * fetches, zero fake overlay widgets, zero side effects on require()).
 *
 * Produces exact failing snippets, real WCAG 2.1 luminance contrast ratios,
 * copy-paste source-code patches (never an accessibility overlay script), and
 * a SHA-256 report digest.
 *
 * Honest scope: automated static checks detect measurable HTML/CSS issues
 * only. They are NOT legal advice, do NOT guarantee EAA/BFSG immunity, and do
 * not replace manual screen-reader & keyboard usability testing.
 */

const crypto = require('crypto');

const PROTOCOL = 'EAA-CHECK/1.0';
const MAX_HTML_BYTES = 180 * 1024;

function sha256(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function parseHexColor(hex) {
  const s = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) {
    return [
      parseInt(s[0] + s[0], 16),
      parseInt(s[1] + s[1], 16),
      parseInt(s[2] + s[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(s)) {
    return [
      parseInt(s.slice(0, 2), 16),
      parseInt(s.slice(2, 4), 16),
      parseInt(s.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const fg = parseHexColor(fgHex);
  const bg = parseHexColor(bgHex);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

function findLine(text, index) {
  if (index <= 0) return 1;
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function auditHtml(input, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const rawHtml = typeof input === 'string'
    ? input
    : (input && typeof input.html === 'string' ? input.html : '');
  const fgHex = (input && typeof input === 'object' && input.fgColor) || o.fgColor || '';
  const bgHex = (input && typeof input === 'object' && input.bgColor) || o.bgColor || '';

  if (!rawHtml.trim()) {
    return { ok: false, error: 'empty_html', message: 'Paste HTML markup to run the EAA / WCAG 2.2 AA static audit.' };
  }

  const truncated = Buffer.byteLength(rawHtml, 'utf8') > MAX_HTML_BYTES;
  const html = truncated ? rawHtml.slice(0, MAX_HTML_BYTES) : rawHtml;
  const findings = [];
  let penalty = 0;

  const add = (id, wcag, severity, weight, title, line, excerpt, fixPatch) => {
    findings.push({ id, wcag, severity, weight, title, line, excerpt: excerpt ? String(excerpt).slice(0, 140) : null, fixPatch });
    penalty += weight;
  };

  // 1. <html lang="..."> (WCAG 3.1.1)
  if (!/<html\b[^>]*\blang\s*=\s*["'][a-zA-Z-]+["']/i.test(html)) {
    add(
      'missing_html_lang',
      '3.1.1 Language of Page (A)',
      'high',
      14,
      'Missing or empty lang attribute on <html>',
      1,
      (html.match(/<html\b[^>]*>/i) || ['<html>'])[0],
      '<html lang="en">'
    );
  }

  // 2. <title> (WCAG 2.4.2)
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!titleMatch || !String(titleMatch[1]).trim()) {
    add(
      'missing_page_title',
      '2.4.2 Page Titled (A)',
      'medium',
      10,
      'Missing or empty <title> element',
      1,
      null,
      '<title>Clear Page Name — Your Brand</title>'
    );
  }

  // 3. <main> landmark (WCAG 1.3.1 / 2.4.1)
  if (!/<main\b/i.test(html) && !/\brole\s*=\s*["']main["']/i.test(html)) {
    add(
      'missing_main_landmark',
      '1.3.1 / 2.4.1 Landmarks (A)',
      'medium',
      8,
      'No <main> landmark found',
      null,
      null,
      '<main id="main-content">...</main>'
    );
  }

  // 4. Skip-to-content link (WCAG 2.4.1)
  if (!/href\s*=\s*["']#(?:main|content|main-content)["']/i.test(html)) {
    add(
      'missing_skip_link',
      '2.4.1 Bypass Blocks (A)',
      'low',
      6,
      'No skip-to-main-content link detected',
      null,
      null,
      '<a class="skip-link" href="#main-content">Skip to main content</a>'
    );
  }

  // 5. Images missing alt (WCAG 1.1.1)
  const imgRe = /<img\b[^>]*>/gi;
  let imgM;
  let imgMissing = 0;
  while ((imgM = imgRe.exec(html)) !== null) {
    const tag = imgM[0];
    if (!/\balt\s*=/i.test(tag)) {
      imgMissing += 1;
      if (imgMissing <= 5) {
        add(
          'img_missing_alt',
          '1.1.1 Non-text Content (A)',
          'high',
          imgMissing === 1 ? 14 : 4,
          'Image element missing alt attribute',
          findLine(html, imgM.index),
          tag,
          tag.replace(/<img\b/i, '<img alt="Describe image (or alt=&quot;&quot; if decorative)"')
        );
      }
    }
  }

  // 6. Inputs/select/textarea missing label or aria-label (WCAG 1.3.1 / 4.1.2)
  const labelledIds = new Set();
  const labelForRe = /<label\b[^>]*\bfor\s*=\s*["']([^"']+)["']/gi;
  let lf;
  while ((lf = labelForRe.exec(html)) !== null) labelledIds.add(lf[1]);

  const inputRe = /<(?:input|select|textarea)\b[^>]*>/gi;
  let inM;
  let inputMissing = 0;
  while ((inM = inputRe.exec(html)) !== null) {
    const tag = inM[0];
    if (/\btype\s*=\s*["'](?:hidden|submit|button|reset|image)["']/i.test(tag)) continue;
    const idMatch = tag.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const hasAria = /\baria-label(?:ledby)?\s*=\s*["'][^"']+["']/i.test(tag);
    const hasTitle = /\btitle\s*=\s*["'][^"']+["']/i.test(tag);
    const hasForLabel = idMatch && labelledIds.has(idMatch[1]);
    if (!hasAria && !hasTitle && !hasForLabel) {
      inputMissing += 1;
      if (inputMissing <= 5) {
        add(
          'form_control_unlabelled',
          '1.3.1 / 4.1.2 Form Labels (A)',
          'high',
          inputMissing === 1 ? 14 : 4,
          'Form control missing associated <label> or aria-label',
          findLine(html, inM.index),
          tag,
          '<label for="field-id">Field label</label>\n' + tag
        );
      }
    }
  }

  // 7. Empty buttons / icon links without accessible name (WCAG 4.1.2 / 2.4.4)
  const btnRe = /<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let bm;
  let emptyControls = 0;
  while ((bm = btnRe.exec(html)) !== null) {
    const tagName = bm[1].toLowerCase();
    const attrs = bm[2] || '';
    const inner = String(bm[3] || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .trim();
    const hasAria = /\baria-label(?:ledby)?\s*=\s*["'][^"']+["']/i.test(attrs);
    const hasImgAlt = /<img\b[^>]*\balt\s*=\s*["'][^"']+["']/i.test(bm[3] || '');
    const hasTitle = /\btitle\s*=\s*["'][^"']+["']/i.test(attrs);
    if (!inner && !hasAria && !hasImgAlt && !hasTitle) {
      emptyControls += 1;
      if (emptyControls <= 4) {
        add(
          'empty_interactive_control',
          tagName === 'button' ? '4.1.2 Name, Role, Value (A)' : '2.4.4 Link Purpose (A)',
          'high',
          emptyControls === 1 ? 12 : 4,
          `Empty <${tagName}> has no accessible text or aria-label`,
          findLine(html, bm.index),
          bm[0].slice(0, 120),
          `<${tagName} aria-label="Describe action"${attrs}>...</${tagName}>`
        );
      }
    }
  }

  // 8. Heading hierarchy (missing <h1> or skipped levels) (WCAG 1.3.1)
  const headings = [];
  const hRe = /<h([1-6])\b[^>]*>/gi;
  let hm;
  while ((hm = hRe.exec(html)) !== null) {
    headings.push({ level: Number(hm[1]), index: hm.index });
  }
  if (!headings.some((h) => h.level === 1)) {
    add(
      'missing_h1',
      '1.3.1 Info and Relationships (A)',
      'medium',
      8,
      'No <h1> heading found',
      null,
      null,
      '<h1>Main Page Title</h1>'
    );
  }
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i].level > headings[i - 1].level + 1) {
      add(
        'skipped_heading_level',
        '1.3.1 Info and Relationships (A)',
        'low',
        5,
        `Heading level skipped: <h${headings[i - 1].level}> → <h${headings[i].level}>`,
        findLine(html, headings[i].index),
        html.slice(headings[i].index, headings[i].index + 40),
        `Use sequential heading levels (<h${headings[i - 1].level + 1}> instead of <h${headings[i].level}>).`
      );
      break;
    }
  }

  // 9. Duplicate element IDs (WCAG 4.1.1 / ARIA references)
  const idCounts = {};
  const idRe = /\bid\s*=\s*["']([^"']+)["']/gi;
  let idM;
  while ((idM = idRe.exec(html)) !== null) {
    const val = idM[1];
    idCounts[val] = (idCounts[val] || 0) + 1;
  }
  const dupIds = Object.entries(idCounts).filter(([, c]) => c > 1).map(([k]) => k);
  if (dupIds.length > 0) {
    add(
      'duplicate_id',
      '4.1.1 / ARIA Integrity',
      'medium',
      8,
      `Duplicate DOM id(s): ${dupIds.slice(0, 4).join(', ')}`,
      null,
      dupIds.slice(0, 4).join(', '),
      'Ensure every id attribute is unique on the page so labels and aria-describedby target the right control.'
    );
  }

  // 10. Focus outline suppression (`outline: none` / `outline: 0`) (WCAG 2.4.7)
  const outlineM = /outline\s*:\s*(?:none|0)\b/i.exec(html);
  if (outlineM && !/:focus-visible\s*\{[^}]*outline\s*:\s*(?!none|0)/i.test(html)) {
    add(
      'focus_outline_suppressed',
      '2.4.7 Focus Visible (AA)',
      'high',
      12,
      'CSS suppresses focus outline without :focus-visible replacement',
      findLine(html, outlineM.index),
      outlineM[0],
      ':focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }'
    );
  }

  // 11. Real WCAG 2.1 contrast ratio check when foreground/background colors supplied.
  let contrastCheck = null;
  if (fgHex && bgHex) {
    const ratio = contrastRatio(fgHex, bgHex);
    if (ratio != null) {
      contrastCheck = {
        fgColor: fgHex,
        bgColor: bgHex,
        ratio,
        passNormalAA: ratio >= 4.5,
        passLargeAA: ratio >= 3.0,
        passAAA: ratio >= 7.0,
      };
      if (ratio < 4.5) {
        add(
          'low_color_contrast',
          '1.4.3 Contrast Minimum (AA)',
          ratio < 3.0 ? 'high' : 'medium',
          ratio < 3.0 ? 14 : 9,
          `Color contrast ${ratio}:1 fails WCAG AA normal text (requires >= 4.5:1)`,
          null,
          `fg=${fgHex}, bg=${bgHex}`,
          'Darken text or lighten background until contrast ratio is >= 4.5:1 (normal text) or >= 3.0:1 (large text >= 18pt / 14pt bold).'
        );
      }
    }
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    if (counts[f.severity] != null) counts[f.severity] += 1;
  }

  const htmlSha256 = sha256(html);
  const checkedAt = new Date().toISOString();
  const reportDigest = sha256(JSON.stringify({
    protocol: PROTOCOL,
    checkedAt,
    htmlSha256,
    score,
    counts,
    findingIds: findings.map((f) => f.id),
  }));

  return {
    ok: true,
    protocol: PROTOCOL,
    checkedAt,
    truncated,
    byteSize: Buffer.byteLength(html, 'utf8'),
    htmlSha256,
    reportDigest,
    score,
    grade: score >= 95 ? 'A' : (score >= 85 ? 'B' : (score >= 70 ? 'C' : (score >= 50 ? 'D' : 'F'))),
    counts,
    contrastCheck,
    findings,
    noOverlayPolicy: 'ZeusAI ships source-code HTML/CSS patches only — never fake JavaScript accessibility overlay widgets.',
    honestyNote: 'Automated static HTML/CSS checks catch measurable issues only. This report is NOT legal advice, does not certify full EU European Accessibility Act (EAA / BFSG) compliance, and does not replace manual screen-reader/keyboard audits.',
    upgradePath: {
      kitSku: 'instant-eaa-wcag-fix-kit',
      kitPriceUsd: 79,
      dfySku: 'instant-dfy-fix-starter',
      dfyPriceUsd: 299,
      monitorSku: 'instant-website-audit-monitor',
      monitorPriceUsd: 49,
      checkoutUrl: '/checkout/?plan=instant-eaa-wcag-fix-kit',
    },
  };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    maxHtmlBytes: MAX_HTML_BYTES,
    stateless: true,
    outboundFetches: false,
    shipsFakeOverlay: false,
    honesty: {
      worldFirstClaimed: false,
      legalAdviceClaimed: false,
      guaranteesEaaImmunity: false,
    },
  };
}

module.exports = {
  PROTOCOL,
  contrastRatio,
  auditHtml,
  getStatus,
};
