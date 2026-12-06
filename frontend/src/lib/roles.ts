import type { UserRole } from '@/types/auth';

const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  founder: 'Startup founder',
  talent: 'Job seeker',
  mentor: 'Mentor',
  investor: 'Investor',
  admin: 'Admin',
};

export function getRoleDisplayLabel(role: string | null | undefined): string {
  if (!role) return 'User';
  const normalized = role.trim().toLowerCase() as UserRole;
  return ROLE_DISPLAY_LABELS[normalized] ?? role.charAt(0).toUpperCase() + role.slice(1);
}
