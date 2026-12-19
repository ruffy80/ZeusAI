// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — 24/7 Interactive AI Mentor / Tutor
// Connected to NSC/1.0 Multi-LLM Swarm with zero-failure quantitative fallback
// Every answer is Ed25519 signed & includes the mandatory risk disclaimer
// =====================================================================

'use strict';

const crypto = require('crypto');
const { signContract, verifyContract } = require('../witness/signer');
const { LEGAL_DISCLAIMER, getCampusById } = require('./lessons');

function buildDeterministicTutorAnswer(question, campus) {
  const q = String(question || '').toLowerCase();
  const cName = campus ? campus.name : 'ZeusAI Verifiable Academy';
  if (/position|size|stop|risk|drawdown|kelly|expectancy/.test(q)) {
    return [
      `[${cName} · Quantitative Risk Tutor]`,
      '1. Fix maximum risk per trade at 0.5%–1.0% of total equity BEFORE entry: `Risk_USD = Equity * (Risk% / 100)`.',
      '2. Compute exact size: `Units = Risk_USD / |Entry - Invalidation_Stop|`.',
      '3. Verify positive expectancy before scaling: `E = (Win_Rate * Avg_Win_R) - ((1 - Win_Rate) * 1.0)`.',
      '4. Remember drawdown asymmetry: a 25% drawdown requires +33.3% to recover; a 50% drawdown requires +100%.',
      '5. Action step: Test your exact numbers in the Position Sizing & Expectancy Calculator on /academy, then notarize your pre-trade thesis with Ed25519.',
    ].join('\n');
  }
  if (/agency|client|outreach|cold|sell|proposal|retainer|b2b/.test(q)) {
    return [
      `[${cName} · AI Agency & Client Acquisition Tutor]`,
      '1. Lead with Proof-Before-Pay: run a live 12-point AI-Search & Security audit on the prospect\'s domain before pitching.',
      '2. Send 1 concrete, tailored fix (missing /llms.txt, blocked AI crawlers in robots.txt, or missing JSON-LD) instead of generic claims.',
      '3. Quote fixed-scope delivery with an Ed25519-signed receipt + printable B2B tax invoice + GDPR DPA/SLA.',
      '4. Convert one-off audits into monthly recurring retainers via weekly automated drift-watch monitoring.',
    ].join('\n');
  }
  if (/ecom|store|shopify|checkout|conversion|bundle|affiliate|traffic/.test(q)) {
    return [
      `[${cName} · E-Commerce & Automated Storefronts Tutor]`,
      '1. Remove checkout friction: offer BTC (-10%), PayPal, Card, and NOWPayments directly on every product card.',
      '2. Increase average order value with server-side multi-item bundles (-15% / -20%) and annual plans (-25%).',
      '3. Add Schema.org Product/Offer JSON-LD + /llms.txt so ChatGPT, Perplexity, and Google AI Overviews cite your exact offers.',
      '4. Activate a 20% verifiable partner affiliate loop so satisfied buyers bring new traffic automatically.',
    ].join('\n');
  }
  return [
    `[${cName} · 24/7 Verifiable AI Mentor]`,
    `Your question: "${String(question || '').slice(0, 180)}"`,
    '1. Define the concrete, measurable deliverable first (code, calculation, or verifiable artifact — never vague theory).',
    '2. Follow the 6-section step-by-step playbook inside your selected campus and verify every formula or script locally.',
    '3. Record your pre-execution proof using the Ed25519 Thesis Notary or submit your live artifact in the Proof-of-Execution Challenge to mint a public /witness/:id credential.',
  ].join('\n');
}

async function askAiTutor({ question, campusId = 'crypto-trading-fundamentals' }) {
  const cleanQ = String(question || '').trim().slice(0, 600);
  if (!cleanQ || cleanQ.length < 3) {
    return { ok: false, error: 'question_required' };
  }
  const campus = getCampusById(campusId);
  let answer = '';
  let engine = 'deterministic_quantitative_tutor';

  if (process.env.NODE_ENV !== 'test') {
    try {
      const nsc = require('../neural-swarm-llm-cascade');
      const runFn = nsc && (typeof nsc.runCascade === 'function' ? nsc.runCascade : (typeof nsc.generate === 'function' ? nsc.generate : null));
      if (runFn) {
        const sys = `You are the 24/7 AI Mentor for ZeusAI Verifiable Academy (${campus ? campus.name : 'General'}). Give concise, concrete, step-by-step educational guidance with math or code when relevant. NEVER promise financial profits and NEVER give personalized financial advice.`;
        const res = await Promise.race([
          runFn({ system: sys, prompt: cleanQ, maxTokens: 320 }),
          new Promise((resolve) => setTimeout(() => resolve(null), 5500)),
        ]);
        const text = res && (res.text || res.output || res.content);
        if (typeof text === 'string' && text.trim().length > 30) {
          answer = text.trim();
          engine = String(res.provider || res.model || 'nsc_multi_llm');
        }
      }
    } catch (_) {}
  }

  if (!answer) {
    answer = buildDeterministicTutorAnswer(cleanQ, campus);
  }

  const contentHash = crypto.createHash('sha256').update(`${cleanQ}|${answer}`, 'utf8').digest('hex');
  const payload = {
    type: 'academy_ai_tutor_response',
    campus: campus ? campus.id : 'general',
    engine,
    content_hash: contentHash,
    answered_at: new Date().toISOString(),
    disclaimer: LEGAL_DISCLAIMER,
  };
  const signed = signContract(payload);

  return {
    ok: true,
    campus: payload.campus,
    campusName: campus ? campus.name : 'ZeusAI Verifiable Academy',
    engine,
    answer,
    disclaimer: LEGAL_DISCLAIMER,
    witness: {
      payload: signed.payload,
      signature: signed.signature,
      pubkey: signed.pubkey,
      signed_at: signed.signed_at,
      verified: verifyContract(signed),
    },
  };
}

module.exports = {
  askAiTutor,
};
