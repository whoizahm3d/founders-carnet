'use client';

import React, { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  FormMessage,
  Select,
  Spinner,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { prefillProfileFromResume } from '@/lib/resumePrefill';
import type {
  EducationEntry,
  ExperienceEntry,
  ResumeOptimizationRead,
  ResumeProfilePrefillRead,
} from '@/types/talent';

export interface PrefillSelectionPayload {
  headline?: string;
  skills?: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
}

interface ResumePrefillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  analyses: ResumeOptimizationRead[];
  token: string | null;
  currentHeadline: string;
  currentSkillsText: string;
  currentExperience: ExperienceEntry[];
  currentEducation: EducationEntry[];
  onApply: (selection: PrefillSelectionPayload) => void;
}

function formatAnalysisDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 502) {
      return 'Could not extract suggestions from this resume right now. Please try again.';
    }
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment and try again.';
    }
    return err.detail || 'Could not fetch suggestions from resume.';
  }
  return err instanceof Error ? err.message : 'Could not fetch suggestions from resume.';
}

export function ResumePrefillDialog({
  open,
  onOpenChange,
  analyses,
  token,
  currentHeadline,
  currentSkillsText,
  currentExperience,
  currentEducation,
  onApply,
}: ResumePrefillDialogProps) {
  const [selectedId, setSelectedId] = useState<string>(
    analyses[0] ? String(analyses[0].id) : ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<ResumeProfilePrefillRead | null>(null);

  const [applyHeadline, setApplyHeadline] = useState(true);
  const [applySkills, setApplySkills] = useState(true);
  const [selectedExpIndices, setSelectedExpIndices] = useState<Set<number>>(new Set());
  const [selectedEduIndices, setSelectedEduIndices] = useState<Set<number>>(new Set());

  const effectiveSelectedId = useMemo(() => {
    if (selectedId && analyses.some((a) => String(a.id) === selectedId)) {
      return selectedId;
    }
    return analyses[0] ? String(analyses[0].id) : '';
  }, [selectedId, analyses]);

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setError('');
      setSuggestions(null);
    }
    onOpenChange(nextOpen);
  }

  const analysisOptions = useMemo(
    () =>
      analyses.map((item) => ({
        value: String(item.id),
        label: `${formatAnalysisDate(item.created_at)} — ${item.target_role}`,
      })),
    [analyses]
  );

  async function handleFetch() {
    const idNum = Number(effectiveSelectedId);
    if (!Number.isFinite(idNum) || idNum <= 0) return;

    setLoading(true);
    setError('');
    try {
      const result = await prefillProfileFromResume(idNum, token);
      setSuggestions(result);
      setApplyHeadline(Boolean(result.headline));
      setApplySkills(result.skills.length > 0);
      setSelectedExpIndices(new Set(result.experience.map((_, idx) => idx)));
      setSelectedEduIndices(new Set(result.education.map((_, idx) => idx)));
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const hasAnySuggestion = Boolean(
    suggestions &&
      (suggestions.headline ||
        suggestions.skills.length > 0 ||
        suggestions.experience.length > 0 ||
        suggestions.education.length > 0)
  );

  const nothingSelected = Boolean(
    suggestions &&
      !(applyHeadline && suggestions.headline) &&
      !(applySkills && suggestions.skills.length > 0) &&
      selectedExpIndices.size === 0 &&
      selectedEduIndices.size === 0
  );

  function toggleExp(index: number) {
    setSelectedExpIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function toggleEdu(index: number) {
    setSelectedEduIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function handleApply() {
    if (!suggestions) return;
    onApply({
      headline: applyHeadline && suggestions.headline ? suggestions.headline : undefined,
      skills: applySkills && suggestions.skills.length > 0 ? suggestions.skills : undefined,
      experience: suggestions.experience.filter((_, idx) => selectedExpIndices.has(idx)),
      education: suggestions.education.filter((_, idx) => selectedEduIndices.has(idx)),
    });
    handleDialogOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title="Import from resume"
      description="Choose a previous resume analysis to extract headline, skills, experience, and education into your draft."
      className="max-w-2xl max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <Select
              id="prefill-analysis-select"
              label="Resume analysis"
              value={effectiveSelectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setSuggestions(null);
                setError('');
              }}
              disabled={loading || analysisOptions.length === 0}
              options={analysisOptions}
            />
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleFetch}
            disabled={loading || !effectiveSelectedId}
            loading={loading}
            className="min-h-[44px] shrink-0"
          >
            Fetch suggestions
          </Button>
        </div>

        <p className="text-xs text-text-muted">
          Suggestions come from your resume text. Check them before saving.
        </p>

        <div aria-live="polite" className="space-y-4">
          {loading && (
            <div className="flex items-center justify-center gap-3 py-8">
              <Spinner size="normal" />
              <span className="text-sm text-text-secondary">
                Reading your resume analysis…
              </span>
            </div>
          )}

          {!loading && error && (
            <FormMessage variant="error" onRetry={handleFetch}>
              {error}
            </FormMessage>
          )}

          {!loading && !error && suggestions && !hasAnySuggestion && (
            <EmptyState
              title="No profile fields found"
              description="No headline, skills, experience, or education entries could be extracted from this resume."
            />
          )}

          {!loading && !error && suggestions && hasAnySuggestion && (
            <div className="space-y-3">
              {suggestions.headline && (
                <Card variant="white" padding="compact" className="border border-row-line">
                  <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={applyHeadline}
                      onChange={(e) => setApplyHeadline(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-ink shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">Headline</span>
                        <Badge variant="default">Replaces current</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-control bg-fill p-2.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Current
                          </span>
                          <span className="text-text-secondary break-words">
                            {currentHeadline.trim() || 'Empty'}
                          </span>
                        </div>
                        <div className="rounded-control bg-fill p-2.5 border border-ink/15">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Suggested
                          </span>
                          <span className="text-ink font-medium break-words">
                            {suggestions.headline}
                          </span>
                        </div>
                      </div>
                    </div>
                  </label>
                </Card>
              )}

              {suggestions.skills.length > 0 && (
                <Card variant="white" padding="compact" className="border border-row-line">
                  <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={applySkills}
                      onChange={(e) => setApplySkills(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-ink shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-ink">
                          Skills ({suggestions.skills.length})
                        </span>
                        <Badge variant="default">Merges without duplicates</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-control bg-fill p-2.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Current
                          </span>
                          <span className="text-text-secondary break-words">
                            {currentSkillsText.trim() || 'Empty'}
                          </span>
                        </div>
                        <div className="rounded-control bg-fill p-2.5 border border-ink/15">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Suggested
                          </span>
                          <span className="text-ink font-medium break-words">
                            {suggestions.skills.join(', ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </label>
                </Card>
              )}

              {suggestions.experience.map((exp, idx) => (
                <Card
                  key={`prefill-exp-${idx}`}
                  variant="white"
                  padding="compact"
                  className="border border-row-line"
                >
                  <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={selectedExpIndices.has(idx)}
                      onChange={() => toggleExp(idx)}
                      className="mt-1 h-5 w-5 accent-ink shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-ink">
                          Experience {idx + 1}
                        </span>
                        <Badge variant="default">Appends to list</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-control bg-fill p-2.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Current ({currentExperience.length} saved)
                          </span>
                          <span className="text-text-secondary break-words">
                            {currentExperience.length > 0
                              ? `${currentExperience.length} existing ${currentExperience.length === 1 ? 'entry' : 'entries'} kept`
                              : 'None'}
                          </span>
                        </div>
                        <div className="rounded-control bg-fill p-2.5 border border-ink/15 space-y-0.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Suggested
                          </span>
                          <p className="text-ink font-medium break-words">
                            {exp.role} at {exp.company}
                          </p>
                          <p className="text-text-secondary">
                            {exp.start_year} – {exp.end_year ?? 'Present'}
                          </p>
                          {exp.description && (
                            <p className="text-text-secondary break-words">{exp.description}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </label>
                </Card>
              ))}

              {suggestions.education.map((edu, idx) => (
                <Card
                  key={`prefill-edu-${idx}`}
                  variant="white"
                  padding="compact"
                  className="border border-row-line"
                >
                  <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={selectedEduIndices.has(idx)}
                      onChange={() => toggleEdu(idx)}
                      className="mt-1 h-5 w-5 accent-ink shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-ink">
                          Education {idx + 1}
                        </span>
                        <Badge variant="default">Appends to list</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-control bg-fill p-2.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Current ({currentEducation.length} saved)
                          </span>
                          <span className="text-text-secondary break-words">
                            {currentEducation.length > 0
                              ? `${currentEducation.length} existing ${currentEducation.length === 1 ? 'entry' : 'entries'} kept`
                              : 'None'}
                          </span>
                        </div>
                        <div className="rounded-control bg-fill p-2.5 border border-ink/15 space-y-0.5">
                          <span className="block font-mono uppercase tracking-wider text-text-muted mb-1">
                            Suggested
                          </span>
                          <p className="text-ink font-medium break-words">
                            {edu.degree}
                            {edu.field_of_study ? `, ${edu.field_of_study}` : ''}
                          </p>
                          <p className="text-text-secondary break-words">{edu.institution}</p>
                          <p className="text-text-secondary">
                            {edu.start_year} – {edu.end_year ?? 'Present'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </label>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-row-line">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => handleDialogOpenChange(false)}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          {suggestions && hasAnySuggestion && (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleApply}
              disabled={nothingSelected}
              className="min-h-[44px]"
            >
              Apply
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
