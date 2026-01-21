import { Database } from '@/db/client';
import { items, itemShares, CreateShareOptions, ItemShare, documents } from '@/db/schema';
import { eq, and, gt } from 'drizzle-orm';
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
 * Shared item data for public access
 */
export interface SharedItemData {
  item: {
    name: string;
    description: string | null;
    category: string | null;
    subCategory: string | null;
    quantity: string | null;
    value: string | null;
    condition: string | null;
    images: string[] | null;
    purchaseDate: string | null;
    purchasePrice: string | null;
    currentValue: string | null;
    lastVerifiedAt: string | null;
    createdAt: string;
  };
  location?: {
    name: string;
    area?: string;
    container?: string;
  };
  share: {
    purpose: string | null;
    createdAt: string;
    expiresAt: string;
  };
}

/**
 * ItemShareService
 *
 * Manages shareable links and PDFs for items.
 * D5-001: Single item share - Proof for buyer/insurer
 */
export class ItemShareService {
  constructor(private db: Database) {}

  /**
   * Generate a secure random share code
   */
  private generateShareCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 16; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Create a new share link for an item
   */
  async createShare(options: CreateShareOptions): Promise<ItemShare> {
    const {
      itemId,
      userId,
      purpose,
      recipientEmail,
      expiresInHours = 72, // Default 3 days
      maxViews,
      includePhotos = true,
      includeValue = true,
      includeLocation = false,
      includeHistory = false,
      includeDocuments = false,
    } = options;

    // Verify item exists and belongs to user
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    const shareCode = this.generateShareCode();
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

    const [share] = await this.db
      .insert(itemShares)
      .values({
        userId,
        itemId,
        shareCode,
        purpose,
        recipientEmail,
        expiresAt,
        maxViews,
        includePhotos,
        includeValue,
        includeLocation,
        includeHistory,
        includeDocuments,
      })
      .returning();

    return share;
  }

  /**
   * Get a share by its code (for public access)
   */
  async getShareByCode(shareCode: string): Promise<ItemShare | null> {
    const share = await this.db.query.itemShares.findFirst({
      where: eq(itemShares.shareCode, shareCode),
    });

    return share || null;
  }

