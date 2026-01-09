import { NextResponse } from 'next/server';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { withAuth, ApiError } from '@/lib/api';

// POST /api/upload - Upload an image file
export const POST = withAuth(async (request) => {
  const formData = await request.formData();
  const file = formData.get('file') as File;

  if (!file) {
    return ApiError.badRequest('No file provided');
  }

  // Validate file type
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'];
  if (!allowedTypes.includes(file.type)) {
    return ApiError.badRequest(
      'Invalid file type. Only JPEG, PNG, WebP, and HEIC images are allowed.'
    );
  }

  // Validate file size (10MB max)
  const maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) {
    return ApiError.badRequest('File too large. Maximum size is 10MB.');
  }

  // Generate unique filename
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const timestamp = Date.now();
  const randomString = Math.random().toString(36).substring(7);
  const extension = file.name.split('.').pop();
  const filename = `${timestamp}-${randomString}.${extension}`;

  // Save file to public/uploads
  const uploadPath = join(process.cwd(), 'public', 'uploads', filename);
  await writeFile(uploadPath, buffer);

  // Return URL path
  const imageUrl = `/uploads/${filename}`;

  return NextResponse.json({
    url: imageUrl,
    filename,
    size: file.size,
    type: file.type,
  });
});
