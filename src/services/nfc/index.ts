/**
 * NFC Service
 *
 * Provides NFC tag reading capabilities for identifying containers via tap.
 * Uses @capacitor-community/nfc plugin for native NFC access
 * with graceful fallback for unsupported platforms.
 *
 * HW-004: NFC tag reading - Identify containers via tap
 */

import { Database } from '@/db/client';
import { containers } from '@/db/schema/containers';
import { eq, and } from 'drizzle-orm';
import { logError } from '@/lib/error-logger';

/**
 * NFC read result
 */
export interface NfcReadResult {
  /** Whether the read was successful */
  success: boolean;
  /** Error message if read failed */
  error?: string;
  /** NFC tag serial number (hex string) */
  tagId?: string;
  /** NDEF text payload if available */
  payload?: string;
  /** Whether the tag was recognized as an app tag */
  isAppTag: boolean;
  /** Container ID if matched */
  containerId?: string;
  /** Timestamp of read */
  readAt: Date;
}

/**
 * NFC write result
 */
export interface NfcWriteResult {
  /** Whether the write was successful */
  success: boolean;
  /** Error message if write failed */
  error?: string;
  /** NFC tag serial number (hex string) - available on success */
  tagId?: string;
  /** Container ID that was written */
  containerId?: string;
  /** Timestamp of write */
  writtenAt: Date;
}

/**
 * Container with NFC info
 */
export interface ContainerWithNfc {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  currentLocationId: string | null;
  currentAreaId: string | null;
  nfcTagId: string | null;
  isSealed: boolean;
  isPacked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Input for linking NFC tag to container
 */
export interface LinkNfcTagInput {
  /** Container ID to link to */
  containerId: string;
  /** NFC tag identifier (serial number or NDEF payload) */
  nfcTagId: string;
}

/**
 * NFC Service for container identification
 * Handles database operations for NFC tag-container associations
 */
export class NfcService {
  constructor(private db: Database) {}

  // ============================================================
  // Container NFC Operations
  // ============================================================

  /**
   * Get container by NFC tag ID
   * Used when scanning an NFC tag to navigate to the container
   */
  async getContainerByNfcTag(
    userId: string,
    nfcTagId: string
  ): Promise<ContainerWithNfc | null> {
    const [container] = await this.db
      .select()
      .from(containers)
      .where(and(eq(containers.userId, userId), eq(containers.nfcTagId, nfcTagId)));

    if (!container) return null;

    return this.toContainerWithNfc(container);
  }

  /**
   * Link an NFC tag to a container
   * Each NFC tag can only be linked to one container per user
   */
  async linkNfcTagToContainer(
    userId: string,
    input: LinkNfcTagInput
  ): Promise<ContainerWithNfc> {
    // Check if container exists and belongs to user
    const [existing] = await this.db
      .select()
      .from(containers)
      .where(and(eq(containers.id, input.containerId), eq(containers.userId, userId)));

    if (!existing) {
      throw new Error('Container not found');
    }

    // Check if NFC tag is already linked to another container
    const [tagConflict] = await this.db
      .select({ id: containers.id, name: containers.name })
      .from(containers)
      .where(
        and(
          eq(containers.userId, userId),
          eq(containers.nfcTagId, input.nfcTagId)
        )
      );

    if (tagConflict && tagConflict.id !== input.containerId) {
      throw new Error(
        `NFC tag is already linked to container "${tagConflict.name}"`
      );
    }

    // Update container with NFC tag
    const [updated] = await this.db
      .update(containers)
      .set({
        nfcTagId: input.nfcTagId,
        updatedAt: new Date(),
      })
      .where(and(eq(containers.id, input.containerId), eq(containers.userId, userId)))
      .returning();

    return this.toContainerWithNfc(updated);
  }

  /**
   * Unlink NFC tag from a container
   */
  async unlinkNfcTag(userId: string, containerId: string): Promise<boolean> {
    const result = await this.db
      .update(containers)
      .set({
        nfcTagId: null,
        updatedAt: new Date(),
      })
      .where(and(eq(containers.id, containerId), eq(containers.userId, userId)))
      .returning({ id: containers.id });

    return result.length > 0;
  }

  /**
   * Get all containers with NFC tags for a user
   */
  async getContainersWithNfc(userId: string): Promise<ContainerWithNfc[]> {
    const results = await this.db
      .select()
      .from(containers)
      .where(
        and(
          eq(containers.userId, userId),
          // Only get containers that have NFC tags linked
          // Using SQL-style not null check via the column
        )
      );

    return results
      .filter((c) => c.nfcTagId !== null)
      .map((c) => this.toContainerWithNfc(c));
  }

