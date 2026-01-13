/**
 * @jest-environment jsdom
 */

/**
 * ConditionUpdateModal Component Tests
 * C4-002: Condition update UI - Capture condition changes
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { ConditionUpdateModal } from '../ConditionUpdateModal';

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={props.alt} />;
  },
}));

// Mock CameraCapture component
jest.mock('@/components/CameraCapture', () => ({
  CameraCapture: ({ onCapture, label }: { onCapture: (data: string, file: File) => void; label: string }) => (
    <button
      onClick={() => {
        const mockFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
        onCapture('base64data', mockFile);
      }}
      data-testid="camera-capture"
    >
      {label}
    </button>
  ),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock window.alert
const mockAlert = jest.fn();
global.alert = mockAlert;

describe('ConditionUpdateModal', () => {
  const defaultProps = {
    itemId: 'test-item-123',
    itemName: 'Test Item',
    isOpen: true,
    onClose: jest.fn(),
    onSuccess: jest.fn(),
    currentCondition: 'good' as const,
    previousPhoto: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { url: '/uploads/test.jpg' } }),
    });
  });

  describe('Initial render', () => {
    it('renders the dialog when isOpen is true', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/Update Condition: Test Item/i)).toBeInTheDocument();
    });

    it('does not render when isOpen is false', () => {
      render(<ConditionUpdateModal {...defaultProps} isOpen={false} />);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('starts on photo step', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      expect(screen.getByText(/Take a photo to document the current condition/i)).toBeInTheDocument();
      expect(screen.getByTestId('camera-capture')).toBeInTheDocument();
    });

    it('shows skip photo option', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      expect(screen.getByRole('button', { name: /skip photo/i })).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has accessible dialog with aria attributes', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-describedby', 'condition-update-description');
    });

    it('condition buttons have accessible labels', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const newButton = screen.getByRole('radio', { name: /new.*unused, perfect condition/i });
      expect(newButton).toBeInTheDocument();

      const poorButton = screen.getByRole('radio', { name: /poor.*significant wear or damage/i });
      expect(poorButton).toBeInTheDocument();
    });

    it('has minimum 44px touch targets on buttons', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const updateButton = screen.getByRole('button', { name: /update condition/i });
      expect(updateButton).toHaveClass('min-h-[44px]');
    });

    it('condition notes field has aria attributes', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const notesInput = screen.getByLabelText(/notes/i);
      expect(notesInput).toHaveAttribute('aria-describedby', 'notes-help');
    });
  });

  describe('Photo step', () => {
    it('shows previous photo when available', () => {
      render(
        <ConditionUpdateModal
          {...defaultProps}
          previousPhoto={{
            url: '/uploads/prev.jpg',
            takenAt: '2025-01-01T00:00:00Z',
            condition: 'excellent',
            notes: 'Old notes',
          }}
        />
      );

      expect(screen.getByText(/Previous Condition/i)).toBeInTheDocument();
      expect(screen.getByAltText(/Previous condition: excellent/i)).toBeInTheDocument();
    });

    it('navigates to condition step after photo capture', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { url: '/uploads/new.jpg' } }),
      });

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByTestId('camera-capture'));

      await waitFor(() => {
        expect(screen.getByText(/select the new condition rating/i)).toBeInTheDocument();
      });
    });

    it('navigates to condition step when skipping photo', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      expect(screen.getByText(/select the new condition rating/i)).toBeInTheDocument();
    });
  });

  describe('Condition step', () => {
    it('displays all five condition options', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      // Use exact aria-label matches to avoid "Like new" matching "new"
      expect(screen.getByRole('radio', { name: /^New:/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /^Excellent:/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /^Good:/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /^Fair:/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /^Poor:/ })).toBeInTheDocument();
    });

    it('selects condition when clicked', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /fair/i }));

      expect(screen.getByRole('radio', { name: /fair/i })).toHaveAttribute('aria-checked', 'true');
    });

    it('requires condition selection to submit', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const updateButton = screen.getByRole('button', { name: /update condition/i });
      expect(updateButton).toBeDisabled();
    });

    it('enables submit button when condition is selected', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /fair/i }));

      const updateButton = screen.getByRole('button', { name: /update condition/i });
      expect(updateButton).not.toBeDisabled();
    });

    it('shows notes textarea', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      expect(screen.getByLabelText(/notes/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/describe any damage/i)).toBeInTheDocument();
    });
  });

  describe('Side-by-side comparison', () => {
    it('shows before/after photos when both are available', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { url: '/uploads/new.jpg' } }),
      });

      render(
        <ConditionUpdateModal
          {...defaultProps}
          previousPhoto={{
            url: '/uploads/prev.jpg',
            takenAt: '2025-01-01T00:00:00Z',
            condition: 'good',
          }}
        />
      );

      await user.click(screen.getByTestId('camera-capture'));

      await waitFor(() => {
        expect(screen.getByText('Before')).toBeInTheDocument();
        expect(screen.getByText('After')).toBeInTheDocument();
      });
    });

    it('shows current condition badge on before photo', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { url: '/uploads/new.jpg' } }),
      });

      render(
        <ConditionUpdateModal
          {...defaultProps}
          currentCondition="excellent"
          previousPhoto={{
            url: '/uploads/prev.jpg',
            takenAt: '2025-01-01T00:00:00Z',
            condition: 'excellent',
          }}
        />
      );

      await user.click(screen.getByTestId('camera-capture'));

      await waitFor(() => {
        expect(screen.getByLabelText(/Previous condition: excellent/i)).toBeInTheDocument();
      });
    });
  });

  describe('Form submission', () => {
    it('calls condition API with correct payload', async () => {
      const user = userEvent.setup();
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: { url: '/uploads/new.jpg' } }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByTestId('camera-capture'));
      await waitFor(() => {
        expect(screen.getByText(/select the new condition rating/i)).toBeInTheDocument();
      });

      await user.click(screen.getByRole('radio', { name: /fair/i }));
      await user.type(screen.getByLabelText(/notes/i), 'Some wear on edges');
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/condition', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            condition: 'fair',
            photoUrl: '/uploads/new.jpg',
            notes: 'Some wear on edges',
          }),
        });
      });
    });

    it('submits without photo when skipped', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      });

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /poor/i }));
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/test-item-123/condition', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            condition: 'poor',
          }),
        });
      });
    });

    it('shows loading state during submission', async () => {
      const user = userEvent.setup();
      mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /fair/i }));
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(screen.getByText(/saving/i)).toBeInTheDocument();
      });
    });

    it('calls onSuccess on successful submission', async () => {
      const user = userEvent.setup();
      const onSuccess = jest.fn();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      });

      render(<ConditionUpdateModal {...defaultProps} onSuccess={onSuccess} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /good/i }));
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
      });
    });

    it('calls onClose on successful submission', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      });

      render(<ConditionUpdateModal {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /good/i }));
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('shows alert on API error', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Server error' }),
      });

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /fair/i }));
      await user.click(screen.getByRole('button', { name: /update condition/i }));

      await waitFor(() => {
        expect(mockAlert).toHaveBeenCalledWith('Server error');
      });
    });
  });

  describe('Navigation', () => {
    it('shows change photo button on condition step', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      expect(screen.getByRole('button', { name: /change photo/i })).toBeInTheDocument();
    });

    it('navigates back to photo step when change photo is clicked', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('button', { name: /change photo/i }));

      expect(screen.getByText(/take a photo to document/i)).toBeInTheDocument();
    });
  });

  describe('Cancel behavior', () => {
    it('calls onClose when cancel button is clicked', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(<ConditionUpdateModal {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('button', { name: /cancel/i }));

      expect(onClose).toHaveBeenCalled();
    });

    it('resets form state when cancelled and reopened', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<ConditionUpdateModal {...defaultProps} />);

      // Navigate to condition step and select a condition
      await user.click(screen.getByRole('button', { name: /skip photo/i }));
      await user.click(screen.getByRole('radio', { name: /fair/i }));
      await user.click(screen.getByRole('button', { name: /cancel/i }));

      // Reopen
      rerender(<ConditionUpdateModal {...defaultProps} isOpen={true} />);

      // Should be back on photo step
      expect(screen.getByText(/take a photo to document/i)).toBeInTheDocument();
    });
  });

  describe('Responsive design', () => {
    it('dialog renders correctly', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
    });

    it('condition buttons use responsive grid layout', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const buttonGrid = screen.getByRole('radiogroup');
      expect(buttonGrid).toHaveClass('grid-cols-1');
      expect(buttonGrid).toHaveClass('sm:grid-cols-5');
    });
  });

  describe('Screen reader announcements', () => {
    it('dialog has proper heading structure', () => {
      render(<ConditionUpdateModal {...defaultProps} />);

      const heading = screen.getByRole('heading', { name: /update condition/i });
      expect(heading).toBeInTheDocument();
    });

    it('icons are hidden from screen readers', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const icons = document.querySelectorAll('[aria-hidden="true"]');
      expect(icons.length).toBeGreaterThan(0);
    });

    it('condition radiogroup has aria-required', async () => {
      const user = userEvent.setup();
      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /skip photo/i }));

      const radiogroup = screen.getByRole('radiogroup');
      expect(radiogroup).toHaveAttribute('aria-required', 'true');
    });
  });

  describe('Photo upload error handling', () => {
    it('shows error alert when photo upload fails', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Upload failed' }),
      });

      render(<ConditionUpdateModal {...defaultProps} />);

      await user.click(screen.getByTestId('camera-capture'));

      await waitFor(() => {
        expect(mockAlert).toHaveBeenCalledWith('Failed to upload photo. Please try again.');
      });
    });
  });
});
