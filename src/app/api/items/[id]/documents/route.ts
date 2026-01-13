import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { getPhotoService } from '@/services/photo';
import { DocumentType } from '@/db/schema';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const documentService = factory.getDocumentService();

// Allowed file types for documents
const ALLOWED_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

type RouteParams = { id: string };

// GET /api/items/[id]/documents - Get all documents for an item
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const documents = await documentService.getDocumentsByItem(params!.id, userId);

  return NextResponse.json({ data: documents });
});

// POST /api/items/[id]/documents - Upload a new document
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Parse multipart form data
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentType = formData.get('documentType') as string | null;
  const description = formData.get('description') as string | null;

  if (!file) {
    return ApiError.badRequest('No file provided');
  }

  // Validate file type
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json(
      {
        error: 'Invalid file type',
        code: 'INVALID_FILE_TYPE',
        allowedTypes: ALLOWED_TYPES,
      },
      { status: 400 }
    );
  }

  // Validate file size
  if (file.size > MAX_SIZE_BYTES) {
    const maxSizeMB = Math.round(MAX_SIZE_BYTES / 1024 / 1024);
    return NextResponse.json(
      {
        error: `File too large. Maximum size is ${maxSizeMB}MB`,
        code: 'FILE_TOO_LARGE',
        maxSizeBytes: MAX_SIZE_BYTES,
        maxSizeMB,
      },
      { status: 400 }
    );
  }

  // Validate document type
  const validDocTypes = Object.values(DocumentType);
  const docType = documentType || 'other';
  if (!validDocTypes.includes(docType as (typeof validDocTypes)[number])) {
    return ApiError.badRequest(
      `Invalid document type. Must be one of: ${validDocTypes.join(', ')}`
    );
  }

  const photoService = getPhotoService();
  const documentId = photoService.generatePhotoId();

  // Get file extension from mime type
  let extension: string;
  if (file.type === 'application/pdf') {
    extension = 'pdf';
  } else {
    extension = photoService.getExtensionFromMimeType(file.type);
  }

  // Get file bytes
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // Save file to uploads directory
  const uploadDir = join(process.cwd(), 'public', 'uploads', 'documents');
  await mkdir(uploadDir, { recursive: true });

  const filename = `${documentId}.${extension}`;
  const uploadPath = join(uploadDir, filename);
  await writeFile(uploadPath, buffer);

  const fileUrl = `/uploads/documents/${filename}`;
  let thumbnailUrl: string | undefined;

  // Generate thumbnail for images (not PDFs)
  if (file.type !== 'application/pdf') {
    try {
      const sharp = (await import('sharp')).default;
      const config = photoService.getConfig();
      const thumbnailBuffer = await sharp(buffer)
        .resize(config.thumbnailWidth, config.thumbnailHeight, {
          fit: 'cover',
          position: 'centre',
        })
        .jpeg({ quality: 80 })
        .toBuffer();

      const thumbnailFilename = `${documentId}_thumb.jpg`;
      const thumbnailPath = join(uploadDir, thumbnailFilename);
      await writeFile(thumbnailPath, thumbnailBuffer);
      thumbnailUrl = `/uploads/documents/${thumbnailFilename}`;
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), {
        route: '/api/items/[id]/documents',
        userAction: 'generateThumbnail',
      });
      // Continue without thumbnail
    }
  }

  // Create document record
  const document = await documentService.createDocument({
    userId,
    itemId: params!.id,
    documentType: docType,
    fileUrl,
    thumbnailUrl,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
    description: description || undefined,
  });

  return NextResponse.json({ data: document }, { status: 201 });
});

// DELETE /api/items/[id]/documents - Delete a document (requires documentId in body)
export const DELETE = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{ documentId: string }>(request);
  if (!parsed.success) return parsed.response;

  const { documentId } = parsed.data;
  if (!documentId) {
    return ApiError.badRequest('documentId is required');
  }

  const deleted = await documentService.deleteDocument(documentId, userId);
  if (!deleted) {
    return ApiError.notFound('Document not found');
  }

  return NextResponse.json({ success: true });
});
