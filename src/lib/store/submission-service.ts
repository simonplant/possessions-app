/**
 * App Store Submission Service
 *
 * Utilities for managing app store submissions, generating submission
 * packages, and tracking submission status.
 */

import type {
  IOSAppStoreMetadata,
  AndroidPlayStoreMetadata,
  ScreenshotSpecifications,
  SubmissionState,
  StoreSubmissionChecklist,
} from './types';
import {
  validateIOSMetadata,
  validateAndroidMetadata,
  validateScreenshots,
  validateSubmissionChecklist,
  type ValidationResult,
} from './metadata-validator';

// =============================================================================
// Submission Package Types
// =============================================================================

export interface SubmissionPackage {
  platform: 'ios' | 'android';
  version: string;
  versionCode?: number;
  metadata: IOSAppStoreMetadata | AndroidPlayStoreMetadata;
  screenshotPaths: Record<string, string[]>;
  previewVideoPath?: string;
  appBinaryPath?: string;
  validationResult: ValidationResult;
  checklist: StoreSubmissionChecklist;
  createdAt: string;
}

export interface SubmissionPreparationResult {
  success: boolean;
  package?: SubmissionPackage;
  errors: string[];
  warnings: string[];
  nextSteps: string[];
}

// =============================================================================
// Submission Service
// =============================================================================

export class SubmissionService {
  private iosMetadata: IOSAppStoreMetadata | null = null;
  private androidMetadata: AndroidPlayStoreMetadata | null = null;
  private screenshotSpecs: ScreenshotSpecifications | null = null;
  private uploadedScreenshots: Record<string, string[]> = {};

  /**
   * Load iOS App Store metadata
   */
  setIOSMetadata(metadata: IOSAppStoreMetadata): void {
    this.iosMetadata = metadata;
  }

  /**
   * Load Android Play Store metadata
   */
  setAndroidMetadata(metadata: AndroidPlayStoreMetadata): void {
    this.androidMetadata = metadata;
  }

  /**
   * Load screenshot specifications
   */
  setScreenshotSpecs(specs: ScreenshotSpecifications): void {
    this.screenshotSpecs = specs;
  }

  /**
   * Register uploaded screenshots
   */
  setUploadedScreenshots(screenshots: Record<string, string[]>): void {
    this.uploadedScreenshots = screenshots;
  }

  /**
   * Prepare submission package for iOS
   */
  prepareIOSSubmission(version: string): SubmissionPreparationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const nextSteps: string[] = [];

    if (!this.iosMetadata) {
      errors.push('iOS metadata not loaded');
      return { success: false, errors, warnings, nextSteps: ['Load iOS metadata first'] };
    }

    // Validate metadata
    const metadataValidation = validateIOSMetadata(this.iosMetadata);
    errors.push(...metadataValidation.errors.map((e) => `[${e.field}] ${e.message}`));
    warnings.push(...metadataValidation.warnings.map((w) => `[${w.field}] ${w.message}`));

    // Validate screenshots
    if (this.screenshotSpecs) {
      const screenshotValidation = validateScreenshots(this.screenshotSpecs, this.uploadedScreenshots);
      errors.push(...screenshotValidation.errors.map((e) => `[${e.field}] ${e.message}`));
      warnings.push(...screenshotValidation.warnings.map((w) => `[${w.field}] ${w.message}`));
    }

    // Generate checklist
    const checklist = this.generateIOSChecklist();
    const checklistValidation = validateSubmissionChecklist(checklist, 'ios');
    errors.push(...checklistValidation.errors.map((e) => `[Checklist: ${e.field}] ${e.message}`));
    warnings.push(...checklistValidation.warnings.map((w) => `[Checklist: ${w.field}] ${w.message}`));

    // Generate next steps
    if (!checklist.appBinaryUploaded) {
      nextSteps.push('Build and upload IPA to App Store Connect');
    }
    if (!checklist.screenshotsUploaded) {
      nextSteps.push('Upload screenshots to App Store Connect');
    }
    if (!checklist.signingConfigured) {
      nextSteps.push('Configure code signing in Xcode');
    }
    if (errors.length === 0) {
      nextSteps.push('Submit for App Review in App Store Connect');
    }

    if (errors.length > 0) {
      return { success: false, errors, warnings, nextSteps };
    }

    const submissionPackage: SubmissionPackage = {
      platform: 'ios',
      version,
      metadata: this.iosMetadata,
      screenshotPaths: this.uploadedScreenshots,
      validationResult: metadataValidation,
      checklist,
      createdAt: new Date().toISOString(),
    };

