/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VoiceConfirmationDialog } from '../VoiceConfirmationDialog';
import type { ParsedVoiceInput } from '@/lib/voice-input-parser';

describe('VoiceConfirmationDialog', () => {
  const mockParsedInput: ParsedVoiceInput = {
    itemName: 'toaster',
    locationName: 'Kitchen',
    originalTranscript: 'Add toaster to kitchen',
    confidence: 0.95,
    hasLocation: true,
  };

  const mockLocations = [
    { id: '1', name: 'Kitchen' },
    { id: '2', name: 'Bedroom' },
    { id: '3', name: 'Living Room' },
  ];

  const defaultProps = {
    open: true,
    onOpenChange: jest.fn(),
    parsedInput: mockParsedInput,
    availableLocations: mockLocations,
    matchedLocation: { id: '1', name: 'Kitchen' },
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
    onEditManually: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render dialog with parsed input', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      expect(screen.getByText('Confirm Voice Input')).toBeInTheDocument();
      expect(screen.getByText(/Add toaster to kitchen/)).toBeInTheDocument();
    });

    it('should show item name from parsed input', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      expect(screen.getByText('toaster')).toBeInTheDocument();
    });

    it('should show confidence percentage', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      expect(screen.getByText('95%')).toBeInTheDocument();
    });

    it('should show matched location in select', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const select = screen.getByLabelText(/location/i) as HTMLSelectElement;
      expect(select.value).toBe('1');
    });

    it('should not render when parsedInput is null', () => {
      render(<VoiceConfirmationDialog {...defaultProps} parsedInput={null} />);

      expect(screen.queryByText('Confirm Voice Input')).not.toBeInTheDocument();
    });

    it('should not render when open is false', () => {
      render(<VoiceConfirmationDialog {...defaultProps} open={false} />);

      expect(screen.queryByText('Confirm Voice Input')).not.toBeInTheDocument();
    });
  });

  describe('confidence indicator', () => {
    it('should show green color for high confidence', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const confidenceElement = screen.getByText('95%');
      expect(confidenceElement).toHaveClass('text-green-600');
    });

    it('should show yellow color for medium confidence', () => {
      const mediumConfidenceParsed = {
        ...mockParsedInput,
        confidence: 0.7,
      };

      render(
        <VoiceConfirmationDialog {...defaultProps} parsedInput={mediumConfidenceParsed} />
      );

      const confidenceElement = screen.getByText('70%');
      expect(confidenceElement).toHaveClass('text-yellow-600');
    });

    it('should show orange color for low confidence', () => {
      const lowConfidenceParsed = {
        ...mockParsedInput,
        confidence: 0.5,
      };

      render(
        <VoiceConfirmationDialog {...defaultProps} parsedInput={lowConfidenceParsed} />
      );

      const confidenceElement = screen.getByText('50%');
      expect(confidenceElement).toHaveClass('text-orange-600');
    });
  });

  describe('location matching feedback', () => {
    it('should show location match success message', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      // Text uses HTML entities for quotes, so use a more flexible matcher
      expect(screen.getByText(/Matched.*Kitchen.*to.*Kitchen/)).toBeInTheDocument();
    });

    it('should show location not found warning', () => {
      const noMatchParsed: ParsedVoiceInput = {
        ...mockParsedInput,
        locationName: 'Bathroom',
      };

      render(
        <VoiceConfirmationDialog
          {...defaultProps}
          parsedInput={noMatchParsed}
          matchedLocation={null}
        />
      );

      expect(screen.getByText(/not found/)).toBeInTheDocument();
    });

    it('should show all available locations in select', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const select = screen.getByLabelText(/location/i);
      expect(select).toContainHTML('Kitchen');
      expect(select).toContainHTML('Bedroom');
      expect(select).toContainHTML('Living Room');
    });
  });

  describe('editing', () => {
    it('should allow editing item name', async () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      // Click edit button
      const editButton = screen.getByRole('button', { name: /edit item name/i });
      fireEvent.click(editButton);

      // Should show input field
      const input = screen.getByLabelText(/item name/i);
      expect(input).toBeInTheDocument();

      // Edit the value
      fireEvent.change(input, { target: { value: 'red toaster' } });

      expect(input).toHaveValue('red toaster');
    });

    it('should allow changing location', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const select = screen.getByLabelText(/location/i) as HTMLSelectElement;
      fireEvent.change(select, { target: { value: '2' } });

      expect(select.value).toBe('2');
    });

    it('should allow selecting no location', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const select = screen.getByLabelText(/location/i) as HTMLSelectElement;
      fireEvent.change(select, { target: { value: '' } });

      expect(select.value).toBe('');
    });
  });

  describe('actions', () => {
    it('should call onConfirm with edited values when confirmed', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const confirmButton = screen.getByRole('button', { name: /add item/i });
      fireEvent.click(confirmButton);

      expect(defaultProps.onConfirm).toHaveBeenCalledWith('toaster', '1');
    });

    it('should call onConfirm with edited item name', async () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      // Click edit button
      const editButton = screen.getByRole('button', { name: /edit item name/i });
      fireEvent.click(editButton);

      // Edit the value
      const input = screen.getByLabelText(/item name/i);
      fireEvent.change(input, { target: { value: 'red toaster' } });

      // Confirm
      const confirmButton = screen.getByRole('button', { name: /add item/i });
      fireEvent.click(confirmButton);

      expect(defaultProps.onConfirm).toHaveBeenCalledWith('red toaster', '1');
    });

    it('should call onConfirm with null location when none selected', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      // Change to no location
      const select = screen.getByLabelText(/location/i);
      fireEvent.change(select, { target: { value: '' } });

      // Confirm
      const confirmButton = screen.getByRole('button', { name: /add item/i });
      fireEvent.click(confirmButton);

      expect(defaultProps.onConfirm).toHaveBeenCalledWith('toaster', null);
    });

    it('should call onCancel when cancelled', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      expect(defaultProps.onCancel).toHaveBeenCalled();
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });

    it('should call onEditManually when edit full form is clicked', () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      const editButton = screen.getByRole('button', { name: /edit full form/i });
      fireEvent.click(editButton);

      expect(defaultProps.onEditManually).toHaveBeenCalled();
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });

    it('should not show edit full form button when onEditManually is not provided', () => {
      render(<VoiceConfirmationDialog {...defaultProps} onEditManually={undefined} />);

      expect(screen.queryByRole('button', { name: /edit full form/i })).not.toBeInTheDocument();
    });

    it('should disable confirm button when item name is empty', async () => {
      render(<VoiceConfirmationDialog {...defaultProps} />);

      // Click edit button
      const editButton = screen.getByRole('button', { name: /edit item name/i });
      fireEvent.click(editButton);

      // Clear the value
      const input = screen.getByLabelText(/item name/i);
      fireEvent.change(input, { target: { value: '' } });

      // Confirm button should be disabled
      const confirmButton = screen.getByRole('button', { name: /add item/i });
      expect(confirmButton).toBeDisabled();
    });
  });

  describe('reset on open', () => {
    it('should reset edited values when reopened with new input', () => {
      const { rerender } = render(<VoiceConfirmationDialog {...defaultProps} />);

      // Edit the value
      const editButton = screen.getByRole('button', { name: /edit item name/i });
      fireEvent.click(editButton);
      const input = screen.getByLabelText(/item name/i);
      fireEvent.change(input, { target: { value: 'edited value' } });

      // Close and reopen with new input
      rerender(<VoiceConfirmationDialog {...defaultProps} open={false} />);
      rerender(
        <VoiceConfirmationDialog
          {...defaultProps}
          open={true}
          parsedInput={{ ...mockParsedInput, itemName: 'new item' }}
        />
      );

      // Should show new item name, not edited value
      expect(screen.getByText('new item')).toBeInTheDocument();
    });
  });
});
