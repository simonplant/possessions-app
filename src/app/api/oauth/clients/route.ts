import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';
import { OAuthScope } from '@/db/schema';

/**
 * OAuth Client Management Endpoint
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * GET /api/oauth/clients - List user's OAuth clients
 * POST /api/oauth/clients - Register a new OAuth client
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();
const stripeService = factory.getStripeService();

// GET - List user's OAuth clients
export const GET = withAuth(async (_request, { userId }) => {
  const clients = await oauthService.getUserClients(userId);

  const data = clients.map((client) => ({
    id: client.id,
    clientId: client.clientId,
    name: client.name,
    description: client.description,
    redirectUris: JSON.parse(client.redirectUris),
    allowedScopes: client.allowedScopes.split(','),
    isPublic: client.isPublic,
    isActive: client.isActive,
    rateLimitPerMinute: client.rateLimitPerMinute,
    rateLimitPerHour: client.rateLimitPerHour,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
  }));

  return NextResponse.json({ data });
});

// POST - Register a new OAuth client
export const POST = withAuth(async (request, { userId }) => {
  // Verify premium tier (OAuth requires premium)
  const subscription = await stripeService.getUserSubscription(userId);
  if (subscription.tier !== 'premium') {
    return NextResponse.json(
      { error: 'OAuth client registration requires Premium subscription' },
      { status: 403 }
    );
  }

  const parsed = await parseJsonBody<{
    name: string;
    description?: string;
    redirect_uris: string[];
    scopes?: string[];
    is_public?: boolean;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
    return ApiError.badRequest('name is required');
  }

  if (!Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
    return ApiError.badRequest('redirect_uris must be a non-empty array');
  }

  // Validate redirect URIs
  for (const uri of body.redirect_uris) {
    try {
      const url = new URL(uri);
      // Only allow https in production (except localhost for development)
      if (
        process.env.NODE_ENV === 'production' &&
        url.protocol !== 'https:' &&
        !url.hostname.includes('localhost')
      ) {
        return ApiError.badRequest('redirect_uris must use HTTPS in production');
      }
    } catch {
      return ApiError.badRequest(`Invalid redirect URI: ${uri}`);
    }
  }

  // Validate scopes
  const validScopeValues = [OAuthScope.INVENTORY_READ, OAuthScope.INVENTORY_WRITE];
  const requestedScopes = body.scopes || [OAuthScope.INVENTORY_READ];

  for (const scope of requestedScopes) {
    if (!validScopeValues.includes(scope as typeof OAuthScope.INVENTORY_READ)) {
      return ApiError.badRequest(
        `Invalid scope: ${scope}. Valid scopes are: ${validScopeValues.join(', ')}`
      );
    }
  }

  try {
    const client = await oauthService.registerClient({
      userId,
      name: body.name.trim(),
      description: body.description,
      redirectUris: body.redirect_uris,
      allowedScopes: requestedScopes,
      isPublic: body.is_public ?? false,
    });

    return NextResponse.json(
      {
        data: {
          id: client.id,
          client_id: client.clientId,
          client_secret: client.clientSecret, // Only shown once!
          name: client.name,
          redirect_uris: client.redirectUris,
          allowed_scopes: client.allowedScopes,
          is_public: client.isPublic,
        },
        message: client.clientSecret
          ? 'OAuth client created. Save the client_secret now - it will not be shown again.'
          : 'Public OAuth client created.',
      },
      { status: 201 }
    );
  } catch {
    return ApiError.internal('Failed to create OAuth client');
  }
});
