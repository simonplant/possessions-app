import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { attachFile, getItem } from '@/domain';
import { MAX_BODY_BYTES, MAX_FILE_BYTES } from '@/lib/upload-limits';
import { webActor, type FileKind } from '@/domain/types';

type RouteParams = { id: string };

// GET /api/items/[id]/documents - the item's files (photos and documents)
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { files } = await getItem(userId, params?.id as string);
  return NextResponse.json({ data: files });
});

/**
 * POST /api/items/[id]/documents - multipart `file` and `kind` (photo, receipt, warranty, manual,
 * other). Type is checked by magic bytes, size capped at 10 MB; images get a thumbnail.
 */
const tooLarge = () =>
  NextResponse.json(
    { error: 'files are limited to 10 MB', code: 'INVALID_INPUT', field: 'bytes' },
    { status: 413 }
  );

export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  // Refuse before buffering: formData() reads the whole body into memory.
  const length = Number(request.headers.get('content-length'));
  if (!length)
    return NextResponse.json(
      { error: 'Content-Length is required', code: 'LENGTH_REQUIRED' },
      { status: 411 }
    );
  if (length > MAX_BODY_BYTES) return tooLarge();
  const form = await request.formData().catch(() => null);
  if (!form) return ApiError.badRequest('send multipart/form-data with a file field');
  const file = form.get('file');
  if (!(file instanceof File)) return ApiError.badRequest('file is required');
  if (file.size > MAX_FILE_BYTES) return tooLarge();
  const kind = (form.get('kind') ?? 'other') as FileKind;

  const { changeId, file: attached } = await attachFile(webActor(userId), params?.id as string, {
    kind,
    bytes: new Uint8Array(await file.arrayBuffer()),
    mimeType: file.type,
    filename: file.name.trim().slice(0, 255) || undefined,
  });
  return NextResponse.json({ data: attached, meta: { changeId } }, { status: 201 });
});
