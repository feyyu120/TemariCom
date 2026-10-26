/**
 * Centralized API Endpoints for TemariCom
 */

export const ENDPOINTS = {
  AUTH: {
    HEALTH: '/auth/health',
    REGISTER: '/auth/register',
    LOGIN: '/auth/login',
    VERIFY_OTP: '/auth/verify-otp',
    ENABLE_TWO_STEP: '/auth/two-step/enable',
    VERIFY_TWO_STEP: '/auth/two-step/verify',
    SESSIONS: '/auth/sessions',
  },
  PROFILE: {
    HEALTH: '/profile/health',
    ME: '/profile/me',
    USER: (id: string) => `/profile/${id}`,
    CAMPUS: (institutionId: string) => `/profile/campus/${institutionId}`,
    FOLLOW: (id: string) => `/profile/${id}/follow`,
    FOLLOW_STATUS: (id: string) => `/profile/${id}/follow-status`,
    AVATAR_PRESIGN: '/profile/avatar/presign',
    AVATAR_UPLOAD: '/profile/avatar/upload',
  },
  CHAT: {
    HEALTH: '/chat/health',
    METRICS: '/chat/metrics',
    CONVERSATIONS: '/chat/conversations',
    DIRECT_CONVERSATION: '/chat/conversations/direct',
    MESSAGES: (id: string) => `/chat/conversations/${id}/messages`,
    MESSAGE_ITEM: (convId: string, msgId: string) => `/chat/conversations/${convId}/messages/${msgId}`,
    MARK_READ: (id: string) => `/chat/conversations/${id}/read`,
    USERS_SEARCH: '/chat/users/search',
  },
  LOST_FOUND: {
    HEALTH: '/lost-found/health',
    ITEMS: '/lost-found/items',
    ITEM_BY_ID: (id: string) => `/lost-found/items/${id}`,
    UPLOAD_URL: '/lost-found/upload-url',
    UPLOAD: '/lost-found/upload',
  },
  INSTITUTIONS: {
    HEALTH: '/institutions/health',
    LIST: '/institutions',
    BY_ID_OR_SLUG: (idOrSlug: string | number) => `/institutions/${idOrSlug}`,
    DEPARTMENTS: (institutionId: string | number) => `/institutions/${institutionId}/departments`,
    UPLOAD_URL: '/institutions/upload-url',
    UPLOAD: '/institutions/upload',
  },
  LEARNING: {
    HEALTH: '/learning/health',
    MATERIALS: '/learning/materials',
    MATERIAL_BY_ID: (id: string) => `/learning/materials/${id}`,
    LIKE: (id: string) => `/learning/materials/${id}/like`,
    BOOKMARK: (id: string) => `/learning/materials/${id}/bookmark`,
    COMMENTS: (id: string) => `/learning/materials/${id}/comments`,
    COMMENT_LIKE: (id: string) => `/learning/comments/${id}/like`,
    UPLOAD_URL: '/learning/upload-url',
    UPLOAD: '/learning/upload',
    SUBJECTS: '/learning/subjects',
  },
  TUTOR: {
    HEALTH: '/tutor/health',
    TUTORS: '/tutor/tutors',
    TUTOR_BY_ID: (id: string) => `/tutor/tutors/${id}`,
    REVIEWS: (tutorId: string) => `/tutor/tutors/${tutorId}/reviews`,
    REQUESTS: (tutorId: string) => `/tutor/tutors/${tutorId}/requests`,
    MY_REQUESTS: '/tutor/requests/my',
    REQUEST_BY_ID: (id: string) => `/tutor/requests/${id}`,
    REQUEST_STATUS: (id: string) => `/tutor/requests/${id}/status`,
    PROFILE: '/tutor/profile',
    PROFILE_ME: '/tutor/profile/me',
    PROFILE_STATUS: '/tutor/profile/status',
  },
} as const;

export default ENDPOINTS;
