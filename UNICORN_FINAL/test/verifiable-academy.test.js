'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeusai-academy-test-'));
  process.env.NODE_ENV = 'test';
  process.env.SNM_STATE_DIR = dir;
  process.env.WITNESS_DB = path.join(dir, 'witness.sqlite');
  process.env.ACADEMY_DB = path.join(dir, 'academy.sqlite');

  try {
    const academy = require('../backend/modules/academy');
    const witnessContracts = require('../backend/modules/witness/contracts');
    const academyPage = require('../src/site/academy-page');

    // 1. Signed sample lesson
    const sample = academy.getSignedSampleLesson();
    assert.strictEqual(sample.ok, true);
    assert.ok(sample.markdown.includes('Deterministic Position Sizing'));
    assert.ok(sample.markdown.includes('not financial advice'));
    assert.strictEqual(sample.witness.verified, true);
    assert.strictEqual(academy.verifyCertificate(sample.witness), true);

    // 2. Honest empty leaderboard
    const lb0 = academy.getLeaderboard();
    assert.strictEqual(lb0.ok, true);
    assert.strictEqual(lb0.total_certificates_issued, 0);
    assert.strictEqual(lb0.honest_empty_message, '0 certificates issued — be the first.');

    // 3. Honest missing certificate
    assert.strictEqual(academy.getCertificate('test-id-missing'), null);

    // 4. Full subscription -> confirmation -> lesson access -> signed certificate -> witness_contracts
    const sub = await academy.createSubscription({ tier: 'starter', email: 'student@example.com' });
    assert.strictEqual(sub.ok, true);
    assert.strictEqual(sub.status, 'pending');
    assert.strictEqual(sub.amountUsd, 29);
    assert.ok(sub.amountBtc > 0);
    assert.ok(sub.btcAddress.startsWith('bc1'));

    const confirmed = academy.confirmSubscription(sub.subscriptionId);
    assert.strictEqual(confirmed.ok, true);
    assert.strictEqual(confirmed.status, 'active');

    const unlocked = academy.getLessonsForCampus('crypto-trading-fundamentals', {
      authorized: Boolean(academy.verifySubscriptionToken(sub.accessToken)),
    });
    assert.strictEqual(unlocked.ok, true);
    assert.strictEqual(unlocked.authorized, true);
    assert.strictEqual(unlocked.lessons.length, 10);
    assert.strictEqual(unlocked.lessons.every((l) => !l.locked), true);

    const cert = academy.completeLesson({
      accessToken: sub.accessToken,
      campus: 'crypto-trading-fundamentals',
      lessonId: 'ctf-01',
    });
    assert.strictEqual(cert.ok, true);
    assert.strictEqual(cert.verified, true);
    assert.ok(cert.certificate_url.startsWith('/witness/acad_'));

    // Verify stored in witness_contracts & retrievable via getCertificate + verifyCertificate
    const fetchedCert = academy.getCertificate(cert.id);
    assert.strictEqual(fetchedCert.ok, true);
    assert.strictEqual(fetchedCert.verified, true);
    assert.strictEqual(academy.verifyCertificate(fetchedCert), true);

    const witnessRec = witnessContracts.getWitness(cert.id);
    assert.ok(witnessRec && witnessRec.id === cert.id);

    // Leaderboard now shows 1 real certificate
    const lb1 = academy.getLeaderboard();
    assert.strictEqual(lb1.total_certificates_issued, 1);

    // 5. Educational signals clearly marked not financial advice + signed
    const sigs = await academy.getEducationalSignals();
    assert.strictEqual(sigs.ok, true);
    assert.strictEqual(sigs.label, 'AI-generated, not financial advice');
    assert.strictEqual(sigs.witness.verified, true);

    // 6. Public /academy HTML page checks
    const html = academyPage.renderAcademyPageHtml();
    assert.ok(html.includes('Learn trading and AI business. Every lesson signed. Every result verifiable. No guru, no promises — just proof.'));
    assert.ok(html.includes('$99/mo'));
    assert.ok(html.includes('$1,995 one-time'));
    assert.ok(html.includes('$797-$2,997'));
    assert.ok(html.includes('$29/mo'));
    assert.ok(html.includes('This is educational content, not financial advice.'));

    // 6b. Tier pricing + campus lists must match the real 6 campuses
    // (Enterprise is "Everything in Pro", so its campus list equals Pro's;
    // no tier may advertise a campus id that does not exist).
    const tierById = Object.fromEntries(academy.BASE_TIERS.map((t) => [t.id, t]));
    assert.deepStrictEqual(
      academy.BASE_TIERS.map((t) => [t.id, t.priceUsd]),
      [['free', 0], ['starter', 29], ['pro', 99], ['enterprise', 299]]
    );
    const realCampusIds = new Set(academy.getCampuses().map((c) => c.id));
    assert.strictEqual(realCampusIds.size, 6);
    for (const tier of academy.BASE_TIERS) {
      for (const campusId of tier.campusesIncluded) {
        if (campusId === 'free-preview') continue;
        assert.ok(realCampusIds.has(campusId), `${tier.id} lists unknown campus ${campusId}`);
      }
    }
    assert.deepStrictEqual(tierById.enterprise.campusesIncluded, tierById.pro.campusesIncluded);
    assert.deepStrictEqual(new Set(tierById.pro.campusesIncluded), realCampusIds);

    // 7. Annual (-25%) + Team Volume (-20% for 10+ seats) + 20% Affiliate Partner (-10% friend discount)
    const aff = academy.enrollAffiliate({ handle: 'quant_partner', payoutBtc: 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e' });
    assert.strictEqual(aff.ok, true);
    assert.strictEqual(aff.commissionPct, 20);
    assert.strictEqual(aff.friendDiscountPct, 10);
    assert.ok(aff.referralUrl.includes('?ref=acad_'));

    const teamAnnual = await academy.createSubscription({
      tier: 'pro',
      email: 'team@enterprise.com',
      billing: 'annual',
      seats: 10,
      refCode: aff.code,
    });
    assert.strictEqual(teamAnnual.ok, true);
    assert.strictEqual(teamAnnual.billing, 'annual');
    assert.strictEqual(teamAnnual.seats, 10);
    assert.strictEqual(teamAnnual.discountsApplied.length, 3);
    assert.ok(teamAnnual.amountUsd < 99 * 12 * 10);

    // 8. 2-Minute Proof Quiz -> Instant Ed25519 Certificate
    const badQuiz = academy.verifyProofQuizAndIssueBadge({ email: 'quiz@example.com', answers: [0, 0, 0] });
    assert.strictEqual(badQuiz.ok, false);
    const passQuiz = academy.verifyProofQuizAndIssueBadge({ email: 'quiz@example.com', answers: [1, 2, 1] });
    assert.strictEqual(passQuiz.ok, true);
    assert.strictEqual(passQuiz.certificate.verified, true);
    assert.strictEqual(academy.getLeaderboard().total_certificates_issued, 2);

    // 9. AAEE/1.0 Autonomous Self-Evolution Engine & UCB1 Bandit
    academy.recordTelemetry({ variantId: 'guru_price_contrast', event: 'impression' });
    academy.recordTelemetry({ variantId: 'guru_price_contrast', event: 'paid_conversion', revenueUsd: 891 });
    const cycle = await academy.runAutonomousEvolutionCycle();
    assert.strictEqual(cycle.ok, true);
    assert.strictEqual(cycle.verified, true);
    assert.strictEqual(cycle.payload.active_variant, 'guru_price_contrast');
    const evoStatus = academy.getEvolutionStatus();
    assert.strictEqual(evoStatus.evolutionCyclesLogged, 1);

    // 10. All 4 Payment Rails (BTC, PayPal, Card, NOWPayments) via universal-payment-rails virtual SKU
    const upr = require('../src/commerce/universal-payment-rails');
    assert.strictEqual(upr.isVirtualSku('academy:pro-annual'), true);
    const vBuy = upr.assessVirtualBuyability('academy:pro-annual');
    assert.strictEqual(vBuy.buyable, true);
    assert.strictEqual(vBuy.mode, 'checkout');
    assert.ok(teamAnnual.paymentRails && teamAnnual.paymentRails.btc.includes('rail=btc'));
    assert.ok(teamAnnual.paymentRails.paypal.includes('rail=paypal'));
    assert.ok(teamAnnual.paymentRails.card.includes('rail=card'));
    assert.ok(teamAnnual.paymentRails.nowpayments.includes('rail=nowpayments'));
    assert.ok(html.includes('rail=btc') && html.includes('rail=paypal') && html.includes('rail=card') && html.includes('rail=nowpayments'));

    // 11. Unified Site Account Integration (/login, /signup, /account, /dashboard, /api/customer/me)
    assert.ok(html.includes('href="/login"') && html.includes('href="/signup"') && html.includes('href="/account"') && html.includes('href="/dashboard"'));
    assert.ok(html.includes('/api/customer/me') && html.includes('/api/cryptoauth/logout'));

    // 12. Trusted Types CSP regression guard (required by require-trusted-types-for 'script')
    assert.ok(html.includes("trustedTypes.createPolicy('default'"), 'academy-page must register default Trusted Types policy');
    const toolsHub = require('../src/site/revenue-tools-hub');
    const toolHtml = toolsHub.renderToolPageHtml('ai-readiness-audit');
    assert.ok(toolHtml.includes("trustedTypes.createPolicy('default'"), 'revenue-tools-hub must register default Trusted Types policy');

    // 13. Full Signed Lesson Delivery + Ed25519 Pre-Trade Thesis Notary + Auto-Fulfillment from Commerce Order
    const fullLesson = academy.getFullSignedLesson('crypto-trading-fundamentals', 'ctf-01', { authorized: false });
    assert.strictEqual(fullLesson.ok, true);
    assert.strictEqual(fullLesson.witness.verified, true);
    assert.ok(fullLesson.markdown.includes('Quantitative Execution Formula'));
    const lockedLesson = academy.getFullSignedLesson('crypto-trading-fundamentals', 'ctf-09', { authorized: false });
    assert.strictEqual(lockedLesson.ok, false);
    assert.strictEqual(lockedLesson.status, 403);

    const thesis = academy.notarizeTradeThesis({
      author: 'quant_test',
      asset: 'BTC/USD',
      direction: 'LONG',
      entry: 50000,
      stop: 48000,
      target: 56000,
      rationale: '1% risk limit test',
    });
    assert.strictEqual(thesis.ok, true);
    assert.strictEqual(thesis.verified, true);
    assert.strictEqual(thesis.payload.reward_to_risk_ratio, 3);
    assert.ok(witnessContracts.getWitness(thesis.id));

    const autoGrant = academy.activateFromCommerceOrder({
      orderId: 'ord_test_acad_1',
      serviceId: 'academy:pro-annual',
      amountUsd: 891,
      buyer: { email: 'paid-buyer@example.com' },
    });
    assert.strictEqual(autoGrant.ok, true);
    assert.strictEqual(autoGrant.tier, 'pro');
    assert.strictEqual(academy.getMemberStatus(autoGrant.accessToken).active, true);

    // 14. 6 Campuses (45 Deep Signed Lessons) + 24/7 AI Mentor + Proof-of-Execution Credential
    const allCampuses = academy.getCampuses();
    assert.strictEqual(allCampuses.length, 6);
    const totalLessons = allCampuses.reduce((s, c) => s + c.lessonCount, 0);
    assert.strictEqual(totalLessons, 45);
    const agencyLesson = academy.getFullSignedLesson('ai-agency-client-acquisition', 'aca-01', { authorized: false });
    assert.strictEqual(agencyLesson.ok, true);
    assert.ok(agencyLesson.markdown.includes('Step-by-Step Execution Framework'));
    assert.ok(agencyLesson.markdown.includes('Common Pitfalls'));

    const tutorReply = await academy.askAiTutor({ question: 'How do I calculate 1% position size?', campusId: 'risk-management' });
    assert.strictEqual(tutorReply.ok, true);
    assert.strictEqual(tutorReply.witness.verified, true);
    assert.ok(tutorReply.answer.includes('Risk_USD'));

    const execCred = academy.submitProofOfExecution({
      handle: 'builder_test',
      campus: 'ai-automation-business',
      artifactUrl: 'https://zeusai.pro/tools/ai-readiness-audit',
      summary: 'Deployed live 12-point AI-Search scanner',
    });
    assert.strictEqual(execCred.ok, true);
    assert.strictEqual(execCred.verified, true);
    assert.ok(witnessContracts.getWitness(execCred.id));

    console.log('✅ verifiable-academy: all tests passed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
