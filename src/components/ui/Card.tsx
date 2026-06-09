import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  glow?: 'accent' | 'need' | 'want' | 'hotm' | 'none';
  glass?: boolean;
}

const glows = {
  accent: 'shadow-[0_0_30px_rgba(124,58,237,0.15)] border-accent/20',
  need:   'shadow-[0_0_30px_rgba(239,68,68,0.12)]  border-need/20',
  want:   'shadow-[0_0_30px_rgba(245,158,11,0.12)] border-want/20',
  hotm:   'shadow-[0_0_30px_rgba(168,85,247,0.12)] border-hotm/20',
  none:   'border-border',
};

export function Card({
  children,
  glow = 'none',
  glass = false,
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      className={[
        'rounded-[var(--radius-lg)] border p-5',
        glass
          ? 'bg-[rgba(14,14,28,0.95)]'
          : 'bg-surface',
        glows[glow],
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
