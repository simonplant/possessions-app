import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const loadingService = factory.getLoadingVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * POST /api/moves/[id]/loading/complete - Complete the loading verification workflow
 *
 * Returns the loading manifest with all loaded containers
 */
export const POST = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const result = await loadingService.completeLoading(params!.id, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to complete loading' }, { status: 400 });
  }

  return NextResponse.json({ data: { manifest: result.manifest } });
});
