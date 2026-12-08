'use client';

/**
 * Admin Dashboard (/admin/dashboard)
 * Wires live data from:
 * - GET /api/v1/admin/startups/verification-queue
 * - POST /api/v1/admin/startups/{id}/decision
 * - GET /api/v1/admin/verification/review-queue
 * - POST /api/v1/admin/verification/{id}/decision
 * - GET /api/v1/admin/verification/decisions
 *
 * Conforms to DESIGN.md v3.9.2:
 * - Promise.allSettled: one failing section never blanks the others
 * - Auth gating: const { isLoading: authLoading } = useAuth()
 * - Derived loading: no synchronous setState in effect bodies
 * - Operational summary counts derived only from real queue lengths
 * - Reject requires a reason client-side
 * - Readable 409 / 429 / 502 / 503 error messages
 * - No raw contact details displayed; privacy disclosure retained
 * - Attribution: "Written by a language model simulation"
 * - Exact finality wording: "Rejection is final." and "Rejection is final. The user cannot appeal."
 * FR-16, FR-21, FR-23, FR-26, NFR-6.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { FormMessage } from '@/components/ui/FormMessage';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProfileCompletionCard } from '@/components/ui/ProfileCompletionCard';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { computeProfileCompletion } from '@/lib/profileCompletion';
import type {
  StartupVerificationRead,
  StartupVerificationDecisionWrite,
  AdminVerificationQueueItem,
  AdminVerificationDecisionWrite,
  VerificationDecisionRead,
  AdminAppealQueueItem,
  AdminAppealDecisionWrite,
  AdminStatsRead,
} from '@/types/admin';

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString('en-PK', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
  } catch {
    return iso;
  }
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 409) return err.detail || 'This verification request is already decided.';
    if (err.status === 422) return err.detail || 'Validation error.';
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Service unavailable. Please try again later.';
    if (err.status === 503) return 'Service temporarily offline. Please try again later.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function AdminDashboardPage() {
  const { user, isLoading: authLoading } = useAuth();

  // View state switcher: active queue vs appeals review
  const [viewMode, setViewMode] = useState<'active' | 'appeals'>('active');

  // Queues & decisions state
  const [startupQueue, setStartupQueue] = useState<StartupVerificationRead[] | null>(null);
  const [profileQueue, setProfileQueue] = useState<AdminVerificationQueueItem[] | null>(null);
  const [appealsQueue, setAppealsQueue] = useState<AdminAppealQueueItem[] | null>(null);
  const [decisions, setDecisions] = useState<VerificationDecisionRead[] | null>(null);
  const [stats, setStats] = useState<AdminStatsRead | null>(null);

  // Section error state (one failing section never blanks the others)
  const [startupError, setStartupError] = useState<string>('');
  const [profileError, setProfileError] = useState<string>('');
  const [appealsError, setAppealsError] = useState<string>('');
  const [decisionsError, setDecisionsError] = useState<string>('');
  const [statsError, setStatsError] = useState<string>('');

  // Per-item action state
  const [inFlightId, setInFlightId] = useState<string | null>(null);
  const [startupItemErrors, setStartupItemErrors] = useState<Record<number, string>>({});
  const [profileItemErrors, setProfileItemErrors] = useState<Record<number, string>>({});
  const [appealItemErrors, setAppealItemErrors] = useState<Record<number, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  // Inspection modal state
  const [inspectItem, setInspectItem] = useState<AdminVerificationQueueItem | null>(null);

  const loadAppeals = useCallback(async () => {
    const token = authStorage.getToken();
    setAppealsError('');
    try {
      const data = await api.get<AdminAppealQueueItem[]>('/admin/appeals', { token });
      setAppealsQueue(Array.isArray(data) ? data : []);
    } catch (err) {
      setAppealsError(formatApiError(err, 'Failed to load appeals queue.'));
      setAppealsQueue([]);
    }
  }, []);

  const loadStats = useCallback(async () => {
    const token = authStorage.getToken();
    setStatsError('');
    try {
      const data = await api.get<AdminStatsRead>('/admin/stats', { token });
      setStats(data ?? {});
    } catch (err) {
      setStatsError(formatApiError(err, 'Platform statistics could not be loaded.'));
      setStats(null);
    }
  }, []);

  const loadStartups = useCallback(async () => {
    const token = authStorage.getToken();
    setStartupError('');
    try {
      const data = await api.get<StartupVerificationRead[]>('/admin/startups/verification-queue', { token });
      setStartupQueue(Array.isArray(data) ? data : []);
    } catch (err) {
      setStartupError(formatApiError(err, 'Failed to load startup verification queue.'));
      setStartupQueue([]);
    }
  }, []);

  const loadProfiles = useCallback(async () => {
    const token = authStorage.getToken();
    setProfileError('');
    try {
      const data = await api.get<AdminVerificationQueueItem[]>('/admin/verification/review-queue', { token });
      setProfileQueue(Array.isArray(data) ? data : []);
    } catch (err) {
      setProfileError(formatApiError(err, 'Failed to load profile review queue.'));
      setProfileQueue([]);
    }
  }, []);

  const loadDecisions = useCallback(async () => {
    const token = authStorage.getToken();
    setDecisionsError('');
    try {
      const data = await api.get<VerificationDecisionRead[]>('/admin/verification/decisions', { token });
      setDecisions(Array.isArray(data) ? data : []);
    } catch (err) {
      setDecisionsError(formatApiError(err, 'Failed to load decisions log.'));
      setDecisions([]);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    Promise.allSettled([
      api.get<StartupVerificationRead[]>('/admin/startups/verification-queue', { token }),
      api.get<AdminVerificationQueueItem[]>('/admin/verification/review-queue', { token }),
      api.get<AdminAppealQueueItem[]>('/admin/appeals', { token }),
      api.get<VerificationDecisionRead[]>('/admin/verification/decisions', { token }),
      api.get<AdminStatsRead>('/admin/stats', { token }),
    ]).then(([startupsRes, profileRes, appealsRes, decisionsRes, statsRes]) => {
      if (cancelled) return;

      if (startupsRes.status === 'fulfilled') {
        setStartupQueue(startupsRes.value || []);
        setStartupError('');
      } else {
        setStartupError(formatApiError(startupsRes.reason, 'Failed to load startup verification queue.'));
        setStartupQueue([]);
      }

      if (profileRes.status === 'fulfilled') {
        setProfileQueue(profileRes.value || []);
        setProfileError('');
      } else {
        setProfileError(formatApiError(profileRes.reason, 'Failed to load profile review queue.'));
        setProfileQueue([]);
      }

      if (appealsRes.status === 'fulfilled') {
        setAppealsQueue(appealsRes.value || []);
        setAppealsError('');
      } else {
        setAppealsError(formatApiError(appealsRes.reason, 'Failed to load appeals queue.'));
        setAppealsQueue([]);
      }

      if (decisionsRes.status === 'fulfilled') {
        setDecisions(decisionsRes.value || []);
        setDecisionsError('');
      } else {
        setDecisionsError(formatApiError(decisionsRes.reason, 'Failed to load decisions log.'));
        setDecisions([]);
      }

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value ?? null);
        setStatsError('');
      } else {
        setStatsError(formatApiError(statsRes.reason, 'Platform statistics could not be loaded.'));
        setStats(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading]);

  // Derived counts strictly from real queue responses
  const startupCount = startupQueue?.length ?? 0;
  const profileCount = profileQueue?.length ?? 0;
  const appealsCount = appealsQueue?.length ?? 0;
  const decisionsCount = decisions?.length ?? 0;

  const [isFirstVisit] = useState(() => !user?.onboardingSeenAt);
  const displayName = user?.fullName || 'Maryam Siddiqui';
  const firstName = displayName.split(' ')[0] || 'Maryam';
  const completion = computeProfileCompletion({ role: 'admin', user });

  // ---------------------------------------------------------------------------
  // Action Handlers
  // ---------------------------------------------------------------------------
  const handleStartupDecision = async (requestId: number, decision: 'approve' | 'reject') => {
    const reasonText = (reasons[`startup-${requestId}`] || '').trim();

    if (decision === 'reject' && !reasonText) {
      setStartupItemErrors((prev) => ({
        ...prev,
        [requestId]: 'A reason is required to reject a verification request.',
      }));
      return;
    }

    setStartupItemErrors((prev) => {
      const next = { ...prev };
      delete next[requestId];
      return next;
    });
    setInFlightId(`startup-${requestId}`);

    const payload: StartupVerificationDecisionWrite = {
      decision,
      reason: reasonText || 'Approved by administrator',
    };

    try {
      const token = authStorage.getToken();
      const updated = await api.post<StartupVerificationRead>(
        `/admin/startups/${requestId}/decision`,
        payload,
        { token }
      );

      // Optimistic update: remove decided item from pending queue
      setStartupQueue((prev) => (prev ? prev.filter((r) => r.id !== requestId) : null));

      // Append determination to recent decisions log
      setDecisions((prev) => [
        {
          id: updated.id,
          verification_id: updated.id,
          reviewer_user_id: user?.id ?? null,
          decision: updated.status,
          reason: updated.reason || reasonText || 'Approved by administrator',
          score: 1.0,
          band: 'high',
          signals: {},
          threshold_version: 'v1',
          created_at: new Date().toISOString(),
        },
        ...(prev || []),
      ]);
    } catch (err) {
      const msg = formatApiError(err, 'Failed to record decision.');
      setStartupItemErrors((prev) => ({ ...prev, [requestId]: msg }));
    } finally {
      setInFlightId(null);
    }
  };

  const handleProfileDecision = async (verificationId: number, decision: 'approve' | 'reject') => {
    const reasonText = (reasons[`profile-${verificationId}`] || '').trim();

    if (decision === 'reject' && !reasonText) {
      setProfileItemErrors((prev) => ({
        ...prev,
        [verificationId]: 'A reason is required to reject a verification request.',
      }));
      return;
    }

    setProfileItemErrors((prev) => {
      const next = { ...prev };
      delete next[verificationId];
      return next;
    });
    setInFlightId(`profile-${verificationId}`);

    const payload: AdminVerificationDecisionWrite = {
      decision,
      reason: reasonText || 'Approved by administrator',
    };

    try {
      const token = authStorage.getToken();
      await api.post(
        `/admin/verification/${verificationId}/decision`,
        payload,
        { token }
      );

      // Optimistic update: remove decided item from pending review queue
      setProfileQueue((prev) =>
        prev ? prev.filter((item) => item.verification_id !== verificationId) : null
      );

      // Append determination to recent decisions log
      setDecisions((prev) => [
        {
          id: verificationId,
          verification_id: verificationId,
          reviewer_user_id: user?.id ?? null,
          decision: decision === 'approve' ? 'verified' : 'rejected',
          reason: reasonText || 'Approved by administrator',
          score: 1.0,
          band: 'high',
          signals: {},
          threshold_version: 'v1',
          created_at: new Date().toISOString(),
        },
        ...(prev || []),
      ]);
    } catch (err) {
      const msg = formatApiError(err, 'Failed to record decision.');
      setProfileItemErrors((prev) => ({ ...prev, [verificationId]: msg }));
    } finally {
      setInFlightId(null);
    }
  };

  const handleAppealDecision = async (appealId: number, decision: 'approved' | 'rejected') => {
    const reasonText = (reasons[`appeal-${appealId}`] || '').trim();

    if (decision === 'rejected' && !reasonText) {
      setAppealItemErrors((prev) => ({
        ...prev,
        [appealId]: 'A decision reason is required to reject an appeal.',
      }));
      return;
    }

    setAppealItemErrors((prev) => {
      const next = { ...prev };
      delete next[appealId];
      return next;
    });
    setInFlightId(`appeal-${appealId}`);

    const payload: AdminAppealDecisionWrite = {
      decision,
      notes: reasonText || 'Approved by administrator',
    };

    try {
      const token = authStorage.getToken();
      await api.post(`/admin/appeals/${appealId}/decision`, payload, { token });

      setAppealsQueue((prev) => (prev ? prev.filter((item) => item.appeal_id !== appealId) : null));
      setDecisions((prev) => [
        {
          id: appealId,
          verification_id: appealId,
          reviewer_user_id: user?.id ?? null,
          decision,
          reason: reasonText || 'Approved by administrator',
          score: 1.0,
          band: 'high',
          signals: {},
          threshold_version: 'v1',
          created_at: new Date().toISOString(),
        },
        ...(prev || []),
      ]);
    } catch (err) {
      const msg = formatApiError(err, 'Failed to record appeal decision.');
      setAppealItemErrors((prev) => ({ ...prev, [appealId]: msg }));
    } finally {
      setInFlightId(null);
    }
  };

  const renderAppealsQueueSection = () => (
    <section data-tour="admin-appeals" aria-labelledby="appeals-heading" className="flex flex-col space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <h2
            id="appeals-heading"
            className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans"
          >
            Appeals{' '}
            <span className="font-serif italic font-normal text-carnet-yellow">
              queue
            </span>
          </h2>
          <span className="px-2.5 py-1 rounded-pill bg-white/95 border border-hairline-subtle text-sm font-mono uppercase tracking-[0.05em] text-ink font-semibold">
            {appealsCount} pending
          </span>
        </div>
        <p className="text-sm font-mono uppercase tracking-[0.05em] text-white/90">
          Contact details stay hidden until both sides accept.
        </p>
      </div>

      {appealsError && (
        <div className="rounded-card bg-card border border-hairline p-4">
          <FormMessage variant="error" onRetry={() => void loadAppeals()}>
            {appealsError}
          </FormMessage>
        </div>
      )}

      {appealsQueue === null && !appealsError ? (
        <div className="p-8 rounded-card bg-card border border-hairline flex items-center justify-center">
          <Spinner size="normal" label="Loading appeals queue..." />
        </div>
      ) : appealsQueue && appealsQueue.length === 0 && !appealsError ? (
        <EmptyState
          title="No pending appeals"
          description="There are currently no verification appeals awaiting review."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {appealsQueue?.map((item) => {
            const itemInFlight = inFlightId === `appeal-${item.appeal_id}`;
            const itemError = appealItemErrors[item.appeal_id];
            const reasonValue = reasons[`appeal-${item.appeal_id}`] || '';
            const applicantLabel = `User #${item.user_id} (Case #${item.verification_id})`;

            return (
              <article
                key={item.appeal_id}
                data-testid={`appeal-card-${item.appeal_id}`}
                className="rounded-card bg-card border border-hairline p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm hover:shadow-md transition-shadow duration-200 min-w-0"
              >
                <div className="space-y-4 min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="text-xl font-bold text-ink font-sans leading-snug break-words">
                        {applicantLabel}
                      </h3>
                      <p className="text-sm text-text-secondary font-sans capitalize">
                        {item.user_role} · Submitted: {formatDate(item.created_at)}
                      </p>
                    </div>
                    <Badge variant="warning">{item.status}</Badge>
                  </div>

                  <div className="p-3.5 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
                    <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                      Appeal reason
                    </div>
                    <p className="text-base font-sans text-text leading-relaxed break-words">
                      {item.reason}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-hairline-subtle space-y-1 min-w-0">
                    <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                      Added evidence
                    </div>
                    <p className="text-base font-sans text-text leading-relaxed break-words">
                      {item.added_evidence}
                    </p>
                  </div>

                  {item.decision_reason && (
                    <div className="p-3.5 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
                      <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                        Prior decision reason
                      </div>
                      <p className="text-base font-sans text-text leading-relaxed break-words">
                        {item.decision_reason}
                      </p>
                    </div>
                  )}
                </div>

                {itemError && (
                  <FormMessage variant="error">{itemError}</FormMessage>
                )}

                <div className="pt-4 border-t border-hairline-subtle space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`reason-appeal-${item.appeal_id}`}
                      className="block text-sm font-mono uppercase tracking-[0.05em] text-text-muted font-semibold"
                    >
                      Appeal decision reason (required to reject)
                    </label>
                    <textarea
                      id={`reason-appeal-${item.appeal_id}`}
                      aria-label="Appeal decision reason"
                      rows={2}
                      disabled={itemInFlight}
                      value={reasonValue}
                      onChange={(e) =>
                        setReasons((prev) => ({
                          ...prev,
                          [`appeal-${item.appeal_id}`]: e.target.value,
                        }))
                      }
                      placeholder="Enter reason for appeal decision..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-input-border text-base font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent bg-white transition disabled:opacity-50"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={itemInFlight}
                      onClick={() => handleAppealDecision(item.appeal_id, 'rejected')}
                      className="border-error text-error hover:bg-error-wash active:bg-error-wash focus:ring-error"
                    >
                      {itemInFlight ? <Spinner size="sm" variant="ink" /> : 'Reject'}
                    </Button>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      hasBadge
                      disabled={itemInFlight}
                      onClick={() => handleAppealDecision(item.appeal_id, 'approved')}
                    >
                      {itemInFlight ? <Spinner size="sm" variant="white" /> : 'Approve'}
                    </Button>
                  </div>
                  <div className="text-sm text-text-muted font-sans">
                    Rejection is final. The user cannot appeal.
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex flex-col w-full max-w-[1200px] mx-auto space-y-8 pb-12 antialiased">
      {/* 1. Sub-Header Bar: View Mode Switcher */}
      <div className="flex justify-end pt-2">
        <div
          role="group"
          aria-label="Admin console view mode"
          className="flex items-center gap-1.5 glass-pill p-1.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[44px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              viewMode === 'active'
                ? 'bg-ink text-white font-semibold shadow-sm'
                : 'text-text-secondary hover:text-ink'
            }`}
          >
            Active queue ({startupCount + profileCount + appealsCount})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('appeals')}
            className={`px-3.5 py-1.5 rounded-pill text-xs font-mono uppercase tracking-[0.05em] transition-all duration-200 min-h-[44px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              viewMode === 'appeals'
                ? 'bg-ink text-white font-semibold shadow-sm'
                : 'text-text-secondary hover:text-ink'
            }`}
          >
            Appeals ({appealsCount})
          </button>
        </div>
      </div>

      {/* 2. Hero Greeting Section */}
      <section
        data-tour="dashboard-welcome"
        aria-labelledby="admin-welcome-heading"
        className="flex flex-col gap-4 text-white"
      >
        <div className="flex flex-col gap-2 max-w-3xl">
          <h1
            id="admin-welcome-heading"
            className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight font-sans"
          >
            {isFirstVisit ? 'Welcome' : 'Welcome back'},{' '}
            <span className="font-serif italic font-normal text-carnet-yellow">
              {firstName}
            </span>
          </h1>
          <p className="font-sans text-base sm:text-lg text-white/90 leading-relaxed">
            <strong className="font-semibold text-white">
              Platform Administrator
            </strong>{' '}
            · Karachi · Review escalated profiles and appeals. Rejection is final.
          </p>
        </div>
      </section>

      {/* Profile Completeness Card */}
      <ProfileCompletionCard
        percent={completion.percent}
        missing={completion.missing}
        profileHref="/admin/settings"
        actionLabel={completion.percent < 100 ? 'Complete settings' : 'Account settings'}
      />

      {/* 3. Dark Summary Card (Monolith / Ink Card) */}
      <section
        aria-label="Operational overview"
        className="relative w-full rounded-card bg-ink text-canvas p-6 sm:p-8 lg:p-10 shadow-card overflow-hidden border border-ink-border"
      >
        <div className="relative z-10 flex flex-col lg:flex-row justify-between gap-8">
          {/* Left Column: Operational Summary & Plain Counts */}
          <div className="flex-1 space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-accent" />
                <span className="font-mono text-xs uppercase tracking-[0.05em] text-white/70 font-medium">
                  Admin activity
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans">
                Operational summary
              </h2>
            </div>

            <div className="h-px w-full bg-ink-border" />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
              <div className="space-y-1">
                <div
                  data-testid="startup-queue-count"
                  className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                >
                  {startupCount}
                </div>
                <div className="text-sm font-sans font-medium text-white/90">
                  Pending startup verifications
                </div>
                <div className="text-xs text-white/60 font-sans">
                  Awaiting document review
                </div>
              </div>

              <div className="space-y-1">
                <div
                  data-testid="profile-queue-count"
                  className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                >
                  {profileCount}
                </div>
                <div className="text-sm font-sans font-medium text-white/90">
                  Pending profile reviews
                </div>
                <div className="text-xs text-white/60 font-sans">
                  Flagged profiles & escalations
                </div>
              </div>

              <div className="space-y-1">
                <div
                  data-testid="decisions-count"
                  className="text-3xl sm:text-4xl font-bold text-white font-mono tracking-tight"
                >
                  {decisionsCount}
                </div>
                <div className="text-sm font-sans font-medium text-white/90">
                  Recent determinations
                </div>
                <div className="text-xs text-white/60 font-sans">
                  Decisions logged across queues
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Review Protocol Note */}
          <div className="lg:w-[380px] bg-ink-raised rounded-2xl p-6 border border-ink-border flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span className="font-mono text-xs uppercase tracking-[0.05em] text-white/70 font-semibold">
                  Review protocol
                </span>
              </div>
              <p className="text-sm text-white/80 leading-relaxed font-sans">
                Review escalated profiles and appeals. Rejection is final. Manual verification required for flagged profiles.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* VIEW A: ACTIVE QUEUE (STARTUP QUEUE + PROFILE QUEUE) */}
      {viewMode === 'active' && (
        <div data-tour="admin-review-queues" className="space-y-10">
          {/* Section 1: Startup verification queue */}
          <section
            aria-labelledby="startups-queue-heading"
            className="flex flex-col space-y-6 w-full"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2
                  id="startups-queue-heading"
                  className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans"
                >
                  Startup verification{' '}
                  <span className="font-serif italic font-normal text-carnet-yellow">
                    queue
                  </span>
                </h2>
                <span className="px-2.5 py-1 rounded-pill bg-white/95 border border-hairline-subtle text-xs font-mono uppercase tracking-[0.05em] text-ink font-semibold">
                  {startupCount} pending
                </span>
              </div>
              <p className="text-xs font-mono uppercase tracking-[0.05em] text-white/90">
                Contact details stay hidden until both sides accept.
              </p>
            </div>

            {startupError && (
              <div className="rounded-card bg-card border border-hairline p-4">
                <FormMessage variant="error" onRetry={() => void loadStartups()}>
                  {startupError}
                </FormMessage>
              </div>
            )}

            {startupQueue === null && !startupError ? (
              <div className="p-8 rounded-card bg-card border border-hairline flex items-center justify-center">
                <Spinner size="normal" label="Loading startup verification queue..." />
              </div>
            ) : startupQueue && startupQueue.length === 0 && !startupError ? (
              <EmptyState
                title="No pending startup verifications"
                description="There are currently no startup verification requests awaiting review."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {startupQueue?.map((item) => {
                  const itemInFlight = inFlightId === `startup-${item.id}`;
                  const itemError = startupItemErrors[item.id];
                  const reasonValue = reasons[`startup-${item.id}`] || '';

                  return (
                    <article
                      key={item.id}
                      data-testid={`startup-card-${item.id}`}
                      className="rounded-card bg-card border border-hairline p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm hover:shadow-md transition-shadow duration-200"
                    >
                      <div className="space-y-4">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-full bg-fill flex items-center justify-center font-mono font-bold text-ink text-sm border border-hairline shrink-0">
                              S#{item.startup_id}
                            </div>
                            <div>
                              <h3 className="text-xl font-bold text-ink font-sans leading-snug">
                                Startup verification #{item.id}
                              </h3>
                              <p className="text-sm text-text-secondary font-sans">
                                Startup ID: {item.startup_id} · Submitted: {formatDate(item.created_at)}
                              </p>
                            </div>
                          </div>

                          <Badge variant={item.status === 'pending' ? 'warning' : 'default'}>
                            {item.status}
                          </Badge>
                        </div>

                        {/* Note block */}
                        <div className="p-3.5 rounded-xl bg-fill border border-hairline-subtle space-y-1">
                          <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                            Startup founder submission note
                          </div>
                          <p className="text-sm font-sans text-text leading-relaxed">
                            {item.note}
                          </p>
                        </div>

                        {/* Attribution */}
                        <div className="space-y-1 pt-1">
                          <p className="text-xs font-sans italic text-text-muted">
                            Written by a language model simulation
                          </p>
                        </div>
                      </div>

                      {/* Item-level error */}
                      {itemError && (
                        <FormMessage variant="error">{itemError}</FormMessage>
                      )}

                      {/* Decision Controls */}
                      <div className="pt-4 border-t border-hairline-subtle space-y-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`reason-startup-${item.id}`}
                            className="block text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold"
                          >
                            Reason (required to reject)
                          </label>
                          <textarea
                            id={`reason-startup-${item.id}`}
                            rows={2}
                            disabled={itemInFlight}
                            value={reasonValue}
                            onChange={(e) =>
                              setReasons((prev) => ({
                                ...prev,
                                [`startup-${item.id}`]: e.target.value,
                              }))
                            }
                            placeholder="Enter reason for decision..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-input-border text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent bg-white transition disabled:opacity-50"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-1">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={itemInFlight}
                            onClick={() => handleStartupDecision(item.id, 'reject')}
                            className="border-error text-error hover:bg-error-wash active:bg-error-wash focus:ring-error"
                          >
                            {itemInFlight ? <Spinner size="sm" variant="ink" /> : 'Reject'}
                          </Button>

                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            hasBadge
                            disabled={itemInFlight}
                            onClick={() => handleStartupDecision(item.id, 'approve')}
                          >
                            {itemInFlight ? <Spinner size="sm" variant="white" /> : 'Approve'}
                          </Button>
                        </div>
                        <div className="text-xs text-text-muted font-sans">
                          Rejection is final. The user cannot appeal.
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Profile verification review queue */}
          <section
            aria-labelledby="profile-queue-heading"
            className="flex flex-col space-y-6 w-full"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2
                  id="profile-queue-heading"
                  className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans"
                >
                  Profile verification{' '}
                  <span className="font-serif italic font-normal text-carnet-yellow">
                    queue
                  </span>
                </h2>
                <span className="px-2.5 py-1 rounded-pill bg-white/95 border border-hairline-subtle text-xs font-mono uppercase tracking-[0.05em] text-ink font-semibold">
                  {profileCount} pending
                </span>
              </div>
              <p className="text-xs font-mono uppercase tracking-[0.05em] text-white/90">
                Contact details stay hidden until both sides accept.
              </p>
            </div>

            {profileError && (
              <div className="rounded-card bg-card border border-hairline p-4">
                <FormMessage variant="error" onRetry={() => void loadProfiles()}>
                  {profileError}
                </FormMessage>
              </div>
            )}

            {profileQueue === null && !profileError ? (
              <div className="p-8 rounded-card bg-card border border-hairline flex items-center justify-center">
                <Spinner size="normal" label="Loading profile review queue..." />
              </div>
            ) : profileQueue && profileQueue.length === 0 && !profileError ? (
              <EmptyState
                title="No pending profile reviews"
                description="There are currently no profile verifications awaiting review."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {profileQueue?.map((item) => {
                  const itemInFlight = inFlightId === `profile-${item.verification_id}`;
                  const itemError = profileItemErrors[item.verification_id];
                  const reasonValue = reasons[`profile-${item.verification_id}`] || '';

                  return (
                    <article
                      key={item.verification_id}
                      data-testid={`profile-card-${item.verification_id}`}
                      className="rounded-card bg-card border border-hairline p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm hover:shadow-md transition-shadow duration-200"
                    >
                      <div className="space-y-4">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-full bg-fill flex items-center justify-center font-mono font-bold text-ink text-sm border border-hairline shrink-0">
                              U#{item.user_id}
                            </div>
                            <div>
                              <h3 className="text-xl font-bold text-ink font-sans leading-snug capitalize">
                                {item.user_role} profile
                              </h3>
                              <p className="text-sm text-text-secondary font-sans">
                                User ID: {item.user_id} · Case #{item.verification_id} · {formatDate(item.created_at)}
                              </p>
                            </div>
                          </div>

                          <Badge
                            variant={
                              item.band === 'high'
                                ? 'success'
                                : item.band === 'review'
                                ? 'warning'
                                : 'default'
                            }
                          >
                            {item.status}
                          </Badge>
                        </div>

                        {/* Signals */}
                        {item.signal_details && item.signal_details.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                              Signals
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-2 border-y border-hairline-subtle">
                              {item.signal_details.map((sig) => (
                                <div key={sig.signal_name} className="space-y-0.5">
                                  <div className="text-xs font-sans text-text-muted capitalize">
                                    {sig.signal_name.replace(/_/g, ' ')}
                                  </div>
                                  <div className="text-sm font-sans font-semibold text-ink">
                                    {sig.outcome}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Score Block */}
                        <div className="space-y-1 bg-white p-3 rounded-xl border border-hairline-subtle">
                          <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                            Readiness score
                          </div>
                          <div className="text-base font-bold text-ink font-mono">
                            Readiness {(item.score * 5).toFixed(1)} / 5
                          </div>
                          <div className="text-xs text-text-secondary font-sans italic">
                            A rubric guide, not a funding probability
                          </div>
                        </div>

                        {/* Simulation note */}
                        <div className="space-y-1 pt-1">
                          <p className="text-xs text-text-secondary font-sans leading-relaxed">
                            {item.reason}
                          </p>
                          <p className="text-xs font-sans italic text-text-muted">
                            Written by a language model simulation
                          </p>
                        </div>
                      </div>

                      {/* Item-level error */}
                      {itemError && (
                        <FormMessage variant="error">{itemError}</FormMessage>
                      )}

                      {/* Decision Controls */}
                      <div className="pt-4 border-t border-hairline-subtle space-y-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`reason-profile-${item.verification_id}`}
                            className="block text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold"
                          >
                            Reason (required to reject)
                          </label>
                          <textarea
                            id={`reason-profile-${item.verification_id}`}
                            rows={2}
                            disabled={itemInFlight}
                            value={reasonValue}
                            onChange={(e) =>
                              setReasons((prev) => ({
                                ...prev,
                                [`profile-${item.verification_id}`]: e.target.value,
                              }))
                            }
                            placeholder="Enter reason for decision..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-input-border text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent bg-white transition disabled:opacity-50"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setInspectItem(item)}
                          >
                            Inspect details
                          </Button>

                          <div className="flex items-center gap-3">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={itemInFlight}
                              onClick={() => handleProfileDecision(item.verification_id, 'reject')}
                              className="border-error text-error hover:bg-error-wash active:bg-error-wash focus:ring-error"
                            >
                              {itemInFlight ? <Spinner size="sm" variant="ink" /> : 'Reject'}
                            </Button>

                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              hasBadge
                              disabled={itemInFlight}
                              onClick={() => handleProfileDecision(item.verification_id, 'approve')}
                            >
                              {itemInFlight ? <Spinner size="sm" variant="white" /> : 'Approve'}
                            </Button>
                          </div>
                        </div>
                        <div className="text-xs text-text-muted font-sans">
                          Rejection is final. The user cannot appeal.
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 3: Appeals queue */}
          {renderAppealsQueueSection()}
        </div>
      )}

      {/* VIEW B: APPEALS ADJUDICATION */}
      {viewMode === 'appeals' && renderAppealsQueueSection()}

      {/* 4. Recent Decisions Section */}
      <section
        aria-labelledby="decided-heading"
        className="rounded-card bg-card border border-hairline p-6 sm:p-8 space-y-6 shadow-sm"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="decided-heading"
              className="text-xl sm:text-2xl font-bold text-ink tracking-tight font-sans"
            >
              Recent determinations
            </h2>
            <p className="text-sm text-text-secondary font-sans mt-0.5">
              Determinations logged across review queues. Rejection is final.
            </p>
          </div>
          <span className="font-mono text-xs uppercase tracking-[0.05em] text-text-muted">
            {decisionsCount} logged
          </span>
        </div>

        {decisionsError && (
          <FormMessage variant="error" onRetry={() => void loadDecisions()}>
            {decisionsError}
          </FormMessage>
        )}

        {decisions === null && !decisionsError ? (
          <div className="py-6 flex items-center justify-center">
            <Spinner size="normal" label="Loading decisions log..." />
          </div>
        ) : decisions && decisions.length === 0 && !decisionsError ? (
          <EmptyState
            title="No recent determinations"
            description="No determinations have been logged yet."
          />
        ) : (
          <div className="divide-y divide-hairline">
            {decisions?.map((record) => (
              <div
                key={`${record.id}-${record.verification_id}`}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink font-sans">
                      Case #{record.verification_id}
                    </span>
                    <Badge
                      variant={
                        record.decision === 'approved' || record.decision === 'verified'
                          ? 'success'
                          : 'error'
                      }
                    >
                      {record.decision}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary font-sans">
                    {record.reason}
                  </p>
                </div>
                <div className="text-xs font-mono text-text-muted shrink-0">
                  {formatDate(record.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Platform Statistics */}
      <section
        data-tour="admin-platform-stats"
        aria-labelledby="stats-heading"
        className="rounded-card bg-card border border-hairline p-6 sm:p-8 space-y-6 shadow-sm"
      >
        <div>
          <h2
            id="stats-heading"
            className="text-xl sm:text-2xl font-bold text-ink tracking-tight font-sans"
          >
            Platform statistics
          </h2>
          <p className="text-base text-text-secondary font-sans mt-0.5">
            System-wide platform and user statistics.
          </p>
        </div>

        {statsError ? (
          <FormMessage variant="error" onRetry={() => void loadStats()}>
            {statsError}
          </FormMessage>
        ) : stats === null ? (
          <div className="py-6 flex items-center justify-center">
            <Spinner size="normal" label="Loading platform statistics..." />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
              <div className="text-2xl font-bold font-mono text-ink">
                {Object.values(stats.users_by_role || {})
                  .reduce((sum, count) => sum + count, 0)
                  .toLocaleString('en-PK')}
              </div>
              <div className="text-sm font-sans text-text-secondary">
                Total users
              </div>
            </div>
            <div className="p-4 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
              <div className="text-2xl font-bold font-mono text-ink">
                {stats.pending_verification_queue.toLocaleString('en-PK')}
              </div>
              <div className="text-sm font-sans text-text-secondary">
                Pending verification queue
              </div>
            </div>
            <div className="p-4 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
              <div className="text-2xl font-bold font-mono text-ink">
                {stats.pending_appeals.toLocaleString('en-PK')}
              </div>
              <div className="text-sm font-sans text-text-secondary">
                Pending appeals
              </div>
            </div>
            <div className="p-4 rounded-xl bg-fill border border-hairline-subtle space-y-1 min-w-0">
              <div className="text-2xl font-bold font-mono text-ink">
                {stats.decisions_last_7_days.toLocaleString('en-PK')}
              </div>
              <div className="text-sm font-sans text-text-secondary">
                Decisions last 7 days
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Inspect Item Dialog */}
      <Dialog
        open={!!inspectItem}
        onOpenChange={(open) => {
          if (!open) setInspectItem(null);
        }}
        title={`Inspection: ${inspectItem?.user_role || ''} profile`}
        description={`User #${inspectItem?.user_id || ''} · Case #${inspectItem?.verification_id || ''}`}
      >
        {inspectItem && (
          <div className="space-y-5 pt-2">
            <div className="p-3.5 rounded-xl bg-fill border border-hairline-subtle space-y-1">
              <div className="text-xs font-mono uppercase tracking-[0.05em] text-accent-deep font-semibold">
                Status note
              </div>
              <p className="text-sm font-sans text-text">
                {inspectItem.reason}
              </p>
            </div>

            {inspectItem.signal_details && inspectItem.signal_details.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                  Verification signals
                </div>
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-white border border-hairline-subtle">
                  {inspectItem.signal_details.map((sig) => (
                    <div key={sig.signal_name} className="space-y-0.5">
                      <div className="text-xs font-sans text-text-muted capitalize">
                        {sig.signal_name.replace(/_/g, ' ')}
                      </div>
                      <div className="text-sm font-sans font-semibold text-ink">
                        {sig.outcome}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1 p-3 rounded-xl bg-white border border-hairline-subtle">
              <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                Score
              </div>
              <div className="text-base font-bold text-ink font-mono">
                Readiness {(inspectItem.score * 5).toFixed(1)} / 5
              </div>
              <div className="text-xs text-text-secondary font-sans italic">
                A rubric guide, not a funding probability
              </div>
            </div>

            <div className="space-y-1 p-3 rounded-xl bg-white border border-hairline-subtle">
              <div className="text-xs font-mono uppercase tracking-[0.05em] text-text-muted font-semibold">
                Simulation analysis
              </div>
              <p className="text-xs text-text-secondary font-sans leading-relaxed">
                {inspectItem.reason}
              </p>
              <p className="text-xs font-sans italic text-text-muted mt-1">
                Written by a language model simulation
              </p>
            </div>

            <div className="p-3 rounded-xl bg-fill border border-hairline-subtle text-xs text-text-secondary font-sans">
              Contact details stay hidden until both sides accept.
            </div>

            <div className="flex justify-end pt-2 border-t border-hairline-subtle">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setInspectItem(null)}
              >
                Close inspection
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
