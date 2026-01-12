import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const stripeService = factory.getStripeService();

// Get all items for authenticated user
export const GET = withAuth(async (_request, { userId }) => {
  const items = await inventoryService.getUserItems(userId);
  return NextResponse.json({ data: items });
});

// Create new item for authenticated user
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const isDraft = body.state === 'DRAFT';

  // Name is required for non-draft items, defaults to 'Unlabeled item' for drafts
  if (!isDraft && (!body.name || typeof body.name !== 'string')) {
    return ApiError.badRequest('name is required');
  }

  // Draft items get a default name if not provided
  const itemName = body.name && typeof body.name === 'string' ? body.name : 'Unlabeled item';

  // PAY-003: Check tier limit before creating item
  const currentItemCount = await inventoryService.getUserItemCount(userId);
  const { allowed, limit, tier } = await stripeService.checkTierLimit(
    userId,
    'items',
    currentItemCount
  );

  if (!allowed) {
    return NextResponse.json(
      {
        error: 'Item limit reached',
        code: 'TIER_LIMIT_REACHED',
        details: {
          limitType: 'items',
          currentCount: currentItemCount,
          limit,
          tier,
        },
      },
      { status: 403 }
    );
  }

  const item = await inventoryService.createItem({
    ...body,
    name: itemName,
    userId,
  } as Parameters<typeof inventoryService.createItem>[0]);

  return NextResponse.json({ data: item }, { status: 201 });
});
