'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-autoinstall-'));
process.env.DFY_WATCHER_DIR = tmp;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const autoInstall = require('../src/commerce/auto-install-pack');
const dfy = require('../src/commerce/dfy-automation');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

check('require() isolation: zero timers/handles on import', () => {
  const modPath = path.resolve(__dirname, '../src/commerce/auto-install-pack.js');
  const script = `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`;
  const out = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 10_000 }).trim();
  assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
});

check('generates all 5 universal adapters with valid ESM syntax for Cloudflare Worker', () => {
  const adapters = autoInstall.buildAutoInstallAdapters({
    domain: 'example.com',
    files: [
      { path: 'llms.txt', content: '# example.com\n' },
      { path: 'robots.txt', content: 'User-agent: OAI-SearchBot\nAllow: /\n' },
      { path: 'snippets/schema-org-jsonld.html', content: '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Example"}</script>' },
    ],
    signalUrl: 'https://zeusai.pro/dfy/installed?e=enr_1&t=abc123',
  });
  assert.strictEqual(adapters.length, 5);
  const byPath = Object.fromEntries(adapters.map((a) => [a.path, a.content]));
  assert.ok(byPath['adapters/cloudflare-worker.js']);
  assert.ok(byPath['adapters/cloudflare-wrangler.toml']);
  assert.ok(byPath['adapters/github-actions-auto-install.yml']);
  assert.ok(byPath['adapters/shopify-theme-snippet.liquid']);
  assert.ok(byPath['INSTALL_ANY_PLATFORM.md']);

  // Parse-check the generated Cloudflare Worker as a real ES module.
  const workerPath = path.join(tmp, 'cloudflare-worker.mjs');
  fs.writeFileSync(workerPath, byPath['adapters/cloudflare-worker.js'], 'utf8');
  execFileSync(process.execPath, ['--check', workerPath], { encoding: 'utf8' });

  // Safe defaults & honesty assertions.
  assert.ok(byPath['adapters/cloudflare-wrangler.toml'].includes('ENABLE_CSP_HEADER = "0"'));
  assert.ok(byPath['adapters/github-actions-auto-install.yml'].includes('gh pr create'));
  assert.ok(!byPath['adapters/github-actions-auto-install.yml'].includes('--force'));
  assert.ok(byPath['adapters/shopify-theme-snippet.liquid'].includes('Shopify serves /llms.txt natively'));
  assert.ok(byPath['INSTALL_ANY_PLATFORM.md'].includes('never asks for your CMS/SSH password'));
  assert.ok(byPath['INSTALL_ANY_PLATFORM.md'].includes('zeusai-ai-readiness'));
});

check('dfy-automation buildDeployBundle includes all 5 adapters with matching sha256 hashes', () => {
  const bundle = dfy.buildDeployBundle({
    serviceId: dfy.FIX_PACK_SERVICE_ID,
    orderId: 'ord_autoinstall_1',
    domain: 'example.com',
    enrollmentId: 'enr_autoinstall_1',
    signalToken: 'a'.repeat(64),
    audit: {
      detectedGaps: [
        { id: 'llms_txt_present', issue: 'missing /llms.txt' },
        { id: 'security_headers', issue: 'missing HSTS' },
      ],
    },
  });
  assert.ok(bundle && bundle.written, 'bundle written');
  const paths = bundle.manifest.files.map((f) => f.path);
  for (const expected of [
    'deploy.sh',
    'DEPLOY.md',
    'INSTALL_ANY_PLATFORM.md',
    'adapters/cloudflare-worker.js',
    'adapters/cloudflare-wrangler.toml',
    'adapters/github-actions-auto-install.yml',
    'adapters/shopify-theme-snippet.liquid',
  ]) {
    assert.ok(paths.includes(expected), `missing ${expected} in bundle`);
  }

  for (const f of bundle.manifest.files) {
    const content = fs.readFileSync(path.join(bundle.dir, f.path), 'utf8');
    const actualHash = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
    assert.strictEqual(actualHash, f.sha256, `sha256 mismatch for ${f.path}`);
  }

  const deployMd = fs.readFileSync(path.join(bundle.dir, 'DEPLOY.md'), 'utf8');
  assert.ok(deployMd.includes('INSTALL_ANY_PLATFORM.md'));
});

check('recommendAdapter picks the right adapter deterministically', () => {
  assert.strictEqual(autoInstall.recommendAdapter({ shopify: true }), 'shopify_liquid');
  assert.strictEqual(autoInstall.recommendAdapter({ wordpress: true }), 'wordpress_plugin');
  assert.strictEqual(autoInstall.recommendAdapter({ github: true }), 'github_actions');
  assert.strictEqual(autoInstall.recommendAdapter({ ssh: true }), 'deploy_sh');
  assert.strictEqual(autoInstall.recommendAdapter({}), 'cloudflare_worker');
});

console.log(`✅ auto-install-pack: ${passed} tests passed`);
