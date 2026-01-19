import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/locations/suggest
 * Get location suggestions for a new item
 *
 * Query params:
 * - itemName: Name of the item being added
 * - category: Category of the item
 * - templateId: Template ID if using a template
 * - limit: Max suggestions to return (default 5)
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const { searchParams } = new URL(request.url);

  const itemName = searchParams.get('itemName') || undefined;
  const category = searchParams.get('category') || undefined;
  const templateId = searchParams.get('templateId') || undefined;
  const limit = parseInt(searchParams.get('limit') || '5', 10);

  const suggestionService = factory.getLocationSuggestionService();

  const suggestions = await suggestionService.getSuggestions({
    userId,
    itemName,
    category,
    templateId,
    limit,
  });

  return NextResponse.json({
    data: suggestions,
    meta: {
      count: suggestions.length,
      hasSuggestions: suggestions.length > 0,
      topConfidence: suggestions[0]?.confidence || 0,
    },
  });
});

/**
 * POST /api/locations/suggest/record
 * Record when user adds item to location (for learning)
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const parsed = await parseJsonBody<{
    itemId: string;
    buildingId: string;
    locationId: string;
    suggestedLocationId?: string;
    category?: string;
    templateId?: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { itemId, buildingId, locationId, suggestedLocationId, category, templateId } = parsed.data;

  const suggestionService = factory.getLocationSuggestionService();

  // Record the location for future suggestions
  suggestionService.recordItemLocation(userId, itemId, buildingId, locationId);

  // If there was a suggestion and user chose different, record correction
  if (suggestedLocationId && suggestedLocationId !== locationId) {
    suggestionService.recordCorrection(
      userId,
      itemId,
      suggestedLocationId,
      locationId,
      category,
      templateId
    );
  }

  return NextResponse.json({ success: true });
});
