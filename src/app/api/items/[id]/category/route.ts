import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError, verifyOwnership } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

/**
 * PUT /api/items/[id]/category
 * Assign category to a single item
 */
export const PUT = withAuth(async (request, { userId }) => {
  const id = request.url.split('/items/')[1]?.split('/')[0];
  if (!id) {
    return ApiError.badRequest('Item ID is required');
  }

  // Verify ownership (returns 404 if not owned)
  await verifyOwnership(userId, 'item', id);

  const parsed = await parseJsonBody<{ category: string; subCategory?: string; notes?: string }>(
    request
  );
  if (!parsed.success) return parsed.response;

  const { category, subCategory, notes } = parsed.data;

  if (!category || typeof category !== 'string' || category.trim() === '') {
    return ApiError.badRequest('category is required and must be a non-empty string');
  }

  const categorizationService = factory.getCategorizationService();

  const updated = await categorizationService.assignCategory({
    itemId: id,
    userId,
    category: category.trim(),
    subCategory: subCategory?.trim(),
    actorId: userId,
    notes,
  });

  return NextResponse.json({ item: updated });
});
