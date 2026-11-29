'use client';

/**
 * Talent Resume Optimizer (/talent/resume)
 * Upload and optimize CVs with line-level suggestions tailored to a target startup role.
 * Wires /api/v1/resumes/optimize (POST), /api/v1/resumes/history (GET), and /api/v1/resumes/{id} (DELETE).
 * FR-5, NFR-7, NFR-19.
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Button, Spinner, ConsentBox, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { ResumeOptimizationRead, ResumeSuggestion } from '@/types/talent';
import styles from './TalentResume.module.css';

// 5 MiB upload limit matching backend MAX_RESUME_BYTES in app.services.resume_optimizer
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export default function TalentResumePage() {
  const { user, isLoading: authLoading } = useAuth();

  // Form states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // History & active optimization
  const [history, setHistory] = useState<ResumeOptimizationRead[] | null>(null);
  const [activeOptimization, setActiveOptimization] = useState<ResumeOptimizationRead | null>(null);

  // UI status states
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [is403, setIs403] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [fileValidationError, setFileValidationError] = useState('');

  const isLoading = authLoading || (!loaded && !fetchError);

  // ---------------------------------------------------------------------------
  // Load history on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function loadHistory() {
      try {
        const records = await api.get<ResumeOptimizationRead[]>('/resumes/history?limit=20', { token });
        if (cancelled) return;
        setHistory(records);
        if (records.length > 0) {
          setActiveOptimization(records[0]);
        }
      } catch (err) {
        if (cancelled) return;
        setFetchError(
          err instanceof ApiError
            ? err.detail
            : err instanceof Error
              ? err.message
              : 'Failed to load resume history.'
        );
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    }

    loadHistory().catch((err) => {
      if (!cancelled) {
        setFetchError(err instanceof Error ? err.message : 'Failed to load resume history.');
        setLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading]);

  // ---------------------------------------------------------------------------
  // File change handler
  // ---------------------------------------------------------------------------
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileValidationError('');
    setError('');
    setIs403(false);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setFileValidationError('Only PDF files are supported.');
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_RESUME_BYTES) {
      setFileValidationError('Resume file exceeds the 5 MB upload limit.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  // ---------------------------------------------------------------------------
  // Upload and optimize
  // ---------------------------------------------------------------------------
  const performUpload = async (fileToUpload: File, role: string) => {
    setError('');
    setIs403(false);
    setSuccessMessage('');
    setSubmitting(true);

    const token = authStorage.getToken();

    try {
      const res = await api.post<ResumeOptimizationRead>(
        `/resumes/optimize?target_role=${encodeURIComponent(role.trim())}`,
        fileToUpload,
        {
          token,
          headers: {
            'Content-Type': 'application/pdf',
            'X-Resume-Processing-Consent': 'true',
          },
        }
      );

      setActiveOptimization(res);
      setHistory((prev) => [res, ...(prev ?? []).filter((item) => item.id !== res.id)]);

      if (res.status === 'complete') {
        setSuccessMessage('Resume optimization complete.');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          setIs403(true);
          setError('Save your talent profile with consent first');
        } else if (err.status === 429) {
          setError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 502) {
          setError(
            'Resume suggestions could not be generated; the uploaded resume is preserved in history. Please try again.'
          );
        } else if (err.status === 413) {
          setError('Resume exceeds the 5 MiB upload limit.');
        } else {
          setError(err.detail || 'Failed to optimize resume. Please check your inputs.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to optimize resume.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select a PDF resume to upload.');
      return;
    }
    if (targetRole.trim().length < 2) {
      setError('Please enter a target role (minimum 2 characters).');
      return;
    }
    if (!consentAccepted) {
      setError('Explicit consent is required to process resume text with the AI service.');
      return;
    }

    await performUpload(selectedFile, targetRole);
  };

  const handleRetry = async () => {
    if (selectedFile) {
      await performUpload(selectedFile, targetRole || activeOptimization?.target_role || 'Software Engineer');
    } else {
      setError('Please select your PDF file again to retry optimization.');
    }
  };

  // ---------------------------------------------------------------------------
  // Delete optimization from history
  // ---------------------------------------------------------------------------
  const handleDelete = async (id: number, roleName: string) => {
    setError('');
    setDeletingId(id);
    const token = authStorage.getToken();

    try {
      await api.delete(`/resumes/${id}`, { token });
      setHistory((prev) => (prev ? prev.filter((item) => item.id !== id) : null));
      if (activeOptimization?.id === id) {
        setActiveOptimization(null);
      }
      setSuccessMessage(`Optimization for "${roleName}" deleted.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || 'Failed to delete resume optimization.'
          : err instanceof Error
            ? err.message
            : 'Failed to delete resume optimization.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const isUploadDisabled =
    submitting ||
    !selectedFile ||
    targetRole.trim().length < 2 ||
    !consentAccepted;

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
        context={targetRole ? `Target: ${targetRole}` : undefined}
        initials={userInitials}
      />
      <PageHeader
        title="Resume optimizer"
        subtitle="Upload and optimize your CV with line-by-line AI recommendations tailored to your target startup role."
      />

      {fetchError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{fetchError}</span>
        </div>
      )}

      <div className={styles.twoColumnLayout}>
        {/* Left Column: Upload Form & Active Suggestions */}
        <div className="flex flex-col gap-6">
          {/* Upload Form Card */}
          <form onSubmit={handleSubmit} noValidate>
            <div className={styles.formCard}>
              <h2 className="text-lg font-bold text-ink">Upload resume for line-level review</h2>

              {successMessage && (
                <div
                  role="status"
                  className="rounded-control bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800"
                >
                  {successMessage}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
                >
                  <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div>
                    <span>{error}</span>
                    {is403 && (
                      <span className="block mt-1">
                        <Link
                          href="/talent/profile"
                          className="underline font-semibold hover:opacity-80"
                        >
                          Go to Talent Profile
                        </Link>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* PDF File Picker */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="resume-file">
                  PDF Resume <span className="text-status-error">*</span>
                </label>
                <input
                  id="resume-file"
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileChange}
                  disabled={submitting}
                  className="w-full text-sm text-ink file:mr-4 file:py-2 file:px-4 file:rounded-control file:border-0 file:text-sm file:font-semibold file:bg-fill file:text-ink hover:file:bg-hairline-subtle cursor-pointer min-h-[44px]"
                  aria-describedby={fileValidationError ? 'file-error' : 'file-hint'}
                />
                <span id="file-hint" className={styles.fieldHint}>
                  PDF format only. Maximum file size: 5 MB.
                </span>
                {fileValidationError && (
                  <p id="file-error" role="alert" className="text-xs font-medium text-status-error">
                    {fileValidationError}
                  </p>
                )}
                {selectedFile && !fileValidationError && (
                  <p className="text-xs text-text-muted">
                    Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              {/* Target Role Input */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="target-role">
                  Target startup role <span className="text-status-error">*</span>
                </label>
                <Input
                  id="target-role"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Lead Backend Engineer"
                  disabled={submitting}
                  maxLength={120}
                  required
                />
                <span className={styles.fieldHint}>
                  2 to 120 characters. The suggestions are specifically tailored to this role.
                </span>
              </div>

              {/* Explicit Processing Consent Checkbox */}
              <ConsentBox
                id="resume-consent"
                checked={consentAccepted}
                onChange={setConsentAccepted}
                label="I consent to Carnet processing my resume text with language models to generate line-level suggestions."
                details="Your resume text is extracted and processed privately. Direct contact vectors remain quarantined."
                disabled={submitting}
              />

              <div className={styles.buttonRow}>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={isUploadDisabled}
                  className="min-h-[44px]"
                >
                  {submitting ? 'Optimizing…' : 'Optimize resume'}
                </Button>
              </div>
            </div>
          </form>

          {/* Active Suggestions Card */}
          {activeOptimization && (
            <div className={styles.formCard}>
              <div className="flex flex-col gap-1 border-b border-hairline-subtle pb-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-accent font-semibold">
                    Editorial review
                  </span>
                  <span className="font-mono text-xs text-text-muted">
                    {new Date(activeOptimization.created_at).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="text-xl font-bold tracking-tight text-ink">
                  Editorial <span className="font-serif italic font-normal text-accent">suggestions</span>
                </h2>
                <p className="text-sm text-text-secondary">
                  Target role: <span className="font-medium text-ink">{activeOptimization.target_role}</span>
                </p>
              </div>

              {/* Generation failed state */}
              {activeOptimization.status === 'generation_failed' && (
                <div className="p-4 rounded-control bg-status-error-wash border border-status-error/20 flex flex-col gap-3">
                  <div className="flex items-start gap-2 text-status-error text-sm">
                    <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      Resume suggestions could not be generated; the uploaded resume is preserved in history.
                    </span>
                  </div>
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleRetry}
                      disabled={submitting}
                      className="min-h-[44px]"
                    >
                      {submitting ? 'Retrying…' : 'Retry optimization'}
                    </Button>
                  </div>
                </div>
              )}

              {/* Complete state with suggestions */}
              {activeOptimization.status === 'complete' && (
                <div className="flex flex-col gap-4">
                  {(!activeOptimization.suggestions || activeOptimization.suggestions.length === 0) ? (
                    <p className="text-sm text-text-muted py-4">
                      No line edits suggested. Your resume appears well-aligned with this role.
                    </p>
                  ) : (
                    activeOptimization.suggestions.map((item: ResumeSuggestion, idx: number) => (
                      <div
                        key={idx}
                        data-testid={`suggestion-${idx}`}
                        className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-card text-accent border border-hairline-subtle">
                            Line {item.line_number}
                          </span>
                        </div>

                        <div className="flex flex-col gap-2 text-sm">
                          <div className="flex items-start gap-2">
                            <span className="font-mono text-xs font-semibold text-status-error uppercase tracking-wider shrink-0 pt-0.5">
                              Before:
                            </span>
                            <span className="text-text-secondary line-through break-words">
                              {item.before}
                            </span>
                          </div>

                          <div className="flex items-start gap-2">
                            <span className="font-mono text-xs font-semibold text-emerald-700 uppercase tracking-wider shrink-0 pt-0.5">
                              After:
                            </span>
                            <span className="text-ink font-medium break-words">
                              {item.after}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-hairline-subtle text-xs text-text-muted">
                          <span className="font-semibold text-text-secondary">Reasoning:</span> {item.reasoning}
                        </div>
                      </div>
                    ))
                  )}

                  {/* Language model simulation notice */}
                  <div className="pt-2">
                    <p className="text-xs text-text-muted font-normal">
                      Written by a language model simulation.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: History List & Honesty Standard */}
        <div className="flex flex-col gap-6">
          {/* History List Card */}
          <div className={styles.sidebarCard}>
            <div className="flex items-center justify-between">
              <span className={styles.sidebarTitle}>Optimization history</span>
              <span className="font-mono text-xs text-text-muted">
                {history?.length ?? 0} saved
              </span>
            </div>

            {(!history || history.length === 0) ? (
              <p className="text-sm text-text-muted">
                No resume optimizations yet. Upload your CV to get started.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {history.map((item) => {
                  const isSelected = activeOptimization?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`history-item-${item.id}`}
                      className={`p-3 rounded-control border transition-colors flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-accent bg-accent-wash/30'
                          : 'border-hairline-subtle bg-fill hover:border-hairline'
                      }`}
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-ink truncate">
                            {item.target_role}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-text-muted">
                          <span>{new Date(item.created_at).toLocaleDateString()}</span>
                          <span>•</span>
                          {item.status === 'complete' ? (
                            <span className="text-emerald-700 font-medium">
                              {item.suggestions?.length ?? 0} suggestions
                            </span>
                          ) : (
                            <span className="text-status-error font-medium">
                              Failed
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveOptimization(item)}
                          className="text-xs text-accent font-medium hover:underline px-2 py-1 min-h-[44px]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete optimization for ${item.target_role}`}
                          onClick={() => handleDelete(item.id, item.target_role)}
                          disabled={deletingId === item.id}
                          className="text-xs text-status-error font-medium hover:underline px-2 py-1 min-h-[44px] disabled:opacity-50"
                        >
                          {deletingId === item.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Privacy & Honesty Standard Card */}
          <div className={styles.sidebarCard}>
            <div className="flex flex-col gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-accent font-semibold">
                Integrity Standard
              </span>
              <p className="text-xs text-text-secondary leading-relaxed">
                <strong className="text-ink">Honesty standard:</strong> The Founder&apos;s Carnet evaluates profiles through peer human reviewers and technical alignment, never automated keyword filtering or ATS scoring.
              </p>
            </div>

            <div className="pt-3 border-t border-hairline-subtle flex flex-col gap-2 text-xs text-text-muted">
              <div className="flex items-center gap-2">
                <span className="text-accent">✓</span>
                <span>Phone numbers and direct emails quarantined until mutual acceptance</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
