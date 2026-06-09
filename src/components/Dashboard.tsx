'use client';

import { useState } from 'react';
import { ExpenseSheet } from './ExpenseSheet';
import { BottomNav } from './BottomNav';
import { Cog6ToothIcon } from './icons';
import { formatINR, formatINRCompact, formatDate, formatMonth } from '../lib/format';
import { getCategoryEmoji, getCategoryLabel } from '../lib/categories';
import type { ExpenseRow, BucketTotals, BudgetWithSpend, RecurringRow } from '../lib/db';

interface SplitSummary {
  count:       number;
  total_paise: number;
}

interface EmiSummary {
  count:         number;
  monthly_paise: number;
}

interface DashboardProps {
  displayName:   string;
  monthTotal:    number;
  buckets:       BucketTotals;
  recent:        ExpenseRow[];
  budgetAlerts:  BudgetWithSpend[];
  emiSummary:    EmiSummary;
  dueRecurring:  RecurringRow[];
  splitSummary:  SplitSummary;
  month:         string;
}

const BUCKET_META = {
  need: { label: 'Need',    color: 'text-need', bar: 'bg-need', ring: 'border-need/40' },
  want: { label: 'Want',    color: 'text-want', bar: 'bg-want', ring: 'border-want/40' },
  hotm: { label: 'Impulse', color: 'text-hotm', bar: 'bg-hotm', ring: 'border-hotm/40' },
};

