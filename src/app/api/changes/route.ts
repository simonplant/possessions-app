import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { getHistory } from '@/domain';
import type { HistoryQuery } from '@/domain/types';

// GET /api/changes?itemId|placeId&since&cursor&limit - changes newest first, with actor and client
export const GET = withAuth(async (request, { userId }) => {
  const sp = request.nextUrl.searchParams;
  const q: HistoryQuery = {};
  for (const key of ['itemId', 'placeId', 'since', 'cursor'] as const) {
    const value = sp.get(key);
    if (value !== null) q[key] = value;
  }
  const limit = sp.get('limit');
  if (limit !== null) {
    if (!/^\d+$/.test(limit)) return ApiError.badRequest('limit must be an integer');
    q.limit = Number(limit);
  }
  const { changes, nextCursor } = await getHistory(userId, q);
  return NextResponse.json({ data: changes, meta: { nextCursor: nextCursor ?? null } });
});
