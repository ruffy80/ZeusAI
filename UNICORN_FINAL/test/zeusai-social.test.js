'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.ZEUSAI_SOCIAL_DATA_DIR = require('path').join(require('os').tmpdir(), 'zeusai-social-test-' + process.pid);

const assert = require('assert');
const { AutonomousSignalProtocol, PROTOCOL } = require('../backend/modules/social-orchestrator/signal-protocol');
const orchestrator = require('../backend/modules/social-orchestrator/orchestrator');
const surface = require('../backend/modules/social-orchestrator/social-surface');

orchestrator.configure({
  profitAutopilot: {
    getStatus: () => ({ ok: true, profitPotentialUsd: { low: 148000, high: 355200 } }),
  },
  pnlTimeMachine: {
    getStatus: () => ({ ok: true, baselineMonthlyRevenueUsd: 148000 }),
  },
  socialViralizer: {
    generateSocialPost: (_platform, seed) => ({ content: `promo:${seed}` }),
  },
  zacc: {
    status: () => ({ publisher: { published: 12 }, learning: { patternsLearned: 420 } }),
    publisher: { list: () => [{ id: 'p1', title: 'Post One', marginPct: 55, priceUsd: 129 }] },
  },
  subscriptionEngine: { getStatus: () => ({ ok: true, mrr: 2700, arr: 32400 }) },
});

const proto = new AutonomousSignalProtocol();
const a = proto.append('strategy-signal', { title: 'boot', result: 'ok' });
const b = proto.append('system-signal', { type: 'health', note: 'pass' });
assert.equal(PROTOCOL, 'zeusai-social-asp-v1');
assert.ok(a.hash && b.hash);
assert.equal(b.prevHash, a.hash);
assert.equal(proto.verifyChain().ok, true);

const reach = proto.proofOfReach(
  { profitUsdDay: 120, profitBtcDay: 0.002 },
  [{ name: 'feed', state: 'active' }, { name: 'viral', state: 'active' }],
  'dry-run'
);
assert.equal(reach.ok, true);

const snap = surface.snapshot();
assert.equal(snap.ok, true);
assert.equal(snap.posts, 0, 'honest seed has no fake posts');
assert.equal(snap.users, 0, 'honest seed has no fake personas');
assert.equal(snap.stories, 0);
assert.ok(snap.inventions >= 8);

assert.equal(surface.compose({ text: 'no auth' }).error, 'auth_required');
assert.equal(surface.react({ postId: 'x' }).error, 'auth_required');
assert.equal(surface.follow({ targetId: 'u_aria' }).error, 'auth_required');
assert.equal(surface.setIntent('learn').error, 'auth_required');

const uid = 'zid_test_social_user_1';
const ensured = surface.ensureProfile(uid, { name: 'Test Social', email: 't@example.com' });
assert.equal(ensured.ok, true);
assert.ok(ensured.profile.handle);

// Composing now requires a fresh Proof-of-Human challenge.
const ws = surface.world();
function humanize(u) {
  const ch = ws.issueHumanChallenge(u);
  const m = /(\d+)\+(\d+)/.exec(ch.prompt);
  ws.verifyHumanChallenge(u, { challengeId: ch.challengeId, answer: String(Number(m[1]) + Number(m[2])) });
}
humanize(uid);

const composed = surface.compose({ authorId: uid, text: 'Real-world signal from authenticated user', kind: 'text' });
assert.equal(composed.ok, true);
assert.equal(composed.post.author.id, uid);
assert.equal(composed.post.offer, null);

const rejectedOffer = surface.compose({ authorId: uid, text: 'Unknown product', offerId: 'not-a-real-sku' });
assert.equal(rejectedOffer.ok, false);
assert.equal(rejectedOffer.error, 'offer_not_on_shelf');

const shelf = require('../src/commerce/public-shelf');
const seo = shelf.byId('instant-seo-content-pack');
assert.ok(seo && seo.buyable && seo.ctaHref);
const withOffer = surface.compose({ authorId: uid, text: 'The SEO pack is what we deliver', offerId: seo.id });
assert.equal(withOffer.ok, true);
assert.equal(withOffer.post.offer.id, seo.id);
assert.equal(withOffer.post.offer.priceUsd, seo.priceUsd);
assert.equal(withOffer.post.offer.ctaHref, seo.ctaHref);
assert.equal(withOffer.post.offer.ctaLabel, seo.ctaLabel);

const contact = shelf.byId('ent-acquisition-pack');
if (contact) {
  const posted = surface.compose({ authorId: uid, text: 'The engagement pack is the download', offerId: contact.id });
  assert.equal(posted.ok, true);
  assert.ok(String(posted.post.offer.ctaHref).includes('/checkout/?plan=ent-acquisition-pack'));
}

