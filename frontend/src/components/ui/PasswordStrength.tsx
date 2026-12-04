import React from 'react';
import styles from './PasswordStrength.module.css';

export interface PasswordStrengthProps {
  password: string;
}

export type StrengthLevel = 1 | 2 | 3;

export function evaluatePasswordStrength(password: string): {
  level: StrengthLevel;
  label: 'Weak' | 'Good' | 'Strong';
} | null {
  if (password.length === 0) return null;

  let types = 0;
  if (/[a-z]/.test(password)) types += 1;
  if (/[A-Z]/.test(password)) types += 1;
  if (/\d/.test(password)) types += 1;
  if (/[^A-Za-z0-9]/.test(password)) types += 1;

  if (password.length >= 12 && types >= 3) {
    return { level: 3, label: 'Strong' };
  }
  if (password.length >= 8 && types >= 2) {
    return { level: 2, label: 'Good' };
  }
  return { level: 1, label: 'Weak' };
}

export function PasswordStrength({ password }: PasswordStrengthProps) {
  const result = evaluatePasswordStrength(password);
  if (!result) return null;

  const textClass =
    result.level === 3
      ? styles.strongText
      : result.level === 2
        ? styles.goodText
        : styles.weakText;

  const barClass =
    result.level === 3
      ? styles.strongBar
      : result.level === 2
        ? styles.goodBar
        : styles.weakBar;

  return (
    <div className={styles.container} aria-live="polite">
      <div className={styles.header}>
        <span className={`${styles.label} ${textClass}`}>
          Strength: {result.label}
        </span>
      </div>
      <div className={styles.segments} aria-hidden="true">
        {[1, 2, 3].map((segment) => (
          <div
            key={segment}
            className={`${styles.segment} ${segment <= result.level ? barClass : ''}`}
          />
        ))}
      </div>
    </div>
  );
}
