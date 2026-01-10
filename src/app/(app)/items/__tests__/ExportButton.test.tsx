/**
 * @jest-environment jsdom
 */

/**
 * ExportButton Component Tests
 * K1-001: CSV export - Full inventory export
 */

import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { ExportButton } from '../ExportButton';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock URL.createObjectURL and revokeObjectURL
const mockCreateObjectURL = jest.fn(() => 'blob:mock-url');
const mockRevokeObjectURL = jest.fn();
Object.defineProperty(URL, 'createObjectURL', { value: mockCreateObjectURL });
Object.defineProperty(URL, 'revokeObjectURL', { value: mockRevokeObjectURL });

describe('ExportButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Default mock for HEAD request (item count)
    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '50' : null),
          },
        });
      }
      // Default mock for GET request (export)
      return Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob(['test,data'], { type: 'text/csv' })),
      });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders export button', async () => {
    await act(async () => {
      render(<ExportButton />);
    });

    expect(screen.getByRole('button', { name: /export/i })).toBeInTheDocument();
  });

  it('has accessible aria-label', async () => {
    await act(async () => {
      render(<ExportButton />);
    });

    expect(screen.getByLabelText('Export inventory')).toBeInTheDocument();
  });

  it('has minimum 44px touch target', async () => {
    await act(async () => {
      render(<ExportButton />);
    });

    const button = screen.getByRole('button', { name: /export/i });
    expect(button).toHaveClass('min-h-[44px]');
  });

  it('fetches item count on mount', async () => {
    await act(async () => {
      render(<ExportButton />);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/export', { method: 'HEAD' });
    });
  });

  it('shows dropdown menu when clicked', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    await act(async () => {
      render(<ExportButton />);
    });

    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    // Radix UI renders menu items in a portal
    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    expect(screen.getByRole('menuitem', { name: /csv/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /json/i })).toBeInTheDocument();
  });

  it('initiates CSV export on menu item click', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    await act(async () => {
      render(<ExportButton />);
    });

    // Open dropdown
    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    // Wait for menu to appear
    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    // Click CSV option
    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/export?format=csv',
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });
  });

  it('initiates JSON export on menu item click', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    await act(async () => {
      render(<ExportButton />);
    });

    // Open dropdown
    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    // Wait for menu to appear
    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    // Click JSON option
    const jsonOption = screen.getByRole('menuitem', { name: /json/i });
    await user.click(jsonOption);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/export?format=json',
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });
  });

  it('disables button while exporting', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    // Slow down the export
    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '50' : null),
          },
        });
      }
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              ok: true,
              blob: () => Promise.resolve(new Blob(['test'], { type: 'text/csv' })),
            }),
          5000
        )
      );
    });

    await act(async () => {
      render(<ExportButton />);
    });

    // Open dropdown and click export
    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    // Button should show exporting state
    await waitFor(() => {
      expect(screen.getByText('Exporting...')).toBeInTheDocument();
    });
  });

  it('shows progress indicator for large exports', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    // Set large item count
    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '1500' : null),
          },
        });
      }
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              ok: true,
              blob: () => Promise.resolve(new Blob(['test'], { type: 'text/csv' })),
            }),
          5000
        )
      );
    });

    await act(async () => {
      render(<ExportButton />);
    });

    // Wait for count to be fetched
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/export', { method: 'HEAD' });
    });

    // Trigger export
    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    // Should show progress message for large exports
    await waitFor(() => {
      expect(screen.getByText(/Preparing 1,500 items/i)).toBeInTheDocument();
    });
  });

  it('shows progress bar with ARIA attributes', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    // Set large item count
    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '1500' : null),
          },
        });
      }
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              ok: true,
              blob: () => Promise.resolve(new Blob(['test'], { type: 'text/csv' })),
            }),
          5000
        )
      );
    });

    await act(async () => {
      render(<ExportButton />);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/export', { method: 'HEAD' });
    });

    // Trigger export
    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    // Check for progress bar with ARIA
    await waitFor(() => {
      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute('aria-valuemin', '0');
      expect(progressBar).toHaveAttribute('aria-valuemax', '100');
    });
  });

  it('shows cancel button during export', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '1500' : null),
          },
        });
      }
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              ok: true,
              blob: () => Promise.resolve(new Blob(['test'], { type: 'text/csv' })),
            }),
          10000
        )
      );
    });

    await act(async () => {
      render(<ExportButton />);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/export', { method: 'HEAD' });
    });

    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    // Should show cancel button
    await waitFor(() => {
      expect(screen.getByLabelText('Cancel export')).toBeInTheDocument();
    });
  });

  it('handles export errors gracefully', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.resolve({
          ok: true,
          headers: {
            get: (name: string) => (name === 'X-Total-Count' ? '50' : null),
          },
        });
      }
      return Promise.resolve({
        ok: false,
        status: 500,
      });
    });

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await act(async () => {
      render(<ExportButton />);
    });

    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalled();
    });

    consoleSpy.mockRestore();
  });

  it('handles failed item count fetch gracefully', async () => {
    mockFetch.mockImplementation((url: string, options?: { method?: string }) => {
      if (options?.method === 'HEAD') {
        return Promise.reject(new Error('Network error'));
      }
      return Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob(['test'], { type: 'text/csv' })),
      });
    });

    // Should not throw
    await act(async () => {
      render(<ExportButton />);
    });

    // Button should still be usable
    expect(screen.getByRole('button', { name: /export/i })).toBeInTheDocument();
  });

  it('creates download with correct filename', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    // Track the anchor that gets created
    let capturedAnchor: { href: string; download: string; click: () => void } | null = null;
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = jest.spyOn(document, 'createElement').mockImplementation((tag) => {
      const element = originalCreateElement(tag);
      if (tag === 'a') {
        capturedAnchor = element as unknown as typeof capturedAnchor;
      }
      return element;
    });

    await act(async () => {
      render(<ExportButton />);
    });

    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    await waitFor(() => {
      expect(capturedAnchor?.download).toMatch(/inventory-\d{4}-\d{2}-\d{2}\.csv/);
    });

    createElementSpy.mockRestore();
  });

  it('cleans up blob URL after download', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    await act(async () => {
      render(<ExportButton />);
    });

    const button = screen.getByRole('button', { name: /export/i });
    await user.click(button);

    await waitFor(() => {
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    const csvOption = screen.getByRole('menuitem', { name: /csv/i });
    await user.click(csvOption);

    await waitFor(() => {
      expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    });
  });

  describe('menu items accessibility', () => {
    it('menu items have 44px touch targets', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      await act(async () => {
        render(<ExportButton />);
      });

      const button = screen.getByRole('button', { name: /export/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      const menuItems = screen.getAllByRole('menuitem');
      menuItems.forEach((item) => {
        expect(item).toHaveClass('min-h-[44px]');
      });
    });

    it('menu items have icons', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      await act(async () => {
        render(<ExportButton />);
      });

      const button = screen.getByRole('button', { name: /export/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      // Icons should be present and marked as decorative
      const icons = document.querySelectorAll('[aria-hidden="true"]');
      expect(icons.length).toBeGreaterThan(0);
    });
  });
});
