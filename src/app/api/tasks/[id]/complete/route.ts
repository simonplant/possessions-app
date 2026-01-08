import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// Helper to verify task ownership via project
async function verifyTaskOwnership(taskId: string, userId: string) {
  const task = await movingService.getTask(taskId);
  if (!task) {
    return { success: false as const, response: ApiError.notFound('Task') };
  }

  const project = await movingService.getProject(task.projectId);
  if (!project || project.userId !== userId) {
    return { success: false as const, response: ApiError.forbidden() };
  }

  return { success: true as const, task };
}

// POST /api/tasks/[id]/complete - Mark a task as completed
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const ownership = await verifyTaskOwnership(params!.id, userId);
  if (!ownership.success) return ownership.response;

  const task = await movingService.completeTask(params!.id, userId);
  return NextResponse.json({ data: task });
});

// DELETE /api/tasks/[id]/complete - Mark a task as incomplete
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const ownership = await verifyTaskOwnership(params!.id, userId);
  if (!ownership.success) return ownership.response;

  const task = await movingService.uncompleteTask(params!.id);
  return NextResponse.json({ data: task });
});
