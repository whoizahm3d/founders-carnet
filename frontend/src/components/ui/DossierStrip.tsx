'use client';

import React from 'react';
import styles from './DossierStrip.module.css';

export interface DossierStripProps {
  label: string;
  context?: string;
  noticeLabel?: string;
  noticeText?: string;
  initials?: string;
  className?: string;
}

export function DossierStrip({
  label,
  context,
  noticeLabel,
  noticeText,
  initials,
  className = '',
}: DossierStripProps) {
  return (
    <div className={`${styles.dossierStrip} ${className}`}>
      <div className={styles.dossierContext}>
        <span className={styles.corridorPill}>
          <span className={styles.pulseDot} />
          {label}
        </span>
        {context && (
          <span className={styles.contextDetail}>
            {'//'} {context}
          </span>
        )}
      </div>

      {(noticeLabel || noticeText || initials) && (
        <div className={styles.rightNotice}>
          {noticeLabel && (
            <span className={styles.noticeAccent}>{noticeLabel}</span>
          )}
          {noticeText && <span>{noticeText}</span>}
          {initials && <span className={styles.initialsBadge}>{initials}</span>}
        </div>
      )}
    </div>
  );
}