  /**
   * Check if an NFC tag is available (not linked to any container)
   */
  async isNfcTagAvailable(userId: string, nfcTagId: string): Promise<boolean> {
    const [existing] = await this.db
      .select({ id: containers.id })
      .from(containers)
      .where(and(eq(containers.userId, userId), eq(containers.nfcTagId, nfcTagId)));

    return !existing;
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private toContainerWithNfc(
    container: typeof containers.$inferSelect
  ): ContainerWithNfc {
    return {
      id: container.id,
      name: container.name,
      type: container.type,
      description: container.description,
      currentLocationId: container.currentLocationId,
      currentAreaId: container.currentAreaId,
      nfcTagId: container.nfcTagId,
      isSealed: container.isSealed,
      isPacked: container.isPacked,
      createdAt: container.createdAt,
      updatedAt: container.updatedAt,
    };
  }
}

// ============================================================
// NFC Scanner (Client-side)
// ============================================================

/**
 * NFC Scanner for client-side use
 * This is a singleton that manages the NFC hardware
 *
 * Uses @capacitor-community/nfc plugin for native access
 * with graceful fallback for unsupported platforms
 */
export class NfcScanner {
  private static instance: NfcScanner | null = null;
  private isReading = false;
  private nfcPlugin: NfcPluginInterface | null = null;
  private scanCallback: ((result: NfcReadResult) => void) | null = null;
  private listenerHandle: { remove: () => Promise<void> } | null = null;

  private constructor() {}

  static getInstance(): NfcScanner {
    if (!NfcScanner.instance) {
      NfcScanner.instance = new NfcScanner();
    }
    return NfcScanner.instance;
  }

  /**
   * Check if NFC is available on this device
   * NFC is available on Android and iOS 13+
   */
  async isAvailable(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      const { nfcAvailable } = await plugin.checkAvailability();
      return nfcAvailable;
    } catch {
      return false;
    }
  }

  /**
   * Check if NFC is enabled in device settings
   */
  async isEnabled(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      const { nfcEnabled } = await plugin.checkAvailability();
      return nfcEnabled;
    } catch {
      return false;
    }
  }

