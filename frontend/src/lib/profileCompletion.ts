import type { User, UserRole } from '@/types/auth';
import type { StartupRead } from '@/types/founder';
import type { EcosystemProfileRead, TalentProfileRead } from '@/types/talent';

export interface ProfileCompletionCheck {
  label: string;
  filled: boolean;
}

export interface ProfileCompletionResult {
  percent: number;
  missing: string[];
  checks: ProfileCompletionCheck[];
  reviewChecklist: ProfileCompletionCheck[];
}

export interface ProfileCompletionInput {
  role: UserRole;
  user?: User | null;
  startup?: StartupRead | null;
  productLink?: string | null;
  talentProfile?: TalentProfileRead | null;
  ecosystemProfile?: EcosystemProfileRead | null;
}

interface FieldCheck {
  label: string;
  filled: boolean;
}

function hasText(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasItems(value: readonly unknown[] | null | undefined): boolean {
  return Array.isArray(value) && value.length > 0;
}

function getChecksForRole(input: ProfileCompletionInput): FieldCheck[] {
  const { role, user, startup, talentProfile, ecosystemProfile } = input;

  switch (role) {
    case 'founder':
      return [
        { label: 'Startup name', filled: hasText(startup?.name) },
        { label: 'One-line description', filled: hasText(startup?.description) },
        { label: 'Sector', filled: hasText(startup?.sector) },
        { label: 'Stage', filled: hasText(startup?.stage) },
        { label: 'Location', filled: hasText(startup?.location) },
        { label: 'Business model', filled: hasText(startup?.business_model) },
        { label: 'Traction summary', filled: hasText(startup?.traction_summary) },
        { label: 'Skills', filled: hasItems(startup?.skills) },
      ];
    case 'talent':
      return [
        { label: 'Headline', filled: hasText(talentProfile?.headline) },
        { label: 'Sector', filled: hasText(ecosystemProfile?.sector) },
        { label: 'Preferred stages', filled: hasItems(ecosystemProfile?.stages) },
        { label: 'Skills', filled: hasItems(ecosystemProfile?.skills) },
        { label: 'Location', filled: hasText(ecosystemProfile?.location) },
        { label: 'Summary', filled: hasText(ecosystemProfile?.summary) },
        { label: 'Experience', filled: hasItems(talentProfile?.experience) },
        { label: 'Education', filled: hasItems(talentProfile?.education) },
      ];
    case 'mentor':
      return [
        { label: 'Sector', filled: hasText(ecosystemProfile?.sector) },
        { label: 'Preferred stages', filled: hasItems(ecosystemProfile?.stages) },
        { label: 'Skills', filled: hasItems(ecosystemProfile?.skills) },
        { label: 'Location', filled: hasText(ecosystemProfile?.location) },
        { label: 'Summary', filled: hasText(ecosystemProfile?.summary) },
        { label: 'Availability', filled: hasText(ecosystemProfile?.availability) },
      ];
    case 'investor':
      return [
        { label: 'Sector', filled: hasText(ecosystemProfile?.sector) },
        { label: 'Preferred stages', filled: hasItems(ecosystemProfile?.stages) },
        { label: 'Skills', filled: hasItems(ecosystemProfile?.skills) },
        { label: 'Location', filled: hasText(ecosystemProfile?.location) },
        { label: 'Summary', filled: hasText(ecosystemProfile?.summary) },
        {
          label: 'Ticket range',
          filled:
            ecosystemProfile?.ticket_min != null || ecosystemProfile?.ticket_max != null,
        },
      ];
    case 'admin':
      return [
        { label: 'Full name', filled: hasText(user?.fullName) },
        { label: 'Email address', filled: hasText(user?.email) },
        { label: 'Verified email', filled: user?.emailVerified !== false && Boolean(user?.email) },
      ];
  }
}

export function computeProfileCompletion(
  input: ProfileCompletionInput
): ProfileCompletionResult {
  const checks = getChecksForRole(input);
  const reviewChecklist: ProfileCompletionCheck[] =
    input.role === 'founder'
      ? [
          { label: 'Startup name', filled: hasText(input.startup?.name) },
          { label: 'One-line description', filled: hasText(input.startup?.description) },
          { label: 'Sector', filled: hasText(input.startup?.sector) },
          { label: 'Stage', filled: hasText(input.startup?.stage) },
          { label: 'Hub location', filled: hasText(input.startup?.location) },
          { label: 'Business model', filled: hasText(input.startup?.business_model) },
          { label: 'Traction summary', filled: hasText(input.startup?.traction_summary) },
          { label: 'Website or product link', filled: hasText(input.productLink) },
        ]
      : checks;

  if (checks.length === 0) {
    return { percent: 0, missing: [], checks: [], reviewChecklist };
  }

  const filledCount = checks.filter((item) => item.filled).length;
  const missing = checks.filter((item) => !item.filled).map((item) => item.label);
  const percent = Math.round((filledCount / checks.length) * 100);

  return { percent, missing, checks, reviewChecklist };
}
