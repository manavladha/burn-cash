'use client';

import { useState } from 'react';
import { PinPad } from './PinPad';
import { Button } from './ui/Button';

type Step = 'username' | 'pin';

export function LoginForm() {
  const [step, setStep] = useState<Step>('username');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  function triggerShake(msg: string) {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 500);
  }

  function handleUsernameSubmit(e: React.FormEvent) {
    e.preventDefault();
    const u = username.trim().toLowerCase();
    if (u.length < 3) { setError('Enter your username'); return; }
    setError(null);
    setStep('pin');
  }

  async function handlePin(pin: string) {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim().toLowerCase(), pin }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) {
        triggerShake(data.error ?? 'Something went wrong');
      } else {
        window.location.href = '/dashboard';
      }
    } catch {
      triggerShake('Network error — try again');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm mx-auto">
      {step === 'username' && (
        <form onSubmit={handleUsernameSubmit} className="flex flex-col gap-5 animate-fade-in">
          <div className="flex flex-col gap-1.5">
            <label className="text-text-2 text-xs uppercase tracking-widest font-medium">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={e => { setUsername(e.target.value); setError(null); }}
              placeholder="your username"
              autoFocus
              autoComplete="username"
              className="bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors"
            />
          </div>

          {error && (
            <p className="text-danger text-sm animate-fade-in">{error}</p>
          )}

          <Button type="submit" size="lg" className="w-full mt-2">
            Enter PIN →
          </Button>

          <p className="text-center text-text-3 text-sm">
            No account?{' '}
            <a href="/register" className="text-accent-2 hover:text-accent transition-colors">
              Register
            </a>
          </p>
        </form>
      )}

      {step === 'pin' && (
        <div className="animate-fade-in">
          {loading ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-2 text-sm">Logging you in…</p>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <p className="text-text-2 text-sm">
                  Welcome back,{' '}
                  <span className="text-text font-semibold">@{username.trim().toLowerCase()}</span>
                </p>
                <button
                  type="button"
                  onClick={() => { setStep('username'); setError(null); }}
                  className="text-text-3 text-xs hover:text-text-2 transition-colors mt-1 underline underline-offset-2 cursor-pointer"
                >
                  Not you?
                </button>
              </div>
              <PinPad
                label="Enter your PIN"
                onComplete={handlePin}
                error={error}
                shake={shake}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
