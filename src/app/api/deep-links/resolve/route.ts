import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { ApiError } from '@/lib/api/middleware';
import { DeepLinkPlatform } from '@/db/schema';

/**
 * Deep Link Resolution API
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * GET /api/deep-links/resolve?code=xxx - Resolve a short code and track click
 * POST /api/deep-links/resolve - Resolve and track with more context
 */

const factory = ServiceFactory.getInstance();
const deepLinkService = factory.getDeepLinkService();

// GET /api/deep-links/resolve?code=xxx - Quick resolution with tracking
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const shortCode = searchParams.get('code');

  if (!shortCode) {
    return ApiError.badRequest('code parameter is required');
  }

  // Resolve the link
  const resolved = await deepLinkService.resolveShortCode(shortCode);

  if (!resolved) {
    return ApiError.notFound('Link not found or expired');
  }

  // Detect platform from user agent
  const userAgent = request.headers.get('user-agent') || '';
  const platform = deepLinkService.detectPlatform(userAgent);

  // Determine device type
  let deviceType: 'mobile' | 'tablet' | 'desktop' | undefined;
  const ua = userAgent.toLowerCase();
  if (ua.includes('mobile') || ua.includes('iphone') || ua.includes('android')) {
    deviceType = 'mobile';
  } else if (ua.includes('ipad') || ua.includes('tablet')) {
    deviceType = 'tablet';
  } else {
    deviceType = 'desktop';
  }

  // Track the click
  await deepLinkService.trackClick({
    shortCode,
    platform,
    deviceType,
    userAgent,
    referrer: request.headers.get('referer') || undefined,
  });

  // Return the appropriate URL for redirect
  const redirectUrl = deepLinkService.getPlatformUrl(resolved.deepLink, platform);

  return NextResponse.json({
    data: {
      url: redirectUrl,
      platform,
      shortLink: resolved.urls.shortLink,
      expiresAt: resolved.deepLink.expiresAt,
    },
  });
}

// POST /api/deep-links/resolve - Resolution with explicit context
export async function POST(request: NextRequest) {
  let body: {
    shortCode: string;
    platform?: DeepLinkPlatform;
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    isAppInstalled?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return ApiError.badRequest('Invalid JSON body');
  }

  if (!body.shortCode || typeof body.shortCode !== 'string') {
    return ApiError.badRequest('shortCode is required');
  }

  // Validate platform if provided
  const validPlatforms = ['web', 'ios', 'android', 'universal'];
  if (body.platform && !validPlatforms.includes(body.platform)) {
    return ApiError.badRequest('Invalid platform. Must be: web, ios, android, or universal');
  }

  // Resolve the link
  const resolved = await deepLinkService.resolveShortCode(body.shortCode);

  if (!resolved) {
    return ApiError.notFound('Link not found or expired');
  }

  // Determine platform
  const userAgent = request.headers.get('user-agent') || '';
  const platform: DeepLinkPlatform =
    body.platform || deepLinkService.detectPlatform(userAgent);

  // Track the click
  const click = await deepLinkService.trackClick({
    shortCode: body.shortCode,
    platform,
    deviceType: body.deviceType,
    userAgent,
    referrer: request.headers.get('referer') || undefined,
    isAppInstalled: body.isAppInstalled,
  });

  // Return full URL set for client-side routing
  const redirectUrl = deepLinkService.getPlatformUrl(resolved.deepLink, platform);

  return NextResponse.json({
    data: {
      clickId: click?.id,
      urls: {
        redirect: redirectUrl,
        web: resolved.urls.web,
        ios: resolved.urls.ios,
        android: resolved.urls.android,
      },
      platform,
      expiresAt: resolved.deepLink.expiresAt,
      inventoryContext: resolved.deepLink.inventoryContext,
    },
  });
}
