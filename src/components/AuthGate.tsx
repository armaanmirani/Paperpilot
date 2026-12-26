import React, { useEffect, useState } from 'react';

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