    return {
      success: true,
      package: submissionPackage,
      errors: [],
      warnings,
      nextSteps,
    };
  }

  /**
   * Prepare submission package for Android
   */
  prepareAndroidSubmission(version: string, versionCode: number): SubmissionPreparationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const nextSteps: string[] = [];

    if (!this.androidMetadata) {
      errors.push('Android metadata not loaded');
      return { success: false, errors, warnings, nextSteps: ['Load Android metadata first'] };
    }

    // Validate metadata
    const metadataValidation = validateAndroidMetadata(this.androidMetadata);
    errors.push(...metadataValidation.errors.map((e) => `[${e.field}] ${e.message}`));
    warnings.push(...metadataValidation.warnings.map((w) => `[${w.field}] ${w.message}`));

    // Validate screenshots
    if (this.screenshotSpecs) {
      const screenshotValidation = validateScreenshots(this.screenshotSpecs, this.uploadedScreenshots);
      errors.push(...screenshotValidation.errors.map((e) => `[${e.field}] ${e.message}`));
      warnings.push(...screenshotValidation.warnings.map((w) => `[${w.field}] ${w.message}`));
    }

    // Generate checklist
    const checklist = this.generateAndroidChecklist();
    const checklistValidation = validateSubmissionChecklist(checklist, 'android');
    errors.push(...checklistValidation.errors.map((e) => `[Checklist: ${e.field}] ${e.message}`));
    warnings.push(...checklistValidation.warnings.map((w) => `[Checklist: ${w.field}] ${w.message}`));

    // Generate next steps
    if (!checklist.appBinaryUploaded) {
      nextSteps.push('Build and upload AAB to Play Console');
    }
    if (!checklist.screenshotsUploaded) {
      nextSteps.push('Upload screenshots to Play Console');
    }
    if (!checklist.signingConfigured) {
      nextSteps.push('Configure Play App Signing');
    }
    if (errors.length === 0) {
      nextSteps.push('Submit for review in Play Console');
    }

    if (errors.length > 0) {
      return { success: false, errors, warnings, nextSteps };
    }

    const submissionPackage: SubmissionPackage = {
      platform: 'android',
      version,
      versionCode,
      metadata: this.androidMetadata,
      screenshotPaths: this.uploadedScreenshots,
      validationResult: metadataValidation,
      checklist,
      createdAt: new Date().toISOString(),
    };

    return {
      success: true,
      package: submissionPackage,
      errors: [],
      warnings,
      nextSteps,
    };
  }

  /**
   * Generate iOS submission checklist based on current state
   */
  private generateIOSChecklist(): StoreSubmissionChecklist {
    const hasIOSScreenshots = Object.keys(this.uploadedScreenshots).some((k) => k.startsWith('ios_'));

    return {
      metadataComplete: this.iosMetadata !== null && validateIOSMetadata(this.iosMetadata).valid,
      screenshotsUploaded: hasIOSScreenshots,
      previewVideoUploaded: !!this.uploadedScreenshots['ios_preview_video']?.length,
      privacyPolicyValid: !!this.iosMetadata?.privacyPolicyUrl,
      appBinaryUploaded: false, // Must be set manually
      signingConfigured: false, // Must be set manually
      inAppPurchasesConfigured: !!this.iosMetadata?.pricing?.personalTier,
      ageRatingComplete: !!this.iosMetadata?.ageRating?.rating,
      exportComplianceComplete: false, // Must be set manually
      contentRightsConfirmed: true, // Assume original content
    };
  }

  /**
   * Generate Android submission checklist based on current state
   */
  private generateAndroidChecklist(): StoreSubmissionChecklist {
    const hasAndroidScreenshots = Object.keys(this.uploadedScreenshots).some((k) => k.startsWith('android_'));
    const hasFeatureGraphic = !!this.uploadedScreenshots['android_feature_graphic']?.length;

    return {
      metadataComplete: this.androidMetadata !== null && validateAndroidMetadata(this.androidMetadata).valid,
      screenshotsUploaded: hasAndroidScreenshots && hasFeatureGraphic,
      previewVideoUploaded: !!this.uploadedScreenshots['android_preview_video']?.length,
      privacyPolicyValid: !!this.androidMetadata?.contactDetails?.privacyPolicy,
      appBinaryUploaded: false, // Must be set manually
      signingConfigured: false, // Must be set manually
      inAppPurchasesConfigured: (this.androidMetadata?.pricing?.subscriptions?.length ?? 0) > 0,
      ageRatingComplete: !!this.androidMetadata?.contentRating,
      contentRightsConfirmed: true, // Assume original content
    };
  }

  /**
   * Get summary of submission readiness
   */
  getReadinessSummary(): {
    ios: { ready: boolean; blockers: string[] };
    android: { ready: boolean; blockers: string[] };
  } {
    const iosResult = this.iosMetadata
      ? this.prepareIOSSubmission('1.0.0')
      : { success: false, errors: ['No iOS metadata'] };
    const androidResult = this.androidMetadata
      ? this.prepareAndroidSubmission('1.0.0', 1)
      : { success: false, errors: ['No Android metadata'] };

    return {
      ios: {
        ready: iosResult.success,
        blockers: iosResult.errors,
      },
      android: {
        ready: androidResult.success,
        blockers: androidResult.errors,
      },
    };
  }
}

