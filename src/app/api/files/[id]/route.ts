import { NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { itemFiles, items } from '@/db/schema';
import { withAuth, ApiError, isValidUUID } from '@/lib/api';
import { getStorageProvider } from '@/lib/storage';

// GET /api/files/[id][?thumbnail=1] - streams a live file of a live item to its owner only
export const GET = withAuth<{ id: string }>(async (request, { userId }, params) => {
  const id = params?.id;
  if (!isValidUUID(id)) return ApiError.notFound('File');
  const [file] = await db
    .select({
      storageKey: itemFiles.storageKey,
      thumbnailKey: itemFiles.thumbnailKey,
      mimeType: itemFiles.mimeType,
      filename: itemFiles.filename,
    })
    .from(itemFiles)
    .innerJoin(items, eq(items.id, itemFiles.itemId))
    .where(
      and(
        eq(itemFiles.id, id),
        eq(itemFiles.userId, userId),
        isNull(itemFiles.deletedAt),
        isNull(items.deletedAt)
      )
    );
  if (!file) return ApiError.notFound('File');

  const thumbnail = request.nextUrl.searchParams.get('thumbnail') === '1';
  if (thumbnail && !file.thumbnailKey) return ApiError.notFound('Thumbnail');
  const storage = await getStorageProvider();
  const bytes = await storage.read(thumbnail ? (file.thumbnailKey as string) : file.storageKey);

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'content-type': thumbnail ? 'image/webp' : file.mimeType,
      'content-length': String(bytes.length),
      'cache-control': 'private, max-age=3600',
      'x-content-type-options': 'nosniff',
    },
  });
});
