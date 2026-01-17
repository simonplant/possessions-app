import { Database } from '@/db/client';
import { movingProjects } from '@/db/schema/moving-projects';
import { containers } from '@/db/schema/containers';
import { items, ItemState } from '@/db/schema/items';
import { eq, and } from 'drizzle-orm';

/**
 * Loading state for a container during move
 */
export type LoadingStatus = 'pending' | 'loaded' | 'missing';

/**
 * A container in the loading verification workflow
 */
export interface LoadingContainer {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isSealed: boolean;
  status: LoadingStatus;
  loadedAt?: Date;
  loadingOrder: number;
  itemCount: number;
}

/**
 * Loading verification state for a moving project
 */
export interface LoadingVerificationState {
  projectId: string;
  projectName: string;
  fromBuildingId: string | null;
  fromBuildingName: string;
  toBuildingId: string | null;
  toBuildingName: string;
  moveDate: string | null;
  containers: LoadingContainer[];
  loadedCount: number;
  totalCount: number;
  progress: number;
  startedAt?: Date;
  completedAt?: Date;
}

/**
 * Loading manifest entry
 */
export interface LoadingManifestEntry {
  containerName: string;
  containerType: string | null;
  itemCount: number;
  loadedAt: Date | null;
  loadingOrder: number;
}

/**
 * Loading manifest
 */
export interface LoadingManifest {
  projectId: string;
  projectName: string;
  fromBuilding: string;
  toBuilding: string;
  moveDate: string | null;
  generatedAt: Date;
  containers: LoadingManifestEntry[];
  totalContainers: number;
  loadedContainers: number;
  missingContainers: string[];
}

/**
 * Persisted loading state in project notes
 */
interface PersistedLoadingState {
  loadedContainerIds: string[];
  loadedTimestamps: Record<string, string>; // containerId -> ISO timestamp
  startedAt?: string;
  completedAt?: string;
}

/**
 * LoadingVerificationService
 *
 * Manages the loading verification workflow during moves:
 * - Shows containers to load from source building
 * - Tracks which containers have been scanned/loaded
 * - Updates container items to IN_TRANSIT state
 * - Generates loading manifest
 * - Persists workflow state for resume capability
 */
export class LoadingVerificationService {
  constructor(private db: Database) {}

