import { NextRequest, NextResponse } from 'next/server';
import { visionQueue } from '@/lib/queue/queues';

/**
 * Example API route demonstrating queue usage
 * POST /api/vision/analyze
 * Adds an image analysis job to the queue
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageUrl, imageData, userId, itemId, prompt } = body;

    if (!userId || (!imageUrl && !imageData)) {
      return NextResponse.json(
        { error: 'userId and (imageUrl or imageData) are required' },
        { status: 400 }
      );
    }

    // Add job to vision queue
    const job = await visionQueue.add('analyze-image', {
      imageUrl,
      imageData,
      userId,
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
 * GET /api/vision/analyze?jobId=123
 * Check status of an image analysis job
 */
export async function GET(request: NextRequest) {
  try {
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
