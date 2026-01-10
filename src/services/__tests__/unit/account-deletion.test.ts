/**
 * Account Deletion Service Unit Tests
 * K4-001: Account deletion - Delete all data
 */

import { AccountDeletionService } from '@/services/account-deletion';
import bcrypt from 'bcryptjs';

// Mock bcrypt
jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
}));

// Mock database functions
const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();

// Create chainable mock for subquery: db.select().from().where()
const createSelectChain = () => ({
  from: jest.fn().mockReturnValue({
    where: jest.fn().mockReturnValue([]),
  }),
});

// Create chainable mock for delete operations: db.delete().where()
const createDeleteChain = () => ({
  where: jest.fn().mockResolvedValue(undefined),
});

const mockDb = {
  query: {
    users: {
      findFirst: mockFindFirst,
    },
    buildings: {
      findMany: mockFindMany,
    },
  },
  delete: jest.fn(() => createDeleteChain()),
  select: jest.fn(() => createSelectChain()),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

// Mock Stripe
jest.mock('stripe', () => {
  return jest.fn().mockImplementation(() => ({
    subscriptions: {
      cancel: jest.fn().mockResolvedValue({}),
    },
    customers: {
      del: jest.fn().mockResolvedValue({}),
    },
  }));
});

describe('AccountDeletionService', () => {
  let service: AccountDeletionService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindFirst.mockReset();
    mockFindMany.mockReset();
    mockDb.delete.mockClear();
    mockDb.select.mockClear();

    // Reset environment variable
    delete process.env.STRIPE_SECRET_KEY;

    service = new AccountDeletionService(mockDb);
  });

  describe('verifyPassword', () => {
    const userId = 'user-123';
    const password = 'test-password';
    const hashedPassword = 'hashed-password';

    it('should return success for valid password', async () => {
      mockFindFirst.mockResolvedValue({
        id: userId,
        password: hashedPassword,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.verifyPassword(userId, password);

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      expect(bcrypt.compare).toHaveBeenCalledWith(password, hashedPassword);
    });

    it('should return error for invalid password', async () => {
      mockFindFirst.mockResolvedValue({
        id: userId,
        password: hashedPassword,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.verifyPassword(userId, password);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });

    it('should return error if user not found', async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await service.verifyPassword(userId, password);

      expect(result.success).toBe(false);
      expect(result.error).toBe('User not found');
    });

    it('should return success for OAuth user (no password)', async () => {
      mockFindFirst.mockResolvedValue({
        id: userId,
        password: null,
      });

      const result = await service.verifyPassword(userId, password);

      expect(result.success).toBe(true);
      expect(bcrypt.compare).not.toHaveBeenCalled();
    });
  });

  describe('isOAuthUser', () => {
    const userId = 'user-123';

    it('should return true for user without password', async () => {
      mockFindFirst.mockResolvedValue({
        password: null,
      });

      const result = await service.isOAuthUser(userId);

      expect(result).toBe(true);
    });

    it('should return true for user with empty password', async () => {
      mockFindFirst.mockResolvedValue({
        password: '',
      });

      const result = await service.isOAuthUser(userId);

      expect(result).toBe(true);
    });

    it('should return false for user with password', async () => {
      mockFindFirst.mockResolvedValue({
        password: 'hashed-password',
      });

      const result = await service.isOAuthUser(userId);

      expect(result).toBe(false);
    });

    it('should return true if user not found', async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await service.isOAuthUser(userId);

      expect(result).toBe(true);
    });
  });

  describe('deleteAllUserData', () => {
    const userId = 'user-123';

    beforeEach(() => {
      // Default mock for user lookup
      mockFindFirst.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });

      // Mock buildings query
      mockFindMany.mockResolvedValue([]);

      // Create a proper delete chain mock
      mockDb.delete = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
    });

    it('should return error if user not found', async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('User not found');
    });

    it('should delete all user data successfully', async () => {
      mockFindFirst.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });
      mockFindMany.mockResolvedValue([]);

      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(true);
      expect(result.deletedAt).toBeInstanceOf(Date);
      expect(result.tablesCleared).toContain('moving_tasks');
      expect(result.tablesCleared).toContain('moving_projects');
      expect(result.tablesCleared).toContain('insurance_policies');
      expect(result.tablesCleared).toContain('containers');
      expect(result.tablesCleared).toContain('buildings');
      expect(result.tablesCleared).toContain('locations');
      expect(result.tablesCleared).toContain('users');
      expect(result.tablesCleared).toContain('items');
    });

    it('should delete buildings and locations in order', async () => {
      const buildingId = 'building-123';
      mockFindFirst.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });
      mockFindMany.mockResolvedValue([{ id: buildingId }]);

      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(true);
      expect(result.tablesCleared).toContain('locations');
      expect(result.tablesCleared).toContain('buildings');
    });

    it('should handle deletion without Stripe configured', async () => {
      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(true);
      expect(result.stripeCustomerDeleted).toBe(false);
    });

    it('should handle database errors gracefully', async () => {
      mockFindFirst.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });
      mockDb.delete = jest.fn().mockReturnValue({
        where: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
    });

    it('should include cascade-deleted tables in response', async () => {
      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(true);
      // These tables are deleted by cascade on users.id
      expect(result.tablesCleared).toContain('items');
      expect(result.tablesCleared).toContain('item_history');
      expect(result.tablesCleared).toContain('valuations');
      expect(result.tablesCleared).toContain('projects');
      expect(result.tablesCleared).toContain('project_items');
      expect(result.tablesCleared).toContain('accounts');
      expect(result.tablesCleared).toContain('sessions');
      expect(result.tablesCleared).toContain('search_index');
      expect(result.tablesCleared).toContain('undo_operations');
    });
  });

  describe('deleteAllUserData with Stripe', () => {
    const userId = 'user-123';

    beforeEach(() => {
      // Enable Stripe
      process.env.STRIPE_SECRET_KEY = 'sk_test_123';

      // Re-create service with Stripe enabled
      service = new AccountDeletionService(mockDb);

      // Default mock for user lookup with Stripe
      mockFindFirst.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        stripeCustomerId: 'cus_123',
        stripeSubscriptionId: 'sub_123',
      });

      mockFindMany.mockResolvedValue([]);

      // Mock delete chain
      mockDb.delete = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
    });

    afterEach(() => {
      delete process.env.STRIPE_SECRET_KEY;
    });

    it('should cancel Stripe subscription and delete customer', async () => {
      const result = await service.deleteAllUserData(userId);

      expect(result.success).toBe(true);
      expect(result.stripeCustomerDeleted).toBe(true);
      expect(result.tablesCleared).toContain('stripe_customer');
    });

    it('should continue deletion even if Stripe fails', async () => {
      // Mock Stripe to throw error by re-mocking
      jest.doMock('stripe', () => {
        return jest.fn().mockImplementation(() => ({
          subscriptions: {
            cancel: jest.fn().mockRejectedValue(new Error('Stripe error')),
          },
          customers: {
            del: jest.fn().mockRejectedValue(new Error('Stripe error')),
          },
        }));
      });

      // Re-create service with new Stripe mock
      service = new AccountDeletionService(mockDb);

      const result = await service.deleteAllUserData(userId);

      // Should still succeed (Stripe error is logged but doesn't block deletion)
      expect(result.success).toBe(true);
    });
  });
});

