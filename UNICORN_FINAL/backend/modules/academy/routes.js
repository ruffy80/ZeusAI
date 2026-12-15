// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Express & Raw HTTP Route Handler
// =====================================================================

'use strict';

const academy = require('./index');

function sendJson(res, status, data) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.set('Cache-Control', 'no-store');
    return res.status(status).json(data);
  }
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
  return true;
}

function extractBearerToken(req) {
  const auth = String((req.headers && req.headers.authorization) || '');
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const parsedUrl = new URL('http://localhost' + (req.url || '/'));
  return String(parsedUrl.searchParams.get('token') || '').trim();
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { if (raw.length < 32768) raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (_) { resolve({}); }
    });
  });
}

function mount(app) {
  app.all('/api/academy/sample', (req, res) => {
    return sendJson(res, 200, academy.getSignedSampleLesson());
  });

  app.get('/api/academy/pricing', async (req, res) => {
    try {
      return sendJson(res, 200, await academy.getLivePricing());
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/subscribe', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = await academy.createSubscription({
        tier: body.tier,
        email: body.email,
        billing: body.billing,
        seats: body.seats,
        refCode: body.refCode || body.ref,
      });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.get('/api/academy/evolution', (req, res) => {
    return sendJson(res, 200, academy.getEvolutionStatus());
  });

  app.post('/api/academy/evolution/cycle', async (req, res) => {
    try {
      return sendJson(res, 200, await academy.runAutonomousEvolutionCycle());
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/telemetry', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = academy.recordTelemetry({ variantId: body.variantId, event: body.event, revenueUsd: body.revenueUsd });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/affiliate/enroll', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = academy.enrollAffiliate({ handle: body.handle, payoutBtc: body.payoutBtc });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/quiz/verify', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = academy.verifyProofQuizAndIssueBadge({ email: body.email, answers: body.answers });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/complete', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const token = body.accessToken || extractBearerToken(req);
      const out = academy.completeLesson({ accessToken: token, campus: body.campus, lessonId: body.lessonId });
      return sendJson(res, out.ok ? 200 : 401, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.get('/api/academy/certificate/:id', (req, res) => {
    const cert = academy.getCertificate(req.params && req.params.id);
    if (!cert) return sendJson(res, 404, { ok: false, error: 'certificate_not_found' });
    return sendJson(res, 200, cert);
  });

  app.get('/api/academy/lesson/:campus/:lessonId', (req, res) => {
    const token = extractBearerToken(req);
    const sub = academy.verifySubscriptionToken(token);
    const campus = req.params && req.params.campus;
    const out = academy.getFullSignedLesson(campus, req.params && req.params.lessonId, {
      authorized: academy.isAuthorizedForCampus(sub, campus),
    });
    return sendJson(res, out.ok ? 200 : (out.status || 400), out);
  });

  app.get('/api/academy/member/status', (req, res) => {
    const token = extractBearerToken(req);
    const out = academy.getMemberStatus(token);
    return sendJson(res, out.ok ? 200 : 401, out);
  });

  app.post('/api/academy/tutor', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = await academy.askAiTutor({ question: body.question, campusId: body.campus || body.campusId });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/challenge/submit', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = academy.submitProofOfExecution({
        handle: body.handle,
        campus: body.campus,
        artifactUrl: body.artifactUrl,
        summary: body.summary,
      });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.post('/api/academy/thesis/notarize', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const out = academy.notarizeTradeThesis({
        author: body.author,
        asset: body.asset,
        direction: body.direction,
        entry: body.entry,
        stop: body.stop,
        target: body.target,
        rationale: body.rationale,
      });
      return sendJson(res, out.ok ? 200 : 400, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  app.get('/api/academy/lessons/:campus', (req, res) => {
    const token = extractBearerToken(req);
    const sub = academy.verifySubscriptionToken(token);
    const campus = req.params && req.params.campus;
    const out = academy.getLessonsForCampus(campus, {
      authorized: academy.isAuthorizedForCampus(sub, campus),
    });
    if (!out) return sendJson(res, 404, { ok: false, error: 'campus_not_found' });
    return sendJson(res, 200, out);
  });

  app.get('/api/academy/leaderboard', (req, res) => {
    return sendJson(res, 200, academy.getLeaderboard());
  });

  app.get('/api/academy/signals', async (req, res) => {
    try {
      return sendJson(res, 200, await academy.getEducationalSignals());
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });
}

function handleRawHttp(req, res, urlPath) {
  if (!urlPath.startsWith('/api/academy')) return false;

  if (urlPath === '/api/academy/sample') {
    sendJson(res, 200, academy.getSignedSampleLesson());
    return true;
  }
  if (urlPath === '/api/academy/pricing') {
    academy.getLivePricing().then((out) => sendJson(res, 200, out)).catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/leaderboard') {
    sendJson(res, 200, academy.getLeaderboard());
    return true;
  }
  if (urlPath === '/api/academy/signals') {
    academy.getEducationalSignals().then((out) => sendJson(res, 200, out)).catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/subscribe' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => academy.createSubscription({
        tier: body.tier,
        email: body.email,
        billing: body.billing,
        seats: body.seats,
        refCode: body.refCode || body.ref,
      }))
      .then((out) => sendJson(res, out.ok ? 200 : 400, out))
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/evolution') {
    sendJson(res, 200, academy.getEvolutionStatus());
    return true;
  }
  if (urlPath === '/api/academy/evolution/cycle' && req.method === 'POST') {
    academy.runAutonomousEvolutionCycle()
      .then((out) => sendJson(res, 200, out))
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/telemetry' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const out = academy.recordTelemetry({ variantId: body.variantId, event: body.event, revenueUsd: body.revenueUsd });
        sendJson(res, out.ok ? 200 : 400, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/affiliate/enroll' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const out = academy.enrollAffiliate({ handle: body.handle, payoutBtc: body.payoutBtc });
        sendJson(res, out.ok ? 200 : 400, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/quiz/verify' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const out = academy.verifyProofQuizAndIssueBadge({ email: body.email, answers: body.answers });
        sendJson(res, out.ok ? 200 : 400, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/complete' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const token = body.accessToken || extractBearerToken(req);
        const out = academy.completeLesson({ accessToken: token, campus: body.campus, lessonId: body.lessonId });
        sendJson(res, out.ok ? 200 : 401, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath.startsWith('/api/academy/certificate/')) {
    const id = decodeURIComponent(urlPath.slice('/api/academy/certificate/'.length).replace(/\/+$/, ''));
    const cert = academy.getCertificate(id);
    if (!cert) sendJson(res, 404, { ok: false, error: 'certificate_not_found' });
    else sendJson(res, 200, cert);
    return true;
  }
  if (urlPath === '/api/academy/member/status') {
    const token = extractBearerToken(req);
    const out = academy.getMemberStatus(token);
    sendJson(res, out.ok ? 200 : 401, out);
    return true;
  }
  if (urlPath === '/api/academy/tutor' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => academy.askAiTutor({ question: body.question, campusId: body.campus || body.campusId }))
      .then((out) => sendJson(res, out.ok ? 200 : 400, out))
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/challenge/submit' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const out = academy.submitProofOfExecution({
          handle: body.handle,
          campus: body.campus,
          artifactUrl: body.artifactUrl,
          summary: body.summary,
        });
        sendJson(res, out.ok ? 200 : 400, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath === '/api/academy/thesis/notarize' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const out = academy.notarizeTradeThesis({
          author: body.author,
          asset: body.asset,
          direction: body.direction,
          entry: body.entry,
          stop: body.stop,
          target: body.target,
          rationale: body.rationale,
        });
        sendJson(res, out.ok ? 200 : 400, out);
      })
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (urlPath.startsWith('/api/academy/lesson/')) {
    const parts = urlPath.slice('/api/academy/lesson/'.length).replace(/\/+$/, '').split('/');
    const campus = decodeURIComponent(parts[0] || '');
    const lessonId = decodeURIComponent(parts[1] || '');
    const token = extractBearerToken(req);
    const sub = academy.verifySubscriptionToken(token);
    const out = academy.getFullSignedLesson(campus, lessonId, {
      authorized: academy.isAuthorizedForCampus(sub, campus),
    });
    sendJson(res, out.ok ? 200 : (out.status || 400), out);
    return true;
  }
  if (urlPath.startsWith('/api/academy/lessons/')) {
    const campus = decodeURIComponent(urlPath.slice('/api/academy/lessons/'.length).replace(/\/+$/, ''));
    const token = extractBearerToken(req);
    const sub = academy.verifySubscriptionToken(token);
    const out = academy.getLessonsForCampus(campus, {
      authorized: academy.isAuthorizedForCampus(sub, campus),
    });
    if (!out) sendJson(res, 404, { ok: false, error: 'campus_not_found' });
    else sendJson(res, 200, out);
    return true;
  }
  return false;
}

module.exports = {
  mount,
  handleRawHttp,
};
