import { LearningMaterial } from '../types';

export interface MaterialMediaPresentation {
  hasValidMediaUrl: boolean;
  hasValidThumbnailUrl: boolean;
  hasExternalUrl: boolean;
  hasAttachedFile: boolean;
  isNote: boolean;
  isVideo: boolean;
  isPdf: boolean;
  isPhoto: boolean;
  isImageMedia: boolean;
  imagePreviewUrl: string;
  badgeLabel: string;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|heic|heif)(\?.*)?$/i;

function isRenderableUri(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://')
  );
}

/**
 * Normalizes how a learning post should present media, icons, and labels so
 * posts without uploaded files render cleanly as Notes instead of empty media cards or PDFs.
 */
export function getMaterialMediaPresentation(
  material: LearningMaterial
): MaterialMediaPresentation {
  const trimmedMediaUrl = material.mediaUrl?.trim() || '';
  const trimmedThumbnailUrl = material.thumbnailUrl?.trim() || '';
  const trimmedExternalUrl = material.externalUrl?.trim() || '';
  const trimmedMediaKey = material.mediaKey?.trim() || '';

  const hasValidMediaUrl = isRenderableUri(trimmedMediaUrl);
  const hasValidThumbnailUrl = isRenderableUri(trimmedThumbnailUrl);
  const hasExternalUrl = isRenderableUri(trimmedExternalUrl);
  const hasAttachedFile = Boolean(
    hasValidMediaUrl || hasValidThumbnailUrl || hasExternalUrl || trimmedMediaKey
  );

  const isNote = !hasAttachedFile;
  const isVideo = hasAttachedFile && material.postType === 'video';
  const isPdf =
    hasAttachedFile &&
    (material.postType === 'pdf' || material.postType === 'document');

  const lowerUrl = trimmedMediaUrl.toLowerCase();
  const lowerName = (material.mediaName || '').toLowerCase();
  const lowerMime = (material.mediaType || '').toLowerCase();
  const looksLikeImage =
    material.postType === 'photo' ||
    lowerMime.startsWith('image/') ||
    IMAGE_EXT_REGEX.test(lowerUrl) ||
    IMAGE_EXT_REGEX.test(lowerName);

  const isPhoto = hasAttachedFile && !isVideo && !isPdf && looksLikeImage;
  const imagePreviewUrl = hasValidThumbnailUrl
    ? trimmedThumbnailUrl
    : hasValidMediaUrl && looksLikeImage
      ? trimmedMediaUrl
      : '';
  const isImageMedia = Boolean(imagePreviewUrl);

  let badgeLabel = 'Note';
  if (isNote) {
    switch (material.materialCategory) {
      case 'past_exam':
        badgeLabel = 'Past Exam';
        break;
      case 'textbook':
        badgeLabel = 'Textbook';
        break;
      case 'summary':
        badgeLabel = 'Summary';
        break;
      case 'assignment':
        badgeLabel = 'Assignment';
        break;
      case 'reference':
        badgeLabel = 'Reference';
        break;
      case 'lab_manual':
        badgeLabel = 'Lab Manual';
        break;
      default:
        badgeLabel = 'Note';
        break;
    }
  } else {
    switch (material.materialCategory) {
      case 'past_exam':
        badgeLabel = 'Past Exam';
        break;
      case 'textbook':
        badgeLabel = 'Textbook';
        break;
      case 'summary':
        badgeLabel = 'Summary';
        break;
      case 'assignment':
        badgeLabel = 'Assignment';
        break;
      case 'video_lecture':
        badgeLabel = 'Video Lecture';
        break;
      case 'lecture_note':
        badgeLabel =
          material.postType === 'pdf'
            ? 'PDF'
            : material.postType === 'photo'
              ? 'Photo'
              : 'Lecture Note';
        break;
      default:
        if (material.postType === 'pdf') badgeLabel = 'PDF';
        else if (material.postType === 'document') badgeLabel = 'Document';
        else if (isVideo) badgeLabel = 'Video';
        else if (isPhoto) badgeLabel = 'Photo';
        else if (material.postType === 'link') badgeLabel = 'Link';
        else badgeLabel = 'Post';
        break;
    }
  }

  return {
    hasValidMediaUrl,
    hasValidThumbnailUrl,
    hasExternalUrl,
    hasAttachedFile,
    isNote,
    isVideo,
    isPdf,
    isPhoto,
    isImageMedia,
    imagePreviewUrl,
    badgeLabel,
  };
}
