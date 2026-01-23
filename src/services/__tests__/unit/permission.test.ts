/**
 * Permission Service Unit Tests
 * L3-001: Permission management - Control sharing
 */

import {
  PermissionService,
  PermissionLevel,
  SharedResourceType,
} from '@/services/permission';

describe('PermissionService', () => {
  describe('Permission Level Constants', () => {
    it('should define view permission level', () => {
      expect(PermissionLevel.VIEW).toBe('view');
    });

    it('should define edit permission level', () => {
      expect(PermissionLevel.EDIT).toBe('edit');
    });

    it('should define admin permission level', () => {
      expect(PermissionLevel.ADMIN).toBe('admin');
    });

    it('should have exactly 3 permission levels', () => {
      expect(Object.keys(PermissionLevel)).toHaveLength(3);
    });
  });

  describe('Shared Resource Type Constants', () => {
    it('should define location resource type', () => {
      expect(SharedResourceType.LOCATION).toBe('location');
    });

    it('should define container resource type', () => {
      expect(SharedResourceType.CONTAINER).toBe('container');
    });

    it('should define all resource type', () => {
      expect(SharedResourceType.ALL).toBe('all');
    });

    it('should have exactly 3 resource types', () => {
      expect(Object.keys(SharedResourceType)).toHaveLength(3);
    });
  });

  describe('Grant Permission Validation', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue({ role: 'admin' }),
          },
          locations: {
            findFirst: jest.fn().mockResolvedValue({ id: 'location-1', name: 'Home' }),
          },
          containers: {
            findFirst: jest.fn().mockResolvedValue({ id: 'container-1', name: 'Box 1' }),
          },
          resourcePermissions: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
          },
        },
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            onConflictDoUpdate: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{
                id: 'permission-1',
                householdId: 'household-1',
                grantedToUserId: 'user-2',
                permissionLevel: 'view',
                resourceType: 'all',
              }]),
            }),
          }),
        }),
      };
      service = new PermissionService(mockDb as never);
    });

    it('should reject empty householdId', async () => {
      const result = await service.grantPermission({
        householdId: '',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.validationErrors).toBeDefined();
        const error = result.validationErrors?.find(e => e.field === 'householdId');
        expect(error).toBeDefined();
        expect(error?.message).toBe('Household ID is required');
      }
    });

    it('should reject empty grantedToUserId', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: '',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'grantedToUserId');
        expect(error).toBeDefined();
        expect(error?.message).toBe('User ID is required');
      }
    });

    it('should reject empty grantedByUserId', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: '',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'grantedByUserId');
        expect(error).toBeDefined();
        expect(error?.message).toBe('Granting user ID is required');
      }
    });

    it('should reject invalid permission level', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: 'invalid' as PermissionLevel,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'permissionLevel');
        expect(error).toBeDefined();
      }
    });

    it('should reject invalid resource type', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: 'invalid' as SharedResourceType,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'resourceType');
        expect(error).toBeDefined();
      }
    });

    it('should require resourceId for location type', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.LOCATION,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'resourceId');
        expect(error).toBeDefined();
        expect(error?.message).toContain('location');
      }
    });

    it('should require resourceId for container type', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.CONTAINER,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.validationErrors?.find(e => e.field === 'resourceId');
        expect(error).toBeDefined();
        expect(error?.message).toContain('container');
      }
    });

    it('should not require resourceId for all type', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(true);
    });

    it('should reject if target user is not a household member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst
        .mockResolvedValueOnce({ role: 'admin' }) // granter
        .mockResolvedValueOnce(null); // grantee

      // Need to reorder mock for this test
      const originalFindFirst = (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst;
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst = jest.fn()
        .mockResolvedValueOnce(null) // grantee not found
        .mockResolvedValueOnce({ role: 'admin' }); // granter found

      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Target user is not a member of this household');
      }

      // Restore mock
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst = originalFindFirst;
    });

    it('should reject if granting user is not an admin', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst = jest.fn()
        .mockResolvedValueOnce({ role: 'viewer' }) // grantee
        .mockResolvedValueOnce({ role: 'editor' }); // granter is not admin

      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Only admins can grant permissions');
      }
    });

    it('should accept valid permission grant', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.ALL,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.id).toBe('permission-1');
        expect(result.data.permissionLevel).toBe('view');
      }
    });

    it('should accept location-scoped permission with valid resourceId', async () => {
      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.EDIT,
        resourceType: SharedResourceType.LOCATION,
        resourceId: 'location-1',
      });

      expect(result.success).toBe(true);
    });

    it('should reject if location does not exist', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).locations.findFirst.mockResolvedValue(null);

      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.LOCATION,
        resourceId: 'nonexistent-location',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Location not found');
      }
    });

    it('should reject if container does not exist', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).containers.findFirst.mockResolvedValue(null);

      const result = await service.grantPermission({
        householdId: 'household-1',
        grantedToUserId: 'user-2',
        grantedByUserId: 'user-1',
        permissionLevel: PermissionLevel.VIEW,
        resourceType: SharedResourceType.CONTAINER,
        resourceId: 'nonexistent-container',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Container not found');
      }
    });
  });

  describe('Revoke Permission', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue({ role: 'admin' }),
          },
          resourcePermissions: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'permission-1',
              householdId: 'household-1',
              grantedToUserId: 'user-2',
              permissionLevel: 'view',
              resourceType: 'all',
            }),
          },
        },
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{}]),
          }),
        }),
      };
      service = new PermissionService(mockDb as never);
    });

    it('should revoke permission successfully', async () => {
      const result = await service.revokePermission({
        permissionId: 'permission-1',
        householdId: 'household-1',
        revokedByUserId: 'user-1',
      });

      expect(result.success).toBe(true);
    });

    it('should reject if revoking user is not an admin', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst
        .mockResolvedValue({ role: 'editor' });

      const result = await service.revokePermission({
        permissionId: 'permission-1',
        householdId: 'household-1',
        revokedByUserId: 'user-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Only admins can revoke permissions');
      }
    });

    it('should return error if permission not found', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).resourcePermissions.findFirst
        .mockResolvedValue(null);

      const result = await service.revokePermission({
        permissionId: 'nonexistent',
        householdId: 'household-1',
        revokedByUserId: 'user-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Permission not found');
      }
    });
  });

  describe('Get Household Permissions', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockResolvedValue([
                  {
                    permission: {
                      id: 'permission-1',
                      householdId: 'household-1',
                      permissionLevel: 'view',
                    },
                    grantedTo: { id: 'user-2', name: 'User 2', email: 'user2@test.com' },
                  },
                ]),
              }),
            }),
          }),
        }),
      };
      service = new PermissionService(mockDb as never);
    });

    it('should return household permissions with user details', async () => {
      const result = await service.getHouseholdPermissions('household-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.length).toBe(1);
        expect(result.data[0].grantedTo?.name).toBe('User 2');
      }
    });
  });

  describe('Get User Permissions', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          resourcePermissions: {
            findMany: jest.fn().mockResolvedValue([
              {
                id: 'permission-1',
                householdId: 'household-1',
                grantedToUserId: 'user-2',
                permissionLevel: 'view',
                resourceType: 'all',
              },
              {
                id: 'permission-2',
                householdId: 'household-1',
                grantedToUserId: 'user-2',
                permissionLevel: 'edit',
                resourceType: 'location',
                resourceId: 'location-1',
              },
            ]),
          },
        },
      };
      service = new PermissionService(mockDb as never);
    });

    it('should return user permissions', async () => {
      const result = await service.getUserPermissions('household-1', 'user-2');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.length).toBe(2);
      }
    });
  });

  describe('Check Resource Sharing Status', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          resourcePermissions: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'permission-1',
              permissionLevel: 'view',
            }),
            findMany: jest.fn().mockResolvedValue([
              { resourceType: 'location', resourceId: 'location-1' },
            ]),
          },
        },
      };
      service = new PermissionService(mockDb as never);
    });

    it('should return true if resource is shared', async () => {
      const isShared = await service.isResourceShared(
        'household-1',
        SharedResourceType.LOCATION,
        'location-1'
      );

      expect(isShared).toBe(true);
    });

    it('should return false if resource is not shared', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).resourcePermissions.findFirst
        .mockResolvedValue(null);

      const isShared = await service.isResourceShared(
        'household-1',
        SharedResourceType.LOCATION,
        'location-1'
      );

      expect(isShared).toBe(false);
    });

    it('should get sharing status for multiple resources', async () => {
      const result = await service.getResourceSharingStatus('household-1', [
        { type: SharedResourceType.LOCATION, id: 'location-1' },
        { type: SharedResourceType.LOCATION, id: 'location-2' },
      ]);

      expect(result).toBeInstanceOf(Map);
      const loc1Status = result.get('location:location-1');
      expect(loc1Status?.isShared).toBe(true);
    });
  });

  describe('Get Effective Permission', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue({ role: 'editor' }),
          },
          resourcePermissions: {
            findMany: jest.fn().mockResolvedValue([]),
          },
        },
      };
      service = new PermissionService(mockDb as never);
    });

    it('should return admin for admin role', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst
        .mockResolvedValue({ role: 'admin' });

      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'user-1',
      });

      expect(result).toBe(PermissionLevel.ADMIN);
    });

    it('should return edit for editor role without explicit permissions', async () => {
      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'user-1',
      });

      expect(result).toBe(PermissionLevel.EDIT);
    });

    it('should return view for viewer role without explicit permissions', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst
        .mockResolvedValue({ role: 'viewer' });

      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'user-1',
      });

      expect(result).toBe(PermissionLevel.VIEW);
    });

    it('should return null for non-member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst
        .mockResolvedValue(null);

      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'non-member',
      });

      expect(result).toBeNull();
    });

    it('should return highest applicable permission from explicit grants', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).resourcePermissions.findMany
        .mockResolvedValue([
          { resourceType: 'all', resourceId: null, permissionLevel: 'admin' },
        ]);

      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'user-1',
      });

      expect(result).toBe(PermissionLevel.ADMIN);
    });
  });

  describe('Error Handling', () => {
    let service: PermissionService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockRejectedValue(new Error('Database error')),
          },
          resourcePermissions: {
            findFirst: jest.fn().mockRejectedValue(new Error('Database error')),
            findMany: jest.fn().mockRejectedValue(new Error('Database error')),
          },
        },
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockRejectedValue(new Error('Database error')),
              }),
            }),
          }),
        }),
      };
      service = new PermissionService(mockDb as never);
    });

    it('should handle database error in getHouseholdPermissions', async () => {
      const result = await service.getHouseholdPermissions('household-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Database error');
      }
    });

    it('should handle database error in getUserPermissions', async () => {
      const result = await service.getUserPermissions('household-1', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Database error');
      }
    });

    it('should return false on error in isResourceShared', async () => {
      const result = await service.isResourceShared(
        'household-1',
        SharedResourceType.LOCATION,
        'location-1'
      );

      expect(result).toBe(false);
    });

    it('should return null on error in getEffectivePermission', async () => {
      const result = await service.getEffectivePermission({
        householdId: 'household-1',
        userId: 'user-1',
      });

      expect(result).toBeNull();
    });
  });

  describe('Service Export', () => {
    it('should export PermissionService class', () => {
      expect(PermissionService).toBeDefined();
      expect(typeof PermissionService).toBe('function');
    });

    it('should export PermissionLevel enum', () => {
      expect(PermissionLevel).toBeDefined();
      expect(PermissionLevel.VIEW).toBe('view');
      expect(PermissionLevel.EDIT).toBe('edit');
      expect(PermissionLevel.ADMIN).toBe('admin');
    });

    it('should export SharedResourceType enum', () => {
      expect(SharedResourceType).toBeDefined();
      expect(SharedResourceType.LOCATION).toBe('location');
      expect(SharedResourceType.CONTAINER).toBe('container');
      expect(SharedResourceType.ALL).toBe('all');
    });
  });
});
