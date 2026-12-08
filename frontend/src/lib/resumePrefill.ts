import { api } from './api';
import type {
  ResumeFreshness,
  ResumeOptimizationRead,
  ResumeProfilePrefillRead,
} from '@/types/talent';

export async function fetchTalentResumeHistory(
  token: string | null,
  limit = 20
): Promise<ResumeOptimizationRead[]> {
  return api.get<ResumeOptimizationRead[]>(`/resumes/history?limit=${limit}`, { token });
}

export async function prefillProfileFromResume(
  optimizationId: number,
  token: string | null
): Promise<ResumeProfilePrefillRead> {
  return api.post<ResumeProfilePrefillRead>(
    `/talent/profile/prefill-from-resume/${optimizationId}`,
    {},
    {
      token,
      headers: {
        'X-Resume-Processing-Consent': 'true',
      },
    }
  );
}

/**
 * Merge suggested skills into comma-separated existing skills without
 * case-insensitive duplicates, preserving original casing of existing items.
 */
export function mergeSkillsText(existingSkillsText: string, suggestedSkills: string[]): string {
  const existing = existingSkillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set(existing.map((s) => s.toLocaleLowerCase()));
  const merged = [...existing];
  for (const skill of suggestedSkills) {
    const trimmed = skill.trim();
    if (!trimmed) continue;
    const folded = trimmed.toLocaleLowerCase();
    if (seen.has(folded)) continue;
    seen.add(folded);
    merged.push(trimmed);
  }
  return merged.join(', ');
}

export function formatResumeFreshnessMessage(freshness: ResumeFreshness): string {
  const days = freshness.days_since_analysis;
  if (freshness.is_stale) {
    return `Your last resume analysis is ${days} days old. If you changed jobs, projects or skills since then, upload the updated version.`;
  }
  return `Analyzed ${days} days ago.`;
}
