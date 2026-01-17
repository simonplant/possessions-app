import { Database } from '@/db/client';
import { movingProjects } from '@/db/schema/moving-projects';
import { containers } from '@/db/schema/containers';
import { items, ItemState } from '@/db/schema/items';
import { eq, and } from 'drizzle-orm';

/**
 * Arrival status for a container during arrival verification
 */
export type ArrivalStatus = 'pending' | 'arrived' | 'missing';

/**
 * A container in the arrival verification workflow
 */
export interface ArrivalContainer {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  isSealed: boolean;
  status: ArrivalStatus;
  arrivedAt?: Date;
  arrivalOrder: number;
  itemCount: number;
  loadedAt?: Date;
}

/**
 * Arrival verification state for a moving project
 */
export interface ArrivalVerificationState {
  projectId: string;
  projectName: string;
  fromBuildingId: string | null;
  fromBuildingName: string;
  toBuildingId: string | null;
  toBuildingName: string;
  moveDate: string | null;
  containers: ArrivalContainer[];
  arrivedCount: number;
  missingCount: number;
  totalCount: number;
  progress: number;
  startedAt?: Date;
  completedAt?: Date;
}

/**
 * Arrival manifest entry
 */
export interface ArrivalManifestEntry {
  containerName: string;
  containerType: string | null;
  itemCount: number;
  loadedAt: Date | null;
  arrivedAt: Date | null;
  arrivalOrder: number;
}

/**
 * Arrival manifest with discrepancies
 */
export interface ArrivalManifest {
  projectId: string;
  projectName: string;
  fromBuilding: string;
  toBuilding: string;
  moveDate: string | null;
  generatedAt: Date;
  containers: ArrivalManifestEntry[];
  totalContainers: number;
  arrivedContainers: number;
  missingContainers: string[];
  discrepancies: string[];
}

/**
 * Arrival report comparing loading vs arrival
 */
export interface ArrivalReport {
  projectId: string;
  projectName: string;
  fromBuilding: string;
  toBuilding: string;
  moveDate: string | null;
  generatedAt: Date;
  summary: {
    loadedCount: number;
    arrivedCount: number;
    missingCount: number;
  };
  arrivedContainers: ArrivalManifestEntry[];
  missingContainers: string[];
  discrepancies: string[];
}

/**
 * Persisted arrival state in project notes
 */
interface PersistedArrivalState {
  arrivedContainerIds: string[];
  arrivedTimestamps: Record<string, string>; // containerId -> ISO timestamp
  missingContainerIds: string[];
  startedAt?: string;
  completedAt?: string;
}

/**
 * Persisted loading state from loading verification workflow
 */
interface PersistedLoadingState {
  loadedContainerIds: string[];
  loadedTimestamps: Record<string, string>; // containerId -> ISO timestamp
  startedAt?: string;
  completedAt?: string;
}

/**
 * ArrivalVerificationService
 *
 * Manages the arrival verification workflow after moves:
 * - Shows containers expected from loading manifest
 * - Tracks which containers have been scanned/arrived
 * - Compares loaded vs arrived counts
 * - Flags missing containers immediately
 * - Updates container locations to destination building
 * - Generates arrival report with discrepancies
 * - Persists workflow state for resume capability
 */
export class ArrivalVerificationService {
  constructor(private db: Database) {}

