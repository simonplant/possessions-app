/**
 * Tests for App Store Metadata Validator
 */

import {
  validateIOSMetadata,
  validateAndroidMetadata,
  validateScreenshots,
  validateSubmissionChecklist,
  validateAllMetadata,
} from '../../store/metadata-validator';
import type {
  IOSAppStoreMetadata,
  AndroidPlayStoreMetadata,
  ScreenshotSpecifications,
  StoreSubmissionChecklist,
} from '../../store/types';

// =============================================================================
// Test Data Factories
// =============================================================================

function createValidIOSMetadata(): IOSAppStoreMetadata {
  return {
    appId: 'app.possessions.inventory',
    appName: 'Possessions',
    subtitle: 'Track Your Belongings',
    primaryCategory: 'Utilities',
    secondaryCategory: 'Lifestyle',
    contentRating: '4+',
    supportUrl: 'https://possessions.app/support',
    privacyPolicyUrl: 'https://possessions.app/privacy',
    marketingUrl: 'https://possessions.app',
    description: {
      short: 'AI-powered inventory management',
      full: 'Possessions helps you catalog and track everything you own. ' +
        'Use AI to quickly add items, organize by location, and find anything instantly.',
    },
    keywords: ['inventory', 'home', 'possessions', 'tracking', 'organization'],
    whatsNew: {
      version: '1.0.0',
      notes: 'Initial release with AI capture, smart organization, and moving workflows.',
    },
    pricing: {
      model: 'freemium',
      freeTier: { id: 'free', name: 'Free', priceUSD: 0, period: 'lifetime', items: 50, properties: 1, features: [] },
    },
    ageRating: {
      rating: '4+',
      descriptors: [],
    },
    appPrivacy: {
      dataTypes: [
        { type: 'Photos', purpose: 'App Functionality', linkedToUser: true, tracking: false },
      ],
      privacyPractices: {
        dataCollection: 'minimal',
        thirdPartySharing: false,
        dataEncryption: true,
      },
    },
    localizations: {
      'en-US': {
        title: 'Possessions',
        shortDescription: 'Track belongings with AI',
      },
    },
  };
}

function createValidAndroidMetadata(): AndroidPlayStoreMetadata {
  return {
    packageName: 'app.possessions.inventory',
    appName: 'Possessions - Home Inventory',
    shortDescription: 'AI-powered inventory management for tracking your belongings.',
    fullDescription: 'Possessions helps you catalog and track everything you own. ' +
      'Use AI to quickly add items, organize by location, and find anything instantly. ' +
      'Perfect for homeowners, renters, and anyone preparing for a move. ' +
      'Features include smart organization, moving workflows, and insurance-ready reports.',
    category: 'HOUSE_AND_HOME',
    contentRating: 'Everyone',
    contactDetails: {
      email: 'support@possessions.app',
      website: 'https://possessions.app',
      privacyPolicy: 'https://possessions.app/privacy',
    },
    pricing: {
      type: 'free_with_in_app_purchases',
      subscriptions: [
        { id: 'personal', name: 'Personal', priceUSD: 49.99, period: 'year', features: 'Unlimited items' },
      ],
    },
    targetSdkVersion: 34,
    minSdkVersion: 24,
    releaseNotes: {
      version: '1.0.0',
      versionCode: 1,
      notes: 'Initial release with AI capture and organization features.',
    },
    dataPrivacy: {
      dataShared: [],
      dataCollected: [
        { type: 'Photos', purpose: 'App functionality', optional: false },
      ],
      securityPractices: {
        dataEncrypted: true,
        dataDeleted: true,
        independentSecurityReview: false,
      },
    },
    featureGraphics: {
      dimensions: '1024x500',
      format: 'PNG',
      description: 'Feature graphic with app logo',
    },
    localizations: {
      'en-US': {
        title: 'Possessions',
        shortDescription: 'Track belongings with AI',
      },
    },
    storePresence: {
      developerName: 'Possessions App',
      physicalAddress: '123 Main St',
      countriesAvailable: 'all',
    },
  };
}

