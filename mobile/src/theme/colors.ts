import { ThemeColors } from './types';

/**
 * Dark Mode Palette (Default)
 * - Screen background: #171A20 (soft slate charcoal, perfectly comfortable, identical to elevated modal background).
 * - High-comfort near-white text: #E6E9EE (eliminates eye strain without pure white glare).
 * - Card/Surface: #1F232B (distinct, subtle contrast against #171A20).
 * - Elevated modals/dropdowns: #282D37.
 * - Primary interaction color: #353A44 (neutral slate matching option hover).
 * - Red for unread messages / danger states: #E53935.
 * - Soft badge for verification: #E6E9EE.
 */
export const darkColors: ThemeColors = {
  background: '#171A20',
  surface: '#1F232B',
  surfaceElevated: '#282D37',
  border: '#2E3440',
  borderSubtle: '#242934',
  textPrimary: '#E6E9EE',
  textSecondary: '#9DA3AF',
  textTertiary: '#6F7582',
  iconPrimary: '#E6E9EE',
  iconSecondary: '#9DA3AF',
  active: '#353A44',
  activeText: '#E6E9EE',
  danger: '#E53935',
  unread: '#E53935',
  verification: '#E6E9EE',
};

/**
 * Light Mode Palette
 * - Soft light background (#F1F3F6) to eliminate glare and eye strain.
 * - Gentle off-white card surfaces (#F6F7FA, avoiding pure #FFFFFF glare).
 * - Crisp charcoal text (#1A1D24, readable and high comfort).
 * - Neutral elevated interaction color #E2E5EA (matching option hover) with #1A1D24 text.
 * - Red for unread messages / danger states (#E53935).
 * - Neutral dark badge for verification.
 */
export const lightColors: ThemeColors = {
  background: '#F1F3F6',
  surface: '#F6F7FA',
  surfaceElevated: '#E8EBEF',
  border: '#D1D6DE',
  borderSubtle: '#DFE3EA',
  textPrimary: '#1A1D24',
  textSecondary: '#5A616D',
  textTertiary: '#7F8794',
  iconPrimary: '#1A1D24',
  iconSecondary: '#5A616D',
  active: '#E2E5EA',
  activeText: '#1A1D24',
  danger: '#E53935',
  unread: '#E53935',
  verification: '#1A1D24',
};
