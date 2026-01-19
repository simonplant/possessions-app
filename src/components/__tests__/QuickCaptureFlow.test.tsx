/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuickCaptureFlow } from '../QuickCaptureFlow';

// Mock next/navigation
const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock error-logger
jest.mock('@/lib/error-logger', () => ({
  logWarning: jest.fn(),
  logError: jest.fn(),
}));

// Mock capture-performance
jest.mock('@/lib/capture-performance', () => ({
  compressImage: jest.fn().mockResolvedValue({ data: 'compressed-data' }),
}));

// Mock local-db
jest.mock('@/lib/local-db', () => ({
  getLocalDB: jest.fn().mockReturnValue({
    pendingCaptures: {
      add: jest.fn().mockResolvedValue(1),
    },
  }),
}));

// Helper to create a mock FileList
function createMockFileList(files: File[]): FileList {
  const fileList = {
    length: files.length,
    item: (index: number) => files[index] || null,
    [Symbol.iterator]: function* () {
      for (const file of files) {
        yield file;
      }
    },
  };
  for (let i = 0; i < files.length; i++) {
    (fileList as unknown as Record<number, File>)[i] = files[i];
  }
  return fileList as unknown as FileList;
}

describe('QuickCaptureFlow', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onSuccess: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: true,
    });
    // Mock performance.now
    jest.spyOn(performance, 'now').mockReturnValue(0);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    render(<QuickCaptureFlow {...defaultProps} isOpen={false} />);
    expect(screen.queryByText(/quick capture/i)).not.toBeInTheDocument();
  });

  it('renders camera state when opened', () => {
    render(<QuickCaptureFlow {...defaultProps} />);
    expect(screen.getByText('Quick Capture')).toBeInTheDocument();
    expect(screen.getByText('Take a photo to add an item')).toBeInTheDocument();
  });

  it('has a close button', () => {
    render(<QuickCaptureFlow {...defaultProps} />);
    const closeButton = screen.getByRole('button', { name: /close/i });
    expect(closeButton).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    const onClose = jest.fn();
    render(<QuickCaptureFlow {...defaultProps} onClose={onClose} />);

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has an Open Camera button', () => {
    render(<QuickCaptureFlow {...defaultProps} />);
    const cameraButton = screen.getByRole('button', { name: /open camera/i });
    expect(cameraButton).toBeInTheDocument();
  });

  it('accepts image files via file input', () => {
    render(<QuickCaptureFlow {...defaultProps} />);
    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic');
    expect(fileInput).toHaveAttribute('capture', 'environment');
  });

  it('processes image and progresses to confirm state after file selection', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            {
              name: 'Test Item',
              category: 'Electronics',
              estimatedValue: 100,
              confidence: 0.9,
            },
          ],
        }),
    });

    render(<QuickCaptureFlow {...defaultProps} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    // Create a mock file
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    const mockFileList = createMockFileList([file]);

    // Simulate file reading
    const mockReader = {
      readAsDataURL: jest.fn(),
      onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      result: 'data:image/jpeg;base64,testdata',
    };
    jest.spyOn(global, 'FileReader').mockImplementation(() => mockReader as unknown as FileReader);

    // Trigger file selection
    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: mockFileList,
        writable: false,
      });
      fireEvent.change(fileInput);
    });

    // Simulate file read completion
    await act(async () => {
      if (mockReader.onload) {
        mockReader.onload({ target: { result: mockReader.result } } as ProgressEvent<FileReader>);
      }
    });

    // The flow progresses to confirm state showing detected item
    await waitFor(() => {
      expect(screen.getByText('Test Item')).toBeInTheDocument();
    });
  });

  it('queues capture when offline', async () => {
    // Set offline
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(<QuickCaptureFlow {...defaultProps} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    // Create a mock file
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    const mockFileList = createMockFileList([file]);

    // Simulate file reading
    const mockReader = {
      readAsDataURL: jest.fn(),
      onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      result: 'data:image/jpeg;base64,testdata',
    };
    jest.spyOn(global, 'FileReader').mockImplementation(() => mockReader as unknown as FileReader);

    // Trigger file selection
    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: mockFileList,
        writable: false,
      });
      fireEvent.change(fileInput);
    });

    // Simulate file read completion
    await act(async () => {
      if (mockReader.onload) {
        mockReader.onload({ target: { result: mockReader.result } } as ProgressEvent<FileReader>);
      }
    });

    await waitFor(() => {
      expect(screen.getByText(/saved offline/i)).toBeInTheDocument();
    });
  });

  it('closes when no file is selected', async () => {
    const onClose = jest.fn();
    render(<QuickCaptureFlow {...defaultProps} onClose={onClose} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    // Trigger empty file selection (user cancelled)
    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: createMockFileList([]),
        writable: false,
      });
      fireEvent.change(fileInput);
    });

    expect(onClose).toHaveBeenCalled();
  });
});

