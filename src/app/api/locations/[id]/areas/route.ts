import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody } from '@/lib/api';
import { pick } from '@/lib/api/fields';
import { createPlace, getPlace } from '@/domain';
import { webActor } from '@/domain/types';

type RouteParams = { id: string };

// GET /api/locations/[id]/areas - the location's areas
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { children } = await getPlace(userId, params?.id as string);
  return NextResponse.json({ data: children });
});

// POST /api/locations/[id]/areas - create an area in the location
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { changeId, place } = await createPlace(webActor(userId), {
    kind: 'area',
    name: parsed.data.name as string,
    parentId: params?.id as string,
    details: pick(parsed.data, ['description']),
  });
  return NextResponse.json({ data: place, meta: { changeId } }, { status: 201 });
});
