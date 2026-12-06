'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ToastRegion, type ToastItem, type ToastVariant } from '@/components/ui/Toast';

const TOAST_DURATION_MS = 5000;
const MAX_VISIBLE_TOASTS = 3;

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const counterRef = useRef(0);

  const clearTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  const scheduleAutoDismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      if (typeof window === 'undefined') return;
      const timerId = window.setTimeout(() => {
        dismissToast(id);
      }, TOAST_DURATION_MS);
      timersRef.current.set(id, timerId);
    },
    [clearTimer, dismissToast]
  );

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = `toast-${++counterRef.current}`;
      setToasts((prev) => {
        const next = [...prev, { id, variant, message }];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          evicted.forEach((item) => clearTimer(item.id));
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });
      if (variant !== 'error') {
        scheduleAutoDismiss(id);
      }
    },
    [clearTimer, scheduleAutoDismiss]
  );

  const handlePause = useCallback(
    (id: string) => {
      clearTimer(id);
    },
    [clearTimer]
  );

  const handleResume = useCallback(
    (id: string) => {
      const item = toasts.find((t) => t.id === id);
      if (item && item.variant !== 'error') {
        scheduleAutoDismiss(id);
      }
    },
    [toasts, scheduleAutoDismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <ToastRegion
        toasts={toasts}
        onDismiss={dismissToast}
        onPause={handlePause}
        onResume={handleResume}
      />
    </ToastContext.Provider>
  );
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  showToast: () => undefined,
  dismissToast: () => undefined,
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  return ctx ?? NOOP_TOAST_CONTEXT;
}
