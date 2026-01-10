import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { withAuth, ApiError } from '@/lib/api';
import { getPhotoService } from '@/services/photo';
import { photoQueue } from '@/lib/queue/queues';
import { logWarning } from '@/lib/error-logger';

// Allowed file types with clear message
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * POST /api/upload - Upload an image file
 *
 * Supports two modes:
 * - Synchronous (default): Immediately saves file and returns URL
 * - Background (async=true): Queues upload for background processing with thumbnail generation
 *
 * Query params:
 * - async: boolean - If true, queues upload for background processing
 * - itemId: string - Optional item ID to associate the photo with
 */
export const POST = withAuth(async (request, { userId }) => {
  const url = new URL(request.url);
  const asyncMode = url.searchParams.get('async') === 'true';
  const itemId = url.searchParams.get('itemId') || undefined;

  const formData = await request.formData();
  const file = formData.get('file') as File;

  if (!file) {
    return ApiError.badRequest('No file provided');
  }

  // Validate file type
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json(
      {
        error: `Invalid file type "${file.type}". Allowed types: ${ALLOWED_TYPES.join(', ')}`,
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

  const photoService = getPhotoService();
  const photoId = photoService.generatePhotoId();
  const extension = photoService.getExtensionFromMimeType(file.type);

  // Get file bytes
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  if (asyncMode) {
    // Queue for background processing
    const base64Data = buffer.toString('base64');

    const job = await photoQueue.add('upload', {
      photoId,
      userId,
      itemId,
      imageData: base64Data,
      mimeType: file.type,
      originalFileName: file.name,
    });

    // Return job info immediately - photo will be processed in background
    const urls = photoService.generateUrls(photoId, extension);

    return NextResponse.json({
      data: {
        jobId: job.id,
        photoId,
        status: 'queued',
        urls: {
          original: urls.originalUrl,
          thumbnail: urls.thumbnailUrl.replace(`.${extension}`, '.jpg'),
        },
      },
      message: 'Photo queued for upload. Check /api/upload/status/:jobId for progress.',
    });
  }

  // Synchronous upload (original behavior with enhancements)
  const uploadDir = join(process.cwd(), 'public', 'uploads');
  await mkdir(uploadDir, { recursive: true });

  const filename = `${photoId}.${extension}`;
  const uploadPath = join(uploadDir, filename);
  await writeFile(uploadPath, buffer);

  // Generate thumbnail synchronously using sharp
  let thumbnailUrl = `/uploads/${photoId}_thumb.${extension}`;
  let width: number | undefined;
  let height: number | undefined;

  try {
    const sharp = (await import('sharp')).default;

    // Get original dimensions
    const metadata = await sharp(buffer).metadata();
    width = metadata.width;
    height = metadata.height;

    // Generate thumbnail
    const config = photoService.getConfig();
    const thumbnailBuffer = await sharp(buffer)
      .resize(config.thumbnailWidth, config.thumbnailHeight, {
        fit: 'cover',
        position: 'centre',
      })
      .jpeg({ quality: 80 })
      .toBuffer();

    // Save thumbnail
    const thumbnailPath = join(uploadDir, `${photoId}_thumb.jpg`);
    await writeFile(thumbnailPath, thumbnailBuffer);
    thumbnailUrl = `/uploads/${photoId}_thumb.jpg`;
  } catch (sharpError) {
    // Fallback: copy original as thumbnail
    logWarning('Sharp thumbnail generation failed, using original', { route: '/api/upload', metadata: { error: String(sharpError) } });
    const thumbnailPath = join(uploadDir, `${photoId}_thumb.${extension}`);
    await writeFile(thumbnailPath, buffer);
  }

  // Return URL path
  const imageUrl = `/uploads/${filename}`;

  return NextResponse.json({
    data: {
      photoId,
      url: imageUrl,
      urls: {
        original: imageUrl,
        thumbnail: thumbnailUrl,
      },
      filename,
      size: file.size,
      type: file.type,
      width,
      height,
    },
  });
});
