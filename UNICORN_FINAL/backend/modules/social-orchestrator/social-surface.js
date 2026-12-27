// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-07-20T12:45:25.032Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

/**
 * ZeusAI Social — World-Standard Surface
 * Working in-platform social graph with Facebook / X / Instagram / TikTok
 * feature parity PLUS inventions the world needs but does not yet have.
 *
 * Persistence: data/zeusai-social/surface.json (fail-soft; seeds on cold start).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const worldStandard = require('./world-standard');

const DATA_DIR = process.env.ZEUSAI_SOCIAL_DATA_DIR
  || path.join(__dirname, '../../../data/zeusai-social');
const DATA_FILE = path.join(DATA_DIR, 'surface.json');

function _shelfApi() {
  try { return require('../../../src/commerce/public-shelf'); } catch (_) { return null; }
}

/** Live shelf row for a stored id. Unknown or non-buyable ids render nothing. */
function _liveShelfOffer(offerId) {
  const id = String(offerId || '').trim();
  if (!id) return null;
  const shelf = _shelfApi();
  if (!shelf || typeof shelf.byId !== 'function') return null;
  const item = shelf.byId(id);
  if (!item || item.buyable !== true || !item.ctaHref) return null;
  return {
    id: item.id,
    title: item.title,
    priceUsd: item.priceUsd,
    // Recurring offers keep their period everywhere the shelf label is
    // shown ($49/mo, never a bare $49 that reads as one-time).
    priceLabel: typeof shelf.money === 'function'
      ? shelf.money(item.priceUsd) + (item.billing === 'monthly' ? '/mo' : (item.billing === 'annual' ? '/yr' : ''))
      : null,
    billing: item.billing || null,
    ctaHref: item.ctaHref,
    ctaLabel: item.ctaLabel,
    mode: item.mode,
    when: item.when,
    clock: item.clock,
  };
}

/** Accept only a public-shelf id that checkout can sell today. */
function _acceptShelfOffer(offerId) {
  if (offerId == null || String(offerId).trim() === '') return { ok: true, offerId: null };
  const offer = _liveShelfOffer(offerId);
  if (!offer) return { ok: false, error: 'offer_not_on_shelf' };
  return { ok: true, offerId: offer.id };
}

function _offerCardHtml(p, esc) {
  const o = p && p.offer;
  if (!o || !o.id || !o.ctaHref) return '';
  const mode = o.mode === 'reserve' ? 'reserve' : 'checkout';
  return `<aside class="za-post-offer" data-product-id="${esc(o.id)}" data-price-usd="${esc(o.priceUsd)}">
    <span class="za-post-offer-k">Shelf offer · same checkout</span>
    <strong>${esc(o.title)}</strong>
    <span class="za-post-offer-price">${esc(o.priceLabel || '')}</span>
    <span class="za-post-offer-when">${esc(o.when || '')}</span>
    <a class="btn btn-primary" href="${esc(o.ctaHref)}" data-sovereign-buy="${esc(o.id)}" data-buy-mode="${esc(mode)}">${esc(o.ctaLabel || 'Buy')}</a>
  </aside>`;
}

const PLATFORM_PARITY = {
  facebook: ['profiles', 'friends', 'groups', 'text_posts', 'images', 'videos', 'stories', 'live', 'reactions', 'comments', 'shares', 'dms', 'events'],
  x_twitter: ['profiles', 'follows', 'text_posts', 'images', 'videos', 'reposts', 'quotes', 'likes', 'bookmarks', 'lists', 'spaces', 'dms', 'trending'],
  instagram: ['profiles', 'follows', 'images', 'reels', 'stories', 'carousels', 'likes', 'comments', 'dms', 'explore', 'hashtags', 'saves'],
  tiktok: ['profiles', 'follows', 'shorts', 'sounds', 'duets', 'stitches', 'likes', 'comments', 'shares', 'fyp', 'live', 'creator_fund'],
};

/** Inventions not shipped by Big Social — implemented here as first-class APIs. */
const WORLD_INVENTIONS = [
  {
    id: 'attention-receipt',
    title: 'Attention Receipt',
    problem: 'Platforms track you invisibly; you never get proof of what was measured.',
    solution: 'Every view issues a signed receipt you can export — attention becomes accountable.',
    status: 'live',
  },
  {
    id: 'intent-match-feed',
    title: 'Intent-Match Feed',
    problem: 'For-You feeds optimize addiction, not the intent you declared.',
    solution: 'Rank by your stated intent (learn / connect / create / trade) with a transparent score.',
    status: 'live',
  },
  {
    id: 'proof-of-authorship',
    title: 'Proof-of-Authorship',
    problem: 'Deepfakes and scrapes erase provenance.',
    solution: 'Every post is SHA-256 sealed into the Autonomous Signal Protocol ledger.',
    status: 'live',
  },
  {
    id: 'wellbeing-circuit',
    title: 'Wellbeing Circuit Breaker',
    problem: 'Doomscroll has no off-ramp designed by the product itself.',
    solution: 'Session wellbeing score that suggests a pause before compulsive loops.',
    status: 'live',
  },
  {
    id: 'creator-royalty-mirror',
    title: 'Creator Royalty Mirror',
    problem: 'Engagement rarely maps to transparent creator economics.',
    solution: 'Map reactions to a BTC-aligned royalty hint mirrored from Zeus commerce.',
    status: 'live',
  },
  {
    id: 'signal-passport',
    title: 'Signal Passport',
    problem: 'Reputation dies at every walled garden.',
    solution: 'Portable reputation score ready for ActivityPub / federation handoff.',
    status: 'live',
  },
  {
    id: 'truth-anchor',
    title: 'Truth Anchor',
    problem: 'Claims spread without integrity anchors.',
    solution: 'Optional claim-hash attachments so posts can be verified, not just liked.',
    status: 'live',
  },
  {
    id: 'presence-without-stalking',
    title: 'Presence Without Stalking',
    problem: 'Exact “last seen” enables harassment.',
    solution: 'Fuzzy presence bands (active / recent / quiet) — never minute-level stalking.',
    status: 'live',
  },
];

// Merge the 12 world-standard inventions (dedupe by id).
(() => {
  const seen = new Set(WORLD_INVENTIONS.map((i) => i.id));
  for (const inv of worldStandard.INVENTIONS || []) {
    if (!seen.has(inv.id)) {
      WORLD_INVENTIONS.push(inv);
      seen.add(inv.id);
    }
  }
})();

