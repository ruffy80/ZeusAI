// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// FutureCompatibilityBridge — deterministic runtime, schema & protocol compatibility checker
'use strict';

const Module = require('module');

const DEFAULT_ENGINES_RANGE = '>=22 <26';
const DEFAULT_BUILTINS = Object.freeze([
  'crypto',
  'http',
  'https',
  'fs',
  'path',
  'zlib',
  'worker_threads',
]);

function parseSemver(input) {
  const raw = String(input || '').trim().replace(/^v/i, '');
  const match = raw.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: match[2] !== undefined ? Number(match[2]) : 0,
    patch: match[3] !== undefined ? Number(match[3]) : 0,
    prerelease: match[4] || null,
    raw,
  };
}

function compareSemver(a, b) {
  const pa = typeof a === 'string' ? parseSemver(a) : a;
  const pb = typeof b === 'string' ? parseSemver(b) : b;
  if (!pa || !pb) return null;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && pb.prerelease) return pa.prerelease.localeCompare(pb.prerelease);
  return 0;
}

function satisfiesComparator(ver, token) {
  const trimmed = String(token || '').trim();
  if (!trimmed || trimmed === '*') return true;

  const opMatch = trimmed.match(/^(>=|<=|>|<|=|\^|~)?\s*(.+)$/);
  if (!opMatch) return false;
  const op = opMatch[1] || '=';
  const target = parseSemver(opMatch[2]);
  if (!target) return false;

  const cmp = compareSemver(ver, target);
  if (cmp === null) return false;

  if (op === '>=') return cmp >= 0;
  if (op === '>') return cmp > 0;
  if (op === '<=') return cmp <= 0;
  if (op === '<') return cmp < 0;
  if (op === '=') return cmp === 0;
  if (op === '^') {
    if (cmp < 0) return false;
    if (target.major > 0) return ver.major === target.major;
    if (target.minor > 0) return ver.major === 0 && ver.minor === target.minor;
    return ver.major === 0 && ver.minor === 0 && ver.patch === target.patch;
  }
  if (op === '~') {
    return cmp >= 0 && ver.major === target.major && ver.minor === target.minor;
  }
  return false;
}

function checkRange(version, range) {
  const ver = parseSemver(version);
  if (!ver) return { validVersion: false, satisfies: false, range: String(range || '') };
  const rangeStr = String(range || '*').trim();
  if (!rangeStr || rangeStr === '*') return { validVersion: true, satisfies: true, range: rangeStr };

  const orClauses = rangeStr.split('||').map((part) => part.trim()).filter(Boolean);
  const satisfies = orClauses.some((clause) => {
    const tokens = clause
      .replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1')
      .split(/\s+/)
      .filter(Boolean);
    return tokens.every((tok) => satisfiesComparator(ver, tok));
  });

  return { validVersion: true, satisfies, range: rangeStr };
}

function normalizeSchemaFields(schema) {
  if (!schema || typeof schema !== 'object') return {};
  const source = (schema.fields && typeof schema.fields === 'object' && !Array.isArray(schema.fields))
    ? schema.fields
    : Object.fromEntries(
      Object.entries(schema).filter(([k]) => k !== 'endpoints' && k !== 'version')
    );
  const out = {};
  for (const [key, spec] of Object.entries(source)) {
    if (typeof spec === 'string') {
      out[key] = { type: spec, required: false };
    } else if (spec && typeof spec === 'object') {
      out[key] = {
        type: String(spec.type || 'any'),
        required: Boolean(spec.required),
      };
    } else {
      out[key] = { type: typeof spec, required: false };
    }
  }
  return out;
}

function normalizeEndpoints(schema) {
  if (!schema || !Array.isArray(schema.endpoints)) return [];
  return schema.endpoints.map((ep) => String(ep || '').trim()).filter(Boolean);
}

function parseProtocolVersion(token) {
  const s = String(token || '').trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return {
      prefix: 'date',
      key: Number(`${iso[1]}${iso[2]}${iso[3]}`),
      raw: s,
    };
  }
  const named = s.match(/^([A-Za-z0-9._-]+)\/v?(\d+(?:\.\d+){0,2})$/);
  if (named) {
    const ver = parseSemver(named[2]);
    return {
      prefix: named[1],
      ver,
      raw: s,
    };
  }
  const sem = parseSemver(s);
  if (sem) return { prefix: 'semver', ver: sem, raw: s };
  return { prefix: 'literal', raw: s };
}

function compareProtocolTokens(a, b) {
  const pa = parseProtocolVersion(a);
  const pb = parseProtocolVersion(b);
  if (!pa || !pb) return 0;
  if (pa.prefix === 'date' && pb.prefix === 'date') return pa.key - pb.key;
  if (pa.ver && pb.ver && pa.prefix === pb.prefix) return compareSemver(pa.ver, pb.ver) || 0;
  return String(a).localeCompare(String(b));
}

