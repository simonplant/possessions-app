/**
 * Moving Workflow API Integration Tests
 *
 * PHASE 2: Real-world moving project and task management scenarios
 */

import { MovingService } from '@/services/moving';
import { InventoryService } from '@/services/inventory';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestProperty,
} from '@/lib/test-utils/database';

describe('Moving Workflow API Integration', () => {
  let movingService: MovingService;
  let inventoryService: InventoryService;
  let testUserId: string;

  beforeAll(async () => {
    const db = getTestDb();
    movingService = new MovingService(db);
    inventoryService = new InventoryService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('Complete Moving Workflow', () => {
    it('should handle full moving project lifecycle from planning to completion', async () => {
      // Create properties
      const oldHome = await createTestProperty(testUserId, {
        name: 'Old Apartment',
        type: 'home',
        address: '123 Oak St',
      });

      const newHome = await createTestProperty(testUserId, {
        name: 'New House',
        type: 'home',
        address: '456 Maple Ave',
      });

      // 1. Create moving project with default tasks
      const project = await movingService.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move to New House',
        description: 'Cross-town move',
        fromPropertyId: oldHome.id,
        toPropertyId: newHome.id,
        moveDate: '2026-02-15',
      });

      expect(project.status).toBe('planning');

      const tasks = await movingService.getProjectTasks(project.id);
      expect(tasks).toHaveLength(14);

      // 2. Complete planning tasks
      const planningTasks = tasks.filter((t) => t.category === 'logistics');
      for (const task of planningTasks.slice(0, 2)) {
        await movingService.completeTask(task.id, testUserId);
      }

      let progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBeGreaterThan(0);
      expect(progress).toBeLessThan(100);

      // 3. Move to packing phase
      await movingService.updateProjectStatus(project.id, 'packing');
      const packingProject = await movingService.getProject(project.id);
      expect(packingProject?.status).toBe('packing');

      // 4. Complete some packing tasks
      const packingTasks = tasks.filter((t) => t.category === 'packing');
      for (const task of packingTasks) {
        await movingService.completeTask(task.id, testUserId);
      }

      // 5. Move to in_transit
      await movingService.updateProjectStatus(project.id, 'in_transit');

      // 6. Move to unpacking
      await movingService.updateProjectStatus(project.id, 'unpacking');

      // 7. Complete remaining tasks
      const allTasks = await movingService.getProjectTasks(project.id);
      for (const task of allTasks.filter((t) => !t.isCompleted)) {
        await movingService.completeTask(task.id, testUserId);
      }

      // 8. Verify 100% completion
      progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBe(100);

      // 9. Archive project
      const archived = await movingService.archiveProject(project.id);
      expect(archived.isArchived).toBe(true);
      expect(archived.status).toBe('completed');

      // 10. Verify not in active projects list
      const activeProjects = await movingService.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(0);
    });
  });

  describe('Multiple Concurrent Projects', () => {
    it('should manage multiple moves simultaneously', async () => {
      const home1 = await createTestProperty(testUserId, { name: 'Home 1' });
      const home2 = await createTestProperty(testUserId, { name: 'Home 2' });
      const storage = await createTestProperty(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });

      // Project 1: Main house move
      const project1 = await movingService.createProject({
        userId: testUserId,
        name: 'Main Move',
        fromPropertyId: home1.id,
        toPropertyId: home2.id,
        moveDate: '2026-03-01',
        status: 'packing',
      });

      // Project 2: Moving items to storage
      const project2 = await movingService.createProject({
        userId: testUserId,
        name: 'To Storage',
        fromPropertyId: home1.id,
        toPropertyId: storage.id,
        moveDate: '2026-02-20',
        status: 'planning',
      });

      const projects = await movingService.getUserProjects(testUserId);
      expect(projects).toHaveLength(2);

      const activeProjects = await movingService.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(2);
    });

    it('should show only active projects by default', async () => {
      // Active project
      await movingService.createProject({
        userId: testUserId,
        name: 'Active Move',
        status: 'packing',
        isArchived: false,
      });

      // Completed and archived project
      await movingService.createProject({
        userId: testUserId,
        name: 'Old Move',
        status: 'completed',
        isArchived: true,
      });

      const activeProjects = await movingService.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(1);
      expect(activeProjects[0].name).toBe('Active Move');
    });
  });

  describe('Task Management', () => {
    it('should add custom tasks to project', async () => {
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      // Add custom tasks
      await movingService.createTask({
        projectId: project.id,
        title: 'Hire piano movers',
        category: 'logistics',
        priority: 'high',
        dueDate: '2026-02-10',
      });

      await movingService.createTask({
        projectId: project.id,
        title: 'Photograph each room before leaving',
        category: 'cleaning',
        priority: 'medium',
      });

      await movingService.createTask({
        projectId: project.id,
        title: 'Update driver license address',
        category: 'utilities',
        priority: 'low',
      });

      const tasks = await movingService.getProjectTasks(project.id);
      expect(tasks).toHaveLength(3);
    });

    it('should organize tasks by category', async () => {
      const project = await movingService.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const tasks = await movingService.getProjectTasks(project.id);

      const logistics = tasks.filter((t) => t.category === 'logistics');
      const packing = tasks.filter((t) => t.category === 'packing');
      const utilities = tasks.filter((t) => t.category === 'utilities');
      const cleaning = tasks.filter((t) => t.category === 'cleaning');

      expect(logistics.length).toBeGreaterThan(0);
      expect(packing.length).toBeGreaterThan(0);
      expect(utilities.length).toBeGreaterThan(0);
      expect(cleaning.length).toBeGreaterThan(0);
    });

    it('should organize tasks by priority', async () => {
      const project = await movingService.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const tasks = await movingService.getProjectTasks(project.id);

      const highPriority = tasks.filter((t) => t.priority === 'high');
      const mediumPriority = tasks.filter((t) => t.priority === 'medium');
      const lowPriority = tasks.filter((t) => t.priority === 'low');

      expect(highPriority.length).toBeGreaterThan(0);
      expect(mediumPriority.length).toBeGreaterThan(0);
      expect(lowPriority.length).toBeGreaterThan(0);
    });

    it('should allow updating task details', async () => {
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await movingService.createTask({
        projectId: project.id,
        title: 'Initial Title',
        priority: 'low',
      });

      const updated = await movingService.updateTask(task.id, {
        title: 'Updated Title',
        description: 'Added description',
        priority: 'high',
        dueDate: '2026-02-10',
      });

      expect(updated.title).toBe('Updated Title');
      expect(updated.description).toBe('Added description');
      expect(updated.priority).toBe('high');
      expect(updated.dueDate).toBe('2026-02-10');
    });

    it('should toggle task completion status', async () => {
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await movingService.createTask({
        projectId: project.id,
        title: 'Task',
      });

      // Complete
      const completed = await movingService.completeTask(task.id, testUserId);
      expect(completed.isCompleted).toBe(true);
      expect(completed.completedAt).toBeDefined();
      expect(completed.completedBy).toBe(testUserId);

      // Uncomplete
      const uncompleted = await movingService.uncompleteTask(task.id);
      expect(uncompleted.isCompleted).toBe(false);
      expect(uncompleted.completedAt).toBeNull();
      expect(uncompleted.completedBy).toBeNull();
    });

    it('should delete tasks from project', async () => {
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task1 = await movingService.createTask({ projectId: project.id, title: 'Task 1' });
      const task2 = await movingService.createTask({ projectId: project.id, title: 'Task 2' });
      const task3 = await movingService.createTask({ projectId: project.id, title: 'Task 3' });

      // Delete task 2
      await movingService.deleteTask(task2.id);

      const remainingTasks = await movingService.getProjectTasks(project.id);
      expect(remainingTasks).toHaveLength(2);
      expect(remainingTasks.map((t) => t.title).sort()).toEqual(['Task 1', 'Task 3']);
    });
  });

  describe('Progress Tracking', () => {
    it('should accurately calculate progress as tasks are completed', async () => {
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      // Create 10 tasks
      for (let i = 1; i <= 10; i++) {
        await movingService.createTask({
          projectId: project.id,
          title: `Task ${i}`,
        });
      }

      // 0% initially
      let progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBe(0);

      // Complete 5 tasks (50%)
      const tasks = await movingService.getProjectTasks(project.id);
      for (let i = 0; i < 5; i++) {
        await movingService.completeTask(tasks[i].id, testUserId);
      }

      progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBe(50);

      // Complete remaining 5 tasks (100%)
      for (let i = 5; i < 10; i++) {
        await movingService.completeTask(tasks[i].id, testUserId);
      }

      progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBe(100);
    });
  });

  describe('Integration with Inventory', () => {
    it('should coordinate moving project with container tracking', async () => {
      // Create properties
      const oldHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const newHome = await createTestProperty(testUserId, { name: 'New Home' });

      // Create moving project
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Local Move',
        fromPropertyId: oldHome.id,
        toPropertyId: newHome.id,
        status: 'packing',
      });

      // Create containers as part of move
      const box1 = await inventoryService.createContainer({
        userId: testUserId,
        name: 'Box #1',
        type: 'box',
        currentPropertyId: oldHome.id,
      });

      const box2 = await inventoryService.createContainer({
        userId: testUserId,
        name: 'Box #2',
        type: 'box',
        currentPropertyId: oldHome.id,
      });

      // Pack boxes
      await inventoryService.sealContainer(box1.id);
      await inventoryService.sealContainer(box2.id);

      // Complete packing task
      const tasks = await movingService.getProjectTasks(project.id);
      const packingTask = tasks.find((t) => t.title.includes('Pack'));
      if (packingTask) {
        await movingService.completeTask(packingTask.id, testUserId);
      }

      // Move boxes to new home
      await inventoryService.moveContainer({
        containerId: box1.id,
        toPropertyId: newHome.id,
        actorId: testUserId,
      });

      await inventoryService.moveContainer({
        containerId: box2.id,
        toPropertyId: newHome.id,
        actorId: testUserId,
      });

      // Update project status
      await movingService.updateProjectStatus(project.id, 'unpacking');

      // Verify integration
      const updatedProject = await movingService.getProject(project.id);
      expect(updatedProject?.status).toBe('unpacking');

      const containers = await inventoryService.getUserContainers(testUserId);
      expect(containers.every((c) => c.currentPropertyId === newHome.id)).toBe(true);
    });
  });

  describe('Project Archive and History', () => {
    it('should maintain archived projects for historical reference', async () => {
      // Create and complete a move
      const project = await movingService.createProject({
        userId: testUserId,
        name: 'Historical Move',
        status: 'completed',
        moveDate: '2025-12-01',
      });

      // Archive it
      await movingService.archiveProject(project.id);

      // Should not appear in active projects
      const activeProjects = await movingService.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(0);

      // Should appear when including archived
      const allProjects = await movingService.getUserProjects(testUserId, true);
      expect(allProjects).toHaveLength(1);
      expect(allProjects[0].isArchived).toBe(true);
    });

    it('should support multiple archived projects', async () => {
      // Create multiple moves over time
      const moves = [
        { name: '2024 Move', date: '2024-06-01' },
        { name: '2025 Move', date: '2025-03-15' },
        { name: '2026 Move (Current)', date: '2026-02-01' },
      ];

      for (const move of moves) {
        const project = await movingService.createProject({
          userId: testUserId,
          name: move.name,
          moveDate: move.date,
          status: move.name.includes('Current') ? 'planning' : 'completed',
        });

        if (!move.name.includes('Current')) {
          await movingService.archiveProject(project.id);
        }
      }

      const activeProjects = await movingService.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(1);
      expect(activeProjects[0].name).toBe('2026 Move (Current)');

      const allProjects = await movingService.getUserProjects(testUserId, true);
      expect(allProjects).toHaveLength(3);
    });
  });
});