describe('QuickCaptureFlow Confirmation', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    onSuccess: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: true,
    });
    jest.spyOn(performance, 'now').mockReturnValue(0);
  });

  // Helper to create a mock FileList
  function createMockFileList(files: File[]): FileList {
    const fileList = {
      length: files.length,
      item: (index: number) => files[index] || null,
      [Symbol.iterator]: function* () {
        for (const file of files) {
          yield file;
        }
      },
    };
    for (let i = 0; i < files.length; i++) {
      (fileList as unknown as Record<number, File>)[i] = files[i];
    }
    return fileList as unknown as FileList;
  }

  it('shows confirm and edit buttons after AI analysis', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            {
              name: 'Test Item',
              category: 'Electronics',
              estimatedValue: 100,
              confidence: 0.9,
            },
          ],
        }),
    });

    render(<QuickCaptureFlow {...defaultProps} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    const mockFileList = createMockFileList([file]);

    const mockReader = {
      readAsDataURL: jest.fn(),
      onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      result: 'data:image/jpeg;base64,testdata',
    };
    jest.spyOn(global, 'FileReader').mockImplementation(() => mockReader as unknown as FileReader);

    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: mockFileList,
        writable: false,
      });
      fireEvent.change(fileInput);
    });

    await act(async () => {
      if (mockReader.onload) {
        mockReader.onload({ target: { result: mockReader.result } } as ProgressEvent<FileReader>);
      }
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
    });
  });
});

describe('QuickCaptureFlow Success State', () => {
  // Helper to create a mock FileList
  function createMockFileList(files: File[]): FileList {
    const fileList = {
      length: files.length,
      item: (index: number) => files[index] || null,
      [Symbol.iterator]: function* () {
        for (const file of files) {
          yield file;
        }
      },
    };
    for (let i = 0; i < files.length; i++) {
      (fileList as unknown as Record<number, File>)[i] = files[i];
    }
    return fileList as unknown as FileList;
  }

  it('shows Add Another button for batch mode after success', async () => {
    // Mock blob fetch
    global.fetch = jest.fn().mockImplementation((url) => {
      if (typeof url === 'string' && url.startsWith('data:')) {
        return Promise.resolve({
          blob: () => Promise.resolve(new Blob(['test'], { type: 'image/jpeg' })),
        });
      }
      if (url === '/api/vision/analyze-sync') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [{ name: 'Test Item', category: 'Test', confidence: 0.9 }],
            }),
        });
      }
      if (url === '/api/upload') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { url: 'https://example.com/image.jpg' } }),
        });
      }
      if (url === '/api/items') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { id: 'item-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    const onSuccess = jest.fn();
    render(<QuickCaptureFlow isOpen={true} onClose={jest.fn()} onSuccess={onSuccess} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    const mockFileList = createMockFileList([file]);

    const mockReader = {
      readAsDataURL: jest.fn(),
      onload: null as ((event: ProgressEvent<FileReader>) => void) | null,
      result: 'data:image/jpeg;base64,testdata',
    };
    jest.spyOn(global, 'FileReader').mockImplementation(() => mockReader as unknown as FileReader);
    jest.spyOn(performance, 'now').mockReturnValue(0);

    await act(async () => {
      Object.defineProperty(fileInput, 'files', {
        value: mockFileList,
        writable: false,
      });
      fireEvent.change(fileInput);
    });

    await act(async () => {
      if (mockReader.onload) {
        mockReader.onload({ target: { result: mockReader.result } } as ProgressEvent<FileReader>);
      }
    });

    // Wait for confirm state
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument();
    });

    // Click confirm
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm/i }));
    });

    // Wait for success state and Add Another button
    await waitFor(
      () => {
        expect(screen.getByText(/item added/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /add another/i })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  });
});
