'use client';

import { useState } from 'react';
import { PinPad } from './PinPad';
import { Button } from './ui/Button';

type Step = 'details' | 'pin' | 'confirm';

export function RegisterForm() {
  const [step, setStep] = useState<Step>('details');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  function triggerShake(msg: string) {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 500);
  }

  function handleDetailsSubmit(e: React.FormEvent) {
    e.preventDefault();
    const u = username.trim().toLowerCase();
    const d = displayName.trim();
    if (u.length < 3) { setError('Username must be at least 3 characters'); return; }
    if (!/^[a-zA-Z0-9_]+$/.test(u)) { setError('Letters, numbers, underscores only'); return; }
    if (!d) { setError('Display name is required'); return; }
    setError(null);
    setStep('pin');
  }

  function handlePinSet(enteredPin: string) {
    setPin(enteredPin);
    setStep('confirm');
  }

  async function handlePinConfirm(confirmedPin: string) {
    if (confirmedPin !== pin) {
      triggerShake('PINs don\'t match — try again');
      setStep('pin');
      setPin('');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim().toLowerCase(), displayName: displayName.trim(), pin }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) {
        triggerShake(data.error ?? 'Something went wrong');
        setStep('details');
        setPin('');
      } else {
        window.location.href = '/dashboard';
      }
    } catch {
      triggerShake('Network error — try again');
      setStep('details');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm mx-auto">
      {step === 'details' && (
        <form onSubmit={handleDetailsSubmit} className="flex flex-col gap-5 animate-fade-in">
          <div className="flex flex-col gap-1.5">
            <label className="text-text-2 text-xs uppercase tracking-widest font-medium">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={e => { setUsername(e.target.value); setError(null); }}
              placeholder="e.g. manav"
              autoFocus
              autoComplete="username"
              className="bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-text-2 text-xs uppercase tracking-widest font-medium">
              Display name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={e => { setDisplayName(e.target.value); setError(null); }}
              placeholder="e.g. Manav"
              autoComplete="name"
              className="bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors"
            />
          </div>

          {error && (
            <p className="text-danger text-sm animate-fade-in">{error}</p>
          )}

          <Button type="submit" size="lg" className="w-full mt-2">
            Set PIN →
          </Button>
        </form>
      )}

      {step === 'pin' && (
        <div className="animate-fade-in">
          <PinPad
            label="Choose a 6-digit PIN"
            onComplete={handlePinSet}
            error={error}
            shake={shake}
          />
        </div>
      )}

      {step === 'confirm' && (
        <div className="animate-fade-in">
          {loading ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-2 text-sm">Creating your account…</p>
            </div>
          ) : (
            <PinPad
              label="Confirm your PIN"
              onComplete={handlePinConfirm}
              error={error}
              shake={shake}
            />
          )}
        </div>
      )}
    </div>
  );
}