  /**
   * Request NFC permission from user
   */
  async requestPermission(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      // Most NFC plugins auto-request permissions on use
      // But we check availability which triggers permission request on iOS
      const { nfcAvailable } = await plugin.checkAvailability();
      return nfcAvailable;
    } catch (error) {
      logError(error, { componentName: 'NfcService', userAction: 'requestPermissions' });
      return false;
    }
  }

  /**
   * Start reading NFC tags
   * Returns immediately, callback is called when tag is read
   *
   * @param onRead Callback when a tag is successfully read
   * @param timeout Optional timeout in ms (default: 60000 = 1 minute)
   */
  async startReading(
    onRead: (result: NfcReadResult) => void,
    timeout: number = 60000
  ): Promise<{ success: boolean; error?: string }> {
    if (this.isReading) {
      return { success: false, error: 'NFC reading already in progress' };
    }

    const startTime = Date.now();

    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          success: false,
          error: 'NFC not available on this device. Please use QR code scanning instead.',
        };
      }

      // Check if NFC is available and enabled
      const { nfcAvailable, nfcEnabled } = await plugin.checkAvailability();
      if (!nfcAvailable) {
        return {
          success: false,
          error: 'NFC is not available on this device. Please use QR code scanning instead.',
        };
      }
      if (!nfcEnabled) {
        return {
          success: false,
          error: 'NFC is disabled. Please enable NFC in your device settings.',
        };
      }

      this.isReading = true;
      this.scanCallback = onRead;

      // Set up tag listener
      this.listenerHandle = await plugin.addListener('nfcTagScanned', (event) => {
        const result = this.parseNfcEvent(event);
        if (this.scanCallback) {
          this.scanCallback(result);
        }
      });

      // Start NFC session
      await plugin.startScanSession({
        alertMessage: 'Hold your phone near the container NFC tag',
      });

      // Auto-stop after timeout
      setTimeout(() => {
        if (this.isReading) {
          this.stopReading().catch(() => {
            // Ignore stop errors on timeout
          });
          if (this.scanCallback) {
            this.scanCallback({
              success: false,
              error: 'NFC reading timed out. Please try again.',
              isAppTag: false,
              readAt: new Date(),
            });
          }
        }
      }, timeout);

      return { success: true };
    } catch (error) {
      this.isReading = false;
      this.scanCallback = null;
      const message = error instanceof Error ? error.message : 'Unknown NFC error';

      // Check for common error patterns
      if (message.includes('permission') || message.includes('denied')) {
        return {
          success: false,
          error: 'NFC permission denied. Please allow NFC access to identify containers.',
        };
      }

      const duration = Date.now() - startTime;
      logError(error, {
        componentName: 'NfcService',
        userAction: 'startReading',
        route: `/nfc-scan-duration-${duration}ms`,
      });

      return {
        success: false,
        error: `NFC error: ${message}`,
      };
    }
  }

  /**
   * Stop reading NFC tags
   */
  async stopReading(): Promise<void> {
    if (!this.isReading) return;

    try {
      const plugin = await this.getPlugin();
      if (plugin) {
        await plugin.stopScanSession();
      }
      if (this.listenerHandle) {
        await this.listenerHandle.remove();
        this.listenerHandle = null;
      }
    } catch {
      // Ignore stop errors
    } finally {
      this.isReading = false;
      this.scanCallback = null;
    }
  }

  /**
   * Check if currently reading
   */
  getIsReading(): boolean {
    return this.isReading;
  }

  /**
   * Write result with tagId for database storage
   */
  private writeCallback: ((result: NfcWriteResult) => void) | null = null;
  private isWriting = false;
  private writeListenerHandle: { remove: () => Promise<void> } | null = null;

  /**
   * Check if currently writing
   */
  getIsWriting(): boolean {
    return this.isWriting;
  }

  /**
   * Start an NFC write session to write container ID to a tag
   * Returns immediately, callback is called when write completes
   *
   * @param containerId Container ID to encode on the tag
   * @param onComplete Callback when write succeeds or fails
   * @param timeout Optional timeout in ms (default: 60000 = 1 minute)
   */
  async startWriteSession(
    containerId: string,
    onComplete: (result: NfcWriteResult) => void,
    timeout: number = 60000
  ): Promise<{ success: boolean; error?: string }> {
    if (this.isWriting) {
      return { success: false, error: 'NFC write already in progress' };
    }

    if (this.isReading) {
      return { success: false, error: 'NFC reading in progress. Please stop reading first.' };
    }

    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          success: false,
          error: 'NFC not available on this device. Please use QR code labels instead.',
        };
      }

      // Check if NFC is available and enabled
      const { nfcAvailable, nfcEnabled } = await plugin.checkAvailability();
      if (!nfcAvailable) {
        return {
          success: false,
          error: 'NFC is not available on this device. Please use QR code labels instead.',
        };
      }
      if (!nfcEnabled) {
        return {
          success: false,
          error: 'NFC is disabled. Please enable NFC in your device settings.',
        };
      }

      this.isWriting = true;
      this.writeCallback = onComplete;

      const payload = `possessions://container/${containerId}`;

      // Set up tag listener to capture the tag ID when write completes
      this.writeListenerHandle = await plugin.addListener('nfcTagScanned', async (event) => {
        const tagId = event.tag?.id || event.serialNumber || '';

        try {
          // Write the NDEF record
          await plugin.write({
            records: [
              {
                recordType: 'text',
                value: payload,
              },
            ],
          });

          // Success - return with tagId
          if (this.writeCallback) {
            this.writeCallback({
              success: true,
              tagId,
              containerId,
              writtenAt: new Date(),
            });
          }
        } catch (writeError) {
          const message = writeError instanceof Error ? writeError.message : 'Write failed';

          // Check for common write errors
          let errorMessage = `Failed to write NFC tag: ${message}`;
          if (message.includes('read-only') || message.includes('locked')) {
            errorMessage = 'This NFC tag is write-protected. Please use a different tag.';
          } else if (message.includes('capacity') || message.includes('too large')) {
            errorMessage = 'This NFC tag has insufficient capacity. Please use a different tag.';
          }

          if (this.writeCallback) {
            this.writeCallback({
              success: false,
              error: errorMessage,
              writtenAt: new Date(),
            });
          }
        } finally {
          this.stopWriteSession().catch(() => {});
        }
      });

      // Start NFC session for writing
      await plugin.startScanSession({
        alertMessage: 'Hold your phone near the NFC tag to write',
      });

      // Auto-stop after timeout
      setTimeout(() => {
        if (this.isWriting) {
          this.stopWriteSession().catch(() => {});
          if (this.writeCallback) {
            this.writeCallback({
              success: false,
              error: 'NFC write timed out. Please try again.',
              writtenAt: new Date(),
            });
          }
        }
      }, timeout);

      return { success: true };
    } catch (error) {
      this.isWriting = false;
      this.writeCallback = null;
      const message = error instanceof Error ? error.message : 'Unknown NFC error';

      // Check for common error patterns
      if (message.includes('permission') || message.includes('denied')) {
        return {
          success: false,
          error: 'NFC permission denied. Please allow NFC access to write to tags.',
        };
      }

      logError(error, {
        componentName: 'NfcService',
        userAction: 'startWriteSession',
      });

      return {
        success: false,
        error: `NFC error: ${message}`,
      };
    }
  }

  /**
   * Stop the current NFC write session
   */
  async stopWriteSession(): Promise<void> {
    if (!this.isWriting) return;

    try {
      const plugin = await this.getPlugin();
      if (plugin) {
        await plugin.stopScanSession();
      }
      if (this.writeListenerHandle) {
        await this.writeListenerHandle.remove();
        this.writeListenerHandle = null;
      }
    } catch {
      // Ignore stop errors
    } finally {
      this.isWriting = false;
      this.writeCallback = null;
    }
  }

  /**
   * Write an NDEF message to a tag (for linking containers)
   * Format: possessions://container/{containerId}
   * @deprecated Use startWriteSession for better control and tagId retrieval
   */
  async writeContainerTag(containerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          success: false,
          error: 'NFC not available on this device',
        };
      }

      const payload = `possessions://container/${containerId}`;

      await plugin.write({
        records: [
          {
            recordType: 'text',
            value: payload,
          },
        ],
      });

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Write failed';
      return {
        success: false,
        error: `Failed to write NFC tag: ${message}`,
      };
    }
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private async getPlugin(): Promise<NfcPluginInterface | null> {
    if (this.nfcPlugin) return this.nfcPlugin;

    try {
      // Dynamic import to avoid SSR issues and gracefully handle missing plugin
      // Uses dynamic path to bypass TypeScript's static module resolution
      const modulePath = '@capacitor-community/nfc';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nfcModule = (await import(/* webpackIgnore: true */ modulePath)) as any;
      const Nfc = nfcModule.Nfc;
      this.nfcPlugin = Nfc as NfcPluginInterface;
      return this.nfcPlugin;
    } catch {
      // Plugin not available (web or native without plugin)
      return null;
    }
  }

  private parseNfcEvent(event: NfcTagEvent): NfcReadResult {
    const readAt = new Date();

    try {
      // Extract tag serial number (UID)
      const tagId = event.tag?.id || event.serialNumber || '';

      // Extract NDEF payload if available
      let payload = '';
      if (event.messages && event.messages.length > 0) {
        const firstMessage = event.messages[0];
        if (firstMessage.records && firstMessage.records.length > 0) {
          const firstRecord = firstMessage.records[0];
          payload = firstRecord.payload || firstRecord.value || '';
        }
      }

      // Check if this is an app tag
      const appPrefix = 'possessions://container/';
      const isAppTag = payload.startsWith(appPrefix);
      const containerId = isAppTag ? payload.slice(appPrefix.length) : undefined;

      return {
        success: true,
        tagId,
        payload,
        isAppTag,
        containerId,
        readAt,
      };
    } catch (error) {
      logError(error, { componentName: 'NfcService', userAction: 'parseNfcEvent' });
      return {
        success: false,
        error: 'Failed to parse NFC tag data',
        isAppTag: false,
        readAt,
      };
    }
  }
}

// ============================================================
// Type Definitions for NFC Plugin
// ============================================================

/**
 * Abstraction of the Capacitor NFC plugin interface
 * This allows mocking in tests
 */
interface NfcPluginInterface {
  checkAvailability(): Promise<{ nfcAvailable: boolean; nfcEnabled: boolean }>;
  startScanSession(options?: { alertMessage?: string }): Promise<void>;
  stopScanSession(): Promise<void>;
  write(options: { records: NdefRecord[] }): Promise<void>;
  addListener(
    event: 'nfcTagScanned',
    callback: (event: NfcTagEvent) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

interface NdefRecord {
  recordType: 'text' | 'uri' | 'mime';
  value: string;
  mimeType?: string;
}

interface NfcTagEvent {
  tag?: {
    id: string;
  };
  serialNumber?: string;
  messages?: Array<{
    records?: Array<{
      payload?: string;
      value?: string;
      recordType?: string;
    }>;
  }>;
}

/**
 * Export a singleton getter for the NFC scanner
 */
export function getNfcScanner(): NfcScanner {
  return NfcScanner.getInstance();
}
