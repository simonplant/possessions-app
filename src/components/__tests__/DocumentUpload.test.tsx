/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DocumentUpload } from '../DocumentUpload';

// Mock the fetch API
global.fetch = jest.fn();

describe('DocumentUpload', () => {
  const mockItemId = 'item-123';

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockReset();
  });

  describe('Initial state', () => {
    it('renders upload area', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.getByText('Upload Document')).toBeInTheDocument();
    });

    it('shows accepted file types', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.getByText(/JPEG, PNG, WebP, or PDF/i)).toBeInTheDocument();
    });

    it('shows max file size', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.getByText(/max 10MB/i)).toBeInTheDocument();
    });

    it('shows take photo button', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.getByRole('button', { name: /take photo/i })).toBeInTheDocument();
    });

    it('shows choose file button', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.getByRole('button', { name: /choose file/i })).toBeInTheDocument();
    });

    it('shows cancel button when onCancel is provided', () => {
      const handleCancel = jest.fn();
      render(<DocumentUpload itemId={mockItemId} onCancel={handleCancel} />);
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    it('does not show cancel button when onCancel is not provided', () => {
      render(<DocumentUpload itemId={mockItemId} />);
      expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    });
  });

  describe('File selection', () => {
    it('shows preview after selecting an image file', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;

      Object.defineProperty(input, 'files', {
        value: [file],
      });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByText('receipt.jpg')).toBeInTheDocument();
      });
    });

    it('shows error for files exceeding max size', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      // Create a file larger than 10MB
      const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.jpg', {
        type: 'image/jpeg',
      });
      Object.defineProperty(largeFile, 'size', { value: 11 * 1024 * 1024 });

      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [largeFile] });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByText(/file too large/i)).toBeInTheDocument();
      });
    });

    it('shows error for invalid file types', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const invalidFile = new File(['test'], 'document.txt', { type: 'text/plain' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [invalidFile] });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByText(/invalid file type/i)).toBeInTheDocument();
      });
    });
  });

  describe('Document type selection', () => {
    it('shows document type dropdown after file selection', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByLabelText(/document type/i)).toBeInTheDocument();
      });
    });

    it('shows description field after file selection', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByLabelText(/description/i)).toBeInTheDocument();
      });
    });
  });

  describe('Upload functionality', () => {
    it('shows upload button after file selection', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });

      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upload/i })).toBeInTheDocument();
      });
    });

    it('calls API on upload and invokes callback', async () => {
      const handleComplete = jest.fn();
      const mockResponse = {
        data: {
          id: 'doc-123',
          fileUrl: '/uploads/documents/test.jpg',
          documentType: 'receipt',
          mimeType: 'image/jpeg',
          fileSize: 1024,
        },
      };

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      render(<DocumentUpload itemId={mockItemId} onUploadComplete={handleComplete} />);

      // Select file
      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      // Click upload
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upload/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /upload/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          `/api/items/${mockItemId}/documents`,
          expect.objectContaining({
            method: 'POST',
          })
        );
        expect(handleComplete).toHaveBeenCalledWith(mockResponse.data);
      });
    });

    it('shows loading state during upload', async () => {
      (global.fetch as jest.Mock).mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 100))
      );

      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upload/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /upload/i }));

      await waitFor(() => {
        expect(screen.getByText(/uploading/i)).toBeInTheDocument();
      });
    });

    it('shows error message on upload failure', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Upload failed' }),
      });

      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upload/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /upload/i }));

      await waitFor(() => {
        expect(screen.getByText(/upload failed/i)).toBeInTheDocument();
      });
    });
  });

  describe('Change file', () => {
    it('shows change button after file selection', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /change/i })).toBeInTheDocument();
      });
    });

    it('clears selected file when change button is clicked', async () => {
      render(<DocumentUpload itemId={mockItemId} />);

      const file = new File(['test'], 'receipt.jpg', { type: 'image/jpeg' });
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      await waitFor(() => {
        expect(screen.getByText('receipt.jpg')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /change/i }));

      await waitFor(() => {
        expect(screen.queryByText('receipt.jpg')).not.toBeInTheDocument();
        expect(screen.getByText('Upload Document')).toBeInTheDocument();
      });
    });
  });
});
