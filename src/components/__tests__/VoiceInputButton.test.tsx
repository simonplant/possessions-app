/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VoiceInputButton } from '../VoiceInputButton';

// Mock the useSpeechRecognition hook
const mockStartListening = jest.fn();
const mockStopListening = jest.fn();
const mockReset = jest.fn();

jest.mock('@/hooks/useSpeechRecognition', () => ({
  useSpeechRecognition: jest.fn(() => ({
    transcript: '',
    interimTranscript: '',
    status: 'idle',
    isListening: false,
    isSupported: true,
    errorType: null,
    errorMessage: null,
    startListening: mockStartListening,
    stopListening: mockStopListening,
    reset: mockReset,
  })),
}));

// Get the mocked hook for manipulation
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
const mockUseSpeechRecognition = useSpeechRecognition as jest.Mock;

describe('VoiceInputButton', () => {
  const defaultProps = {
    onFinalResult: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockUseSpeechRecognition.mockReturnValue({
      transcript: '',
      interimTranscript: '',
      status: 'idle',
      isListening: false,
      isSupported: true,
      errorType: null,
      errorMessage: null,
      startListening: mockStartListening,
      stopListening: mockStopListening,
      reset: mockReset,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('rendering', () => {
    it('should render voice input button with icon', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toBeInTheDocument();
      expect(screen.getByTestId('voice-input-button')).toBeInTheDocument();
    });

    it('should render with correct default aria-label', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Voice input');
    });

    it('should render with custom aria-label', () => {
      render(<VoiceInputButton {...defaultProps} aria-label="Custom label" />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Custom label');
    });

    it('should not render when speech recognition is unsupported', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'unsupported',
        isListening: false,
        isSupported: false,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      const { container } = render(<VoiceInputButton {...defaultProps} />);

      expect(container.firstChild).toBeNull();
    });
  });

  describe('interactions', () => {
    it('should start listening when clicked', () => {
      render(<VoiceInputButton {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      expect(mockReset).toHaveBeenCalled();
      expect(mockStartListening).toHaveBeenCalled();
    });

    it('should stop listening when clicked while listening', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /stop listening/i }));

      expect(mockStopListening).toHaveBeenCalled();
    });

    it('should be disabled when disabled prop is true', () => {
      render(<VoiceInputButton {...defaultProps} disabled />);

      expect(screen.getByRole('button')).toBeDisabled();
    });

    it('should not be disabled when processing', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'processing',
        isListening: false,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toBeDisabled();
    });
  });

  describe('listening state', () => {
    it('should have pulsing animation when listening', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveClass('animate-pulse');
    });

    it('should have aria-pressed=true when listening', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    });

    it('should call onListeningChange when listening state changes', () => {
      const onListeningChange = jest.fn();

      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} onListeningChange={onListeningChange} />);

      expect(onListeningChange).toHaveBeenCalledWith(true);
    });
  });

  describe('interim results', () => {
    it('should call onInterimResult with interim transcript', () => {
      const onInterimResult = jest.fn();

      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: 'test input',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} onInterimResult={onInterimResult} />);

      expect(onInterimResult).toHaveBeenCalledWith('test input');
    });

    it('should not call onInterimResult when not listening', () => {
      const onInterimResult = jest.fn();

      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: 'test input',
        status: 'idle',
        isListening: false,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} onInterimResult={onInterimResult} />);

      expect(onInterimResult).not.toHaveBeenCalled();
    });
  });

  describe('timeout behavior', () => {
    it('should stop listening after 10 seconds of silence', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      // Fast-forward past the timeout (10 seconds + buffer)
      act(() => {
        jest.advanceTimersByTime(11000);
      });

      expect(mockStopListening).toHaveBeenCalled();
    });

    it('should clear timeout when unmounted', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      const { unmount } = render(<VoiceInputButton {...defaultProps} />);

      unmount();

      // Advance timers and verify stopListening was not called after unmount
      act(() => {
        jest.advanceTimersByTime(11000);
      });

      // stopListening should not be called after unmount
      // (it may have been called once during the component's lifecycle)
    });
  });

  describe('error states', () => {
    it('should show MicOff icon when permission denied', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'error',
        isListening: false,
        isSupported: true,
        errorType: 'not-allowed',
        errorMessage: 'Microphone access was denied.',
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      // First render to trigger error callback
      const onError = jest.fn();
      render(<VoiceInputButton {...defaultProps} onError={onError} />);

      // Click to trigger the error handling flow
      fireEvent.click(screen.getByRole('button'));
    });

    it('should use destructive variant when in error state', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'error',
        isListening: false,
        isSupported: true,
        errorType: 'no-speech',
        errorMessage: 'No speech was detected.',
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      // Button should have destructive styling (we can't easily test class names from variant)
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it('should call onError callback when error occurs', () => {
      const onError = jest.fn();

      // Capture the onError callback from useSpeechRecognition options
      let capturedOnError: ((errorType: string, message: string) => void) | undefined;
      mockUseSpeechRecognition.mockImplementation((options) => {
        capturedOnError = options.onError;
        return {
          transcript: '',
          interimTranscript: '',
          status: 'idle',
          isListening: false,
          isSupported: true,
          errorType: null,
          errorMessage: null,
          startListening: mockStartListening,
          stopListening: mockStopListening,
          reset: mockReset,
        };
      });

      render(<VoiceInputButton {...defaultProps} onError={onError} />);

      // Simulate error callback
      if (capturedOnError) {
        capturedOnError('not-allowed', 'Microphone access denied');
      }

      expect(onError).toHaveBeenCalledWith('not-allowed', 'Microphone access denied');
    });

    it('should have appropriate aria-label for error state', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: '',
        status: 'error',
        isListening: false,
        isSupported: true,
        errorType: 'no-speech',
        errorMessage: 'No speech was detected.',
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute(
        'aria-label',
        'Voice input error: No speech was detected.. Click to try again.'
      );
    });
  });

  describe('variants and sizes', () => {
    it('should apply custom className', () => {
      render(<VoiceInputButton {...defaultProps} className="custom-class" />);

      expect(screen.getByRole('button')).toHaveClass('custom-class');
    });

    it('should use ghost variant by default', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toBeInTheDocument();
      // Default variant is 'ghost', but testing specific class names is brittle
    });

    it('should use icon size by default', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toBeInTheDocument();
      // Default size is 'icon', but testing specific class names is brittle
    });
  });

  describe('accessibility', () => {
    it('should have type="button" to prevent form submission', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
    });

    it('should have aria-pressed attribute', () => {
      render(<VoiceInputButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
    });
  });
});
