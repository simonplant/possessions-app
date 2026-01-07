import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/moves
 * Get all moving projects for the current user
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get('archived') === 'true';

    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    const projects = await movingService.getUserProjects(session.user.id, includeArchived);

    return NextResponse.json({ data: projects });
  } catch (error) {
    console.error('Error fetching moving projects:', error);
    return NextResponse.json(
      { error: 'Failed to fetch moving projects' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/moves
 * Create a new moving project
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const factory = ServiceFactory.getInstance();
    const movingService = factory.getMovingService();

    // Create project with default tasks if requested
    const project = body.withDefaultTasks
      ? await movingService.createProjectWithDefaultTasks({
          userId: session.user.id,
          name: body.name,
          description: body.description,
          fromPropertyId: body.fromPropertyId,
          toPropertyId: body.toPropertyId,
          moveDate: body.moveDate,
        })
      : await movingService.createProject({
          userId: session.user.id,
          name: body.name,
          description: body.description,
          fromPropertyId: body.fromPropertyId,
          toPropertyId: body.toPropertyId,
          startDate: body.startDate,
          moveDate: body.moveDate,
          status: body.status || 'planning',
        });

    return NextResponse.json({ data: project }, { status: 201 });
  } catch (error) {
    console.error('Error creating moving project:', error);
    return NextResponse.json(
      { error: 'Failed to create moving project' },
      { status: 500 }
    );
  }
}
