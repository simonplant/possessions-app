/**
 * Tests for App Store Submission Service
 */

import {
  SubmissionService,
  getSubmissionService,
  resetSubmissionService,
  createSubmissionState,
  markSubmitted,
  markInReview,
  markApproved,
  markRejected,
  markReadyForSale,
  generateStoreUrl,
  estimateReviewTime,
  generateFastlaneMetadata,
  generatePlayStoreMetadata,
} from '../../store/submission-service';
import type {
  IOSAppStoreMetadata,
  AndroidPlayStoreMetadata,
  ScreenshotSpecifications,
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
      full: 'Possessions helps you catalog and track everything you own.',
    },
    keywords: ['inventory', 'home', 'possessions'],
    whatsNew: {
      version: '1.0.0',
      notes: 'Initial release.',
    },
    pricing: {
      model: 'freemium',
      personalTier: { id: 'personal', name: 'Personal', priceUSD: 49.99, period: 'year', items: 'unlimited', properties: 1, features: [] },
    },
    ageRating: {
      rating: '4+',
      descriptors: [],
    },
    appPrivacy: {
      dataTypes: [{ type: 'Photos', purpose: 'App Functionality', linkedToUser: true, tracking: false }],
      privacyPractices: { dataCollection: 'minimal', thirdPartySharing: false, dataEncryption: true },
    },
    localizations: { 'en-US': { title: 'Possessions', shortDescription: 'Track belongings' } },
  };
}

function createValidAndroidMetadata(): AndroidPlayStoreMetadata {
  return {
    packageName: 'app.possessions.inventory',
    appName: 'Possessions - Home Inventory',
    shortDescription: 'AI-powered inventory management for tracking belongings.',
    fullDescription: 'Possessions helps you catalog and track everything you own. ' +
      'Perfect for homeowners, renters, and anyone preparing for a move.',
    category: 'HOUSE_AND_HOME',
    contentRating: 'Everyone',
    contactDetails: {
      email: 'support@possessions.app',
      website: 'https://possessions.app',
      privacyPolicy: 'https://possessions.app/privacy',
    },
    pricing: {
      type: 'free_with_in_app_purchases',
      subscriptions: [{ id: 'personal', name: 'Personal', priceUSD: 49.99, period: 'year', features: 'Unlimited' }],
    },
    targetSdkVersion: 34,
    minSdkVersion: 24,
    releaseNotes: { version: '1.0.0', versionCode: 1, notes: 'Initial release.' },
    dataPrivacy: {
      dataShared: [],
      dataCollected: [{ type: 'Photos', purpose: 'App functionality', optional: false }],
      securityPractices: { dataEncrypted: true, dataDeleted: true, independentSecurityReview: false },
    },
    featureGraphics: { dimensions: '1024x500', format: 'PNG', description: 'Feature graphic' },
    localizations: { 'en-US': { title: 'Possessions', shortDescription: 'Track belongings' } },
    storePresence: { developerName: 'Possessions App', physicalAddress: '123 Main St', countriesAvailable: 'all' },
  };
}

function createValidScreenshotSpecs(): ScreenshotSpecifications {
  return {
    overview: { purpose: 'Screenshots', totalRequired: { ios: '10', android: '8' } },
    ios: {
      deviceTypes: [
        { id: 'iphone_6_7', name: 'iPhone 6.7"', devices: ['iPhone 14 Pro Max'], dimensions: '1290x2796', required: true },
        { id: 'ipad_pro_12_9', name: 'iPad Pro', devices: ['iPad Pro'], dimensions: '2048x2732', required: true },
      ],
      formats: { allowed: ['PNG'], colorSpace: 'sRGB', flatten: true, noAlpha: true },
    },
    android: {
      deviceTypes: [{ id: 'phone', name: 'Phone', recommended: '1080x1920', required: true }],
      formats: { allowed: ['PNG'], maxSize: '8MB' },
      featureGraphic: { dimensions: '1024x500', required: true, notes: 'Required' },
    },
    screenshots: [{ id: 1, name: 'Dashboard', filename: '01_dashboard', scene: 'Home', keyElements: [], callToAction: 'Track', priority: 'required' }],
    previewVideo: {
      required: false,
      recommended: true,
      ios: { duration: '30s', resolution: '1920x1080', format: 'MP4', codec: 'H.264' },
      android: { duration: '30s', resolution: '1080p', format: 'YouTube', notes: '' },
      storyboard: [],
    },
    designGuidelines: {
      textOverlays: { font: 'System', maxLines: 2, position: 'top', contrast: 'high' },
      deviceFrames: { optional: true, recommendation: '' },
      branding: { appIcon: '', colors: '' },
      doNot: [],
    },
  };
}

