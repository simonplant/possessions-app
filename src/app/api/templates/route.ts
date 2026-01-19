import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { CATEGORY_TAXONOMY } from '@/services/categorization';

/**
 * GET /api/templates
 * Get all item templates, optionally filtered by category
 *
 * Query params:
 * - category: Filter by category key (e.g., 'ELECTRONICS', 'FURNITURE')
 * - search: Search templates by name/keywords
 * - grouped: Return templates grouped by category (default: false)
 */
export const GET = withAuth(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') as keyof typeof CATEGORY_TAXONOMY | null;
  const search = searchParams.get('search');
  const grouped = searchParams.get('grouped') === 'true';

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getItemTemplateService();

  if (search) {
    const templates = templateService.searchTemplates(search);
    return NextResponse.json({ data: templates });
  }

  if (grouped) {
    const templatesByCategory = templateService.getTemplatesByCategory();
    return NextResponse.json({ data: templatesByCategory });
  }

  const templates = templateService.getTemplates(category || undefined);
  return NextResponse.json({ data: templates });
});