function createValidScreenshotSpecs(): ScreenshotSpecifications {
  return {
    overview: {
      purpose: 'Screenshots for store listings',
      totalRequired: { ios: '10', android: '8' },
    },
    ios: {
      deviceTypes: [
        { id: 'iphone_6_7', name: 'iPhone 6.7"', devices: ['iPhone 14 Pro Max'], dimensions: '1290x2796', required: true },
        { id: 'ipad_pro_12_9', name: 'iPad Pro 12.9"', devices: ['iPad Pro'], dimensions: '2048x2732', required: true },
      ],
      formats: { allowed: ['PNG', 'JPEG'], colorSpace: 'sRGB', flatten: true, noAlpha: true },
    },
    android: {
      deviceTypes: [
        { id: 'phone', name: 'Phone', recommended: '1080x1920', required: true },
      ],
      formats: { allowed: ['PNG', 'JPEG'], maxSize: '8MB' },
      featureGraphic: { dimensions: '1024x500', required: true, notes: 'Required' },
    },
    screenshots: [
      { id: 1, name: 'Dashboard', filename: '01_dashboard', scene: 'Home dashboard', keyElements: [], callToAction: 'Track everything', priority: 'required' },
    ],
    previewVideo: {
      required: false,
      recommended: true,
      ios: { duration: '15-30s', resolution: '1920x1080', format: 'MP4', codec: 'H.264' },
      android: { duration: '30s-2min', resolution: '1080p', format: 'YouTube', notes: '' },
      storyboard: [],
    },
    designGuidelines: {
      textOverlays: { font: 'System', maxLines: 2, position: 'top', contrast: 'high' },
      deviceFrames: { optional: true, recommendation: 'Frameless for store' },
      branding: { appIcon: 'Corner', colors: 'Match theme' },
      doNot: [],
    },
  };
}

// =============================================================================
// iOS Metadata Validation Tests
// =============================================================================

describe('validateIOSMetadata', () => {
  it('should pass valid iOS metadata', () => {
    const metadata = createValidIOSMetadata();
    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail when app name is missing', () => {
    const metadata = createValidIOSMetadata();
    metadata.appName = '';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'appName')).toBe(true);
  });

  it('should fail when app name exceeds 30 characters', () => {
    const metadata = createValidIOSMetadata();
    metadata.appName = 'This App Name Is Way Too Long For iOS';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'appName' && e.message.includes('30'))).toBe(true);
  });

  it('should fail when subtitle exceeds 30 characters', () => {
    const metadata = createValidIOSMetadata();
    metadata.subtitle = 'This Subtitle Is Definitely Way Too Long';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'subtitle')).toBe(true);
  });

  it('should fail when description is missing', () => {
    const metadata = createValidIOSMetadata();
    metadata.description = { short: '', full: '' };

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'description.full')).toBe(true);
  });

  it('should fail when description exceeds 4000 characters', () => {
    const metadata = createValidIOSMetadata();
    metadata.description.full = 'A'.repeat(4001);

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'description.full' && e.message.includes('4000'))).toBe(true);
  });

  it('should fail when keywords exceed 100 characters total', () => {
    const metadata = createValidIOSMetadata();
    metadata.keywords = ['keyword1', 'keyword2', 'keyword3', 'keyword4', 'keyword5',
      'verylongkeyword', 'anotherlongone', 'morewords', 'evenmore', 'toomanywords',
      'this', 'exceeds', 'the', 'limit'];

    const result = validateIOSMetadata(metadata);

    expect(result.errors.some((e) => e.field === 'keywords' && e.message.includes('100'))).toBe(true);
  });

  it('should warn when keywords are empty', () => {
    const metadata = createValidIOSMetadata();
    metadata.keywords = [];

    const result = validateIOSMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'keywords')).toBe(true);
  });

  it('should fail when support URL is missing', () => {
    const metadata = createValidIOSMetadata();
    metadata.supportUrl = '';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'supportUrl')).toBe(true);
  });

  it('should fail when support URL is not HTTPS', () => {
    const metadata = createValidIOSMetadata();
    metadata.supportUrl = 'http://possessions.app/support';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'supportUrl' && e.message.includes('HTTPS'))).toBe(true);
  });

  it('should fail when privacy policy URL is missing', () => {
    const metadata = createValidIOSMetadata();
    metadata.privacyPolicyUrl = '';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'privacyPolicyUrl')).toBe(true);
  });

  it('should fail when primary category is missing', () => {
    const metadata = createValidIOSMetadata();
    // @ts-expect-error - Testing missing value
    metadata.primaryCategory = '';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'primaryCategory')).toBe(true);
  });

  it('should fail when content rating is missing', () => {
    const metadata = createValidIOSMetadata();
    // @ts-expect-error - Testing missing value
    metadata.contentRating = '';

    const result = validateIOSMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'contentRating')).toBe(true);
  });

  it('should warn when release notes are empty', () => {
    const metadata = createValidIOSMetadata();
    metadata.whatsNew = { version: '1.0.0', notes: '' };

    const result = validateIOSMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'whatsNew.notes')).toBe(true);
  });

  it('should warn when app privacy data types are empty', () => {
    const metadata = createValidIOSMetadata();
    metadata.appPrivacy.dataTypes = [];

    const result = validateIOSMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'appPrivacy.dataTypes')).toBe(true);
  });
});

