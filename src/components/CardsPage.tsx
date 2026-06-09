'use client';

import { useState } from 'react';
import { CardSheet } from './CardSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatINRCompact } from '../lib/format';
import { formatCycleDates } from '../lib/billing';
import { ArrowLeftIcon } from './icons';
import type { CreditCard } from '../lib/db';

// Assembled server-side in cards.astro
export interface CardWithCycle extends CreditCard {
  cycle_start:      string;  // YYYY-MM-DD
  cycle_end:        string;  // YYYY-MM-DD
  days_elapsed:     number;
  total_days:       number;
  spent_paise:      number;
  projected_paise:  number;
}

interface CardsPageProps {
  cards: CardWithCycle[];
}

export function CardsPage({ cards: initialCards }: CardsPageProps) {
  const [sheet, setSheet] = useState<{ card: CreditCard | null }>({ card: null });
  const [sheetOpen, setSheetOpen] = useState(false);

  function openNew()              { setSheet({ card: null }); setSheetOpen(true); }
  function openEdit(c: CreditCard){ setSheet({ card: c });    setSheetOpen(true); }
  function handleSaved()          { window.location.reload(); }

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      {/* ── Header ── */}
      <header className="px-5 pt-12 pb-5">
        <a href="/settings" className="flex items-center gap-1.5 text-text-3 hover:text-text-2 transition-colors text-xs mb-3 w-fit">
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          Settings
        </a>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-text-3 text-xs uppercase tracking-widest">Credit cards</p>
            <h1 className="text-text font-bold text-2xl">Cards</h1>
          </div>
        <button
          type="button"
          onClick={openNew}
          className="h-9 px-4 rounded-[var(--radius-md)] bg-accent text-white text-sm font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer shadow-[0_0_16px_rgba(124,58,237,0.3)]"
        >
          + Add card
        </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-4 px-5 pb-28">
        {initialCards.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-20">
            <span className="text-5xl">💳</span>
            <p className="text-text font-semibold text-lg">No cards yet</p>
            <p className="text-text-3 text-sm max-w-[220px]">
              Add a card to track spend by billing cycle and predict your bill.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="mt-2 h-12 px-6 rounded-[var(--radius-md)] bg-accent text-white font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer"
            >
              Add your first card
            </button>
          </div>
        ) : (
          initialCards.map(card => {
            const cycleProgress = Math.round((card.days_elapsed / card.total_days) * 100);
            const utilizationPct = card.credit_limit_paise && card.credit_limit_paise > 0
              ? Math.round((card.spent_paise / card.credit_limit_paise) * 100)
              : null;

            const overLimit = utilizationPct != null && utilizationPct >= 100;
            const nearLimit = utilizationPct != null && utilizationPct >= 80 && !overLimit;

            return (
              <div
                key={card.id}
                className="bg-surface border border-border rounded-[var(--radius-xl)] p-5 relative overflow-hidden"
              >
                {/* subtle top gradient */}
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />

                {/* Card header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">💳</span>
                    <div>
                      <p className="text-text font-bold text-base leading-tight">{card.name}</p>
                      <p className="text-text-3 text-xs mt-0.5">
                        {formatCycleDates(card.cycle_start, card.cycle_end)}
                        {' · '}
                        {card.days_elapsed}/{card.total_days} days
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(card)}
                    className="text-text-3 hover:text-text-2 text-sm transition-colors cursor-pointer px-2 py-1"
                  >
                    ✏️
                  </button>
                </div>

                {/* Stats row */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-surface-2 rounded-[var(--radius-md)] p-3">
                    <p className="text-text-3 text-[10px] uppercase tracking-wider mb-1">Spent this cycle</p>
                    <p className="text-text font-bold text-xl leading-none">
                      {card.spent_paise === 0 ? '₹0' : formatINRCompact(card.spent_paise)}
                    </p>
                    {card.spent_paise > 0 && (
                      <p className="text-text-3 text-xs mt-0.5">{formatINR(card.spent_paise)}</p>
                    )}
                  </div>
                  <div className="bg-surface-2 rounded-[var(--radius-md)] p-3">
                    <p className="text-text-3 text-[10px] uppercase tracking-wider mb-1">Projected bill</p>
                    {card.projected_paise === 0 ? (
                      <p className="text-text-3 font-semibold text-sm">No data yet</p>
                    ) : (
                      <>
                        <p className="text-accent-2 font-bold text-xl leading-none">
                          {formatINRCompact(card.projected_paise)}
                        </p>
                        <p className="text-text-3 text-xs mt-0.5">
                          ₹{Math.round(card.spent_paise / card.days_elapsed / 100).toLocaleString('en-IN')}/day avg
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Cycle progress bar */}
                <div className="mb-3">
                  <div className="flex justify-between items-center mb-1.5">
                    <p className="text-text-3 text-[10px] uppercase tracking-wider">Cycle progress</p>
                    <p className="text-text-3 text-[10px]">{cycleProgress}%</p>
                  </div>
                  <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full transition-[width] duration-500"
                      style={{ width: `${cycleProgress}%` }}
                    />
                  </div>
                </div>

                {/* Credit utilization bar (if limit set) */}
                {utilizationPct !== null && (
                  <div className="mb-3">
                    <div className="flex justify-between items-center mb-1.5">
                      <p className="text-text-3 text-[10px] uppercase tracking-wider">Credit used</p>
                      <p className={`text-[10px] font-bold ${overLimit ? 'text-danger' : nearLimit ? 'text-want' : 'text-success'}`}>
                        {utilizationPct}%
                        {overLimit && ' · OVER LIMIT'}
                      </p>
                    </div>
                    <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${overLimit ? 'bg-danger' : nearLimit ? 'bg-want' : 'bg-success'}`}
                        style={{ width: `${Math.min(utilizationPct, 100)}%` }}
                      />
                    </div>
                    <p className="text-text-3 text-[10px] mt-1">
                      {formatINR(card.spent_paise)} of {formatINR(card.credit_limit_paise!)} limit
                    </p>
                  </div>
                )}

                {/* Due date */}
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-[10px]">📅</span>
                  <p className="text-text-3 text-xs">
                    Payment due on the <span className="text-text-2 font-semibold">{card.due_day}th</span> of each month
                  </p>
                </div>
              </div>
            );
          })
        )}
      </main>

      <BottomNav active="dashboard" />

      <CardSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={handleSaved}
        existing={sheet.card}
      />
    </div>
  );
}
