'use client';

import { useState, useEffect, useRef } from 'react';
import { getCategoryEmoji, getCategoryLabel } from '../lib/categories';
import { formatINR, currentMonthISO } from '../lib/format';

interface BudgetSheetProps {
  isOpen:   boolean;
  onClose:  () => void;
  onSaved:  () => void;
  category: string;                        // pre-selected category
  existing: { id: number; budget_paise: number } | null;
  month?:   string;                        // defaults to current month
}

export function BudgetSheet({
  isOpen,
  onClose,
  onSaved,
  category,
  existing,
  month = currentMonthISO(),
}: BudgetSheetProps) {
  const [rupees,  setRupees]  = useState('');
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Pre-fill when editing
  useEffect(() => {
    if (isOpen) {
      setRupees(existing ? String(Math.round(existing.budget_paise / 100)) : '');
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 350);
    }
  }, [isOpen, existing]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  async function handleSave() {
    const amount = parseInt(rupees, 10);
    if (isNaN(amount) || amount <= 0) {
      setError('Enter a valid amount');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, amount_paise: amount * 100, month }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong');
      } else {
        onSaved();
        onClose();
      }
    } catch {
      setError('Network error — try again');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!existing) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/budgets/${existing.id}`, { method: 'DELETE' });
      if (res.ok) {
        onSaved();
        onClose();
      } else {
        const data = await res.json() as { error?: string };
        setError(data.error ?? 'Delete failed');
      }
    } catch {
      setError('Network error — try again');
    } finally {
      setDeleting(false);
    }
  }

  const emoji = getCategoryEmoji(category);
  const label = getCategoryLabel(category);

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/75 transition-opacity duration-300"
        style={{ opacity: isOpen ? 1 : 0, pointerEvents: isOpen ? 'auto' : 'none' }}
      />
      <div
        className="fixed inset-x-0 bottom-0 z-50 bg-surface border-t border-border rounded-t-[var(--radius-2xl)] transition-transform duration-[350ms] [transition-timing-function:cubic-bezier(0.32,0.72,0,1)]"
        style={{ transform: isOpen ? 'translate3d(0,0,0)' : 'translate3d(0,100%,0)', willChange: 'transform' }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border-2" />
        </div>

        <div className="px-6 pb-10 pt-4 flex flex-col gap-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-[var(--radius-md)] bg-surface-2 border border-border flex items-center justify-center text-2xl">
              {emoji}
            </div>
            <div>
              <p className="text-text font-bold text-lg leading-none">{label}</p>
              <p className="text-text-3 text-sm mt-0.5">
                {existing ? 'Edit budget' : 'Set a monthly limit'}
              </p>
            </div>
          </div>

          {/* Amount input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">
              Monthly limit (₹)
            </label>
            <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 focus-within:border-accent/60 transition-colors">
              <span className="text-text-2 text-xl font-medium mr-2">₹</span>
              <input
                ref={inputRef}
                type="number"
                inputMode="numeric"
                min="1"
                value={rupees}
                onChange={e => { setRupees(e.target.value); setError(null); }}
                onKeyDown={e => e.key === 'Enter' && handleSave()}
                placeholder="0"
                className="flex-1 bg-transparent py-4 text-2xl font-bold text-text placeholder:text-text-3 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
            {existing && (
              <p className="text-text-3 text-xs">
                Current limit: {formatINR(existing.budget_paise)}
              </p>
            )}
          </div>

          {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleSave}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving…
                </>
              ) : existing ? 'Update Budget' : 'Set Budget'}
            </button>

            {existing && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="w-full h-12 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 text-danger font-semibold text-sm hover:bg-red-500/20 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {deleting ? 'Removing…' : 'Remove Budget'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