// =============================================================================
// Submission State Management
// =============================================================================

/**
 * Create a new submission state
 */
export function createSubmissionState(
  platform: 'ios' | 'android',
  version: string,
  versionCode?: number
): SubmissionState {
  return {
    platform,
    version,
    versionCode,
    status: 'draft',
  };
}

/**
 * Update submission state after submitting for review
 */
export function markSubmitted(state: SubmissionState): SubmissionState {
  return {
    ...state,
    status: 'pending_review',
    submittedAt: new Date().toISOString(),
  };
}

/**
 * Update submission state when review starts
 */
export function markInReview(state: SubmissionState): SubmissionState {
  return {
    ...state,
    status: 'in_review',
    reviewStartedAt: new Date().toISOString(),
  };
}

/**
 * Update submission state when approved
 */
export function markApproved(state: SubmissionState): SubmissionState {
  return {
    ...state,
    status: 'approved',
    reviewCompletedAt: new Date().toISOString(),
  };
}

/**
 * Update submission state when rejected
 */
export function markRejected(state: SubmissionState, reason: string): SubmissionState {
  return {
    ...state,
    status: 'rejected',
    reviewCompletedAt: new Date().toISOString(),
    rejectionReason: reason,
  };
}

/**
 * Update submission state when ready for sale
 */
export function markReadyForSale(state: SubmissionState): SubmissionState {
  return {
    ...state,
    status: 'ready_for_sale',
  };
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Generate store listing URL
 */
export function generateStoreUrl(
  platform: 'ios' | 'android',
  appId: string
): string {
  if (platform === 'ios') {
    // iOS App Store URL format (using app ID number)
    return `https://apps.apple.com/app/id${appId}`;
  } else {
    // Google Play Store URL format (using package name)
    return `https://play.google.com/store/apps/details?id=${appId}`;
  }
}

/**
 * Calculate estimated review time
 */
export function estimateReviewTime(platform: 'ios' | 'android'): {
  minDays: number;
  maxDays: number;
  average: string;
} {
  if (platform === 'ios') {
    // iOS review times (as of 2025-2026)
    return {
      minDays: 1,
      maxDays: 7,
      average: '1-3 days for 90% of submissions',
    };
  } else {
    // Android review times
    return {
      minDays: 1,
      maxDays: 7,
      average: '1-3 days for most submissions',
    };
  }
}

/**
 * Generate fastlane metadata structure
 */
export function generateFastlaneMetadata(
  iosMetadata: IOSAppStoreMetadata,
  outputDir: string
): Record<string, string> {
  const files: Record<string, string> = {};

  // iOS metadata files
  files[`${outputDir}/ios/metadata/en-US/name.txt`] = iosMetadata.appName;
  files[`${outputDir}/ios/metadata/en-US/subtitle.txt`] = iosMetadata.subtitle;
  files[`${outputDir}/ios/metadata/en-US/description.txt`] = iosMetadata.description.full;
  files[`${outputDir}/ios/metadata/en-US/keywords.txt`] = iosMetadata.keywords.join(',');
  files[`${outputDir}/ios/metadata/en-US/release_notes.txt`] = iosMetadata.whatsNew.notes;
  files[`${outputDir}/ios/metadata/en-US/support_url.txt`] = iosMetadata.supportUrl;
  files[`${outputDir}/ios/metadata/en-US/privacy_url.txt`] = iosMetadata.privacyPolicyUrl;
  if (iosMetadata.marketingUrl) {
    files[`${outputDir}/ios/metadata/en-US/marketing_url.txt`] = iosMetadata.marketingUrl;
  }

  return files;
}

/**
 * Generate Play Store metadata structure
 */
export function generatePlayStoreMetadata(
  androidMetadata: AndroidPlayStoreMetadata,
  outputDir: string
): Record<string, string> {
  const files: Record<string, string> = {};

  // Android metadata files
  files[`${outputDir}/android/metadata/en-US/title.txt`] = androidMetadata.appName;
  files[`${outputDir}/android/metadata/en-US/short_description.txt`] = androidMetadata.shortDescription;
  files[`${outputDir}/android/metadata/en-US/full_description.txt`] = androidMetadata.fullDescription;
  files[`${outputDir}/android/metadata/en-US/changelogs/${androidMetadata.releaseNotes.versionCode || 1}.txt`] =
    androidMetadata.releaseNotes.notes;

  return files;
}

// Singleton instance
let submissionServiceInstance: SubmissionService | null = null;

/**
 * Get the singleton SubmissionService instance
 */
export function getSubmissionService(): SubmissionService {
  if (!submissionServiceInstance) {
    submissionServiceInstance = new SubmissionService();
  }
  return submissionServiceInstance;
}

/**
 * Reset the singleton instance (for testing)
 */
export function resetSubmissionService(): void {
  submissionServiceInstance = null;
}
