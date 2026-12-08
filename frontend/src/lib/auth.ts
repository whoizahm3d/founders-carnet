import { api } from '@/lib/api';
import type {
  User,
  UserRole,
  LoginCredentials,
  RegisterData,
  BackendTokenResponse,
  BackendUserRead,
} from '@/types/auth';

const TOKEN_KEY = 'carnet_token';
const USER_KEY = 'carnet_user';
const REMEMBER_KEY = 'carnet_remember';
const AUTH_METHOD_KEY = 'carnet_auth_method';

export type AuthMethod = 'password' | 'oauth';

export function getAuthMethod(): AuthMethod {
  if (typeof window === 'undefined') return 'password';
  try {
    return window.sessionStorage.getItem(AUTH_METHOD_KEY) === 'oauth' ? 'oauth' : 'password';
  } catch {
    return 'password';
  }
}

export function setAuthMethod(method: AuthMethod): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(AUTH_METHOD_KEY, method);
  } catch {
    /* storage unavailable */
  }
}

export interface AuthResponse {
  token: string;
  user: User;
}

const isBrowser = () => typeof window !== 'undefined';

/**
 * Session storage abstraction supporting Remember me:
 * - When Remember me is checked: writes to localStorage.
 * - When Remember me is unchecked: writes to sessionStorage.
 * - Reads check localStorage first, then sessionStorage.
 * - clear() removes tokens from both storages.
 */
