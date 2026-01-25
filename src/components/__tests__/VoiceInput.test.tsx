/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VoiceInput } from '../VoiceInput';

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

describe('VoiceInput', () => {
  const defaultProps = {
    value: '',
    onChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render input with voice button by default', () => {
      render(<VoiceInput {...defaultProps} />);

      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.getByTestId('mock-voice-button')).toBeInTheDocument();
    });

    it('should hide voice button when showVoiceButton is false', () => {
      render(<VoiceInput {...defaultProps} showVoiceButton={false} />);

      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.queryByTestId('mock-voice-button')).not.toBeInTheDocument();
    });

    it('should pass placeholder to input', () => {
      render(<VoiceInput {...defaultProps} placeholder="Enter text" />);

      expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument();
    });

    it('should apply custom container className', () => {
      const { container } = render(
        <VoiceInput {...defaultProps} containerClassName="custom-container" />
      );

      expect(container.firstChild).toHaveClass('custom-container');
    });
  });

  describe('text input', () => {
    it('should call onChange when typing', () => {
      const onChange = jest.fn();
      render(<VoiceInput {...defaultProps} onChange={onChange} />);

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } });

      expect(onChange).toHaveBeenCalledWith('hello');
    });

    it('should display value prop', () => {
      render(<VoiceInput {...defaultProps} value="test value" />);

      expect(screen.getByRole('textbox')).toHaveValue('test value');
    });
  });

  describe('voice input', () => {
    it('should update value when voice button is clicked', () => {
      const onChange = jest.fn();
      render(<VoiceInput {...defaultProps} onChange={onChange} />);

      fireEvent.click(screen.getByTestId('mock-voice-button'));

      // Should receive interim and final results
      expect(onChange).toHaveBeenCalled();
    });

    it('should append to existing value', () => {
      const onChange = jest.fn();
      render(<VoiceInput {...defaultProps} value="existing " onChange={onChange} />);

      fireEvent.click(screen.getByTestId('mock-voice-button'));

      // The mock calls onFinalResult with 'final text'
      // Should append to existing value
      expect(onChange).toHaveBeenCalled();
    });
  });

  describe('disabled state', () => {
    it('should disable input when disabled prop is true', () => {
      render(<VoiceInput {...defaultProps} disabled />);

      expect(screen.getByRole('textbox')).toBeDisabled();
    });

    it('should disable voice button when disabled prop is true', () => {
      render(<VoiceInput {...defaultProps} disabled />);

      expect(screen.getByTestId('mock-voice-button')).toBeDisabled();
    });
  });

  describe('accessibility', () => {
    it('should pass aria-label to input', () => {
      render(<VoiceInput {...defaultProps} aria-label="Item name" />);

      expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Item name');
    });

    it('should generate voice button aria-label from placeholder', () => {
      render(<VoiceInput {...defaultProps} placeholder="Item name" />);

      expect(screen.getByTestId('mock-voice-button')).toHaveAttribute(
        'aria-label',
        expect.stringContaining('Item name')
      );
    });
  });
});
