'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types/auth';
import { ConsentBox, FormMessage, Input, PasswordStrength, Select, SlideSubmit, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError } from '@/lib/api';
import { getRoleDisplayLabel } from '@/lib/roles';
import { saveRegistrationProfileDraft } from '@/lib/registrationProfileDraft';
import { PROFILE_SECTOR_OPTIONS } from '@/lib/sectors';
import { validatePersonName } from '@/lib/validation';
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

const ROLE_OPTIONS = [
  { value: 'founder', label: 'Startup founder' },
  { value: 'talent', label: 'Job seeker' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'investor', label: 'Investor' },
];

const ROLE_HINTS: Record<UserRole, string> = {
  founder: 'Building or scaling a startup in Pakistan',
  talent: 'Software, design, product or growth operator',
  mentor: 'Advising early-stage startup founders with domain expertise',
  investor: 'Angel, syndicate, or venture fund allocating capital',
  admin: '',
};

const STAGE_OPTIONS = [
  { value: '', label: 'Select a stage' },
  { value: 'idea', label: 'Idea' },
  { value: 'mvp', label: 'MVP' },
  { value: 'growth', label: 'Growth' },
  { value: 'scaling', label: 'Scaling' },
];

export default function RegisterPage() {
  const router = useRouter();
  const { user, register, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(user.emailVerified ? `/${user.role}/dashboard` : '/verify-email');
    }
  }, [user, isLoading, router]);

  const [fullName, setFullName] = useState('');
  const [fullNameError, setFullNameError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('founder');
  const [matchingSector, setMatchingSector] = useState('');
  const [matchingStage, setMatchingStage] = useState('');
  const [matchingSkills, setMatchingSkills] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const paramRole = new URLSearchParams(window.location.search).get('role');
    if (
      paramRole === 'founder' ||
      paramRole === 'talent' ||
      paramRole === 'mentor' ||
      paramRole === 'investor'
    ) {
      void Promise.resolve().then(() => setRole(paramRole));
    }
  }, []);

  const canStartOAuth = Boolean(role) && agreedToTerms && !submitting && oauthLoading === null;

  const handleOAuthStart = async (provider: OAuthProvider) => {
    if (!role || !agreedToTerms) return;
    setError('');
    try {
      setOauthLoading(provider);
      await startOAuthSignIn(provider, role as OAuthRole, { remember: false });
    } catch (err: unknown) {
      setError(oauthErrorMessage(err, provider));
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const nameError = validatePersonName(fullName);
    if (nameError) {
      setFullNameError(nameError);
      setError(nameError);
      return;
    }
    setFullNameError('');

    if (!email || !password) {
      setError('Please fill in both email and password.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (password.length > 128) {
      setError('Password must not exceed 128 characters.');
      return;
    }

    if (!agreedToTerms) {
      setError('You must agree to the terms and privacy policy before registering.');
      return;
    }

    try {
      setSubmitting(true);
      const newUser = await register({
        fullName: fullName.trim(),
        email,
        password,
        role,
        agreedToTerms,
      });
      const skills = matchingSkills.split(',').map((skill) => skill.trim()).filter(Boolean);
      if (matchingSector || matchingStage || skills.length > 0) {
        saveRegistrationProfileDraft(newUser.id, role, {
          sector: matchingSector,
          stages: matchingStage ? [matchingStage] : [],
          skills,
        });
      }
      router.push('/verify-email');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          if (err.code === 'account_pending_deletion') {
            setError(
              'An account with this email already exists and is scheduled for deletion. Sign in to restore your account.'
            );
          } else if (err.code === 'account_exists' && typeof err.data?.role === 'string') {
            const existingRole = getRoleDisplayLabel(err.data.role);
            setError(
              `An account with this email already exists as ${existingRole}. Sign in instead, or register here with a different email.`
            );
          } else {
            setError(
              'An account with this email address already exists. Sign in instead, or register here with a different email.'
            );
          }
        } else if (err.status === 400) {
          setError('You must agree to the terms and privacy policy before registering.');
        } else if (err.status === 403) {
          setError(err.detail || 'Admin accounts cannot be registered publicly.');
        } else if (err.status === 422) {
          setError(err.detail || 'Validation error. Please check your inputs.');
        } else if (err.status === 429) {
          setError('Too many attempts. Please wait a minute and try again.');
        } else if (err.status === 0) {
          setError('Unable to connect to the server. Please check your internet connection.');
        } else {
          setError(err.detail || 'Registration failed. Please try again.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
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
      {/* Left Column: Hero branding and floating platform note card */}
      <section aria-label="Introduction" className="lg:col-span-7 animate-entrance-delayed">
        <AuthHeroPanel />
      </section>

      {/* Right Column: 480px White Form Card (starts higher) */}
      <section aria-label="Account registration form" className="lg:col-span-5 w-full flex justify-center lg:justify-end animate-entrance">
        <div className="w-full max-w-auth-card bg-card rounded-card p-6 sm:p-10 border border-hairline shadow-modal-elevation">
          {/* Tab Switcher: Sign in / Register with sliding underline */}
          <div aria-label="Account access options" className="flex items-center gap-8 border-b border-hairline mb-6 relative" role="tablist">
            <Link
              href="/login"
              role="tab"
              aria-selected="false"
              className="py-3 font-mono text-sm uppercase tracking-wider text-text-secondary hover:text-ink font-semibold transition-colors duration-200"
            >
              Sign in
            </Link>
            <div
              role="tab"
              aria-selected="true"
              className="py-3 font-mono text-sm uppercase tracking-wider relative font-bold text-ink"
            >
              Register
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-ink transition-all duration-300 ease-carnet" />
            </div>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-ink tracking-tight">
              Create <span className="font-bold text-accent-deep">account</span>
            </h2>
            <p className="text-base text-text-secondary mt-1 leading-relaxed">
              Join Pakistan&apos;s startup network with verified introductions.
            </p>
            <div className="mt-3 text-sm text-text-muted space-y-1 leading-relaxed">
              <p className="font-semibold text-text-secondary">What happens next</p>
              <p>Startup founder: build a startup profile and see your readiness guide.</p>
              <p>Job seeker: share skills and apply to startup roles.</p>
              <p>Mentor or Investor: verify your profile before matching. A verification link is emailed after you register.</p>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-5">
              <FormMessage variant="error">{error}</FormMessage>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Full Name input */}
            <Input
              id="register-fullname"
              label="Full name"
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fullNameError) setFullNameError('');
              }}
              error={fullNameError || undefined}
              placeholder="e.g. Bilal Ahmed"
              autoComplete="name"
              maxLength={100}
              required
              disabled={submitting}
            />

            {/* Email input */}
            <div className="space-y-1.5">
              <label htmlFor="register-email" className="block font-sans text-base font-semibold text-text tracking-wide">
                Email address
              </label>
              <input
                id="register-email"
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

            {/* Password input with show/hide and strength meter */}
            <div className="space-y-1.5">
              <label htmlFor="register-password" className="block font-sans text-base font-semibold text-text tracking-wide">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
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

              <PasswordStrength password={password} />
            </div>

            {/* Role Select: single word roles, description in hint */}
            <Select
              label="Select your role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              options={ROLE_OPTIONS}
              hint={ROLE_HINTS[role]}
            />

            <fieldset className="space-y-4 rounded-control border border-hairline p-4">
              <legend className="px-1 text-sm font-semibold text-ink">Matching details (optional)</legend>
              <p className="text-sm text-text-secondary">
                Add a few details now. You can complete your profile later for more accurate matches.
              </p>
              <Select
                label={role === 'founder' ? 'Startup sector' : 'Sector of interest'}
                value={matchingSector}
                onChange={(e) => setMatchingSector(e.target.value)}
                options={PROFILE_SECTOR_OPTIONS}
                disabled={submitting}
              />
              <Select
                label={role === 'founder' ? 'Startup stage' : 'Startup stage of interest'}
                value={matchingStage}
                onChange={(e) => setMatchingStage(e.target.value)}
                options={STAGE_OPTIONS}
                disabled={submitting}
              />
              <div className="space-y-1.5">
                <label htmlFor="register-matching-skills" className="block font-sans text-base font-semibold text-text tracking-wide">
                  {role === 'founder' ? 'Startup skills' : 'Skills'}
                </label>
                <input
                  id="register-matching-skills"
                  type="text"
                  value={matchingSkills}
                  onChange={(e) => setMatchingSkills(e.target.value)}
                  placeholder="e.g. Python, product design"
                  maxLength={500}
                  disabled={submitting}
                  className="w-full h-12 px-4 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all duration-300 ease-carnet disabled:bg-fill disabled:cursor-not-allowed"
                />
                <p className="text-xs text-text-muted">Separate skills with commas.</p>
              </div>
            </fieldset>

            {/* Consent and Data Notice Box */}
            <ConsentBox
              id="consent-checkbox"
              checked={agreedToTerms}
              onChange={setAgreedToTerms}
              label="Consent and data notice"
            >
              By creating an account, you agree to our{' '}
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

            {/* Slide to submit */}
            <div className="pt-2">
              <SlideSubmit
                label="Create account"
                loadingLabel="Creating account"
                loading={submitting}
                disabled={!agreedToTerms}
              />
            </div>

            {!agreedToTerms && (
              <p className="text-center text-sm text-text-muted -mt-2">
                Create account is disabled until you agree to the terms above.
              </p>
            )}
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
              disabled={!canStartOAuth}
              onClick={() => handleOAuthStart('linkedin')}
              className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-hairline"
            >
              {oauthLoading === 'linkedin' ? (
                <Spinner size="sm" variant="ink" />
              ) : (
                <LinkedInIcon size={18} className="text-ink" />
              )}
              <span>{oauthLoading === 'linkedin' ? 'Connecting...' : 'Continue with LinkedIn'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!canStartOAuth}
                onClick={() => handleOAuthStart('google')}
                className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-hairline"
              >
                {oauthLoading === 'google' ? (
                  <Spinner size="sm" variant="ink" />
                ) : (
                  <GoogleIcon size={18} className="text-ink" />
                )}
                <span>{oauthLoading === 'google' ? 'Connecting...' : 'Google'}</span>
              </button>

              <button
                type="button"
                disabled={!canStartOAuth}
                onClick={() => handleOAuthStart('github')}
                className="w-full h-11 rounded-pill border border-hairline bg-white text-ink font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors hover:bg-fill/50 hover:border-input-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-hairline"
              >
                {oauthLoading === 'github' ? (
                  <Spinner size="sm" variant="ink" />
                ) : (
                  <GitHubIcon size={18} className="text-ink" />
                )}
                <span>{oauthLoading === 'github' ? 'Connecting...' : 'GitHub'}</span>
              </button>
            </div>

            {(!role || !agreedToTerms) && (
              <p className="text-center text-sm text-text-muted pt-1">
                Select a role and agree to the terms above to continue with a provider.
              </p>
            )}
          </div>

          {/* Switch to Sign In */}
          <div className="mt-6 text-center text-sm text-text-secondary">
            <span>Already have an account?</span>
            <Link
              href="/login"
              className="font-semibold text-ink hover:text-accent hover:underline ml-1.5 focus:outline-none"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
