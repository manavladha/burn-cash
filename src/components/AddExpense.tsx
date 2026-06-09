'use client';

import { useState, useEffect } from 'react';
import { CATEGORIES } from '../lib/categories';
import { todayISO } from '../lib/format';
import { UsersIcon, PlusIcon, XMarkIcon } from './icons';

interface CardOption {
  id:   number;
  name: string;
}

interface SplitPerson {
  key:    string;
  name:   string;
  rupees: string;
}

function uid() { return Math.random().toString(36).slice(2); }

type Bucket = 'need' | 'want' | 'hotm';
type Step   = 'amount' | 'details';

const NUMPAD = ['1','2','3','4','5','6','7','8','9','','0','⌫'];
const MAX_DIGITS = 7; // ₹99,99,999

const BUCKET_CONFIG: Record<Bucket, { label: string; sub: string; color: string; bg: string; border: string; glow: string }> = {
  need: {
    label: 'Need',
    sub:   'Essential spend',
    color: 'text-need',
    bg:    'bg-red-500/10',
    border:'border-need/30',
    glow:  'shadow-[0_0_20px_rgba(239,68,68,0.25)]',
  },
  want: {
    label: 'Want',
    sub:   'Nice to have',
    color: 'text-want',
    bg:    'bg-amber-500/10',
    border:'border-want/30',
    glow:  'shadow-[0_0_20px_rgba(245,158,11,0.25)]',
  },
  hotm: {
    label: 'Impulse',
    sub:   'Heat of the moment',
    color: 'text-hotm',
    bg:    'bg-purple-500/10',
    border:'border-hotm/30',
    glow:  'shadow-[0_0_20px_rgba(168,85,247,0.25)]',
  },
};

interface AddExpenseProps {
  isOpen: boolean;
  onClose: () => void;
  onAdded: () => void;
}

