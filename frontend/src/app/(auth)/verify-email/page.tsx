'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError } from '@/lib/api';
import { resendVerificationApi, verifyEmailApi } from '@/lib/auth';
import { AlertCircleIcon, CheckIcon } from '@/components/ui/icons';
import styles from './VerifyEmail.module.css';

function mapVerifyError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment and try again.';
    }
    if (err.status === 503) {
      return 'Email verification is not available right now. Please try again later.';
    }
    if (err.status === 400) {
      return err.detail || 'This verification link is invalid or has expired.';
    }
    if (err.status === 0) {
      return 'Could not reach the server. Check your connection and try again.';
    }
    return err.detail || 'Could not verify your email. Please try again.';
  }
  return 'Could not verify your email. Please try again.';
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [initialToken] = useState<string>(() => searchParams.get('token') ?? '');
  const [verifyState, setVerifyState] = useState<'pending' | 'success' | 'error'>('pending');
  const [errorMessage, setErrorMessage] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendMessage, setResendMessage] = useState('');
  const verificationRef = useRef<Promise<void> | null>(null);

  const isMissingToken = !initialToken || initialToken.trim().length < 20;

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

  const handleResend = async () => {
    setResendState('sending');
    setResendMessage('');
    try {
      await resendVerificationApi();
      setResendState('sent');
      setResendMessage('Sent. Check your inbox.');
    } catch (err: unknown) {
      setResendState('error');
      setResendMessage(mapVerifyError(err));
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

          {isMissingToken ? (
            <>
              <div role="alert" className={styles.alert}>
                <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
                <span>This verification link is invalid or incomplete.</span>
              </div>
              {resendState === 'sent' && (
                <div role="status" className={styles.status}>
                  <CheckIcon size={18} className="shrink-0 mt-0.5" />
                  <span>{resendMessage}</span>
                </div>
              )}
              {resendState === 'error' && (
                <div role="alert" className={styles.alert}>
                  <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
                  <span>{resendMessage}</span>
                </div>
              )}
              <div className={styles.actions}>
                {user ? (
                  <Button
                    type="button"
                    variant="primary"
                    block
                    loading={resendState === 'sending'}
                    disabled={resendState === 'sending' || resendState === 'sent'}
                    onClick={handleResend}
                  >
                    {resendState === 'sending' ? 'Sending...' : 'Resend verification email'}
                  </Button>
                ) : (
                  <Link href="/login" className={styles.actionLink}>
                    Back to sign in
                  </Link>
                )}
              </div>
            </>
          ) : verifyState === 'pending' ? (
            <div className={styles.loadingBox}>
              <Spinner size="normal" label="Verifying your email..." />
            </div>
          ) : verifyState === 'success' ? (
            <>
              <div role="status" className={styles.status}>
                <CheckIcon size={18} className="shrink-0 mt-0.5" />
                <span>Your email address has been verified.</span>
              </div>
              <div className={styles.actions}>
                <Link href={destinationHref} className={styles.actionLink}>
                  {destinationLabel}
                </Link>
              </div>
            </>
          ) : (
            <>
              <div role="alert" className={styles.alert}>
                <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              {resendState === 'sent' && (
                <div role="status" className={styles.status}>
                  <CheckIcon size={18} className="shrink-0 mt-0.5" />
                  <span>{resendMessage}</span>
                </div>
              )}
              {resendState === 'error' && (
                <div role="alert" className={styles.alert}>
                  <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
                  <span>{resendMessage}</span>
                </div>
              )}
              <div className={styles.actions}>
                {user ? (
                  <Button
                    type="button"
                    variant="primary"
                    block
                    loading={resendState === 'sending'}
                    disabled={resendState === 'sending' || resendState === 'sent'}
                    onClick={handleResend}
                  >
                    {resendState === 'sending' ? 'Sending...' : 'Resend verification email'}
                  </Button>
                ) : (
                  <Link href="/login" className={styles.actionLink}>
                    Back to sign in
                  </Link>
                )}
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