// =============================================================================
// Android Metadata Validation Tests
// =============================================================================

describe('validateAndroidMetadata', () => {
  it('should pass valid Android metadata', () => {
    const metadata = createValidAndroidMetadata();
    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail when app name is missing', () => {
    const metadata = createValidAndroidMetadata();
    metadata.appName = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'appName')).toBe(true);
  });

  it('should fail when app name exceeds 50 characters', () => {
    const metadata = createValidAndroidMetadata();
    metadata.appName = 'This Android App Name Is Definitely Way Too Long For Play Store';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'appName' && e.message.includes('50'))).toBe(true);
  });

  it('should fail when short description is missing', () => {
    const metadata = createValidAndroidMetadata();
    metadata.shortDescription = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'shortDescription')).toBe(true);
  });

  it('should fail when short description exceeds 80 characters', () => {
    const metadata = createValidAndroidMetadata();
    metadata.shortDescription = 'A'.repeat(81);

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'shortDescription' && e.message.includes('80'))).toBe(true);
  });

  it('should fail when full description is too short', () => {
    const metadata = createValidAndroidMetadata();
    metadata.fullDescription = 'Too short';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'fullDescription' && e.message.includes('100'))).toBe(true);
  });

  it('should fail when full description exceeds 4000 characters', () => {
    const metadata = createValidAndroidMetadata();
    metadata.fullDescription = 'A'.repeat(4001);

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'fullDescription' && e.message.includes('4000'))).toBe(true);
  });

  it('should fail when contact email is missing', () => {
    const metadata = createValidAndroidMetadata();
    metadata.contactDetails.email = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'contactDetails.email')).toBe(true);
  });

  it('should fail when contact email is invalid', () => {
    const metadata = createValidAndroidMetadata();
    metadata.contactDetails.email = 'invalid-email';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'contactDetails.email' && e.message.includes('valid'))).toBe(true);
  });

  it('should fail when privacy policy URL is missing', () => {
    const metadata = createValidAndroidMetadata();
    metadata.contactDetails.privacyPolicy = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'contactDetails.privacyPolicy')).toBe(true);
  });

  it('should fail when package name is missing', () => {
    const metadata = createValidAndroidMetadata();
    metadata.packageName = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'packageName')).toBe(true);
  });

  it('should fail when package name is invalid', () => {
    const metadata = createValidAndroidMetadata();
    metadata.packageName = 'InvalidPackageName';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'packageName' && e.message.includes('reverse domain'))).toBe(true);
  });

  it('should fail when category is missing', () => {
    const metadata = createValidAndroidMetadata();
    // @ts-expect-error - Testing missing value
    metadata.category = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'category')).toBe(true);
  });

  it('should fail when content rating is missing', () => {
    const metadata = createValidAndroidMetadata();
    // @ts-expect-error - Testing missing value
    metadata.contentRating = '';

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'contentRating')).toBe(true);
  });

  it('should warn when target SDK is too low', () => {
    const metadata = createValidAndroidMetadata();
    metadata.targetSdkVersion = 30;

    const result = validateAndroidMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'targetSdkVersion')).toBe(true);
  });

  it('should warn when min SDK is very low', () => {
    const metadata = createValidAndroidMetadata();
    metadata.minSdkVersion = 19;

    const result = validateAndroidMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'minSdkVersion')).toBe(true);
  });

  it('should fail when release notes exceed 500 characters', () => {
    const metadata = createValidAndroidMetadata();
    metadata.releaseNotes.notes = 'A'.repeat(501);

    const result = validateAndroidMetadata(metadata);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'releaseNotes.notes' && e.message.includes('500'))).toBe(true);
  });

  it('should warn when data privacy is not specified', () => {
    const metadata = createValidAndroidMetadata();
    metadata.dataPrivacy.dataCollected = [];

    const result = validateAndroidMetadata(metadata);

    expect(result.warnings.some((w) => w.field === 'dataPrivacy.dataCollected')).toBe(true);
  });
});

