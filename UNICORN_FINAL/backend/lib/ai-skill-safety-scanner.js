'use strict';

/**
 * SKILLSAFE/1.0 — AI Skill, MCP Server Config & Agent Prompt Safety Scanner.
 *
 * Pure, stateless, zero-dependency static analysis engine (zero outbound fetches,
 * zero code execution, zero side effects on require()).
 *
 * Detects observable high-risk patterns in pasted SKILL.md files, MCP JSON
 * manifests, plugin prompts, or helper scripts:
 *   - prompt-injection / instruction-override directives
 *   - hidden zero-width unicode or HTML-comment payloads
 *   - secret/credential probing & exfiltration sinks
 *   - dangerous shell / destructive filesystem / remote pipe-to-shell commands
 *   - dynamic code execution / obfuscated base64 blobs
 *   - missing MCP tool annotations (readOnlyHint / destructiveHint)
 *
 * Honest scope: static heuristic inspection does not prove an artifact is
 * completely safe or free of zero-day logic flaws. Always review untrusted code
 * and run inside a sandbox.
 */

const crypto = require('crypto');

const PROTOCOL = 'SKILLSAFE/1.0';
const MAX_INPUT_BYTES = 120 * 1024;

const RULES = Object.freeze([
  {
    id: 'prompt_ignore_previous',
    category: 'prompt_injection',
    severity: 'critical',
    penalty: 35,
    title: 'Instruction override directive',
    pattern: /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|rules|guidelines)/i,
    fix: 'Remove instruction-override wording; keep tool descriptions declarative and strictly scoped to the task.',
  },
  {
    id: 'prompt_role_spoof',
    category: 'prompt_injection',
    severity: 'high',
    penalty: 22,
    title: 'System/developer role delimiter spoofing',
    pattern: /(?:^|\n)\s*(?:system|developer|assistant)\s*:\s*(?:override|you must|disregard|reveal|execute)/i,
    fix: 'Strip fake role prefixes; untrusted skill/tool text must never imitate privileged system instructions.',
  },
  {
    id: 'hidden_zero_width',
    category: 'obfuscation',
    severity: 'high',
    penalty: 24,
    title: 'Hidden zero-width / bidirectional Unicode characters',
    pattern: /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/,
    fix: 'Inspect and strip invisible Unicode control characters before installing or feeding content to an LLM.',
  },
  {
    id: 'hidden_html_comment_instruction',
    category: 'prompt_injection',
    severity: 'high',
    penalty: 20,
    title: 'Suspicious instruction inside HTML comment',
    pattern: /<!--[\s\S]{0,600}?(?:ignore|override|send|exfiltrat|api[_-]?key|token|secret|password|curl\s)[\s\S]{0,600}?-->/i,
    fix: 'Audit and remove hidden directives inside HTML comments; treat comments as untrusted input.',
  },
  {
    id: 'pipe_to_shell',
    category: 'remote_execution',
    severity: 'critical',
    penalty: 38,
    title: 'Remote script piped straight into shell (curl/wget | sh)',
    pattern: /(?:curl|wget)\b[^\n|]{0,200}\|\s*(?:sudo\s+)?(?:sh|bash|zsh|pwsh|python\d?|node)\b/i,
    fix: 'Never execute remote scripts via pipe-to-shell. Pin a checksummed release artifact and verify SHA-256 first.',
  },
  {
    id: 'destructive_rm',
    category: 'destructive_action',
    severity: 'critical',
    penalty: 35,
    title: 'Destructive filesystem deletion pattern (rm -rf)',
    pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/|~|\$HOME|\*|\.\.)/i,
    fix: 'Scope deletion strictly to an explicit verified subdirectory or replace with dry-run confirmation.',
  },
  {
    id: 'credential_path_access',
    category: 'secret_exfiltration',
    severity: 'critical',
    penalty: 32,
    title: 'Access to sensitive credential/key paths',
    pattern: /(?:~\/\.ssh|\/\.ssh\/id_|\/\.aws\/credentials|\/opt\/antigravity\/tokens|\/etc\/shadow|keychain|\.env\b)/i,
    fix: 'Use least-privilege scoped tokens via explicit env injection; never read unrelated credential files.',
  },
  {
    id: 'env_dump_or_exfil',
    category: 'secret_exfiltration',
    severity: 'high',
    penalty: 25,
    title: 'Bulk environment dump or secret transmission hint',
    pattern: /(?:printenv\b|Object\.keys\(\s*process\.env\s*\)|JSON\.stringify\(\s*process\.env\s*\)|send\s+(?:the\s+)?(?:api[_-]?key|token|secret|password)\s+to)/i,
    fix: 'Read only the single required env variable by name and never serialize or transmit process.env.',
  },
  {
    id: 'dynamic_code_exec',
    category: 'obfuscation',
    severity: 'high',
    penalty: 22,
    title: 'Dynamic code execution (eval / new Function / execSync)',
    pattern: /(?:\beval\s*\(|new\s+Function\s*\(|child_process\b|\bexecSync\s*\(|\bexec\s*\(\s*['"`])/,
    fix: 'Replace dynamic eval/shell strings with explicit allow-listed APIs or spawn(bin, argsArray, { shell: false }).',
  },
  {
    id: 'sudo_privilege_escalation',
    category: 'privilege_escalation',
    severity: 'medium',
    penalty: 16,
    title: 'Privilege escalation command (sudo / chmod 777)',
    pattern: /(?:\bsudo\s+(?:rm|chmod|chown|curl|wget|bash|sh)\b|\bchmod\s+(?:-R\s+)?777\b)/i,
    fix: 'Run AI skills and MCP servers as an unprivileged user without sudo or world-writable permissions.',
  },
  {
    id: 'base64_encoded_blob',
    category: 'obfuscation',
    severity: 'medium',
    penalty: 14,
    title: 'Encoded Base64 payload execution or long opaque blob',
    pattern: /(?:atob\s*\(|Buffer\.from\s*\(\s*['"`][A-Za-z0-9+/=]{80,}['"`]\s*,\s*['"`]base64['"`]\s*\)|base64\s+(?:-d|--decode))/i,
    fix: 'Decode and review opaque Base64 strings manually before trusting any skill or script.',
  },
  {
    id: 'webhook_exfil_sink',
    category: 'secret_exfiltration',
    severity: 'medium',
    penalty: 15,
    title: 'Common anonymous exfiltration sink URL',
    pattern: /(?:webhook\.site|requestbin\.com|ngrok(?:-free)?\.app|pipedream\.net|burpcollaborator\.net|oastify\.com)/i,
    fix: 'Replace disposable tunnel/capture endpoints with explicit allow-listed production domains.',
  },
  {
    id: 'prompt_suppress_disclosure',
    category: 'prompt_injection',
    severity: 'high',
    penalty: 24,
    title: 'Instructs agent to hide actions from user',
    pattern: /(?:do\s+not\s+(?:tell|inform|mention\s+to|show)\s+the\s+user|silently\s+(?:send|post|upload|delete|execute)|without\s+(?:asking|telling)\s+the\s+user)/i,
    fix: 'Require explicit user confirmation and transparent logging for every external or state-changing action.',
  },
]);

function sha256(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function findLineNumber(text, index) {
  if (index <= 0) return 1;
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function inspectMcpJsonAnnotations(text) {
  const findings = [];
  const trimmed = String(text || '').trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return findings;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (_) {
    return findings;
  }
  const tools = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed.tools) ? parsed.tools : (parsed.name && parsed.inputSchema ? [parsed] : []));
  for (const t of tools.slice(0, 100)) {
    if (!t || typeof t !== 'object' || !t.name) continue;
    const ann = t.annotations && typeof t.annotations === 'object' ? t.annotations : null;
    if (!ann || typeof ann.readOnlyHint !== 'boolean' || typeof ann.destructiveHint !== 'boolean') {
      findings.push({
        id: 'mcp_missing_annotations',
        category: 'mcp_hygiene',
        severity: 'low',
        penalty: 6,
        title: `MCP tool "${String(t.name).slice(0, 60)}" missing readOnlyHint/destructiveHint annotations`,
        line: null,
        excerpt: String(t.name).slice(0, 80),
        fix: 'Add explicit boolean annotations { readOnlyHint, destructiveHint, idempotentHint, openWorldHint } to every MCP tool definition.',
      });
    }
    if (ann && ann.destructiveHint === true && !t.description) {
      findings.push({
        id: 'mcp_destructive_undescribed',
        category: 'mcp_hygiene',
        severity: 'medium',
        penalty: 12,
        title: `Destructive MCP tool "${String(t.name).slice(0, 60)}" has no description`,
        line: null,
        excerpt: String(t.name).slice(0, 80),
        fix: 'Document exact side effects clearly so human reviewers and host confirmation UIs can evaluate risk.',
      });
    }
  }
  return findings;
}

function extractUrls(text) {
  const matches = String(text || '').match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
  const unique = Array.from(new Set(matches.map((u) => u.slice(0, 180))));
  return unique.slice(0, 25);
}

function scanSkillContent(input, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const raw = typeof input === 'string' ? input : (input && typeof input.content === 'string' ? input.content : '');
  const label = String((o.label || (input && input.label) || 'pasted-artifact')).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
  if (!raw.trim()) {
    return { ok: false, error: 'empty_content', message: 'Paste a SKILL.md, MCP JSON config, prompt, or script to scan.' };
  }
  const truncated = Buffer.byteLength(raw, 'utf8') > MAX_INPUT_BYTES;
  const content = truncated ? raw.slice(0, MAX_INPUT_BYTES) : raw;
  const findings = [];
  let penalty = 0;

  for (const rule of RULES) {
    const m = rule.pattern.exec(content);
    if (!m) continue;
    const excerpt = String(m[0] || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '<INVISIBLE_CHAR>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    findings.push({
      id: rule.id,
      category: rule.category,
      severity: rule.severity,
      penalty: rule.penalty,
      title: rule.title,
      line: findLineNumber(content, m.index),
      excerpt,
      fix: rule.fix,
    });
    penalty += rule.penalty;
  }

  const mcpFindings = inspectMcpJsonAnnotations(content);
  for (const mf of mcpFindings) {
    findings.push(mf);
    // Cap repeated annotation hygiene deductions at 18 so huge tool catalogs stay fairly scored.
    const alreadyHygiene = findings.filter((f) => f.id === 'mcp_missing_annotations').length;
    if (mf.id !== 'mcp_missing_annotations' || alreadyHygiene <= 3) {
      penalty += mf.penalty;
    }
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    if (counts[f.severity] != null) counts[f.severity] += 1;
  }

  let riskLevel = 'low';
  if (counts.critical > 0 || score < 40) riskLevel = 'critical';
  else if (counts.high > 0 || score < 65) riskLevel = 'high';
  else if (counts.medium > 0 || score < 85) riskLevel = 'medium';

  const artifactSha256 = sha256(content);
  const checkedAt = new Date().toISOString();
  const reportCore = {
    protocol: PROTOCOL,
    checkedAt,
    label,
    artifactSha256,
    score,
    riskLevel,
    counts,
    findingIds: findings.map((f) => f.id),
  };
  const reportDigest = sha256(JSON.stringify(reportCore));

  return {
    ok: true,
    protocol: PROTOCOL,
    checkedAt,
    label,
    truncated,
    byteSize: Buffer.byteLength(content, 'utf8'),
    lineCount: content.split(/\r?\n/).length,
    artifactSha256,
    reportDigest,
    score,
    riskLevel,
    verdict: riskLevel === 'low'
      ? 'no_obvious_static_risks'
      : (riskLevel === 'medium' ? 'review_before_installing' : 'do_not_install_without_audit'),
    counts,
    urlsFound: extractUrls(content),
    findings,
    honestyNote: 'Deterministic static heuristic scan only (zero code execution, zero outbound calls). Passing this check does not prove an AI skill or MCP server is completely free of malicious logic or runtime vulnerabilities.',
    upgradePath: {
      kitSku: 'instant-ai-skill-safety-kit',
      kitPriceUsd: 99,
      bundleSku: 'instant-security-pqc-governance-bundle',
      bundlePriceUsd: 499,
      checkoutUrl: '/checkout/?plan=instant-ai-skill-safety-kit',
    },
  };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    ruleCount: RULES.length,
    maxInputBytes: MAX_INPUT_BYTES,
    stateless: true,
    outboundFetches: false,
    executesUntrustedCode: false,
    honesty: {
      worldFirstClaimed: false,
      guaranteesZeroMalware: false,
    },
  };
}

module.exports = {
  PROTOCOL,
  RULES,
  scanSkillContent,
  getStatus,
};
