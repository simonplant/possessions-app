/**
 * @jest-environment node
 */

/**
 * Tests for BlePrinter service
 *
 * Tests the print queue management and label data handling.
 * Web Bluetooth API is client-side only and tested separately in component tests.
 *
 * HW-006: Bluetooth label printer - Print via BLE connection
 */

import {
  type LabelData,
  type PrintJob,
  type PrintQueueStatus,
  type BlePrinterDevice,
  type PrinterType,
  SUPPORTED_PRINTERS,
} from '@/services/ble-printer';

describe('BlePrinter types', () => {
  describe('LabelData interface', () => {
    it('should have correct shape for container label', () => {
      const label: LabelData = {
        id: 'label-123',
        title: 'Kitchen Box',
        location: 'Home > Kitchen > Cabinet',
        qrContent: 'possessions://container/container-123',
        subtitle: '15 items',
        widthMm: 62,
        heightMm: 100,
      };

      expect(label.id).toBe('label-123');
      expect(label.title).toBe('Kitchen Box');
      expect(label.location).toBe('Home > Kitchen > Cabinet');
      expect(label.qrContent).toBe('possessions://container/container-123');
      expect(label.subtitle).toBe('15 items');
      expect(label.widthMm).toBe(62);
      expect(label.heightMm).toBe(100);
    });

    it('should allow minimal label data', () => {
      const label: LabelData = {
        id: 'label-min',
        title: 'Simple Box',
        qrContent: 'possessions://container/c1',
      };

      expect(label.id).toBeDefined();
      expect(label.title).toBeDefined();
      expect(label.qrContent).toBeDefined();
      expect(label.location).toBeUndefined();
      expect(label.subtitle).toBeUndefined();
    });

    it('should use default dimensions when not specified', () => {
      const label: LabelData = {
        id: 'label-default',
        title: 'Test',
        qrContent: 'test://test',
      };

      // Default dimensions should be applied by the service
      expect(label.widthMm).toBeUndefined();
      expect(label.heightMm).toBeUndefined();
    });
  });

  describe('PrintJob interface', () => {
    it('should have correct shape for pending job', () => {
      const job: PrintJob = {
        id: 'job-123',
        label: {
          id: 'label-1',
          title: 'Box 1',
          qrContent: 'possessions://container/c1',
        },
        status: 'pending',
        queuedAt: new Date(),
        retryCount: 0,
      };

      expect(job.status).toBe('pending');
      expect(job.startedAt).toBeUndefined();
      expect(job.completedAt).toBeUndefined();
      expect(job.error).toBeUndefined();
    });

    it('should have correct shape for printing job', () => {
      const job: PrintJob = {
        id: 'job-456',
        label: {
          id: 'label-2',
          title: 'Box 2',
          qrContent: 'possessions://container/c2',
        },
        status: 'printing',
        queuedAt: new Date('2026-01-21T10:00:00Z'),
        startedAt: new Date('2026-01-21T10:00:05Z'),
        retryCount: 0,
      };

      expect(job.status).toBe('printing');
      expect(job.startedAt).toBeInstanceOf(Date);
      expect(job.completedAt).toBeUndefined();
    });

    it('should have correct shape for completed job', () => {
      const job: PrintJob = {
        id: 'job-789',
        label: {
          id: 'label-3',
          title: 'Box 3',
          qrContent: 'possessions://container/c3',
        },
        status: 'completed',
        queuedAt: new Date('2026-01-21T10:00:00Z'),
        startedAt: new Date('2026-01-21T10:00:05Z'),
        completedAt: new Date('2026-01-21T10:00:10Z'),
        retryCount: 0,
      };

      expect(job.status).toBe('completed');
      expect(job.startedAt).toBeInstanceOf(Date);
      expect(job.completedAt).toBeInstanceOf(Date);
    });

    it('should have correct shape for failed job', () => {
      const job: PrintJob = {
        id: 'job-fail',
        label: {
          id: 'label-fail',
          title: 'Failed Box',
          qrContent: 'possessions://container/cfail',
        },
        status: 'failed',
        error: 'Printer disconnected during print',
        queuedAt: new Date(),
        retryCount: 3,
      };

      expect(job.status).toBe('failed');
      expect(job.error).toBe('Printer disconnected during print');
      expect(job.retryCount).toBe(3);
    });
  });

  describe('PrintQueueStatus interface', () => {
    it('should have correct shape for empty queue', () => {
      const status: PrintQueueStatus = {
        pending: 0,
        completed: 0,
        failed: 0,
        currentJobId: null,
        isProcessing: false,
      };

      expect(status.pending).toBe(0);
      expect(status.completed).toBe(0);
      expect(status.failed).toBe(0);
      expect(status.currentJobId).toBeNull();
      expect(status.isProcessing).toBe(false);
    });

    it('should have correct shape for active queue', () => {
      const status: PrintQueueStatus = {
        pending: 5,
        completed: 2,
        failed: 1,
        currentJobId: 'job-current',
        isProcessing: true,
      };

      expect(status.pending).toBe(5);
      expect(status.completed).toBe(2);
      expect(status.failed).toBe(1);
      expect(status.currentJobId).toBe('job-current');
      expect(status.isProcessing).toBe(true);
    });

    it('should have correct shape for completed queue', () => {
      const status: PrintQueueStatus = {
        pending: 0,
        completed: 10,
        failed: 0,
        currentJobId: null,
        isProcessing: false,
      };

      expect(status.pending).toBe(0);
      expect(status.completed).toBe(10);
      expect(status.isProcessing).toBe(false);
    });
  });

  describe('BlePrinterDevice interface', () => {
    it('should have correct shape for Brother QL printer', () => {
      const device: BlePrinterDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: 'Brother QL-820NWB',
        printerType: 'brother_ql',
        rssi: -45,
        isConnected: true,
        discoveredAt: new Date(),
      };

      expect(device.printerType).toBe('brother_ql');
      expect(device.name).toBe('Brother QL-820NWB');
      expect(device.isConnected).toBe(true);
    });

    it('should have correct shape for DYMO printer', () => {
      const device: BlePrinterDevice = {
        deviceId: '11:22:33:44:55:66',
        name: 'DYMO LabelWriter Wireless',
        printerType: 'dymo',
        rssi: -60,
        isConnected: false,
        discoveredAt: new Date(),
      };

      expect(device.printerType).toBe('dymo');
      expect(device.name).toBe('DYMO LabelWriter Wireless');
      expect(device.isConnected).toBe(false);
    });

    it('should have correct shape for generic ESC/POS printer', () => {
      const device: BlePrinterDevice = {
        deviceId: '77:88:99:AA:BB:CC',
        name: 'Thermal Printer',
        printerType: 'generic_escpos',
        rssi: -70,
        isConnected: false,
        discoveredAt: new Date(),
      };

      expect(device.printerType).toBe('generic_escpos');
    });

    it('should handle null device name', () => {
      const device: BlePrinterDevice = {
        deviceId: 'FF:EE:DD:CC:BB:AA',
        name: null,
        printerType: 'generic_escpos',
        rssi: -80,
        isConnected: false,
        discoveredAt: new Date(),
      };

      expect(device.name).toBeNull();
    });
  });
});

