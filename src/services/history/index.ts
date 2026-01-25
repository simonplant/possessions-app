import { eq, desc, and, or, count, SQL } from 'drizzle-orm';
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
        fromLocationId: event.fromLocationId,
        fromAreaId: event.fromAreaId,
        fromContainerId: event.fromContainerId,
        toLocationId: event.toLocationId,
        toAreaId: event.toAreaId,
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
   * Get paginated history timeline for an item with optional event type filtering
   *
   * Returns events in reverse chronological order with pagination metadata.
   * Supports filtering by specific event types for focused timeline views.
   */
  async getItemHistoryPaginated(
    itemId: string,
    options: {
      limit?: number;
      offset?: number;
      eventTypes?: ItemEventType[];
    } = {}
  ): Promise<{
    events: ItemHistory[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  }> {
    const { limit = 20, offset = 0, eventTypes } = options;

    // Build where conditions
    const conditions: SQL[] = [eq(itemHistory.itemId, itemId)];
    if (eventTypes && eventTypes.length > 0) {
      // Create OR condition for multiple event types
      const eventTypeConditions = eventTypes.map((et) => eq(itemHistory.eventType, et));
      if (eventTypeConditions.length === 1) {
        conditions.push(eventTypeConditions[0]);
      } else {
        conditions.push(or(...eventTypeConditions)!);
      }
    }

    const whereClause = and(...conditions);

    // Get total count
    const [countResult] = await this.db
      .select({ count: count() })
      .from(itemHistory)
      .where(whereClause);
    const total = Number(countResult?.count || 0);

    // Get paginated events
    const events = await this.db
      .select()
      .from(itemHistory)
      .where(whereClause)
      .orderBy(desc(itemHistory.createdAt))
      .limit(limit)
      .offset(offset);

    return {
      events,
      total,
      limit,
      offset,
      hasMore: offset + events.length < total,
    };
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
    locationId?: string;
    areaId?: string;
    containerId?: string;
    state?: string;
    evidencePhotoUrl?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'created',
      actorId: params.actorId,
      newState: params.state,
      toLocationId: params.locationId,
      toAreaId: params.areaId,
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
    fromLocationId?: string;
    fromAreaId?: string;
    fromContainerId?: string;
    toLocationId?: string;
    toAreaId?: string;
    toContainerId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'moved',
      actorId: params.actorId,
      fromLocationId: params.fromLocationId,
      fromAreaId: params.fromAreaId,
      fromContainerId: params.fromContainerId,
      toLocationId: params.toLocationId,
      toAreaId: params.toAreaId,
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
    toLocationId?: string;
    toAreaId?: string;
    evidencePhotoUrl?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'unpacked',
      actorId: params.actorId,
      previousState: 'PACKED',
      newState: 'ACTIVE',
      fromContainerId: params.containerId,
      toLocationId: params.toLocationId,
      toAreaId: params.toAreaId,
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
    locationId?: string;
    areaId?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'returned',
      actorId: params.actorId,
      previousState: 'LOANED',
      newState: 'ACTIVE',
      toLocationId: params.locationId,
      toAreaId: params.areaId,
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
    locationId?: string;
    areaId?: string;
    containerId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'verified',
      actorId: params.actorId,
      toLocationId: params.locationId,
      toAreaId: params.areaId,
      toContainerId: params.containerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
      metadata: params.status ? { verificationStatus: params.status } : undefined,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item condition updated (C4-001)
   */
  async recordConditionUpdated(params: {
    itemId: string;
    actorId?: string;
    previousCondition?: string;
    newCondition: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'condition_updated',
      actorId: params.actorId,
      previousState: params.previousCondition,
      newState: params.newCondition,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item shared (D5-001)
   */
  async recordShared(params: {
    itemId: string;
    actorId?: string;
    shareId: string;
    purpose?: string;
    recipientEmail?: string;
    expiresAt: Date;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'shared',
      actorId: params.actorId,
      metadata: {
        shareId: params.shareId,
        purpose: params.purpose,
        recipientEmail: params.recipientEmail,
        expiresAt: params.expiresAt.toISOString(),
      },
      notes: params.notes,
    });
  }

  /**
   * Helper: Record item traded in for value (SELL-INT-007)
   */
  async recordTradedIn(params: {
    itemId: string;
    actorId?: string;
    previousState: string;
    provider: string;
    offerValue: number;
    actualValueReceived?: number;
    deviceType?: string;
    deviceModel?: string;
    tradeInMethod?: string;
    notes?: string;
  }): Promise<ItemHistory> {
    return this.recordEvent({
      itemId: params.itemId,
      eventType: 'traded_in',
      actorId: params.actorId,
      previousState: params.previousState,
      newState: 'DISPOSED',
      metadata: {
        provider: params.provider,
        offerValue: params.offerValue,
        actualValueReceived: params.actualValueReceived ?? params.offerValue,
        deviceType: params.deviceType,
        deviceModel: params.deviceModel,
        tradeInMethod: params.tradeInMethod,
      },
      notes: params.notes,
    });
  }

  /**
   * Get location journey for an item (DATA-007)
   *
   * Extracts location changes from history events and builds a journey timeline
   * showing where the item has been stored and for how long.
   *
   * Relevant event types: CREATED, MOVED, UNPACKED, VERIFIED
   */
  async getLocationJourney(itemId: string): Promise<LocationJourneyEntry[]> {
    // Query history events with location data, in chronological order
    const events = await this.db.query.itemHistory.findMany({
      where: eq(itemHistory.itemId, itemId),
      with: {
        toLocation: true,
        toArea: true,
        toContainer: true,
        fromLocation: true,
        fromArea: true,
        fromContainer: true,
      },
      orderBy: [itemHistory.createdAt],
    });

    // Filter to location-relevant events
    const locationEventTypes = new Set(['created', 'moved', 'unpacked', 'verified', 'returned']);
    const locationEvents = events.filter(
      (e) =>
        locationEventTypes.has(e.eventType) &&
        (e.toLocationId || e.toAreaId || e.toContainerId)
    );

    if (locationEvents.length === 0) {
      return [];
    }

    const journey: LocationJourneyEntry[] = [];
    let currentEntry: LocationJourneyEntry | null = null;

    for (let i = 0; i < locationEvents.length; i++) {
      const event = locationEvents[i];
      const nextEvent = locationEvents[i + 1];

      // Build location key to detect changes
      const locationKey = buildLocationKey(
        event.toLocationId,
        event.toAreaId,
        event.toContainerId
      );

      // Build current entry location info
      const locationInfo = buildLocationInfo(event);

      if (!currentEntry || buildLocationKey(
        currentEntry.locationId,
        currentEntry.areaId,
        currentEntry.containerId
      ) !== locationKey) {
        // Close previous entry
        if (currentEntry) {
          currentEntry.departedAt = new Date(event.createdAt).toISOString();
          currentEntry.durationMs = calculateDuration(currentEntry.arrivedAt, currentEntry.departedAt);
          journey.push(currentEntry);
        }

        // Start new entry
        currentEntry = {
          locationId: event.toLocationId,
          locationName: locationInfo.locationName,
          areaId: event.toAreaId,
          areaName: locationInfo.areaName,
          containerId: event.toContainerId,
          containerName: locationInfo.containerName,
          arrivedAt: new Date(event.createdAt).toISOString(),
          departedAt: null,
          durationMs: null,
          isCurrent: false,
          arrivalEventType: event.eventType,
          verifications: [],
        };
      }

      // Track verification events at this location
      if (event.eventType === 'verified' && currentEntry) {
        currentEntry.verifications.push({
          verifiedAt: new Date(event.createdAt).toISOString(),
          status: (event.metadata as Record<string, unknown>)?.verificationStatus as string | undefined,
          evidencePhotoUrl: event.evidencePhotoUrl,
          notes: event.notes,
        });
      }

      // If this is the last event, mark as current
      if (!nextEvent && currentEntry) {
        currentEntry.isCurrent = true;
        currentEntry.durationMs = calculateDuration(currentEntry.arrivedAt, new Date().toISOString());
        journey.push(currentEntry);
      }
    }

    return journey;
  }
}

/**
 * Location journey entry representing a stay at a location
 */
export interface LocationJourneyEntry {
  locationId: string | null;
  locationName: string | null;
  areaId: string | null;
  areaName: string | null;
  containerId: string | null;
  containerName: string | null;
  arrivedAt: string;
  departedAt: string | null;
  durationMs: number | null;
  isCurrent: boolean;
  arrivalEventType: string;
  verifications: VerificationEvent[];
}

/**
 * Verification event during a location stay
 */
export interface VerificationEvent {
  verifiedAt: string;
  status?: string;
  evidencePhotoUrl: string | null;
  notes: string | null;
}

/**
 * Build a unique key for a location combination
 */
function buildLocationKey(
  locationId: string | null | undefined,
  areaId: string | null | undefined,
  containerId: string | null | undefined
): string {
  return `${locationId || ''}-${areaId || ''}-${containerId || ''}`;
}

/**
 * Extract location names from event with relations
 */
function buildLocationInfo(event: ItemHistory & {
  toLocation?: { name: string } | null;
  toArea?: { name: string } | null;
  toContainer?: { name: string } | null;
}): {
  locationName: string | null;
  areaName: string | null;
  containerName: string | null;
} {
  return {
    locationName: event.toLocation?.name ?? null,
    areaName: event.toArea?.name ?? null,
    containerName: event.toContainer?.name ?? null,
  };
}

/**
 * Calculate duration between two ISO timestamps
 */
function calculateDuration(start: string, end: string): number {
  return new Date(end).getTime() - new Date(start).getTime();
}
