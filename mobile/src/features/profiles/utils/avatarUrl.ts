/**
 * Utility for resolving avatar image URLs
 * Handles full URLs, relative Cloudflare R2 storage keys, and local file URIs.
 */

const FALLBACK_CDN_URL = 'https://pub-58c15ad5adaf4bdb8b12de6db6249645.r2.dev';

export function resolveAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl || typeof avatarUrl !== 'string') {
    return null;
  }

  const trimmed = avatarUrl.trim();
  if (!trimmed) {
    return null;
  }

  // Already a complete HTTP/HTTPS or local filesystem URI
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }

  // Relative storage key: strip any leading slashes and prepend CDN base
  const cleanKey = trimmed.replace(/^\/+/, '');
  const cdnBase = (process.env.EXPO_PUBLIC_CDN_URL || FALLBACK_CDN_URL).replace(/\/+$/, '');
  return `${cdnBase}/${cleanKey}`;
}

