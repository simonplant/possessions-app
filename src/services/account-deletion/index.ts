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
import { users, locations, areas, containers } from '@/db/schema';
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
   * Delete all user data from the database
   *
   * Deletion order matters due to foreign key relationships:
   * 1. Delete tables without cascade (containers, areas, locations)
   * 2. Delete user (cascades to items, accounts, sessions, search_index, undo_operations)
   *
   * Note: Many tables have ON DELETE CASCADE, so they'll be automatically deleted when user is deleted
   */
  async deleteAllUserData(userId: string): Promise<DeletionResult> {
    const tablesCleared: string[] = [];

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

      // 6. Delete containers (references user, no cascade)
      await this.db.delete(containers).where(eq(containers.userId, userId));
      tablesCleared.push('containers');

      // 7. Delete areas (references locations, cascade)
      // Will be handled by location deletion cascade

      // 8. Delete locations (references user, no cascade)
      // First get location IDs to delete areas
      const userLocations = await this.db.query.locations.findMany({
        where: eq(locations.userId, userId),
        columns: { id: true },
      });

      for (const location of userLocations) {
        await this.db.delete(areas).where(eq(areas.locationId, location.id));
      }
      tablesCleared.push('areas');

      await this.db.delete(locations).where(eq(locations.userId, userId));
      tablesCleared.push('locations');

      // 9. Delete user (cascades to: items, accounts, sessions, search_index, undo_operations)
      // The following are deleted by cascade:
      // - items (ON DELETE CASCADE) → item_history, documents (cascade on items)
      // - api_keys, OAuth clients/consents/tokens (ON DELETE CASCADE)
      // - accounts (ON DELETE CASCADE)
      // - sessions (ON DELETE CASCADE)
      // - search_index (ON DELETE CASCADE)
      // - undo_operations (ON DELETE CASCADE)
      await this.db.delete(users).where(eq(users.id, userId));
      tablesCleared.push('items', 'item_history', 'documents', 'api_keys');
      tablesCleared.push('accounts', 'sessions', 'search_index', 'undo_operations');
      tablesCleared.push('users');

      // Audit log for account deletion (intentionally kept for compliance)
      // In production, this would go to a secure audit log system

      return {
        success: true,
        deletedAt: new Date(),
        tablesCleared,
      };
    } catch (error) {
      logError(error, {
        componentName: 'AccountDeletionService',
        userId,
        userAction: 'deleteAllUserData',
      });
      return {
        success: false,
        deletedAt: new Date(),
        tablesCleared,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}