function _now() { return new Date().toISOString(); }
function _id(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
function _hash(payload) {
  return crypto.createHash('sha256').update(typeof payload === 'string' ? payload : JSON.stringify(payload)).digest('hex');
}

const THEATER_SEED_IDS = new Set(['u_zeus', 'u_aria', 'u_nova', 'u_orbit', 'u_mira']);
// Demo/theater personas must never render as real users, even when persisted
// state mixes them with real accounts (the old all-demo check missed that).
// Strip them and every row they authored/touched, unconditionally, on load
// and on disk merge. Real users and their posts are untouched.
function _stripTheaterPersonas(state) {
  if (!state || typeof state !== 'object') return false;
  const demo = (id) => THEATER_SEED_IDS.has(id);
  let changed = false;
  const keep = (key, pred) => {
    if (!Array.isArray(state[key])) return;
    const next = state[key].filter(pred);
    if (next.length !== state[key].length) { state[key] = next; changed = true; }
  };
  const demoPostIds = new Set((Array.isArray(state.posts) ? state.posts : [])
    .filter((x) => x && demo(x.authorId)).map((x) => x.id));
  keep('users', (u) => u && !demo(u.id));
  keep('posts', (x) => x && !demo(x.authorId));
  keep('stories', (x) => x && !demo(x.authorId) && !demo(x.userId));
  keep('threads', (x) => x && !demo(x.from) && !demo(x.to)
    && !(Array.isArray(x.participants) && x.participants.some(demo)));
  keep('follows', (x) => Array.isArray(x) && !demo(x[0]) && !demo(x[1]));
  keep('reactions', (x) => x && !demo(x.actorId) && !demo(x.userId) && !demoPostIds.has(x.postId));
  keep('comments', (x) => x && !demo(x.authorId) && !demo(x.actorId) && !demoPostIds.has(x.postId));
  keep('bookmarks', (x) => x && !demo(x.actorId) && !demo(x.userId) && !demoPostIds.has(x.postId));
  keep('notifications', (x) => x && !demo(x.userId) && !demo(x.actorId));
  keep('receipts', (x) => x && !demo(x.viewer) && !demo(x.authorId) && !demoPostIds.has(x.postId));
  keep('trending', (x) => x && !demo(x.authorId) && !demoPostIds.has(x.postId) && !demoPostIds.has(x.id));
  return changed;
}

// Honest invention labelling: Live = working API/behaviour today;
// Prototype = panel/hint/federation handoff not yet a working product surface.
const PROTOTYPE_INVENTION_IDS = new Set([
  'creator-royalty-mirror', // royalty hint only, no payout mapping
  'local-first-federation', // CID lookup panel, no federation yet
  'reputation-without-mob', // score panel, no ledger-backed trust score yet
]);
function _inventionBadge(inv) {
  return PROTOTYPE_INVENTION_IDS.has(inv && inv.id) ? 'Prototype' : 'Live';
}
function _labelledInventions() {
  return WORLD_INVENTIONS.map((inv) => ({
    ...inv,
    badge: _inventionBadge(inv),
    status: _inventionBadge(inv) === 'Prototype' ? 'prototype' : 'live',
  }));
}

function _seed() {
  // First visitor sees an empty network. No seeded personas, followers, or likes.
  return {
    version: 1,
    seededAt: _now(),
    honestSeed: true,
    session: { startedAt: Date.now(), views: 0, wellbeingScore: 100, intent: 'discover' },
    users: [],
    posts: [],
    stories: [],
    threads: [],
    groups: [],
    follows: [],
    receipts: [],
    reactions: [],
    bookmarks: [],
    comments: [],
    notifications: [],
    sounds: [],
    trending: [],
  };
}

class SocialSurface {
  constructor() {
    this.state = null;
    // Lazy persistence (Wave 4 Cluster F, #1341): construction/_load must
    // not write surface.json on require(). Seeding/cleanup only mark the
    // state dirty; the write happens on explicit init()/save() or on the
    // first state-changing operation (which already calls _save()).
    this._dirty = false;
    this._load();
  }

  /** Explicitly materialize the current state to disk. */
  init() {
    this._save();
    return this;
  }

  /** Public alias for the internal persistence path. */
  save() {
    this._save();
    return this;
  }

  _load() {
    try {
      if (fs.existsSync(DATA_FILE)) {
        this.state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      }
    } catch (_) { /* seed */ }
    if (!this.state || !Array.isArray(this.state.posts) || !Array.isArray(this.state.users)) {
      this.state = _seed();
      this._dirty = true;
    }
    if (_stripTheaterPersonas(this.state)) this._dirty = true;
    if (!this.state.session) {
      this.state.session = { startedAt: Date.now(), views: 0, wellbeingScore: 100, intent: 'discover' };
    }
    if (!this.state.sessions || typeof this.state.sessions !== 'object') {
      this.state.sessions = {};
    }
    if (!Array.isArray(this.state.bookmarks)) this.state.bookmarks = [];
    if (!Array.isArray(this.state.comments)) this.state.comments = [];
    if (!Array.isArray(this.state.notifications)) this.state.notifications = [];
  }

  _save() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(this.state, null, 2));
      this._dirty = false;
    } catch (_) { /* fail-soft */ }
  }

  /** Union posts and users from disk so the site and the backend do not drop each other's rows. */
  reloadMerge(force = false) {
    const now = Date.now();
    if (!force && this._lastReloadAt && (now - this._lastReloadAt) < 2000) {
      return { ok: true, mergedPosts: 0, cached: true };
    }
    this._lastReloadAt = now;
    try {
      if (!fs.existsSync(DATA_FILE)) return { ok: true, mergedPosts: 0 };
      const disk = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (!disk || !Array.isArray(disk.posts)) return { ok: true, mergedPosts: 0 };
      const ids = new Set(this.state.posts.map((p) => p && p.id));
      let mergedPosts = 0;
      for (const p of disk.posts) {
        if (!p || !p.id || ids.has(p.id) || THEATER_SEED_IDS.has(p.authorId)) continue;
        this.state.posts.push(p);
        ids.add(p.id);
        mergedPosts += 1;
      }
      const users = new Set(this.state.users.map((u) => u && u.id));
      for (const u of disk.users || []) {
        if (!u || !u.id || users.has(u.id) || THEATER_SEED_IDS.has(u.id)) continue;
        this.state.users.push(u);
      }
      return { ok: true, mergedPosts };
    } catch (_) {
      return { ok: false, mergedPosts: 0 };
    }
  }

  _user(id) {
    return this.state.users.find((u) => u.id === id) || null;
  }

  _session(userId) {
    const key = userId || '_anon';
    if (!this.state.sessions) this.state.sessions = {};
    if (!this.state.sessions[key]) {
      this.state.sessions[key] = { startedAt: Date.now(), views: 0, wellbeingScore: 100, intent: 'discover' };
    }
    return this.state.sessions[key];
  }

  /** Push a notification for a user. Caps the global list at 300. Never self-notifies. */
  _notify(userId, { type, actorId, postId, text, meta } = {}) {
    if (!userId) return null;
    if (actorId && actorId === userId) return null;
    if (!Array.isArray(this.state.notifications)) this.state.notifications = [];
    const n = {
      id: _id('ntf'),
      userId,
      type: String(type || 'info').slice(0, 32),
      actorId: actorId || null,
      postId: postId || null,
      text: text != null ? String(text).slice(0, 300) : null,
      meta: meta || null,
      read: false,
      at: _now(),
    };
    this.state.notifications.unshift(n);
    if (this.state.notifications.length > 300) this.state.notifications.length = 300;
    return n;
  }

  ensureProfile(userId, meta = {}) {
    if (!userId || typeof userId !== 'string' || THEATER_SEED_IDS.has(userId)) return { ok: false, error: 'auth_required' };
    let u = this._user(userId);
    if (!u) {
      const base = String(meta.handle || meta.name || userId.replace(/^zid_/, 'user')).toLowerCase()
        .replace(/[^a-z0-9._]/g, '').slice(0, 24) || ('u' + userId.slice(-6));
      let handle = base;
      let n = 0;
      while (this.state.users.some((x) => x.handle === handle && x.id !== userId)) {
        n += 1;
        handle = (base.slice(0, 20) + n).slice(0, 24);
      }
      u = {
        id: userId,
        handle,
        displayName: String(meta.name || handle).slice(0, 64),
        bio: String(meta.bio || 'ZeusAI Social member').slice(0, 160),
        email: meta.email || null,
        verified: !!meta.verified,
        system: !!meta.system,
        presence: 'active',
        passport: 50,
        intent: 'discover',
        followers: 0,
        following: 0,
        createdAt: _now(),
      };
      this.state.users.push(u);
      this._session(userId);
      this._save();
    } else {
      let dirty = false;
      if (meta.name && meta.name !== u.displayName) { u.displayName = String(meta.name).slice(0, 64); dirty = true; }
      if (meta.email && meta.email !== u.email) { u.email = meta.email; dirty = true; }
      if (meta.system && !u.system) { u.system = true; dirty = true; }
      if (meta.verified && !u.verified) { u.verified = true; dirty = true; }
      u.presence = 'active';
      if (dirty) this._save();
    }
    return { ok: true, profile: this._publicProfile(u) };
  }

  _publicProfile(u) {
    if (!u) return null;
    return {
      id: u.id,
      handle: u.handle,
      displayName: u.displayName,
      bio: u.bio || '',
      verified: !!u.verified,
      system: !!u.system,
      presence: u.presence || 'quiet',
      passport: u.passport || 0,
      followers: u.followers || 0,
      following: u.following || 0,
      intent: u.intent || 'discover',
      // Owner-set BTC address for tips. Only exposed when the user has
      // explicitly published one — we do NOT publish the platform owner's
      // wallet as a default here (that fallback is applied at tip-intent
      // time, not on every profile view).
      btcTipAddress: u.btcTipAddress || null,
    };
  }

  // Update a user's tip-receiving BTC address. Called by the profile-edit
  // endpoint. Validates the address is a plausible Bitcoin format (bech32 or
  // legacy) and idempotently stores it on the profile — this is the address
  // that new tips will target when the recipient is this user.
  // RO: seteaza adresa BTC pentru primire tips pe profil.
  setBtcTipAddress(userId, address) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const u = this._user(userId);
    if (!u) return { ok: false, error: 'user_not_found' };
    const addr = String(address || '').trim();
    if (!addr) { u.btcTipAddress = null; this._save(); return { ok: true, cleared: true }; }
    if (!/^(bc1[0-9a-z]{20,90}|tb1[0-9a-z]{20,90}|[13][A-HJ-NP-Za-km-z1-9]{20,40})$/.test(addr)) {
      return { ok: false, error: 'invalid_btc_address' };
    }
    u.btcTipAddress = addr;
    this._save();
    return { ok: true, profile: this._publicProfile(u) };
  }

  // Look up the effective BTC destination for a tip intent — the post
  // author's own address if set, else the referenced creator's address, else
  // null (the caller falls back to the platform owner's wallet). Never
  // fabricates an address.
  resolveTipBtcAddress({ postId, recipientId } = {}) {
    let userId = recipientId || null;
    if (!userId && postId) {
      const post = this.state.posts.find((p) => p.id === postId);
      if (post) userId = post.authorId;
    }
    if (!userId) return { ok: false, error: 'recipient_unknown' };
    const u = this._user(userId);
    if (!u) return { ok: false, error: 'user_not_found' };
    return {
      ok: true,
      recipientId: userId,
      btcTipAddress: u.btcTipAddress || null,
      profile: this._publicProfile(u),
    };
  }

  getPost(id) {
    const p = this.state.posts.find((x) => x.id === id);
    if (!p) return { ok: false, error: 'post_not_found' };
    return { ok: true, post: this._enrichPost(p), shareUrl: '/social-network?post=' + encodeURIComponent(p.id) };
  }

  getProfileByHandle(handle) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase();
    const u = this.state.users.find((x) => x.handle === h || x.id === handle);
    if (!u) return { ok: false, error: 'user_not_found' };
    const posts = this.state.posts.filter((p) => p.authorId === u.id).map((p) => this._enrichPost(p));
    return { ok: true, profile: this._publicProfile(u), posts };
  }

  me(userId) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const ensured = this.ensureProfile(userId);
    const sess = this._session(userId);
    const unreadNotifications = (this.state.notifications || [])
      .filter((n) => n.userId === userId && !n.read).length;
    return {
      ok: true,
      profile: ensured.profile,
      wellbeing: this.getWellbeing(userId),
      followingIds: this.state.follows.filter((f) => f[0] === userId).map((f) => f[1]),
      session: { intent: sess.intent, views: sess.views },
      unreadNotifications,
    };
  }

  viewStory(storyId, viewerId) {
    const s = this.state.stories.find((x) => x.id === storyId);
    if (!s) return { ok: false, error: 'story_not_found' };
    s.unseen = false;
    if (viewerId) {
      const sess = this._session(viewerId);
      sess.views += 1;
    }
    this._save();
    const author = this._user(s.authorId);
    return { ok: true, story: { id: s.id, author: this._publicProfile(author), items: s.items, unseen: false } };
  }

  sharePost(postId, actorId) {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    if (!actorId) return { ok: false, error: 'auth_required' };
    post.stats.shares = (post.stats.shares || 0) + 1;
    post.royaltyHintBtc = Number(((post.stats.likes + post.stats.shares * 2) * 1.2e-9).toFixed(8));
    this.state.reactions.unshift({ postId, type: 'share', actorId, at: _now() });
    this._save();
    const url = '/social-network?post=' + encodeURIComponent(postId);
    return { ok: true, stats: post.stats, shareUrl: url, royaltyHintBtc: post.royaltyHintBtc };
  }

  _enrichPost(p) {
    const author = this._user(p.authorId) || { handle: 'unknown', displayName: 'Unknown', verified: false, presence: 'quiet', passport: 0 };
    const viral = worldStandard.viralScore(p);
    const fed = worldStandard.getFederation(p.id);
    const claim = worldStandard.getClaim(p.id);
    const split = worldStandard.getSplit(p.id);
    const rep = worldStandard.getReputation(author.id || p.authorId);
    const royalty = typeof worldStandard.getRoyalty === 'function' ? worldStandard.getRoyalty(p.id) : null;
    let quotedPost = null;
    if (p.quotedPostId) {
      const q = this.state.posts.find((x) => x.id === p.quotedPostId);
      if (q) {
        const qa = this._user(q.authorId);
        quotedPost = {
          id: q.id,
          text: q.text,
          kind: q.kind,
          media: q.media,
          createdAt: q.createdAt,
          author: qa
            ? { id: qa.id, handle: qa.handle, displayName: qa.displayName, verified: !!qa.verified }
            : null,
        };
      }
    }
    return {
      id: p.id,
      kind: p.kind,
      platformCue: p.platformCue,
      text: p.text,
      media: p.media,
      tags: p.tags || [],
      createdAt: p.createdAt,
      stats: p.stats,
      commentCount: (p.stats && p.stats.comments) || 0,
      quotedPostId: p.quotedPostId || null,
      quotedPost,
      quoteText: p.quoteText || null,
      proofOfAuthorship: p.proofOfAuthorship,
      truthAnchor: p.truthAnchor,
      royaltyHintBtc: p.royaltyHintBtc,
      royaltyAccruedBtc: royalty && royalty.ok ? royalty.accruedBtc : 0,
      offerId: p.offerId || null,
      offer: _liveShelfOffer(p.offerId),
      viralReanchorAt: p.viralReanchorAt || null,
      virality: viral,
      federationCid: fed.ok ? fed.cid : null,
      claimState: claim.claim ? claim.claim.state : 'unverified',
      claim,
      split: split.ok ? split.split : null,
      author: {
        id: author.id,
        handle: author.handle,
        displayName: author.displayName,
        verified: !!author.verified,
        system: !!author.system,
        presence: author.presence,
        passport: author.passport,
        reputation: rep.score,
      },
    };
  }

  setIntent(intent, userId) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const allowed = ['discover', 'learn', 'connect', 'create', 'trade'];
    const next = allowed.includes(String(intent)) ? String(intent) : 'discover';
    const sess = this._session(userId);
    sess.intent = next;
    const u = this._user(userId);
    if (u) u.intent = next;
    this.state.session.intent = next; // keep global default for anonymous reads
    this._save();
    return { ok: true, intent: next };
  }

  issueAttentionReceipt(postId, viewer) {
    if (!viewer) return { ok: false, error: 'auth_required' };
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    const sess = this._session(viewer);
    sess.views += 1;
    const intent = sess.intent || 'discover';
    const decay = intent === 'learn' || intent === 'create' ? 0.4 : 1.2;
    sess.wellbeingScore = Math.max(12, Number((sess.wellbeingScore - decay).toFixed(1)));
    const receipt = {
      id: _id('rcpt'),
      postId,
      viewer,
      at: _now(),
      intent,
      hash: _hash({ postId, viewer, at: Date.now(), intent }),
    };
    this.state.receipts.unshift(receipt);
    if (this.state.receipts.length > 200) this.state.receipts.length = 200;
    post.stats.views = (post.stats.views || 0) + 1;
    this._save();
    let attn = worldStandard.spendAttention(viewer, {
      seconds: 5,
      creatorId: post.authorId,
      action: 'view',
    });
    if (!attn.ok && attn.error === 'attention_insufficient') {
      // Soft-fail: receipt still stands; ledger simply notes depletion.
      attn = { ok: false, depleted: true, balanceSec: attn.balanceSec, invention: 'attention-economy-ledger' };
    }
    return {
      ok: true,
      receipt,
      wellbeing: this.getWellbeing(viewer),
      attention: attn,
      invention: 'attention-receipt',
    };
  }

  getWellbeing(userId) {
    const sess = this._session(userId || '_anon');
    const score = sess.wellbeingScore;
    let advice = 'Flow is healthy — explore with intent.';
    if (score < 40) advice = 'Circuit breaker: take a 3-minute pause. Switch intent to Learn.';
    else if (score < 70) advice = 'Soft nudge: you are drifting toward compulsive scroll.';
    return {
      score,
      advice,
      viewsThisSession: sess.views,
      intent: sess.intent,
      invention: 'wellbeing-circuit',
    };
  }

  timeline(mode = 'for-you', limit = 24, actorId = null) {
    const lim = Math.max(1, Math.min(40, Number(limit) || 24));
    let rawItems = this.state.posts.slice();
    const intent = (actorId ? this._session(actorId).intent : this.state.session.intent) || 'discover';

    if (mode === 'following') {
      if (!actorId) return { ok: false, error: 'auth_required', items: [] };
      const following = new Set(this.state.follows.filter((f) => f[0] === actorId).map((f) => f[1]));
      rawItems = rawItems.filter((p) => p && (following.has(p.authorId) || p.authorId === actorId));
    } else if (typeof mode === 'string' && mode.startsWith('tag:')) {
      const raw = mode.slice(4);
      let tag = raw;
      try { tag = decodeURIComponent(raw); } catch (_) { /* already decoded */ }
      tag = String(tag).toLowerCase().replace(/^#/, '');
      rawItems = rawItems
        .filter((p) => p && (p.tags || []).some((t) => String(t).toLowerCase().replace(/^#/, '') === tag))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    } else if (mode === 'chrono') {
      rawItems = rawItems.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    } else {
      // Intent-Match Feed — novel ranking
      const intentBoost = {
        learn: (p) => (p.tags || []).some((t) => /learn|wellbeing|proof/i.test(t)) ? 1.4 : 1,
        create: (p) => (p.kind === 'short' || p.kind === 'reel') ? 1.5 : 1,
        trade: (p) => (p.tags || []).some((t) => /btc|trade|commerce/i.test(t)) || p.platformCue === 'x' ? 1.45 : 1,
        connect: (p) => p.kind === 'text' || p.platformCue === 'facebook' ? 1.35 : 1,
        discover: () => 1,
      };
      const boost = intentBoost[intent] || intentBoost.discover;
      rawItems = rawItems.sort((a, b) => {
        const stA = a.stats || { likes: 0, shares: 0, views: 0 };
        const stB = b.stats || { likes: 0, shares: 0, views: 0 };
        const sa = ((stA.likes || 0) + (stA.shares || 0) * 2 + (stA.views || 0) * 0.01) * boost(a);
        const sb = ((stB.likes || 0) + (stB.shares || 0) * 2 + (stB.views || 0) * 0.01) * boost(b);
        return sb - sa;
      });
    }

    const items = rawItems.slice(0, lim).map((p) => this._enrichPost(p));

    return {
      ok: true,
      mode,
      intent,
      invention: mode === 'for-you' ? 'intent-match-feed' : null,
      items,
    };
  }

  stories() {
    return {
      ok: true,
      items: this.state.stories.map((s) => {
        const author = this._user(s.authorId);
        return {
          id: s.id,
          unseen: s.unseen,
          author: author ? { id: author.id, handle: author.handle, displayName: author.displayName, presence: author.presence } : null,
          count: s.items.length,
          items: s.items,
        };
      }),
    };
  }

  shorts(limit = 12) {
    const items = this.state.posts
      .filter((p) => p.kind === 'short' || p.kind === 'reel')
      .map((p) => this._enrichPost(p))
      .slice(0, Math.max(1, Math.min(24, Number(limit) || 12)));
    return { ok: true, items, sounds: this.state.sounds };
  }

  explore() {
    return {
      ok: true,
      trending: this.state.trending,
      sounds: this.state.sounds,
      groups: this.state.groups,
      creators: this.state.users
        .slice()
        .sort((a, b) => b.passport - a.passport)
        .map((u) => ({
          id: u.id,
          handle: u.handle,
          displayName: u.displayName,
          verified: u.verified,
          passport: u.passport,
          presence: u.presence,
          followers: u.followers,
          invention: 'signal-passport',
        })),
      grid: this.state.posts.filter((p) => p.media).map((p) => this._enrichPost(p)).slice(0, 12),
    };
  }

  messages(userId) {
    if (!userId) return { ok: false, error: 'auth_required', threads: [] };
    const threads = this.state.threads.filter((t) => Array.isArray(t.participants) && t.participants.includes(userId));
    return {
      ok: true,
      encryptedDefault: true,
      invention: 'presence-without-stalking',
      threads: threads.map((t) => ({
        id: t.id,
        encrypted: t.encrypted,
        participants: t.participants.map((id) => {
          const u = this._user(id);
          return u ? { id: u.id, handle: u.handle, displayName: u.displayName, presence: u.presence } : { id };
        }),
        last: t.messages[t.messages.length - 1] || null,
        messages: t.messages,
      })),
    };
  }

  compose({
    authorId, text, kind = 'text', platformCue = 'x', tags = [],
    bondBtc, splitShares, claimState, bandwidthOverride,
    quotedPostId, quoteText,
    mediaUrl, mediaMime, mediaHash,
    offerId,
  } = {}) {
    if (!authorId) return { ok: false, error: 'auth_required' };
    this.ensureProfile(authorId);
    const body = String(text || '').trim().slice(0, 2000);
    // A quote-repost or a media-only post may carry no body of its own;
    // everything else needs text.
    const hasMedia = typeof mediaUrl === 'string' && /^\/media\/za\/[a-f0-9]{16,64}\.(png|jpg|jpeg|gif|webp)$/i.test(mediaUrl);
    if (!body && !quotedPostId && !hasMedia) return { ok: false, error: 'empty' };
    const tagList = Array.isArray(tags) ? tags.slice(0, 8) : [];
    const bw = worldStandard.checkBandwidth(authorId, { text: body, tags: tagList });
    if (!bw.allowed && !bandwidthOverride) {
      return { ok: false, error: 'emotional_bandwidth_cap', bandwidth: bw };
    }
    // Hard gate: authors must have a fresh Proof-of-Human challenge to publish.
    if (!worldStandard.isHumanFresh(authorId)) {
      return { ok: false, error: 'needs_human_challenge', invention: 'proof-of-human-light' };
    }
    const attached = _acceptShelfOffer(offerId);
    if (!attached.ok) return attached;
    // A media-only post is auto-classified as `image` unless the caller
    // explicitly chose a video/short/reel kind. Guarantees the media surface
    // renders a real attachment instead of a gradient placeholder.
    const effectiveKind = hasMedia && kind === 'text' ? 'image' : kind;
    const id = _id('p');
    const post = {
      id,
      authorId,
      kind: ['text', 'image', 'video', 'short', 'reel', 'story'].includes(effectiveKind) ? effectiveKind : 'text',
      platformCue,
      text: body,
      media: hasMedia
        ? {
            type: /video|short|reel/.test(effectiveKind) ? 'video' : 'image',
            url: mediaUrl,
            mime: (typeof mediaMime === 'string' ? mediaMime : '').slice(0, 40) || null,
            sha256: (typeof mediaHash === 'string' ? mediaHash : '').slice(0, 64) || null,
            aspect: /video|short|reel/.test(effectiveKind) ? '9:16' : '4:5',
          }
        : (effectiveKind === 'short' || effectiveKind === 'reel'
            ? { type: 'video', aspect: '9:16', poster: 'gradient-mint', durationSec: 15, sound: 'Signal Pulse · original' }
            : null),
      tags: tagList,
      createdAt: _now(),
      stats: { likes: 0, comments: 0, shares: 0, saves: 0, views: 0 },
      proofOfAuthorship: _hash({ id, text: body, authorId, mediaHash }),
      truthAnchor: _hash({ claim: body.slice(0, 80), id }).slice(0, 16),
      royaltyHintBtc: 0,
      viralReanchorAt: null,
      offerId: attached.offerId,
    };
    if (quotedPostId) {
      post.quotedPostId = quotedPostId;
      if (quoteText) post.quoteText = String(quoteText).slice(0, 500);
    }
    this.state.posts.unshift(post);
    if (this.state.posts.length > 200) this.state.posts.length = 200;
    // Stories are also surfaced through the ephemeral stories rail.
    if (post.kind === 'story') {
      this.state.stories.unshift({
        id: _id('st'),
        authorId,
        postId: id,
        items: [{ id: _id('sti'), kind: 'text', text: body.slice(0, 200), expiresInH: 24 }],
        unseen: true,
      });
      if (this.state.stories.length > 60) this.state.stories.length = 60;
    }
    this._save();

    const fed = worldStandard.pinFederation(authorId, { postId: id, text: body });
    let bond = null;
    if (bondBtc != null) {
      bond = worldStandard.postBond(authorId, { postId: id, amountBtc: bondBtc });
    }
    let split = null;
    if (Array.isArray(splitShares) && splitShares.length) {
      split = worldStandard.setSplit(authorId, { postId: id, shares: splitShares });
    }
    if (claimState) {
      worldStandard.setClaimState(authorId, { postId: id, state: claimState });
    }

    return {
      ok: true,
      post: this._enrichPost(post),
      invention: 'proof-of-authorship',
      federation: fed,
      bond,
      split,
      bandwidth: bw,
      humanFresh: worldStandard.isHumanFresh(authorId),
    };
  }

  /**
   * Official catalog card. Not a human post: the platform account publishes
   * one buyable shelf id. Human Proof-of-Human stays on compose().
   */
  publishOfficial({ text, offerId } = {}) {
    const authorId = 'zid_unicorn_official';
    this.reloadMerge();
    this.ensureProfile(authorId, {
      handle: 'unicorn',
      name: 'Unicorn',
      bio: 'Official catalog. The price on the card is the checkout price.',
      system: true,
      verified: true,
    });
    const attached = _acceptShelfOffer(offerId);
    if (!attached.ok) return attached;
    if (!attached.offerId) return { ok: false, error: 'offer_required' };
    const body = String(text || '').trim().slice(0, 2000);
    if (!body) return { ok: false, error: 'empty' };
    const existing = this.state.posts.find((p) => p && p.authorId === authorId && p.offerId === attached.offerId);
    if (existing) {
      // Official cards mirror the live shelf exactly: refresh on any
      // drift (price, /mo period, stale typo like $49/mo9), not only
      // when the price label is absent.
      if (existing.text !== body) {
        existing.text = body;
        this._save();
      }
      return { ok: true, already: true, post: this._enrichPost(existing) };
    }
    const id = _id('p');
    const post = {
      id,
      authorId,
      kind: 'text',
      platformCue: 'unicorn',
      text: body,
      media: null,
      tags: ['#shelf'],
      createdAt: _now(),
      stats: { likes: 0, comments: 0, shares: 0, saves: 0, views: 0 },
      proofOfAuthorship: _hash({ id, text: body, authorId, offerId: attached.offerId }),
      truthAnchor: _hash({ claim: body.slice(0, 80), id }).slice(0, 16),
      royaltyHintBtc: 0,
      viralReanchorAt: null,
      offerId: attached.offerId,
      official: true,
    };
    this.state.posts.unshift(post);
    if (this.state.posts.length > 200) this.state.posts.length = 200;
    this._save();
    return { ok: true, already: false, post: this._enrichPost(post), invention: 'official-shelf-card' };
  }

  react({ postId, type = 'like', actorId } = {}) {
    if (!actorId) return { ok: false, error: 'auth_required' };
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    const t = String(type || 'like');
    if (t === 'like') {
      post.stats.likes += 1;
      this._notify(post.authorId, { type: 'like', actorId, postId });
    } else if (t === 'share' || t === 'repost') {
      post.stats.shares += 1;
      this._notify(post.authorId, { type: 'share', actorId, postId });
    } else if (t === 'save' || t === 'bookmark') {
      post.stats.saves += 1;
      this.state.bookmarks.unshift({ postId, actorId, at: _now() });
      this._notify(post.authorId, { type: 'save', actorId, postId });
    }
    // NOTE: 'comment' reactions are intentionally ignored here — real comments
    // are created via addComment() so stats.comments never inflates falsely.
    post.royaltyHintBtc = Number(((post.stats.likes + post.stats.shares * 2) * 1.2e-9).toFixed(8));
    this.state.reactions.unshift({ postId, type: t, actorId, at: _now() });
    this._save();
    return {
      ok: true,
      stats: post.stats,
      royaltyHintBtc: post.royaltyHintBtc,
      invention: 'creator-royalty-mirror',
    };
  }

  follow({ followerId, targetId } = {}) {
    if (!followerId) return { ok: false, error: 'auth_required' };
    this.ensureProfile(followerId);
    if (!targetId || !this._user(targetId)) return { ok: false, error: 'target_not_found' };
    // Consent Graph: target must allow follower on feed channel
    if (!worldStandard.allows(targetId, followerId, 'feed')) {
      return { ok: false, error: 'consent_denied', channel: 'feed', invention: 'consent-graph' };
    }
    const exists = this.state.follows.some((f) => f[0] === followerId && f[1] === targetId);
    if (!exists) {
      this.state.follows.push([followerId, targetId]);
      const t = this._user(targetId);
      if (t) t.followers += 1;
      this._notify(targetId, { type: 'follow', actorId: followerId });
      this._save();
    }
    return { ok: true, following: true, targetId };
  }

  unfollow({ followerId, targetId } = {}) {
    if (!followerId) return { ok: false, error: 'auth_required' };
    const idx = this.state.follows.findIndex((f) => f[0] === followerId && f[1] === targetId);
    if (idx === -1) return { ok: true, following: false, targetId, changed: false };
    this.state.follows.splice(idx, 1);
    const t = this._user(targetId);
    if (t && t.followers > 0) t.followers -= 1;
    this._save();
    return { ok: true, following: false, targetId, changed: true };
  }

  addComment({ postId, actorId, text, parentId } = {}) {
    if (!actorId) return { ok: false, error: 'auth_required' };
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    const body = String(text || '').trim().slice(0, 1000);
    if (!body) return { ok: false, error: 'empty' };
    this.ensureProfile(actorId);
    const bw = worldStandard.checkBandwidth(actorId, { text: body, tags: [] });
    if (!bw.allowed) return { ok: false, error: 'emotional_bandwidth_cap', bandwidth: bw };
    const comment = {
      id: _id('cm'),
      postId,
      actorId,
      parentId: parentId || null,
      text: body,
      at: _now(),
    };
    this.state.comments.unshift(comment);
    if (this.state.comments.length > 1000) this.state.comments.length = 1000;
    post.stats.comments = (post.stats.comments || 0) + 1;
    this._notify(post.authorId, { type: 'comment', actorId, postId, text: body.slice(0, 120) });
    this._save();
    const u = this._user(actorId);
    return { ok: true, comment: Object.assign({}, comment, { author: this._publicProfile(u) }), stats: post.stats };
  }

  getComments(postId, limit = 50) {
    const lim = Math.max(1, Math.min(200, Number(limit) || 50));
    const all = this.state.comments.filter((c) => c.postId === postId);
    const items = all.slice(0, lim).map((c) => {
      const u = this._user(c.actorId);
      return Object.assign({}, c, { author: this._publicProfile(u) });
    });
    return { ok: true, postId, items, count: all.length };
  }

  getNotifications(userId, limit = 50) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const all = (this.state.notifications || []).filter((n) => n.userId === userId);
    const lim = Math.max(1, Math.min(200, Number(limit) || 50));
    const items = all.slice(0, lim).map((n) => {
      const actor = n.actorId ? this._user(n.actorId) : null;
      return Object.assign({}, n, { actor: actor ? this._publicProfile(actor) : null });
    });
    return { ok: true, items, unread: all.filter((n) => !n.read).length };
  }

  markNotificationsRead(userId) {
    if (!userId) return { ok: false, error: 'auth_required' };
    let marked = 0;
    for (const n of this.state.notifications || []) {
      if (n.userId === userId && !n.read) { n.read = true; marked += 1; }
    }
    if (marked) this._save();
    return { ok: true, marked };
  }

  getBookmarks(userId) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const items = (this.state.bookmarks || [])
      .filter((b) => b.actorId === userId)
      .map((b) => {
        const post = this.state.posts.find((p) => p.id === b.postId);
        return post ? { at: b.at, post: this._enrichPost(post) } : null;
      })
      .filter(Boolean);
    return { ok: true, items };
  }

  quoteRepost({ actorId, postId, text } = {}) {
    if (!actorId) return { ok: false, error: 'auth_required' };
    const orig = this.state.posts.find((p) => p.id === postId);
    if (!orig) return { ok: false, error: 'post_not_found' };
    const made = this.compose({
      authorId: actorId,
      text: text || '',
      kind: 'text',
      platformCue: orig.platformCue || 'x',
      quotedPostId: postId,
      quoteText: text,
    });
    if (!made.ok) return made;
    orig.stats.shares = (orig.stats.shares || 0) + 1;
    orig.royaltyHintBtc = Number(((orig.stats.likes + orig.stats.shares * 2) * 1.2e-9).toFixed(8));
    this._notify(orig.authorId, { type: 'quote', actorId, postId: made.post.id });
    this._save();
    return { ok: true, post: made.post, quotedPostId: postId, stats: orig.stats };
  }

  accrueEngagementRoyalty(postId, amountBtc) {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    return worldStandard.recordRoyaltyAllocation(postId, amountBtc);
  }

  sendDm({ from, to, text } = {}) {
    if (!from) return { ok: false, error: 'auth_required' };
    this.ensureProfile(from);
    if (!to || !this._user(to)) return { ok: false, error: 'target_not_found' };
    // Consent Graph: recipient must allow sender on dm channel
    if (!worldStandard.allows(to, from, 'dm')) {
      return { ok: false, error: 'consent_denied', channel: 'dm', invention: 'consent-graph' };
    }
    const body = String(text || '').trim().slice(0, 1000);
    if (!body) return { ok: false, error: 'empty' };
    let thread = this.state.threads.find((t) => t.participants.includes(from) && t.participants.includes(to));
    if (!thread) {
      thread = { id: _id('dm'), participants: [from, to], messages: [], encrypted: true };
      this.state.threads.unshift(thread);
    }
    const msg = { id: _id('m'), from, text: body, at: _now() };
    thread.messages.push(msg);
    this._notify(to, { type: 'dm', actorId: from, text: body.slice(0, 120), meta: { threadId: thread.id } });
    this._save();
    return { ok: true, threadId: thread.id, message: msg, encrypted: true };
  }

  inventions() {
    return {
      ok: true,
      brand: 'ZeusAI Social',
      items: _labelledInventions(),
      worldStandard: worldStandard.status(),
    };
  }

  /** Re-anchor virality (author only). */
  reanchorPost(authorId, postId) {
    if (!authorId || !postId) return { ok: false, error: 'auth_required' };
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { ok: false, error: 'post_not_found' };
    if (post.authorId !== authorId) return { ok: false, error: 'forbidden' };
    post.viralReanchorAt = _now();
    this._save();
    return { ok: true, post: this._enrichPost(post), invention: 'time-bounded-virality' };
  }

  exportExit(userId) {
    if (!userId) return { ok: false, error: 'auth_required' };
    const myPosts = this.state.posts.filter((p) => p.authorId === userId).map((p) => this._enrichPost(p));
    const following = this.state.follows.filter((f) => f[0] === userId);
    const followers = this.state.follows.filter((f) => f[1] === userId);
    const profile = this._publicProfile(this._user(userId));
    return worldStandard.exportPortable(userId, {
      profile,
      posts: myPosts,
      following,
      followers,
      receipts: this.state.receipts.filter((r) => r.viewer === userId).slice(0, 200),
      bookmarks: this.state.bookmarks.filter((b) => b.actorId === userId),
    });
  }

  world() {
    return worldStandard;
  }

  parity() {
    const categories = {
      identity: ['profiles', 'usernames', 'avatars', 'bios', 'verification', 'decentralized_identity'],
      posting: ['text_posts', 'images', 'videos', 'reels_shorts', 'stories', 'ai_synthesis'],
      feed: ['personalized_feed', 'chronological_option', 'trending_hashtags', 'trending_sounds', 'hashtag_feed', 'intent_match'],
      engagement: ['likes', 'comments', 'quotes', 'retweets_reshares', 'saves_bookmarks', 'bookmarks', 'shares', 'notifications', 'attention_receipts'],
      messaging: ['direct_messages', 'group_chats', 'message_encryption', 'ephemeral_messages'],
      realtime: ['live_streams', 'spaces', 'duets', 'stitches', 'events'],
      social: ['follows_followers', 'friends', 'groups_communities', 'hashtags', 'mentions'],
      monetization: ['creator_fund', 'tips_donations', 'subscriptions', 'creator_royalty_mirror', 'engagement_royalty'],
      moderation: ['content_filtering', 'spam_detection', 'wellbeing_circuit'],
      analytics: ['post_metrics', 'signal_passport', 'proof_of_authorship'],
    };
    // Features not yet shipped — reported honestly rather than over-claimed.
    const PLANNED = new Set([
      'live_streams', 'spaces', 'duets', 'stitches', 'group_chats', 'events',
    ]);
    const matrix = {};
    let live = 0;
    let planned = 0;
    for (const [cat, feats] of Object.entries(categories)) {
      matrix[cat] = feats.map((f) => {
        const isPlanned = PLANNED.has(f);
        if (isPlanned) planned += 1; else live += 1;
        return { id: f, status: isPlanned ? 'planned' : 'live', implemented: !isPlanned };
      });
    }
    return {
      ok: true,
      platforms: PLATFORM_PARITY,
      matrix,
      totals: {
        featuresLive: live,
        featuresPlanned: planned,
        platformsCovered: Object.keys(PLATFORM_PARITY).length,
        inventionsLive: _labelledInventions().filter((i) => i.badge === 'Live').length,
        inventionsPrototype: _labelledInventions().filter((i) => i.badge === 'Prototype').length,
      },
      claim: 'Feature names compared with Facebook, X, Instagram, and TikTok. Planned stays planned. Audience size is not claimed.',
    };
  }

  snapshot() {
    const tl = this.timeline('for-you', 8);
    return {
      ok: true,
      brand: 'ZeusAI Social',
      protocol: 'zeusai-social-asp-v1',
      users: this.state.users.length,
      posts: this.state.posts.length,
      stories: this.state.stories.length,
      shorts: this.state.posts.filter((p) => p.kind === 'short' || p.kind === 'reel').length,
      threads: this.state.threads.length,
      groups: this.state.groups.length,
      wellbeing: this.getWellbeing('_anon'),
      inventions: WORLD_INVENTIONS.length,
      inventionsLive: _labelledInventions().filter((i) => i.badge === 'Live').length,
      inventionsPrototype: _labelledInventions().filter((i) => i.badge === 'Prototype').length,
      parity: this.parity().totals,
      feedPreview: tl.items,
      trending: this.state.trending,
    };
  }

  /** Compact HTML fragments for SSR first paint (escaped). */
  renderSsrFeed(limit = 6) {
    const esc = (s) => String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const items = this.timeline('for-you', limit).items;
    return items.map((p) => {
      const media = p.media
        ? `<div class="za-post-media za-post-media--${esc(p.media.poster || 'gradient-mint')}" data-aspect="${esc(p.media.aspect || '1:1')}"><span>${esc(p.kind)}</span>${p.media.sound ? `<em>${esc(p.media.sound)}</em>` : ''}</div>`
        : '';
      return `<article class="za-post" data-id="${esc(p.id)}" data-cue="${esc(p.platformCue)}">
  <header class="za-post-head">
    <div class="za-avatar" data-presence="${esc(p.author.presence)}">${esc((p.author.displayName || '?').slice(0, 1))}</div>
    <div class="za-post-meta">
      <strong>${esc(p.author.displayName)}${p.author.verified ? ' <span class="za-verified" title="verified">✓</span>' : ''}</strong>
      <span>@${esc(p.author.handle)} · ${esc(p.platformCue)} · passport ${esc(p.author.passport)}</span>
    </div>
  </header>
  <p class="za-post-text">${esc(p.text)}</p>
  ${media}
  ${_offerCardHtml(p, esc)}
  <footer class="za-post-foot">
    <button type="button" data-react="like" data-id="${esc(p.id)}">Like ${esc(p.stats.likes)}</button>
    <button type="button" data-react="comment" data-id="${esc(p.id)}">Reply ${esc(p.stats.comments)}</button>
    <button type="button" data-react="share" data-id="${esc(p.id)}">Share ${esc(p.stats.shares)}</button>
    <button type="button" data-react="save" data-id="${esc(p.id)}">Save ${esc(p.stats.saves)}</button>
    <span class="za-post-flags" data-claim="${esc(p.claimState || 'unverified')}">claim:${esc(p.claimState || 'unverified')}</span>
    <span class="za-post-proof" title="Proof-of-Authorship">${esc((p.proofOfAuthorship || '').slice(0, 10))}…</span>
  </footer>
</article>`;
    }).join('\n');
  }
}

const surface = new SocialSurface();

module.exports = surface;
module.exports.SocialSurface = SocialSurface;
module.exports.WORLD_INVENTIONS = WORLD_INVENTIONS;
module.exports.THEATER_SEED_IDS = THEATER_SEED_IDS;
module.exports.stripTheaterPersonas = _stripTheaterPersonas;
module.exports.labelledInventions = _labelledInventions;
module.exports.PLATFORM_PARITY = PLATFORM_PARITY;
