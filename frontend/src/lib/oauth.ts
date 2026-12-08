import { api, ApiError } from '@/lib/api';
import { getRoleDisplayLabel } from '@/lib/roles';
import { authStorage, mapBackendUser, setAuthMethod } from '@/lib/auth';
import type { BackendUserRead, User } from '@/types/auth';

export type OAuthProvider = 'google' | 'github' | 'linkedin';
export type OAuthRole = 'founder' | 'talent' | 'mentor' | 'investor';

export const OAUTH_PENDING_KEY = 'carnet_oauth_pending';
export const AUTH_UPDATED_EVENT = 'carnet:auth-updated';

interface PendingOAuthSession {
  provider: OAuthProvider;
  role: OAuthRole;
  state: string;
  remember: boolean;
}

export interface StartOAuthOptions {
  remember?: boolean;
}

interface OAuthStateResponse {
  state: string;
  expires_at: string;
}

interface BackendAuthSessionResponse {
  access_token: string;
  token_type: string;
  user?: BackendUserRead;
}

const PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  github: 'GitHub',
  linkedin: 'LinkedIn',
};

function getProviderConfig(provider: OAuthProvider): {
  clientId: string | undefined;
  redirectUri: string | undefined;
  authUrl: string;
  scope: string;
  label: string;
} {
  switch (provider) {
    case 'google':
      return {
        clientId: process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,
        redirectUri: process.env.NEXT_PUBLIC_GOOGLE_OAUTH_REDIRECT_URI,
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        scope: 'openid email profile',
        label: PROVIDER_LABELS.google,
      };
    case 'github':
      return {
        clientId: process.env.NEXT_PUBLIC_GITHUB_OAUTH_CLIENT_ID,
        redirectUri: process.env.NEXT_PUBLIC_GITHUB_OAUTH_REDIRECT_URI,
        authUrl: 'https://github.com/login/oauth/authorize',
        scope: 'read:user user:email',
        label: PROVIDER_LABELS.github,
      };
    case 'linkedin':
      return {
        clientId: process.env.NEXT_PUBLIC_LINKEDIN_OAUTH_CLIENT_ID,
        redirectUri: process.env.NEXT_PUBLIC_LINKEDIN_OAUTH_REDIRECT_URI,
        authUrl: 'https://www.linkedin.com/oauth/v2/authorization',
        scope: 'openid profile email',
        label: PROVIDER_LABELS.linkedin,
      };
  }
}

export async function startOAuthSignIn(
  provider: OAuthProvider,
  role: OAuthRole,
  options?: StartOAuthOptions
): Promise<void> {
  const config = getProviderConfig(provider);
  if (!config.clientId || !config.redirectUri) {
    throw new Error(`${config.label} sign-in is not set up yet.`);
  }

  const stateRes = await api.get<OAuthStateResponse>(`/auth/${provider}/state`, {
    skipAuthRedirect: true,
  });

  const pending: PendingOAuthSession = {
    provider,
    role,
    state: stateRes.state,
    remember: Boolean(options?.remember),
  };

  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(pending));
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state: stateRes.state,
    scope: config.scope,
  });

  if (provider === 'google' || provider === 'github') {
    params.set('prompt', 'select_account');
  }

  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `${config.authUrl}?${params.toString()}`;
}

export async function completeOAuthSignIn(
  provider: OAuthProvider,
  code: string,
  returnedState: string
): Promise<User> {
  let rawPending: string | null = null;
  if (typeof window !== 'undefined') {
    rawPending = window.sessionStorage.getItem(OAUTH_PENDING_KEY);
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
  }

  if (!rawPending || !returnedState) {
    throw new Error('Sign-in session expired. Please try again.');
  }

  let pending: Partial<PendingOAuthSession>;
  try {
    pending = JSON.parse(rawPending) as Partial<PendingOAuthSession>;
  } catch {
    throw new Error('Sign-in session expired. Please try again.');
  }

  if (
    pending.provider !== provider ||
    !pending.state ||
    pending.state !== returnedState ||
    !pending.role
  ) {
    throw new Error('Sign-in session expired. Please try again.');
  }

  const sessionRes = await api.post<BackendAuthSessionResponse>(
    `/auth/${provider}/${pending.role}`,
    {
      authorization_code: code,
      consent_accepted: true,
    },
    {
      headers: {
        'X-OAuth-State': pending.state,
      },
      skipAuthRedirect: true,
    }
  );

  const backendUser = sessionRes.user
    ? sessionRes.user
    : await api.get<BackendUserRead>('/users/me', {
        token: sessionRes.access_token,
        skipAuthRedirect: true,
      });

  const remember = typeof pending.remember === 'boolean' ? pending.remember : false;

  const user = mapBackendUser(backendUser);
  setAuthMethod('oauth');
  authStorage.setSession(sessionRes.access_token, user, remember);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_UPDATED_EVENT));
  }

  return user;
}

export function oauthErrorMessage(err: unknown, provider?: OAuthProvider): string {
  const label = provider ? PROVIDER_LABELS[provider] : 'Provider';

  if (err instanceof ApiError) {
    if (err.status === 503) {
      return `${label} sign-in is not available right now.`;
    }
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment and try again.';
    }
    if (err.status === 409) {
      if (err.code === 'account_exists' && typeof err.data?.role === 'string') {
        const existingRole = getRoleDisplayLabel(err.data.role);
        return `An account with this email already exists as ${existingRole}. Sign in instead, or register here with a different email.`;
      }
      return err.detail || 'Sign-in could not be completed. Please try again.';
    }
    if (err.status === 401) {
      return err.detail || 'Sign-in could not be completed. Please try again.';
    }
    if (err.status === 400) {
      return err.detail || 'Sign-in session expired. Please try again.';
    }
    if (err.status === 0) {
      return 'Could not reach the server. Check your connection and try again.';
    }
    return err.detail || 'Sign-in failed. Please try again.';
  }

  if (err instanceof Error) {
    return err.message;
  }

  return 'Sign-in failed. Please try again.';
}
