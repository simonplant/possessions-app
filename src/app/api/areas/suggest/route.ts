import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/areas/suggest
 * Get area suggestions for a new item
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
 * POST /api/areas/suggest/record
 * Record when user adds item to area (for learning)
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const parsed = await parseJsonBody<{
    itemId: string;
    locationId: string;
    areaId: string;
    suggestedAreaId?: string;
    category?: string;
    templateId?: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { itemId, locationId, areaId, suggestedAreaId, category, templateId } = parsed.data;

  const suggestionService = factory.getLocationSuggestionService();

  // Record the area for future suggestions
  suggestionService.recordItemLocation(userId, itemId, locationId, areaId);

  // If there was a suggestion and user chose different, record correction
  if (suggestedAreaId && suggestedAreaId !== areaId) {
    suggestionService.recordCorrection(
      userId,
      itemId,
      suggestedAreaId,
      areaId,
      category,
      templateId
    );
  }

  return NextResponse.json({ success: true });
});
