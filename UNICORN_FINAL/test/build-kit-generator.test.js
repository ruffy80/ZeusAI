'use strict';

/**
 * Build kit generator (KITGEN/1.0) — hermetic test with the REAL kit
 * renderer. Verifies: scaffold files extracted from the kit's own code
 * blocks, package.json/LICENSE/README/manifest generated, manifest
 * hashes match file contents, the .tar archive parses back with every
 * file at the right size, and generation is honest when a kit has no
 * extractable files.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.BUILD_KIT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kitgen-'));

const kitgen = require('../src/commerce/build-kit-generator');

(async () => {
  const result = kitgen.generateKit({
    serviceId: 'professional-saas-mvp',
    lines: ['brand: Fixture Co', 'email: buyer@example.com', 'spec: Fixture SaaS for clinics'],
    receipt: { id: 'FIXTURE-KIT-1', customerEmail: 'buyer@example.com' },
  });
  assert.strictEqual(result.ok, true, 'kit generated: ' + JSON.stringify(result).slice(0, 200));
  const paths = result.manifest.files.map((f) => f.path);
  assert.ok(paths.includes('schema.sql'), 'schema extracted');
  assert.ok(paths.includes('server.js'), 'server extracted');
  assert.ok(paths.includes('Dockerfile'), 'dockerfile extracted');
  assert.ok(paths.includes('package.json'), 'package.json generated');
  assert.ok(paths.includes('LICENSE') && paths.includes('README.md'), 'license/readme in manifest');
  assert.ok(fs.existsSync(path.join(result.dir, 'manifest.json')), 'manifest.json written (it cannot hash itself, so it is not listed inside)');

  // Manifest hashes match the files on disk.
  for (const f of result.manifest.files) {
    const content = fs.readFileSync(path.join(result.dir, f.path), 'utf8');
    assert.strictEqual(crypto.createHash('sha256').update(content, 'utf8').digest('hex'), f.sha256, 'hash ' + f.path);
    assert.strictEqual(Buffer.byteLength(content, 'utf8'), f.bytes, 'bytes ' + f.path);
  }
  const license = fs.readFileSync(path.join(result.dir, 'LICENSE'), 'utf8');
  assert.ok(license.includes('FIXTURE-KIT-1') && license.includes('buyer@example.com'), 'license names the order + buyer');
  const pkg = JSON.parse(fs.readFileSync(path.join(result.dir, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.scripts.start, 'node server.js');

  // The tar archive parses back with every manifest file at its size.
  const tar = fs.readFileSync(result.tarPath);
  assert.strictEqual(tar.length, result.tarBytes);
  assert.strictEqual(crypto.createHash('sha256').update(tar).digest('hex'), result.tarSha256);
  const entries = kitgen.tarEntries(tar);
  assert.strictEqual(entries.length, result.manifest.files.length + 1, 'tar = manifest files + manifest.json itself');
  assert.ok(entries.some((e) => e.path === 'manifest.json'), 'manifest.json is in the tar');
  for (const f of result.manifest.files) {
    const entry = entries.find((e) => e.path === f.path);
    assert.ok(entry && entry.size === f.bytes, 'tar entry ' + f.path);
  }
  // Server code inside the tar is the real scaffold (not a stub).
  const serverEntry = entries.find((e) => e.path === 'server.js');
  const serverOffset = (() => {
    let off = 0;
    for (const e of entries) {
      if (e.path === 'server.js') return off + 512;
      off += 512 + Math.ceil(e.size / 512) * 512;
    }
    return -1;
  })();
  const serverCode = tar.slice(serverOffset, serverOffset + serverEntry.size).toString('utf8');
  assert.ok(serverCode.includes('/api/v1/tenants') && serverCode.includes('express'), 'real scaffold code in tar');

  // Delivery section renders and names the bundle.
  const section = kitgen.deliverySection(result);
  assert.ok(section.includes('KITGEN/1.0') && section.includes(result.tarName));

  // Honest failure: a renderer with no file blocks -> no bundle faked.
  const empty = kitgen.generateKit({
    serviceId: 'professional-saas-mvp', lines: [], receipt: { id: 'FIXTURE-KIT-2' },
    deps: { renderKit: () => '## Scope\n\nNo code blocks here.' },
  });
  assert.strictEqual(empty.ok, false);
  assert.strictEqual(empty.reason, 'no_files_extracted');

  // Non-professional SKUs are refused.
  assert.strictEqual(kitgen.generateKit({ serviceId: 'instant-website-audit', lines: [], receipt: {} }).ok, false);

  console.log('build-kit-generator.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
