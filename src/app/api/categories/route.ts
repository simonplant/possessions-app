import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/categories
 * Get all available categories (predefined taxonomy + user's custom categories)
 */
export const GET = withAuth(async (_request, { userId }) => {
  const categorizationService = factory.getCategorizationService();

  // Get predefined categories
  const predefined = categorizationService.getPredefinedCategories();

  // Get user's custom categories
  const custom = await categorizationService.getUserCustomCategories(userId);

  // Get category usage stats
  const stats = await categorizationService.getCategoryStats(userId);

  return NextResponse.json({
    data: {
      predefined: predefined.map((c) => c.value),
      custom,
      stats,
    },
  });
});
