import { pgTable, uuid, text, integer, timestamp, varchar, jsonb } from 'drizzle-orm/pg-core';
import { items } from './items';
import { users } from './users';
import { relations } from 'drizzle-orm';

/**
 * OCR extracted data structure for receipts and documents
 */
export interface OcrExtractedData {
  purchaseDate?: string;
  storeName?: string;
  amount?: number;
  currency?: string;
  warrantyExpiry?: string;
  rawText?: string;
  confidence?: number;
}

/**
 * Documents Table
 *
 * Stores receipts, warranties, manuals, and other documents attached to items.
 * Supports OCR extraction for key data from receipts.
 *
 * Backlog Item B5-001: Document attachment - Receipts, warranties, manuals
 */
export const documents = pgTable('documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),

  // Document type
  documentType: varchar('document_type', { length: 50 }).notNull(), // 'receipt', 'warranty', 'manual', 'invoice', 'other'

  // File information
  fileUrl: text('file_url').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  fileName: varchar('file_name', { length: 255 }),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  fileSize: integer('file_size').notNull(), // bytes

  // OCR extracted data
  ocrData: jsonb('ocr_data').$type<OcrExtractedData>(),
  ocrProcessedAt: timestamp('ocr_processed_at'),

  // Optional description/notes
  description: text('description'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Document type enum for type safety
 */
export const DocumentType = {
  RECEIPT: 'receipt',
  WARRANTY: 'warranty',
  MANUAL: 'manual',
  INVOICE: 'invoice',
  OTHER: 'other',
} as const;

export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

/**
 * Document relations
 */
export const documentsRelations = relations(documents, ({ one }) => ({
  item: one(items, {
    fields: [documents.itemId],
    references: [items.id],
  }),
}));

export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;
