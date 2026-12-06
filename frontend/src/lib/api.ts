/**
 * Unified API Client for FastAPI backend (/api/v1).
 * Handles base URLs, token injection, response parsing, and error normalization.
 */

const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';
const API_BASE = RAW_API_URL.replace(/\/+$/, '') + '/api/v1';
export const API_BASE_URL = API_BASE;

export class ApiError extends Error {
  status: number;
  detail: string;
  fieldErrors?: Record<string, string>;
  code?: string;
  data?: Record<string, unknown>;

  constructor(
    status: number,
    detail: string,
    fieldErrors?: Record<string, string>,
    code?: string,
    data?: Record<string, unknown>
  ) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.fieldErrors = fieldErrors;
    this.code = code;
    this.data = data;
  }
}

export const AUTH_EXPIRED_EVENT = 'carnet:auth-expired';

export interface RequestOptions extends RequestInit {
  token?: string | null;
  skipAuthRedirect?: boolean;
}

export function formatValidationMessage(msg: string, field: string): string {
  // If the message starts with "Value error, ", strip it
  let cleanMsg = msg.replace(/^Value error,\s*/i, '');
  // If cleanMsg already describes the field nicely or is a full sentence, format to sentence case
  if (!cleanMsg) {
    cleanMsg = 'Invalid field';
  }

  if (field && !cleanMsg.toLowerCase().includes(field.toLowerCase())) {
    // Human readable field name: snake_case to words
    const humanField = field.replace(/_/g, ' ');
    cleanMsg = `${humanField.charAt(0).toUpperCase() + humanField.slice(1)}: ${cleanMsg}`;
  }

  // Ensure sentence case and trailing period
  cleanMsg = cleanMsg.charAt(0).toUpperCase() + cleanMsg.slice(1);
  if (!cleanMsg.endsWith('.')) {
    cleanMsg += '.';
  }
  return cleanMsg;
}

function parseFastApiDetail(data: unknown): {
  message: string;
  fieldErrors?: Record<string, string>;
  code?: string;
  detailData?: Record<string, unknown>;
} {
  if (!data || typeof data !== 'object') {
    return { message: 'An unexpected error occurred.' };
  }

  const payload = data as { detail?: unknown; message?: unknown };

  if (typeof payload.detail === 'string') {
    return { message: payload.detail };
  }

  if (payload.detail && typeof payload.detail === 'object' && !Array.isArray(payload.detail)) {
    const obj = payload.detail as Record<string, unknown>;
    const message =
      typeof obj.message === 'string' ? obj.message : 'An unexpected error occurred.';
    const code = typeof obj.code === 'string' ? obj.code : undefined;
    return { message, code, detailData: obj };
  }

  if (typeof payload.message === 'string') {
    return { message: payload.message };
  }

  // Handle 422 validation detail array: [{ loc: ["body", "password"], msg: "..." }]
  if (Array.isArray(payload.detail)) {
    const fieldErrors: Record<string, string> = {};
    const messages: string[] = [];

    for (const item of payload.detail) {
      if (item && typeof item === 'object') {
        const entry = item as { loc?: unknown[]; msg?: string };
        const rawMsg = entry.msg || 'Invalid field';
        const field = Array.isArray(entry.loc) ? String(entry.loc[entry.loc.length - 1]) : '';
        const formattedMsg = formatValidationMessage(rawMsg, field);
        if (field) {
          fieldErrors[field] = formattedMsg;
        }
        messages.push(formattedMsg);
      }
    }

    return {
      message: messages.length > 0 ? messages.join(' ') : 'Validation error occurred.',
      fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    };
  }

  return { message: 'An unexpected error occurred.' };
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { token, skipAuthRedirect = false, headers: customHeaders, body, ...rest } = options;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let finalBody: BodyInit | undefined = undefined;
  if (body !== undefined) {
    if (
      typeof body === 'string' ||
      body instanceof FormData ||
      body instanceof Blob ||
      body instanceof ArrayBuffer ||
      (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(body))
    ) {
      finalBody = body as BodyInit;
    } else {
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
      finalBody = JSON.stringify(body);
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers,
      body: finalBody,
    });
  } catch {
    throw new ApiError(0, 'Unable to connect to the server. Please check your internet connection.');
  }

  if (!res.ok) {
    let errorDetail = 'Request failed.';
    let fieldErrors: Record<string, string> | undefined;
    let errorCode: string | undefined;
    let detailData: Record<string, unknown> | undefined;

    try {
      const errJson = await res.json();
      const parsed = parseFastApiDetail(errJson);
      errorDetail = parsed.message;
      fieldErrors = parsed.fieldErrors;
      errorCode = parsed.code;
      detailData = parsed.detailData;
    } catch {
      errorDetail = res.statusText || `Request failed with status ${res.status}`;
    }

    // Trigger auth session expiration on 401 only if request carried an Authorization header,
    // unless specifically opted out (such as /auth/login)
    const hasAuthHeader = Boolean(headers['Authorization'] || headers['authorization']);
    if (res.status === 401 && hasAuthHeader && !skipAuthRedirect && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }

    throw new ApiError(res.status, errorDetail, fieldErrors, errorCode, detailData);
  }

  // 204 No Content
  if (res.status === 204) {
    return null as T;
  }

  const text = await res.text();
  if (!text) {
    return null as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export const api = {
  get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return request<T>(endpoint, { ...options, method: 'GET' });
  },
  post<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(endpoint, { ...options, method: 'POST', body: body as BodyInit });
  },
  put<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(endpoint, { ...options, method: 'PUT', body: body as BodyInit });
  },
  patch<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(endpoint, { ...options, method: 'PATCH', body: body as BodyInit });
  },
  delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return request<T>(endpoint, { ...options, method: 'DELETE' });
  },
};
