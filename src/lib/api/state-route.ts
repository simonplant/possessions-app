import { NextResponse } from 'next/server';
import { setItemState } from '@/domain';
import { webActor, type ItemState } from '@/domain/types';
import { withAuth, parseJsonBody } from './middleware';

type Body = Record<string, unknown>;
type StateInput = { note?: string; counterparty?: string; dueDate?: string };

/** POST /api/items/[id]/<action>: sets one R7 state through setItemState. */
export function stateRoute(state: ItemState, input: (body: Body) => StateInput = noteOnly) {
  return withAuth<{ id: string }>(async (request, { userId }, params) => {
    const parsed = await parseJsonBody<Body>(request);
    if (!parsed.success) return parsed.response;
    const { changeId, item } = await setItemState(webActor(userId), params?.id as string, {
      state,
      ...definedOnly(input(parsed.data)),
    });
    return NextResponse.json({ data: item, meta: { changeId } });
  });
}

export const noteOnly = (body: Body): StateInput => ({ note: body.notes as string | undefined });

function definedOnly(o: StateInput): StateInput {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
