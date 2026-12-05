'use client';

import { useAuth } from '@/context/AuthContext';
import { TopNav } from '@/components/layout/TopNav';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Badge, Button, FormMessage } from '@/components/ui';
import { CloseIcon } from '@/components/ui/icons';
import { ApiError } from '@/lib/api';
import { resendVerificationApi, verifyEmailCodeApi } from '@/lib/auth';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const VERIFY_BANNER_DISMISSED_KEY = 'carnet_verify_banner_dismissed';
const RESEND_COOLDOWN_SECONDS = 60;

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(VERIFY_BANNER_DISMISSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendFeedback, setResendFeedback] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [codeInput, setCodeInput] = useState('');
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [codeSuccess, setCodeSuccess] = useState('');

  // 1. If unauthenticated, redirect to /login
  // 2. Role-based route guard: prevent user from visiting another role's routes
  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
        return;
      }

      // Check if current route belongs to another role
      const roles = ['founder', 'talent', 'mentor', 'investor', 'admin'] as const;
      const targetRole = roles.find((r) => pathname.startsWith(`/${r}`));
      if (targetRole && targetRole !== user.role) {
        router.replace(`/${user.role}/dashboard`);
      }
    }
  }, [user, isLoading, pathname, router]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  // Loading state
  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass-card px-8 py-6 flex items-center gap-4">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="font-mono text-xs uppercase tracking-[0.05em] text-text-secondary">
            Verifying session...
          </span>
        </div>
      </div>
    );
  }

  const handleDismissBanner = () => {
    setBannerDismissed(true);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(VERIFY_BANNER_DISMISSED_KEY, 'true');
      } catch {
        /* storage unavailable */
      }
    }
  };

  const handleResendVerification = async () => {
    if (cooldownSeconds > 0) return;
    setResendStatus('sending');
    setResendFeedback('');
    setCodeError('');
    try {
      await resendVerificationApi();
      setResendStatus('sent');
      setResendFeedback('Sent. Check your inbox.');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setResendStatus('error');
      if (err instanceof ApiError && err.status === 429) {
        setResendFeedback(err.detail || 'Too many requests. Please wait a moment and try again.');
        setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      } else if (err instanceof ApiError) {
        setResendFeedback(err.detail || 'Could not send verification email.');
      } else {
        setResendFeedback('Could not send verification email.');
      }
    }
  };

  const handleBannerCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    setCodeSuccess('');
    const cleaned = codeInput.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setCodeError('Enter a 6-digit code.');
      return;
    }

    try {
      setCodeSubmitting(true);
      await verifyEmailCodeApi(cleaned);
      setCodeSuccess('Email verified.');
      setCodeInput('');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setCodeError(err.detail || 'Verification code is invalid or expired.');
      } else {
        setCodeError('Could not verify code. Please try again.');
      }
    } finally {
      setCodeSubmitting(false);
    }
  };

  const showVerifyBanner = !user.emailVerified && !bannerDismissed;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Floating Glass Top Navigation */}
      <TopNav user={user} onLogout={logout} />

      {showVerifyBanner && (
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-3">
          <div
            role="status"
            className="w-full rounded-control bg-card border border-hairline px-4 py-3 flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-ink">
                <Badge variant="warning">Unverified</Badge>
                <span>Verify your email to keep your account recoverable.</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <form onSubmit={handleBannerCodeSubmit} className="flex items-center gap-2" noValidate>
                  <label htmlFor="banner-verify-code" className="sr-only">
                    6-digit verification code
                  </label>
                  <input
                    id="banner-verify-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (codeError) setCodeError('');
                    }}
                    placeholder="6-digit code"
                    disabled={codeSubmitting}
                    className="h-11 w-32 px-3 rounded-control border border-input-border bg-white text-ink font-mono text-sm placeholder:text-text-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="min-h-[44px]"
                    loading={codeSubmitting}
                    disabled={codeSubmitting}
                  >
                    Verify
                  </Button>
                </form>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px]"
                  loading={resendStatus === 'sending'}
                  disabled={resendStatus === 'sending' || cooldownSeconds > 0}
                  onClick={handleResendVerification}
                >
                  {resendStatus === 'sending'
                    ? 'Sending...'
                    : cooldownSeconds > 0
                      ? `Resend (${cooldownSeconds}s)`
                      : 'Resend'}
                </Button>

                <button
                  type="button"
                  aria-label="Dismiss verification reminder"
                  onClick={handleDismissBanner}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-pill text-text-secondary hover:text-ink hover:bg-fill focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            </div>

            {codeError && <FormMessage variant="error">{codeError}</FormMessage>}
            {codeSuccess && <FormMessage variant="success">{codeSuccess}</FormMessage>}
            {resendFeedback && (
              <FormMessage variant={resendStatus === 'error' ? 'error' : 'info'}>
                {resendFeedback}
              </FormMessage>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Footer: compact PublicFooter variant */}
      <PublicFooter variant="compact" />
    </div>
  );
}
