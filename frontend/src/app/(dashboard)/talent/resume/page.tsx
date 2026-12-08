'use client';

/**
 * Talent Resume Optimizer (/talent/resume)
 * Upload and optimize CVs with structured ATS feedback, live ATS-safe resume editor,
 * and print-to-PDF export (FR-5, NFR-7, NFR-19).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  Card,
  ConsentBox,
  FormMessage,
  Input,
  ProgressBar,
  Spinner,
  Textarea,
} from '@/components/ui';
import { AlertCircleIcon, CheckIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { formatResumeFreshnessMessage } from '@/lib/resumePrefill';
import type {
  EcosystemProfileRead,
  PriorityFixItem,
  PriorityLevel,
  ResumeDraft,
  ResumeOptimizationRead,
  ResumeSuggestion,
  TalentProfileRead,
} from '@/types/talent';
import { ResumeEditor } from './ResumeEditor';
import styles from './TalentResume.module.css';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const PRIORITY_ORDER: PriorityLevel[] = ['high', 'medium', 'low'];
const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

function normalizePriorityFixes(
  items: Array<PriorityFixItem | string>
): PriorityFixItem[] {
  return items.map((item) =>
    typeof item === 'string' ? { priority: 'medium', what: item } : item
  );
}

function buildInitialDraft(
  userFullName: string | undefined,
  userEmail: string | undefined,
  profile: TalentProfileRead | null,
  eco: EcosystemProfileRead | null,
  optimization: ResumeOptimizationRead | null
): ResumeDraft {
  const contactParts = [eco?.location, userEmail].filter(Boolean);
  const experience = (profile?.experience ?? []).map((entry, idx) => ({
    id: `prof-exp-${idx}`,
    title: entry.role || '',
    company: entry.company || '',
    dates: `${entry.start_year} – ${entry.end_year ?? 'Present'}`,
    bullets: entry.description?.trim() ? [entry.description.trim()] : [],
  }));

  if (experience.length === 0 && optimization?.suggestions && optimization.suggestions.length > 0) {
    experience.push({
      id: 'opt-exp-0',
      title: optimization.target_role,
      company: '',
      dates: '',
      bullets: optimization.suggestions.slice(0, 4).map((s) => s.before),
    });
  } else if (
    experience.length === 0 &&
    optimization?.tailored_result?.bullet_rewrites &&
    optimization.tailored_result.bullet_rewrites.length > 0
  ) {
    experience.push({
      id: 'opt-exp-0',
      title: optimization.target_role,
      company: '',
      dates: '',
      bullets: optimization.tailored_result.bullet_rewrites.map((b) => b.before),
    });
  }

  const education = (profile?.education ?? []).map((entry, idx) => ({
    id: `prof-edu-${idx}`,
    degree: [entry.degree, entry.field_of_study].filter(Boolean).join(', '),
    institution: entry.institution || '',
    dates: `${entry.start_year} – ${entry.end_year ?? 'Present'}`,
  }));

  return {
    name: userFullName || '',
    contactLine: contactParts.join(' | '),
    summary: profile?.headline || optimization?.tailored_result?.summary_suggestion || '',
    experience,
    education,
    skillsText: (eco?.skills ?? []).join(', '),
    projects: [],
  };
}

function readStoredJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStoredJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeStoredKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export default function TalentResumePage() {
  const { user, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Form states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // History, profile & active optimization
  const [history, setHistory] = useState<ResumeOptimizationRead[] | null>(null);
  const [activeOptimization, setActiveOptimization] = useState<ResumeOptimizationRead | null>(null);
  const [talentProfile, setTalentProfile] = useState<TalentProfileRead | null>(null);
  const [ecoProfile, setEcoProfile] = useState<EcosystemProfileRead | null>(null);

  // Mobile tab & feedback states
  const [mobileTab, setMobileTab] = useState<'suggestions' | 'resume'>('suggestions');
  const [doneIndices, setDoneIndices] = useState<number[]>([]);
  const [appliedRewrites, setAppliedRewrites] = useState<number[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<ResumeDraft>({
    name: '',
    contactLine: '',
    summary: '',
    experience: [],
    education: [],
    skillsText: '',
    projects: [],
  });
  const [savedOnDevice, setSavedOnDevice] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // UI status states
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [is403, setIs403] = useState(false);
  const [fileValidationError, setFileValidationError] = useState('');

  const isLoading = authLoading || (!loaded && !fetchError);

  const syncStateForOptimization = useCallback(
    (
      opt: ResumeOptimizationRead | null,
      prof: TalentProfileRead | null,
      eco: EcosystemProfileRead | null
    ) => {
      setActiveOptimization(opt);
      setAppliedRewrites([]);
      if (!opt) {
        setDoneIndices([]);
        setSavedOnDevice(false);
        return;
      }
      const doneKey = `fc_resume_done_${opt.id}`;
      const storedDone = readStoredJson<number[]>(doneKey);
      setDoneIndices(Array.isArray(storedDone) ? storedDone : []);

      const draftKey = `fc_resume_draft_${user?.id ?? 'anon'}_${opt.id}`;
      const storedDraft = readStoredJson<ResumeDraft>(draftKey);
      if (storedDraft) {
        setDraft(storedDraft);
        setSavedOnDevice(true);
      } else {
        setDraft(buildInitialDraft(user?.fullName, user?.email, prof, eco, opt));
        setSavedOnDevice(false);
      }
    },
    [user?.email, user?.fullName, user?.id]
  );

  // Load history + optional talent profile on mount
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    const token = authStorage.getToken();

    async function loadAll() {
      try {
        const [recordsRes, profileRes, ecoRes] = await Promise.allSettled([
          api.get<ResumeOptimizationRead[]>('/resumes/history?limit=20', { token }),
          api.get<TalentProfileRead>('/talent/me/profile', { token }),
          api.get<EcosystemProfileRead>('/matching/me/profile', { token }),
        ]);

        if (cancelled) return;
        if (recordsRes.status === 'rejected') {
          throw recordsRes.reason;
        }
        const records = recordsRes.value;
        const prof = profileRes.status === 'fulfilled' ? profileRes.value : null;
        const eco = ecoRes.status === 'fulfilled' ? ecoRes.value : null;

        setTalentProfile(prof);
        setEcoProfile(eco);
        setHistory(records);
        if (records.length > 0) {
          syncStateForOptimization(records[0], prof, eco);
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

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [authLoading, syncStateForOptimization]);

  const draftStorageKey = activeOptimization
    ? `fc_resume_draft_${user?.id ?? 'anon'}_${activeOptimization.id}`
    : null;
  const doneStorageKey = activeOptimization
    ? `fc_resume_done_${activeOptimization.id}`
    : null;

  const handleDraftChange = (next: ResumeDraft) => {
    setDraft(next);
    if (draftStorageKey) {
      const ok = writeStoredJson(draftStorageKey, next);
      setSavedOnDevice(ok);
    }
  };

  const handleResetDraft = () => {
    if (draftStorageKey) {
      removeStoredKey(draftStorageKey);
    }
    setDraft(
      buildInitialDraft(
        user?.fullName,
        user?.email,
        talentProfile,
        ecoProfile,
        activeOptimization
      )
    );
    setSavedOnDevice(false);
    setLiveAnnouncement('Resume draft reset to prefilled profile.');
  };

  const toggleDone = (idx: number) => {
    setDoneIndices((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      if (doneStorageKey) {
        writeStoredJson(doneStorageKey, next);
      }
      setLiveAnnouncement(
        prev.includes(idx) ? 'Suggestion marked as not done.' : 'Suggestion marked as done.'
      );
      return next;
    });
  };

  const handleUseRewrite = (before: string, after: string, idx: number) => {
    let replaced = false;
    const nextExp = draft.experience.map((exp) => ({
      ...exp,
      bullets: exp.bullets.map((b) => {
        if (!replaced && b.trim() === before.trim()) {
          replaced = true;
          return after;
        }
        return b;
      }),
    }));

    if (!replaced) {
      if (nextExp.length > 0) {
        nextExp[0] = { ...nextExp[0], bullets: [...nextExp[0].bullets, after] };
      } else {
        nextExp.push({
          id: `rewrite-${idx}`,
          title: activeOptimization?.target_role || 'Experience',
          company: '',
          dates: '',
          bullets: [after],
        });
      }
    }

    handleDraftChange({ ...draft, experience: nextExp });
    setAppliedRewrites((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    setLiveAnnouncement('Applied bullet rewrite to resume preview.');
    showToast('Rewrite applied to your resume.', 'success');
  };

  const handleUseSummary = (summaryText: string) => {
    handleDraftChange({ ...draft, summary: summaryText });
    setLiveAnnouncement('Updated resume summary.');
    showToast('Summary applied to your resume.', 'success');
  };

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
          // Keep uploaded result if JD tailoring fails
        }
      }

      syncStateForOptimization(res, talentProfile, ecoProfile);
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
      syncStateForOptimization(updated, talentProfile, ecoProfile);
      setHistory((prev) =>
        (prev ?? []).map((item) => (item.id === updated.id ? updated : item))
      );
      showToast('Tailored ATS feedback ready.', 'success');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || 'Tailored ATS feedback could not be generated.'
          : 'Tailored ATS feedback could not be generated.'
      );
    } finally {
      setTailoring(false);
    }
  };

  const handleRetry = () => {
    if (selectedFile && (targetRole.trim() || activeOptimization?.target_role)) {
      const role = targetRole.trim() || activeOptimization?.target_role || '';
      void performUpload(selectedFile, role);
    } else {
      setError('Select your PDF resume above to retry generating suggestions.');
    }
  };

  const handleCopyRewrite = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      showToast('Copied rewrite to clipboard.', 'success');
      setTimeout(() => setCopiedIdx(null), 2000);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleDelete = async (id: number, role: string) => {
    setDeletingId(id);
    setError('');
    const token = authStorage.getToken();
    try {
      await api.delete(`/resumes/${id}`, { token });
      setHistory((prev) => {
        const remaining = (prev ?? []).filter((item) => item.id !== id);
        if (activeOptimization?.id === id) {
          syncStateForOptimization(
            remaining.length > 0 ? remaining[0] : null,
            talentProfile,
            ecoProfile
          );
        }
        return remaining;
      });
      showToast(`Deleted optimization for ${role}.`, 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to delete resume optimization.');
    } finally {
      setDeletingId(null);
    }
  };

  const normalizedFixes = useMemo(() => {
    const raw = activeOptimization?.tailored_result?.priority_fixes ?? [];
    return normalizePriorityFixes(raw).map((fix, idx) => ({ fix, idx }));
  }, [activeOptimization]);

  const groupedFixes = useMemo(() => {
    return PRIORITY_ORDER.map((level) => ({
      level,
      label: PRIORITY_LABELS[level],
      items: normalizedFixes.filter((entry) => entry.fix.priority === level),
    }));
  }, [normalizedFixes]);

  const doneCount = normalizedFixes.filter((entry) => doneIndices.includes(entry.idx)).length;
  const latestFreshness = activeOptimization?.resume_freshness ?? history?.[0]?.resume_freshness;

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
        title="Resume optimizer"
        subtitle="Tailor your CV to a target role and build an ATS-safe resume."
      />

      {latestFreshness && (
        <Card variant="white" padding="compact" className="border border-row-line">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-ink">
              {formatResumeFreshnessMessage(latestFreshness)}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px] shrink-0"
              onClick={() => {
                const input = document.getElementById('resume-file');
                input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                input?.focus();
              }}
            >
              Upload updated resume
            </Button>
          </div>
        </Card>
      )}

      {fetchError && (
        <FormMessage variant="error" onRetry={() => window.location.reload()}>
          {fetchError}
        </FormMessage>
      )}

      {/* Top row: Upload Form + Optimization History */}
      <div className={styles.topGrid}>
        <form onSubmit={handleSubmit} className={styles.formCard}>
          <h2 className="text-xl font-bold tracking-tight text-ink">
            Upload CV for <span className="font-serif italic font-normal text-accent">optimization</span>
          </h2>

          {error && (
            <FormMessage variant="error">
              <div className="flex flex-col gap-2">
                <span>{error}</span>
                {is403 && (
                  <Link href="/talent/profile" className="font-semibold underline text-ink w-fit">
                    Go to Job Seeker Profile →
                  </Link>
                )}
              </div>
            </FormMessage>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="resume-file" className={styles.fieldLabel}>
              Resume file (PDF only, max 5 MB)
            </label>
            <input
              id="resume-file"
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              disabled={submitting}
              className="w-full text-sm text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-pill file:border-0 file:text-xs file:font-semibold file:bg-ink file:text-white hover:file:bg-ink-raised cursor-pointer"
            />
            {fileValidationError && (
              <p className="text-xs text-status-error font-medium">{fileValidationError}</p>
            )}
            {selectedFile && !fileValidationError && (
              <p className="text-xs text-emerald-700 font-medium">
                Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(0)} KB)
              </p>
            )}
          </div>

          <Input
            id="target-role"
            label="Target role"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g., Full Stack Developer, Product Manager"
            disabled={submitting}
            required
          />

          <Textarea
            id="job-description"
            label="Job description (optional)"
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the job description to get keyword match and ATS tailoring (at least 50 characters)."
            rows={3}
            maxLength={6000}
            disabled={submitting || tailoring}
            hint="Paste the job post to see keyword gaps. Optional."
          />

          <ConsentBox
            id="resume-consent"
            checked={consentAccepted}
            onChange={setConsentAccepted}
            disabled={submitting}
            label="I consent to processing my resume text with the AI assistant to generate edit suggestions."
          />

          <div className={styles.buttonRow}>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={submitting}
              className="min-h-[44px]"
            >
              {submitting ? 'Optimizing resume…' : 'Optimize resume'}
            </Button>
            {activeOptimization && activeOptimization.status === 'complete' && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={tailoring || submitting}
                onClick={() => void handleTailorExisting()}
                className="min-h-[44px]"
              >
                {tailoring ? 'Tailoring…' : 'Tailor to this job'}
              </Button>
            )}
          </div>
        </form>

        <div className={styles.sidebarCard}>
          <div className="flex items-center justify-between">
            <span className={styles.sidebarTitle}>Optimization history</span>
            <span className="font-mono text-xs text-text-secondary">
              {history?.length ?? 0} saved
            </span>
          </div>

          {!history || history.length === 0 ? (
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
                      <span className="font-semibold text-sm text-ink truncate">
                        {item.target_role}
                      </span>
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
                          <span className="text-status-error font-medium">Failed</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => syncStateForOptimization(item, talentProfile, ecoProfile)}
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
      </div>

      {/* Main 2-column workspace: Left (5/12) Analysis, Right (7/12) Resume Editor */}
      {activeOptimization && (
        <div className="space-y-4">
          <div className={styles.workspaceTabs} role="tablist" aria-label="Workspace panels">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'suggestions'}
              onClick={() => setMobileTab('suggestions')}
              className={`${styles.workspaceTabBtn} ${
                mobileTab === 'suggestions' ? styles.workspaceTabBtnActive : ''
              }`}
            >
              Suggestions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'resume'}
              onClick={() => setMobileTab('resume')}
              className={`${styles.workspaceTabBtn} ${
                mobileTab === 'resume' ? styles.workspaceTabBtnActive : ''
              }`}
            >
              Resume
            </button>
          </div>

          <div className={styles.workspaceGrid}>
            {/* Left column: Analysis */}
            <div
              className={`${styles.workspaceCol} ${
                mobileTab !== 'suggestions' ? styles.hiddenMobile : ''
              }`}
            >
              <Card variant="white" padding="default" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="accent">ATS Analysis</Badge>
                  <span className="font-mono text-xs text-text-secondary">
                    {new Date(activeOptimization.created_at).toLocaleDateString('en-PK', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <h2 className="text-xl font-bold tracking-tight text-ink">
                  Editorial{' '}
                  <span className="font-serif italic font-normal text-accent">
                    suggestions
                  </span>
                </h2>
                <p className="text-sm text-text-secondary">
                  Target role:{' '}
                  <span className="font-medium text-ink">
                    {activeOptimization.target_role}
                  </span>{' '}
                  ·{' '}
                  {activeOptimization.job_description
                    ? 'Tailored to job description'
                    : 'General ATS review'}
                </p>
                <div className="space-y-1 pt-1 border-t border-hairline-subtle">
                  <p className="text-xs text-text-secondary font-medium">
                    Suggestions are a guide. Check every line against your real experience.
                  </p>
                  <p className="text-xs text-text-secondary">
                    Written by a language model simulation.
                  </p>
                </div>
              </Card>

              {activeOptimization.status === 'generation_failed' && (
                <FormMessage
                  variant="error"
                  onRetry={handleRetry}
                  retryLabel={submitting ? 'Retrying…' : 'Retry optimization'}
                  retryDisabled={submitting}
                >
                  Resume suggestions could not be generated; the uploaded resume is preserved in
                  history.
                </FormMessage>
              )}

              {activeOptimization.status === 'complete' && activeOptimization.tailored_result && (
                <>
                  {/* 2. ATS checks */}
                  <Card variant="white" padding="default" className="space-y-3">
                    <h3 className="text-base font-bold text-ink">ATS checks</h3>
                    <ul className="divide-y divide-row-line">
                      {activeOptimization.tailored_result.ats_checks.map((item, i) => (
                        <li
                          key={i}
                          className="py-2.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-ink">{item.check}</p>
                            <p className="text-xs text-text-secondary mt-0.5">{item.note}</p>
                          </div>
                          <Badge
                            variant={item.status === 'pass' ? 'success' : 'warning'}
                            icon={
                              item.status === 'pass' ? (
                                <CheckIcon size={14} />
                              ) : (
                                <AlertCircleIcon size={14} />
                              )
                            }
                          >
                            {item.status === 'pass'
                              ? 'Pass'
                              : item.status === 'warn'
                                ? 'Warn'
                                : 'Fix'}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  {/* 3. Keyword match (missing sorted first) */}
                  {activeOptimization.tailored_result.keyword_match && (
                    <Card variant="white" padding="default" className="space-y-3">
                      <h3 className="text-base font-bold text-ink">Keyword match</h3>
                      <div className="space-y-3">
                        <div className="space-y-2">
                          <p className="text-xs font-mono uppercase tracking-wider text-text-secondary">
                            Missing (
                            {activeOptimization.tailored_result.keyword_match.missing.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeOptimization.tailored_result.keyword_match.missing.length ===
                            0 ? (
                              <span className="text-xs text-text-secondary">
                                No keyword gaps found.
                              </span>
                            ) : (
                              activeOptimization.tailored_result.keyword_match.missing.map(
                                (kw) => (
                                  <Badge key={kw} variant="warning">
                                    {kw}
                                  </Badge>
                                )
                              )
                            )}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs font-mono uppercase tracking-wider text-text-secondary">
                            Matched (
                            {activeOptimization.tailored_result.keyword_match.matched.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeOptimization.tailored_result.keyword_match.matched.length ===
                            0 ? (
                              <span className="text-xs text-text-secondary">
                                None matched yet.
                              </span>
                            ) : (
                              activeOptimization.tailored_result.keyword_match.matched.map(
                                (kw) => (
                                  <Badge key={kw} variant="success">
                                    {kw}
                                  </Badge>
                                )
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* 4. Priority-grouped suggestions with Mark as done */}
                  <Card variant="white" padding="default" className="space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-ink">Priority fixes</h3>
                      <span
                        data-testid="suggestions-progress"
                        className="font-mono text-xs text-text-secondary"
                      >
                        {doneCount} of {normalizedFixes.length} done
                      </span>
                    </div>

                    {normalizedFixes.length > 0 && (
                      <ProgressBar
                        value={Math.round((doneCount / normalizedFixes.length) * 100)}
                        label="Suggestions progress"
                      />
                    )}

                    {groupedFixes.map((group) =>
                      group.items.length === 0 ? null : (
                        <div
                          key={group.level}
                          data-testid={`priority-group-${group.level}`}
                          className="space-y-2.5"
                        >
                          <h4 className="font-mono text-xs uppercase tracking-wider text-ink font-bold">
                            {group.label} ({group.items.length})
                          </h4>
                          {group.items.map(({ fix, idx }) => {
                            const isDone = doneIndices.includes(idx);
                            const steps = Array.isArray(fix.how)
                              ? fix.how
                              : fix.how
                                ? [fix.how]
                                : [];
                            return (
                              <div
                                key={idx}
                                data-testid={`priority-fix-${idx}`}
                                className="rounded-control border border-hairline bg-fill p-4 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p
                                    className={`text-sm font-semibold ${
                                      isDone ? 'line-through text-text-muted' : 'text-ink'
                                    }`}
                                  >
                                    {fix.what}
                                  </p>
                                  <Button
                                    type="button"
                                    variant={isDone ? 'primary' : 'secondary'}
                                    size="sm"
                                    aria-pressed={isDone}
                                    onClick={() => toggleDone(idx)}
                                    className="min-h-[44px] shrink-0"
                                  >
                                    {isDone ? 'Done' : 'Mark as done'}
                                  </Button>
                                </div>
                                {fix.why && (
                                  <p className="text-xs text-text-secondary">
                                    <strong className="text-ink">Why:</strong> {fix.why}
                                  </p>
                                )}
                                {steps.length === 1 && (
                                  <p className="text-xs text-text-secondary">
                                    <strong className="text-ink">How:</strong> {steps[0]}
                                  </p>
                                )}
                                {steps.length > 1 && (
                                  <div className="text-xs text-text-secondary">
                                    <strong className="text-ink">How:</strong>
                                    <ol className="list-decimal pl-5 mt-1 space-y-0.5">
                                      {steps.map((s, sIdx) => (
                                        <li key={sIdx}>{s}</li>
                                      ))}
                                    </ol>
                                  </div>
                                )}
                                {fix.example && (
                                  <p className="text-xs font-mono bg-card border border-hairline-subtle rounded p-2 text-ink">
                                    {fix.example}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </Card>

                  {/* 5. Bullet rewrites */}
                  <Card variant="white" padding="default" className="space-y-3">
                    <h3 className="text-base font-bold text-ink">Bullet rewrites</h3>
                    <div className="flex flex-col gap-3">
                      {activeOptimization.tailored_result.bullet_rewrites.map((rw, idx) => {
                        const isApplied = appliedRewrites.includes(idx);
                        return (
                          <div
                            key={idx}
                            data-testid={`bullet-rewrite-${idx}`}
                            className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-3"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                              <div className="space-y-1">
                                <span className="font-mono text-xs font-semibold text-status-error uppercase tracking-wider block">
                                  Before
                                </span>
                                <p className="text-text-secondary line-through break-words">
                                  {rw.before}
                                </p>
                              </div>
                              <div className="space-y-1">
                                <span className="font-mono text-xs font-semibold text-emerald-700 uppercase tracking-wider block">
                                  After
                                </span>
                                <p className="text-ink font-medium break-words">{rw.after}</p>
                              </div>
                            </div>
                            <p className="text-xs text-text-secondary border-t border-hairline-subtle pt-2">
                              <span className="font-semibold text-ink">Reason:</span> {rw.reason}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                variant={isApplied ? 'secondary' : 'primary'}
                                size="sm"
                                className="min-h-[44px]"
                                onClick={() => handleUseRewrite(rw.before, rw.after, idx)}
                              >
                                {isApplied ? 'Applied' : 'Use this rewrite'}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="min-h-[44px]"
                                onClick={() => void handleCopyRewrite(rw.after, idx)}
                              >
                                {copiedIdx === idx ? 'Copied' : 'Copy'}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>

                  {/* 6. Summary suggestion */}
                  <Card variant="white" padding="default" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-ink">Summary suggestion</h3>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-[44px]"
                        onClick={() =>
                          handleUseSummary(
                            activeOptimization.tailored_result!.summary_suggestion
                          )
                        }
                      >
                        Use this summary
                      </Button>
                    </div>
                    <p className="text-sm text-text-secondary leading-relaxed">
                      {activeOptimization.tailored_result.summary_suggestion}
                    </p>
                  </Card>
                </>
              )}

              {/* Legacy line-level suggestions when tailored_result is absent */}
              {activeOptimization.status === 'complete' &&
                !activeOptimization.tailored_result &&
                activeOptimization.suggestions &&
                activeOptimization.suggestions.length > 0 && (
                  <Card variant="white" padding="default" className="space-y-3">
                    <h3 className="text-base font-bold text-ink">Line edits</h3>
                    {activeOptimization.suggestions.map((item: ResumeSuggestion, idx: number) => (
                      <div
                        key={idx}
                        data-testid={`suggestion-${idx}`}
                        className="rounded-control border border-hairline-subtle bg-fill p-4 flex flex-col gap-2.5"
                      >
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-card text-accent border border-hairline-subtle w-fit">
                          Line {item.line_number}
                        </span>
                        <div className="flex flex-col gap-2 text-sm">
                          <div>
                            <span className="font-mono text-xs font-semibold text-status-error uppercase tracking-wider mr-2">
                              Before:
                            </span>
                            <span className="text-text-secondary line-through break-words">
                              {item.before}
                            </span>
                          </div>
                          <div>
                            <span className="font-mono text-xs font-semibold text-emerald-700 uppercase tracking-wider mr-2">
                              After:
                            </span>
                            <span className="text-ink font-medium break-words">
                              {item.after}
                            </span>
                          </div>
                        </div>
                        <p className="pt-2 border-t border-hairline-subtle text-xs text-text-secondary">
                          <span className="font-semibold text-ink">Reasoning:</span>{' '}
                          {item.reasoning}
                        </p>
                      </div>
                    ))}
                  </Card>
                )}
            </div>

            {/* Right column: Resume Editor + Live Preview */}
            <div
              className={`${styles.workspaceCol} ${
                mobileTab !== 'resume' ? styles.hiddenMobile : ''
              }`}
            >
              <ResumeEditor
                draft={draft}
                onChange={handleDraftChange}
                onReset={handleResetDraft}
                savedOnDevice={savedOnDevice}
                announcement={liveAnnouncement}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
