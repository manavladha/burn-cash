'use client';

import { useState } from 'react';
import { BudgetSheet } from './BudgetSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatMonth } from '../lib/format';
import { getCategoryEmoji, getCategoryLabel } from '../lib/categories';
import { ArrowLeftIcon } from './icons';
import type { BudgetWithSpend, CategorySpend } from '../lib/db';

interface BudgetsPageProps {
  budgets:     BudgetWithSpend[];
  unbudgeted:  CategorySpend[];
  month:       string;
}

interface SheetState {
  category: string;
  existing: { id: number; budget_paise: number } | null;
}

function pct(spent: number, budget: number): number {
  if (budget === 0) return 0;
  return Math.round((spent / budget) * 100);
}

function barColor(p: number): string {
  if (p >= 100) return 'bg-danger';
  if (p >= 80)  return 'bg-want';
  return 'bg-success';
}

function statusLabel(p: number): { text: string; color: string } | null {
  if (p >= 100) return { text: 'OVER BUDGET', color: 'text-danger' };
  if (p >= 80)  return { text: 'ALMOST FULL', color: 'text-want' };
  return null;
}

export function BudgetsPage({ budgets: initialBudgets, unbudgeted: initialUnbudgeted, month }: BudgetsPageProps) {
  const [sheet, setSheet] = useState<SheetState | null>(null);

  function openSheet(category: string, existing: { id: number; budget_paise: number } | null) {
    setSheet({ category, existing });
  }

  function handleSaved() {
    window.location.reload();
  }

  const totalBudgeted = initialBudgets.reduce((sum, b) => sum + b.budget_paise, 0);
  const totalSpent    = initialBudgets.reduce((sum, b) => sum + b.spent_paise, 0);
  const overCount     = initialBudgets.filter(b => b.spent_paise >= b.budget_paise).length;

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      {/* ── Header ── */}
      <header className="px-5 pt-12 pb-5">
        <a href="/settings" className="flex items-center gap-1.5 text-text-3 hover:text-text-2 transition-colors text-xs mb-3 w-fit">
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          Settings
        </a>
        <p className="text-text-3 text-xs uppercase tracking-widest">{formatMonth(month)}</p>
        <h1 className="text-text font-bold text-2xl">Budgets</h1>
        {initialBudgets.length > 0 && (
          <p className="text-text-3 text-sm mt-1">
            {formatINR(totalSpent)} spent of {formatINR(totalBudgeted)} budgeted
            {overCount > 0 && (
              <span className="text-danger font-semibold"> · {overCount} over</span>
            )}
          </p>
        )}
      </header>

      <main className="flex-1 flex flex-col gap-4 px-5 pb-28">

        {/* ── Budgeted categories ── */}
        {initialBudgets.length > 0 && (
          <section className="flex flex-col gap-2">
            {initialBudgets.map(b => {
              const p      = pct(b.spent_paise, b.budget_paise);
              const bar    = barColor(p);
              const status = statusLabel(p);
              const clamp  = Math.min(p, 100);

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => openSheet(b.category, { id: b.id, budget_paise: b.budget_paise })}
                  className="bg-surface border border-border rounded-[var(--radius-lg)] p-4 text-left hover:bg-surface-2 transition-colors active:scale-[0.99] cursor-pointer w-full"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">{getCategoryEmoji(b.category)}</span>
                      <span className="text-text font-semibold text-sm">{getCategoryLabel(b.category)}</span>
                      {status && (
                        <span className={`text-[10px] font-bold ${status.color} uppercase`}>
                          {status.text}
                        </span>
                      )}
                    </div>
                    <span className={`text-xs font-bold ${p >= 100 ? 'text-danger' : p >= 80 ? 'text-want' : 'text-success'}`}>
                      {p}%
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden mb-2">
                    <div
                      className={`h-full ${bar} rounded-full transition-[width] duration-500`}
                      style={{ width: `${clamp}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-text-2 text-xs">{formatINR(b.spent_paise)} spent</span>
                    <span className="text-text-3 text-xs">of {formatINR(b.budget_paise)}</span>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* ── Unbudgeted categories ── */}
        {initialUnbudgeted.length > 0 && (
          <section>
            <p className="text-text-3 text-xs uppercase tracking-widest mb-2.5 px-1">
              No limit set
            </p>
            <div className="flex flex-col gap-2">
              {initialUnbudgeted.map(u => (
                <button
                  key={u.category}
                  type="button"
                  onClick={() => openSheet(u.category, null)}
                  className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center justify-between hover:bg-surface-2 transition-colors active:scale-[0.99] cursor-pointer w-full"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">{getCategoryEmoji(u.category)}</span>
                    <div className="text-left">
                      <p className="text-text font-semibold text-sm">{getCategoryLabel(u.category)}</p>
                      <p className="text-text-3 text-xs">{formatINR(u.spent_paise)} spent · no limit</p>
                    </div>
                  </div>
                  <span className="text-accent-2 text-sm font-semibold">+ Set limit</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── Empty state ── */}
        {initialBudgets.length === 0 && initialUnbudgeted.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-20">
            <span className="text-5xl">📊</span>
            <p className="text-text font-semibold text-lg">No budgets yet</p>
            <p className="text-text-3 text-sm max-w-[220px]">
              Add some expenses first, then come back to set limits.
            </p>
          </div>
        )}
      </main>

      {/* ── Bottom nav ── */}
      <BottomNav active="settings" />

      {/* ── Budget sheet ── */}
      {sheet && (
        <BudgetSheet
          isOpen={!!sheet}
          onClose={() => setSheet(null)}
          onSaved={handleSaved}
          category={sheet.category}
          existing={sheet.existing}
          month={month}
        />
      )}
    </div>
  );
}
