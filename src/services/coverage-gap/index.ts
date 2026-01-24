import { Database } from '@/db/client';
import { items, DocumentType } from '@/db/schema';
import { eq, and, gte } from 'drizzle-orm';

/**
 * Risk level for coverage gaps
 */
export const GapRiskLevel = {
  CRITICAL: 'critical', // > $5000 exposed
  HIGH: 'high', // $1000 - $5000 exposed
  MEDIUM: 'medium', // $500 - $1000 exposed
  LOW: 'low', // < $500 exposed
} as const;

export type GapRiskLevel = (typeof GapRiskLevel)[keyof typeof GapRiskLevel];

/**
 * Types of missing documentation
 */
export const MissingDocType = {
  RECEIPT: 'receipt',
  PHOTO: 'photo',
  SERIAL_NUMBER: 'serialNumber',
  INSURANCE: 'insurance',
  APPRAISAL: 'appraisal',
} as const;

export type MissingDocType = (typeof MissingDocType)[keyof typeof MissingDocType];

/**
 * Coverage gap for a single item
 */
export interface CoverageGap {
  itemId: string;
  itemName: string;
  category: string | null;
  currentValue: number;
  missingDocuments: MissingDocType[];
  riskLevel: GapRiskLevel;
  riskValue: number;
  hasReceipt: boolean;
  hasPhoto: boolean;
  hasSerialNumber: boolean;
  hasInsurance: boolean;
  location: string;
  lastVerifiedAt: Date | null;
}

/**
 * Summary of all coverage gaps
 */
export interface CoverageGapSummary {
  totalHighValueItems: number;
  itemsWithGaps: number;
  totalExposure: number;
  gapClosureRate: number;
  byRiskLevel: Record<GapRiskLevel, { count: number; value: number }>;
  itemsNeedingReceipts: number;
  itemsNeedingPhotos: number;
  itemsNeedingSerialNumbers: number;
  itemsNeedingInsurance: number;
}

/**
 * Coverage gap report
 */
export interface CoverageGapReport {
  generatedAt: string;
  userId: string;
  threshold: number;
  summary: CoverageGapSummary;
  gaps: CoverageGap[];
}

/**
 * Workflow state for tracking gap closure progress
 * Note: State is stored client-side in localStorage for persistence across sessions
 */
export interface GapWorkflowState {
  userId: string;
  startedAt: string;
  lastUpdatedAt: string;
  totalGapsAtStart: number;
  gapsResolved: number;
  gapsRemaining: number;
  targetItems: string[];
  completedItems: string[];
}

/**
 * CoverageGapService
 * Detects and reports on items missing critical documentation for insurance purposes.
 * H3-001: Coverage gap check - Flag items missing documentation
 */
export class CoverageGapService {
  private static DEFAULT_HIGH_VALUE_THRESHOLD = 500;

  constructor(private db: Database) {}

  /**
   * Get risk level based on exposed value
   */
  private getRiskLevel(exposedValue: number): GapRiskLevel {
    if (exposedValue > 5000) return GapRiskLevel.CRITICAL;
    if (exposedValue > 1000) return GapRiskLevel.HIGH;
    if (exposedValue > 500) return GapRiskLevel.MEDIUM;
    return GapRiskLevel.LOW;
  }

  /**
   * Parse item value from string
   */
  private parseValue(
    currentValue: string | null | undefined,
    value: string | null | undefined
  ): number {
    return parseFloat(currentValue?.toString() || value?.toString() || '0');
  }

  /**
   * Get serial number from AI extracted data
   */
  private getSerialNumber(aiData: Record<string, unknown> | null | undefined): string | null {
    if (!aiData) return null;
    return (aiData.serialNumber as string) || null;
  }

  /**
   * Build location string from item relations
   */
  private buildLocationString(item: {
    currentLocation?: { name: string } | null;
    currentArea?: { name: string } | null;
    currentContainer?: { name: string } | null;
  }): string {
    return (
      [item.currentLocation?.name, item.currentArea?.name, item.currentContainer?.name]
        .filter(Boolean)
        .join(' > ') || 'Unknown'
    );
  }

