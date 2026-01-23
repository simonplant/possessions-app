import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import { BackupData, RestoreOptions } from '@/services/backup';

/**
 * POST /api/restore
 *
 * Validate a backup file before restoring
 * K3-001: Local backup - Validate backup file
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  try {
    const factory = ServiceFactory.getInstance();
    const backupService = factory.getBackupService();

    // Parse the backup file content
    const body = await request.json();
    const { backup } = body as { backup: unknown };

    if (!backup) {
      return NextResponse.json({ error: 'No backup data provided' }, { status: 400 });
    }

    // Validate the backup structure
    const validation = backupService.validateBackup(backup);

    if (!validation.valid) {
      return NextResponse.json({
        data: {
          valid: false,
          errors: validation.errors,
        },
      });
    }

    // Return backup metadata for preview
    const backupData = backup as BackupData;
    return NextResponse.json({
      data: {
        valid: true,
        metadata: backupData.metadata,
        summary: {
          locations: backupData.locations?.length ?? 0,
          areas: backupData.areas?.length ?? 0,
          containers: backupData.containers?.length ?? 0,
          items: backupData.items?.length ?? 0,
          itemHistory: backupData.itemHistory?.length ?? 0,
          valuations: backupData.valuations?.length ?? 0,
          insurancePolicies: backupData.insurancePolicies?.length ?? 0,
          documents: backupData.documents?.length ?? 0,
          movingProjects: backupData.movingProjects?.length ?? 0,
        },
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/restore',
      userAction: 'validateBackup',
      userId,
    });
    return NextResponse.json({ error: 'Failed to validate backup' }, { status: 500 });
  }
});

/**
 * PUT /api/restore
 *
 * Execute restore from backup
 * K3-001: Local backup - Implement restore from backup file
 */
export const PUT = withAuth(async (request: NextRequest, { userId }) => {
  try {
    const factory = ServiceFactory.getInstance();
    const backupService = factory.getBackupService();

    const body = await request.json();
    const { backup, options } = body as {
      backup: BackupData;
      options: RestoreOptions;
    };

    if (!backup) {
      return NextResponse.json({ error: 'No backup data provided' }, { status: 400 });
    }

    // Validate backup first
    const validation = backupService.validateBackup(backup);
    if (!validation.valid) {
      return NextResponse.json({
        error: 'Invalid backup file',
        details: validation.errors,
      }, { status: 400 });
    }

    // Default restore options
    const restoreOptions: RestoreOptions = {
      mergeStrategy: options?.mergeStrategy ?? 'skip_existing',
      restoreHistory: options?.restoreHistory ?? true,
      restoreValuations: options?.restoreValuations ?? true,
      restoreInsurance: options?.restoreInsurance ?? true,
      restoreDocuments: options?.restoreDocuments ?? true,
      restoreMovingProjects: options?.restoreMovingProjects ?? true,
    };

    // Execute restore
    const result = await backupService.restoreFromBackup(
      userId,
      backup,
      restoreOptions
    );

    return NextResponse.json({ data: result });
  } catch (error) {
    logError(error, {
      route: '/api/restore',
      userAction: 'executeRestore',
      userId,
    });
    return NextResponse.json({ error: 'Failed to restore backup' }, { status: 500 });
  }
});
