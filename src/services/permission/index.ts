import { Database } from '@/db/client';
import {
  resourcePermissions,
  PermissionLevel,
  SharedResourceType,
  type ResourcePermission,
  type ResourcePermissionWithDetails,
} from '@/db/schema/resource-permissions';
import { householdMembers, HouseholdRole, householdActivity } from '@/db/schema/households';
import { locations } from '@/db/schema/locations';
import { containers } from '@/db/schema/containers';
import { users } from '@/db/schema/users';
import { eq, and, isNull, desc } from 'drizzle-orm';

/**
 * Validation error type
 */
export type ValidationError = {
  field: string;
  message: string;
};

/**
 * Service result type
 */
export type ServiceResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; validationErrors?: ValidationError[] };

// Re-export constants
export { PermissionLevel, SharedResourceType };

/**
 * Permission Service
 *
 * L3-001: Permission management - Control sharing
 *
 * Handles resource-level permission management within households:
 * - Grant/revoke permissions on locations, containers, or all resources
 * - Check if a user has permission to access a resource
 * - List permissions for users and resources
 */
export class PermissionService {
  constructor(private db: Database) {}

  // ========================================
  // Permission Granting
  // ========================================

  /**
   * Grant permission to a user for a specific resource or scope
   */
  async grantPermission(input: {
    householdId: string;
    grantedToUserId: string;
    grantedByUserId: string;
    permissionLevel: PermissionLevel;
    resourceType: SharedResourceType;
    resourceId?: string;
    notes?: string;
  }): Promise<ServiceResult<ResourcePermission>> {
    // Validation
    const errors: ValidationError[] = [];

    if (!input.householdId?.trim()) {
      errors.push({ field: 'householdId', message: 'Household ID is required' });
    }

    if (!input.grantedToUserId?.trim()) {
      errors.push({ field: 'grantedToUserId', message: 'User ID is required' });
    }

    if (!input.grantedByUserId?.trim()) {
      errors.push({ field: 'grantedByUserId', message: 'Granting user ID is required' });
    }

    const validLevels = Object.values(PermissionLevel);
    if (!validLevels.includes(input.permissionLevel)) {
      errors.push({
        field: 'permissionLevel',
        message: `Permission level must be one of: ${validLevels.join(', ')}`,
      });
    }

    const validTypes = Object.values(SharedResourceType);
    if (!validTypes.includes(input.resourceType)) {
      errors.push({
        field: 'resourceType',
        message: `Resource type must be one of: ${validTypes.join(', ')}`,
      });
    }

    // Resource ID required for location and container types
    if (
      (input.resourceType === SharedResourceType.LOCATION ||
        input.resourceType === SharedResourceType.CONTAINER) &&
      !input.resourceId
    ) {
      errors.push({
        field: 'resourceId',
        message: `Resource ID is required for ${input.resourceType} type`,
      });
    }

    if (errors.length > 0) {
      return { success: false, error: 'Validation failed', validationErrors: errors };
    }

    try {
      // Verify both users are members of the household
      const [grantedToMember, grantedByMember] = await Promise.all([
        this.db.query.householdMembers.findFirst({
          where: and(
            eq(householdMembers.householdId, input.householdId),
            eq(householdMembers.userId, input.grantedToUserId)
          ),
        }),
        this.db.query.householdMembers.findFirst({
          where: and(
            eq(householdMembers.householdId, input.householdId),
            eq(householdMembers.userId, input.grantedByUserId)
          ),
        }),
      ]);

      if (!grantedToMember) {
        return { success: false, error: 'Target user is not a member of this household' };
      }

      if (!grantedByMember) {
        return { success: false, error: 'Granting user is not a member of this household' };
      }

      // Only admins can grant permissions
      if (grantedByMember.role !== HouseholdRole.ADMIN) {
        return { success: false, error: 'Only admins can grant permissions' };
      }

      // Verify resource exists if specified
      if (input.resourceId) {
        if (input.resourceType === SharedResourceType.LOCATION) {
          const location = await this.db.query.locations.findFirst({
            where: eq(locations.id, input.resourceId),
          });
          if (!location) {
            return { success: false, error: 'Location not found' };
          }
        } else if (input.resourceType === SharedResourceType.CONTAINER) {
          const container = await this.db.query.containers.findFirst({
            where: eq(containers.id, input.resourceId),
          });
          if (!container) {
            return { success: false, error: 'Container not found' };
          }
        }
      }

      // Create the permission (upsert pattern)
      const [permission] = await this.db
        .insert(resourcePermissions)
        .values({
          householdId: input.householdId,
          grantedToUserId: input.grantedToUserId,
          grantedByUserId: input.grantedByUserId,
          permissionLevel: input.permissionLevel,
          resourceType: input.resourceType,
          resourceId: input.resourceId || null,
          notes: input.notes || null,
        })
        .onConflictDoUpdate({
          target: [
            resourcePermissions.householdId,
            resourcePermissions.grantedToUserId,
            resourcePermissions.resourceType,
            resourcePermissions.resourceId,
          ],
          set: {
            permissionLevel: input.permissionLevel,
            grantedByUserId: input.grantedByUserId,
            notes: input.notes || null,
            updatedAt: new Date(),
          },
        })
        .returning();

      // Log activity
      await this.logActivity({
        householdId: input.householdId,
        actorId: input.grantedByUserId,
        action: 'permission_granted',
        resourceType: 'permission',
        resourceId: permission.id,
        description: `Granted ${input.permissionLevel} access to ${input.resourceType}${input.resourceId ? ` (${input.resourceId})` : ''}`,
        metadata: {
          grantedTo: input.grantedToUserId,
          permissionLevel: input.permissionLevel,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
        },
      });

      return { success: true, data: permission };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Revoke a permission
   */
  async revokePermission(input: {
    permissionId: string;
    householdId: string;
    revokedByUserId: string;
  }): Promise<ServiceResult<void>> {
    try {
      // Verify the revoking user is an admin
      const member = await this.db.query.householdMembers.findFirst({
        where: and(
          eq(householdMembers.householdId, input.householdId),
          eq(householdMembers.userId, input.revokedByUserId)
        ),
      });

      if (!member || member.role !== HouseholdRole.ADMIN) {
        return { success: false, error: 'Only admins can revoke permissions' };
      }

      // Get the permission details before deleting
      const permission = await this.db.query.resourcePermissions.findFirst({
        where: and(
          eq(resourcePermissions.id, input.permissionId),
          eq(resourcePermissions.householdId, input.householdId)
        ),
      });

      if (!permission) {
        return { success: false, error: 'Permission not found' };
      }

      // Delete the permission
      await this.db
        .delete(resourcePermissions)
        .where(eq(resourcePermissions.id, input.permissionId));

      // Log activity
      await this.logActivity({
        householdId: input.householdId,
        actorId: input.revokedByUserId,
        action: 'permission_revoked',
        resourceType: 'permission',
        resourceId: input.permissionId,
        description: `Revoked ${permission.permissionLevel} access from ${permission.resourceType}`,
        metadata: {
          revokedFrom: permission.grantedToUserId,
          permissionLevel: permission.permissionLevel,
          resourceType: permission.resourceType,
          resourceId: permission.resourceId,
        },
      });

      return { success: true, data: undefined };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  // ========================================
  // Permission Checking
  // ========================================

  /**
   * Check if a user has permission to access a specific resource
   *
   * Permission hierarchy:
   * 1. 'all' type grants access to everything
   * 2. 'location' type grants access to all items/containers in that location
   * 3. 'container' type grants access to items in that container
   */
  async hasResourcePermission(input: {
    householdId: string;
    userId: string;
    resourceType: 'location' | 'container' | 'item';
    resourceId: string;
    requiredLevel: PermissionLevel;
  }): Promise<boolean> {
    try {
      // Check household membership first
      const member = await this.db.query.householdMembers.findFirst({
        where: and(
          eq(householdMembers.householdId, input.householdId),
          eq(householdMembers.userId, input.userId)
        ),
      });

      if (!member) return false;

      // Admins have full access to everything
      if (member.role === HouseholdRole.ADMIN) return true;

      // Editors have edit access by default for their own items
      // For shared items, check explicit permissions
      const levelHierarchy: Record<PermissionLevel, number> = {
        [PermissionLevel.VIEW]: 1,
        [PermissionLevel.EDIT]: 2,
        [PermissionLevel.ADMIN]: 3,
      };

      const requiredLevelNum = levelHierarchy[input.requiredLevel];

      // Check for 'all' permission first
      const allPermission = await this.db.query.resourcePermissions.findFirst({
        where: and(
          eq(resourcePermissions.householdId, input.householdId),
          eq(resourcePermissions.grantedToUserId, input.userId),
          eq(resourcePermissions.resourceType, SharedResourceType.ALL)
        ),
      });

      if (allPermission && levelHierarchy[allPermission.permissionLevel] >= requiredLevelNum) {
        return true;
      }

      // Check for location permission
      if (input.resourceType === 'location' || input.resourceType === 'item') {
        // For items, we need to get the location first
        const locationId = input.resourceId;

        const locationPermission = await this.db.query.resourcePermissions.findFirst({
          where: and(
            eq(resourcePermissions.householdId, input.householdId),
            eq(resourcePermissions.grantedToUserId, input.userId),
            eq(resourcePermissions.resourceType, SharedResourceType.LOCATION),
            eq(resourcePermissions.resourceId, locationId)
          ),
        });

        if (
          locationPermission &&
          levelHierarchy[locationPermission.permissionLevel] >= requiredLevelNum
        ) {
          return true;
        }
      }

      // Check for container permission
      if (input.resourceType === 'container' || input.resourceType === 'item') {
        const containerId = input.resourceType === 'container' ? input.resourceId : null;

        if (containerId) {
          const containerPermission = await this.db.query.resourcePermissions.findFirst({
            where: and(
              eq(resourcePermissions.householdId, input.householdId),
              eq(resourcePermissions.grantedToUserId, input.userId),
              eq(resourcePermissions.resourceType, SharedResourceType.CONTAINER),
              eq(resourcePermissions.resourceId, containerId)
            ),
          });

          if (
            containerPermission &&
            levelHierarchy[containerPermission.permissionLevel] >= requiredLevelNum
          ) {
            return true;
          }
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Get the effective permission level for a user on a resource
   * Returns the highest applicable permission level
   */
  async getEffectivePermission(input: {
    householdId: string;
    userId: string;
    locationId?: string;
    containerId?: string;
  }): Promise<PermissionLevel | null> {
    try {
      // Check household membership
      const member = await this.db.query.householdMembers.findFirst({
        where: and(
          eq(householdMembers.householdId, input.householdId),
          eq(householdMembers.userId, input.userId)
        ),
      });

      if (!member) return null;

      // Role-based defaults
      if (member.role === HouseholdRole.ADMIN) return PermissionLevel.ADMIN;
      if (member.role === HouseholdRole.EDITOR) {
        // Editors can edit by default but explicit permissions may override
      }

      // Get all applicable permissions for this user
      const conditions = [
        eq(resourcePermissions.householdId, input.householdId),
        eq(resourcePermissions.grantedToUserId, input.userId),
      ];

      const permissions = await this.db.query.resourcePermissions.findMany({
        where: and(...conditions),
      });

      if (permissions.length === 0) {
        // Return role-based default
        if (member.role === HouseholdRole.EDITOR) return PermissionLevel.EDIT;
        if (member.role === HouseholdRole.VIEWER) return PermissionLevel.VIEW;
        return null;
      }

      // Find the highest applicable permission
      const levelHierarchy: Record<PermissionLevel, number> = {
        [PermissionLevel.VIEW]: 1,
        [PermissionLevel.EDIT]: 2,
        [PermissionLevel.ADMIN]: 3,
      };

      let highestLevel = 0;
      let highestPermission: PermissionLevel | null = null;

      for (const perm of permissions) {
        // Check if this permission applies
        let applies = false;

        if (perm.resourceType === SharedResourceType.ALL) {
          applies = true;
        } else if (perm.resourceType === SharedResourceType.LOCATION && input.locationId) {
          applies = perm.resourceId === input.locationId;
        } else if (perm.resourceType === SharedResourceType.CONTAINER && input.containerId) {
          applies = perm.resourceId === input.containerId;
        }

        if (applies && levelHierarchy[perm.permissionLevel] > highestLevel) {
          highestLevel = levelHierarchy[perm.permissionLevel];
          highestPermission = perm.permissionLevel;
        }
      }

      // If no specific permission applies, use role-based default
      if (!highestPermission) {
        if (member.role === HouseholdRole.EDITOR) return PermissionLevel.EDIT;
        if (member.role === HouseholdRole.VIEWER) return PermissionLevel.VIEW;
      }

      return highestPermission;
    } catch {
      return null;
    }
  }

  // ========================================
  // Permission Listing
  // ========================================

  /**
   * Get all permissions for a household
   */
  async getHouseholdPermissions(
    householdId: string
  ): Promise<ServiceResult<ResourcePermissionWithDetails[]>> {
    try {
      const permissions = await this.db
        .select({
          permission: resourcePermissions,
          grantedTo: {
            id: users.id,
            name: users.name,
            email: users.email,
          },
        })
        .from(resourcePermissions)
        .leftJoin(users, eq(resourcePermissions.grantedToUserId, users.id))
        .where(eq(resourcePermissions.householdId, householdId))
        .orderBy(desc(resourcePermissions.createdAt));

      const result: ResourcePermissionWithDetails[] = permissions.map((p) => ({
        ...p.permission,
        grantedTo: p.grantedTo || undefined,
      }));

      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get permissions granted to a specific user
   */
  async getUserPermissions(
    householdId: string,
    userId: string
  ): Promise<ServiceResult<ResourcePermission[]>> {
    try {
      const permissions = await this.db.query.resourcePermissions.findMany({
        where: and(
          eq(resourcePermissions.householdId, householdId),
          eq(resourcePermissions.grantedToUserId, userId)
        ),
        orderBy: desc(resourcePermissions.createdAt),
      });

      return { success: true, data: permissions };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get permissions for a specific resource
   */
  async getResourcePermissions(
    householdId: string,
    resourceType: SharedResourceType,
    resourceId?: string
  ): Promise<ServiceResult<ResourcePermissionWithDetails[]>> {
    try {
      const conditions = [
        eq(resourcePermissions.householdId, householdId),
        eq(resourcePermissions.resourceType, resourceType),
      ];

      if (resourceId) {
        conditions.push(eq(resourcePermissions.resourceId, resourceId));
      } else {
        conditions.push(isNull(resourcePermissions.resourceId));
      }

      const permissions = await this.db
        .select({
          permission: resourcePermissions,
          grantedTo: {
            id: users.id,
            name: users.name,
            email: users.email,
          },
        })
        .from(resourcePermissions)
        .leftJoin(users, eq(resourcePermissions.grantedToUserId, users.id))
        .where(and(...conditions))
        .orderBy(desc(resourcePermissions.createdAt));

      const result: ResourcePermissionWithDetails[] = permissions.map((p) => ({
        ...p.permission,
        grantedTo: p.grantedTo || undefined,
      }));

      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Check if a resource has any sharing permissions
   */
  async isResourceShared(
    householdId: string,
    resourceType: SharedResourceType,
    resourceId?: string
  ): Promise<boolean> {
    try {
      const conditions = [
        eq(resourcePermissions.householdId, householdId),
        eq(resourcePermissions.resourceType, resourceType),
      ];

      if (resourceId) {
        conditions.push(eq(resourcePermissions.resourceId, resourceId));
      }

      const permission = await this.db.query.resourcePermissions.findFirst({
        where: and(...conditions),
      });

      return !!permission;
    } catch {
      return false;
    }
  }

  /**
   * Get sharing status for multiple resources at once (for UI indicators)
   */
  async getResourceSharingStatus(
    householdId: string,
    resourceIds: { type: SharedResourceType; id: string }[]
  ): Promise<Map<string, { isShared: boolean; shareCount: number }>> {
    try {
      const result = new Map<string, { isShared: boolean; shareCount: number }>();

      // Initialize all as not shared
      for (const resource of resourceIds) {
        result.set(`${resource.type}:${resource.id}`, { isShared: false, shareCount: 0 });
      }

      // Query all permissions for the household
      const permissions = await this.db.query.resourcePermissions.findMany({
        where: eq(resourcePermissions.householdId, householdId),
      });

      // Count permissions for each resource
      for (const perm of permissions) {
        if (perm.resourceId) {
          const key = `${perm.resourceType}:${perm.resourceId}`;
          const current = result.get(key);
          if (current) {
            result.set(key, { isShared: true, shareCount: current.shareCount + 1 });
          }
        }
      }

      return result;
    } catch {
      return new Map();
    }
  }

  // ========================================
  // Activity Logging
  // ========================================

  /**
   * Log permission activity
   */
  private async logActivity(input: {
    householdId: string;
    actorId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    description: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    try {
      await this.db.insert(householdActivity).values({
        householdId: input.householdId,
        actorId: input.actorId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        description: input.description,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      });
    } catch {
      // Log but don't fail the operation
    }
  }
}
