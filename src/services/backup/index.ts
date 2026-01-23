import { Database } from '@/db/client';
import {
  locations,
  areas,
  containers,
  items,
  itemHistory,
  valuations,
  insurancePolicies,
  itemInsurance,
  documents,
  movingProjects,
  movingTasks,
} from '@/db/schema';
import { eq, count, inArray } from 'drizzle-orm';

/**
 * Backup schema version - increment when backup format changes
 */
export const BACKUP_SCHEMA_VERSION = '1.0.0';

/**
 * Backup metadata
 */
export interface BackupMetadata {
  schemaVersion: string;
  exportDate: string;
  exportedBy: string;
  appVersion: string;
  itemCount: number;
  locationCount: number;
  containerCount: number;
  photoStrategy: 'urls' | 'embedded';
  totalPhotos: number;
}

/**
 * Full backup data structure - uses Record<string, unknown> for flexibility
 */
export interface BackupData {
  metadata: BackupMetadata;
  locations: Record<string, unknown>[];
  areas: Record<string, unknown>[];
  containers: Record<string, unknown>[];
  items: Record<string, unknown>[];
  itemHistory: Record<string, unknown>[];
  valuations: Record<string, unknown>[];
  insurancePolicies: Record<string, unknown>[];
  itemInsurance: Record<string, unknown>[];
  documents: Record<string, unknown>[];
  movingProjects: Record<string, unknown>[];
  movingTasks: Record<string, unknown>[];
  photos?: Record<string, string>;
}

/**
 * Restore options
 */
export interface RestoreOptions {
  mergeStrategy: 'replace' | 'merge' | 'skip_existing';
  restoreHistory: boolean;
  restoreValuations: boolean;
  restoreInsurance: boolean;
  restoreDocuments: boolean;
  restoreMovingProjects: boolean;
}

/**
 * Restore result
 */
export interface RestoreResult {
  success: boolean;
  locationsRestored: number;
  areasRestored: number;
  containersRestored: number;
  itemsRestored: number;
  itemsSkipped: number;
  errors: string[];
}

/**
 * Backup estimate
 */
export interface BackupEstimate {
  itemCount: number;
  locationCount: number;
  containerCount: number;
  areaCount: number;
  historyCount: number;
  estimatedSizeBytes: number;
  estimatedSizeFormatted: string;
}

/**
 * Backup Service
 *
 * Provides full data backup and restore functionality.
 * Exports all user data as JSON with schema versioning.
 */
export class BackupService {
  constructor(private db: Database) {}

  /**
   * Get backup estimate for a user
   */
  async getBackupEstimate(userId: string): Promise<BackupEstimate> {
    const [locationResult, areaResult, containerResult, itemResult, historyResult] =
      await Promise.all([
        this.db.select({ count: count() }).from(locations).where(eq(locations.userId, userId)),
        this.db
          .select({ count: count() })
          .from(areas)
          .innerJoin(locations, eq(areas.locationId, locations.id))
          .where(eq(locations.userId, userId)),
        this.db.select({ count: count() }).from(containers).where(eq(containers.userId, userId)),
        this.db.select({ count: count() }).from(items).where(eq(items.userId, userId)),
        this.db
          .select({ count: count() })
          .from(itemHistory)
          .innerJoin(items, eq(itemHistory.itemId, items.id))
          .where(eq(items.userId, userId)),
      ]);

    const locationCount = locationResult[0]?.count ?? 0;
    const areaCount = areaResult[0]?.count ?? 0;
    const containerCount = containerResult[0]?.count ?? 0;
    const itemCount = itemResult[0]?.count ?? 0;
    const historyCount = historyResult[0]?.count ?? 0;

    // Estimate: ~2KB per item, ~500B per other entity
    const estimatedSizeBytes =
      itemCount * 2000 +
      locationCount * 500 +
      areaCount * 500 +
      containerCount * 500 +
      historyCount * 500;

    return {
      itemCount,
      locationCount,
      containerCount,
      areaCount,
      historyCount,
      estimatedSizeBytes,
      estimatedSizeFormatted: this.formatBytes(estimatedSizeBytes),
    };
  }

