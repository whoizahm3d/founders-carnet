import React from 'react';
import { ArrowRightIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'neutral' | 'tertiary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  block?: boolean;
  /** Whether the button sits on a dark background/gradient */
  onDark?: boolean;
  /** Whether to render the 36px circular arrow badge for the main screen action */
  hasBadge?: boolean;
  /** Custom badge icon if not arrow */
  badgeIcon?: React.ReactNode;
  /** Loading state for form submit sequence */
  loading?: boolean;
  children: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  block,
  onDark = false,
  hasBadge = false,
  badgeIcon,
  loading = false,
  children,
  className,
  disabled,
  ...rest
}: ButtonProps) {
  const isBlock = fullWidth || block;
  const isDisabled = disabled || loading;

  // Base styling: full pill radius, min-height 44/48, font-sans label style
  const baseClasses = cn(
    'inline-flex items-center justify-center gap-3 font-sans font-semibold text-base rounded-pill transition-colors duration-300 ease-carnet focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed select-none group motion-reduce:transition-none',
    onDark ? 'focus-visible:ring-white focus-visible:ring-offset-0' : 'focus-visible:ring-accent focus-visible:ring-offset-2'
  );

  // Variant styling
  const variantClasses: Record<ButtonVariant, string> = {
    primary: onDark
      ? 'bg-white text-ink hover:bg-white/90 active:bg-white/80 disabled:bg-disabled disabled:text-input-border shadow-sm'
      : 'bg-ink text-white hover:bg-ink-raised active:bg-black disabled:bg-disabled disabled:text-input-border shadow-sm',
    accent:
      'bg-accent text-white hover:bg-accent-deep active:bg-accent-deep disabled:bg-disabled disabled:text-input-border shadow-sm',
    secondary: onDark
      ? 'bg-transparent text-white border border-white/40 hover:bg-white/10 active:bg-white/20 disabled:border-white/20 disabled:text-white/40'
      : 'bg-card text-ink border border-row-line hover:border-input-border hover:bg-fill/40 active:bg-fill disabled:bg-disabled disabled:text-input-border disabled:border-transparent',
    neutral:
      'bg-fill text-ink hover:bg-trough active:bg-trough disabled:bg-disabled disabled:text-input-border',
    tertiary:
      'bg-transparent text-ink hover:underline p-0 h-auto min-h-0 focus:ring-offset-0 disabled:text-input-border',
    ghost:
      'bg-transparent text-text-secondary hover:text-ink hover:bg-fill/50 active:bg-fill disabled:text-input-border',
  };

  // Size styling: 44px+ touch targets; badge buttons use extra right space for the 32px circle
  const sizeClasses: Record<ButtonSize, string> = {
    sm: hasBadge
      ? 'min-h-[44px] pl-4 pr-1.5 py-1.5 text-sm'
      : 'min-h-[44px] px-4 py-2 text-sm',
    md: hasBadge
      ? 'min-h-12 pl-6 pr-2 py-2 text-base'
      : 'min-h-12 px-6 py-3 text-base',
    lg: hasBadge
      ? 'min-h-12 pl-6 pr-2 py-2 text-base'
      : 'min-h-12 px-8 py-3 text-base',
  };

  return (
    <button
      className={cn(
        baseClasses,
        variantClasses[variant],
        variant !== 'tertiary' && sizeClasses[size],
        isBlock && 'w-full',
        className
      )}
      disabled={isDisabled}
      {...rest}
    >
      <span className="inline-flex items-center whitespace-nowrap">
        {children}
      </span>

      {/* Circular arrow badge: always visible inline with clean gap, no sliding/clipping */}
      {hasBadge && !disabled && (
        <span
          aria-hidden="true"
          className={cn(
            'w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-300 ease-carnet',
            variant === 'primary' &&
              (onDark
                ? 'bg-ink text-white group-hover:bg-accent'
                : 'bg-white text-ink group-hover:bg-accent group-hover:text-white'),
            variant === 'accent' &&
              'bg-white text-accent',
            variant === 'secondary' &&
              (onDark
                ? 'bg-white text-ink'
                : 'bg-ink text-white group-hover:bg-accent'),
            variant === 'neutral' &&
              'bg-card text-ink group-hover:bg-accent group-hover:text-white'
          )}
        >
          {loading ? (
            <Spinner size="sm" variant={variant === 'primary' ? 'ink' : 'white'} />
          ) : (
            badgeIcon || <ArrowRightIcon size={16} />
          )}
        </span>
      )}
    </button>
  );
}
