import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * POST /api/nfc/unlink
 * Unlink an NFC tag from a container
 *
 * Body:
 * - containerId: string (required) - Container to unlink NFC tag from
 */
export const POST = withAuth(async (request, { userId }) => {
  const nfcService = factory.getNfcService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.containerId || typeof body.containerId !== 'string') {
    return ApiError.badRequest('Container ID is required');
  }

  const success = await nfcService.unlinkNfcTag(userId, body.containerId);

  if (!success) {
    return NextResponse.json(
      { error: 'Container not found or NFC tag not linked' },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true });
});
