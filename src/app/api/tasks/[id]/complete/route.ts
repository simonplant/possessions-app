import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * POST /api/tasks/[id]/complete
 * Mark a task as completed
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    const existing = await movingService.getTask(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const project = await movingService.getProject(existing.projectId);
    if (!project || project.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const task = await movingService.completeTask(params.id, session.user.id);

    return NextResponse.json({ data: task });
  } catch (error) {
    console.error('Error completing task:', error);
    return NextResponse.json(
      { error: 'Failed to complete task' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tasks/[id]/complete
 * Mark a task as incomplete
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    const existing = await movingService.getTask(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const project = await movingService.getProject(existing.projectId);
    if (!project || project.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const task = await movingService.uncompleteTask(params.id);

    return NextResponse.json({ data: task });
  } catch (error) {
    console.error('Error uncompleting task:', error);
    return NextResponse.json(
      { error: 'Failed to uncomplete task' },
      { status: 500 }
    );
  }
}
