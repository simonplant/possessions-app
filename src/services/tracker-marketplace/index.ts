/**
 * Tracker Marketplace Service
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 *
 * Provides:
 * - Recommended tracker products based on use case (moving, storage, daily)
 * - Affiliate links for AirTag, Tile, and other trackers
 * - Pairing guides per tracker type
 * - Use case explanations for moving/storage contexts
 * - Purchase conversion tracking via IntegrationService
 * - Premium tier upsell for advanced tracker features
 */

import { Database } from '@/db/client';
import { IntegrationService, IntegrationContext } from '@/services/integration';
import { logError, logWarning } from '@/lib/error-logger';
import { TrackerType } from '@/db/schema/trackers';

// ============================================
// Types
// ============================================

/**
 * Tracker product for the marketplace
 */
export interface TrackerProduct {
  id: string;
  brand: 'Apple' | 'Tile' | 'Samsung' | 'Chipolo';
  model: string;
  name: string;
  description: string;
  imageUrl: string;
  trackerType: TrackerType;
  features: string[];
  priceUsd: number;
  affiliateUrl: string;
  pairingGuideUrl: string;
  useCases: TrackerUseCase[];
  rating: number;
  reviewCount: number;
  inStock: boolean;
  batteryType: 'replaceable' | 'rechargeable' | 'non-replaceable';
  batteryLifeMonths: number;
  waterResistant: boolean;
  findNetwork: 'apple' | 'tile' | 'samsung' | 'none';
  rangeMeters: number;
}

/**
 * Use cases for tracker recommendations
 */
export type TrackerUseCase =
  | 'moving'
  | 'storage'
  | 'travel'
  | 'daily'
  | 'valuables'
  | 'pets'
  | 'vehicles';

/**
 * Container context for recommendations
 */
export interface ContainerContext {
  type?: 'box' | 'suitcase' | 'bin' | 'crate' | 'bag' | 'other';
  isForMoving?: boolean;
  isForStorage?: boolean;
  hasValuables?: boolean;
  totalValue?: number;
}

/**
 * Tracker recommendation
 */
export interface TrackerRecommendation {
  tracker: TrackerProduct;
  reason: string;
  matchScore: number;
  useCaseBenefit: string;
}

/**
 * Pairing guide step
 */
export interface PairingGuideStep {
  stepNumber: number;
  title: string;
  description: string;
  imageUrl?: string;
  tip?: string;
}

/**
 * Complete pairing guide for a tracker type
 */
export interface PairingGuide {
  trackerType: TrackerType;
  trackerName: string;
  estimatedTimeMinutes: number;
  requirements: string[];
  steps: PairingGuideStep[];
  troubleshootingTips: string[];
}

/**
 * Premium feature info for upsell
 */
export interface PremiumTrackerFeature {
  feature: string;
  description: string;
  freeLimit?: string;
  premiumBenefit: string;
}

/**
 * Click tracking result
 */
export interface TrackClickResult {
  success: boolean;
  clickId?: string;
  error?: string;
}

/**
 * Conversion tracking result
 */
export interface TrackConversionResult {
  success: boolean;
  error?: string;
}

// ============================================
// Static Product Data
// ============================================

/**
 * Static tracker product catalog
 * Affiliate links populated with real IDs in production
 */
