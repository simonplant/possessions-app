/**
 * App Store Deployment Types
 *
 * Type definitions for iOS App Store and Google Play Store metadata,
 * screenshot specifications, and submission utilities.
 */

// =============================================================================
// Common Types
// =============================================================================

export interface PricingTier {
  id: string;
  name: string;
  priceUSD: number;
  period: 'month' | 'year' | 'lifetime';
  items: number | 'unlimited';
  properties: number | 'unlimited';
  features: string[];
}

export interface ReleaseNotes {
  version: string;
  versionCode?: number;
  notes: string;
  releaseDate?: string;
}

export interface Localization {
  title: string;
  subtitle?: string;
  shortDescription: string;
  fullDescription?: string;
  keywords?: string;
  whatsNew?: string;
}

// =============================================================================
// iOS App Store Types
// =============================================================================

export interface IOSAppStoreMetadata {
  appId: string;
  appName: string;
  subtitle: string;
  primaryCategory: IOSAppCategory;
  secondaryCategory?: IOSAppCategory;
  contentRating: IOSContentRating;
  supportUrl: string;
  privacyPolicyUrl: string;
  marketingUrl?: string;
  description: {
    short: string;
    full: string;
  };
  keywords: string[];
  whatsNew: ReleaseNotes;
  pricing: {
    model: 'free' | 'paid' | 'freemium';
    freeTier?: PricingTier;
    personalTier?: PricingTier;
    premiumTier?: PricingTier;
  };
  ageRating: {
    rating: IOSContentRating;
    descriptors: string[];
  };
  appPrivacy: IOSAppPrivacy;
  localizations: Record<string, Localization>;
}

export type IOSAppCategory =
  | 'Books'
  | 'Business'
  | 'Developer Tools'
  | 'Education'
  | 'Entertainment'
  | 'Finance'
  | 'Food & Drink'
  | 'Games'
  | 'Graphics & Design'
  | 'Health & Fitness'
  | 'Lifestyle'
  | 'Medical'
  | 'Music'
  | 'Navigation'
  | 'News'
  | 'Photo & Video'
  | 'Productivity'
  | 'Reference'
  | 'Shopping'
  | 'Social Networking'
  | 'Sports'
  | 'Travel'
  | 'Utilities'
  | 'Weather';

export type IOSContentRating = '4+' | '9+' | '12+' | '17+';

export interface IOSAppPrivacy {
  dataTypes: IOSDataType[];
  privacyPractices: {
    dataCollection: 'none' | 'minimal' | 'standard';
    thirdPartySharing: boolean;
    dataEncryption: boolean;
  };
}

export interface IOSDataType {
  type: string;
  purpose: 'App Functionality' | 'Analytics' | 'Advertising' | 'Product Personalization';
  linkedToUser: boolean;
  tracking: boolean;
}

export interface IOSScreenshotDevice {
  id: string;
  name: string;
  devices: string[];
  dimensions: string;
  required: boolean;
  notes?: string;
}

// =============================================================================
// Android Play Store Types
// =============================================================================

export interface AndroidPlayStoreMetadata {
  packageName: string;
  appName: string;
  shortDescription: string;
  fullDescription: string;
  category: AndroidAppCategory;
  secondaryCategory?: AndroidAppCategory;
  contentRating: AndroidContentRating;
  contactDetails: {
    email: string;
    website: string;
    privacyPolicy: string;
    phone?: string;
  };
  pricing: {
    type: 'free' | 'paid' | 'free_with_in_app_purchases';
    subscriptions?: AndroidSubscription[];
  };
  targetSdkVersion: number;
  minSdkVersion: number;
  releaseNotes: ReleaseNotes;
  dataPrivacy: AndroidDataPrivacy;
  featureGraphics: {
    dimensions: string;
    format: string;
    description: string;
  };
  localizations: Record<string, Localization>;
  storePresence: {
    developerName: string;
    physicalAddress: string;
    countriesAvailable: string | string[];
  };
}

