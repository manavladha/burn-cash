'use client';

import { useState } from 'react';
import { RecurringSheet } from './RecurringSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatDate } from '../lib/format';
import { getCategoryEmoji, getCategoryLabel } from '../lib/categories';
import { ArrowLeftIcon } from './icons';
import type { RecurringRow } from '../lib/db';

interface RecurringPageProps {
  recurring: RecurringRow[];
  today:     string; // YYYY-MM-DD
}

const FREQ_LABEL: Record<string, string> = {
  daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly',
};

export function RecurringPage({ recurring: initialRecurring, today }: RecurringPageProps) {
  const [recurring,  setRecurring]  = useState(initialRecurring);
  const [sheet,      setSheet]      = useState<RecurringRow | null | undefined>(undefined);
  const [sheetOpen,  setSheetOpen]  = useState(false);
  const [logging,    setLogging]    = useState<number | null>(null);
  const [logError,   setLogError]   = useState<string | null>(null);

  function openNew()                { setSheet(null); setSheetOpen(true); }
  function openEdit(r: RecurringRow){ setSheet(r);    setSheetOpen(true); }
  function handleSaved()            { window.location.reload(); }

  async function handleLog(id: number) {
    if (logging === id) return;
    setLogging(id);
    setLogError(null);

    // Optimistic: advance next_due locally so item moves out of "due" section
    const item = recurring.find(r => r.id === id);
    const updatedRecurring = recurring.map(r => {
      if (r.id !== id) return r;
      // We don't know the exact next_due yet, but set it to far future to remove from due list
      return { ...r, next_due: '9999-12-31' };
    });
    setRecurring(updatedRecurring);

    try {
      const res  = await fetch(`/api/recurring/${id}/log`, { method: 'POST' });
      const data = await res.json() as { ok?: boolean; next_due?: string; error?: string };
      if (!res.ok) {
        setLogError(data.error ?? 'Failed to log');
        setRecurring(initialRecurring); // revert
      } else if (data.next_due) {
        // Apply real next_due
        setRecurring(prev => prev.map(r =>
          r.id === id ? { ...r, next_due: data.next_due! } : r
        ));
      }
    } catch {
      setLogError('Network error');
      setRecurring(initialRecurring);
    } finally {
      setLogging(null);
    }
  }

  const dueItems     = recurring.filter(r => r.active === 1 && r.next_due <= today);
  const upcomingItems= recurring.filter(r => r.active === 1 && r.next_due >  today);
  const pausedItems  = recurring.filter(r => r.active === 0);

  const monthlyCommit = upcomingItems
    .filter(r => r.frequency === 'monthly')
    .reduce((s, r) => s + r.amount_paise, 0);

  function RecurringCard({ item, isDue }: { item: RecurringRow; isDue: boolean }) {
    const isLogging = logging === item.id;
    return (
      <div className={`bg-surface border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center gap-3 ${isDue ? 'border-accent/30 bg-accent/5' : 'border-border'}`}>
        <div className="w-10 h-10 rounded-[var(--radius-md)] bg-surface-2 border border-border flex items-center justify-center text-xl shrink-0">
          {getCategoryEmoji(item.category)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-text font-semibold text-sm truncate">
            {item.note || getCategoryLabel(item.category)}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-text-3 text-xs">{FREQ_LABEL[item.frequency]}</span>
            <span className="text-text-3 text-[10px]">·</span>
            {isDue ? (
              <span className="text-accent-2 text-xs font-semibold">Due {formatDate(item.next_due)}</span>
            ) : (
              <span className="text-text-3 text-xs">Next {formatDate(item.next_due)}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-text font-bold text-sm">{formatINR(item.amount_paise)}</span>
          {isDue ? (
            <button
              type="button"
              disabled={isLogging}
              onClick={() => handleLog(item.id)}
              className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent text-white text-xs font-bold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer disabled:opacity-50 flex items-center gap-1"
            >
              {isLogging
                ? <span className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                : '⚡ Log'
              }
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openEdit(item)}
              className="text-text-3 hover:text-text-2 text-sm cursor-pointer px-1"
            >
              ✏️
            </button>
          )}
          {!isDue && (
            <span /> // spacer handled by edit button
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      <header className="px-5 pt-12 pb-5">
        <a href="/settings" className="flex items-center gap-1.5 text-text-3 hover:text-text-2 transition-colors text-xs mb-3 w-fit">
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          Settings
        </a>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-text-3 text-xs uppercase tracking-widest">Auto-expenses</p>
            <h1 className="text-text font-bold text-2xl">Recurring</h1>
            {monthlyCommit > 0 && (
              <p className="text-text-3 text-sm mt-0.5">{formatINR(monthlyCommit)}/month in subscriptions</p>
            )}
          </div>
          <button
            type="button"
            onClick={openNew}
            className="h-9 px-4 rounded-[var(--radius-md)] bg-accent text-white text-sm font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer shadow-[0_0_16px_rgba(124,58,237,0.3)]"
          >
            + Add
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-4 px-5 pb-28">
        {logError && (
          <p className="text-danger text-sm bg-red-500/10 border border-red-500/20 rounded-[var(--radius-md)] px-4 py-3 animate-fade-in">
            {logError}
          </p>
        )}

        {/* Due / overdue */}
        {dueItems.length > 0 && (
          <section>
            <p className="text-accent-2 text-xs font-bold uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
              <span>⚡</span> Due now
            </p>
            <div className="flex flex-col gap-2">
              {dueItems.map(r => <RecurringCard key={r.id} item={r} isDue />)}
            </div>
          </section>
        )}

        {/* Upcoming */}
        {upcomingItems.length > 0 && (
          <section>
            <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5">Upcoming</p>
            <div className="flex flex-col gap-2">
              {upcomingItems.map(r => (
                <div key={r.id} className="flex items-center">
                  <div className="flex-1">
                    <RecurringCard item={r} isDue={false} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Paused */}
        {pausedItems.length > 0 && (
          <section>
            <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5">Paused</p>
            <div className="flex flex-col gap-2 opacity-50">
              {pausedItems.map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openEdit(r)}
                  className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center gap-3 w-full cursor-pointer hover:bg-surface-2 transition-colors"
                >
                  <span className="text-xl">{getCategoryEmoji(r.category)}</span>
                  <div className="flex-1 text-left">
                    <p className="text-text font-semibold text-sm">{r.note || getCategoryLabel(r.category)}</p>
                    <p className="text-text-3 text-xs">{FREQ_LABEL[r.frequency]} · {formatINR(r.amount_paise)}</p>
                  </div>
                  <span className="text-text-3 text-xs">⏸ Paused</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {recurring.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-20">
            <span className="text-5xl">🔁</span>
            <p className="text-text font-semibold text-lg">No recurring expenses</p>
            <p className="text-text-3 text-sm max-w-[240px]">
              Add Netflix, rent, gym — any expense that repeats. Log them with one tap when due.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="mt-2 h-12 px-6 rounded-[var(--radius-md)] bg-accent text-white font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer"
            >
              Add first recurring
            </button>
          </div>
        )}
      </main>

      <BottomNav active="dashboard" />

      <RecurringSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={handleSaved}
        existing={sheet ?? null}
      />
    </div>
  );
}
