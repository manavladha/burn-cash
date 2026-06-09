'use client';

import { useState, useEffect } from 'react';
import { todayISO } from '../lib/format';

type Step = 'details' | 'participants';

interface ParticipantDraft {
  key:    string;
  name:   string;
  rupees: string;
}

interface CreateSplitSheetProps {
  isOpen:  boolean;
  onClose: () => void;
  onSaved: () => void;
}

function uid() { return Math.random().toString(36).slice(2); }

export function CreateSplitSheet({ isOpen, onClose, onSaved }: CreateSplitSheetProps) {
  const [step,         setStep]         = useState<Step>('details');
  const [title,        setTitle]        = useState('');
  const [splitDate,    setSplitDate]    = useState(todayISO());
  const [totalRupees,  setTotalRupees]  = useState('');
  const [participants, setParticipants] = useState<ParticipantDraft[]>([
    { key: uid(), name: '', rupees: '' },
  ]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep('details');
      setTitle('');
      setSplitDate(todayISO());
      setTotalRupees('');
      setParticipants([{ key: uid(), name: '', rupees: '' }]);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const total     = parseFloat(totalRupees) || 0;
  const partSum   = participants.reduce((s, p) => s + (parseFloat(p.rupees) || 0), 0);
  const yourShare = Math.max(0, total - partSum);

  function addParticipant() {
    setParticipants(p => [...p, { key: uid(), name: '', rupees: '' }]);
  }

  function removeParticipant(key: string) {
    if (participants.length <= 1) return;
    setParticipants(p => p.filter(x => x.key !== key));
  }

  function updateParticipant(key: string, field: 'name' | 'rupees', value: string) {
    setParticipants(p => p.map(x => x.key === key ? { ...x, [field]: value } : x));
  }

  function equalSplit() {
    if (total <= 0) return;
    const count     = participants.length + 1; // +1 for user
    const shareRup  = Math.floor((total / count) * 100) / 100;
    setParticipants(p => p.map(x => ({ ...x, rupees: String(shareRup) })));
  }

  function handleDetailsNext() {
    if (!title.trim())           { setError('Title is required'); return; }
    if (!total || total <= 0)    { setError('Enter the total bill amount'); return; }
    if (!splitDate)              { setError('Date is required'); return; }
    setError(null);
    setStep('participants');
  }

  async function handleSubmit() {
    const validParts = participants.filter(p => p.name.trim() && parseFloat(p.rupees) > 0);
    if (validParts.length === 0) { setError('Add at least one participant with a valid amount'); return; }

    for (const p of validParts) {
      if (!p.name.trim()) { setError('All participants need a name'); return; }
      if (!(parseFloat(p.rupees) > 0)) { setError(`Enter an amount for ${p.name}`); return; }
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        title:        title.trim(),
        total_paise:  Math.round(total * 100),
        split_date:   splitDate,
        participants: validParts.map(p => ({
          name:         p.name.trim(),
          amount_paise: Math.round(parseFloat(p.rupees) * 100),
        })),
      };
      const res  = await fetch('/api/splits', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body:   JSON.stringify(payload),
      });
      const data = await res.json() as { ok?: boolean; error?: string };
      if (!res.ok) setError(data.error ?? 'Something went wrong');
      else { onSaved(); onClose(); }
    } catch { setError('Network error — try again'); }
    finally { setLoading(false); }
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

        {/* ── Step 1: Details ── */}
        {step === 'details' && (
          <div className="px-6 pb-10 pt-4 flex flex-col gap-4">
            <h2 className="text-text font-bold text-lg">New split</h2>

            <div className="flex flex-col gap-1.5">
              <label className="text-text-3 text-xs uppercase tracking-widest">What for?</label>
              <input
                type="text"
                value={title}
                onChange={e => { setTitle(e.target.value); setError(null); }}
                placeholder="e.g. Goa trip, Dinner at Taj"
                autoFocus
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-text-3 text-xs uppercase tracking-widest">Total bill (₹)</label>
                <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 focus-within:border-accent/60 transition-colors">
                  <span className="text-text-2 mr-1.5 text-sm">₹</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={totalRupees}
                    onChange={e => setTotalRupees(e.target.value)}
                    placeholder="3,000"
                    className="flex-1 bg-transparent py-3 text-base text-text placeholder:text-text-3 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-text-3 text-xs uppercase tracking-widest">Date</label>
                <input
                  type="date"
                  value={splitDate}
                  onChange={e => setSplitDate(e.target.value)}
                  className={`${inputClass} [color-scheme:dark]`}
                />
              </div>
            </div>

            {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

            <button
              type="button"
              disabled={!title.trim() || !total}
              onClick={handleDetailsNext}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40"
            >
              Add people →
            </button>
          </div>
        )}

        {/* ── Step 2: Participants ── */}
        {step === 'participants' && (
          <div className="px-6 pb-10 pt-4 flex flex-col gap-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => { setStep('details'); setError(null); }}
                className="text-text-2 text-sm cursor-pointer hover:text-text transition-colors"
              >
                ← Back
              </button>
              <p className="text-text font-bold">{title} · ₹{parseFloat(totalRupees).toLocaleString('en-IN')}</p>
            </div>

            {/* Equal split button */}
            {total > 0 && participants.length > 0 && (
              <button
                type="button"
                onClick={equalSplit}
                className="h-9 px-4 rounded-[var(--radius-md)] bg-surface-2 border border-border text-text-2 text-sm hover:bg-surface-3 transition-colors cursor-pointer self-start"
              >
                ÷ Equal split ({participants.length + 1} people)
              </button>
            )}

            {/* Participant rows */}
            <div className="flex flex-col gap-2.5">
              {participants.map((p, i) => (
                <div key={p.key} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={p.name}
                    onChange={e => updateParticipant(p.key, 'name', e.target.value)}
                    placeholder={`Person ${i + 1}`}
                    className="flex-1 bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 py-3 text-text placeholder:text-text-3 text-sm focus:border-accent/60 transition-colors"
                  />
                  <div className="flex items-center bg-surface-2 border border-border rounded-[var(--radius-md)] px-3 focus-within:border-accent/60 transition-colors w-28 shrink-0">
                    <span className="text-text-3 text-xs mr-1">₹</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      value={p.rupees}
                      onChange={e => updateParticipant(p.key, 'rupees', e.target.value)}
                      placeholder="0"
                      className="flex-1 bg-transparent py-3 text-sm text-text focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  {participants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeParticipant(p.key)}
                      className="text-text-3 hover:text-danger text-xl leading-none cursor-pointer transition-colors px-1 shrink-0"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addParticipant}
              className="h-10 rounded-[var(--radius-md)] border border-border-2 border-dashed text-text-3 text-sm hover:text-text hover:border-border transition-colors cursor-pointer"
            >
              + Add person
            </button>

            {/* Summary */}
            <div className="bg-surface-2 border border-border rounded-[var(--radius-md)] px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-text-3 text-xs">Total owed to you</p>
                <p className="text-text font-bold">{partSum > 0 ? `₹${partSum.toLocaleString('en-IN')}` : '₹0'}</p>
              </div>
              <div className="text-right">
                <p className="text-text-3 text-xs">Your share</p>
                <p className={`font-bold ${yourShare > 0 ? 'text-accent-2' : 'text-text-3'}`}>
                  {yourShare > 0 ? `₹${yourShare.toLocaleString('en-IN')}` : '—'}
                </p>
              </div>
            </div>

            {error && <p className="text-danger text-sm animate-fade-in">{error}</p>}

            <button
              type="button"
              disabled={loading}
              onClick={handleSubmit}
              className="w-full h-14 rounded-[var(--radius-md)] bg-accent text-white font-bold text-base shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving…</>
              ) : 'Create Split'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
