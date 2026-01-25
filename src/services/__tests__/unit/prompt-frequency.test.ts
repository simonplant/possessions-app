/**
 * PromptFrequencyService Tests
 * PROMPT-005: Prompt frequency settings
 */
import { PromptFrequencyService } from '@/services/prompt-frequency';
import { PromptCadence, PROMPT_LIMITS, AlertFrequency } from '@/db/schema/alerts';

// Mock database
const mockDb = {
  query: {
    userAlertPreferences: {
      findFirst: jest.fn(),
    },
  },
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  returning: jest.fn(),
};

// Mock AlertService
jest.mock('@/services/alert', () => ({
  AlertService: jest.fn().mockImplementation(() => ({
    getPreferences: jest.fn().mockResolvedValue({
      id: 'prefs-1',
      userId: 'user-1',
      alertsEnabled: true,
      promptCadence: 'BALANCED',
      quietHoursEnabled: true,
      quietHoursStart: 22,
      quietHoursEnd: 8,
      dailyPromptCount: 0,
      lastPromptDate: null,
      typeFrequencies: {
        VERIFICATION: 'DAILY',
        INSURANCE_GAP: 'WEEKLY',
        MOVE_PREP: 'REALTIME',
        VALUE_DEPRECIATION: 'WEEKLY',
        DATA_QUALITY: 'WEEKLY',
        TRACKER_BATTERY: 'REALTIME',
      },
      typePushSettings: {
        VERIFICATION: false,
        INSURANCE_GAP: false,
        MOVE_PREP: true,
        VALUE_DEPRECIATION: false,
        DATA_QUALITY: false,
        TRACKER_BATTERY: true,
      },
    }),
  })),
}));

