'use strict';

// Use identities, not basename guesses: a file, an alias and a manual
// registration may all refer to the same singleton in this Node process.
const coverage = require('../modules/iak/module-coverage');
const { discoverModules } = require('../modules/orchestrator/discovery');

function dependenciesReady(kernel, name, visiting = new Set(), complete = new Set()) {
  if (complete.has(name)) return true;
  const entry = kernel.registry.get(name);
  if (!entry || kernel.quarantine.has(name) || visiting.has(name)) return false;
  visiting.add(name);
  for (const id of entry.dependsOn || []) {
    const dep = kernel.registry.get(id);
    if (!dep || dep.healthy !== true || dep.checking || dep.recovering || dep.starting
        || dep.startError || (dep.statusFn && !dep.lastSeen)
        || !dependenciesReady(kernel, id, visiting, complete)) return false;
  }
  visiting.delete(name);
  complete.add(name);
  return true;
}

// The manifest graph governs lifecycle dependencies. Ordinary require()
// edges can be lazy or cyclic and must never implicitly authorize a start.
let cached;
function links() {
  const sheet = coverage.sheet();
  if (cached && cached.sheet === sheet) return cached;
  const byName = new Map(sheet.entries.map(e => [e.name, e]));
  const byAbs = new Map(sheet.entries.map(e => [e.abs, e]));
  const manifests = new Map();
  for (const m of discoverModules([sheet.modulesDir])) {
    const row = byAbs.get(m.indexFile);
    if (row) manifests.set(m.name, { row, dependencies: m.dependencies });
  }
  const graph = new Map();
  for (const { row, dependencies } of manifests.values()) {
    graph.set(row.name, dependencies.map(id => manifests.get(id)?.row.name || byName.get(id)?.name || id));
  }
  cached = { sheet, byName, byAbs, graph };
  return cached;
}

function ownersByInstance(kernel) {
  const owners = new Map();
  for (const [name, entry] of kernel.registry) {
    if (entry.instance && !owners.has(entry.instance)) owners.set(entry.instance, name);
  }
  return owners;
}

function ownerOf(row, owners, cache) {
  const mod = row && cache[row.abs];
  if (!mod?.loaded) return undefined;
  const value = mod.exports;
  return owners.get(value) || owners.get(Object.getOwnPropertyDescriptor(value || {}, 'default')?.value)
    || owners.get(Object.getOwnPropertyDescriptor(value || {}, 'instance')?.value);
}

// Resolve after the complete discovery pass so even a later registration
// under an existing, differently spelled name satisfies the same dependency.
function bindDependencies(kernel) {
  const { graph, byName } = links();
  const owners = ownersByInstance(kernel);
  let changed = false;
  for (const [key, ids] of graph) {
    const owner = ownerOf(byName.get(key), owners, require.cache);
    const entry = kernel.registry.get(owner);
    if (!entry) continue;
    const required = new Set(entry.explicitDependencies || entry.dependsOn || []);
    for (const id of ids) {
      const row = byName.get(id);
      const registered = ownerOf(row, owners, require.cache);
      if (registered) required.add(registered);
      else if (!row || row.readError || row.aliasOk === false || row.kind === 'runtime') required.add(id);
      // An existing library or lazy capability is not a background service.
    }
    const deps = [...required];
    if (JSON.stringify(deps) !== JSON.stringify(entry.dependsOn)) {
      if (!entry.explicitDependencies) entry.explicitDependencies = entry.dependsOn || [];
      entry.dependsOn = deps;
      entry.depsReady = dependenciesReady(kernel, owner);
      if (!entry.depsReady) entry.live = false;
      changed = true;
    }
  }
  if (changed) kernel._recomputeBootOrder();
}

// Never import a business module, invoke a getter or run a status probe here.
function inventory(kernel, cache = require.cache) {
  const { sheet, graph, byAbs, byName } = links();
  const owners = ownersByInstance(kernel);
  const errors = new Set((kernel.discovery?.loadErrors?.() || []).map(e => e.file));
  const counts = {};
  const rows = [];
  let observedEdges = 0;
  let declaredEdges = 0;
  const missing = [];
  for (const row of sheet.entries) {
    const mod = cache[row.abs];
    const owner = ownerOf(row, owners, cache);
    const entry = kernel.registry.get(owner);
    const declared = graph.get(row.name) || [];
    const observed = [...new Set((mod?.children || []).map(m => byAbs.get(m.filename)?.name).filter(Boolean))];
    for (const id of declared) if (!byName.has(id)) missing.push({ module: row.name, dependency: id });
    declaredEdges += declared.length;
    observedEdges += observed.length;
    let state;
    if (row.readError || row.aliasOk === false || (!mod?.loaded && errors.has(row.file))) state = 'unavailable';
    else if (!mod?.loaded) state = 'not_loaded';
    else if (!entry) state = 'loaded';
    else if (kernel.quarantine.has(owner)) state = 'quarantined';
    else if (!dependenciesReady(kernel, owner)) state = 'waiting';
    else if (entry.startError) state = 'degraded';
    else if (entry.checking || entry.recovering || entry.starting) state = 'pending';
    else if (entry.healthy === false) state = 'degraded';
    else if (!entry.lastSeen || !entry.statusFn || !entry.lastStatus) state = 'unverified';
    else state = 'probe_passed';
    counts[state] = (counts[state] || 0) + 1;
    const status = entry?.lastStatus;
    const running = status?.running ?? status?.timerActive ?? status?.started;
    rows.push({ file: row.file, kind: row.kind, owner: owner || null, state,
      running: typeof running === 'boolean' ? running : null, declared, observed });
  }
  const summary = { files: rows.length, counts, declaredEdges, observedEdges,
    missingDependencies: missing.length, manifests: graph.size, registeredInstances: owners.size };
  return { summary, missing, rows };
}

module.exports = { dependenciesReady, bindDependencies, inventory, ownersByInstance };
