import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const addressChangeService = factory.getAddressChangeChecklistService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

/**
 * GET /api/moves/[id]/address-changes - Get the address change checklist for a project
 *
 * Query params:
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 50)
 * - withState: Include saved completion state (default: true)
 */
export const GET = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const withState = searchParams.get('withState') !== 'false';

  let checklist = await addressChangeService.generateChecklist(params!.id, userId, { page, limit });

  // Apply saved state if requested
  if (withState) {
    checklist = (await addressChangeService.applyChecklistState(
      checklist,
      userId
    )) as typeof checklist;
  }

  return NextResponse.json({ data: checklist });
});

/**
 * POST /api/moves/[id]/address-changes - Save checklist state
 *
 * Body:
 * - completedItemIds: string[] - IDs of completed items
 * - itemNotes: Record<string, string> - Notes for items
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<{
    completedItemIds: string[];
    itemNotes?: Record<string, string>;
  }>(request);
  if (!parsed.success) return parsed.response;

  const { completedItemIds, itemNotes = {} } = parsed.data;

  if (!Array.isArray(completedItemIds)) {
    return NextResponse.json({ error: 'completedItemIds must be an array' }, { status: 400 });
  }

  const success = await addressChangeService.saveChecklistState(params!.id, userId, {
    completedItemIds,
    itemNotes,
  });

  if (!success) {
    return NextResponse.json({ error: 'Failed to save checklist state' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
});
