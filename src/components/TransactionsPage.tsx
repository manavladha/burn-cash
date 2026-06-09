'use client';

import { useState } from 'react';
import { ExpenseSheet } from './ExpenseSheet';
import { BottomNav } from './BottomNav';
import { formatINR, formatMonth, formatDate } from '../lib/format';
import { getCategoryEmoji, getCategoryLabel } from '../lib/categories';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import type { ExpenseWithCard } from '../lib/db';
import type { ExpenseRow } from '../lib/db';

interface TransactionsPageProps {
  expenses: ExpenseWithCard[];
  month:    string; // YYYY-MM
}

type BucketFilter = 'all' | 'need' | 'want' | 'hotm';

const BUCKET_META = {
  need: { label: 'Need',    color: 'text-need',   bg: 'bg-need/10',   border: 'border-need/30'  },
  want: { label: 'Want',    color: 'text-want',   bg: 'bg-want/10',   border: 'border-want/30'  },
  hotm: { label: 'Impulse', color: 'text-hotm',   bg: 'bg-hotm/10',   border: 'border-hotm/30'  },
};

function prevMonth(m: string) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function nextMonth(m: string) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function TransactionsPage({ expenses: initial, month: initialMonth }: TransactionsPageProps) {
  const [month,          setMonth]          = useState(initialMonth);
  const [expenses,       setExpenses]       = useState(initial);
  const [loading,        setLoading]        = useState(false);
  const [bucketFilter,   setBucketFilter]   = useState<BucketFilter>('all');
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);

  async function goToMonth(m: string) {
    setLoading(true);
    setBucketFilter('all');
    try {
      const res  = await fetch(`/api/expenses?month=${m}`);
      const data = await res.json() as ExpenseWithCard[];
      setExpenses(Array.isArray(data) ? data : []);
      setMonth(m);
    } catch {
      // keep current
    } finally {
      setLoading(false);
    }
  }

  const isCurrentMonth = month === (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  })();

  const filtered = bucketFilter === 'all'
    ? expenses
    : expenses.filter(e => e.bucket === bucketFilter);

  const total = filtered.reduce((s, e) => s + e.amount_paise, 0);

  // Group by date (YYYY-MM-DD)
  const grouped = filtered.reduce<Record<string, ExpenseWithCard[]>>((acc, exp) => {
    if (!acc[exp.expense_date]) acc[exp.expense_date] = [];
    acc[exp.expense_date].push(exp);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort().reverse();

  function handleDeleted(id: number) {
    setExpenses(prev => prev.filter(e => e.id !== id));
    setEditingExpense(null);
  }

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      {/* ── Header ── */}
      <header className="px-5 pt-12 pb-4">
        <h1 className="text-text font-bold text-2xl mb-4">Transactions</h1>

        {/* Month navigator */}
        <div className="flex items-center justify-between bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => goToMonth(prevMonth(month))}
            disabled={loading}
            className="text-text-2 hover:text-text transition-colors cursor-pointer p-1 disabled:opacity-40"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <div className="text-center">
            <p className="text-text font-semibold text-sm">{formatMonth(month)}</p>
            {!loading && (
              <p className="text-text-3 text-xs">{formatINR(total)} · {filtered.length} expenses</p>
            )}
            {loading && <p className="text-text-3 text-xs">Loading…</p>}
          </div>
          <button
            type="button"
            onClick={() => goToMonth(nextMonth(month))}
            disabled={loading || isCurrentMonth}
            className="text-text-2 hover:text-text transition-colors cursor-pointer p-1 disabled:opacity-30"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Bucket filter */}
        <div className="flex gap-2 mt-3 overflow-x-auto pb-0.5 scrollbar-none">
          {(['all', 'need', 'want', 'hotm'] as const).map(f => {
            const active = bucketFilter === f;
            const meta   = f !== 'all' ? BUCKET_META[f] : null;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setBucketFilter(f)}
                className={[
                  'shrink-0 h-8 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border',
                  active && f === 'all'
                    ? 'bg-surface-3 border-border-2 text-text'
                    : active && meta
                    ? `${meta.bg} ${meta.border} ${meta.color}`
                    : 'bg-surface-2 border-border text-text-3 hover:bg-surface-3',
                ].join(' ')}
              >
                {f === 'all' ? 'All' : meta!.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-0 px-5 pb-28">
        {filtered.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center gap-3 text-center py-20">
            <span className="text-4xl">🪹</span>
            <p className="text-text font-semibold">No expenses</p>
            <p className="text-text-3 text-sm">
              {bucketFilter === 'all'
                ? 'Nothing logged this month yet'
                : `No ${BUCKET_META[bucketFilter].label.toLowerCase()} expenses this month`}
            </p>
          </div>
        )}

        {sortedDates.map(date => {
          const dayTotal = grouped[date].reduce((s, e) => s + e.amount_paise, 0);
          return (
            <div key={date} className="mb-4">
              {/* Date header */}
              <div className="flex items-center justify-between py-2 mb-1">
                <p className="text-text-3 text-xs font-semibold uppercase tracking-widest">
                  {formatDate(date)}
                </p>
                <p className="text-text-3 text-xs">{formatINR(dayTotal)}</p>
              </div>

              {/* Expense rows */}
              <div className="flex flex-col gap-1.5">
                {grouped[date].map(exp => {
                  const meta = BUCKET_META[exp.bucket];
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setEditingExpense(exp)}
                      className="bg-surface border border-border rounded-[var(--radius-lg)] px-4 py-3 flex items-center gap-3 w-full text-left hover:bg-surface-2 active:scale-[0.99] transition-[background-color,transform] cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-[var(--radius-md)] bg-surface-2 border border-border flex items-center justify-center text-lg shrink-0">
                        {getCategoryEmoji(exp.category)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-text font-semibold text-sm truncate">
                          {exp.note || getCategoryLabel(exp.category)}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`text-[10px] font-bold uppercase ${meta.color}`}>
                            {meta.label}
                          </span>
                          {exp.card_name && (
                            <>
                              <span className="text-text-3 text-[10px]">·</span>
                              <span className="text-text-3 text-[10px] truncate">{exp.card_name}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <p className="text-text font-bold text-sm">{formatINR(exp.amount_paise)}</p>
                        <ChevronRightIcon className="w-3.5 h-3.5 text-text-3" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </main>

      <BottomNav active="transactions" />

      <ExpenseSheet
        isOpen={!!editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={() => goToMonth(month)}
        onDeleted={handleDeleted}
        expense={editingExpense}
      />
    </div>
  );
}
