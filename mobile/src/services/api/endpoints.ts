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
} as const;

export default ENDPOINTS;
