'use strict';

/**
 * Refund gate, implementing the policy in src/seo/merchant-offer.js
 * (REFUND_POLICY):
 *  - Duplicate charges are always refunded.
 *  - An order with no issued deliverable can be refunded/cancelled.
 *  - After issue, non-delivery, wrong product, or material mismatch
 *    (materially not as described/sampled) is fix-or-refund within
 *    14 days of delivery.
 *  - Change-of-mind after a conforming delivery is refused, so paying,
 *    using the work, and then asking for the money back does not work.
 *  - An allowed mismatch/duplicate refund never revokes access before
 *    resolution.
 */

const { REFUND_POLICY } = require('../seo/merchant-offer');

const EXCEPTION_REASONS = new Set([
  'not_delivered',
  'material_mismatch',
  'duplicate_charge',
  'wrong_product',
]);

const REASON_ALIASES = {
  non_delivery: 'not_delivered',
  undelivered: 'not_delivered',
  never_delivered: 'not_delivered',
  mismatch: 'material_mismatch',
  not_as_described: 'material_mismatch',
  materially_not_as_described: 'material_mismatch',
  not_as_sampled: 'material_mismatch',
  defective: 'material_mismatch',
  duplicate: 'duplicate_charge',
  double_charge: 'duplicate_charge',
  charged_twice: 'duplicate_charge',
  wrong_item: 'wrong_product',
  wrong_service: 'wrong_product',
  changed_mind: 'change_of_mind',
  change_of_mind: 'change_of_mind',
  buyers_remorse: 'change_of_mind',
  remorse: 'change_of_mind',
};

function _text(value) {
  return String(value == null ? '' : value).trim();
}

function _listed(value) {
  return Array.isArray(value) && value.length > 0;
}

function normalizeClaimReason(value) {
  const raw = _text(value).toLowerCase().replace(/[\s-]+/g, '_');
  if (!raw) return '';
  return REASON_ALIASES[raw] || raw;
}

function consumptionSignals(record) {
  const row = record && typeof record === 'object' ? record : {};
  const signals = [];
  if (_text(row.deliveredAt) || _text(row.delivered_at)) signals.push('deliveredAt');
  if (row.license && typeof row.license === 'object') signals.push('license');
  if (_text(row.licenseIssuedAt)) signals.push('licenseIssuedAt');
  if (_listed(row.deliverables) || _listed(row.files)) signals.push('deliverables');
  const delivery = row.delivery && typeof row.delivery === 'object' ? row.delivery : null;
  if (delivery) {
    const status = _text(delivery.status).toLowerCase();
    if (status === 'delivered' || status === 'complete' || status === 'completed') signals.push('delivery');
    if (_listed(delivery.items) || _listed(delivery.artifacts) || _listed(delivery.files)) signals.push('delivery');
  }
  const deliveryStatus = _text(row.deliveryStatus || row.fulfillmentStatus).toLowerCase();
  if (deliveryStatus === 'delivered' || deliveryStatus === 'complete' || deliveryStatus === 'completed') {
    signals.push('deliveryStatus');
  }
  if (Number(row.downloadCount) > 0 || Number(row.downloads) > 0) signals.push('download');
  if (_text(row.activatedAt) || row.activated === true) signals.push('activated');
  return [...new Set(signals)];
}

function _deliveryTime(record) {
  const row = record && typeof record === 'object' ? record : {};
  const delivery = row.delivery && typeof row.delivery === 'object' ? row.delivery : {};
  const candidates = [
    row.deliveredAt, row.delivered_at, row.licenseIssuedAt, row.activatedAt,
    delivery.deliveredAt, delivery.completedAt, delivery.issuedAt,
  ];
  for (const candidate of candidates) {
    const t = Date.parse(_text(candidate));
    if (Number.isFinite(t)) return t;
  }
  return null;
}

function _claimOf(record, claim) {
  const row = record && typeof record === 'object' ? record : {};
  const c = claim && typeof claim === 'object' ? claim : {};
  const reason = normalizeClaimReason(
    c.reason || c.claimReason || row.claimReason || row.refundReason || row.refund_reason || '',
  );
  const claimedRaw = c.claimedAt || c.now || row.claimedAt || row.refundClaimedAt || '';
  const claimedAt = Date.parse(_text(claimedRaw));
  return { reason, claimedAt: Number.isFinite(claimedAt) ? claimedAt : Date.now() };
}

function assessRefund(record, claim) {
  const signals = consumptionSignals(record);
  const { reason, claimedAt } = _claimOf(record, claim);
  const windowDays = REFUND_POLICY.mismatchWindowDays;

  if (reason === 'duplicate_charge') {
    return {
      allowed: true,
      reason: 'duplicate_charge',
      signals,
      revokeAccess: false,
      note: 'Duplicate charges are always refunded.',
    };
  }

  if (!signals.length) {
    return {
      allowed: true,
      reason: reason && EXCEPTION_REASONS.has(reason) ? reason : 'not_issued',
      signals: [],
      revokeAccess: false,
      note: 'No deliverable has been issued for this order.',
    };
  }

  if (EXCEPTION_REASONS.has(reason)) {
    const deliveredAt = _deliveryTime(record);
    const ageMs = deliveredAt == null ? null : claimedAt - deliveredAt;
    if (ageMs == null || ageMs <= windowDays * 86400000) {
      return {
        allowed: true,
        reason,
        signals,
        revokeAccess: false,
        windowDays,
        note: 'Fix-or-refund claim within ' + windowDays + ' days of delivery (' + reason + '). Access is not revoked before resolution.',
      };
    }
    return {
      allowed: false,
      reason: 'claim_window_expired',
      claimReason: reason,
      signals,
      windowDays,
      note: 'The ' + windowDays + '-day fix-or-refund window for ' + reason + ' has expired.',
    };
  }

  return {
    allowed: false,
    reason: 'deliverable_already_issued',
    signals,
    note: 'Change-of-mind after a conforming delivery is not refunded. Non-delivery, wrong product, duplicate charge, or material mismatch is fixed or refunded within '
      + windowDays + ' days of delivery; see /refund.',
  };
}

function providerForced(proof) {
  if (!proof || typeof proof !== 'object') return false;
  if (proof.forced === true) return true;
  return !!(_text(proof.provider) || _text(proof.providerRef) || _text(proof.paymentId) || _text(proof.paypalOrderId));
}

function decideRevoke(record, proof) {
  const claim = proof && typeof proof === 'object'
    ? { reason: proof.claimReason || proof.refundReason || '', claimedAt: proof.claimedAt || proof.now || '' }
    : null;
  const decision = assessRefund(record, claim);
  if (decision.allowed) return { action: 'refund', revokeAccess: false, decision };
  if (providerForced(proof)) return { action: 'revoke_access', revokeAccess: true, decision };
  return { action: 'refuse', revokeAccess: false, decision };
}

module.exports = {
  consumptionSignals,
  assessRefund,
  providerForced,
  decideRevoke,
  normalizeClaimReason,
  EXCEPTION_REASONS,
};
