/**
 * Printer Marketplace Service
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 *
 * Provides:
 * - Recommended printer products based on use case
 * - Affiliate links for Brother, DYMO, Rollo printers
 * - Label supply links for consumables
 * - Setup guides per printer model
 * - Troubleshooting resources
 * - Purchase conversion tracking via IntegrationService
 */

import { Database } from '@/db/client';
import { IntegrationService, IntegrationContext } from '@/services/integration';
import { logError, logWarning } from '@/lib/error-logger';
import { PrinterType } from '@/services/ble-printer';

// ============================================
// Types
// ============================================

/**
 * Printer product for the marketplace
 */
export interface PrinterProduct {
  id: string;
  brand: 'Brother' | 'DYMO' | 'Rollo';
  model: string;
  name: string;
  description: string;
  imageUrl: string;
  printerType: PrinterType;
  connectionTypes: Array<'bluetooth' | 'usb' | 'wifi'>;
  labelWidthMm: number;
  labelHeightMm: number;
  features: string[];
  priceUsd: number;
  affiliateUrl: string;
  setupGuideUrl: string;
  troubleshootingUrl: string;
  useCases: Array<'home' | 'office' | 'warehouse' | 'mobile'>;
  rating: number;
  reviewCount: number;
  inStock: boolean;
}

/**
 * Label supply product
 */
export interface LabelSupply {
  id: string;
  brand: string;
  name: string;
  description: string;
  compatiblePrinters: string[];
  labelWidthMm: number;
  labelHeightMm: number;
  labelsPerRoll: number;
  priceUsd: number;
  affiliateUrl: string;
  isGeneric: boolean;
}

/**
 * Printer recommendation based on use case
 */
export interface PrinterRecommendation {
  printer: PrinterProduct;
  reason: string;
  matchScore: number;
}

/**
 * Use case filter for recommendations
 */
export type UseCase = 'home' | 'office' | 'warehouse' | 'mobile' | 'all';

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
 * Affiliate URL templates with placeholder for tracking
 * Reserved for future use when dynamic affiliate link generation is needed
 */
const _AFFILIATE_BASE_URLS = {
  Brother: 'https://www.brother-usa.com/products',
  DYMO: 'https://www.dymo.com/products',
  Rollo: 'https://www.rollo.com/products',
};

/**
 * Static printer product catalog
 * Affiliate links would be populated with real affiliate IDs in production
 */
