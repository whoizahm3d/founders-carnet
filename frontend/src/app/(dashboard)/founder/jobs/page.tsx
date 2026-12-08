'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  FormMessage,
  Input,
  Select,
  Spinner,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import {
  createStartupJob,
  deleteJobListing,
  fetchFounderApplications,
  fetchFounderStartups,
  fetchStartupJobs,
  patchJobListing,
} from '@/lib/jobs';
import type { StartupRead } from '@/types/founder';
import type { EmploymentType, FounderJobApplicationRead, JobListingRead } from '@/types/talent';
import styles from './FounderJobs.module.css';

interface JobFormState {
  title: string;
  employment_type: EmploymentType;
  location: string;
  is_remote: boolean;
  description: string;
  screening_questions: string[];
}

interface JobFormErrors {
  title?: string;
  employment_type?: string;
  location?: string;
  description?: string;
  screening_questions?: Record<number, string>;
}

const INITIAL_FORM: JobFormState = {
  title: '',
  employment_type: 'job',
  location: '',
  is_remote: false,
  description: '',
  screening_questions: [],
};

const EMPLOYMENT_OPTIONS = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
];

function validateJobForm(values: JobFormState): JobFormErrors {
  const errors: JobFormErrors = {};
  const title = values.title.trim();
  const location = values.location.trim();
  const description = values.description.trim();

  if (title.length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  } else if (title.length > 200) {
    errors.title = 'Title must be at most 200 characters.';
  }

  if (values.employment_type !== 'job' && values.employment_type !== 'internship') {
    errors.employment_type = 'Choose job or internship.';
  }

  if (location.length < 2) {
    errors.location = 'Location must be at least 2 characters.';
  } else if (location.length > 255) {
    errors.location = 'Location must be at most 255 characters.';
  }

  if (description.length < 10) {
    errors.description = 'Description must be at least 10 characters.';
  } else if (description.length > 20000) {
    errors.description = 'Description must be at most 20,000 characters.';
  }

  const qErrors: Record<number, string> = {};
  values.screening_questions.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed.length < 5) {
      qErrors[idx] = 'Question must be at least 5 characters.';
    } else if (trimmed.length > 300) {
      qErrors[idx] = 'Question must be at most 300 characters.';
    }
  });
  if (Object.keys(qErrors).length > 0) {
    errors.screening_questions = qErrors;
  }

  return errors;
}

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

