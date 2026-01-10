import { NextResponse } from 'next/server';
import { visionQueue } from '@/lib/queue/queues';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

// POST /api/vision/analyze - Queue image analysis job
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    imageUrl?: string;
    imageData?: string;
    itemId?: string;
    prompt?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const { imageUrl, imageData, itemId, prompt } = parsed.data;

  if (!imageUrl && !imageData) {
    return ApiError.badRequest('imageUrl or imageData is required');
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
    data: { jobId: job.id },
    message: 'Image analysis job queued',
  });
});

// GET /api/vision/analyze?jobId=123 - Check status of image analysis job
export const GET = withAuth(async (request) => {
  const searchParams = request.nextUrl.searchParams;
  const jobId = searchParams.get('jobId');

  if (!jobId) {
    return ApiError.badRequest('jobId is required');
  }

  const job = await visionQueue.getJob(jobId);

  if (!job) {
    return ApiError.notFound('Job');
  }

  const state = await job.getState();
  const progress = job.progress;
  const result = job.returnvalue;

  return NextResponse.json({
    data: {
      jobId: job.id,
      state,
      progress,
      result: state === 'completed' ? result : null,
    },
  });
});
