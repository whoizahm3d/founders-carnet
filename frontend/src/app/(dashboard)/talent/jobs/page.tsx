'use client';

/**
 * Talent Job Board (/talent/jobs)
 * Browse open startup job listings and internships, save listings,
 * and submit applications with optional cover letters (FR-6, FR-24, FR-25).
 * Wires /api/v1/jobs, /api/v1/jobs/saved, /api/v1/jobs/{id}/save,
 * /api/v1/jobs/{id}/applications, and /api/v1/jobs/applications/me.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Textarea, Dialog, Spinner, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  JobListingRead,
  TalentJobApplicationRead,
  ApplicationStatus,
} from '@/types/talent';
import styles from './JobBoard.module.css';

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
  const { user, isLoading: authLoading } = useAuth();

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
  const [successMessage, setSuccessMessage] = useState('');
  const [initialLoaded, setInitialLoaded] = useState(false);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [showJobType, setShowJobType] = useState(true);
  const [showInternshipType, setShowInternshipType] = useState(true);
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'title'>('newest');

  // Application dialog states
  const [applyingJob, setApplyingJob] = useState<JobListingRead | null>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState('');

  const isLoading = authLoading || (!initialLoaded && !jobsError && !savedError && !appsError);

  // ---------------------------------------------------------------------------
  // Load data on mount with Promise.allSettled
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function loadAllData() {
      const [jobsRes, savedRes, appsRes] = await Promise.allSettled([
        api.get<JobListingRead[]>('/jobs?limit=50', { token }),
        api.get<JobListingRead[]>('/jobs/saved', { token }),
        api.get<TalentJobApplicationRead[]>('/jobs/applications/me', { token }),
      ]);

      if (cancelled) return;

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
    }

    loadAllData().catch((err) => {
      if (!cancelled) {
        setGeneralError(err instanceof Error ? err.message : 'Failed to load jobs data.');
        setInitialLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading]);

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
  // Apply submission
  // ---------------------------------------------------------------------------
  const handleOpenApply = (job: JobListingRead) => {
    setApplyingJob(job);
    setCoverLetter('');
    setApplyError('');
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingJob) return;

    setApplyError('');
    setApplySubmitting(true);
    const token = authStorage.getToken();

    try {
      const res = await api.post<TalentJobApplicationRead>(
        `/jobs/${applyingJob.id}/applications`,
        { cover_letter: coverLetter.trim() || null },
        { token }
      );

      // Add to applications list and update applied mapping
      setApplications((prev) => [res, ...(prev ?? [])]);
      setAppliedJobIds((prev) => new Map(prev).set(res.job_id, res.status));

      setSuccessMessage(`Application submitted for ${applyingJob.title}.`);
      setApplyingJob(null);
      setCoverLetter('');
    } catch (err) {
      setApplyError(formatApiError(err, 'Failed to submit application.'));
    } finally {
      setApplySubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'TC';

  return (
    <div className={styles.container}>
      <DossierStrip
        label="Talent Workspace"
        context="Startup roles & internships"
        initials={userInitials}
      />
      <PageHeader
        title="Startup tech jobs and internships"
        subtitle="Curated tech roles at verified Pakistani startups."
      />

      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{generalError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-control bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800"
        >
          {successMessage}
        </div>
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
          <section aria-labelledby="browse-heading">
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

            {jobsError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{jobsError}</span>
              </div>
            )}

            {!jobs && !jobsError && (
              <div className="py-8 flex justify-center">
                <Spinner size="normal" />
              </div>
            )}

            {jobs && filteredJobs.length === 0 && !jobsError && (
              <div className="p-8 text-center rounded-control border border-hairline-subtle bg-card mt-3">
                <p className="text-sm text-text-muted">No job listings match your current filters.</p>
              </div>
            )}

            <div className="flex flex-col gap-4 mt-3">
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
                        {new Date(job.created_at).toLocaleDateString()}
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
          <section aria-labelledby="saved-heading" className="mt-8 pt-6 border-t border-hairline-subtle">
            <h2 id="saved-heading" className="text-lg font-bold text-ink mb-3">
              Saved roles ({savedJobs?.length ?? 0})
            </h2>

            {savedError && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{savedError}</span>
              </div>
            )}

            {!savedJobs && !savedError && (
              <div className="py-4 flex justify-center">
                <Spinner size="sm" />
              </div>
            )}

            {savedJobs && savedJobs.length === 0 && !savedError && (
              <p className="text-xs text-text-muted">No saved roles yet.</p>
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
          <section aria-labelledby="applications-heading" className="mt-8 pt-6 border-t border-hairline-subtle">
            <h2 id="applications-heading" className="text-lg font-bold text-ink mb-3">
              My applications ({applications?.length ?? 0})
            </h2>

            {appsError && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{appsError}</span>
              </div>
            )}

            {!applications && !appsError && (
              <div className="py-4 flex justify-center">
                <Spinner size="sm" />
              </div>
            )}

            {applications && applications.length === 0 && !appsError && (
              <p className="text-xs text-text-muted">No applications submitted yet.</p>
            )}

            <div className="flex flex-col gap-3">
              {applications?.map((app) => (
                <div
                  key={app.id}
                  data-testid={`app-card-${app.id}`}
                  className="p-3.5 rounded-control border border-hairline-subtle bg-fill flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-semibold text-sm text-ink truncate">{app.job_title}</span>
                    <span className="text-xs text-text-muted truncate">
                      {app.startup_name} • Applied on {new Date(app.created_at).toLocaleDateString()}
                    </span>
                    {app.cover_letter && (
                      <p className="text-xs text-text-secondary italic mt-1 line-clamp-1">
                        &quot;{app.cover_letter}&quot;
                      </p>
                    )}
                  </div>

                  <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded bg-card border border-hairline-subtle text-accent capitalize shrink-0">
                    {app.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Apply Dialog */}
      <Dialog
        open={!!applyingJob}
        onOpenChange={(open) => {
          if (!open) {
            setApplyingJob(null);
            setCoverLetter('');
            setApplyError('');
          }
        }}
        title={`Apply for ${applyingJob?.title ?? 'position'}`}
        description={`Startup: ${applyingJob?.startup_name ?? ''} • ${applyingJob?.location ?? ''}`}
      >
        <form onSubmit={handleApplySubmit} className="space-y-4 pt-2">
          {applyError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
            >
              <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{applyError}</span>
            </div>
          )}

          <div>
            <label htmlFor="cover-letter" className="block text-sm font-semibold text-ink mb-1.5">
              Cover letter (optional)
            </label>
            <Textarea
              id="cover-letter"
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Introduce your background, why you want to join this startup, and relevant past work..."
              rows={4}
              maxLength={5000}
              disabled={applySubmitting}
            />
            <span className="text-xs text-text-muted mt-1 block">
              {coverLetter.length} / 5000 characters
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setApplyingJob(null)}
              disabled={applySubmitting}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={applySubmitting}
              className="min-h-[44px]"
            >
              {applySubmitting ? 'Submitting…' : 'Submit application'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