  /**
   * Get the current arrival verification state for a project
   */
  async getArrivalState(projectId: string, userId: string): Promise<ArrivalVerificationState | null> {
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

    // Get loading manifest (containers that were loaded)
    const loadingState = this.parseLoadingStateFromNotes(project.notes);
    const loadedIds = new Set(loadingState?.loadedContainerIds || []);

    // Get all loaded containers (from loading manifest)
    const loadedContainers = await this.getLoadedContainers(userId, loadedIds);

    // Load persisted arrival state
    const arrivalState = this.parseArrivalStateFromNotes(project.notes);
    const arrivedIds = new Set(arrivalState?.arrivedContainerIds || []);
    const missingIds = new Set(arrivalState?.missingContainerIds || []);

    // Build container list with arrival status
    const arrivalContainers: ArrivalContainer[] = loadedContainers.map((container, index) => {
      const isArrived = arrivedIds.has(container.id);
      const isMissing = missingIds.has(container.id);
      const arrivedAtStr = arrivalState?.arrivedTimestamps?.[container.id];
      const loadedAtStr = loadingState?.loadedTimestamps?.[container.id];

      let status: ArrivalStatus = 'pending';
      if (isArrived) status = 'arrived';
      else if (isMissing) status = 'missing';

      return {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status,
        arrivedAt: arrivedAtStr ? new Date(arrivedAtStr) : undefined,
        loadedAt: loadedAtStr ? new Date(loadedAtStr) : undefined,
        arrivalOrder: index + 1,
        itemCount: container.itemCount,
      };
    });

    const arrivedCount = arrivalContainers.filter((c) => c.status === 'arrived').length;
    const missingCount = arrivalContainers.filter((c) => c.status === 'missing').length;
    const totalCount = arrivalContainers.length;

    return {
      projectId: project.id,
      projectName: project.name,
      fromBuildingId: project.fromBuildingId,
      fromBuildingName: project.fromBuilding?.name || 'Unknown',
      toBuildingId: project.toBuildingId,
      toBuildingName: project.toBuilding?.name || 'Unknown',
      moveDate: project.moveDate,
      containers: arrivalContainers,
      arrivedCount,
      missingCount,
      totalCount,
      progress: totalCount > 0 ? Math.round((arrivedCount / totalCount) * 100) : 0,
      startedAt: arrivalState?.startedAt ? new Date(arrivalState.startedAt) : undefined,
      completedAt: arrivalState?.completedAt ? new Date(arrivalState.completedAt) : undefined,
    };
  }

  /**
   * Mark a container as arrived (via QR scan or manual)
   * Updates container location and item states to destination
   */
  async markContainerArrived(
    projectId: string,
    containerId: string,
    userId: string
  ): Promise<{ success: boolean; container?: ArrivalContainer; error?: string }> {
    // Verify project exists and belongs to user
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
      with: {
        toBuilding: true,
      },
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

    // Verify container was in the loading manifest
    const loadingState = this.parseLoadingStateFromNotes(project.notes);
    if (!loadingState?.loadedContainerIds.includes(containerId)) {
      return { success: false, error: 'Container was not in the loading manifest' };
    }

    // Update container location to destination building
    if (project.toBuildingId) {
      await this.db
        .update(containers)
        .set({
          currentBuildingId: project.toBuildingId,
          currentLocationId: null, // Clear location, user will assign later
          updatedAt: new Date(),
        })
        .where(eq(containers.id, containerId));
    }

    // Update all items in container: IN_TRANSIT -> PACKED (arrived but still in container)
    const containerItems = await this.db.query.items.findMany({
      where: and(eq(items.currentContainerId, containerId), eq(items.userId, userId)),
    });

    for (const item of containerItems) {
      await this.db
        .update(items)
        .set({
          state: ItemState.PACKED,
          currentBuildingId: project.toBuildingId,
          updatedAt: new Date(),
        })
        .where(eq(items.id, item.id));
    }

    // Update persisted state
    const now = new Date();
    const arrivalState = this.parseArrivalStateFromNotes(project.notes) || {
      arrivedContainerIds: [],
      arrivedTimestamps: {},
      missingContainerIds: [],
    };

    // Set startedAt on first arrival
    if (!arrivalState.startedAt) {
      arrivalState.startedAt = now.toISOString();
    }

    // Add container to arrived list
    if (!arrivalState.arrivedContainerIds.includes(containerId)) {
      arrivalState.arrivedContainerIds.push(containerId);
    }
    arrivalState.arrivedTimestamps[containerId] = now.toISOString();

    // Remove from missing if it was there
    arrivalState.missingContainerIds = arrivalState.missingContainerIds.filter(
      (id) => id !== containerId
    );

    // Save state
    await this.saveArrivalState(projectId, arrivalState, project.notes);

    return {
      success: true,
      container: {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status: 'arrived',
        arrivedAt: now,
        loadedAt: loadingState?.loadedTimestamps?.[containerId]
          ? new Date(loadingState.loadedTimestamps[containerId])
          : undefined,
        arrivalOrder: 0, // Will be set by caller if needed
        itemCount: containerItems.length,
      },
    };
  }

  /**
   * Mark a container as not arrived (undo)
   */
  async unmarkContainerArrived(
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

    // Revert items in container back to IN_TRANSIT state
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

    // Revert container location back to source building
    const loadingState = this.parseLoadingStateFromNotes(project.notes);
    if (loadingState && project.fromBuildingId) {
      await this.db
        .update(containers)
        .set({
          currentBuildingId: project.fromBuildingId,
          updatedAt: new Date(),
        })
        .where(eq(containers.id, containerId));
    }

    // Update persisted state
    const arrivalState = this.parseArrivalStateFromNotes(project.notes);
    if (arrivalState) {
      arrivalState.arrivedContainerIds = arrivalState.arrivedContainerIds.filter(
        (id) => id !== containerId
      );
      delete arrivalState.arrivedTimestamps[containerId];

      // Clear completedAt if we're unmarking
      arrivalState.completedAt = undefined;

      await this.saveArrivalState(projectId, arrivalState, project.notes);
    }

    return { success: true };
  }