  /**
   * Validate and access a share (increments view count)
   */
  async accessShare(shareCode: string): Promise<SharedItemData | null> {
    const share = await this.getShareByCode(shareCode);

    if (!share) {
      return null;
    }

    // Check if share is valid
    if (!share.isActive || share.revokedAt) {
      return null;
    }

    // Check expiration
    if (new Date() > share.expiresAt) {
      return null;
    }

    // Check max views
    if (share.maxViews && share.viewCount >= share.maxViews) {
      return null;
    }

    // Get item data
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, share.itemId),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
      },
    });

    if (!item) {
      return null;
    }

    // Increment view count
    await this.db
      .update(itemShares)
      .set({
        viewCount: share.viewCount + 1,
        lastViewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(itemShares.id, share.id));

    // Build shared data based on share configuration
    const sharedData: SharedItemData = {
      item: {
        name: item.name,
        description: item.description,
        category: item.category,
        subCategory: item.subCategory,
        quantity: item.quantity,
        value: share.includeValue ? item.value : null,
        condition: item.condition,
        images: share.includePhotos ? item.images : null,
        purchaseDate: item.purchaseDate,
        purchasePrice: share.includeValue ? item.purchasePrice : null,
        currentValue: share.includeValue ? item.currentValue : null,
        lastVerifiedAt: item.lastVerifiedAt?.toISOString() || null,
        createdAt: item.createdAt.toISOString(),
      },
      share: {
        purpose: share.purpose,
        createdAt: share.createdAt.toISOString(),
        expiresAt: share.expiresAt.toISOString(),
      },
    };

    // Include location if configured
    if (share.includeLocation && item.currentLocation) {
      sharedData.location = {
        name: item.currentLocation.name,
        area: item.currentArea?.name,
        container: item.currentContainer?.name,
      };
    }

    return sharedData;
  }

  /**
   * Revoke a share
   */
  async revokeShare(shareId: string, userId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(itemShares)
      .set({
        isActive: false,
        revokedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(itemShares.id, shareId), eq(itemShares.userId, userId)))
      .returning({ id: itemShares.id });

    return Boolean(updated);
  }

  /**
   * Get all shares for a user
   */
  async getUserShares(userId: string): Promise<ItemShare[]> {
    return this.db.query.itemShares.findMany({
      where: eq(itemShares.userId, userId),
    });
  }

  /**
   * Get all shares for an item
   */
  async getItemShares(itemId: string, userId: string): Promise<ItemShare[]> {
    return this.db.query.itemShares.findMany({
      where: and(eq(itemShares.itemId, itemId), eq(itemShares.userId, userId)),
    });
  }

  /**
   * Get active shares for an item
   */
  async getActiveItemShares(itemId: string, userId: string): Promise<ItemShare[]> {
    return this.db.query.itemShares.findMany({
      where: and(
        eq(itemShares.itemId, itemId),
        eq(itemShares.userId, userId),
        eq(itemShares.isActive, true),
        gt(itemShares.expiresAt, new Date())
      ),
    });
  }

  /**
   * Generate a shareable PDF for a single item
   */
  async generateItemPDF(itemId: string, userId: string): Promise<ArrayBuffer> {
    // Get item with relations
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
      },
    });

    if (!item) {
      throw new Error('Item not found');
    }

    // Get documents for this item
    const itemDocuments = await this.db.query.documents.findMany({
      where: and(eq(documents.itemId, itemId), eq(documents.userId, userId)),
    });

    // Create PDF
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    let currentY = margin;

    // === HEADER ===
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('Item Proof Certificate', pageWidth / 2, currentY, { align: 'center' });
    currentY += 12;

    // Generated date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated on ${this.formatDate(new Date())}`, pageWidth / 2, currentY, {
      align: 'center',
    });
    doc.setTextColor(0, 0, 0);
    currentY += 15;

    // === ITEM NAME ===
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(item.name, margin, currentY);
    currentY += 10;

    // === ITEM DETAILS TABLE ===
    const details: [string, string][] = [];

    if (item.category) {
      details.push(['Category', item.category]);
    }
    if (item.subCategory) {
      details.push(['Sub-Category', item.subCategory]);
    }
    if (item.condition) {
      details.push(['Condition', this.formatCondition(item.condition)]);
    }
    if (item.quantity && item.quantity !== '1') {
      details.push(['Quantity', item.quantity]);
    }
    if (item.value) {
      details.push(['Estimated Value', this.formatCurrency(parseFloat(item.value))]);
    }
    if (item.purchaseDate) {
      details.push(['Purchase Date', this.formatDate(new Date(item.purchaseDate))]);
    }
    if (item.purchasePrice) {
      details.push(['Purchase Price', this.formatCurrency(parseFloat(item.purchasePrice))]);
    }
    if (item.currentValue) {
      details.push(['Current Value', this.formatCurrency(parseFloat(item.currentValue))]);
    }

    // Location
    const locationParts: string[] = [];
    if (item.currentLocation) {
      locationParts.push(item.currentLocation.name);
    }
    if (item.currentArea) {
      locationParts.push(item.currentArea.name);
    }
    if (item.currentContainer) {
      locationParts.push(`[${item.currentContainer.name}]`);
    }
    if (locationParts.length > 0) {
      details.push(['Location', locationParts.join(' > ')]);
    }

    if (item.state) {
      details.push(['Status', item.state]);
    }
    if (item.lastVerifiedAt) {
      details.push(['Last Verified', this.formatDate(item.lastVerifiedAt)]);
    }

    details.push(['Added to Inventory', this.formatDate(item.createdAt)]);
    details.push(['Last Updated', this.formatDate(item.updatedAt)]);

    if (details.length > 0) {
      doc.autoTable({
        body: details,
        startY: currentY,
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 10,
          cellPadding: 4,
        },
        columnStyles: {
          0: { cellWidth: 45, fontStyle: 'bold', textColor: [100, 100, 100] },
          1: { cellWidth: 'auto' },
        },
        theme: 'plain',
      });
      currentY = doc.lastAutoTable.finalY + 10;
    }

    // === DESCRIPTION ===
    if (item.description) {
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('Description', margin, currentY);
      currentY += 6;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const descriptionLines = doc.splitTextToSize(item.description, pageWidth - margin * 2);
      doc.text(descriptionLines, margin, currentY);
      currentY += descriptionLines.length * 5 + 10;
    }

    // === NOTES ===
    if (item.notes) {
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('Notes', margin, currentY);
      currentY += 6;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const notesLines = doc.splitTextToSize(item.notes, pageWidth - margin * 2);
      doc.text(notesLines, margin, currentY);
      currentY += notesLines.length * 5 + 10;
    }

    // === PHOTOS SECTION ===
    if (item.images && item.images.length > 0) {
      // Check if we need a new page
      if (currentY > pageHeight - 60) {
        doc.addPage();
        currentY = margin;
      }

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('Photos', margin, currentY);
      currentY += 8;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text(`${item.images.length} photo(s) on file`, margin, currentY);
      doc.setTextColor(0, 0, 0);
      currentY += 6;

      // List photo URLs
      for (let i = 0; i < item.images.length; i++) {
        if (currentY > pageHeight - 20) {
          doc.addPage();
          currentY = margin;
        }
        doc.setFontSize(8);
        doc.setTextColor(59, 130, 246);
        const truncatedUrl =
          item.images[i].length > 80 ? item.images[i].substring(0, 77) + '...' : item.images[i];
        doc.text(`Photo ${i + 1}: ${truncatedUrl}`, margin + 5, currentY);
        currentY += 5;
      }
      doc.setTextColor(0, 0, 0);
      currentY += 5;
    }

    // === DOCUMENTS SECTION ===
    if (itemDocuments.length > 0) {
      if (currentY > pageHeight - 60) {
        doc.addPage();
        currentY = margin;
      }

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('Attached Documents', margin, currentY);
      currentY += 8;

      const docRows = itemDocuments.map((d) => [
        this.formatDocType(d.documentType),
        d.fileName || '-',
        this.formatDate(d.createdAt),
      ]);

      doc.autoTable({
        head: [['Type', 'File', 'Added']],
        body: docRows,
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
        theme: 'striped',
      });
      currentY = doc.lastAutoTable.finalY + 10;
    }

    // === FOOTER ===
    this.addPDFFooter(doc, pageWidth, pageHeight, margin);

    return doc.output('arraybuffer');
  }

  /**
   * Add footer to PDF
   */
  private addPDFFooter(
    doc: jsPDF,
    pageWidth: number,
    pageHeight: number,
    margin: number
  ): void {
    const footerY = pageHeight - 15;

    // Divider line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);

    // Disclaimer
    doc.text(
      'This document was generated by Possessions App and represents the item data at the time of generation.',
      pageWidth / 2,
      footerY,
      { align: 'center' }
    );

    // Page number
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pageCount}`, pageWidth / 2, pageHeight - 5, { align: 'center' });
    }

    doc.setTextColor(0, 0, 0);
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
   * Format condition for display
   */
  private formatCondition(condition: string): string {
    const labels: Record<string, string> = {
      new: 'New',
      excellent: 'Excellent',
      good: 'Good',
      fair: 'Fair',
      poor: 'Poor',
    };
    return labels[condition] || condition;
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
}
