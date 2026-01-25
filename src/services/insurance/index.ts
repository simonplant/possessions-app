import { Database } from '@/db/client';
import { insurancePolicies, itemInsurance, items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { CoverageGapService } from '@/services/coverage-gap';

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
 * Insurance PDF report options
 */
export interface InsurancePDFOptions {
  userId: string;
  groupBy?: 'location' | 'category';
  locationId?: string;
  categoryFilter?: string;
  minValue?: number;
  policyId?: string;
}

/**
 * Insurance report item for PDF generation
 */
interface InsuranceReportItem {
  name: string;
  description: string | null;
  category: string | null;
  value: number;
  purchaseDate: string | null;
  purchasePrice: number | null;
  condition: string | null;
  area: string;
  images: string[];
  serialNumber: string | null;
  insuranceStatus: 'covered' | 'uncovered';
}

/**
 * Insurance Service
 * Handles insurance policy management and documentation generation
 * PRD Feature: FR-4.3 Insurance Documentation Workflow
 */
export class InsuranceService {
  constructor(private db: Database) {}

  // ========================================
  // Policy Management
  // ========================================

  /**
   * Create a new insurance policy
   */
  async createPolicy(
    userId: string,
    data: {
      name: string;
      provider?: string;
      policyNumber?: string;
      coverageAmount?: number;
      deductible?: number;
      premiumMonthly?: number;
      startDate?: string;
      renewalDate?: string;
      notes?: string;
    }
  ): Promise<typeof insurancePolicies.$inferSelect> {
    const [policy] = await this.db
      .insert(insurancePolicies)
      .values({
        userId,
        name: data.name,
        provider: data.provider,
        policyNumber: data.policyNumber,
        coverageAmount: data.coverageAmount?.toString(),
        deductible: data.deductible?.toString(),
        premiumMonthly: data.premiumMonthly?.toString(),
        startDate: data.startDate,
        renewalDate: data.renewalDate,
        notes: data.notes,
      })
      .returning();

    return policy;
  }

  /**
   * Get all policies for a user
   */
  async getUserPolicies(userId: string): Promise<Array<typeof insurancePolicies.$inferSelect>> {
    return await this.db.query.insurancePolicies.findMany({
      where: eq(insurancePolicies.userId, userId),
    });
  }

  /**
   * Get a specific policy with its covered items
   */
  async getPolicy(
    policyId: string,
    userId: string
  ): Promise<
    | (typeof insurancePolicies.$inferSelect & {
        coveredItems: Array<{
          itemInsurance: typeof itemInsurance.$inferSelect;
          item: typeof items.$inferSelect;
        }>;
      })
    | null
  > {
    const policy = await this.db.query.insurancePolicies.findFirst({
      where: and(eq(insurancePolicies.id, policyId), eq(insurancePolicies.userId, userId)),
      with: {
        itemInsurance: {
          with: {
            item: true,
          },
        },
      },
    });

    if (!policy) return null;

    return {
      ...policy,
      coveredItems: (policy.itemInsurance || []).map((ii) => ({
        itemInsurance: ii,
        item: ii.item,
      })),
    };
  }

  /**
   * Update a policy
   */
  async updatePolicy(
    policyId: string,
    userId: string,
    data: Partial<{
      name: string;
      provider: string;
      policyNumber: string;
      coverageAmount: number;
      deductible: number;
      premiumMonthly: number;
      startDate: string;
      renewalDate: string;
      notes: string;
    }>
  ): Promise<typeof insurancePolicies.$inferSelect | null> {
    const [updated] = await this.db
      .update(insurancePolicies)
      .set({
        ...data,
        coverageAmount: data.coverageAmount?.toString(),
        deductible: data.deductible?.toString(),
        premiumMonthly: data.premiumMonthly?.toString(),
        updatedAt: new Date(),
      })
      .where(and(eq(insurancePolicies.id, policyId), eq(insurancePolicies.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Delete a policy
   */
  async deletePolicy(policyId: string, userId: string): Promise<boolean> {
    await this.db
      .delete(insurancePolicies)
      .where(and(eq(insurancePolicies.id, policyId), eq(insurancePolicies.userId, userId)));

    return true;
  }

  // ========================================
  // Item-Policy Assignment
  // ========================================

  /**
   * Assign an item to a policy
   */
  async assignItemToPolicy(params: {
    itemId: string;
    policyId: string;
    coveredValue?: number;
    riderRequired?: boolean;
    notes?: string;
  }): Promise<typeof itemInsurance.$inferSelect> {
    // Check if already assigned
    const existing = await this.db.query.itemInsurance.findFirst({
      where: and(
        eq(itemInsurance.itemId, params.itemId),
        eq(itemInsurance.policyId, params.policyId)
      ),
    });

    if (existing) {
      // Update existing assignment
      const [updated] = await this.db
        .update(itemInsurance)
        .set({
          coveredValue: params.coveredValue?.toString(),
          riderRequired: params.riderRequired,
          notes: params.notes,
        })
        .where(eq(itemInsurance.id, existing.id))
        .returning();

      return updated;
    }

    // Create new assignment
    const [assignment] = await this.db
      .insert(itemInsurance)
      .values({
        itemId: params.itemId,
        policyId: params.policyId,
        coveredValue: params.coveredValue?.toString(),
        riderRequired: params.riderRequired,
        notes: params.notes,
      })
      .returning();

    return assignment;
  }

  /**
   * Remove an item from a policy
   */
  async deleteItemFromPolicy(itemId: string, policyId: string): Promise<boolean> {
    await this.db
      .delete(itemInsurance)
      .where(and(eq(itemInsurance.itemId, itemId), eq(itemInsurance.policyId, policyId)));

    return true;
  }

  /**
   * Get all policies covering a specific item
   */
  async getItemPolicies(itemId: string): Promise<
    Array<{
      policy: typeof insurancePolicies.$inferSelect;
      coverage: typeof itemInsurance.$inferSelect;
    }>
  > {
    const coverages = await this.db.query.itemInsurance.findMany({
      where: eq(itemInsurance.itemId, itemId),
      with: {
        policy: true,
      },
    });

    return coverages.map((c) => ({
      policy: c.policy,
      coverage: c,
    }));
  }

  // ========================================
  // Coverage Analysis
  // ========================================

  /**
   * Get items that are not covered by any insurance
   */
  async getCoverageGaps(
    userId: string,
    options?: { minValue?: number }
  ): Promise<Array<typeof items.$inferSelect>> {
    const minValue = options?.minValue || 100;

    // Get all user items
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        insurance: true,
      },
    });

    // Filter to items without insurance coverage and above min value
    return userItems.filter((item) => {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      const hasCoverage = item.insurance && item.insurance.length > 0;
      return !hasCoverage && value >= minValue;
    });
  }

  /**
   * Calculate total replacement cost for all items
   */
  async calculateReplacementCost(userId: string): Promise<{
    total: number;
    covered: number;
    uncovered: number;
    coveragePercent: number;
    byLocation: Record<string, { total: number; covered: number }>;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        insurance: true,
        currentLocation: true,
      },
    });

    let total = 0;
    let covered = 0;
    const byLocation: Record<string, { total: number; covered: number }> = {};

    for (const item of userItems) {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      total += value;

      const locationName = item.currentLocation?.name || 'No Location';
      if (!byLocation[locationName]) {
        byLocation[locationName] = { total: 0, covered: 0 };
      }
      byLocation[locationName].total += value;

      if (item.insurance && item.insurance.length > 0) {
        // Use the covered value from insurance, or fall back to item value
        const coveredValue = item.insurance.reduce((sum, ins) => {
          return sum + parseFloat(ins.coveredValue?.toString() || value.toString());
        }, 0);
        covered += coveredValue;
        byLocation[locationName].covered += coveredValue;
      }
    }

    return {
      total: Math.round(total * 100) / 100,
      covered: Math.round(covered * 100) / 100,
      uncovered: Math.round((total - covered) * 100) / 100,
      coveragePercent: total > 0 ? Math.round((covered / total) * 100) : 0,
      byLocation,
    };
  }

  // ========================================
  // Report Generation
  // ========================================

  /**
   * Generate inventory report data for insurance purposes
   */
  async generateInventoryReport(
    userId: string,
    options?: {
      locationId?: string;
      categoryFilter?: string;
      minValue?: number;
      policyId?: string;
    }
  ): Promise<{
    generatedAt: string;
    totalItems: number;
    totalValue: number;
    items: Array<{
      name: string;
      description: string | null;
      category: string | null;
      value: number;
      purchaseDate: string | null;
      purchasePrice: number | null;
      condition: string | null;
      area: string;
      images: string[];
      serialNumber: string | null;
      insuranceStatus: 'covered' | 'uncovered';
    }>;
    summary: {
      byCategory: Record<string, { count: number; value: number }>;
      byArea: Record<string, { count: number; value: number }>;
    };
  }> {
    // Build query conditions
    const whereConditions = [eq(items.userId, userId)];

    const userItems = await this.db.query.items.findMany({
      where: and(...whereConditions),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
        insurance: true,
      },
    });

    // Apply filters
    let filteredItems = userItems;

    if (options?.locationId) {
      filteredItems = filteredItems.filter((i) => i.currentLocationId === options.locationId);
    }

    if (options?.categoryFilter) {
      filteredItems = filteredItems.filter((i) => i.category === options.categoryFilter);
    }

    if (options?.minValue) {
      filteredItems = filteredItems.filter((i) => {
        const value = parseFloat(i.currentValue?.toString() || i.value?.toString() || '0');
        return value >= options.minValue!;
      });
    }

    if (options?.policyId) {
      filteredItems = filteredItems.filter((i) =>
        i.insurance?.some((ins) => ins.policyId === options.policyId)
      );
    }

    // Build report data
    let totalValue = 0;
    const byCategory: Record<string, { count: number; value: number }> = {};
    const byArea: Record<string, { count: number; value: number }> = {};

    const reportItems = filteredItems.map((item) => {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      totalValue += value;

      // Category summary
      const category = item.category || 'Uncategorized';
      if (!byCategory[category]) {
        byCategory[category] = { count: 0, value: 0 };
      }
      byCategory[category].count++;
      byCategory[category].value += value;

      // Area summary
      const area =
        [item.currentLocation?.name, item.currentArea?.name, item.currentContainer?.name]
          .filter(Boolean)
          .join(' > ') || 'Unknown';

      if (!byArea[area]) {
        byArea[area] = { count: 0, value: 0 };
      }
      byArea[area].count++;
      byArea[area].value += value;

      return {
        name: item.name,
        description: item.description,
        category: item.category,
        value,
        purchaseDate: item.purchaseDate,
        purchasePrice: item.purchasePrice ? parseFloat(item.purchasePrice) : null,
        condition: (item.aiExtractedData?.condition as string) || null,
        area,
        images: (item.images as string[]) || [],
        serialNumber: (item.aiExtractedData?.serialNumber as string) || null,
        insuranceStatus:
          item.insurance && item.insurance.length > 0
            ? ('covered' as const)
            : ('uncovered' as const),
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      totalItems: reportItems.length,
      totalValue: Math.round(totalValue * 100) / 100,
      items: reportItems,
      summary: {
        byCategory,
        byArea,
      },
    };
  }

  // ========================================
  // PDF Report Generation
  // ========================================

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
   * Add page footer to PDF
   */
  private addPageFooter(
    doc: jsPDF,
    pageWidth: number,
    pageHeight: number,
    margin: number
  ): void {
    const footerY = pageHeight - 10;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);

    // Page number
    const pageNumber = doc.getCurrentPageInfo().pageNumber;
    doc.text(`Page ${pageNumber}`, pageWidth / 2, footerY, { align: 'center' });

    // App name and disclaimer
    doc.text('Insurance Inventory Report - Possessions App', margin, footerY);

    doc.setTextColor(0, 0, 0);
  }

  /**
   * Generate insurance-ready PDF report with photos, values, and serial numbers
   * PRD Feature: H1-001 Insurance Report
   * AI-REC-002: Gap scan runs automatically after insurance report generation
   */
  async generateInsurancePDF(options: InsurancePDFOptions): Promise<ArrayBuffer> {
    const { userId, groupBy = 'location' } = options;

    // Get report data using existing method
    const reportData = await this.generateInventoryReport(userId, {
      locationId: options.locationId,
      categoryFilter: options.categoryFilter,
      minValue: options.minValue,
      policyId: options.policyId,
    });

    // Get coverage gap data for inclusion in report
    const coverageGapService = new CoverageGapService(this.db);
    const gapReport = await coverageGapService.getCoverageGaps(userId, {
      threshold: options.minValue || 500,
    });

    // Create PDF document
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;

    // === COVER PAGE ===
    this.generateInsuranceCoverPage(doc, reportData, pageWidth, pageHeight, margin);

    // === SUMMARY PAGE ===
    doc.addPage();
    this.generateSummaryPage(doc, reportData, margin);

    // === ITEM PAGES (grouped by location or category) ===
    const groupedItems = this.groupItems(reportData.items, groupBy);
    const groupKeys = Object.keys(groupedItems).sort();

    for (const groupName of groupKeys) {
      const groupItems = groupedItems[groupName];
      doc.addPage();
      this.generateItemsPage(doc, groupName, groupItems, margin, pageWidth, pageHeight);
    }

    // Handle empty inventory
    if (groupKeys.length === 0) {
      doc.addPage();
      doc.setFontSize(14);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text('No items in inventory.', pageWidth / 2, pageHeight / 2, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    }

    // === GAP REPORT PAGE (AI-REC-002) ===
    if (gapReport.gaps.length > 0) {
      doc.addPage();
      this.generateGapSummaryPage(doc, gapReport, margin, pageWidth);
    }

    return doc.output('arraybuffer');
  }

  /**
   * Generate gap summary page for insurance PDF
   * AI-REC-002: Gap scan runs automatically after insurance report generation
   */
  private generateGapSummaryPage(
    doc: jsPDF,
    gapReport: {
      summary: {
        totalHighValueItems: number;
        itemsWithGaps: number;
        totalExposure: number;
        insuranceReadinessScore: number;
        itemsNeedingReceipts: number;
        itemsNeedingPhotos: number;
        itemsNeedingSerialNumbers: number;
        itemsNeedingPurchaseDate: number;
      };
      gaps: Array<{
        itemName: string;
        currentValue: number;
        missingDocuments: string[];
        riskLevel: string;
      }>;
    },
    margin: number,
    _pageWidth: number
  ): void {
    let currentY = margin;

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Documentation Gap Report', margin, currentY);
    currentY += 12;

    // Insurance Readiness Score
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    const scoreColor = gapReport.summary.insuranceReadinessScore >= 80
      ? [34, 197, 94]
      : gapReport.summary.insuranceReadinessScore >= 50
        ? [234, 179, 8]
        : [239, 68, 68];
    doc.text('Insurance Readiness Score: ', margin, currentY);
    doc.setTextColor(scoreColor[0], scoreColor[1], scoreColor[2]);
    doc.text(`${gapReport.summary.insuranceReadinessScore}%`, margin + 55, currentY);
    doc.setTextColor(0, 0, 0);
    currentY += 12;

    // Summary stats
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`High-value items: ${gapReport.summary.totalHighValueItems}`, margin, currentY);
    currentY += 6;
    doc.text(`Items needing documentation: ${gapReport.summary.itemsWithGaps}`, margin, currentY);
    currentY += 6;
    doc.text(`Total exposure: ${this.formatCurrency(gapReport.summary.totalExposure)}`, margin, currentY);
    currentY += 12;

    // Missing documentation summary
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Missing Documentation Summary', margin, currentY);
    currentY += 8;

    const missingData = [
      ['Receipt/Invoice', gapReport.summary.itemsNeedingReceipts.toString()],
      ['Photo', gapReport.summary.itemsNeedingPhotos.toString()],
      ['Serial Number', gapReport.summary.itemsNeedingSerialNumbers.toString()],
      ['Purchase Date', gapReport.summary.itemsNeedingPurchaseDate.toString()],
    ];

    doc.autoTable({
      head: [['Document Type', 'Items Missing']],
      body: missingData,
      startY: currentY,
      margin: { left: margin, right: margin },
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255] },
      columnStyles: {
        0: { cellWidth: 60 },
        1: { cellWidth: 40, halign: 'center' },
      },
      theme: 'striped',
    });

    currentY = doc.lastAutoTable.finalY + 15;

    // Top gaps to address (show first 10)
    if (gapReport.gaps.length > 0) {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Priority Items to Document', margin, currentY);
      currentY += 8;

      const gapData = gapReport.gaps.slice(0, 10).map((gap) => [
        gap.itemName,
        this.formatCurrency(gap.currentValue),
        gap.riskLevel.toUpperCase(),
        gap.missingDocuments.join(', '),
      ]);

      doc.autoTable({
        head: [['Item', 'Value', 'Risk', 'Missing Docs']],
        body: gapData,
        startY: currentY,
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [239, 68, 68], textColor: [255, 255, 255] },
        columnStyles: {
          0: { cellWidth: 50 },
          1: { cellWidth: 25, halign: 'right' },
          2: { cellWidth: 20, halign: 'center' },
          3: { cellWidth: 75 },
        },
        theme: 'striped',
      });

      if (gapReport.gaps.length > 10) {
        const moreY = doc.lastAutoTable.finalY + 5;
        doc.setFontSize(9);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(100, 100, 100);
        doc.text(`... and ${gapReport.gaps.length - 10} more items need documentation`, margin, moreY);
        doc.setTextColor(0, 0, 0);
      }
    }

    // Footer note
    const footerY = doc.internal.pageSize.getHeight() - margin - 10;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(100, 100, 100);
    doc.text('Completing documentation gaps improves your insurance readiness score.', margin, footerY);
    doc.text('Download the PDF Checklist from the Coverage Gaps page to track progress.', margin, footerY + 5);
    doc.setTextColor(0, 0, 0);
  }

  /**
   * Generate insurance cover page
   */
  private generateInsuranceCoverPage(
    doc: jsPDF,
    reportData: {
      generatedAt: string;
      totalItems: number;
      totalValue: number;
      items: InsuranceReportItem[];
      summary: {
        byCategory: Record<string, { count: number; value: number }>;
        byArea: Record<string, { count: number; value: number }>;
      };
    },
    pageWidth: number,
    pageHeight: number,
    margin: number
  ): void {
    // Title
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text('Insurance Inventory Report', pageWidth / 2, 50, { align: 'center' });

    // Subtitle with date
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated on ${this.formatDate(new Date(reportData.generatedAt))}`, pageWidth / 2, 62, {
      align: 'center',
    });
    doc.setTextColor(0, 0, 0);

    // Purpose statement
    doc.setFontSize(10);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(80, 80, 80);
    doc.text(
      'This document provides a comprehensive inventory of personal property for insurance purposes.',
      pageWidth / 2,
      75,
      { align: 'center' }
    );
    doc.setTextColor(0, 0, 0);

    // Summary box
    const boxY = 90;
    const boxHeight = 60;

    doc.setDrawColor(229, 231, 235);
    doc.setFillColor(249, 250, 251);
    doc.roundedRect(margin, boxY, pageWidth - margin * 2, boxHeight, 3, 3, 'FD');

    // Summary stats - 3 columns
    const statsY = boxY + 20;
    const statWidth = (pageWidth - margin * 2) / 3;

    // Total Items
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(reportData.totalItems.toString(), margin + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Total Items', margin + statWidth / 2, statsY + 10, { align: 'center' });

    // Total Value
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(this.formatCurrency(reportData.totalValue), margin + statWidth + statWidth / 2, statsY, {
      align: 'center',
    });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Total Value', margin + statWidth + statWidth / 2, statsY + 10, { align: 'center' });

    // Items with Coverage
    const coveredCount = reportData.items.filter((i) => i.insuranceStatus === 'covered').length;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(coveredCount.toString(), margin + statWidth * 2 + statWidth / 2, statsY, {
      align: 'center',
    });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Items Covered', margin + statWidth * 2 + statWidth / 2, statsY + 10, {
      align: 'center',
    });
    doc.setTextColor(0, 0, 0);

    // Location breakdown
    const locationY = boxY + boxHeight + 20;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Items by Location', margin, locationY);

    const locationEntries = Object.entries(reportData.summary.byArea)
      .sort((a, b) => b[1].value - a[1].value);
    let locY = locationY + 10;
    for (const [location, data] of locationEntries.slice(0, 6)) {
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`${location}: ${data.count} items (${this.formatCurrency(data.value)})`, margin + 5, locY);
      locY += 7;
    }
    if (locationEntries.length > 6) {
      doc.setTextColor(100, 100, 100);
      doc.text(`... and ${locationEntries.length - 6} more locations`, margin + 5, locY);
      doc.setTextColor(0, 0, 0);
    }

    // Footer
    this.addPageFooter(doc, pageWidth, pageHeight, margin);
  }

  /**
   * Generate summary page with category breakdown
   */
  private generateSummaryPage(
    doc: jsPDF,
    reportData: {
      items: InsuranceReportItem[];
      summary: {
        byCategory: Record<string, { count: number; value: number }>;
        byArea: Record<string, { count: number; value: number }>;
      };
    },
    margin: number
  ): void {
    let currentY = margin;

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Category Summary', margin, currentY);
    currentY += 15;

    // Category table
    const categories = Object.entries(reportData.summary.byCategory)
      .sort((a, b) => b[1].value - a[1].value);

    const tableHead = [['Category', 'Items', 'Total Value', 'Avg Value']];
    const tableBody = categories.map(([category, data]) => [
      category,
      data.count.toString(),
      this.formatCurrency(data.value),
      this.formatCurrency(data.count > 0 ? data.value / data.count : 0),
    ]);

    doc.autoTable({
      head: tableHead,
      body: tableBody,
      startY: currentY,
      margin: { left: margin, right: margin },
      styles: {
        fontSize: 10,
        cellPadding: 4,
      },
      headStyles: {
        fillColor: [59, 130, 246],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 60 },
        1: { cellWidth: 30, halign: 'center' },
        2: { cellWidth: 40, halign: 'right' },
        3: { cellWidth: 40, halign: 'right' },
      },
      theme: 'striped',
    });

    // High-value items section
    const highValueItems = reportData.items
      .filter((i) => i.value >= 500)
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    if (highValueItems.length > 0) {
      const highValueY = doc.lastAutoTable.finalY + 20;
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('High-Value Items (≥$500)', margin, highValueY);

      const highValueHead = [['Item', 'Category', 'Value', 'Serial Number']];
      const highValueBody = highValueItems.map((item) => [
        item.name,
        item.category || '-',
        this.formatCurrency(item.value),
        item.serialNumber || '-',
      ]);

      doc.autoTable({
        head: highValueHead,
        body: highValueBody,
        startY: highValueY + 8,
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 9,
          cellPadding: 3,
        },
        headStyles: {
          fillColor: [59, 130, 246],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 55 },
          1: { cellWidth: 40 },
          2: { cellWidth: 35, halign: 'right' },
          3: { cellWidth: 40 },
        },
        theme: 'striped',
      });
    }
  }

  /**
   * Group items by location (area) or category
   */
  private groupItems(
    items: InsuranceReportItem[],
    groupBy: 'location' | 'category'
  ): Record<string, InsuranceReportItem[]> {
    const grouped: Record<string, InsuranceReportItem[]> = {};

    for (const item of items) {
      const key =
        groupBy === 'location'
          ? item.area || 'Unknown Location'
          : item.category || 'Uncategorized';

      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(item);
    }

    return grouped;
  }

  /**
   * Generate items page for a group (location or category)
   */
  private generateItemsPage(
    doc: jsPDF,
    groupName: string,
    items: InsuranceReportItem[],
    margin: number,
    pageWidth: number,
    pageHeight: number
  ): void {
    let currentY = margin;

    // Group header
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(groupName, margin, currentY);
    currentY += 6;

    // Group summary
    const groupValue = items.reduce((sum, item) => sum + item.value, 0);
    const photosCount = items.filter((i) => i.images.length > 0).length;
    const serialsCount = items.filter((i) => i.serialNumber).length;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(
      `${items.length} items | ${this.formatCurrency(groupValue)} | ${photosCount} with photos | ${serialsCount} with serial numbers`,
      margin,
      currentY
    );
    doc.setTextColor(0, 0, 0);
    currentY += 10;

    // Items table with insurance-relevant columns
    const tableHead = [['Item', 'Value', 'Serial Number', 'Condition', 'Photos', 'Covered']];
    const tableBody = items.map((item) => [
      item.name,
      this.formatCurrency(item.value),
      item.serialNumber || '-',
      item.condition || '-',
      item.images.length > 0 ? `${item.images.length} photo(s)` : 'None',
      item.insuranceStatus === 'covered' ? '✓' : '-',
    ]);

    doc.autoTable({
      head: tableHead,
      body: tableBody,
      startY: currentY,
      margin: { left: margin, right: margin },
      styles: {
        fontSize: 9,
        cellPadding: 3,
      },
      headStyles: {
        fillColor: [59, 130, 246],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 50 },
        1: { cellWidth: 30, halign: 'right' },
        2: { cellWidth: 40 },
        3: { cellWidth: 25 },
        4: { cellWidth: 25 },
        5: { cellWidth: 20, halign: 'center' },
      },
      theme: 'striped',
      didDrawPage: () => {
        this.addPageFooter(doc, pageWidth, pageHeight, margin);
      },
    });
  }

  /**
   * Check if insurance PDF can be generated for item count
   */
  async canGenerateInsurancePDF(
    userId: string,
    options?: Omit<InsurancePDFOptions, 'userId'>
  ): Promise<{
    canGenerate: boolean;
    itemCount: number;
    reason?: string;
  }> {
    // Get item count using existing report method
    const reportData = await this.generateInventoryReport(userId, {
      locationId: options?.locationId,
      categoryFilter: options?.categoryFilter,
      minValue: options?.minValue,
      policyId: options?.policyId,
    });

    const itemCount = reportData.totalItems;

    // Maximum of 1000 items per PDF to prevent timeouts
    if (itemCount > 1000) {
      return {
        canGenerate: false,
        itemCount,
        reason: `Selection has ${itemCount} items. Insurance PDF export supports up to 1,000 items. Please use filters to narrow your selection.`,
      };
    }

    return {
      canGenerate: true,
      itemCount,
    };
  }
}
