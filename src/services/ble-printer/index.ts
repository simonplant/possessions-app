/**
 * BLE Label Printer Service
 *
 * Provides Bluetooth Low Energy (BLE) label printing capabilities for
 * printing container/item labels to compatible thermal label printers.
 *
 * Uses Web Bluetooth API for browser support and @capacitor-community/bluetooth-le
 * for native app support with graceful fallback.
 *
 * Supported printers:
 * - Brother QL series (QL-800, QL-810W, QL-820NWB)
 * - DYMO LabelWriter series with BLE support
 * - Generic ESC/POS BLE thermal printers
 *
 * HW-006: Bluetooth label printer - Print via BLE connection
 */

import { logError } from '@/lib/error-logger';

// ============================================================
// Web Bluetooth API Type Definitions
// These are defined here since @types/web-bluetooth may not be installed
// ============================================================

interface BluetoothDevice {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServer;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}

interface BluetoothRemoteGATTServer {
  connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(service: string): Promise<BluetoothRemoteGATTService>;
}

interface BluetoothRemoteGATTService {
  getCharacteristic(characteristic: string): Promise<BluetoothRemoteGATTCharacteristic>;
}

interface BluetoothRemoteGATTCharacteristic {
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  writeValue(value: BufferSource): Promise<void>;
}

interface BluetoothRequestDeviceOptions {
  filters?: Array<{
    services?: string[];
    name?: string;
    namePrefix?: string;
  }>;
  optionalServices?: string[];
}

interface Bluetooth {
  getAvailability(): Promise<boolean>;
  requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice>;
}

declare global {
  interface Navigator {
    bluetooth?: Bluetooth;
  }
}

// ============================================================
// Types
// ============================================================

/**
 * Supported printer types
 */
export type PrinterType = 'brother_ql' | 'dymo' | 'generic_escpos';

/**
 * Printer connection status
 */
export type PrinterStatus = 'disconnected' | 'connecting' | 'connected' | 'printing' | 'error';

/**
 * Discovered BLE printer device
 */
export interface BlePrinterDevice {
  /** Device identifier (MAC address or UUID) */
  deviceId: string;
  /** Device name broadcasted */
  name: string | null;
  /** Detected printer type based on service UUIDs and name */
  printerType: PrinterType;
  /** Received Signal Strength Indicator in dBm */
  rssi: number;
  /** Whether this printer is currently connected */
  isConnected: boolean;
  /** Timestamp of discovery */
  discoveredAt: Date;
}

/**
 * Label data for printing
 */
export interface LabelData {
  /** Unique label ID for tracking in queue */
  id: string;
  /** Container or item name (main text) */
  title: string;
  /** Location path (e.g., "Home > Kitchen > Cabinet") */
  location?: string;
  /** QR code content (URL or deep link) */
  qrContent: string;
  /** Additional info (item count, description) */
  subtitle?: string;
  /** Label width in mm (default: 62mm for Brother QL) */
  widthMm?: number;
  /** Label height in mm (default: 100mm) */
  heightMm?: number;
}

/**
 * Print job in the queue
 */
export interface PrintJob {
  /** Unique job ID */
  id: string;
  /** Label data to print */
  label: LabelData;
  /** Job status */
  status: 'pending' | 'printing' | 'completed' | 'failed';
  /** Error message if failed */
  error?: string;
  /** Timestamp when job was queued */
  queuedAt: Date;
  /** Timestamp when printing started */
  startedAt?: Date;
  /** Timestamp when printing completed */
  completedAt?: Date;
  /** Number of retry attempts */
  retryCount: number;
}

/**
 * Print result
 */
export interface PrintResult {
  /** Whether print was successful */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** Job ID */
  jobId: string;
  /** Time taken in milliseconds */
  durationMs: number;
}

/**
 * Print queue status
 */
export interface PrintQueueStatus {
  /** Number of pending jobs */
  pending: number;
  /** Number of completed jobs */
  completed: number;
  /** Number of failed jobs */
  failed: number;
  /** Currently printing job ID */
  currentJobId: string | null;
  /** Whether queue is processing */
  isProcessing: boolean;
}

/**
 * Discovery result
 */
export interface DiscoveryResult {
  /** Whether discovery completed successfully */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** Discovered printers */
  printers: BlePrinterDevice[];
  /** Duration of discovery in milliseconds */
  durationMs: number;
}