const TRACKER_PRODUCTS: TrackerProduct[] = [
  // Apple AirTag
  {
    id: 'apple-airtag-1pack',
    brand: 'Apple',
    model: 'AirTag',
    name: 'Apple AirTag',
    description:
      'Precision finding with Ultra Wideband technology. Leverages the Find My network with over a billion devices worldwide.',
    imageUrl: '/images/trackers/apple-airtag.png',
    trackerType: 'airtag',
    features: [
      'Precision Finding with UWB',
      'Find My network (1B+ devices)',
      'Water and dust resistant (IP67)',
      'Replaceable CR2032 battery',
      'Built-in speaker for audio locating',
      'Privacy features with anti-stalking alerts',
    ],
    priceUsd: 29.0,
    affiliateUrl: 'https://www.amazon.com/dp/B0D54JZTHY?tag=possessions-20',
    pairingGuideUrl: 'https://support.apple.com/en-us/HT212331',
    useCases: ['travel', 'daily', 'valuables', 'moving'],
    rating: 4.7,
    reviewCount: 89432,
    inStock: true,
    batteryType: 'replaceable',
    batteryLifeMonths: 12,
    waterResistant: true,
    findNetwork: 'apple',
    rangeMeters: 10,
  },
  {
    id: 'apple-airtag-4pack',
    brand: 'Apple',
    model: 'AirTag (4 Pack)',
    name: 'Apple AirTag 4 Pack',
    description:
      'Best value for tracking multiple containers during a move. Same precision finding technology at a better per-unit price.',
    imageUrl: '/images/trackers/apple-airtag-4pack.png',
    trackerType: 'airtag',
    features: [
      'Four AirTags for multi-item tracking',
      'Precision Finding with UWB',
      'Find My network (1B+ devices)',
      'Great for moving boxes',
      'Each lasts over a year',
      'Save $17 vs buying individually',
    ],
    priceUsd: 99.0,
    affiliateUrl: 'https://www.amazon.com/dp/B0D4306PQ7?tag=possessions-20',
    pairingGuideUrl: 'https://support.apple.com/en-us/HT212331',
    useCases: ['moving', 'storage', 'travel'],
    rating: 4.7,
    reviewCount: 45621,
    inStock: true,
    batteryType: 'replaceable',
    batteryLifeMonths: 12,
    waterResistant: true,
    findNetwork: 'apple',
    rangeMeters: 10,
  },

  // Tile Products
  {
    id: 'tile-mate-2024',
    brand: 'Tile',
    model: 'Mate (2024)',
    name: 'Tile Mate (2024)',
    description:
      'Versatile Bluetooth tracker that works with both iOS and Android. Compact design fits anywhere.',
    imageUrl: '/images/trackers/tile-mate.png',
    trackerType: 'tile',
    features: [
      'Works with iOS and Android',
      '250ft Bluetooth range',
      'Water resistant (IP67)',
      '3-year non-replaceable battery',
      'Loud ring to find items',
      'Tile network crowd-finding',
    ],
    priceUsd: 24.99,
    affiliateUrl: 'https://www.amazon.com/dp/B0CJXDC5RK?tag=possessions-20',
    pairingGuideUrl: 'https://tileteam.zendesk.com/hc/en-us/articles/200550728',
    useCases: ['daily', 'travel', 'valuables'],
    rating: 4.4,
    reviewCount: 34521,
    inStock: true,
    batteryType: 'non-replaceable',
    batteryLifeMonths: 36,
    waterResistant: true,
    findNetwork: 'tile',
    rangeMeters: 76,
  },
  {
    id: 'tile-pro-2024',
    brand: 'Tile',
    model: 'Pro (2024)',
    name: 'Tile Pro (2024)',
    description:
      'Most powerful Tile tracker with the longest range. Perfect for items you need to find from far away.',
    imageUrl: '/images/trackers/tile-pro.png',
    trackerType: 'tile',
    features: [
      '400ft Bluetooth range (longest)',
      'Works with iOS and Android',
      'Water resistant (IP67)',
      'Replaceable CR2032 battery',
      'Loudest ring in Tile lineup',
      'Premium Tile network features',
    ],
    priceUsd: 34.99,
    affiliateUrl: 'https://www.amazon.com/dp/B0CJXF57KK?tag=possessions-20',
    pairingGuideUrl: 'https://tileteam.zendesk.com/hc/en-us/articles/200550728',
    useCases: ['storage', 'valuables', 'vehicles'],
    rating: 4.5,
    reviewCount: 28934,
    inStock: true,
    batteryType: 'replaceable',
    batteryLifeMonths: 12,
    waterResistant: true,
    findNetwork: 'tile',
    rangeMeters: 122,
  },
  {
    id: 'tile-slim-2024',
    brand: 'Tile',
    model: 'Slim (2024)',
    name: 'Tile Slim (2024)',
    description:
      'Thin as two credit cards. Fits perfectly in wallets, laptop sleeves, and flat containers.',
    imageUrl: '/images/trackers/tile-slim.png',
    trackerType: 'tile',
    features: [
      'Credit card thin design',
      '250ft Bluetooth range',
      'Works with iOS and Android',
      '3-year non-replaceable battery',
      'Perfect for wallets/sleeves',
      'Water resistant (IPX7)',
    ],
    priceUsd: 29.99,
    affiliateUrl: 'https://www.amazon.com/dp/B0CJXBJ79L?tag=possessions-20',
    pairingGuideUrl: 'https://tileteam.zendesk.com/hc/en-us/articles/200550728',
    useCases: ['daily', 'travel', 'valuables'],
    rating: 4.3,
    reviewCount: 19823,
    inStock: true,
    batteryType: 'non-replaceable',
    batteryLifeMonths: 36,
    waterResistant: true,
    findNetwork: 'tile',
    rangeMeters: 76,
  },
  {
    id: 'tile-sticker-2024',
    brand: 'Tile',
    model: 'Sticker (2024)',
    name: 'Tile Sticker (2024)',
    description:
      'Small, adhesive tracker that sticks to anything. Great for remotes, tools, and storage containers.',
    imageUrl: '/images/trackers/tile-sticker.png',
    trackerType: 'tile',
    features: [
      'Smallest Tile tracker',
      'Adhesive backing included',
      '150ft Bluetooth range',
      '3-year non-replaceable battery',
      'Stick to any surface',
      'Water resistant (IPX7)',
    ],
    priceUsd: 29.99,
    affiliateUrl: 'https://www.amazon.com/dp/B0CJXBKJ9L?tag=possessions-20',
    pairingGuideUrl: 'https://tileteam.zendesk.com/hc/en-us/articles/200550728',
    useCases: ['storage', 'daily', 'moving'],
    rating: 4.2,
    reviewCount: 15432,
    inStock: true,
    batteryType: 'non-replaceable',
    batteryLifeMonths: 36,
    waterResistant: true,
    findNetwork: 'tile',
    rangeMeters: 45,
  },

  // Samsung SmartTag
  {
    id: 'samsung-smarttag2',
    brand: 'Samsung',
    model: 'SmartTag2',
    name: 'Samsung Galaxy SmartTag2',
    description:
      'Advanced tracker for Samsung Galaxy users. Features UWB precision finding and long battery life.',
    imageUrl: '/images/trackers/samsung-smarttag2.png',
    trackerType: 'smarttag',
    features: [
      'UWB precision finding',
      'Works with Galaxy devices',
      'IP67 water/dust resistant',
      'Compass view for direction',
      'Replaceable CR2032 battery',
      '500+ day battery life',
    ],
    priceUsd: 29.99,
    affiliateUrl: 'https://www.amazon.com/dp/B0BWDRQCBH?tag=possessions-20',
    pairingGuideUrl: 'https://www.samsung.com/us/support/answer/ANS00090527/',
    useCases: ['daily', 'travel', 'valuables', 'pets'],
    rating: 4.6,
    reviewCount: 23456,
    inStock: true,
    batteryType: 'replaceable',
    batteryLifeMonths: 17,
    waterResistant: true,
    findNetwork: 'samsung',
    rangeMeters: 120,
  },

  // Chipolo
  {
    id: 'chipolo-one-spot',
    brand: 'Chipolo',
    model: 'ONE Spot',
    name: 'Chipolo ONE Spot',
    description:
      'Apple Find My compatible tracker from a third party. Loud speaker and replaceable battery.',
    imageUrl: '/images/trackers/chipolo-one-spot.png',
    trackerType: 'chipolo',
    features: [
      'Works with Apple Find My',
      'Loudest speaker (120dB)',
      'Water resistant (IPX5)',
      'Replaceable CR2032 battery',
      'Double-tap phone finding',
      '2-year battery life',
    ],
    priceUsd: 28.0,
    affiliateUrl: 'https://www.amazon.com/dp/B08Z7SB6XD?tag=possessions-20',
    pairingGuideUrl: 'https://support.chipolo.net/hc/en-us/articles/360000693717',
    useCases: ['daily', 'valuables', 'travel'],
    rating: 4.5,
    reviewCount: 8934,
    inStock: true,
    batteryType: 'replaceable',
    batteryLifeMonths: 24,
    waterResistant: true,
    findNetwork: 'apple',
    rangeMeters: 60,
  },
];

