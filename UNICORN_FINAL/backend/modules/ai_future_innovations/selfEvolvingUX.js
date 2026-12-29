// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Self-Evolving UX/Protocol Layer — Deterministic viewport, accessibility & latency profile generator.
function computeUxProfile(context = {}) {
  const c = context && typeof context === 'object' ? context : {};
  const width = Number.isFinite(Number(c.viewportWidth)) ? Number(c.viewportWidth) : 1280;
  const latencyMs = Number.isFinite(Number(c.latencyMs)) ? Number(c.latencyMs) : 150;
  const reducedMotion = Boolean(c.prefersReducedMotion);
  const highContrast = c.contrastPreference === 'more' || Boolean(c.highContrast);
  const touch = Boolean(c.touchDevice) || width < 768;
  const lang = typeof c.lang === 'string' && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(c.lang) ? c.lang : 'en';

  const layout = width < 640 ? 'mobile-single-column' : (width < 1024 ? 'tablet-compact' : 'desktop-grid');
  const imageQuality = latencyMs > 800 ? 'low-bandwidth' : (latencyMs > 300 ? 'balanced' : 'high');
  const preloadStrategy = latencyMs > 800 ? 'critical-only' : 'above-the-fold';
  const minTouchTargetPx = touch ? 44 : 32;

  return {
    layout,
    compactMode: width < 1024,
    touchOptimized: touch,
    minTouchTargetPx,
    animations: reducedMotion ? 'disabled' : (latencyMs > 800 ? 'minimal' : 'standard'),
    highContrast,
    imageQuality,
    preloadStrategy,
    locale: lang,
    recommendations: [
      ...(width < 640 ? ['Collapse navigation into a single-column drawer.'] : []),
      ...(reducedMotion ? ['Respect prefers-reduced-motion: disable parallax and transitions.'] : []),
      ...(highContrast ? ['Enforce >=7:1 contrast tokens for text and interactive borders.'] : []),
      ...(latencyMs > 800 ? ['Defer non-critical scripts and serve AVIF/low-weight thumbnails.'] : []),
    ],
  };
}

module.exports = {
  id: 'self-evolving-ux',
  name: 'Self-Evolving UX/Protocol Layer',
  description: 'Deterministic adaptive UI profile calculator (layout, accessibility, touch targets, bandwidth tier).',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('uxAdapt', this.adapt.bind(this));
    return { registered: true };
  },
  computeUxProfile,
  adapt(context, opts = {}) {
    const profile = computeUxProfile(context);
    const entry = {
      context,
      adapted: true,
      profile,
      timestamp: opts.timestamp || Date.now(),
    };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('audit', entry);
      } catch (_) {}
    }
    return entry;
  },
};
