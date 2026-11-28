/**
 * TypeScript types for Talent workspace — TalentProfile and EcosystemProfile.
 * Strictly aligned with backend schemas (backend/app/feature_schemas.py).
 * Reuses StartupStage from founder.ts for the stages allowed values.
 */

export type { StartupStage } from './founder';

/** Availability options for ecosystem/matching profile. */
export type TalentAvailability = 'open' | 'limited' | 'closed';

/** One entry in the experience list. */
export interface ExperienceEntry {
  company: string;      // 1–120 chars
  role: string;         // 1–120 chars
  start_year: number;   // 1950–2100
  end_year: number | null;
  description?: string | null; // max 1000 chars
}

/** One entry in the education list. */
export interface EducationEntry {
  institution: string;      // 1–120 chars
  degree: string;           // 1–120 chars
  field_of_study?: string | null; // max 120 chars
  start_year: number;       // 1950–2100
  end_year: number | null;
}

/** PUT /api/v1/talent/me/profile */
export interface TalentProfileWrite {
  consent_accepted: boolean;
  github_url?: string | null;
  headline?: string | null;      // max 150 chars
  linkedin_url?: string | null;  // https, linkedin.com only
  portfolio_url?: string | null; // https only
  experience?: ExperienceEntry[]; // max 10
  education?: EducationEntry[];   // max 5
}

/** GET /api/v1/talent/me/profile */
export interface TalentProfileRead {
  id: number;
  user_id: number;
  github_url: string | null;
  headline: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  experience: ExperienceEntry[];
  education: EducationEntry[];
  consent_version: string;
  consented_at: string;
}

/** PUT /api/v1/matching/me/profile  (talent sends ticket_min/max as null/omitted) */
export interface EcosystemProfileWrite {
  consent_accepted: boolean;
  sector: string;
  stages: string[];
  skills: string[];
  availability: TalentAvailability;
  ticket_min?: number | null;
  ticket_max?: number | null;
  location: string;
  summary: string;
  is_open: boolean;
}

/** GET /api/v1/matching/me/profile */
export interface EcosystemProfileRead {
  id: number;
  sector: string;
  stages: string[];
  skills: string[];
  availability: TalentAvailability;
  ticket_min: number | null;
  ticket_max: number | null;
  location: string;
  summary: string;
  is_open: boolean;
  consent_version: string;
  consented_at: string;
}

/** A single line edit suggestion from the resume optimizer (FR-5). */
export interface ResumeSuggestion {
  line_number: number;
  before: string;
  after: string;
  reasoning: string;
}

/** Response from POST /resumes/optimize and items in GET /resumes/history (FR-5). */
export interface ResumeOptimizationRead {
  id: number;
  status: 'complete' | 'generation_failed';
  target_role: string;
  suggestions: ResumeSuggestion[] | null;
  prompt_version: string;
  model_name: string;
  created_at: string;
}
