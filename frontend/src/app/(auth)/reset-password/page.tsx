'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button, FormMessage, Input, PasswordStrength, SlideSubmit, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError, formatValidationMessage } from '@/lib/api';
import { forgotPasswordApi, resetPasswordApi, resetPasswordByCodeApi } from '@/lib/auth';
import {
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
} from '@/components/ui/icons';
import styles from './ResetPassword.module.css';

const RESEND_COOLDOWN_SECONDS = 60;

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  useEffect(() => {
    if (!isLoading && user) {
      const isVerified = user.role === 'admin' || user.emailVerified;
      router.replace(isVerified ? `/${user.role}/dashboard` : '/verify-email');
    }
  }, [user, isLoading, router]);

  const [token] = useState<string>(() => searchParams.get('token') ?? '');
  const [email] = useState<string>(() => (searchParams.get('email') ?? '').trim());

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken) {
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [searchParams]);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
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

  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendMessage, setResendMessage] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const isCodeMode = !token && Boolean(email);
  const isTokenMissingOrShort = !isCodeMode && (!token || token.trim().length < 20);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setError('');
    setExpiredToken(false);

    let hasFieldError = false;
    if (isCodeMode) {
      const cleanedCode = code.replace(/\D/g, '').slice(0, 6);
      if (cleanedCode.length !== 6) {
        setCodeError('Enter the 6-digit reset code from your email.');
        hasFieldError = true;
      }
    }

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
      if (isCodeMode) {
        await resetPasswordByCodeApi(email, code.replace(/\D/g, '').slice(0, 6), newPassword);
      } else {
        await resetPasswordApi(token, newPassword);
      }
      setSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          if (isCodeMode) {
            setError(err.detail || 'Reset code is invalid or expired.');
          } else {
            setExpiredToken(true);
            setError('That link has expired. Request a new one below.');
          }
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

  const handleResendCode = async () => {
    if (!email || cooldownSeconds > 0) return;
    setResendState('sending');
    setResendMessage('');
    try {
      const msg = await forgotPasswordApi(email);
      setResendState('sent');
      setResendMessage(msg || 'If an account exists, reset instructions will be sent.');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setResendState('error');
      if (err instanceof ApiError && err.status === 429) {
        setResendMessage('Too many requests. Please wait a moment and try again.');
        setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      } else if (err instanceof ApiError) {
        setResendMessage(err.detail || 'Could not resend reset code.');
      } else {
        setResendMessage('Could not reach the server. Check your connection and try again.');
      }
    }
  };

  if (!mounted || isLoading || user) {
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
                  {isCodeMode
                    ? `Enter the 6-digit code sent to ${email} and choose a new password (8 to 128 characters).`
                    : 'Use 8 to 128 characters. Mix uppercase, lowercase, numbers, or symbols for a stronger password.'}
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

              {resendState === 'sent' && resendMessage && (
                <div className="mb-5">
                  <FormMessage variant="info">{resendMessage}</FormMessage>
                </div>
              )}

              {resendState === 'error' && resendMessage && (
                <div className="mb-5">
                  <FormMessage variant="error">{resendMessage}</FormMessage>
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
                {isCodeMode && (
                  <Input
                    id="reset-code-input"
                    label="6-digit reset code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (codeError) setCodeError('');
                    }}
                    placeholder="123456"
                    disabled={submitting}
                    error={codeError || undefined}
                  />
                )}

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

                <SlideSubmit
                  label={isCodeMode ? 'Reset password' : 'Update password'}
                  loadingLabel={isCodeMode ? 'Resetting password' : 'Updating password'}
                  loading={submitting}
                  disabled={submitting}
                />

                {isCodeMode && (
                  <Button
                    type="button"
                    variant="secondary"
                    block
                    loading={resendState === 'sending'}
                    disabled={resendState === 'sending' || cooldownSeconds > 0}
                    onClick={handleResendCode}
                  >
                    {resendState === 'sending'
                      ? 'Sending...'
                      : cooldownSeconds > 0
                        ? `Resend code (${cooldownSeconds}s)`
                        : 'Resend code'}
                  </Button>
                )}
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
