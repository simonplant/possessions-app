import { NextResponse } from 'next/server';
import { deletePlace, getPlace, updatePlace } from '@/domain';
import { webActor, type PlaceDetails } from '@/domain/types';
import { withAuth, parseJsonBody } from './middleware';
import { pick } from './fields';

type Params = { id: string };

/** GET, PUT and DELETE for /api/{locations,areas,containers}/[id], all through src/domain. */
export function placeRoutes(detailKeys: readonly (keyof PlaceDetails)[]) {
  return {
    GET: withAuth<Params>(async (_request, { userId }, params) => {
      const { place, children, items } = await getPlace(userId, params?.id as string);
      return NextResponse.json({ data: { ...place, children, items } });
    }),

    PUT: withAuth<Params>(async (request, { userId }, params) => {
      const parsed = await parseJsonBody<Record<string, unknown>>(request);
      if (!parsed.success) return parsed.response;
      const details = pick(parsed.data, detailKeys);
      const fields = {
        ...pick(parsed.data, ['name', 'parentId']),
        ...(Object.keys(details).length && { details }),
      };
      const { changeId, place } = await updatePlace(webActor(userId), params?.id as string, fields);
      return NextResponse.json({ data: place, meta: { changeId } });
    }),

    DELETE: withAuth<Params>(async (_request, { userId }, params) => {
      const { changeId } = await deletePlace(webActor(userId), params?.id as string);
      return NextResponse.json({ success: true, meta: { changeId } });
    }),
  };
}
