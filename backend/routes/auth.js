const express = require('express');
const crypto = require('node:crypto');
const { checkPassword, validHash } = require('../password');

module.exports = function createAuth(options = {}) {
  const router = express.Router();
  const passwordHash = options.passwordHash ?? process.env.TECHNICIAN_PASSWORD_HASH;
  const secure = options.secure ?? process.env.NODE_ENV === 'production';
  const now = options.now || Date.now;
  const sessionLength = options.sessionLength || 8 * 60 * 60 * 1000;
  const attemptWindow = 15 * 60 * 1000;
  const maxAttempts = options.maxAttempts || 30;
  const sessions = new Map();
  const attempts = new Map();
  const cookieName = secure ? '__Host-repair_session' : 'repair_session';
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/' };
  let checking = 0;

  function fingerprint(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
  function tokenFrom(req) {
    const cookies = (req.headers.cookie || '').split(';').map(value => value.trim());
    const token = cookies.find(value => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    return /^[a-f0-9]{64}$/.test(token || '') ? token : null;
  }
  function forget(req) {
    const token = tokenFrom(req);
    if (token) sessions.delete(fingerprint(token));
  }
  function loggedIn(req) {
    const token = tokenFrom(req);
    if (!token) return false;
    const key = fingerprint(token);
    const expires = sessions.get(key);
    if (!expires || expires <= now()) {
      sessions.delete(key);
      return false;
    }
    return true;
  }

  // Browser writes must come from the same origin as the page.
  function sameOrigin(req, res, next) {
    const origin = req.get('origin');
    const expected = [`${req.protocol}://${req.get('host')}`];
    const publicAddress = options.origin || process.env.BASE_URL;
    if (publicAddress) expected.push(publicAddress);
    let allowed = false;
    try { allowed = !origin || expected.some(address => new URL(origin).origin === new URL(address).origin); }
    catch { /* Reject an invalid origin. */ }
    if (!allowed || req.get('sec-fetch-site') === 'cross-site') {
      return res.status(403).json({ error: 'Request must come from this site' });
    }
    next();
  }

  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/session', (req, res) => res.json({ authenticated: loggedIn(req) }));
  router.post('/login', sameOrigin, express.json({ limit: '2kb' }), async (req, res) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'Send the password as JSON' });
    if (!validHash(passwordHash)) return res.status(503).json({ error: 'Technician password has not been configured on the server' });
    if (!req.body || typeof req.body.password !== 'string' || !req.body.password || Object.keys(req.body).some(key => key !== 'password')) {
      return res.status(400).json({ error: 'A password is required' });
    }
    if (Buffer.byteLength(req.body.password) > 1024) return res.status(400).json({ error: 'Password is too long' });

    // Bound the login attempts and stored sessions so they cannot grow forever.
    for (const [key, value] of attempts) if (value.until <= now()) attempts.delete(key);
    for (const [key, expires] of sessions) if (expires <= now()) sessions.delete(key);
    const address = req.ip;
    const attempt = attempts.get(address) || { count: 0, until: now() + attemptWindow };
    if (attempt.count >= maxAttempts) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((attempt.until - now()) / 1000))));
      return res.status(429).json({ error: 'Too many login attempts. Try again in 15 minutes.' });
    }
    if (checking >= 2 || sessions.size >= 1000 || (!attempts.has(address) && attempts.size >= 1000)) {
      return res.status(503).json({ error: 'Login is busy. Try again shortly.' });
    }
    attempt.count++;
    attempts.set(address, attempt);
    checking++;
    try {
      if (!await checkPassword(req.body.password, passwordHash)) return res.status(401).json({ error: 'Incorrect password' });
      attempts.delete(address);
      forget(req);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(fingerprint(token), now() + sessionLength);
      res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionLength });
      res.json({ authenticated: true });
    } catch {
      res.status(500).json({ error: 'Could not verify password' });
    } finally { checking--; }
  });
  router.post('/logout', sameOrigin, (req, res) => {
    forget(req);
    res.clearCookie(cookieName, cookieOptions);
    res.status(204).end();
  });
  router.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      return res.status(error.status).json({ error: error.type === 'entity.too.large' ? 'Login request is too large' : 'Invalid JSON' });
    }
    next(error);
  });

  // Protect the data itself, even if someone bypasses the password popup.
  function requireLogin(req, res, next) {
    res.set('Cache-Control', 'no-store');
    if (!loggedIn(req)) return res.status(401).json({ error: 'Please sign in' });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return sameOrigin(req, res, next);
    next();
  }
  return { router, requireLogin };
};
