import { ENV } from '@/config/env';
import { tokenStorage } from '@/services/api/tokenStorage';
import { ApiError, ApiResponse, RequestOptions } from '@/services/api/types';

const DEFAULT_TIMEOUT_MS = 15_000;

// Module‑scoped state
let baseUrl: string = ENV.API_BASE_URL.replace(/\/+$/, '');

type UnauthorizedListener = (failedToken?: string | null) => void;
let unauthorizedListener: UnauthorizedListener | null = null;

/**
 * Registers a global callback when a 401 Unauthorized response is received.
 */
export function setUnauthorizedHandler(handler: UnauthorizedListener | null): void {
  unauthorizedListener = handler;
}

/**
 * Patterns matching database drivers, internal runtimes, stack traces, and filesystem paths.
 */
const SENSITIVE_ERROR_PATTERNS = [
  /sql/i,
  /pgx/i,
  /postgres/i,
  /pq:/i,
  /syntax error/i,
  /foreign key/i,
  /unique constraint/i,
  /deadlock/i,
  /context deadline/i,
  /timeout:/i,
  /panic/i,
  /nil dereference/i,
  /stack trace/i,
  /goroutine/i,
  /database/i,
  /relation "[^"]+"/i,
  /[a-z0-9_]+\.[a-z0-9_]+\(/i,
  /[\\/](?:cmd|internal|pkg|app|usr|var|Users)[\\/]/i,
];

function isSensitiveMessage(msg?: string): boolean {
  if (!msg) return false;
  return SENSITIVE_ERROR_PATTERNS.some((pattern) => pattern.test(msg));
}

function sanitizeErrorMessage(status: number, rawMessage?: string): string {
  // 1. All 5xx server-side errors must ALWAYS show a generic safe message
  if (status >= 500) {
    return 'An unexpected server error occurred. Please try again later.';
  }

  // 2. Specific HTTP status mappings
  if (status === 401) {
    return 'Session expired or invalid. Please log in again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return 'The requested resource was not found.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }

  // 3. User-safe 4xx client errors (strip if sensitive keywords found)
  if (rawMessage) {
    const trimmed = rawMessage.trim();
    if (trimmed && !isSensitiveMessage(trimmed)) {
      return trimmed;
    }
  }

  return 'Request could not be processed. Please check your input and try again.';
}

/**
 * Updates base URL dynamically if needed.
 */
export function setBaseUrl(url: string): void {
  baseUrl = url.replace(/\/+$/, '');
}

/**
 * Core request dispatcher.
 */
export async function request<T = any>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    params,
    requiresAuth = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipUnauthorizedHandler = false,
    signal: externalSignal,
    headers: customHeaders = {},
    ...fetchOptions
  } = options;

  // 1. Build query parameters
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  let url = `${baseUrl}/${cleanEndpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  // 2. Prepare headers
  const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  } else if (isFormData) {
    delete headers['Content-Type'];
  }

  // 3. Inject Bearer token if needed (preserve explicit Authorization header if provided)
  let requestAuthToken: string | null = null;
  if (requiresAuth) {
    const existingAuthHeader = headers['Authorization'] || headers['authorization'];
    if (existingAuthHeader && existingAuthHeader.startsWith('Bearer ')) {
      requestAuthToken = existingAuthHeader.slice('Bearer '.length).trim();
    } else {
      let token: string | null = null;
      try {
        token = await tokenStorage.getSessionToken();
      } catch {
        token = null;
      }
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        requestAuthToken = token;
      }
    }
  }

  // 4. Attach AbortController timeout when no external signal is provided (or combine with external signal)
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let didTimeout = false;
  let requestSignal: AbortSignal | undefined = externalSignal ?? undefined;
  let cleanupExternalAbort: (() => void) | undefined;

  if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
    if (!externalSignal) {
      const controller = new AbortController();
      requestSignal = controller.signal;
      timeoutId = setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, timeoutMs);
    } else if (!externalSignal.aborted) {
      const controller = new AbortController();
      requestSignal = controller.signal;
      const onExternalAbort = () => controller.abort();
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      cleanupExternalAbort = () => {
        externalSignal.removeEventListener('abort', onExternalAbort);
      };
      timeoutId = setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, timeoutMs);
    }
  }

  // 5. Execute fetch
  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: requestSignal,
    });

    // 6. Parse response body
    let rawData: any = null;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      rawData = await response.json();
    } else {
      const text = await response.text();
      rawData = text ? { message: text } : {};
    }

    // 7. Handle HTTP errors
    if (!response.ok) {
      if (response.status === 401 && requiresAuth && !skipUnauthorizedHandler) {
        unauthorizedListener?.(requestAuthToken);
      }

      const errorData = rawData as any;
      const rawErrorMsg = errorData?.error || errorData?.message;

      // Diagnostic logging in development mode only (never displayed to user)
      if (__DEV__) {
        console.warn(`[ApiClient HTTP Error ${response.status}] ${url}:`, {
          rawError: rawErrorMsg,
          body: errorData,
        });
      }

      let userFacingMessage = sanitizeErrorMessage(response.status, rawErrorMsg);

      // Handle validation errors without leaking internal struct or database details
      if (
        Array.isArray(errorData?.validation_errors) &&
        errorData.validation_errors.length > 0
      ) {
        const safeValidationMsgs = errorData.validation_errors
          .map((ve: any) => {
            const msg = ve.message || `${ve.field || 'Field'} is invalid`;
            return isSensitiveMessage(msg) ? 'Invalid input format' : msg;
          })
          .filter(Boolean);

        if (safeValidationMsgs.length > 0) {
          userFacingMessage = safeValidationMsgs.join(', ');
        }
      }

      throw new ApiError(userFacingMessage, response.status, errorData);
    }

    // 8. Unwrap standard Go backend envelope
    const payload =
      rawData && typeof rawData === 'object' && 'data' in rawData && rawData.data !== undefined
        ? rawData.data
        : rawData;

    return {
      data: payload as T,
      status: response.status,
    };
  } catch (error: any) {
    if (error instanceof ApiError || error?._isApiError) {
      throw error;
    }

    if (__DEV__) {
      console.warn(`[ApiClient Network Error] Failed to reach: ${url}`, error?.message);
    }

    let userMessage =
      'Unable to connect to server. Please check your internet connection and try again.';
    if (didTimeout || (error?.name === 'AbortError' && !externalSignal?.aborted)) {
      userMessage = 'Connection timed out. Please try again.';
    } else if (error?.name === 'AbortError') {
      userMessage = 'Request was cancelled.';
    }

    throw new ApiError(userMessage, 0);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    cleanupExternalAbort?.();
  }
}

// Convenience HTTP methods (using `del` internally because `delete` is a reserved JavaScript keyword)
export function get<T = any>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
  return request<T>(endpoint, { ...options, method: 'GET' });
}

export function post<T = any>(
  endpoint: string,
  body?: any,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  return request<T>(endpoint, {
    ...options,
    method: 'POST',
    body: isFormData ? body : (body !== undefined ? JSON.stringify(body) : undefined),
  });
}

export function put<T = any>(
  endpoint: string,
  body?: any,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    ...options,
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function patch<T = any>(
  endpoint: string,
  body?: any,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    ...options,
    method: 'PATCH',
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function del<T = any>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
  return request<T>(endpoint, { ...options, method: 'DELETE' });
}

// Public API object
export const apiClient = {
  setBaseUrl,
  setUnauthorizedHandler,
  request,
  get,
  post,
  put,
  patch,
  delete: del,
  del,
};

export default apiClient;