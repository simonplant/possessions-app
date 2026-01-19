/**
 * Move Reminder Prompt Utilities
 *
 * Calculates days until move and determines which prompt to show
 * based on the timing thresholds (14, 7, 3, 1 days before move).
 */

export type PromptType = '14_days' | '7_days' | '3_days' | '1_day';

export interface MoveReminderPrompt {
  type: PromptType;
  daysUntilMove: number;
  title: string;
  message: string;
  checklist: ChecklistItem[];
  urgency: 'low' | 'medium' | 'high' | 'critical';
}

export interface ChecklistItem {
  id: string;
  label: string;
  category: 'packing' | 'logistics' | 'utilities' | 'essentials';
}

/**
 * Prompt thresholds in days before move date
 */
export const PROMPT_THRESHOLDS = [14, 7, 3, 1] as const;

/**
 * Calculate the number of days until the move date
 * @param moveDate - The target move date
 * @param now - Current date (defaults to now, injectable for testing)
 * @returns Number of days until move (negative if past)
 */
export function calculateDaysUntilMove(moveDate: Date | string, now: Date = new Date()): number {
  const moveDateObj = typeof moveDate === 'string' ? new Date(moveDate) : moveDate;

  // Normalize both dates to midnight UTC to avoid timezone issues
  // Use UTC methods to ensure consistent behavior across timezones
  const moveAtMidnight = Date.UTC(
    moveDateObj.getUTCFullYear(),
    moveDateObj.getUTCMonth(),
    moveDateObj.getUTCDate()
  );
  const nowAtMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  const diffMs = moveAtMidnight - nowAtMidnight;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  return diffDays;
}

/**
 * Determine which prompt type should be shown based on days until move
 * Returns null if no prompt should be shown (move is too far away or past)
 */
export function determinePromptType(daysUntilMove: number): PromptType | null {
  if (daysUntilMove < 0) {
    // Move date has passed
    return null;
  }

  if (daysUntilMove <= 1) {
    return '1_day';
  }

  if (daysUntilMove <= 3) {
    return '3_days';
  }

  if (daysUntilMove <= 7) {
    return '7_days';
  }

  if (daysUntilMove <= 14) {
    return '14_days';
  }

  // More than 14 days away - no prompt
  return null;
}

/**
 * Get the checklist for a specific prompt type
 */
export function getChecklistForPrompt(promptType: PromptType): ChecklistItem[] {
  switch (promptType) {
    case '14_days':
      return [
        { id: '14-1', label: 'Confirm moving company booking', category: 'logistics' },
        { id: '14-2', label: 'Begin packing non-essential items', category: 'packing' },
        { id: '14-3', label: 'Notify utility companies of move date', category: 'utilities' },
        { id: '14-4', label: 'Start collecting boxes and packing supplies', category: 'packing' },
        { id: '14-5', label: 'Create inventory of valuable items', category: 'packing' },
      ];

    case '7_days':
      return [
        { id: '7-1', label: 'Finish packing non-essential rooms', category: 'packing' },
        { id: '7-2', label: 'Confirm moving truck/company details', category: 'logistics' },
        { id: '7-3', label: 'Pack suitcase with 1 week of essentials', category: 'essentials' },
        { id: '7-4', label: 'Update address with bank and subscriptions', category: 'utilities' },
        { id: '7-5', label: 'Label all packed boxes by room', category: 'packing' },
      ];

    case '3_days':
      return [
        { id: '3-1', label: 'Pack remaining items except daily essentials', category: 'packing' },
        { id: '3-2', label: 'Prepare essential bag (documents, chargers, toiletries)', category: 'essentials' },
        { id: '3-3', label: 'Defrost and clean refrigerator', category: 'packing' },
        { id: '3-4', label: 'Confirm final pickup/delivery times', category: 'logistics' },
        { id: '3-5', label: 'Set aside items for first night at new place', category: 'essentials' },
      ];

    case '1_day':
      return [
        { id: '1-1', label: 'Final walkthrough of old place', category: 'logistics' },
        { id: '1-2', label: 'Pack remaining personal items', category: 'packing' },
        { id: '1-3', label: 'Charge devices and prepare for move day', category: 'essentials' },
        { id: '1-4', label: 'Confirm payment method ready for movers', category: 'logistics' },
        { id: '1-5', label: 'Keep keys, IDs, and important docs accessible', category: 'essentials' },
      ];
  }
}

/**
 * Get the prompt content for a specific prompt type
 */
export function getPromptContent(promptType: PromptType, daysUntilMove: number): Omit<MoveReminderPrompt, 'checklist'> {
  switch (promptType) {
    case '14_days':
      return {
        type: '14_days',
        daysUntilMove,
        title: '2 Weeks Until Moving Day',
        message: 'Start preparing now to avoid last-minute stress. Focus on packing non-essentials and confirming logistics.',
        urgency: 'low',
      };

    case '7_days':
      return {
        type: '7_days',
        daysUntilMove,
        title: '1 Week Until Moving Day',
        message: 'Time to pick up the pace! Most packing should be done by now. Review your progress and address any gaps.',
        urgency: 'medium',
      };

    case '3_days':
      return {
        type: '3_days',
        daysUntilMove,
        title: '3 Days Until Moving Day',
        message: 'The countdown is on! Focus on essentials and make sure nothing critical is left unprepared.',
        urgency: 'high',
      };

    case '1_day':
      return {
        type: '1_day',
        daysUntilMove,
        title: 'Moving Day Tomorrow!',
        message: 'Final preparations! Double-check everything is ready for a smooth move tomorrow.',
        urgency: 'critical',
      };
  }
}

/**
 * Build the complete prompt for a move reminder
 * Returns null if no prompt should be shown
 */
export function buildMoveReminderPrompt(
  moveDate: Date | string,
  now: Date = new Date()
): MoveReminderPrompt | null {
  const daysUntilMove = calculateDaysUntilMove(moveDate, now);
  const promptType = determinePromptType(daysUntilMove);

  if (!promptType) {
    return null;
  }

  const content = getPromptContent(promptType, daysUntilMove);
  const checklist = getChecklistForPrompt(promptType);

  return {
    ...content,
    checklist,
  };
}

/**
 * Check if a prompt should be shown based on dismissal/snooze status
 */
export function shouldShowPrompt(
  moveDate: Date | string | null,
  promptDismissedAt: Date | null,
  promptSnoozedUntil: Date | null,
  now: Date = new Date()
): boolean {
  // No move date set
  if (!moveDate) {
    return false;
  }

  // Prompt was permanently dismissed
  if (promptDismissedAt) {
    return false;
  }

  // Prompt is snoozed
  if (promptSnoozedUntil && promptSnoozedUntil > now) {
    return false;
  }

  // Check if we're within the prompt window
  const promptType = determinePromptType(calculateDaysUntilMove(moveDate, now));
  return promptType !== null;
}

/**
 * Calculate the snooze-until timestamp (1 day from now)
 */
export function calculateSnoozeUntil(now: Date = new Date()): Date {
  const snoozeUntil = new Date(now);
  snoozeUntil.setDate(snoozeUntil.getDate() + 1);
  return snoozeUntil;
}