export default function FounderJobsPage() {
  const { showToast } = useToast();
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [isVerifiedBlock, setIsVerifiedBlock] = useState(false);
  const [jobs, setJobs] = useState<JobListingRead[]>([]);
  const [applications, setApplications] = useState<FounderJobApplicationRead[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  // Form state (create or edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobListingRead | null>(null);
  const [formValues, setFormValues] = useState<JobFormState>(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState<JobFormErrors>({});
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formApiError, setFormApiError] = useState('');

  // Row mutations
  const [togglingJobId, setTogglingJobId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobListingRead | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      try {
        const startups = await fetchFounderStartups(token);
        if (cancelled) return;
        const activeStartup = startups.length > 0 ? startups[0] : null;
        setStartup(activeStartup);

        if (!activeStartup || !activeStartup.is_verified) {
          setIsVerifiedBlock(true);
          setJobs([]);
          setApplications([]);
          return;
        }

        try {
          const [jobRows, appRows] = await Promise.all([
            fetchStartupJobs(activeStartup.id, token),
            fetchFounderApplications(activeStartup.id, token).catch(() => []),
          ]);
          if (cancelled) return;
          setIsVerifiedBlock(false);
          setJobs(jobRows || []);
          setApplications(appRows || []);
        } catch (err) {
          if (cancelled) return;
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setIsVerifiedBlock(true);
            setJobs([]);
            setApplications([]);
            return;
          }
          throw err;
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(formatError(err, 'Unable to load job listings.'));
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
  }, [refreshTick]);

  const applicantCountByJob = useMemo(() => {
    const map = new Map<number, number>();
    for (const app of applications) {
      map.set(app.job_id, (map.get(app.job_id) ?? 0) + 1);
    }
    return map;
  }, [applications]);

  const openCreateForm = () => {
    if (!startup?.is_verified || isVerifiedBlock) return;
    setEditingJob(null);
    setFormValues(INITIAL_FORM);
    setFormErrors({});
    setFormApiError('');
    setFormOpen(true);
  };

  const openEditForm = (job: JobListingRead) => {
    setEditingJob(job);
    setFormValues({
      title: job.title,
      employment_type: job.employment_type,
      location: job.location,
      is_remote: job.is_remote,
      description: job.description,
      screening_questions: Array.isArray(job.screening_questions)
        ? [...job.screening_questions]
        : [],
    });
    setFormErrors({});
    setFormApiError('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingJob(null);
    setFormErrors({});
    setFormApiError('');
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startup || !startup.is_verified || isVerifiedBlock) return;

    const errors = validateJobForm(formValues);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const token = authStorage.getToken();
    setFormSubmitting(true);
    setFormApiError('');

    const cleanedQuestions = formValues.screening_questions
      .map((q) => q.trim())
      .filter(Boolean);
    const payload = {
      title: formValues.title.trim(),
      employment_type: formValues.employment_type,
      location: formValues.location.trim(),
      is_remote: formValues.is_remote,
      description: formValues.description.trim(),
      screening_questions: cleanedQuestions.length > 0 ? cleanedQuestions : null,
    };

    try {
      if (editingJob) {
        const updated = await patchJobListing(editingJob.id, payload, token);
        setJobs((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
        setStatusAnnouncement(`Updated listing ${updated.title}.`);
        showToast(`Updated ${updated.title}.`, 'success');
      } else {
        const created = await createStartupJob(startup.id, payload, token);
        setJobs((prev) => [created, ...prev]);
        setStatusAnnouncement(`Posted listing ${created.title}.`);
        showToast(`Posted ${created.title}.`, 'success');
      }
      closeForm();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setIsVerifiedBlock(true);
        closeForm();
        return;
      }
      setFormApiError(formatError(err, 'Could not save job listing.'));
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleToggleStatus = async (job: JobListingRead) => {
    const nextStatus = job.status === 'open' ? 'closed' : 'open';
    const token = authStorage.getToken();
    setTogglingJobId(job.id);
    setActionError('');
    try {
      const updated = await patchJobListing(job.id, { status: nextStatus }, token);
      setJobs((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      const msg =
        nextStatus === 'closed'
          ? `Closed ${updated.title}.`
          : `Reopened ${updated.title}.`;
      setStatusAnnouncement(msg);
      showToast(msg, 'success');
    } catch (err) {
      setActionError(formatError(err, 'Could not update listing status.'));
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const token = authStorage.getToken();
    setDeleting(true);
    setActionError('');
    try {
      await deleteJobListing(deleteTarget.id, token);
      const removedTitle = deleteTarget.title;
      setJobs((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      setDeleteTarget(null);
      setStatusAnnouncement(`Deleted ${removedTitle}.`);
      showToast(`Deleted ${removedTitle}.`, 'success');
    } catch (err) {
      setActionError(formatError(err, 'Could not delete job listing.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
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
        title="Jobs and internships"
        subtitle="Post roles for your verified startup and review applicants."
        action={
          !isVerifiedBlock && !loadError ? (
            <Button
              type="button"
              variant="primary"
              onDark
              onClick={openCreateForm}
              className="min-h-[44px]"
            >
              Post a job
            </Button>
          ) : undefined
        }
      />

      <div aria-live="polite" className={styles.srOnly}>
        {statusAnnouncement}
      </div>

      {loadError && (
        <FormMessage variant="error" onRetry={triggerReload}>
          {loadError}
        </FormMessage>
      )}

      {actionError && (
        <FormMessage variant="error" onRetry={triggerReload}>
          {actionError}
        </FormMessage>
      )}

      {!loadError && isVerifiedBlock && (
        <Card variant="white" padding="default">
          <EmptyState
            title="Verified startup required"
            description="Job and internship listings can only be posted after your startup profile is verified."
            action={
              <Link href="/founder/profile" className={styles.actionLink}>
                Go to startup profile
              </Link>
            }
          />
        </Card>
      )}

      {!loadError && !isVerifiedBlock && formOpen && (
        <form onSubmit={handleSubmitForm} className={styles.formCard} noValidate>
          <div className={styles.formHeader}>
            <h2 className={styles.formTitle}>
              {editingJob ? 'Edit listing' : 'Post a new listing'}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeForm}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
          </div>

          {formApiError && <FormMessage variant="error">{formApiError}</FormMessage>}

          <div className={styles.formGrid}>
            <Input
              id="job-title"
              label="Role title"
              value={formValues.title}
              onChange={(e) =>
                setFormValues((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="Backend engineer"
              error={formErrors.title}
              required
            />

            <Select
              id="job-employment-type"
              label="Employment type"
              value={formValues.employment_type}
              onChange={(e) =>
                setFormValues((prev) => ({
                  ...prev,
                  employment_type: e.target.value as EmploymentType,
                }))
              }
              options={EMPLOYMENT_OPTIONS}
              error={formErrors.employment_type}
            />

            <Input
              id="job-location"
              label="City or location"
              value={formValues.location}
              onChange={(e) =>
                setFormValues((prev) => ({ ...prev, location: e.target.value }))
              }
              placeholder="Lahore, Pakistan"
              error={formErrors.location}
              required
            />

            <div className="flex items-end">
              <label className={styles.checkboxRow} htmlFor="job-is-remote">
                <input
                  id="job-is-remote"
                  type="checkbox"
                  checked={formValues.is_remote}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, is_remote: e.target.checked }))
                  }
                  className={styles.checkboxInput}
                />
                <span>Remote role</span>
              </label>
            </div>
          </div>

          <Textarea
            id="job-description"
            label="Role description"
            value={formValues.description}
            onChange={(e) =>
              setFormValues((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="Describe responsibilities, skills, and monthly PKR range."
            rows={4}
            error={formErrors.description}
            required
          />

          <div className={styles.repeaterSection}>
            <div className={styles.repeaterHeader}>
              <div>
                <h3 className={styles.repeaterTitle}>
                  Screening questions ({formValues.screening_questions.length}/5)
                </h3>
                <p className={styles.repeaterMeta}>
                  Optional questions applicants must answer (5 to 300 characters each).
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={formValues.screening_questions.length >= 5}
                onClick={() =>
                  setFormValues((prev) => ({
                    ...prev,
                    screening_questions:
                      prev.screening_questions.length < 5
                        ? [...prev.screening_questions, '']
                        : prev.screening_questions,
                  }))
                }
                className="min-h-[44px]"
              >
                Add question
              </Button>
            </div>

            {formValues.screening_questions.map((question, idx) => (
              <div key={idx} className={styles.repeaterRow}>
                <div className="flex-1 min-w-0">
                  <Input
                    id={`screening-question-${idx}`}
                    label={`Question ${idx + 1}`}
                    value={question}
                    maxLength={300}
                    onChange={(e) => {
                      const next = [...formValues.screening_questions];
                      next[idx] = e.target.value;
                      setFormValues((prev) => ({ ...prev, screening_questions: next }));
                    }}
                    placeholder="What production systems have you built in Python?"
                    error={formErrors.screening_questions?.[idx]}
                    hint={`${question.trim().length} / 300 characters`}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setFormValues((prev) => ({
                      ...prev,
                      screening_questions: prev.screening_questions.filter(
                        (_, i) => i !== idx
                      ),
                    }))
                  }
                  className="min-h-[44px] mt-0 md:mt-7"
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>

          <div className={styles.formActions}>
            <Button
              type="submit"
              variant="primary"
              loading={formSubmitting}
              disabled={formSubmitting}
              className="min-h-[44px]"
            >
              {editingJob ? 'Save changes' : 'Publish listing'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={closeForm}
              disabled={formSubmitting}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {!loadError && !isVerifiedBlock && jobs.length === 0 && (
        <Card variant="white" padding="default">
          <EmptyState
            title="No job listings yet"
            description="Post your first role or internship to reach job seekers on the platform."
            action={
              <Button
                type="button"
                variant="primary"
                onClick={openCreateForm}
                className="min-h-[44px]"
              >
                Post a job
              </Button>
            }
          />
        </Card>
      )}

      {!loadError && !isVerifiedBlock && jobs.length > 0 && (
        <div className={styles.listingsGrid}>
          {jobs.map((job) => {
            const count =
              typeof job.applicant_count === 'number'
                ? job.applicant_count
                : (applicantCountByJob.get(job.id) ?? 0);
            const isClosed = job.status === 'closed';
            const isToggling = togglingJobId === job.id;

            return (
              <article
                key={job.id}
                data-testid={`founder-job-card-${job.id}`}
                className={styles.jobCard}
              >
                <div className={styles.jobCardHeader}>
                  <div>
                    <h2 className={styles.jobTitle}>{job.title}</h2>
                    <div className={styles.metaRow}>
                      <Badge variant="outlined">
                        {job.employment_type === 'internship' ? 'Internship' : 'Job'}
                      </Badge>
                      <Badge variant={isClosed ? 'default' : 'success'}>
                        {isClosed ? 'Closed' : 'Open'}
                      </Badge>
                      <Badge variant="default">
                        {job.is_remote ? `${job.location} · Remote` : job.location}
                      </Badge>
                      <span className={styles.metaText}>
                        Posted {formatDate(job.created_at)}
                      </span>
                      <span className={styles.metaText}>
                        {count} {count === 1 ? 'applicant' : 'applicants'}
                      </span>
                    </div>
                  </div>
                </div>

                <p className={styles.description}>{job.description}</p>

                <div className={styles.actionsRow}>
                  <Link
                    href={`/founder/jobs/${job.id}/applicants`}
                    className={styles.actionLink}
                  >
                    View applicants
                  </Link>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditForm(job)}
                    className="min-h-[44px]"
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={isToggling}
                    disabled={isToggling}
                    onClick={() => void handleToggleStatus(job)}
                    className="min-h-[44px]"
                  >
                    {isClosed ? 'Reopen' : 'Close'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(job)}
                    className="min-h-[44px]"
                  >
                    Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="Delete this listing?"
        description={
          deleteTarget
            ? `This will permanently remove "${deleteTarget.title}" and its applications.`
            : undefined
        }
      >
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={deleting}
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
            className="min-h-[44px]"
          >
            Confirm delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
