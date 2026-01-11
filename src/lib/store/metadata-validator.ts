/**
 * App Store Metadata Validator
 *
 * Validates iOS App Store and Google Play Store metadata against
 * store requirements before submission.
 */

import type {
  IOSAppStoreMetadata,
  AndroidPlayStoreMetadata,
  ScreenshotSpecifications,
  StoreSubmissionChecklist,
} from './types';

// =============================================================================
// Validation Result Types
// =============================================================================

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

// =============================================================================
// iOS App Store Validation
// =============================================================================

const IOS_LIMITS = {
  appName: { min: 2, max: 30 },
  subtitle: { min: 0, max: 30 },
  description: { min: 10, max: 4000 },
  whatsNew: { min: 10, max: 4000 },
  keywords: { maxTotal: 100 },
  supportUrlRequired: true,
  privacyPolicyRequired: true,
} as const;

export function validateIOSMetadata(metadata: IOSAppStoreMetadata): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // App Name validation
  if (!metadata.appName) {
    errors.push({ field: 'appName', message: 'App name is required', severity: 'error' });
  } else if (metadata.appName.length < IOS_LIMITS.appName.min) {
    errors.push({
      field: 'appName',
      message: `App name must be at least ${IOS_LIMITS.appName.min} characters`,
      severity: 'error',
    });
  } else if (metadata.appName.length > IOS_LIMITS.appName.max) {
    errors.push({
      field: 'appName',
      message: `App name must not exceed ${IOS_LIMITS.appName.max} characters`,
      severity: 'error',
    });
  }

  // Subtitle validation
  if (metadata.subtitle && metadata.subtitle.length > IOS_LIMITS.subtitle.max) {
    errors.push({
      field: 'subtitle',
      message: `Subtitle must not exceed ${IOS_LIMITS.subtitle.max} characters`,
      severity: 'error',
    });
  }

  // Description validation
  if (!metadata.description?.full) {
    errors.push({ field: 'description.full', message: 'Full description is required', severity: 'error' });
  } else if (metadata.description.full.length < IOS_LIMITS.description.min) {
    errors.push({
      field: 'description.full',
      message: `Description must be at least ${IOS_LIMITS.description.min} characters`,
      severity: 'error',
    });
  } else if (metadata.description.full.length > IOS_LIMITS.description.max) {
    errors.push({
      field: 'description.full',
      message: `Description must not exceed ${IOS_LIMITS.description.max} characters`,
      severity: 'error',
    });
  }

  // Keywords validation
  if (!metadata.keywords || metadata.keywords.length === 0) {
    warnings.push({ field: 'keywords', message: 'Keywords are recommended for discoverability', severity: 'warning' });
  } else {
    const totalKeywordsLength = metadata.keywords.join(',').length;
    if (totalKeywordsLength > IOS_LIMITS.keywords.maxTotal) {
      errors.push({
        field: 'keywords',
        message: `Total keywords length must not exceed ${IOS_LIMITS.keywords.maxTotal} characters (currently ${totalKeywordsLength})`,
        severity: 'error',
      });
    }
  }

  // Support URL validation
  if (!metadata.supportUrl) {
    errors.push({ field: 'supportUrl', message: 'Support URL is required', severity: 'error' });
  } else if (!isValidUrl(metadata.supportUrl)) {
    errors.push({ field: 'supportUrl', message: 'Support URL must be a valid HTTPS URL', severity: 'error' });
  }

  // Privacy Policy validation
  if (!metadata.privacyPolicyUrl) {
    errors.push({ field: 'privacyPolicyUrl', message: 'Privacy policy URL is required', severity: 'error' });
  } else if (!isValidUrl(metadata.privacyPolicyUrl)) {
    errors.push({
      field: 'privacyPolicyUrl',
      message: 'Privacy policy URL must be a valid HTTPS URL',
      severity: 'error',
    });
  }

  // Category validation
  if (!metadata.primaryCategory) {
    errors.push({ field: 'primaryCategory', message: 'Primary category is required', severity: 'error' });
  }

  // Content Rating validation
  if (!metadata.contentRating) {
    errors.push({ field: 'contentRating', message: 'Content rating is required', severity: 'error' });
  }

  // Release Notes validation
  if (!metadata.whatsNew?.notes) {
    warnings.push({
      field: 'whatsNew.notes',
      message: "Release notes are recommended for 'What's New' section",
      severity: 'warning',
    });
  } else if (metadata.whatsNew.notes.length > IOS_LIMITS.whatsNew.max) {
    errors.push({
      field: 'whatsNew.notes',
      message: `Release notes must not exceed ${IOS_LIMITS.whatsNew.max} characters`,
      severity: 'error',
    });
  }

  // App Privacy validation
  if (!metadata.appPrivacy?.dataTypes || metadata.appPrivacy.dataTypes.length === 0) {
    warnings.push({
      field: 'appPrivacy.dataTypes',
      message: 'App privacy data types should be specified',
      severity: 'warning',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// Android Play Store Validation
// =============================================================================

const ANDROID_LIMITS = {
  appName: { min: 2, max: 50 },
  shortDescription: { min: 10, max: 80 },
  fullDescription: { min: 100, max: 4000 },
  releaseNotes: { max: 500 },
  emailRequired: true,
  privacyPolicyRequired: true,
} as const;

export function validateAndroidMetadata(metadata: AndroidPlayStoreMetadata): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // App Name validation
  if (!metadata.appName) {
    errors.push({ field: 'appName', message: 'App name is required', severity: 'error' });
  } else if (metadata.appName.length < ANDROID_LIMITS.appName.min) {
    errors.push({
      field: 'appName',
      message: `App name must be at least ${ANDROID_LIMITS.appName.min} characters`,
      severity: 'error',
    });
  } else if (metadata.appName.length > ANDROID_LIMITS.appName.max) {
    errors.push({
      field: 'appName',
      message: `App name must not exceed ${ANDROID_LIMITS.appName.max} characters`,
      severity: 'error',
    });
  }

  // Short Description validation
  if (!metadata.shortDescription) {
    errors.push({ field: 'shortDescription', message: 'Short description is required', severity: 'error' });
  } else if (metadata.shortDescription.length < ANDROID_LIMITS.shortDescription.min) {
    errors.push({
      field: 'shortDescription',
      message: `Short description must be at least ${ANDROID_LIMITS.shortDescription.min} characters`,
      severity: 'error',
    });
  } else if (metadata.shortDescription.length > ANDROID_LIMITS.shortDescription.max) {
    errors.push({
      field: 'shortDescription',
      message: `Short description must not exceed ${ANDROID_LIMITS.shortDescription.max} characters`,
      severity: 'error',
    });
  }

  // Full Description validation
  if (!metadata.fullDescription) {
    errors.push({ field: 'fullDescription', message: 'Full description is required', severity: 'error' });
  } else if (metadata.fullDescription.length < ANDROID_LIMITS.fullDescription.min) {
    errors.push({
      field: 'fullDescription',
      message: `Full description must be at least ${ANDROID_LIMITS.fullDescription.min} characters`,
      severity: 'error',
    });
  } else if (metadata.fullDescription.length > ANDROID_LIMITS.fullDescription.max) {
    errors.push({
      field: 'fullDescription',
      message: `Full description must not exceed ${ANDROID_LIMITS.fullDescription.max} characters`,
      severity: 'error',
    });
  }

  // Contact Email validation
  if (!metadata.contactDetails?.email) {
    errors.push({ field: 'contactDetails.email', message: 'Contact email is required', severity: 'error' });
  } else if (!isValidEmail(metadata.contactDetails.email)) {
    errors.push({ field: 'contactDetails.email', message: 'Contact email must be valid', severity: 'error' });
  }

  // Privacy Policy validation
  if (!metadata.contactDetails?.privacyPolicy) {
    errors.push({
      field: 'contactDetails.privacyPolicy',
      message: 'Privacy policy URL is required',
      severity: 'error',
    });
  } else if (!isValidUrl(metadata.contactDetails.privacyPolicy)) {
    errors.push({
      field: 'contactDetails.privacyPolicy',
      message: 'Privacy policy URL must be a valid HTTPS URL',
      severity: 'error',
    });
  }

  // Package Name validation
  if (!metadata.packageName) {
    errors.push({ field: 'packageName', message: 'Package name is required', severity: 'error' });
  } else if (!isValidPackageName(metadata.packageName)) {
    errors.push({
      field: 'packageName',
      message: 'Package name must follow reverse domain notation (e.g., com.example.app)',
      severity: 'error',
    });
  }

  // Category validation
  if (!metadata.category) {
    errors.push({ field: 'category', message: 'Category is required', severity: 'error' });
  }

  // Content Rating validation
  if (!metadata.contentRating) {
    errors.push({ field: 'contentRating', message: 'Content rating is required', severity: 'error' });
  }

  // SDK versions validation
  if (!metadata.targetSdkVersion || metadata.targetSdkVersion < 33) {
    warnings.push({
      field: 'targetSdkVersion',
      message: 'Target SDK version should be 33 or higher for Play Store requirements',
      severity: 'warning',
    });
  }

  if (!metadata.minSdkVersion || metadata.minSdkVersion < 21) {
    warnings.push({
      field: 'minSdkVersion',
      message: 'Min SDK version below 21 may limit features',
      severity: 'warning',
    });
  }

  // Release Notes validation
  if (metadata.releaseNotes?.notes && metadata.releaseNotes.notes.length > ANDROID_LIMITS.releaseNotes.max) {
    errors.push({
      field: 'releaseNotes.notes',
      message: `Release notes must not exceed ${ANDROID_LIMITS.releaseNotes.max} characters`,
      severity: 'error',
    });
  }

  // Data Privacy validation
  if (!metadata.dataPrivacy?.dataCollected || metadata.dataPrivacy.dataCollected.length === 0) {
    warnings.push({
      field: 'dataPrivacy.dataCollected',
      message: 'Data safety information should be specified',
      severity: 'warning',
    });
  }

  // Developer info validation
  if (!metadata.storePresence?.developerName) {
    warnings.push({
      field: 'storePresence.developerName',
      message: 'Developer name should be specified',
      severity: 'warning',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// Screenshot Validation
// =============================================================================

export function validateScreenshots(
  specs: ScreenshotSpecifications,
  uploadedScreenshots: Record<string, string[]>
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // iOS required screenshots
  const requiredIOSDevices = specs.ios.deviceTypes.filter((d) => d.required);
  for (const device of requiredIOSDevices) {
    const screenshots = uploadedScreenshots[`ios_${device.id}`] || [];
    if (screenshots.length === 0) {
      errors.push({
        field: `ios.${device.id}`,
        message: `At least one screenshot is required for ${device.name}`,
        severity: 'error',
      });
    } else if (screenshots.length < 2) {
      warnings.push({
        field: `ios.${device.id}`,
        message: `At least 2 screenshots recommended for ${device.name}`,
        severity: 'warning',
      });
    }
  }

  // Android required screenshots
  const requiredAndroidDevices = specs.android.deviceTypes.filter((d) => d.required);
  for (const device of requiredAndroidDevices) {
    const screenshots = uploadedScreenshots[`android_${device.id}`] || [];
    if (screenshots.length < 2) {
      errors.push({
        field: `android.${device.id}`,
        message: `At least 2 screenshots are required for ${device.name}`,
        severity: 'error',
      });
    }
  }

  // Android feature graphic
  if (!uploadedScreenshots['android_feature_graphic']?.length) {
    errors.push({
      field: 'android.featureGraphic',
      message: 'Feature graphic is required for Play Store',
      severity: 'error',
    });
  }

  // Required screenshot scenes
  const requiredScenes = specs.screenshots.filter((s) => s.priority === 'required');
  for (const scene of requiredScenes) {
    const hasScreenshot =
      uploadedScreenshots[`scene_${scene.id}`]?.length > 0 ||
      Object.values(uploadedScreenshots).some((arr) => arr.some((path) => path.includes(scene.filename)));

    if (!hasScreenshot) {
      warnings.push({
        field: `screenshot.${scene.id}`,
        message: `Screenshot for "${scene.name}" scene is recommended`,
        severity: 'warning',
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// Submission Checklist Validation
// =============================================================================

export function validateSubmissionChecklist(
  checklist: Partial<StoreSubmissionChecklist>,
  platform: 'ios' | 'android'
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // Required items for both platforms
  if (!checklist.metadataComplete) {
    errors.push({ field: 'metadataComplete', message: 'Store metadata must be complete', severity: 'error' });
  }

  if (!checklist.screenshotsUploaded) {
    errors.push({ field: 'screenshotsUploaded', message: 'Screenshots must be uploaded', severity: 'error' });
  }

  if (!checklist.privacyPolicyValid) {
    errors.push({ field: 'privacyPolicyValid', message: 'Privacy policy must be valid and accessible', severity: 'error' });
  }

  if (!checklist.appBinaryUploaded) {
    errors.push({ field: 'appBinaryUploaded', message: 'App binary must be uploaded', severity: 'error' });
  }

  if (!checklist.signingConfigured) {
    errors.push({ field: 'signingConfigured', message: 'App signing must be configured', severity: 'error' });
  }

  if (!checklist.ageRatingComplete) {
    errors.push({ field: 'ageRatingComplete', message: 'Age rating questionnaire must be complete', severity: 'error' });
  }

  // Platform-specific requirements
  if (platform === 'ios') {
    if (checklist.inAppPurchasesConfigured === false) {
      warnings.push({
        field: 'inAppPurchasesConfigured',
        message: 'In-app purchases should be configured if app has paid features',
        severity: 'warning',
      });
    }
    if (!checklist.exportComplianceComplete) {
      errors.push({
        field: 'exportComplianceComplete',
        message: 'Export compliance information is required for iOS',
        severity: 'error',
      });
    }
  }

  // Preview video is recommended
  if (!checklist.previewVideoUploaded) {
    warnings.push({
      field: 'previewVideoUploaded',
      message: 'Preview video is recommended for better conversion',
      severity: 'warning',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isValidPackageName(packageName: string): boolean {
  // Package name must be reverse domain notation
  const packageRegex = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
  return packageRegex.test(packageName);
}

// =============================================================================
// Combined Validation
// =============================================================================

export interface CombinedValidationResult {
  ios: ValidationResult;
  android: ValidationResult;
  screenshots: ValidationResult;
  overallValid: boolean;
}

export function validateAllMetadata(
  iosMetadata: IOSAppStoreMetadata,
  androidMetadata: AndroidPlayStoreMetadata,
  screenshotSpecs: ScreenshotSpecifications,
  uploadedScreenshots: Record<string, string[]>
): CombinedValidationResult {
  const ios = validateIOSMetadata(iosMetadata);
  const android = validateAndroidMetadata(androidMetadata);
  const screenshots = validateScreenshots(screenshotSpecs, uploadedScreenshots);

  return {
    ios,
    android,
    screenshots,
    overallValid: ios.valid && android.valid && screenshots.valid,
  };
}
