import { NextRequest, NextResponse } from 'next/server';
import { uploadPhotos } from '@/domain';
import { DomainError } from '@/domain/errors';
import { domainErrorResponse, foreignOrigin } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';
import { resolveCaptureLink, TOKEN_HEADERS } from '@/services/links';

type Ctx = { params: Promise<{ token: string }> };

const answer = (body: unknown, status: number) =>
  NextResponse.json(body, { status, headers: TOKEN_HEADERS });
/** One body for every unusable token: unknown, malformed, expired, the wrong kind, or its target gone. */
const gone = () => answer({ error: 'Not found' }, 404);
const refused = (error: string) => answer({ error, code: 'INVALID_INPUT', field: 'photo' }, 400);

/**
 * POST /api/capture/[token]: multipart `photo` fields from the Capture screen (R17). One change per
 * request, by the user through the link (R3). Logs name the link id, never the token (R23).
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  if (foreignOrigin(request)) {
    return answer({ error: 'cross-origin request refused', code: 'FORBIDDEN' }, 403);
  }
  const link = await resolveCaptureLink((await params).token);
  if (!link) return gone();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refused('send the photos as multipart/form-data fields named photo');
  }
  const photos = [];
  for (const entry of form.getAll('photo')) {
    if (typeof entry === 'string') return refused('each photo field must be a file');
    photos.push({ bytes: new Uint8Array(await entry.arrayBuffer()), filename: entry.name });
  }

  try {
    const r = await uploadPhotos(
      {
        userId: link.userId,
        actorType: 'user',
        principalId: `link:${link.id}`,
        clientName: 'Capture link',
      },
      { kind: link.targetKind, id: link.targetId, linkId: link.id },
      photos
    );
    return answer({ data: { uploaded: r.uploaded, changeId: r.changeId } }, 201);
  } catch (e) {
    if (e instanceof DomainError) {
      if (e.code === 'NOT_FOUND') return gone();
      const res = domainErrorResponse(e);
      for (const [k, v] of Object.entries(TOKEN_HEADERS)) res.headers.set(k, v);
      return res;
    }
    logError(e, {
      componentName: 'capture-link',
      userAction: 'upload',
      metadata: { linkId: link.id },
    });
    return answer({ error: 'the upload failed; try again' }, 500);
  }
}
