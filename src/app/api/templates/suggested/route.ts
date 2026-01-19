import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/templates/suggested
 * Get suggested templates based on user's inventory patterns
 *
 * Query params:
 * - limit: Max number of suggestions (default: 5)
 */
export const GET = withAuth(async (req, { userId }) => {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '5', 10);

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getItemTemplateService();

  const suggested = await templateService.getSuggestedTemplates(
    userId,
    Math.min(limit, 10)
  );

  return NextResponse.json({ data: suggested });
});
