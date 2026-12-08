/**
 * TypeScript types for Talent workspace — TalentProfile and EcosystemProfile.
 * Strictly aligned with backend schemas (backend/app/feature_schemas.py).
 * Reuses StartupStage from founder.ts for the stages allowed values.
 */

import type { WorkMode } from './founder';
export type { StartupStage, WorkMode } from './founder';

/** Availability options for ecosystem/matching profile. */
export type TalentAvailability = 'open' | 'limited' | 'closed';
export type TalentEmploymentType = 'full_time' | 'part_time' | 'internship';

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
  expected_salary_min?: number | null;
  expected_salary_max?: number | null;
  preferred_work_mode?: WorkMode | null;
  employment_type?: TalentEmploymentType | null;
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
  expected_salary_min: number | null;
  expected_salary_max: number | null;
  preferred_work_mode: WorkMode | null;
  employment_type: TalentEmploymentType | null;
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

export interface AtsCheckItem {
  check: string;
  status: 'pass' | 'warn' | 'fix';
  note: string;
}

export interface KeywordMatchResult {
  matched: string[];
  missing: string[];
}

export interface BulletRewrite {
  before: string;
  after: string;
  reason: string;
}

export type PriorityLevel = 'high' | 'medium' | 'low';

export interface PriorityFixItem {
  priority: PriorityLevel;
  what: string;
  why?: string | null;
  how?: string | string[] | null;
  example?: string | null;
}

export interface TailoredResumeResult {
  ats_checks: AtsCheckItem[];
  keyword_match: KeywordMatchResult | null;
  bullet_rewrites: BulletRewrite[];
  summary_suggestion: string;
  summary_detail?: PriorityFixItem | null;
  priority_fixes: Array<PriorityFixItem | string>;
}

export interface ResumeExperienceItem {
  id: string;
  title: string;
  company: string;
  dates: string;
  bullets: string[];
}

export interface ResumeEducationItem {
  id: string;
  degree: string;
  institution: string;
  dates: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  details: string;
}

export interface ResumeDraft {
  name: string;
  contactLine: string;
  summary: string;
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  skillsText: string;
  projects: ResumeProjectItem[];
}

export interface ResumeFreshness {
  days_since_analysis: number;
  is_stale: boolean;
}

export interface ResumeProfilePrefillRead {
  optimization_id: number;
  headline: string | null;
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
}

/** Response from POST /resumes/optimize and items in GET /resumes/history (FR-5). */
export interface ResumeOptimizationRead {
  id: number;
  status: 'complete' | 'generation_failed';
  target_role: string;
  suggestions: ResumeSuggestion[] | null;
  job_description?: string | null;
  tailored_result?: TailoredResumeResult | null;
  prompt_version: string;
  model_name: string;
  created_at: string;
  resume_freshness?: ResumeFreshness;
}

/** Employment type for startup job listings (FR-6, FR-24). */
export type EmploymentType = 'job' | 'internship';

/** Status for startup job listings (FR-24). */
export type JobListingStatus = 'open' | 'closed';

/** Application status for talent job applications (FR-6, FR-25). */
export type ApplicationStatus =
  | 'submitted'
  | 'reviewing'
  | 'shortlisted'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';

/** Status values accepted by PATCH /api/v1/job-applications/{application_id}. */
export type ApplicationStatusTransition =
  | 'reviewing'
  | 'shortlisted'
  | 'accepted'
  | 'rejected';

/** Screening question and answer pair on a job application. */
export interface ScreeningAnswer {
  question: string;
  answer: string;
}

/** Server-built applicant profile snapshot attached to an application. */
export interface ProfileSnapshotRead {
  headline?: string | null;
  skills?: string[];
  experience?: Array<Record<string, unknown>>;
  education?: Array<Record<string, unknown>>;
  linkedin_url?: string | null;
  portfolio_url?: string | null;
  github_url?: string | null;
}

/** Resume optimization summary attached to an application. */
export interface ResumeSummaryRead {
  id: number;
  target_role: string;
  status: string;
  created_at: string;
  priority_fixes?: string[];
  ats_score_note?: string | null;
}

/** Open or saved job listing contract (GET /api/v1/jobs, GET /api/v1/jobs/saved). */
export interface JobListingRead {
  id: number;
  startup_id: number;
  startup_name: string;
  title: string;
  description: string;
  employment_type: EmploymentType;
  location: string;
  is_remote: boolean;
  screening_questions?: string[] | null;
  status: JobListingStatus;
  applicant_count?: number;
  created_at: string;
  updated_at: string | null;
}

/** Request payload for POST /api/v1/startups/{startup_id}/jobs. */
export interface JobListingCreate {
  title: string;
  description: string;
  employment_type: EmploymentType;
  location: string;
  is_remote: boolean;
  screening_questions?: string[] | null;
}

/** Request payload for PATCH /api/v1/jobs/{job_id}. */
export interface JobListingPatch {
  title?: string;
  description?: string;
  employment_type?: EmploymentType;
  location?: string;
  is_remote?: boolean;
  screening_questions?: string[] | null;
  status?: JobListingStatus;
}

/** Request payload for POST /api/v1/jobs/{job_id}/applications. */
export interface JobApplicationCreate {
  cover_letter?: string | null;
  phone?: string | null;
  share_contact?: boolean;
  resume_optimization_id?: number | null;
  answers?: ScreeningAnswer[] | null;
}

/** Founder job application contract (GET /api/v1/startups/{startup_id}/job-applications, PATCH /api/v1/job-applications/{id}). */
export interface FounderJobApplicationRead {
  id: number;
  job_id: number;
  candidate_user_id: number;
  candidate_full_name: string;
  candidate_email?: string | null;
  phone?: string | null;
  share_contact?: boolean;
  status: ApplicationStatus;
  cover_letter: string | null;
  resume_optimization_id?: number | null;
  resume_summary?: ResumeSummaryRead | null;
  answers?: ScreeningAnswer[] | null;
  profile_snapshot?: ProfileSnapshotRead | null;
  created_at: string;
  updated_at: string | null;
}

/** Talent job application contract (GET /api/v1/jobs/applications/me, POST /api/v1/jobs/{id}/applications). */
export interface TalentJobApplicationRead {
  id: number;
  job_id: number;
  job_title: string;
  startup_id: number;
  startup_name: string;
  status: ApplicationStatus;
  cover_letter: string | null;
  phone?: string | null;
  share_contact?: boolean;
  candidate_email?: string | null;
  resume_optimization_id?: number | null;
  resume_summary?: ResumeSummaryRead | null;
  answers?: ScreeningAnswer[] | null;
  profile_snapshot?: ProfileSnapshotRead | null;
  created_at: string;
  updated_at: string | null;
}
