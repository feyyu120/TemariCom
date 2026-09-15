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
    AVATAR_PRESIGN: '/profile/avatar/presign',
  },
} as const;

export default ENDPOINTS;
