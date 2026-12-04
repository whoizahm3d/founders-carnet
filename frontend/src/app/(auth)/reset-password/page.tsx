'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button, FormMessage, PasswordStrength, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError, formatValidationMessage } from '@/lib/api';
import { resetPasswordApi } from '@/lib/auth';
import {
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
} from '@/components/ui/icons';
import styles from './ResetPassword.module.css';

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(`/${user.role}/dashboard`);
    }
  }, [user, isLoading, router]);

  const [token] = useState<string>(() => searchParams.get('token') ?? '');

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken) {
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [searchParams]);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [error, setError] = useState('');
  const [expiredToken, setExpiredToken] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isTokenMissingOrShort = !token || token.trim().length < 20;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewPasswordError('');
    setConfirmPasswordError('');
    setError('');
    setExpiredToken(false);

    let hasFieldError = false;
    if (newPassword.length < 8) {
      setNewPasswordError('Password must be at least 8 characters.');
      hasFieldError = true;
    } else if (newPassword.length > 128) {
      setNewPasswordError('Password must not exceed 128 characters.');
      hasFieldError = true;
    }

    if (confirmPassword !== newPassword) {
      setConfirmPasswordError('Passwords do not match.');
      hasFieldError = true;
    }

    if (hasFieldError) {
      return;
    }

    try {
      setSubmitting(true);
      await resetPasswordApi(token, newPassword);
      setSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setExpiredToken(true);
          setError('That link has expired. Request a new one below.');
        } else if (err.status === 429) {
          setError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 422) {
          setError(
            err.fieldErrors
              ? Object.values(err.fieldErrors).join(' ')
              : formatValidationMessage(err.detail, '')
          );
        } else if (err.status === 0) {
          setError('Could not reach the server. Check your connection and try again.');
        } else {
          setError(err.detail || 'An unexpected error occurred. Please try again.');
        }
      } else {
        setError('Could not reach the server. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || user) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner variant="white" size="large" />
      </div>
    );
  }

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
      <section aria-label="Introduction" className="lg:col-span-7 animate-entrance-delayed">
        <AuthHeroPanel />
      </section>

      <section
        aria-label="Reset password form"
        className="lg:col-span-5 w-full flex justify-center lg:justify-end animate-entrance"
      >
        <div className={styles.card}>
          <div className={styles.header}>
            <h2 className={styles.title}>
              Choose a new <span className={styles.titleAccent}>password</span>
            </h2>
            {!isTokenMissingOrShort && !success && (
              <>
                <p className={styles.subtitle}>
                  Use 8 to 128 characters. Mix uppercase, lowercase, numbers, or symbols for a stronger password.
                </p>
                <p className={styles.nextNote}>
                  What happens next: after updating your password, sign in again with your new password.
                </p>
              </>
            )}
          </div>

          {isTokenMissingOrShort ? (
            <>
              <div className="mb-5">
                <FormMessage variant="error">
                  This reset link is invalid or incomplete. Request a new one below.
                </FormMessage>
              </div>
              <div className={styles.actionRow}>
                <Link href="/forgot-password" className={styles.actionLink}>
                  Request a new reset link
                </Link>
              </div>
            </>
          ) : success ? (
            <>
              <div className="mb-5">
                <FormMessage variant="success">
                  Your password has been changed. Sign in with your new password.
                </FormMessage>
              </div>
              <div className={styles.actionRow}>
                <Link href="/login" className={styles.actionLink}>
                  Sign in
                </Link>
              </div>
            </>
          ) : (
            <>
              {error && (
                <div className="mb-5">
                  <FormMessage variant="error">{error}</FormMessage>
                </div>
              )}

              {expiredToken && (
                <div className={styles.actionRow}>
                  <Link href="/forgot-password" className={styles.actionLink}>
                    Request a new reset link
                  </Link>
                </div>
              )}

              <form onSubmit={handleSubmit} className={styles.form} noValidate>
                <div className={styles.fieldGroup}>
                  <label htmlFor="reset-new-password" className={styles.label}>
                    New password
                  </label>
                  <div className={styles.inputWrapper}>
                    <input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      required
                      disabled={submitting}
                      aria-invalid={!!newPasswordError}
                      aria-describedby={newPasswordError ? 'reset-new-password-error' : undefined}
                      className={`${styles.input} ${newPasswordError ? styles.inputError : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className={styles.toggleButton}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                    </button>
                  </div>
                  {newPasswordError && (
                    <p id="reset-new-password-error" role="alert" className={styles.fieldError}>
                      {newPasswordError}
                    </p>
                  )}
                  <PasswordStrength password={newPassword} />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="reset-confirm-password" className={styles.label}>
                    Confirm new password
                  </label>
                  <div className={styles.inputWrapper}>
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      autoComplete="new-password"
                      required
                      disabled={submitting}
                      aria-invalid={!!confirmPasswordError}
                      aria-describedby={
                        confirmPasswordError ? 'reset-confirm-password-error' : undefined
                      }
                      className={`${styles.input} ${confirmPasswordError ? styles.inputError : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className={styles.toggleButton}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                    </button>
                  </div>
                  {confirmPasswordError && (
                    <p id="reset-confirm-password-error" role="alert" className={styles.fieldError}>
                      {confirmPasswordError}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  block
                  hasBadge
                  loading={submitting}
                  disabled={submitting}
                >
                  {submitting ? 'Updating password' : 'Update password'}
                </Button>
              </form>
            </>
          )}

          <div className={styles.footerLinks}>
            <Link href="/login" className={styles.backLink}>
              <ArrowLeftIcon size={14} />
              <span>Back to sign in</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full flex items-center justify-center py-20">
          <Spinner variant="white" size="large" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
