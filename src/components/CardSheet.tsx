'use client';

import { useState, useEffect, useRef } from 'react';
import type { CreditCard } from '../lib/db';

interface CardSheetProps {
  isOpen:   boolean;
  onClose:  () => void;
  onSaved:  () => void;
  existing: CreditCard | null;  // null = creating new
}

export function CardSheet({ isOpen, onClose, onSaved, existing }: CardSheetProps) {
  const [name,        setName]        = useState('');
  const [billingDay,  setBillingDay]  = useState('1');
  const [dueDay,      setDueDay]      = useState('20');
  const [limitRupees, setLimitRupees] = useState('');
  const [loading,     setLoading]     = useState(false);
  const [deleting,    setDeleting]    = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (existing) {
        setName(existing.name);
        setBillingDay(String(existing.billing_day));
        setDueDay(String(existing.due_day));
        setLimitRupees(existing.credit_limit_paise ? String(Math.round(existing.credit_limit_paise / 100)) : '');
      } else {
        setName('');
        setBillingDay('1');
        setDueDay('20');
        setLimitRupees('');
      }
      setError(null);
      setTimeout(() => nameRef.current?.focus(), 350);
    }
  }, [isOpen, existing]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  async function handleSave() {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        billing_day: parseInt(billingDay, 10),
        due_day: parseInt(dueDay, 10),
        credit_limit_rupees: limitRupees ? parseFloat(limitRupees) : null,
      };
      const url    = existing ? `/api/cards/${existing.id}` : '/api/cards';
      const method = existing ? 'PUT' : 'POST';
      const res    = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
      const res = await fetch(`/api/cards/${existing.id}`, { method: 'DELETE' });
      if (res.ok) { onSaved(); onClose(); }
      else {
        const d = await res.json() as { error?: string };
        setError(d.error ?? 'Delete failed');
      }
    } catch {
      setError('Network error — try again');
    } finally {
      setDeleting(false);
    }
  }

  const inputClass = 'bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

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
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border-2" />
        </div>

        <div className="px-6 pb-10 pt-4 flex flex-col gap-5 max-h-[85dvh] overflow-y-auto">
          <h2 className="text-text font-bold text-lg">
            {existing ? 'Edit card' : 'Add card'}
          </h2>

          {/* Card name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">Card name</label>
            <input
              ref={nameRef}
              type="text"
              value={name}
              onChange={e => { setName(e.target.value); setError(null); }}
              placeholder="e.g. HDFC Millennia"
              maxLength={50}
              className={inputClass}
            />
          </div>

          {/* Billing day + Due day */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">
                Statement date
              </label>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  value={billingDay}
                  onChange={e => setBillingDay(e.target.value)}
                  className={`${inputClass} pr-12 w-full`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-text-3 text-xs pointer-events-none">
                  of month
                </span>
              </div>
              <p className="text-text-3 text-[10px]">Day your bill generates</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">
                Due date
              </label>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={e => setDueDay(e.target.value)}
                  className={`${inputClass} pr-12 w-full`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-text-3 text-xs pointer-events-none">
                  of month
                </span>
              </div>
              <p className="text-text-3 text-[10px]">Day payment is due</p>
            </div>
          </div>

          {/* Credit limit (optional) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">
              Credit limit (optional)
            </label>
            <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 focus-within:border-accent/60 transition-colors">
              <span className="text-text-2 mr-2">₹</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={limitRupees}
                onChange={e => setLimitRupees(e.target.value)}
                placeholder="leave blank if unknown"
                className="flex-1 bg-transparent py-3 text-base text-text placeholder:text-text-3 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>

          {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={loading || !name.trim()}
              onClick={handleSave}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving…
                </>
              ) : existing ? 'Update Card' : 'Add Card'}
            </button>

            {existing && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="w-full h-12 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 text-danger font-semibold text-sm hover:bg-red-500/20 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-40"
              >
                {deleting ? 'Removing…' : 'Remove Card'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
