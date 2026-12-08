'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { TourStep } from '@/lib/tours';
import styles from './Tour.module.css';

interface TourProps {
  open: boolean;
  steps: TourStep[];
  onComplete: () => void;
  onDismiss: () => void;
  onRequestMobileMenu?: (open: boolean) => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;
const POPOVER_GAP = 12;
const DESKTOP_NAV_BREAKPOINT = 1280;

function isElementVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const computed = window.getComputedStyle(el);
  return computed.display !== 'none' && computed.visibility !== 'hidden';
}

export function Tour({
  open,
  steps,
  onComplete,
  onDismiss,
  onRequestMobileMenu,
}: TourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const titleId = useId();
  const descId = useId();

  const currentStep = steps[stepIndex] ?? null;

  const closeAndCleanup = useCallback(
    (action: () => void) => {
      onRequestMobileMenu?.(false);
      action();
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === 'function') {
        requestAnimationFrame(() => prev.focus());
      }
    },
    [onRequestMobileMenu]
  );

  // Capture focus on open and restore on close
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const firstBtn = popoverRef.current?.querySelector<HTMLElement>('button');
      firstBtn?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  // Open/close mobile menu when targeting nav items below xl
  useEffect(() => {
    if (!open || !currentStep) return;
    const isMobile = window.innerWidth < DESKTOP_NAV_BREAKPOINT;
    const isNavTarget = currentStep.target.startsWith('nav-');
    if (isMobile && isNavTarget) {
      onRequestMobileMenu?.(true);
    } else if (isMobile) {
      onRequestMobileMenu?.(false);
    }
  }, [open, currentStep, onRequestMobileMenu]);

  // Measure target element & compute popover coordinates
  const measure = useCallback(() => {
    if (!open || !currentStep) return;
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-tour="${currentStep.target}"]`)
    );
    const el = candidates.find(isElementVisible) ?? null;
    if (!el) {
      setTargetRect(null);
      setPopoverPos(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const padded: TargetRect = {
      top: Math.max(4, rect.top - PADDING),
      left: Math.max(4, rect.left - PADDING),
      width: rect.width + PADDING * 2,
      height: rect.height + PADDING * 2,
    };
    setTargetRect(padded);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(380, vw - 24);
    const popH = popoverRef.current?.offsetHeight || 220;

    let top = padded.top + padded.height + POPOVER_GAP;
    if (top + popH > vh - 12) {
      const above = padded.top - popH - POPOVER_GAP;
      top = above >= 12 ? above : Math.max(12, vh - popH - 12);
    }
    const left = Math.min(Math.max(12, padded.left), Math.max(12, vw - popW - 12));
    setPopoverPos({ top, left });
  }, [open, currentStep]);

  useLayoutEffect(() => {
    if (!open) return;
    const raf1 = requestAnimationFrame(() => {
      measure();
    });
    const timer = window.setTimeout(measure, 80);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIndex, measure]);

  // Keyboard handling: Escape to skip, Tab trap inside popover
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAndCleanup(onDismiss);
        return;
      }
      if (e.key === 'Tab' && popoverRef.current) {
        const focusables = Array.from(
          popoverRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, closeAndCleanup, onDismiss]);

  if (!open || !currentStep) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  return (
    <div aria-hidden={false}>
      {targetRect ? (
        <div
          className={styles.spotlight}
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      ) : (
        <div className={styles.backdrop} />
      )}

      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className={`${styles.popover} ${!popoverPos ? styles.popoverCentered : ''}`}
        style={popoverPos ? { top: popoverPos.top, left: popoverPos.left } : undefined}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span
            aria-live="polite"
            className="font-mono text-xs uppercase tracking-wider text-text-muted"
          >
            {stepIndex + 1} of {steps.length}
          </span>
          <button
            type="button"
            onClick={() => closeAndCleanup(onDismiss)}
            className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-text-secondary hover:text-ink rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Skip tour
          </button>
        </div>

        <h2 id={titleId} className="font-sans text-lg font-bold text-ink tracking-tight">
          {currentStep.title}
        </h2>

        <p id={descId} className="mt-1.5 text-sm text-text-secondary leading-relaxed">
          {currentStep.description}
        </p>

        <div className="mt-5 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isFirst}
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            className="min-h-[44px] min-w-[44px]"
          >
            Back
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              if (isLast) {
                closeAndCleanup(onComplete);
              } else {
                setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
              }
            }}
            className="min-h-[44px] min-w-[44px]"
          >
            {isLast ? 'Finish' : 'Next'}
          </Button>
        </div>
      </div>
    </div>
  );
}
