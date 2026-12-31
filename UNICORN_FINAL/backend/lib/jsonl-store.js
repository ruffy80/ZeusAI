'use strict';

/**
 * jsonl-store.js — WP-105 shared JSONL I/O helpers (JSONL-STORE/1.0).
 *
 * Why this exists (2026-12-30 lag diagnosis, WP-105):
 *   The DA-QUEUE / MLL / AOW distribution loops re-read their whole JSONL
 *   stores from byte 0 on every cycle (`fs.readFileSync` + split + JSON.parse
 *   over a growing file). That is O(file size) of blocking event-loop work per
 *   call and was measured as a secondary source of the production
 *   event_loop_lag_warn degradation (lagP95 880 ms – 6.6 s vs a 400 ms warn
 *   threshold).
 *
 * What this module provides:
 *   1. Incremental parsed cache — `readParsedCached(filePath, parserId, parseLine)`
 *      remembers the byte offset already consumed per (file, parser) pair.
 *      Later calls `stat` the file and read ONLY the bytes appended since the
 *      previous call, parsing only the new complete lines. A trailing partial
 *      line (writer mid-append) is buffered and completed by the next delta.
 *      File truncation / rotation (size shrink) or a same-size rewrite
 *      (mtime change) forces one full re-read, preserving the old
 *      "external edits are visible" semantics of a whole-file read.
 *   2. The same cache with an async front door — `readParsedCachedAsync` —
 *      using fs.promises, serialized per cache key so async and sync readers
 *      of the same (file, parser) pair never double-consume a delta.
 *   3. A serialized async append queue — `appendLineQueued(filePath, line)` —
 *      per-file promise chain over `fs.promises.appendFile`: concurrent
 *      producers keep strict call order on disk without blocking the loop.
 *      `flushAppends()` lets tests / shutdown paths await durability.
 *   4. A stat-invalidated text cache — `readTextCached` / `readTextCachedAsync`
 *      for small static inputs (launch-pack markdown, experiments JSON) that
 *      were re-read synchronously on every loop iteration.
 *
 * On-disk format is untouched: producers still append exactly one JSON
 * object per line; consumers observe the same rows in the same order.
 * Durability note: the queued append resolves only after the OS accepted the
 * write (same guarantee as appendFileSync minus the fsync neither path did).
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const PROTOCOL = 'JSONL-STORE/1.0';

// key -> { offset, mtimeMs, buffer, rows: [] }
const _parsedCaches = new Map();
// filePath -> { size, mtimeMs, text }
const _textCaches = new Map();
// filePath -> Promise (tail of the serialized append chain)
const _appendChains = new Map();
// key -> Promise (serializes async cache refreshes per cache key)
const _refreshChains = new Map();

const _stats = {
  fullReads: 0,
  deltaReads: 0,
  cacheHits: 0,
  bytesRead: 0,
  queuedAppends: 0,
};

function _key(filePath, parserId) {
  return String(filePath) + '::' + String(parserId || 'default');
}

function _newCacheEntry() {
  return { offset: 0, mtimeMs: null, bufferBytes: Buffer.alloc(0), rows: [] };
}

function _consumeChunk(entry, chunkBuf, parseLine) {
  // Work on raw bytes and decode only up to the last newline, so a UTF-8
  // multi-byte character split across two deltas is never corrupted; the
  // trailing partial line (bytes after the last \n) stays buffered.
  const data = Buffer.concat([entry.bufferBytes, chunkBuf]);
  const lastNl = data.lastIndexOf(0x0a);
  if (lastNl < 0) {
    entry.bufferBytes = data;
    return;
  }
  entry.bufferBytes = data.subarray(lastNl + 1);
  const text = data.subarray(0, lastNl).toString('utf8');
  for (const line of text.split('\n')) {
    const row = parseLine(line);
    if (row !== undefined && row !== null) entry.rows.push(row);
  }
}

function _refreshSync(filePath, parserId, parseLine) {
  const key = _key(filePath, parserId);
  let entry = _parsedCaches.get(key);
  if (!entry) {
    entry = _newCacheEntry();
    _parsedCaches.set(key, entry);
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (_) {
    // Missing file == empty store (preserves previous existsSync semantics).
    entry.offset = 0;
    entry.mtimeMs = null;
    entry.bufferBytes = Buffer.alloc(0);
    entry.rows = [];
    return entry;
  }
  const size = stat.size;
  if (size === entry.offset && entry.mtimeMs === stat.mtimeMs && entry.offset > 0) {
    _stats.cacheHits += 1;
    return entry;
  }
  if (size < entry.offset || (size === entry.offset && entry.mtimeMs !== null && entry.mtimeMs !== stat.mtimeMs)) {
    // Truncated / rotated / rewritten in place: one full re-read.
    entry.offset = 0;
    entry.bufferBytes = Buffer.alloc(0);
    entry.rows = [];
  }
  if (size > entry.offset) {
    const start = entry.offset;
    const len = size - start;
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(filePath, 'r');
    try {
      fs.readSync(fd, buf, 0, len, start);
    } finally {
      fs.closeSync(fd);
    }
    _stats.bytesRead += len;
    if (start === 0) _stats.fullReads += 1;
    else _stats.deltaReads += 1;
    entry.offset = size;
    _consumeChunk(entry, buf, parseLine);
  }
  entry.mtimeMs = stat.mtimeMs;
  return entry;
}

async function _refreshAsync(filePath, parserId, parseLine) {
  const key = _key(filePath, parserId);
  let entry = _parsedCaches.get(key);
  if (!entry) {
    entry = _newCacheEntry();
    _parsedCaches.set(key, entry);
  }
  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch (_) {
    entry.offset = 0;
    entry.mtimeMs = null;
    entry.bufferBytes = Buffer.alloc(0);
    entry.rows = [];
    return entry;
  }
  const size = stat.size;
  if (size === entry.offset && entry.mtimeMs === stat.mtimeMs && entry.offset > 0) {
    _stats.cacheHits += 1;
    return entry;
  }
  if (size < entry.offset || (size === entry.offset && entry.mtimeMs !== null && entry.mtimeMs !== stat.mtimeMs)) {
    entry.offset = 0;
    entry.bufferBytes = Buffer.alloc(0);
    entry.rows = [];
  }
  if (size > entry.offset) {
    const start = entry.offset;
    const len = size - start;
    const fh = await fsp.open(filePath, 'r');
    try {
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, start);
      _stats.bytesRead += len;
      if (start === 0) _stats.fullReads += 1;
      else _stats.deltaReads += 1;
      entry.offset = size;
      _consumeChunk(entry, buf, parseLine);
    } finally {
      await fh.close();
    }
  }
  entry.mtimeMs = stat.mtimeMs;
  return entry;
}

/**
 * Sync incremental read. Returns a shallow copy of the parsed rows so caller
 * mutation cannot corrupt the cache. Cost after the first call is
 * O(bytes appended since the previous call), not O(file size).
 * parseLine(line) must return the row to keep, or undefined to skip the line.
 */
