/**
 * Household Service Unit Tests
 * DATA-004: Multi-user households - Shared inventory
 */

import { HouseholdService, HouseholdRole, InvitationStatus, ValidationError } from '@/services/household';

describe('HouseholdService', () => {
  describe('Role Constants', () => {
    it('should define admin role', () => {
      expect(HouseholdRole.ADMIN).toBe('admin');
    });

    it('should define editor role', () => {
      expect(HouseholdRole.EDITOR).toBe('editor');
    });

    it('should define viewer role', () => {
      expect(HouseholdRole.VIEWER).toBe('viewer');
    });

    it('should have exactly 3 roles', () => {
      expect(Object.keys(HouseholdRole)).toHaveLength(3);
    });
  });

  describe('Invitation Status Constants', () => {
    it('should define pending status', () => {
      expect(InvitationStatus.PENDING).toBe('pending');
    });

    it('should define accepted status', () => {
      expect(InvitationStatus.ACCEPTED).toBe('accepted');
    });

    it('should define declined status', () => {
      expect(InvitationStatus.DECLINED).toBe('declined');
    });

    it('should define expired status', () => {
      expect(InvitationStatus.EXPIRED).toBe('expired');
    });

    it('should have exactly 4 statuses', () => {
      expect(Object.keys(InvitationStatus)).toHaveLength(4);
    });
  });

  describe('Household Creation Validation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'household-1', name: 'Test Household' }]),
          }),
        }),
        query: {
          households: {
            findFirst: jest.fn(),
            findMany: jest.fn(),
          },
          householdMembers: {
            findFirst: jest.fn(),
            findMany: jest.fn(),
          },
          householdActivity: {
            findMany: jest.fn(),
          },
        },
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should reject empty household name', async () => {
      const result = await service.createHousehold({
        userId: 'user-1',
        name: '',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.validationErrors).toBeDefined();
        const nameError = result.validationErrors?.find((e: ValidationError) => e.field === 'name');
        expect(nameError).toBeDefined();
        expect(nameError?.message).toBe('Name is required');
      }
    });

    it('should reject whitespace-only household name', async () => {
      const result = await service.createHousehold({
        userId: 'user-1',
        name: '   ',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const nameError = result.validationErrors?.find((e: ValidationError) => e.field === 'name');
        expect(nameError).toBeDefined();
      }
    });

    it('should reject missing userId', async () => {
      const result = await service.createHousehold({
        userId: '',
        name: 'Test Household',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const userIdError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'userId'
        );
        expect(userIdError).toBeDefined();
        expect(userIdError?.message).toBe('User ID is required');
      }
    });

    it('should accept valid household creation', async () => {
      const result = await service.createHousehold({
        userId: 'user-1',
        name: 'My Household',
      });

      expect(result.success).toBe(true);
    });

    it('should trim whitespace from household name', async () => {
      const mockValues = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'household-1', name: 'Trimmed Name' }]),
      });
      mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

      await service.createHousehold({
        userId: 'user-1',
        name: '  Trimmed Name  ',
      });

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Trimmed Name',
        })
      );
    });
  });

  describe('Household Update Validation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'household-1', name: 'Updated' }]),
            }),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should reject empty name in update', async () => {
      const result = await service.updateHousehold('household-1', {
        name: '',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const nameError = result.validationErrors?.find((e: ValidationError) => e.field === 'name');
        expect(nameError).toBeDefined();
        expect(nameError?.message).toBe('Name cannot be empty');
      }
    });

    it('should accept valid name update', async () => {
      const result = await service.updateHousehold('household-1', {
        name: 'New Name',
      });

      expect(result.success).toBe(true);
    });

    it('should return not found for non-existent household', async () => {
      (mockDb.update as jest.Mock).mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.updateHousehold('non-existent', {
        name: 'New Name',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Household not found');
      }
    });
  });

  describe('Household Deletion', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'household-1' }]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should delete household successfully', async () => {
      const result = await service.deleteHousehold('household-1');

      expect(result.success).toBe(true);
    });

    it('should return not found for non-existent household', async () => {
      (mockDb.delete as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.deleteHousehold('non-existent');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Household not found');
      }
    });
  });

  describe('Member Role Management', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue({ role: 'admin' }),
          },
          households: {
            findFirst: jest.fn().mockResolvedValue({ id: 'household-1', ownerId: 'owner-1' }),
          },
        },
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'member-1', role: 'editor' }]),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{}]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should get member role successfully', async () => {
      const result = await service.getMemberRole('household-1', 'user-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toBe('admin');
      }
    });

    it('should return null for non-member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue(null);

      const result = await service.getMemberRole('household-1', 'non-member');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toBeNull();
      }
    });

    it('should check admin permission correctly', async () => {
      const hasPermission = await service.hasPermission('household-1', 'user-1', HouseholdRole.ADMIN);
      expect(hasPermission).toBe(true);
    });

    it('should check editor permission for admin', async () => {
      const hasPermission = await service.hasPermission('household-1', 'user-1', HouseholdRole.EDITOR);
      expect(hasPermission).toBe(true);
    });

    it('should check viewer permission for admin', async () => {
      const hasPermission = await service.hasPermission('household-1', 'user-1', HouseholdRole.VIEWER);
      expect(hasPermission).toBe(true);
    });

    it('should deny admin permission for viewer', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue({ role: 'viewer' });

      const hasPermission = await service.hasPermission('household-1', 'user-1', HouseholdRole.ADMIN);
      expect(hasPermission).toBe(false);
    });

    it('should deny permission for non-member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue(null);

      const hasPermission = await service.hasPermission('household-1', 'non-member', HouseholdRole.VIEWER);
      expect(hasPermission).toBe(false);
    });

    it('should update member role successfully', async () => {
      const result = await service.updateMemberRole({
        householdId: 'household-1',
        memberId: 'member-1',
        newRole: HouseholdRole.EDITOR,
        actorId: 'admin-1',
      });

      expect(result.success).toBe(true);
    });

    it('should reject invalid role in update', async () => {
      const result = await service.updateMemberRole({
        householdId: 'household-1',
        memberId: 'member-1',
        newRole: 'invalid' as HouseholdRole,
        actorId: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const roleError = result.validationErrors?.find((e: ValidationError) => e.field === 'role');
        expect(roleError).toBeDefined();
      }
    });

    it('should return not found for non-existent member', async () => {
      (mockDb.update as jest.Mock).mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.updateMemberRole({
        householdId: 'household-1',
        memberId: 'non-existent',
        newRole: HouseholdRole.EDITOR,
        actorId: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Member not found');
      }
    });
  });

  describe('Member Removal', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          households: {
            findFirst: jest.fn().mockResolvedValue({ id: 'household-1', ownerId: 'owner-1' }),
          },
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        },
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'member-1' }]),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{}]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should remove member successfully', async () => {
      const result = await service.removeMember({
        householdId: 'household-1',
        memberId: 'member-1',
        actorId: 'admin-1',
      });

      expect(result.success).toBe(true);
    });

    it('should prevent removing the owner', async () => {
      const result = await service.removeMember({
        householdId: 'household-1',
        memberId: 'owner-1',
        actorId: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Cannot remove the household owner');
      }
    });

    it('should return not found for non-existent member', async () => {
      (mockDb.delete as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.removeMember({
        householdId: 'household-1',
        memberId: 'non-existent',
        actorId: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Member not found');
      }
    });
  });

  describe('Leave Household', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          households: {
            findFirst: jest.fn().mockResolvedValue({ id: 'household-1', ownerId: 'owner-1' }),
          },
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        },
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'member-1' }]),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{}]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should allow member to leave', async () => {
      const result = await service.leaveHousehold('household-1', 'member-1');

      expect(result.success).toBe(true);
    });

    it('should prevent owner from leaving', async () => {
      const result = await service.leaveHousehold('household-1', 'owner-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('Owner cannot leave');
      }
    });
  });

  describe('Invitation Creation Validation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          users: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
          householdInvitations: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        },
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'invite-1', email: 'test@example.com' }]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should reject empty email', async () => {
      const result = await service.createInvitation({
        householdId: 'household-1',
        email: '',
        role: HouseholdRole.VIEWER,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const emailError = result.validationErrors?.find((e: ValidationError) => e.field === 'email');
        expect(emailError).toBeDefined();
        expect(emailError?.message).toBe('Email is required');
      }
    });

    it('should reject invalid email format', async () => {
      const result = await service.createInvitation({
        householdId: 'household-1',
        email: 'invalid-email',
        role: HouseholdRole.VIEWER,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const emailError = result.validationErrors?.find((e: ValidationError) => e.field === 'email');
        expect(emailError).toBeDefined();
        expect(emailError?.message).toBe('Invalid email format');
      }
    });

    it('should reject invalid role', async () => {
      const result = await service.createInvitation({
        householdId: 'household-1',
        email: 'test@example.com',
        role: 'invalid' as HouseholdRole,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const roleError = result.validationErrors?.find((e: ValidationError) => e.field === 'role');
        expect(roleError).toBeDefined();
      }
    });

    it('should accept valid invitation', async () => {
      const result = await service.createInvitation({
        householdId: 'household-1',
        email: 'test@example.com',
        role: HouseholdRole.EDITOR,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(true);
    });

    it('should reject if user is already a member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).users.findFirst.mockResolvedValue({ id: 'user-1', email: 'test@example.com' });
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue({ id: 'member-1' });

      const result = await service.createInvitation({
        householdId: 'household-1',
        email: 'test@example.com',
        role: HouseholdRole.EDITOR,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('User is already a member of this household');
      }
    });

    it('should reject if pending invitation exists', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue({ id: 'invite-1', status: 'pending' });

      const result = await service.createInvitation({
        householdId: 'household-1',
        email: 'test@example.com',
        role: HouseholdRole.EDITOR,
        invitedBy: 'admin-1',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('An invitation is already pending for this email');
      }
    });
  });

  describe('Accept Invitation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      mockDb = {
        query: {
          householdInvitations: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'invite-1',
              householdId: 'household-1',
              email: 'test@example.com',
              role: 'editor',
              status: 'pending',
              expiresAt: futureDate,
            }),
          },
          users: {
            findFirst: jest.fn().mockResolvedValue({ id: 'user-1', email: 'test@example.com' }),
          },
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        },
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'member-1', role: 'editor' }]),
          }),
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{}]),
            }),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should accept valid invitation', async () => {
      const result = await service.acceptInvitation('valid-token', 'user-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.role).toBe('editor');
      }
    });

    it('should reject non-existent invitation', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue(null);

      const result = await service.acceptInvitation('invalid-token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Invitation not found');
      }
    });

    it('should reject already accepted invitation', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue({
        id: 'invite-1',
        status: 'accepted',
      });

      const result = await service.acceptInvitation('token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('already been accepted');
      }
    });

    it('should reject expired invitation', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue({
        id: 'invite-1',
        householdId: 'household-1',
        email: 'test@example.com',
        status: 'pending',
        expiresAt: pastDate,
      });

      const result = await service.acceptInvitation('token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Invitation has expired');
      }
    });

    it('should reject if email does not match', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).users.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'different@example.com',
      });

      const result = await service.acceptInvitation('token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('This invitation is for a different email address');
      }
    });

    it('should reject if already a member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue({ id: 'member-1' });

      const result = await service.acceptInvitation('token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('You are already a member of this household');
      }
    });
  });

  describe('Decline Invitation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdInvitations: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'invite-1',
              email: 'test@example.com',
              status: 'pending',
            }),
          },
          users: {
            findFirst: jest.fn().mockResolvedValue({ id: 'user-1', email: 'test@example.com' }),
          },
        },
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{}]),
            }),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should decline valid invitation', async () => {
      const result = await service.declineInvitation('token', 'user-1');

      expect(result.success).toBe(true);
    });

    it('should reject non-existent invitation', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue(null);

      const result = await service.declineInvitation('invalid-token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Invitation not found');
      }
    });

    it('should reject already declined invitation', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdInvitations.findFirst.mockResolvedValue({
        id: 'invite-1',
        status: 'declined',
      });

      const result = await service.declineInvitation('token', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('already been declined');
      }
    });
  });

  describe('Cancel Invitation', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'invite-1' }]),
          }),
        }),
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should cancel invitation successfully', async () => {
      const result = await service.cancelInvitation('invite-1');

      expect(result.success).toBe(true);
    });

    it('should return not found for non-existent invitation', async () => {
      (mockDb.delete as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.cancelInvitation('non-existent');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Invitation not found');
      }
    });
  });

  describe('Activity Logging', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{
              id: 'activity-1',
              action: 'created',
              description: 'Test activity',
            }]),
          }),
        }),
        query: {
          householdActivity: {
            findMany: jest.fn().mockResolvedValue([
              { id: 'activity-1', action: 'created', actor: { id: 'user-1', name: 'Test User' } },
            ]),
          },
        },
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should log activity successfully', async () => {
      const result = await service.logActivity({
        householdId: 'household-1',
        actorId: 'user-1',
        action: 'created',
        resourceType: 'item',
        resourceId: 'item-1',
        description: 'Created item',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.action).toBe('created');
      }
    });

    it('should log activity with metadata', async () => {
      const mockValues = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'activity-1' }]),
      });
      mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

      await service.logActivity({
        householdId: 'household-1',
        actorId: 'user-1',
        action: 'updated',
        resourceType: 'item',
        resourceId: 'item-1',
        description: 'Updated item name',
        metadata: { oldName: 'Old', newName: 'New' },
      });

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: JSON.stringify({ oldName: 'Old', newName: 'New' }),
        })
      );
    });

    it('should get household activity successfully', async () => {
      const result = await service.getHouseholdActivity('household-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.length).toBeGreaterThan(0);
      }
    });

    it('should respect limit and offset in activity query', async () => {
      const mockFindMany = (mockDb.query as Record<string, Record<string, jest.Mock>>).householdActivity.findMany;

      await service.getHouseholdActivity('household-1', { limit: 10, offset: 5 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 10,
          offset: 5,
        })
      );
    });

    it('should pass through limit without capping (API layer handles capping)', async () => {
      const mockFindMany = (mockDb.query as Record<string, Record<string, jest.Mock>>).householdActivity.findMany;

      await service.getHouseholdActivity('household-1', { limit: 200 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 200,
        })
      );
    });
  });

  describe('Household Access', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        query: {
          householdMembers: {
            findFirst: jest.fn().mockResolvedValue({ role: 'viewer' }),
            findMany: jest.fn().mockResolvedValue([
              { userId: 'user-1' },
              { userId: 'user-2' },
            ]),
          },
        },
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should confirm access for member', async () => {
      const canAccess = await service.canAccessHousehold('household-1', 'user-1');
      expect(canAccess).toBe(true);
    });

    it('should deny access for non-member', async () => {
      (mockDb.query as Record<string, Record<string, jest.Mock>>).householdMembers.findFirst.mockResolvedValue(null);

      const canAccess = await service.canAccessHousehold('household-1', 'non-member');
      expect(canAccess).toBe(false);
    });

    it('should get all household user IDs', async () => {
      const result = await service.getHouseholdUserIds('household-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual(['user-1', 'user-2']);
      }
    });
  });

  describe('Error Handling', () => {
    let service: HouseholdService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockRejectedValue(new Error('Database error')),
          }),
        }),
        query: {
          households: {
            findFirst: jest.fn().mockRejectedValue(new Error('Query failed')),
          },
          householdMembers: {
            findFirst: jest.fn().mockRejectedValue(new Error('Query failed')),
            findMany: jest.fn().mockRejectedValue(new Error('Query failed')),
          },
        },
      };
      service = new HouseholdService(mockDb as never);
    });

    it('should handle database insert error gracefully', async () => {
      const result = await service.createHousehold({
        userId: 'user-1',
        name: 'Test',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Database error');
      }
    });

    it('should handle database query error gracefully', async () => {
      const result = await service.getHousehold('household-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Query failed');
      }
    });

    it('should handle getMemberRole error gracefully', async () => {
      const result = await service.getMemberRole('household-1', 'user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Query failed');
      }
    });

    it('should handle getUserHouseholds error gracefully', async () => {
      const result = await service.getUserHouseholds('user-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Query failed');
      }
    });
  });

  describe('Service Export', () => {
    it('should export HouseholdService class', () => {
      expect(HouseholdService).toBeDefined();
      expect(typeof HouseholdService).toBe('function');
    });

    it('should export HouseholdRole enum', () => {
      expect(HouseholdRole).toBeDefined();
      expect(HouseholdRole.ADMIN).toBe('admin');
      expect(HouseholdRole.EDITOR).toBe('editor');
      expect(HouseholdRole.VIEWER).toBe('viewer');
    });

    it('should export InvitationStatus enum', () => {
      expect(InvitationStatus).toBeDefined();
      expect(InvitationStatus.PENDING).toBe('pending');
      expect(InvitationStatus.ACCEPTED).toBe('accepted');
      expect(InvitationStatus.DECLINED).toBe('declined');
      expect(InvitationStatus.EXPIRED).toBe('expired');
    });
  });
});