// =============================================================================
// Screenshot Validation Tests
// =============================================================================

describe('validateScreenshots', () => {
  it('should pass when all required screenshots are present', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'ios_iphone_6_7': ['screenshot1.png', 'screenshot2.png'],
      'ios_ipad_pro_12_9': ['screenshot1.png', 'screenshot2.png'],
      'android_phone': ['screenshot1.png', 'screenshot2.png'],
      'android_feature_graphic': ['feature.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail when required iOS screenshots are missing', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'android_phone': ['screenshot1.png', 'screenshot2.png'],
      'android_feature_graphic': ['feature.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('ios.iphone_6_7'))).toBe(true);
  });

  it('should fail when required Android screenshots are missing', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'ios_iphone_6_7': ['screenshot1.png', 'screenshot2.png'],
      'ios_ipad_pro_12_9': ['screenshot1.png', 'screenshot2.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('android.phone'))).toBe(true);
    expect(result.errors.some((e) => e.field.includes('android.featureGraphic'))).toBe(true);
  });

  it('should fail when Android screenshots have less than 2', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'ios_iphone_6_7': ['screenshot1.png', 'screenshot2.png'],
      'ios_ipad_pro_12_9': ['screenshot1.png', 'screenshot2.png'],
      'android_phone': ['screenshot1.png'], // Only 1
      'android_feature_graphic': ['feature.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('android.phone') && e.message.includes('2'))).toBe(true);
  });

  it('should warn when iOS screenshots have only 1', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'ios_iphone_6_7': ['screenshot1.png'], // Only 1
      'ios_ipad_pro_12_9': ['screenshot1.png', 'screenshot2.png'],
      'android_phone': ['screenshot1.png', 'screenshot2.png'],
      'android_feature_graphic': ['feature.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.warnings.some((w) => w.field.includes('ios.iphone_6_7') && w.message.includes('2'))).toBe(true);
  });

  it('should fail when feature graphic is missing', () => {
    const specs = createValidScreenshotSpecs();
    const uploaded = {
      'ios_iphone_6_7': ['screenshot1.png', 'screenshot2.png'],
      'ios_ipad_pro_12_9': ['screenshot1.png', 'screenshot2.png'],
      'android_phone': ['screenshot1.png', 'screenshot2.png'],
    };

    const result = validateScreenshots(specs, uploaded);

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('featureGraphic'))).toBe(true);
  });
});

// =============================================================================
// Submission Checklist Validation Tests
// =============================================================================