  /**
   * Get coverage gaps for high-value items
   */
  async getCoverageGaps(
    userId: string,
    options?: { threshold?: number; includeInsured?: boolean }
  ): Promise<CoverageGapReport> {
    const threshold = options?.threshold ?? CoverageGapService.DEFAULT_HIGH_VALUE_THRESHOLD;
    const includeInsured = options?.includeInsured ?? false;

    // Get all high-value items with their relations
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
        insurance: true,
        documents: true,
      },
    });

    // Filter to high-value items in active states
    const activeStates = ['ACTIVE', 'STORED', 'PACKED'];
    const highValueItems = userItems.filter((item) => {
      const value = this.parseValue(item.currentValue, item.value);
      const isActiveState = activeStates.includes(item.state);
      return value >= threshold && isActiveState;
    });

    // Analyze each item for gaps
    const gaps: CoverageGap[] = [];
    let totalExposure = 0;
    let itemsNeedingReceipts = 0;
    let itemsNeedingPhotos = 0;
    let itemsNeedingSerialNumbers = 0;
    let itemsNeedingInsurance = 0;

    const byRiskLevel: Record<GapRiskLevel, { count: number; value: number }> = {
      [GapRiskLevel.CRITICAL]: { count: 0, value: 0 },
      [GapRiskLevel.HIGH]: { count: 0, value: 0 },
      [GapRiskLevel.MEDIUM]: { count: 0, value: 0 },
      [GapRiskLevel.LOW]: { count: 0, value: 0 },
    };

    for (const item of highValueItems) {
      const value = this.parseValue(item.currentValue, item.value);
      const itemDocs = item.documents || [];
      const itemInsurance = item.insurance || [];

      // Check for missing documentation
      const hasReceipt = itemDocs.some(
        (doc) => doc.documentType === DocumentType.RECEIPT || doc.documentType === DocumentType.INVOICE
      );
      const hasPhoto = (item.images as string[])?.length > 0;
      const hasSerialNumber = !!this.getSerialNumber(item.aiExtractedData);
      const hasInsurance = itemInsurance.length > 0;

      // Skip if item has all docs (unless we want to include insured items)
      if (hasReceipt && hasPhoto && hasSerialNumber && hasInsurance && !includeInsured) {
        continue;
      }

      // Build list of missing documents
      const missingDocuments: MissingDocType[] = [];
      if (!hasReceipt) {
        missingDocuments.push(MissingDocType.RECEIPT);
        itemsNeedingReceipts++;
      }
      if (!hasPhoto) {
        missingDocuments.push(MissingDocType.PHOTO);
        itemsNeedingPhotos++;
      }
      if (!hasSerialNumber) {
        missingDocuments.push(MissingDocType.SERIAL_NUMBER);
        itemsNeedingSerialNumbers++;
      }
      if (!hasInsurance) {
        missingDocuments.push(MissingDocType.INSURANCE);
        itemsNeedingInsurance++;
      }

      // Skip if no gaps
      if (missingDocuments.length === 0) {
        continue;
      }

      // Calculate risk - full value is at risk if no receipt for claims
      const riskValue = hasReceipt ? 0 : value;
      const riskLevel = this.getRiskLevel(riskValue);

      totalExposure += riskValue;
      byRiskLevel[riskLevel].count++;
      byRiskLevel[riskLevel].value += riskValue;

      gaps.push({
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        currentValue: value,
        missingDocuments,
        riskLevel,
        riskValue,
        hasReceipt,
        hasPhoto,
        hasSerialNumber,
        hasInsurance,
        location: this.buildLocationString(item),
        lastVerifiedAt: item.lastVerifiedAt,
      });
    }

    // Sort by risk value descending
    gaps.sort((a, b) => b.riskValue - a.riskValue);

    // Calculate gap closure rate
    const totalWithAllDocs = highValueItems.filter((item) => {
      const itemDocs = item.documents || [];
      const hasReceipt = itemDocs.some(
        (doc) => doc.documentType === DocumentType.RECEIPT || doc.documentType === DocumentType.INVOICE
      );
      const hasPhoto = (item.images as string[])?.length > 0;
      const hasSerialNumber = !!this.getSerialNumber(item.aiExtractedData);
      return hasReceipt && hasPhoto && hasSerialNumber;
    }).length;

    const gapClosureRate =
      highValueItems.length > 0
        ? Math.round((totalWithAllDocs / highValueItems.length) * 100)
        : 100;

    return {
      generatedAt: new Date().toISOString(),
      userId,
      threshold,
      summary: {
        totalHighValueItems: highValueItems.length,
        itemsWithGaps: gaps.length,
        totalExposure: Math.round(totalExposure * 100) / 100,
        gapClosureRate,
        byRiskLevel,
        itemsNeedingReceipts,
        itemsNeedingPhotos,
        itemsNeedingSerialNumbers,
        itemsNeedingInsurance,
      },
      gaps,
    };
  }

  /**
   * Get a specific item's gap details with quick action suggestions
   */
  async getItemGapDetails(
    itemId: string,
    userId: string
  ): Promise<{
    item: CoverageGap | null;
    quickActions: Array<{
      type: MissingDocType;
      label: string;
      description: string;
      actionUrl: string;
    }>;
  }> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
        insurance: true,
        documents: true,
      },
    });

    if (!item) {
      return { item: null, quickActions: [] };
    }

    const value = this.parseValue(item.currentValue, item.value);
    const itemDocs = item.documents || [];
    const itemInsurance = item.insurance || [];

    const hasReceipt = itemDocs.some(
      (doc) => doc.documentType === DocumentType.RECEIPT || doc.documentType === DocumentType.INVOICE
    );
    const hasPhoto = (item.images as string[])?.length > 0;
    const hasSerialNumber = !!this.getSerialNumber(item.aiExtractedData);
    const hasInsurance = itemInsurance.length > 0;

    const missingDocuments: MissingDocType[] = [];
    if (!hasReceipt) missingDocuments.push(MissingDocType.RECEIPT);
    if (!hasPhoto) missingDocuments.push(MissingDocType.PHOTO);
    if (!hasSerialNumber) missingDocuments.push(MissingDocType.SERIAL_NUMBER);
    if (!hasInsurance) missingDocuments.push(MissingDocType.INSURANCE);

    const riskValue = hasReceipt ? 0 : value;
    const riskLevel = this.getRiskLevel(riskValue);

    const gap: CoverageGap = {
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      currentValue: value,
      missingDocuments,
      riskLevel,
      riskValue,
      hasReceipt,
      hasPhoto,
      hasSerialNumber,
      hasInsurance,
      location: this.buildLocationString(item),
      lastVerifiedAt: item.lastVerifiedAt,
    };

    // Build quick actions
    const quickActions: Array<{
      type: MissingDocType;
      label: string;
      description: string;
      actionUrl: string;
    }> = [];

    if (!hasReceipt) {
      quickActions.push({
        type: MissingDocType.RECEIPT,
        label: 'Upload Receipt',
        description: 'Add a receipt or invoice to prove purchase for insurance claims',
        actionUrl: `/items/${itemId}/documents/new?type=receipt`,
      });
    }

    if (!hasPhoto) {
      quickActions.push({
        type: MissingDocType.PHOTO,
        label: 'Add Photo',
        description: 'Take or upload a photo showing current condition',
        actionUrl: `/items/${itemId}/edit#photos`,
      });
    }

    if (!hasSerialNumber) {
      quickActions.push({
        type: MissingDocType.SERIAL_NUMBER,
        label: 'Add Serial Number',
        description: 'Record the serial number for identification',
        actionUrl: `/items/${itemId}/edit#details`,
      });
    }

    if (!hasInsurance) {
      quickActions.push({
        type: MissingDocType.INSURANCE,
        label: 'Add to Insurance Policy',
        description: 'Link this item to an insurance policy',
        actionUrl: `/items/${itemId}/insurance`,
      });
    }

    return { item: gap, quickActions };
  }

  /**
   * Get items that were recently added without documentation
   * Used for notifications when high-value items are added without docs
   */
  async getRecentHighValueItemsWithoutDocs(
    userId: string,
    options?: { days?: number; threshold?: number }
  ): Promise<CoverageGap[]> {
    const days = options?.days ?? 7;
    const threshold = options?.threshold ?? CoverageGapService.DEFAULT_HIGH_VALUE_THRESHOLD;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const recentItems = await this.db.query.items.findMany({
      where: and(eq(items.userId, userId), gte(items.createdAt, cutoffDate)),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
        insurance: true,
        documents: true,
      },
    });

    const gaps: CoverageGap[] = [];

    for (const item of recentItems) {
      const value = this.parseValue(item.currentValue, item.value);
      if (value < threshold) continue;

      const itemDocs = item.documents || [];
      const itemInsurance = item.insurance || [];

      const hasReceipt = itemDocs.some(
        (doc) => doc.documentType === DocumentType.RECEIPT || doc.documentType === DocumentType.INVOICE
      );
      const hasPhoto = (item.images as string[])?.length > 0;
      const hasSerialNumber = !!this.getSerialNumber(item.aiExtractedData);
      const hasInsurance = itemInsurance.length > 0;

      // Only include items missing key documentation
      if (hasReceipt && hasPhoto) continue;

      const missingDocuments: MissingDocType[] = [];
      if (!hasReceipt) missingDocuments.push(MissingDocType.RECEIPT);
      if (!hasPhoto) missingDocuments.push(MissingDocType.PHOTO);
      if (!hasSerialNumber) missingDocuments.push(MissingDocType.SERIAL_NUMBER);
      if (!hasInsurance) missingDocuments.push(MissingDocType.INSURANCE);

      const riskValue = hasReceipt ? 0 : value;
      const riskLevel = this.getRiskLevel(riskValue);

      gaps.push({
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        currentValue: value,
        missingDocuments,
        riskLevel,
        riskValue,
        hasReceipt,
        hasPhoto,
        hasSerialNumber,
        hasInsurance,
        location: this.buildLocationString(item),
        lastVerifiedAt: item.lastVerifiedAt,
      });
    }

    return gaps.sort((a, b) => b.riskValue - a.riskValue);
  }

  /**
   * Export coverage gap report data for insurance discussions
   */
  async exportReport(
    userId: string,
    options?: { threshold?: number; format?: 'json' | 'csv' }
  ): Promise<{
    data: string;
    filename: string;
    mimeType: string;
  }> {
    const format = options?.format ?? 'json';
    const report = await this.getCoverageGaps(userId, { threshold: options?.threshold });

    if (format === 'csv') {
      const headers = [
        'Item Name',
        'Category',
        'Value',
        'Risk Level',
        'Risk Value',
        'Location',
        'Has Receipt',
        'Has Photo',
        'Has Serial Number',
        'Has Insurance',
        'Missing Documentation',
      ];

      const rows = report.gaps.map((gap) => [
        `"${gap.itemName.replace(/"/g, '""')}"`,
        `"${gap.category || ''}"`,
        gap.currentValue.toFixed(2),
        gap.riskLevel,
        gap.riskValue.toFixed(2),
        `"${gap.location.replace(/"/g, '""')}"`,
        gap.hasReceipt ? 'Yes' : 'No',
        gap.hasPhoto ? 'Yes' : 'No',
        gap.hasSerialNumber ? 'Yes' : 'No',
        gap.hasInsurance ? 'Yes' : 'No',
        `"${gap.missingDocuments.join(', ')}"`,
      ]);

      const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');

      return {
        data: csv,
        filename: `coverage-gaps-${new Date().toISOString().slice(0, 10)}.csv`,
        mimeType: 'text/csv',
      };
    }

    // JSON format
    return {
      data: JSON.stringify(report, null, 2),
      filename: `coverage-gaps-${new Date().toISOString().slice(0, 10)}.json`,
      mimeType: 'application/json',
    };
  }
}
