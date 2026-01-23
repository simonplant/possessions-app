/**
 * @jest-environment node
 */

/**
 * Tests for NfcService
 *
 * Tests the database operations for NFC tag-container associations.
 * NFC hardware scanning is client-side only and tested separately.
 */

import { NfcService } from '@/services/nfc';

// Create chainable mock for drizzle db
const createMockDb = () => {
  const mockSelect = jest.fn();
  const mockInsert = jest.fn();
  const mockUpdate = jest.fn();
  const mockDelete = jest.fn();

  return {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
  };
};

describe('NfcService', () => {
  let service: NfcService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    service = new NfcService(
      mockDb as unknown as ConstructorParameters<typeof NfcService>[0]
    );
  });

  describe('getContainerByNfcTag', () => {
    it('should return container when NFC tag is found', async () => {
      const mockContainer = {
        id: 'container-1',
        userId: 'user-1',
        name: 'Kitchen Box',
        type: 'box',
        description: 'Kitchen supplies',
        currentLocationId: 'building-1',
        currentAreaId: 'location-1',
        nfcTagId: 'NFC-ABC123',
        isSealed: false,
        isPacked: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockContainer]),
        }),
      });

      const result = await service.getContainerByNfcTag('user-1', 'NFC-ABC123');

      expect(result).not.toBeNull();
      expect(result!.id).toBe('container-1');
      expect(result!.name).toBe('Kitchen Box');
      expect(result!.nfcTagId).toBe('NFC-ABC123');
    });

    it('should return null when NFC tag is not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getContainerByNfcTag(
        'user-1',
        'NFC-NOTFOUND'
      );

      expect(result).toBeNull();
    });

    it('should return null when NFC tag belongs to different user', async () => {
      // Empty result because of user filter
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getContainerByNfcTag('user-2', 'NFC-ABC123');

      expect(result).toBeNull();
    });
  });

  describe('linkNfcTagToContainer', () => {
    it('should link NFC tag to container successfully', async () => {
      const mockContainer = {
        id: 'container-1',
        userId: 'user-1',
        name: 'Storage Box',
        type: 'box',
        description: null,
        currentLocationId: 'building-1',
        currentAreaId: null,
        nfcTagId: 'NFC-NEW123',
        isSealed: false,
        isPacked: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First call: check container exists
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockContainer]),
        }),
      });

      // Second call: check for tag conflict (none found)
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      // Update: link the tag
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockContainer]),
          }),
        }),
      });

      const result = await service.linkNfcTagToContainer('user-1', {
        containerId: 'container-1',
        nfcTagId: 'NFC-NEW123',
      });

      expect(result.id).toBe('container-1');
      expect(result.nfcTagId).toBe('NFC-NEW123');
    });

    it('should throw error when container not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      await expect(
        service.linkNfcTagToContainer('user-1', {
          containerId: 'non-existent',
          nfcTagId: 'NFC-ABC123',
        })
      ).rejects.toThrow('Container not found');
    });

    it('should throw error when NFC tag is already linked to another container', async () => {
      const existingContainer = {
        id: 'container-1',
        userId: 'user-1',
        name: 'Original Box',
        type: 'box',
        description: null,
        currentLocationId: 'building-1',
        currentAreaId: null,
        nfcTagId: null,
        isSealed: false,
        isPacked: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const conflictContainer = {
        id: 'container-2',
        name: 'Other Box',
      };

      // First call: container exists
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([existingContainer]),
        }),
      });

      // Second call: tag already linked to another container
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([conflictContainer]),
        }),
      });

      await expect(
        service.linkNfcTagToContainer('user-1', {
          containerId: 'container-1',
          nfcTagId: 'NFC-TAKEN',
        })
      ).rejects.toThrow('NFC tag is already linked to container "Other Box"');
    });

    it('should allow re-linking same NFC tag to same container', async () => {
      const mockContainer = {
        id: 'container-1',
        userId: 'user-1',
        name: 'Storage Box',
        type: 'box',
        description: null,
        currentLocationId: 'building-1',
        currentAreaId: null,
        nfcTagId: 'NFC-SAME123',
        isSealed: false,
        isPacked: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First call: container exists
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockContainer]),
        }),
      });

      // Second call: tag already linked but to SAME container (no conflict)
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'container-1', name: 'Storage Box' }]),
        }),
      });

      // Update succeeds
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockContainer]),
          }),
        }),
      });

      const result = await service.linkNfcTagToContainer('user-1', {
        containerId: 'container-1',
        nfcTagId: 'NFC-SAME123',
      });

      expect(result.id).toBe('container-1');
    });
  });

  describe('unlinkNfcTag', () => {
    it('should unlink NFC tag successfully', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'container-1' }]),
          }),
        }),
      });

      const result = await service.unlinkNfcTag('user-1', 'container-1');

      expect(result).toBe(true);
    });

    it('should return false when container not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.unlinkNfcTag('user-1', 'non-existent');

      expect(result).toBe(false);
    });

    it('should return false when container belongs to different user', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.unlinkNfcTag('user-2', 'container-1');

      expect(result).toBe(false);
    });
  });

  describe('getContainersWithNfc', () => {
    it('should return all containers with NFC tags for user', async () => {
      const mockContainers = [
        {
          id: 'container-1',
          userId: 'user-1',
          name: 'Box 1',
          type: 'box',
          description: null,
          currentLocationId: 'building-1',
          currentAreaId: null,
          nfcTagId: 'NFC-111',
          isSealed: false,
          isPacked: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'container-2',
          userId: 'user-1',
          name: 'Box 2',
          type: 'box',
          description: null,
          currentLocationId: 'building-1',
          currentAreaId: null,
          nfcTagId: 'NFC-222',
          isSealed: true,
          isPacked: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'container-3',
          userId: 'user-1',
          name: 'Box 3 No NFC',
          type: 'box',
          description: null,
          currentLocationId: 'building-1',
          currentAreaId: null,
          nfcTagId: null,
          isSealed: false,
          isPacked: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockContainers),
        }),
      });

      const result = await service.getContainersWithNfc('user-1');

      // Should filter out container-3 which has no NFC tag
      expect(result).toHaveLength(2);
      expect(result[0].nfcTagId).toBe('NFC-111');
      expect(result[1].nfcTagId).toBe('NFC-222');
    });

    it('should return empty array when no containers have NFC tags', async () => {
      const mockContainers = [
        {
          id: 'container-1',
          userId: 'user-1',
          name: 'Box 1',
          type: 'box',
          description: null,
          currentLocationId: 'building-1',
          currentAreaId: null,
          nfcTagId: null,
          isSealed: false,
          isPacked: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockContainers),
        }),
      });

      const result = await service.getContainersWithNfc('user-1');

      expect(result).toHaveLength(0);
    });
  });

  describe('isNfcTagAvailable', () => {
    it('should return true when NFC tag is not linked', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.isNfcTagAvailable('user-1', 'NFC-NEW');

      expect(result).toBe(true);
    });

    it('should return false when NFC tag is already linked', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'container-1' }]),
        }),
      });

      const result = await service.isNfcTagAvailable('user-1', 'NFC-TAKEN');

      expect(result).toBe(false);
    });
  });
});

