/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuickAddFlow } from '../QuickAddFlow';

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

describe('QuickAddFlow', () => {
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
    render(<QuickAddFlow {...defaultProps} isOpen={false} />);
    expect(screen.queryByText(/quick add/i)).not.toBeInTheDocument();
  });

  it('renders camera state when opened', () => {
    render(<QuickAddFlow {...defaultProps} />);
    expect(screen.getByText('Quick Add')).toBeInTheDocument();
    expect(screen.getByText('Snap a photo to add an item fast')).toBeInTheDocument();
  });

  it('has a close button', () => {
    render(<QuickAddFlow {...defaultProps} />);
    const closeButton = screen.getByRole('button', { name: /close/i });
    expect(closeButton).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    const onClose = jest.fn();
    render(<QuickAddFlow {...defaultProps} onClose={onClose} />);

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has an Open Camera button', () => {
    render(<QuickAddFlow {...defaultProps} />);
    const cameraButton = screen.getByRole('button', { name: /open camera/i });
    expect(cameraButton).toBeInTheDocument();
  });

  it('accepts image files via file input', () => {
    render(<QuickAddFlow {...defaultProps} />);
    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic');
    expect(fileInput).toHaveAttribute('capture', 'environment');
  });

  it('shows name input after photo capture', async () => {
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

    render(<QuickAddFlow {...defaultProps} />);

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

    // Should show name input form
    await waitFor(() => {
      expect(screen.getByText('What is this item?')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument();
    });
  });

  it('shows AI suggested name when available', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            {
              name: 'AI Suggested Name',
              category: 'Electronics',
            },
          ],
        }),
    });

    render(<QuickAddFlow {...defaultProps} />);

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

    // Should show AI suggestion
    await waitFor(() => {
      expect(screen.getByText(/ai suggests:/i)).toBeInTheDocument();
      expect(screen.getByText(/ai suggested name/i)).toBeInTheDocument();
    });
  });

  it('queues capture when offline', async () => {
    // Set offline
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(<QuickAddFlow {...defaultProps} />);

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
    render(<QuickAddFlow {...defaultProps} onClose={onClose} />);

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

describe('QuickAddFlow Saving', () => {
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

  it('saves as DRAFT state and shows success with Complete Later option', async () => {
    // Mock all fetch calls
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
          json: () => Promise.resolve({ data: { id: 'draft-item-123' } }),
        });
      }
      if (url === '/api/vision/analyze') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { jobId: 'job-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    const onSuccess = jest.fn();
    render(<QuickAddFlow {...defaultProps} onSuccess={onSuccess} />);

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

    // Wait for name input state
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument();
    });

    // Click Save Draft
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save draft/i }));
    });

    // Wait for success state with Complete Later button
    await waitFor(
      () => {
        expect(screen.getByText(/saved as draft/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /add another/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /complete later/i })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Verify the item was created as DRAFT
    expect(global.fetch).toHaveBeenCalledWith('/api/items', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"state":"DRAFT"'),
    }));
  });

  it('navigates to drafts page when Complete Later is clicked', async () => {
    global.fetch = jest.fn().mockImplementation((url) => {
      if (typeof url === 'string' && url.startsWith('data:')) {
        return Promise.resolve({
          blob: () => Promise.resolve(new Blob(['test'], { type: 'image/jpeg' })),
        });
      }
      if (url === '/api/vision/analyze-sync') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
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
          json: () => Promise.resolve({ data: { id: 'draft-item-123' } }),
        });
      }
      if (url === '/api/vision/analyze') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { jobId: 'job-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    const onClose = jest.fn();
    render(<QuickAddFlow {...defaultProps} onClose={onClose} />);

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
      expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save draft/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /complete later/i })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /complete later/i }));
    });

    expect(mockPush).toHaveBeenCalledWith('/drafts');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('QuickAddFlow Batch Mode', () => {
  it('allows adding another item after success', async () => {
    global.fetch = jest.fn().mockImplementation((url) => {
      if (typeof url === 'string' && url.startsWith('data:')) {
        return Promise.resolve({
          blob: () => Promise.resolve(new Blob(['test'], { type: 'image/jpeg' })),
        });
      }
      if (url === '/api/vision/analyze-sync') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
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
          json: () => Promise.resolve({ data: { id: 'draft-item-123' } }),
        });
      }
      if (url === '/api/vision/analyze') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: { jobId: 'job-123' } }),
        });
      }
      return Promise.reject(new Error('Unknown URL'));
    });

    render(<QuickAddFlow isOpen={true} onClose={jest.fn()} onSuccess={jest.fn()} />);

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

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /save draft/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add another/i })).toBeInTheDocument();
    });

    // Click Add Another
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /add another/i }));
    });

    // Should reset to camera state
    await waitFor(() => {
      expect(screen.getByText('Quick Add')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /open camera/i })).toBeInTheDocument();
    });
  });
});
