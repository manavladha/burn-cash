import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size    = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary:   'bg-accent text-white shadow-[0_0_20px_rgba(124,58,237,0.3)] hover:bg-accent-2 active:scale-[0.97]',
  secondary: 'bg-surface-2 text-text border border-border hover:bg-surface-3 active:scale-[0.97]',
  ghost:     'bg-transparent text-text-2 hover:text-text hover:bg-surface-2 active:scale-[0.97]',
  danger:    'bg-red-600/20 text-danger border border-red-600/30 hover:bg-red-600/30 active:scale-[0.97]',
};

const sizes: Record<Size, string> = {
  sm: 'px-4 py-2 text-sm rounded-[var(--radius-sm)]',
  md: 'px-6 py-3 text-base rounded-[var(--radius-md)]',
  lg: 'px-8 py-4 text-lg rounded-[var(--radius-lg)]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={[
        'inline-flex items-center justify-center gap-2',
        'font-semibold tracking-wide',
        'transition-[background-color,transform] duration-150 cursor-pointer',
        'disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100',
        variants[variant],
        sizes[size],
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <>
          <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          <span>Loading…</span>
        </>
      ) : children}
    </button>
  );
}
