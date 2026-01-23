import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';

/**
 * GET /api/backup/estimate
 *
 * Get an estimate of backup size and item counts
 * K3-001: Local backup - Show backup size and date
 */
export const GET = withAuth(async (request, { userId }) => {
  try {
    const factory = ServiceFactory.getInstance();
    const backupService = factory.getBackupService();

    const estimate = await backupService.getBackupEstimate(userId);

    return NextResponse.json({ data: estimate });
  } catch (error) {
    logError(error, {
      route: '/api/backup/estimate',
      userAction: 'getBackupEstimate',
      userId,
    });
    return NextResponse.json({ error: 'Failed to estimate backup size' }, { status: 500 });
  }
});
