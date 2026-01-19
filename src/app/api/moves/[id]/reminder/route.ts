import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, parseJsonBody } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

interface ReminderActionBody {
  action: 'snooze' | 'dismiss';
}

// POST /api/moves/[id]/reminder - Snooze or dismiss move reminder
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<ReminderActionBody>(request);
  if (!parsed.success) return parsed.response;

  const { action } = parsed.data;

  if (action !== 'snooze' && action !== 'dismiss') {
    return NextResponse.json(
      { error: 'Invalid action. Must be "snooze" or "dismiss".' },
      { status: 400 }
    );
  }

  if (action === 'snooze') {
    await movingService.snoozePrompt(params!.id);
  } else {
    await movingService.dismissPrompt(params!.id);
  }

  return NextResponse.json({
    success: true,
    message: action === 'snooze' ? 'Reminder snoozed for 1 day' : 'Reminder dismissed permanently',
  });
});
