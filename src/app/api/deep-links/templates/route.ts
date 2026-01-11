import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';

/**
 * Deep Link Templates API
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * GET /api/deep-links/templates?partnerId=xxx - Get templates for a partner
 * POST /api/deep-links/templates - Create a new template
 */

const factory = ServiceFactory.getInstance();
const deepLinkService = factory.getDeepLinkService();
const integrationService = factory.getIntegrationService();

// GET /api/deep-links/templates - Get templates for a partner
export const GET = withAuth(async (request) => {
  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get('partnerId');

  if (!partnerId) {
    return ApiError.badRequest('partnerId query parameter is required');
  }

  // Verify partner exists
  const partner = await integrationService.getPartner(partnerId);
  if (!partner) {
    return ApiError.notFound('Partner not found');
  }

  const templates = await deepLinkService.getPartnerTemplates(partnerId);

  return NextResponse.json({
    data: templates.map((template) => ({
      id: template.id,
      partnerId: template.partnerId,
      name: template.name,
      description: template.description,
      webUrlTemplate: template.webUrlTemplate,
      iosUrlTemplate: template.iosUrlTemplate,
      androidUrlTemplate: template.androidUrlTemplate,
      iosAppId: template.iosAppId,
      iosFallbackUrl: template.iosFallbackUrl,
      androidPackageName: template.androidPackageName,
      androidFallbackUrl: template.androidFallbackUrl,
      supportedParams: template.supportedParams,
      requiresInventoryContext: template.requiresInventoryContext,
      defaultExpirationHours: template.defaultExpirationHours,
      maxClicksDefault: template.maxClicksDefault,
      isActive: template.isActive,
      createdAt: template.createdAt,
    })),
  });
});

// POST /api/deep-links/templates - Create a new template
export const POST = withAuth(async (request) => {
  const parsed = await parseJsonBody<{
    partnerId: string;
    name: string;
    description?: string;
    webUrlTemplate: string;
    iosUrlTemplate?: string;
    androidUrlTemplate?: string;
    iosAppId?: string;
    iosFallbackUrl?: string;
    androidPackageName?: string;
    androidFallbackUrl?: string;
    supportedParams?: string[];
    requiresInventoryContext?: boolean;
    defaultExpirationHours?: number;
    maxClicksDefault?: number;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.partnerId || typeof body.partnerId !== 'string') {
    return ApiError.badRequest('partnerId is required');
  }

  if (!body.name || typeof body.name !== 'string') {
    return ApiError.badRequest('name is required');
  }

  if (!body.webUrlTemplate || typeof body.webUrlTemplate !== 'string') {
    return ApiError.badRequest('webUrlTemplate is required');
  }

  // Verify partner exists
  const partner = await integrationService.getPartner(body.partnerId);
  if (!partner) {
    return ApiError.notFound('Partner not found');
  }

  // Validate URL template format
  try {
    // Extract base URL to validate format (templates have placeholders)
    const cleanUrl = body.webUrlTemplate.replace(/\{\{[^}]+\}\}/g, 'placeholder');
    new URL(cleanUrl);
  } catch {
    return ApiError.badRequest('webUrlTemplate must be a valid URL template');
  }

  try {
    const template = await deepLinkService.createTemplate({
      partnerId: body.partnerId,
      name: body.name,
      description: body.description,
      webUrlTemplate: body.webUrlTemplate,
      iosUrlTemplate: body.iosUrlTemplate,
      androidUrlTemplate: body.androidUrlTemplate,
      iosAppId: body.iosAppId,
      iosFallbackUrl: body.iosFallbackUrl,
      androidPackageName: body.androidPackageName,
      androidFallbackUrl: body.androidFallbackUrl,
      supportedParams: body.supportedParams || [],
      requiresInventoryContext: body.requiresInventoryContext ?? false,
      defaultExpirationHours: body.defaultExpirationHours ?? 24,
      maxClicksDefault: body.maxClicksDefault ?? 0,
    });

    return NextResponse.json({
      data: {
        id: template.id,
        partnerId: template.partnerId,
        name: template.name,
        description: template.description,
        webUrlTemplate: template.webUrlTemplate,
        iosUrlTemplate: template.iosUrlTemplate,
        androidUrlTemplate: template.androidUrlTemplate,
        isActive: template.isActive,
        createdAt: template.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) {
      return ApiError.notFound(error.message);
    }
    throw error;
  }
});
