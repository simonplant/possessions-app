import { LocalStorageProvider } from '../../storage/local';

// Mock fs/promises
jest.mock('fs/promises', () => ({
  writeFile: jest.fn().mockResolvedValue(undefined),
  unlink: jest.fn().mockResolvedValue(undefined),
  access: jest.fn().mockResolvedValue(undefined),
  mkdir: jest.fn().mockResolvedValue(undefined),
}));

describe('LocalStorageProvider', () => {
  let provider: LocalStorageProvider;

  beforeEach(() => {
    provider = new LocalStorageProvider({
      basePath: 'public/uploads',
    });
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('uses default baseUrl of /uploads', () => {
      const url = provider.getUrl('test.jpg');
      expect(url).toBe('/uploads/test.jpg');
    });

    it('uses custom baseUrl when provided', () => {
      const customProvider = new LocalStorageProvider({
        basePath: 'public/uploads',
        baseUrl: 'https://cdn.example.com',
      });
      const url = customProvider.getUrl('test.jpg');
      expect(url).toBe('https://cdn.example.com/test.jpg');
    });
  });

  describe('upload', () => {
    it('creates directory and writes file', async () => {
      const { writeFile, mkdir } = await import('fs/promises');
      const buffer = Buffer.from('test image data');

      const result = await provider.upload('photo_123.jpg', buffer, {
        contentType: 'image/jpeg',
        public: true,
      });

      expect(mkdir).toHaveBeenCalled();
      expect(writeFile).toHaveBeenCalled();
      expect(result.url).toBe('/uploads/photo_123.jpg');
      expect(result.path).toBe('photo_123.jpg');
      expect(result.size).toBe(buffer.length);
    });

    it('handles nested paths', async () => {
      const { mkdir } = await import('fs/promises');
      const buffer = Buffer.from('test');

      await provider.upload('users/123/photo.jpg', buffer, {
        contentType: 'image/jpeg',
      });

      expect(mkdir).toHaveBeenCalledWith(expect.stringContaining('users/123'), {
        recursive: true,
      });
    });
  });

  describe('delete', () => {
    it('removes file from filesystem', async () => {
      const { unlink } = await import('fs/promises');

      await provider.delete('photo_123.jpg');

      expect(unlink).toHaveBeenCalledWith(expect.stringContaining('photo_123.jpg'));
    });

    it('ignores ENOENT errors', async () => {
      const fs = await import('fs/promises');
      const unlink = fs.unlink as jest.Mock;
      const error = new Error('File not found') as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      unlink.mockRejectedValueOnce(error);

      await expect(provider.delete('nonexistent.jpg')).resolves.not.toThrow();
    });

    it('throws non-ENOENT errors', async () => {
      const fs = await import('fs/promises');
      const unlink = fs.unlink as jest.Mock;
      const error = new Error('Permission denied') as NodeJS.ErrnoException;
      error.code = 'EACCES';
      unlink.mockRejectedValueOnce(error);

      await expect(provider.delete('protected.jpg')).rejects.toThrow('Permission denied');
    });
  });

  describe('exists', () => {
    it('returns true when file exists', async () => {
      const exists = await provider.exists('photo_123.jpg');
      expect(exists).toBe(true);
    });

    it('returns false when file does not exist', async () => {
      const fs = await import('fs/promises');
      const access = fs.access as jest.Mock;
      access.mockRejectedValueOnce(new Error('File not found'));

      const exists = await provider.exists('nonexistent.jpg');
      expect(exists).toBe(false);
    });
  });

  describe('getUrl', () => {
    it('generates correct URL for file', () => {
      const url = provider.getUrl('photo_123.jpg');
      expect(url).toBe('/uploads/photo_123.jpg');
    });

    it('handles paths starting with slash', () => {
      const url = provider.getUrl('/photo_123.jpg');
      expect(url).toBe('/uploads/photo_123.jpg');
    });

    it('handles thumbnail paths with _thumb suffix', () => {
      const url = provider.getUrl('photo_123_thumb.jpg');
      expect(url).toBe('/uploads/photo_123_thumb.jpg');
    });
  });
});
