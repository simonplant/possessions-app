import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/templates/match
 * Find matching templates for an AI-detected item
 *
 * Body:
 * - name: Item name from AI detection
 * - category: Optional category from AI detection
 * - features: Optional array of features from AI detection
 */
export const POST = withAuth(async (req: NextRequest) => {
  const body = await req.json();
  const { name, category, features } = body;

  if (!name) {
    return NextResponse.json({ error: 'Item name is required' }, { status: 400 });
  }

  const factory = ServiceFactory.getInstance();
  const templateService = factory.getItemTemplateService();

  const matches = templateService.findMatchingTemplates(name, category, features);

  // Return top 5 matches
  return NextResponse.json({
    data: matches.slice(0, 5),
  });
});
