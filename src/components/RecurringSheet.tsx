'use client';

import { useState, useEffect } from 'react';
import { CATEGORIES } from '../lib/categories';
import { todayISO } from '../lib/format';
import type { RecurringRow } from '../lib/db';

const BUCKET_CONFIG = {
  need: { label: 'Need',    color: 'text-need', bg: 'bg-red-500/10',    border: 'border-need/30'  },
  want: { label: 'Want',    color: 'text-want', bg: 'bg-amber-500/10',  border: 'border-want/30'  },
  hotm: { label: 'Impulse', color: 'text-hotm', bg: 'bg-purple-500/10', border: 'border-hotm/30'  },
} as const;

const FREQ_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly',  label: 'Weekly'  },
  { value: 'daily',   label: 'Daily'   },
] as const;

interface RecurringSheetProps {
  isOpen:   boolean;
  onClose:  () => void;
  onSaved:  () => void;
  existing: RecurringRow | null;
}

export function RecurringSheet({ isOpen, onClose, onSaved, existing }: RecurringSheetProps) {
  const [amountRupees, setAmountRupees] = useState('');
  const [category,     setCategory]     = useState('other');
  const [bucket,       setBucket]       = useState<'need' | 'want' | 'hotm'>('need');
  const [note,         setNote]         = useState('');
  const [frequency,    setFrequency]    = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [nextDue,      setNextDue]      = useState(todayISO());
  const [active,       setActive]       = useState(true);
  const [loading,      setLoading]      = useState(false);
  const [deleting,     setDeleting]     = useState(false);
  const [error,        setError]        = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (existing) {
        setAmountRupees(String(Math.round(existing.amount_paise / 100)));
        setCategory(existing.category);
        setBucket(existing.bucket);
        setNote(existing.note ?? '');
        setFrequency(existing.frequency);
        setNextDue(existing.next_due);
        setActive(existing.active === 1);
      } else {
        setAmountRupees('');
        setCategory('other');
        setBucket('need');
        setNote('');
        setFrequency('monthly');
        setNextDue(todayISO());
        setActive(true);
      }
      setError(null);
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
        amount_rupees: parseFloat(amountRupees),
        category, bucket, note: note || null, frequency, next_due: nextDue,
        ...(existing ? { active } : {}),
      };
      const url    = existing ? `/api/recurring/${existing.id}` : '/api/recurring';
      const method = existing ? 'PUT' : 'POST';
      const res    = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) setError(data.error ?? 'Something went wrong');
      else { onSaved(); onClose(); }
    } catch { setError('Network error — try again'); }
    finally { setLoading(false); }
  }

  async function handleDelete() {
    if (!existing) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/recurring/${existing.id}`, { method: 'DELETE' });
      if (res.ok) { onSaved(); onClose(); }
      else {
        const d = await res.json() as { error?: string };
        setError(d.error ?? 'Delete failed');
      }
    } catch { setError('Network error — try again'); }
    finally { setDeleting(false); }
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
          <h2 className="text-text font-bold text-lg">
            {existing ? 'Edit recurring' : 'Add recurring expense'}
          </h2>

          {/* Note / name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-text-3 text-xs uppercase tracking-widest">Name / note</label>
            <input
              type="text"
              value={note}
              onChange={e => { setNote(e.target.value); setError(null); }}
              placeholder="e.g. Netflix, Gym, Rent"
              maxLength={200}
              autoFocus
              className={inputClass}
            />
          </div>

          {/* Amount + Frequency */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Amount (₹)</label>
              <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 focus-within:border-accent/60 transition-colors">
                <span className="text-text-2 mr-1.5 text-sm">₹</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={amountRupees}
                  onChange={e => setAmountRupees(e.target.value)}
                  placeholder="649"
                  className="flex-1 bg-transparent py-3 text-base text-text placeholder:text-text-3 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Frequency</label>
              <div className="flex gap-1.5 h-[50px]">
                {FREQ_OPTIONS.map(f => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFrequency(f.value)}
                    className={`flex-1 rounded-[var(--radius-md)] border text-xs font-semibold transition-[background-color,transform] cursor-pointer ${frequency === f.value ? 'bg-accent/15 border-accent/40 text-accent-2' : 'bg-surface-2 border-border text-text-3'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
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

          {/* Next due + pause toggle */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">Next due</label>
              <input
                type="date"
                value={nextDue}
                onChange={e => setNextDue(e.target.value)}
                className={`${inputClass} [color-scheme:dark]`}
              />
            </div>
            {existing && (
              <div className="flex flex-col gap-1.5">
                <label className="text-text-3 text-xs uppercase tracking-widest">Status</label>
                <button
                  type="button"
                  onClick={() => setActive(a => !a)}
                  className={`h-[50px] rounded-[var(--radius-md)] border text-sm font-semibold transition-[background-color,transform] cursor-pointer ${active ? 'bg-success/10 border-success/30 text-success' : 'bg-surface-2 border-border text-text-3'}`}
                >
                  {active ? '▶ Active' : '⏸ Paused'}
                </button>
              </div>
            )}
          </div>

          {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              disabled={loading || !amountRupees || !note.trim()}
              onClick={handleSave}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving…</> : existing ? 'Update' : 'Add Recurring'}
            </button>
            {existing && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="w-full h-12 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 text-danger font-semibold text-sm hover:bg-red-500/20 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40"
              >
                {deleting ? 'Removing…' : 'Remove'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
