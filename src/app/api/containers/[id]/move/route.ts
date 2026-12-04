import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { updatePlace } from '@/domain';
import { webActor } from '@/domain/types';

type RouteParams = { id: string };

// POST /api/containers/[id]/move - move a container to another area (`toAreaId`); its items follow
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  if (parsed.data.toAreaId === undefined) return ApiError.badRequest('toAreaId is required');
  const { changeId, place } = await updatePlace(webActor(userId), params?.id as string, {
    parentId: parsed.data.toAreaId as string,
  });
  return NextResponse.json({ data: place, meta: { changeId } });
});