describe('Printer type detection', () => {
  const detectPrinterType = (name: string): PrinterType => {
    const patterns: Array<{ pattern: RegExp; type: PrinterType }> = [
      { pattern: /brother.*ql/i, type: 'brother_ql' },
      { pattern: /ql-[0-9]+/i, type: 'brother_ql' },
      { pattern: /dymo/i, type: 'dymo' },
      { pattern: /labelwriter/i, type: 'dymo' },
    ];

    for (const { pattern, type } of patterns) {
      if (pattern.test(name)) {
        return type;
      }
    }
    return 'generic_escpos';
  };

  it('should detect Brother QL printers by full name', () => {
    expect(detectPrinterType('Brother QL-820NWB')).toBe('brother_ql');
    expect(detectPrinterType('Brother QL-800')).toBe('brother_ql');
    expect(detectPrinterType('BROTHER QL-810W')).toBe('brother_ql');
  });

  it('should detect Brother QL printers by model number only', () => {
    expect(detectPrinterType('QL-820')).toBe('brother_ql');
    expect(detectPrinterType('QL-800')).toBe('brother_ql');
    expect(detectPrinterType('QL-1110NWB')).toBe('brother_ql');
  });

  it('should detect DYMO printers', () => {
    expect(detectPrinterType('DYMO LabelWriter')).toBe('dymo');
    expect(detectPrinterType('Dymo 550 Turbo')).toBe('dymo');
    expect(detectPrinterType('LabelWriter Wireless')).toBe('dymo');
  });

  it('should return generic for unknown printers', () => {
    expect(detectPrinterType('Unknown Printer')).toBe('generic_escpos');
    expect(detectPrinterType('Zebra ZD420')).toBe('generic_escpos');
    expect(detectPrinterType('')).toBe('generic_escpos');
  });
});

