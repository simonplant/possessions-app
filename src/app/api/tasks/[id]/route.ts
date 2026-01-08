import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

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

// PUT /api/tasks/[id] - Update a task
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const ownership = await verifyTaskOwnership(params!.id, userId);
  if (!ownership.success) return ownership.response;

  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const task = await movingService.updateTask(params!.id, {
    title: body.title as string | undefined,
    description: body.description as string | undefined,
    category: body.category as string | undefined,
    dueDate: body.dueDate as string | undefined,
    priority: body.priority as string | undefined,
    isCompleted: body.isCompleted as boolean | undefined,
  });

  return NextResponse.json({ data: task });
});

// DELETE /api/tasks/[id] - Delete a task
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const ownership = await verifyTaskOwnership(params!.id, userId);
  if (!ownership.success) return ownership.response;

  await movingService.deleteTask(params!.id);
  return NextResponse.json({ message: 'Task deleted successfully' });
});
