/**
 * Photo Service Unit Tests
 */

import {
  PhotoService,
  PhotoValidationError,
  getPhotoService,
  resetPhotoService,
  type PhotoStorageConfig,
} from '@/services/photo';

describe('PhotoService', () => {
  let photoService: PhotoService;

  beforeEach(() => {
    resetPhotoService();
    photoService = new PhotoService();
  });

  afterEach(() => {
    resetPhotoService();
  });

  describe('Configuration', () => {
    it('should use default configuration when no config provided', () => {
      const config = photoService.getConfig();

      expect(config.provider).toBe('local');
      expect(config.basePath).toBe('public/uploads');
      expect(config.maxSizeBytes).toBe(10 * 1024 * 1024); // 10MB
      expect(config.thumbnailWidth).toBe(300);
      expect(config.thumbnailHeight).toBe(300);
    });

    it('should merge custom configuration with defaults', () => {
      const customConfig: Partial<PhotoStorageConfig> = {
        provider: 's3',
        bucketName: 'my-bucket',
        maxSizeBytes: 5 * 1024 * 1024,
      };
      const customService = new PhotoService(customConfig);
      const config = customService.getConfig();

      expect(config.provider).toBe('s3');
      expect(config.bucketName).toBe('my-bucket');
      expect(config.maxSizeBytes).toBe(5 * 1024 * 1024);
      // Defaults preserved
      expect(config.thumbnailWidth).toBe(300);
    });

    it('should return allowed mime types in config', () => {
      const config = photoService.getConfig();

      expect(config.allowedMimeTypes).toContain('image/jpeg');
      expect(config.allowedMimeTypes).toContain('image/png');
      expect(config.allowedMimeTypes).toContain('image/webp');
      expect(config.allowedMimeTypes).toContain('image/heic');
    });
  });

  describe('Image Validation', () => {
    it('should accept valid image types', () => {
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

      validTypes.forEach((type) => {
        expect(() => {
          photoService.validateImage(type, 1024);
        }).not.toThrow();
      });
    });

    it('should reject invalid file types', () => {
      expect(() => {
        photoService.validateImage('application/pdf', 1024);
      }).toThrow(PhotoValidationError);

      try {
        photoService.validateImage('application/pdf', 1024);
      } catch (error) {
        expect(error).toBeInstanceOf(PhotoValidationError);
        const validationError = error as PhotoValidationError;
        expect(validationError.code).toBe('INVALID_FILE_TYPE');
        expect(validationError.allowedTypes).toBeDefined();
      }
    });

    it('should reject oversized files', () => {
      const oversizedSize = 15 * 1024 * 1024; // 15MB

      expect(() => {
        photoService.validateImage('image/jpeg', oversizedSize);
      }).toThrow(PhotoValidationError);

      try {
        photoService.validateImage('image/jpeg', oversizedSize);
      } catch (error) {
        expect(error).toBeInstanceOf(PhotoValidationError);
        const validationError = error as PhotoValidationError;
        expect(validationError.code).toBe('FILE_TOO_LARGE');
        expect(validationError.maxSize).toBe(10 * 1024 * 1024);
      }
    });

    it('should accept files at exactly max size', () => {
      const maxSize = 10 * 1024 * 1024;

      expect(() => {
        photoService.validateImage('image/jpeg', maxSize);
      }).not.toThrow();
    });

    it('should accept files just under max size', () => {
      const justUnder = 10 * 1024 * 1024 - 1;

      expect(() => {
        photoService.validateImage('image/jpeg', justUnder);
      }).not.toThrow();
    });

    it('should reject files just over max size', () => {
      const justOver = 10 * 1024 * 1024 + 1;

      expect(() => {
        photoService.validateImage('image/jpeg', justOver);
      }).toThrow(PhotoValidationError);
    });

    it('should include allowed types in error message', () => {
      try {
        photoService.validateImage('video/mp4', 1024);
      } catch (error) {
        expect((error as Error).message).toContain('image/jpeg');
        expect((error as Error).message).toContain('image/png');
      }
    });
  });

  describe('Photo ID Generation', () => {
    it('should generate unique photo IDs', () => {
      const id1 = photoService.generatePhotoId();
      const id2 = photoService.generatePhotoId();

      expect(id1).not.toBe(id2);
    });

    it('should generate IDs with photo_ prefix', () => {
      const id = photoService.generatePhotoId();

      expect(id.startsWith('photo_')).toBe(true);
    });

    it('should generate IDs with timestamp component', () => {
      const beforeTimestamp = Date.now();
      const id = photoService.generatePhotoId();
      const afterTimestamp = Date.now();

      // Extract timestamp from ID (format: photo_<timestamp>_<uuid>)
      const parts = id.split('_');
      const timestamp = parseInt(parts[1], 10);

      expect(timestamp).toBeGreaterThanOrEqual(beforeTimestamp);
      expect(timestamp).toBeLessThanOrEqual(afterTimestamp);
    });

    it('should generate IDs with consistent format', () => {
      const id = photoService.generatePhotoId();
      const parts = id.split('_');

      expect(parts.length).toBe(3);
      expect(parts[0]).toBe('photo');
      expect(parseInt(parts[1], 10)).not.toBeNaN();
      expect(parts[2].length).toBe(8); // UUID prefix length
    });
  });

  describe('URL Generation', () => {
    it('should generate original and thumbnail URLs', () => {
      const urls = photoService.generateUrls('photo_123_abc', 'jpg');

      expect(urls.originalUrl).toBe('/uploads/photo_123_abc.jpg');
      expect(urls.thumbnailUrl).toBe('/uploads/photo_123_abc_thumb.jpg');
    });

    it('should handle different file extensions', () => {
      const jpgUrls = photoService.generateUrls('photo_1', 'jpg');
      const pngUrls = photoService.generateUrls('photo_2', 'png');
      const webpUrls = photoService.generateUrls('photo_3', 'webp');

      expect(jpgUrls.originalUrl).toContain('.jpg');
      expect(pngUrls.originalUrl).toContain('.png');
      expect(webpUrls.originalUrl).toContain('.webp');
    });

    it('should use CDN base URL when configured', () => {
      const cdnService = new PhotoService({
        cdnBaseUrl: 'https://cdn.example.com',
      });
      const urls = cdnService.generateUrls('photo_123', 'jpg');

      expect(urls.originalUrl).toBe('https://cdn.example.com/uploads/photo_123.jpg');
      expect(urls.thumbnailUrl).toBe('https://cdn.example.com/uploads/photo_123_thumb.jpg');
    });

    it('should use bucket name for S3 provider', () => {
      const s3Service = new PhotoService({
        provider: 's3',
        bucketName: 'my-photos',
      });
      const urls = s3Service.generateUrls('photo_123', 'jpg');

      expect(urls.originalUrl).toBe('/my-photos/photo_123.jpg');
      expect(urls.thumbnailUrl).toBe('/my-photos/photo_123_thumb.jpg');
    });
  });

  describe('Extension from MIME Type', () => {
    it('should return correct extension for JPEG', () => {
      expect(photoService.getExtensionFromMimeType('image/jpeg')).toBe('jpg');
      expect(photoService.getExtensionFromMimeType('image/jpg')).toBe('jpg');
    });

    it('should return correct extension for PNG', () => {
      expect(photoService.getExtensionFromMimeType('image/png')).toBe('png');
    });

    it('should return correct extension for WebP', () => {
      expect(photoService.getExtensionFromMimeType('image/webp')).toBe('webp');
    });

    it('should return correct extension for HEIC', () => {
      expect(photoService.getExtensionFromMimeType('image/heic')).toBe('heic');
    });

    it('should return correct extension for GIF', () => {
      expect(photoService.getExtensionFromMimeType('image/gif')).toBe('gif');
    });

    it('should default to jpg for unknown types', () => {
      expect(photoService.getExtensionFromMimeType('image/unknown')).toBe('jpg');
    });
  });

  describe('Pending Upload Creation', () => {
    it('should create pending upload with all fields', () => {
      const pending = photoService.createPendingUpload(
        'user-123',
        'base64data',
        'image/jpeg',
        'item-456'
      );

      expect(pending.userId).toBe('user-123');
      expect(pending.imageData).toBe('base64data');
      expect(pending.mimeType).toBe('image/jpeg');
      expect(pending.itemId).toBe('item-456');
      expect(pending.status).toBe('pending');
      expect(pending.retryCount).toBe(0);
      expect(pending.createdAt).toBeInstanceOf(Date);
      expect(pending.photoId).toMatch(/^photo_/);
    });

    it('should create pending upload without itemId', () => {
      const pending = photoService.createPendingUpload(
        'user-123',
        'base64data',
        'image/png'
      );

      expect(pending.itemId).toBeUndefined();
    });

    it('should generate unique photoIds for each pending upload', () => {
      const pending1 = photoService.createPendingUpload('user-1', 'data1', 'image/jpeg');
      const pending2 = photoService.createPendingUpload('user-1', 'data2', 'image/jpeg');

      expect(pending1.photoId).not.toBe(pending2.photoId);
    });
  });

  describe('Retry Logic', () => {
    it('should calculate exponential backoff delay', () => {
      const delay0 = photoService.calculateRetryDelay(0);
      const delay1 = photoService.calculateRetryDelay(1);
      const delay2 = photoService.calculateRetryDelay(2);
      const delay3 = photoService.calculateRetryDelay(3);

      // Base delay is 1000ms, exponential growth
      // With ±20% jitter, check approximate ranges
      expect(delay0).toBeGreaterThanOrEqual(800);
      expect(delay0).toBeLessThanOrEqual(1200);

      expect(delay1).toBeGreaterThanOrEqual(1600);
      expect(delay1).toBeLessThanOrEqual(2400);

      expect(delay2).toBeGreaterThanOrEqual(3200);
      expect(delay2).toBeLessThanOrEqual(4800);

      // Verify exponential growth
      expect(delay1).toBeGreaterThan(delay0);
      expect(delay2).toBeGreaterThan(delay1);
      expect(delay3).toBeGreaterThan(delay2);
    });

    it('should cap delay at maximum (5 minutes)', () => {
      const maxRetries = 20; // Would be > 5 minutes without cap
      const delay = photoService.calculateRetryDelay(maxRetries);

      // Max delay is 5 minutes (300000ms) with ±20% jitter
      expect(delay).toBeLessThanOrEqual(360000); // 300000 * 1.2
    });

    it('should determine if retry is allowed', () => {
      expect(photoService.shouldRetry(0)).toBe(true);
      expect(photoService.shouldRetry(1)).toBe(true);
      expect(photoService.shouldRetry(4)).toBe(true);
      expect(photoService.shouldRetry(5)).toBe(false);
      expect(photoService.shouldRetry(10)).toBe(false);
    });

    it('should respect custom max retries', () => {
      expect(photoService.shouldRetry(2, 3)).toBe(true);
      expect(photoService.shouldRetry(3, 3)).toBe(false);
      expect(photoService.shouldRetry(0, 1)).toBe(true);
      expect(photoService.shouldRetry(1, 1)).toBe(false);
    });
  });

  describe('Base64 Size Calculation', () => {
    it('should calculate size from base64 data', () => {
      // 3 bytes = 4 base64 chars
      const threeBytes = btoa('ABC'); // 'QUJD'
      const size = photoService.calculateBase64Size(threeBytes);

      expect(size).toBe(3);
    });

    it('should handle data URL format', () => {
      const dataUrl = `data:image/jpeg;base64,${btoa('Hello World')}`;
      const size = photoService.calculateBase64Size(dataUrl);

      expect(size).toBe(11); // 'Hello World'.length
    });

    it('should handle padding correctly', () => {
      // 'A' = 1 byte, base64 = 'QQ==' (2 padding chars)
      const oneByteB64 = btoa('A');
      const sizeOne = photoService.calculateBase64Size(oneByteB64);
      expect(sizeOne).toBe(1);

      // 'AB' = 2 bytes, base64 = 'QUI=' (1 padding char)
      const twoBytesB64 = btoa('AB');
      const sizeTwo = photoService.calculateBase64Size(twoBytesB64);
      expect(sizeTwo).toBe(2);
    });
  });

  describe('Data URL Parsing', () => {
    it('should parse valid data URL', () => {
      const dataUrl = 'data:image/jpeg;base64,SGVsbG8gV29ybGQ=';
      const result = photoService.parseDataUrl(dataUrl);

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('image/jpeg');
      expect(result!.base64Data).toBe('SGVsbG8gV29ybGQ=');
    });

    it('should parse PNG data URL', () => {
      const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
      const result = photoService.parseDataUrl(dataUrl);

      expect(result).not.toBeNull();
      expect(result!.mimeType).toBe('image/png');
    });

    it('should return null for invalid data URL', () => {
      expect(photoService.parseDataUrl('not-a-data-url')).toBeNull();
      expect(photoService.parseDataUrl('data:image/jpeg')).toBeNull();
      expect(photoService.parseDataUrl('https://example.com/image.jpg')).toBeNull();
    });

    it('should return null for empty base64 data', () => {
      const dataUrl = 'data:image/jpeg;base64,';
      const result = photoService.parseDataUrl(dataUrl);

      // Empty base64 is not a valid image - require at least some data
      expect(result).toBeNull();
    });
  });

  describe('Singleton Pattern', () => {
    it('should return same instance from getPhotoService', () => {
      resetPhotoService();
      const instance1 = getPhotoService();
      const instance2 = getPhotoService();

      expect(instance1).toBe(instance2);
    });

    it('should create new instance with config', () => {
      resetPhotoService();
      const instance1 = getPhotoService({ maxSizeBytes: 5 * 1024 * 1024 });
      const config = instance1.getConfig();

      expect(config.maxSizeBytes).toBe(5 * 1024 * 1024);
    });

    it('should reset singleton correctly', () => {
      const instance1 = getPhotoService();
      resetPhotoService();
      const instance2 = getPhotoService();

      expect(instance1).not.toBe(instance2);
    });
  });

  describe('PhotoValidationError', () => {
    it('should have correct error properties', () => {
      const error = new PhotoValidationError(
        'Test error',
        'TEST_CODE',
        ['image/jpeg', 'image/png'],
        1024
      );

      expect(error.name).toBe('PhotoValidationError');
      expect(error.message).toBe('Test error');
      expect(error.code).toBe('TEST_CODE');
      expect(error.allowedTypes).toEqual(['image/jpeg', 'image/png']);
      expect(error.maxSize).toBe(1024);
    });

    it('should be instanceof Error', () => {
      const error = new PhotoValidationError('Test', 'TEST');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(PhotoValidationError);
    });
  });
});