  /**
   * Create a full backup for a user
   */
  async createBackup(
    userId: string,
    options: { includePhotosAsBase64?: boolean } = {}
  ): Promise<BackupData> {
    // Fetch all user data in parallel
    const [userLocations, userContainers, userItems] = await Promise.all([
      this.db.query.locations.findMany({
        where: eq(locations.userId, userId),
      }),
      this.db.query.containers.findMany({
        where: eq(containers.userId, userId),
      }),
      this.db.query.items.findMany({
        where: eq(items.userId, userId),
      }),
    ]);

    // Get location IDs for fetching related areas
    const locationIds = userLocations.map((l) => l.id);

    // Fetch areas for user's locations
    const userAreas =
      locationIds.length > 0
        ? await this.db.query.areas.findMany({
            where: inArray(areas.locationId, locationIds),
          })
        : [];

    // Get item IDs for fetching related data
    const itemIds = userItems.map((i) => i.id);

    // Fetch item-related data
    const [userHistory, userValuations, userDocuments] = await Promise.all([
      itemIds.length > 0
        ? this.db.query.itemHistory.findMany({
            where: inArray(itemHistory.itemId, itemIds),
          })
        : [],
      itemIds.length > 0
        ? this.db.query.valuations.findMany({
            where: inArray(valuations.itemId, itemIds),
          })
        : [],
      itemIds.length > 0
        ? this.db.query.documents.findMany({
            where: inArray(documents.itemId, itemIds),
          })
        : [],
    ]);

    // Fetch insurance policies and moving projects for user
    const [userInsurancePolicies, userMovingProjects] = await Promise.all([
      this.db.query.insurancePolicies.findMany({
        where: eq(insurancePolicies.userId, userId),
      }),
      this.db.query.movingProjects.findMany({
        where: eq(movingProjects.userId, userId),
      }),
    ]);

    // Get policy IDs and project IDs
    const policyIds = userInsurancePolicies.map((p) => p.id);
    const projectIds = userMovingProjects.map((p) => p.id);

    // Fetch item insurance and moving tasks
    const [userItemInsurance, userMovingTasks] = await Promise.all([
      policyIds.length > 0
        ? this.db.query.itemInsurance.findMany({
            where: inArray(itemInsurance.policyId, policyIds),
          })
        : [],
      projectIds.length > 0
        ? this.db.query.movingTasks.findMany({
            where: inArray(movingTasks.projectId, projectIds),
          })
        : [],
    ]);

    // Count photos
    let totalPhotos = 0;
    userItems.forEach((item) => {
      totalPhotos += ((item.images as string[]) || []).length;
    });

    // Convert entities to serializable JSON format
    const serializeEntity = (entity: Record<string, unknown>): Record<string, unknown> => {
      const result: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(entity)) {
        if (value instanceof Date) {
          result[key] = value.toISOString();
        } else {
          result[key] = value;
        }
      }
      return result;
    };

    // Build backup data
    const backup: BackupData = {
      metadata: {
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportDate: new Date().toISOString(),
        exportedBy: userId,
        appVersion: process.env.npm_package_version || '1.0.0',
        itemCount: userItems.length,
        locationCount: userLocations.length,
        containerCount: userContainers.length,
        photoStrategy: options.includePhotosAsBase64 ? 'embedded' : 'urls',
        totalPhotos,
      },
      locations: userLocations.map(serializeEntity),
      areas: userAreas.map(serializeEntity),
      containers: userContainers.map(serializeEntity),
      items: userItems.map(serializeEntity),
      itemHistory: userHistory.map(serializeEntity),
      valuations: userValuations.map(serializeEntity),
      insurancePolicies: userInsurancePolicies.map(serializeEntity),
      itemInsurance: userItemInsurance.map(serializeEntity),
      documents: userDocuments.map(serializeEntity),
      movingProjects: userMovingProjects.map(serializeEntity),
      movingTasks: userMovingTasks.map(serializeEntity),
    };

