/**
 * GET /api/tile/oauth/start
 * Start Tile OAuth flow - redirects to Tile authorization
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/tile/oauth/start
 * Initiates Tile OAuth flow by redirecting to Tile's authorization page
 */
export const GET = withAuth(async (request, { userId }) => {
  const tileService = factory.getTileService();

  // Determine the redirect URI based on the request
  const url = new URL(request.url);
  const redirectUri = `${url.protocol}//${url.host}/api/tile/oauth/callback`;

  try {
    const oauthUrl = tileService.getOAuthUrl(userId, redirectUri);
    return NextResponse.redirect(oauthUrl);
  } catch (error) {
    // Tile not configured
    if (error instanceof Error && error.message.includes('not configured')) {
      return NextResponse.json(
        {
          error: 'Tile integration is not configured',
          message:
            'Please contact support to enable Tile integration, or configure TILE_CLIENT_ID.',
        },
        { status: 503 }
      );
    }
    throw error;
  }
});
