'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams, useSearchParams } from 'next/navigation';
import { Button, FormMessage, Logo, Spinner } from '@/components/ui';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { ApiError } from '@/lib/api';
import { restoreAccountApi } from '@/lib/auth';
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
  const searchParams = useSearchParams();

  const [initialParams] = useState(() => ({
    code: searchParams.get('code') ?? '',
    state: searchParams.get('state') ?? '',
    error: searchParams.get('error') ?? '',
  }));

  const [failureMessage, setFailureMessage] = useState<string>('');
  const [pendingDeletion, setPendingDeletion] = useState<{
    scheduledFor: string;
    restoreToken: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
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
          const target =
            user.role === 'admin' || user.emailVerified
              ? `/${user.role}/dashboard`
              : '/verify-email';
          window.location.assign(target);
        }
      },
      (err: unknown) => {
        if (active) {
          if (
            err instanceof ApiError &&
            err.status === 403 &&
            err.code === 'account_pending_deletion' &&
            typeof err.data?.restore_token === 'string'
          ) {
            const rawDate =
              typeof err.data?.deletion_scheduled_for === 'string'
                ? err.data.deletion_scheduled_for
                : '';
            setPendingDeletion({
              scheduledFor: rawDate
                ? new Date(rawDate).toLocaleDateString()
                : '14 days from deletion',
              restoreToken: err.data.restore_token,
            });
          } else {
            setFailureMessage(oauthErrorMessage(err, provider));
          }
        }
      }
    );

    return () => {
      active = false;
    };
  }, [provider, initialParams.code, initialParams.state, isCancelled, missingCodeOrState]);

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

      {pendingDeletion ? (
        <div className="space-y-4 my-4">
          <FormMessage variant="info">
            {`This account is scheduled for permanent deletion on ${pendingDeletion.scheduledFor}. Restore it?`}
          </FormMessage>
          <div className={styles.actions}>
            <Button
              type="button"
              variant="primary"
              className="min-h-[44px]"
              loading={restoring}
              disabled={restoring}
              onClick={async () => {
                setRestoring(true);
                try {
                  const res = await restoreAccountApi({
                    restoreToken: pendingDeletion.restoreToken,
                    authMethod: 'oauth',
                  });
                  const target =
                    res.user.role === 'admin' || res.user.emailVerified
                      ? `/${res.user.role}/dashboard`
                      : '/verify-email';
                  window.location.assign(target);
                } catch (restoreErr: unknown) {
                  setPendingDeletion(null);
                  setFailureMessage(oauthErrorMessage(restoreErr, provider));
                } finally {
                  setRestoring(false);
                }
              }}
            >
              {restoring ? 'Restoring...' : 'Restore account'}
            </Button>
            <Link href="/login" className={styles.secondaryLink}>
              Cancel
            </Link>
          </div>
        </div>
      ) : displayedError ? (
        <>
          <div className="my-4">
            <FormMessage variant="error">{displayedError}</FormMessage>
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
