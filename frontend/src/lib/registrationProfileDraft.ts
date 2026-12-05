import type { UserRole } from '@/types/auth';

export interface RegistrationProfileDraft {
  sector: string;
  stages: string[];
  skills: string[];
}

function getDraftKey(userId: number, role: UserRole): string {
  return `founders-carnet:registration-profile-draft:${role}:${userId}`;
}

export function saveRegistrationProfileDraft(
  userId: number,
  role: UserRole,
  draft: RegistrationProfileDraft
): void {
  try {
    window.localStorage.setItem(getDraftKey(userId, role), JSON.stringify(draft));
  } catch {
    // Profile fields remain available for editing if browser storage is unavailable.
  }
}

export function readRegistrationProfileDraft(
  userId: number,
  role: UserRole
): RegistrationProfileDraft | null {
  try {
    const stored = window.localStorage.getItem(getDraftKey(userId, role));
    if (!stored) return null;

    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed !== 'object' || parsed === null ||
      !('sector' in parsed) || typeof parsed.sector !== 'string' ||
      !('stages' in parsed) || !Array.isArray(parsed.stages) ||
      !parsed.stages.every((stage) => typeof stage === 'string') ||
      !('skills' in parsed) || !Array.isArray(parsed.skills) ||
      !parsed.skills.every((skill) => typeof skill === 'string')
    ) return null;

    return {
      sector: parsed.sector,
      stages: parsed.stages,
      skills: parsed.skills,
    };
  } catch {
    return null;
  }
}

export function clearRegistrationProfileDraft(userId: number, role: UserRole): void {
  try {
    window.localStorage.removeItem(getDraftKey(userId, role));
  } catch {
    // Clearing a local draft must not block a successful profile save.
  }
}
