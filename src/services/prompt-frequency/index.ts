import { Database } from '@/db/client';
import {
  userAlertPreferences,
  AlertType,
  AlertFrequency,
  PromptCadence,
  PROMPT_LIMITS,
} from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AlertService } from '@/services/alert';

/**
 * PROMPT-005: Prompt Frequency Service
 *
 * Manages prompt frequency settings and enforces daily limits.
 * - Cadence levels: Aggressive (unlimited), Balanced (3/day), Minimal (1/day)
 * - Quiet hours: Suppresses prompts during specified time window
 * - Per-type toggles: Enable/disable individual prompt types
 */
export interface PromptFrequencySettings {
  // Overall prompt settings
  promptCadence: PromptCadence;
  dailyLimit: number | null; // null = unlimited

  // Quiet hours
  quietHoursEnabled: boolean;
  quietHoursStart: number; // Hour (0-23)
  quietHoursEnd: number; // Hour (0-23)

  // Per-type settings
  typeFrequencies: Record<AlertType, AlertFrequency>;
  typePushSettings: Record<AlertType, boolean>;

  // Current state
  dailyPromptCount: number;
  lastPromptDate: Date | null;
  isInQuietHours: boolean;
  canShowPrompt: boolean;
  remainingPrompts: number | null; // null = unlimited
}

export interface PromptFrequencyUpdate {
  promptCadence?: PromptCadence;
  quietHoursEnabled?: boolean;
  quietHoursStart?: number;
  quietHoursEnd?: number;
  typeFrequencies?: Partial<Record<AlertType, AlertFrequency>>;
  typePushSettings?: Partial<Record<AlertType, boolean>>;
}

export class PromptFrequencyService {
  private alertService: AlertService;

  constructor(private db: Database) {
    this.alertService = new AlertService(db);
  }

  /**
   * Get current prompt frequency settings for a user
   */
  async getSettings(userId: string): Promise<PromptFrequencySettings> {
    const prefs = await this.alertService.getPreferences(userId);

    const cadence = (prefs.promptCadence as PromptCadence) || 'BALANCED';
    const dailyLimit = PROMPT_LIMITS[cadence];

    // Check if we need to reset daily count (new day)
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let dailyPromptCount = prefs.dailyPromptCount;
    const lastPromptDate = prefs.lastPromptDate;

    if (lastPromptDate) {
      const lastDate = new Date(lastPromptDate);
      lastDate.setHours(0, 0, 0, 0);
      if (lastDate.getTime() < today.getTime()) {
        // New day - reset count
        dailyPromptCount = 0;
        await this.resetDailyCount(userId);
      }
    }

    const isInQuietHours = this.isInQuietHours(
      prefs.quietHoursEnabled,
      prefs.quietHoursStart,
      prefs.quietHoursEnd
    );

    const canShowPrompt = this.canShowPrompt(
      prefs.alertsEnabled,
      dailyLimit,
      dailyPromptCount,
      isInQuietHours
    );

    const remainingPrompts = dailyLimit !== null ? Math.max(0, dailyLimit - dailyPromptCount) : null;

    return {
      promptCadence: cadence,
      dailyLimit,
      quietHoursEnabled: prefs.quietHoursEnabled,
      quietHoursStart: prefs.quietHoursStart,
      quietHoursEnd: prefs.quietHoursEnd,
      typeFrequencies: prefs.typeFrequencies as Record<AlertType, AlertFrequency>,
      typePushSettings: prefs.typePushSettings as Record<AlertType, boolean>,
      dailyPromptCount,
      lastPromptDate: prefs.lastPromptDate,
      isInQuietHours,
      canShowPrompt,
      remainingPrompts,
    };
  }

