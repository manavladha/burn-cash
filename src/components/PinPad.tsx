'use client';

import { useState, useEffect, useCallback } from 'react';

const PIN_LENGTH = 6;

const KEYS = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  '',  '0', '⌫',
];

interface PinPadProps {
  onComplete: (pin: string) => void;
  label?: string;
  error?: string | null;
  shake?: boolean;
}

export function PinPad({ onComplete, label = 'Enter PIN', error, shake }: PinPadProps) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleKey = useCallback((key: string) => {
    if (submitting) return;

    if (key === '⌫') {
      setPin(p => p.slice(0, -1));
      return;
    }
    if (key === '') return;

    setPin(p => {
      const next = p + key;
      if (next.length === PIN_LENGTH) {
        setSubmitting(true);
        // Defer to let the last dot render
        setTimeout(() => {
          onComplete(next);
          setSubmitting(false);
          setPin('');
        }, 150);
      }
      return next.length <= PIN_LENGTH ? next : p;
    });
  }, [submitting, onComplete]);

  // Physical keyboard support
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') handleKey(e.key);
      if (e.key === 'Backspace') handleKey('⌫');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleKey]);

  return (
    <div className="flex flex-col items-center gap-8 select-none">
      {/* Label */}
      <p className="text-text-2 text-sm font-medium tracking-widest uppercase">
        {label}
      </p>

      {/* PIN dots */}
      <div className={`flex gap-4 ${shake ? 'animate-shake' : ''}`}>
        {Array.from({ length: PIN_LENGTH }).map((_, i) => {
          const filled = i < pin.length;
          return (
            <div
              key={i}
              className={[
                'w-3.5 h-3.5 rounded-full transition-[background-color,transform] duration-150',
                filled
                  ? 'bg-accent scale-110 shadow-[0_0_10px_rgba(124,58,237,0.6)]'
                  : 'bg-surface-3 border border-border',
              ].join(' ')}
            />
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <p className="text-danger text-sm text-center animate-fade-in">
          {error}
        </p>
      )}

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
        {KEYS.map((key, i) => {
          if (key === '') {
            return <div key={i} />;
          }
          const isDelete = key === '⌫';
          return (
            <button
              key={i}
              type="button"
              onClick={() => handleKey(key)}
              disabled={submitting}
              className={[
                'h-16 rounded-[var(--radius-md)] text-xl font-semibold',
                'transition-[background-color,transform] duration-100 btn-press cursor-pointer',
                'flex items-center justify-center',
                isDelete
                  ? 'bg-surface-2 border border-border text-text-2 hover:bg-surface-3 hover:text-danger active:scale-95'
                  : 'bg-surface-2 border border-border text-text hover:bg-surface-3 hover:border-accent/50 active:scale-95',
              ].join(' ')}
            >
              {key}
            </button>
          );
        })}
      </div>

      <p className="text-text-3 text-xs">
        {pin.length > 0 ? `${pin.length} of ${PIN_LENGTH} digits` : ''}
      </p>
    </div>
  );
}
