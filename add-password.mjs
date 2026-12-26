// Run from the paperpilot folder:  node add-password.mjs
import fs from 'node:fs';
import readline from 'node:readline/promises';

const AUTH_JS = `import crypto from 'node:crypto';
import express from 'express';

const COOKIE = 'pp_session';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days
const sessions = new Map(); // token -> expiry (cleared when the server restarts)
const failures = new Map(); // ip -> { count, until }

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();

function getToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\\s*)pp_session=([a-f0-9]+)/);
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
`;

const GATE_TSX = `import React, { useEffect, useState } from 'react';

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'out' | 'in'>('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/session')
      .then((res) => setStatus(res.ok ? 'in' : 'out'))
      .catch(() => setStatus('out'));
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        setPassword('');
        setStatus('in');
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not log in. Check that the server is running.');
      }
    } catch {
      setError('Could not reach the server.');
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.reload();
  }

  if (status === 'checking') return null;

  if (status === 'in') {
    return (
      <>
        {children}
        <button
          onClick={logout}
          className="no-print fixed bottom-4 right-4 z-50 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] cursor-pointer"
        >
          Log out
        </button>
      </>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-app)] text-[var(--text-primary)]">
      <form onSubmit={login} className="surface-card p-6 w-full max-w-xs space-y-3">
        <h1 className="text-base font-semibold">PaperPilot</h1>
        <label className="block text-xs text-[var(--text-secondary)]">
          Password
          <input
            type="password"
            autoFocus
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
          />
        </label>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <button type="submit" className="w-full py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer">
          Log in
        </button>
      </form>
    </div>
  );
}
`;

// [file, text to find, replacement]
const EDITS = [
  ['server/index.js', "import { seedDatabase } from './seed.js';",
    "import { seedDatabase } from './seed.js';\nimport { auth } from './auth.js';"],
  ['server/index.js', "app.use(express.json({ limit: '5mb' }));",
    "app.use('/api', auth); // password protection: must stay above all routes\napp.use(express.json({ limit: '5mb' }));"],
  ['src/main.tsx', "import App from './App';",
    "import App from './App';\nimport { AuthGate } from './components/AuthGate';"],
  ['src/main.tsx', '<App />', '<AuthGate>\n      <App />\n    </AuthGate>'],
  ['src/lib/api.ts', 'if (!res.ok) {',
    'if (res.status === 401) window.location.reload(); // session expired\n  if (!res.ok) {'],
];

const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

if (fs.existsSync('server/auth.js')) {
  console.log('Password protection is already installed. Nothing changed.');
  process.exit(0);
}

// Check every edit before changing anything
const updated = {};
for (const [file, find, replace] of EDITS) {
  updated[file] ??= read(file);
  if (!updated[file].includes(find)) {
    console.error(`Could not find "${find}" in ${file}. Nothing was changed.`);
    process.exit(1);
  }
  updated[file] = updated[file].replace(find, () => replace);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const password = (await rl.question('Choose a password (at least 8 characters): ')).trim();
rl.close();
if (password.length < 8 || /["\r\n]/.test(password)) {
  console.error('Use at least 8 characters and no double quotes. Nothing was changed.');
  process.exit(1);
}

for (const [file, text] of Object.entries(updated)) {
  fs.copyFileSync(file, `${file}.bak`);
  fs.writeFileSync(file, text);
}
fs.writeFileSync('server/auth.js', AUTH_JS);
fs.writeFileSync('src/components/AuthGate.tsx', GATE_TSX);

const env = read('.env').split(/\r?\n/).filter((l) => l && !l.startsWith('APP_PASSWORD='));
env.push(`APP_PASSWORD="${password}"`);
fs.writeFileSync('.env', env.join('\n') + '\n');

const ignore = read('.gitignore');
const missing = ['.env', '*.bak'].filter((x) => !ignore.split(/\r?\n/).includes(x));
if (missing.length) fs.writeFileSync('.gitignore', `${ignore}\n${missing.join('\n')}\n`);

console.log('Done. Restart the app with: npm run dev');
