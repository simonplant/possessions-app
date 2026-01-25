import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { InventoryCohort } from '@/db/schema';

type RouteParams = { cohort: string };

/**
 * GET /api/inventory-templates/[cohort]
 * Get a specific cohort template with all items
 *
 * TMPL-001: Inventory Template System
 *
 * Query params:
 * - category: Filter items by category
 * - groupBy: 'category' | 'priority' - How to group items
 *
 * Returns full cohort template with items
 */
export const GET = withAuth<RouteParams>(async (req: NextRequest, _session, params) => {
  const cohort = params?.cohort;

  if (!cohort) {
    return NextResponse.json({ error: 'Cohort is required' }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category');
  const groupBy = searchParams.get('groupBy');

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getInventoryTemplateService();

  // Validate cohort
  if (!templateService.isValidCohort(cohort)) {
    return NextResponse.json(
      { error: `Invalid cohort: ${cohort}. Valid cohorts are: ${Object.values(InventoryCohort).join(', ')}` },
      { status: 400 }
    );
  }

  const cohortValue = cohort as InventoryCohort;

  // If category filter, return just those items
  if (category) {
    const items = templateService.getTemplateItems(cohortValue, category);
    return NextResponse.json({ data: items });
  }

  // If groupBy priority, return items grouped by priority
  if (groupBy === 'priority') {
    const itemsByPriority = templateService.getTemplateItemsByPriority(cohortValue);
    return NextResponse.json({ data: itemsByPriority });
  }

  // Default: return full template
  const template = templateService.getTemplateByCohost(cohortValue);
  if (!template) {
    return NextResponse.json(
      { error: `Template not found for cohort: ${cohort}` },
      { status: 404 }
    );
  }

  return NextResponse.json({
    data: template,
    meta: {
      estimatedTotalValue: templateService.getEstimatedTotalValue(cohortValue),
    },
  });
});

/**
 * POST /api/inventory-templates/[cohort]
 * Track template usage when a user selects a template
 *
 * TMPL-001: Inventory Template System
 */
export const POST = withAuth<RouteParams>(async (_req, _session, params) => {
  const cohort = params?.cohort;

  if (!cohort) {
    return NextResponse.json({ error: 'Cohort is required' }, { status: 400 });
  }

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getInventoryTemplateService();

  // Validate cohort
  if (!templateService.isValidCohort(cohort)) {
    return NextResponse.json(
      { error: `Invalid cohort: ${cohort}` },
      { status: 400 }
    );
  }

  // Track usage
  await templateService.trackTemplateUsage(cohort as InventoryCohort);

  return NextResponse.json({ success: true });
});