const PRINTER_PRODUCTS: PrinterProduct[] = [
  // Brother QL Series
  {
    id: 'brother-ql-820nwb',
    brand: 'Brother',
    model: 'QL-820NWB',
    name: 'Brother QL-820NWB Professional Label Printer',
    description:
      'Professional wireless label printer with Bluetooth, WiFi, and USB connectivity. Ideal for office and home inventory labeling.',
    imageUrl: '/images/printers/brother-ql-820nwb.png',
    printerType: 'brother_ql',
    connectionTypes: ['bluetooth', 'wifi', 'usb'],
    labelWidthMm: 62,
    labelHeightMm: 100,
    features: [
      'Bluetooth LE connectivity',
      'WiFi and USB support',
      'Prints up to 110 labels/minute',
      'Automatic cutter',
      'Works with iOS and Android',
    ],
    priceUsd: 229.99,
    affiliateUrl: 'https://www.brother-usa.com/products/ql820nwb?ref=possessions',
    setupGuideUrl: 'https://support.brother.com/g/b/manualtop.aspx?c=us&lang=en&prod=lpql820nwbeus',
    troubleshootingUrl: 'https://support.brother.com/g/b/faqtop.aspx?c=us&lang=en&prod=lpql820nwbeus',
    useCases: ['home', 'office', 'mobile'],
    rating: 4.5,
    reviewCount: 1247,
    inStock: true,
  },
  {
    id: 'brother-ql-810w',
    brand: 'Brother',
    model: 'QL-810W',
    name: 'Brother QL-810W Wireless Label Printer',
    description:
      'Compact wireless label printer with WiFi connectivity. Great value for home inventory management.',
    imageUrl: '/images/printers/brother-ql-810w.png',
    printerType: 'brother_ql',
    connectionTypes: ['wifi', 'usb'],
    labelWidthMm: 62,
    labelHeightMm: 100,
    features: [
      'WiFi connectivity',
      'USB connection',
      'Prints up to 110 labels/minute',
      'Automatic cutter',
      'Two-color printing (black/red)',
    ],
    priceUsd: 149.99,
    affiliateUrl: 'https://www.brother-usa.com/products/ql810w?ref=possessions',
    setupGuideUrl: 'https://support.brother.com/g/b/manualtop.aspx?c=us&lang=en&prod=lpql810weus',
    troubleshootingUrl: 'https://support.brother.com/g/b/faqtop.aspx?c=us&lang=en&prod=lpql810weus',
    useCases: ['home', 'office'],
    rating: 4.3,
    reviewCount: 892,
    inStock: true,
  },
  {
    id: 'brother-ql-800',
    brand: 'Brother',
    model: 'QL-800',
    name: 'Brother QL-800 High-Speed Label Printer',
    description:
      'Affordable USB label printer with fast printing speeds. Perfect for getting started with inventory labeling.',
    imageUrl: '/images/printers/brother-ql-800.png',
    printerType: 'brother_ql',
    connectionTypes: ['usb'],
    labelWidthMm: 62,
    labelHeightMm: 100,
    features: [
      'USB connection',
      'Prints up to 93 labels/minute',
      'Automatic cutter',
      'Two-color printing (black/red)',
      'Budget-friendly option',
    ],
    priceUsd: 99.99,
    affiliateUrl: 'https://www.brother-usa.com/products/ql800?ref=possessions',
    setupGuideUrl: 'https://support.brother.com/g/b/manualtop.aspx?c=us&lang=en&prod=lpql800eus',
    troubleshootingUrl: 'https://support.brother.com/g/b/faqtop.aspx?c=us&lang=en&prod=lpql800eus',
    useCases: ['home'],
    rating: 4.4,
    reviewCount: 2156,
    inStock: true,
  },

  // DYMO LabelWriter Series
  {
    id: 'dymo-lw-550-turbo',
    brand: 'DYMO',
    model: 'LabelWriter 550 Turbo',
    name: 'DYMO LabelWriter 550 Turbo',
    description:
      'High-speed label printer with exclusive label recognition technology. Professional-grade printing for busy offices.',
    imageUrl: '/images/printers/dymo-lw-550-turbo.png',
    printerType: 'dymo',
    connectionTypes: ['usb'],
    labelWidthMm: 56,
    labelHeightMm: 89,
    features: [
      'Automatic Label Recognition',
      'Prints up to 71 labels/minute',
      'No ink or toner needed',
      'Direct thermal printing',
      'Quiet operation',
    ],
    priceUsd: 189.99,
    affiliateUrl: 'https://www.dymo.com/products/labelwriter-550-turbo?ref=possessions',
    setupGuideUrl: 'https://www.dymo.com/support/labelwriter-550-turbo',
    troubleshootingUrl: 'https://www.dymo.com/support/labelwriter-550-turbo/faq',
    useCases: ['office', 'warehouse'],
    rating: 4.2,
    reviewCount: 756,
    inStock: true,
  },
  {
    id: 'dymo-lw-550',
    brand: 'DYMO',
    model: 'LabelWriter 550',
    name: 'DYMO LabelWriter 550',
    description:
      'Versatile desktop label printer with automatic label recognition. Great all-around choice for home and office.',
    imageUrl: '/images/printers/dymo-lw-550.png',
    printerType: 'dymo',
    connectionTypes: ['usb'],
    labelWidthMm: 56,
    labelHeightMm: 89,
    features: [
      'Automatic Label Recognition',
      'Prints up to 62 labels/minute',
      'No ink or toner needed',
      'Direct thermal printing',
      'Compact design',
    ],
    priceUsd: 119.99,
    affiliateUrl: 'https://www.dymo.com/products/labelwriter-550?ref=possessions',
    setupGuideUrl: 'https://www.dymo.com/support/labelwriter-550',
    troubleshootingUrl: 'https://www.dymo.com/support/labelwriter-550/faq',
    useCases: ['home', 'office'],
    rating: 4.1,
    reviewCount: 1089,
    inStock: true,
  },
  {
    id: 'dymo-lw-wireless',
    brand: 'DYMO',
    model: 'LabelWriter Wireless',
    name: 'DYMO LabelWriter Wireless',
    description:
      'Wireless label printer with WiFi connectivity. Print from any device on your network.',
    imageUrl: '/images/printers/dymo-lw-wireless.png',
    printerType: 'dymo',
    connectionTypes: ['wifi', 'usb'],
    labelWidthMm: 56,
    labelHeightMm: 89,
    features: [
      'WiFi connectivity',
      'USB backup connection',
      'Print from multiple devices',
      'Direct thermal printing',
      'Network sharing',
    ],
    priceUsd: 199.99,
    affiliateUrl: 'https://www.dymo.com/products/labelwriter-wireless?ref=possessions',
    setupGuideUrl: 'https://www.dymo.com/support/labelwriter-wireless',
    troubleshootingUrl: 'https://www.dymo.com/support/labelwriter-wireless/faq',
    useCases: ['home', 'office'],
    rating: 3.9,
    reviewCount: 423,
    inStock: true,
  },

  // Rollo Printers
  {
    id: 'rollo-wireless',
    brand: 'Rollo',
    model: 'Wireless Printer',
    name: 'Rollo Wireless Label Printer',
    description:
      'High-speed wireless thermal printer. Supports a wide range of label sizes for versatile inventory management.',
    imageUrl: '/images/printers/rollo-wireless.png',
    printerType: 'generic_escpos',
    connectionTypes: ['wifi', 'usb'],
    labelWidthMm: 104,
    labelHeightMm: 152,
    features: [
      'WiFi and USB connectivity',
      'Prints up to 150mm/second',
      '4x6 shipping label compatible',
      'Works with any label size',
      'No ink required',
    ],
    priceUsd: 249.99,
    affiliateUrl: 'https://www.rollo.com/products/wireless?ref=possessions',
    setupGuideUrl: 'https://www.rollo.com/support/wireless-setup',
    troubleshootingUrl: 'https://www.rollo.com/support/troubleshooting',
    useCases: ['office', 'warehouse'],
    rating: 4.6,
    reviewCount: 3421,
    inStock: true,
  },
  {
    id: 'rollo-usb',
    brand: 'Rollo',
    model: 'USB Printer',
    name: 'Rollo USB Label Printer',
    description:
      'Fast and reliable USB thermal printer. Perfect for high-volume label printing at a great price.',
    imageUrl: '/images/printers/rollo-usb.png',
    printerType: 'generic_escpos',
    connectionTypes: ['usb'],
    labelWidthMm: 104,
    labelHeightMm: 152,
    features: [
      'USB connectivity',
      'Prints up to 150mm/second',
      '4x6 shipping label compatible',
      'Works with any label size',
      'Commercial-grade durability',
    ],
    priceUsd: 179.99,
    affiliateUrl: 'https://www.rollo.com/products/usb?ref=possessions',
    setupGuideUrl: 'https://www.rollo.com/support/usb-setup',
    troubleshootingUrl: 'https://www.rollo.com/support/troubleshooting',
    useCases: ['office', 'warehouse'],
    rating: 4.5,
    reviewCount: 5678,
    inStock: true,
  },
  {
    id: 'rollo-x1040',
    brand: 'Rollo',
    model: 'X1040',
    name: 'Rollo X1040 Industrial Label Printer',
    description:
      'Industrial-grade thermal printer for high-volume operations. Built for warehouse and commercial use.',
    imageUrl: '/images/printers/rollo-x1040.png',
    printerType: 'generic_escpos',
    connectionTypes: ['wifi', 'usb'],
    labelWidthMm: 104,
    labelHeightMm: 203,
    features: [
      'Industrial-grade build',
      'WiFi and USB connectivity',
      'Extra-large labels supported',
      'High-duty cycle',
      'Metal construction',
    ],
    priceUsd: 349.99,
    affiliateUrl: 'https://www.rollo.com/products/x1040?ref=possessions',
    setupGuideUrl: 'https://www.rollo.com/support/x1040-setup',
    troubleshootingUrl: 'https://www.rollo.com/support/troubleshooting',
    useCases: ['warehouse'],
    rating: 4.7,
    reviewCount: 892,
    inStock: true,
  },
];

