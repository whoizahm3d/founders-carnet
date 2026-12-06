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
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input, Textarea, Button, Card, Badge, Spinner, ConsentBox, FormMessage } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { ResumeOptimizationRead, ResumeSuggestion } from '@/types/talent';
import styles from './TalentResume.module.css';

// 5 MiB upload limit matching backend MAX_RESUME_BYTES in app.services.resume_optimizer
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export default function TalentResumePage() {
  const { isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Form states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // History & active optimization
  const [history, setHistory] = useState<ResumeOptimizationRead[] | null>(null);
  const [activeOptimization, setActiveOptimization] = useState<ResumeOptimizationRead | null>(null);

  // UI status states
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [is403, setIs403] = useState(false);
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
    setSubmitting(true);

    const token = authStorage.getToken();

    try {
      let res = await api.post<ResumeOptimizationRead>(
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

      const trimmedJd = jobDescription.trim();
      if (res.status === 'complete' && trimmedJd.length >= 50) {
        try {
          res = await api.post<ResumeOptimizationRead>(
            `/talent/resume/optimizations/${res.id}/tailor`,
            { job_description: trimmedJd },
            { token }
          );
        } catch {
          // Initial upload succeeded; keep uploaded result if JD tailoring fails
        }
      }

      setActiveOptimization(res);
      setHistory((prev) => [res, ...(prev ?? []).filter((item) => item.id !== res.id)]);

      if (res.status === 'complete') {
        showToast('Resume optimization complete.', 'success');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          setIs403(true);
                  setError('Save your job seeker profile with consent first');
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
    const trimmedJd = jobDescription.trim();
    if (trimmedJd.length > 0 && trimmedJd.length < 50) {
      setError('Job description must be at least 50 characters when provided.');
      return;
    }

    await performUpload(selectedFile, targetRole);
  };

  const handleTailorExisting = async () => {
    if (!activeOptimization) return;
    const trimmedJd = jobDescription.trim();
    if (trimmedJd.length < 50) {
      setError('Paste at least 50 characters of the job description to tailor to this job.');
      return;
    }
    setError('');
    setTailoring(true);
    const token = authStorage.getToken();
    try {
      const updated = await api.post<ResumeOptimizationRead>(
        `/talent/resume/optimizations/${activeOptimization.id}/tailor`,
        { job_description: trimmedJd },
        { token }
      );
      setActiveOptimization(updated);
      setHistory((prev) =>
        prev ? prev.map((item) => (item.id === updated.id ? updated : item)) : [updated]
      );
      showToast('Tailored ATS suggestions updated.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Could not tailor resume to this job description.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not tailor resume.');
      }
    } finally {
      setTailoring(false);
    }
  };

  const handleCopyRewrite = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 2000);
    } catch {
      showToast('Copy failed. Please copy the text manually.', 'error');
    }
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
      showToast(`Optimization for "${roleName}" deleted.`, 'info');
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

  return (
    <div className={styles.container}>
      <PageHeader
        title="Resume optimizer"
        subtitle="Upload and optimize your CV with line-by-line AI recommendations tailored to your target startup role."
      />

      {fetchError && (
        <FormMessage variant="error">
          {fetchError}
        </FormMessage>
      )}

      <div className={styles.twoColumnLayout}>
        {/* Left Column: Upload Form & Active Suggestions */}
        <div className="flex flex-col gap-6">
          {/* Upload Form Card */}
          <form onSubmit={handleSubmit} noValidate>
            <div className={styles.formCard}>
              <h2 className="text-lg font-bold text-ink">Upload resume for line-level review</h2>

              {error && (
                <FormMessage variant="error">
                  <span>{error}</span>
                  {is403 && (
                    <span className="block mt-1">
                      <Link
                        href="/talent/profile"
                        className="underline font-semibold hover:opacity-80"
                      >
                        Go to job seeker profile
                      </Link>
                    </span>
                  )}
                </FormMessage>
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

              {/* Optional Job Description */}
              <div className={styles.fieldGroup}>
                <Textarea
                  id="job-description"
                  label="Job description"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the job post here to see matched and missing skills..."
                  disabled={submitting || tailoring}
                  maxLength={6000}
                  rows={4}
                  hint={`Paste the job post to see keyword gaps. Optional. (${jobDescription.length} / 6000)`}
                />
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
                {activeOptimization && (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={tailoring || submitting || jobDescription.trim().length < 50}
                    onClick={() => void handleTailorExisting()}
                    className="min-h-[44px]"
                  >
                    {tailoring ? 'Tailoring…' : 'Tailor to this job'}
                  </Button>
                )}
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
                  <span className="font-mono text-xs text-text-secondary">
                    {new Date(activeOptimization.created_at).toLocaleDateString('en-PK', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })}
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
                <FormMessage
                  variant="error"
                  onRetry={handleRetry}
                  retryLabel={submitting ? 'Retrying…' : 'Retry optimization'}
                  retryDisabled={submitting}
                >
                  Resume suggestions could not be generated; the uploaded resume is preserved in history.
                </FormMessage>
              )}

              {/* Complete state with ATS / tailored cards + line suggestions */}
              {activeOptimization.status === 'complete' && (
                <div className="flex flex-col gap-5">
                  {activeOptimization.tailored_result ? (
                    <>
                      {/* Priority fixes */}
                      <Card variant="white" padding="default" className="space-y-3">
                        <h3 className="text-base font-bold text-ink">Priority fixes</h3>
                        <ol className="list-decimal pl-5 space-y-1.5 text-sm text-text-secondary">
                          {activeOptimization.tailored_result.priority_fixes.map((fix, i) => (
                            <li key={i}>{fix}</li>
                          ))}
                        </ol>
                      </Card>

                      {/* ATS checks */}
                      <Card variant="white" padding="default" className="space-y-3">
                        <h3 className="text-base font-bold text-ink">ATS checks</h3>
                        <ul className="divide-y divide-row-line">
                          {activeOptimization.tailored_result.ats_checks.map((item, i) => (
                            <li key={i} className="py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-ink">{item.check}</p>
                                <p className="text-xs text-text-secondary mt-0.5">{item.note}</p>
                              </div>
                              <Badge variant={item.status === 'pass' ? 'success' : 'warning'}>
                                {item.status === 'pass' ? 'Pass' : 'Fix'}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </Card>

                      {/* Keyword match (only when JD provided) */}
                      {activeOptimization.tailored_result.keyword_match && (
                        <Card variant="white" padding="default" className="space-y-3">
                          <h3 className="text-base font-bold text-ink">Keyword match</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <p className="text-xs font-mono uppercase tracking-wider text-text-secondary">
                                Matched ({activeOptimization.tailored_result.keyword_match.matched.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {activeOptimization.tailored_result.keyword_match.matched.length === 0 ? (
                                  <span className="text-xs text-text-secondary">None matched yet.</span>
                                ) : (
                                  activeOptimization.tailored_result.keyword_match.matched.map((kw) => (
                                    <Badge key={kw} variant="success">{kw}</Badge>
                                  ))
                                )}
                              </div>
                            </div>
                            <div className="space-y-2">
                              <p className="text-xs font-mono uppercase tracking-wider text-text-secondary">
                                Missing ({activeOptimization.tailored_result.keyword_match.missing.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {activeOptimization.tailored_result.keyword_match.missing.length === 0 ? (
                                  <span className="text-xs text-text-secondary">No keyword gaps found.</span>
                                ) : (
                                  activeOptimization.tailored_result.keyword_match.missing.map((kw) => (
                                    <Badge key={kw} variant="warning">{kw}</Badge>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        </Card>
                      )}

                      {/* Bullet rewrites */}
                      <Card variant="white" padding="default" className="space-y-3">
                        <h3 className="text-base font-bold text-ink">Bullet rewrites</h3>
                        <div className="flex flex-col gap-3">
                          {activeOptimization.tailored_result.bullet_rewrites.map((rw, idx) => (
                            <div
                              key={idx}
                              data-testid={`bullet-rewrite-${idx}`}
                              className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-sm space-y-1.5 min-w-0 flex-1">
                                  <div>
                                    <span className="font-mono text-xs font-semibold text-status-error uppercase tracking-wider mr-2">
                                      Before:
                                    </span>
                                    <span className="text-text-secondary line-through break-words">
                                      {rw.before}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="font-mono text-xs font-semibold text-emerald-700 uppercase tracking-wider mr-2">
                                      After:
                                    </span>
                                    <span className="text-ink font-medium break-words">
                                      {rw.after}
                                    </span>
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="min-h-[44px] shrink-0"
                                  onClick={() => void handleCopyRewrite(rw.after, idx)}
                                >
                                  {copiedIdx === idx ? 'Copied' : 'Copy'}
                                </Button>
                              </div>
                              <p className="text-xs text-text-secondary border-t border-hairline-subtle pt-2">
                                <span className="font-semibold text-ink">Reason:</span> {rw.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      </Card>

                      {/* Summary suggestion */}
                      <Card variant="white" padding="default" className="space-y-2">
                        <h3 className="text-base font-bold text-ink">Summary suggestion</h3>
                        <p className="text-sm text-text-secondary leading-relaxed">
                          {activeOptimization.tailored_result.summary_suggestion}
                        </p>
                      </Card>
                    </>
                  ) : (!activeOptimization.suggestions || activeOptimization.suggestions.length === 0) ? (
                    <p className="text-sm text-text-secondary py-4">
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

                        <div className="pt-2 border-t border-hairline-subtle text-xs text-text-secondary">
                          <span className="font-semibold text-ink">Reasoning:</span> {item.reasoning}
                        </div>
                      </div>
                    ))
                  )}

                  {/* Honesty and language model simulation notice */}
                  <div className="pt-2 space-y-1">
                    <p className="text-xs text-text-secondary font-medium">
                      Suggestions are a guide. Check every line against your real experience.
                    </p>
                    <p className="text-xs text-text-secondary font-normal">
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
              <span className="font-mono text-xs text-text-secondary">
                {history?.length ?? 0} saved
              </span>
            </div>

            {(!history || history.length === 0) ? (
              <p className="text-sm text-text-secondary">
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
                        <div className="flex items-center gap-2 text-xs text-text-secondary">
                          <span>
                            {new Date(item.created_at).toLocaleDateString('en-PK', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                            })}
                          </span>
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