/**
 * Pairing guides for each tracker type
 */
const PAIRING_GUIDES: Record<TrackerType, PairingGuide> = {
  airtag: {
    trackerType: 'airtag',
    trackerName: 'Apple AirTag',
    estimatedTimeMinutes: 2,
    requirements: ['iPhone with iOS 14.5 or later', 'Apple ID signed in', 'Bluetooth enabled'],
    steps: [
      {
        stepNumber: 1,
        title: 'Remove the battery tab',
        description:
          'Pull the plastic tab from your new AirTag to activate it. You\'ll hear a sound.',
        tip: 'The AirTag will chime when activated.',
      },
      {
        stepNumber: 2,
        title: 'Bring AirTag close to your iPhone',
        description:
          'Hold your AirTag near your iPhone. A setup card will appear automatically on your screen.',
        tip: 'Make sure Bluetooth is enabled on your iPhone.',
      },
      {
        stepNumber: 3,
        title: 'Tap Connect',
        description: 'Tap the Connect button on the card that appears on your iPhone.',
      },
      {
        stepNumber: 4,
        title: 'Name your AirTag',
        description:
          'Choose a name from the list (Keys, Wallet, etc.) or create a custom name for your container.',
        tip: 'Use descriptive names like "Moving Box - Kitchen" for easy identification.',
      },
      {
        stepNumber: 5,
        title: 'Register to your Apple ID',
        description:
          'Your AirTag will be registered to your Apple ID and appear in the Find My app.',
      },
      {
        stepNumber: 6,
        title: 'Link in Possessions app',
        description:
          'Go to your container in Possessions, tap "Add Tracker", and scan for your AirTag.',
      },
    ],
    troubleshootingTips: [
      'If the setup card doesn\'t appear, open the Find My app and tap "Add Item"',
      'Make sure Location Services is enabled for Find My',
      'Try removing and reinserting the battery if AirTag doesn\'t respond',
      'Ensure your iPhone is running iOS 14.5 or later',
    ],
  },
  tile: {
    trackerType: 'tile',
    trackerName: 'Tile Tracker',
    estimatedTimeMinutes: 3,
    requirements: [
      'iPhone (iOS 13+) or Android (8.0+)',
      'Tile app installed',
      'Tile account created',
      'Bluetooth enabled',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Download the Tile app',
        description: 'Install the Tile app from the App Store or Google Play if you haven\'t already.',
      },
      {
        stepNumber: 2,
        title: 'Open the Tile app',
        description: 'Open the app and sign in to your Tile account, or create a new account.',
      },
      {
        stepNumber: 3,
        title: 'Tap the + button',
        description: 'Tap the + button in the top right corner to add a new Tile.',
      },
      {
        stepNumber: 4,
        title: 'Select your Tile model',
        description: 'Choose your Tile type from the list (Mate, Pro, Slim, or Sticker).',
        tip: 'The image on the box matches what you should select.',
      },
      {
        stepNumber: 5,
        title: 'Press the Tile button',
        description: 'Press the button on your Tile to put it in pairing mode. It will play a tune.',
      },
      {
        stepNumber: 6,
        title: 'Name your Tile',
        description: 'Give your Tile a descriptive name like "Storage Box - Documents".',
      },
      {
        stepNumber: 7,
        title: 'Link in Possessions app',
        description:
          'Go to your container in Possessions, tap "Add Tracker", and scan for your Tile.',
      },
    ],
    troubleshootingTips: [
      'Make sure Bluetooth is enabled and not connected to other devices',
      'Keep the Tile within 3 feet of your phone during pairing',
      'If pairing fails, force close the app and try again',
      'Ensure the Tile battery is charged (press button to check)',
    ],
  },
  smarttag: {
    trackerType: 'smarttag',
    trackerName: 'Samsung SmartTag',
    estimatedTimeMinutes: 2,
    requirements: [
      'Samsung Galaxy phone',
      'SmartThings app installed',
      'Samsung account signed in',
      'Bluetooth enabled',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Remove the battery insulator',
        description:
          'Pull out the plastic tab from your SmartTag to activate it. The indicator light will blink.',
      },
      {
        stepNumber: 2,
        title: 'Open SmartThings app',
        description: 'Open the SmartThings app on your Samsung Galaxy phone.',
      },
      {
        stepNumber: 3,
        title: 'Tap + to add device',
        description: 'Tap the + icon and select "Add device".',
      },
      {
        stepNumber: 4,
        title: 'Select Tag/Tracker',
        description: 'Under "Device type", select "Tag/Tracker".',
      },
      {
        stepNumber: 5,
        title: 'Follow on-screen setup',
        description:
          'Your phone will detect the SmartTag. Follow the prompts to name and register it.',
        tip: 'Use descriptive names for moving/storage containers.',
      },
      {
        stepNumber: 6,
        title: 'Link in Possessions app',
        description:
          'Go to your container in Possessions, tap "Add Tracker", and scan for your SmartTag.',
      },
    ],
    troubleshootingTips: [
      'SmartTag requires a Samsung Galaxy phone with SmartThings',
      'Make sure SmartThings has location permission',
      'Try pressing the SmartTag button during pairing',
      'Update SmartThings app if pairing fails',
    ],
  },
  chipolo: {
    trackerType: 'chipolo',
    trackerName: 'Chipolo',
    estimatedTimeMinutes: 2,
    requirements: [
      'iPhone with Find My (ONE Spot) or Chipolo app (ONE/Card)',
      'Bluetooth enabled',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Activate Chipolo',
        description: 'Pull the battery tab or press the button to activate your Chipolo tracker.',
      },
      {
        stepNumber: 2,
        title: 'Open Find My app (iPhone)',
        description:
          'For Chipolo ONE Spot, open the Find My app on your iPhone. For other models, use the Chipolo app.',
      },
      {
        stepNumber: 3,
        title: 'Add new item',
        description: 'Tap Items, then tap the + button to add a new item.',
      },
      {
        stepNumber: 4,
        title: 'Select "Other Supported Item"',
        description: 'Choose "Other Supported Item" to pair your Chipolo.',
      },
      {
        stepNumber: 5,
        title: 'Name your Chipolo',
        description: 'Give it a descriptive name for your container or item.',
      },
      {
        stepNumber: 6,
        title: 'Link in Possessions app',
        description:
          'Go to your container in Possessions, tap "Add Tracker", and scan for your Chipolo.',
      },
    ],
    troubleshootingTips: [
      'Chipolo ONE Spot works with Find My; other models need the Chipolo app',
      'Hold the Chipolo close to your phone during pairing',
      'Make sure the battery is inserted correctly',
      'Reset by holding the button for 30 seconds if needed',
    ],
  },
  generic_ble: {
    trackerType: 'generic_ble',
    trackerName: 'Generic Bluetooth Beacon',
    estimatedTimeMinutes: 5,
    requirements: ['Smartphone with Bluetooth', 'Manufacturer app (varies)'],
    steps: [
      {
        stepNumber: 1,
        title: 'Check manufacturer instructions',
        description:
          'Generic BLE beacons vary by manufacturer. Refer to your device\'s included instructions.',
      },
      {
        stepNumber: 2,
        title: 'Activate the beacon',
        description:
          'Most beacons need a battery inserted or button press to activate. Look for an LED indicator.',
      },
      {
        stepNumber: 3,
        title: 'Pair with manufacturer app',
        description:
          'Download the manufacturer\'s app and follow their pairing instructions.',
      },
      {
        stepNumber: 4,
        title: 'Link in Possessions app',
        description:
          'Go to your container in Possessions, tap "Add Tracker", select "Generic BLE", and scan.',
      },
    ],
    troubleshootingTips: [
      'Generic beacons may have limited features compared to branded trackers',
      'Range and battery life vary significantly between manufacturers',
      'Some beacons require specific apps that may not be maintained',
      'Consider upgrading to a branded tracker for better reliability',
    ],
  },
  unknown: {
    trackerType: 'unknown',
    trackerName: 'Unknown Tracker',
    estimatedTimeMinutes: 5,
    requirements: ['Smartphone with Bluetooth'],
    steps: [
      {
        stepNumber: 1,
        title: 'Identify your tracker',
        description:
          'Check for any branding on your tracker to determine the correct pairing guide.',
      },
      {
        stepNumber: 2,
        title: 'Scan for device',
        description:
          'In Possessions, tap "Add Tracker" and scan. The app will attempt to identify the device type.',
      },
    ],
    troubleshootingTips: [
      'Unknown trackers may have limited functionality',
      'Consider purchasing a supported tracker for best experience',
      'Check if the tracker is actually a Bluetooth device (not GPS-only)',
    ],
  },
};

