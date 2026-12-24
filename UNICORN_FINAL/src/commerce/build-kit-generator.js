'use strict';

/**
 * Build Kit Generator — KITGEN/1.0
 *
 * Turns a Professional build kit (rendered as one Markdown document by
 * vertical-and-pro-kits) into a real, downloadable delivery bundle:
 *
 *   - the runnable scaffold extracted file-by-file from the kit's own
 *     fenced code blocks (paths taken from the kit's headings — nothing
 *     is generated beyond what the kit itself contains);
 *   - a generated package.json when the scaffold has a Node entrypoint
 *     and the kit did not ship one;
 *   - LICENSE (single-buyer license naming the order), README.md
 *     (scope + file list + run instructions) and manifest.json with a
 *     sha256 per file;
 *   - a deterministic .tar archive of the whole kit (sorted entries,
 *     fixed mtime from the generation timestamp) written to the kit
 *     store, so the delivery is one file, not a document to copy-paste.
 *
 * If a kit yields no extractable files, generation returns
 * { ok:false, reason:'no_files_extracted' } — a bundle is never faked.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'KITGEN/1.0';

function storeDir() {
  const dir = process.env.BUILD_KIT_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'build-kits') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'build-kits') : null)
    || path.join(__dirname, '..', '..', 'data', 'build-kits');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function slugify(text, fallback) {
  const s = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || fallback || 'kit';
}

/**
 * Extract files from kit Markdown: a heading that names a file in
 * backticks — ### 2. Core API Server (`server.js`) — followed by a
 * fenced code block. Returns [{path, content}] in document order.
 */
function parseKitFiles(markdown) {
  const lines = String(markdown || '').split('\n');
  const files = [];
  const seen = new Set();
  let pendingPath = null;
  for (let i = 0; i < lines.length; i++) {
    const heading = /^#{2,4}\s.*\(`([^`]+)`\)/.exec(lines[i]);
    if (heading) { pendingPath = heading[1].trim(); continue; }
    if (pendingPath && /^```/.test(lines[i])) {
      const body = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '```') { body.push(lines[i]); i++; }
      const rel = pendingPath.replace(/^\/+/, '').replace(/\.\.(\/|\\)/g, '');
      if (rel && !seen.has(rel)) {
        seen.add(rel);
        files.push({ path: rel, content: body.join('\n') + '\n' });
      }
      pendingPath = null;
    }
  }
  return files;
}

function licenseText(serviceId, receipt, generatedAt) {
  const orderId = (receipt && (receipt.id || receipt.orderId)) || 'unknown-order';
  const buyer = (receipt && (receipt.customerEmail || receipt.email)) || 'the buyer of record';
  return [
    'ZeusAI Professional Build Kit — Single-Buyer License',
    '',
    'Kit: ' + serviceId,
    'Order: ' + orderId,
    'Licensed to: ' + buyer,
    'Issued: ' + generatedAt,
    '',
    'ZeusAI grants the buyer of record a non-exclusive, non-transferable',
    'license to use, modify and deploy this kit (scaffold code, schemas,',
    'configuration and documentation) for their own products and internal',
    'business purposes, including commercial deployment.',
    '',
    'Not permitted: resale or redistribution of the kit itself (as a kit,',
    'template or scaffold) to third parties, or sublicensing the kit as a',
    'standalone product. Third-party components keep their own licenses.',
    '',
    'The kit is provided "as is", without warranty of any kind. Liability',
    'is limited to the amount paid for the order named above.',
    '',
  ].join('\n');
}

function readmeText(serviceId, lines, receipt, files, kitMarkdown) {
  const scopeEnd = kitMarkdown.indexOf('## Runnable Starter Codebase');
  const scope = scopeEnd > 0 ? kitMarkdown.slice(0, scopeEnd).trim() : '';
  const main = files.find((f) => /(^|\/)server\.js$/.test(f.path)) || files.find((f) => f.path.endsWith('.js'));
  const out = [
    '# ' + serviceId + ' — delivery kit',
    '',
    'Generated automatically by KITGEN/1.0 from order '
      + ((receipt && (receipt.id || receipt.orderId)) || '') + '.',
    '',
  ];
  if (scope) out.push(scope, '');
  out.push(
    '## Files in this kit',
    '',
    ...files.map((f) => '- `' + f.path + '` (' + Buffer.byteLength(f.content, 'utf8') + ' bytes)'),
    '',
    '## Run the scaffold',
    '',
  );
  if (main) {
    out.push(
      '```sh',
      'npm install   # if package.json lists dependencies for your stack',
      'node ' + main.path,
      '```',
      '',
      'The scaffold is a runnable starter: wire your real database, secrets',
      '(via environment variables — never commit them) and domain, then follow',
      'the milestones in the kit document delivered with your order.',
    );
  } else {
    out.push('This kit is document/schema-led; apply the files with the tooling named in each file header.');
  }
  out.push('');
  return out.join('\n');
}

/* ---------------- minimal deterministic ustar writer ---------------- */

