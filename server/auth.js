import crypto from 'node:crypto';
import express from 'express';

const COOKIE = 'pp_session';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days
const sessions = new Map(); // token -> expiry (cleared when the server restarts)
const failures = new Map(); // ip -> { count, until }

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();

function getToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)pp_session=([a-f0-9]+)/);
  return match ? match[1] : '';
}

export const auth = express.Router();
auth.use(express.json());

auth.post('/login', (req, res) => {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return res.status(500).json({ error: 'APP_PASSWORD is not set in .env' });

  const record = failures.get(req.ip);
  const active = record && record.until > Date.now() ? record : null;
  if (active && active.count >= 10) {
    return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  }

  if (!crypto.timingSafeEqual(hash(req.body?.password || ''), hash(expected))) {
    failures.set(req.ip, { count: (active?.count || 0) + 1, until: Date.now() + 15 * 60 * 1000 });
    return res.status(401).json({ error: 'Wrong password.' });
  }

  failures.delete(req.ip);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + MAX_AGE);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: MAX_AGE });
  res.json({ ok: true });
});

auth.post('/logout', (req, res) => {
  sessions.delete(getToken(req));
  res.clearCookie(COOKIE);
  res.json({ ok: true });
});

// Everything below this line requires a valid session
auth.use((req, res, next) => {
  if ((sessions.get(getToken(req)) || 0) > Date.now()) return next();
  res.status(401).json({ error: 'Please log in.' });
});

auth.get('/session', (_req, res) => res.json({ ok: true }));
