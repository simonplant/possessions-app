import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody } from '@/lib/api';
import { pick } from '@/lib/api/fields';
import { createPlace, listPlaces } from '@/domain';
import { webActor } from '@/domain/types';

// GET /api/locations - the place tree: locations › areas › containers, with item counts
export const GET = withAuth(async (_request, { userId }) => {
  return NextResponse.json({ data: await listPlaces(userId) });
});

// POST /api/locations - create a location
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { changeId, place } = await createPlace(webActor(userId), {
    kind: 'location',
    name: parsed.data.name as string,
    details: pick(parsed.data, ['description', 'address']),
  });
  return NextResponse.json({ data: place, meta: { changeId } }, { status: 201 });
});