  /**
   * Flag a container as missing
   */
  async flagContainerMissing(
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

    // Verify container was in the loading manifest
    const loadingState = this.parseLoadingStateFromNotes(project.notes);
    if (!loadingState?.loadedContainerIds.includes(containerId)) {
      return { success: false, error: 'Container was not in the loading manifest' };
    }

    // Update persisted state
    const now = new Date();
    const arrivalState = this.parseArrivalStateFromNotes(project.notes) || {
      arrivedContainerIds: [],
      arrivedTimestamps: {},
      missingContainerIds: [],
    };

    // Set startedAt on first action
    if (!arrivalState.startedAt) {
      arrivalState.startedAt = now.toISOString();
    }

    // Add container to missing list
    if (!arrivalState.missingContainerIds.includes(containerId)) {
      arrivalState.missingContainerIds.push(containerId);
    }

    // Remove from arrived if it was there
    arrivalState.arrivedContainerIds = arrivalState.arrivedContainerIds.filter(
      (id) => id !== containerId
    );
    delete arrivalState.arrivedTimestamps[containerId];

    await this.saveArrivalState(projectId, arrivalState, project.notes);

    return { success: true };
  }

  /**
   * Unflag a container as missing (return to pending)
   */
  async unflagContainerMissing(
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

    const arrivalState = this.parseArrivalStateFromNotes(project.notes);
    if (arrivalState) {
      arrivalState.missingContainerIds = arrivalState.missingContainerIds.filter(
        (id) => id !== containerId
      );
      await this.saveArrivalState(projectId, arrivalState, project.notes);
    }

    return { success: true };
  }