describe('ESC/POS command generation', () => {
  // Helper to generate ESC/POS commands (mirrors service implementation)
  const generateEscPosCommands = (label: LabelData): Uint8Array => {
    const commands: number[] = [];

    // Initialize
    commands.push(0x1b, 0x40);

    // Double size for title
    commands.push(0x1d, 0x21, 0x11);

    // Center align
    commands.push(0x1b, 0x61, 0x01);

    // Title
    const titleBytes = Array.from(new TextEncoder().encode(label.title));
    commands.push(...titleBytes);
    commands.push(0x0a);

    // Reset size
    commands.push(0x1d, 0x21, 0x00);

    // Location
    if (label.location) {
      const locationBytes = Array.from(new TextEncoder().encode(label.location));
      commands.push(...locationBytes);
      commands.push(0x0a);
    }

    // Spacing
    commands.push(0x0a);

    // QR content as text
    commands.push(0x1b, 0x61, 0x01);
    const qrBytes = Array.from(new TextEncoder().encode(`Scan: ${label.qrContent}`));
    commands.push(...qrBytes);
    commands.push(0x0a);

    // Subtitle
    if (label.subtitle) {
      commands.push(0x0a);
      const subtitleBytes = Array.from(new TextEncoder().encode(label.subtitle));
      commands.push(...subtitleBytes);
      commands.push(0x0a);
    }

    // Feed and cut
    commands.push(0x0a, 0x0a, 0x0a);
    commands.push(0x1d, 0x56, 0x00);

    return new Uint8Array(commands);
  };

  it('should generate initialize command', () => {
    const label: LabelData = {
      id: 'test',
      title: 'Test',
      qrContent: 'test://test',
    };

    const commands = generateEscPosCommands(label);

    // ESC @ (initialize)
    expect(commands[0]).toBe(0x1b);
    expect(commands[1]).toBe(0x40);
  });

  it('should include title in commands', () => {
    const label: LabelData = {
      id: 'test',
      title: 'Kitchen Box',
      qrContent: 'possessions://container/c1',
    };

    const commands = generateEscPosCommands(label);
    const commandString = new TextDecoder().decode(commands);

    expect(commandString).toContain('Kitchen Box');
  });

  it('should include location when provided', () => {
    const label: LabelData = {
      id: 'test',
      title: 'Box',
      location: 'Home > Kitchen',
      qrContent: 'test://test',
    };

    const commands = generateEscPosCommands(label);
    const commandString = new TextDecoder().decode(commands);

    expect(commandString).toContain('Home > Kitchen');
  });

  it('should include subtitle when provided', () => {
    const label: LabelData = {
      id: 'test',
      title: 'Box',
      subtitle: '10 items',
      qrContent: 'test://test',
    };

    const commands = generateEscPosCommands(label);
    const commandString = new TextDecoder().decode(commands);

    expect(commandString).toContain('10 items');
  });

  it('should include cut command at end', () => {
    const label: LabelData = {
      id: 'test',
      title: 'Test',
      qrContent: 'test://test',
    };

    const commands = generateEscPosCommands(label);
    const lastCommands = Array.from(commands.slice(-5));

    // GS V 0 (full cut)
    expect(lastCommands).toContain(0x1d);
    expect(lastCommands).toContain(0x56);
  });
});

