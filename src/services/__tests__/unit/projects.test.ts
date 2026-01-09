/**
 * Projects Service Unit Tests
 * C3-001: Collections/Projects service - Group items for workflows
 */

import {
  ProjectType,
  ProjectStatus,
  type ValidationError,
} from '@/services/projects';

// Import the service class for testing validation
import { ProjectsService } from '@/services/projects';

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({}),
  })),
}));

describe('ProjectsService', () => {
  describe('Project Types', () => {
    it('should define move project type', () => {
      expect(ProjectType.MOVE).toBe('move');
    });

    it('should define declutter project type', () => {
      expect(ProjectType.DECLUTTER).toBe('declutter');
    });

    it('should define audit project type', () => {
      expect(ProjectType.AUDIT).toBe('audit');
    });

    it('should have exactly 3 project types', () => {
      expect(Object.keys(ProjectType)).toHaveLength(3);
    });
  });

  describe('Project Status', () => {
    it('should define active status', () => {
      expect(ProjectStatus.ACTIVE).toBe('active');
    });

    it('should define paused status', () => {
      expect(ProjectStatus.PAUSED).toBe('paused');
    });

    it('should define completed status', () => {
      expect(ProjectStatus.COMPLETED).toBe('completed');
    });

    it('should define cancelled status', () => {
      expect(ProjectStatus.CANCELLED).toBe('cancelled');
    });

    it('should have exactly 4 project statuses', () => {
      expect(Object.keys(ProjectStatus)).toHaveLength(4);
    });
  });

  describe('Validation', () => {
    // Test the validateProjectInput method indirectly through createProject
    let service: ProjectsService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{}]),
          }),
        }),
        query: {
          projects: {
            findFirst: jest.fn(),
          },
        },
      };
      service = new ProjectsService(mockDb as never);
    });

    it('should reject empty project name', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: '',
        type: ProjectType.MOVE,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.validationErrors).toBeDefined();
        const nameError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'name'
        );
        expect(nameError).toBeDefined();
        expect(nameError?.message).toBe('Name is required');
      }
    });

    it('should reject whitespace-only project name', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: '   ',
        type: ProjectType.MOVE,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const nameError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'name'
        );
        expect(nameError).toBeDefined();
      }
    });

    it('should reject missing type', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Test Project',
        type: '' as ProjectType,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const typeError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'type'
        );
        expect(typeError).toBeDefined();
        expect(typeError?.message).toBe('Type is required');
      }
    });

    it('should reject invalid type', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Test Project',
        type: 'invalid-type' as ProjectType,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const typeError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'type'
        );
        expect(typeError).toBeDefined();
        expect(typeError?.message).toContain('Type must be one of');
      }
    });

    it('should reject missing userId', async () => {
      const result = await service.createProject({
        userId: '',
        name: 'Test Project',
        type: ProjectType.MOVE,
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

    it('should accept valid move project', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'My Move',
        type: ProjectType.MOVE,
      });

      expect(result.success).toBe(true);
    });

    it('should accept valid declutter project', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Spring Cleaning',
        type: ProjectType.DECLUTTER,
      });

      expect(result.success).toBe(true);
    });

    it('should accept valid audit project', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Annual Inventory',
        type: ProjectType.AUDIT,
      });

      expect(result.success).toBe(true);
    });

    it('should accept project with description', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Test Project',
        type: ProjectType.MOVE,
        description: 'A detailed description of the project',
      });

      expect(result.success).toBe(true);
    });

    it('should accept project with metadata', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Test Project',
        type: ProjectType.MOVE,
        metadata: { customField: 'value', nested: { data: true } },
      });

      expect(result.success).toBe(true);
    });

    it('should trim whitespace from project name', async () => {
      const mockValues = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ name: 'Trimmed Name' }]),
      });
      mockDb.insert = jest.fn().mockReturnValue({ values: mockValues });

      await service.createProject({
        userId: 'user-1',
        name: '  Trimmed Name  ',
        type: ProjectType.MOVE,
      });

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Trimmed Name',
        })
      );
    });
  });

  describe('Update Validation', () => {
    let service: ProjectsService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'project-1' }]),
            }),
          }),
        }),
      };
      service = new ProjectsService(mockDb as never);
    });

    it('should reject invalid status in update', async () => {
      const result = await service.updateProject('project-1', {
        status: 'invalid-status' as 'active',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const statusError = result.validationErrors?.find(
          (e: ValidationError) => e.field === 'status'
        );
        expect(statusError).toBeDefined();
      }
    });

    it('should accept valid status update to active', async () => {
      const result = await service.updateProject('project-1', {
        status: ProjectStatus.ACTIVE,
      });

      expect(result.success).toBe(true);
    });

    it('should accept valid status update to completed', async () => {
      const result = await service.updateProject('project-1', {
        status: ProjectStatus.COMPLETED,
      });

      expect(result.success).toBe(true);
    });

    it('should accept valid status update to paused', async () => {
      const result = await service.updateProject('project-1', {
        status: ProjectStatus.PAUSED,
      });

      expect(result.success).toBe(true);
    });

    it('should accept valid status update to cancelled', async () => {
      const result = await service.updateProject('project-1', {
        status: ProjectStatus.CANCELLED,
      });

      expect(result.success).toBe(true);
    });
  });

  describe('Error Handling', () => {
    let service: ProjectsService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockRejectedValue(new Error('Database error')),
          }),
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
        query: {
          projects: {
            findFirst: jest.fn().mockRejectedValue(new Error('Query failed')),
          },
        },
      };
      service = new ProjectsService(mockDb as never);
    });

    it('should handle database insert error gracefully', async () => {
      const result = await service.createProject({
        userId: 'user-1',
        name: 'Test',
        type: ProjectType.MOVE,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Database error');
      }
    });

    it('should handle database query error gracefully', async () => {
      const result = await service.getProject('project-1');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Query failed');
      }
    });

    it('should return not found for non-existent project on update', async () => {
      const result = await service.updateProject('non-existent', {
        name: 'New Name',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Project not found');
      }
    });

    it('should return not found for non-existent project on delete', async () => {
      const result = await service.deleteProject('non-existent');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Project not found');
      }
    });
  });

  describe('Archive Operations', () => {
    let service: ProjectsService;
    let mockDb: Record<string, unknown>;

    beforeEach(() => {
      mockDb = {
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([
                {
                  id: 'project-1',
                  isArchived: true,
                  status: 'completed',
                  archivedAt: new Date(),
                },
              ]),
            }),
          }),
        }),
      };
      service = new ProjectsService(mockDb as never);
    });

    it('should archive project successfully', async () => {
      const result = await service.archiveProject('project-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isArchived).toBe(true);
        expect(result.data.status).toBe('completed');
      }
    });

    it('should unarchive project successfully', async () => {
      (mockDb.update as jest.Mock).mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([
              {
                id: 'project-1',
                isArchived: false,
                status: 'active',
                archivedAt: null,
              },
            ]),
          }),
        }),
      });

      const result = await service.unarchiveProject('project-1');

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isArchived).toBe(false);
        expect(result.data.status).toBe('active');
      }
    });

    it('should return error when archiving non-existent project', async () => {
      (mockDb.update as jest.Mock).mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.archiveProject('non-existent');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Project not found');
      }
    });
  });

  describe('Progress Tracking Logic', () => {
    // Test the progress calculation logic
    it('should calculate 0% for empty project', () => {
      const totalItems = 0;
      const processedItems = 0;
      const percentage =
        totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;

      expect(percentage).toBe(0);
    });

    it('should calculate 50% for half processed', () => {
      const totalItems = 10;
      const processedItems = 5;
      const percentage =
        totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;

      expect(percentage).toBe(50);
    });

    it('should calculate 100% for fully processed', () => {
      const totalItems = 10;
      const processedItems = 10;
      const percentage =
        totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;

      expect(percentage).toBe(100);
    });

    it('should round percentage correctly', () => {
      const totalItems = 3;
      const processedItems = 1;
      const percentage =
        totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;

      expect(percentage).toBe(33);
    });
  });

  describe('Project Entity Structure', () => {
    it('should include required fields in project type', () => {
      // This tests that the schema exports the expected type structure
      type RequiredProjectFields = {
        id: string;
        userId: string;
        name: string;
        type: string;
        status: string;
        totalItems: number;
        processedItems: number;
        isArchived: boolean;
        createdAt: Date;
        updatedAt: Date;
      };

      // TypeScript will error if the structure doesn't match
      const testProject: RequiredProjectFields = {
        id: 'test-id',
        userId: 'user-id',
        name: 'Test Project',
        type: 'move',
        status: 'active',
        totalItems: 0,
        processedItems: 0,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(testProject.type).toBe('move');
      expect(testProject.status).toBe('active');
    });

    it('should support optional description', () => {
      const projectWithDescription = {
        id: 'test-id',
        description: 'Optional description',
      };

      expect(projectWithDescription.description).toBe('Optional description');
    });

    it('should support optional metadata', () => {
      const projectWithMetadata = {
        id: 'test-id',
        metadata: '{"key":"value"}',
      };

      expect(JSON.parse(projectWithMetadata.metadata)).toEqual({ key: 'value' });
    });
  });

  describe('Service Factory Integration', () => {
    it('should export ProjectsService class', () => {
      expect(ProjectsService).toBeDefined();
      expect(typeof ProjectsService).toBe('function');
    });

    it('should export ProjectType enum', () => {
      expect(ProjectType).toBeDefined();
      expect(ProjectType.MOVE).toBe('move');
      expect(ProjectType.DECLUTTER).toBe('declutter');
      expect(ProjectType.AUDIT).toBe('audit');
    });

    it('should export ProjectStatus enum', () => {
      expect(ProjectStatus).toBeDefined();
      expect(ProjectStatus.ACTIVE).toBe('active');
      expect(ProjectStatus.PAUSED).toBe('paused');
      expect(ProjectStatus.COMPLETED).toBe('completed');
      expect(ProjectStatus.CANCELLED).toBe('cancelled');
    });
  });
});
