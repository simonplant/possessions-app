import { Database } from '@/db/client';
import {
  alerts,
  userAlertPreferences,
  items,
  movingProjects,
  AlertType,
  AlertSeverity,
  AlertStatus,
  AlertFrequency,
  AlertData,
  VerificationAlertData,
  InsuranceGapAlertData,
  MovePrepAlertData,
  ValueDepreciationAlertData,
  DataQualityAlertData,
  TrackerBatteryAlertData,
  containers,
} from '@/db/schema';
import { eq, and, or, gt, lt, isNull, inArray, count, desc } from 'drizzle-orm';
import { DataCurrencyService } from '@/services/data-currency';
import { TrackerBatteryService } from '@/services/tracker-battery';

/**
 * AI-ASSIST-001: Alert Service
 * Generates and manages proactive AI alerts based on inventory state
 *
 * Alert Types:
 * - VERIFICATION: Items need verification
 * - INSURANCE_GAP: High-value items without coverage
 * - MOVE_PREP: Moving deadline approaching
 * - VALUE_DEPRECIATION: Item values may have changed
 * - DATA_QUALITY: Overall data quality concerns
 * - TRACKER_BATTERY: Tracker needs battery replacement
 */
export class AlertService {
  private dataCurrencyService: DataCurrencyService;
  private trackerBatteryService: TrackerBatteryService;

  constructor(private db: Database) {
    this.dataCurrencyService = new DataCurrencyService(db);
    this.trackerBatteryService = new TrackerBatteryService(db);
  }

  // ========================================
  // User Preferences
  // ========================================

  /**
   * Get or create user alert preferences
   */
  async getPreferences(userId: string): Promise<typeof userAlertPreferences.$inferSelect> {
    const existing = await this.db.query.userAlertPreferences.findFirst({
      where: eq(userAlertPreferences.userId, userId),
    });

    if (existing) return existing;

    // Create default preferences
    const [created] = await this.db
      .insert(userAlertPreferences)
      .values({ userId })
      .returning();

    return created;
  }

  /**
   * Update user alert preferences
   */
  async updatePreferences(
    userId: string,
    data: Partial<{
      alertsEnabled: boolean;
      maxAlertsOnDashboard: number;
      pushNotificationsEnabled: boolean;
      typeFrequencies: Record<AlertType, AlertFrequency>;
      typePushSettings: Record<AlertType, boolean>;
    }>
  ): Promise<typeof userAlertPreferences.$inferSelect> {
    const existing = await this.getPreferences(userId);

    const [updated] = await this.db
      .update(userAlertPreferences)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(userAlertPreferences.id, existing.id))
      .returning();