export type AndroidAppCategory =
  | 'ART_AND_DESIGN'
  | 'AUTO_AND_VEHICLES'
  | 'BEAUTY'
  | 'BOOKS_AND_REFERENCE'
  | 'BUSINESS'
  | 'COMICS'
  | 'COMMUNICATION'
  | 'DATING'
  | 'EDUCATION'
  | 'ENTERTAINMENT'
  | 'EVENTS'
  | 'FINANCE'
  | 'FOOD_AND_DRINK'
  | 'HEALTH_AND_FITNESS'
  | 'HOUSE_AND_HOME'
  | 'LIBRARIES_AND_DEMO'
  | 'LIFESTYLE'
  | 'MAPS_AND_NAVIGATION'
  | 'MEDICAL'
  | 'MUSIC_AND_AUDIO'
  | 'NEWS_AND_MAGAZINES'
  | 'PARENTING'
  | 'PERSONALIZATION'
  | 'PHOTOGRAPHY'
  | 'PRODUCTIVITY'
  | 'SHOPPING'
  | 'SOCIAL'
  | 'SPORTS'
  | 'TOOLS'
  | 'TRAVEL_AND_LOCAL'
  | 'VIDEO_PLAYERS'
  | 'WEATHER';

export type AndroidContentRating = 'Everyone' | 'Everyone 10+' | 'Teen' | 'Mature 17+' | 'Adults only 18+';

export interface AndroidSubscription {
  id: string;
  name: string;
  priceUSD: number;
  period: 'month' | 'year';
  features: string;
}

export interface AndroidDataPrivacy {
  dataShared: string[];
  dataCollected: AndroidCollectedData[];
  securityPractices: {
    dataEncrypted: boolean;
    dataDeleted: boolean;
    independentSecurityReview: boolean;
  };
}

export interface AndroidCollectedData {
  type: string;
  purpose: string;
  optional: boolean;
}

export interface AndroidScreenshotDevice {
  id: string;
  name: string;
  minDimensions?: string;
  maxDimensions?: string;
  aspectRatios?: string[];
  recommended: string;
  required: boolean;
}

// =============================================================================
// Screenshot Specification Types
// =============================================================================

export interface ScreenshotSpecification {
  id: number;
  name: string;
  filename: string;
  scene: string;
  keyElements: string[];
  callToAction: string;
  priority: 'required' | 'recommended' | 'optional';
}

export interface PreviewVideoSpec {
  required: boolean;
  recommended: boolean;
  ios: {
    duration: string;
    resolution: string;
    format: string;
    codec: string;
  };
  android: {
    duration: string;
    resolution: string;
    format: string;
    notes: string;
  };
  storyboard: VideoStoryboardEntry[];
}

export interface VideoStoryboardEntry {
  timestamp: string;
  scene: string;
  narration: string;
}

export interface ScreenshotSpecifications {
  overview: {
    purpose: string;
    totalRequired: {
      ios: string;
      android: string;
    };
  };
  ios: {
    deviceTypes: IOSScreenshotDevice[];
    formats: {
      allowed: string[];
      colorSpace: string;
      flatten: boolean;
      noAlpha: boolean;
    };
  };
  android: {
    deviceTypes: AndroidScreenshotDevice[];
    formats: {
      allowed: string[];
      maxSize: string;
    };
    featureGraphic: {
      dimensions: string;
      required: boolean;
      notes: string;
    };
  };
  screenshots: ScreenshotSpecification[];
  previewVideo: PreviewVideoSpec;
  designGuidelines: DesignGuidelines;
}

export interface DesignGuidelines {
  textOverlays: {
    font: string;
    maxLines: number;
    position: string;
    contrast: string;
  };
  deviceFrames: {
    optional: boolean;
    recommendation: string;
  };
  branding: {
    appIcon: string;
    colors: string;
  };
  doNot: string[];
}

// =============================================================================
// Submission Status Types
// =============================================================================

export type SubmissionStatus =
  | 'draft'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'ready_for_sale'
  | 'removed';

export interface SubmissionState {
  platform: 'ios' | 'android';
  version: string;
  versionCode?: number;
  status: SubmissionStatus;
  submittedAt?: string;
  reviewStartedAt?: string;
  reviewCompletedAt?: string;
  rejectionReason?: string;
  notes?: string;
}

export interface StoreSubmissionChecklist {
  metadataComplete: boolean;
  screenshotsUploaded: boolean;
  previewVideoUploaded?: boolean;
  privacyPolicyValid: boolean;
  appBinaryUploaded: boolean;
  signingConfigured: boolean;
  inAppPurchasesConfigured?: boolean;
  ageRatingComplete: boolean;
  exportComplianceComplete?: boolean;
  contentRightsConfirmed?: boolean;
}
