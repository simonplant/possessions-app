import { GCSStorageProvider } from '../../storage/gcs';

// Mock @google-cloud/storage
const mockSave = jest.fn().mockResolvedValue(undefined);
const mockMakePublic = jest.fn().mockResolvedValue(undefined);
const mockDelete = jest.fn().mockResolvedValue(undefined);
const mockExists = jest.fn().mockResolvedValue([true]);
const mockGetSignedUrl = jest.fn().mockResolvedValue(['https://signed-url.example.com']);

const mockFile = jest.fn().mockReturnValue({
  save: mockSave,
  makePublic: mockMakePublic,
  delete: mockDelete,
  exists: mockExists,
  getSignedUrl: mockGetSignedUrl,
});

const mockBucket = jest.fn().mockReturnValue({
  file: mockFile,
});

jest.mock('@google-cloud/storage', () => ({
  Storage: jest.fn().mockImplementation(() => ({
    bucket: mockBucket,
  })),
}));

describe('GCSStorageProvider', () => {
  let provider: GCSStorageProvider;

  beforeEach(() => {
    provider = new GCSStorageProvider({
      bucket: 'test-bucket',
      projectId: 'test-project',
    });
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('uses default GCS public URL', () => {
      const url = provider.getUrl('test.jpg');
      expect(url).toBe('https://storage.googleapis.com/test-bucket/test.jpg');
    });

    it('uses custom baseUrl when provided', () => {
      const customProvider = new GCSStorageProvider({
        bucket: 'test-bucket',
        baseUrl: 'https://cdn.example.com',
      });
      const url = customProvider.getUrl('test.jpg');
      expect(url).toBe('https://cdn.example.com/test.jpg');
    });
  });

  describe('upload', () => {
    it('uploads file to GCS bucket with correct options', async () => {
      const buffer = Buffer.from('test image data');

      const result = await provider.upload('photo_123.jpg', buffer, {
        contentType: 'image/jpeg',
        public: true,
      });

      expect(mockBucket).toHaveBeenCalledWith('test-bucket');
      expect(mockFile).toHaveBeenCalledWith('photo_123.jpg');
      expect(mockSave).toHaveBeenCalledWith(buffer, {
        contentType: 'image/jpeg',
        metadata: {
          contentType: 'image/jpeg',
        },
        public: true,
      });
      expect(mockMakePublic).toHaveBeenCalled();
      expect(result.url).toBe('https://storage.googleapis.com/test-bucket/photo_123.jpg');
      expect(result.path).toBe('photo_123.jpg');
      expect(result.size).toBe(buffer.length);
    });

    it('includes custom metadata when provided', async () => {
      const buffer = Buffer.from('test');

      await provider.upload('photo.jpg', buffer, {
        contentType: 'image/jpeg',
        metadata: { customField: 'value' },
      });

      expect(mockSave).toHaveBeenCalledWith(
        buffer,
        expect.objectContaining({
          metadata: expect.objectContaining({
            customField: 'value',
          }),
        })
      );
    });

    it('makes file public by default', async () => {
      const buffer = Buffer.from('test');

      await provider.upload('photo.jpg', buffer, {
        contentType: 'image/jpeg',
      });

      expect(mockMakePublic).toHaveBeenCalled();
    });

    it('skips makePublic when public is false', async () => {
      const buffer = Buffer.from('test');

      await provider.upload('private.jpg', buffer, {
        contentType: 'image/jpeg',
        public: false,
      });

      expect(mockMakePublic).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('deletes file from GCS bucket', async () => {
      await provider.delete('photo_123.jpg');

      expect(mockFile).toHaveBeenCalledWith('photo_123.jpg');
      expect(mockDelete).toHaveBeenCalled();
    });

    it('ignores 404 errors', async () => {
      const error = { code: 404 };
      mockDelete.mockRejectedValueOnce(error);

      await expect(provider.delete('nonexistent.jpg')).resolves.not.toThrow();
    });

    it('throws non-404 errors', async () => {
      const error = new Error('Permission denied');
      mockDelete.mockRejectedValueOnce(error);

      await expect(provider.delete('protected.jpg')).rejects.toThrow('Permission denied');
    });
  });

  describe('exists', () => {
    it('returns true when file exists', async () => {
      const exists = await provider.exists('photo_123.jpg');
      expect(exists).toBe(true);
      expect(mockFile).toHaveBeenCalledWith('photo_123.jpg');
      expect(mockExists).toHaveBeenCalled();
    });

    it('returns false when file does not exist', async () => {
      mockExists.mockResolvedValueOnce([false]);

      const exists = await provider.exists('nonexistent.jpg');
      expect(exists).toBe(false);
    });
  });

  describe('getUrl', () => {
    it('generates correct public URL', () => {
      const url = provider.getUrl('photo_123.jpg');
      expect(url).toBe('https://storage.googleapis.com/test-bucket/photo_123.jpg');
    });

    it('handles paths starting with slash', () => {
      const url = provider.getUrl('/photo_123.jpg');
      expect(url).toBe('https://storage.googleapis.com/test-bucket/photo_123.jpg');
    });

    it('handles thumbnail paths with _thumb suffix', () => {
      const url = provider.getUrl('photo_123_thumb.jpg');
      expect(url).toBe('https://storage.googleapis.com/test-bucket/photo_123_thumb.jpg');
    });
  });

  describe('getSignedUrl', () => {
    it('generates signed URL with default expiration', async () => {
      const url = await provider.getSignedUrl('private.jpg');

      expect(mockFile).toHaveBeenCalledWith('private.jpg');
      expect(mockGetSignedUrl).toHaveBeenCalledWith({
        action: 'read',
        expires: expect.any(Number),
      });
      expect(url).toBe('https://signed-url.example.com');
    });

    it('uses custom expiration time', async () => {
      await provider.getSignedUrl('private.jpg', 120);

      const callArgs = mockGetSignedUrl.mock.calls[0][0];
      // 120 minutes from now
      const expectedExpires = Date.now() + 120 * 60 * 1000;
      expect(callArgs.expires).toBeGreaterThan(expectedExpires - 1000);
      expect(callArgs.expires).toBeLessThan(expectedExpires + 1000);
    });
  });
});
