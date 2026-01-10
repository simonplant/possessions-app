/**
 * WCAG AA Contrast Compliance Utilities
 *
 * Provides functions for checking color contrast ratios according to WCAG 2.1 AA guidelines:
 * - Normal text: 4.5:1 minimum
 * - Large text (18px+ or 14px+ bold): 3:1 minimum
 * - UI components and graphical objects: 3:1 minimum
 */

/**
 * Color represented in sRGB values (0-255)
 */
export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Result of a contrast check
 */
export interface ContrastCheckResult {
  ratio: number;
  passesNormalText: boolean;
  passesLargeText: boolean;
  passesUIComponents: boolean;
}

/**
 * WCAG AA minimum contrast ratios
 */
export const WCAG_AA = {
  NORMAL_TEXT: 4.5,
  LARGE_TEXT: 3,
  UI_COMPONENTS: 3,
} as const;

/**
 * Parse a hex color string to RGB values
 * Supports both #RGB and #RRGGBB formats
 */
export function hexToRgb(hex: string): RGBColor | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (result) {
    return {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16),
    };
  }

  // Handle shorthand #RGB format
  const shorthand = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(hex);
  if (shorthand) {
    return {
      r: parseInt(shorthand[1] + shorthand[1], 16),
      g: parseInt(shorthand[2] + shorthand[2], 16),
      b: parseInt(shorthand[3] + shorthand[3], 16),
    };
  }

  return null;
}

/**
 * Convert a single sRGB channel value to linear RGB
 * Formula from WCAG 2.1
 */
function srgbToLinear(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

/**
 * Calculate the relative luminance of a color
 * Formula from WCAG 2.1
 */
export function getRelativeLuminance(color: RGBColor): number {
  const rLinear = srgbToLinear(color.r);
  const gLinear = srgbToLinear(color.g);
  const bLinear = srgbToLinear(color.b);

  return 0.2126 * rLinear + 0.7152 * gLinear + 0.0722 * bLinear;
}

/**
 * Calculate the contrast ratio between two colors
 * Returns a value between 1 and 21
 */
export function getContrastRatio(foreground: RGBColor, background: RGBColor): number {
  const lum1 = getRelativeLuminance(foreground);
  const lum2 = getRelativeLuminance(background);

  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check if a color combination meets WCAG AA requirements
 */
export function checkContrast(foreground: RGBColor, background: RGBColor): ContrastCheckResult {
  const ratio = getContrastRatio(foreground, background);

  return {
    ratio: Math.round(ratio * 100) / 100, // Round to 2 decimal places
    passesNormalText: ratio >= WCAG_AA.NORMAL_TEXT,
    passesLargeText: ratio >= WCAG_AA.LARGE_TEXT,
    passesUIComponents: ratio >= WCAG_AA.UI_COMPONENTS,
  };
}

/**
 * Check contrast ratio between two hex color strings
 */
export function checkContrastHex(foregroundHex: string, backgroundHex: string): ContrastCheckResult | null {
  const foreground = hexToRgb(foregroundHex);
  const background = hexToRgb(backgroundHex);

  if (!foreground || !background) {
    return null;
  }

  return checkContrast(foreground, background);
}

/**
 * Common color pairs used in the app with expected contrast compliance
 * These serve as documentation and test fixtures
 */
export const APP_COLOR_PAIRS = {
  light: {
    // Foreground on background
    foregroundOnBackground: { fg: '#1a1a1a', bg: '#ffffff' },
    // Muted text on background (must be 4.5:1)
    mutedOnBackground: { fg: '#737373', bg: '#ffffff' },
    // Primary button text
    primaryForegroundOnPrimary: { fg: '#fbfbfb', bg: '#333333' },
    // Destructive text on background
    destructiveOnBackground: { fg: '#b91c1c', bg: '#ffffff' },
    // Destructive icon in error message
    destructiveOnLightDestructive: { fg: '#b91c1c', bg: '#fef2f2' },
  },
  dark: {
    // Foreground on dark background
    foregroundOnBackground: { fg: '#fafafa', bg: '#1a1a1a' },
    // Muted text on dark background (must be 4.5:1)
    mutedOnBackground: { fg: '#c0c0c0', bg: '#1a1a1a' },
    // Primary button text (inverted in dark)
    primaryForegroundOnPrimary: { fg: '#333333', bg: '#e5e5e5' },
  },
} as const;

/**
 * Check if a focus indicator meets WCAG AA requirements
 * Focus indicators need 3:1 contrast with adjacent colors
 */
export function checkFocusIndicatorContrast(
  focusColor: RGBColor,
  adjacentColor: RGBColor
): boolean {
  const ratio = getContrastRatio(focusColor, adjacentColor);
  return ratio >= WCAG_AA.UI_COMPONENTS;
}