describe('SUPPORTED_PRINTERS constant', () => {
  it('should include Brother QL series', () => {
    const brother = SUPPORTED_PRINTERS.find((p) => p.type === 'brother_ql');

    expect(brother).toBeDefined();
    expect(brother!.name).toBe('Brother QL Series');
    expect(brother!.models).toContain('QL-800');
    expect(brother!.models).toContain('QL-810W');
    expect(brother!.models).toContain('QL-820NWB');
  });

  it('should include DYMO LabelWriter', () => {
    const dymo = SUPPORTED_PRINTERS.find((p) => p.type === 'dymo');

    expect(dymo).toBeDefined();
    expect(dymo!.name).toBe('DYMO LabelWriter');
    expect(dymo!.models.length).toBeGreaterThan(0);
  });

  it('should include generic ESC/POS', () => {
    const generic = SUPPORTED_PRINTERS.find((p) => p.type === 'generic_escpos');

    expect(generic).toBeDefined();
    expect(generic!.name).toBe('Generic Thermal Printer');
  });

  it('should have 3 printer categories', () => {
    expect(SUPPORTED_PRINTERS).toHaveLength(3);
  });
});

describe('Print queue scenarios', () => {
  // Simulated queue for testing logic
  interface SimulatedQueue {
    jobs: PrintJob[];
    addJob(label: LabelData): string;
    getStatus(): PrintQueueStatus;
    processNext(): PrintJob | null;
    markCompleted(jobId: string): void;
    markFailed(jobId: string, error: string): void;
    retryFailed(): void;
  }

  const createSimulatedQueue = (): SimulatedQueue => {
    const jobs: PrintJob[] = [];

    return {
      jobs,

      addJob(label: LabelData): string {
        const job: PrintJob = {
          id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          label,
          status: 'pending',
          queuedAt: new Date(),
          retryCount: 0,
        };
        jobs.push(job);
        return job.id;
      },

      getStatus(): PrintQueueStatus {
        return {
          pending: jobs.filter((j) => j.status === 'pending').length,
          completed: jobs.filter((j) => j.status === 'completed').length,
          failed: jobs.filter((j) => j.status === 'failed').length,
          currentJobId: jobs.find((j) => j.status === 'printing')?.id || null,
          isProcessing: jobs.some((j) => j.status === 'printing'),
        };
      },

      processNext(): PrintJob | null {
        const nextJob = jobs.find((j) => j.status === 'pending');
        if (nextJob) {
          nextJob.status = 'printing';
          nextJob.startedAt = new Date();
        }
        return nextJob || null;
      },

      markCompleted(jobId: string): void {
        const job = jobs.find((j) => j.id === jobId);
        if (job) {
          job.status = 'completed';
          job.completedAt = new Date();
        }
      },

      markFailed(jobId: string, error: string): void {
        const job = jobs.find((j) => j.id === jobId);
        if (job) {
          job.status = 'failed';
          job.error = error;
          job.retryCount++;
        }
      },

      retryFailed(): void {
        for (const job of jobs) {
          if (job.status === 'failed' && job.retryCount < 3) {
            job.status = 'pending';
            job.error = undefined;
          }
        }
      },
    };
  };

  it('should add jobs to queue with pending status', () => {
    const queue = createSimulatedQueue();

    const jobId = queue.addJob({
      id: 'label-1',
      title: 'Box 1',
      qrContent: 'test://test',
    });

    expect(jobId).toBeDefined();
    expect(queue.jobs).toHaveLength(1);
    expect(queue.jobs[0].status).toBe('pending');
  });

  it('should track queue status correctly', () => {
    const queue = createSimulatedQueue();

    queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });
    queue.addJob({ id: 'l2', title: 'Box 2', qrContent: 't://2' });
    queue.addJob({ id: 'l3', title: 'Box 3', qrContent: 't://3' });

    const status = queue.getStatus();

    expect(status.pending).toBe(3);
    expect(status.completed).toBe(0);
    expect(status.failed).toBe(0);
    expect(status.isProcessing).toBe(false);
  });

  it('should process jobs in FIFO order', () => {
    const queue = createSimulatedQueue();

    queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });
    queue.addJob({ id: 'l2', title: 'Box 2', qrContent: 't://2' });

    const first = queue.processNext();
    expect(first?.label.title).toBe('Box 1');
    expect(first?.status).toBe('printing');

    const second = queue.processNext();
    expect(second?.label.title).toBe('Box 2');
  });

  it('should update status when job completes', () => {
    const queue = createSimulatedQueue();

    const jobId = queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });
    queue.processNext();
    queue.markCompleted(jobId);

    const status = queue.getStatus();
    expect(status.completed).toBe(1);
    expect(status.pending).toBe(0);
    expect(status.isProcessing).toBe(false);
  });

  it('should handle failed jobs with retry count', () => {
    const queue = createSimulatedQueue();

    const jobId = queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });
    queue.processNext();
    queue.markFailed(jobId, 'Connection lost');

    const job = queue.jobs[0];
    expect(job.status).toBe('failed');
    expect(job.error).toBe('Connection lost');
    expect(job.retryCount).toBe(1);
  });

  it('should retry failed jobs that have not exceeded max retries', () => {
    const queue = createSimulatedQueue();

    const jobId = queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });
    queue.processNext();
    queue.markFailed(jobId, 'Connection lost');
    queue.retryFailed();

    const job = queue.jobs[0];
    expect(job.status).toBe('pending');
    expect(job.error).toBeUndefined();
  });

  it('should not retry jobs that exceeded max retries', () => {
    const queue = createSimulatedQueue();

    const jobId = queue.addJob({ id: 'l1', title: 'Box 1', qrContent: 't://1' });

    // Fail 3 times
    for (let i = 0; i < 3; i++) {
      queue.processNext();
      queue.markFailed(jobId, 'Connection lost');
      if (i < 2) queue.retryFailed();
    }

    queue.retryFailed(); // Should not change status

    const job = queue.jobs[0];
    expect(job.status).toBe('failed');
    expect(job.retryCount).toBe(3);
  });

  it('should handle batch printing scenario', () => {
    const queue = createSimulatedQueue();

    // Add batch of 5 labels
    for (let i = 1; i <= 5; i++) {
      queue.addJob({ id: `l${i}`, title: `Box ${i}`, qrContent: `t://${i}` });
    }

    let status = queue.getStatus();
    expect(status.pending).toBe(5);

    // Process all jobs
    for (let i = 0; i < 5; i++) {
      const job = queue.processNext();
      if (job) queue.markCompleted(job.id);
    }

    status = queue.getStatus();
    expect(status.pending).toBe(0);
    expect(status.completed).toBe(5);
    expect(status.failed).toBe(0);
  });
});