export function Dashboard({
  displayName, monthTotal, buckets, recent, budgetAlerts, emiSummary, dueRecurring: initialDue, splitSummary, month,
}: DashboardProps) {
  const [dueRecurring,   setDueRecurring]   = useState(initialDue);
  const [loggingId,      setLoggingId]      = useState<number | null>(null);
  const [recentExpenses, setRecentExpenses] = useState(recent);
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);

  async function handleLogRecurring(id: number) {
    if (loggingId === id) return;
    setLoggingId(id);
    // Optimistically remove from due list
    setDueRecurring(prev => prev.filter(r => r.id !== id));
    try {
      const res = await fetch(`/api/recurring/${id}/log`, { method: 'POST' });
      if (!res.ok) setDueRecurring(initialDue); // revert
      else window.location.reload(); // refresh totals
    } catch {
      setDueRecurring(initialDue);
    } finally {
      setLoggingId(null);
    }
  }

  const totalBuckets = buckets.need + buckets.want + buckets.hotm;

  function bucketPct(val: number) {
    if (totalBuckets === 0) return 0;
    return Math.round((val / totalBuckets) * 100);
  }

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      {/* ── Header ── */}
      <header className="flex items-center justify-between px-5 pt-12 pb-4">
        <div>
          <p className="text-text-3 text-xs uppercase tracking-widest">{formatMonth(month)}</p>
          <h1 className="text-text font-bold text-xl">Hey, {displayName} 👋</h1>
        </div>
        <a
          href="/settings"
          className="text-text-3 hover:text-text-2 transition-colors p-1 -mr-1"
          aria-label="Settings"
        >
          <Cog6ToothIcon className="w-5 h-5" />
        </a>
      </header>

      <main className="flex-1 flex flex-col gap-5 px-5 pb-32">

        {/* ── Hero: Total spent ── */}
        <div className="bg-surface border border-border rounded-[var(--radius-xl)] p-5 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-accent/8 to-transparent rounded-[var(--radius-xl)]" />
          <div className="relative">
            <p className="text-text-3 text-xs uppercase tracking-widest mb-1">Total this month</p>
            {monthTotal === 0 ? (
              <p className="text-5xl font-black text-text-3">₹0</p>
            ) : (
              <p className="text-5xl font-black burn-text tracking-tight leading-none">
                {formatINRCompact(monthTotal)}
              </p>
            )}
            {monthTotal > 0 && (
              <p className="text-text-3 text-sm mt-1">{formatINR(monthTotal)} total</p>
            )}
          </div>
        </div>

        {/* ── Budget alerts ── */}
        {budgetAlerts.length > 0 && (
          <a
            href="/budgets"
            className="bg-red-500/8 border border-red-500/20 rounded-[var(--radius-lg)] px-4 py-3 flex items-center gap-3 hover:bg-red-500/12 transition-colors"
          >
            <span className="text-xl shrink-0">⚠️</span>
            <div className="flex-1 min-w-0">
              <p className="text-danger text-xs font-bold uppercase tracking-wider">Budget alert</p>
              <p className="text-text-2 text-sm truncate">
                {budgetAlerts.map(b => getCategoryLabel(b.category)).join(', ')}
                {' '}
                {budgetAlerts.length === 1
                  ? 'is over or near limit'
                  : 'are over or near limit'}
              </p>
            </div>
            <span className="text-text-3 text-sm shrink-0">→</span>
          </a>
        )}

        {/* ── Due recurring ── */}
        {dueRecurring.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-accent-2 text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
                <span>⚡</span> Log these
              </p>
              <a href="/recurring" className="text-text-3 text-xs hover:text-text-2 transition-colors">
                See all →
              </a>
            </div>
            {dueRecurring.map(r => (
              <div key={r.id} className="bg-surface border border-accent/20 rounded-[var(--radius-lg)] px-4 py-3 flex items-center gap-3">
                <span className="text-xl shrink-0">{getCategoryEmoji(r.category)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-text font-semibold text-sm truncate">
                    {r.note || getCategoryLabel(r.category)}
                  </p>
                  <p className="text-text-3 text-xs">{formatINR(r.amount_paise)} · {r.frequency}</p>
                </div>
                <button
                  type="button"
                  disabled={loggingId === r.id}
                  onClick={() => handleLogRecurring(r.id)}
                  className="h-8 px-3 rounded-[var(--radius-sm)] bg-accent text-white text-xs font-bold hover:bg-accent-2 active:scale-95 transition-[background-color,transform] cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                >
                  {loggingId === r.id
                    ? <span className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                    : '⚡ Log'
                  }
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ── Bucket breakdown ── */}
        <div className="grid grid-cols-3 gap-3">
          {(['need', 'want', 'hotm'] as const).map(b => {
            const meta  = BUCKET_META[b];
            const value = buckets[b];
            const p     = bucketPct(value);
            return (
              <div
                key={b}
                className={`bg-surface border ${meta.ring} rounded-[var(--radius-lg)] p-3.5 flex flex-col gap-2`}
              >
                <p className={`text-xs font-semibold uppercase tracking-wider ${meta.color}`}>
                  {meta.label}
                </p>
                <p className="text-text font-bold text-lg leading-none">
                  {value === 0 ? '—' : formatINRCompact(value)}
                </p>
                <div className="h-1 bg-surface-3 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${meta.bar} rounded-full transition-[width] duration-500`}
                    style={{ width: `${p}%` }}
                  />
                </div>
                <p className="text-text-3 text-[10px]">{p}% of spend</p>
              </div>
            );
          })}
        </div>

        {/* ── EMI summary ── */}
        {emiSummary.count > 0 && (
          <a
            href="/emis"
            className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center justify-between hover:bg-surface-2 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="text-xl">📋</span>
              <div>
                <p className="text-text font-semibold text-sm">
                  {emiSummary.count} active EMI{emiSummary.count > 1 ? 's' : ''}
                </p>
                <p className="text-text-3 text-xs">{formatINR(emiSummary.monthly_paise)}/month committed</p>
              </div>
            </div>
            <span className="text-text-3 text-sm">→</span>
          </a>
        )}

        {/* ── Splits pending ── */}
        {splitSummary.count > 0 && (
          <a
            href="/splits"
            className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center justify-between hover:bg-surface-2 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="text-xl">💸</span>
              <div>
                <p className="text-text font-semibold text-sm">
                  {splitSummary.count} {splitSummary.count === 1 ? 'person owes' : 'people owe'} you
                </p>
                <p className="text-text-3 text-xs">{formatINR(splitSummary.total_paise)} pending</p>
              </div>
            </div>
            <span className="text-text-3 text-sm">→</span>
          </a>
        )}

        {/* ── Recent expenses ── */}
        <div>
          <p className="text-text-2 text-sm font-semibold uppercase tracking-widest mb-3">Recent</p>

          {recentExpenses.length === 0 ? (
            <div className="bg-surface border border-border rounded-[var(--radius-xl)] p-8 flex flex-col items-center gap-3 text-center">
              <span className="text-4xl">💸</span>
              <p className="text-text font-semibold">No expenses yet</p>
              <p className="text-text-3 text-sm">Tap + to log your first one</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {recentExpenses.map(exp => {
                const meta = BUCKET_META[exp.bucket];
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => setEditingExpense(exp)}
                    className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3.5 flex items-center gap-3 w-full text-left hover:bg-surface-2 active:scale-[0.99] transition-[background-color,transform] cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-[var(--radius-md)] bg-surface-2 border border-border flex items-center justify-center text-xl shrink-0">
                      {getCategoryEmoji(exp.category)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-text font-semibold text-sm truncate">
                        {exp.note || getCategoryLabel(exp.category)}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`text-[10px] font-bold uppercase ${meta.color}`}>
                          {meta.label}
                        </span>
                        <span className="text-text-3 text-[10px]">{formatDate(exp.expense_date)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <p className="text-text font-bold text-sm">{formatINR(exp.amount_paise)}</p>
                      <span className="text-text-3 text-xs">›</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* ── Bottom nav (FAB is now inside the nav pill) ── */}
      <BottomNav active="dashboard" />

      {/* ── Edit Expense Sheet ── */}
      <ExpenseSheet
        isOpen={!!editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={() => window.location.reload()}
        onDeleted={(id) => {
          setRecentExpenses(prev => prev.filter(e => e.id !== id));
          setEditingExpense(null);
        }}
        expense={editingExpense}
      />
    </div>
  );
}
