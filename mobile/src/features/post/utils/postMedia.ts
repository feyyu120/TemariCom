import { Post } from '../types';

export interface PostMediaPresentation {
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
 * Normalizes how a post should present media, icons, and labels so
 * posts without uploaded files render cleanly as Notes instead of empty media cards or PDFs.
 */
export function getPostMediaPresentation(post: Post): PostMediaPresentation {
  const trimmedMediaUrl = post.mediaUrl?.trim() || '';
  const trimmedThumbnailUrl = post.thumbnailUrl?.trim() || '';
  const trimmedExternalUrl = post.externalUrl?.trim() || '';
  const trimmedMediaKey = post.mediaKey?.trim() || '';

  const hasValidMediaUrl = isRenderableUri(trimmedMediaUrl);
  const hasValidThumbnailUrl = isRenderableUri(trimmedThumbnailUrl);
  const hasExternalUrl = isRenderableUri(trimmedExternalUrl);
  const hasAttachedFile = Boolean(
    hasValidMediaUrl || hasValidThumbnailUrl || hasExternalUrl || trimmedMediaKey
  );

  const isNote = !hasAttachedFile;
  const isVideo = hasAttachedFile && post.postType === 'video';
  const isPdf =
    hasAttachedFile &&
    (post.postType === 'pdf' || post.postType === 'document');

  const lowerUrl = trimmedMediaUrl.toLowerCase();
  const lowerName = (post.mediaName || '').toLowerCase();
  const lowerMime = (post.mediaType || '').toLowerCase();
  const looksLikeImage =
    post.postType === 'photo' ||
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
    switch (post.category) {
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
    switch (post.category) {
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
          post.postType === 'pdf'
            ? 'PDF'
            : post.postType === 'photo'
              ? 'Photo'
              : 'Lecture Note';
        break;
      default:
        if (post.postType === 'pdf') badgeLabel = 'PDF';
        else if (post.postType === 'document') badgeLabel = 'Document';
        else if (isVideo) badgeLabel = 'Video';
        else if (isPhoto) badgeLabel = 'Photo';
        else if (post.postType === 'link') badgeLabel = 'Link';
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
