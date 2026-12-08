export type UserRole = 'founder' | 'talent' | 'mentor' | 'investor' | 'admin';

export interface User {
  id: number;
  email: string;
  role: UserRole;
  fullName: string;
  emailVerified: boolean;
  hasPhoto?: boolean;
  photoUrl?: string | null;
  onboardingSeenAt?: string | null;
  tourCompletedAt?: string | null;
}

export interface AuthSession {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterData {
  email: string;
  password: string;
  role: UserRole;
  fullName: string;
  agreedToTerms: boolean;
}

export interface BackendUserRead {
  id: number;
  email: string;
  full_name: string;
  role: string;
  email_verified?: boolean;
  has_photo?: boolean;
  photo_url?: string | null;
  onboarding_seen_at?: string | null;
  tour_completed_at?: string | null;
}

export interface BackendTokenResponse {
  access_token: string;
  token_type: string;
}
