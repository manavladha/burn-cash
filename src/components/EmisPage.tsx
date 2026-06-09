'use client';

import { useState } from 'react';
import { EmiSheet } from './EmiSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatINRCompact } from '../lib/format';
import { ArrowLeftIcon, CheckIcon, CalendarDaysIcon } from './icons';
import type { EmiRow, CreditCard } from '../lib/db';

interface EmisPageProps {
  emis:  EmiRow[];
  cards: CreditCard[];
}

function getNextDueDate(startDate: string, paidInstallments: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const due = new Date(y, m - 1 + paidInstallments, d);
  return due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function EmisPage({ emis: initialEmis, cards }: EmisPageProps) {
  const [emis,      setEmis]      = useState(initialEmis);
  const [sheet,     setSheet]     = useState<EmiRow | null | undefined>(undefined); // undefined = closed
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paying,    setPaying]    = useState<number | null>(null);

  function openNew()              { setSheet(null); setSheetOpen(true); }
  function openEdit(e: EmiRow)    { setSheet(e);    setSheetOpen(true); }
  function handleSaved()          { window.location.reload(); }

  async function handleMarkPaid(emiId: number) {
    if (paying === emiId) return;
    setPaying(emiId);

    // Optimistic update
    setEmis(prev => prev.map(e =>
      e.id === emiId && e.paid_installments < e.total_installments
        ? { ...e, paid_installments: e.paid_installments + 1 }
        : e
    ));

    try {
      const res = await fetch(`/api/emis/${emiId}/pay`, { method: 'POST' });
      if (!res.ok) {
        // Revert on failure
        setEmis(initialEmis);
      }
    } catch {
      setEmis(initialEmis);
    } finally {
      setPaying(null);
    }
  }

  const activeEmis    = emis.filter(e => e.paid_installments < e.total_installments);
  const completedEmis = emis.filter(e => e.paid_installments >= e.total_installments);
  const monthlyTotal  = activeEmis.reduce((s, e) => s + e.monthly_paise, 0);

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
            <p className="text-text-3 text-xs uppercase tracking-widest">Installments</p>
            <h1 className="text-text font-bold text-2xl">EMIs</h1>
            {activeEmis.length > 0 && (
              <p className="text-text-3 text-sm mt-0.5">
                {formatINR(monthlyTotal)}/month committed
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={openNew}
            className="h-9 px-4 rounded-[var(--radius-md)] bg-accent text-white text-sm font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer shadow-[0_0_16px_rgba(124,58,237,0.3)]"
          >
            + Add EMI
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-3 px-5 pb-28">
        {emis.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-20">
            <span className="text-5xl">📋</span>
            <p className="text-text font-semibold text-lg">No EMIs tracked</p>
            <p className="text-text-3 text-sm max-w-[220px]">
              Add a loan or installment plan to track progress and stay on top of payments.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="mt-2 h-12 px-6 rounded-[var(--radius-md)] bg-accent text-white font-semibold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer"
            >
              Add first EMI
            </button>
          </div>
        )}

        {/* ── Active EMIs ── */}
        {activeEmis.map(emi => {
          const remaining  = emi.total_installments - emi.paid_installments;
          const paidPct    = Math.round((emi.paid_installments / emi.total_installments) * 100);
          const remainPaise= remaining * emi.monthly_paise;
          const nextDue    = getNextDueDate(emi.start_date, emi.paid_installments);
          const isPayingThis = paying === emi.id;

          return (
            <div
              key={emi.id}
              className="bg-surface border border-border rounded-[var(--radius-xl)] p-5 relative overflow-hidden"
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" />

              {/* Top row */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <p className="text-text font-bold text-base leading-tight truncate">{emi.name}</p>
                  <p className="text-text-3 text-xs mt-0.5">
                    {emi.paid_installments}/{emi.total_installments} paid
                    {emi.card_name && <span> · 💳 {emi.card_name}</span>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(emi)}
                  className="text-text-3 hover:text-text-2 ml-2 px-1 transition-colors cursor-pointer text-sm shrink-0"
                >
                  ✏️
                </button>
              </div>

              {/* Progress bar */}
              <div className="mb-3">
                <div className="h-2 bg-surface-3 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full transition-[width] duration-500"
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
                <p className="text-text-3 text-[10px] mt-1">{paidPct}% complete</p>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-2 mb-4">
                <div className="bg-surface-2 rounded-[var(--radius-md)] p-2.5 text-center">
                  <p className="text-text font-bold text-sm">{formatINRCompact(emi.monthly_paise)}</p>
                  <p className="text-text-3 text-[10px]">/month</p>
                </div>
                <div className="bg-surface-2 rounded-[var(--radius-md)] p-2.5 text-center">
                  <p className="text-text font-bold text-sm">{remaining}</p>
                  <p className="text-text-3 text-[10px]">left</p>
                </div>
                <div className="bg-surface-2 rounded-[var(--radius-md)] p-2.5 text-center">
                  <p className="text-accent-2 font-bold text-sm">{formatINRCompact(remainPaise)}</p>
                  <p className="text-text-3 text-[10px]">remaining</p>
                </div>
              </div>

              {/* Next due + mark paid */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <CalendarDaysIcon className="w-3.5 h-3.5 text-text-3" />
                  <p className="text-text-3 text-xs">Due {nextDue}</p>
                </div>
                <button
                  type="button"
                  disabled={isPayingThis}
                  onClick={() => handleMarkPaid(emi.id)}
                  className="h-8 px-3 rounded-[var(--radius-sm)] bg-success/15 border border-success/30 text-success text-xs font-semibold hover:bg-success/25 active:scale-95 transition-[background-color,transform] cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isPayingThis
                    ? <span className="w-3 h-3 border border-success border-t-transparent rounded-full animate-spin" />
                    : <CheckIcon className="w-3.5 h-3.5" />
                  }
                  <span>Mark paid</span>
                </button>
              </div>
            </div>
          );
        })}

        {/* ── Completed EMIs ── */}
        {completedEmis.length > 0 && (
          <>
            <p className="text-text-3 text-xs uppercase tracking-widest px-1 pt-2">Completed</p>
            {completedEmis.map(emi => (
              <div
                key={emi.id}
                className="bg-surface border border-border/50 rounded-[var(--radius-xl)] p-4 opacity-50 flex items-center justify-between"
              >
                <div>
                  <p className="text-text font-semibold text-sm">{emi.name}</p>
                  <p className="text-text-3 text-xs">
                    {emi.total_installments} installments · {formatINR(emi.total_paise)} total
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-success text-xs font-bold">DONE ✓</span>
                  <button
                    type="button"
                    onClick={() => openEdit(emi)}
                    className="text-text-3 text-sm px-1 cursor-pointer"
                  >
                    ✏️
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </main>

      <BottomNav active="dashboard" />

      <EmiSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={handleSaved}
        existing={sheet ?? null}
        cards={cards}
      />
    </div>
  );
}