  /**
   * Complete the arrival verification workflow
   */
  async completeArrival(
    projectId: string,
    userId: string
  ): Promise<{ success: boolean; report?: ArrivalReport; error?: string }> {
    const state = await this.getArrivalState(projectId, userId);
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

    const arrivalState = this.parseArrivalStateFromNotes(project.notes) || {
      arrivedContainerIds: [],
      arrivedTimestamps: {},
      missingContainerIds: [],
    };

    arrivalState.completedAt = new Date().toISOString();
    await this.saveArrivalState(projectId, arrivalState, project.notes);

    // Update project status to arrived (or completed if no missing containers)
    const newStatus = state.missingCount > 0 ? 'arrived_with_issues' : 'completed';
    await this.db
      .update(movingProjects)
      .set({
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(movingProjects.id, projectId));

    // Generate report
    const report = await this.generateArrivalReport(projectId, userId);

    return { success: true, report: report || undefined };
  }

  /**
   * Generate an arrival report comparing loading vs arrival
   */
  async generateArrivalReport(projectId: string, userId: string): Promise<ArrivalReport | null> {
    const state = await this.getArrivalState(projectId, userId);
    if (!state) {
      return null;
    }

    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    const loadingState = this.parseLoadingStateFromNotes(project?.notes);

    const arrivedContainers = state.containers.filter((c) => c.status === 'arrived');
    const missingContainerNames = state.containers
      .filter((c) => c.status === 'missing' || c.status === 'pending')
      .map((c) => c.name);

    // Calculate discrepancies
    const discrepancies: string[] = [];
    const loadedCount = loadingState?.loadedContainerIds.length || 0;

    if (state.missingCount > 0) {
      discrepancies.push(`${state.missingCount} container(s) marked as missing`);
    }

    const pendingCount = state.containers.filter((c) => c.status === 'pending').length;
    if (pendingCount > 0) {
      discrepancies.push(`${pendingCount} container(s) not yet verified`);
    }

    if (loadedCount !== state.arrivedCount + state.missingCount + pendingCount) {
      discrepancies.push('Mismatch between loaded and arrived container counts');
    }

    return {
      projectId: state.projectId,
      projectName: state.projectName,
      fromBuilding: state.fromBuildingName,
      toBuilding: state.toBuildingName,
      moveDate: state.moveDate,
      generatedAt: new Date(),
      summary: {
        loadedCount,
        arrivedCount: state.arrivedCount,
        missingCount: state.missingCount,
      },
      arrivedContainers: arrivedContainers.map((c) => ({
        containerName: c.name,
        containerType: c.type,
        itemCount: c.itemCount,
        loadedAt: c.loadedAt || null,
        arrivedAt: c.arrivedAt || null,
        arrivalOrder: c.arrivalOrder,
      })),
      missingContainers: missingContainerNames,
      discrepancies,
    };
  }

  /**
   * Cancel the arrival verification workflow
   */
  async cancelArrival(
    projectId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    // Get current arrival state to revert containers and items
    const arrivalState = this.parseArrivalStateFromNotes(project.notes);
    if (arrivalState && arrivalState.arrivedContainerIds.length > 0) {
      // Revert all arrived containers back to source building and IN_TRANSIT
      for (const containerId of arrivalState.arrivedContainerIds) {
        // Revert container location
        if (project.fromBuildingId) {
          await this.db
            .update(containers)
            .set({
              currentBuildingId: project.fromBuildingId,
              updatedAt: new Date(),
            })
            .where(eq(containers.id, containerId));
        }

        // Revert items back to IN_TRANSIT
        const containerItems = await this.db.query.items.findMany({
          where: and(eq(items.currentContainerId, containerId), eq(items.userId, userId)),
        });

        for (const item of containerItems) {
          await this.db
            .update(items)
            .set({
              state: ItemState.IN_TRANSIT,
              currentBuildingId: project.fromBuildingId,
              updatedAt: new Date(),
            })
            .where(eq(items.id, item.id));
        }
      }
    }

    // Clear arrival state from notes
    await this.clearArrivalState(projectId, project.notes);

    return { success: true };
  }

  /**
   * Get container by QR code scan
   * Returns the container if it was in the loading manifest
   */
  async getContainerByQRScan(
    projectId: string,
    containerId: string,
    userId: string
  ): Promise<{ found: boolean; container?: ArrivalContainer; error?: string }> {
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

    // Check if container was in loading manifest
    const loadingState = this.parseLoadingStateFromNotes(project.notes);
    if (!loadingState?.loadedContainerIds.includes(containerId)) {
      return {
        found: false,
        error: 'Container was not loaded for this move',
      };
    }

    // Check arrival status
    const arrivalState = this.parseArrivalStateFromNotes(project.notes);
    const isArrived = arrivalState?.arrivedContainerIds.includes(containerId) || false;
    const isMissing = arrivalState?.missingContainerIds.includes(containerId) || false;

    let status: ArrivalStatus = 'pending';
    if (isArrived) status = 'arrived';
    else if (isMissing) status = 'missing';

    return {
      found: true,
      container: {
        id: container.id,
        name: container.name,
        type: container.type,
        description: container.description,
        isSealed: container.isSealed,
        status,
        arrivedAt: arrivalState?.arrivedTimestamps?.[containerId]
          ? new Date(arrivalState.arrivedTimestamps[containerId])
          : undefined,
        loadedAt: loadingState?.loadedTimestamps?.[containerId]
          ? new Date(loadingState.loadedTimestamps[containerId])
          : undefined,
        arrivalOrder: 0,
        itemCount: container.items?.length || 0,
      },
    };
  }

  // ========================================
  // Private Helpers
  // ========================================

  private async getLoadedContainers(
    userId: string,
    loadedIds: Set<string>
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
    if (loadedIds.size === 0) {
      return [];
    }

    const results = await this.db.query.containers.findMany({
      where: eq(containers.userId, userId),
      orderBy: (c, { asc }) => [asc(c.name)],
      with: {
        items: true,
      },
    });

    return results
      .filter((c) => loadedIds.has(c.id))
      .map((c) => ({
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

  private parseArrivalStateFromNotes(notes?: string | null): PersistedArrivalState | null {
    if (!notes) return null;

    // Find the ARRIVAL_STATE marker and extract JSON (handle nested braces)
    const startMarker = '[ARRIVAL_STATE:';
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

  private async saveArrivalState(
    projectId: string,
    state: PersistedArrivalState,
    existingNotes?: string | null
  ): Promise<void> {
    const stateMarker = `[ARRIVAL_STATE:${JSON.stringify(state)}]`;

    let newNotes = existingNotes || '';
    const startMarker = '[ARRIVAL_STATE:';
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

  private async clearArrivalState(projectId: string, existingNotes?: string | null): Promise<void> {
    if (!existingNotes) return;

    const startMarker = '[ARRIVAL_STATE:';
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