describe('validateSubmissionChecklist', () => {
  it('should pass when all required items are complete', () => {
    const checklist: StoreSubmissionChecklist = {
      metadataComplete: true,
      screenshotsUploaded: true,
      previewVideoUploaded: true,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      inAppPurchasesConfigured: true,
      ageRatingComplete: true,
      exportComplianceComplete: true,
      contentRightsConfirmed: true,
    };

    const result = validateSubmissionChecklist(checklist, 'ios');

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail when metadata is incomplete', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: false,
      screenshotsUploaded: true,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      ageRatingComplete: true,
    };

    const result = validateSubmissionChecklist(checklist, 'ios');

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'metadataComplete')).toBe(true);
  });

  it('should fail when screenshots are not uploaded', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: true,
      screenshotsUploaded: false,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      ageRatingComplete: true,
    };

    const result = validateSubmissionChecklist(checklist, 'android');

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'screenshotsUploaded')).toBe(true);
  });

  it('should fail when app binary is not uploaded', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: true,
      screenshotsUploaded: true,
      privacyPolicyValid: true,
      appBinaryUploaded: false,
      signingConfigured: true,
      ageRatingComplete: true,
    };

    const result = validateSubmissionChecklist(checklist, 'ios');

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'appBinaryUploaded')).toBe(true);
  });

  it('should require export compliance for iOS', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: true,
      screenshotsUploaded: true,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      ageRatingComplete: true,
      exportComplianceComplete: false,
    };

    const result = validateSubmissionChecklist(checklist, 'ios');

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'exportComplianceComplete')).toBe(true);
  });

  it('should not require export compliance for Android', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: true,
      screenshotsUploaded: true,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      ageRatingComplete: true,
      exportComplianceComplete: false,
    };

    const result = validateSubmissionChecklist(checklist, 'android');

    // Should not have export compliance error for Android
    expect(result.errors.some((e) => e.field === 'exportComplianceComplete')).toBe(false);
  });

  it('should warn when preview video is not uploaded', () => {
    const checklist: Partial<StoreSubmissionChecklist> = {
      metadataComplete: true,
      screenshotsUploaded: true,
      previewVideoUploaded: false,
      privacyPolicyValid: true,
      appBinaryUploaded: true,
      signingConfigured: true,
      ageRatingComplete: true,
      exportComplianceComplete: true,
    };

    const result = validateSubmissionChecklist(checklist, 'ios');

    expect(result.warnings.some((w) => w.field === 'previewVideoUploaded')).toBe(true);
  });
});

// =============================================================================
// Combined Validation Tests
// =============================================================================

describe('validateAllMetadata', () => {
  it('should validate all metadata together', () => {
    const iosMetadata = createValidIOSMetadata();
    const androidMetadata = createValidAndroidMetadata();
    const screenshotSpecs = createValidScreenshotSpecs();
    const uploadedScreenshots = {
      'ios_iphone_6_7': ['s1.png', 's2.png'],
      'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
      'android_phone': ['s1.png', 's2.png'],
      'android_feature_graphic': ['f.png'],
    };

    const result = validateAllMetadata(iosMetadata, androidMetadata, screenshotSpecs, uploadedScreenshots);

    expect(result.ios.valid).toBe(true);
    expect(result.android.valid).toBe(true);
    expect(result.screenshots.valid).toBe(true);
    expect(result.overallValid).toBe(true);
  });

  it('should report overall invalid when iOS fails', () => {
    const iosMetadata = createValidIOSMetadata();
    iosMetadata.appName = ''; // Invalid
    const androidMetadata = createValidAndroidMetadata();
    const screenshotSpecs = createValidScreenshotSpecs();
    const uploadedScreenshots = {
      'ios_iphone_6_7': ['s1.png', 's2.png'],
      'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
      'android_phone': ['s1.png', 's2.png'],
      'android_feature_graphic': ['f.png'],
    };

    const result = validateAllMetadata(iosMetadata, androidMetadata, screenshotSpecs, uploadedScreenshots);

    expect(result.ios.valid).toBe(false);
    expect(result.overallValid).toBe(false);
  });

  it('should report overall invalid when Android fails', () => {
    const iosMetadata = createValidIOSMetadata();
    const androidMetadata = createValidAndroidMetadata();
    androidMetadata.packageName = 'invalid'; // Invalid
    const screenshotSpecs = createValidScreenshotSpecs();
    const uploadedScreenshots = {
      'ios_iphone_6_7': ['s1.png', 's2.png'],
      'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
      'android_phone': ['s1.png', 's2.png'],
      'android_feature_graphic': ['f.png'],
    };

    const result = validateAllMetadata(iosMetadata, androidMetadata, screenshotSpecs, uploadedScreenshots);

    expect(result.android.valid).toBe(false);
    expect(result.overallValid).toBe(false);
  });

  it('should report overall invalid when screenshots fail', () => {
    const iosMetadata = createValidIOSMetadata();
    const androidMetadata = createValidAndroidMetadata();
    const screenshotSpecs = createValidScreenshotSpecs();
    const uploadedScreenshots = {}; // No screenshots

    const result = validateAllMetadata(iosMetadata, androidMetadata, screenshotSpecs, uploadedScreenshots);

    expect(result.screenshots.valid).toBe(false);
    expect(result.overallValid).toBe(false);
  });
});
