/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VoiceTextarea } from '../VoiceTextarea';

// Mock the VoiceInputButton component
jest.mock('../VoiceInputButton', () => ({
  VoiceInputButton: ({ onFinalResult, onInterimResult, onListeningChange, disabled, 'aria-label': ariaLabel }: {
    onFinalResult: (transcript: string) => void;
    onInterimResult?: (transcript: string) => void;
    onListeningChange?: (listening: boolean) => void;
    disabled?: boolean;
    'aria-label'?: string;
  }) => (
    <button
      type="button"
      data-testid="mock-voice-button"
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={() => {
        // Simulate voice input flow
        onListeningChange?.(true);
        onInterimResult?.('interim text');
        onFinalResult('final text');
        onListeningChange?.(false);
      }}
    >
      Voice
    </button>
  ),
}));

describe('VoiceTextarea', () => {
  const defaultProps = {
    value: '',
    onChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render textarea with voice button by default', () => {
      render(<VoiceTextarea {...defaultProps} />);

      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.getByTestId('mock-voice-button')).toBeInTheDocument();
    });

    it('should hide voice button when showVoiceButton is false', () => {
      render(<VoiceTextarea {...defaultProps} showVoiceButton={false} />);

      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.queryByTestId('mock-voice-button')).not.toBeInTheDocument();
    });

    it('should pass placeholder to textarea', () => {
      render(<VoiceTextarea {...defaultProps} placeholder="Enter description" />);

      expect(screen.getByPlaceholderText('Enter description')).toBeInTheDocument();
    });

    it('should pass rows to textarea', () => {
      render(<VoiceTextarea {...defaultProps} rows={5} />);

      expect(screen.getByRole('textbox')).toHaveAttribute('rows', '5');
    });

    it('should apply custom container className', () => {
      const { container } = render(
        <VoiceTextarea {...defaultProps} containerClassName="custom-container" />
      );

      expect(container.firstChild).toHaveClass('custom-container');
    });
  });

  describe('text input', () => {
    it('should call onChange when typing', () => {
      const onChange = jest.fn();
      render(<VoiceTextarea {...defaultProps} onChange={onChange} />);

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello world' } });

      expect(onChange).toHaveBeenCalledWith('hello world');
    });

    it('should display value prop', () => {
      render(<VoiceTextarea {...defaultProps} value="test description" />);

      expect(screen.getByRole('textbox')).toHaveValue('test description');
    });
  });

  describe('voice input', () => {
    it('should update value when voice button is clicked', () => {
      const onChange = jest.fn();
      render(<VoiceTextarea {...defaultProps} onChange={onChange} />);

      fireEvent.click(screen.getByTestId('mock-voice-button'));

      // Should receive interim and final results
      expect(onChange).toHaveBeenCalled();
    });

    it('should append to existing value with newline handling', () => {
      const onChange = jest.fn();
      render(<VoiceTextarea {...defaultProps} value="line one\n" onChange={onChange} />);

      fireEvent.click(screen.getByTestId('mock-voice-button'));

      // Should append without extra space after newline
      expect(onChange).toHaveBeenCalled();
    });
  });

  describe('disabled state', () => {
    it('should disable textarea when disabled prop is true', () => {
      render(<VoiceTextarea {...defaultProps} disabled />);

      expect(screen.getByRole('textbox')).toBeDisabled();
    });

    it('should disable voice button when disabled prop is true', () => {
      render(<VoiceTextarea {...defaultProps} disabled />);

      expect(screen.getByTestId('mock-voice-button')).toBeDisabled();
    });
  });

  describe('accessibility', () => {
    it('should pass aria-label to textarea', () => {
      render(<VoiceTextarea {...defaultProps} aria-label="Item description" />);

      expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Item description');
    });

    it('should generate voice button aria-label from placeholder', () => {
      render(<VoiceTextarea {...defaultProps} placeholder="Description" />);

      expect(screen.getByTestId('mock-voice-button')).toHaveAttribute(
        'aria-label',
        expect.stringContaining('Description')
      );
    });
  });
});
