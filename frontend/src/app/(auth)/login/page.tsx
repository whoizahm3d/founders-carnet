'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, ConsentBox, Dialog, FormMessage, Select, SlideSubmit, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError } from '@/lib/api';
import { resendVerificationCodeApi, restoreAccountApi } from '@/lib/auth';
import {
  startOAuthSignIn,
  oauthErrorMessage,
  type OAuthProvider,
  type OAuthRole,
} from '@/lib/oauth';
import {
  EyeIcon,
  EyeOffIcon,
  LinkedInIcon,
  GoogleIcon,
  GitHubIcon,
} from '@/components/ui/icons';

const OAUTH_ROLE_OPTIONS = [
  { value: 'founder', label: 'Startup founder' },
  { value: 'talent', label: 'Job seeker' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'investor', label: 'Investor' },
];

const OAUTH_PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  github: 'GitHub',
  linkedin: 'LinkedIn',
};

export default function LoginPage() {
  const router = useRouter();
  const { user, login, isLoading } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    if (!isLoading && user) {
      const isVerified = user.role === 'admin' || user.emailVerified;
      router.replace(isVerified ? `/${user.role}/dashboard` : '/verify-email');
    }
  }, [user, isLoading, router]);

  const [verifiedNotice, setVerifiedNotice] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    let shouldClear = false;
    if (params.get('verified') === '1') {
      void Promise.resolve().then(() => setVerifiedNotice(true));
      shouldClear = true;
    }
    let inactivityNotice = params.get('inactivity') === '1';
    try {
      if (window.sessionStorage.getItem('carnet_inactivity_notice') === '1') {
        inactivityNotice = true;
        window.sessionStorage.removeItem('carnet_inactivity_notice');
      }
    } catch {
      // storage unavailable
    }
    if (inactivityNotice) {
      void Promise.resolve().then(() =>
        showToast('You were signed out after a period of inactivity.', 'info')
      );
      shouldClear = true;
    }
    if (shouldClear) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [showToast]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oauthPanelProvider, setOauthPanelProvider] = useState<OAuthProvider | null>(null);
  const [oauthRole, setOauthRole] = useState<OAuthRole>('founder');
  const [oauthConsent, setOauthConsent] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<{
    scheduledFor: string;
    restoreToken?: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!oauthPanelProvider) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOauthPanelProvider(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [oauthPanelProvider]);

  const handleOpenOAuthPanel = (provider: OAuthProvider) => {
    setError('');
    setOauthPanelProvider(provider);
  };

  const handleOAuthContinue = async () => {
    if (!oauthPanelProvider || !oauthRole || !oauthConsent) return;
    setError('');
    try {
      setOauthLoading(true);
      await startOAuthSignIn(oauthPanelProvider, oauthRole, { remember: rememberMe });
    } catch (err: unknown) {
      setError(oauthErrorMessage(err, oauthPanelProvider));
      setOauthLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Enter both your email address and password to continue.');
      return;
    }

    try {
      setSubmitting(true);
      const loggedInUser = await login({ email, password, rememberMe });
      if (!loggedInUser.emailVerified && loggedInUser.role !== 'admin') {
        try {
          await resendVerificationCodeApi();
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(
              'carnet_verify_notice',
              JSON.stringify({
                variant: 'info',
                message: 'Sent. Check your inbox for your 6-digit verification code.',
              })
            );
          }
        } catch (resendErr: unknown) {
          if (typeof window !== 'undefined') {
            const msg =
              resendErr instanceof ApiError && resendErr.detail
                ? resendErr.detail
                : 'We could not send the email. Try again in a moment.';
            window.sessionStorage.setItem(
              'carnet_verify_notice',
              JSON.stringify({ variant: 'error', message: msg })
            );
          }
        }
        router.push('/verify-email');
        return;
      }
      router.push(`/${loggedInUser.role}/dashboard`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 403 && err.code === 'account_pending_deletion') {
          const rawDate =
            typeof err.data?.deletion_scheduled_for === 'string'
              ? err.data.deletion_scheduled_for
              : '';
          const formattedDate = rawDate
            ? new Date(rawDate).toLocaleDateString()
            : '14 days from deletion';
          const restoreToken =
            typeof err.data?.restore_token === 'string' ? err.data.restore_token : undefined;
          setPendingDeletion({ scheduledFor: formattedDate, restoreToken });
        } else if (err.status === 401) {
          setError('We could not sign you in. Check your email and password and try again.');
        } else if (err.status === 429) {
          setError('Too many attempts. Wait a minute and try again.');
        } else if (err.status === 0) {
          setError('We could not reach the server. Check your internet connection and try again.');
        } else {
          setError(err.detail || 'We could not sign you in. Try again shortly.');
        }
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'We could not sign you in. Check your email and password and try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Prevent flash while checking auth
  if (isLoading || user) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner variant="white" size="large" />
      </div>
    );
  }

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
      {/* Left Column: Hero branding and floating platform note card (offset lower via lg:pt-12) */}
      <section aria-label="Introduction" className="lg:col-span-7 animate-entrance-delayed">
        <AuthHeroPanel />
      </section>

      {/* Right Column: 480px White Form Card (starts higher) */}
      <section aria-label="Sign in form" className="lg:col-span-5 w-full flex justify-center lg:justify-end animate-entrance">
        <div className="w-full max-w-auth-card bg-card rounded-card p-6 sm:p-10 border border-hairline shadow-modal-elevation">
          {/* Tab Switcher: Sign in / Register with sliding underline */}
          <div aria-label="Account access options" className="flex items-center gap-8 border-b border-hairline mb-6 relative" role="tablist">
            <div
              role="tab"
              aria-selected="true"
              className="py-3 font-mono text-sm uppercase tracking-wider relative font-bold text-ink"
            >
              Sign in
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-ink transition-all duration-300 ease-carnet" />
            </div>
            <Link
              href="/register"
              role="tab"
              aria-selected="false"
              className="py-3 font-mono text-sm uppercase tracking-wider text-text-secondary hover:text-ink font-semibold transition-colors duration-200"
            >
              Register
            </Link>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-ink tracking-tight">
              Welcome <span className="font-bold text-accent-deep">back</span>
            </h2>
            <p className="text-base text-text-secondary mt-1 leading-relaxed">
              Use the email you registered with to access your workspace.
            </p>
            <p className="text-sm text-text-muted mt-2 leading-relaxed">
              What happens next: after you sign in, you go straight to your role dashboard.
            </p>
          </div>

          {/* Info message after email verification */}
          {verifiedNotice && !error && (
            <div className="mb-5">
              <FormMessage variant="info">Email verified. Sign in to continue.</FormMessage>
            </div>
          )}

          {/* Error message */}
          {error && (
            <div className="mb-5">
              <FormMessage variant="error">{error}</FormMessage>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Email input */}
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block font-sans text-base font-semibold text-text tracking-wide">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                autoComplete="email"
                required
                disabled={submitting}
                className="w-full h-12 px-4 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all duration-300 ease-carnet disabled:bg-fill disabled:cursor-not-allowed"
              />
            </div>

            {/* Password input with show/hide and Forgot password link below field */}
            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block font-sans text-base font-semibold text-text tracking-wide">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="current-password"
                  required
                  disabled={submitting}
                  className="w-full h-12 px-4 pr-12 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all duration-300 ease-carnet disabled:bg-fill disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-text-muted hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
              {/* Forgot password placed below field, right-aligned, single line at all widths */}
              <div className="flex justify-end pt-1">
                <Link
                  href="/forgot-password"
                  className="font-mono text-sm text-text-secondary hover:text-accent active:text-accent-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 rounded-sm transition-colors whitespace-nowrap"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            {/* Remember Me Checkbox */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  id="login-remember"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={submitting}
                  className="h-4 w-4 rounded border-hairline text-ink cursor-pointer focus:ring-accent"
                />
                <span className="text-sm font-medium text-text-secondary select-none">
                  Keep me signed in on this device
                </span>
              </label>
            </div>

            {/* Slide to submit */}
            <div className="pt-2">
              <SlideSubmit
                label="Sign in"
                loadingLabel="Signing in"
                loading={submitting}
              />
            </div>
          </form>

          {/* Divider */}
          <div className="relative my-6 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-hairline" />
            </div>
            <div className="relative bg-white px-3 font-mono text-sm uppercase tracking-wider font-semibold text-text-muted">
              Or continue with
            </div>
          </div>

          {/* Social options: LinkedIn full width, Google and GitHub side by side below it */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting || oauthLoading}
              onClick={() => handleOpenOAuthPanel('linkedin')}
              className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LinkedInIcon size={18} className="text-ink" />
              <span>Continue with LinkedIn</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting || oauthLoading}
                onClick={() => handleOpenOAuthPanel('google')}
                className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <GoogleIcon size={18} className="text-ink" />
                <span>Google</span>
              </button>

              <button
                type="button"
                disabled={submitting || oauthLoading}
                onClick={() => handleOpenOAuthPanel('github')}
                className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <GitHubIcon size={18} className="text-ink" />
                <span>GitHub</span>
              </button>
            </div>

            {oauthPanelProvider && (
              <div
                role="region"
                aria-label={`${OAUTH_PROVIDER_LABELS[oauthPanelProvider]} sign-in options`}
                className="mt-3 p-4 rounded-control border border-hairline bg-fill/40 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    Continue with {OAUTH_PROVIDER_LABELS[oauthPanelProvider]}
                  </p>
                  <button
                    type="button"
                    onClick={() => setOauthPanelProvider(null)}
                    disabled={oauthLoading}
                    className="font-mono text-xs uppercase tracking-wider text-text-secondary hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-1.5 py-0.5"
                  >
                    Close
                  </button>
                </div>

                <Select
                  id="oauth-role"
                  label="Select your role"
                  value={oauthRole}
                  onChange={(e) => setOauthRole(e.target.value as OAuthRole)}
                  options={OAUTH_ROLE_OPTIONS}
                  disabled={oauthLoading}
                />

                <ConsentBox
                  id="oauth-consent-checkbox"
                  checked={oauthConsent}
                  onChange={setOauthConsent}
                  label="Consent and data notice"
                  disabled={oauthLoading}
                >
                  By continuing, you agree to our{' '}
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-ink underline hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-1 rounded-sm"
                  >
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-ink underline hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-1 rounded-sm"
                  >
                    Privacy Policy
                  </Link>
                  . Profiles undergo verification before introduction requests are active. Contact details stay hidden until both sides accept.
                </ConsentBox>

                <Button
                  type="button"
                  variant="primary"
                  block
                  loading={oauthLoading}
                  disabled={!oauthConsent || !oauthRole || oauthLoading}
                  onClick={handleOAuthContinue}
                >
                  {oauthLoading
                    ? 'Connecting...'
                    : `Continue with ${OAUTH_PROVIDER_LABELS[oauthPanelProvider]}`}
                </Button>
              </div>
            )}
          </div>

          <Dialog
            open={pendingDeletion !== null}
            onOpenChange={(open) => {
              if (!open && !restoring) setPendingDeletion(null);
            }}
            title="Restore your account"
            description={
              pendingDeletion
                ? `This account is scheduled for permanent deletion on ${pendingDeletion.scheduledFor}. Restore it?`
                : undefined
            }
          >
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                disabled={restoring}
                onClick={() => setPendingDeletion(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                className="min-h-[44px]"
                loading={restoring}
                disabled={restoring}
                onClick={async () => {
                  if (!pendingDeletion) return;
                  setRestoring(true);
                  setError('');
                  try {
                    const res = await restoreAccountApi({
                      restoreToken: pendingDeletion.restoreToken,
                      email,
                      password,
                      rememberMe,
                    });
                    setPendingDeletion(null);
                    if (!res.user.emailVerified && res.user.role !== 'admin') {
                      router.push('/verify-email');
                    } else {
                      router.push(`/${res.user.role}/dashboard`);
                    }
                  } catch (restoreErr: unknown) {
                    setPendingDeletion(null);
                    setError(
                      restoreErr instanceof ApiError
                        ? restoreErr.detail
                        : 'Could not restore your account.'
                    );
                  } finally {
                    setRestoring(false);
                  }
                }}
              >
                {restoring ? 'Restoring...' : 'Restore account'}
              </Button>
            </div>
          </Dialog>

          {/* Switch to Register */}
          <div className="mt-6 text-center text-sm text-text-secondary">
            <span>Don&apos;t have an account?</span>
            <Link
              href="/register"
              className="font-semibold text-ink hover:text-accent hover:underline ml-1.5 focus:outline-none"
            >
              Register
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
