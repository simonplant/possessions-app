import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/nfc
 * Get all containers with NFC tags linked for the current user
 */
export const GET = withAuth(async (_request, { userId }) => {
  const nfcService = factory.getNfcService();
  const containers = await nfcService.getContainersWithNfc(userId);

  return NextResponse.json({ data: containers });
});

/**
 * POST /api/nfc
 * Link an NFC tag to a container
 *
 * Body:
 * - containerId: string (required) - Container to link
 * - nfcTagId: string (required) - NFC tag serial number or NDEF payload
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
  if (!body.nfcTagId || typeof body.nfcTagId !== 'string') {
    return ApiError.badRequest('NFC tag ID is required');
  }

  try {
    const container = await nfcService.linkNfcTagToContainer(userId, {
      containerId: body.containerId,
      nfcTagId: body.nfcTagId,
    });

    return NextResponse.json({ data: container }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes('not found')) {
        return NextResponse.json({ error: error.message }, { status: 404 });
      }
      if (error.message.includes('already linked')) {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
    }
    throw error;
  }
});