/**
 * Connection result
 */
export interface ConnectionResult {
  /** Whether connection succeeded */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** Connected printer device */
  printer?: BlePrinterDevice;
}

// ============================================================
// Constants
// ============================================================

/**
 * Known BLE service UUIDs for label printers
 */
const PRINTER_SERVICE_UUIDS = {
  // Brother printers use a custom service
  BROTHER_PRINT: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  // DYMO printers
  DYMO_PRINT: '00001101-0000-1000-8000-00805f9b34fb',
  // Generic Serial Port Profile (SPP) over BLE
  SPP_BLE: '0000ffe0-0000-1000-8000-00805f9b34fb',
} as const;

/**
 * Known characteristic UUIDs for writing print data
 */
const PRINT_CHARACTERISTIC_UUIDS = {
  BROTHER_TX: '49535343-8841-43f4-a8d4-ecbe34729bb3',
  DYMO_TX: '00002a02-0000-1000-8000-00805f9b34fb',
  SPP_TX: '0000ffe1-0000-1000-8000-00805f9b34fb',
} as const;

/**
 * Printer name patterns for identification
 */
const PRINTER_NAME_PATTERNS: Array<{ pattern: RegExp; type: PrinterType }> = [
  { pattern: /brother.*ql/i, type: 'brother_ql' },
  { pattern: /ql-[0-9]+/i, type: 'brother_ql' },
  { pattern: /dymo/i, type: 'dymo' },
  { pattern: /labelwriter/i, type: 'dymo' },
];

/**
 * Maximum retry attempts for failed print jobs
 */
const MAX_RETRY_ATTEMPTS = 3;

/**
 * Default discovery timeout in milliseconds
 */
const DEFAULT_DISCOVERY_TIMEOUT = 15000;

// ============================================================
// BLE Printer Scanner (Client-side)
// ============================================================

/**
 * BLE Printer Scanner for client-side use
 * This is a singleton that manages BLE printer discovery and connection
 */
export class BlePrinter {
  private static instance: BlePrinter | null = null;
  private isScanning = false;
  private connectedDevice: BluetoothDevice | null = null;
  private printCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private printerType: PrinterType | null = null;
  private status: PrinterStatus = 'disconnected';

  // Print queue
  private printQueue: PrintJob[] = [];
  private isProcessingQueue = false;
  private queueCallbacks: Array<(status: PrintQueueStatus) => void> = [];

  private constructor() {}

  static getInstance(): BlePrinter {
    if (!BlePrinter.instance) {
      BlePrinter.instance = new BlePrinter();
    }
    return BlePrinter.instance;
  }

  /**
   * Check if Web Bluetooth is available
   */
  async isAvailable(): Promise<boolean> {
    if (typeof navigator === 'undefined') return false;

    // Check for Web Bluetooth API
    if ('bluetooth' in navigator && navigator.bluetooth) {
      try {
        const available = await navigator.bluetooth.getAvailability();
        return available;
      } catch {
        return false;
      }
    }

    return false;
  }

  /**
   * Request Bluetooth permission and check if enabled
   */
  async requestPermission(): Promise<boolean> {
    try {
      const available = await this.isAvailable();
      if (!available) return false;

      // Web Bluetooth doesn't have explicit permission request
      // Permission is requested during device selection
      return true;
    } catch (error) {
      logError(error, { componentName: 'BlePrinter', userAction: 'requestPermission' });
      return false;
    }
  }

  /**
   * Get current printer status
   */
  getStatus(): PrinterStatus {
    return this.status;
  }

  /**
   * Get currently connected printer info
   */
  getConnectedPrinter(): BlePrinterDevice | null {
    if (!this.connectedDevice || this.status !== 'connected') return null;

    return {
      deviceId: this.connectedDevice.id,
      name: this.connectedDevice.name || null,
      printerType: this.printerType || 'generic_escpos',
      rssi: -50, // Not available after connection
      isConnected: true,
      discoveredAt: new Date(),
    };
  }

