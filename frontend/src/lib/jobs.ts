import { api } from '@/lib/api';
import type { StartupRead } from '@/types/founder';
import type {
  ApplicationStatusTransition,
  FounderJobApplicationRead,
  JobApplicationCreate,
  JobListingCreate,
  JobListingPatch,
  JobListingRead,
  ResumeOptimizationRead,
  TalentJobApplicationRead,
} from '@/types/talent';

export type {
  ApplicationStatus,
  ApplicationStatusTransition,
  EmploymentType,
  FounderJobApplicationRead,
  JobApplicationCreate,
  JobListingCreate,
  JobListingPatch,
  JobListingRead,
  JobListingStatus,
  ProfileSnapshotRead,
  ResumeOptimizationRead,
  ResumeSummaryRead,
  ScreeningAnswer,
  TalentJobApplicationRead,
} from '@/types/talent';

export async function fetchFounderStartups(token: string | null): Promise<StartupRead[]> {
  return api.get<StartupRead[]>('/founders/me/startups', { token });
}

export async function fetchStartupJobs(
  startupId: number,
  token: string | null
): Promise<JobListingRead[]> {
  return api.get<JobListingRead[]>(`/startups/${startupId}/jobs`, { token });
}

export async function createStartupJob(
  startupId: number,
  payload: JobListingCreate,
  token: string | null
): Promise<JobListingRead> {
  return api.post<JobListingRead>(`/startups/${startupId}/jobs`, payload, { token });
}

export async function patchJobListing(
  jobId: number,
  payload: JobListingPatch,
  token: string | null
): Promise<JobListingRead> {
  return api.patch<JobListingRead>(`/jobs/${jobId}`, payload, { token });
}

export async function deleteJobListing(jobId: number, token: string | null): Promise<void> {
  await api.delete(`/jobs/${jobId}`, { token });
}

export async function fetchFounderApplications(
  startupId: number,
  token: string | null
): Promise<FounderJobApplicationRead[]> {
  return api.get<FounderJobApplicationRead[]>(
    `/startups/${startupId}/job-applications`,
    { token }
  );
}

export async function updateApplicationStatus(
  applicationId: number,
  status: ApplicationStatusTransition,
  token: string | null
): Promise<FounderJobApplicationRead> {
  return api.patch<FounderJobApplicationRead>(
    `/job-applications/${applicationId}`,
    { status },
    { token }
  );
}

export async function applyToJob(
  jobId: number,
  payload: JobApplicationCreate,
  token: string | null
): Promise<TalentJobApplicationRead> {
  return api.post<TalentJobApplicationRead>(`/jobs/${jobId}/applications`, payload, {
    token,
  });
}

export async function withdrawJobApplication(
  applicationId: number,
  token: string | null
): Promise<TalentJobApplicationRead> {
  return api.patch<TalentJobApplicationRead>(
    `/jobs/applications/${applicationId}/withdraw`,
    {},
    { token }
  );
}

export async function fetchResumeHistory(
  token: string | null
): Promise<ResumeOptimizationRead[]> {
  return api.get<ResumeOptimizationRead[]>('/resumes/history?limit=10', { token });
}
