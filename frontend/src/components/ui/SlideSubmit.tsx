'use client';

import React, { useRef, useState } from 'react';
import { ArrowRightIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/Spinner';
import styles from './SlideSubmit.module.css';

export interface SlideSubmitProps {
  label: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

const HANDLE_SIZE = 44;
const TRACK_PADDING = 4;
const SUBMIT_THRESHOLD = 0.9;

export function SlideSubmit({
  label,
  loadingLabel,
  loading = false,
  disabled = false,
  className,
}: SlideSubmitProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const maxDragRef = useRef(0);
  const isDraggingRef = useRef(false);
  const completedDragRef = useRef(false);

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hint, setHint] = useState('');

  const isDisabled = disabled || loading;

  const computeMaxDrag = (): number => {
    const width = buttonRef.current?.clientWidth ?? 0;
    return Math.max(0, width - HANDLE_SIZE - TRACK_PADDING);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (isDisabled) return;
    e.stopPropagation();
    const maxDrag = computeMaxDrag();
    maxDragRef.current = maxDrag;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    isDraggingRef.current = true;
    completedDragRef.current = false;
    setIsDragging(true);
    setHint('');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture may fail in synthetic test environments
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!isDraggingRef.current || pointerIdRef.current !== e.pointerId) return;
    const maxDrag = maxDragRef.current || computeMaxDrag();
    const delta = e.clientX - startXRef.current;
    const clamped = Math.max(0, Math.min(maxDrag, delta));
    setDragX(clamped);
  };

  const finishDrag = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!isDraggingRef.current || pointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const maxDrag = maxDragRef.current || computeMaxDrag();
    const delta = e.clientX - startXRef.current;
    const clamped = Math.max(0, Math.min(maxDrag, delta));
    const progress = maxDrag > 0 ? clamped / maxDrag : 0;

    isDraggingRef.current = false;
    pointerIdRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if (progress >= SUBMIT_THRESHOLD) {
      completedDragRef.current = true;
      setHint('');
      buttonRef.current?.form?.requestSubmit();
    } else if (clamped < 8) {
      setHint('Drag the arrow to the right to continue');
    }
  };

  const handleButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (completedDragRef.current) {
      completedDragRef.current = false;
      e.preventDefault();
      return;
    }
    // Plain mouse clicks (detail > 0) must not submit; keyboard and programmatic clicks (detail === 0) submit.
    if (e.detail > 0) {
      e.preventDefault();
      setHint('Drag the arrow to the right to continue');
    } else {
      setHint('');
    }
  };

  const handleClassName = [
    styles.handle,
    isDragging ? styles.handleDragging : '',
    loading ? styles.handleLoading : '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleStyle = loading
    ? undefined
    : ({ '--slide-offset': `${dragX}px` } as React.CSSProperties);

  return (
    <div className={styles.wrapper}>
      <button
        ref={buttonRef}
        type="submit"
        disabled={isDisabled}
        aria-busy={loading}
        onClick={handleButtonClick}
        className={className ? `${styles.trackButton} ${className}` : styles.trackButton}
      >
        <span
          aria-hidden="true"
          data-testid="slide-submit-handle"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className={handleClassName}
          style={handleStyle}
        >
          <ArrowRightIcon size={18} />
        </span>

        <span className={styles.label}>
          {loading && <Spinner size="sm" variant="white" />}
          <span>{loading ? (loadingLabel || label) : label}</span>
        </span>
      </button>

      <p aria-live="polite" className={styles.hint}>
        {hint}
      </p>
    </div>
  );
}
