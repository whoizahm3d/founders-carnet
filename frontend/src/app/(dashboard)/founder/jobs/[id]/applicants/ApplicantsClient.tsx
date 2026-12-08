'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Card, EmptyState, FormMessage, Spinner } from '@/components/ui';
import type { BadgeVariant } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import {
  fetchFounderApplications,
  fetchFounderStartups,
  fetchStartupJobs,
  updateApplicationStatus,
} from '@/lib/jobs';
import type {
  ApplicationStatus,
  ApplicationStatusTransition,
  FounderJobApplicationRead,
  JobListingRead,
} from '@/types/talent';
import styles from './JobApplicants.module.css';

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  reviewing: 'Reviewing',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

const STATUS_BADGE_VARIANTS: Record<ApplicationStatus, BadgeVariant> = {
  submitted: 'default',
  reviewing: 'accent',
  shortlisted: 'warning',
  accepted: 'success',
  rejected: 'error',
  withdrawn: 'outlined',
};

const TRANSITION_OPTIONS: ApplicationStatusTransition[] = [
  'reviewing',
  'shortlisted',
  'accepted',
  'rejected',
];

const FILTER_STATUSES: Array<'all' | ApplicationStatus> = [
  'all',
  'submitted',
  'reviewing',
  'shortlisted',
  'accepted',
  'rejected',
  'withdrawn',
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (err.status === 502 || err.status === 503) {
      return 'Service is temporarily unavailable. Please try again.';
    }
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function ApplicantsClient() {
  const params = useParams<{ id: string }>();
  const jobId = Number(params?.id);
  const { showToast } = useToast();

  const [job, setJob] = useState<JobListingRead | null>(null);
  const [applications, setApplications] = useState<FounderJobApplicationRead[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isVerifiedBlock, setIsVerifiedBlock] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [announcement, setAnnouncement] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerReload = useCallback(() => {
    setIsLoading(true);
    setLoadError('');
    setIsVerifiedBlock(false);
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();

    async function run() {
      if (!Number.isFinite(jobId) || jobId <= 0) {
        setLoadError('Invalid job listing id.');
        setIsLoading(false);
        return;
      }

      try {
        const startups = await fetchFounderStartups(token);
        if (cancelled) return;
        const activeStartup = startups.length > 0 ? startups[0] : null;
        if (!activeStartup || !activeStartup.is_verified) {
          setIsVerifiedBlock(true);
          setApplications([]);
          return;
        }

        try {
          const [jobsList, appRows] = await Promise.all([
            fetchStartupJobs(activeStartup.id, token),
            fetchFounderApplications(activeStartup.id, token),
          ]);
          if (cancelled) return;
          const matchedJob = jobsList.find((item) => item.id === jobId) ?? null;
          setIsVerifiedBlock(false);
          setJob(matchedJob);
          setApplications((appRows || []).filter((row) => row.job_id === jobId));
        } catch (err) {
          if (cancelled) return;
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setIsVerifiedBlock(true);
            setApplications([]);
            return;
          }
          throw err;
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(formatError(err, 'Unable to load applicants.'));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [jobId, refreshTick]);

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | ApplicationStatus, number> = {
      all: applications.length,
      submitted: 0,
      reviewing: 0,
      shortlisted: 0,
      accepted: 0,
      rejected: 0,
      withdrawn: 0,
    };
    for (const app of applications) {
      counts[app.status] += 1;
    }
    return counts;
  }, [applications]);

  const filteredApplications = useMemo(() => {
    if (statusFilter === 'all') return applications;
    return applications.filter((app) => app.status === statusFilter);
  }, [applications, statusFilter]);

  const handleStatusChange = async (
    application: FounderJobApplicationRead,
    nextStatus: ApplicationStatusTransition
  ) => {
    if (application.status === 'withdrawn' || application.status === nextStatus) return;

    const previousStatus = application.status;
    const token = authStorage.getToken();
    setUpdateError('');
    setUpdatingId(application.id);

    setApplications((prev) =>
      prev.map((row) =>
        row.id === application.id ? { ...row, status: nextStatus } : row
      )
    );

    try {
      const updated = await updateApplicationStatus(application.id, nextStatus, token);
      setApplications((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      const msg = `Updated ${application.candidate_full_name} to ${STATUS_LABELS[updated.status]}.`;
      setAnnouncement(msg);
      showToast(msg, 'success');
    } catch (err) {
      setApplications((prev) =>
        prev.map((row) =>
          row.id === application.id ? { ...row, status: previousStatus } : row
        )
      );
      setUpdateError(formatError(err, 'Could not update application status.'));
    } finally {
      setUpdatingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" variant="white" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title={job ? `Applicants for ${job.title}` : 'Applicants'}
        subtitle="Review applications for this role and update candidate status."
        action={
          <Link href="/founder/jobs" className={styles.backLink}>
            Back to listings
          </Link>
        }
      />

      <div aria-live="polite" className={styles.srOnly}>
        {announcement}
      </div>

      {loadError && (
        <FormMessage variant="error" onRetry={triggerReload}>
          {loadError}
        </FormMessage>
      )}

      {updateError && (
        <FormMessage variant="error" onRetry={triggerReload}>
          {updateError}
        </FormMessage>
      )}

      {!loadError && isVerifiedBlock && (
        <Card variant="white" padding="default">
          <EmptyState
            title="Verified startup required"
            description="Applicant review is available once your startup profile is verified."
            action={
              <Link href="/founder/profile" className={styles.backLink}>
                Go to startup profile
              </Link>
            }
          />
        </Card>
      )}

      {!loadError && !isVerifiedBlock && (
        <section className={styles.sectionCard} aria-label="Applicant list">
          <p className={styles.privacyCaption}>
            Applicants choose what to share. Phone and email appear only if they agreed.
          </p>

          <div className={styles.filterBar} role="group" aria-label="Filter by status">
            {FILTER_STATUSES.map((statusKey) => {
              const active = statusFilter === statusKey;
              const label = statusKey === 'all' ? 'All' : STATUS_LABELS[statusKey];
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setStatusFilter(statusKey)}
                  aria-pressed={active}
                  className={`${styles.filterChip} ${
                    active ? styles.filterChipActive : ''
                  }`}
                >
                  <span>{label}</span>
                  <span>({statusCounts[statusKey]})</span>
                </button>
              );
            })}
          </div>

          {filteredApplications.length === 0 ? (
            <EmptyState
              title="No applicants found"
              description={
                applications.length === 0
                  ? 'No candidates have applied to this listing yet.'
                  : 'No applicants match the selected status filter.'
              }
            />
          ) : (
            <>
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Applicant</th>
                      <th scope="col">Cover note</th>
                      <th scope="col">Applied</th>
                      <th scope="col">Status</th>
                      <th scope="col">Update status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApplications.map((app) => {
                      const isWithdrawn = app.status === 'withdrawn';
                      const isBusy = updatingId === app.id;
                      const isExpanded = expandedId === app.id;
                      return (
                        <React.Fragment key={app.id}>
                          <tr data-testid={`applicant-row-${app.id}`}>
                            <td>
                              <div>{app.candidate_full_name}</div>
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedId((prev) => (prev === app.id ? null : app.id))
                                }
                                className={styles.detailsBtn}
                              >
                                {isExpanded ? 'Hide details' : 'View details'}
                              </button>
                            </td>
                            <td>
                              <span className={styles.coverNote}>
                                {app.profile_snapshot?.headline ||
                                  app.cover_letter?.trim() ||
                                  'No cover note provided'}
                              </span>
                            </td>
                            <td>
                              <span className={styles.dateText}>
                                {formatDate(app.created_at)}
                              </span>
                            </td>
                            <td>
                              <Badge variant={STATUS_BADGE_VARIANTS[app.status]}>
                                {STATUS_LABELS[app.status]}
                              </Badge>
                            </td>
                            <td>
                              {isWithdrawn ? (
                                <span className={styles.readOnlyStatus}>Withdrawn</span>
                              ) : (
                                <select
                                  aria-label={`Status for ${app.candidate_full_name}`}
                                  value={app.status}
                                  disabled={isBusy}
                                  onChange={(e) =>
                                    void handleStatusChange(
                                      app,
                                      e.target.value as ApplicationStatusTransition
                                    )
                                  }
                                  className={styles.statusSelect}
                                >
                                  {app.status === 'submitted' && (
                                    <option value="submitted" disabled>
                                      Submitted
                                    </option>
                                  )}
                                  {TRANSITION_OPTIONS.map((option) => (
                                    <option key={option} value={option}>
                                      {STATUS_LABELS[option]}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={5}>
                                <ApplicantDetailsPanel app={app} />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className={styles.cardsList}>
                {filteredApplications.map((app) => {
                  const isWithdrawn = app.status === 'withdrawn';
                  const isBusy = updatingId === app.id;
                  const isExpanded = expandedId === app.id;
                  return (
                    <article
                      key={app.id}
                      data-testid={`applicant-card-${app.id}`}
                      className={styles.applicantCard}
                    >
                      <div className={styles.cardTop}>
                        <div>
                          <h3 className={styles.applicantName}>
                            {app.candidate_full_name}
                          </h3>
                          <span className={styles.dateText}>
                            Applied {formatDate(app.created_at)}
                          </span>
                        </div>
                        <Badge variant={STATUS_BADGE_VARIANTS[app.status]}>
                          {STATUS_LABELS[app.status]}
                        </Badge>
                      </div>

                      <p className={styles.coverNote}>
                        {app.profile_snapshot?.headline ||
                          app.cover_letter?.trim() ||
                          'No cover note provided'}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedId((prev) => (prev === app.id ? null : app.id))
                          }
                          className={styles.detailsBtn}
                        >
                          {isExpanded ? 'Hide details' : 'View details'}
                        </button>
                        {isWithdrawn ? (
                          <span className={styles.readOnlyStatus}>Withdrawn</span>
                        ) : (
                          <select
                            aria-label={`Mobile status for ${app.candidate_full_name}`}
                            value={app.status}
                            disabled={isBusy}
                            onChange={(e) =>
                              void handleStatusChange(
                                app,
                                e.target.value as ApplicationStatusTransition
                              )
                            }
                            className={styles.statusSelect}
                          >
                            {app.status === 'submitted' && (
                              <option value="submitted" disabled>
                                Submitted
                              </option>
                            )}
                            {TRANSITION_OPTIONS.map((option) => (
                              <option key={option} value={option}>
                                {STATUS_LABELS[option]}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {isExpanded && <ApplicantDetailsPanel app={app} />}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function ApplicantDetailsPanel({ app }: { app: FounderJobApplicationRead }) {
  const snap = app.profile_snapshot;
  const hasContact = Boolean(app.phone || app.candidate_email);

  return (
    <div className={styles.detailsPanel} data-testid={`applicant-details-${app.id}`}>
      {hasContact && (
        <div>
          <h4 className={styles.detailsHeading}>Shared contact details</h4>
          {app.candidate_email && (
            <p className={styles.detailsText}>Email: {app.candidate_email}</p>
          )}
          {app.phone && <p className={styles.detailsText}>Phone: {app.phone}</p>}
        </div>
      )}

      {app.cover_letter && (
        <div>
          <h4 className={styles.detailsHeading}>Cover letter</h4>
          <p className={styles.detailsText}>{app.cover_letter}</p>
        </div>
      )}

      {snap && (
        <div>
          <h4 className={styles.detailsHeading}>Profile snapshot</h4>
          {snap.headline && (
            <p className={styles.detailsText}>Headline: {snap.headline}</p>
          )}
          {snap.skills && snap.skills.length > 0 && (
            <p className={styles.detailsText}>Skills: {snap.skills.join(', ')}</p>
          )}
          {snap.experience && snap.experience.length > 0 && (
            <p className={styles.detailsText}>
              Experience entries: {snap.experience.length}
            </p>
          )}
          {snap.education && snap.education.length > 0 && (
            <p className={styles.detailsText}>
              Education entries: {snap.education.length}
            </p>
          )}
          {(snap.linkedin_url || snap.portfolio_url || snap.github_url) && (
            <p className={styles.detailsText}>
              Links:{' '}
              {[snap.linkedin_url, snap.portfolio_url, snap.github_url]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
      )}

      {app.answers && app.answers.length > 0 && (
        <div>
          <h4 className={styles.detailsHeading}>Screening answers</h4>
          {app.answers.map((item, idx) => (
            <div key={idx} className="mt-1">
              <p className={styles.detailsText}>
                <strong>{item.question}</strong>
              </p>
              <p className={styles.detailsText}>{item.answer}</p>
            </div>
          ))}
        </div>
      )}

      {app.resume_summary && (
        <div>
          <h4 className={styles.detailsHeading}>Attached resume optimization</h4>
          <p className={styles.detailsText}>
            Target role: {app.resume_summary.target_role} ({formatDate(app.resume_summary.created_at)})
          </p>
          {app.resume_summary.priority_fixes &&
            app.resume_summary.priority_fixes.length > 0 && (
              <p className={styles.detailsText}>
                Highlights: {app.resume_summary.priority_fixes.join(' · ')}
              </p>
            )}
        </div>
      )}
    </div>
  );
}
