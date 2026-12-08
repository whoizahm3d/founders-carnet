import { api } from '@/lib/api';
import type { StartupRead } from '@/types/founder';
import type {
  ApplicationStatusTransition,
  FounderJobApplicationRead,
  JobListingCreate,
  JobListingPatch,
  JobListingRead,
} from '@/types/talent';

export type {
  ApplicationStatus,
  ApplicationStatusTransition,
  EmploymentType,
  FounderJobApplicationRead,
  JobListingCreate,
  JobListingPatch,
  JobListingRead,
  JobListingStatus,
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
