'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams, useRouter, useSearchParams } from 'next/navigation';
import { Logo, Spinner } from '@/components/ui';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { AlertCircleIcon } from '@/components/ui/icons';
import {
  completeOAuthSignIn,
  oauthErrorMessage,
  type OAuthProvider,
} from '@/lib/oauth';
import type { User } from '@/types/auth';
import styles from './OAuthCallback.module.css';

const VALID_PROVIDERS: ReadonlySet<string> = new Set(['google', 'github', 'linkedin']);

function isOAuthProvider(value: string): value is OAuthProvider {
  return VALID_PROVIDERS.has(value);
}

function OAuthCallbackContent({ provider }: { provider: OAuthProvider }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [initialParams] = useState(() => ({
    code: searchParams.get('code') ?? '',
    state: searchParams.get('state') ?? '',
    error: searchParams.get('error') ?? '',
  }));

  const [failureMessage, setFailureMessage] = useState<string>('');
  const completionRef = useRef<Promise<User> | null>(null);

  const isCancelled = Boolean(initialParams.error);
  const missingCodeOrState = !isCancelled && (!initialParams.code || !initialParams.state);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (isCancelled || missingCodeOrState) {
      return;
    }

    let active = true;
    if (!completionRef.current) {
      completionRef.current = completeOAuthSignIn(
        provider,
        initialParams.code,
        initialParams.state
      );
    }

    completionRef.current.then(
      (user) => {
        if (active) {
          router.replace(`/${user.role}/dashboard`);
        }
      },
      (err: unknown) => {
        if (active) {
          setFailureMessage(oauthErrorMessage(err, provider));
        }
      }
    );

    return () => {
      active = false;
    };
  }, [provider, initialParams.code, initialParams.state, isCancelled, missingCodeOrState, router]);

  const displayedError = isCancelled
    ? 'Sign-in was cancelled.'
    : missingCodeOrState
      ? 'Sign-in session expired. Please try again.'
      : failureMessage;

  return (
    <div className={styles.card}>
      <h1 className={styles.title}>
        Completing <span className={styles.titleAccent}>sign-in</span>
      </h1>

      {displayedError ? (
        <>
          <div role="alert" className={styles.alert}>
            <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
            <span>{displayedError}</span>
          </div>
          <div className={styles.actions}>
            <Link href="/login" className={styles.primaryLink}>
              Back to sign in
            </Link>
            {!isCancelled && (
              <Link href="/register" className={styles.secondaryLink}>
                Create account
              </Link>
            )}
          </div>
        </>
      ) : (
        <div className={styles.loadingBox}>
          <Spinner size="normal" label="Signing you in..." />
        </div>
      )}
    </div>
  );
}

function OAuthCallbackShell() {
  const params = useParams<{ provider: string }>();
  const rawProvider = typeof params?.provider === 'string' ? params.provider : '';

  if (!isOAuthProvider(rawProvider)) {
    notFound();
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Logo size={48} inverted href="/" />
        </div>
      </header>

      <main className={styles.main}>
        <Suspense
          fallback={
            <div className={styles.card}>
              <div className={styles.loadingBox}>
                <Spinner size="normal" label="Signing you in..." />
              </div>
            </div>
          }
        >
          <OAuthCallbackContent provider={rawProvider} />
        </Suspense>
      </main>

      <PublicFooter variant="compact" />
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.page}>
          <div className={styles.loadingBox}>
            <Spinner size="normal" label="Signing you in..." />
          </div>
        </div>
      }
    >
      <OAuthCallbackShell />
    </Suspense>
  );
}