/**
 * Label supplies catalog
 */
const LABEL_SUPPLIES: LabelSupply[] = [
  // Brother Labels
  {
    id: 'brother-dk-2205',
    brand: 'Brother',
    name: 'DK-2205 Continuous Length Paper Tape',
    description: '2.4" x 100\' continuous length paper tape for custom-sized labels',
    compatiblePrinters: ['brother-ql-820nwb', 'brother-ql-810w', 'brother-ql-800'],
    labelWidthMm: 62,
    labelHeightMm: 0, // Continuous
    labelsPerRoll: 0, // Continuous, ~50 feet
    priceUsd: 19.99,
    affiliateUrl: 'https://www.brother-usa.com/products/dk2205?ref=possessions',
    isGeneric: false,
  },
  {
    id: 'brother-dk-1201',
    brand: 'Brother',
    name: 'DK-1201 Standard Address Labels',
    description: '1.1" x 3.5" die-cut address labels, 400 labels per roll',
    compatiblePrinters: ['brother-ql-820nwb', 'brother-ql-810w', 'brother-ql-800'],
    labelWidthMm: 29,
    labelHeightMm: 90,
    labelsPerRoll: 400,
    priceUsd: 16.99,
    affiliateUrl: 'https://www.brother-usa.com/products/dk1201?ref=possessions',
    isGeneric: false,
  },
  // DYMO Labels
  {
    id: 'dymo-30252',
    brand: 'DYMO',
    name: 'LW Address Labels (30252)',
    description: '1-1/8" x 3-1/2" address labels, 350 labels per roll',
    compatiblePrinters: ['dymo-lw-550-turbo', 'dymo-lw-550', 'dymo-lw-wireless'],
    labelWidthMm: 28,
    labelHeightMm: 89,
    labelsPerRoll: 350,
    priceUsd: 14.99,
    affiliateUrl: 'https://www.dymo.com/products/30252?ref=possessions',
    isGeneric: false,
  },
  {
    id: 'dymo-30256',
    brand: 'DYMO',
    name: 'LW Shipping Labels (30256)',
    description: '2-5/16" x 4" shipping labels, 300 labels per roll',
    compatiblePrinters: ['dymo-lw-550-turbo', 'dymo-lw-550', 'dymo-lw-wireless'],
    labelWidthMm: 59,
    labelHeightMm: 102,
    labelsPerRoll: 300,
    priceUsd: 18.99,
    affiliateUrl: 'https://www.dymo.com/products/30256?ref=possessions',
    isGeneric: false,
  },
  // Rollo Labels
  {
    id: 'rollo-4x6',
    brand: 'Rollo',
    name: '4x6 Direct Thermal Labels',
    description: '4" x 6" shipping labels, 500 labels per roll',
    compatiblePrinters: ['rollo-wireless', 'rollo-usb', 'rollo-x1040'],
    labelWidthMm: 102,
    labelHeightMm: 152,
    labelsPerRoll: 500,
    priceUsd: 24.99,
    affiliateUrl: 'https://www.rollo.com/products/4x6-labels?ref=possessions',
    isGeneric: false,
  },
  // Generic Labels
  {
    id: 'generic-4x6',
    brand: 'Generic',
    name: 'Compatible 4x6 Thermal Labels',
    description: '4" x 6" thermal labels, 500 labels per roll - Compatible with most printers',
    compatiblePrinters: ['rollo-wireless', 'rollo-usb', 'rollo-x1040'],
    labelWidthMm: 102,
    labelHeightMm: 152,
    labelsPerRoll: 500,
    priceUsd: 14.99,
    affiliateUrl: 'https://www.amazon.com/s?k=4x6+thermal+labels&ref=possessions',
    isGeneric: true,
  },
];

