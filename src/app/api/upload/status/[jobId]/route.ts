import { NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api';
import { photoQueue } from '@/lib/queue/queues';

/**
 * GET /api/upload/status/[jobId] - Check photo upload job status
 *
 * Returns the current status and result of a background photo upload job.
 */
export const GET = withAuth<{ jobId: string }>(async (request, context, params) => {
  const jobId = params?.jobId;

  if (!jobId) {
    return ApiError.badRequest('Job ID is required');
  }

  const job = await photoQueue.getJob(jobId);

  if (!job) {
    return NextResponse.json(
      { error: 'Job not found', code: 'JOB_NOT_FOUND' },
      { status: 404 }
    );
  }

  // Get job state
  const state = await job.getState();
  const progress = job.progress;

  // Build response based on state
  const response: {
    jobId: string;
    status: string;
    progress: number | object | string | boolean;
    result?: unknown;
    error?: string;
    failedReason?: string;
    attempts?: number;
    maxAttempts?: number;
  } = {
    jobId,
    status: state,
    progress,
  };

  if (state === 'completed') {
    response.result = job.returnvalue;
  } else if (state === 'failed') {
    response.error = job.failedReason || 'Unknown error';
    response.failedReason = job.failedReason || undefined;
    response.attempts = job.attemptsMade;
    response.maxAttempts = job.opts?.attempts || 5;
  } else if (state === 'active') {
    response.attempts = job.attemptsMade;
  }

  return NextResponse.json(response);
});
