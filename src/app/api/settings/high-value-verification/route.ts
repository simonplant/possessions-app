import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { HighValueVerificationService } from '@/services/high-value-verification';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const highValueVerificationService = new HighValueVerificationService(db);

/**
 * GET /api/settings/high-value-verification
 *
 * Get user's high-value verification settings.
 */
export const GET = withAuth(async (_request, { userId }) => {
  const settings = await highValueVerificationService.getSettings(userId);

  return NextResponse.json({ data: settings });
});

/**
 * PUT /api/settings/high-value-verification
 *
 * Update user's high-value verification settings.
 * Body: { threshold?: number, maxPromptsPerWeek?: number }
 */
export const PUT = withAuth(async (request, { userId }) => {
  try {
    const body = await request.json();
    const { threshold, maxPromptsPerWeek } = body;

    // Validate threshold (must be positive number)
    if (threshold !== undefined) {
      if (typeof threshold !== 'number' || threshold < 0) {
        return NextResponse.json({ error: 'Invalid threshold value' }, { status: 400 });
      }
    }

    // Validate maxPromptsPerWeek (must be between 1 and 10)
    if (maxPromptsPerWeek !== undefined) {
      if (
        typeof maxPromptsPerWeek !== 'number' ||
        maxPromptsPerWeek < 1 ||
        maxPromptsPerWeek > 10
      ) {
        return NextResponse.json(
          { error: 'maxPromptsPerWeek must be between 1 and 10' },
          { status: 400 }
        );
      }
    }

    const settings = await highValueVerificationService.updateSettings(userId, {
      threshold,
      maxPromptsPerWeek,
    });

    return NextResponse.json({ data: settings });
  } catch (error) {
    logError(error, {
      route: '/api/settings/high-value-verification',
      userAction: 'updateSettings',
      userId,
    });
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
});
