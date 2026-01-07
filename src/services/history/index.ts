import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, desc } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { itemHistory, CreateHistoryEvent, ItemEventType } from '@/db/schema/item-history';

/**
 * HistoryService
 *
 * Manages immutable event logging for items.
 * PRD Requirement: "Truth Over Time" - all item changes must be logged with evidence.
 *
 * Key Principles:
 * - APPEND-ONLY: Events are never updated or deleted
 * - EVIDENCE-FIRST: Every event should include photo evidence when possible
 * - ACTOR TRACKING: Always record who/what triggered the event
 * - COMPLETE CONTEXT: Log both "from" and "to" states for all transitions
 */
export class HistoryService {
  constructor(private db: NodePgDatabase<typeof schema>) {}

  /**
   * Record a new item event (IMMUTABLE - creates new record only)
   *
   * PRD mandated: All state changes must create history events
   */
  async recordEvent(event: CreateHistoryEvent): Promise<typeof schema.ItemHistory> {
    const [historyEvent] = await this.db
      .insert(itemHistory)
      .values({
        itemId: event.itemId,
        eventType: event.eventType,
        actorId: event.actorId,
        actorType: event.actorType || 'user',
        previousState: event.previousState,
        newState: event.newState,
        fromPropertyId: event.fromPropertyId,
        fromLocationId: event.fromLocationId,
        fromContainerId: event.fromContainerId,
        toPropertyId: event.toPropertyId,
        toLocationId: event.toLocationId,
        toContainerId: event.toContainerId,
        evidencePhotoUrl: event.evidencePhotoUrl,
        metadata: event.metadata || {},
        notes: event.notes,
      })
      .returning();

    return historyEvent;
  }

  /**
   * Get complete history timeline for an item
   *
   * Returns events in reverse chronological order (most recent first)
   * PRD: "Where was this last known to be?" - this provides the answer
   */
  async getItemHistory(itemId: string): Promise<typeof schema.ItemHistory[]> {
    return this.db
      .select()
      .from(itemHistory)
      .where(eq(itemHistory.itemId, itemId))
      .orderBy(desc(itemHistory.createdAt));
  }

  /**
   * Get the most recent event for an item
   *
   * Useful for quick "last known state" queries
   */
  async getLastEvent(itemId: string): Promise<typeof schema.ItemHistory | null> {
    const events = await this.db
      .select()
      .from(itemHistory)
      .where(eq(itemHistory.itemId, itemId))
      .orderBy(desc(itemHistory.createdAt))
      .limit(1);

    return events[0] || null;
  }

  /**
   * Get events of a specific type for an item
   *
   * Example: Get all "moved" events to see movement history
   */
  async getEventsByType(
    itemId: string,
    eventType: ItemEventType
  ): Promise<typeof schema.ItemHistory[]> {
    return this.db
      .select()
      .from(itemHistory)
      .where(eq(itemHistory.itemId, itemId))
      .where(eq(itemHistory.eventType, eventType))
      .orderBy(desc(itemHistory.createdAt));
  }

  /**
   * Helper: Record item creation event
   */
  async recordCreated(params: {
    itemId: string;
    actorId?: string;
    propertyId?: string;
    locationId?: string;
    containerId?: string;
    state?: string;
    evidencePhotoUrl?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'created',
      actorId: params.actorId,
      newState: params.state,
      toPropertyId: params.propertyId,
      toLocationId: params.locationId,
      toContainerId: params.containerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
    });
  }

  /**
   * Helper: Record item moved event
   */
  async recordMoved(params: {
    itemId: string;
    actorId?: string;
    fromPropertyId?: string;
    fromLocationId?: string;
    fromContainerId?: string;
    toPropertyId?: string;
    toLocationId?: string;
    toContainerId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'moved',
      actorId: params.actorId,
      fromPropertyId: params.fromPropertyId,
      fromLocationId: params.fromLocationId,
      fromContainerId: params.fromContainerId,
      toPropertyId: params.toPropertyId,
      toLocationId: params.toLocationId,
      toContainerId: params.toContainerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record state change event
   */
  async recordStateChanged(params: {
    itemId: string;
    actorId?: string;
    previousState: string;
    newState: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'state_changed',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: params.newState,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item packed into container
   */
  async recordPacked(params: {
    itemId: string;
    actorId?: string;
    containerId: string;
    previousState?: string;
    evidencePhotoUrl?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'packed',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: 'PACKED',
      toContainerId: params.containerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
    });
  }

  /**
   * Helper: Record item unpacked from container
   */
  async recordUnpacked(params: {
    itemId: string;
    actorId?: string;
    containerId: string;
    toPropertyId?: string;
    toLocationId?: string;
    evidencePhotoUrl?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'unpacked',
      actorId: params.actorId,
      previousState: 'PACKED',
      newState: 'ACTIVE',
      fromContainerId: params.containerId,
      toPropertyId: params.toPropertyId,
      toLocationId: params.toLocationId,
      evidencePhotoUrl: params.evidencePhotoUrl,
    });
  }

  /**
   * Helper: Record item loaned to someone
   */
  async recordLoaned(params: {
    itemId: string;
    actorId?: string;
    loanedTo: string;
    expectedReturnDate?: string;
    notes?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'loaned',
      actorId: params.actorId,
      previousState: 'ACTIVE',
      newState: 'LOANED',
      metadata: {
        loanedTo: params.loanedTo,
        expectedReturnDate: params.expectedReturnDate,
      },
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item returned from loan
   */
  async recordReturned(params: {
    itemId: string;
    actorId?: string;
    propertyId?: string;
    locationId?: string;
    notes?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'returned',
      actorId: params.actorId,
      previousState: 'LOANED',
      newState: 'ACTIVE',
      toPropertyId: params.propertyId,
      toLocationId: params.locationId,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item verified during audit
   */
  async recordVerified(params: {
    itemId: string;
    actorId?: string;
    propertyId?: string;
    locationId?: string;
    containerId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<typeof schema.ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'verified',
      actorId: params.actorId,
      toPropertyId: params.propertyId,
      toLocationId: params.locationId,
      toContainerId: params.containerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });
  }
}