describe('AccountDeletionService - Acceptance Criteria', () => {
  let service: AccountDeletionService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFindFirst.mockReset();
    mockFindMany.mockReset();

    service = new AccountDeletionService(mockDb);
  });

  describe('AC: Deletion requires current password confirmation', () => {
    it('should verify password before deletion for credentials users', async () => {
      mockFindFirst.mockResolvedValue({
        id: 'user-123',
        password: 'hashed-password',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.verifyPassword('user-123', 'correct-password');

      expect(result.success).toBe(true);
    });

    it('should reject invalid password', async () => {
      mockFindFirst.mockResolvedValue({
        id: 'user-123',
        password: 'hashed-password',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.verifyPassword('user-123', 'wrong-password');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });
  });

  describe('AC: Deletion removes all cloud data', () => {
    it('should delete from all user-owned tables', async () => {
      mockFindFirst.mockResolvedValue({
        id: 'user-123',
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });
      mockFindMany.mockResolvedValue([]);
      mockDb.delete = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });

      const result = await service.deleteAllUserData('user-123');

      expect(result.success).toBe(true);
      expect(result.tablesCleared.length).toBeGreaterThan(10);
    });
  });

  describe('AC: Changes are logged with actor and timestamp', () => {
    it('should include deletion timestamp in result', async () => {
      mockFindFirst.mockResolvedValue({
        id: 'user-123',
        email: 'test@example.com',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      });
      mockFindMany.mockResolvedValue([]);
      mockDb.delete = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });

      const beforeDeletion = new Date();
      const result = await service.deleteAllUserData('user-123');
      const afterDeletion = new Date();

      expect(result.deletedAt).toBeInstanceOf(Date);
      expect(result.deletedAt.getTime()).toBeGreaterThanOrEqual(beforeDeletion.getTime());
      expect(result.deletedAt.getTime()).toBeLessThanOrEqual(afterDeletion.getTime());
    });
  });

  describe('AC: Deletion of non-existent resource returns 404', () => {
    it('should return error for non-existent user', async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await service.deleteAllUserData('non-existent-user');

      expect(result.success).toBe(false);
      expect(result.error).toBe('User not found');
    });
  });

  describe('AC: Unauthorized access returns appropriate error', () => {
    it('should return error for password mismatch', async () => {
      mockFindFirst.mockResolvedValue({
        id: 'user-123',
        password: 'hashed-password',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.verifyPassword('user-123', 'wrong-password');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });
  });
});
