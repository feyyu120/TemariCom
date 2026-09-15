/**
 * Environment configuration for TemariCom Mobile
 */

function normalizeApiUrl(rawUrl?: string): string {
  const isDev = __DEV__;
  const trimmed = rawUrl?.trim();

  // In production, reject non-HTTPS URLs and fail startup if missing
  if (!isDev) {
    if (!trimmed) {
      throw new Error(
        '[Security Error] EXPO_PUBLIC_API_URL is required in production builds. Startup aborted.'
      );
    }
    if (!trimmed.startsWith('https://')) {
      throw new Error(
        `[Security Error] Insecure HTTP URL rejected in production (${trimmed}). Production builds must use HTTPS to protect authentication credentials.`
      );
    }
  }

  // Development fallback
  let url = (trimmed || 'http://localhost:3000/api/v1').replace(/\/+$/, '');

  // Normalize /api/v1 path
  if (!url.includes('/api/v1')) {
    if (url.endsWith('/api')) {
      url = `${url}/v1`;
    } else {
      url = `${url}/api/v1`;
    }
  }

  return url;
}

export const ENV = {
  API_BASE_URL: normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL),
  IS_DEV: __DEV__,
} as const;

export default ENV;
