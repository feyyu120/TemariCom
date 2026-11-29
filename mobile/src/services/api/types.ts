export interface ApiResponse<T = any> {
  data: T;
  status: number;
}

export interface ApiErrorResponse {
  error?: string;
  message?: string;
  details?: Record<string, string[]>;
  validation_errors?: { field: string; message: string }[];
}

export interface ApiError extends Error {
  status: number;
  data?: ApiErrorResponse;
  _isApiError: true;
}

// Functional constructor (No class keyword)
export interface ApiErrorConstructor {
  new (message: string, status: number, data?: ApiErrorResponse): ApiError;
  (message: string, status: number, data?: ApiErrorResponse): ApiError;
}

export const ApiError: ApiErrorConstructor = function (
  message: string,
  status: number,
  data?: ApiErrorResponse
): ApiError {
  const err = new Error(message) as ApiError;
  err.name = 'ApiError';
  err.status = status;
  err.data = data;
  err._isApiError = true;
  Object.setPrototypeOf(err, ApiError.prototype);
  return err;
} as any;

ApiError.prototype = Object.create(Error.prototype);
ApiError.prototype.name = 'ApiError';

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  requiresAuth?: boolean;
  timeoutMs?: number;
  skipUnauthorizedHandler?: boolean;
}
