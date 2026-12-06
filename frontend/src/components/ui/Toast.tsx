'use client';

import React from 'react';
import { AlertCircleIcon, CheckIcon, CloseIcon, InfoIcon } from '@/components/ui/icons';
import styles from './Toast.module.css';

export type ToastVariant = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
}

interface ToastRegionProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
}

export function ToastRegion({
  toasts,
  onDismiss,
  onPause,
  onResume,
}: ToastRegionProps) {
  if (toasts.length === 0) return null;

  return (
    <div className={styles.region} aria-label="Notifications">
      {toasts.map((toast) => {
        const isError = toast.variant === 'error';
        const Icon = isError
          ? AlertCircleIcon
          : toast.variant === 'success'
            ? CheckIcon
            : InfoIcon;

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            onMouseEnter={() => onPause(toast.id)}
            onMouseLeave={() => onResume(toast.id)}
            className={`${styles.toast} ${styles[toast.variant]}`}
          >
            <span className={styles.icon} aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className={styles.message}>{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className={styles.closeButton}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