export const authStorage = {
  isRemembered(): boolean {
    if (!isBrowser()) return false;
    try {
      return window.localStorage.getItem(REMEMBER_KEY) === 'true';
    } catch {
      return false;
    }
  },
  getToken(): string | null {
    if (!isBrowser()) return null;
    try {
      return window.localStorage.getItem(TOKEN_KEY) || window.sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  getUser(): User | null {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(USER_KEY) || window.sessionStorage.getItem(USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return {
        id: typeof parsed.id === 'number' ? parsed.id : parseInt(String(parsed.id), 10) || 1,
        email: parsed.email || '',
        role: parsed.role as UserRole,
        fullName: parsed.fullName || parsed.full_name || '',
        emailVerified:
          typeof parsed.emailVerified === 'boolean'
            ? parsed.emailVerified
            : typeof parsed.email_verified === 'boolean'
              ? parsed.email_verified
              : true,
        hasPhoto:
          typeof parsed.hasPhoto === 'boolean'
            ? parsed.hasPhoto
            : typeof parsed.has_photo === 'boolean'
              ? parsed.has_photo
              : false,
        photoUrl: parsed.photoUrl ?? parsed.photo_url ?? null,
        onboardingSeenAt:
          parsed.onboardingSeenAt !== undefined
            ? parsed.onboardingSeenAt
            : (parsed.onboarding_seen_at ?? null),
        tourCompletedAt:
          parsed.tourCompletedAt !== undefined
            ? parsed.tourCompletedAt
            : (parsed.tour_completed_at ?? null),
      };
    } catch {
      return null;
    }
  },
  setSession(token: string, user: User, rememberMe: boolean): void {
    if (!isBrowser()) return;
    try {
      if (rememberMe) {
        window.localStorage.setItem(TOKEN_KEY, token);
        window.localStorage.setItem(USER_KEY, JSON.stringify(user));
        window.localStorage.setItem(REMEMBER_KEY, 'true');
        window.sessionStorage.removeItem(TOKEN_KEY);
        window.sessionStorage.removeItem(USER_KEY);
      } else {
        window.sessionStorage.setItem(TOKEN_KEY, token);
        window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
        window.localStorage.removeItem(TOKEN_KEY);
        window.localStorage.removeItem(USER_KEY);
        window.localStorage.removeItem(REMEMBER_KEY);
      }
    } catch {
      /* storage quota or access restriction */
    }
  },
  clear(): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
      window.localStorage.removeItem(REMEMBER_KEY);
      window.localStorage.removeItem('carnet_oauth_pending');
      window.sessionStorage.removeItem(TOKEN_KEY);
      window.sessionStorage.removeItem(USER_KEY);
      window.sessionStorage.removeItem('carnet_oauth_pending');
      window.sessionStorage.removeItem(AUTH_METHOD_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

export function mapBackendUser(backendUser: BackendUserRead): User {
  return {
    id: typeof backendUser.id === 'number' ? backendUser.id : parseInt(String(backendUser.id), 10) || 1,
    email: backendUser.email,
    role: backendUser.role as UserRole,
    fullName: backendUser.full_name,
    emailVerified: backendUser.email_verified ?? true,
    hasPhoto: backendUser.has_photo ?? false,
    photoUrl: backendUser.photo_url ?? null,
    onboardingSeenAt: backendUser.onboarding_seen_at ?? null,
    tourCompletedAt: backendUser.tour_completed_at ?? null,
  };
}

export async function loginApi(credentials: LoginCredentials): Promise<AuthResponse> {
  // Step 1: Obtain bearer token (skip global 401 redirect so form can display error)
  const tokenRes = await api.post<BackendTokenResponse>(
    '/auth/login',
    {
      email: credentials.email,
      password: credentials.password,
    },
    { skipAuthRedirect: true }
  );

  // Step 2: Fetch current user profile using the issued token
  const userRes = await api.get<BackendUserRead>('/users/me', {
    token: tokenRes.access_token,
    skipAuthRedirect: true,
  });

  const user = mapBackendUser(userRes);
  setAuthMethod('password');
  authStorage.setSession(tokenRes.access_token, user, !!credentials.rememberMe);

  return {
    token: tokenRes.access_token,
    user,
  };
}

export async function restoreAccountApi(params: {
  restoreToken?: string;
  email?: string;
  password?: string;
  rememberMe?: boolean;
  authMethod?: AuthMethod;
}): Promise<AuthResponse> {
  const res = await api.post<{ access_token: string; user: BackendUserRead }>(
    '/auth/restore',
    {
      restore_token: params.restoreToken,
      email: params.email,
      password: params.password,
    },
    { skipAuthRedirect: true }
  );
  const user = mapBackendUser(res.user);
  setAuthMethod(params.authMethod ?? 'password');
  authStorage.setSession(res.access_token, user, !!params.rememberMe);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('carnet:auth-updated'));
  }
  return {
    token: res.access_token,
    user,
  };
}

export async function registerApi(data: RegisterData): Promise<AuthResponse> {
  // Step 1: Register user with role, full name, and explicit consent
  await api.post<BackendUserRead>(`/auth/register/${data.role}`, {
    email: data.email,
    password: data.password,
    full_name: data.fullName.trim(),
    consent_accepted: data.agreedToTerms,
  });

  // Step 2: Authenticate newly created user
  try {
    return await loginApi({
      email: data.email,
      password: data.password,
      rememberMe: true,
    });
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : 'Invalid credentials';
    throw new Error(`Account created successfully, but automatic sign-in failed: ${reason}. Please sign in.`);
  }
}

export async function logoutApi(): Promise<void> {
  const token = authStorage.getToken();
  try {
    if (token) {
      await api.post('/auth/logout', undefined, { token });
    }
  } catch {
    /* Ignore network or 401 errors during logout */
  } finally {
    authStorage.clear();
  }
}

export async function forgotPasswordApi(email: string): Promise<string> {
  const res = await api.post<{ message: string }>(
    '/auth/forgot-password',
    { email },
    { skipAuthRedirect: true }
  );
  return res.message;
}

export async function resetPasswordApi(token: string, newPassword: string): Promise<void> {
  await api.post<void>(
    '/auth/reset-password',
    { token, new_password: newPassword },
    { skipAuthRedirect: true }
  );
}

export async function resetPasswordByCodeApi(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  await api.post<void>(
    '/auth/reset-password/code',
    { email: email.trim(), code: code.trim(), new_password: newPassword },
    { skipAuthRedirect: true }
  );
}

export async function verifyEmailApi(token: string): Promise<void> {
  await api.post<void>(
    '/auth/verify-email',
    { token },
    { skipAuthRedirect: true }
  );
  const currentUser = authStorage.getUser();
  const currentToken = authStorage.getToken();
  if (currentUser && currentToken) {
    authStorage.setSession(
      currentToken,
      { ...currentUser, emailVerified: true },
      authStorage.isRemembered()
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
}

export async function verifyEmailCodeApi(code: string): Promise<void> {
  const token = authStorage.getToken();
  await api.post<void>(
    '/auth/verify-email/code',
    { code: code.trim() },
    { token, skipAuthRedirect: true }
  );
  const currentUser = authStorage.getUser();
  if (currentUser && token) {
    authStorage.setSession(
      token,
      { ...currentUser, emailVerified: true },
      authStorage.isRemembered()
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
}

export async function resendVerificationCodeApi(): Promise<string> {
  const token = authStorage.getToken();
  const res = await api.post<{ message: string } | null>(
    '/auth/verify-email/code/resend',
    undefined,
    { token, skipAuthRedirect: true }
  );
  if (res === null) {
    const currentUser = authStorage.getUser();
    if (currentUser && token) {
      authStorage.setSession(
        token,
        { ...currentUser, emailVerified: true },
        authStorage.isRemembered()
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
      }
    }
    return '';
  }
  return res.message || 'Verification email sent.';
}

export async function resendVerificationApi(): Promise<string> {
  const token = authStorage.getToken();
  const res = await api.post<{ message: string } | null>(
    '/auth/resend-verification',
    undefined,
    { token, skipAuthRedirect: true }
  );
  if (res === null) {
    const currentUser = authStorage.getUser();
    if (currentUser && token) {
      authStorage.setSession(
        token,
        { ...currentUser, emailVerified: true },
        authStorage.isRemembered()
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
      }
    }
    return '';
  }
  return res.message || 'Verification email sent.';
}

export async function updateProfileNameApi(fullName: string): Promise<User> {
  const token = authStorage.getToken();
  const updated = await api.patch<BackendUserRead>(
    '/users/me',
    { full_name: fullName.trim() },
    { token, skipAuthRedirect: true }
  );
  const mapped = mapBackendUser(updated);
  if (token) {
    authStorage.setSession(token, mapped, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
  return mapped;
}

export type OnboardingEvent = 'seen' | 'tour_completed' | 'tour_dismissed';

export async function recordOnboardingEventApi(event: OnboardingEvent): Promise<User> {
  const token = authStorage.getToken();
  const updated = await api.post<BackendUserRead>(
    '/users/me/onboarding',
    { event },
    { token, skipAuthRedirect: true }
  );
  const mapped = mapBackendUser(updated);
  if (token) {
    authStorage.setSession(token, mapped, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
  return mapped;
}

export async function resetOnboardingTourApi(): Promise<User> {
  const token = authStorage.getToken();
  const updated = await api.post<BackendUserRead>(
    '/users/me/onboarding/reset',
    {},
    { token, skipAuthRedirect: true }
  );
  const mapped = mapBackendUser(updated);
  if (token) {
    authStorage.setSession(token, mapped, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
  return mapped;
}

export async function uploadProfilePhotoApi(file: File): Promise<User> {
  const token = authStorage.getToken();
  const updated = await api.post<BackendUserRead>(
    '/users/me/photo',
    file,
    {
      token,
      headers: {
        'Content-Type': file.type,
      },
      skipAuthRedirect: true,
    }
  );
  const mapped = mapBackendUser(updated);
  if (token) {
    authStorage.setSession(token, mapped, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
      window.dispatchEvent(new CustomEvent('carnet:photo-updated'));
    }
  }
  return mapped;
}

export async function deleteProfilePhotoApi(): Promise<User | null> {
  const token = authStorage.getToken();
  await api.delete('/users/me/photo', { token, skipAuthRedirect: true });
  const current = authStorage.getUser();
  if (current && token) {
    const updated: User = {
      ...current,
      hasPhoto: false,
      photoUrl: null,
    };
    authStorage.setSession(token, updated, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
      window.dispatchEvent(new CustomEvent('carnet:photo-updated'));
    }
    return updated;
  }
  return null;
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string
): Promise<string> {
  const token = authStorage.getToken();
  const res = await api.post<BackendTokenResponse>(
    '/auth/change-password',
    {
      current_password: currentPassword,
      new_password: newPassword,
    },
    { token, skipAuthRedirect: true }
  );
  const currentUser = authStorage.getUser();
  if (currentUser && res.access_token) {
    authStorage.setSession(res.access_token, currentUser, authStorage.isRemembered());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
    }
  }
  return res.access_token;
}

export interface DeletionRequestResponse {
  requested_at: string;
  deletion_scheduled_for: string;
  account_disabled: boolean;
}

export async function requestAccountDeletionApi(): Promise<DeletionRequestResponse> {
  const token = authStorage.getToken();
  const res = await api.post<DeletionRequestResponse>(
    '/users/me/deletion-request',
    undefined,
    { token, skipAuthRedirect: true }
  );
  authStorage.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('carnet:auth-updated'));
  }
  return res;
}
