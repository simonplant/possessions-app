import { Database } from '@/db/client';
import { documents, items, type Document, type OcrExtractedData } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';

/**
 * Document Service
 * Handles document attachment, OCR extraction, and management for items
 * Backlog Item B5-001: Document attachment - Receipts, warranties, manuals
 */
export class DocumentService {
  constructor(private db: Database) {}

  /**
   * Create a new document attached to an item
   */
  async createDocument(params: {
    userId: string;
    itemId: string;
    documentType: string;
    fileUrl: string;
    thumbnailUrl?: string;
    fileName?: string;
    mimeType: string;
    fileSize: number;
    ocrData?: OcrExtractedData;
    description?: string;
  }): Promise<Document> {
    // Verify the item exists and belongs to the user
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!item) {
      throw new Error('Item not found or access denied');
    }

    const [document] = await this.db
      .insert(documents)
      .values({
        userId: params.userId,
        itemId: params.itemId,
        documentType: params.documentType,
        fileUrl: params.fileUrl,
        thumbnailUrl: params.thumbnailUrl,
        fileName: params.fileName,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        ocrData: params.ocrData,
        ocrProcessedAt: params.ocrData ? new Date() : undefined,
        description: params.description,
      })
      .returning();

    return document;
  }

  /**
   * Get all documents for an item
   */
  async getDocumentsByItem(itemId: string, userId: string): Promise<Document[]> {
    return await this.db.query.documents.findMany({
      where: and(eq(documents.itemId, itemId), eq(documents.userId, userId)),
      orderBy: desc(documents.createdAt),
    });
  }

  /**
   * Get a single document by ID
   */
  async getDocument(documentId: string, userId: string): Promise<Document | null> {
    const document = await this.db.query.documents.findFirst({
      where: and(eq(documents.id, documentId), eq(documents.userId, userId)),
    });
    return document || null;
  }

  /**
   * Update document with OCR data
   */
  async updateOcrData(
    documentId: string,
    userId: string,
    ocrData: OcrExtractedData
  ): Promise<Document | null> {
    const [updated] = await this.db
      .update(documents)
      .set({
        ocrData,
        ocrProcessedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Update document description
   */
  async updateDocument(
    documentId: string,
    userId: string,
    updates: { description?: string; documentType?: string }
  ): Promise<Document | null> {
    const [updated] = await this.db
      .update(documents)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Delete a document
   */
  async deleteDocument(documentId: string, userId: string): Promise<boolean> {
    const result = await this.db
      .delete(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .returning();

    return result.length > 0;
  }

  /**
   * Get total document storage used by a user (in bytes)
   */
  async getUserStorageUsed(userId: string): Promise<number> {
    const userDocs = await this.db.query.documents.findMany({
      where: eq(documents.userId, userId),
      columns: { fileSize: true },
    });

    return userDocs.reduce((total, doc) => total + doc.fileSize, 0);
  }

  /**
   * Get document count for a user
   */
  async getUserDocumentCount(userId: string): Promise<number> {
    const userDocs = await this.db.query.documents.findMany({
      where: eq(documents.userId, userId),
      columns: { id: true },
    });

    return userDocs.length;
  }

  /**
   * Get all documents for export (used by PDF report service)
   */
  async getDocumentsForExport(
    userId: string,
    itemIds?: string[]
  ): Promise<Array<Document & { itemName?: string }>> {
    const allDocs = await this.db.query.documents.findMany({
      where: eq(documents.userId, userId),
      with: {
        item: {
          columns: { name: true },
        },
      },
      orderBy: desc(documents.createdAt),
    });

    const docsWithItemName = allDocs.map((doc) => ({
      ...doc,
      itemName: (doc.item as { name?: string })?.name,
    }));

    if (itemIds && itemIds.length > 0) {
      return docsWithItemName.filter((doc) => itemIds.includes(doc.itemId));
    }

    return docsWithItemName;
  }
}
