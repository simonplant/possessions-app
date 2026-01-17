/**
 * @jest-environment jsdom
 */

import { renderHook, act } from '@testing-library/react';
import { useSpeechRecognition } from '../useSpeechRecognition';

// Mock SpeechRecognition
class MockSpeechRecognition {
  lang = '';
  continuous = false;
  interimResults = false;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  start = jest.fn(() => {
    this.onstart?.();
  });

  stop = jest.fn(() => {
    this.onend?.();
  });

  abort = jest.fn(() => {
    this.onend?.();
  });

  // Helper to simulate a result
  simulateResult(transcript: string, isFinal: boolean = true) {
    this.onresult?.({
      resultIndex: 0,
      results: [
        {
          isFinal,
          0: { transcript },
          length: 1,
        },
      ],
    });
  }

  // Helper to simulate an error
  simulateError(error: string) {
    this.onerror?.({ error });
  }
}

describe('useSpeechRecognition', () => {
  let mockSpeechRecognition: MockSpeechRecognition;

  beforeEach(() => {
    mockSpeechRecognition = new MockSpeechRecognition();

    // Set up the global mock
    Object.defineProperty(window, 'SpeechRecognition', {
      writable: true,
      configurable: true,
      value: jest.fn(() => mockSpeechRecognition),
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with idle status when supported', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      expect(result.current.status).toBe('idle');
      expect(result.current.isListening).toBe(false);
      expect(result.current.transcript).toBe('');
      expect(result.current.interimTranscript).toBe('');
      expect(result.current.errorType).toBeNull();
      expect(result.current.errorMessage).toBeNull();
    });

    it('should report unsupported status when SpeechRecognition is not available', () => {
      // Remove SpeechRecognition from window
      Object.defineProperty(window, 'SpeechRecognition', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      Object.defineProperty(window, 'webkitSpeechRecognition', {
        writable: true,
        configurable: true,
        value: undefined,
      });

      const { result } = renderHook(() => useSpeechRecognition());

      expect(result.current.status).toBe('unsupported');
      expect(result.current.isSupported).toBe(false);
    });

    it('should use webkitSpeechRecognition as fallback', () => {
      // Remove standard API, add webkit
      Object.defineProperty(window, 'SpeechRecognition', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      Object.defineProperty(window, 'webkitSpeechRecognition', {
        writable: true,
        configurable: true,
        value: jest.fn(() => mockSpeechRecognition),
      });

      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      expect(mockSpeechRecognition.start).toHaveBeenCalled();
    });
  });

  describe('startListening', () => {
    it('should start speech recognition and update status', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      expect(mockSpeechRecognition.start).toHaveBeenCalled();
      expect(result.current.status).toBe('listening');
      expect(result.current.isListening).toBe(true);
    });

    it('should configure recognition with provided options', () => {
      const { result } = renderHook(() =>
        useSpeechRecognition({
          language: 'es-ES',
          continuous: true,
          interimResults: false,
        })
      );

      act(() => {
        result.current.startListening();
      });

      expect(mockSpeechRecognition.lang).toBe('es-ES');
      expect(mockSpeechRecognition.continuous).toBe(true);
      expect(mockSpeechRecognition.interimResults).toBe(false);
    });

    it('should clear previous transcript and errors when starting', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      // Simulate some existing state
      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateResult('hello');
      });

      expect(result.current.transcript).toBe('hello');

      // Start again
      act(() => {
        result.current.startListening();
      });

      expect(result.current.transcript).toBe('');
    });

    it('should call onStart callback', () => {
      const onStart = jest.fn();
      const { result } = renderHook(() => useSpeechRecognition({ onStart }));

      act(() => {
        result.current.startListening();
      });

      expect(onStart).toHaveBeenCalled();
    });
  });

  describe('stopListening', () => {
    it('should stop speech recognition', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        result.current.stopListening();
      });

      expect(mockSpeechRecognition.stop).toHaveBeenCalled();
      expect(result.current.status).toBe('idle');
      expect(result.current.isListening).toBe(false);
    });

    it('should call onEnd callback', () => {
      const onEnd = jest.fn();
      const { result } = renderHook(() => useSpeechRecognition({ onEnd }));

      act(() => {
        result.current.startListening();
      });

      act(() => {
        result.current.stopListening();
      });

      expect(onEnd).toHaveBeenCalled();
    });
  });

  describe('results', () => {
    it('should update transcript with final results', () => {
      const onResult = jest.fn();
      const { result } = renderHook(() => useSpeechRecognition({ onResult }));

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateResult('add toaster to kitchen', true);
      });

      expect(result.current.transcript).toBe('add toaster to kitchen');
      expect(onResult).toHaveBeenCalledWith('add toaster to kitchen');
    });

    it('should update interim transcript with non-final results', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateResult('add toast', false);
      });

      expect(result.current.interimTranscript).toBe('add toast');
      expect(result.current.transcript).toBe('');
    });

    it('should accumulate multiple final results', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateResult('hello ', true);
      });

      act(() => {
        mockSpeechRecognition.simulateResult('world', true);
      });

      expect(result.current.transcript).toBe('hello world');
    });
  });

  describe('error handling', () => {
    it('should handle not-allowed error', () => {
      const onError = jest.fn();
      const { result } = renderHook(() => useSpeechRecognition({ onError }));

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateError('not-allowed');
      });

      expect(result.current.status).toBe('error');
      expect(result.current.errorType).toBe('not-allowed');
      expect(result.current.errorMessage).toContain('Microphone access was denied');
      expect(onError).toHaveBeenCalledWith('not-allowed', expect.any(String));
    });

    it('should handle no-speech error', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateError('no-speech');
      });

      expect(result.current.errorType).toBe('no-speech');
      expect(result.current.errorMessage).toContain('No speech was detected');
    });

    it('should handle audio-capture error', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateError('audio-capture');
      });

      expect(result.current.errorType).toBe('audio-capture');
      expect(result.current.errorMessage).toContain('No microphone was found');
    });

    it('should handle network error', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateError('network');
      });

      expect(result.current.errorType).toBe('network');
      expect(result.current.errorMessage).toContain('network error');
    });

    it('should handle unknown errors', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateError('some-unknown-error');
      });

      expect(result.current.errorType).toBe('unknown');
      expect(result.current.errorMessage).toContain('An error occurred');
    });
  });

  describe('reset', () => {
    it('should reset all state', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        mockSpeechRecognition.simulateResult('hello', true);
      });

      act(() => {
        mockSpeechRecognition.simulateError('no-speech');
      });

      act(() => {
        result.current.reset();
      });

      expect(result.current.transcript).toBe('');
      expect(result.current.interimTranscript).toBe('');
      expect(result.current.status).toBe('idle');
      expect(result.current.errorType).toBeNull();
      expect(result.current.errorMessage).toBeNull();
    });

    it('should abort active recognition on reset', () => {
      const { result } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      act(() => {
        result.current.reset();
      });

      expect(mockSpeechRecognition.abort).toHaveBeenCalled();
    });
  });

  describe('cleanup', () => {
    it('should abort recognition on unmount', () => {
      const { result, unmount } = renderHook(() => useSpeechRecognition());

      act(() => {
        result.current.startListening();
      });

      unmount();

      expect(mockSpeechRecognition.abort).toHaveBeenCalled();
    });
  });
});
