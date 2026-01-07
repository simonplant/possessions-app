import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/tasks/[id]/complete
 * Mark a task as completed
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    const existing = await movingService.getTask(id);
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const project = await movingService.getProject(existing.projectId);
    if (!project || project.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const task = await movingService.completeTask(id, session.user.id);

    return NextResponse.json({ data: task });
  } catch (error) {
    console.error('Error completing task:', error);
    return NextResponse.json({ error: 'Failed to complete task' }, { status: 500 });
  }
}

/**
 * DELETE /api/tasks/[id]/complete
 * Mark a task as incomplete
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    const existing = await movingService.getTask(id);
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const project = await movingService.getProject(existing.projectId);
    if (!project || project.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const task = await movingService.uncompleteTask(id);

    return NextResponse.json({ data: task });
  } catch (error) {
    console.error('Error uncompleting task:', error);
    return NextResponse.json({ error: 'Failed to uncomplete task' }, { status: 500 });
  }
}
