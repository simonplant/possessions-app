import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/nfc/lookup?tagId={nfcTagId}
 * Look up a container by NFC tag ID
 * Used when scanning an NFC tag to navigate to the container
 *
 * Returns:
 * - 200: Container found with container data
 * - 400: Missing tagId parameter
 * - 404: No container found for this tag
 */
export const GET = withAuth(async (request, { userId }) => {
  const nfcService = factory.getNfcService();
  const url = new URL(request.url);
  const tagId = url.searchParams.get('tagId');

  if (!tagId) {
    return ApiError.badRequest('tagId query parameter is required');
  }

  const container = await nfcService.getContainerByNfcTag(userId, tagId);

  if (!container) {
    return NextResponse.json(
      {
        error: 'No container found for this NFC tag',
        tagId,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    data: container,
    meta: {
      tagId,
      readTimeMs: Date.now(),
    },
  });
});
