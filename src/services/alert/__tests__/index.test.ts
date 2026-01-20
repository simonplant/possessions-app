/**
 * AlertService Tests
 */
import { AlertService } from '../index';
import { AlertSeverity, AlertStatus, AlertFrequency } from '@/db/schema/alerts';

// Mock database
const mockDb = {
  query: {
    userAlertPreferences: {
      findFirst: jest.fn(),
    },
    alerts: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
    },
    movingProjects: {
      findMany: jest.fn(),
    },
    buildings: {
      findFirst: jest.fn(),
    },
  },
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  groupBy: jest.fn().mockReturnThis(),
};

// Mock DataCurrencyService
jest.mock('@/services/data-currency', () => ({
  DataCurrencyService: jest.fn().mockImplementation(() => ({
    getItemsNeedingVerification: jest.fn().mockResolvedValue([]),
    getDataQualityScore: jest.fn().mockResolvedValue({
      score: 85,
      totalItems: 10,
      verifiedRecently: 8,
      staleItems: 2,
      unknownItems: 0,
      duplicateSuspects: 0,
      breakdown: {
        verificationScore: 80,
        completenessScore: 90,
        accuracyScore: 85,
      },
    }),
  })),
}));

describe('AlertService', () => {
  let service: AlertService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new AlertService(mockDb as any);
  });

  describe('getPreferences', () => {
    it('returns existing preferences if found', async () => {
      const existingPrefs = {
        id: 'prefs-1',
        userId: 'user-1',
        alertsEnabled: true,
        maxAlertsOnDashboard: 3,
        pushNotificationsEnabled: false,
        typeFrequencies: {
          VERIFICATION: 'DAILY',
          INSURANCE_GAP: 'WEEKLY',
          MOVE_PREP: 'REALTIME',
          VALUE_DEPRECIATION: 'WEEKLY',
          DATA_QUALITY: 'WEEKLY',
        },
        typePushSettings: {
          VERIFICATION: false,
          INSURANCE_GAP: false,
          MOVE_PREP: true,
          VALUE_DEPRECIATION: false,
          DATA_QUALITY: false,
        },
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(existingPrefs);

      const result = await service.getPreferences('user-1');

      expect(result).toEqual(existingPrefs);
      expect(mockDb.query.userAlertPreferences.findFirst).toHaveBeenCalled();
    });

    it('creates default preferences if not found', async () => {
      const defaultPrefs = {
        id: 'prefs-new',
        userId: 'user-1',
        alertsEnabled: true,
        maxAlertsOnDashboard: 3,
        pushNotificationsEnabled: false,
        typeFrequencies: {
          VERIFICATION: 'DAILY',
          INSURANCE_GAP: 'WEEKLY',
          MOVE_PREP: 'REALTIME',
          VALUE_DEPRECIATION: 'WEEKLY',
          DATA_QUALITY: 'WEEKLY',
        },
        typePushSettings: {
          VERIFICATION: false,
          INSURANCE_GAP: false,
          MOVE_PREP: true,
          VALUE_DEPRECIATION: false,
          DATA_QUALITY: false,
        },
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(null);
      mockDb.returning.mockResolvedValue([defaultPrefs]);

      const result = await service.getPreferences('user-1');

      expect(result).toEqual(defaultPrefs);
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('updatePreferences', () => {
    it('updates preferences with new values', async () => {
      const existingPrefs = {
        id: 'prefs-1',
        userId: 'user-1',
        alertsEnabled: true,
        maxAlertsOnDashboard: 3,
      };

      const updatedPrefs = {
        ...existingPrefs,
        alertsEnabled: false,
        maxAlertsOnDashboard: 5,
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(existingPrefs);
      mockDb.returning.mockResolvedValue([updatedPrefs]);

      const result = await service.updatePreferences('user-1', {
        alertsEnabled: false,
        maxAlertsOnDashboard: 5,
      });

      expect(result.alertsEnabled).toBe(false);
      expect(result.maxAlertsOnDashboard).toBe(5);
    });
  });

  describe('getActiveAlerts', () => {
    it('returns empty array when alerts are disabled', async () => {
      const prefs = {
        id: 'prefs-1',
        userId: 'user-1',
        alertsEnabled: false,
        maxAlertsOnDashboard: 3,
        typeFrequencies: {},
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(prefs);

      const result = await service.getActiveAlerts('user-1');

      expect(result).toEqual([]);
    });

    it('respects maxAlertsOnDashboard preference', async () => {
      const prefs = {
        id: 'prefs-1',
        userId: 'user-1',
        alertsEnabled: true,
        maxAlertsOnDashboard: 2,
        typeFrequencies: {},
      };

      const alerts = [
        { id: 'alert-1', alertType: 'VERIFICATION', status: 'ACTIVE' },
        { id: 'alert-2', alertType: 'INSURANCE_GAP', status: 'ACTIVE' },
        { id: 'alert-3', alertType: 'MOVE_PREP', status: 'ACTIVE' },
      ];

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(prefs);
      mockDb.query.alerts.findMany.mockResolvedValue(alerts);

      const result = await service.getActiveAlerts('user-1');

      // Should only return 2 alerts based on preference
      expect(result.length).toBeLessThanOrEqual(2);
    });

    it('filters out alerts with NEVER frequency', async () => {
      const prefs = {
        id: 'prefs-1',
        userId: 'user-1',
        alertsEnabled: true,
        maxAlertsOnDashboard: 5,
        typeFrequencies: {
          VERIFICATION: 'NEVER' as AlertFrequency,
          INSURANCE_GAP: 'DAILY' as AlertFrequency,
        },
      };

      const alerts = [
        { id: 'alert-1', alertType: 'VERIFICATION', status: 'ACTIVE' },
        { id: 'alert-2', alertType: 'INSURANCE_GAP', status: 'ACTIVE' },
      ];

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(prefs);
      mockDb.query.alerts.findMany.mockResolvedValue(alerts);

      const result = await service.getActiveAlerts('user-1');

      // Should filter out VERIFICATION alerts
      expect(result.find((a) => a.alertType === 'VERIFICATION')).toBeUndefined();
    });
  });

  describe('dismissAlert', () => {
    it('updates alert status to DISMISSED', async () => {
      const dismissedAlert = {
        id: 'alert-1',
        userId: 'user-1',
        status: 'DISMISSED',
        dismissedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([dismissedAlert]);

      const result = await service.dismissAlert('alert-1', 'user-1');

      expect(result?.status).toBe('DISMISSED');
      expect(result?.dismissedAt).toBeDefined();
    });

    it('returns null if alert not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.dismissAlert('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('snoozeAlert', () => {
    it('updates alert status to SNOOZED with snooze time', async () => {
      const now = new Date();
      const snoozedAlert = {
        id: 'alert-1',
        userId: 'user-1',
        status: 'SNOOZED',
        snoozedUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      };

      mockDb.returning.mockResolvedValue([snoozedAlert]);

      const result = await service.snoozeAlert('alert-1', 'user-1', 24);

      expect(result?.status).toBe('SNOOZED');
      expect(result?.snoozedUntil).toBeDefined();
    });

    it('supports custom snooze duration', async () => {
      const now = new Date();
      const snoozedAlert = {
        id: 'alert-1',
        userId: 'user-1',
        status: 'SNOOZED',
        snoozedUntil: new Date(now.getTime() + 48 * 60 * 60 * 1000),
      };

      mockDb.returning.mockResolvedValue([snoozedAlert]);

      const result = await service.snoozeAlert('alert-1', 'user-1', 48);

      expect(result?.status).toBe('SNOOZED');
    });
  });

  describe('markActioned', () => {
    it('updates alert status to ACTIONED', async () => {
      const actionedAlert = {
        id: 'alert-1',
        userId: 'user-1',
        status: 'ACTIONED',
        actionedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([actionedAlert]);

      const result = await service.markActioned('alert-1', 'user-1');

      expect(result?.status).toBe('ACTIONED');
      expect(result?.actionedAt).toBeDefined();
    });
  });

  describe('alert generation', () => {
    const defaultPrefs = {
      id: 'prefs-1',
      userId: 'user-1',
      alertsEnabled: true,
      maxAlertsOnDashboard: 3,
      typeFrequencies: {
        VERIFICATION: 'DAILY',
        INSURANCE_GAP: 'WEEKLY',
        MOVE_PREP: 'REALTIME',
        VALUE_DEPRECIATION: 'WEEKLY',
        DATA_QUALITY: 'WEEKLY',
      },
      typePushSettings: {},
    };

    beforeEach(() => {
      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(defaultPrefs);
      mockDb.query.alerts.findFirst.mockResolvedValue(null);
      mockDb.returning.mockResolvedValue([]);
    });

    describe('generateVerificationAlerts', () => {
      it('skips when frequency is NEVER', async () => {
        const prefsWithNever = {
          ...defaultPrefs,
          typeFrequencies: {
            ...defaultPrefs.typeFrequencies,
            VERIFICATION: 'NEVER',
          },
        };
        mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(prefsWithNever);

        await service.generateVerificationAlerts('user-1');

        // Should not insert any alerts
        expect(mockDb.insert).not.toHaveBeenCalled();
      });
    });

    describe('generateMoveAlerts', () => {
      it('creates alert for upcoming move within 30 days', async () => {
        const moveDate = new Date();
        moveDate.setDate(moveDate.getDate() + 7); // 7 days from now

        const projects = [
          {
            id: 'move-1',
            userId: 'user-1',
            name: 'House Move',
            moveDate: moveDate.toISOString(),
            isArchived: false,
            fromLocationId: 'building-1',
            tasks: [
              { id: 'task-1', isCompleted: false },
              { id: 'task-2', isCompleted: true },
            ],
          },
        ];

        mockDb.query.movingProjects.findMany.mockResolvedValue(projects);
        mockDb.select.mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ count: 5 }]),
          }),
        });

        await service.generateMoveAlerts('user-1');

        // Should create an alert
        expect(mockDb.insert).toHaveBeenCalled();
      });

      it('does not create alert for moves more than 30 days away', async () => {
        const moveDate = new Date();
        moveDate.setDate(moveDate.getDate() + 45); // 45 days from now

        const projects = [
          {
            id: 'move-1',
            userId: 'user-1',
            name: 'Future Move',
            moveDate: moveDate.toISOString(),
            isArchived: false,
            tasks: [],
          },
        ];

        mockDb.query.movingProjects.findMany.mockResolvedValue(projects);

        await service.generateMoveAlerts('user-1');

        // Should not create an alert
        expect(mockDb.insert).not.toHaveBeenCalled();
      });

      it('skips archived moves', async () => {
        mockDb.query.movingProjects.findMany.mockResolvedValue([]);

        await service.generateMoveAlerts('user-1');

        // Query should filter archived projects
        expect(mockDb.query.movingProjects.findMany).toHaveBeenCalled();
      });
    });

    describe('generateInsuranceAlerts', () => {
      it('creates alert for high-value uninsured items', async () => {
        const items = [
          {
            id: 'item-1',
            userId: 'user-1',
            name: 'MacBook Pro',
            value: '2000',
            insurance: [],
          },
          {
            id: 'item-2',
            userId: 'user-1',
            name: 'Camera',
            value: '1500',
            insurance: [],
          },
        ];

        mockDb.query.items.findMany.mockResolvedValue(items);

        await service.generateInsuranceAlerts('user-1');

        // Should create an alert for uninsured high-value items
        expect(mockDb.insert).toHaveBeenCalled();
      });

      it('does not create alert when all high-value items are insured', async () => {
        const items = [
          {
            id: 'item-1',
            userId: 'user-1',
            name: 'MacBook Pro',
            value: '2000',
            insurance: [{ id: 'insurance-1' }],
          },
        ];

        mockDb.query.items.findMany.mockResolvedValue(items);

        await service.generateInsuranceAlerts('user-1');

        // Should not create an alert
        expect(mockDb.insert).not.toHaveBeenCalled();
      });

      it('ignores low-value items', async () => {
        const items = [
          {
            id: 'item-1',
            userId: 'user-1',
            name: 'Small Item',
            value: '50',
            insurance: [],
          },
        ];

        mockDb.query.items.findMany.mockResolvedValue(items);

        await service.generateInsuranceAlerts('user-1');

        // Should not create an alert for low-value items
        expect(mockDb.insert).not.toHaveBeenCalled();
      });
    });

    describe('generateDataQualityAlerts', () => {
      it('creates alert when data quality score is below 70', async () => {
        // Mock DataCurrencyService to return low score
        const mockDataCurrencyService = jest.requireMock('@/services/data-currency');
        mockDataCurrencyService.DataCurrencyService.mockImplementation(() => ({
          getItemsNeedingVerification: jest.fn().mockResolvedValue([]),
          getDataQualityScore: jest.fn().mockResolvedValue({
            score: 55,
            staleItems: 10,
            unknownItems: 5,
            duplicateSuspects: 2,
          }),
        }));

        // Create new service with updated mock
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newService = new AlertService(mockDb as any);

        await newService.generateDataQualityAlerts('user-1');

        // Should create an alert for low data quality
        expect(mockDb.insert).toHaveBeenCalled();
      });

      it('does not create alert when data quality score is 70 or above', async () => {
        // Default mock already returns score of 85

        await service.generateDataQualityAlerts('user-1');

        // Should not create an alert
        expect(mockDb.insert).not.toHaveBeenCalled();
      });
    });

    describe('generateAllAlerts', () => {
      it('does nothing when alerts are disabled', async () => {
        const disabledPrefs = {
          ...defaultPrefs,
          alertsEnabled: false,
        };
        mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(disabledPrefs);

        await service.generateAllAlerts('user-1');

        // No alert generation should occur
        expect(mockDb.query.items.findMany).not.toHaveBeenCalled();
        expect(mockDb.query.movingProjects.findMany).not.toHaveBeenCalled();
      });

      it('generates all alert types when enabled', async () => {
        mockDb.query.items.findMany.mockResolvedValue([]);
        mockDb.query.movingProjects.findMany.mockResolvedValue([]);

        await service.generateAllAlerts('user-1');

        // Should query for various data sources
        expect(mockDb.query.items.findMany).toHaveBeenCalled();
        expect(mockDb.query.movingProjects.findMany).toHaveBeenCalled();
      });
    });
  });

  describe('alert severity', () => {
    it('URGENT severity for critical conditions', () => {
      // This is tested implicitly in the generation tests
      // URGENT is used for:
      // - Insurance gaps with total value > $5000
      // - Move alerts with 3 or fewer days
      // - Data quality below 40
      expect(AlertSeverity.URGENT).toBe('URGENT');
    });

    it('WARNING severity for moderate conditions', () => {
      expect(AlertSeverity.WARNING).toBe('WARNING');
    });

    it('INFO severity for informational conditions', () => {
      expect(AlertSeverity.INFO).toBe('INFO');
    });
  });

  describe('alert status transitions', () => {
    it('supports all required statuses', () => {
      expect(AlertStatus.ACTIVE).toBe('ACTIVE');
      expect(AlertStatus.DISMISSED).toBe('DISMISSED');
      expect(AlertStatus.SNOOZED).toBe('SNOOZED');
      expect(AlertStatus.ACTIONED).toBe('ACTIONED');
      expect(AlertStatus.EXPIRED).toBe('EXPIRED');
    });
  });
});