class FutureCompatibilityBridge {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 60000;
    this.name = 'FutureCompatibilityBridge';
    this.builtAt = new Date().toISOString();
    this.futureReady = true;
  }

  checkRuntimeCompatibility({
    nodeVersion = process.version,
    enginesRange = DEFAULT_ENGINES_RANGE,
    requiredBuiltins = DEFAULT_BUILTINS,
  } = {}) {
    const parsedVersion = parseSemver(nodeVersion);
    const rangeCheck = checkRange(nodeVersion, enginesRange);
    const builtinSet = new Set(Array.isArray(Module.builtinModules) ? Module.builtinModules : []);
    const builtinsToCheck = Array.isArray(requiredBuiltins) ? requiredBuiltins : DEFAULT_BUILTINS;
    const missingBuiltins = [];

    for (const modName of builtinsToCheck) {
      const clean = String(modName || '').replace(/^node:/, '').trim();
      if (!clean) continue;
      if (!builtinSet.has(clean) && !builtinSet.has(`node:${clean}`)) {
        missingBuiltins.push(clean);
      }
    }

    const recommendations = [];
    if (!rangeCheck.validVersion) {
      recommendations.push(`Unable to parse Node runtime version "${nodeVersion}".`);
    } else if (!rangeCheck.satisfies) {
      recommendations.push(`Upgrade or pin Node runtime to satisfy "${enginesRange}" (found ${nodeVersion}).`);
    }
    if (missingBuiltins.length > 0) {
      recommendations.push(`Missing required Node builtins: ${missingBuiltins.join(', ')}.`);
    }

    return {
      ok: rangeCheck.satisfies && missingBuiltins.length === 0,
      nodeVersion: String(nodeVersion),
      parsedVersion,
      enginesRange: String(enginesRange),
      satisfiesEngines: rangeCheck.satisfies,
      builtinsChecked: builtinsToCheck.length,
      missingBuiltins,
      recommendations,
    };
  }

  checkApiSchemaDiff(oldSchema = {}, newSchema = {}) {
    const oldFields = normalizeSchemaFields(oldSchema);
    const newFields = normalizeSchemaFields(newSchema);
    const oldEndpoints = new Set(normalizeEndpoints(oldSchema));
    const newEndpoints = new Set(normalizeEndpoints(newSchema));

    const breakingChanges = [];
    const additiveChanges = [];

    for (const [field, oldSpec] of Object.entries(oldFields)) {
      if (!(field in newFields)) {
        breakingChanges.push({
          kind: oldSpec.required ? 'removed_required_field' : 'removed_field',
          field,
          previous: oldSpec,
        });
        continue;
      }
      const nextSpec = newFields[field];
      if (oldSpec.type !== nextSpec.type) {
        breakingChanges.push({
          kind: 'type_change',
          field,
          previousType: oldSpec.type,
          nextType: nextSpec.type,
        });
      }
      if (!oldSpec.required && nextSpec.required) {
        breakingChanges.push({
          kind: 'newly_required_field',
          field,
        });
      }
    }

    for (const [field, nextSpec] of Object.entries(newFields)) {
      if (!(field in oldFields)) {
        if (nextSpec.required) {
          breakingChanges.push({
            kind: 'added_required_field',
            field,
            next: nextSpec,
          });
        } else {
          additiveChanges.push({
            kind: 'added_optional_field',
            field,
            next: nextSpec,
          });
        }
      }
    }

    for (const ep of oldEndpoints) {
      if (!newEndpoints.has(ep)) {
        breakingChanges.push({ kind: 'removed_endpoint', endpoint: ep });
      }
    }
    for (const ep of newEndpoints) {
      if (!oldEndpoints.has(ep)) {
        additiveChanges.push({ kind: 'added_endpoint', endpoint: ep });
      }
    }

    const breakingCount = breakingChanges.length;
    const additiveCount = additiveChanges.length;
    return {
      ok: true,
      compatible: breakingCount === 0,
      breakingCount,
      additiveCount,
      breakingChanges,
      additiveChanges,
      suggestedBump: breakingCount > 0 ? 'major' : additiveCount > 0 ? 'minor' : 'patch',
    };
  }

  checkProtocolNegotiation(clientVersions = [], serverVersions = []) {
    const clientList = Array.isArray(clientVersions) ? clientVersions.map((v) => String(v || '').trim()).filter(Boolean) : [];
    const serverList = Array.isArray(serverVersions) ? serverVersions.map((v) => String(v || '').trim()).filter(Boolean) : [];
    const serverSet = new Set(serverList);
    const matches = clientList.filter((v) => serverSet.has(v));

    if (matches.length === 0) {
      return {
        ok: false,
        negotiated: null,
        clientVersions: clientList,
        serverVersions: serverList,
        reason: 'no_common_version',
      };
    }

    const sorted = [...new Set(matches)].sort((a, b) => compareProtocolTokens(b, a));
    return {
      ok: true,
      negotiated: sorted[0],
      commonVersions: sorted,
      clientVersions: clientList,
      serverVersions: serverList,
      reason: 'highest_common_version',
    };
  }

  async process(input) {
    let mode = 'runtime-check';
    let result;

    if (input && typeof input === 'object') {
      if (input.action === 'schema-diff' || (input.oldSchema && input.newSchema)) {
        mode = 'schema-diff';
        result = this.checkApiSchemaDiff(input.oldSchema, input.newSchema);
      } else if (input.action === 'negotiate' || (input.clientVersions && input.serverVersions)) {
        mode = 'protocol-negotiation';
        result = this.checkProtocolNegotiation(input.clientVersions, input.serverVersions);
      } else {
        result = this.checkRuntimeCompatibility(input);
      }
    } else {
      result = this.checkRuntimeCompatibility();
    }

    const cacheKey = `${mode}:${process.version}`;
    this.cache.set(cacheKey, { at: Date.now(), result });
    if (this.cache.size > 64) {
      const oldest = this.cache.keys().next().value;
      this.cache.delete(oldest);
    }

    return {
      status: 'operational',
      component: this.name,
      futureReady: true,
      mode,
      input,
      result,
    };
  }

  getStatus() {
    return {
      ok: true,
      name: this.name,
      builtAt: this.builtAt,
      futureReady: this.futureReady,
      runtimeNode: process.version,
      cacheSize: this.cache.size,
      cacheTTL: this.cacheTTL,
      capabilities: ['runtime-semver-check', 'api-schema-diff', 'protocol-negotiation'],
    };
  }
}

module.exports = new FutureCompatibilityBridge();
