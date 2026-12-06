import { NextResponse } from 'next/server';
import { ApiError, withAuth } from '@/lib/api';
import { revokeViewLink } from '@/services/links';

// DELETE /api/view-links/[id] - revokes one view link of the signed-in user (R13, R16)
export const DELETE = withAuth<{ id: string }>(async (_request, { userId }, params) => {
  if (!(await revokeViewLink(userId, params?.id ?? ''))) return ApiError.notFound('View link');
  return NextResponse.json({ data: { revoked: true } });
});
