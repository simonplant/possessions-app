import { Database } from '@/db/client';
import { items, documents, type OcrExtractedData } from '@/db/schema';
import { eq, count, and, gte, lte, SQL, desc } from 'drizzle-orm';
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
 * PDF Report export options
 */
export interface PDFReportOptions {
  userId: string;
  scope?: 'all' | 'building' | 'category';
  buildingId?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  includePhotos?: boolean;
  includeDocuments?: boolean;
}

/**
 * PDF Report summary statistics
 */
export interface PDFReportSummary {
  totalItems: number;
  totalValue: number;
  totalDocuments: number;
  itemsByCategory: Record<string, number>;
  itemsByBuilding: Record<string, number>;
  documentsByType: Record<string, number>;
  generatedAt: Date;
}

/**
 * Item data for PDF report
 */
interface ReportItem {
  id: string;
  name: string;
  category: string | null;
  value: string | null;
  state: string;
  images: string[] | null;
  buildingName: string | null;
  locationName: string | null;
  containerName: string | null;
  notes: string | null;
  lastVerifiedAt: Date | null;
}

/**
 * Document data for PDF report
 */
interface ReportDocument {
  id: string;
  itemId: string;
  itemName: string;
  documentType: string;
  fileName: string | null;
  ocrData: OcrExtractedData | null;
  createdAt: Date;
}

/**
 * Progress callback for large exports
 */
export type PDFProgressCallback = (progress: {
  current: number;
  total: number;
  phase: 'loading' | 'generating' | 'complete';
}) => void;

/**
 * PDF Report Service
 *
 * Generates human-readable PDF inventory reports with:
 * - Cover page with summary statistics
 * - Items organized by location
 * - Photo thumbnails (optional)
 * - Category and value breakdowns
 */
export class PDFReportService {
  constructor(private db: Database) {}

  /**
   * Build filter conditions from options
   */
  private buildFilterConditions(options: PDFReportOptions): SQL[] {
    const { userId, scope, buildingId, category, dateFrom, dateTo } = options;
    const conditions: SQL[] = [eq(items.userId, userId)];

    if (scope === 'building' && buildingId) {
      conditions.push(eq(items.currentBuildingId, buildingId));
    }

    if (scope === 'category' && category) {
      conditions.push(eq(items.category, category));
    }

    if (dateFrom) {
      conditions.push(gte(items.createdAt, new Date(dateFrom)));
    }

    if (dateTo) {
      // Add one day to include the end date fully
      const endDate = new Date(dateTo);
      endDate.setDate(endDate.getDate() + 1);
      conditions.push(lte(items.createdAt, endDate));
    }

    return conditions;
  }

  /**
   * Get total item count for progress tracking
   */
  async getItemCount(userId: string): Promise<number> {
    const result = await this.db
      .select({ count: count() })
      .from(items)
      .where(eq(items.userId, userId));

    return result[0]?.count ?? 0;
  }

  /**
   * Get filtered item count for validation
   */
  async getFilteredItemCount(options: PDFReportOptions): Promise<number> {
    const conditions = this.buildFilterConditions(options);
    const result = await this.db
      .select({ count: count() })
      .from(items)
      .where(and(...conditions));

    return result[0]?.count ?? 0;
  }