  /**
   * Discover nearby BLE label printers
   * Opens the browser's Bluetooth device picker
   * @param _timeout - Timeout in ms (unused - browser controls picker timeout)
   */
  async discoverPrinters(_timeout: number = DEFAULT_DISCOVERY_TIMEOUT): Promise<DiscoveryResult> {
    const startTime = Date.now();

    if (this.isScanning) {
      return {
        success: false,
        error: 'Discovery already in progress',
        printers: [],
        durationMs: 0,
      };
    }

    try {
      const available = await this.isAvailable();
      if (!available) {
        return {
          success: false,
          error: 'Bluetooth is not available. Please ensure Bluetooth is enabled.',
          printers: [],
          durationMs: Date.now() - startTime,
        };
      }

      this.isScanning = true;

      // Safety check - should not happen after isAvailable check
      if (!navigator.bluetooth) {
        this.isScanning = false;
        return {
          success: false,
          error: 'Bluetooth is not available.',
          printers: [],
          durationMs: Date.now() - startTime,
        };
      }

      // Request device with printer service UUIDs
      // This opens the browser's device picker
      const device = await navigator.bluetooth.requestDevice({
        filters: [
          { services: [PRINTER_SERVICE_UUIDS.BROTHER_PRINT] },
          { services: [PRINTER_SERVICE_UUIDS.SPP_BLE] },
          { namePrefix: 'Brother' },
          { namePrefix: 'QL-' },
          { namePrefix: 'DYMO' },
          { namePrefix: 'LabelWriter' },
        ],
        optionalServices: [
          PRINTER_SERVICE_UUIDS.BROTHER_PRINT,
          PRINTER_SERVICE_UUIDS.DYMO_PRINT,
          PRINTER_SERVICE_UUIDS.SPP_BLE,
        ],
      });

      this.isScanning = false;

      if (!device) {
        return {
          success: false,
          error: 'No printer selected',
          printers: [],
          durationMs: Date.now() - startTime,
        };
      }

      const printerType = this.detectPrinterType(device.name || '');

      const printer: BlePrinterDevice = {
        deviceId: device.id,
        name: device.name || 'Unknown Printer',
        printerType,
        rssi: -50,
        isConnected: false,
        discoveredAt: new Date(),
      };

      return {
        success: true,
        printers: [printer],
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      this.isScanning = false;
      const message = error instanceof Error ? error.message : 'Unknown error';

      // User cancelled selection
      if (message.includes('cancelled') || message.includes('canceled')) {
        return {
          success: false,
          error: 'Printer selection was cancelled',
          printers: [],
          durationMs: Date.now() - startTime,
        };
      }

      // Permission denied
      if (message.includes('permission') || message.includes('denied')) {
        return {
          success: false,
          error: 'Bluetooth permission denied. Please allow Bluetooth access in your browser settings.',
          printers: [],
          durationMs: Date.now() - startTime,
        };
      }

      logError(error, { componentName: 'BlePrinter', userAction: 'discoverPrinters' });

      return {
        success: false,
        error: `Discovery failed: ${message}`,
        printers: [],
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Connect to a BLE printer
   */
  async connect(deviceId?: string): Promise<ConnectionResult> {
    try {
      this.status = 'connecting';

      // If no deviceId provided, discover and select a printer
      let device: BluetoothDevice | null = null;

      if (deviceId && this.connectedDevice?.id === deviceId) {
        // Already connected to this device
        if (this.printCharacteristic) {
          this.status = 'connected';
          return {
            success: true,
            printer: this.getConnectedPrinter() || undefined,
          };
        }
        device = this.connectedDevice;
      } else {
        // Request a new device
        const discovery = await this.discoverPrinters();
        if (!discovery.success || discovery.printers.length === 0) {
          this.status = 'disconnected';
          return {
            success: false,
            error: discovery.error || 'No printer found',
          };
        }

        // Use the Web Bluetooth API to get the actual device reference
        if (!navigator.bluetooth) {
          this.status = 'disconnected';
          return {
            success: false,
            error: 'Bluetooth is not available.',
          };
        }

        device = await navigator.bluetooth.requestDevice({
          filters: [
            { services: [PRINTER_SERVICE_UUIDS.BROTHER_PRINT] },
            { services: [PRINTER_SERVICE_UUIDS.SPP_BLE] },
            { namePrefix: 'Brother' },
            { namePrefix: 'QL-' },
            { namePrefix: 'DYMO' },
            { namePrefix: 'LabelWriter' },
          ],
          optionalServices: [
            PRINTER_SERVICE_UUIDS.BROTHER_PRINT,
            PRINTER_SERVICE_UUIDS.DYMO_PRINT,
            PRINTER_SERVICE_UUIDS.SPP_BLE,
          ],
        });
      }

      if (!device) {
        this.status = 'disconnected';
        return {
          success: false,
          error: 'No printer selected',
        };
      }

      // Connect to GATT server
      const server = await device.gatt?.connect();
      if (!server) {
        this.status = 'error';
        return {
          success: false,
          error: 'Failed to connect to printer. Please try again.',
        };
      }

      // Find the print service and characteristic
      const { characteristic, printerType } = await this.findPrintCharacteristic(server, device.name || '');

      if (!characteristic) {
        await server.disconnect();
        this.status = 'error';
        return {
          success: false,
          error: 'Connected but could not find print service. This printer may not be compatible.',
        };
      }

      // Store connection
      this.connectedDevice = device;
      this.printCharacteristic = characteristic;
      this.printerType = printerType;
      this.status = 'connected';

      // Set up disconnect listener
      device.addEventListener('gattserverdisconnected', () => {
        this.handleDisconnect();
      });

      return {
        success: true,
        printer: this.getConnectedPrinter() || undefined,
      };
    } catch (error) {
      this.status = 'error';
      const message = error instanceof Error ? error.message : 'Connection failed';

      logError(error, { componentName: 'BlePrinter', userAction: 'connect' });

      return {
        success: false,
        error: `Connection failed: ${message}`,
      };
    }
  }

  /**
   * Disconnect from current printer
   */
  async disconnect(): Promise<void> {
    try {
      if (this.connectedDevice?.gatt?.connected) {
        this.connectedDevice.gatt.disconnect();
      }
    } catch {
      // Ignore disconnect errors
    } finally {
      this.handleDisconnect();
    }
  }

  /**
   * Print a single label
   */
  async print(label: LabelData): Promise<PrintResult> {
    const startTime = Date.now();
    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (this.status !== 'connected' || !this.printCharacteristic) {
      return {
        success: false,
        error: 'Printer not connected. Please connect to a printer first.',
        jobId,
        durationMs: Date.now() - startTime,
      };
    }

    try {
      this.status = 'printing';

      // Generate print commands based on printer type
      const commands = this.generatePrintCommands(label);

      // Send data in chunks (BLE has MTU limits)
      const chunkSize = 20; // Standard BLE MTU - 3 bytes overhead
      for (let i = 0; i < commands.length; i += chunkSize) {
        const chunk = commands.slice(i, i + chunkSize);
        await this.printCharacteristic.writeValueWithoutResponse(chunk);
        // Small delay between chunks for printer to process
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      this.status = 'connected';

      return {
        success: true,
        jobId,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      this.status = 'connected';
      const message = error instanceof Error ? error.message : 'Print failed';

      logError(error, {
        componentName: 'BlePrinter',
        userAction: 'print',
        metadata: { labelId: label.id },
      });

      return {
        success: false,
        error: `Print failed: ${message}`,
        jobId,
        durationMs: Date.now() - startTime,
      };
    }
  }

  // ============================================================
  // Print Queue Management
  // ============================================================

  /**
   * Add a label to the print queue
   */
  addToQueue(label: LabelData): string {
    const job: PrintJob = {
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      label,
      status: 'pending',
      queuedAt: new Date(),
      retryCount: 0,
    };

    this.printQueue.push(job);
    this.notifyQueueStatus();

    // Start processing if not already
    if (!this.isProcessingQueue) {
      this.processQueue();
    }

    return job.id;
  }

  /**
   * Add multiple labels to the print queue (batch printing)
   */
  addBatchToQueue(labels: LabelData[]): string[] {
    const jobIds: string[] = [];

    for (const label of labels) {
      const jobId = this.addToQueue(label);
      jobIds.push(jobId);
    }

    return jobIds;
  }

  /**
   * Get current queue status
   */
  getQueueStatus(): PrintQueueStatus {
    const pending = this.printQueue.filter(j => j.status === 'pending').length;
    const completed = this.printQueue.filter(j => j.status === 'completed').length;
    const failed = this.printQueue.filter(j => j.status === 'failed').length;
    const currentJob = this.printQueue.find(j => j.status === 'printing');

    return {
      pending,
      completed,
      failed,
      currentJobId: currentJob?.id || null,
      isProcessing: this.isProcessingQueue,
    };
  }

  /**
   * Get a specific job from the queue
   */
  getJob(jobId: string): PrintJob | undefined {
    return this.printQueue.find(j => j.id === jobId);
  }

  /**
   * Clear completed and failed jobs from queue
   */
  clearCompletedJobs(): void {
    this.printQueue = this.printQueue.filter(j => j.status === 'pending' || j.status === 'printing');
    this.notifyQueueStatus();
  }

  /**
   * Cancel a pending job
   */
  cancelJob(jobId: string): boolean {
    const job = this.printQueue.find(j => j.id === jobId);
    if (job && job.status === 'pending') {
      this.printQueue = this.printQueue.filter(j => j.id !== jobId);
      this.notifyQueueStatus();
      return true;
    }
    return false;
  }

  /**
   * Retry failed jobs
   */
  retryFailedJobs(): void {
    for (const job of this.printQueue) {
      if (job.status === 'failed' && job.retryCount < MAX_RETRY_ATTEMPTS) {
        job.status = 'pending';
        job.error = undefined;
      }
    }

    this.notifyQueueStatus();

    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  /**
   * Subscribe to queue status changes
   */
  onQueueStatusChange(callback: (status: PrintQueueStatus) => void): () => void {
    this.queueCallbacks.push(callback);
    return () => {
      this.queueCallbacks = this.queueCallbacks.filter(cb => cb !== callback);
    };
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private handleDisconnect(): void {
    this.connectedDevice = null;
    this.printCharacteristic = null;
    this.printerType = null;
    this.status = 'disconnected';
  }

  private detectPrinterType(name: string): PrinterType {
    for (const { pattern, type } of PRINTER_NAME_PATTERNS) {
      if (pattern.test(name)) {
        return type;
      }
    }
    return 'generic_escpos';
  }

  private async findPrintCharacteristic(
    server: BluetoothRemoteGATTServer,
    deviceName: string
  ): Promise<{ characteristic: BluetoothRemoteGATTCharacteristic | null; printerType: PrinterType }> {
    const printerType = this.detectPrinterType(deviceName);

    // Try services in order of likelihood based on printer type
    const servicesToTry: Array<{ service: string; characteristic: string }> = [];

    if (printerType === 'brother_ql') {
      servicesToTry.push({
        service: PRINTER_SERVICE_UUIDS.BROTHER_PRINT,
        characteristic: PRINT_CHARACTERISTIC_UUIDS.BROTHER_TX,
      });
    } else if (printerType === 'dymo') {
      servicesToTry.push({
        service: PRINTER_SERVICE_UUIDS.DYMO_PRINT,
        characteristic: PRINT_CHARACTERISTIC_UUIDS.DYMO_TX,
      });
    }

    // Always try SPP as fallback
    servicesToTry.push({
      service: PRINTER_SERVICE_UUIDS.SPP_BLE,
      characteristic: PRINT_CHARACTERISTIC_UUIDS.SPP_TX,
    });

    for (const { service, characteristic } of servicesToTry) {
      try {
        const svc = await server.getPrimaryService(service);
        const char = await svc.getCharacteristic(characteristic);
        return { characteristic: char, printerType };
      } catch {
        // Service not found, try next
      }
    }

    return { characteristic: null, printerType };
  }

  private generatePrintCommands(label: LabelData): Uint8Array {
    // Generate commands based on printer type
    switch (this.printerType) {
      case 'brother_ql':
        return this.generateBrotherCommands(label);
      case 'dymo':
        return this.generateDymoCommands(label);
      default:
        return this.generateEscPosCommands(label);
    }
  }

  /**
   * Generate Brother QL printer commands
   * Brother uses a proprietary raster format
   */
  private generateBrotherCommands(label: LabelData): Uint8Array {
    const commands: number[] = [];

    // Initialize printer
    commands.push(0x1B, 0x40); // ESC @ - Initialize

    // Set print mode
    commands.push(0x1B, 0x69, 0x61, 0x01); // Raster mode

    // Set label size (62mm standard)
    const widthMm = label.widthMm || 62;
    commands.push(0x1B, 0x69, 0x7A, 0x02, widthMm & 0xFF, (widthMm >> 8) & 0xFF);

    // Add text content as raster data would go here
    // For now, use simplified text printing
    const textBytes = this.textToBytes(`${label.title}\n${label.location || ''}\n${label.subtitle || ''}`);
    commands.push(...textBytes);

    // Print and feed
    commands.push(0x1A); // Print

    return new Uint8Array(commands);
  }

  /**
   * Generate DYMO printer commands
   */
  private generateDymoCommands(label: LabelData): Uint8Array {
    // DYMO uses ESC/P-like commands
    return this.generateEscPosCommands(label);
  }

  /**
   * Generate standard ESC/POS commands
   * Most compatible format for thermal printers
   */
  private generateEscPosCommands(label: LabelData): Uint8Array {
    const commands: number[] = [];

    // Initialize printer
    commands.push(0x1B, 0x40); // ESC @ - Initialize

    // Set character size - double height and width for title
    commands.push(0x1D, 0x21, 0x11); // GS ! n - Select character size

    // Center align
    commands.push(0x1B, 0x61, 0x01); // ESC a n - Select justification (center)

    // Print title
    const titleBytes = this.textToBytes(label.title);
    commands.push(...titleBytes);
    commands.push(0x0A); // Line feed

    // Reset to normal size
    commands.push(0x1D, 0x21, 0x00);

    // Print location if present
    if (label.location) {
      const locationBytes = this.textToBytes(label.location);
      commands.push(...locationBytes);
      commands.push(0x0A);
    }

    // Add spacing
    commands.push(0x0A);

    // QR code would be here if printer supports it
    // Most ESC/POS printers support QR via GS ( k command
    // For now, print the URL as text fallback
    commands.push(0x1B, 0x61, 0x01); // Center
    const qrTextBytes = this.textToBytes(`Scan: ${label.qrContent}`);
    commands.push(...qrTextBytes);
    commands.push(0x0A);

    // Print subtitle if present
    if (label.subtitle) {
      commands.push(0x0A);
      const subtitleBytes = this.textToBytes(label.subtitle);
      commands.push(...subtitleBytes);
      commands.push(0x0A);
    }

    // Feed and cut (if supported)
    commands.push(0x0A, 0x0A, 0x0A); // Extra line feeds
    commands.push(0x1D, 0x56, 0x00); // GS V m - Select cut mode (full cut)

    return new Uint8Array(commands);
  }

  private textToBytes(text: string): number[] {
    const encoder = new TextEncoder();
    return Array.from(encoder.encode(text));
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue) return;
    if (this.status !== 'connected') return;

    this.isProcessingQueue = true;
    this.notifyQueueStatus();

    while (true) {
      const nextJob = this.printQueue.find(j => j.status === 'pending');
      if (!nextJob) break;

      nextJob.status = 'printing';
      nextJob.startedAt = new Date();
      this.notifyQueueStatus();

      const result = await this.print(nextJob.label);

      if (result.success) {
        nextJob.status = 'completed';
        nextJob.completedAt = new Date();
      } else {
        nextJob.retryCount++;
        if (nextJob.retryCount >= MAX_RETRY_ATTEMPTS) {
          nextJob.status = 'failed';
          nextJob.error = result.error;
        } else {
          // Retry by resetting to pending
          nextJob.status = 'pending';
        }
      }

      this.notifyQueueStatus();

      // Small delay between prints
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    this.isProcessingQueue = false;
    this.notifyQueueStatus();
  }

  private notifyQueueStatus(): void {
    const status = this.getQueueStatus();
    for (const callback of this.queueCallbacks) {
      try {
        callback(status);
      } catch {
        // Ignore callback errors
      }
    }
  }
}

// ============================================================
// Exports
// ============================================================

/**
 * Get the BLE printer singleton instance
 */
export function getBlePrinter(): BlePrinter {
  return BlePrinter.getInstance();
}

/**
 * Supported printer information for display
 */
export const SUPPORTED_PRINTERS = [
  {
    type: 'brother_ql' as PrinterType,
    name: 'Brother QL Series',
    models: ['QL-800', 'QL-810W', 'QL-820NWB'],
    notes: 'Requires BLE-capable model'
  },
  {
    type: 'dymo' as PrinterType,
    name: 'DYMO LabelWriter',
    models: ['LabelWriter Wireless', 'LabelWriter 550 Turbo'],
    notes: 'Wireless models with Bluetooth'
  },
  {
    type: 'generic_escpos' as PrinterType,
    name: 'Generic Thermal Printer',
    models: [],
    notes: 'ESC/POS compatible BLE printers'
  },
] as const;
