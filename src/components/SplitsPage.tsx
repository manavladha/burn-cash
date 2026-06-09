'use client';

import { useState } from 'react';
import { CreateSplitSheet } from './CreateSplitSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatDate } from '../lib/format';
import type { SplitWithParticipants } from '../lib/db';

interface SplitsPageProps {
  splits: SplitWithParticipants[];
}

export function SplitsPage({ splits: initialSplits }: SplitsPageProps) {
  const [splits,      setSplits]      = useState(initialSplits);
  const [sheetOpen,   setSheetOpen]   = useState(false);
  const [settling,    setSettling]    = useState<number | null>(null); // participant id
  const [deleting,    setDeleting]    = useState<number | null>(null); // split id
  const [confirmDel,  setConfirmDel]  = useState<number | null>(null);

  function handleSaved() { window.location.reload(); }

  const activeSplits   = splits.filter(s => s.settled === 0);
  const settledSplits  = splits.filter(s => s.settled === 1);
  const pendingTotal   = activeSplits
    .flatMap(s => s.participants)
    .filter(p => !p.settled_at)
    .reduce((sum, p) => sum + p.amount_paise, 0);

  async function handleSettle(splitId: number, pid: number) {
    if (settling === pid) return;
    setSettling(pid);

    const now = Math.floor(Date.now() / 1000);
    // Optimistic update
    setSplits(prev => prev.map(s => {
      if (s.id !== splitId) return s;
      const updatedParts = s.participants.map(p =>
        p.id === pid ? { ...p, settled_at: now } : p
      );
      const allSettled = updatedParts.every(p => p.settled_at !== null);
      return { ...s, participants: updatedParts, settled: allSettled ? 1 : 0 };
    }));

    try {
      const res = await fetch(`/api/splits/participants/${pid}/settle`, { method: 'POST' });
      if (!res.ok) setSplits(initialSplits); // revert
    } catch {
      setSplits(initialSplits);
    } finally {
      setSettling(null);
    }
  }

  async function handleDelete(splitId: number) {
    setDeleting(splitId);
    // Optimistic remove
    setSplits(prev => prev.filter(s => s.id !== splitId));
    try {
      const res = await fetch(`/api/splits/${splitId}`, { method: 'DELETE' });
      if (!res.ok) setSplits(initialSplits);
    } catch {
      setSplits(initialSplits);
    } finally {
      setDeleting(null);
      setConfirmDel(null);
    }
  }

  function SplitCard({ split }: { split: SplitWithParticipants }) {
    const pendingParts = split.participants.filter(p => !p.settled_at);
    const pendingAmt   = pendingParts.reduce((s, p) => s + p.amount_paise, 0);
    const isAllSettled = split.settled === 1;

    return (
      <div className={`bg-surface border rounded-[var(--radius-xl)] p-5 transition-opacity ${isAllSettled ? 'border-border/50 opacity-60' : 'border-border'}`}>
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-text font-bold text-base leading-tight">{split.title}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-text-3 text-xs">{formatDate(split.split_date)}</span>
              <span className="text-text-3 text-[10px]">·</span>
              <span className="text-text-3 text-xs">{formatINR(split.total_paise)} total</span>
            </div>
          </div>
          {!isAllSettled && pendingAmt > 0 && (
            <div className="text-right shrink-0 ml-2">
              <p className="text-xs text-text-3">Pending</p>
              <p className="text-accent-2 font-bold text-sm">{formatINR(pendingAmt)}</p>
            </div>
          )}
          {isAllSettled && (
            <span className="text-success text-xs font-bold shrink-0 ml-2">✓ SETTLED</span>
          )}
        </div>

        {/* Participants */}
        <div className="flex flex-col gap-2 mb-4">
          {split.participants.map(p => {
            const isSettled   = !!p.settled_at;
            const isSettling  = settling === p.id;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between py-2 border-b last:border-0 transition-opacity ${isSettled ? 'border-border/30 opacity-50' : 'border-border/50'}`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${isSettled ? 'bg-surface-2' : 'bg-accent/15'}`}>
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className={`font-semibold text-sm ${isSettled ? 'text-text-3 line-through' : 'text-text'}`}>
                      {p.name}
                    </p>
                    {isSettled && p.settled_at && (
                      <p className="text-text-3 text-[10px]">
                        Settled {formatDate(new Date(p.settled_at * 1000).toISOString().slice(0, 10))}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <p className={`font-bold text-sm ${isSettled ? 'text-text-3' : 'text-text'}`}>
                    {formatINR(p.amount_paise)}
                  </p>
                  {!isSettled && (
                    <button
                      type="button"
                      disabled={isSettling}
                      onClick={() => handleSettle(split.id, p.id)}
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-success/10 border border-success/30 text-success text-[10px] font-bold hover:bg-success/20 active:scale-95 transition-[background-color,transform] cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    >
                      {isSettling
                        ? <span className="w-2.5 h-2.5 border border-success border-t-transparent rounded-full animate-spin" />
                        : '✓ Paid'
                      }
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Delete */}
        {confirmDel === split.id ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleDelete(split.id)}
              disabled={deleting === split.id}
              className="flex-1 h-9 rounded-[var(--radius-md)] bg-red-500/15 border border-red-500/30 text-danger text-xs font-bold cursor-pointer hover:bg-red-500/25 transition-colors disabled:opacity-50"
            >
              {deleting === split.id ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDel(null)}
              className="flex-1 h-9 rounded-[var(--radius-md)] bg-surface-2 border border-border text-text-3 text-xs font-semibold cursor-pointer hover:bg-surface-3 transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDel(split.id)}
            className="text-text-3 text-xs hover:text-danger cursor-pointer transition-colors"
          >
            Delete split
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      <header className="flex items-center justify-between px-5 pt-12 pb-5">
        <div>
          <p className="text-text-3 text-xs uppercase tracking-widest">Group expenses</p>
          <h1 className="text-text font-bold text-2xl">Splits</h1>
          {pendingTotal > 0 && (
            <p className="text-text-3 text-sm mt-0.5">{formatINR(pendingTotal)} pending from others</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="h-9 px-4 rounded-[var(--radius-md)] bg-accent text-white text-sm font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer shadow-[0_0_16px_rgba(124,58,237,0.3)]"
        >
          + New split
        </button>
      </header>

      <main className="flex-1 flex flex-col gap-4 px-5 pb-28">
        {splits.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-20">
            <span className="text-5xl">💸</span>
            <p className="text-text font-semibold text-lg">No splits yet</p>
            <p className="text-text-3 text-sm max-w-[240px]">
              Track who owes you from group trips, dinners, or any shared expense.
            </p>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="mt-2 h-12 px-6 rounded-[var(--radius-md)] bg-accent text-white font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer"
            >
              Create first split
            </button>
          </div>
        )}

        {activeSplits.map(s => <SplitCard key={s.id} split={s} />)}

        {settledSplits.length > 0 && (
          <>
            <p className="text-text-3 text-xs uppercase tracking-widest px-1 pt-2">Settled</p>
            {settledSplits.map(s => <SplitCard key={s.id} split={s} />)}
          </>
        )}
      </main>

      <BottomNav active="dashboard" />

      <CreateSplitSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}
