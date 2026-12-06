import { NextResponse } from 'next/server';
import { ApiError, withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { isValidUUID } from '@/lib/uuid-validation';

/** R13: revoke one connection; every token of the grant stops working. */
export const DELETE = withAuth<{ id: string }>(async (_request, { userId }, params) => {
  const id = params?.id;
  const revoked =
    isValidUUID(id) &&
    (await ServiceFactory.getInstance().getOAuthService().revokeUserGrant(userId, id));
  if (!revoked) return ApiError.notFound('Grant');
  return NextResponse.json({ success: true });
});