function readParsedCached(filePath, parserId, parseLine) {
  const entry = _refreshSync(filePath, parserId, parseLine);
  return entry.rows.slice();
}

/** Async incremental read; serialized per (file, parser) cache key. */
function readParsedCachedAsync(filePath, parserId, parseLine) {
  const key = _key(filePath, parserId);
  const prev = _refreshChains.get(key) || Promise.resolve();
  const next = prev.then(() => _refreshAsync(filePath, parserId, parseLine))
    .then((entry) => entry.rows.slice());
  // Keep the chain alive without leaking rejections into later refreshes.
  _refreshChains.set(key, next.catch(() => {}));
  return next;
}

/**
 * Serialized async append. Calls for the same file land on disk in exact
 * call order; different files proceed in parallel. Resolves after this
 * line's append completed. Never throws into the chain tail.
 */
function appendLineQueued(filePath, line) {
  const fp = String(filePath);
  const prev = _appendChains.get(fp) || Promise.resolve();
  const next = prev.then(async () => {
    await fsp.mkdir(path.dirname(fp), { recursive: true });
    await fsp.appendFile(fp, line, 'utf8');
    _stats.queuedAppends += 1;
  });
  _appendChains.set(fp, next.catch(() => {}));
  return next;
}

/** Awaits every queued append (for one file, or all files when omitted). */
async function flushAppends(filePath) {
  if (filePath) {
    const tail = _appendChains.get(String(filePath));
    if (tail) await tail;
    return;
  }
  await Promise.all(Array.from(_appendChains.values()));
}

/** Stat-invalidated whole-text cache for small static files (sync). */
function readTextCached(filePath) {
  const fp = String(filePath);
  let stat;
  try {
    stat = fs.statSync(fp);
  } catch (_) {
    _textCaches.delete(fp);
    return null;
  }
  const hit = _textCaches.get(fp);
  if (hit && hit.size === stat.size && hit.mtimeMs === stat.mtimeMs) {
    _stats.cacheHits += 1;
    return hit.text;
  }
  const text = fs.readFileSync(fp, 'utf8');
  _stats.bytesRead += stat.size;
  _stats.fullReads += 1;
  _textCaches.set(fp, { size: stat.size, mtimeMs: stat.mtimeMs, text });
  return text;
}

/** Stat-invalidated whole-text cache for small static files (async). */
async function readTextCachedAsync(filePath) {
  const fp = String(filePath);
  let stat;
  try {
    stat = await fsp.stat(fp);
  } catch (_) {
    _textCaches.delete(fp);
    return null;
  }
  const hit = _textCaches.get(fp);
  if (hit && hit.size === stat.size && hit.mtimeMs === stat.mtimeMs) {
    _stats.cacheHits += 1;
    return hit.text;
  }
  const text = await fsp.readFile(fp, 'utf8');
  _stats.bytesRead += stat.size;
  _stats.fullReads += 1;
  _textCaches.set(fp, { size: stat.size, mtimeMs: stat.mtimeMs, text });
  return text;
}

/** Drops every cache (used after an in-process rewrite of a store file). */
function invalidate(filePath) {
  const fp = String(filePath);
  for (const key of Array.from(_parsedCaches.keys())) {
    if (key.startsWith(fp + '::')) _parsedCaches.delete(key);
  }
  _textCaches.delete(fp);
}

function cacheStats() {
  return {
    protocol: PROTOCOL,
    parsedCaches: _parsedCaches.size,
    textCaches: _textCaches.size,
    ..._stats,
  };
}

function _resetForTests() {
  _parsedCaches.clear();
  _textCaches.clear();
  _appendChains.clear();
  _refreshChains.clear();
  _stats.fullReads = 0;
  _stats.deltaReads = 0;
  _stats.cacheHits = 0;
  _stats.bytesRead = 0;
  _stats.queuedAppends = 0;
}

module.exports = {
  PROTOCOL,
  readParsedCached,
  readParsedCachedAsync,
  appendLineQueued,
  flushAppends,
  readTextCached,
  readTextCachedAsync,
  invalidate,
  cacheStats,
  _resetForTests,
};