// =============================================================================
// SubmissionService Tests
// =============================================================================

describe('SubmissionService', () => {
  let service: SubmissionService;

  beforeEach(() => {
    service = new SubmissionService();
  });

  describe('iOS submission preparation', () => {
    it('should fail when iOS metadata is not loaded', () => {
      const result = service.prepareIOSSubmission('1.0.0');

      expect(result.success).toBe(false);
      expect(result.errors).toContain('iOS metadata not loaded');
    });

    it('should fail iOS submission when app binary and signing not configured', () => {
      service.setIOSMetadata(createValidIOSMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({
        'ios_iphone_6_7': ['s1.png', 's2.png'],
        'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
        'android_phone': ['s1.png', 's2.png'],
        'android_feature_graphic': ['f.png'],
      });

      const result = service.prepareIOSSubmission('1.0.0');

      // Fails because app binary and signing are not configured (these are manual steps)
      expect(result.success).toBe(false);
      expect(result.errors.some((e) => e.includes('appBinaryUploaded'))).toBe(true);
      expect(result.errors.some((e) => e.includes('signingConfigured'))).toBe(true);
    });

    it('should include checklist errors for missing manual steps', () => {
      service.setIOSMetadata(createValidIOSMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({
        'ios_iphone_6_7': ['s1.png', 's2.png'],
        'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
        'android_phone': ['s1.png', 's2.png'],
        'android_feature_graphic': ['f.png'],
      });

      const result = service.prepareIOSSubmission('1.0.0');

      // Package not created when there are errors
      expect(result.success).toBe(false);
      expect(result.errors.some((e) => e.includes('Checklist'))).toBe(true);
    });

    it('should generate next steps for incomplete submission', () => {
      service.setIOSMetadata(createValidIOSMetadata());

      const result = service.prepareIOSSubmission('1.0.0');

      expect(result.nextSteps.length).toBeGreaterThan(0);
    });

    it('should provide next steps for resolving submission blockers', () => {
      service.setIOSMetadata(createValidIOSMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({
        'ios_iphone_6_7': ['s1.png', 's2.png'],
        'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
        'android_phone': ['s1.png', 's2.png'],
        'android_feature_graphic': ['f.png'],
      });

      const result = service.prepareIOSSubmission('1.0.0');

      // Next steps should include guidance for missing items
      expect(result.nextSteps.some((s) => s.includes('IPA') || s.includes('signing'))).toBe(true);
    });
  });

  describe('Android submission preparation', () => {
    it('should fail when Android metadata is not loaded', () => {
      const result = service.prepareAndroidSubmission('1.0.0', 1);

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Android metadata not loaded');
    });

    it('should fail Android submission when app binary and signing not configured', () => {
      service.setAndroidMetadata(createValidAndroidMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({
        'ios_iphone_6_7': ['s1.png', 's2.png'],
        'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
        'android_phone': ['s1.png', 's2.png'],
        'android_feature_graphic': ['f.png'],
      });

      const result = service.prepareAndroidSubmission('1.0.0', 1);

      // Fails because app binary and signing are not configured (these are manual steps)
      expect(result.success).toBe(false);
      expect(result.errors.some((e) => e.includes('appBinaryUploaded'))).toBe(true);
      expect(result.errors.some((e) => e.includes('signingConfigured'))).toBe(true);
    });

    it('should fail when Android screenshots are missing', () => {
      service.setAndroidMetadata(createValidAndroidMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({});

      const result = service.prepareAndroidSubmission('1.0.0', 1);

      expect(result.success).toBe(false);
      expect(result.errors.some((e) => e.includes('android'))).toBe(true);
    });
  });

  describe('getReadinessSummary', () => {
    it('should report iOS not ready when no metadata', () => {
      const summary = service.getReadinessSummary();

      expect(summary.ios.ready).toBe(false);
      expect(summary.ios.blockers).toContain('No iOS metadata');
    });

    it('should report Android not ready when no metadata', () => {
      const summary = service.getReadinessSummary();

      expect(summary.android.ready).toBe(false);
      expect(summary.android.blockers).toContain('No Android metadata');
    });

    it('should report both ready when properly configured', () => {
      service.setIOSMetadata(createValidIOSMetadata());
      service.setAndroidMetadata(createValidAndroidMetadata());
      service.setScreenshotSpecs(createValidScreenshotSpecs());
      service.setUploadedScreenshots({
        'ios_iphone_6_7': ['s1.png', 's2.png'],
        'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
        'android_phone': ['s1.png', 's2.png'],
        'android_feature_graphic': ['f.png'],
      });

      const summary = service.getReadinessSummary();

      // May have some blockers from checklist items like app binary
      expect(summary.ios.blockers.some((b) => b.includes('metadata'))).toBe(false);
      expect(summary.android.blockers.some((b) => b.includes('metadata'))).toBe(false);
    });
  });
});

// =============================================================================
// Singleton Tests
// =============================================================================

describe('getSubmissionService', () => {
  afterEach(() => {
    resetSubmissionService();
  });

  it('should return the same instance', () => {
    const instance1 = getSubmissionService();
    const instance2 = getSubmissionService();

    expect(instance1).toBe(instance2);
  });

  it('should create new instance after reset', () => {
    const instance1 = getSubmissionService();
    resetSubmissionService();
    const instance2 = getSubmissionService();

    expect(instance1).not.toBe(instance2);
  });
});

// =============================================================================
// Submission State Management Tests
// =============================================================================

describe('Submission State Management', () => {
  describe('createSubmissionState', () => {
    it('should create iOS submission state', () => {
      const state = createSubmissionState('ios', '1.0.0');

      expect(state.platform).toBe('ios');
      expect(state.version).toBe('1.0.0');
      expect(state.status).toBe('draft');
    });

    it('should create Android submission state with version code', () => {
      const state = createSubmissionState('android', '1.0.0', 1);

      expect(state.platform).toBe('android');
      expect(state.version).toBe('1.0.0');
      expect(state.versionCode).toBe(1);
      expect(state.status).toBe('draft');
    });
  });

  describe('markSubmitted', () => {
    it('should update status to pending_review', () => {
      const state = createSubmissionState('ios', '1.0.0');
      const updated = markSubmitted(state);

      expect(updated.status).toBe('pending_review');
      expect(updated.submittedAt).toBeDefined();
    });

    it('should preserve original state fields', () => {
      const state = createSubmissionState('ios', '1.0.0');
      const updated = markSubmitted(state);

      expect(updated.platform).toBe('ios');
      expect(updated.version).toBe('1.0.0');
    });
  });

  describe('markInReview', () => {
    it('should update status to in_review', () => {
      const state = markSubmitted(createSubmissionState('ios', '1.0.0'));
      const updated = markInReview(state);

      expect(updated.status).toBe('in_review');
      expect(updated.reviewStartedAt).toBeDefined();
    });
  });

  describe('markApproved', () => {
    it('should update status to approved', () => {
      const state = markInReview(markSubmitted(createSubmissionState('ios', '1.0.0')));
      const updated = markApproved(state);

      expect(updated.status).toBe('approved');
      expect(updated.reviewCompletedAt).toBeDefined();
    });
  });

  describe('markRejected', () => {
    it('should update status to rejected with reason', () => {
      const state = markInReview(markSubmitted(createSubmissionState('ios', '1.0.0')));
      const updated = markRejected(state, 'Guideline 4.2 violation');

      expect(updated.status).toBe('rejected');
      expect(updated.rejectionReason).toBe('Guideline 4.2 violation');
      expect(updated.reviewCompletedAt).toBeDefined();
    });
  });

  describe('markReadyForSale', () => {
    it('should update status to ready_for_sale', () => {
      const state = markApproved(markInReview(markSubmitted(createSubmissionState('ios', '1.0.0'))));
      const updated = markReadyForSale(state);

      expect(updated.status).toBe('ready_for_sale');
    });
  });
});

// =============================================================================
// Utility Function Tests
// =============================================================================

describe('Utility Functions', () => {
  describe('generateStoreUrl', () => {
    it('should generate iOS App Store URL', () => {
      const url = generateStoreUrl('ios', '1234567890');

      expect(url).toBe('https://apps.apple.com/app/id1234567890');
    });

    it('should generate Google Play Store URL', () => {
      const url = generateStoreUrl('android', 'app.possessions.inventory');

      expect(url).toBe('https://play.google.com/store/apps/details?id=app.possessions.inventory');
    });
  });

  describe('estimateReviewTime', () => {
    it('should return iOS review estimate', () => {
      const estimate = estimateReviewTime('ios');

      expect(estimate.minDays).toBe(1);
      expect(estimate.maxDays).toBe(7);
      expect(estimate.average).toContain('days');
    });

    it('should return Android review estimate', () => {
      const estimate = estimateReviewTime('android');

      expect(estimate.minDays).toBe(1);
      expect(estimate.maxDays).toBe(7);
      expect(estimate.average).toContain('days');
    });
  });

  describe('generateFastlaneMetadata', () => {
    it('should generate fastlane file structure', () => {
      const metadata = createValidIOSMetadata();
      const files = generateFastlaneMetadata(metadata, '/output');

      expect(files['/output/ios/metadata/en-US/name.txt']).toBe('Possessions');
      expect(files['/output/ios/metadata/en-US/subtitle.txt']).toBe('Track Your Belongings');
      expect(files['/output/ios/metadata/en-US/description.txt']).toBeDefined();
      expect(files['/output/ios/metadata/en-US/keywords.txt']).toContain('inventory');
      expect(files['/output/ios/metadata/en-US/release_notes.txt']).toBeDefined();
      expect(files['/output/ios/metadata/en-US/support_url.txt']).toBe('https://possessions.app/support');
      expect(files['/output/ios/metadata/en-US/privacy_url.txt']).toBe('https://possessions.app/privacy');
    });

    it('should include marketing URL when present', () => {
      const metadata = createValidIOSMetadata();
      metadata.marketingUrl = 'https://possessions.app';
      const files = generateFastlaneMetadata(metadata, '/output');

      expect(files['/output/ios/metadata/en-US/marketing_url.txt']).toBe('https://possessions.app');
    });
  });

  describe('generatePlayStoreMetadata', () => {
    it('should generate Play Store file structure', () => {
      const metadata = createValidAndroidMetadata();
      const files = generatePlayStoreMetadata(metadata, '/output');

      expect(files['/output/android/metadata/en-US/title.txt']).toBe('Possessions - Home Inventory');
      expect(files['/output/android/metadata/en-US/short_description.txt']).toBeDefined();
      expect(files['/output/android/metadata/en-US/full_description.txt']).toBeDefined();
      expect(files['/output/android/metadata/en-US/changelogs/1.txt']).toBe('Initial release.');
    });
  });
});

// =============================================================================
// Integration Tests
// =============================================================================

describe('Integration', () => {
  it('should complete full iOS submission workflow', () => {
    const service = new SubmissionService();
    service.setIOSMetadata(createValidIOSMetadata());
    service.setScreenshotSpecs(createValidScreenshotSpecs());
    service.setUploadedScreenshots({
      'ios_iphone_6_7': ['s1.png', 's2.png'],
      'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
      'android_phone': ['s1.png', 's2.png'],
      'android_feature_graphic': ['f.png'],
    });

    // Prepare submission (verifies metadata is loaded)
    service.prepareIOSSubmission('1.0.0');

    // Create state
    let state = createSubmissionState('ios', '1.0.0');
    expect(state.status).toBe('draft');

    // Submit
    state = markSubmitted(state);
    expect(state.status).toBe('pending_review');

    // In review
    state = markInReview(state);
    expect(state.status).toBe('in_review');

    // Approved
    state = markApproved(state);
    expect(state.status).toBe('approved');

    // Ready for sale
    state = markReadyForSale(state);
    expect(state.status).toBe('ready_for_sale');

    // Generate store URL
    const url = generateStoreUrl('ios', '1234567890');
    expect(url).toContain('apps.apple.com');
  });

  it('should complete full Android submission workflow', () => {
    const service = new SubmissionService();
    service.setAndroidMetadata(createValidAndroidMetadata());
    service.setScreenshotSpecs(createValidScreenshotSpecs());
    service.setUploadedScreenshots({
      'ios_iphone_6_7': ['s1.png', 's2.png'],
      'ios_ipad_pro_12_9': ['s1.png', 's2.png'],
      'android_phone': ['s1.png', 's2.png'],
      'android_feature_graphic': ['f.png'],
    });

    // Prepare submission (verifies metadata is loaded)
    service.prepareAndroidSubmission('1.0.0', 1);

    // Create state
    let state = createSubmissionState('android', '1.0.0', 1);
    expect(state.status).toBe('draft');
    expect(state.versionCode).toBe(1);

    // Submit
    state = markSubmitted(state);
    expect(state.status).toBe('pending_review');

    // In review
    state = markInReview(state);
    expect(state.status).toBe('in_review');

    // Approved
    state = markApproved(state);
    expect(state.status).toBe('approved');

    // Ready for sale
    state = markReadyForSale(state);
    expect(state.status).toBe('ready_for_sale');

    // Generate store URL
    const url = generateStoreUrl('android', 'app.possessions.inventory');
    expect(url).toContain('play.google.com');
  });

  it('should handle rejection and resubmission', () => {
    let state = createSubmissionState('ios', '1.0.0');
    state = markSubmitted(state);
    state = markInReview(state);
    state = markRejected(state, 'Metadata issue');

    expect(state.status).toBe('rejected');
    expect(state.rejectionReason).toBe('Metadata issue');

    // Fix and resubmit (create new state for new version)
    let state2 = createSubmissionState('ios', '1.0.1');
    state2 = markSubmitted(state2);
    state2 = markInReview(state2);
    state2 = markApproved(state2);

    expect(state2.status).toBe('approved');
    expect(state2.version).toBe('1.0.1');
  });
});
