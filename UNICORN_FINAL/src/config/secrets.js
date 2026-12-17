'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

let ALL_SECRET_KEYS = [];
try {
  ({ ALL_SECRET_KEYS } = require('../../backend/constants/secretKeys'));
} catch (_) {
  ALL_SECRET_KEYS = [];
}

const PLACEHOLDER_RE = /^(your_|replace_with_|change[-_]?me$|changeme$|placeholder$|skip$|xxx+$|todo$|example$|default$|generate[-_]?random)/i;
const SHELL_TEMPLATE_RE = /^\$\{([A-Z0-9_]+)(?::-(.*))?\}$/;

const ROOT = path.join(__dirname, '..', '..');
const REPO_ROOT = path.join(ROOT, '..');
const RUNTIME_SECRETS_FILE = process.env.UNICORN_RUNTIME_SECRETS_FILE || path.join(ROOT, 'data', 'runtime-secrets.json');

const ENV_FILES = [
  path.join(REPO_ROOT, '.env.auto-connector'),
  path.join(ROOT, '.env.auto-connector'),
  path.join(REPO_ROOT, '.env.local'),
  path.join(ROOT, '.env.local'),
  path.join(REPO_ROOT, '.env'),
  path.join(ROOT, '.env'),
  // Host-durable AI sanctum (survives release switches; never commit keys).
  '/var/www/unicorn/shared/.env',
  '/var/www/unicorn/shared/growth-secrets.env',
  '/etc/zeusai/secrets/ai-keys.env',
  '/etc/zeusai/social.env',
  '/etc/zeusai/secrets/social.env',
  '/var/www/unicorn/shared/social.env',
];

/** Host-durable social stores. Empty keys in shared/.env must not mask these. */
const SOCIAL_STORE_FILES = [
  '/var/www/unicorn/shared/growth-secrets.env',
  '/etc/zeusai/social.env',
  '/etc/zeusai/secrets/social.env',
  '/var/www/unicorn/shared/social.env',
];

const SOCIAL_KEY_RE = /^(X_|TWITTER_|FACEBOOK_|FB_|INSTAGRAM_|IG_|TIKTOK_|THREADS_|TELEGRAM_|TG_|ZAC_TELEGRAM|ZEUS_TG_|DISCORD_|LINKEDIN_|BLUESKY_|MASTODON_|PINTEREST_|REDDIT_|SOCIAL_WEBHOOK|GENERIC_WEBHOOK|DEV_API|YOUTUBE_|PRODUCTHUNT_)/;

