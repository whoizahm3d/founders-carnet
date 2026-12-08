'use client';

/**
 * Talent Job Board (/talent/jobs)
 * Browse open startup job listings and internships, save listings,
 * and submit applications with optional cover letters (FR-6, FR-24, FR-25).
 * Wires /api/v1/jobs, /api/v1/jobs/saved, /api/v1/jobs/{id}/save,
 * /api/v1/jobs/{id}/applications, and /api/v1/jobs/applications/me.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  Dialog,
  FormMessage,
  Input,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import {
  applyToJob,
  fetchResumeHistory,
  withdrawJobApplication,
} from '@/lib/jobs';
import type {
  ApplicationStatus,
  JobListingRead,
  ResumeOptimizationRead,
  TalentJobApplicationRead,
} from '@/types/talent';
import styles from './JobBoard.module.css';

const PK_PHONE_REGEX = /^(?:\+?92|0)(3\d{9})$/;

function isValidPkPhone(raw: string): boolean {
  const stripped = raw.replace(/[\s\-()]+/g, '');
  if (!stripped) return true;
  return PK_PHONE_REGEX.test(stripped);
}

function canWithdrawStatus(status: ApplicationStatus): boolean {
  return status === 'submitted' || status === 'reviewing' || status === 'shortlisted';
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      return err.detail || 'You have already applied to this listing.';
    }
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment and try again.';
    }
    if (err.status === 502) {
      return 'Service unavailable. Please try again later.';
    }
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function TalentJobBoardPage() {
  const { isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Data states
  const [jobs, setJobs] = useState<JobListingRead[] | null>(null);
  const [savedJobs, setSavedJobs] = useState<JobListingRead[] | null>(null);
  const [applications, setApplications] = useState<TalentJobApplicationRead[] | null>(null);

  // Set of saved job IDs for fast lookup
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  // Map of job_id -> application status
  const [appliedJobIds, setAppliedJobIds] = useState<Map<number, ApplicationStatus>>(new Map());

  // Error & loading states per section
  const [jobsError, setJobsError] = useState('');
  const [savedError, setSavedError] = useState('');
  const [appsError, setAppsError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [initialLoaded, setInitialLoaded] = useState(false);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [showJobType, setShowJobType] = useState(true);
  const [showInternshipType, setShowInternshipType] = useState(true);
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'title'>('newest');

  // Application dialog states (3-step flow)
  const [applyingJob, setApplyingJob] = useState<JobListingRead | null>(null);
  const [applyStep, setApplyStep] = useState<1 | 2 | 3>(1);
  const [coverLetter, setCoverLetter] = useState('');
  const [phone, setPhone] = useState('');
  const [shareContact, setShareContact] = useState(false);
  const [resumeId, setResumeId] = useState<string>('');
  const [resumes, setResumes] = useState<ResumeOptimizationRead[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<{
    cover_letter?: string;
    phone?: string;
    answers?: Record<string, string>;
  }>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState('');

  // My applications expand + withdraw
  const [expandedAppId, setExpandedAppId] = useState<number | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<TalentJobApplicationRead | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  const isLoading = authLoading || (!initialLoaded && !jobsError && !savedError && !appsError);

  // ---------------------------------------------------------------------------
  // Load data on mount with Promise.allSettled
  // ---------------------------------------------------------------------------
  const loadAllData = useCallback(async () => {
    const token = authStorage.getToken();

    const [jobsRes, savedRes, appsRes] = await Promise.allSettled([
      api.get<JobListingRead[]>('/jobs?limit=50', { token }),
      api.get<JobListingRead[]>('/jobs/saved', { token }),
      api.get<TalentJobApplicationRead[]>('/jobs/applications/me', { token }),
    ]);

    if (jobsRes.status === 'fulfilled') {
      setJobs(jobsRes.value);
    } else {
      setJobsError(formatApiError(jobsRes.reason, 'Failed to load job listings.'));
    }

    if (savedRes.status === 'fulfilled') {
      setSavedJobs(savedRes.value);
      setSavedIds(new Set(savedRes.value.map((j) => j.id)));
    } else {
      setSavedError(formatApiError(savedRes.reason, 'Failed to load saved jobs.'));
    }

    if (appsRes.status === 'fulfilled') {
      setApplications(appsRes.value);
      setAppliedJobIds(new Map(appsRes.value.map((a) => [a.job_id, a.status])));
    } else {
      setAppsError(formatApiError(appsRes.reason, 'Failed to load your applications.'));
    }

    setInitialLoaded(true);
  }, []);

  const handleRetry = useCallback(() => {
    setGeneralError('');
    setJobsError('');
    setSavedError('');
    setAppsError('');
    void loadAllData().catch((err) => {
      setGeneralError(err instanceof Error ? err.message : 'Failed to load jobs data.');
      setInitialLoaded(true);
    });
  }, [loadAllData]);

  useEffect(() => {
    if (authLoading) return;

    void Promise.resolve().then(loadAllData);
  }, [authLoading, loadAllData]);

  // ---------------------------------------------------------------------------
  // Client-side filtering & sorting
  // ---------------------------------------------------------------------------
  const filteredJobs = useMemo(() => {
    if (!jobs) return [];

    return jobs
      .filter((job) => {
        // Search term matching title, startup_name, location, or description
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchTitle = job.title.toLowerCase().includes(q);
          const matchCompany = job.startup_name.toLowerCase().includes(q);
          const matchLocation = job.location.toLowerCase().includes(q);
          const matchDesc = job.description.toLowerCase().includes(q);
          if (!matchTitle && !matchCompany && !matchLocation && !matchDesc) {
            return false;
          }
        }

        // Employment type filter
        if (job.employment_type === 'job' && !showJobType) return false;
        if (job.employment_type === 'internship' && !showInternshipType) return false;

        // Remote only filter
        if (remoteOnly && !job.is_remote) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        return a.title.localeCompare(b.title);
      });
  }, [jobs, searchTerm, showJobType, showInternshipType, remoteOnly, sortBy]);

  const handleClearFilters = () => {
    setSearchTerm('');
    setShowJobType(true);
    setShowInternshipType(true);
    setRemoteOnly(false);
  };

  // ---------------------------------------------------------------------------
  // Optimistic Save / Unsave
  // ---------------------------------------------------------------------------
  const handleToggleSave = async (job: JobListingRead) => {
    setGeneralError('');
    const isCurrentlySaved = savedIds.has(job.id);

    // Optimistic UI updates
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isCurrentlySaved) next.delete(job.id);
      else next.add(job.id);
      return next;
    });

    setSavedJobs((prev) => {
      if (!prev) return isCurrentlySaved ? [] : [job];
      if (isCurrentlySaved) return prev.filter((j) => j.id !== job.id);
      return [job, ...prev];
    });

    try {
      const token = authStorage.getToken();
      if (isCurrentlySaved) {
        await api.delete(`/jobs/${job.id}/save`, { token });
      } else {
        await api.post(`/jobs/${job.id}/save`, undefined, { token });
      }
    } catch (err) {
      // Rollback on error
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (isCurrentlySaved) next.add(job.id);
        else next.delete(job.id);
        return next;
      });

      setSavedJobs((prev) => {
        if (!prev) return isCurrentlySaved ? [job] : [];
        if (isCurrentlySaved) return [job, ...prev];
        return prev.filter((j) => j.id !== job.id);
      });

      setGeneralError(formatApiError(err, 'Failed to update saved listing. Please try again.'));
    }
  };

  // ---------------------------------------------------------------------------
  // Apply submission (3-step)
  // ---------------------------------------------------------------------------
  const isApplyDirty = useMemo(() => {
    if (!applyingJob) return false;
    if (coverLetter.trim() || phone.trim() || shareContact || resumeId) return true;
    return Object.values(answersMap).some((val) => val.trim().length > 0);
  }, [applyingJob, coverLetter, phone, shareContact, resumeId, answersMap]);

  const resetApplyDialog = () => {
    setApplyingJob(null);
    setApplyStep(1);
    setCoverLetter('');
    setPhone('');
    setShareContact(false);
    setResumeId('');
    setAnswersMap({});
    setFieldErrors({});
    setConfirmDiscardOpen(false);
    setApplyError('');
  };

  const requestCloseApply = () => {
    if (applySubmitting) return;
    if (isApplyDirty && !confirmDiscardOpen) {
      setConfirmDiscardOpen(true);
      return;
    }
    resetApplyDialog();
  };

  const handleOpenApply = (job: JobListingRead) => {
    setApplyingJob(job);
    setApplyStep(1);
    setCoverLetter('');
    setPhone('');
    setShareContact(false);
    setResumeId('');
    setAnswersMap({});
    setFieldErrors({});
    setConfirmDiscardOpen(false);
    setApplyError('');

    const token = authStorage.getToken();
    void fetchResumeHistory(token)
      .then((rows) => setResumes(rows || []))
      .catch(() => setResumes([]));
  };

  const validateStep1 = (): boolean => {
    if (!applyingJob) return false;
    const nextErrors: {
      cover_letter?: string;
      phone?: string;
      answers?: Record<string, string>;
    } = {};

    if (coverLetter.length > 5000) {
      nextErrors.cover_letter = 'Cover letter must be at most 5000 characters.';
    }
    if (phone.trim() && !isValidPkPhone(phone)) {
      nextErrors.phone =
        'Enter a valid Pakistani mobile number, such as +92 300 1234567 or 0300 1234567.';
    }

    const questions = applyingJob.screening_questions ?? [];
    const ansErrs: Record<string, string> = {};
    for (const q of questions) {
      const val = (answersMap[q] ?? '').trim();
      if (!val) {
        ansErrs[q] = 'Please answer this screening question.';
      } else if (val.length > 2000) {
        ansErrs[q] = 'Answer must be at most 2000 characters.';
      }
    }
    if (Object.keys(ansErrs).length > 0) {
      nextErrors.answers = ansErrs;
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNextStep = () => {
    setApplyError('');
    if (applyStep === 1) {
      if (!validateStep1()) return;
      setApplyStep(2);
      return;
    }
    if (applyStep === 2) {
      setApplyStep(3);
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingJob) return;
    if (applyStep < 3) {
      handleNextStep();
      return;
    }

    setApplyError('');
    setApplySubmitting(true);
    const token = authStorage.getToken();
    const questions = applyingJob.screening_questions ?? [];
    const answers =
      questions.length > 0
        ? questions.map((q) => ({ question: q, answer: (answersMap[q] ?? '').trim() }))
        : null;

    try {
      const res = await applyToJob(
        applyingJob.id,
        {
          cover_letter: coverLetter.trim() || null,
          phone: phone.trim() || null,
          share_contact: shareContact,
          resume_optimization_id: resumeId ? Number(resumeId) : null,
          answers,
        },
        token
      );

      setApplications((prev) => [res, ...(prev ?? [])]);
      setAppliedJobIds((prev) => new Map(prev).set(res.job_id, res.status));

      showToast(`Application submitted for ${applyingJob.title}.`, 'success');
      resetApplyDialog();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        const nextFieldErrors: {
          cover_letter?: string;
          phone?: string;
          answers?: Record<string, string>;
        } = {};
        const detailLower = (err.detail || '').toLowerCase();
        if (err.fieldErrors?.phone || detailLower.includes('phone') || detailLower.includes('mobile')) {
          nextFieldErrors.phone = err.fieldErrors?.phone || err.detail;
        }
        if (err.fieldErrors?.cover_letter || detailLower.includes('cover_letter')) {
          nextFieldErrors.cover_letter = err.fieldErrors?.cover_letter || err.detail;
        }
        for (const q of questions) {
          if (detailLower.includes(q.toLowerCase())) {
            nextFieldErrors.answers = {
              ...(nextFieldErrors.answers ?? {}),
              [q]: err.detail,
            };
          }
        }
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
          setApplyStep(1);
          return;
        }
      }
      setApplyError(formatApiError(err, 'Failed to submit application.'));
    } finally {
      setApplySubmitting(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    const target = withdrawTarget;
    const previousStatus = target.status;
    const token = authStorage.getToken();

    setWithdrawError('');
    setWithdrawing(true);
    setWithdrawTarget(null);

    // Optimistic update
    setApplications((prev) =>
      (prev ?? []).map((row) =>
        row.id === target.id ? { ...row, status: 'withdrawn' } : row
      )
    );
    setAppliedJobIds((prev) => new Map(prev).set(target.job_id, 'withdrawn'));

    try {
      const updated = await withdrawJobApplication(target.id, token);
      setApplications((prev) =>
        (prev ?? []).map((row) => (row.id === updated.id ? updated : row))
      );
      setAppliedJobIds((prev) => new Map(prev).set(updated.job_id, updated.status));
      showToast(`Withdrew application for ${target.job_title}.`, 'success');
    } catch (err) {
      // Rollback on error
      setApplications((prev) =>
        (prev ?? []).map((row) =>
          row.id === target.id ? { ...row, status: previousStatus } : row
        )
      );
      setAppliedJobIds((prev) => new Map(prev).set(target.job_id, previousStatus));
      setWithdrawError(formatApiError(err, 'Could not withdraw application.'));
    } finally {
      setWithdrawing(false);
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
    <div className={styles.container}>
      <PageHeader
        title="Startup tech jobs and internships"
        subtitle="Curated tech roles at verified Pakistani startups."
      />

      {generalError && (
        <FormMessage variant="error" onRetry={handleRetry}>
          {generalError}
        </FormMessage>
      )}

      <div className={styles.mainLayout}>
        {/* Left Filter Panel */}
        <aside className={styles.filterPanel}>
          <input
            type="text"
            id="job-search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search roles or companies..."
            className={styles.searchInput}
            aria-label="Search roles"
          />

          <div className={styles.filterGroup}>
            <div className={styles.filterHeading}>Type</div>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                id="filter-job"
                checked={showJobType}
                onChange={(e) => setShowJobType(e.target.checked)}
                className={styles.checkboxInput}
              />
              <span>Job</span>
            </label>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                id="filter-internship"
                checked={showInternshipType}
                onChange={(e) => setShowInternshipType(e.target.checked)}
                className={styles.checkboxInput}
              />
              <span>Internship</span>
            </label>
          </div>

          <div className={styles.filterGroup}>
            <div className={styles.filterHeading}>Work mode</div>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                id="filter-remote"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
                className={styles.checkboxInput}
              />
              <span>Remote only</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleClearFilters}
            className={styles.clearFiltersBtn}
          >
            Clear filters
          </button>

          {/* Privacy & Honesty Banner */}
          <div className="pt-4 border-t border-hairline-subtle flex flex-col gap-2 text-xs text-text-muted">
            <span className="font-semibold text-text-secondary">Honesty standard</span>
            <p className="leading-relaxed">
              The Founder&apos;s Carnet evaluates profiles through human reviewers and technical alignment. Direct contact vectors remain quarantined until mutual acceptance.
            </p>
          </div>
        </aside>

        {/* Right Content Area */}
        <div className={styles.jobsArea}>
          {/* 1. Browse Open Roles Section */}
          <section aria-labelledby="browse-heading" className="flex flex-col gap-4">
            <div className={styles.topBarCard}>
              <div className={styles.topBar}>
                <h2 id="browse-heading" className={styles.rolesCount}>
                  {filteredJobs.length} open roles
                </h2>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'title')}
                  className={styles.sortSelect}
                  aria-label="Sort roles"
                >
                  <option value="newest">Newest</option>
                  <option value="title">Alphabetical</option>
                </select>
              </div>
            </div>

            {jobsError && (
              <div className="mt-3">
                <FormMessage variant="error" onRetry={handleRetry}>
                  {jobsError}
                </FormMessage>
              </div>
            )}

            {!jobs && !jobsError && (
              <div className="py-8 flex justify-center">
                <Spinner size="normal" />
              </div>
            )}

            {jobs && filteredJobs.length === 0 && !jobsError && (
              <div className="p-8 text-center rounded-card border border-row-line bg-card shadow-card">
                <p className="text-sm text-text-secondary">No job listings match your current filters.</p>
              </div>
            )}

            <div className="flex flex-col gap-4">
              {filteredJobs.map((job) => {
                const appliedStatus = appliedJobIds.get(job.id);
                const isSaved = savedIds.has(job.id);
                const initial = job.startup_name ? job.startup_name.charAt(0).toUpperCase() : 'S';

                return (
                  <div
                    key={job.id}
                    data-testid={`job-card-${job.id}`}
                    className={styles.jobCard}
                  >
                    <div className={styles.jobCardHeader}>
                      <div className={styles.companyInfo}>
                        <div className={styles.avatar}>{initial}</div>
                        <div>
                          <div className={styles.jobTitleText}>{job.title}</div>
                          <div className={styles.companyLocation}>
                            {job.startup_name} • {job.location}
                          </div>
                        </div>
                      </div>
                      <span className={styles.postedTime}>
                        {new Date(job.created_at).toLocaleDateString('en-PK', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>

                    <div className={styles.tagsRow}>
                      <span className={styles.tagPill}>
                        {job.employment_type === 'internship' ? 'Internship' : 'Job'}
                      </span>
                      {job.is_remote && (
                        <span className={styles.tagPill}>Remote</span>
                      )}
                      <span className={styles.tagPill}>{job.location}</span>
                    </div>

                    <div className={styles.actionsRow}>
                      {appliedStatus ? (
                        <span className="font-mono text-xs font-semibold px-3 py-1.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 capitalize tracking-wide flex items-center">
                          Applied: {appliedStatus}
                        </span>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleOpenApply(job)}
                          className="min-h-[44px]"
                        >
                          Apply
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleSave(job)}
                        className="min-h-[44px]"
                      >
                        {isSaved ? 'Saved' : 'Save'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Saved Roles Section */}
          <section aria-labelledby="saved-heading" className={styles.sectionCard}>
            <h2 id="saved-heading" className="text-lg font-bold text-ink">
              Saved roles ({savedJobs?.length ?? 0})
            </h2>

            {savedError && (
              <div className="mb-3">
                <FormMessage variant="error" onRetry={handleRetry}>
                  {savedError}
                </FormMessage>
              </div>
            )}

            {!savedJobs && !savedError && (
              <div className="py-4 flex justify-center">
                <Spinner size="sm" />
              </div>
            )}

            {savedJobs && savedJobs.length === 0 && !savedError && (
              <p className="text-sm text-text-secondary">No saved roles yet.</p>
            )}

            <div className="flex flex-col gap-3">
              {savedJobs?.map((job) => {
                const appliedStatus = appliedJobIds.get(job.id);
                return (
                  <div
                    key={`saved-${job.id}`}
                    data-testid={`saved-card-${job.id}`}
                    className="p-3.5 rounded-control border border-hairline-subtle bg-card flex items-center justify-between gap-3"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-semibold text-sm text-ink truncate">{job.title}</span>
                      <span className="text-xs text-text-muted truncate">
                        {job.startup_name} • {job.location} • {job.employment_type}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {appliedStatus ? (
                        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 capitalize">
                          {appliedStatus}
                        </span>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleOpenApply(job)}
                          className="min-h-[44px]"
                        >
                          Apply
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleSave(job)}
                        className="min-h-[44px]"
                      >
                        Unsave
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. My Applications Section */}
          <section aria-labelledby="applications-heading" className={styles.sectionCard}>
            <h2 id="applications-heading" className="text-lg font-bold text-ink">
              My applications ({applications?.length ?? 0})
            </h2>

            {appsError && (
              <div className="mb-3">
                <FormMessage variant="error" onRetry={handleRetry}>
                  {appsError}
                </FormMessage>
              </div>
            )}

            {withdrawError && (
              <div className="mb-3">
                <FormMessage variant="error">{withdrawError}</FormMessage>
              </div>
            )}

            {!applications && !appsError && (
              <div className="py-4 flex justify-center">
                <Spinner size="sm" />
              </div>
            )}

            {applications && applications.length === 0 && !appsError && (
              <p className="text-sm text-text-secondary">No applications submitted yet.</p>
            )}

            <div className="flex flex-col gap-3">
              {applications?.map((app) => {
                const isExpanded = expandedAppId === app.id;
                return (
                  <div
                    key={app.id}
                    data-testid={`app-card-${app.id}`}
                    className="p-3.5 rounded-control border border-hairline-subtle bg-fill space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-semibold text-sm text-ink truncate">
                          {app.job_title}
                        </span>
                        <span className="text-xs text-text-muted truncate">
                          {app.startup_name} • Applied on {formatShortDate(app.created_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded bg-card border border-hairline-subtle text-accent capitalize">
                          {app.status}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedAppId((prev) => (prev === app.id ? null : app.id))
                          }
                          className="min-h-[44px]"
                        >
                          {isExpanded ? 'Hide details' : 'View details'}
                        </Button>
                        {canWithdrawStatus(app.status) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={withdrawing}
                            onClick={() => setWithdrawTarget(app)}
                            className="min-h-[44px]"
                          >
                            Withdraw
                          </Button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div
                        data-testid={`app-details-${app.id}`}
                        className="p-3 rounded-control bg-card border border-hairline-subtle space-y-2 text-xs text-text-secondary"
                      >
                        <p>
                          <strong className="text-ink">Cover letter:</strong>{' '}
                          {app.cover_letter?.trim() || 'None'}
                        </p>
                        <p>
                          <strong className="text-ink">Contact shared:</strong>{' '}
                          {app.share_contact ? 'Yes (phone and email shared)' : 'No'}
                        </p>
                        {app.share_contact && app.phone && (
                          <p>
                            <strong className="text-ink">Phone:</strong> {app.phone}
                          </p>
                        )}
                        {app.resume_summary && (
                          <p>
                            <strong className="text-ink">Attached resume:</strong>{' '}
                            {app.resume_summary.target_role} (
                            {formatShortDate(app.resume_summary.created_at)})
                          </p>
                        )}
                        {app.answers && app.answers.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-semibold text-ink">Screening answers:</p>
                            {app.answers.map((ans, idx) => (
                              <p key={idx}>
                                <span className="font-medium text-ink">{ans.question}:</span>{' '}
                                {ans.answer}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Withdraw confirmation dialog */}
      <Dialog
        open={withdrawTarget !== null}
        onOpenChange={(open) => {
          if (!open && !withdrawing) setWithdrawTarget(null);
        }}
        title="Withdraw application?"
        description={
          withdrawTarget
            ? `Withdraw your application for "${withdrawTarget.job_title}" at ${withdrawTarget.startup_name}?`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setWithdrawTarget(null)}
            disabled={withdrawing}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleConfirmWithdraw()}
            disabled={withdrawing}
            className="min-h-[44px]"
          >
            Confirm withdraw
          </Button>
        </div>
      </Dialog>

      {/* 3-Step Apply Dialog */}
      <Dialog
        open={!!applyingJob}
        onOpenChange={(open) => {
          if (!open) requestCloseApply();
        }}
        title={`Apply for ${applyingJob?.title ?? 'position'}`}
        description={`Startup: ${applyingJob?.startup_name ?? ''} • ${applyingJob?.location ?? ''}`}
      >
        <form onSubmit={handleApplySubmit} className="space-y-4 pt-2" noValidate>
          <div
            aria-label="Application steps"
            className="flex items-center justify-between gap-2 pb-2 border-b border-hairline text-xs font-mono"
          >
            <span className={applyStep === 1 ? 'font-bold text-ink' : 'text-text-muted'}>
              1. Details
            </span>
            <span className={applyStep === 2 ? 'font-bold text-ink' : 'text-text-muted'}>
              2. Sharing
            </span>
            <span className={applyStep === 3 ? 'font-bold text-ink' : 'text-text-muted'}>
              3. Review
            </span>
          </div>

          <p className="text-xs font-mono text-text-secondary" aria-live="polite">
            Step {applyStep} of 3:{' '}
            {applyStep === 1 ? 'Details' : applyStep === 2 ? 'Sharing' : 'Review'}
          </p>

          {confirmDiscardOpen && (
            <div className="p-3 rounded-control border border-hairline bg-fill space-y-2">
              <p className="text-sm font-medium text-ink">
                Discard this draft application?
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="min-h-[44px]"
                >
                  Keep editing
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={resetApplyDialog}
                  className="min-h-[44px]"
                >
                  Discard
                </Button>
              </div>
            </div>
          )}

          {applyError && <FormMessage variant="error">{applyError}</FormMessage>}

          {applyStep === 1 && (
            <div className="space-y-4">
              <Textarea
                id="cover-letter"
                label="Cover letter (optional)"
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Introduce your background, why you want to join this startup, and relevant past work..."
                rows={3}
                maxLength={5000}
                disabled={applySubmitting}
                error={fieldErrors.cover_letter}
                hint={`${coverLetter.length} / 5000 characters`}
              />

              <Input
                id="applicant-phone"
                label="Phone number (optional)"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567 or 0300 1234567"
                disabled={applySubmitting}
                error={fieldErrors.phone}
              />

              <Select
                id="applicant-resume"
                label="Attach resume optimization (optional)"
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                options={[
                  { value: '', label: 'No resume attached' },
                  ...resumes.map((r) => ({
                    value: String(r.id),
                    label: `${r.target_role} — ${formatShortDate(r.created_at)}`,
                  })),
                ]}
              />

              {(applyingJob?.screening_questions ?? []).map((question, idx) => (
                <Textarea
                  key={question}
                  id={`screening-answer-${idx}`}
                  label={question}
                  value={answersMap[question] ?? ''}
                  onChange={(e) =>
                    setAnswersMap((prev) => ({ ...prev, [question]: e.target.value }))
                  }
                  rows={2}
                  maxLength={2000}
                  disabled={applySubmitting}
                  error={fieldErrors.answers?.[question]}
                  required
                />
              ))}
            </div>
          )}

          {applyStep === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-text-secondary leading-relaxed">
                Name, headline, skills, experience and education from your profile are always
                shared with this company.
              </p>
              <label
                htmlFor="share-contact-checkbox"
                className="flex items-start gap-3 cursor-pointer min-h-[44px] p-3 rounded-control border border-hairline bg-fill"
              >
                <input
                  id="share-contact-checkbox"
                  type="checkbox"
                  checked={shareContact}
                  onChange={(e) => setShareContact(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-accent cursor-pointer shrink-0"
                />
                <span className="text-sm font-medium text-ink">
                  Share my phone number and email with this company
                </span>
              </label>
            </div>
          )}

          {applyStep === 3 && (
            <div
              data-testid="apply-review-summary"
              className="space-y-2 p-3 rounded-control border border-hairline bg-fill text-sm text-text-secondary"
            >
              <p>
                <strong className="text-ink">Cover letter:</strong>{' '}
                {coverLetter.trim() || 'None'}
              </p>
              <p>
                <strong className="text-ink">Phone:</strong> {phone.trim() || 'None'}
              </p>
              <p>
                <strong className="text-ink">Resume attached:</strong>{' '}
                {resumeId
                  ? resumes.find((r) => String(r.id) === resumeId)?.target_role ?? 'Selected'
                  : 'No resume attached'}
              </p>
              <p>
                <strong className="text-ink">Share phone and email:</strong>{' '}
                {shareContact ? 'Yes' : 'No'}
              </p>
              {(applyingJob?.screening_questions ?? []).map((q) => (
                <p key={q}>
                  <strong className="text-ink">{q}:</strong> {answersMap[q]?.trim()}
                </p>
              ))}
            </div>
          )}

          <div className="flex justify-between gap-2 pt-2">
            <div>
              {applyStep > 1 ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setApplyStep((s) => (s === 3 ? 2 : 1))}
                  disabled={applySubmitting}
                  className="min-h-[44px]"
                >
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={requestCloseApply}
                  disabled={applySubmitting}
                  className="min-h-[44px]"
                >
                  Cancel
                </Button>
              )}
            </div>
            <div>
              {applyStep < 3 ? (
                <Button
                  key="apply-next-btn"
                  type="button"
                  variant="primary"
                  onClick={handleNextStep}
                  disabled={applySubmitting}
                  className="min-h-[44px]"
                >
                  Next
                </Button>
              ) : (
                <Button
                  key="apply-submit-btn"
                  type="submit"
                  variant="primary"
                  disabled={applySubmitting}
                  className="min-h-[44px]"
                >
                  {applySubmitting ? 'Submitting…' : 'Submit application'}
                </Button>
              )}
            </div>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
