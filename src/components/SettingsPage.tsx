'use client';

import { useState } from 'react';
import { BottomNav } from './BottomNav';
import {
  CreditCardIcon, CalendarDaysIcon, ChartBarIcon,
  ArrowRightOnRectangleIcon, ChevronRightIcon, ArrowLeftIcon,
} from './icons';
import type { SettingsCounts } from '../lib/db';

interface SettingsPageProps {
  displayName:  string;
  username:     string;
  counts:       SettingsCounts;
  budgetCount:  number;
}

interface FinanceLink {
  href:    string;
  Icon:    React.FC<React.SVGProps<SVGSVGElement>>;
  label:   string;
  sub:     string;
  count:   number;
  countLabel: string;
}

export function SettingsPage({ displayName, username, counts, budgetCount }: SettingsPageProps) {
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const initial = displayName.charAt(0).toUpperCase();

  const financeLinks: FinanceLink[] = [
    {
      href:       '/budgets',
      Icon:       ChartBarIcon,
      label:      'Budgets',
      sub:        'Monthly spend limits per category',
      count:      budgetCount,
      countLabel: budgetCount === 1 ? '1 budget' : `${budgetCount} budgets`,
    },
    {
      href:       '/cards',
      Icon:       CreditCardIcon,
      label:      'Credit Cards',
      sub:        'Billing cycles + bill predictor',
      count:      counts.cards,
      countLabel: counts.cards === 1 ? '1 card' : `${counts.cards} cards`,
    },
    {
      href:       '/emis',
      Icon:       CalendarDaysIcon,
      label:      'EMIs',
      sub:        'Track installment payments',
      count:      counts.emis,
      countLabel: counts.emis === 1 ? '1 active' : `${counts.emis} active`,
    },
    {
      href:       '/recurring',
      Icon:       ({ ...props }) => (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
      ),
      label:      'Recurring',
      sub:        'Subscriptions + regular bills',
      count:      counts.recurring,
      countLabel: counts.recurring === 1 ? '1 active' : `${counts.recurring} active`,
    },
  ];

  return (
    <div className="min-h-dvh bg-bg flex flex-col max-w-lg mx-auto">
      {/* ── Header ── */}
      <header className="flex items-center gap-3 px-5 pt-12 pb-6">
        <a href="/dashboard" className="text-text-3 hover:text-text-2 transition-colors p-1 -ml-1">
          <ArrowLeftIcon className="w-5 h-5" />
        </a>
        <h1 className="text-text font-bold text-xl">Settings</h1>
      </header>

      <main className="flex-1 flex flex-col gap-5 px-5 pb-28">

        {/* ── Profile card ── */}
        <div className="bg-surface border border-border rounded-[var(--radius-xl)] p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center shrink-0">
            <span className="text-accent-2 text-2xl font-black">{initial}</span>
          </div>
          <div>
            <p className="text-text font-bold text-lg leading-tight">{displayName}</p>
            <p className="text-text-3 text-sm mt-0.5">@{username}</p>
          </div>
        </div>

        {/* ── Finance section ── */}
        <div>
          <p className="text-text-3 text-xs uppercase tracking-widest mb-2 px-1">Finances</p>
          <div className="bg-surface border border-border rounded-[var(--radius-xl)] overflow-hidden divide-y divide-border">
            {financeLinks.map(({ href, Icon, label, sub, countLabel }) => (
              <a
                key={href}
                href={href}
                className="flex items-center gap-4 px-5 py-4 hover:bg-surface-2 transition-colors active:bg-surface-2"
              >
                <div className="w-9 h-9 rounded-[var(--radius-md)] bg-surface-2 border border-border flex items-center justify-center shrink-0">
                  <Icon className="w-4.5 h-4.5 text-text-2" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-text font-semibold text-sm">{label}</p>
                  <p className="text-text-3 text-xs mt-0.5">{sub}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-text-3 text-xs">{countLabel}</span>
                  <ChevronRightIcon className="w-4 h-4 text-text-3" />
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* ── Account section ── */}
        <div>
          <p className="text-text-3 text-xs uppercase tracking-widest mb-2 px-1">Account</p>
          <div className="bg-surface border border-border rounded-[var(--radius-xl)] overflow-hidden">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-surface-2 transition-colors active:bg-surface-2 cursor-pointer disabled:opacity-50"
            >
              <div className="w-9 h-9 rounded-[var(--radius-md)] bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                <ArrowRightOnRectangleIcon className="w-4.5 h-4.5 text-danger" />
              </div>
              <span className="flex-1 text-left text-danger font-semibold text-sm">
                {loggingOut ? 'Logging out…' : 'Log out'}
              </span>
            </button>
          </div>
        </div>

        {/* ── Version ── */}
        <p className="text-center text-text-3 text-xs pb-2">burn cash · built with 🔥</p>
      </main>

      <BottomNav active="settings" />
    </div>
  );
}
