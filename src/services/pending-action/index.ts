import { eq, and, lt, desc, gt } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  pendingActions,
  PendingActionType,
  PendingActionStatus,
  AddItemActionData,
  MoveItemActionData,
} from '@/db/schema/pending-actions';
import { items, ItemState } from '@/db/schema/items';
import { HistoryService } from '@/services/history';
import { logError } from '@/lib/error-logger';

// Type for full pending action record
export type PendingAction = typeof pendingActions.$inferSelect;

// Type for creating a pending action
export interface CreatePendingAction {
  userId: string;
  actionType: PendingActionType;
  data: AddItemActionData | MoveItemActionData;
  agentMessage?: string;
  agentSessionId?: string;
}

// Confirmation result
export interface ConfirmResult {
  success: boolean;
  error?: string;
  resultResourceId?: string;
}

/**
 * PendingActionService (INT-004)
 *
 * Manages agent-requested modifications that require user confirmation.
 * Actions expire after 24 hours if not confirmed or rejected.
 *
 * Supported action types:
 * - ADD_ITEM: Agent wants to add a new item
 * - MOVE_ITEM: Agent wants to move an item to a new location
 */
export class PendingActionService {
  private static readonly EXPIRATION_HOURS = 24;
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Create a new pending action
   */
  async create(action: CreatePendingAction): Promise<PendingAction> {
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + PendingActionService.EXPIRATION_HOURS);

    const [pendingAction] = await this.db
      .insert(pendingActions)
      .values({
        userId: action.userId,
        actionType: action.actionType,
        data: action.data,
        agentMessage: action.agentMessage,
        agentSessionId: action.agentSessionId,
        expiresAt,
      })
      .returning();

