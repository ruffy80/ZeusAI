'use strict';

/**
 * Pure multi-agent PR conflict & handoff analyzer (prevents duplicate PRs like #1382).
 * Lives under backend/lib/ so the canonical 926-row backend/modules/ census stays untouched.
 */

const SHARED_APPEND_ONLY = new Set([
  'docs/agents/SHARED_MEMORY.md',
  'docs/agents/WORK_PLAN.md',
]);

function normalizePath(p) {
  return String(p || '').replace(/^\/+/, '').trim();
}

function classifyHandoffLanes(files) {
  const lanes = new Set();
  const normalized = (files || []).map(normalizePath).filter(Boolean);
  for (const f of normalized) {
    if (f.startsWith('UNICORN_FINAL/backend/modules/witness/') || f.startsWith('UNICORN_FINAL/modules/witness/') || f === '.github/workflows/deploy.yml') {
      lanes.add('owner');
    }
    if (f.startsWith('UNICORN_FINAL/backend/lib/gtm-precision-router') || f.startsWith('UNICORN_FINAL/backend/lib/agent-task-simulation') || f.startsWith('docs/')) {
      lanes.add('finch');
    }
    if (f.startsWith('UNICORN_FINAL/backend/modules/') || f.startsWith('UNICORN_FINAL/test/')) {
      lanes.add('codex');
    }
    if (f.startsWith('UNICORN_FINAL/src/') || f.startsWith('UNICORN_FINAL/backend/')) {
      lanes.add('antigravity');
    }
  }
  return Array.from(lanes);
}

/**
 * Detect overlapping files between current PR and other open PRs.
 * @param {{ currentPr?: { number?: number, files?: string[] }, openPrs?: Array<{ number: number, title?: string, files?: string[] }> }} input
 */
function analyzePrOverlaps(input = {}) {
  const current = input.currentPr || {};
  const currentNum = current.number || null;
  const currentFiles = new Set((current.files || []).map(normalizePath).filter(Boolean));
  const conflicts = [];

  for (const pr of Array.isArray(input.openPrs) ? input.openPrs : []) {
    if (!pr || pr.number === currentNum) continue;
    const otherFiles = (pr.files || []).map(normalizePath).filter(Boolean);
    const overlap = otherFiles.filter((f) => currentFiles.has(f) && !SHARED_APPEND_ONLY.has(f));
    if (overlap.length > 0) {
      conflicts.push({
        prNumber: pr.number,
        title: pr.title || '',
        files: overlap,
        severity: overlap.some((f) => f === 'UNICORN_FINAL/package.json' || f.includes('/witness/') || f.startsWith('.github/workflows/'))
          ? 'high'
          : 'warn',
      });
    }
  }

  return {
    ok: conflicts.every((c) => c.severity !== 'high'),
    hasOverlap: conflicts.length > 0,
    conflicts,
    handoffLanes: classifyHandoffLanes(Array.from(currentFiles)),
  };
}

function formatHandoffMarkdown(report, meta = {}) {
  const lines = ['## Team Handoff Board (`antigravity` · `finch/muse` · `codex` · `owner`)'];
  if (meta.eventName) lines.push(`- Event: \`${meta.eventName}\` · Ref: \`${meta.ref || ''}\``);
  if (report.handoffLanes && report.handoffLanes.length) {
    lines.push(`- Relevant lanes: ${report.handoffLanes.map((l) => `\`${l}\``).join(', ')}`);
  } else {
    lines.push('- Relevant lanes: none detected');
  }
  if (report.conflicts && report.conflicts.length) {
    lines.push('', '### Overlapping Open PRs (Anti-Duplication Guard)');
    for (const c of report.conflicts) {
      const icon = c.severity === 'high' ? '🚨' : '⚠️';
      lines.push(`- ${icon} PR #${c.prNumber} (${c.title}): ${c.files.map((f) => `\`${f}\``).join(', ')}`);
    }
  } else {
    lines.push('- Overlapping open PRs: **none** (clean claim surface)');
  }
  return lines.join('\n') + '\n';
}

module.exports = {
  SHARED_APPEND_ONLY,
  classifyHandoffLanes,
  analyzePrOverlaps,
  formatHandoffMarkdown,
};