const ALIASES = {
  ADMIN_SECRET: ['ADMIN_TOKEN'],
  ADMIN_TOKEN: ['ADMIN_SECRET'],
  WEBHOOK_SECRET: ['HETZNER_WEBHOOK_SECRET'],
  HETZNER_WEBHOOK_SECRET: ['WEBHOOK_SECRET'],
  COMMERCE_ADMIN_SECRET: ['ADMIN_SECRET', 'ADMIN_TOKEN'],
  ANCHOR_WEBHOOK_TOKEN: ['WEBHOOK_SECRET', 'HETZNER_WEBHOOK_SECRET'],
  BTC_WALLET_ADDRESS: ['OWNER_BTC_ADDRESS', 'LEGAL_OWNER_BTC'],
  OWNER_BTC_ADDRESS: ['BTC_WALLET_ADDRESS', 'LEGAL_OWNER_BTC'],
  LEGAL_OWNER_BTC: ['BTC_WALLET_ADDRESS', 'OWNER_BTC_ADDRESS'],
  OWNER_EMAIL: ['ADMIN_EMAIL', 'LEGAL_OWNER_EMAIL', 'SMTP_USER'],
  LEGAL_OWNER_EMAIL: ['OWNER_EMAIL', 'ADMIN_EMAIL', 'SMTP_USER'],
  OWNER_NAME: ['LEGAL_OWNER_NAME'],
  LEGAL_OWNER_NAME: ['OWNER_NAME'],
  PUBLIC_APP_URL: ['APP_BASE_URL', 'FRONTEND_URL'],
  APP_BASE_URL: ['PUBLIC_APP_URL', 'FRONTEND_URL'],
  FRONTEND_URL: ['PUBLIC_APP_URL', 'APP_BASE_URL'],
  HETZNER_DEPLOY_USER: ['HETZNER_USER', 'SSH_USER'],
  HETZNER_USER: ['HETZNER_DEPLOY_USER', 'SSH_USER'],
  SSH_USER: ['HETZNER_DEPLOY_USER', 'HETZNER_USER'],
  HETZNER_HOST: ['SSH_HOST'],
  SSH_HOST: ['HETZNER_HOST'],
  HETZNER_SSH_PRIVATE_KEY: ['SSH_PRIVATE_KEY'],
  SSH_PRIVATE_KEY: ['HETZNER_SSH_PRIVATE_KEY'],
  HETZNER_DEPLOY_PATH: ['DEPLOY_PATH'],
  DEPLOY_PATH: ['HETZNER_DEPLOY_PATH'],
  GITHUB_TOKEN: ['GH_PAT', 'GITHUB_TOKEN_SYNC', 'GH_TOKEN'],
  GH_PAT: ['GITHUB_TOKEN', 'GITHUB_TOKEN_SYNC', 'GH_TOKEN'],
  GH_TOKEN: ['GITHUB_TOKEN', 'GH_PAT', 'GITHUB_TOKEN_SYNC'],
  GITHUB_TOKEN_SYNC: ['GITHUB_TOKEN', 'GH_PAT', 'GH_TOKEN'],
  HETZNER_API_KEY: ['HETZNER_API_TOKEN', 'HCLOUD_TOKEN'],
  HETZNER_API_TOKEN: ['HETZNER_API_KEY', 'HCLOUD_TOKEN'],
  HCLOUD_TOKEN: ['HETZNER_API_KEY', 'HETZNER_API_TOKEN'],
  HETZNER_KEY_PATH: ['HETZNER_SSH_KEY_PATH', 'SSH_KEY_PATH'],
  HETZNER_SSH_KEY_PATH: ['HETZNER_KEY_PATH', 'SSH_KEY_PATH'],
  SSH_KEY_PATH: ['HETZNER_SSH_KEY_PATH', 'HETZNER_KEY_PATH'],
  HF_API_KEY: ['HUGGINGFACE_API_KEY'],
  HUGGINGFACE_API_KEY: ['HF_API_KEY'],
  ANTHROPIC_API_KEY: ['CLAUDE_API_KEY'],
  CLAUDE_API_KEY: ['ANTHROPIC_API_KEY'],
  GEMINI_API_KEY: ['GOOGLE_API_KEY'],
  GOOGLE_API_KEY: ['GEMINI_API_KEY'],
  BTCPAY_API_KEY: ['BTCPAY_TOKEN'],
  BTCPAY_TOKEN: ['BTCPAY_API_KEY'],
  TELEGRAM_BOT_TOKEN: ['TG_BOT_TOKEN', 'ZAC_TELEGRAM_TOKEN', 'ZEUS_TG_BOT_TOKEN'],
  TG_BOT_TOKEN: ['TELEGRAM_BOT_TOKEN', 'ZAC_TELEGRAM_TOKEN', 'ZEUS_TG_BOT_TOKEN'],
  ZAC_TELEGRAM_TOKEN: ['TELEGRAM_BOT_TOKEN', 'TG_BOT_TOKEN', 'ZEUS_TG_BOT_TOKEN'],
  ZEUS_TG_BOT_TOKEN: ['TELEGRAM_BOT_TOKEN', 'TG_BOT_TOKEN', 'ZAC_TELEGRAM_TOKEN'],
  TELEGRAM_CHAT_ID: ['TG_CHAT_ID', 'ZAC_TELEGRAM_CHAT_ID', 'TELEGRAM_OWNER_CHAT_ID'],
  TG_CHAT_ID: ['TELEGRAM_CHAT_ID', 'ZAC_TELEGRAM_CHAT_ID', 'TELEGRAM_OWNER_CHAT_ID'],
  ZAC_TELEGRAM_CHAT_ID: ['TELEGRAM_CHAT_ID', 'TG_CHAT_ID', 'TELEGRAM_OWNER_CHAT_ID'],
  TELEGRAM_OWNER_CHAT_ID: ['TELEGRAM_CHAT_ID', 'TG_CHAT_ID', 'ZAC_TELEGRAM_CHAT_ID'],
  ZEUS_TG_GROUP_CHAT_ID: ['TELEGRAM_GROUP_CHAT_ID', 'TELEGRAM_CHAT_ID', 'TG_CHAT_ID'],
  TELEGRAM_GROUP_CHAT_ID: ['ZEUS_TG_GROUP_CHAT_ID', 'TELEGRAM_CHAT_ID', 'TG_CHAT_ID'],
  BREVO_API_KEY: ['SENDINBLUE_API_KEY'],
  SENDINBLUE_API_KEY: ['BREVO_API_KEY'],
  DISCORD_WEBHOOK_URL: ['DISCORD_WEBHOOK', 'ZAC_DISCORD_WEBHOOK', 'WATCHDOG_DISCORD_WEBHOOK'],
  DISCORD_WEBHOOK: ['DISCORD_WEBHOOK_URL', 'ZAC_DISCORD_WEBHOOK'],
  ZAC_DISCORD_WEBHOOK: ['DISCORD_WEBHOOK_URL', 'DISCORD_WEBHOOK'],
  GENERIC_WEBHOOK_URL: ['SOCIAL_WEBHOOK_URL', 'WEBHOOK_URL', 'GH_WEBHOOK_URL', 'HETZNER_WEBHOOK_URL'],
  WEBHOOK_URL: ['GENERIC_WEBHOOK_URL', 'SOCIAL_WEBHOOK_URL', 'GH_WEBHOOK_URL'],
  GH_WEBHOOK_URL: ['GENERIC_WEBHOOK_URL', 'WEBHOOK_URL'],
  X_ACCESS_TOKEN: ['TWITTER_ACCESS_TOKEN'],
  X_BEARER_TOKEN: ['TWITTER_BEARER_TOKEN'],
  X_ACCESS_SECRET: ['TWITTER_ACCESS_SECRET'],
  TWITTER_ACCESS_TOKEN: ['X_ACCESS_TOKEN'],
  TWITTER_BEARER_TOKEN: ['X_BEARER_TOKEN'],
  TWITTER_ACCESS_SECRET: ['X_ACCESS_SECRET'],
  X_API_KEY: ['TWITTER_API_KEY'],
  X_API_SECRET: ['TWITTER_API_SECRET'],
  TWITTER_API_KEY: ['X_API_KEY'],
  TWITTER_API_SECRET: ['X_API_SECRET'],
  FACEBOOK_PAGE_TOKEN: ['FB_PAGE_TOKEN', 'FACEBOOK_ACCESS_TOKEN', 'FB_ACCESS_TOKEN'],
  FACEBOOK_ACCESS_TOKEN: ['FACEBOOK_PAGE_TOKEN', 'FB_PAGE_TOKEN', 'FB_ACCESS_TOKEN'],
  FACEBOOK_PAGE_ID: ['FB_PAGE_ID'],
  INSTAGRAM_ACCESS_TOKEN: ['IG_ACCESS_TOKEN', 'INSTAGRAM_TOKEN'],
  INSTAGRAM_USER_ID: ['IG_USER_ID', 'INSTAGRAM_BUSINESS_ID'],
  INSTAGRAM_BUSINESS_ID: ['INSTAGRAM_USER_ID', 'IG_USER_ID'],
  TIKTOK_ACCESS_TOKEN: ['TIKTOK_TOKEN'],
  MASTODON_TOKEN: ['MASTODON_ACCESS_TOKEN'],
  MASTODON_ACCESS_TOKEN: ['MASTODON_TOKEN'],
  LINKEDIN_AUTHOR_URN: ['LINKEDIN_PERSON_URN'],
  SOCIAL_WEBHOOK_URL: ['GENERIC_WEBHOOK_URL', 'WEBHOOK_URL'],
};

