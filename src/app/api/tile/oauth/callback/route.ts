/**
 * GET /api/tile/oauth/callback
 * Handle Tile OAuth callback
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/tile/oauth/callback
 * Handles OAuth callback from Tile, exchanges code for tokens
 */
export const GET = withAuth(async (request, { userId }) => {
  const tileService = factory.getTileService();
  const url = new URL(request.url);

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  // Handle OAuth errors
  if (error) {
    const errorDescription = url.searchParams.get('error_description') || 'Unknown error';
    logError(new Error(`Tile OAuth error: ${error}`), {
      route: '/api/tile/oauth/callback',
      userAction: 'oauthCallback',
      metadata: { error, errorDescription },
    });

    return NextResponse.redirect(
      `${url.protocol}//${url.host}/settings/integrations?tile_error=${encodeURIComponent(errorDescription)}`
    );
  }

  // Validate required parameters
  if (!code) {
    return NextResponse.redirect(
      `${url.protocol}//${url.host}/settings/integrations?tile_error=${encodeURIComponent('Missing authorization code')}`
    );
  }

  // Validate state parameter (prevents CSRF)
  if (state) {
    try {
      const stateData = JSON.parse(Buffer.from(state, 'base64').toString());
      if (stateData.userId !== userId) {
        return NextResponse.redirect(
          `${url.protocol}//${url.host}/settings/integrations?tile_error=${encodeURIComponent('Invalid state parameter')}`
        );
      }
    } catch {
      logError(new Error('Invalid state parameter'), {
        route: '/api/tile/oauth/callback',
        userAction: 'oauthCallback',
      });
    }
  }

  // Exchange code for tokens
  const success = await tileService.exchangeOAuthCode(userId, code);

  if (!success) {
    return NextResponse.redirect(
      `${url.protocol}//${url.host}/settings/integrations?tile_error=${encodeURIComponent('Failed to link Tile account')}`
    );
  }

  // Redirect to success page
  return NextResponse.redirect(
    `${url.protocol}//${url.host}/settings/integrations?tile_success=true`
  );
});
