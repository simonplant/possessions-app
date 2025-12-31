import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { visionQueue } from '@/lib/queue/queues';

/**
 * Queue image analysis job
 * POST /api/vision/analyze
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { imageUrl, imageData, itemId, prompt } = body;

    if (!imageUrl && !imageData) {
      return NextResponse.json(
        { error: 'imageUrl or imageData is required' },
        { status: 400 }
      );
    }

    // Add job to vision queue
    const job = await visionQueue.add('analyze-image', {
      imageUrl,
      imageData,
      userId: session.user.id,
      itemId,
      prompt,
    });

    return NextResponse.json({
      jobId: job.id,
      message: 'Image analysis job queued',
    });
  } catch (error) {
    console.error('Error queueing vision job:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Check status of image analysis job
 * GET /api/vision/analyze?jobId=123
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const jobId = searchParams.get('jobId');

    if (!jobId) {
      return NextResponse.json(
        { error: 'jobId is required' },
        { status: 400 }
      );
    }

    const job = await visionQueue.getJob(jobId);

    if (!job) {
      return NextResponse.json(
        { error: 'Job not found' },
        { status: 404 }
      );
    }

    const state = await job.getState();
    const progress = job.progress;
    const result = job.returnvalue;

    return NextResponse.json({
      jobId: job.id,
      state,
      progress,
      result: state === 'completed' ? result : null,
    });
  } catch (error) {
    console.error('Error checking job status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