describe('PromptFrequencyService', () => {
  let service: PromptFrequencyService;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset time to noon so we're not in quiet hours by default
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 0, 25, 12, 0, 0));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new PromptFrequencyService(mockDb as any);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('PROMPT_LIMITS', () => {
    it('AGGRESSIVE cadence has no limit (null)', () => {
      expect(PROMPT_LIMITS.AGGRESSIVE).toBeNull();
    });

    it('BALANCED cadence limits to 3 per day', () => {
      expect(PROMPT_LIMITS.BALANCED).toBe(3);
    });

    it('MINIMAL cadence limits to 1 per day', () => {
      expect(PROMPT_LIMITS.MINIMAL).toBe(1);
    });
  });

  describe('PromptCadence enum', () => {
    it('supports all required cadence values', () => {
      expect(PromptCadence.AGGRESSIVE).toBe('AGGRESSIVE');
      expect(PromptCadence.BALANCED).toBe('BALANCED');
      expect(PromptCadence.MINIMAL).toBe('MINIMAL');
    });
  });

  describe('getSettings', () => {
    it('returns correct settings structure', async () => {
      const settings = await service.getSettings('user-1');

      expect(settings).toHaveProperty('promptCadence');
      expect(settings).toHaveProperty('dailyLimit');
      expect(settings).toHaveProperty('quietHoursEnabled');
      expect(settings).toHaveProperty('quietHoursStart');
      expect(settings).toHaveProperty('quietHoursEnd');
      expect(settings).toHaveProperty('typeFrequencies');
      expect(settings).toHaveProperty('typePushSettings');
      expect(settings).toHaveProperty('dailyPromptCount');
      expect(settings).toHaveProperty('isInQuietHours');
      expect(settings).toHaveProperty('canShowPrompt');
      expect(settings).toHaveProperty('remainingPrompts');
    });

    it('calculates dailyLimit based on cadence', async () => {
      const settings = await service.getSettings('user-1');
      // Default is BALANCED = 3
      expect(settings.dailyLimit).toBe(3);
    });

    it('calculates remainingPrompts correctly', async () => {
      const settings = await service.getSettings('user-1');
      // Default count is 0, limit is 3
      expect(settings.remainingPrompts).toBe(3);
    });

    it('returns null remainingPrompts for AGGRESSIVE cadence', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'AGGRESSIVE',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.dailyLimit).toBeNull();
      expect(settings.remainingPrompts).toBeNull();
    });
  });

  describe('quiet hours detection', () => {
    it('detects when in quiet hours (evening)', async () => {
      // Set time to 11pm (23:00), which is between 22:00 and 08:00
      jest.setSystemTime(new Date(2026, 0, 25, 23, 0, 0));

      // Reset mock to ensure quiet hours are enabled
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: true,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // Create a new service instance with the updated mock
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const testService = new PromptFrequencyService(mockDb as any);
      const settings = await testService.getSettings('user-1');
      expect(settings.isInQuietHours).toBe(true);
      expect(settings.canShowPrompt).toBe(false);
    });

    it('detects when in quiet hours (early morning)', async () => {
      // Set time to 6am (06:00), which is between 22:00 and 08:00
      jest.setSystemTime(new Date(2026, 0, 25, 6, 0, 0));

      // Reset mock to ensure quiet hours are enabled
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: true,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // Create a new service instance with the updated mock
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const testService = new PromptFrequencyService(mockDb as any);
      const settings = await testService.getSettings('user-1');
      expect(settings.isInQuietHours).toBe(true);
      expect(settings.canShowPrompt).toBe(false);
    });

    it('detects when outside quiet hours', async () => {
      // Set time to noon (12:00), which is outside 22:00-08:00
      jest.setSystemTime(new Date(2026, 0, 25, 12, 0, 0));

      const settings = await service.getSettings('user-1');
      expect(settings.isInQuietHours).toBe(false);
    });

    it('handles disabled quiet hours', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // Set time to 11pm
      jest.setSystemTime(new Date(2026, 0, 25, 23, 0, 0));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.isInQuietHours).toBe(false);
      expect(settings.canShowPrompt).toBe(true);
    });

    it('handles non-wrapping quiet hours (e.g., 01:00-06:00)', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: true,
          quietHoursStart: 1, // 1am
          quietHoursEnd: 6, // 6am
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // Set time to 3am (should be in quiet hours)
      jest.setSystemTime(new Date(2026, 0, 25, 3, 0, 0));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.isInQuietHours).toBe(true);

      // Set time to 10am (should NOT be in quiet hours)
      jest.setSystemTime(new Date(2026, 0, 25, 10, 0, 0));

      const settings2 = await newService.getSettings('user-1');
      expect(settings2.isInQuietHours).toBe(false);
    });
  });

  describe('daily limit enforcement', () => {
    it('canShowPrompt is true when under limit', async () => {
      const settings = await service.getSettings('user-1');
      // Default: 0 prompts shown, limit is 3
      expect(settings.canShowPrompt).toBe(true);
    });

    it('canShowPrompt is false when at limit', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED', // Limit: 3
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 3, // At limit
          lastPromptDate: new Date(),
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.canShowPrompt).toBe(false);
      expect(settings.remainingPrompts).toBe(0);
    });

    it('canShowPrompt is false when over limit', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'MINIMAL', // Limit: 1
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 5, // Over limit
          lastPromptDate: new Date(),
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.canShowPrompt).toBe(false);
      expect(settings.remainingPrompts).toBe(0);
    });

    it('AGGRESSIVE cadence allows unlimited prompts', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'AGGRESSIVE',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 100, // Many prompts
          lastPromptDate: new Date(),
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.canShowPrompt).toBe(true);
      expect(settings.remainingPrompts).toBeNull();
    });
  });

  describe('daily count reset', () => {
    it('resets count on new day', async () => {
      const yesterday = new Date(2026, 0, 24, 15, 0, 0);
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 3,
          lastPromptDate: yesterday, // Yesterday
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // Today at noon
      jest.setSystemTime(new Date(2026, 0, 25, 12, 0, 0));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      // Count should be reset to 0
      expect(settings.dailyPromptCount).toBe(0);
      expect(settings.remainingPrompts).toBe(3);
      expect(settings.canShowPrompt).toBe(true);
    });
  });

  describe('updateSettings', () => {
    beforeEach(() => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: true,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {
            VERIFICATION: 'DAILY',
            INSURANCE_GAP: 'WEEKLY',
          },
          typePushSettings: {},
        }),
      }));
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([]);
    });

    it('validates quietHoursStart range', async () => {
      await expect(
        service.updateSettings('user-1', { quietHoursStart: 25 })
      ).rejects.toThrow('quietHoursStart must be between 0 and 23');

      await expect(
        service.updateSettings('user-1', { quietHoursStart: -1 })
      ).rejects.toThrow('quietHoursStart must be between 0 and 23');
    });

    it('validates quietHoursEnd range', async () => {
      await expect(
        service.updateSettings('user-1', { quietHoursEnd: 24 })
      ).rejects.toThrow('quietHoursEnd must be between 0 and 23');

      await expect(
        service.updateSettings('user-1', { quietHoursEnd: -5 })
      ).rejects.toThrow('quietHoursEnd must be between 0 and 23');
    });

    it('merges typeFrequencies with existing values', async () => {
      await service.updateSettings('user-1', {
        typeFrequencies: {
          VERIFICATION: 'NEVER' as AlertFrequency,
        },
      });

      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('isPromptTypeEnabled', () => {
    it('returns true for enabled types', async () => {
      const result = await service.isPromptTypeEnabled('user-1', 'VERIFICATION');
      expect(result).toBe(true);
    });

    it('returns false for disabled types', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {
            VERIFICATION: 'NEVER',
          },
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const result = await newService.isPromptTypeEnabled('user-1', 'VERIFICATION');
      expect(result).toBe(false);
    });
  });

  describe('alerts disabled', () => {
    it('canShowPrompt is false when alerts are globally disabled', async () => {
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: false, // Disabled
          promptCadence: 'BALANCED',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 0,
          lastPromptDate: null,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      const settings = await newService.getSettings('user-1');

      expect(settings.canShowPrompt).toBe(false);
    });
  });

  describe('recordPromptShown', () => {
    it('increments daily count', async () => {
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([]);

      await service.recordPromptShown('user-1');

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          dailyPromptCount: 1,
        })
      );
    });

    it('resets count on new day then increments', async () => {
      const yesterday = new Date(2026, 0, 24, 15, 0, 0);
      const { AlertService } = jest.requireMock('@/services/alert');
      AlertService.mockImplementation(() => ({
        getPreferences: jest.fn().mockResolvedValue({
          id: 'prefs-1',
          userId: 'user-1',
          alertsEnabled: true,
          promptCadence: 'BALANCED',
          quietHoursEnabled: false,
          quietHoursStart: 22,
          quietHoursEnd: 8,
          dailyPromptCount: 3, // Yesterday's count
          lastPromptDate: yesterday,
          typeFrequencies: {},
          typePushSettings: {},
        }),
      }));

      jest.setSystemTime(new Date(2026, 0, 25, 12, 0, 0)); // Today

      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockResolvedValue([]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new PromptFrequencyService(mockDb as any);
      await newService.recordPromptShown('user-1');

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          dailyPromptCount: 1, // Reset to 1 (first prompt of new day)
        })
      );
    });
  });
});
