'use client';

/**
 * Mentor Dashboard (/mentor/dashboard)
 * Wires live data from:
 * - GET /api/v1/matching/me/profile  (404 → onboarding state)
 * - GET /api/v1/matching/me          (matches, pending requests, connected count)
 *
 * Conforms to DESIGN.md v3.9.2:
 * - Promise.allSettled: one failing section never blanks the others
 * - Auth gating: const { isLoading: authLoading } = useAuth()
 * - Derived loading: no synchronous setState in effect bodies
 * - Profile similarity label shown once per card (no funding probability claims)
 * - Language model simulation attribution without AI badges
 * - Mutual consent contact privacy: contact details hidden until both sides accept
 * - Pakistani context: Karachi, Lahore, Islamabad, PKR
 * FR-6, FR-23, NFR-6
 */

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { AlertCircleIcon, ArrowRightIcon, LockIcon, CheckIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { EcosystemProfileRead } from '@/types/talent';
import type { MatchRead } from '@/types/founder';

// ---------------------------------------------------------------------------
// Next-action persistence helpers (keyed per user, same pattern as talent)
// ---------------------------------------------------------------------------
function getStoredDoneIds(userId: number | string): Set<string> {
  try {
    if (typeof window === 'undefined') return new Set();
    const raw = window.localStorage.getItem(`fc_mentor_done_actions_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // ignore localStorage errors
  }
  return new Set();
}

function saveStoredDoneIds(userId: number | string, ids: Set<string>): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      `fc_mentor_done_actions_${userId}`,
      JSON.stringify(Array.from(ids))
    );
  } catch {
    // ignore localStorage errors
  }
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Service unavailable. Please try again later.';
    if (err.status === 503) return 'Service temporarily offline. Please try again later.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function MentorDashboardPage() {
  const { user, isLoading: authLoading } = useAuth();

  const [ecosystemProfile, setEcosystemProfile] = useState<EcosystemProfileRead | null>(null);
  const [matches, setMatches] = useState<MatchRead[] | null>(null);

  const [matchesError, setMatchesError] = useState('');
  const [generalError, setGeneralError] = useState('');

  const [doneActionIds, setDoneActionIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'active' | 'onboarding'>('active');
  const [openToMentees, setOpenToMentees] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);

  const token = authStorage.getToken();
  const isLoading = authLoading || (Boolean(token) && !initialLoaded && !generalError);

  // ---------------------------------------------------------------------------
  // Load data concurrently on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const currentToken = authStorage.getToken();

    async function loadDashboardData() {
      const activeUserId = user?.id || 'guest';
      const storedDone = getStoredDoneIds(activeUserId);
      if (!cancelled) setDoneActionIds(storedDone);

      const [profileRes, matchesRes] = await Promise.allSettled([
        api.get<EcosystemProfileRead>('/matching/me/profile', { token: currentToken }),
        api.get<MatchRead[]>('/matching/me', { token: currentToken }),
      ]);

      if (cancelled) return;

      // Profile — 404 means not created yet
      let ep: EcosystemProfileRead | null = null;
      if (profileRes.status === 'fulfilled') {
        ep = profileRes.value;
        setEcosystemProfile(ep);
      } else if (!(profileRes.reason instanceof ApiError && profileRes.reason.status === 404)) {
        // non-404 error: still show active but surface general error
        setGeneralError(formatApiError(profileRes.reason, 'Failed to load profile.'));
      }

      // Onboarding if no profile
      if (!ep) {
        setViewMode('onboarding');
      } else {
        setViewMode('active');
      }

      // Matches
      if (matchesRes.status === 'fulfilled') {
        setMatches(matchesRes.value || []);
      } else {
        setMatchesError(formatApiError(matchesRes.reason, 'Failed to load matches.'));
      }

      setInitialLoaded(true);
    }

    loadDashboardData().catch((err) => {
      if (!cancelled) {
        setGeneralError(err instanceof Error ? err.message : 'Dashboard initialization failed.');
        setInitialLoaded(true);
      }
    });

    return () => { cancelled = true; };
  }, [authLoading, user?.id]);

  // ---------------------------------------------------------------------------
  // Derived counts (from real match data)
  // ---------------------------------------------------------------------------
  const pendingIncomingCount = useMemo(
    () =>
      (matches || []).filter(
        (m) => m.request_status === 'pending' && m.founder_accepted && !m.candidate_accepted
      ).length,
    [matches]
  );

  const connectedCount = useMemo(
    () => (matches || []).filter((m) => m.mutual_acceptance).length,
    [matches]
  );

  const totalMatchesCount = useMemo(() => (matches || []).length, [matches]);

  const latestRequests = useMemo(() => (matches || []).slice(0, 3), [matches]);

  // ---------------------------------------------------------------------------
  // Profile completeness (derived from ecosystem profile fields)
  // ---------------------------------------------------------------------------
  const completeness = useMemo(() => {
    if (!ecosystemProfile) return 0;
    let score = 20; // base: account + consent
    if (ecosystemProfile.sector) score += 20;
    if (ecosystemProfile.skills && ecosystemProfile.skills.length > 0) score += 20;
    if (ecosystemProfile.stages && ecosystemProfile.stages.length > 0) score += 15;
    if (ecosystemProfile.summary) score += 15;
    if (ecosystemProfile.location) score += 10;
    return Math.min(100, score);
  }, [ecosystemProfile]);

  // ---------------------------------------------------------------------------
  // Client-side Next Actions
  // ---------------------------------------------------------------------------
  const nextActions = useMemo(() => {
    const hasProfile = Boolean(ecosystemProfile);
    const hasRequests = pendingIncomingCount > 0;
    const hasConnections = connectedCount > 0;

    return [
      {
        id: 'act-profile',
        index: '01',
        title: 'Complete your mentor profile',
        description:
          'Set your advisory focus areas, preferred startup stages, and availability to start receiving matched founder requests.',
        actionLabel: 'Edit profile',
        href: '/mentor/profile',
        completed: doneActionIds.has('act-profile') || (hasProfile && completeness >= 80),
      },
      {
        id: 'act-availability',
        index: '02',
        title: 'Set your availability',
        description:
          'Mark yourself as open to new mentees so the platform routes relevant founders to your profile.',
        actionLabel: 'Update availability',
        href: '/mentor/profile',
        completed:
          doneActionIds.has('act-availability') ||
          (hasProfile && ecosystemProfile?.availability === 'open'),
      },
      {
        id: 'act-requests',
        index: '03',
        title: 'Review inbound requests',
        description: `You have ${pendingIncomingCount} pending founder introduction ${pendingIncomingCount === 1 ? 'request' : 'requests'}. Accept or decline from the requests page.`,
        actionLabel: 'View requests',
        href: '/mentor/requests',
        completed: doneActionIds.has('act-requests') || (!hasRequests && hasConnections),
      },
      {
        id: 'act-connect',
        index: '04',
        title: 'Make your first connection',
        description:
          'Accept a founder request to unlock contact details and begin an advisory relationship.',
        actionLabel: 'View matches',
        href: '/mentor/requests',
        completed: doneActionIds.has('act-connect') || hasConnections,
      },
    ];
  }, [
    ecosystemProfile,
    completeness,
    pendingIncomingCount,
    connectedCount,
    doneActionIds,
  ]);

  // ---------------------------------------------------------------------------
  // Mark next action done (persisted)
  // ---------------------------------------------------------------------------
  const handleToggleDone = (id: string, checked: boolean) => {
    setDoneActionIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      saveStoredDoneIds(user?.id || 'guest', next);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const firstName = (user?.fullName || 'Mentor').split(' ')[0];
  const expertiseTags = ecosystemProfile?.skills?.slice(0, 5) || [];
  const sectorLabel = ecosystemProfile?.sector || '';
  const locationLabel = ecosystemProfile?.location || 'Pakistan';

  return (
    <div className="flex flex-col w-full max-w-[1200px] mx-auto space-y-8 pb-12 antialiased">

      {/* Sub-header: availability toggle + view switcher */}
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <div className="inline-flex items-center gap-3 bg-white/95 backdrop-blur-md px-4 py-1.5 rounded-pill border border-hairline-subtle shadow-sm">
          <span className="font-mono text-xs uppercase tracking-[0.05em] font-semibold text-ink select-none">
            Open to new mentees
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={openToMentees}
            onClick={() => setOpenToMentees((p) => !p)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 ${openToMentees ? 'bg-accent' : 'bg-disabled'}`}
          >
            <span className="sr-only">Toggle mentee availability</span>
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${openToMentees ? 'translate-x-5' : 'translate-x-0'}`}
            />
          </button>
        </div>

        <div
          role="group"
          aria-label="Dashboard view mode"
          className="flex items-center gap-1.5 bg-white/80 backdrop-blur-md p-1.5 rounded-pill border border-hairline-subtle shadow-sm"
        >
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[36px] cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent ${viewMode === 'active' ? 'bg-ink text-white font-semibold shadow-sm' : 'text-text-secondary hover:text-ink'}`}
          >
            Active dashboard
          </button>
          <button
            type="button"
            onClick={() => setViewMode('onboarding')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[36px] cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent ${viewMode === 'onboarding' ? 'bg-ink text-white font-semibold shadow-sm' : 'text-text-secondary hover:text-ink'}`}
          >
            First-time onboarding
          </button>
        </div>
      </div>

      {/* Hero greeting */}
      <section aria-labelledby="mentor-welcome-heading" className="flex flex-col gap-4 text-white">
        <div className="flex flex-col gap-2 max-w-3xl">
          <h1
            id="mentor-welcome-heading"
            className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight font-sans"
          >
            Welcome back,{' '}
            <span className="font-serif italic font-normal text-carnet-yellow">{firstName}</span>
          </h1>
          <p className="font-sans text-base sm:text-lg text-white/90 leading-relaxed">
            {sectorLabel && <strong className="font-semibold text-white">{sectorLabel}</strong>}
            {sectorLabel && ' · '}
            {locationLabel} · Review inbound founder requests and manage your advisory relationships across Pakistan.
          </p>
        </div>
      </section>

      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{generalError}</span>
        </div>
      )}

      {/* VIEW A: ACTIVE DASHBOARD */}
      {viewMode === 'active' && (
        <div className="flex flex-col space-y-8 w-full transition-opacity duration-300">

          {/* Operational summary ink card */}
          <section
            aria-labelledby="mentor-operational-summary-heading"
            className="relative w-full rounded-card bg-ink text-canvas p-6 sm:p-8 lg:p-10 shadow-card overflow-hidden border border-ink-border"
          >
            <div className="relative z-10 flex flex-col lg:flex-row justify-between gap-8">
              {/* Left: counts */}
              <div className="flex-1 space-y-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-2 h-2 rounded-full bg-accent" />
                    <span className="font-mono text-xs uppercase tracking-[0.05em] text-white/70 font-medium">
                      Mentor activity
                    </span>
                  </div>
                  <h2
                    id="mentor-operational-summary-heading"
                    className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans"
                  >
                    Operational summary
                  </h2>
                </div>

                <div className="h-px w-full bg-ink-border" />

                {matchesError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-control bg-status-error-wash/10 border border-status-error/20 px-4 py-3 text-sm text-status-error"
                  >
                    <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>{matchesError}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
                    <div className="space-y-1">
                      <div
                        className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                        data-testid="pending-count"
                      >
                        {pendingIncomingCount}
                      </div>
                      <div className="text-sm font-semibold text-white/90">Inbound requests</div>
                      <p className="text-xs text-text-muted">Pending advisory review</p>
                    </div>

                    <div className="space-y-1">
                      <div
                        className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                        data-testid="connected-count"
                      >
                        {connectedCount}
                      </div>
                      <div className="text-sm font-semibold text-white/90">Connected</div>
                      <p className="text-xs text-text-muted">Mutual introductions accepted</p>
                    </div>

                    <div className="space-y-1">
                      <div
                        className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                        data-testid="matches-count"
                      >
                        {totalMatchesCount}
                      </div>
                      <div className="text-sm font-semibold text-white/90">Advisory matches</div>
                      <p className="text-xs text-text-muted">Suggested by profile similarity</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: expertise panel */}
              <div className="lg:w-80 bg-ink-raised rounded-2xl p-5 border border-ink-border flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs uppercase tracking-[0.05em] text-white/70 font-semibold">
                      Advisory focus
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  </div>
                  {expertiseTags.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {expertiseTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-pill bg-ink-border/80 text-white/90 font-mono text-xs tracking-tight"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-white/50">
                      No skills added yet.{' '}
                      <Link href="/mentor/profile" className="underline text-accent">
                        Add expertise
                      </Link>
                    </p>
                  )}
                </div>
                <div className="pt-2 border-t border-ink-border/50">
                  <Link
                    href="/mentor/profile"
                    className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.05em] text-accent hover:text-white transition-colors py-1 focus:outline-none focus-visible:underline"
                  >
                    <span>Update advisory profile</span>
                    <ArrowRightIcon className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Two-column layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: Latest matches */}
            <section
              aria-labelledby="mentor-latest-requests-heading"
              className="lg:col-span-7 bg-card rounded-card border border-row-line p-6 sm:p-8 shadow-sm space-y-6"
            >
              <div className="space-y-2 border-b border-row-line pb-4">
                <div className="flex items-center justify-between">
                  <h2
                    id="mentor-latest-requests-heading"
                    className="text-xl sm:text-2xl font-bold tracking-tight text-ink font-sans"
                  >
                    Latest{' '}
                    <span className="font-serif italic font-normal text-accent">requests</span>
                  </h2>
                  <Badge variant="accent">{totalMatchesCount} matches</Badge>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Profile similarity, not a funding probability. Contact details stay hidden until
                  both sides accept.
                </p>
              </div>

              {matchesError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
                >
                  <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{matchesError}</span>
                </div>
              ) : latestRequests.length === 0 ? (
                <EmptyState
                  title="No matches yet"
                  description="When Pakistani founders match your advisory profile, they will appear here."
                />
              ) : (
                <div className="space-y-4">
                  {latestRequests.map((m, idx) => {
                    const isMutual = m.mutual_acceptance;
                    const displayName = m.startup_name || m.candidate_role || 'Founder';
                    const pct = Math.min(100, Math.max(0, Math.round(m.score > 1 ? m.score : m.score * 100)));
                    return (
                      <article
                        key={m.id}
                        className="p-5 rounded-2xl border border-hairline hover:border-accent/40 hover:shadow-card-hover transition-all bg-card space-y-3"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs uppercase tracking-[0.05em] text-text-muted font-bold">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <h3 className="font-bold text-ink text-base">{displayName}</h3>
                              {m.sector && (
                                <span className="text-xs text-text-secondary">· {m.sector}</span>
                              )}
                            </div>
                            {m.location && (
                              <p className="text-xs text-text-muted">{m.location}</p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <Badge variant="accent" className="font-bold">{pct}%</Badge>
                            <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-text-muted font-medium">
                              Profile similarity
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          {isMutual ? (
                            <div className="flex items-center gap-1.5 text-xs text-status-success font-semibold">
                              <CheckIcon className="w-4 h-4" />
                              <span>{m.contact_email || 'Contact details shared'}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                              <LockIcon className="w-3.5 h-3.5" />
                              <span>Contact details stay hidden until both sides accept.</span>
                            </div>
                          )}
                          <Badge
                            variant={
                              m.request_status === 'accepted'
                                ? 'success'
                                : m.request_status === 'declined'
                                ? 'default'
                                : m.request_status === 'pending'
                                ? 'warning'
                                : 'accent'
                            }
                          >
                            {m.request_status}
                          </Badge>
                        </div>
                      </article>
                    );
                  })}

                  <div className="pt-2 text-center">
                    <Link
                      href="/mentor/requests"
                      className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.05em] text-accent hover:text-ink transition-colors focus:outline-none focus-visible:underline"
                    >
                      <span>View all requests</span>
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT: Pending requests count + completeness */}
            <div className="lg:col-span-5 space-y-6">
              {/* Pending requests card */}
              <section
                aria-labelledby="mentor-pending-heading"
                className="bg-card rounded-card border border-row-line p-6 shadow-sm space-y-5"
              >
                <div className="flex items-center justify-between border-b border-row-line pb-4">
                  <div>
                    <h2
                      id="mentor-pending-heading"
                      className="text-xl font-bold tracking-tight text-ink font-sans"
                    >
                      Pending{' '}
                      <span className="font-serif italic font-normal text-accent">requests</span>
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Contact details stay hidden until both sides accept.
                    </p>
                  </div>
                  <Badge variant="accent">{pendingIncomingCount}</Badge>
                </div>

                {matchesError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
                  >
                    <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>{matchesError}</span>
                  </div>
                ) : pendingIncomingCount === 0 ? (
                  <EmptyState
                    title="No pending requests"
                    description="When founders send you introduction requests, they appear here."
                  />
                ) : (
                  <Link
                    href="/mentor/requests"
                    className="block w-full"
                  >
                    <Button variant="primary" size="sm" className="w-full">
                      Review {pendingIncomingCount}{' '}
                      {pendingIncomingCount === 1 ? 'request' : 'requests'}
                    </Button>
                  </Link>
                )}
              </section>

              {/* Profile completeness card */}
              <section
                aria-labelledby="mentor-completeness-heading"
                className="bg-card rounded-card border border-row-line p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between border-b border-row-line pb-3">
                  <h2
                    id="mentor-completeness-heading"
                    className="text-lg font-bold tracking-tight text-ink font-sans"
                  >
                    Profile{' '}
                    <span className="font-serif italic font-normal text-accent">completeness</span>
                  </h2>
                  <span className="font-mono text-sm font-bold text-ink">{completeness}%</span>
                </div>

                <div className="space-y-2">
                  <div className="w-full bg-fill rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-accent h-2 rounded-full transition-all duration-500"
                      style={{ width: `${completeness}%` }}
                      aria-label={`${completeness}% complete`}
                    />
                  </div>
                  <p className="text-xs text-text-secondary">
                    {completeness < 80
                      ? 'Add your sector, skills, and summary to increase visibility.'
                      : 'Your profile is well-configured to attract relevant founders.'}
                  </p>
                </div>

                {completeness < 100 && (
                  <Link href="/mentor/profile">
                    <Button variant="secondary" size="sm" className="w-full">
                      Complete profile
                    </Button>
                  </Link>
                )}
              </section>
            </div>
          </div>

          {/* Recommended next actions */}
          <section
            aria-labelledby="mentor-next-actions-heading"
            className="bg-card rounded-card border border-row-line p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="border-b border-row-line pb-4">
              <h2
                id="mentor-next-actions-heading"
                className="text-xl sm:text-2xl font-bold tracking-tight text-ink font-sans"
              >
                Recommended next{' '}
                <span className="font-serif italic font-normal text-accent">actions</span>
              </h2>
              <p className="text-xs text-text-secondary mt-1">
                Check items off as you complete them. Progress is saved locally.
              </p>
            </div>

            <div className="space-y-3">
              {nextActions.map((action) => (
                <div
                  key={action.id}
                  className={`p-4 rounded-xl border flex items-start gap-4 ${action.completed ? 'border-hairline bg-fill/40 opacity-70' : 'border-hairline bg-card hover:border-accent/40 transition-colors'}`}
                >
                  <input
                    type="checkbox"
                    id={`action-${action.id}`}
                    checked={action.completed}
                    onChange={(e) => handleToggleDone(action.id, e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-accent focus:ring-accent shrink-0 cursor-pointer"
                    aria-label={action.title}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <label
                          htmlFor={`action-${action.id}`}
                          className={`font-semibold text-sm cursor-pointer ${action.completed ? 'line-through text-text-secondary' : 'text-ink'}`}
                        >
                          {action.index}. {action.title}
                        </label>
                        <p className="text-xs text-text-secondary mt-0.5">{action.description}</p>
                      </div>
                      {!action.completed && (
                        <Link href={action.href} className="shrink-0">
                          <Button variant="secondary" size="sm" className="text-xs min-h-[36px] whitespace-nowrap">
                            {action.actionLabel}
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* VIEW B: ONBOARDING */}
      {viewMode === 'onboarding' && (
        <section
          aria-labelledby="mentor-onboarding-heading"
          className="bg-card rounded-card border border-row-line p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="border-b border-row-line pb-4 space-y-1">
            <h2
              id="mentor-onboarding-heading"
              className="text-2xl font-bold tracking-tight text-ink font-sans"
            >
              Mentor onboarding{' '}
              <span className="font-serif italic font-normal text-accent">guide</span>
            </h2>
            <p className="text-xs text-text-secondary">
              Configure your mentor profile, advisory focus, and availability to start receiving
              relevant founder introduction requests.
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                id: 'ob-profile',
                title: 'Create your mentor profile',
                description:
                  'Set your sector, advisory skills, preferred startup stages, location, and professional summary.',
                actionLabel: 'Create profile',
                href: '/mentor/profile',
                done: Boolean(ecosystemProfile),
              },
              {
                id: 'ob-availability',
                title: 'Mark yourself as open to mentees',
                description:
                  'Set your availability to open so the matching system routes relevant founders to you.',
                actionLabel: 'Set availability',
                href: '/mentor/profile',
                done:
                  Boolean(ecosystemProfile) && ecosystemProfile?.availability === 'open',
              },
              {
                id: 'ob-requests',
                title: 'Review introduction requests',
                description:
                  'Once your profile is live, inbound founder requests appear on your requests page.',
                actionLabel: 'View requests',
                href: '/mentor/requests',
                done: connectedCount > 0,
              },
              {
                id: 'ob-connect',
                title: 'Accept your first connection',
                description:
                  'Accepting a request unlocks contact details and begins an advisory relationship.',
                actionLabel: 'View matches',
                href: '/mentor/requests',
                done: connectedCount > 0,
              },
            ].map((step, idx) => (
              <div
                key={step.id}
                className="p-5 rounded-2xl border border-hairline bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-mono text-xs font-semibold ${step.done ? 'bg-status-success text-white' : 'bg-fill text-text-secondary'}`}
                  >
                    {step.done ? <CheckIcon className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-ink text-sm sm:text-base">{step.title}</h3>
                    <p className="text-xs text-text-secondary max-w-xl">{step.description}</p>
                  </div>
                </div>

                <div className="self-end sm:self-auto shrink-0">
                  {step.done ? (
                    <Badge variant="success">Completed</Badge>
                  ) : (
                    <Link href={step.href}>
                      <Button variant="primary" size="sm" className="text-xs min-h-[44px] sm:min-h-[36px]">
                        {step.actionLabel}
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* CTA to mentor profile for onboarding state */}
          <div className="pt-2 text-center">
            <Link href="/mentor/profile">
              <Button variant="primary">
                Set up my mentor profile
              </Button>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
