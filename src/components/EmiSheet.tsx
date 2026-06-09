'use client';

import { useState, useEffect, useRef } from 'react';
import { todayISO } from '../lib/format';
import type { EmiRow } from '../lib/db';
import type { CreditCard } from '../lib/db';

interface EmiSheetProps {
  isOpen:   boolean;
  onClose:  () => void;
  onSaved:  () => void;
  existing: EmiRow | null;
  cards:    CreditCard[];
}

export function EmiSheet({ isOpen, onClose, onSaved, existing, cards }: EmiSheetProps) {
  const [name,          setName]          = useState('');
  const [monthlyRupees, setMonthlyRupees] = useState('');
  const [totalCount,    setTotalCount]    = useState('');
  const [paidCount,     setPaidCount]     = useState('0');
  const [startDate,     setStartDate]     = useState(todayISO());
  const [cardId,        setCardId]        = useState<number | null>(null);
  const [loading,       setLoading]       = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (existing) {
        setName(existing.name);
        setMonthlyRupees(String(Math.round(existing.monthly_paise / 100)));
        setTotalCount(String(existing.total_installments));
        setPaidCount(String(existing.paid_installments));
        setStartDate(existing.start_date);
        setCardId(existing.card_id);
      } else {
        setName('');
        setMonthlyRupees('');
        setTotalCount('');
        setPaidCount('0');
        setStartDate(todayISO());
        setCardId(null);
      }
      setError(null);
      setTimeout(() => nameRef.current?.focus(), 350);
    }
  }, [isOpen, existing]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const monthly = parseFloat(monthlyRupees) || 0;
  const total   = parseInt(totalCount, 10)  || 0;
  const paid    = parseInt(paidCount, 10)   || 0;
  const previewTotal = monthly * total;

  async function handleSave() {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        monthly_rupees: monthly,
        total_installments: total,
        paid_installments: paid,
        start_date: startDate,
        card_id: cardId,
      };
      const url    = existing ? `/api/emis/${existing.id}` : '/api/emis';
      const method = existing ? 'PUT' : 'POST';
      const res    = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) { setError(data.error ?? 'Something went wrong'); }
      else { onSaved(); onClose(); }
    } catch { setError('Network error — try again'); }
    finally { setLoading(false); }
  }

  async function handleDelete() {
    if (!existing) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/emis/${existing.id}`, { method: 'DELETE' });
      if (res.ok) { onSaved(); onClose(); }
      else {
        const d = await res.json() as { error?: string };
        setError(d.error ?? 'Delete failed');
      }
    } catch { setError('Network error — try again'); }
    finally { setDeleting(false); }
  }

  const inputClass = 'bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors w-full';
  const numInputClass = `${inputClass} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`;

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

        <div className="px-6 pb-10 pt-4 flex flex-col gap-4 max-h-[90dvh] overflow-y-auto">
          <h2 className="text-text font-bold text-lg">{existing ? 'Edit EMI' : 'Add EMI'}</h2>

          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">Name</label>
            <input
              ref={nameRef}
              type="text"
              value={name}
              onChange={e => { setName(e.target.value); setError(null); }}
              placeholder="e.g. iPhone 15, Personal Loan"
              maxLength={100}
              className={inputClass}
            />
          </div>

          {/* Monthly + Total installments */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Monthly (₹)</label>
              <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 focus-within:border-accent/60 transition-colors">
                <span className="text-text-2 mr-1.5 text-sm">₹</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={monthlyRupees}
                  onChange={e => setMonthlyRupees(e.target.value)}
                  placeholder="5,000"
                  className="flex-1 bg-transparent py-3 text-base text-text placeholder:text-text-3 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Installments</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="360"
                value={totalCount}
                onChange={e => setTotalCount(e.target.value)}
                placeholder="12"
                className={numInputClass}
              />
            </div>
          </div>

          {/* Total preview */}
          {previewTotal > 0 && (
            <div className="bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 flex items-center justify-between">
              <span className="text-text-3 text-sm">Total loan value</span>
              <span className="text-accent-2 font-bold">
                ₹{previewTotal.toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {/* Already paid + start date */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Already paid</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={paidCount}
                onChange={e => setPaidCount(e.target.value)}
                className={numInputClass}
              />
              <p className="text-text-3 text-[10px]">For mid-way EMIs</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">First due date</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
          </div>

          {/* Card picker */}
          {cards.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Charged to</label>
              <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setCardId(null)}
                  className={`shrink-0 px-3 py-2 rounded-[var(--radius-md)] border text-xs font-semibold transition-[background-color,transform] cursor-pointer ${cardId === null ? 'bg-surface-3 border-border-2 text-text' : 'bg-surface-2 border-border text-text-3'}`}
                >
                  💵 Cash
                </button>
                {cards.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCardId(c.id)}
                    className={`shrink-0 px-3 py-2 rounded-[var(--radius-md)] border text-xs font-semibold transition-[background-color,transform] cursor-pointer whitespace-nowrap ${cardId === c.id ? 'bg-accent/15 border-accent/40 text-accent-2' : 'bg-surface-2 border-border text-text-3'}`}
                  >
                    💳 {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              disabled={loading || !name.trim() || !monthly || !total}
              onClick={handleSave}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving…</>
              ) : existing ? 'Update EMI' : 'Add EMI'}
            </button>
            {existing && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="w-full h-12 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 text-danger font-semibold text-sm hover:bg-red-500/20 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40"
              >
                {deleting ? 'Removing…' : 'Remove EMI'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