  /**
   * Get the current loading verification state for a project
   */
  async getLoadingState(projectId: string, userId: string): Promise<LoadingVerificationState | null> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
      with: {
        fromBuilding: true,
        toBuilding: true,
      },
    });

    if (!project) {
      return null;
    }

    // Get containers from source building
    const sourceContainers = await this.getSourceContainers(userId, project.fromBuildingId);

    // Load persisted state
    const persistedState = this.parseLoadingStateFromNotes(project.notes);
    const loadedIds = new Set(persistedState?.loadedContainerIds || []);

    // Build container list with loading status
    const loadingContainers: LoadingContainer[] = sourceContainers.map((container, index) => {
      const isLoaded = loadedIds.has(container.id);
      const loadedAtStr = persistedState?.loadedTimestamps?.[container.id];

      return {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status: isLoaded ? 'loaded' : 'pending',
        loadedAt: loadedAtStr ? new Date(loadedAtStr) : undefined,
        loadingOrder: index + 1,
        itemCount: container.itemCount,
      };
    });

    const loadedCount = loadingContainers.filter((c) => c.status === 'loaded').length;
    const totalCount = loadingContainers.length;

    return {
      projectId: project.id,
      projectName: project.name,
      fromBuildingId: project.fromBuildingId,
      fromBuildingName: project.fromBuilding?.name || 'Unknown',
      toBuildingId: project.toBuildingId,
      toBuildingName: project.toBuilding?.name || 'Unknown',
      moveDate: project.moveDate,
      containers: loadingContainers,
      loadedCount,
      totalCount,
      progress: totalCount > 0 ? Math.round((loadedCount / totalCount) * 100) : 0,
      startedAt: persistedState?.startedAt ? new Date(persistedState.startedAt) : undefined,
      completedAt: persistedState?.completedAt ? new Date(persistedState.completedAt) : undefined,
    };
  }

  /**
   * Mark a container as loaded (via QR scan or manual)
   * Updates all items in the container to IN_TRANSIT state
   */
  async markContainerLoaded(
    projectId: string,
    containerId: string,
    userId: string
  ): Promise<{ success: boolean; container?: LoadingContainer; error?: string }> {
    // Verify project exists and belongs to user
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    // Verify container exists and belongs to user
    const container = await this.db.query.containers.findFirst({
      where: and(eq(containers.id, containerId), eq(containers.userId, userId)),
      with: {
        items: true,
      },
    });

    if (!container) {
      return { success: false, error: 'Container not found' };
    }

    // Update all items in container to IN_TRANSIT state
    const containerItems = await this.db.query.items.findMany({
      where: and(eq(items.currentContainerId, containerId), eq(items.userId, userId)),
    });

    for (const item of containerItems) {
      await this.db
        .update(items)
        .set({
          state: ItemState.IN_TRANSIT,
          updatedAt: new Date(),
        })
        .where(eq(items.id, item.id));
    }

    // Update persisted state
    const now = new Date();
    const persistedState = this.parseLoadingStateFromNotes(project.notes) || {
      loadedContainerIds: [],
      loadedTimestamps: {},
    };

    // Set startedAt on first load
    if (!persistedState.startedAt) {
      persistedState.startedAt = now.toISOString();
    }

    // Add container to loaded list
    if (!persistedState.loadedContainerIds.includes(containerId)) {
      persistedState.loadedContainerIds.push(containerId);
    }
    persistedState.loadedTimestamps[containerId] = now.toISOString();

    // Save state
    await this.saveLoadingState(projectId, persistedState, project.notes);

    return {
      success: true,
      container: {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status: 'loaded',
        loadedAt: now,
        loadingOrder: 0, // Will be set by caller if needed
        itemCount: containerItems.length,
      },
    };
  }

  /**
   * Mark a container as not loaded (undo)
   */
  async unmarkContainerLoaded(
    projectId: string,
    containerId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    // Revert items in container back to PACKED state
    const containerItems = await this.db.query.items.findMany({
      where: and(eq(items.currentContainerId, containerId), eq(items.userId, userId)),
    });

    for (const item of containerItems) {
      await this.db
        .update(items)
        .set({
          state: ItemState.PACKED,
          updatedAt: new Date(),
        })
        .where(eq(items.id, item.id));
    }

    // Update persisted state
    const persistedState = this.parseLoadingStateFromNotes(project.notes);
    if (persistedState) {
      persistedState.loadedContainerIds = persistedState.loadedContainerIds.filter(
        (id) => id !== containerId
      );
      delete persistedState.loadedTimestamps[containerId];

      // Clear completedAt if we're unmarking
      persistedState.completedAt = undefined;

      await this.saveLoadingState(projectId, persistedState, project.notes);
    }

    return { success: true };
  }

  /**
   * Complete the loading verification workflow
   */
  async completeLoading(
    projectId: string,
    userId: string
  ): Promise<{ success: boolean; manifest?: LoadingManifest; error?: string }> {
    const state = await this.getLoadingState(projectId, userId);
    if (!state) {
      return { success: false, error: 'Project not found' };
    }

    // Mark workflow as completed
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    const persistedState = this.parseLoadingStateFromNotes(project.notes) || {
      loadedContainerIds: [],
      loadedTimestamps: {},
    };

    persistedState.completedAt = new Date().toISOString();
    await this.saveLoadingState(projectId, persistedState, project.notes);

    // Update project status to in_transit
    await this.db
      .update(movingProjects)
      .set({
        status: 'in_transit',
        updatedAt: new Date(),
      })
      .where(eq(movingProjects.id, projectId));

    // Generate manifest
    const manifest = await this.generateManifest(projectId, userId);

    return { success: true, manifest: manifest || undefined };
  }

  /**
   * Generate a loading manifest for the project
   */
  async generateManifest(projectId: string, userId: string): Promise<LoadingManifest | null> {
    const state = await this.getLoadingState(projectId, userId);
    if (!state) {
      return null;
    }

    const loadedContainers = state.containers.filter((c) => c.status === 'loaded');
    const missingContainers = state.containers
      .filter((c) => c.status === 'pending')
      .map((c) => c.name);

    return {
      projectId: state.projectId,
      projectName: state.projectName,
      fromBuilding: state.fromBuildingName,
      toBuilding: state.toBuildingName,
      moveDate: state.moveDate,
      generatedAt: new Date(),
      containers: loadedContainers.map((c) => ({
        containerName: c.name,
        containerType: c.type,
        itemCount: c.itemCount,
        loadedAt: c.loadedAt || null,
        loadingOrder: c.loadingOrder,
      })),
      totalContainers: state.totalCount,
      loadedContainers: state.loadedCount,
      missingContainers,
    };
  }

  /**
   * Cancel the loading verification workflow
   */
  async cancelLoading(
    projectId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    // Get current loading state to revert items
    const persistedState = this.parseLoadingStateFromNotes(project.notes);
    if (persistedState && persistedState.loadedContainerIds.length > 0) {
      // Revert all loaded container items back to PACKED
      for (const containerId of persistedState.loadedContainerIds) {
        const containerItems = await this.db.query.items.findMany({
          where: and(eq(items.currentContainerId, containerId), eq(items.userId, userId)),
        });

        for (const item of containerItems) {
          await this.db
            .update(items)
            .set({
              state: ItemState.PACKED,
              updatedAt: new Date(),
            })
            .where(eq(items.id, item.id));
        }
      }
    }

    // Clear loading state from notes
    await this.clearLoadingState(projectId, project.notes);

    return { success: true };
  }

  /**
   * Get container by QR code scan
   * Returns the container if it belongs to the source building
   */
  async getContainerByQRScan(
    projectId: string,
    containerId: string,
    userId: string
  ): Promise<{ found: boolean; container?: LoadingContainer; error?: string }> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { found: false, error: 'Project not found' };
    }

    const container = await this.db.query.containers.findFirst({
      where: and(eq(containers.id, containerId), eq(containers.userId, userId)),
      with: {
        items: true,
      },
    });

    if (!container) {
      return { found: false, error: 'Container not found' };
    }

    // Check if container is at source building
    if (project.fromBuildingId && container.currentBuildingId !== project.fromBuildingId) {
      return {
        found: false,
        error: 'Container is not at the source building for this move',
      };
    }

    // Check if already loaded
    const persistedState = this.parseLoadingStateFromNotes(project.notes);
    const isLoaded = persistedState?.loadedContainerIds.includes(containerId) || false;

    return {
      found: true,
      container: {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status: isLoaded ? 'loaded' : 'pending',
        loadedAt: persistedState?.loadedTimestamps?.[containerId]
          ? new Date(persistedState.loadedTimestamps[containerId])
          : undefined,
        loadingOrder: 0,
        itemCount: container.items?.length || 0,
      },
    };
  }

  // ========================================
  // Private Helpers
  // ========================================

  private async getSourceContainers(
    userId: string,
    fromBuildingId?: string | null
  ): Promise<
    {
      id: string;
      name: string;
      type: string | null;
      description: string | null;
      isSealed: boolean;
      itemCount: number;
    }[]
  > {
    const whereClause = fromBuildingId
      ? and(eq(containers.userId, userId), eq(containers.currentBuildingId, fromBuildingId))
      : eq(containers.userId, userId);

    const results = await this.db.query.containers.findMany({
      where: whereClause,
      orderBy: (c, { asc }) => [asc(c.name)],
      with: {
        items: true,
      },
    });

    return results.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      description: c.description,
      isSealed: c.isSealed,
      itemCount: c.items?.length || 0,
    }));
  }

  private parseLoadingStateFromNotes(notes?: string | null): PersistedLoadingState | null {
    if (!notes) return null;

    // Find the LOADING_STATE marker and extract JSON (handle nested braces)
    const startMarker = '[LOADING_STATE:';
    const startIdx = notes.indexOf(startMarker);
    if (startIdx === -1) return null;

    const jsonStart = startIdx + startMarker.length;
    let braceCount = 0;
    let jsonEnd = -1;

    for (let i = jsonStart; i < notes.length; i++) {
      if (notes[i] === '{') braceCount++;
      if (notes[i] === '}') braceCount--;
      if (braceCount === 0 && notes[i] === '}') {
        jsonEnd = i + 1;
        break;
      }
    }

    if (jsonEnd === -1) return null;

    try {
      return JSON.parse(notes.substring(jsonStart, jsonEnd));
    } catch {
      return null;
    }
  }

  private async saveLoadingState(
    projectId: string,
    state: PersistedLoadingState,
    existingNotes?: string | null
  ): Promise<void> {
    const stateMarker = `[LOADING_STATE:${JSON.stringify(state)}]`;

    let newNotes = existingNotes || '';
    const startMarker = '[LOADING_STATE:';
    const startIdx = newNotes.indexOf(startMarker);

    if (startIdx !== -1) {
      // Find the end of the existing marker
      let braceCount = 0;
      let endIdx = -1;
      for (let i = startIdx + startMarker.length; i < newNotes.length; i++) {
        if (newNotes[i] === '{') braceCount++;
        if (newNotes[i] === '}') braceCount--;
        if (braceCount === 0 && newNotes[i] === ']') {
          endIdx = i + 1;
          break;
        }
      }
      if (endIdx !== -1) {
        newNotes = newNotes.substring(0, startIdx) + stateMarker + newNotes.substring(endIdx);
      }
    } else {
      newNotes = newNotes ? `${newNotes}\n${stateMarker}` : stateMarker;
    }

    await this.db
      .update(movingProjects)
      .set({ notes: newNotes, updatedAt: new Date() })
      .where(eq(movingProjects.id, projectId));
  }

  private async clearLoadingState(projectId: string, existingNotes?: string | null): Promise<void> {
    if (!existingNotes) return;

    const startMarker = '[LOADING_STATE:';
    const startIdx = existingNotes.indexOf(startMarker);
    if (startIdx === -1) return;

    // Find the end of the marker
    let braceCount = 0;
    let endIdx = -1;
    for (let i = startIdx + startMarker.length; i < existingNotes.length; i++) {
      if (existingNotes[i] === '{') braceCount++;
      if (existingNotes[i] === '}') braceCount--;
      if (braceCount === 0 && existingNotes[i] === ']') {
        endIdx = i + 1;
        break;
      }
    }

    const newNotes =
      endIdx !== -1
        ? (existingNotes.substring(0, startIdx) + existingNotes.substring(endIdx)).trim()
        : existingNotes;

    await this.db
      .update(movingProjects)
      .set({ notes: newNotes || null, updatedAt: new Date() })
      .where(eq(movingProjects.id, projectId));
  }
}
