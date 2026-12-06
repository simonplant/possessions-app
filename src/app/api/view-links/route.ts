import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api';
import { revokeAllViewLinks } from '@/services/links';

// DELETE /api/view-links - revokes every view link of the signed-in user (R13, R16)
export const DELETE = withAuth(async (_request, { userId }) => {
  return NextResponse.json({ data: { revoked: await revokeAllViewLinks(userId) } });
});