    return backup;
  }

  /**
   * Validate a backup file
   */
  validateBackup(data: unknown): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Invalid backup data format'] };
    }

    const backup = data as Record<string, unknown>;

    // Check metadata
    if (!backup.metadata || typeof backup.metadata !== 'object') {
      errors.push('Missing or invalid metadata');
    } else {
      const metadata = backup.metadata as Record<string, unknown>;
      if (!metadata.schemaVersion) {
        errors.push('Missing schema version');
      }
      if (!metadata.exportDate) {
        errors.push('Missing export date');
      }
    }

    // Check required arrays
    const requiredArrays = ['locations', 'areas', 'containers', 'items'];
    for (const key of requiredArrays) {
      if (!Array.isArray(backup[key])) {
        errors.push(`Missing or invalid ${key} array`);
      }
    }

    // Check items have required fields
    if (Array.isArray(backup.items)) {
      const itemsArray = backup.items as Record<string, unknown>[];
      for (let i = 0; i < itemsArray.length; i++) {
        const item = itemsArray[i];
        if (!item.id) errors.push(`Item at index ${i} missing id`);
        if (!item.name) errors.push(`Item at index ${i} missing name`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Restore data from a backup
   */
  async restoreFromBackup(
    userId: string,
    backup: BackupData,
    options: RestoreOptions
  ): Promise<RestoreResult> {
    const result: RestoreResult = {
      success: false,
      locationsRestored: 0,
      areasRestored: 0,
      containersRestored: 0,
      itemsRestored: 0,
      itemsSkipped: 0,
      errors: [],
    };

    try {
      // Build ID mappings for foreign key remapping
      const locationIdMap = new Map<string, string>();
      const areaIdMap = new Map<string, string>();
      const containerIdMap = new Map<string, string>();
      const itemIdMap = new Map<string, string>();
      const policyIdMap = new Map<string, string>();
      const projectIdMap = new Map<string, string>();

      // Restore locations
      for (const loc of backup.locations) {
        try {
          const locName = loc.name as string;
          const locId = loc.id as string;

          const existingLocation = await this.db.query.locations.findFirst({
            where: eq(locations.name, locName),
          });

          if (existingLocation) {
            if (
              options.mergeStrategy === 'skip_existing' ||
              options.mergeStrategy === 'merge'
            ) {
              locationIdMap.set(locId, existingLocation.id);
              continue;
            }
          }

          // Create new location
          const [newLocation] = await this.db
            .insert(locations)
            .values({
              userId,
              name: locName,
              type: (loc.type as string) || 'home',
              address: loc.address as string | null,
              notes: loc.notes as string | null,
              facilityName: loc.facilityName as string | null,
              unitNumber: loc.unitNumber as string | null,
              accessCode: loc.accessCode as string | null,
              monthlyCost: loc.monthlyCost as string | null,
              costStartDate: loc.costStartDate as string | null,
            })
            .returning();

          locationIdMap.set(locId, newLocation.id);
          result.locationsRestored++;
        } catch (err) {
          result.errors.push(`Failed to restore location ${loc.name}: ${err}`);
        }
      }

      // Restore areas
      for (const area of backup.areas) {
        try {
          const areaId = area.id as string;
          const areaName = area.name as string;
          const areaLocationId = area.locationId as string;
          const newLocationId = locationIdMap.get(areaLocationId);

          if (!newLocationId) {
            result.errors.push(`Area ${areaName} references missing location`);
            continue;
          }

          const existingArea = await this.db.query.areas.findFirst({
            where: eq(areas.name, areaName),
          });

          if (existingArea) {
            if (
              options.mergeStrategy === 'skip_existing' ||
              options.mergeStrategy === 'merge'
            ) {
              areaIdMap.set(areaId, existingArea.id);
              continue;
            }
          }

          const [newArea] = await this.db
            .insert(areas)
            .values({
              locationId: newLocationId,
              name: areaName,
              type: area.type as string | null,
              description: area.description as string | null,
              floor: area.floor as string | null,
            })
            .returning();

          areaIdMap.set(areaId, newArea.id);
          result.areasRestored++;
        } catch (err) {
          result.errors.push(`Failed to restore area ${area.name}: ${err}`);
        }
      }

      // Restore containers
      for (const container of backup.containers) {
        try {
          const containerId = container.id as string;
          const containerName = container.name as string;

          const existingContainer = await this.db.query.containers.findFirst({
            where: eq(containers.name, containerName),
          });

          if (existingContainer) {
            if (
              options.mergeStrategy === 'skip_existing' ||
              options.mergeStrategy === 'merge'
            ) {
              containerIdMap.set(containerId, existingContainer.id);
              continue;
            }
          }

          const currentLocationId = container.currentLocationId as string | null;
          const currentAreaId = container.currentAreaId as string | null;

          const [newContainer] = await this.db
            .insert(containers)
            .values({
              userId,
              name: containerName,
              type: container.type as string | null,
              description: container.description as string | null,
              currentLocationId: currentLocationId
                ? locationIdMap.get(currentLocationId)
                : null,
              currentAreaId: currentAreaId ? areaIdMap.get(currentAreaId) : null,
              label: container.label as string | null,
              externalId: container.externalId as string | null,
              nfcTagId: container.nfcTagId as string | null,
              isSealed: (container.isSealed as boolean) ?? false,
              isPacked: (container.isPacked as boolean) ?? false,
              externalPhotoUrl: container.externalPhotoUrl as string | null,
            })
            .returning();

          containerIdMap.set(containerId, newContainer.id);
          result.containersRestored++;
        } catch (err) {
          result.errors.push(`Failed to restore container ${container.name}: ${err}`);
        }
      }

      // Restore items
      for (const item of backup.items) {
        try {
          const itemId = item.id as string;
          const itemName = item.name as string;

          const existingItem = await this.db.query.items.findFirst({
            where: eq(items.name, itemName),
          });

          if (existingItem && options.mergeStrategy === 'skip_existing') {
            itemIdMap.set(itemId, existingItem.id);
            result.itemsSkipped++;
            continue;
          }

          if (existingItem && options.mergeStrategy === 'merge') {
            // Update existing item with backup data
            await this.db
              .update(items)
              .set({
                description: item.description as string | null,
                category: item.category as string | null,
                subCategory: item.subCategory as string | null,
                notes: item.notes as string | null,
                updatedAt: new Date(),
              })
              .where(eq(items.id, existingItem.id));

            itemIdMap.set(itemId, existingItem.id);
            result.itemsRestored++;
            continue;
          }

          const currentLocationId = item.currentLocationId as string | null;
          const currentAreaId = item.currentAreaId as string | null;
          const currentContainerId = item.currentContainerId as string | null;

          // Create new item
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const itemValues: any = {
            userId,
            name: itemName,
            description: item.description as string | null,
            category: item.category as string | null,
            subCategory: item.subCategory as string | null,
            currentLocationId: currentLocationId
              ? locationIdMap.get(currentLocationId)
              : null,
            currentAreaId: currentAreaId ? areaIdMap.get(currentAreaId) : null,
            currentContainerId: currentContainerId
              ? containerIdMap.get(currentContainerId)
              : null,
            state: (item.state as string) || 'ACTIVE',
            quantity: item.quantity as string | null,
            value: item.value as string | null,
            condition: item.condition as string | null,
            conditionPhotos: item.conditionPhotos ?? [],
            dimensions: item.dimensions ?? null,
            weight: item.weight ?? null,
            images: item.images ?? [],
            aiExtractedData: item.aiExtractedData ?? null,
            purchaseDate: item.purchaseDate as string | null,
            purchasePrice: item.purchasePrice as string | null,
            currentValue: item.currentValue as string | null,
            notes: item.notes as string | null,
          };
          const [newItem] = await this.db.insert(items).values(itemValues).returning();

          itemIdMap.set(itemId, newItem.id);
          result.itemsRestored++;
        } catch (err) {
          result.errors.push(`Failed to restore item ${item.name}: ${err}`);
        }
      }

      // Restore item history if requested
      if (options.restoreHistory && backup.itemHistory) {
        for (const history of backup.itemHistory) {
          try {
            const historyItemId = history.itemId as string;
            const newItemId = itemIdMap.get(historyItemId);
            if (!newItemId) continue;

            const fromLocationId = history.fromLocationId as string | null;
            const toLocationId = history.toLocationId as string | null;
            const fromAreaId = history.fromAreaId as string | null;
            const toAreaId = history.toAreaId as string | null;
            const fromContainerId = history.fromContainerId as string | null;
            const toContainerId = history.toContainerId as string | null;

            await this.db.insert(itemHistory).values({
              itemId: newItemId,
              eventType: history.eventType as string,
              previousState: history.previousState as string | null,
              newState: history.newState as string | null,
              fromLocationId: fromLocationId ? locationIdMap.get(fromLocationId) : null,
              toLocationId: toLocationId ? locationIdMap.get(toLocationId) : null,
              fromAreaId: fromAreaId ? areaIdMap.get(fromAreaId) : null,
              toAreaId: toAreaId ? areaIdMap.get(toAreaId) : null,
              fromContainerId: fromContainerId
                ? containerIdMap.get(fromContainerId)
                : null,
              toContainerId: toContainerId ? containerIdMap.get(toContainerId) : null,
              actorId: userId,
              notes: history.notes as string | null,
              evidencePhotoUrl: history.evidencePhotoUrl as string | null,
              metadata: history.metadata as Record<string, unknown> | null,
              createdAt: history.createdAt ? new Date(history.createdAt as string) : new Date(),
            });
          } catch (err) {
            result.errors.push(`Failed to restore history entry: ${err}`);
          }
        }
      }

      // Restore valuations if requested
      if (options.restoreValuations && backup.valuations) {
        for (const valuation of backup.valuations) {
          try {
            const valuationItemId = valuation.itemId as string;
            const newItemId = itemIdMap.get(valuationItemId);
            if (!newItemId) continue;

            await this.db.insert(valuations).values({
              itemId: newItemId,
              value: valuation.value as string,
              valuationType: valuation.valuationType as string,
              valuedAt: valuation.valuedAt
                ? new Date(valuation.valuedAt as string)
                : new Date(),
              source: valuation.source as string | null,
              notes: valuation.notes as string | null,
              evidenceUrl: valuation.evidenceUrl as string | null,
            });
          } catch (err) {
            result.errors.push(`Failed to restore valuation: ${err}`);
          }
        }
      }

      // Restore insurance if requested
      if (options.restoreInsurance && backup.insurancePolicies) {
        for (const policy of backup.insurancePolicies) {
          try {
            const policyId = policy.id as string;
            const [newPolicy] = await this.db
              .insert(insurancePolicies)
              .values({
                userId,
                name: policy.name as string,
                provider: policy.provider as string | null,
                policyNumber: policy.policyNumber as string | null,
                coverageAmount: policy.coverageAmount as string | null,
                deductible: policy.deductible as string | null,
                premiumMonthly: policy.premiumMonthly as string | null,
                startDate: policy.startDate as string | null,
                renewalDate: policy.renewalDate as string | null,
                notes: policy.notes as string | null,
              })
              .returning();

            policyIdMap.set(policyId, newPolicy.id);
          } catch (err) {
            result.errors.push(`Failed to restore insurance policy ${policy.name}: ${err}`);
          }
        }

        // Restore item insurance associations
        if (backup.itemInsurance) {
          for (const ii of backup.itemInsurance) {
            try {
              const iiItemId = ii.itemId as string;
              const iiPolicyId = ii.policyId as string;
              const newItemId = itemIdMap.get(iiItemId);
              const newPolicyId = policyIdMap.get(iiPolicyId);
              if (!newItemId || !newPolicyId) continue;

              await this.db.insert(itemInsurance).values({
                itemId: newItemId,
                policyId: newPolicyId,
                coveredValue: ii.coveredValue as string | null,
                riderRequired: (ii.riderRequired as boolean) ?? false,
                notes: ii.notes as string | null,
              });
            } catch (err) {
              result.errors.push(`Failed to restore item insurance: ${err}`);
            }
          }
        }
      }

      // Restore documents if requested
      if (options.restoreDocuments && backup.documents) {
        for (const doc of backup.documents) {
          try {
            const docItemId = doc.itemId as string;
            const newItemId = itemIdMap.get(docItemId);
            if (!newItemId) continue;

            await this.db.insert(documents).values({
              userId,
              itemId: newItemId,
              documentType: doc.documentType as string,
              fileUrl: doc.fileUrl as string,
              thumbnailUrl: doc.thumbnailUrl as string | null,
              fileName: doc.fileName as string | null,
              mimeType: doc.mimeType as string,
              fileSize: doc.fileSize as number,
              ocrData: doc.ocrData as Record<string, unknown> | null,
              description: doc.description as string | null,
            });
          } catch (err) {
            result.errors.push(`Failed to restore document: ${err}`);
          }
        }
      }

      // Restore moving projects if requested
      if (options.restoreMovingProjects && backup.movingProjects) {
        for (const project of backup.movingProjects) {
          try {
            const projectId = project.id as string;
            const fromLocationId = project.fromLocationId as string | null;
            const toLocationId = project.toLocationId as string | null;

            const [newProject] = await this.db
              .insert(movingProjects)
              .values({
                userId,
                name: project.name as string,
                description: project.description as string | null,
                fromLocationId: fromLocationId
                  ? locationIdMap.get(fromLocationId)
                  : null,
                toLocationId: toLocationId ? locationIdMap.get(toLocationId) : null,
                status: (project.status as string) || 'planning',
                moveDate: project.moveDate as string | null,
                notes: project.notes as string | null,
              })
              .returning();

            projectIdMap.set(projectId, newProject.id);
          } catch (err) {
            result.errors.push(`Failed to restore moving project ${project.name}: ${err}`);
          }
        }

        // Restore moving tasks
        if (backup.movingTasks) {
          for (const task of backup.movingTasks) {
            try {
              const taskProjectId = task.projectId as string;
              const newProjectId = projectIdMap.get(taskProjectId);
              if (!newProjectId) continue;

              await this.db.insert(movingTasks).values({
                projectId: newProjectId,
                title: task.title as string,
                description: task.description as string | null,
                category: task.category as string | null,
                isCompleted: (task.isCompleted as boolean) ?? false,
                completedAt: task.completedAt
                  ? new Date(task.completedAt as string)
                  : null,
                dueDate: task.dueDate as string | null,
                priority: task.priority as string | null,
              });
            } catch (err) {
              result.errors.push(`Failed to restore moving task: ${err}`);
            }
          }
        }
      }

      result.success = result.errors.length === 0;
    } catch (err) {
      result.errors.push(`Restore failed: ${err}`);
    }

    return result;
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
