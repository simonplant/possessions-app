import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody } from '@/lib/api';
import { pick } from '@/lib/api/fields';
import { createPlace, listPlaces } from '@/domain';
import { webActor, type PlaceTree } from '@/domain/types';

const containersIn = (tree: PlaceTree): PlaceTree =>
  tree.flatMap((p) => (p.kind === 'container' ? [p] : containersIn(p.children)));

// GET /api/containers - every container the user owns, with item counts and paths
export const GET = withAuth(async (_request, { userId }) => {
  return NextResponse.json({ data: containersIn(await listPlaces(userId)) });
});

// POST /api/containers - create a container in an area (`areaId`)
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;
  const { changeId, place } = await createPlace(webActor(userId), {
    kind: 'container',
    name: parsed.data.name as string,
    parentId: parsed.data.areaId as string,
    details: pick(parsed.data, ['description', 'label']),
  });
  return NextResponse.json({ data: place, meta: { changeId } }, { status: 201 });
});