/**
 * Premium features for tracker functionality
 */
const PREMIUM_TRACKER_FEATURES: PremiumTrackerFeature[] = [
  {
    feature: 'Unlimited Trackers',
    description: 'Link as many trackers as you want to your containers and items.',
    freeLimit: '3 trackers',
    premiumBenefit: 'Unlimited tracker links',
  },
  {
    feature: 'Proximity Alerts',
    description: 'Get notified when you leave a tracked item behind.',
    freeLimit: 'Not available',
    premiumBenefit: 'Automatic separation alerts',
  },
  {
    feature: 'Location History',
    description: 'See where your tracked items have been over time.',
    freeLimit: '7 days',
    premiumBenefit: 'Unlimited location history',
  },
  {
    feature: 'Family Sharing',
    description: 'Share tracker access with household members.',
    freeLimit: 'Not available',
    premiumBenefit: 'Share with unlimited family members',
  },
  {
    feature: 'Battery Monitoring',
    description: 'Get alerts when tracker batteries are running low.',
    freeLimit: 'Manual check only',
    premiumBenefit: 'Automatic low battery alerts',
  },
];

// ============================================
// Service Implementation
// ============================================

export class TrackerMarketplaceService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Product Catalog
  // ============================================

  /**
   * Get all available tracker products
   */
  async getProducts(options?: {
    brand?: 'Apple' | 'Tile' | 'Samsung' | 'Chipolo';
    useCase?: TrackerUseCase;
    maxPrice?: number;
    inStock?: boolean;
    platform?: 'ios' | 'android' | 'both';
  }): Promise<TrackerProduct[]> {
    let products = [...TRACKER_PRODUCTS];

    // Apply filters
    if (options?.brand) {
      products = products.filter((p) => p.brand === options.brand);
    }

    if (options?.useCase) {
      products = products.filter((p) => p.useCases.includes(options.useCase!));
    }

    if (options?.maxPrice) {
      products = products.filter((p) => p.priceUsd <= options.maxPrice!);
    }

    if (options?.inStock !== undefined) {
      products = products.filter((p) => p.inStock === options.inStock);
    }

    if (options?.platform === 'android') {
      // Filter out Apple-only products for Android users
      products = products.filter(
        (p) => p.findNetwork !== 'apple' || p.brand !== 'Apple'
      );
    }

    // Sort by rating (highest first)
    products.sort((a, b) => b.rating - a.rating);

    return products;
  }

  /**
   * Get a specific tracker product by ID
   */
  async getProductById(productId: string): Promise<TrackerProduct | null> {
    return TRACKER_PRODUCTS.find((p) => p.id === productId) || null;
  }

  /**
   * Get recommended trackers for a container
   */
  async getRecommendationsForContainer(
    context: ContainerContext,
    userPlatform: 'ios' | 'android' | 'unknown' = 'unknown'
  ): Promise<TrackerRecommendation[]> {
    const recommendations: TrackerRecommendation[] = [];
    const products = await this.getProducts();

    for (const tracker of products) {
      let matchScore = 0;
      let reason = '';
      let useCaseBenefit = '';

      // Platform compatibility
      if (userPlatform === 'android' && tracker.brand === 'Apple') {
        continue; // Skip Apple products for Android users
      }
      if (userPlatform === 'ios' && tracker.findNetwork === 'samsung') {
        matchScore -= 20; // Samsung works but not optimal for iOS
      }
      if (userPlatform === 'ios' && tracker.findNetwork === 'apple') {
        matchScore += 20; // Apple Find My is best for iOS
      }

      // Moving use case
      if (context.isForMoving && tracker.useCases.includes('moving')) {
        matchScore += 30;
        reason = 'Great for tracking moving boxes';
        useCaseBenefit =
          'Track which truck your boxes are in and find them quickly at your new home.';

        // Multi-pack bonus for moving
        if (tracker.id.includes('4pack')) {
          matchScore += 15;
          reason = 'Best value for tracking multiple moving boxes';
        }
      }

      // Storage use case
      if (context.isForStorage && tracker.useCases.includes('storage')) {
        matchScore += 30;
        reason = 'Ideal for long-term storage tracking';
        useCaseBenefit =
          'Find items in your storage unit without opening every box. Know exactly which box has what you need.';

        // Long battery life bonus for storage
        if (tracker.batteryLifeMonths >= 24) {
          matchScore += 10;
          reason = 'Long battery life perfect for storage';
        }
      }

      // Valuables consideration
      if (context.hasValuables && tracker.useCases.includes('valuables')) {
        matchScore += 20;
        useCaseBenefit = useCaseBenefit || 'Peace of mind for your valuable items.';

        // Precision finding bonus for valuables
        if (tracker.brand === 'Apple' || tracker.brand === 'Samsung') {
          matchScore += 10;
          reason = reason || 'Precision finding for valuable items';
        }
      }

      // Container type specific bonuses
      if (context.type === 'suitcase' && tracker.useCases.includes('travel')) {
        matchScore += 25;
        reason = reason || 'Perfect for suitcases and travel';
        useCaseBenefit = useCaseBenefit || 'Never lose your luggage at the airport again.';
      }

      if (context.type === 'bin' || context.type === 'box') {
        // Sticker trackers are great for boxes
        if (tracker.model.includes('Sticker')) {
          matchScore += 15;
          reason = 'Adhesive design perfect for boxes and bins';
        }
      }

      // Base score for good products
      matchScore += tracker.rating * 10;

      // Water resistance bonus for storage
      if (tracker.waterResistant && (context.isForStorage || context.isForMoving)) {
        matchScore += 5;
      }

      // Only include if has some relevance
      if (matchScore > 30) {
        recommendations.push({
          tracker,
          reason: reason || `${tracker.brand} quality with ${tracker.features[0].toLowerCase()}`,
          matchScore,
          useCaseBenefit:
            useCaseBenefit ||
            'Keep track of your belongings with reliable Bluetooth technology.',
        });
      }
    }

    // Sort by match score (highest first)
    recommendations.sort((a, b) => b.matchScore - a.matchScore);

    return recommendations;
  }

  /**
   * Get top recommendations for general use
   */
  async getTopRecommendations(
    useCase: TrackerUseCase,
    limit: number = 3
  ): Promise<TrackerRecommendation[]> {
    const context: ContainerContext = {
      isForMoving: useCase === 'moving',
      isForStorage: useCase === 'storage',
      hasValuables: useCase === 'valuables',
    };

    const recommendations = await this.getRecommendationsForContainer(context);
    return recommendations.slice(0, limit);
  }

  // ============================================
  // Use Case Explanations
  // ============================================

  /**
   * Get detailed use case explanation
   */
  getUseCaseExplanation(useCase: TrackerUseCase): {
    title: string;
    description: string;
    benefits: string[];
    tips: string[];
  } {
    const explanations: Record<TrackerUseCase, ReturnType<typeof this.getUseCaseExplanation>> = {
      moving: {
        title: 'Tracking Containers During a Move',
        description:
          'Attach Bluetooth trackers to your moving boxes and containers to know exactly where everything is during your move.',
        benefits: [
          'Find which box has what you need immediately after moving',
          'Track boxes across multiple trips or moving trucks',
          'Verify all boxes arrived at your new location',
          'Locate boxes in storage units without opening everything',
          'Peace of mind that nothing got lost during transit',
        ],
        tips: [
          'Put trackers inside boxes to prevent them falling off',
          'Use the 4-pack option for the best value when tracking many boxes',
          'Label boxes with both physical labels AND tracker names',
          'Group related items and use consistent naming (Kitchen-1, Kitchen-2)',
        ],
      },
      storage: {
        title: 'Tracking Items in Storage',
        description:
          'Never dig through your entire storage unit again. Trackers help you find exactly which container has what you need.',
        benefits: [
          'Find specific items without opening every box',
          'Know if items have been moved or accessed',
          'Choose trackers with long battery life for set-and-forget',
          'Works in garages, attics, basements, and storage units',
          'Shared household members can also locate items',
        ],
        tips: [
          'Choose trackers with 2+ year battery life for long-term storage',
          'Water-resistant trackers are better for garages and basements',
          'Premium features like proximity alerts work great for storage',
          'Consider Tile Pro for the longest range in large storage areas',
        ],
      },
      travel: {
        title: 'Tracking Luggage While Traveling',
        description:
          'Track your suitcases and bags during flights, road trips, and hotel stays. Never wonder where your luggage is again.',
        benefits: [
          'Know if your checked bag made it on the plane',
          'Find your luggage on the carousel faster',
          'Track bags in hotel rooms and rental cars',
          'Proof of location if airline loses your bags',
          'Peace of mind during connections and layovers',
        ],
        tips: [
          'AirTags work worldwide through the Find My network',
          'Put tracker inside luggage, not on the outside',
          'Enable notifications for when bags are detected',
          'Check airline policies on Bluetooth devices',
        ],
      },
      daily: {
        title: 'Everyday Item Tracking',
        description:
          'Keep track of keys, wallets, bags, and other items you use every day. Stop wasting time searching for misplaced things.',
        benefits: [
          'Ring your keys or wallet from your phone',
          'See where you last had an item on a map',
          'Double-tap tracker to find your phone',
          'Share locations with family members',
          'Build a habit of always knowing where things are',
        ],
        tips: [
          'Tile Slim fits perfectly in wallets',
          'AirTag holders available in many styles',
          'Set up routines to check items before leaving',
          'Use the "Notify When Left Behind" feature',
        ],
      },
      valuables: {
        title: 'Protecting Valuable Items',
        description:
          'Add an extra layer of security to expensive electronics, jewelry, and irreplaceable items.',
        benefits: [
          'Know immediately if valuables are moved',
          'Track high-value items in real-time',
          'Useful for insurance claims if items are stolen',
          'Precision finding helps locate hidden items',
          'Anti-stalking features for privacy',
        ],
        tips: [
          'Consider trackers with precision finding (AirTag, SmartTag)',
          'Keep tracker location discreet on valuable items',
          'Enable all notification and alert features',
          'Register serial numbers alongside tracker info in Possessions',
        ],
      },
      pets: {
        title: 'Tracking Pets',
        description:
          'While not GPS trackers, Bluetooth trackers can help locate pets within Bluetooth range and alert you if they wander.',
        benefits: [
          'Ring the tracker to call your pet',
          'See when pet was last detected nearby',
          'Alert if pet leaves Bluetooth range',
          'Community network can spot escaped pets',
          'Lightweight and pet-collar friendly',
        ],
        tips: [
          'Bluetooth trackers work best for indoor pets',
          'Consider GPS pet trackers for outdoor pets',
          'Water-resistant trackers recommended for pets',
          'Check that collar attachment is secure',
        ],
      },
      vehicles: {
        title: 'Tracking Vehicles',
        description:
          'Find your parked car, track where you left your bike, or monitor vehicle locations.',
        benefits: [
          'Find your parked car in large lots',
          'Track bikes and scooters',
          'Know if vehicle has been moved',
          'Useful in theft situations (within range)',
          'No monthly fees like GPS trackers',
        ],
        tips: [
          'Tile Pro has longest range (400ft) for parking lots',
          'Hide tracker in a discreet location',
          'Note: Bluetooth trackers are not real-time GPS',
          'For continuous tracking, consider dedicated GPS trackers',
        ],
      },
    };

    return explanations[useCase];
  }

  // ============================================
  // Pairing Guides
  // ============================================

  /**
   * Get pairing guide for a tracker type
   */
  async getPairingGuide(trackerType: TrackerType): Promise<PairingGuide> {
    return PAIRING_GUIDES[trackerType] || PAIRING_GUIDES.unknown;
  }

  /**
   * Get all pairing guides
   */
  async getAllPairingGuides(): Promise<PairingGuide[]> {
    return Object.values(PAIRING_GUIDES).filter((g) => g.trackerType !== 'unknown');
  }

  // ============================================
  // Premium Upsell
  // ============================================

  /**
   * Get premium tracker features for upsell
   */
  getPremiumFeatures(): PremiumTrackerFeature[] {
    return [...PREMIUM_TRACKER_FEATURES];
  }

  /**
   * Check if user should see premium upsell
   */
  shouldShowPremiumUpsell(
    userTier: 'free' | 'personal' | 'premium',
    trackerCount: number
  ): { show: boolean; reason: string } {
    if (userTier === 'premium') {
      return { show: false, reason: '' };
    }

    if (trackerCount >= 3 && userTier === 'free') {
      return {
        show: true,
        reason: 'You\'ve reached the free tier limit of 3 trackers. Upgrade to add unlimited trackers.',
      };
    }

    if (trackerCount >= 1) {
      return {
        show: true,
        reason: 'Get proximity alerts, location history, and family sharing with Premium.',
      };
    }

    return { show: false, reason: '' };
  }

  // ============================================
  // Affiliate Link Tracking
  // ============================================

  /**
   * Generate tracked affiliate link for a product
   */
  async generateAffiliateLink(
    productId: string,
    context: IntegrationContext
  ): Promise<{ url: string; trackingId: string } | null> {
    const tracker = await this.getProductById(productId);
    if (!tracker) {
      logWarning('Tracker product not found', {
        componentName: 'TrackerMarketplaceService',
        metadata: { productId },
      });
      return null;
    }

    // Generate tracking ID
    const trackingId = `tm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Build URL with tracking
    const url = new URL(tracker.affiliateUrl);
    url.searchParams.set('utm_source', 'possessions');
    url.searchParams.set('utm_medium', 'affiliate');
    url.searchParams.set('utm_campaign', 'tracker_marketplace');
    url.searchParams.set('tracking_id', trackingId);

    if (context.placement) {
      url.searchParams.set('placement', context.placement);
    }

    return {
      url: url.toString(),
      trackingId,
    };
  }

  /**
   * Track affiliate link click
   */
  async trackClick(
    productId: string,
    context: IntegrationContext
  ): Promise<TrackClickResult> {
    try {
      const tracker = await this.getProductById(productId);
      if (!tracker) {
        return { success: false, error: 'Product not found' };
      }

      // Generate click ID for conversion tracking
      const clickId = `click-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      // Track via IntegrationService if partner is configured
      // For now, generate our own click ID
      logWarning('Tracker affiliate click recorded', {
        componentName: 'TrackerMarketplaceService',
        metadata: {
          productId,
          clickId,
          userId: context.userId,
          placement: context.placement,
        },
      });

      return {
        success: true,
        clickId,
      };
    } catch (error) {
      logError(error, {
        componentName: 'TrackerMarketplaceService',
        userAction: 'trackClick',
        metadata: { productId },
      });
      return { success: false, error: 'Failed to track click' };
    }
  }

  /**
   * Record a purchase conversion
   */
  async recordConversion(
    clickId: string,
    orderId: string,
    value: number
  ): Promise<TrackConversionResult> {
    try {
      // In production, this would record to analytics and affiliate network
      logWarning('Tracker purchase conversion recorded', {
        componentName: 'TrackerMarketplaceService',
        metadata: { clickId, orderId, value },
      });

      return { success: true };
    } catch (error) {
      logError(error, {
        componentName: 'TrackerMarketplaceService',
        userAction: 'recordConversion',
        metadata: { clickId, orderId, value },
      });
      return { success: false, error: 'Failed to record conversion' };
    }
  }

  // ============================================
  // Analytics
  // ============================================

  /**
   * Get marketplace analytics summary
   */
  async getAnalytics(): Promise<{
    totalProducts: number;
    productsByBrand: Record<string, number>;
    averagePrice: number;
    averageRating: number;
  }> {
    const products = await this.getProducts();

    const productsByBrand: Record<string, number> = {};
    let totalPrice = 0;
    let totalRating = 0;

    for (const product of products) {
      productsByBrand[product.brand] = (productsByBrand[product.brand] || 0) + 1;
      totalPrice += product.priceUsd;
      totalRating += product.rating;
    }

    return {
      totalProducts: products.length,
      productsByBrand,
      averagePrice: products.length > 0 ? totalPrice / products.length : 0,
      averageRating: products.length > 0 ? totalRating / products.length : 0,
    };
  }
}

// ============================================
// Factory Function
// ============================================

let trackerMarketplaceServiceInstance: TrackerMarketplaceService | null = null;

export function getTrackerMarketplaceService(db: Database): TrackerMarketplaceService {
  if (!trackerMarketplaceServiceInstance) {
    trackerMarketplaceServiceInstance = new TrackerMarketplaceService(db);
  }
  return trackerMarketplaceServiceInstance;
}
