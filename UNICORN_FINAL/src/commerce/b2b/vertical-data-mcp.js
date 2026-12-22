'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { cached, csv, digest, readJson } = require('./public-source');

const sample = { organisation: 336, limit: 5 };
const guide = 'Enter a numeric Planning Data organisation ID. brownfield_search accepts optional permissionStatus, limit (1–50) and cursor. For operation brownfield_get add a numeric entity. For brownfield_changes supply from and to snapshot hashes from full imports of that organisation. Imports refresh on request after 24 hours.';
const base = 'https://www.planning.data.gov.uk';
const source = base + '/dataset/brownfield-land';
const day = 86400000;
const id = value => Number.isSafeInteger(value) && value > 0;
const field = value => typeof value === 'string' && value.trim() ? value.trim() : null;
const version = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

async function download(organisation, signal) {
  const rows = [];
  const seen = new Set();
  let total;
  for (let page = 0; page < 50; page++) {
    const data = await readJson(base + '/entity.json?dataset=brownfield-land&organisation_entity=' +
      organisation + '&limit=500&offset=' + rows.length, signal);
    if (!Array.isArray(data.entities) || data.count_is_capped || !id(data.count) || data.count > 5000 ||
        total !== undefined && total !== data.count || !data.entities.length) break;
    total = data.count;
    for (const value of data.entities) {
      if (!id(value?.entity) || seen.has(value.entity) || value.dataset !== 'brownfield-land' ||
          value['organisation-entity'] !== organisation) throw new Error('Inconsistent brownfield records.');
      seen.add(value.entity);
      rows.push({ entity: value.entity, organisation, reference: field(value.reference),
        permissionStatus: field(value['planning-permission-status']), hectares: field(value.hectares),
        entryDate: field(value['entry-date']), startDate: field(value['start-date']),
        endDate: field(value['end-date']), point: field(value.point), source: base + '/entity/' + value.entity });
    }
    if (rows.length === total) {
      rows.sort((a, b) => a.entity - b.entity);
      return { snapshot: digest(rows), importedAt: new Date().toISOString(), rows };
    }
  }
  throw new Error('No complete brownfield register available. Check the organisation or retry later.');
}

async function archive(dir, data) {
  try {
    await fs.mkdir(dir, { recursive: true });
    const temp = path.join(dir, randomUUID() + '.tmp');
    await fs.writeFile(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
    await fs.rename(temp, path.join(dir, data.snapshot + '.json'));
  } catch {
    throw new Error('Snapshot storage unavailable.');
  }
}

async function load(dir, snapshot, organisation) {
  try {
    const data = JSON.parse(await fs.readFile(path.join(dir, snapshot + '.json'), 'utf8'));
    if (data.snapshot === snapshot && digest(data.rows) === snapshot &&
        data.rows.every(r => r.organisation === organisation) &&
        Date.parse(data.importedAt) >= Date.now() - 365 * day) return data;
  } catch { /* Missing and invalid snapshots both fail closed. */ }
  throw new Error('Snapshot unavailable for this organisation.');
}

function compare(before, after) {
  const prior = new Map(before.rows.map(r => [r.entity, r]));
  const rows = [];
  for (const row of after.rows) {
    const old = prior.get(row.entity);
    if (!old || digest(old) !== digest(row)) rows.push({ ...row, change: old ? 'modified' : 'added' });
    prior.delete(row.entity);
  }
  for (const row of prior.values()) rows.push({ ...row, change: 'absent' });
  return rows.sort((a, b) => a.entity - b.entity);
}

async function run(input, { tier = 'entry', preview = true } = {}) {
  const { organisation, operation = 'brownfield_search', entity, permissionStatus = null,
    limit = 20, cursor, from, to } = input || {};
  if (!id(organisation) || !id(limit) || limit > 50) throw new Error('Enter a positive numeric organisation and limit of 1–50.');
  if (permissionStatus !== null && (typeof permissionStatus !== 'string' ||
      !/^[a-z0-9-]{1,80}$/.test(permissionStatus))) throw new Error('Invalid permission status.');
  if (!['brownfield_search', 'brownfield_get', 'brownfield_changes'].includes(operation)) throw new Error('Unknown brownfield operation.');
  if (operation === 'brownfield_get' && !id(entity)) throw new Error('Enter a numeric entity.');
  const dir = path.join(process.env.ZEUS_STATE_DIR || process.env.UNICORN_DATA_DIR ||
    path.resolve(__dirname, '../../../data'), 'brownfield-v1', String(organisation));
  let data, results;
  if (operation === 'brownfield_changes') {
    if (preview || !version(from) || !version(to)) throw new Error('Changes require full access and two valid snapshot hashes.');
    const before = await load(dir, from, organisation);
    data = await load(dir, to, organisation);
    results = compare(before, data);
  } else {
    data = await cached(source + '/' + organisation, day, signal => download(organisation, signal));
    results = operation === 'brownfield_get' ? data.rows.filter(r => r.entity === entity) :
      data.rows.filter(r => !permissionStatus || r.permissionStatus === permissionStatus);
    if (!preview) await archive(dir, data);
  }
  const key = digest([data.snapshot, operation, permissionStatus, from, entity]);
  let start = 0;
  if (cursor != null) {
    if (preview || typeof cursor !== 'string' || !/^[a-f0-9]{64}:\d{1,5}$/.test(cursor) ||
        cursor.split(':')[0] !== key || (start = Number(cursor.split(':')[1])) >= results.length)
      throw new Error('Cursor expired or does not match this query.');
  }
  const rows = results.slice(start, start + (preview ? Math.min(limit, 5) : limit)).map(row => ({ ...row }));
  const next = start + rows.length;
  return { preview, operation, organisation, snapshot: data.snapshot, importedAt: data.importedAt,
    ...(operation === 'brownfield_changes' ? { from, to } : {}),
    source, attribution: 'Planning Data England. © Crown copyright and database right 2026',
    licence: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    note: 'Absence in an import does not establish legal removal.', count: results.length,
    nextCursor: !preview && next < results.length ? key + ':' + next : null, rows,
    ...(!preview && ['core', 'enterprise'].includes(tier) ? { csv: csv(rows) } : {}) };
}
module.exports = { sample, guide, run };