    return pendingAction;
  }

  /**
   * Get a pending action by ID
   */
  async get(actionId: string): Promise<PendingAction | null> {
    const result = await this.db
      .select()
      .from(pendingActions)
      .where(eq(pendingActions.id, actionId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Get all pending actions for a user (not expired, not confirmed/rejected)
   */
  async getPending(userId: string): Promise<PendingAction[]> {
    const now = new Date();
    return this.db
      .select()
      .from(pendingActions)
      .where(
        and(
          eq(pendingActions.userId, userId),
          eq(pendingActions.status, PendingActionStatus.PENDING),
          gt(pendingActions.expiresAt, now)
        )
      )
      .orderBy(desc(pendingActions.createdAt));
  }

  /**
   * Get count of pending actions for a user
   */
  async getPendingCount(userId: string): Promise<number> {
    const now = new Date();
    const result = await this.db
      .select({ id: pendingActions.id })
      .from(pendingActions)
      .where(
        and(
          eq(pendingActions.userId, userId),
          eq(pendingActions.status, PendingActionStatus.PENDING),
          gt(pendingActions.expiresAt, now)
        )
      );
    return result.length;
  }

  /**
   * Get all actions for a user (including confirmed/rejected/expired)
   */
  async getAll(userId: string, limit = 50): Promise<PendingAction[]> {
    return this.db
      .select()
      .from(pendingActions)
      .where(eq(pendingActions.userId, userId))
      .orderBy(desc(pendingActions.createdAt))
      .limit(limit);
  }

  /**
   * Confirm a pending action and execute it
   */
  async confirm(
    actionId: string,
    userId: string,
    userFeedback?: string
  ): Promise<ConfirmResult> {
    const action = await this.get(actionId);

    if (!action) {
      return { success: false, error: 'Action not found' };
    }

    // Verify ownership
    if (action.userId !== userId) {
      return { success: false, error: 'Action not found' };
    }

    // Check if already processed
    if (action.status !== PendingActionStatus.PENDING) {
      return { success: false, error: `Action already ${action.status.toLowerCase()}` };
    }

    // Check if expired
    if (new Date() > action.expiresAt) {
      // Mark as expired
      await this.db
        .update(pendingActions)
        .set({ status: PendingActionStatus.EXPIRED })
        .where(eq(pendingActions.id, actionId));
      return { success: false, error: 'Action has expired' };
    }

    // Execute the action
    let resultResourceId: string | undefined;
    try {
      resultResourceId = await this.executeAction(action);
    } catch (error) {
      logError(error, {
        componentName: 'PendingActionService',
        userAction: 'confirm',
        userId,
        metadata: { actionId, actionType: action.actionType },
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to execute action',
      };
    }

    // Update status to confirmed
    const now = new Date();
    await this.db
      .update(pendingActions)
      .set({
        status: PendingActionStatus.CONFIRMED,
        userFeedback,
        resultResourceId,
        confirmedAt: now,
        executedAt: now,
      })
      .where(eq(pendingActions.id, actionId));

    return { success: true, resultResourceId };
  }

  /**
   * Reject a pending action
   */
  async reject(
    actionId: string,
    userId: string,
    userFeedback?: string
  ): Promise<{ success: boolean; error?: string }> {
    const action = await this.get(actionId);

    if (!action) {
      return { success: false, error: 'Action not found' };
    }

    // Verify ownership
    if (action.userId !== userId) {
      return { success: false, error: 'Action not found' };
    }

    // Check if already processed
    if (action.status !== PendingActionStatus.PENDING) {
      return { success: false, error: `Action already ${action.status.toLowerCase()}` };
    }

    // Update status to rejected
    await this.db
      .update(pendingActions)
      .set({
        status: PendingActionStatus.REJECTED,
        userFeedback,
        rejectedAt: new Date(),
      })
      .where(eq(pendingActions.id, actionId));

    return { success: true };
  }

  /**
   * Expire all past-due pending actions
   * Should be called periodically (e.g., via cron or on each request)
   */
  async expirePendingActions(): Promise<number> {
    const now = new Date();

    const result = await this.db
      .update(pendingActions)
      .set({ status: PendingActionStatus.EXPIRED })
      .where(
        and(
          eq(pendingActions.status, PendingActionStatus.PENDING),
          lt(pendingActions.expiresAt, now)
        )
      )
      .returning({ id: pendingActions.id });

    return result.length;
  }

  /**
   * Execute the action based on its type
   */
  private async executeAction(action: PendingAction): Promise<string | undefined> {
    switch (action.actionType) {
      case PendingActionType.ADD_ITEM:
        return this.executeAddItem(action);
      case PendingActionType.MOVE_ITEM:
        return this.executeMoveItem(action);
      default:
        throw new Error(`Unknown action type: ${action.actionType}`);
    }
  }

  /**
   * Execute ADD_ITEM action - create a new item
   */
  private async executeAddItem(action: PendingAction): Promise<string> {
    const data = action.data as AddItemActionData;

    const [item] = await this.db
      .insert(items)
      .values({
        userId: action.userId,
        name: data.name,
        category: data.category,
        description: data.description,
        currentBuildingId: data.buildingId,
        currentLocationId: data.locationId,
        currentContainerId: data.containerId,
        notes: data.notes,
        state: ItemState.ACTIVE,
      })
      .returning();

    // Record history event
    await this.historyService.recordCreated({
      itemId: item.id,
      actorId: action.userId,
    });

    return item.id;
  }

  /**
   * Execute MOVE_ITEM action - move an item to a new location
   */
  private async executeMoveItem(action: PendingAction): Promise<string> {
    const data = action.data as MoveItemActionData;

    // Update the item's location
    await this.db
      .update(items)
      .set({
        currentBuildingId: data.toBuildingId,
        currentLocationId: data.toLocationId || null,
        currentContainerId: data.toContainerId || null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(items.id, data.itemId), eq(items.userId, action.userId))
      );

    // Record history event
    await this.historyService.recordMoved({
      itemId: data.itemId,
      actorId: action.userId,
      toBuildingId: data.toBuildingId,
      toLocationId: data.toLocationId,
      toContainerId: data.toContainerId,
      notes: `Moved via agent action: ${action.agentMessage || 'No message'}`,
    });

    return data.itemId;
  }

  /**
   * Delete old expired/processed actions (for cleanup)
   * Keeps actions for 30 days after processing
   */
  async cleanup(daysToKeep = 30): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysToKeep);

    const result = await this.db
      .delete(pendingActions)
      .where(lt(pendingActions.createdAt, cutoff))
      .returning({ id: pendingActions.id });

    return result.length;
  }
}
