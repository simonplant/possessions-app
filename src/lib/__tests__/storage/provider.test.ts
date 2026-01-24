import { getStorageConfig, getStorageProvider, resetStorageProvider } from '../../storage/provider';

// Mock the storage implementations
jest.mock('../../storage/local', () => ({
  LocalStorageProvider: jest.fn().mockImplementation((config) => ({
    type: 'local',
    config,
    upload: jest.fn(),
    delete: jest.fn(),
    exists: jest.fn(),
    getUrl: jest.fn(),
  })),
}));

jest.mock('../../storage/gcs', () => ({
  GCSStorageProvider: jest.fn().mockImplementation((config) => ({
    type: 'gcs',
    config,
    upload: jest.fn(),
    delete: jest.fn(),
    exists: jest.fn(),
    getUrl: jest.fn(),
  })),
}));

describe('Storage Provider Factory', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    resetStorageProvider();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('getStorageConfig', () => {
    it('defaults to local provider', () => {
      delete process.env.STORAGE_PROVIDER;
      const config = getStorageConfig();
      expect(config.provider).toBe('local');
    });

    it('reads STORAGE_PROVIDER from environment', () => {
      process.env.STORAGE_PROVIDER = 'gcs';
      const config = getStorageConfig();
      expect(config.provider).toBe('gcs');
    });

    it('reads GCS configuration from environment', () => {
      process.env.GCS_BUCKET_NAME = 'my-bucket';
      process.env.GCP_PROJECT_ID = 'my-project';
      process.env.STORAGE_BASE_URL = 'https://cdn.example.com';

      const config = getStorageConfig();

      expect(config.gcsBucket).toBe('my-bucket');
      expect(config.gcsProjectId).toBe('my-project');
      expect(config.baseUrl).toBe('https://cdn.example.com');
    });

    it('uses default local storage path', () => {
      delete process.env.LOCAL_STORAGE_PATH;
      const config = getStorageConfig();
      expect(config.localBasePath).toBe('public/uploads');
    });

    it('reads custom local storage path from environment', () => {
      process.env.LOCAL_STORAGE_PATH = 'custom/uploads';
      const config = getStorageConfig();
      expect(config.localBasePath).toBe('custom/uploads');
    });
  });

  describe('getStorageProvider', () => {
    it('returns LocalStorageProvider when STORAGE_PROVIDER=local', async () => {
      process.env.STORAGE_PROVIDER = 'local';
      const provider = (await getStorageProvider()) as unknown as { type: string };
      expect(provider.type).toBe('local');
    });

    it('returns GCSStorageProvider when STORAGE_PROVIDER=gcs', async () => {
      process.env.STORAGE_PROVIDER = 'gcs';
      process.env.GCS_BUCKET_NAME = 'test-bucket';
      const provider = (await getStorageProvider()) as unknown as { type: string };
      expect(provider.type).toBe('gcs');
    });

    it('returns singleton instance', async () => {
      process.env.STORAGE_PROVIDER = 'local';
      const provider1 = await getStorageProvider();
      const provider2 = await getStorageProvider();
      expect(provider1).toBe(provider2);
    });

    it('passes correct config to LocalStorageProvider', async () => {
      process.env.STORAGE_PROVIDER = 'local';
      process.env.LOCAL_STORAGE_PATH = 'custom/path';
      process.env.STORAGE_BASE_URL = 'https://cdn.local';

      const { LocalStorageProvider } = await import('../../storage/local');
      await getStorageProvider();

      expect(LocalStorageProvider).toHaveBeenCalledWith({
        basePath: 'custom/path',
        baseUrl: 'https://cdn.local',
      });
    });

    it('passes correct config to GCSStorageProvider', async () => {
      process.env.STORAGE_PROVIDER = 'gcs';
      process.env.GCS_BUCKET_NAME = 'my-bucket';
      process.env.GCP_PROJECT_ID = 'my-project';
      process.env.STORAGE_BASE_URL = 'https://cdn.gcs';

      const { GCSStorageProvider } = await import('../../storage/gcs');
      await getStorageProvider();

      expect(GCSStorageProvider).toHaveBeenCalledWith({
        bucket: 'my-bucket',
        projectId: 'my-project',
        baseUrl: 'https://cdn.gcs',
      });
    });
  });

  describe('resetStorageProvider', () => {
    it('clears singleton so new instance is created', async () => {
      process.env.STORAGE_PROVIDER = 'local';
      const provider1 = await getStorageProvider();

      resetStorageProvider();

      const provider2 = await getStorageProvider();
      expect(provider1).not.toBe(provider2);
    });
  });
});