    return updated;
  }

  // ========================================
  // Alert CRUD
  // ========================================

  /**
   * Get active alerts for user (respects preferences, quiet hours, and daily limits)
   * PROMPT-005: Enhanced with frequency limiting
   */
  async getActiveAlerts(
    userId: string,
    options?: { limit?: number }
  ): Promise<Array<typeof alerts.$inferSelect>> {
    const prefs = await this.getPreferences(userId);

    if (!prefs.alertsEnabled) {
      return [];
    }

    // Check quiet hours (PROMPT-005)
    if (this.isInQuietHours(prefs)) {
      return [];
    }

    const limit = options?.limit ?? prefs.maxAlertsOnDashboard;
    const now = new Date();

    // Get active alerts that aren't snoozed or expired
    const activeAlerts = await this.db.query.alerts.findMany({
      where: and(
        eq(alerts.userId, userId),
        eq(alerts.status, AlertStatus.ACTIVE),
        or(isNull(alerts.snoozedUntil), lt(alerts.snoozedUntil, now)),
        or(isNull(alerts.expiresAt), gt(alerts.expiresAt, now))
      ),
      orderBy: [desc(alerts.createdAt)],
      limit,
    });

    // Filter by type frequency preferences
    let filteredAlerts = activeAlerts.filter((alert) => {
      const frequency = prefs.typeFrequencies?.[alert.alertType as AlertType] ?? 'DAILY';
      return frequency !== 'NEVER';
    });

    // Apply daily limit based on cadence (PROMPT-005)
    const dailyLimit = this.getDailyLimit(prefs.promptCadence);
    if (dailyLimit !== null) {
      filteredAlerts = filteredAlerts.slice(0, dailyLimit);
    }

    return filteredAlerts;
  }

  /**
   * Check if current time is within quiet hours (PROMPT-005)
   */
  private isInQuietHours(
    prefs: typeof userAlertPreferences.$inferSelect
  ): boolean {
    if (!prefs.quietHoursEnabled) return false;

    const now = new Date();
    const currentHour = now.getHours();
    const startHour = prefs.quietHoursStart;
    const endHour = prefs.quietHoursEnd;

    // Handle wrap-around (e.g., 22:00 to 08:00)
    if (startHour > endHour) {
      return currentHour >= startHour || currentHour < endHour;
    } else {
      return currentHour >= startHour && currentHour < endHour;
    }
  }

  /**
   * Get daily prompt limit based on cadence (PROMPT-005)
   */
  private getDailyLimit(cadence: string | null): number | null {
    switch (cadence) {
      case 'AGGRESSIVE':
        return null; // Unlimited
      case 'MINIMAL':
        return 1;
      case 'BALANCED':
      default:
        return 3;
    }
  }

  /**
   * Get all alerts for user (including dismissed/snoozed)
   */
  async getAllAlerts(
    userId: string,
    options?: { limit?: number; includeExpired?: boolean }
  ): Promise<Array<typeof alerts.$inferSelect>> {
    const limit = options?.limit ?? 50;
    const now = new Date();

    const whereConditions = [eq(alerts.userId, userId)];

    if (!options?.includeExpired) {
      whereConditions.push(or(isNull(alerts.expiresAt), gt(alerts.expiresAt, now))!);
    }

    return await this.db.query.alerts.findMany({
      where: and(...whereConditions),
      orderBy: [desc(alerts.createdAt)],
      limit,
    });
  }

  /**
   * Dismiss an alert
   */
  async dismissAlert(alertId: string, userId: string): Promise<typeof alerts.$inferSelect | null> {
    const [updated] = await this.db
      .update(alerts)
      .set({
        status: AlertStatus.DISMISSED,
        dismissedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Snooze an alert for specified duration
   */
  async snoozeAlert(
    alertId: string,
    userId: string,
    durationHours = 24
  ): Promise<typeof alerts.$inferSelect | null> {
    const snoozedUntil = new Date();
    snoozedUntil.setHours(snoozedUntil.getHours() + durationHours);

    const [updated] = await this.db
      .update(alerts)
      .set({
        status: AlertStatus.SNOOZED,
        snoozedUntil,
        updatedAt: new Date(),
      })
      .where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Mark alert as actioned (user took action)
   */
  async markActioned(alertId: string, userId: string): Promise<typeof alerts.$inferSelect | null> {
    const [updated] = await this.db
      .update(alerts)
      .set({
        status: AlertStatus.ACTIONED,
        actionedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(alerts.id, alertId), eq(alerts.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Reactivate snoozed alerts that are past their snooze time
   */
  async reactivateSnoozedAlerts(): Promise<number> {
    const now = new Date();

    const result = await this.db
      .update(alerts)
      .set({
        status: AlertStatus.ACTIVE,
        snoozedUntil: null,
        updatedAt: now,
      })
      .where(and(eq(alerts.status, AlertStatus.SNOOZED), lt(alerts.snoozedUntil, now)));

    return (result as unknown as { rowCount?: number }).rowCount ?? 0;
  }

  // ========================================
  // Alert Generation
  // ========================================

  /**
   * Create an alert (with deduplication)
   */
  private async createAlert(params: {
    userId: string;
    alertType: AlertType;
    severity: AlertSeverity;
    title: string;
    message: string;
    actionUrl: string;
    actionLabel?: string;
    data: AlertData;
    fingerprint: string;
    expiresAt?: Date;
  }): Promise<typeof alerts.$inferSelect | null> {
    // Check for existing active alert with same fingerprint
    const existing = await this.db.query.alerts.findFirst({
      where: and(
        eq(alerts.userId, params.userId),
        eq(alerts.fingerprint, params.fingerprint),
        inArray(alerts.status, [AlertStatus.ACTIVE, AlertStatus.SNOOZED])
      ),
    });

    if (existing) {
      // Update existing alert instead of creating duplicate
      const [updated] = await this.db
        .update(alerts)
        .set({
          title: params.title,
          message: params.message,
          severity: params.severity,
          data: params.data,
          updatedAt: new Date(),
        })
        .where(eq(alerts.id, existing.id))
        .returning();

      return updated;
    }

    // Create new alert
    const [created] = await this.db
      .insert(alerts)
      .values({
        userId: params.userId,
        alertType: params.alertType,
        severity: params.severity,
        title: params.title,
        message: params.message,
        actionUrl: params.actionUrl,
        actionLabel: params.actionLabel,
        data: params.data,
        fingerprint: params.fingerprint,
        expiresAt: params.expiresAt,
      })
      .returning();

    return created;
  }

  /**
   * Generate verification reminders for stale items
   */
  async generateVerificationAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.VERIFICATION] ?? 'DAILY';
    if (frequency === 'NEVER') return;

    // Get items needing verification (staleness > 50)
    const staleItems = await this.dataCurrencyService.getItemsNeedingVerification(userId, {
      limit: 20,
      minStaleness: 50,
    });

    if (staleItems.length === 0) return;

    // Group by location for better alerts
    const byLocation = new Map<
      string,
      { locationName: string; items: typeof staleItems; avgDays: number }
    >();

    for (const stale of staleItems) {
      const locationId = stale.item.currentLocationId || 'unlocated';
      const existing = byLocation.get(locationId);

      if (existing) {
        existing.items.push(stale);
        existing.avgDays = Math.round(
          existing.items.reduce((sum, i) => sum + i.daysSinceVerified, 0) / existing.items.length
        );
      } else {
        // Get location name
        let locationName = 'Unassigned location';
        if (stale.item.currentLocationId) {
          const location = await this.db.query.locations.findFirst({
            where: eq(items.id, stale.item.currentLocationId),
          });
          locationName = location?.name || 'Unknown location';
        }

        byLocation.set(locationId, {
          locationName,
          items: [stale],
          avgDays: stale.daysSinceVerified,
        });
      }
    }

    // Create alerts for each location with stale items
    for (const [locationId, data] of byLocation) {
      const severity =
        data.avgDays > 180
          ? AlertSeverity.URGENT
          : data.avgDays > 90
            ? AlertSeverity.WARNING
            : AlertSeverity.INFO;

      const alertData: VerificationAlertData = {
        locationId: locationId === 'unlocated' ? undefined : locationId,
        locationName: data.locationName,
        itemCount: data.items.length,
        daysSinceVerification: data.avgDays,
        itemIds: data.items.map((i) => i.item.id),
      };

      const monthsStale = Math.round(data.avgDays / 30);

      await this.createAlert({
        userId,
        alertType: AlertType.VERIFICATION,
        severity,
        title: `${data.items.length} items need verification`,
        message: `Items in ${data.locationName} haven't been verified in ${monthsStale} month${monthsStale !== 1 ? 's' : ''}`,
        actionUrl: '/verify',
        actionLabel: 'Verify items',
        data: alertData,
        fingerprint: `verification-${locationId}`,
      });
    }
  }

  /**
   * Generate insurance gap alerts
   */
  async generateInsuranceAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.INSURANCE_GAP] ?? 'WEEKLY';
    if (frequency === 'NEVER') return;

    // Get high-value items without insurance
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        insurance: true,
      },
    });

    const uninsuredHighValue = userItems.filter((item) => {
      const value = parseFloat(item.value?.toString() || '0');
      const hasInsurance = item.insurance && item.insurance.length > 0;
      return value >= 500 && !hasInsurance; // Items worth $500+ without insurance
    });

    if (uninsuredHighValue.length === 0) return;

    const totalValue = uninsuredHighValue.reduce(
      (sum, item) => sum + parseFloat(item.value?.toString() || '0'),
      0
    );

    const severity =
      totalValue > 5000
        ? AlertSeverity.URGENT
        : totalValue > 1000
          ? AlertSeverity.WARNING
          : AlertSeverity.INFO;

    const alertData: InsuranceGapAlertData = {
      itemCount: uninsuredHighValue.length,
      totalValue,
      itemIds: uninsuredHighValue.map((i) => i.id),
      itemNames: uninsuredHighValue.slice(0, 5).map((i) => i.name),
    };

    await this.createAlert({
      userId,
      alertType: AlertType.INSURANCE_GAP,
      severity,
      title: `${uninsuredHighValue.length} high-value items need insurance`,
      message: `$${totalValue.toLocaleString()} worth of items don't have insurance documentation`,
      actionUrl: '/insurance',
      actionLabel: 'Review coverage',
      data: alertData,
      fingerprint: `insurance-gap-${uninsuredHighValue.length}`,
    });
  }

  /**
   * Generate move preparation alerts
   * AC: Alerts are contextual (move alerts only during active move)
   */
  async generateMoveAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.MOVE_PREP] ?? 'REALTIME';
    if (frequency === 'NEVER') return;

    // Get active moving projects with upcoming move dates
    const projects = await this.db.query.movingProjects.findMany({
      where: and(eq(movingProjects.userId, userId), eq(movingProjects.isArchived, false)),
      with: {
        tasks: true,
      },
    });

    const now = Date.now();

    for (const project of projects) {
      if (!project.moveDate) continue;

      const moveDate = new Date(project.moveDate).getTime();
      const daysUntilMove = Math.ceil((moveDate - now) / (1000 * 60 * 60 * 24));

      // Only show alerts within 30 days of move
      if (daysUntilMove < 0 || daysUntilMove > 30) continue;

      // Count unpacked containers (if we can track this)
      // For now, count pending tasks
      const pendingTasks = project.tasks?.filter((t) => !t.isCompleted).length || 0;

      // Get containers count at source location
      let unpackedContainers = 0;
      let totalContainers = 0;

      if (project.fromLocationId) {
        const [containerCount] = await this.db
          .select({ count: count() })
          .from(containers)
          .where(eq(containers.currentLocationId, project.fromLocationId));
        totalContainers = containerCount?.count || 0;
        unpackedContainers = totalContainers; // Assume all need to be packed
      }

      const severity =
        daysUntilMove <= 3
          ? AlertSeverity.URGENT
          : daysUntilMove <= 7
            ? AlertSeverity.WARNING
            : AlertSeverity.INFO;

      const alertData: MovePrepAlertData = {
        projectId: project.id,
        projectName: project.name,
        daysUntilMove,
        unpactedContainers: unpackedContainers,
        totalContainers,
        pendingTasks,
      };

      let message: string;
      if (daysUntilMove === 0) {
        message = `Moving day is today! ${pendingTasks} tasks remaining`;
      } else if (daysUntilMove === 1) {
        message = `Moving tomorrow! ${pendingTasks} tasks remaining`;
      } else {
        message = `Move in ${daysUntilMove} days - ${pendingTasks} tasks remaining`;
      }

      await this.createAlert({
        userId,
        alertType: AlertType.MOVE_PREP,
        severity,
        title: `${project.name}: ${daysUntilMove === 0 ? 'Moving today!' : daysUntilMove === 1 ? 'Moving tomorrow!' : `${daysUntilMove} days until move`}`,
        message,
        actionUrl: `/moves/${project.id}`,
        actionLabel: 'View project',
        data: alertData,
        fingerprint: `move-${project.id}`,
        expiresAt: new Date(moveDate + 24 * 60 * 60 * 1000), // Expires day after move
      });
    }
  }

  /**
   * Generate value depreciation alerts
   */
  async generateValueAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.VALUE_DEPRECIATION] ?? 'WEEKLY';
    if (frequency === 'NEVER') return;

    // Get items with values that haven't been updated in 6+ months
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    // Filter to items with value, purchased date, and not recently valued
    const needsRevaluation = userItems.filter((item) => {
      const value = parseFloat(item.value?.toString() || '0');
      if (value < 100) return false; // Skip low-value items

      const lastValued = item.updatedAt || item.createdAt;
      return new Date(lastValued) < sixMonthsAgo;
    });

    // Create alerts for high-value items needing revaluation
    for (const item of needsRevaluation.slice(0, 5)) {
      const daysSinceValuation = Math.floor(
        (Date.now() - new Date(item.updatedAt || item.createdAt).getTime()) / (1000 * 60 * 60 * 24)
      );

      const alertData: ValueDepreciationAlertData = {
        itemId: item.id,
        itemName: item.name,
        currentValue: parseFloat(item.value?.toString() || '0'),
        estimatedValue: parseFloat(item.value?.toString() || '0'), // Would need AI estimation
        percentChange: 0, // Would need AI estimation
        daysSinceValuation,
      };

      await this.createAlert({
        userId,
        alertType: AlertType.VALUE_DEPRECIATION,
        severity: AlertSeverity.INFO,
        title: `Update value for ${item.name}?`,
        message: `This item's value hasn't been updated in ${Math.round(daysSinceValuation / 30)} months`,
        actionUrl: `/items/${item.id}/edit`,
        actionLabel: 'Update value',
        data: alertData,
        fingerprint: `value-${item.id}`,
      });
    }
  }

  /**
   * Generate data quality alerts
   */
  async generateDataQualityAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.DATA_QUALITY] ?? 'WEEKLY';
    if (frequency === 'NEVER') return;

    const qualityScore = await this.dataCurrencyService.getDataQualityScore(userId);

    // Only alert if score is below 70
    if (qualityScore.score >= 70) return;

    const severity =
      qualityScore.score < 40
        ? AlertSeverity.URGENT
        : qualityScore.score < 60
          ? AlertSeverity.WARNING
          : AlertSeverity.INFO;

    const alertData: DataQualityAlertData = {
      score: qualityScore.score,
      staleItems: qualityScore.staleItems,
      unknownItems: qualityScore.unknownItems,
      duplicateSuspects: qualityScore.duplicateSuspects,
    };

    let message: string;
    if (qualityScore.staleItems > 0) {
      message = `${qualityScore.staleItems} items haven't been verified recently`;
    } else if (qualityScore.unknownItems > 0) {
      message = `${qualityScore.unknownItems} items have unknown locations`;
    } else {
      message = `Your inventory data quality score is ${qualityScore.score}%`;
    }

    await this.createAlert({
      userId,
      alertType: AlertType.DATA_QUALITY,
      severity,
      title: `Data quality: ${qualityScore.score}%`,
      message,
      actionUrl: '/analytics/data-quality',
      actionLabel: 'Improve data',
      data: alertData,
      fingerprint: `data-quality-${Math.floor(qualityScore.score / 10) * 10}`, // Round to nearest 10
    });
  }

  /**
   * Generate tracker battery alerts
   * Alerts users when linked trackers have low battery (<20%)
   *
   * PROMPT-004: Tracker battery alerts
   */
  async generateTrackerBatteryAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const frequency = prefs.typeFrequencies?.[AlertType.TRACKER_BATTERY] ?? 'REALTIME';
    if (frequency === 'NEVER') return;

    // Get trackers with low battery that need alerts
    const lowBatteryTrackers = await this.trackerBatteryService.getLowBatteryTrackers(userId);

    if (lowBatteryTrackers.length === 0) return;

    // Create an alert for each low battery tracker
    for (const tracker of lowBatteryTrackers) {
      // Determine severity based on battery level
      const severity =
        tracker.batteryLevel !== null && tracker.batteryLevel < 10
          ? AlertSeverity.URGENT
          : AlertSeverity.WARNING;

      // Build linked entity description
      let linkedTo = '';
      if (tracker.linkedItemName) {
        linkedTo = ` on ${tracker.linkedItemName}`;
      } else if (tracker.linkedContainerName) {
        linkedTo = ` on ${tracker.linkedContainerName}`;
      }

      // Build message with battery level if available
      let message: string;
      if (tracker.batteryLevel !== null) {
        message = `Battery at ${tracker.batteryLevel}%${linkedTo}. Replace battery to continue tracking.`;
      } else {
        message = `Battery is low${linkedTo}. Replace battery soon to continue tracking.`;
      }

      const alertData: TrackerBatteryAlertData = {
        trackerId: tracker.trackerId,
        trackerName: tracker.trackerName,
        trackerType: tracker.trackerType,
        batteryLevel: tracker.batteryLevel,
        batteryStatus: tracker.batteryStatus,
        linkedItemId: tracker.linkedItemId,
        linkedItemName: tracker.linkedItemName,
        linkedContainerId: tracker.linkedContainerId,
        linkedContainerName: tracker.linkedContainerName,
        batteryReplacementUrl: tracker.batteryReplacementUrl,
      };

      // Determine action URL - link to replacement guide if available, else tracker page
      const actionUrl =
        tracker.batteryReplacementUrl ?? `/settings/trackers/${tracker.trackerId}`;
      const actionLabel = tracker.batteryReplacementUrl
        ? 'Replace battery'
        : 'View tracker';

      await this.createAlert({
        userId,
        alertType: AlertType.TRACKER_BATTERY,
        severity,
        title: `Low battery: ${tracker.trackerName}`,
        message,
        actionUrl,
        actionLabel,
        data: alertData,
        fingerprint: `tracker-battery-${tracker.trackerId}`,
      });
    }
  }

  /**
   * Generate all alerts for a user
   * Call this periodically or on dashboard load
   */
  async generateAllAlerts(userId: string): Promise<void> {
    const prefs = await this.getPreferences(userId);

    if (!prefs.alertsEnabled) return;

    // Reactivate any snoozed alerts first
    await this.reactivateSnoozedAlerts();

    // Generate all alert types in parallel
    await Promise.all([
      this.generateVerificationAlerts(userId),
      this.generateInsuranceAlerts(userId),
      this.generateMoveAlerts(userId),
      this.generateValueAlerts(userId),
      this.generateDataQualityAlerts(userId),
      this.generateTrackerBatteryAlerts(userId),
    ]);
  }
}
