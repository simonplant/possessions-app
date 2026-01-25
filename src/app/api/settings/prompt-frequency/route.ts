import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { PromptFrequencyService } from '@/services/prompt-frequency';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';
import { AlertType, AlertFrequency, PromptCadence } from '@/db/schema';

const promptFrequencyService = new PromptFrequencyService(db);

/**
 * GET /api/settings/prompt-frequency
 *
 * Get user's prompt frequency settings including:
 * - Prompt cadence (aggressive/balanced/minimal)
 * - Quiet hours settings
 * - Per-type frequency settings
 * - Current daily prompt count and status
 *
 * PROMPT-005: Prompt frequency settings
 */
export const GET = withAuth(async (_request, { userId }) => {
  try {
    const settings = await promptFrequencyService.getSettings(userId);
    return NextResponse.json({ data: settings });
  } catch (error) {
    logError(error, {
      route: '/api/settings/prompt-frequency',
      userAction: 'getSettings',
      userId,
    });
    return NextResponse.json({ error: 'Failed to get settings' }, { status: 500 });
  }
});

/**
 * PUT /api/settings/prompt-frequency
 *
 * Update user's prompt frequency settings.
 *
 * Body: {
 *   promptCadence?: 'AGGRESSIVE' | 'BALANCED' | 'MINIMAL',
 *   quietHoursEnabled?: boolean,
 *   quietHoursStart?: number (0-23),
 *   quietHoursEnd?: number (0-23),
 *   typeFrequencies?: Partial<Record<AlertType, AlertFrequency>>,
 *   typePushSettings?: Partial<Record<AlertType, boolean>>
 * }
 *
 * PROMPT-005: Prompt frequency settings
 */
export const PUT = withAuth(async (request, { userId }) => {
  try {
    const body = await request.json();
    const {
      promptCadence,
      quietHoursEnabled,
      quietHoursStart,
      quietHoursEnd,
      typeFrequencies,
      typePushSettings,
    } = body;

    // Validate promptCadence
    if (promptCadence !== undefined) {
      const validCadences: PromptCadence[] = ['AGGRESSIVE', 'BALANCED', 'MINIMAL'];
      if (!validCadences.includes(promptCadence)) {
        return NextResponse.json(
          { error: 'Invalid promptCadence. Must be AGGRESSIVE, BALANCED, or MINIMAL' },
          { status: 400 }
        );
      }
    }

    // Validate quiet hours
    if (quietHoursStart !== undefined) {
      if (typeof quietHoursStart !== 'number' || quietHoursStart < 0 || quietHoursStart > 23) {
        return NextResponse.json(
          { error: 'quietHoursStart must be a number between 0 and 23' },
          { status: 400 }
        );
      }
    }

    if (quietHoursEnd !== undefined) {
      if (typeof quietHoursEnd !== 'number' || quietHoursEnd < 0 || quietHoursEnd > 23) {
        return NextResponse.json(
          { error: 'quietHoursEnd must be a number between 0 and 23' },
          { status: 400 }
        );
      }
    }

    // Validate typeFrequencies
    if (typeFrequencies !== undefined) {
      const validAlertTypes: AlertType[] = [
        'VERIFICATION',
        'INSURANCE_GAP',
        'MOVE_PREP',
        'VALUE_DEPRECIATION',
        'DATA_QUALITY',
        'TRACKER_BATTERY',
      ];
      const validFrequencies: AlertFrequency[] = ['REALTIME', 'DAILY', 'WEEKLY', 'NEVER'];

      for (const [type, frequency] of Object.entries(typeFrequencies)) {
        if (!validAlertTypes.includes(type as AlertType)) {
          return NextResponse.json(
            { error: `Invalid alert type: ${type}` },
            { status: 400 }
          );
        }
        if (!validFrequencies.includes(frequency as AlertFrequency)) {
          return NextResponse.json(
            { error: `Invalid frequency for ${type}: ${frequency}` },
            { status: 400 }
          );
        }
      }
    }

    // Validate typePushSettings
    if (typePushSettings !== undefined) {
      const validAlertTypes: AlertType[] = [
        'VERIFICATION',
        'INSURANCE_GAP',
        'MOVE_PREP',
        'VALUE_DEPRECIATION',
        'DATA_QUALITY',
        'TRACKER_BATTERY',
      ];

      for (const [type, enabled] of Object.entries(typePushSettings)) {
        if (!validAlertTypes.includes(type as AlertType)) {
          return NextResponse.json(
            { error: `Invalid alert type: ${type}` },
            { status: 400 }
          );
        }
        if (typeof enabled !== 'boolean') {
          return NextResponse.json(
            { error: `Push setting for ${type} must be a boolean` },
            { status: 400 }
          );
        }
      }
    }

    const settings = await promptFrequencyService.updateSettings(userId, {
      promptCadence,
      quietHoursEnabled,
      quietHoursStart,
      quietHoursEnd,
      typeFrequencies,
      typePushSettings,
    });

    return NextResponse.json({
      success: true,
      data: settings,
      message: 'Prompt settings updated',
    });
  } catch (error) {
    logError(error, {
      route: '/api/settings/prompt-frequency',
      userAction: 'updateSettings',
      userId,
    });
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
});
