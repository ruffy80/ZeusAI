// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Trustless Global Collaboration Fabric — Deterministic quorum tallying engine.
// Upgraded: removed Math.random() fabricated votes and fake 'reached' default.
const crypto = require('crypto');

function tallyVotes(participants = [], ballots = {}, quorum = 0.66) {
  const unique = Array.from(new Set((Array.isArray(participants) ? participants : []).map(String).filter(Boolean)));
  const q = Number.isFinite(quorum) && quorum > 0 && quorum <= 1 ? quorum : 0.66;
  const votes = [];
  let yes = 0;
  let no = 0;
  let abstain = 0;
  let missing = 0;

  for (const p of unique) {
    const raw = ballots && typeof ballots === 'object' ? ballots[p] : undefined;
    const v = raw ? String(raw).toLowerCase() : null;
    if (v === 'yes' || v === 'approve' || v === 'approved') {
      yes += 1;
      votes.push({ participant: p, vote: 'yes' });
    } else if (v === 'no' || v === 'reject' || v === 'rejected') {
      no += 1;
      votes.push({ participant: p, vote: 'no' });
    } else if (v === 'abstain') {
      abstain += 1;
      votes.push({ participant: p, vote: 'abstain' });
    } else {
      missing += 1;
      votes.push({ participant: p, vote: 'missing' });
    }
  }

  const total = unique.length;
  const yesRatio = total > 0 ? yes / total : 0;
  const noRatio = total > 0 ? no / total : 0;
  let consensus = 'pending_ballots';
  if (total === 0) consensus = 'no_participants';
  else if (yesRatio >= q) consensus = 'reached';
  else if (noRatio > 1 - q || missing === 0) consensus = 'not_reached';

  return {
    consensus,
    quorum: q,
    counts: { total, yes, no, abstain, missing },
    yesRatio: Number(yesRatio.toFixed(4)),
    votes,
  };
}

module.exports = {
  id: 'global-collab-fabric',
  name: 'Trustless Global Collaboration Fabric',
  description: 'Deterministic quorum tallying and multi-participant decision tracking (zero simulated random votes).',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('collab', this.collaborate.bind(this));
    return { registered: true };
  },
  tallyVotes,
  async collaborate(participants, goal, opts = {}) {
    const tally = tallyVotes(participants, opts.ballots || {}, opts.quorum !== undefined ? opts.quorum : 0.66);
    const id = 'collab-' + crypto.createHash('sha256').update(JSON.stringify({ participants, goal, ts: opts.timestamp || Date.now() })).digest('hex').slice(0, 16);
    const entry = {
      id,
      participants: Array.isArray(participants) ? participants : [],
      goal: String(goal || ''),
      ...tally,
      details: tally.consensus === 'pending_ballots'
        ? 'Awaiting explicit participant ballots; no votes were fabricated.'
        : `Deterministic tally complete (${tally.counts.yes}/${tally.counts.total} yes, quorum=${tally.quorum}).`,
      simulatedVotes: false,
      timestamp: opts.timestamp || Date.now(),
    };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('collab', entry);
      } catch (_) {}
    }
    return entry;
  },
};
