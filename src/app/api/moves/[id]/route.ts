import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/moves/[id]
 * Get a specific moving project by ID
 */
export async function GET(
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

    const project = await movingService.getProject(params.id);

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    if (project.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Calculate progress
    const progress = await movingService.getProjectProgress(params.id);

    return NextResponse.json({ data: { ...project, progress } });
  } catch (error) {
    console.error('Error fetching moving project:', error);
    return NextResponse.json(
      { error: 'Failed to fetch moving project' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/moves/[id]
 * Update a moving project
 */
export async function PUT(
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

    const existing = await movingService.getProject(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    if (existing.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();

    const project = await movingService.updateProject(params.id, {
      name: body.name,
      description: body.description,
      fromPropertyId: body.fromPropertyId,
      toPropertyId: body.toPropertyId,
      startDate: body.startDate,
      moveDate: body.moveDate,
      completionDate: body.completionDate,
      status: body.status,
      notes: body.notes,
    });

    return NextResponse.json({ data: project });
  } catch (error) {
    console.error('Error updating moving project:', error);
    return NextResponse.json(
      { error: 'Failed to update moving project' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/moves/[id]
 * Delete a moving project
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

    const existing = await movingService.getProject(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    if (existing.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await movingService.deleteProject(params.id);

    return NextResponse.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Error deleting moving project:', error);
    return NextResponse.json(
      { error: 'Failed to delete moving project' },
      { status: 500 }
    );
  }
}
