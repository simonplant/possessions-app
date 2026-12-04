import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { attachFile, getItem } from '@/domain';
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
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return ApiError.badRequest('file is required');
  const kind = (form.get('kind') ?? 'other') as FileKind;

  const { changeId, file: attached } = await attachFile(webActor(userId), params?.id as string, {
    kind,
    bytes: new Uint8Array(await file.arrayBuffer()),
    mimeType: file.type,
    filename: file.name || undefined,
  });
  return NextResponse.json({ data: attached, meta: { changeId } }, { status: 201 });
});
