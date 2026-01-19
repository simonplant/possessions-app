import {
  calculateDaysUntilMove,
  determinePromptType,
  buildMoveReminderPrompt,
  shouldShowPrompt,
  calculateSnoozeUntil,
  getChecklistForPrompt,
  getPromptContent,
  PROMPT_THRESHOLDS,
} from '../move-reminder';

describe('move-reminder', () => {
  // Use a fixed date for consistent tests - using UTC to avoid timezone issues
  const now = new Date('2026-01-15T12:00:00Z');

  describe('calculateDaysUntilMove', () => {
    it('returns 0 when move date is today', () => {
      const moveDate = new Date('2026-01-15T00:00:00Z');
      expect(calculateDaysUntilMove(moveDate, now)).toBe(0);
    });

    it('returns positive days for future move date', () => {
      const moveDate = new Date('2026-01-20T00:00:00Z');
      expect(calculateDaysUntilMove(moveDate, now)).toBe(5);
    });

    it('returns negative days for past move date', () => {
      const moveDate = new Date('2026-01-10T00:00:00Z');
      expect(calculateDaysUntilMove(moveDate, now)).toBe(-5);
    });

    it('handles string date input', () => {
      // String dates without time are treated as UTC midnight
      expect(calculateDaysUntilMove('2026-01-22T00:00:00Z', now)).toBe(7);
    });

    it('handles exactly 14 days', () => {
      const moveDate = new Date('2026-01-29T00:00:00Z');
      expect(calculateDaysUntilMove(moveDate, now)).toBe(14);
    });

    it('normalizes to midnight to avoid timezone issues', () => {
      const moveDateMorning = new Date('2026-01-20T06:00:00Z');
      const moveDateEvening = new Date('2026-01-20T22:00:00Z');
      const nowMorning = new Date('2026-01-15T06:00:00Z');
      const nowEvening = new Date('2026-01-15T22:00:00Z');

      // All combinations should give the same result
      expect(calculateDaysUntilMove(moveDateMorning, nowMorning)).toBe(5);
      expect(calculateDaysUntilMove(moveDateEvening, nowMorning)).toBe(5);
      expect(calculateDaysUntilMove(moveDateMorning, nowEvening)).toBe(5);
      expect(calculateDaysUntilMove(moveDateEvening, nowEvening)).toBe(5);
    });
  });

  describe('determinePromptType', () => {
    it('returns null for move dates more than 14 days away', () => {
      expect(determinePromptType(15)).toBeNull();
      expect(determinePromptType(30)).toBeNull();
      expect(determinePromptType(100)).toBeNull();
    });

    it('returns null for past move dates', () => {
      expect(determinePromptType(-1)).toBeNull();
      expect(determinePromptType(-10)).toBeNull();
    });

    it('returns 14_days for 8-14 days before move', () => {
      expect(determinePromptType(14)).toBe('14_days');
      expect(determinePromptType(10)).toBe('14_days');
      expect(determinePromptType(8)).toBe('14_days');
    });

    it('returns 7_days for 4-7 days before move', () => {
      expect(determinePromptType(7)).toBe('7_days');
      expect(determinePromptType(5)).toBe('7_days');
      expect(determinePromptType(4)).toBe('7_days');
    });

    it('returns 3_days for 2-3 days before move', () => {
      expect(determinePromptType(3)).toBe('3_days');
      expect(determinePromptType(2)).toBe('3_days');
    });

    it('returns 1_day for 0-1 days before move', () => {
      expect(determinePromptType(1)).toBe('1_day');
      expect(determinePromptType(0)).toBe('1_day');
    });
  });

  describe('getChecklistForPrompt', () => {
    it('returns 5 checklist items for each prompt type', () => {
      expect(getChecklistForPrompt('14_days')).toHaveLength(5);
      expect(getChecklistForPrompt('7_days')).toHaveLength(5);
      expect(getChecklistForPrompt('3_days')).toHaveLength(5);
      expect(getChecklistForPrompt('1_day')).toHaveLength(5);
    });

    it('returns items with required fields', () => {
      const checklist = getChecklistForPrompt('14_days');
      checklist.forEach((item) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('label');
        expect(item).toHaveProperty('category');
        expect(['packing', 'logistics', 'utilities', 'essentials']).toContain(item.category);
      });
    });

    it('returns unique IDs for all items', () => {
      const allItems = [
        ...getChecklistForPrompt('14_days'),
        ...getChecklistForPrompt('7_days'),
        ...getChecklistForPrompt('3_days'),
        ...getChecklistForPrompt('1_day'),
      ];
      const ids = allItems.map((item) => item.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });
  });

  describe('getPromptContent', () => {
    it('returns appropriate urgency levels', () => {
      expect(getPromptContent('14_days', 14).urgency).toBe('low');
      expect(getPromptContent('7_days', 7).urgency).toBe('medium');
      expect(getPromptContent('3_days', 3).urgency).toBe('high');
      expect(getPromptContent('1_day', 1).urgency).toBe('critical');
    });

    it('includes title and message', () => {
      const content = getPromptContent('7_days', 7);
      expect(content.title).toBeTruthy();
      expect(content.message).toBeTruthy();
      expect(content.type).toBe('7_days');
      expect(content.daysUntilMove).toBe(7);
    });
  });

  describe('buildMoveReminderPrompt', () => {
    it('returns null for move dates more than 14 days away', () => {
      const moveDate = new Date('2026-02-01T00:00:00Z'); // 17 days away
      expect(buildMoveReminderPrompt(moveDate, now)).toBeNull();
    });

    it('returns null for past move dates', () => {
      const moveDate = new Date('2026-01-10T00:00:00Z');
      expect(buildMoveReminderPrompt(moveDate, now)).toBeNull();
    });

    it('returns complete prompt for valid move dates', () => {
      const moveDate = new Date('2026-01-22T00:00:00Z'); // 7 days away
      const prompt = buildMoveReminderPrompt(moveDate, now);

      expect(prompt).not.toBeNull();
      expect(prompt!.type).toBe('7_days');
      expect(prompt!.daysUntilMove).toBe(7);
      expect(prompt!.title).toBeTruthy();
      expect(prompt!.message).toBeTruthy();
      expect(prompt!.checklist).toHaveLength(5);
      expect(prompt!.urgency).toBe('medium');
    });

    it('handles string date input', () => {
      const prompt = buildMoveReminderPrompt('2026-01-16T00:00:00Z', now);
      expect(prompt).not.toBeNull();
      expect(prompt!.type).toBe('1_day');
    });
  });

  describe('shouldShowPrompt', () => {
    it('returns false when no move date', () => {
      expect(shouldShowPrompt(null, null, null, now)).toBe(false);
    });

    it('returns false when prompt was dismissed', () => {
      const moveDate = new Date('2026-01-22T00:00:00Z');
      const dismissedAt = new Date('2026-01-10T00:00:00Z');
      expect(shouldShowPrompt(moveDate, dismissedAt, null, now)).toBe(false);
    });

    it('returns false when prompt is snoozed', () => {
      const moveDate = new Date('2026-01-22T00:00:00Z');
      const snoozedUntil = new Date('2026-01-16T00:00:00Z'); // Tomorrow
      expect(shouldShowPrompt(moveDate, null, snoozedUntil, now)).toBe(false);
    });

    it('returns true when snooze has expired', () => {
      const moveDate = new Date('2026-01-22T00:00:00Z');
      const snoozedUntil = new Date('2026-01-14T00:00:00Z'); // Yesterday
      expect(shouldShowPrompt(moveDate, null, snoozedUntil, now)).toBe(true);
    });

    it('returns true for valid move date within window', () => {
      const moveDate = new Date('2026-01-22T00:00:00Z');
      expect(shouldShowPrompt(moveDate, null, null, now)).toBe(true);
    });

    it('returns false for move date outside window', () => {
      const moveDate = new Date('2026-02-15T00:00:00Z'); // 31 days away
      expect(shouldShowPrompt(moveDate, null, null, now)).toBe(false);
    });
  });

  describe('calculateSnoozeUntil', () => {
    it('returns date 1 day from now', () => {
      const snoozeUntil = calculateSnoozeUntil(now);
      const expectedDate = new Date(now);
      expectedDate.setDate(expectedDate.getDate() + 1);

      expect(snoozeUntil.getDate()).toBe(expectedDate.getDate());
      expect(snoozeUntil.getMonth()).toBe(expectedDate.getMonth());
      expect(snoozeUntil.getFullYear()).toBe(expectedDate.getFullYear());
    });
  });

  describe('PROMPT_THRESHOLDS', () => {
    it('contains expected thresholds in order', () => {
      expect(PROMPT_THRESHOLDS).toEqual([14, 7, 3, 1]);
    });
  });
});
