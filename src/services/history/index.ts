import { eq, desc, and } from 'drizzle-orm';
import {
  itemHistory,
  CreateHistoryEvent,
  ItemEventType,
  ItemHistory,
} from '@/db/schema/item-history';
import type { Database } from '@/db/client';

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
  constructor(private db: Database) {}

  /**
   * Record a new item event (IMMUTABLE - creates new record only)
   *
   * PRD mandated: All state changes must create history events
   */
  async recordEvent(event: CreateHistoryEvent): Promise<ItemHistory> {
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
  async getItemHistory(itemId: string): Promise<ItemHistory[]> {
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
  async getLastEvent(itemId: string): Promise<ItemHistory | null> {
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
  async getEventsByType(itemId: string, eventType: ItemEventType): Promise<ItemHistory[]> {
    return this.db
      .select()
      .from(itemHistory)
      .where(and(eq(itemHistory.itemId, itemId), eq(itemHistory.eventType, eventType)))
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
  }): Promise<ItemHistory> {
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
  }): Promise<ItemHistory> {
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
  }): Promise<ItemHistory> {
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
  }): Promise<ItemHistory> {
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
  }): Promise<ItemHistory> {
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
    previousState: string;
    loanedTo: string;
    expectedReturnDate?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'loaned',
      actorId: params.actorId,
      previousState: params.previousState,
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
  }): Promise<ItemHistory> {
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
   * Helper: Record item listed for sale
   */
  async recordListed(params: {
    itemId: string;
    actorId?: string;
    previousState: string;
    platform: string;
    price: number;
    listingUrl?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'listed',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: 'LISTED',
      metadata: {
        platform: params.platform,
        askingPrice: params.price,
        listingUrl: params.listingUrl,
      },
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item sold
   */
  async recordSold(params: {
    itemId: string;
    actorId?: string;
    soldPrice: number;
    platform?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'sold',
      actorId: params.actorId,
      previousState: 'LISTED',
      newState: 'SOLD',
      metadata: {
        soldPrice: params.soldPrice,
        platform: params.platform,
      },
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item unlisted (removed from sale)
   */
  async recordUnlisted(params: {
    itemId: string;
    actorId?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'unlisted',
      actorId: params.actorId,
      previousState: 'LISTED',
      newState: 'ACTIVE',
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item donated
   */
  async recordDonated(params: {
    itemId: string;
    actorId?: string;
    previousState: string;
    recipient?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'donated',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: 'DONATED',
      metadata: params.recipient ? { recipient: params.recipient } : undefined,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item disposed/discarded
   */
  async recordDisposed(params: {
    itemId: string;
    actorId?: string;
    previousState: string;
    reason?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'disposed',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: 'DISPOSED',
      metadata: params.reason ? { reason: params.reason } : undefined,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item verified during audit
   */
  async recordVerified(params: {
    itemId: string;
    actorId?: string;
    status?: 'confirmed' | 'moved' | 'not_found' | 'details_wrong';
    propertyId?: string;
    locationId?: string;
    containerId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'verified',
      actorId: params.actorId,
      toPropertyId: params.propertyId,
      toLocationId: params.locationId,
      toContainerId: params.containerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
      metadata: params.status ? { verificationStatus: params.status } : undefined,
      notes: params.notes,
    });
  }
}
