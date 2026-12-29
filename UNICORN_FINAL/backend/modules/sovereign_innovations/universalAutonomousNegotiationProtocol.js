// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.009Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Universal Autonomous Negotiation Protocol — Offer/counter-offer state machine with SHA-256 terms commitment
// and optional real Ed25519 + ML-DSA-65 contract attestation via hybrid-pq-attest.js.
const crypto = require('crypto');
const hybridPqAttest = require('../../lib/hybrid-pq-attest');

const CONTRACT_DOMAIN = 'zeusai.pro/uanp-contract';
const agreements = new Map();
const contracts = new Map();

function termsHash(terms) {
  return crypto.createHash('sha256').update(hybridPqAttest.stableStringify(terms), 'utf8').digest('hex');
}

function negotiate(partyA, partyB, terms) {
  if (!partyA || !partyB) throw new Error('partyA and partyB are required');
  if (!terms || typeof terms !== 'object') throw new Error('terms must be an object');
  const agreementId = `agreement-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const ts = new Date().toISOString();
  const doc = {
    agreementId,
    parties: [String(partyA), String(partyB)],
    terms,
    termsHash: termsHash(terms),
    revision: 1,
    history: [{ revision: 1, proposer: String(partyA), termsHash: termsHash(terms), at: ts }],
    status: 'negotiated',
    timestamp: ts,
  };
  agreements.set(agreementId, doc);
  return { ...doc, history: [...doc.history] };
}

function counterOffer(agreementId, party, nextTerms) {
  const doc = agreements.get(agreementId);
  if (!doc) throw new Error(`Agreement ${agreementId} not found`);
  if (doc.status === 'contracted') throw new Error('Agreement already contracted');
  if (!doc.parties.includes(String(party))) throw new Error('Counter-offer party must belong to the agreement');
  if (!nextTerms || typeof nextTerms !== 'object') throw new Error('nextTerms must be an object');
  const ts = new Date().toISOString();
  const hash = termsHash(nextTerms);
  doc.revision += 1;
  doc.terms = nextTerms;
  doc.termsHash = hash;
  doc.status = 'counter_offered';
  doc.timestamp = ts;
  doc.history.push({ revision: doc.revision, proposer: String(party), termsHash: hash, at: ts });
  return { ...doc, history: [...doc.history] };
}

function contract(agreement, opts = {}) {
  if (!agreement || !agreement.terms) throw new Error('Valid agreement with terms is required');
  const stored = agreement.agreementId ? agreements.get(agreement.agreementId) : null;
  const hash = termsHash(agreement.terms);
  const contractId = `contract-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const issuedAt = opts.issuedAt || new Date().toISOString();
  let attestation = null;

  if (opts.partyAKeys && opts.partyAKeys.ed25519 && opts.partyAKeys.ed25519.privateKey) {
    const pqReady = Boolean(opts.partyAKeys.mlDsa65 && opts.partyAKeys.mlDsa65.privateKey && hybridPqAttest.getStatus().pqAvailable);
    attestation = hybridPqAttest.signHybrid(
      { contractId, parties: agreement.parties, termsHash: hash, terms: agreement.terms },
      {
        ed25519PrivateKey: opts.partyAKeys.ed25519.privateKey,
        ed25519PublicKey: opts.partyAKeys.ed25519.publicKey,
        mlDsaPrivateKey: pqReady ? opts.partyAKeys.mlDsa65.privateKey : null,
        mlDsaPublicKey: pqReady ? opts.partyAKeys.mlDsa65.publicKey : null,
        domain: CONTRACT_DOMAIN,
        purpose: 'contract-execution',
        issuedAt,
        requireBoth: pqReady,
        includePublicKeys: true,
      }
    );
  }

  const doc = {
    ...agreement,
    contractId,
    termsHash: hash,
    status: attestation ? 'contracted_signed' : 'contracted_unsigned',
    signed: Boolean(attestation),
    attestation,
    contractedAt: issuedAt,
  };
  contracts.set(contractId, doc);
  if (stored) stored.status = 'contracted';
  return doc;
}

function verifyContract(contractDoc, opts = {}) {
  if (!contractDoc || !contractDoc.terms) return { ok: false, reason: 'invalid_contract' };
  const recomputed = termsHash(contractDoc.terms);
  if (recomputed !== contractDoc.termsHash) return { ok: false, reason: 'terms_hash_mismatch' };
  if (!contractDoc.attestation) return { ok: true, signed: false, hybridVerified: false, termsHash: recomputed };
  const pub = opts.publicKeys || contractDoc.attestation.publicKeys || {};
  const res = hybridPqAttest.verifyHybrid(contractDoc.attestation, {
    ed25519PublicKey: pub.ed25519,
    mlDsaPublicKey: pub.mlDsa65,
    expectedDomain: CONTRACT_DOMAIN,
    requireBoth: Boolean(contractDoc.attestation.signatures && contractDoc.attestation.signatures.mlDsa65),
    trustEmbeddedKeys: opts.trustEmbeddedKeys === true,
  });
  return { ...res, signed: true, termsHash: recomputed };
}

function getAgreement(agreementId) {
  return agreements.get(agreementId) || null;
}

module.exports = {
  id: 'universalAutonomousNegotiationProtocol',
  title: 'Universal Autonomous Negotiation Protocol',
  description: 'Mașină de stări pentru oferte/contra-oferte/contracte cu hash SHA-256 pe termeni și semnare hibridă opțională.',
  getStatus: () => ({
    ok: true,
    status: 'operational',
    autonomous: true,
    negotiation: true,
    contract: true,
    agreements: agreements.size,
    contracts: contracts.size,
    honesty: { legallyBindingWithoutCounsel: false, inMemoryStore: true },
  }),
  negotiate,
  counterOffer,
  contract,
  verifyContract,
  getAgreement,
};