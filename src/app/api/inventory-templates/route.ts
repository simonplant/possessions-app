import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/inventory-templates
 * Get all inventory template summaries for browsing
 *
 * TMPL-001: Inventory Template System
 *
 * Query params:
 * - search: Search templates by item name/category
 *
 * Returns array of cohort template summaries
 */
export const GET = withAuth(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search');

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getInventoryTemplateService();

  if (search) {
    const results = templateService.searchTemplates(search);
    return NextResponse.json({ data: results });
  }

  const summaries = templateService.getTemplateSummaries();
  const stats = templateService.getTemplateStats();

  return NextResponse.json({
    data: summaries,
    meta: {
      totalCohorts: stats.totalCohorts,
      totalItems: stats.totalItems,
      avgItemsPerCohort: stats.avgItemsPerCohort,
    },
  });
});
