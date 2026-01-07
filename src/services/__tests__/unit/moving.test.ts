/**
 * MovingService Unit Tests
 *
 * PHASE 2: Tests for moving workflow management
 */

import { MovingService } from '@/services/moving';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestProperty,
} from '@/lib/test-utils/database';

describe('MovingService', () => {
  let service: MovingService;
  let testUserId: string;

  beforeAll(async () => {
    const db = getTestDb();
    service = new MovingService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('Moving Project Operations', () => {
    it('should create a moving project', async () => {
      const fromProperty = await createTestProperty(testUserId, { name: 'Old Home' });
      const toProperty = await createTestProperty(testUserId, { name: 'New Home' });

      const project = await service.createProject({
        userId: testUserId,
        name: 'Move to Seattle',
        description: 'Moving across the country',
        fromPropertyId: fromProperty.id,
        toPropertyId: toProperty.id,
        moveDate: '2026-02-15',
        status: 'planning',
      });

      expect(project).toMatchObject({
        userId: testUserId,
        name: 'Move to Seattle',
        description: 'Moving across the country',
        fromPropertyId: fromProperty.id,
        toPropertyId: toProperty.id,
        moveDate: '2026-02-15',
        status: 'planning',
        isArchived: false,
      });
      expect(project.id).toBeDefined();
    });

    it('should get a project by id with relations', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Local Move',
        status: 'planning',
      });

      const found = await service.getProject(project.id);

      expect(found).toBeDefined();
      expect(found?.name).toBe('Local Move');
      expect(found?.tasks).toBeDefined();
    });

    it('should get all projects for a user', async () => {
      await service.createProject({
        userId: testUserId,
        name: 'Project 1',
        status: 'planning',
      });
      await service.createProject({
        userId: testUserId,
        name: 'Project 2',
        status: 'packing',
      });

      const projects = await service.getUserProjects(testUserId);

      expect(projects).toHaveLength(2);
      expect(projects.map((p) => p.name).sort()).toEqual(['Project 1', 'Project 2']);
    });

    it('should filter out archived projects by default', async () => {
      await service.createProject({
        userId: testUserId,
        name: 'Active Project',
        status: 'planning',
        isArchived: false,
      });
      await service.createProject({
        userId: testUserId,
        name: 'Archived Project',
        status: 'completed',
        isArchived: true,
      });

      const projects = await service.getUserProjects(testUserId, false);

      expect(projects).toHaveLength(1);
      expect(projects[0].name).toBe('Active Project');
    });

    it('should include archived projects when requested', async () => {
      await service.createProject({
        userId: testUserId,
        name: 'Active',
        status: 'planning',
      });
      await service.createProject({
        userId: testUserId,
        name: 'Archived',
        status: 'completed',
        isArchived: true,
      });

      const projects = await service.getUserProjects(testUserId, true);

      expect(projects).toHaveLength(2);
    });

    it('should get only active (non-archived) projects', async () => {
      await service.createProject({
        userId: testUserId,
        name: 'Active 1',
        status: 'planning',
      });
      await service.createProject({
        userId: testUserId,
        name: 'Active 2',
        status: 'packing',
      });
      await service.createProject({
        userId: testUserId,
        name: 'Archived',
        isArchived: true,
        status: 'completed',
      });

      const active = await service.getActiveProjects(testUserId);

      expect(active).toHaveLength(2);
      expect(active.every((p) => !p.isArchived)).toBe(true);
    });

    it('should update a project', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const updated = await service.updateProject(project.id, {
        name: 'Updated Move',
        status: 'packing',
        notes: 'Started packing',
      });

      expect(updated.name).toBe('Updated Move');
      expect(updated.status).toBe('packing');
      expect(updated.notes).toBe('Started packing');
    });

    it('should update project status', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const updated = await service.updateProjectStatus(project.id, 'in_transit');

      expect(updated.status).toBe('in_transit');
    });

    it('should archive a project', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'unpacking',
      });

      const archived = await service.archiveProject(project.id);

      expect(archived.isArchived).toBe(true);
      expect(archived.status).toBe('completed');
    });

    it('should delete a project', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      await service.deleteProject(project.id);

      const found = await service.getProject(project.id);
      expect(found).toBeUndefined();
    });

    it('should support all project statuses', async () => {
      const statuses: Array<'planning' | 'packing' | 'in_transit' | 'unpacking' | 'completed' | 'cancelled'> = [
        'planning',
        'packing',
        'in_transit',
        'unpacking',
        'completed',
        'cancelled',
      ];

      for (const status of statuses) {
        const project = await service.createProject({
          userId: testUserId,
          name: `Project ${status}`,
          status,
        });

        expect(project.status).toBe(status);
      }
    });
  });

  describe('Moving Task Operations', () => {
    it('should create a task for a project', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Reserve moving truck',
        category: 'logistics',
        priority: 'high',
        dueDate: '2026-02-10',
      });

      expect(task).toMatchObject({
        projectId: project.id,
        title: 'Reserve moving truck',
        category: 'logistics',
        priority: 'high',
        dueDate: '2026-02-10',
        isCompleted: false,
      });
    });

    it('should get a task by id', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Pack kitchen',
      });

      const found = await service.getTask(task.id);

      expect(found).toBeDefined();
      expect(found?.title).toBe('Pack kitchen');
      expect(found?.project).toBeDefined();
    });

    it('should get all tasks for a project', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      await service.createTask({ projectId: project.id, title: 'Task 1' });
      await service.createTask({ projectId: project.id, title: 'Task 2' });
      await service.createTask({ projectId: project.id, title: 'Task 3' });

      const tasks = await service.getProjectTasks(project.id);

      expect(tasks).toHaveLength(3);
      expect(tasks.map((t) => t.title).sort()).toEqual(['Task 1', 'Task 2', 'Task 3']);
    });

    it('should update a task', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Old Title',
      });

      const updated = await service.updateTask(task.id, {
        title: 'Updated Title',
        description: 'Added description',
        priority: 'high',
      });

      expect(updated.title).toBe('Updated Title');
      expect(updated.description).toBe('Added description');
      expect(updated.priority).toBe('high');
    });

    it('should complete a task', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Get boxes',
      });

      const completed = await service.completeTask(task.id, testUserId);

      expect(completed.isCompleted).toBe(true);
      expect(completed.completedAt).toBeDefined();
      expect(completed.completedBy).toBe(testUserId);
    });

    it('should uncomplete a task', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Task',
      });

      await service.completeTask(task.id, testUserId);
      const uncompleted = await service.uncompleteTask(task.id);

      expect(uncompleted.isCompleted).toBe(false);
      expect(uncompleted.completedAt).toBeNull();
      expect(uncompleted.completedBy).toBeNull();
    });

    it('should delete a task', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Task',
      });

      await service.deleteTask(task.id);

      const found = await service.getTask(task.id);
      expect(found).toBeUndefined();
    });

    it('should cascade delete tasks when project is deleted', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task = await service.createTask({
        projectId: project.id,
        title: 'Task',
      });

      await service.deleteProject(project.id);

      const foundTask = await service.getTask(task.id);
      expect(foundTask).toBeUndefined();
    });
  });

  describe('Project with Default Tasks', () => {
    it('should create a project with 14 default tasks', async () => {
      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Big Move',
        description: 'Moving to new city',
      });

      const tasks = await service.getProjectTasks(project.id);

      expect(tasks).toHaveLength(14);
      expect(project.status).toBe('planning');
    });

    it('should create tasks with correct categories', async () => {
      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const tasks = await service.getProjectTasks(project.id);

      const categories = tasks.map((t) => t.category);
      expect(categories).toContain('logistics');
      expect(categories).toContain('packing');
      expect(categories).toContain('utilities');
      expect(categories).toContain('cleaning');
    });

    it('should create tasks with correct priorities', async () => {
      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const tasks = await service.getProjectTasks(project.id);

      const priorities = tasks.map((t) => t.priority);
      expect(priorities).toContain('high');
      expect(priorities).toContain('medium');
      expect(priorities).toContain('low');
    });

    it('should create default tasks for specific task categories', async () => {
      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const tasks = await service.getProjectTasks(project.id);
      const taskTitles = tasks.map((t) => t.title);

      // Verify some key tasks exist
      expect(taskTitles).toContain('Research moving companies');
      expect(taskTitles).toContain('Order packing supplies');
      expect(taskTitles).toContain('Schedule utility disconnection');
      expect(taskTitles).toContain('Deep clean old property');
    });
  });

  describe('Project Progress Calculation', () => {
    it('should calculate 0% progress when no tasks completed', async () => {
      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move',
      });

      const progress = await service.getProjectProgress(project.id);

      expect(progress).toBe(0);
    });

    it('should calculate 50% progress when half of tasks completed', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task1 = await service.createTask({ projectId: project.id, title: 'Task 1' });
      const task2 = await service.createTask({ projectId: project.id, title: 'Task 2' });

      await service.completeTask(task1.id);

      const progress = await service.getProjectProgress(project.id);

      expect(progress).toBe(50);
    });

    it('should calculate 100% progress when all tasks completed', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const task1 = await service.createTask({ projectId: project.id, title: 'Task 1' });
      const task2 = await service.createTask({ projectId: project.id, title: 'Task 2' });

      await service.completeTask(task1.id);
      await service.completeTask(task2.id);

      const progress = await service.getProjectProgress(project.id);

      expect(progress).toBe(100);
    });

    it('should return 0% progress for project with no tasks', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      const progress = await service.getProjectProgress(project.id);

      expect(progress).toBe(0);
    });

    it('should round progress to nearest integer', async () => {
      const project = await service.createProject({
        userId: testUserId,
        name: 'Move',
        status: 'planning',
      });

      // Create 3 tasks, complete 1 (should be 33.333...% -> 33%)
      await service.createTask({ projectId: project.id, title: 'Task 1' });
      await service.createTask({ projectId: project.id, title: 'Task 2' });
      const task3 = await service.createTask({ projectId: project.id, title: 'Task 3' });

      await service.completeTask(task3.id);

      const progress = await service.getProjectProgress(project.id);

      expect(progress).toBe(33); // Rounded down from 33.33
    });
  });

  describe('Realistic Moving Workflow', () => {
    it('should support a complete moving workflow lifecycle', async () => {
      // 1. Create project in planning stage
      const fromHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const toHome = await createTestProperty(testUserId, { name: 'New Home' });

      const project = await service.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move to New City',
        fromPropertyId: fromHome.id,
        toPropertyId: toHome.id,
        moveDate: '2026-03-01',
      });

      expect(project.status).toBe('planning');

      // 2. Complete some planning tasks
      const tasks = await service.getProjectTasks(project.id);
      const planningTask = tasks.find((t) => t.category === 'logistics');
      if (planningTask) {
        await service.completeTask(planningTask.id, testUserId);
      }

      // 3. Move to packing stage
      await service.updateProjectStatus(project.id, 'packing');

      // 4. Complete packing tasks
      const packingTask = tasks.find((t) => t.category === 'packing');
      if (packingTask) {
        await service.completeTask(packingTask.id, testUserId);
      }

      // 5. Move to in_transit stage
      await service.updateProjectStatus(project.id, 'in_transit');

      // 6. Move to unpacking stage
      await service.updateProjectStatus(project.id, 'unpacking');

      // 7. Complete and archive
      const archived = await service.archiveProject(project.id);

      expect(archived.isArchived).toBe(true);
      expect(archived.status).toBe('completed');

      // Verify project no longer appears in active list
      const activeProjects = await service.getActiveProjects(testUserId);
      expect(activeProjects).toHaveLength(0);
    });
  });
});
