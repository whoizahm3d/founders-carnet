'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button, FormMessage, Input, SlideSubmit, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError } from '@/lib/api';
import {
  authStorage,
  getAuthMethod,
  resendVerificationCodeApi,
  verifyEmailApi,
  verifyEmailCodeApi,
} from '@/lib/auth';
import styles from './VerifyEmail.module.css';

const RESEND_COOLDOWN_SECONDS = 60;
const VERIFY_NOTICE_KEY = 'carnet_verify_notice';

function mapVerifyError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      if (err.detail && !/^rate limit exceeded$/i.test(err.detail.trim())) {
        return err.detail;
      }
      return 'Too many requests. Please wait a moment and try again.';
    }
    if (err.status === 503) {
      return err.detail || 'We could not send the email. Try again in a moment.';
    }
    if (err.status === 400 || err.status === 422) {
      return err.detail || 'Verification code or link is invalid or has expired.';
    }
    if (err.status === 0) {
      return 'Could not reach the server. Check your connection and try again.';
    }
    return err.detail || 'Could not verify your email. Please try again.';
  }
  return 'Could not verify your email. Please try again.';
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [initialToken] = useState<string>(() => searchParams.get('token') ?? '');
  const [verifyState, setVerifyState] = useState<'pending' | 'success' | 'error'>('pending');
  const [errorMessage, setErrorMessage] = useState('');

  const [code, setCode] = useState('');
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [codeSuccess, setCodeSuccess] = useState('');
  const [codeError, setCodeError] = useState('');

  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendMessage, setResendMessage] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const verificationRef = useRef<Promise<void> | null>(null);

  const hasTokenParam = Boolean(initialToken);
  const isMissingToken = !initialToken || initialToken.trim().length < 20;

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawNotice = window.sessionStorage.getItem(VERIFY_NOTICE_KEY);
      if (rawNotice) {
        window.sessionStorage.removeItem(VERIFY_NOTICE_KEY);
        const parsed = JSON.parse(rawNotice) as { variant?: string; message?: string };
        const noticeText = parsed.message;
        if (noticeText) {
          const noticeVariant = parsed.variant;
          void Promise.resolve().then(() => {
            setResendState(noticeVariant === 'error' ? 'error' : 'sent');
            setResendMessage(noticeText);
            if (noticeVariant !== 'error' || noticeText.includes('60')) {
              setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
            }
          });
        }
      }
    } catch {
      /* ignore storage errors */
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (isMissingToken) {
      return;
    }

    let active = true;
    if (!verificationRef.current) {
      verificationRef.current = verifyEmailApi(initialToken);
    }

    verificationRef.current.then(
      () => {
        if (active) {
          setVerifyState('success');
        }
      },
      (err: unknown) => {
        if (active) {
          setErrorMessage(mapVerifyError(err));
          setVerifyState('error');
        }
      }
    );

    return () => {
      active = false;
    };
  }, [initialToken, isMissingToken]);

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    setCodeSuccess('');

    const cleaned = code.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setCodeError('Enter the 6-digit verification code from your email.');
      return;
    }

    try {
      setCodeSubmitting(true);
      const authMethod = getAuthMethod();
      await verifyEmailCodeApi(cleaned);
      setCodeSuccess('Your email address has been verified.');
      setVerifyState('success');

      if (authMethod === 'oauth' && user) {
        router.push(`/${user.role}/dashboard`);
        return;
      }

      authStorage.clear();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
      }
      router.push('/login?verified=1');
    } catch (err: unknown) {
      setCodeError(mapVerifyError(err));
    } finally {
      setCodeSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldownSeconds > 0) return;
    setResendState('sending');
    setResendMessage('');
    try {
      await resendVerificationCodeApi();
      setResendState('sent');
      setResendMessage('Sent. Check your inbox.');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setResendState('error');
      setResendMessage(mapVerifyError(err));
      if (err instanceof ApiError && err.status === 429) {
        setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      }
    }
  };

  const destinationHref = user ? `/${user.role}/dashboard` : '/login';
  const destinationLabel = user ? 'Go to dashboard' : 'Sign in';

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
      <section aria-label="Introduction" className="lg:col-span-7 animate-entrance-delayed">
        <AuthHeroPanel />
      </section>

      <section
        aria-label="Email verification"
        className="lg:col-span-5 w-full flex justify-center lg:justify-end animate-entrance"
      >
        <div className={styles.card}>
          <div className={styles.header}>
            <h1 className={styles.title}>
              Verify your <span className={styles.titleAccent}>email</span>
            </h1>
          </div>

          {!mounted || (!isMissingToken && verifyState === 'pending') ? (
            <div className={styles.loadingBox}>
              <Spinner size="normal" label="Verifying your email..." />
            </div>
          ) : verifyState === 'success' || codeSuccess ? (
            <>
              <div className="mb-5">
                <FormMessage variant="success">
                  Your email address has been verified.
                </FormMessage>
              </div>
              <div className={styles.actions}>
                <Link href={destinationHref} className={styles.actionLink}>
                  {destinationLabel}
                </Link>
              </div>
            </>
          ) : user ? (
            <>
              {!hasTokenParam && !codeError && !codeSuccess && resendState === 'idle' && (
                <div className="mb-5">
                  <FormMessage variant="info">
                    Enter the 6-digit verification code sent to {user.email}.
                  </FormMessage>
                </div>
              )}

              {hasTokenParam && errorMessage && (
                <div className="mb-5">
                  <FormMessage variant="error">{errorMessage}</FormMessage>
                </div>
              )}

              {codeError && (
                <div className="mb-5">
                  <FormMessage variant="error">{codeError}</FormMessage>
                </div>
              )}

              {resendState === 'sent' && resendMessage && (
                <div className="mb-5">
                  <FormMessage variant="info">{resendMessage}</FormMessage>
                </div>
              )}

              {resendState === 'error' && resendMessage && (
                <div className="mb-5">
                  <FormMessage variant="error" onRetry={handleResend}>
                    {resendMessage}
                  </FormMessage>
                </div>
              )}

              <form onSubmit={handleCodeSubmit} className="space-y-4" noValidate>
                <Input
                  id="verify-code-input"
                  label="6-digit verification code"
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
                  disabled={codeSubmitting}
                />

                <div className="space-y-3">
                  <SlideSubmit
                    label="Verify email"
                    loadingLabel="Verifying"
                    loading={codeSubmitting}
                    disabled={codeSubmitting}
                  />

                  <Button
                    type="button"
                    variant="secondary"
                    block
                    loading={resendState === 'sending'}
                    disabled={resendState === 'sending' || cooldownSeconds > 0}
                    onClick={handleResend}
                  >
                    {resendState === 'sending'
                      ? 'Sending...'
                      : cooldownSeconds > 0
                        ? `Resend code (${cooldownSeconds}s)`
                        : 'Resend code'}
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <>
              <div className="mb-5">
                <FormMessage variant="error">
                  {hasTokenParam ? errorMessage : 'This verification link is invalid or incomplete.'}
                </FormMessage>
              </div>
              <div className={styles.actions}>
                <Link href="/login" className={styles.actionLink}>
                  Back to sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full flex items-center justify-center py-20">
          <Spinner variant="white" size="large" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