  /**
   * Get summary statistics for the report cover page
   */
  async getSummary(userId: string): Promise<PDFReportSummary> {
    // Get items with relationships
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentBuilding: true,
      },
    });

    // Get documents for this user
    const userDocs = await this.db.query.documents.findMany({
      where: eq(documents.userId, userId),
    });

    return this.calculateSummary(userItems, userDocs);
  }

  /**
   * Get summary statistics for filtered items
   */
  async getSummaryFiltered(options: PDFReportOptions): Promise<PDFReportSummary> {
    const conditions = this.buildFilterConditions(options);

    // Get filtered items with relationships
    const userItems = await this.db.query.items.findMany({
      where: and(...conditions),
      with: {
        currentBuilding: true,
      },
    });

    // Get item IDs for filtered documents
    const itemIds = userItems.map((item) => item.id);

    // Get documents for filtered items
    const userDocs =
      itemIds.length > 0
        ? await this.db.query.documents.findMany({
            where: eq(documents.userId, options.userId),
          })
        : [];

    // Filter documents to only include those for the filtered items
    const filteredDocs = userDocs.filter((doc) => itemIds.includes(doc.itemId));

    return this.calculateSummary(userItems, filteredDocs);
  }

  /**
   * Calculate summary statistics from items
   */
  private calculateSummary(
    userItems: Array<{
      category: string | null;
      value: string | null;
      currentBuilding: { name: string } | null;
    }>,
    userDocs: Array<{ documentType: string }> = []
  ): PDFReportSummary {
    // Calculate statistics
    const itemsByCategory: Record<string, number> = {};
    const itemsByBuilding: Record<string, number> = {};
    const documentsByType: Record<string, number> = {};
    let totalValue = 0;

    for (const item of userItems) {
      // Category breakdown
      const category = item.category || 'Uncategorized';
      itemsByCategory[category] = (itemsByCategory[category] || 0) + 1;

      // Building breakdown
      const building = item.currentBuilding?.name || 'Unknown Location';
      itemsByBuilding[building] = (itemsByBuilding[building] || 0) + 1;

      // Total value
      if (item.value) {
        totalValue += parseFloat(item.value);
      }
    }

    // Document type breakdown
    for (const doc of userDocs) {
      const docType = doc.documentType || 'other';
      documentsByType[docType] = (documentsByType[docType] || 0) + 1;
    }

    return {
      totalItems: userItems.length,
      totalValue,
      totalDocuments: userDocs.length,
      itemsByCategory,
      itemsByBuilding,
      documentsByType,
      generatedAt: new Date(),
    };
  }

  /**
   * Format currency value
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
   * Build location path string
   */
  private buildLocationPath(item: ReportItem): string {
    const parts: string[] = [];
    if (item.buildingName) parts.push(item.buildingName);
    if (item.locationName) parts.push(item.locationName);
    if (item.containerName) parts.push(`[${item.containerName}]`);
    return parts.join(' > ') || 'Unknown Location';
  }

  /**
   * Generate PDF report
   */
  async generatePDF(
    options: PDFReportOptions,
    onProgress?: PDFProgressCallback
  ): Promise<ArrayBuffer> {
    // Build filter conditions
    const conditions = this.buildFilterConditions(options);

    // Report progress - loading phase
    onProgress?.({ current: 0, total: 100, phase: 'loading' });

    // Get summary statistics (from filtered items)
    const summary = await this.getSummaryFiltered(options);

    // Get filtered items with relationships
    const userItems = await this.db.query.items.findMany({
      where: and(...conditions),
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
      orderBy: (items, { asc }) => [asc(items.name)],
    });

    onProgress?.({ current: 25, total: 100, phase: 'loading' });

    // Transform to report items
    const reportItems: ReportItem[] = userItems.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      value: item.value,
      state: item.state,
      images: item.images,
      buildingName: item.currentBuilding?.name || null,
      locationName: item.currentLocation?.name || null,
      containerName: item.currentContainer?.name || null,
      notes: item.notes,
      lastVerifiedAt: item.lastVerifiedAt,
    }));

    onProgress?.({ current: 50, total: 100, phase: 'generating' });

    // Group items by building for organized display
    const itemsByBuilding: Record<string, ReportItem[]> = {};
    for (const item of reportItems) {
      const building = item.buildingName || 'Unknown Location';
      if (!itemsByBuilding[building]) {
        itemsByBuilding[building] = [];
      }
      itemsByBuilding[building].push(item);
    }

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
    this.generateCoverPage(doc, summary, pageWidth, pageHeight, margin);

    onProgress?.({ current: 60, total: 100, phase: 'generating' });

    // === CATEGORY BREAKDOWN PAGE ===
    doc.addPage();
    this.generateCategoryBreakdown(doc, summary, margin);

    onProgress?.({ current: 70, total: 100, phase: 'generating' });

    // === INVENTORY BY LOCATION ===
    let currentY = 0;
    const buildings = Object.keys(itemsByBuilding).sort();
    let buildingsProcessed = 0;

    for (const building of buildings) {
      const buildingItems = itemsByBuilding[building];

      // Add new page for each building
      doc.addPage();
      currentY = margin;

      // Building header
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text(building, margin, currentY);
      currentY += 8;

      // Item count for this building
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text(`${buildingItems.length} items`, margin, currentY);
      doc.setTextColor(0, 0, 0);
      currentY += 10;

      // Create table data
      const tableHead = [['Name', 'Category', 'Location', 'Value', 'Status']];
      const tableBody = buildingItems.map((item) => [
        item.name,
        item.category || '-',
        item.locationName
          ? item.containerName
            ? `${item.locationName} > ${item.containerName}`
            : item.locationName
          : '-',
        item.value ? this.formatCurrency(parseFloat(item.value)) : '-',
        item.state,
      ]);

      // Add table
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
          1: { cellWidth: 35 },
          2: { cellWidth: 45 },
          3: { cellWidth: 25, halign: 'right' },
          4: { cellWidth: 25 },
        },
        theme: 'striped',
        didDrawPage: () => {
          // Footer on each page
          this.addPageFooter(doc, pageWidth, pageHeight, margin);
        },
      });

      buildingsProcessed++;
      const progress = 70 + Math.floor((buildingsProcessed / buildings.length) * 25);
      onProgress?.({ current: progress, total: 100, phase: 'generating' });
    }

    // Handle empty inventory
    if (buildings.length === 0) {
      doc.addPage();
      doc.setFontSize(14);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text('No items in inventory.', pageWidth / 2, pageHeight / 2, { align: 'center' });
    }

    // === DOCUMENTS SECTION (optional) ===
    if (options.includeDocuments && summary.totalDocuments > 0) {
      const itemIds = userItems.map((item) => item.id);

      // Get documents for these items
      const allDocs = await this.db.query.documents.findMany({
        where: eq(documents.userId, options.userId),
        with: {
          item: {
            columns: { name: true },
          },
        },
        orderBy: desc(documents.createdAt),
      });

      // Filter to only include documents for the selected items
      const filteredDocs = allDocs
        .filter((doc) => itemIds.includes(doc.itemId))
        .map((doc) => ({
          id: doc.id,
          itemId: doc.itemId,
          itemName: (doc.item as { name?: string })?.name || 'Unknown Item',
          documentType: doc.documentType,
          fileName: doc.fileName,
          ocrData: doc.ocrData as OcrExtractedData | null,
          createdAt: doc.createdAt,
        }));

      if (filteredDocs.length > 0) {
        doc.addPage();
        this.generateDocumentsPage(doc, filteredDocs, margin, pageWidth, pageHeight);
      }
    }

    onProgress?.({ current: 100, total: 100, phase: 'complete' });

    // Return PDF as ArrayBuffer
    return doc.output('arraybuffer');
  }

  /**
   * Generate documents page
   */
  private generateDocumentsPage(
    doc: jsPDF,
    reportDocs: ReportDocument[],
    margin: number,
    pageWidth: number,
    pageHeight: number
  ): void {
    let currentY = margin;

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Attached Documents', margin, currentY);
    currentY += 15;

    // Documents table
    const tableHead = [['Item', 'Type', 'File', 'Purchase Date', 'Store', 'Amount']];
    const tableBody = reportDocs.map((doc) => {
      const ocrData = doc.ocrData || {};
      return [
        doc.itemName,
        this.formatDocType(doc.documentType),
        doc.fileName || '-',
        ocrData.purchaseDate ? this.formatDate(new Date(ocrData.purchaseDate)) : '-',
        ocrData.storeName || '-',
        ocrData.amount ? this.formatCurrency(ocrData.amount) : '-',
      ];
    });

    doc.autoTable({
      head: tableHead,
      body: tableBody,
      startY: currentY,
      margin: { left: margin, right: margin },
      styles: {
        fontSize: 8,
        cellPadding: 2,
      },
      headStyles: {
        fillColor: [59, 130, 246],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 22 },
        2: { cellWidth: 40 },
        3: { cellWidth: 28 },
        4: { cellWidth: 25 },
        5: { cellWidth: 20, halign: 'right' },
      },
      theme: 'striped',
      didDrawPage: () => {
        this.addPageFooter(doc, pageWidth, pageHeight, margin);
      },
    });
  }

  /**
   * Format document type for display
   */
  private formatDocType(docType: string): string {
    const labels: Record<string, string> = {
      receipt: 'Receipt',
      warranty: 'Warranty',
      manual: 'Manual',
      invoice: 'Invoice',
      other: 'Other',
    };
    return labels[docType] || docType;
  }

  /**
   * Generate cover page
   */
  private generateCoverPage(
    doc: jsPDF,
    summary: PDFReportSummary,
    pageWidth: number,
    pageHeight: number,
    margin: number
  ): void {
    // Title
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text('Inventory Report', pageWidth / 2, 50, { align: 'center' });

    // Subtitle with date
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated on ${this.formatDate(summary.generatedAt)}`, pageWidth / 2, 60, {
      align: 'center',
    });
    doc.setTextColor(0, 0, 0);

    // Summary box
    const boxY = 80;
    const boxHeight = 60;

    doc.setDrawColor(229, 231, 235);
    doc.setFillColor(249, 250, 251);
    doc.roundedRect(margin, boxY, pageWidth - margin * 2, boxHeight, 3, 3, 'FD');

    // Summary stats - 3 columns if we have documents, 2 otherwise
    const statsY = boxY + 20;
    const hasDocuments = summary.totalDocuments > 0;
    const numColumns = hasDocuments ? 3 : 2;
    const statWidth = (pageWidth - margin * 2) / numColumns;

    // Total Items
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(summary.totalItems.toString(), margin + statWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Total Items', margin + statWidth / 2, statsY + 10, { align: 'center' });

    // Total Value
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(this.formatCurrency(summary.totalValue), margin + statWidth + statWidth / 2, statsY, {
      align: 'center',
    });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Total Value', margin + statWidth + statWidth / 2, statsY + 10, { align: 'center' });
    doc.setTextColor(0, 0, 0);

    // Documents (if any)
    if (hasDocuments) {
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.text(
        summary.totalDocuments.toString(),
        margin + statWidth * 2 + statWidth / 2,
        statsY,
        { align: 'center' }
      );
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text('Documents', margin + statWidth * 2 + statWidth / 2, statsY + 10, {
        align: 'center',
      });
      doc.setTextColor(0, 0, 0);
    }

    // Location summary
    const locationY = boxY + boxHeight + 30;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Items by Location', margin, locationY);

    const locations = Object.entries(summary.itemsByBuilding).sort((a, b) => b[1] - a[1]);
    let locY = locationY + 12;
    for (const [location, count] of locations.slice(0, 8)) {
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`${location}: ${count} items`, margin + 5, locY);
      locY += 8;
    }
    if (locations.length > 8) {
      doc.setTextColor(100, 100, 100);
      doc.text(`... and ${locations.length - 8} more locations`, margin + 5, locY);
      doc.setTextColor(0, 0, 0);
    }

    // Footer
    this.addPageFooter(doc, pageWidth, pageHeight, margin);
  }

  /**
   * Generate category breakdown page
   */
  private generateCategoryBreakdown(
    doc: jsPDF,
    summary: PDFReportSummary,
    margin: number
  ): void {
    let currentY = margin;

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Category Breakdown', margin, currentY);
    currentY += 15;

    // Category table
    const categories = Object.entries(summary.itemsByCategory).sort((a, b) => b[1] - a[1]);

    const tableHead = [['Category', 'Item Count', 'Percentage']];
    const tableBody = categories.map(([category, count]) => [
      category,
      count.toString(),
      `${((count / summary.totalItems) * 100).toFixed(1)}%`,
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
        0: { cellWidth: 80 },
        1: { cellWidth: 40, halign: 'center' },
        2: { cellWidth: 40, halign: 'center' },
      },
      theme: 'striped',
    });
  }

  /**
   * Add page footer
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

    // App name
    doc.text('Possessions App', margin, footerY);

    doc.setTextColor(0, 0, 0);
  }

  /**
   * Validate that the PDF can be generated for the given item count
   * (prevents timeout for very large inventories)
   */
  async canGeneratePDF(
    userId: string,
    options?: Omit<PDFReportOptions, 'userId'>
  ): Promise<{
    canGenerate: boolean;
    itemCount: number;
    reason?: string;
  }> {
    // If options are provided, use filtered count
    const itemCount = options
      ? await this.getFilteredItemCount({ userId, ...options })
      : await this.getItemCount(userId);

    // Maximum of 1000 items per acceptance criteria
    if (itemCount > 1000) {
      return {
        canGenerate: false,
        itemCount,
        reason: `Selection has ${itemCount} items. PDF export supports up to 1,000 items. Please use CSV export for larger inventories.`,
      };
    }

    return {
      canGenerate: true,
      itemCount,
    };
  }
}
