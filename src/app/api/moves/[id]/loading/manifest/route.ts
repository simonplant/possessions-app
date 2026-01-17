import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const loadingService = factory.getLoadingVerificationService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/loading/manifest - Get the loading manifest for a project
 *
 * Returns the current manifest with loaded containers and missing containers
 */
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const manifest = await loadingService.generateManifest(params!.id, userId);

  if (!manifest) {
    return NextResponse.json({ error: 'Failed to generate manifest' }, { status: 404 });
  }

  return NextResponse.json({ data: manifest });
});
