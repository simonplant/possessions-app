import { NextRequest, NextResponse } from 'next/server';
import { getStorageProvider } from '@/lib/storage';
import { resolveViewLink, TOKEN_HEADERS, viewFile } from '@/services/links';

type Ctx = { params: Promise<{ token: string; fileId: string }> };

/** One body for every refusal: bad token, a file outside the view, a missing thumbnail. */
const gone = () =>
  NextResponse.json({ error: 'Not found' }, { status: 404, headers: TOKEN_HEADERS });

/** GET /api/v/[token]/files/[fileId][?thumbnail=1]: a file the view link shows (R16); read-only. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { token, fileId } = await params;
  const link = await resolveViewLink(token);
  if (!link) return gone();
  const file = await viewFile(link, fileId);
  if (!file) return gone();
  const thumbnail = request.nextUrl.searchParams.get('thumbnail') === '1';
  if (thumbnail && !file.thumbnailKey) return gone();
  const bytes = await (
    await getStorageProvider()
  ).read(thumbnail ? (file.thumbnailKey as string) : file.storageKey);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      ...TOKEN_HEADERS,
      'content-type': thumbnail ? 'image/webp' : file.mimeType,
      'content-length': String(bytes.length),
      'x-content-type-options': 'nosniff',
    },
  });
}
