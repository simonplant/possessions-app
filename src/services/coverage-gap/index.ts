import { Database } from '@/db/client';
import { items, DocumentType } from '@/db/schema';
import { eq, and, gte } from 'drizzle-orm';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

// Extend jsPDF type for autotable
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: {
      head?: string[][];
      body?: (string | number)[][];
      startY?: number;
      margin?: { left?: number; right?: number; top?: number; bottom?: number };
      styles?: Record<string, unknown>;
      headStyles?: Record<string, unknown>;
      columnStyles?: Record<number, Record<string, unknown>>;
      theme?: string;
      didDrawPage?: (data: { pageNumber: number; pageCount: number }) => void;
    }) => jsPDF;
    lastAutoTable: {
      finalY: number;
    };
  }
}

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
  PURCHASE_DATE: 'purchaseDate',
  INSURANCE: 'insurance',
  APPRAISAL: 'appraisal',
} as const;

export type MissingDocType = (typeof MissingDocType)[keyof typeof MissingDocType];

/**
 * Documentation level for insurance readiness
 */
export const DocLevel = {
  COMPLETE: 'complete', // Has all premium docs
  BASIC: 'basic', // Has minimum required docs (photo + value)
  INCOMPLETE: 'incomplete', // Missing required docs
} as const;

export type DocLevel = (typeof DocLevel)[keyof typeof DocLevel];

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
  hasPurchaseDate: boolean;
  hasInsurance: boolean;
  docLevel: DocLevel;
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
  insuranceReadinessScore: number;
  byRiskLevel: Record<GapRiskLevel, { count: number; value: number }>;
  byDocLevel: Record<DocLevel, { count: number; value: number }>;
  itemsNeedingReceipts: number;
  itemsNeedingPhotos: number;
  itemsNeedingSerialNumbers: number;
  itemsNeedingPurchaseDate: number;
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
   * Get documentation level for an item
   * - COMPLETE: has receipt, serial number, purchase date (premium)
   * - BASIC: has at least 1 photo and value estimate (minimum)
   * - INCOMPLETE: missing required documentation
   */
  private getDocLevel(
    hasPhoto: boolean,
    hasValue: boolean,
    hasReceipt: boolean,
    hasSerialNumber: boolean,
    hasPurchaseDate: boolean
  ): DocLevel {
    // Premium documentation: receipt + serial + purchase date
    if (hasReceipt && hasSerialNumber && hasPurchaseDate) {
      return DocLevel.COMPLETE;
    }
    // Basic documentation: at least 1 photo + value estimate
    if (hasPhoto && hasValue) {
      return DocLevel.BASIC;
    }
    return DocLevel.INCOMPLETE;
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
    let itemsNeedingPurchaseDate = 0;
    let itemsNeedingInsurance = 0;

    const byRiskLevel: Record<GapRiskLevel, { count: number; value: number }> = {
      [GapRiskLevel.CRITICAL]: { count: 0, value: 0 },
      [GapRiskLevel.HIGH]: { count: 0, value: 0 },
      [GapRiskLevel.MEDIUM]: { count: 0, value: 0 },
      [GapRiskLevel.LOW]: { count: 0, value: 0 },
    };

    const byDocLevel: Record<DocLevel, { count: number; value: number }> = {
      [DocLevel.COMPLETE]: { count: 0, value: 0 },
      [DocLevel.BASIC]: { count: 0, value: 0 },
      [DocLevel.INCOMPLETE]: { count: 0, value: 0 },
    };

    // Track all items for insurance readiness calculation
    let totalReadinessPoints = 0;
    const maxPointsPerItem = 5; // photo, value, receipt, serial, purchaseDate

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
      const hasPurchaseDate = !!item.purchaseDate;
      const hasValue = value > 0;
      const hasInsurance = itemInsurance.length > 0;

      // Calculate readiness points for this item
      let itemPoints = 0;
      if (hasPhoto) itemPoints++;
      if (hasValue) itemPoints++;
      if (hasReceipt) itemPoints++;
      if (hasSerialNumber) itemPoints++;
      if (hasPurchaseDate) itemPoints++;
      totalReadinessPoints += itemPoints;

      // Determine documentation level
      const docLevel = this.getDocLevel(hasPhoto, hasValue, hasReceipt, hasSerialNumber, hasPurchaseDate);
      byDocLevel[docLevel].count++;
      byDocLevel[docLevel].value += value;

      // Skip if item has all docs (unless we want to include insured items)
      if (hasReceipt && hasPhoto && hasSerialNumber && hasPurchaseDate && hasInsurance && !includeInsured) {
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
      if (!hasPurchaseDate) {
        missingDocuments.push(MissingDocType.PURCHASE_DATE);
        itemsNeedingPurchaseDate++;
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
        hasPurchaseDate,
        hasInsurance,
        docLevel,
        location: this.buildLocationString(item),
        lastVerifiedAt: item.lastVerifiedAt,
      });
    }

    // Sort by risk value descending
    gaps.sort((a, b) => b.riskValue - a.riskValue);

    // Calculate gap closure rate (items with all premium docs)
    const totalWithAllDocs = highValueItems.filter((item) => {
      const itemDocs = item.documents || [];
      const hasReceipt = itemDocs.some(
        (doc) => doc.documentType === DocumentType.RECEIPT || doc.documentType === DocumentType.INVOICE
      );
      const hasPhoto = (item.images as string[])?.length > 0;
      const hasSerialNumber = !!this.getSerialNumber(item.aiExtractedData);
      const hasPurchaseDate = !!item.purchaseDate;
      return hasReceipt && hasPhoto && hasSerialNumber && hasPurchaseDate;
    }).length;

    const gapClosureRate =
      highValueItems.length > 0
        ? Math.round((totalWithAllDocs / highValueItems.length) * 100)
        : 100;

    // Calculate insurance readiness score (0-100)
    // Based on percentage of documentation points achieved across all items
    const maxTotalPoints = highValueItems.length * maxPointsPerItem;
    const insuranceReadinessScore =
      maxTotalPoints > 0
        ? Math.round((totalReadinessPoints / maxTotalPoints) * 100)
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
        insuranceReadinessScore,
        byRiskLevel,
        byDocLevel,
        itemsNeedingReceipts,
        itemsNeedingPhotos,
        itemsNeedingSerialNumbers,
        itemsNeedingPurchaseDate,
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
    const hasPurchaseDate = !!item.purchaseDate;
    const hasValue = value > 0;
    const hasInsurance = itemInsurance.length > 0;

    const docLevel = this.getDocLevel(hasPhoto, hasValue, hasReceipt, hasSerialNumber, hasPurchaseDate);

    const missingDocuments: MissingDocType[] = [];
    if (!hasReceipt) missingDocuments.push(MissingDocType.RECEIPT);
    if (!hasPhoto) missingDocuments.push(MissingDocType.PHOTO);
    if (!hasSerialNumber) missingDocuments.push(MissingDocType.SERIAL_NUMBER);
    if (!hasPurchaseDate) missingDocuments.push(MissingDocType.PURCHASE_DATE);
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
      hasPurchaseDate,
      hasInsurance,
      docLevel,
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

    if (!hasPurchaseDate) {
      quickActions.push({
        type: MissingDocType.PURCHASE_DATE,
        label: 'Add Purchase Date',
        description: 'Record when you purchased this item',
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
      const hasPurchaseDate = !!item.purchaseDate;
      const hasValue = value > 0;
      const hasInsurance = itemInsurance.length > 0;

      // Only include items missing key documentation (basic requirements)
      if (hasReceipt && hasPhoto) continue;

      const docLevel = this.getDocLevel(hasPhoto, hasValue, hasReceipt, hasSerialNumber, hasPurchaseDate);

      const missingDocuments: MissingDocType[] = [];
      if (!hasReceipt) missingDocuments.push(MissingDocType.RECEIPT);
      if (!hasPhoto) missingDocuments.push(MissingDocType.PHOTO);
      if (!hasSerialNumber) missingDocuments.push(MissingDocType.SERIAL_NUMBER);
      if (!hasPurchaseDate) missingDocuments.push(MissingDocType.PURCHASE_DATE);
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
        hasPurchaseDate,
        hasInsurance,
        docLevel,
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
        'Doc Level',
        'Risk Level',
        'Risk Value',
        'Location',
        'Has Receipt',
        'Has Photo',
        'Has Serial Number',
        'Has Purchase Date',
        'Has Insurance',
        'Missing Documentation',
      ];

      const rows = report.gaps.map((gap) => [
        `"${gap.itemName.replace(/"/g, '""')}"`,
        `"${gap.category || ''}"`,
        gap.currentValue.toFixed(2),
        gap.docLevel,
        gap.riskLevel,
        gap.riskValue.toFixed(2),
        `"${gap.location.replace(/"/g, '""')}"`,
        gap.hasReceipt ? 'Yes' : 'No',
        gap.hasPhoto ? 'Yes' : 'No',
        gap.hasSerialNumber ? 'Yes' : 'No',
        gap.hasPurchaseDate ? 'Yes' : 'No',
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

  /**
   * Format currency value for display
   */
  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  }

  /**
   * Format date for display
   */
  private formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  }

  /**
   * Generate PDF checklist for coverage gaps
   * AI-REC-002: Report exportable as checklist PDF
   */
  async generateGapChecklistPDF(
    userId: string,
    options?: { threshold?: number }
  ): Promise<ArrayBuffer> {
    const report = await this.getCoverageGaps(userId, { threshold: options?.threshold });

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;

    // === COVER PAGE ===
    this.generateChecklistCoverPage(doc, report, pageWidth, margin);

    // === CHECKLIST PAGES ===
    if (report.gaps.length > 0) {
      doc.addPage();
      this.generateChecklistItems(doc, report.gaps, margin, pageWidth, pageHeight);
    }

    return doc.output('arraybuffer');
  }

  /**
   * Generate cover page for checklist PDF
   */
  private generateChecklistCoverPage(
    doc: jsPDF,
    report: CoverageGapReport,
    pageWidth: number,
    margin: number
  ): void {
    const { summary } = report;

    // Title
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('Insurance Documentation Checklist', pageWidth / 2, 40, { align: 'center' });

    // Subtitle with date
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated on ${this.formatDate(new Date(report.generatedAt))}`, pageWidth / 2, 50, {
      align: 'center',
    });
    doc.setTextColor(0, 0, 0);

    // Insurance Readiness Score - prominent display
    const scoreY = 70;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Insurance Readiness Score', pageWidth / 2, scoreY, { align: 'center' });

    doc.setFontSize(48);
    const scoreColor = summary.insuranceReadinessScore >= 80
      ? [34, 197, 94] // green
      : summary.insuranceReadinessScore >= 50
        ? [234, 179, 8] // yellow
        : [239, 68, 68]; // red
    doc.setTextColor(scoreColor[0], scoreColor[1], scoreColor[2]);
    doc.text(`${summary.insuranceReadinessScore}%`, pageWidth / 2, scoreY + 20, { align: 'center' });
    doc.setTextColor(0, 0, 0);

    // Summary stats box
    const boxY = 110;
    doc.setDrawColor(229, 231, 235);
    doc.setFillColor(249, 250, 251);
    doc.roundedRect(margin, boxY, pageWidth - margin * 2, 50, 3, 3, 'FD');

    const statsY = boxY + 15;
    const statWidth = (pageWidth - margin * 2) / 4;

    // High-Value Items
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(summary.totalHighValueItems.toString(), margin + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('High-Value Items', margin + statWidth / 2, statsY + 8, { align: 'center' });

    // Items with Gaps
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(summary.itemsWithGaps.toString(), margin + statWidth + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Need Documentation', margin + statWidth + statWidth / 2, statsY + 8, { align: 'center' });

    // Total Exposure
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(this.formatCurrency(summary.totalExposure), margin + statWidth * 2 + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Total at Risk', margin + statWidth * 2 + statWidth / 2, statsY + 8, { align: 'center' });

    // Gap Closure
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(`${summary.gapClosureRate}%`, margin + statWidth * 3 + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Fully Documented', margin + statWidth * 3 + statWidth / 2, statsY + 8, { align: 'center' });

    doc.setTextColor(0, 0, 0);

    // Documentation Requirements Legend
    const legendY = boxY + 65;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Documentation Requirements', margin, legendY);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    let legendItemY = legendY + 12;

    doc.text('Basic (minimum for claims):', margin, legendItemY);
    doc.setTextColor(100, 100, 100);
    doc.text('At least 1 photo + value estimate', margin + 55, legendItemY);
    doc.setTextColor(0, 0, 0);

    legendItemY += 8;
    doc.text('Premium (recommended):', margin, legendItemY);
    doc.setTextColor(100, 100, 100);
    doc.text('Receipt + serial number + purchase date', margin + 55, legendItemY);
    doc.setTextColor(0, 0, 0);

    // Missing docs summary
    const missingSummaryY = legendY + 40;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Items Missing Documentation', margin, missingSummaryY);

    const missingData = [
      ['Receipt/Invoice', summary.itemsNeedingReceipts.toString()],
      ['Photo', summary.itemsNeedingPhotos.toString()],
      ['Serial Number', summary.itemsNeedingSerialNumbers.toString()],
      ['Purchase Date', summary.itemsNeedingPurchaseDate.toString()],
      ['Insurance Link', summary.itemsNeedingInsurance.toString()],
    ];

    doc.autoTable({
      head: [['Document Type', 'Items Needed']],
      body: missingData,
      startY: missingSummaryY + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 10, cellPadding: 3 },
      headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255] },
      columnStyles: {
        0: { cellWidth: 80 },
        1: { cellWidth: 40, halign: 'center' },
      },
      theme: 'striped',
    });
  }

  /**
   * Generate checklist items with checkboxes
   */
  private generateChecklistItems(
    doc: jsPDF,
    gaps: CoverageGap[],
    margin: number,
    pageWidth: number,
    pageHeight: number
  ): void {
    let currentY = margin;

    // Title
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Documentation Checklist', margin, currentY);
    currentY += 10;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(100, 100, 100);
    doc.text('Check off each item as you add the missing documentation', margin, currentY);
    doc.setTextColor(0, 0, 0);
    currentY += 10;

    // Generate checklist items
    for (const gap of gaps) {
      // Check if we need a new page
      const itemHeight = 25 + gap.missingDocuments.length * 6;
      if (currentY + itemHeight > pageHeight - margin) {
        doc.addPage();
        currentY = margin;
      }

      // Item header with checkbox
      const checkboxSize = 4;
      doc.setDrawColor(150, 150, 150);
      doc.rect(margin, currentY - 3, checkboxSize, checkboxSize);

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(gap.itemName, margin + checkboxSize + 3, currentY);

      // Value and risk on same line
      const valueText = this.formatCurrency(gap.currentValue);
      const riskBadge = gap.riskLevel.toUpperCase();
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`${valueText} | Risk: ${riskBadge}`, pageWidth - margin, currentY, { align: 'right' });

      currentY += 6;

      // Location
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(gap.location, margin + checkboxSize + 3, currentY);
      doc.setTextColor(0, 0, 0);
      currentY += 6;

      // Missing documentation checkboxes
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      for (const missingDoc of gap.missingDocuments) {
        const docLabels: Record<MissingDocType, string> = {
          [MissingDocType.RECEIPT]: '○ Add receipt or invoice',
          [MissingDocType.PHOTO]: '○ Take/upload photo',
          [MissingDocType.SERIAL_NUMBER]: '○ Add serial number',
          [MissingDocType.PURCHASE_DATE]: '○ Add purchase date',
          [MissingDocType.INSURANCE]: '○ Link to insurance policy',
          [MissingDocType.APPRAISAL]: '○ Get professional appraisal',
        };
        doc.text(docLabels[missingDoc], margin + checkboxSize + 8, currentY);
        currentY += 5;
      }

      currentY += 5;

      // Separator line
      doc.setDrawColor(229, 231, 235);
      doc.line(margin, currentY, pageWidth - margin, currentY);
      currentY += 8;
    }

    // Footer with instructions
    if (currentY + 30 < pageHeight - margin) {
      currentY = pageHeight - margin - 25;
      doc.setDrawColor(229, 231, 235);
      doc.line(margin, currentY, pageWidth - margin, currentY);
      currentY += 8;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(100, 100, 100);
      doc.text('Completing gaps improves your insurance readiness score.', margin, currentY);
      currentY += 5;
      doc.text('Generated by Possessions App - Insurance Gap Detection', margin, currentY);
      doc.setTextColor(0, 0, 0);
    }
  }
}
