import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';

/**
 * GET /api/backup
 *
 * Download a full backup of user data as JSON
 * K3-001: Local backup - Full data backup to device
 */
export const GET = withAuth(async (request, { userId }) => {
  try {
    const factory = ServiceFactory.getInstance();
    const backupService = factory.getBackupService();

    // Create backup
    const backup = await backupService.createBackup(userId);

    // Generate filename with date
    const date = new Date().toISOString().split('T')[0];
    const filename = `possessions-backup-${date}.json`;

    // Convert to JSON string
    const jsonString = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });

    return new NextResponse(blob, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': jsonString.length.toString(),
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/backup',
      userAction: 'downloadBackup',
      userId,
    });
    return NextResponse.json({ error: 'Failed to create backup' }, { status: 500 });
  }
});