// ============================================
// Service Implementation
// ============================================

export class PrinterMarketplaceService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Product Catalog
  // ============================================

  /**
   * Get all available printer products
   */
  async getProducts(options?: {
    brand?: 'Brother' | 'DYMO' | 'Rollo';
    useCase?: UseCase;
    connectionType?: 'bluetooth' | 'usb' | 'wifi';
    maxPrice?: number;
    inStock?: boolean;
  }): Promise<PrinterProduct[]> {
    let products = [...PRINTER_PRODUCTS];

    // Apply filters
    if (options?.brand) {
      products = products.filter((p) => p.brand === options.brand);
    }

    if (options?.useCase && options.useCase !== 'all') {
      const targetUseCase = options.useCase as Exclude<UseCase, 'all'>;
      products = products.filter((p) => p.useCases.includes(targetUseCase));
    }

    if (options?.connectionType) {
      products = products.filter((p) => p.connectionTypes.includes(options.connectionType!));
    }

    if (options?.maxPrice) {
      products = products.filter((p) => p.priceUsd <= options.maxPrice!);
    }

    if (options?.inStock !== undefined) {
      products = products.filter((p) => p.inStock === options.inStock);
    }

    // Sort by rating (highest first)
    products.sort((a, b) => b.rating - a.rating);

    return products;
  }

  /**
   * Get a specific printer product by ID
   */
  async getProductById(productId: string): Promise<PrinterProduct | null> {
    return PRINTER_PRODUCTS.find((p) => p.id === productId) || null;
  }

  /**
   * Get recommended printers based on use case
   */
  async getRecommendations(useCase: UseCase): Promise<PrinterRecommendation[]> {
    const recommendations: PrinterRecommendation[] = [];

    for (const printer of PRINTER_PRODUCTS) {
      let matchScore = 0;
      let reason = '';

      // Calculate match score based on use case
      if (useCase === 'all' || printer.useCases.includes(useCase)) {
        matchScore = 50; // Base score for matching use case

        // Bonus for Bluetooth (mobile-friendly)
        if (printer.connectionTypes.includes('bluetooth')) {
          matchScore += 20;
          reason = 'Bluetooth connectivity for mobile labeling';
        }

        // Bonus for wireless (convenient)
        if (printer.connectionTypes.includes('wifi')) {
          matchScore += 10;
          reason = reason || 'WiFi connectivity for flexible placement';
        }

        // Rating bonus
        matchScore += printer.rating * 5;

        // Use case specific recommendations
        switch (useCase) {
          case 'home':
            if (printer.priceUsd < 150) {
              matchScore += 15;
              reason = 'Great value for home inventory management';
            }
            break;
          case 'office':
            if (printer.connectionTypes.includes('wifi')) {
              matchScore += 10;
              reason = 'Network sharing for team use';
            }
            break;
          case 'warehouse':
            if (printer.priceUsd > 200) {
              matchScore += 10;
              reason = 'Industrial-grade for high-volume printing';
            }
            break;
          case 'mobile':
            if (printer.connectionTypes.includes('bluetooth')) {
              matchScore += 25;
              reason = 'Bluetooth for on-the-go labeling';
            }
            break;
        }

        // Set default reason if not set
        if (!reason) {
          reason = `${printer.brand} quality with ${printer.features[0].toLowerCase()}`;
        }

        recommendations.push({
          printer,
          reason,
          matchScore,
        });
      }
    }

    // Sort by match score (highest first)
    recommendations.sort((a, b) => b.matchScore - a.matchScore);

    return recommendations;
  }

  // ============================================
  // Label Supplies
  // ============================================

  /**
   * Get label supplies, optionally filtered by printer compatibility
   */
  async getLabelSupplies(printerId?: string): Promise<LabelSupply[]> {
    if (!printerId) {
      return [...LABEL_SUPPLIES];
    }

    return LABEL_SUPPLIES.filter((supply) => supply.compatiblePrinters.includes(printerId));
  }

  /**
   * Get label supply by ID
   */
  async getLabelSupplyById(supplyId: string): Promise<LabelSupply | null> {
    return LABEL_SUPPLIES.find((s) => s.id === supplyId) || null;
  }

  // ============================================
  // Setup Guides & Troubleshooting
  // ============================================

  /**
   * Get setup guide URL for a printer
   */
  async getSetupGuideUrl(printerId: string): Promise<string | null> {
    const printer = await this.getProductById(printerId);
    return printer?.setupGuideUrl || null;
  }

  /**
   * Get troubleshooting URL for a printer
   */
  async getTroubleshootingUrl(printerId: string): Promise<string | null> {
    const printer = await this.getProductById(printerId);
    return printer?.troubleshootingUrl || null;
  }

  /**
   * Get all troubleshooting resources
   */
  async getTroubleshootingResources(): Promise<
    Array<{ brand: string; url: string; description: string }>
  > {
    return [
      {
        brand: 'Brother',
        url: 'https://support.brother.com/g/b/productsearch.aspx?c=us&lang=en&content=faq',
        description: 'Brother printer support and FAQ',
      },
      {
        brand: 'DYMO',
        url: 'https://www.dymo.com/support',
        description: 'DYMO product support center',
      },
      {
        brand: 'Rollo',
        url: 'https://www.rollo.com/support',
        description: 'Rollo printer support and guides',
      },
      {
        brand: 'General',
        url: 'https://possessions.app/help/label-printers',
        description: 'Possessions app label printer guide',
      },
    ];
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
    const printer = await this.getProductById(productId);
    if (!printer) {
      logWarning('Printer product not found', {
        componentName: 'PrinterMarketplaceService',
        metadata: { productId },
      });
      return null;
    }

    // Generate tracking ID
    const trackingId = `pm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Build URL with tracking
    const url = new URL(printer.affiliateUrl);
    url.searchParams.set('utm_source', 'possessions');
    url.searchParams.set('utm_medium', 'affiliate');
    url.searchParams.set('utm_campaign', 'printer_marketplace');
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
    _context: IntegrationContext
  ): Promise<TrackClickResult> {
    try {
      const printer = await this.getProductById(productId);
      if (!printer) {
        return { success: false, error: 'Product not found' };
      }

      // Track via IntegrationService if we have a partner configured
      // For now, we just return success since we're using static affiliate links
      const clickId = `click-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      return {
        success: true,
        clickId,
      };
    } catch (error) {
      logError(error, {
        componentName: 'PrinterMarketplaceService',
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
      // In production, this would record the conversion to analytics
      // For now, just log it
      logWarning('Purchase conversion recorded', {
        componentName: 'PrinterMarketplaceService',
        metadata: { clickId, orderId, value },
      });

      return { success: true };
    } catch (error) {
      logError(error, {
        componentName: 'PrinterMarketplaceService',
        userAction: 'recordConversion',
        metadata: { clickId, orderId, value },
      });
      return { success: false, error: 'Failed to record conversion' };
    }
  }

  // ============================================
  // Analytics (placeholder for future)
  // ============================================

  /**
   * Get marketplace analytics summary
   */
  async getAnalytics(): Promise<{
    totalProducts: number;
    productsByBrand: Record<string, number>;
    averagePrice: number;
    bluetoothEnabled: number;
  }> {
    const products = await this.getProducts();

    const productsByBrand: Record<string, number> = {};
    let totalPrice = 0;
    let bluetoothCount = 0;

    for (const product of products) {
      productsByBrand[product.brand] = (productsByBrand[product.brand] || 0) + 1;
      totalPrice += product.priceUsd;
      if (product.connectionTypes.includes('bluetooth')) {
        bluetoothCount++;
      }
    }

    return {
      totalProducts: products.length,
      productsByBrand,
      averagePrice: products.length > 0 ? totalPrice / products.length : 0,
      bluetoothEnabled: bluetoothCount,
    };
  }
}

// ============================================
// Factory Function
// ============================================

let printerMarketplaceServiceInstance: PrinterMarketplaceService | null = null;

export function getPrinterMarketplaceService(db: Database): PrinterMarketplaceService {
  if (!printerMarketplaceServiceInstance) {
    printerMarketplaceServiceInstance = new PrinterMarketplaceService(db);
  }
  return printerMarketplaceServiceInstance;
}
