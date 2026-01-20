/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ExportOptionsPage from '../page';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock URL methods
const mockCreateObjectURL = jest.fn(() => 'blob:mock-url');
const mockRevokeObjectURL = jest.fn();
global.URL.createObjectURL = mockCreateObjectURL;
global.URL.revokeObjectURL = mockRevokeObjectURL;

// Mock next/navigation
const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
  }),
}));

describe('ExportOptionsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();

    // Default mocks for initial data fetch
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/locations') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                { id: 'b1', name: 'Home', type: 'house' },
                { id: 'b2', name: 'Office', type: 'office' },
              ],
            }),
        });
      }
      if (url === '/api/categories') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              stats: [
                { category: 'Electronics', count: 25, isPredefined: true },
                { category: 'Furniture', count: 15, isPredefined: true },
                { category: 'Custom', count: 5, isPredefined: false },
              ],
            }),
        });
      }
      if (url.startsWith('/api/export/estimate')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              itemCount: 45,
              estimatedSize: '27.0 KB',
            }),
        });
      }
      return Promise.resolve({ ok: false });
    });
  });

  describe('Page Header', () => {
    it('renders the export header', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Export Data');
      });
    });

    it('renders back button to settings', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        const backLink = screen.getByRole('link', { name: /back to settings/i });
        expect(backLink).toHaveAttribute('href', '/settings');
      });
    });

    it('displays page description', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('Download your inventory in various formats')).toBeInTheDocument();
      });
    });
  });

  describe('Format Selection', () => {
    it('displays all three formats', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('radio', { name: /csv format/i })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: /pdf format/i })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: /json format/i })).toBeInTheDocument();
      });
    });

    it('defaults to CSV format', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        const csvRadio = screen.getByRole('radio', { name: /csv format/i });
        expect(csvRadio).toHaveAttribute('aria-checked', 'true');
      });
    });

    it('allows selecting different formats', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('radio', { name: /csv format/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('radio', { name: /pdf format/i }));

      expect(screen.getByRole('radio', { name: /pdf format/i })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      expect(screen.getByRole('radio', { name: /csv format/i })).toHaveAttribute(
        'aria-checked',
        'false'
      );
    });

    it('displays format descriptions', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText(/spreadsheet format/i)).toBeInTheDocument();
        expect(screen.getByText(/printable report with photos/i)).toBeInTheDocument();
        expect(screen.getByText(/full data backup/i)).toBeInTheDocument();
      });
    });
  });

  describe('Scope Selection', () => {
    it('displays scope selector', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('combobox', { name: /select export scope/i })).toBeInTheDocument();
      });
    });

    it('defaults to "All items" scope', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('All items')).toBeInTheDocument();
      });
    });
  });

  describe('Date Range Filter', () => {
    it('displays date range inputs', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/end date/i)).toBeInTheDocument();
      });
    });

    it('shows clear button when dates are set', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText(/start date/i), {
        target: { value: '2025-01-01' },
      });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /clear date filter/i })).toBeInTheDocument();
      });
    });

    it('clears dates when clear button is clicked', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
      });

      const fromInput = screen.getByLabelText(/start date/i) as HTMLInputElement;
      fireEvent.change(fromInput, { target: { value: '2025-01-01' } });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /clear date filter/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /clear date filter/i }));

      expect(fromInput.value).toBe('');
    });
  });

  describe('Export Preview', () => {
    it('displays estimated item count', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('45')).toBeInTheDocument();
        expect(screen.getByText('items')).toBeInTheDocument();
      });
    });

    it('displays estimated file size', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('~27.0 KB')).toBeInTheDocument();
      });
    });

    it('shows warning for PDF with large item count', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: [] }) });
        }
        if (url === '/api/categories') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ stats: [] }) });
        }
        if (url.startsWith('/api/export/estimate')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                itemCount: 1500,
                estimatedSize: '900.0 KB',
              }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('radio', { name: /csv format/i })).toBeInTheDocument();
      });

      // Select PDF format
      fireEvent.click(screen.getByRole('radio', { name: /pdf format/i }));

      await waitFor(() => {
        expect(screen.getByText(/PDF exports are limited to 1,000 items/i)).toBeInTheDocument();
      });
    });

    it('shows loading state while fetching estimate', async () => {
      // Never resolve estimate fetch
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: [] }) });
        }
        if (url === '/api/categories') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ stats: [] }) });
        }
        if (url.startsWith('/api/export/estimate')) {
          return new Promise(() => {});
        }
        return Promise.resolve({ ok: false });
      });

      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('Calculating...')).toBeInTheDocument();
      });
    });
  });

  describe('Export Button', () => {
    it('displays export button with format', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /export.*csv/i })).toBeInTheDocument();
      });
    });

    it('disables export when no items match', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: [] }) });
        }
        if (url === '/api/categories') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ stats: [] }) });
        }
        if (url.startsWith('/api/export/estimate')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ itemCount: 0, estimatedSize: '0 B' }),
          });
        }
        return Promise.resolve({ ok: false });
      });

      render(<ExportOptionsPage />);

      await waitFor(() => {
        const exportButton = screen.getByRole('button', { name: /export.*csv/i });
        expect(exportButton).toBeDisabled();
      });
    });

    it('shows loading state during export', async () => {
      mockFetch.mockImplementation((url: string) => {
        if (url === '/api/locations') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: [] }) });
        }
        if (url === '/api/categories') {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ stats: [] }) });
        }
        if (url.startsWith('/api/export/estimate')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ itemCount: 45, estimatedSize: '27.0 KB' }),
          });
        }
        if (url.startsWith('/api/export?')) {
          return new Promise(() => {}); // Never resolves
        }
        return Promise.resolve({ ok: false });
      });

      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /export.*csv/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /export.*csv/i }));

      await waitFor(() => {
        expect(screen.getByText('Exporting...')).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('has accessible format selection with radiogroup role', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        const radiogroup = screen.getByRole('radiogroup', { name: /export format selection/i });
        expect(radiogroup).toBeInTheDocument();
      });
    });

    it('all buttons have minimum 44px touch targets', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        const exportButton = screen.getByRole('button', { name: /export.*csv/i });
        expect(exportButton).toHaveClass('min-h-[44px]');
      });
    });

    it('back button has accessible label', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /back to settings/i })).toBeInTheDocument();
      });
    });

    it('date inputs have aria-labels', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/end date/i)).toBeInTheDocument();
      });
    });
  });

  describe('Data Portability Footer', () => {
    it('displays "Your data belongs to you" message', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        expect(screen.getByText('Your data belongs to you')).toBeInTheDocument();
      });
    });
  });

  describe('Cancel Button', () => {
    it('has cancel button linking back to settings', async () => {
      render(<ExportOptionsPage />);

      await waitFor(() => {
        const cancelLink = screen.getByRole('link', { name: /cancel/i });
        expect(cancelLink).toHaveAttribute('href', '/settings');
      });
    });
  });
});
