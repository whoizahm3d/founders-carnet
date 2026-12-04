import React from 'react';
import styles from './FormMessage.module.css';

export type FormMessageVariant = 'success' | 'error' | 'info';

export interface FormMessageProps {
  variant: FormMessageVariant;
  children: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  retryDisabled?: boolean;
  className?: string;
}

export function FormMessage({
  variant,
  children,
  onRetry,
  retryLabel = 'Try again',
  retryDisabled = false,
  className,
}: FormMessageProps) {
  const role = variant === 'error' ? 'alert' : 'status';
  return (
    <div
      role={role}
      className={`${styles.message} ${styles[variant]}${className ? ` ${className}` : ''}`}
    >
      <span>{children}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retryDisabled}
          className={styles.retryButton}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
