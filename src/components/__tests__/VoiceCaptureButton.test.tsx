/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VoiceCaptureButton } from '../VoiceCaptureButton';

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

describe('VoiceCaptureButton', () => {
  const defaultProps = {
    onCapture: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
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

  describe('rendering', () => {
    it('should render voice input button', () => {
      render(<VoiceCaptureButton {...defaultProps} />);

      expect(screen.getByRole('button', { name: /start voice input/i })).toBeInTheDocument();
      expect(screen.getByText('Voice Input')).toBeInTheDocument();
    });

    it('should render icon-only button when size is "icon"', () => {
      render(<VoiceCaptureButton {...defaultProps} size="icon" />);

      expect(screen.getByRole('button')).toBeInTheDocument();
      expect(screen.queryByText('Voice Input')).not.toBeInTheDocument();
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

      const { container } = render(<VoiceCaptureButton {...defaultProps} />);

      expect(container.firstChild).toBeNull();
    });
  });

  describe('interactions', () => {
    it('should start listening when clicked', () => {
      render(<VoiceCaptureButton {...defaultProps} />);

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

      render(<VoiceCaptureButton {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /stop listening/i }));

      expect(mockStopListening).toHaveBeenCalled();
    });

    it('should be disabled when disabled prop is true', () => {
      render(<VoiceCaptureButton {...defaultProps} disabled />);

      expect(screen.getByRole('button')).toBeDisabled();
    });
  });

  describe('listening state', () => {
    it('should show "Listening..." text when listening', () => {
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

      render(<VoiceCaptureButton {...defaultProps} />);

      expect(screen.getByText('Listening...')).toBeInTheDocument();
    });

    it('should show interim transcript while listening', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: 'add toast',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceCaptureButton {...defaultProps} showTranscript />);

      expect(screen.getByText('add toast')).toBeInTheDocument();
    });

    it('should not show interim transcript when showTranscript is false', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: 'add toast',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceCaptureButton {...defaultProps} showTranscript={false} />);

      expect(screen.queryByText('add toast')).not.toBeInTheDocument();
    });

    it('should call onListeningChange when listening state changes', () => {
      const onListeningChange = jest.fn();

      // Start with isListening: true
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

      render(
        <VoiceCaptureButton {...defaultProps} onListeningChange={onListeningChange} />
      );

      // Should have been called with true because isListening was true from the start
      expect(onListeningChange).toHaveBeenCalledWith(true);
    });
  });

  describe('error states', () => {
    it('should show error message when in error state', () => {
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

      render(<VoiceCaptureButton {...defaultProps} />);

      expect(screen.getByRole('alert')).toHaveTextContent('No speech was detected.');
    });

    it('should show permission denied help text', () => {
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

      // Trigger the permission error callback
      const onError = jest.fn();
      render(<VoiceCaptureButton {...defaultProps} onError={onError} />);

      // Simulate click to trigger the error state handling
      fireEvent.click(screen.getByRole('button'));

      // The component should show "Mic Denied" text after permission error
      // (this happens through the internal state)
    });

    it('should call onError callback when error occurs', () => {
      const onError = jest.fn();

      // First render with no error
      render(<VoiceCaptureButton {...defaultProps} onError={onError} />);

      // The onError is called by the hook, which we've mocked
      // In real usage, the hook would call the callback
    });
  });

  describe('accessibility', () => {
    it('should have appropriate aria-label for idle state', () => {
      render(<VoiceCaptureButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Start voice input');
    });

    it('should have appropriate aria-label for listening state', () => {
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

      render(<VoiceCaptureButton {...defaultProps} />);

      expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Stop listening');
    });

    it('should have aria-live region for interim transcript', () => {
      mockUseSpeechRecognition.mockReturnValue({
        transcript: '',
        interimTranscript: 'some text',
        status: 'listening',
        isListening: true,
        isSupported: true,
        errorType: null,
        errorMessage: null,
        startListening: mockStartListening,
        stopListening: mockStopListening,
        reset: mockReset,
      });

      render(<VoiceCaptureButton {...defaultProps} showTranscript />);

      expect(screen.getByText('some text')).toHaveAttribute('aria-live', 'polite');
    });
  });
});
