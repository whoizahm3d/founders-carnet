'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_INACTIVITY_MS = 30 * 60 * 1000;
const DEFAULT_WARNING_MS = 60 * 1000;
const ACTIVITY_STORAGE_KEY = 'carnet_last_activity';
const ACTIVITY_THROTTLE_MS = 1000;

declare global {
  interface Window {
    __CARNET_INACTIVITY_MS__?: number;
    __CARNET_WARNING_MS__?: number;
  }
}

function getDurations(): { inactivityMs: number; warningMs: number } {
  if (typeof window === 'undefined') {
    return { inactivityMs: DEFAULT_INACTIVITY_MS, warningMs: DEFAULT_WARNING_MS };
  }
  const customInactivity = window.__CARNET_INACTIVITY_MS__;
  const customWarning = window.__CARNET_WARNING_MS__;
  return {
    inactivityMs:
      typeof customInactivity === 'number' && customInactivity > 0
        ? customInactivity
        : DEFAULT_INACTIVITY_MS,
    warningMs:
      typeof customWarning === 'number' && customWarning > 0
        ? customWarning
        : DEFAULT_WARNING_MS,
  };
}

interface UseInactivityTimeoutOptions {
  enabled: boolean;
  onTimeout: () => void | Promise<void>;
}

export function useInactivityTimeout({
  enabled,
  onTimeout,
}: UseInactivityTimeoutOptions) {
  const [warningOpen, setWarningOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);

  const warningOpenRef = useRef(false);
  const lastActivityRef = useRef(0);
  const idleTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const onTimeoutRef = useRef(onTimeout);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  const clearTimers = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const startWarningCountdown = useCallback(
    (warningMs: number) => {
      clearTimers();
      warningOpenRef.current = true;
      setWarningOpen(true);
      const deadline = Date.now() + warningMs;
      setSecondsLeft(Math.max(1, Math.ceil(warningMs / 1000)));

      countdownIntervalRef.current = window.setInterval(() => {
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          clearTimers();
          warningOpenRef.current = false;
          setWarningOpen(false);
          void onTimeoutRef.current();
          return;
        }
        setSecondsLeft(Math.max(1, Math.ceil(remainingMs / 1000)));
      }, 250);
    },
    [clearTimers]
  );

  const scheduleIdleTimer = useCallback(() => {
    clearTimers();
    if (!enabled) return;
    const { inactivityMs, warningMs } = getDurations();
    idleTimerRef.current = window.setTimeout(() => {
      startWarningCountdown(warningMs);
    }, inactivityMs);
  }, [clearTimers, enabled, startWarningCountdown]);

  const recordActivity = useCallback(
    (broadcast = true) => {
      if (!enabled) return;
      const now = Date.now();
      if (now - lastActivityRef.current < ACTIVITY_THROTTLE_MS && !warningOpenRef.current) {
        return;
      }
      lastActivityRef.current = now;
      if (warningOpenRef.current) {
        warningOpenRef.current = false;
        setWarningOpen(false);
      }
      if (broadcast) {
        try {
          window.localStorage.setItem(ACTIVITY_STORAGE_KEY, String(now));
        } catch {
          /* ignore storage errors */
        }
      }
      scheduleIdleTimer();
    },
    [enabled, scheduleIdleTimer]
  );

  const staySignedIn = useCallback(() => {
    lastActivityRef.current = 0;
    recordActivity(true);
  }, [recordActivity]);

  const signOutNow = useCallback(() => {
    clearTimers();
    warningOpenRef.current = false;
    setWarningOpen(false);
    void onTimeoutRef.current();
  }, [clearTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      warningOpenRef.current = false;
      void Promise.resolve().then(() => setWarningOpen(false));
      return;
    }

    lastActivityRef.current = Date.now();
    scheduleIdleTimer();

    const handleUserActivity = () => {
      if (warningOpenRef.current) return;
      recordActivity(true);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === ACTIVITY_STORAGE_KEY && e.newValue) {
        lastActivityRef.current = 0;
        recordActivity(false);
      }
    };

    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity);
    window.addEventListener('scroll', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('storage', handleStorage);

    return () => {
      clearTimers();
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('storage', handleStorage);
    };
  }, [enabled, clearTimers, recordActivity, scheduleIdleTimer]);

  return {
    warningOpen,
    secondsLeft,
    staySignedIn,
    signOutNow,
  };
}
