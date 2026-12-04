/**
 * Account Deletion Service
 *
 * K4-001: Account deletion - Delete all data
 *
 * Handles permanent deletion of user account and all associated data.
 * Designed for privacy compliance and data portability.
 */

import { Database } from '@/db/client';
import { logError, logWarning } from '@/lib/error-logger';
import {
  users,
  locations,
  areas,
  containers,
  movingProjects,
  movingTasks,
  insurancePolicies,
  itemInsurance,
} from '@/db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import Stripe from 'stripe';

/**
 * Result of account deletion
 */
export interface DeletionResult {
  success: boolean;
  deletedAt: Date;
  tablesCleared: string[];
  stripeCustomerDeleted: boolean;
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
  private stripe: Stripe | null = null;

  constructor(private db: Database) {
    // Initialize Stripe if API key is available
    if (process.env.STRIPE_SECRET_KEY) {
      this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
        apiVersion: '2026-11-18.endive',
      });
    }
  }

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
   * 1. Cancel Stripe subscription if exists
   * 2. Delete tables without cascade (containers, buildings, insurance_policies, moving_projects)
   * 3. Delete user (cascades to items, projects, accounts, sessions, search_index, undo_operations)
   *
   * Note: Many tables have ON DELETE CASCADE, so they'll be automatically deleted when user is deleted
   */
  async deleteAllUserData(userId: string): Promise<DeletionResult> {
    const tablesCleared: string[] = [];
    let stripeCustomerDeleted = false;

    try {
      // Get user info for Stripe cleanup
      const user = await this.db.query.users.findFirst({
        where: eq(users.id, userId),
      });

      if (!user) {
        return {
          success: false,
          deletedAt: new Date(),
          tablesCleared: [],
          stripeCustomerDeleted: false,
          error: 'User not found',
        };
      }

      // 1. Cancel Stripe subscription and delete customer if exists
      if (this.stripe && user.stripeCustomerId) {
        try {
          // Cancel subscription immediately (not at period end)
          if (user.stripeSubscriptionId) {
            await this.stripe.subscriptions.cancel(user.stripeSubscriptionId);
          }

          // Delete Stripe customer (removes all payment methods, subscriptions, invoices)
          await this.stripe.customers.del(user.stripeCustomerId);
          stripeCustomerDeleted = true;
          tablesCleared.push('stripe_customer');
        } catch (stripeError) {
          // Log but don't fail - Stripe data can be cleaned up later
          logWarning('Stripe cleanup failed during account deletion', {
            componentName: 'AccountDeletionService',
            userId,
            metadata: { error: String(stripeError) },
          });
        }
      }

      // 2. Delete moving tasks (references moving_projects, no cascade)
      await this.db
        .delete(movingTasks)
        .where(
          eq(
            movingTasks.projectId,
            this.db
              .select({ id: movingProjects.id })
              .from(movingProjects)
              .where(eq(movingProjects.userId, userId))
          )
        );
      tablesCleared.push('moving_tasks');

      // 3. Delete moving projects (references user, no cascade)
      await this.db.delete(movingProjects).where(eq(movingProjects.userId, userId));
      tablesCleared.push('moving_projects');

      // 4. Delete item_insurance (references insurance_policies, cascade on item)
      await this.db
        .delete(itemInsurance)
        .where(
          eq(
            itemInsurance.policyId,
            this.db
              .select({ id: insurancePolicies.id })
              .from(insurancePolicies)
              .where(eq(insurancePolicies.userId, userId))
          )
        );
      tablesCleared.push('item_insurance');

      // 5. Delete insurance policies (references user, no cascade)
      await this.db.delete(insurancePolicies).where(eq(insurancePolicies.userId, userId));
      tablesCleared.push('insurance_policies');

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

      // 9. Delete user (cascades to: items, projects, accounts, sessions, search_index, undo_operations)
      // The following are deleted by cascade:
      // - items (ON DELETE CASCADE) → item_history, valuations, project_items (all cascade on items)
      // - projects (ON DELETE CASCADE) → project_items (cascade on projects)
      // - accounts (ON DELETE CASCADE)
      // - sessions (ON DELETE CASCADE)
      // - search_index (ON DELETE CASCADE)
      // - undo_operations (ON DELETE CASCADE)
      await this.db.delete(users).where(eq(users.id, userId));
      tablesCleared.push('items', 'item_history', 'valuations', 'projects', 'project_items');
      tablesCleared.push('accounts', 'sessions', 'search_index', 'undo_operations');
      tablesCleared.push('users');

      // Audit log for account deletion (intentionally kept for compliance)
      // In production, this would go to a secure audit log system

      return {
        success: true,
        deletedAt: new Date(),
        tablesCleared,
        stripeCustomerDeleted,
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
        stripeCustomerDeleted,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}