export function AddExpense({ isOpen, onClose, onAdded }: AddExpenseProps) {
  const [step,         setStep]         = useState<Step>('amount');
  const [digits,       setDigits]       = useState('');
  const [bucket,       setBucket]       = useState<Bucket | null>(null);
  const [category,     setCategory]     = useState<string | null>(null);
  const [cardId,       setCardId]       = useState<number | null>(null);
  const [note,         setNote]         = useState('');
  const [date,         setDate]         = useState(todayISO());
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState<string | null>(null);
  const [cards,        setCards]        = useState<CardOption[]>([]);
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPeople,  setSplitPeople]  = useState<SplitPerson[]>([{ key: uid(), name: '', rupees: '' }]);

  // Reset + fetch cards when opened
  useEffect(() => {
    if (isOpen) {
      setStep('amount');
      setDigits('');
      setBucket(null);
      setCategory(null);
      setCardId(null);
      setNote('');
      setDate(todayISO());
      setError(null);
      setSplitEnabled(false);
      setSplitPeople([{ key: uid(), name: '', rupees: '' }]);
      // Fetch user's cards for the card picker
      fetch('/api/cards')
        .then(r => r.json())
        .then((data: CardOption[]) => setCards(Array.isArray(data) ? data : []))
        .catch(() => setCards([]));
    }
  }, [isOpen]);

  // Prevent body scroll when open
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  function handleNumpad(key: string) {
    if (key === '⌫') {
      setDigits(d => d.slice(0, -1));
      return;
    }
    if (key === '') return;
    setDigits(d => d.length >= MAX_DIGITS ? d : d + key);
  }

  const rupees     = parseInt(digits || '0', 10);
  const paise      = rupees * 100;
  const displayAmt = rupees === 0
    ? '0'
    : new Intl.NumberFormat('en-IN').format(rupees);

  async function handleSubmit() {
    if (!bucket || !category) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount_paise: paise, bucket, category,
          note: note || null, expense_date: date, card_id: cardId,
          ...(splitEnabled && splitPeople.some(p => p.name.trim() && parseFloat(p.rupees) > 0)
            ? {
                split_participants: splitPeople
                  .filter(p => p.name.trim() && parseFloat(p.rupees) > 0)
                  .map(p => ({ name: p.name.trim(), amount_paise: Math.round(parseFloat(p.rupees) * 100) })),
              }
            : {}),
        }),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong');
      } else {
        onAdded();
        onClose();
      }
    } catch {
      setError('Network error — try again');
    } finally {
      setLoading(false);
    }
  }

  const canProceed = rupees > 0;
  const canSubmit  = !!bucket && !!category && rupees > 0;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/75 transition-opacity duration-300"
        style={{ opacity: isOpen ? 1 : 0, pointerEvents: isOpen ? 'auto' : 'none' }}
      />

      {/* Sheet */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 bg-surface border-t border-border rounded-t-[var(--radius-2xl)] transition-transform duration-[350ms] [transition-timing-function:cubic-bezier(0.32,0.72,0,1)]"
        style={{ transform: isOpen ? 'translate3d(0,0,0)' : 'translate3d(0,100%,0)', willChange: 'transform' }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border-2" />
        </div>

        {step === 'amount' && (
          <div className="flex flex-col px-6 pb-8 pt-2 gap-6">
            {/* Amount display */}
            <div className="text-center py-4">
              <p className="text-text-3 text-xs uppercase tracking-widest mb-1">Amount</p>
              <div className="flex items-start justify-center gap-1">
                <span className="text-text-2 text-3xl font-medium mt-2">₹</span>
                <span className={`text-6xl font-black tracking-tight leading-none transition-colors ${rupees > 0 ? 'text-text' : 'text-text-3'}`}>
                  {displayAmt}
                </span>
              </div>
            </div>

            {/* Numpad */}
            <div className="grid grid-cols-3 gap-2.5">
              {NUMPAD.map((key, i) => {
                if (key === '') return <div key={i} />;
                const isDelete = key === '⌫';
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleNumpad(key)}
                    className={[
                      'h-14 rounded-[var(--radius-md)] text-xl font-semibold',
                      'flex items-center justify-center transition-[background-color,transform] duration-100',
                      'active:scale-95 cursor-pointer select-none',
                      isDelete
                        ? 'bg-surface-2 border border-border text-text-2 hover:text-danger'
                        : 'bg-surface-2 border border-border text-text hover:bg-surface-3',
                    ].join(' ')}
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!canProceed}
              onClick={() => setStep('details')}
              className="w-full h-[72px] rounded-[var(--radius-md)] font-bold text-lg transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed bg-accent text-white shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98]"
            >
              Continue →
            </button>
          </div>
        )}

        {step === 'details' && (
          <div className="flex flex-col px-6 pb-12 pt-2 gap-5 max-h-[85dvh] overflow-y-auto">
            {/* Back + amount summary */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('amount')}
                className="text-text-2 hover:text-text text-sm flex items-center gap-1 cursor-pointer transition-colors"
              >
                ← Back
              </button>
              <div className="text-right">
                <span className="text-2xl font-black text-text">₹{displayAmt}</span>
              </div>
            </div>

            {/* Bucket picker */}
            <div>
              <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5">What kind of spend?</p>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(BUCKET_CONFIG) as Bucket[]).map(b => {
                  const cfg = BUCKET_CONFIG[b];
                  const selected = bucket === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBucket(b)}
                      className={[
                        'flex flex-col items-center justify-center gap-1 py-3.5 px-2 rounded-[var(--radius-md)] border transition-[background-color,transform] duration-150 cursor-pointer',
                        selected
                          ? `${cfg.bg} ${cfg.border} ${cfg.glow}`
                          : 'bg-surface-2 border-border hover:bg-surface-3',
                      ].join(' ')}
                    >
                      <span className={`text-sm font-bold ${selected ? cfg.color : 'text-text'}`}>
                        {cfg.label}
                      </span>
                      <span className="text-[10px] text-text-3 text-center leading-tight">
                        {cfg.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category picker */}
            <div>
              <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5">Category</p>
              <div className="grid grid-cols-4 gap-2">
                {CATEGORIES.map(cat => {
                  const selected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={[
                        'flex flex-col items-center gap-1 py-2.5 rounded-[var(--radius-md)] border transition-[background-color,transform] duration-150 cursor-pointer',
                        selected
                          ? 'bg-accent/15 border-accent/40 shadow-[0_0_12px_rgba(124,58,237,0.2)]'
                          : 'bg-surface-2 border-border hover:bg-surface-3',
                      ].join(' ')}
                    >
                      <span className="text-xl leading-none">{cat.emoji}</span>
                      <span className={`text-[10px] font-medium ${selected ? 'text-accent-2' : 'text-text-3'}`}>
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card picker (only shown if user has cards) */}
            {cards.length > 0 && (
              <div>
                <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5">Charged to</p>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {/* None option */}
                  <button
                    type="button"
                    onClick={() => setCardId(null)}
                    className={[
                      'shrink-0 px-3 py-2 rounded-[var(--radius-md)] border text-xs font-semibold transition-[background-color,transform] duration-150 cursor-pointer',
                      cardId === null
                        ? 'bg-surface-3 border-border-2 text-text'
                        : 'bg-surface-2 border-border text-text-3 hover:bg-surface-3',
                    ].join(' ')}
                  >
                    💵 Cash / UPI
                  </button>
                  {cards.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCardId(c.id)}
                      className={[
                        'shrink-0 px-3 py-2 rounded-[var(--radius-md)] border text-xs font-semibold transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap',
                        cardId === c.id
                          ? 'bg-accent/15 border-accent/40 text-accent-2 shadow-[0_0_10px_rgba(124,58,237,0.2)]'
                          : 'bg-surface-2 border-border text-text-3 hover:bg-surface-3',
                      ].join(' ')}
                    >
                      💳 {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Note + date */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-text-3 text-xs uppercase tracking-widest">Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="optional"
                  maxLength={200}
                  className="bg-surface-2 border border-border rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-text placeholder:text-text-3 focus:border-accent/60 transition-colors"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-text-3 text-xs uppercase tracking-widest">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="bg-surface-2 border border-border rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-text focus:border-accent/60 transition-colors [color-scheme:dark]"
                />
              </div>
            </div>

            {/* Split toggle */}
            <div>
              <button
                type="button"
                onClick={() => setSplitEnabled(e => !e)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-[var(--radius-md)] border transition-colors cursor-pointer ${splitEnabled ? 'bg-accent/10 border-accent/30' : 'bg-surface-2 border-border hover:bg-surface-3'}`}
              >
                <div className="flex items-center gap-2.5">
                  <UsersIcon className={`w-4 h-4 ${splitEnabled ? 'text-accent-2' : 'text-text-3'}`} />
                  <span className={`text-sm font-semibold ${splitEnabled ? 'text-accent-2' : 'text-text-3'}`}>
                    Split with others
                  </span>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative ${splitEnabled ? 'bg-accent' : 'bg-surface-3'}`}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${splitEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </div>
              </button>

              {splitEnabled && (
                <div className="mt-3 flex flex-col gap-2.5 animate-fade-in">
                  {splitPeople.map((person, i) => (
                    <div key={person.key} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={person.name}
                        onChange={e => setSplitPeople(prev => prev.map(p => p.key === person.key ? { ...p, name: e.target.value } : p))}
                        placeholder={`Person ${i + 1}`}
                        className="flex-1 bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 py-2.5 text-text placeholder:text-text-3 text-sm focus:border-accent/60 transition-colors"
                      />
                      <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-2.5 focus-within:border-accent/60 transition-colors w-24 shrink-0">
                        <span className="text-text-3 text-xs mr-1">₹</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={person.rupees}
                          onChange={e => setSplitPeople(prev => prev.map(p => p.key === person.key ? { ...p, rupees: e.target.value } : p))}
                          placeholder="0"
                          className="flex-1 bg-transparent py-2.5 text-sm text-text focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      {splitPeople.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSplitPeople(prev => prev.filter(p => p.key !== person.key))}
                          className="text-text-3 hover:text-danger transition-colors cursor-pointer shrink-0"
                        >
                          <XMarkIcon className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSplitPeople(prev => [...prev, { key: uid(), name: '', rupees: '' }])}
                    className="flex items-center gap-1.5 text-accent-2 text-xs font-semibold cursor-pointer hover:text-accent transition-colors self-start"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    Add person
                  </button>
                  {(() => {
                    const othersTotal = splitPeople.reduce((s, p) => s + (parseFloat(p.rupees) || 0), 0);
                    const youPay = Math.max(0, rupees - othersTotal);
                    return othersTotal > 0 ? (
                      <div className="flex justify-between text-xs px-1">
                        <span className="text-text-3">Others owe you: <span className="text-text font-semibold">₹{othersTotal.toLocaleString('en-IN')}</span></span>
                        <span className="text-text-3">Your share: <span className="text-accent-2 font-semibold">₹{youPay.toLocaleString('en-IN')}</span></span>
                      </div>
                    ) : null;
                  })()}
                </div>
              )}
            </div>

            {error && (
              <p className="text-danger text-sm animate-fade-in">{error}</p>
            )}

            {/* Submit */}
            <button
              type="button"
              disabled={!canSubmit || loading}
              onClick={handleSubmit}
              className="w-full h-[72px] rounded-[var(--radius-md)] font-bold text-lg transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed bg-accent text-white shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Adding…
                </>
              ) : (
                `Add ₹${displayAmt}`
              )}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
