import { Database } from '@/db/client';
import {
  households,
  householdMembers,
  householdInvitations,
  householdActivity,
  HouseholdRole,
  InvitationStatus,
  type Household,
  type HouseholdMember,
  type HouseholdInvitation,
  type HouseholdActivityRecord,
} from '@/db/schema/households';
import { users } from '@/db/schema/users';
import { eq, and, desc } from 'drizzle-orm';
import crypto from 'crypto';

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

/**
 * Household with members
 */
export type HouseholdWithMembers = Household & {
  members: (HouseholdMember & {
    user: { id: string; name: string | null; email: string; image: string | null } | null;
  })[];
};

/**
 * Member with user info
 */
export type MemberWithUser = HouseholdMember & {
  user: { id: string; name: string | null; email: string; image: string | null } | null;
};

/**
 * Activity with actor info
 */
export type ActivityWithActor = HouseholdActivityRecord & {
  actor: { id: string; name: string | null; email: string } | null;
};

// Re-export constants
export { HouseholdRole, InvitationStatus };

/**
 * Household Service
 *
 * DATA-004: Multi-user households - Shared inventory
 *
 * Handles household creation, member management, invitations, and activity tracking.
 */
export class HouseholdService {
  constructor(private db: Database) {}

  // ========================================
  // Household CRUD
  // ========================================