  /**
   * Update prompt frequency settings
   */
  async updateSettings(
    userId: string,
    updates: PromptFrequencyUpdate
  ): Promise<PromptFrequencySettings> {
    const prefs = await this.alertService.getPreferences(userId);

    // Build update object
    const updateData: Partial<typeof userAlertPreferences.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (updates.promptCadence !== undefined) {
      updateData.promptCadence = updates.promptCadence;
    }

    if (updates.quietHoursEnabled !== undefined) {
      updateData.quietHoursEnabled = updates.quietHoursEnabled;
    }

    if (updates.quietHoursStart !== undefined) {
      if (updates.quietHoursStart < 0 || updates.quietHoursStart > 23) {
        throw new Error('quietHoursStart must be between 0 and 23');
      }
      updateData.quietHoursStart = updates.quietHoursStart;
    }

    if (updates.quietHoursEnd !== undefined) {
      if (updates.quietHoursEnd < 0 || updates.quietHoursEnd > 23) {
        throw new Error('quietHoursEnd must be between 0 and 23');
      }
      updateData.quietHoursEnd = updates.quietHoursEnd;
    }

    if (updates.typeFrequencies !== undefined) {
      const merged = { ...prefs.typeFrequencies, ...updates.typeFrequencies };
      updateData.typeFrequencies = merged;
    }

    if (updates.typePushSettings !== undefined) {
      const merged = { ...prefs.typePushSettings, ...updates.typePushSettings };
      updateData.typePushSettings = merged;
    }

    await this.db
      .update(userAlertPreferences)
      .set(updateData)
      .where(eq(userAlertPreferences.id, prefs.id));

    return this.getSettings(userId);
  }

  /**
   * Record that a prompt was shown to the user.
   * Call this when displaying a prompt to track against daily limits.
   */
  async recordPromptShown(userId: string): Promise<void> {
    const prefs = await this.alertService.getPreferences(userId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let newCount = prefs.dailyPromptCount + 1;

    // Check if we need to reset for a new day
    if (prefs.lastPromptDate) {
      const lastDate = new Date(prefs.lastPromptDate);
      lastDate.setHours(0, 0, 0, 0);
      if (lastDate.getTime() < today.getTime()) {
        newCount = 1; // First prompt of the new day
      }
    }

    await this.db
      .update(userAlertPreferences)
      .set({
        dailyPromptCount: newCount,
        lastPromptDate: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(userAlertPreferences.id, prefs.id));
  }

  /**
   * Check if a specific prompt type is enabled
   */
  async isPromptTypeEnabled(userId: string, alertType: AlertType): Promise<boolean> {
    const settings = await this.getSettings(userId);
    const frequency = settings.typeFrequencies[alertType];
    return frequency !== 'NEVER';
  }

  /**
   * Check if prompts can be shown right now (respects quiet hours and daily limits)
   */
  async canShowPromptNow(userId: string): Promise<boolean> {
    const settings = await this.getSettings(userId);
    return settings.canShowPrompt;
  }

  /**
   * Reset daily prompt count (called at start of new day)
   */
  private async resetDailyCount(userId: string): Promise<void> {
    const prefs = await this.alertService.getPreferences(userId);

    await this.db
      .update(userAlertPreferences)
      .set({
        dailyPromptCount: 0,
        updatedAt: new Date(),
      })
      .where(eq(userAlertPreferences.id, prefs.id));
  }

  /**
   * Check if current time is within quiet hours
   */
  private isInQuietHours(enabled: boolean, startHour: number, endHour: number): boolean {
    if (!enabled) return false;

    const now = new Date();
    const currentHour = now.getHours();

    // Handle wrap-around (e.g., 22:00 to 08:00)
    if (startHour > endHour) {
      // Quiet hours span midnight
      return currentHour >= startHour || currentHour < endHour;
    } else {
      // Normal range (e.g., 01:00 to 06:00)
      return currentHour >= startHour && currentHour < endHour;
    }
  }

  /**
   * Determine if a prompt can be shown based on current settings
   */
  private canShowPrompt(
    alertsEnabled: boolean,
    dailyLimit: number | null,
    dailyPromptCount: number,
    isInQuietHours: boolean
  ): boolean {
    // Master switch is off
    if (!alertsEnabled) return false;

    // In quiet hours
    if (isInQuietHours) return false;

    // Check daily limit (null = unlimited)
    if (dailyLimit !== null && dailyPromptCount >= dailyLimit) {
      return false;
    }

    return true;
  }
}