function tarHeader(name, size, mtimeSec, mode) {
  const header = Buffer.alloc(512, 0);
  const write = (str, offset, length) => header.write(String(str), offset, length, 'utf8');
  write(name.slice(0, 100), 0, 100);
  write(mode, 100, 8);
  write('0000000', 108, 8);
  write('0000000', 116, 8);
  write(size.toString(8).padStart(11, '0'), 124, 12);
  write(mtimeSec.toString(8).padStart(11, '0'), 136, 12);
  header.write('        ', 148, 8, 'utf8'); // checksum placeholder (spaces)
  header.write('0', 156, 1, 'utf8'); // regular file
  write('ustar', 257, 6);
  write('00', 263, 2);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return header;
}

function buildTar(entries, mtimeSec) {
  const chunks = [];
  const sorted = entries.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (const e of sorted) {
    const data = Buffer.from(e.content, 'utf8');
    const mode = e.path.endsWith('.sh') ? '0000755' : '0000644';
    chunks.push(tarHeader(e.path, data.length, mtimeSec, mode));
    chunks.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) chunks.push(Buffer.alloc(pad, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

/** Parse a ustar buffer back into [{path, size}] — used by tests/audits. */
function tarEntries(buffer) {
  const out = [];
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.slice(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.slice(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(header.slice(124, 136).toString('utf8').trim(), 8) || 0;
    out.push({ path: name, size });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/**
 * Generate the delivery bundle for a professional build order.
 * opts.renderKit may inject a renderer (tests); default is the real
 * vertical-and-pro-kits renderer.
 */
function generateKit(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  if (!/^professional-/i.test(serviceId)) return { ok: false, reason: 'not_a_professional_build' };
  const lines = Array.isArray(opts.lines) ? opts.lines : [];
  const receipt = opts.receipt || {};
  const renderKit = (opts.deps && opts.deps.renderKit)
    || ((sid, l, r) => require('./vertical-and-pro-kits').renderProfessionalKit(sid, l, r));
  const kitMarkdown = renderKit(serviceId, lines, receipt);
  const files = parseKitFiles(kitMarkdown);
  if (!files.length) return { ok: false, reason: 'no_files_extracted', serviceId };
  const generatedAt = new Date().toISOString();
  const orderId = String(receipt.id || receipt.orderId || 'order');
  const kitId = 'kit_' + sha256(serviceId + '|' + orderId).slice(0, 16);

  const hasPkg = files.some((f) => f.path === 'package.json');
  const mainJs = files.find((f) => /(^|\/)server\.js$/.test(f.path)) || files.find((f) => f.path.endsWith('.js'));
  if (!hasPkg && mainJs) {
    files.push({
      path: 'package.json',
      content: JSON.stringify({
        name: slugify(serviceId.replace(/^professional-/, ''), 'kit') + '-kit',
        version: '1.0.0',
        private: true,
        description: 'ZeusAI delivery kit for ' + serviceId + ' (order ' + orderId + ')',
        main: mainJs.path,
        scripts: { start: 'node ' + mainJs.path },
        engines: { node: '>=18' },
      }, null, 2) + '\n',
    });
  }
  files.push({ path: 'LICENSE', content: licenseText(serviceId, receipt, generatedAt) });
  files.push({ path: 'README.md', content: readmeText(serviceId, lines, receipt, files, kitMarkdown) });
  const manifest = {
    protocol: PROTOCOL,
    kitId,
    serviceId,
    orderId,
    generatedAt,
    files: files.map((f) => ({ path: f.path, bytes: Buffer.byteLength(f.content, 'utf8'), sha256: sha256(f.content) })),
  };
  files.push({ path: 'manifest.json', content: JSON.stringify(manifest, null, 2) + '\n' });

  const dir = path.join(storeDir(), kitId);
  const tarName = kitId + '.tar';
  const tarPath = path.join(dir, tarName);
  try {
    for (const f of files) {
      const dest = path.join(dir, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content, 'utf8');
    }
    const mtimeSec = Math.floor(Date.parse(generatedAt) / 1000);
    const tar = buildTar(files, mtimeSec);
    fs.writeFileSync(tarPath, tar);
    return {
      ok: true, kitId, serviceId, orderId, dir, tarPath, tarName,
      tarBytes: tar.length, tarSha256: crypto.createHash('sha256').update(tar).digest('hex'),
      manifest,
    };
  } catch (err) {
    return { ok: false, reason: 'write_failed:' + String(err && err.message || err).slice(0, 120), kitId };
  }
}

/** Delivery section appended to the professional kit document. */
function deliverySection(result) {
  if (!result || result.ok !== true) return '';
  return [
    '',
    '## Automated delivery bundle (KITGEN/1.0)',
    '',
    'This kit was also generated as a real file bundle — no copy-paste from this document:',
    '',
    '- Bundle: `' + result.tarName + '` (' + result.tarBytes + ' bytes, sha256 ' + result.tarSha256.slice(0, 16) + '…)',
    '- Files: ' + result.manifest.files.map((f) => '`' + f.path + '`').join(', '),
    '- Manifest with a sha256 per file is inside the bundle (`manifest.json`); the scaffold files are identical to the code blocks above.',
    '- License: single-buyer license naming this order (`LICENSE` in the bundle).',
  ].join('\n');
}

module.exports = {
  PROTOCOL,
  generateKit, deliverySection, parseKitFiles, buildTar, tarEntries, storeDir, sha256,
};