  /**
   * Create a new household
   * The creator automatically becomes the admin and owner.
   */
  async createHousehold(input: {
    userId: string;
    name: string;
  }): Promise<ServiceResult<Household>> {
    // Validation
    const errors: ValidationError[] = [];

    if (!input.userId?.trim()) {
      errors.push({ field: 'userId', message: 'User ID is required' });
    }

    if (!input.name?.trim()) {
      errors.push({ field: 'name', message: 'Name is required' });
    }

    if (errors.length > 0) {
      return { success: false, error: 'Validation failed', validationErrors: errors };
    }

    try {
      const name = input.name.trim();

      // Create household
      const [household] = await this.db
        .insert(households)
        .values({
          name,
          ownerId: input.userId,
        })
        .returning();

      // Add creator as admin member
      await this.db.insert(householdMembers).values({
        householdId: household.id,
        userId: input.userId,
        role: HouseholdRole.ADMIN,
        invitedBy: input.userId,
      });

      // Log activity
      await this.logActivity({
        householdId: household.id,
        actorId: input.userId,
        action: 'created',
        resourceType: 'household',
        resourceId: household.id,
        description: `Created household "${name}"`,
      });

      return { success: true, data: household };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get a household by ID
   */
  async getHousehold(householdId: string): Promise<ServiceResult<HouseholdWithMembers | null>> {
    try {
      const household = await this.db.query.households.findFirst({
        where: eq(households.id, householdId),
        with: {
          members: {
            with: {
              user: {
                columns: {
                  id: true,
                  name: true,
                  email: true,
                  image: true,
                },
              },
            },
          },
        },
      });

      return { success: true, data: household as HouseholdWithMembers | null };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get all households a user belongs to
   */
  async getUserHouseholds(userId: string): Promise<ServiceResult<HouseholdWithMembers[]>> {
    try {
      // First get member records for this user
      const memberships = await this.db.query.householdMembers.findMany({
        where: eq(householdMembers.userId, userId),
      });

      if (memberships.length === 0) {
        return { success: true, data: [] };
      }

      // Get full household data for each membership
      const householdResults: HouseholdWithMembers[] = [];
      for (const membership of memberships) {
        const household = await this.db.query.households.findFirst({
          where: eq(households.id, membership.householdId),
          with: {
            members: {
              with: {
                user: {
                  columns: {
                    id: true,
                    name: true,
                    email: true,
                    image: true,
                  },
                },
              },
            },
          },
        });

        if (household) {
          householdResults.push(household as HouseholdWithMembers);
        }
      }

      return { success: true, data: householdResults };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Update household details
   */
  async updateHousehold(
    householdId: string,
    data: { name?: string }
  ): Promise<ServiceResult<Household>> {
    // Validation
    const errors: ValidationError[] = [];

    if (data.name !== undefined && !data.name.trim()) {
      errors.push({ field: 'name', message: 'Name cannot be empty' });
    }

    if (errors.length > 0) {
      return { success: false, error: 'Validation failed', validationErrors: errors };
    }

    try {
      const updateData: Partial<typeof households.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (data.name) {
        updateData.name = data.name.trim();
      }

      const [updated] = await this.db
        .update(households)
        .set(updateData)
        .where(eq(households.id, householdId))
        .returning();

      if (!updated) {
        return { success: false, error: 'Household not found' };
      }

      return { success: true, data: updated };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Delete a household
   * Only the owner can delete.
   */
  async deleteHousehold(householdId: string): Promise<ServiceResult<void>> {
    try {
      const [deleted] = await this.db
        .delete(households)
        .where(eq(households.id, householdId))
        .returning();

      if (!deleted) {
        return { success: false, error: 'Household not found' };
      }

      return { success: true, data: undefined };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  // ========================================
  // Member Management
  // ========================================

  /**
   * Get user's role in a household
   */
  async getMemberRole(
    householdId: string,
    userId: string
  ): Promise<ServiceResult<HouseholdRole | null>> {
    try {
      const member = await this.db.query.householdMembers.findFirst({
        where: and(
          eq(householdMembers.householdId, householdId),
          eq(householdMembers.userId, userId)
        ),
      });

      return { success: true, data: member?.role ?? null };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Check if user has required permission level
   */
  async hasPermission(
    householdId: string,
    userId: string,
    requiredRole: HouseholdRole
  ): Promise<boolean> {
    const result = await this.getMemberRole(householdId, userId);
    if (!result.success || !result.data) return false;

    const roleHierarchy: Record<HouseholdRole, number> = {
      [HouseholdRole.VIEWER]: 1,
      [HouseholdRole.EDITOR]: 2,
      [HouseholdRole.ADMIN]: 3,
    };

    return roleHierarchy[result.data] >= roleHierarchy[requiredRole];
  }

  /**
   * Update a member's role
   */
  async updateMemberRole(input: {
    householdId: string;
    memberId: string;
    newRole: HouseholdRole;
    actorId: string;
  }): Promise<ServiceResult<HouseholdMember>> {
    // Validation
    const validRoles = Object.values(HouseholdRole);
    if (!validRoles.includes(input.newRole)) {
      return {
        success: false,
        error: 'Validation failed',
        validationErrors: [
          { field: 'role', message: `Role must be one of: ${validRoles.join(', ')}` },
        ],
      };
    }

    try {
      const [updated] = await this.db
        .update(householdMembers)
        .set({
          role: input.newRole,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(householdMembers.householdId, input.householdId),
            eq(householdMembers.userId, input.memberId)
          )
        )
        .returning();

      if (!updated) {
        return { success: false, error: 'Member not found' };
      }

      // Log activity
      await this.logActivity({
        householdId: input.householdId,
        actorId: input.actorId,
        action: 'updated',
        resourceType: 'member',
        resourceId: input.memberId,
        description: `Updated member role to ${input.newRole}`,
      });

      return { success: true, data: updated };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Remove a member from household
   */
  async deleteMember(input: {
    householdId: string;
    memberId: string;
    actorId: string;
  }): Promise<ServiceResult<void>> {
    try {
      // Check if trying to remove the owner
      const household = await this.db.query.households.findFirst({
        where: eq(households.id, input.householdId),
      });

      if (household?.ownerId === input.memberId) {
        return { success: false, error: 'Cannot remove the household owner' };
      }

      const [deleted] = await this.db
        .delete(householdMembers)
        .where(
          and(
            eq(householdMembers.householdId, input.householdId),
            eq(householdMembers.userId, input.memberId)
          )
        )
        .returning();

      if (!deleted) {
        return { success: false, error: 'Member not found' };
      }

      // Log activity
      await this.logActivity({
        householdId: input.householdId,
        actorId: input.actorId,
        action: 'removed',
        resourceType: 'member',
        resourceId: input.memberId,
        description: 'Member was removed from household',
      });

      return { success: true, data: undefined };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Leave a household
   */
  async leaveHousehold(householdId: string, userId: string): Promise<ServiceResult<void>> {
    // Check if user is the owner
    const household = await this.db.query.households.findFirst({
      where: eq(households.id, householdId),
    });

    if (household?.ownerId === userId) {
      return { success: false, error: 'Owner cannot leave. Transfer ownership or delete the household.' };
    }

    return this.deleteMember({
      householdId,
      memberId: userId,
      actorId: userId,
    });
  }

  // ========================================
  // Invitation Management
  // ========================================

  /**
   * Generate a secure invitation token
   */
  private generateInvitationToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Create an invitation to join a household
   */
  async createInvitation(input: {
    householdId: string;
    email: string;
    role: HouseholdRole;
    invitedBy: string;
  }): Promise<ServiceResult<HouseholdInvitation>> {
    // Validation
    const errors: ValidationError[] = [];

    if (!input.email?.trim()) {
      errors.push({ field: 'email', message: 'Email is required' });
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
      errors.push({ field: 'email', message: 'Invalid email format' });
    }

    const validRoles = Object.values(HouseholdRole);
    if (!validRoles.includes(input.role)) {
      errors.push({ field: 'role', message: `Role must be one of: ${validRoles.join(', ')}` });
    }

    if (errors.length > 0) {
      return { success: false, error: 'Validation failed', validationErrors: errors };
    }

    try {
      const email = input.email.trim().toLowerCase();

      // Check if user is already a member
      const existingUser = await this.db.query.users.findFirst({
        where: eq(users.email, email),
      });

      if (existingUser) {
        const existingMember = await this.db.query.householdMembers.findFirst({
          where: and(
            eq(householdMembers.householdId, input.householdId),
            eq(householdMembers.userId, existingUser.id)
          ),
        });

        if (existingMember) {
          return { success: false, error: 'User is already a member of this household' };
        }
      }

      // Check for existing pending invitation
      const existingInvite = await this.db.query.householdInvitations.findFirst({
        where: and(
          eq(householdInvitations.householdId, input.householdId),
          eq(householdInvitations.email, email),
          eq(householdInvitations.status, InvitationStatus.PENDING)
        ),
      });

      if (existingInvite) {
        return { success: false, error: 'An invitation is already pending for this email' };
      }

      // Create invitation with 7-day expiration
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      const [invitation] = await this.db
        .insert(householdInvitations)
        .values({
          householdId: input.householdId,
          email,
          role: input.role,
          invitedBy: input.invitedBy,
          token: this.generateInvitationToken(),
          expiresAt,
        })
        .returning();

      // Log activity
      await this.logActivity({
        householdId: input.householdId,
        actorId: input.invitedBy,
        action: 'invited',
        resourceType: 'invitation',
        resourceId: invitation.id,
        description: `Invited ${email} as ${input.role}`,
      });

      return { success: true, data: invitation };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get pending invitations for a household
   */
  async getHouseholdInvitations(
    householdId: string
  ): Promise<ServiceResult<HouseholdInvitation[]>> {
    try {
      const invitations = await this.db.query.householdInvitations.findMany({
        where: and(
          eq(householdInvitations.householdId, householdId),
          eq(householdInvitations.status, InvitationStatus.PENDING)
        ),
        orderBy: desc(householdInvitations.createdAt),
      });

      return { success: true, data: invitations };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get pending invitations for a user by email
   */
  async getUserPendingInvitations(email: string): Promise<ServiceResult<HouseholdInvitation[]>> {
    try {
      const invitations = await this.db.query.householdInvitations.findMany({
        where: and(
          eq(householdInvitations.email, email.toLowerCase()),
          eq(householdInvitations.status, InvitationStatus.PENDING)
        ),
        with: {
          household: true,
          inviter: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: desc(householdInvitations.createdAt),
      });

      return { success: true, data: invitations };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Accept an invitation
   */
  async acceptInvitation(token: string, userId: string): Promise<ServiceResult<HouseholdMember>> {
    try {
      // Find the invitation
      const invitation = await this.db.query.householdInvitations.findFirst({
        where: eq(householdInvitations.token, token),
      });

      if (!invitation) {
        return { success: false, error: 'Invitation not found' };
      }

      if (invitation.status !== InvitationStatus.PENDING) {
        return { success: false, error: `Invitation has already been ${invitation.status}` };
      }

      if (new Date() > invitation.expiresAt) {
        // Mark as expired
        await this.db
          .update(householdInvitations)
          .set({ status: InvitationStatus.EXPIRED, updatedAt: new Date() })
          .where(eq(householdInvitations.id, invitation.id));

        return { success: false, error: 'Invitation has expired' };
      }

      // Get user email to verify match
      const user = await this.db.query.users.findFirst({
        where: eq(users.id, userId),
      });

      if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
        return { success: false, error: 'This invitation is for a different email address' };
      }

      // Check if already a member
      const existingMember = await this.db.query.householdMembers.findFirst({
        where: and(
          eq(householdMembers.householdId, invitation.householdId),
          eq(householdMembers.userId, userId)
        ),
      });

      if (existingMember) {
        return { success: false, error: 'You are already a member of this household' };
      }

      // Add as member
      const [member] = await this.db
        .insert(householdMembers)
        .values({
          householdId: invitation.householdId,
          userId,
          role: invitation.role,
          invitedBy: invitation.invitedBy,
        })
        .returning();

      // Update invitation status
      await this.db
        .update(householdInvitations)
        .set({ status: InvitationStatus.ACCEPTED, updatedAt: new Date() })
        .where(eq(householdInvitations.id, invitation.id));

      // Log activity
      await this.logActivity({
        householdId: invitation.householdId,
        actorId: userId,
        action: 'joined',
        resourceType: 'member',
        resourceId: member.id,
        description: `Joined household as ${invitation.role}`,
      });

      return { success: true, data: member };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Decline an invitation
   */
  async declineInvitation(token: string, userId: string): Promise<ServiceResult<void>> {
    try {
      const invitation = await this.db.query.householdInvitations.findFirst({
        where: eq(householdInvitations.token, token),
      });

      if (!invitation) {
        return { success: false, error: 'Invitation not found' };
      }

      if (invitation.status !== InvitationStatus.PENDING) {
        return { success: false, error: `Invitation has already been ${invitation.status}` };
      }

      // Verify the user matches the invitation email
      const user = await this.db.query.users.findFirst({
        where: eq(users.id, userId),
      });

      if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
        return { success: false, error: 'This invitation is for a different email address' };
      }

      await this.db
        .update(householdInvitations)
        .set({ status: InvitationStatus.DECLINED, updatedAt: new Date() })
        .where(eq(householdInvitations.id, invitation.id));

      return { success: true, data: undefined };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Cancel (revoke) an invitation
   */
  async cancelInvitation(invitationId: string): Promise<ServiceResult<void>> {
    try {
      const [deleted] = await this.db
        .delete(householdInvitations)
        .where(eq(householdInvitations.id, invitationId))
        .returning();

      if (!deleted) {
        return { success: false, error: 'Invitation not found' };
      }

      return { success: true, data: undefined };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  // ========================================
  // Activity Tracking
  // ========================================

  /**
   * Log household activity
   */
  async logActivity(input: {
    householdId: string;
    actorId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    description: string;
    metadata?: Record<string, unknown>;
  }): Promise<ServiceResult<HouseholdActivityRecord>> {
    try {
      const [activity] = await this.db
        .insert(householdActivity)
        .values({
          householdId: input.householdId,
          actorId: input.actorId,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          description: input.description,
          metadata: input.metadata ? JSON.stringify(input.metadata) : null,
        })
        .returning();

      return { success: true, data: activity };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Get household activity feed
   */
  async getHouseholdActivity(
    householdId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<ServiceResult<ActivityWithActor[]>> {
    try {
      const limit = options?.limit ?? 50;
      const offset = options?.offset ?? 0;

      const activities = await this.db.query.householdActivity.findMany({
        where: eq(householdActivity.householdId, householdId),
        with: {
          actor: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: desc(householdActivity.createdAt),
        limit,
        offset,
      });

      return { success: true, data: activities as ActivityWithActor[] };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  // ========================================
  // Shared Inventory Access
  // ========================================

  /**
   * Check if a user can access household resources
   */
  async canAccessHousehold(householdId: string, userId: string): Promise<boolean> {
    const result = await this.getMemberRole(householdId, userId);
    return result.success && result.data !== null;
  }

  /**
   * Get all user IDs who can access a household's inventory
   */
  async getHouseholdUserIds(householdId: string): Promise<ServiceResult<string[]>> {
    try {
      const members = await this.db.query.householdMembers.findMany({
        where: eq(householdMembers.householdId, householdId),
        columns: { userId: true },
      });

      return { success: true, data: members.map((m) => m.userId) };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }
}