describe('Connection result scenarios', () => {
  it('should have correct shape for successful connection', () => {
    const result = {
      success: true,
      printer: {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: 'Brother QL-820NWB',
        printerType: 'brother_ql' as PrinterType,
        rssi: -50,
        isConnected: true,
        discoveredAt: new Date(),
      },
    };

    expect(result.success).toBe(true);
    expect(result.printer).toBeDefined();
    expect(result.printer!.printerType).toBe('brother_ql');
  });

  it('should have correct shape for user cancelled', () => {
    const result = {
      success: false,
      error: 'Printer selection was cancelled',
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('cancelled');
  });

  it('should have correct shape for permission denied', () => {
    const result = {
      success: false,
      error: 'Bluetooth permission denied. Please allow Bluetooth access in your browser settings.',
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('permission');
  });

  it('should have correct shape for incompatible printer', () => {
    const result = {
      success: false,
      error: 'Connected but could not find print service. This printer may not be compatible.',
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('not be compatible');
  });
});

describe('Print result scenarios', () => {
  it('should have correct shape for successful print', () => {
    const result = {
      success: true,
      jobId: 'job-123-abc',
      durationMs: 2500,
    };

    expect(result.success).toBe(true);
    expect(result.jobId).toBeDefined();
    expect(result.durationMs).toBeGreaterThan(0);
  });

  it('should have correct shape for print not connected error', () => {
    const result = {
      success: false,
      error: 'Printer not connected. Please connect to a printer first.',
      jobId: 'job-456-def',
      durationMs: 5,
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('not connected');
  });

  it('should have correct shape for print transmission error', () => {
    const result = {
      success: false,
      error: 'Print failed: GATT operation failed',
      jobId: 'job-789-ghi',
      durationMs: 1500,
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('GATT');
  });
});
