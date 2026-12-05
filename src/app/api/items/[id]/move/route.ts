import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { moveItems } from '@/domain';
import { webActor } from '@/domain/types';

type RouteParams = { id: string };

// POST /api/items/[id]/move - move the item to a place: `toPlaceId`, or the most specific of
// `toContainerId`, `toAreaId`, `toLocationId`
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { toPlaceId, toContainerId, toAreaId, toLocationId } = parsed.data;
  const target = toPlaceId ?? toContainerId ?? toAreaId ?? toLocationId;
  if (target === undefined) return ApiError.badRequest('toPlaceId is required');
  const { changeId, items } = await moveItems(
    webActor(userId),
    [params?.id as string],
    target as string
  );
  return NextResponse.json({ data: items[0], meta: { changeId } });
});
