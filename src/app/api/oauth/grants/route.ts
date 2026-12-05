import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/** R13 Connections: the signed-in user's live OAuth grants. */
export const GET = withAuth(async (_request, { userId }) =>
  NextResponse.json({
    data: await ServiceFactory.getInstance().getOAuthService().listGrants(userId),
  })
);
