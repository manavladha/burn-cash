'use client';

import { useState } from 'react';
import { HomeIcon, ListBulletIcon, Cog6ToothIcon, PlusIcon } from './icons';
import { AddExpense } from './AddExpense';

type Tab = 'dashboard' | 'transactions' | 'settings';

interface BottomNavProps {
  active: Tab;
}

const LEFT_TABS  = [
  { key: 'dashboard'    as Tab, href: '/dashboard',    label: 'Home',     Icon: HomeIcon       },
  { key: 'transactions' as Tab, href: '/transactions', label: 'History',  Icon: ListBulletIcon },
];
const RIGHT_TABS = [
  { key: 'settings'     as Tab, href: '/settings',     label: 'Settings', Icon: Cog6ToothIcon  },
];

export function BottomNav({ active }: BottomNavProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);

  function handleAdded() {
    window.location.reload();
  }

  const tabClass = (isActive: boolean) =>
    `flex-1 flex flex-col items-center justify-center gap-1 py-3 rounded-2xl transition-colors ${
      isActive ? 'text-accent-2' : 'text-text-3 hover:text-text-2'
    }`;

  return (
    <>
      <div className="fixed bottom-6 inset-x-0 z-20 flex justify-center px-5 pointer-events-none">
        <nav className="pointer-events-auto flex items-center bg-surface-2 border border-border-2 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.04)] w-full max-w-xs">

          {/* Left tabs */}
          {LEFT_TABS.map(({ key, href, label, Icon }) => (
            <a key={key} href={href} className={tabClass(active === key)}>
              <Icon className={`w-5 h-5 transition-transform duration-150 ${active === key ? 'scale-110' : 'scale-100'}`} />
              <span className={`text-[10px] font-semibold uppercase tracking-wider ${active === key ? 'text-accent-2' : 'text-text-3'}`}>
                {label}
              </span>
            </a>
          ))}

          {/* Centre FAB */}
          <div className="flex-1 flex items-center justify-center py-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="w-11 h-11 rounded-full bg-accent flex items-center justify-center shadow-[0_0_20px_rgba(124,58,237,0.5)] hover:bg-accent-2 active:scale-90 transition-[background-color,transform] duration-150 cursor-pointer"
              aria-label="Add expense"
            >
              <PlusIcon className="w-5 h-5 text-white" strokeWidth={2.5} />
            </button>
          </div>

          {/* Right tabs */}
          {RIGHT_TABS.map(({ key, href, label, Icon }) => (
            <a key={key} href={href} className={tabClass(active === key)}>
              <Icon className={`w-5 h-5 transition-transform duration-150 ${active === key ? 'scale-110' : 'scale-100'}`} />
              <span className={`text-[10px] font-semibold uppercase tracking-wider ${active === key ? 'text-accent-2' : 'text-text-3'}`}>
                {label}
              </span>
            </a>
          ))}
        </nav>
      </div>

      <AddExpense
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdded={handleAdded}
      />
    </>
  );
}
