import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const documentService = factory.getDocumentService();
// VisionService created lazily to avoid throwing during build when API key is not set

type RouteParams = { id: string };

// POST /api/items/[id]/documents/ocr - Run OCR on a document
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ documentId: string }>(request);
  if (!parsed.success) return parsed.response;

  const { documentId } = parsed.data;
  if (!documentId) {
    return ApiError.badRequest('documentId is required');
  }

  // Get the document
  const document = await documentService.getDocument(documentId, userId);
  if (!document) {
    return ApiError.notFound('Document not found');
  }

  // Only process images (not PDFs for now)
  if (document.mimeType === 'application/pdf') {
    return ApiError.badRequest('OCR is currently only supported for image documents');
  }

  try {
    // Read the file from disk
    const filePath = join(process.cwd(), 'public', document.fileUrl);
    const fileBuffer = await readFile(filePath);
    const base64Data = fileBuffer.toString('base64');

    // Determine media type
    const mediaType = document.mimeType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

    // Run OCR - get service lazily
    const visionService = factory.getVisionService();
    const ocrData = await visionService.extractReceiptData(
      base64Data,
      mediaType,
      document.documentType
    );

    // Update document with OCR data
    const updatedDocument = await documentService.updateOcrData(documentId, userId, ocrData);

    return NextResponse.json({
      data: {
        document: updatedDocument,
        ocrData,
      },
    });
  } catch (error) {
    logError(error instanceof Error ? error : new Error(String(error)), {
      route: '/api/items/[id]/documents/ocr',
      userAction: 'runOcr',
      userId,
      metadata: { documentId },
    });

    return NextResponse.json(
      { error: 'Failed to process document' },
      { status: 500 }
    );
  }
});
