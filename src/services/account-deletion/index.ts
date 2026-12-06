/**
 * Account Deletion Service
 *
 * K4-001: Account deletion - Delete all data
 *
 * Handles permanent deletion of user account and all associated data.
 * Designed for privacy compliance and data portability.
 */

import { Database } from '@/db/client';
import { logError } from '@/lib/error-logger';
import { users, itemFiles, captures } from '@/db/schema';
import { getStorageProvider } from '@/lib/storage';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';

/**
 * Result of account deletion
 */
export interface DeletionResult {
  success: boolean;
  deletedAt: Date;
  tablesCleared: string[];
  error?: string;
}

/**
 * Result of password verification
 */
export interface PasswordVerificationResult {
  success: boolean;
  error?: string;
}

/**
 * Account Deletion Service
 */
export class AccountDeletionService {
  constructor(private db: Database) {}

  /**
   * Verify user's password before deletion
   * Required for credentials-based accounts
   */
  async verifyPassword(userId: string, password: string): Promise<PasswordVerificationResult> {
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      return { success: false, error: 'User not found' };
    }

    // If user has no password (OAuth account), skip password verification
    if (!user.password) {
      return { success: true };
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return { success: false, error: 'Invalid password' };
    }

    return { success: true };
  }

  /**
   * Check if user uses OAuth (no password required for deletion)
   */
  async isOAuthUser(userId: string): Promise<boolean> {
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { password: true },
    });

    return !user?.password;
  }

  /**
   * Hard-deletes the user. Every user-owned table references users with ON DELETE CASCADE, so one
   * delete clears them all; stored file bytes are removed afterwards.
   */
  async deleteAllUserData(userId: string): Promise<DeletionResult> {
    try {
      const user = await this.db.query.users.findFirst({
        where: eq(users.id, userId),
      });

      if (!user) {
        return {
          success: false,
          deletedAt: new Date(),
          tablesCleared: [],
          error: 'User not found',
        };
      }

      const files = [
        ...(await this.db
          .select({ storageKey: itemFiles.storageKey, thumbnailKey: itemFiles.thumbnailKey })
          .from(itemFiles)
          .where(eq(itemFiles.userId, userId))),
        ...(await this.db
          .select({ storageKey: captures.storageKey, thumbnailKey: captures.thumbnailKey })
          .from(captures)
          .where(eq(captures.userId, userId))),
      ];

      await this.db.delete(users).where(eq(users.id, userId));
      await this.deleteStoredFiles(userId, files);

      return { success: true, deletedAt: new Date(), tablesCleared: [...CASCADED_TABLES] };
    } catch (error) {
      logError(error, {
        componentName: 'AccountDeletionService',
        userId,
        userAction: 'deleteAllUserData',
      });
      return {
        success: false,
        deletedAt: new Date(),
        tablesCleared: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /** The rows are gone already; a byte that fails to delete is logged, not retried. */
  private async deleteStoredFiles(
    userId: string,
    files: { storageKey: string; thumbnailKey: string | null }[]
  ) {
    if (files.length === 0) return;
    const storage = await getStorageProvider();
    const keys = files.flatMap((f) =>
      f.thumbnailKey ? [f.storageKey, f.thumbnailKey] : [f.storageKey]
    );
    const results = await Promise.allSettled(keys.map((key) => storage.delete(key)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) {
      logError(new Error(`${failed} stored files not deleted`), {
        componentName: 'AccountDeletionService',
        userId,
        userAction: 'deleteStoredFiles',
      });
    }
  }
}

/** Tables cleared by the cascade on users.id. */
const CASCADED_TABLES = [
  'users',
  'accounts',
  'sessions',
  'api_keys',
  'oauth_grants',
  'oauth_codes',
  'oauth_access_tokens',
  'oauth_refresh_tokens',
  'locations',
  'areas',
  'containers',
  'items',
  'item_files',
  'changes',
  'change_rows',
  'view_links',
  'capture_links',
  'captures',
] as const;