const DEFAULT_VALUES = {
  BTC_WALLET_ADDRESS: 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e',
  OWNER_EMAIL: 'vladoi_ionut@yahoo.com',
  OWNER_NAME: 'Vladoi Ionut',
  PUBLIC_APP_URL: 'https://zeusai.pro',
  DOMAIN: 'zeusai.pro',
  PAYPAL_ENV: 'live',
};

const GENERATED_INTERNAL_SECRETS = {
  JWT_SECRET: () => token('jwt'),
  ADMIN_SECRET: () => token('admin'),
  ADMIN_MASTER_PASSWORD: () => `Unicorn-${token('pwd', 18)}!`,
  ADMIN_2FA_CODE: () => String(crypto.randomInt(100000, 999999)),
  WEBHOOK_SECRET: () => token('webhook'),
  VAULT_MASTER_SECRET: () => token('vault'),
  VAULT_EMERGENCY_CODE: () => token('unlock'),
  MASTER_CONFIG_SECRET: () => token('config'),
  REFERRAL_SECRET: () => token('referral', 40),
};

const FEATURE_GROUPS = {
  coreRuntime: ['JWT_SECRET', 'ADMIN_SECRET', 'ADMIN_MASTER_PASSWORD'],
  btcDirectRevenue: ['BTC_WALLET_ADDRESS'],
  deploySync: ['HETZNER_HOST', 'HETZNER_DEPLOY_USER', 'HETZNER_SSH_PRIVATE_KEY'],
  aiRouter: ['GROQ_API_KEY', 'OPENROUTER_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'MISTRAL_API_KEY', 'DEEPSEEK_API_KEY'],
  optionalPayments: ['NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET', 'PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'BTCPAY_SERVER_URL', 'BTCPAY_API_KEY', 'BTCPAY_STORE_ID', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
  email: ['RESEND_API_KEY', 'BREVO_API_KEY', 'MAILERSEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
  observability: ['OTEL_EXPORTER_OTLP_ENDPOINT'],
  vault: ['VAULT_MASTER_SECRET', 'VAULT_EMERGENCY_CODE', 'MASTER_CONFIG_SECRET'],
  socialDistribution: [
    'X_BEARER_TOKEN', 'X_ACCESS_TOKEN', 'TELEGRAM_BOT_TOKEN',
    'PINTEREST_TOKEN', 'DEV_API_KEY', 'YOUTUBE_API_KEY',
    'PRODUCTHUNT_DEVELOPER_TOKEN', 'DISCORD_WEBHOOK_URL',
    'MASTODON_TOKEN', 'BLUESKY_APP_PASSWORD', 'LINKEDIN_ACCESS_TOKEN',
    'FACEBOOK_PAGE_TOKEN', 'FACEBOOK_PAGE_ID',
    'INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_USER_ID',
    'TIKTOK_ACCESS_TOKEN', 'THREADS_ACCESS_TOKEN',
    'REDDIT_CLIENT_ID', 'SOCIAL_WEBHOOK_URL',
    'GENERIC_WEBHOOK_URL',
  ],
  dropshipFulfillment: [
    'ZACC_CJ_API_KEY', 'CJ_API_KEY',
    'PRINTFUL_API_TOKEN', 'PRINTFUL_API_KEY', 'PRINTFUL_STORE_ID',
    'PRINTIFY_API_TOKEN', 'PRINTIFY_API_KEY', 'PRINTIFY_SHOP_ID',
    'ZACC_FULFILL_WEBHOOK_URL',
  ],
  referralEngine: ['REFERRAL_SECRET'],
  jwtRotation: ['JWT_SECRET', 'JWT_SECRET_PREVIOUS'],
};

function configured(name) {
  const value = String(process.env[name] || '').trim();
  return !!(value && !PLACEHOLDER_RE.test(value) && !SHELL_TEMPLATE_RE.test(value));
}

function token(prefix, length = 36) {
  return `${prefix}_${crypto.randomBytes(Math.ceil(length * 0.75)).toString('base64url').slice(0, length)}`;
}

function expandShellTemplate(value) {
  const raw = String(value || '').trim();
  const match = raw.match(SHELL_TEMPLATE_RE);
  if (!match) return raw;
  const [, sourceName, fallback = ''] = match;
  return configured(sourceName) ? process.env[sourceName] : fallback;
}

function materializeEnvTemplates() {
  const resolved = {};
  const names = new Set([...ALL_SECRET_KEYS, ...Object.keys(ALIASES), ...Object.values(ALIASES).flat()]);
  for (const name of names) {
    const value = String(process.env[name] || '').trim();
    if (!SHELL_TEMPLATE_RE.test(value)) continue;
    const expanded = expandShellTemplate(value);
    if (expanded !== value) {
      process.env[name] = expanded;
      resolved[name] = 'shell-template';
    }
  }
  return resolved;
}

function applyDefaults() {
  const resolved = {};
  for (const [name, value] of Object.entries(DEFAULT_VALUES)) {
    if (!configured(name)) {
      process.env[name] = value;
      resolved[name] = 'default';
    }
  }
  return resolved;
}

function loadGeneratedSecrets() {
  if (!fs.existsSync(RUNTIME_SECRETS_FILE)) return {};
  try {
    const generated = JSON.parse(fs.readFileSync(RUNTIME_SECRETS_FILE, 'utf8'));
    const resolved = {};
    for (const [name, value] of Object.entries(generated)) {
      if (GENERATED_INTERNAL_SECRETS[name] && !configured(name) && value) {
        process.env[name] = String(value);
        resolved[name] = 'runtime-store';
      }
    }
    return resolved;
  } catch (_) {
    return {};
  }
}

function saveGeneratedSecrets(values) {
  try {
    fs.mkdirSync(path.dirname(RUNTIME_SECRETS_FILE), { recursive: true });
    fs.writeFileSync(RUNTIME_SECRETS_FILE, JSON.stringify(values, null, 2) + '\n', { mode: 0o600 });
  } catch (_) {
    // Runtime can still continue with process-local generated secrets.
  }
}

function generateMissingInternalSecrets(options = {}) {
  const resolved = {};
  const persist = options.persistGenerated ?? process.env.NODE_ENV === 'production';
  const stored = fs.existsSync(RUNTIME_SECRETS_FILE)
    ? (() => { try { return JSON.parse(fs.readFileSync(RUNTIME_SECRETS_FILE, 'utf8')); } catch (_) { return {}; } })()
    : {};
  let changed = false;
  for (const [name, factory] of Object.entries(GENERATED_INTERNAL_SECRETS)) {
    if (configured(name)) continue;
    const value = stored[name] || factory();
    process.env[name] = value;
    stored[name] = value;
    resolved[name] = stored[name] === value ? 'generated' : 'runtime-store';
    changed = true;
  }
  if (persist && changed) saveGeneratedSecrets(stored);
  return resolved;
}

/**
 * Keep HETZNER_SSH_PRIVATE_KEY ↔ ~/.ssh/deploy_key (or HETZNER_KEY_PATH) in sync.
 * Called from bootstrap so quantumVault / configurationManager / deploy scripts
 * all see the same deploy artifact without manual file copies.
 */
function materializeDeployKey() {
  const resolved = {};
  const defaultPath = path.join(os.homedir(), '.ssh', 'deploy_key');
  let keyPath = String(
    process.env.HETZNER_KEY_PATH
    || process.env.HETZNER_SSH_KEY_PATH
    || process.env.SSH_KEY_PATH
    || ''
  ).trim() || defaultPath;

  // File → env (when only the path/file exists)
  if (!configured('HETZNER_SSH_PRIVATE_KEY') && keyPath && fs.existsSync(keyPath)) {
    try {
      const fromFile = fs.readFileSync(keyPath, 'utf8').replace(/\r\n/g, '\n').trim();
      if (fromFile.includes('PRIVATE KEY')) {
        process.env.HETZNER_SSH_PRIVATE_KEY = fromFile;
        resolved.HETZNER_SSH_PRIVATE_KEY = 'file:' + keyPath;
      }
    } catch (_) {
      // best-effort
    }
  }

  // Env may store PEM with literal \n escapes (common in .env files)
  if (configured('HETZNER_SSH_PRIVATE_KEY')) {
    let pem = String(process.env.HETZNER_SSH_PRIVATE_KEY).replace(/\r\n/g, '\n');
    if (pem.includes('\\n') && !pem.includes('\n-----') && pem.includes('PRIVATE KEY')) {
      pem = pem.replace(/\\n/g, '\n');
      process.env.HETZNER_SSH_PRIVATE_KEY = pem;
      resolved.HETZNER_SSH_PRIVATE_KEY_UNESCAPE = 'dotenv-escapes';
    }
    pem = String(process.env.HETZNER_SSH_PRIVATE_KEY).replace(/\r\n/g, '\n').trim() + '\n';
    try {
      fs.mkdirSync(path.dirname(keyPath), { recursive: true, mode: 0o700 });
      const existing = fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8') : '';
      if (existing.replace(/\r\n/g, '\n').trim() !== pem.trim()) {
        fs.writeFileSync(keyPath, pem, { mode: 0o600 });
        resolved.HETZNER_KEY_PATH = 'materialized';
      } else {
        resolved.HETZNER_KEY_PATH = 'already-current';
      }
      process.env.HETZNER_KEY_PATH = keyPath;
      process.env.HETZNER_SSH_KEY_PATH = keyPath;
      process.env.SSH_KEY_PATH = keyPath;
      if (!configured('SSH_PRIVATE_KEY')) {
        process.env.SSH_PRIVATE_KEY = process.env.HETZNER_SSH_PRIVATE_KEY;
        resolved.SSH_PRIVATE_KEY = 'HETZNER_SSH_PRIVATE_KEY';
      }
    } catch (e) {
      resolved.HETZNER_KEY_PATH_ERROR = e.message;
    }
  }
  return resolved;
}

function composeDerivedValues() {
  const resolved = {};
  if (!configured('DOMAIN') && configured('PUBLIC_APP_URL')) {
    process.env.DOMAIN = String(process.env.PUBLIC_APP_URL).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    resolved.DOMAIN = 'PUBLIC_APP_URL';
  }
  if (!configured('BACKEND_API_URL') && process.env.NODE_ENV === 'production') {
    process.env.BACKEND_API_URL = 'http://127.0.0.1:3000';
    resolved.BACKEND_API_URL = 'production-default';
  }
  if (!configured('SMTP_FROM') && configured('OWNER_EMAIL')) {
    process.env.SMTP_FROM = process.env.OWNER_EMAIL;
    resolved.SMTP_FROM = 'OWNER_EMAIL';
  }
  if (!configured('EMAIL_FROM_NAME') && configured('OWNER_NAME')) {
    process.env.EMAIL_FROM_NAME = process.env.OWNER_NAME;
    resolved.EMAIL_FROM_NAME = 'OWNER_NAME';
  }
  if (!configured('SMTP_URL') && configured('SMTP_HOST') && configured('SMTP_USER') && configured('SMTP_PASS')) {
    const port = process.env.SMTP_PORT || '587';
    process.env.SMTP_URL = `smtp://${encodeURIComponent(process.env.SMTP_USER)}:${encodeURIComponent(process.env.SMTP_PASS)}@${process.env.SMTP_HOST}:${port}`;
    resolved.SMTP_URL = 'smtp-parts';
  }
  if (configured('GITHUB_REPOSITORY')) {
    const [owner, repo] = String(process.env.GITHUB_REPOSITORY).split('/');
    if (owner && repo) {
      if (!configured('GITHUB_OWNER')) { process.env.GITHUB_OWNER = owner; resolved.GITHUB_OWNER = 'GITHUB_REPOSITORY'; }
      if (!configured('GITHUB_REPO')) { process.env.GITHUB_REPO = repo; resolved.GITHUB_REPO = 'GITHUB_REPOSITORY'; }
      if (!configured('GITHUB_REPO_FULL')) { process.env.GITHUB_REPO_FULL = process.env.GITHUB_REPOSITORY; resolved.GITHUB_REPO_FULL = 'GITHUB_REPOSITORY'; }
    }
  }
  if (!configured('LINKEDIN_AUTHOR_URN') && configured('LINKEDIN_ORG_ID')) {
    process.env.LINKEDIN_AUTHOR_URN = 'urn:li:organization:' + String(process.env.LINKEDIN_ORG_ID).trim();
    resolved.LINKEDIN_AUTHOR_URN = 'LINKEDIN_ORG_ID';
  }
  return resolved;
}

function loadDotenvFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    require('dotenv').config({ path: filePath, override: false });
    return path.relative(ROOT, filePath) || filePath;
  } catch (_) {
    return null;
  }
}

/**
 * Re-read durable social stores and fill empty/placeholder process.env keys.
 * Live 2026-09-12: FACEBOOK/X/TikTok can sit in /etc/zeusai/social.env while
 * shared/.env already pinned FACEBOOK_PAGE_TOKEN= — dotenv override:false
 * then never arms the gaze networks the owner actually checks.
 */
function socialStoreFiles() {
  const extra = String(process.env.UNICORN_SOCIAL_STORE_FILE || '').trim();
  // Unit tests must not inherit the host's /etc/zeusai/social.env — that made
  // "unconfigured" cycles post to Facebook whenever a durable store existed.
  if (process.env.NODE_ENV === 'test' && process.env.UNICORN_SOCIAL_STORE_ALLOW_HOST !== '1') {
    return extra ? [extra] : [];
  }
  return extra ? SOCIAL_STORE_FILES.concat(extra) : SOCIAL_STORE_FILES.slice();
}

function isSocialKey(name) {
  return SOCIAL_KEY_RE.test(String(name || ''));
}

function _unquoteEnvValue(raw) {
  let val = String(raw == null ? '' : raw).trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  return val.replace(/\\n/g, '\n').trim();
}

function reloadSocialStores() {
  const filled = [];
  for (const file of socialStoreFiles()) {
    if (!fs.existsSync(file)) continue;
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch (_) { continue; }
    for (const rawLine of String(text).split(/\r?\n/)) {
      const line = String(rawLine || '').trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (!m || !SOCIAL_KEY_RE.test(m[1])) continue;
      const val = _unquoteEnvValue(m[2]);
      if (!val || PLACEHOLDER_RE.test(val)) continue;
      const cur = process.env[m[1]];
      const curS = cur == null ? '' : String(cur).trim();
      if (!curS || PLACEHOLDER_RE.test(curS)) {
        process.env[m[1]] = val;
        filled.push(m[1]);
      }
    }
  }
  normalizeAliases();
  return filled;
}

function upsertEnvFile(filePath, kv) {
  const entries = kv && typeof kv === 'object' ? kv : {};
  const keys = Object.keys(entries);
  if (!keys.length) return false;
  let text = '';
  try { text = fs.readFileSync(filePath, 'utf8'); } catch (_) { text = ''; }
  const lines = text.length ? text.split(/\r?\n/) : [];
  const seen = new Set();
  const out = [];
  for (const raw of lines) {
    const m = String(raw).match(/^([A-Z0-9_]+)\s*=/);
    if (m && Object.prototype.hasOwnProperty.call(entries, m[1])) {
      out.push(m[1] + '=' + String(entries[m[1]]).replace(/\n/g, '\\n'));
      seen.add(m[1]);
    } else if (raw !== undefined) {
      out.push(raw);
    }
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  for (const k of keys) {
    if (!seen.has(k)) out.push(k + '=' + String(entries[k]).replace(/\n/g, '\\n'));
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(filePath, out.join('\n') + '\n', { mode: 0o600 });
  return true;
}

/**
 * Persist owner-supplied organic-posting tokens into durable social.env
 * planes and into process.env. Never logs values. GitHub cannot mint
 * Meta/X tokens — this is the on-box arm path once the owner pastes them.
 */
function persistSocialKeys(input) {
  const src = input && typeof input === 'object' ? input : {};
  const kv = {};
  const rejected = [];
  for (const [rawK, rawV] of Object.entries(src)) {
    const k = String(rawK || '').trim();
    if (!isSocialKey(k)) {
      if (k) rejected.push(k);
      continue;
    }
    const val = _unquoteEnvValue(rawV);
    if (!val || PLACEHOLDER_RE.test(val) || SHELL_TEMPLATE_RE.test(val)) {
      rejected.push(k);
      continue;
    }
    kv[k] = val;
    process.env[k] = val;
  }
  normalizeAliases();
  const files = [];
  const extra = String(process.env.UNICORN_SOCIAL_STORE_FILE || '').trim();
  const targets = extra ? [extra] : [];
  if (process.env.NODE_ENV !== 'test' || process.env.UNICORN_SOCIAL_STORE_ALLOW_HOST === '1') {
    for (const f of SOCIAL_STORE_FILES) {
      if (!targets.includes(f)) targets.push(f);
    }
  }
  for (const file of targets) {
    try {
      if (upsertEnvFile(file, kv)) files.push(file);
    } catch (_) { /* host path may be unwritable in CI */ }
  }
  reloadSocialStores();
  normalizeAliases();
  return {
    ok: true,
    written: Object.keys(kv),
    rejected,
    files,
    inventsPosts: false,
  };
}

function normalizeAliases() {
  const resolved = {};
  for (const [canonical, aliases] of Object.entries(ALIASES)) {
    if (!configured(canonical)) {
      const source = aliases.find(configured);
      if (source) {
        process.env[canonical] = process.env[source];
        resolved[canonical] = source;
      }
    }
    if (configured(canonical)) {
      for (const alias of aliases) {
        if (!configured(alias)) {
          process.env[alias] = process.env[canonical];
          resolved[alias] = canonical;
        }
      }
    }
  }
  return resolved;
}

function groupStatus(names) {
  const items = names.map((name) => ({ name, configured: configured(name) }));
  const configuredCount = items.filter((item) => item.configured).length;
  return {
    configured: configuredCount,
    total: names.length,
    ready: configuredCount === names.length,
    items,
    missing: items.filter((item) => !item.configured).map((item) => item.name),
  };
}

function envFiles() {
  // Unit tests must not inherit the host's durable secret stores. Loading
  // /var/www/unicorn/shared/.env or /etc/zeusai/secrets/* under NODE_ENV=test
  // arms REAL payment/provider keys: observed live — a test POST to
  // /api/payment/nowpayments/create created a genuine NOWPayments invoice,
  // and coverage assertions expecting "optional-later" flipped to
  // "global-crypto". Repo-local .env files still load so devs can override.
  // Opt back in with UNICORN_ALLOW_HOST_SECRETS=1.
  if (process.env.NODE_ENV === 'test' && process.env.UNICORN_ALLOW_HOST_SECRETS !== '1') {
    return ENV_FILES.filter((f) => {
      const abs = path.resolve(f);
      return abs === ROOT || abs.startsWith(ROOT + path.sep) || abs === REPO_ROOT || abs.startsWith(REPO_ROOT + path.sep);
    });
  }
  return ENV_FILES;
}

function bootstrap(options = {}) {
  const loaded = envFiles().map(loadDotenvFile).filter(Boolean);
  const socialFilled = reloadSocialStores();
  const resolved = {
    ...materializeEnvTemplates(),
    ...applyDefaults(),
    ...normalizeAliases(),
    ...composeDerivedValues(),
    ...loadGeneratedSecrets(),
    ...normalizeAliases(),
    ...generateMissingInternalSecrets(options),
    ...normalizeAliases(),
    ...composeDerivedValues(),
    ...materializeDeployKey(),
    ...normalizeAliases(),
  };
  const features = Object.fromEntries(Object.entries(FEATURE_GROUPS).map(([name, keys]) => [name, groupStatus(keys)]));
  const knownConfigured = ALL_SECRET_KEYS.filter(configured);
  const summary = {
    totalKnownSecrets: ALL_SECRET_KEYS.length,
    configuredKnownSecrets: knownConfigured.length,
    btcDirectReady: features.btcDirectRevenue.ready,
    deploySyncReady: features.deploySync.ready,
    coreRuntimeReady: features.coreRuntime.configured >= 2,
    optionalPaymentProvidersReady: features.optionalPayments.configured,
  };
  if (options.log) {
    console.log('[secrets] bootstrap loaded', loaded.length, 'env files · social-filled', socialFilled.length, '· resolved aliases', Object.keys(resolved).length, '· configured known', `${knownConfigured.length}/${ALL_SECRET_KEYS.length}`);
  }
  return { loaded, resolved, features, summary, socialFilled };
}

function features() {
  return Object.fromEntries(Object.entries(FEATURE_GROUPS).map(([name, keys]) => [name, groupStatus(keys)]));
}

function getSecret(name, fallback = '') {
  if (configured(name)) return String(process.env[name]);
  // Try aliases.
  const aliases = ALIASES[name] || [];
  for (const alias of aliases) {
    if (configured(alias)) return String(process.env[alias]);
  }
  return fallback;
}

function requireSecret(name) {
  const v = getSecret(name);
  if (!v) throw new Error(`secret_missing:${name}`);
  return v;
}

module.exports = {
  bootstrap,
  configured,
  features,
  getSecret,
  requireSecret,
  materializeDeployKey,
  reloadSocialStores,
  persistSocialKeys,
  isSocialKey,
  socialStoreFiles,
  FEATURE_GROUPS,
  ALIASES,
  DEFAULT_VALUES,
  SOCIAL_STORE_FILES,
  SOCIAL_KEY_RE,
};