'use client';

/**
 * Talent Dashboard (/talent/dashboard)
 * Wires live data from:
 * - GET /api/v1/talent/me/profile & GET /api/v1/matching/me/profile (profile completeness)
 * - GET /api/v1/matching/me (matches and pending incoming requests)
 * - GET /api/v1/jobs/applications/me (tracked applications and status counts)
 * - GET /api/v1/jobs/saved (saved listings count)
 * - GET /api/v1/resumes/history?limit=5 (latest resume optimization)
 * - GET /api/v1/jobs?limit=5 (recommended open roles)
 *
 * Conforms to DESIGN.md v3.9.2:
 * - Pakistani tech ecosystem context
 * - Sentence case headings and labels
 * - Profile similarity label shown once per card (no hiring probability claims)
 * - Language model simulation attribution notice without AI badges
 * - Mutual consent contact privacy: contact details hidden until both sides accept
 */

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ArrowRightIcon, LockIcon, AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  TalentProfileRead,
  EcosystemProfileRead,
  JobListingRead,
  TalentJobApplicationRead,
  ResumeOptimizationRead,
} from '@/types/talent';
import type { MatchRead } from '@/types/founder';

interface NextActionItem {
  id: string;
  index: string;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  completed: boolean;
}

function getStoredDoneIds(userId: number | string): Set<string> {
  try {
    if (typeof window === 'undefined') return new Set();
    const raw = window.localStorage.getItem(`fc_talent_done_actions_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed);
      }
    }
  } catch {
    // Ignore localStorage errors
  }
  return new Set();
}

function saveStoredDoneIds(userId: number | string, ids: Set<string>): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      `fc_talent_done_actions_${userId}`,
      JSON.stringify(Array.from(ids))
    );
  } catch {
    // Ignore localStorage errors
  }
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment before trying again.';
    }
    if (err.status === 502) {
      return 'Service unavailable. Please try again later.';
    }
    if (err.status === 503) {
      return 'Service temporarily offline. Please try again later.';
    }
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function TalentDashboardPage() {
  const { user, isLoading: authLoading } = useAuth();

  // Core backend data states
  const [talentProfile, setTalentProfile] = useState<TalentProfileRead | null>(null);
  const [ecosystemProfile, setEcosystemProfile] = useState<EcosystemProfileRead | null>(null);
  const [matches, setMatches] = useState<MatchRead[] | null>(null);
  const [applications, setApplications] = useState<TalentJobApplicationRead[] | null>(null);
  const [savedJobs, setSavedJobs] = useState<JobListingRead[] | null>(null);
  const [resumes, setResumes] = useState<ResumeOptimizationRead[] | null>(null);
  const [recommendedJobs, setRecommendedJobs] = useState<JobListingRead[] | null>(null);

  // Section error states
  const [profileError, setProfileError] = useState('');
  const [matchesError, setMatchesError] = useState('');
  const [appsError, setAppsError] = useState('');
  const [savedError, setSavedError] = useState('');
  const [resumesError, setResumesError] = useState('');
  const [jobsError, setJobsError] = useState('');
  const [generalError, setGeneralError] = useState('');

  // Done action IDs tracked in localStorage per talent user
  const [doneActionIds, setDoneActionIds] = useState<Set<string>>(new Set());

  // Interactive UI state
  const [viewMode, setViewMode] = useState<'active' | 'onboarding'>('active');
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
      // 1. Restore done actions from localStorage
      const activeUserId = user?.id || 'guest';
      const storedDone = getStoredDoneIds(activeUserId);
      if (!cancelled) {
        setDoneActionIds(storedDone);
      }

      // 2. Fetch all section endpoints with Promise.allSettled
      const [
        talentRes,
        ecoRes,
        matchesRes,
        appsRes,
        savedRes,
        resumesRes,
        jobsRes,
      ] = await Promise.allSettled([
        api.get<TalentProfileRead>('/talent/me/profile', { token: currentToken }),
        api.get<EcosystemProfileRead>('/matching/me/profile', { token: currentToken }),
        api.get<MatchRead[]>('/matching/me', { token: currentToken }),
        api.get<TalentJobApplicationRead[]>('/jobs/applications/me', { token: currentToken }),
        api.get<JobListingRead[]>('/jobs/saved', { token: currentToken }),
        api.get<ResumeOptimizationRead[]>('/resumes/history?limit=5', { token: currentToken }),
        api.get<JobListingRead[]>('/jobs?limit=5', { token: currentToken }),
      ]);

      if (cancelled) return;

      // Profile results (404 means not created yet)
      let tp: TalentProfileRead | null = null;
      let ep: EcosystemProfileRead | null = null;
      let tpError = '';
      let epError = '';

      if (talentRes.status === 'fulfilled') {
        tp = talentRes.value;
        setTalentProfile(tp);
      } else if (
        !(talentRes.reason instanceof ApiError && talentRes.reason.status === 404)
      ) {
        tpError = formatApiError(talentRes.reason, 'Failed to load talent profile.');
      }

      if (ecoRes.status === 'fulfilled') {
        ep = ecoRes.value;
        setEcosystemProfile(ep);
      } else if (
        !(ecoRes.reason instanceof ApiError && ecoRes.reason.status === 404)
      ) {
        epError = formatApiError(ecoRes.reason, 'Failed to load matching profile.');
      }

      if (tpError || epError) {
        setProfileError(tpError || epError);
      }

      // Default viewMode: onboarding if no profile exists, otherwise active
      if (!tp && !ep) {
        setViewMode('onboarding');
      } else {
        setViewMode('active');
      }

      // Matches result
      if (matchesRes.status === 'fulfilled') {
        setMatches(matchesRes.value || []);
      } else {
        setMatchesError(formatApiError(matchesRes.reason, 'Failed to load matches.'));
      }

      // Applications result
      if (appsRes.status === 'fulfilled') {
        setApplications(appsRes.value || []);
      } else {
        setAppsError(formatApiError(appsRes.reason, 'Failed to load applications.'));
      }

      // Saved jobs result
      if (savedRes.status === 'fulfilled') {
        setSavedJobs(savedRes.value || []);
      } else {
        setSavedError(formatApiError(savedRes.reason, 'Failed to load saved jobs.'));
      }

      // Resumes result
      if (resumesRes.status === 'fulfilled') {
        setResumes(resumesRes.value || []);
      } else {
        setResumesError(formatApiError(resumesRes.reason, 'Failed to load resume analysis.'));
      }

      // Recommended jobs result
      if (jobsRes.status === 'fulfilled') {
        setRecommendedJobs(jobsRes.value || []);
      } else {
        setJobsError(formatApiError(jobsRes.reason, 'Failed to load recommended roles.'));
      }

      setInitialLoaded(true);
    }

    loadDashboardData().catch((err) => {
      if (!cancelled) {
        setGeneralError(err instanceof Error ? err.message : 'Dashboard initialization failed.');
        setInitialLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id]);

  // ---------------------------------------------------------------------------
  // Profile Completeness Calculation
  // ---------------------------------------------------------------------------
  const completeness = useMemo(() => {
    if (!talentProfile && !ecosystemProfile) return 0;
    let score = 20; // base consent and account
    if (talentProfile?.headline) score += 15;
    if (ecosystemProfile?.skills && ecosystemProfile.skills.length > 0) score += 20;
    if (talentProfile?.experience && talentProfile.experience.length > 0) score += 15;
    if (talentProfile?.education && talentProfile.education.length > 0) score += 15;
    if (talentProfile?.github_url || talentProfile?.linkedin_url) score += 15;
    return Math.min(100, score);
  }, [talentProfile, ecosystemProfile]);

  // ---------------------------------------------------------------------------
  // Client-side Next Actions
  // ---------------------------------------------------------------------------
  const nextActions: NextActionItem[] = useMemo(() => {
    const items: NextActionItem[] = [];

    // 1. Profile action
    const hasProfile = Boolean(talentProfile || ecosystemProfile);
    items.push({
      id: 'act-profile',
      index: '01',
      title: 'Complete your technical profile',
      description: 'Detail your primary programming languages, frameworks, and database proficiencies.',
      actionLabel: 'Edit profile',
      href: '/talent/profile',
      completed: doneActionIds.has('act-profile') || (hasProfile && completeness >= 80),
    });

    // 2. Resume upload action
    const hasResume = (resumes?.length ?? 0) > 0;
    items.push({
      id: 'act-resume',
      index: '02',
      title: 'Upload your verified resume',
      description: 'Structured resume parsing generates suggestions without automated filtering.',
      actionLabel: 'Manage CV',
      href: '/talent/resume',
      completed: doneActionIds.has('act-resume') || hasResume,
    });

    // 3. GitHub / LinkedIn connection
    const hasLinks = Boolean(talentProfile?.github_url || talentProfile?.linkedin_url);
    items.push({
      id: 'act-links',
      index: '03',
      title: 'Connect verified public links',
      description: 'Link your public GitHub repositories or LinkedIn profile to reach 100% completeness.',
      actionLabel: 'Add links',
      href: '/talent/profile',
      completed: doneActionIds.has('act-links') || hasLinks,
    });

    // 4. Job exploration
    const hasApps = (applications?.length ?? 0) > 0;
    items.push({
      id: 'act-apply',
      index: '04',
      title: 'Explore startup tech jobs and internships',
      description: 'Browse curated engineering openings at verified Pakistani startups.',
      actionLabel: 'Browse jobs',
      href: '/talent/jobs',
      completed: doneActionIds.has('act-apply') || hasApps,
    });

    // 5. Match requests
    const pendingIncoming = matches?.filter(
      (m) => m.request_status === 'pending' && !m.candidate_accepted && m.founder_accepted
    );
    const pendingCount = pendingIncoming?.length ?? 0;
    items.push({
      id: 'act-matches',
      index: '05',
      title: 'Respond to ecosystem introduction requests',
      description:
        pendingCount > 0
          ? `${pendingCount} introduction request${pendingCount > 1 ? 's' : ''} awaiting your response.`
          : 'Direct introductions to technical founders building early stage startups in Pakistan.',
      actionLabel: 'View matches',
      href: '/talent/matches',
      completed: doneActionIds.has('act-matches'),
    });

    return items;
  }, [talentProfile, ecosystemProfile, completeness, resumes, applications, matches, doneActionIds]);

  const toggleAction = (id: string) => {
    const activeUserId = user?.id || 'guest';
    setDoneActionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      saveStoredDoneIds(activeUserId, next);
      return next;
    });
  };

  // Operational counts derived from real API data
  const applicationsSubmittedCount = applications?.length ?? 0;
  const introductionsAcceptedCount = matches?.filter((m) => m.mutual_acceptance).length ?? 0;
  const startupMatchesCount = matches?.length ?? 0;

  const displayName = user?.fullName || 'Hamza Iqbal';
  const firstName = displayName.split(' ')[0] || 'Hamza';
  const roleHeadline = talentProfile?.headline || 'Backend developer';
  const locationCity = ecosystemProfile?.location || 'Lahore';

  // Latest resume optimization
  const latestResume = resumes && resumes.length > 0 ? resumes[0] : null;

  const statusVariant = (status: string) => {
    switch (status) {
      case 'shortlisted':
      case 'accepted':
      case 'Introduction accepted':
        return 'success';
      case 'reviewing':
      case 'In review':
        return 'warning';
      case 'rejected':
      case 'withdrawn':
        return 'error';
      case 'submitted':
      case 'Applied':
      default:
        return 'default';
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full max-w-[1200px] mx-auto space-y-8 pb-12 antialiased">
      {/* 1. Sub-Header Bar: View Mode Switcher */}
      <div className="flex justify-end pt-2">
        <div
          role="group"
          aria-label="Dashboard view mode"
          className="flex items-center gap-1.5 bg-white/80 backdrop-blur-md p-1.5 rounded-pill border border-hairline-subtle shadow-sm"
        >
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[36px] ${
              viewMode === 'active'
                ? 'bg-ink text-white font-semibold shadow-sm'
                : 'text-text-secondary hover:text-ink'
            }`}
          >
            Active dashboard
          </button>
          <button
            type="button"
            onClick={() => setViewMode('onboarding')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[36px] ${
              viewMode === 'onboarding'
                ? 'bg-ink text-white font-semibold shadow-sm'
                : 'text-text-secondary hover:text-ink'
            }`}
          >
            First-time onboarding
          </button>
        </div>
      </div>

      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{generalError}</span>
        </div>
      )}

      {profileError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{profileError}</span>
        </div>
      )}

      {/* 2. Hero & Profile Cluster */}
      <section aria-labelledby="talent-welcome-heading" className="flex flex-col gap-4 text-white">
        <div className="flex flex-col gap-2 max-w-4xl">
          <h1
            id="talent-welcome-heading"
            className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight"
          >
            Welcome back,{' '}
            <span className="font-serif italic font-normal text-carnet-yellow">
              {firstName}
            </span>
          </h1>
          <p className="font-sans text-base sm:text-lg text-white/90 leading-relaxed">
            <strong className="font-semibold text-white">{roleHeadline}</strong>, {locationCity}. Track your applications and roles that match your profile across Pakistan.
          </p>
        </div>

        {/* Profile Completeness Bar & Action */}
        <div className="flex flex-wrap items-center gap-3 pt-2 text-sm text-white/85">
          <div className="flex items-center gap-2">
            <span className="font-medium text-white">Profile completeness:</span>
            <span className="font-mono font-bold text-carnet-yellow">{completeness}%</span>
          </div>
          <span className="text-white/40 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-white/75 text-xs sm:text-sm">
            {completeness === 100
              ? 'Profile fully completed and verified.'
              : talentProfile?.github_url
                ? 'GitHub profile connected. Add more background to reach 100%.'
                : 'Add GitHub repository link to reach 100%.'}
          </span>
          <Link
            href="/talent/profile"
            className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.05em] font-bold text-carnet-yellow hover:underline underline-offset-4 ml-auto sm:ml-2 min-h-[44px] sm:min-h-[36px] px-2 py-1"
          >
            <span>Edit profile</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* 3. Operational Summary: Ink Monolith Card */}
      <section aria-labelledby="operational-summary-heading">
        <Card variant="ink" padding="featured" className="border-ink-border shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-ink-border gap-2">
            <h2
              id="operational-summary-heading"
              className="font-mono text-xs uppercase tracking-[0.05em] text-white/60 font-semibold"
            >
              Operational summary
            </h2>
            <div className="inline-flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
              <span className="font-mono text-xs uppercase tracking-[0.05em] text-white/60">
                {locationCity} active profile
              </span>
            </div>
          </div>

          {/* Counts Ledger */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 pt-6">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-4xl sm:text-5xl font-bold text-white tracking-tight">
                {applicationsSubmittedCount}
              </span>
              <span className="text-sm text-white/60">Applications submitted</span>
            </div>
            <div className="flex flex-col gap-2 md:pl-8 md:border-l border-ink-border">
              <span className="font-mono text-4xl sm:text-5xl font-bold text-white tracking-tight">
                {introductionsAcceptedCount}
              </span>
              <span className="text-sm text-white/60">Introductions accepted</span>
            </div>
            <div className="flex flex-col gap-2 md:pl-8 md:border-l border-ink-border">
              <span className="font-mono text-4xl sm:text-5xl font-bold text-white tracking-tight">
                {startupMatchesCount}
              </span>
              <span className="text-sm text-white/60">Startup matches</span>
            </div>
            <div className="flex flex-col gap-2 md:pl-8 md:border-l border-ink-border" data-testid="saved-summary-stat">
              {savedError ? (
                <div role="alert" className="text-xs text-status-error font-medium flex items-start gap-1 py-1">
                  <AlertCircleIcon className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
                  <span>{savedError}</span>
                </div>
              ) : savedJobs === null ? (
                <span className="font-mono text-4xl sm:text-5xl font-bold text-white/40 tracking-tight">…</span>
              ) : (
                <span className="font-mono text-4xl sm:text-5xl font-bold text-white tracking-tight">
                  {savedJobs.length}
                </span>
              )}
              <span className="text-sm text-white/60">Saved roles</span>
            </div>
          </div>
        </Card>
      </section>

      {/* Onboarding View Alternative */}
      {viewMode === 'onboarding' ? (
        <section aria-labelledby="onboarding-heading" className="space-y-6">
          <Card variant="white" padding="featured">
            <div className="pb-6 border-b border-row-line">
              <h2 id="onboarding-heading" className="text-2xl font-bold tracking-tight text-ink">
                Talent onboarding <span className="font-serif italic font-normal text-accent">checklist</span>
              </h2>
              <p className="text-sm text-text-muted mt-1">
                Five steps to verify your profile and connect with Pakistani engineering leads.
              </p>
            </div>

            <div className="divide-y divide-row-line">
              {nextActions.map((step, idx) => (
                <div key={step.id} className="py-5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-sm text-accent font-bold mt-0.5">
                      0{idx + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                      <p className="text-sm text-text-muted mt-0.5">{step.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={step.completed ? 'success' : 'default'}>
                      {step.completed ? 'Completed' : 'Pending'}
                    </Badge>
                    <Link href={step.href}>
                      <Button variant="secondary" size="sm" className="min-h-[36px]">
                        {step.actionLabel}
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-6 border-t border-row-line flex justify-between items-center flex-wrap gap-4">
              <Link href="/talent/profile">
                <Button variant="primary" hasBadge>
                  Complete your profile
                </Button>
              </Link>
              <Button
                variant="secondary"
                onClick={() => setViewMode('active')}
              >
                Return to active dashboard
              </Button>
            </div>
          </Card>
        </section>
      ) : (
        /* 4. Active Editorial Workspace (65% / 35%) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (col-span-8): Recommended Roles & Founding Team Matches */}
          <div className="lg:col-span-8 space-y-8">
            {/* Latest open roles */}
            <Card variant="white" padding="featured">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between pb-6 border-b border-row-line gap-2">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-ink">
                    Latest open <span className="font-serif italic font-normal text-accent">roles</span>
                  </h2>
                  <p className="text-sm text-text-muted mt-1">
                    Open engineering positions and internships at verified Pakistani startups.
                  </p>
                </div>
                <Link
                  href="/talent/jobs"
                  className="font-mono text-xs uppercase tracking-[0.05em] font-semibold text-accent hover:underline underline-offset-4 self-start sm:self-auto min-h-[44px] sm:min-h-[auto] inline-flex items-center"
                >
                  Browse all jobs
                </Link>
              </div>

              {jobsError ? (
                <div
                  role="alert"
                  className="py-6 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error mt-4"
                >
                  <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{jobsError}</span>
                </div>
              ) : !recommendedJobs || recommendedJobs.length === 0 ? (
                <div className="py-8">
                  <EmptyState
                    title="No recommended roles found"
                    description="Update your stack preferences or expand location filters to view openings."
                    action={
                      <Link href="/talent/jobs">
                        <Button variant="secondary">Browse all roles</Button>
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-row-line">
                  {recommendedJobs.map((role) => (
                    <article key={role.id} className="py-6 flex flex-col gap-3 group">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <h3 className="text-lg font-bold text-ink">{role.title}</h3>
                          <span className="text-xs text-text-muted">at</span>
                          <span className="text-base font-semibold text-ink">{role.startup_name}</span>
                          <span className="text-xs text-text-muted">· {role.location}</span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="bg-fill text-text-secondary font-mono text-[11px] px-2.5 py-1 rounded-pill uppercase tracking-wider">
                            {role.employment_type === 'internship' ? 'Internship' : 'Job'}
                          </span>
                          {role.is_remote && (
                            <span className="bg-fill text-text-secondary font-mono text-[11px] px-2.5 py-1 rounded-pill uppercase tracking-wider">
                              Remote
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-text-secondary leading-relaxed line-clamp-2">
                        {role.description}
                      </p>

                      <div className="flex items-center justify-between gap-4 pt-2">
                        <Link href="/talent/jobs">
                          <Button variant="primary" size="sm" className="min-h-[44px]">
                            Apply now
                          </Button>
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Card>

            {/* Founding Team Matches */}
            <Card variant="white" padding="featured">
              <div className="pb-6 border-b border-row-line">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-ink">
                      Founding team <span className="font-serif italic font-normal text-accent">matches</span>
                    </h2>
                    <p className="text-sm text-text-muted mt-1">
                      Direct introductions to technical founders building early stage startups in Pakistan.
                    </p>
                  </div>
                  <Link
                    href="/talent/matches"
                    className="font-mono text-xs uppercase tracking-[0.05em] font-semibold text-accent hover:underline underline-offset-4 self-start sm:self-auto min-h-[44px] sm:min-h-[auto] inline-flex items-center"
                  >
                    View all matches
                  </Link>
                </div>
              </div>

              {matchesError ? (
                <div
                  role="alert"
                  className="py-6 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error mt-4"
                >
                  <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{matchesError}</span>
                </div>
              ) : !matches || matches.length === 0 ? (
                <div className="py-8">
                  <EmptyState
                    title="No founding team matches yet"
                    description="Complete your profile to receive automated affinity matching with verified startups."
                    action={
                      <Link href="/talent/profile">
                        <Button variant="secondary">Complete profile</Button>
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-row-line">
                  {matches.slice(0, 3).map((match) => {
                    const similarity = Math.round(match.score > 1 ? match.score : match.score * 100);

                    return (
                      <div key={match.id} className="py-5 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                          <div>
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <h3 className="text-base font-bold text-ink">{match.startup_name}</h3>
                              <span className="text-xs text-text-muted">· {match.sector}</span>
                              <span className="text-xs text-text-muted">({match.location})</span>
                            </div>
                          </div>
                          <span className="font-mono text-xs uppercase tracking-wider text-text-muted font-medium shrink-0">
                            {similarity}% profile similarity
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                          <span className="text-xs text-text-muted">
                            Contact details stay hidden until both sides accept.
                          </span>
                          <Link href="/talent/matches">
                            <Button variant="primary" size="sm" className="min-h-[44px]">
                              View match
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Next Actions Card */}
            <Card variant="white" padding="featured">
              <div className="pb-6 border-b border-row-line">
                <h2 className="text-2xl font-bold tracking-tight text-ink">
                  Recommended <span className="font-serif italic font-normal text-accent">next actions</span>
                </h2>
                <p className="text-sm text-text-muted mt-1">
                  Targeted milestones to maximize ecosystem engagement. Check items to mark them complete.
                </p>
              </div>

              <div className="divide-y divide-row-line">
                {nextActions.map((act) => (
                  <div
                    key={act.id}
                    className="py-4 flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <input
                        type="checkbox"
                        id={`action-${act.id}`}
                        checked={act.completed}
                        onChange={() => toggleAction(act.id)}
                        className="mt-1 h-4 w-4 rounded border-hairline text-accent focus:ring-accent cursor-pointer"
                        aria-label={`Mark "${act.title}" as done`}
                      />
                      <div>
                        <label
                          htmlFor={`action-${act.id}`}
                          className={`text-sm font-semibold cursor-pointer ${
                            act.completed ? 'line-through text-text-muted' : 'text-ink'
                          }`}
                        >
                          {act.title}
                        </label>
                        <p className="text-xs text-text-muted mt-0.5">{act.description}</p>
                      </div>
                    </div>

                    <Link href={act.href}>
                      <Button variant="secondary" size="sm" className="min-h-[36px]">
                        {act.actionLabel}
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Right Column (col-span-4): Tracked Applications & Resume Analysis */}
          <div className="lg:col-span-4 space-y-8">
            {/* Tracked Applications */}
            <Card variant="white" padding="featured">
              <div className="pb-6 border-b border-row-line">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold tracking-tight text-ink">
                    Tracked <span className="font-serif italic font-normal text-accent">applications</span>
                  </h2>
                  <Link
                    href="/talent/jobs"
                    className="font-mono text-xs uppercase tracking-[0.05em] font-semibold text-accent hover:underline"
                  >
                    All jobs
                  </Link>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  Current status across startup engineering leads.
                </p>
              </div>

              {appsError ? (
                <div
                  role="alert"
                  className="py-4 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-3 py-2 text-xs text-status-error mt-3"
                >
                  <AlertCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{appsError}</span>
                </div>
              ) : !applications || applications.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-text-muted">No applications submitted yet.</p>
                  <Link href="/talent/jobs" className="mt-2 inline-block">
                    <Button variant="secondary" size="sm" className="min-h-[36px]">
                      Browse open roles
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-row-line">
                  {applications.slice(0, 4).map((app) => (
                    <div key={app.id} className="py-4 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-ink leading-snug">{app.startup_name}</h3>
                          <p className="text-xs text-text-muted">{app.job_title}</p>
                        </div>
                        <Badge variant={statusVariant(app.status)}>
                          {app.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Privacy disclosure note */}
              <div className="pt-6 mt-6 border-t border-row-line">
                <div className="flex items-start gap-3 bg-fill p-3.5 rounded-card border border-hairline-subtle">
                  <LockIcon className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed text-text-secondary">
                    Contact details stay hidden until both sides accept.
                  </p>
                </div>
              </div>
            </Card>

            {/* Resume Analysis */}
            <Card variant="white" padding="featured">
              <div className="pb-4 border-b border-row-line">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold tracking-tight text-ink">
                    Resume <span className="font-serif italic font-normal text-accent">analysis</span>
                  </h2>
                  <Link
                    href="/talent/resume"
                    className="font-mono text-xs uppercase tracking-[0.05em] font-semibold text-accent hover:underline underline-offset-4"
                  >
                    Manage CV
                  </Link>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  Structured feedback on your technical profile.
                </p>
              </div>

              {resumesError ? (
                <div
                  role="alert"
                  className="py-4 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-3 py-2 text-xs text-status-error mt-3"
                >
                  <AlertCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{resumesError}</span>
                </div>
              ) : latestResume ? (
                <div className="py-4 space-y-4">
                  <div>
                    <span className="font-mono text-xs uppercase tracking-wider text-text-muted font-medium">
                      Latest review target
                    </span>
                    <p className="text-sm font-semibold text-ink mt-0.5">
                      {latestResume.target_role}
                    </p>
                    <span className="text-xs text-text-muted">
                      Optimized on {new Date(latestResume.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {latestResume.suggestions && latestResume.suggestions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-row-line">
                      <span className="font-mono text-xs uppercase tracking-wider text-text-muted font-medium">
                        Suggested refinements ({latestResume.suggestions.length})
                      </span>
                      <ul className="space-y-2">
                        {latestResume.suggestions.slice(0, 3).map((sug, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed">
                            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 mt-1.5" />
                            <span>
                              <strong className="text-ink">Line {sug.line_number}:</strong> {sug.reasoning}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-text-muted">
                    No resume uploaded yet. Upload your CV to receive line-level editorial suggestions.
                  </p>
                  <Link href="/talent/resume">
                    <Button variant="secondary" size="sm" className="min-h-[36px]">
                      Upload CV
                    </Button>
                  </Link>
                </div>
              )}

              {/* Mandatory Language Model Attribution Notice */}
              <div className="pt-4 mt-4 border-t border-row-line">
                <p className="text-xs text-text-muted font-normal">
                  Written by a language model simulation.
                </p>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
