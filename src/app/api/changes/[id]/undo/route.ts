import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api';
import { undoChange } from '@/domain';
import { webActor } from '@/domain/types';

// POST /api/changes/[id]/undo - restores every row the change wrote (R4); 409 on conflict
export const POST = withAuth<{ id: string }>(async (_request, { userId }, params) => {
  const { changeId } = await undoChange(webActor(userId), params?.id as string);
  return NextResponse.json({ data: { changeId } });
});
