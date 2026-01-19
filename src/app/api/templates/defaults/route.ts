import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/templates/defaults
 * Get default values for a template, adjusted for user's price range
 *
 * Body:
 * - templateId: Template ID to get defaults for
 */
export const POST = withAuth(async (req, { userId }) => {
  const parsed = await parseJsonBody<{ templateId: string }>(req);
  if (!parsed.success) return parsed.response;

  const { templateId } = parsed.data;

  if (!templateId) {
    return ApiError.badRequest('Template ID is required');
  }

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getItemTemplateService();

  const template = templateService.getTemplateById(templateId);
  if (!template) {
    return ApiError.notFound('Template not found');
  }

  // Get user's price multiplier based on their inventory
  const priceMultiplier = await templateService.calculateUserPriceMultiplier(userId);

  const defaults = templateService.getTemplateDefaults(template, priceMultiplier);

  return NextResponse.json({
    data: {
      ...defaults,
      templateId: template.id,
      valueRange: template.valueRange,
      commonLocations: template.commonLocations,
      fieldsToCapture: template.fieldsToCapture,
      features: template.features,
    },
  });
});