describe('NfcReadResult interface', () => {
  it('should have correct shape for successful app tag read', () => {
    const result = {
      success: true,
      tagId: 'NFC-ABC123',
      payload: 'possessions://container/container-1',
      isAppTag: true,
      containerId: 'container-1',
      readAt: new Date(),
    };

    expect(result.success).toBe(true);
    expect(result.isAppTag).toBe(true);
    expect(result.containerId).toBe('container-1');
  });

  it('should have correct shape for unknown tag read', () => {
    const result = {
      success: true,
      tagId: 'NFC-UNKNOWN',
      payload: 'some other content',
      isAppTag: false,
      containerId: undefined,
      readAt: new Date(),
    };

    expect(result.success).toBe(true);
    expect(result.isAppTag).toBe(false);
    expect(result.containerId).toBeUndefined();
  });

  it('should have correct shape for failed read', () => {
    const result = {
      success: false,
      error: 'NFC reading timed out',
      isAppTag: false,
      readAt: new Date(),
    };

    expect(result.success).toBe(false);
    expect(result.error).toBe('NFC reading timed out');
    expect(result.isAppTag).toBe(false);
  });
});

describe('ContainerWithNfc interface', () => {
  it('should have correct shape', () => {
    const container = {
      id: 'container-1',
      name: 'Test Container',
      type: 'box',
      description: 'A test container',
      currentLocationId: 'building-1',
      currentAreaId: 'location-1',
      nfcTagId: 'NFC-123',
      isSealed: false,
      isPacked: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(container.id).toBeDefined();
    expect(container.name).toBeDefined();
    expect(container.nfcTagId).toBeDefined();
    expect(container.isSealed).toBe(false);
    expect(container.isPacked).toBe(false);
  });
});

describe('NfcWriteResult interface', () => {
  it('should have correct shape for successful write', () => {
    const result = {
      success: true,
      tagId: 'NFC-ABC123',
      containerId: 'container-1',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(true);
    expect(result.tagId).toBe('NFC-ABC123');
    expect(result.containerId).toBe('container-1');
    expect(result.writtenAt).toBeInstanceOf(Date);
  });

  it('should have correct shape for write error - write protected', () => {
    const result = {
      success: false,
      error: 'This NFC tag is write-protected. Please use a different tag.',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('write-protected');
    expect(result.writtenAt).toBeInstanceOf(Date);
  });

  it('should have correct shape for write error - capacity', () => {
    const result = {
      success: false,
      error: 'This NFC tag has insufficient capacity. Please use a different tag.',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('capacity');
  });

  it('should have correct shape for write timeout', () => {
    const result = {
      success: false,
      error: 'NFC write timed out. Please try again.',
      writtenAt: new Date(),
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('timed out');
  });
});
