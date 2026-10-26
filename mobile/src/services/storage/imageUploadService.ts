import { Platform } from 'react-native';

const FALLBACK_CDN_URL = 'https://pub-58c15ad5adaf4bdb8b12de6db6249645.r2.dev';

export interface ImageMetadata {
  extension: string;
  contentType: string;
  filename: string;
}

/**
 * Resolves any storage key or URL into a fully qualified CDN / media URL.
 * Supports avatars, lost & found photos, and future post attachments.
 */
export function resolveMediaUrl(urlOrKey?: string | null): string | null {
  if (!urlOrKey || typeof urlOrKey !== 'string') {
    return null;
  }

  const trimmed = urlOrKey.trim();
  if (!trimmed) {
    return null;
  }

  // Already a complete HTTP/HTTPS or local filesystem URI
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Relative storage key: strip any leading slashes and prepend CDN base
  const cleanKey = trimmed.replace(/^\/+/, '');
  const cdnBase = (process.env.EXPO_PUBLIC_CDN_URL || FALLBACK_CDN_URL).replace(/\/+$/, '');
  return `${cdnBase}/${cleanKey}`;
}

/**
 * Extracts clean extension, MIME type, and generated filename from a local image URI.
 */
export function detectImageMetadata(
  localUri: string,
  customMime?: string,
  customExt?: string
): ImageMetadata {
  let cleanContentType = customMime || 'image/jpeg';
  const lower = localUri.toLowerCase();

  if (lower.endsWith('.png') || cleanContentType.includes('png')) {
    cleanContentType = 'image/png';
  } else if (lower.endsWith('.webp') || cleanContentType.includes('webp')) {
    cleanContentType = 'image/webp';
  } else if (lower.endsWith('.heic') || lower.endsWith('.heif') || cleanContentType.includes('heic') || cleanContentType.includes('heif')) {
    cleanContentType = 'image/heic';
  } else if (lower.endsWith('.gif') || cleanContentType.includes('gif')) {
    cleanContentType = 'image/gif';
  } else {
    cleanContentType = 'image/jpeg';
  }

  let ext = customExt || 'jpg';
  if (cleanContentType.includes('png')) ext = 'png';
  else if (cleanContentType.includes('webp')) ext = 'webp';
  else if (cleanContentType.includes('heic') || cleanContentType.includes('heif')) ext = 'heic';
  else if (cleanContentType.includes('gif')) ext = 'gif';
  else ext = 'jpg';

  const filename = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  return {
    extension: ext,
    contentType: cleanContentType,
    filename,
  };
}

/**
 * Streams image file directly to Cloudflare R2 presigned PUT URL.
 *
 * Architecture Notes:
 * 1. Mobile (iOS / Android): Uses React Native's native XMLHttpRequest file bridge
 *    with { uri, type, name }, directly streaming from native disk without base64
 *    memory overhead and completely avoiding WinterCG / Hermes FormData incompatibilities
 *    ("Unsupported FormDataPart implementation").
 * 2. Web: Uses standard Fetch API with binary Blob.
 */
export async function uploadToPresignedUrl(
  uploadUrl: string,
  localUri: string,
  contentType: string,
  filename: string
): Promise<void> {
  if (Platform.OS === 'web') {
    const res = await fetch(localUri);
    const blob = await res.blob();

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: blob,
    });

    if (!putRes.ok) {
      throw new Error(`Storage upload failed with HTTP status ${putRes.status}`);
    }
    return;
  }

  // React Native Native Platform (iOS / Android)
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed with HTTP status ${xhr.status}`));
      }
    };

    xhr.onerror = (e) => {
      console.error('[imageUploadService] XHR upload error:', e);
      reject(new Error('Network error uploading image to storage'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Image upload timed out. Please check your connection.'));
    };

    xhr.timeout = 60000; // 60s timeout for large images

    // React Native's RCTNetworking bridge streams this directly from file path
    xhr.send({
      uri: localUri,
      type: contentType,
      name: filename,
    } as any);
  });
}

