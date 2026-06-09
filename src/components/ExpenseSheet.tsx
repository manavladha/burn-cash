'use client';

import { useState, useEffect } from 'react';
import { CATEGORIES } from '../lib/categories';
import type { ExpenseRow } from '../lib/db';

const BUCKET_CONFIG = {
  need: { label: 'Need',    color: 'text-need', bg: 'bg-red-500/10',    border: 'border-need/30'  },
  want: { label: 'Want',    color: 'text-want', bg: 'bg-amber-500/10',  border: 'border-want/30'  },
  hotm: { label: 'Impulse', color: 'text-hotm', bg: 'bg-purple-500/10', border: 'border-hotm/30'  },
} as const;

interface CardOption {
  id:   number;
  name: string;
}

interface ExpenseSheetProps {
  isOpen:   boolean;
  onClose:  () => void;
  onSaved:  () => void;
  onDeleted:(id: number) => void;  // optimistic delete callback
  expense:  ExpenseRow | null;
}

export function ExpenseSheet({ isOpen, onClose, onSaved, onDeleted, expense }: ExpenseSheetProps) {
  const [rupees,    setRupees]    = useState('');
  const [bucket,    setBucket]    = useState<'need' | 'want' | 'hotm'>('need');
  const [category,  setCategory]  = useState('other');
  const [note,      setNote]      = useState('');
  const [date,      setDate]      = useState('');
  const [cardId,    setCardId]    = useState<number | null>(null);
  const [cards,     setCards]     = useState<CardOption[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [deleting,  setDeleting]  = useState(false);
  const [confirmDel,setConfirmDel]= useState(false);
  const [error,     setError]     = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && expense) {
      setRupees(String(Math.round(expense.amount_paise / 100)));
      setBucket(expense.bucket);
      setCategory(expense.category);
      setNote(expense.note ?? '');
      setDate(expense.expense_date);
      setCardId(expense.card_id);
      setError(null);
      setConfirmDel(false);
      // Fetch cards for card picker
      fetch('/api/cards')
        .then(r => r.json())
        .then((data: CardOption[]) => setCards(Array.isArray(data) ? data : []))
        .catch(() => setCards([]));
    }
  }, [isOpen, expense]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  async function handleSave() {
    if (!expense) return;
    const amount = parseFloat(rupees);
    if (!amount || amount <= 0) { setError('Enter a valid amount'); return; }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/expenses/${expense.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount_paise:  Math.round(amount * 100),
          bucket, category,
          note:          note || null,
          expense_date:  date,
          card_id:       cardId,
        }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) setError(data.error ?? 'Something went wrong');
      else { onSaved(); onClose(); }
    } catch { setError('Network error — try again'); }
    finally { setLoading(false); }
  }

  async function handleDelete() {
    if (!expense) return;
    setDeleting(true);
    // Optimistic: tell parent to remove from list immediately
    onDeleted(expense.id);
    onClose();
    try {
      const res = await fetch(`/api/expenses/${expense.id}`, { method: 'DELETE' });
      if (!res.ok) onSaved(); // revert via full reload
    } catch {
      onSaved(); // reload to revert
    } finally {
      setDeleting(false);
    }
  }

  const inputClass = 'bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 text-text placeholder:text-text-3 text-base focus:border-accent/60 transition-colors w-full';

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
          <div className="flex items-center justify-between">
            <h2 className="text-text font-bold text-lg">Edit expense</h2>
            <button
              type="button"
              onClick={onClose}
              className="text-text-3 hover:text-text-2 cursor-pointer text-xl leading-none px-1 transition-colors"
            >
              ×
            </button>
          </div>

          {/* Amount */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">Amount</label>
            <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 focus-within:border-accent/60 transition-colors">
              <span className="text-text-2 text-xl font-medium mr-2">₹</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={rupees}
                onChange={e => { setRupees(e.target.value); setError(null); }}
                className="flex-1 bg-transparent py-3.5 text-2xl font-bold text-text focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                autoFocus
              />
            </div>
          </div>

          {/* Bucket */}
          <div>
            <label className="text-text-3 text-xs uppercase tracking-widest mb-2 block">Type</label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(BUCKET_CONFIG) as Array<'need' | 'want' | 'hotm'>).map(b => {
                const cfg = BUCKET_CONFIG[b];
                const sel = bucket === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBucket(b)}
                    className={`py-3 rounded-[var(--radius-md)] border text-sm font-semibold transition-[background-color,transform] cursor-pointer ${sel ? `${cfg.bg} ${cfg.border}` : 'bg-surface-2 border-border'}`}
                  >
                    <span className={sel ? cfg.color : 'text-text-3'}>{cfg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="text-text-3 text-xs uppercase tracking-widest mb-2 block">Category</label>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORIES.map(cat => {
                const sel = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-[var(--radius-md)] border transition-[background-color,transform] cursor-pointer ${sel ? 'bg-accent/15 border-accent/40' : 'bg-surface-2 border-border'}`}
                  >
                    <span className="text-xl leading-none">{cat.emoji}</span>
                    <span className={`text-[10px] font-medium ${sel ? 'text-accent-2' : 'text-text-3'}`}>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note + date — stacked to prevent date picker overflow on iOS */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Note</label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="optional"
                maxLength={200}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5 overflow-hidden min-w-0">
              <label className="text-text-3 text-xs uppercase tracking-widest">Date</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className={`${inputClass} [color-scheme:dark] appearance-none min-w-0`}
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
                  💵 Cash / UPI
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
              disabled={loading}
              onClick={handleSave}
              className="w-full h-[72px] rounded-[var(--radius-md)] bg-accent text-white font-bold text-lg shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving…</>
              ) : 'Save changes'}
            </button>

            {confirmDel ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="flex-1 h-12 rounded-[var(--radius-md)] bg-red-500/15 border border-red-500/30 text-danger font-bold text-sm cursor-pointer hover:bg-red-500/25 transition-colors disabled:opacity-50"
                >
                  {deleting ? 'Deleting…' : 'Yes, delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDel(false)}
                  className="flex-1 h-12 rounded-[var(--radius-md)] bg-surface-2 border border-border text-text-3 font-semibold text-sm cursor-pointer hover:bg-surface-3 transition-colors"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDel(true)}
                className="w-full h-12 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 text-danger font-semibold text-sm hover:bg-red-500/20 active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
              >
                Delete expense
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