const feedHtml = surface.renderSsrFeed(8);
assert.ok(feedHtml.includes('data-product-id="' + seo.id + '"'));
assert.ok(feedHtml.includes(seo.ctaHref));
assert.ok(feedHtml.includes('data-price-usd="' + seo.priceUsd + '"'));

const shell = require('fs').readFileSync(require('path').join(__dirname, '../src/site/v2/shell.js'), 'utf8');
assert.ok(shell.includes('id="zaComposeOffer"'));
assert.ok(shell.includes('id="zaShelfDesk"'));
assert.ok(!shell.includes('outclass every existing social network'));
assert.ok(shell.includes("plan='social-tip:'"));

const reacted = surface.react({ postId: composed.post.id, type: 'like', actorId: uid });
assert.equal(reacted.ok, true);

const shared = surface.sharePost(composed.post.id, uid);
assert.equal(shared.ok, true);
assert.ok(shared.shareUrl.includes(composed.post.id));

surface.setIntent('learn', uid);
assert.equal(surface.getWellbeing(uid).intent, 'learn');

const receipt = surface.issueAttentionReceipt(composed.post.id, uid);
assert.equal(receipt.ok, true);

const following = surface.timeline('following', 10, uid);
assert.equal(following.ok, true);

const me = surface.me(uid);
assert.equal(me.ok, true);
assert.equal(me.profile.id, uid);

const byHandle = surface.getProfileByHandle(ensured.profile.handle);
assert.equal(byHandle.ok, true);

Promise.resolve(orchestrator.process({ action: 'run-decision' })).then(() => {
  const pulse = orchestrator.getPulse(6);
  assert.equal(pulse.brand, 'ZeusAI Social');
  assert.ok(pulse.surface && pulse.surface.ok);
  assert.equal(orchestrator.verifyChain().ok, true);
  console.log('✅ zeusai-social.test.js: passed');
  process.exit(0);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});

// Demo personas mixed with real users must be stripped unconditionally.
{
  const mixed = {
    users: [{ id: 'u_aria' }, { id: 'u_nova' }, { id: 'zid_real_1' }],
    posts: [{ id: 'p_demo', authorId: 'u_aria' }, { id: 'p_real', authorId: 'zid_real_1' }],
    stories: [{ id: 's1', authorId: 'u_nova' }],
    threads: [{ id: 't1', participants: ['u_aria', 'zid_real_1'] }],
    follows: [['u_aria', 'zid_real_1'], ['zid_real_1', 'zid_real_2']],
    reactions: [{ actorId: 'zid_real_1', postId: 'p_demo' }, { actorId: 'zid_real_1', postId: 'p_real' }],
    comments: [{ authorId: 'u_mira', postId: 'p_real' }],
    bookmarks: [{ actorId: 'zid_real_1', postId: 'p_demo' }],
    notifications: [{ userId: 'zid_real_1', actorId: 'u_orbit' }],
    receipts: [{ viewer: 'u_zeus', postId: 'p_real' }],
    trending: [{ id: 'p_demo' }, { id: 'p_real' }],
  };
  assert.equal(surface.stripTheaterPersonas(mixed), true);
  assert.deepEqual(mixed.users.map((u) => u.id), ['zid_real_1']);
  assert.deepEqual(mixed.posts.map((x) => x.id), ['p_real']);
  assert.equal(mixed.stories.length, 0);
  assert.equal(mixed.threads.length, 0);
  assert.deepEqual(mixed.follows, [['zid_real_1', 'zid_real_2']]);
  assert.equal(mixed.reactions.length, 1);
  assert.equal(mixed.comments.length, 0);
  assert.equal(mixed.bookmarks.length, 0);
  assert.equal(mixed.notifications.length, 0);
  assert.equal(mixed.receipts.length, 0);
  assert.deepEqual(mixed.trending.map((x) => x.id), ['p_real']);
  assert.equal(surface.ensureProfile('u_aria', { name: 'Aria' }).error, 'auth_required');
}
// Every invention carries an honest Live/Prototype badge.
{
  const items = surface.labelledInventions();
  assert.ok(items.length >= 8);
  for (const inv of items) {
    assert.ok(inv.badge === 'Live' || inv.badge === 'Prototype', inv.id);
    assert.equal(inv.status, inv.badge === 'Live' ? 'live' : 'prototype', inv.id);
  }
  assert.equal(items.find((i) => i.id === 'creator-royalty-mirror').badge, 'Prototype');
  assert.equal(items.find((i) => i.id === 'intent-match-feed').badge, 'Live');
  assert.deepEqual(surface.inventions().items.map((i) => i.badge), items.map((i) => i.badge));
}
console.log('zeusai-social demo-labelling checks passed');
