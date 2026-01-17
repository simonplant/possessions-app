'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

// Web Speech API type declarations
// These are not included in standard TypeScript lib, so we declare them here
interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly confidence: number;
  readonly transcript: string;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

// SpeechRecognitionEventMap is defined for documentation but not used directly
interface _SpeechRecognitionEventMap {
  audioend: Event;
  audiostart: Event;
  end: Event;
  error: SpeechRecognitionErrorEventInit;
  nomatch: SpeechRecognitionEventInit;
  result: SpeechRecognitionEventInit;
  soundend: Event;
  soundstart: Event;
  speechend: Event;
  speechstart: Event;
  start: Event;
}

interface SpeechRecognitionEventInit {
  resultIndex?: number;
  results?: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEventInit {
  error: string;
  message?: string;
}

interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  grammars: unknown;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onaudioend: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onaudiostart: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onend: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onerror: ((this: ISpeechRecognition, ev: SpeechRecognitionErrorEventInit) => unknown) | null;
  onnomatch: ((this: ISpeechRecognition, ev: SpeechRecognitionEventInit) => unknown) | null;
  onresult: ((this: ISpeechRecognition, ev: SpeechRecognitionEventInit) => unknown) | null;
  onsoundend: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onsoundstart: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onspeechend: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onspeechstart: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  onstart: ((this: ISpeechRecognition, ev: Event) => unknown) | null;
  abort(): void;
  start(): void;
  stop(): void;
}

interface ISpeechRecognitionConstructor {
  new (): ISpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition?: ISpeechRecognitionConstructor;
    webkitSpeechRecognition?: ISpeechRecognitionConstructor;
  }
}

/**
 * Speech recognition status states
 */
export type SpeechRecognitionStatus =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'error'
  | 'unsupported';

/**
 * Speech recognition error types
 */
export type SpeechRecognitionErrorType =
  | 'not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'aborted'
  | 'unknown';

/**
 * Options for the useSpeechRecognition hook
 */
export interface UseSpeechRecognitionOptions {
  /** Language for speech recognition (default: 'en-US') */
  language?: string;
  /** Whether to return continuous results (default: false) */
  continuous?: boolean;
  /** Whether to return interim results (default: true) */
  interimResults?: boolean;
  /** Callback when transcript is finalized */
  onResult?: (transcript: string) => void;
  /** Callback when an error occurs */
  onError?: (error: SpeechRecognitionErrorType, message: string) => void;
  /** Callback when listening starts */
  onStart?: () => void;
  /** Callback when listening ends */
  onEnd?: () => void;
}

/**
 * Return type for the useSpeechRecognition hook
 */
export interface UseSpeechRecognitionReturn {
  /** Current transcript text */
  transcript: string;
  /** Interim transcript (not yet finalized) */
  interimTranscript: string;
  /** Current status of speech recognition */
  status: SpeechRecognitionStatus;
  /** Whether speech recognition is currently listening */
  isListening: boolean;
  /** Whether the browser supports speech recognition */
  isSupported: boolean;
  /** Error type if status is 'error' */
  errorType: SpeechRecognitionErrorType | null;
  /** Human-readable error message */
  errorMessage: string | null;
  /** Start listening for speech */
  startListening: () => void;
  /** Stop listening for speech */
  stopListening: () => void;
  /** Reset the transcript and error state */
  reset: () => void;
}

/**
 * Get the SpeechRecognition constructor for the current browser
 */
function getSpeechRecognition(): ISpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;

  // Standard API
  if (window.SpeechRecognition) {
    return window.SpeechRecognition;
  }

  // Webkit prefixed (Safari, older Chrome)
  if (window.webkitSpeechRecognition) {
    return window.webkitSpeechRecognition;
  }

  return null;
}

/**
 * Map native speech recognition errors to our error types
 */
function mapErrorType(error: string): SpeechRecognitionErrorType {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'no-speech':
      return 'no-speech';
    case 'audio-capture':
      return 'audio-capture';
    case 'network':
      return 'network';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}

/**
 * Get a human-readable error message for the error type
 */
function getErrorMessage(errorType: SpeechRecognitionErrorType): string {
  switch (errorType) {
    case 'not-allowed':
      return 'Microphone access was denied. Please allow microphone access in your browser settings to use voice input.';
    case 'no-speech':
      return 'No speech was detected. Please try speaking again.';
    case 'audio-capture':
      return 'No microphone was found. Please ensure a microphone is connected.';
    case 'network':
      return 'A network error occurred. Please check your connection and try again.';
    case 'aborted':
      return 'Speech recognition was stopped.';
    default:
      return 'An error occurred with speech recognition. Please try again.';
  }
}

/**
 * Hook for speech recognition using the Web Speech API.
 * Supports iOS Safari 15+ and Chrome 90+.
 *
 * @example
 * ```tsx
 * const { transcript, isListening, startListening, stopListening, isSupported } = useSpeechRecognition({
 *   onResult: (text) => console.log('User said:', text),
 * });
 *
 * if (!isSupported) {
 *   return <p>Speech recognition is not supported in this browser.</p>;
 * }
 *
 * return (
 *   <button onClick={isListening ? stopListening : startListening}>
 *     {isListening ? 'Stop' : 'Start'} Listening
 *   </button>
 * );
 * ```
 */
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
  const {
    language = 'en-US',
    continuous = false,
    interimResults = true,
    onResult,
    onError,
    onStart,
    onEnd,
  } = options;

  // Check for browser support - computed once on init
  // Using lazy initialization to ensure this only runs on the client
  const [isSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    return getSpeechRecognition() !== null;
  });

  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [status, setStatus] = useState<SpeechRecognitionStatus>(() => {
    // Determine initial status based on support
    if (typeof window === 'undefined') return 'idle';
    return getSpeechRecognition() !== null ? 'idle' : 'unsupported';
  });
  const [errorType, setErrorType] = useState<SpeechRecognitionErrorType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<ISpeechRecognition | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  const startListening = useCallback(() => {
    const SpeechRecognitionClass = getSpeechRecognition();

    if (!SpeechRecognitionClass) {
      setStatus('unsupported');
      const errType: SpeechRecognitionErrorType = 'unknown';
      const errMsg = 'Speech recognition is not supported in this browser.';
      setErrorType(errType);
      setErrorMessage(errMsg);
      onError?.(errType, errMsg);
      return;
    }

    // Clear previous state
    setTranscript('');
    setInterimTranscript('');
    setErrorType(null);
    setErrorMessage(null);

    // Create new recognition instance
    const recognition = new SpeechRecognitionClass();
    recognition.lang = language;
    recognition.continuous = continuous;
    recognition.interimResults = interimResults;

    recognition.onstart = () => {
      setStatus('listening');
      onStart?.();
    };

    recognition.onresult = (event: SpeechRecognitionEventInit) => {
      let finalTranscript = '';
      let currentInterim = '';

      const results = event.results;
      const resultIndex = event.resultIndex ?? 0;
      if (results) {
        for (let i = resultIndex; i < results.length; i++) {
          const result = results[i];
          if (result.isFinal) {
            finalTranscript += result[0].transcript;
          } else {
            currentInterim += result[0].transcript;
          }
        }
      }

      if (finalTranscript) {
        setTranscript((prev) => prev + finalTranscript);
        setInterimTranscript('');
        onResult?.(finalTranscript.trim());
      } else {
        setInterimTranscript(currentInterim);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventInit) => {
      const errType = mapErrorType(event.error);
      const errMsg = getErrorMessage(errType);

      setStatus('error');
      setErrorType(errType);
      setErrorMessage(errMsg);
      onError?.(errType, errMsg);
    };

    recognition.onend = () => {
      // Only set to idle if not in error state
      setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      setInterimTranscript('');
      onEnd?.();
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (_error) {
      // Handle case where recognition is already started
      const errType: SpeechRecognitionErrorType = 'unknown';
      const errMsg = 'Failed to start speech recognition. Please try again.';
      setStatus('error');
      setErrorType(errType);
      setErrorMessage(errMsg);
      onError?.(errType, errMsg);
    }
  }, [language, continuous, interimResults, onResult, onError, onStart, onEnd]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }, []);

  const reset = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setTranscript('');
    setInterimTranscript('');
    // Re-check support status on reset
    const supported = getSpeechRecognition() !== null;
    setStatus(supported ? 'idle' : 'unsupported');
    setErrorType(null);
    setErrorMessage(null);
  }, []);

  return {
    transcript,
    interimTranscript,
    status,
    isListening: status === 'listening',
    isSupported,
    errorType,
    errorMessage,
    startListening,
    stopListening,
    reset,
  };
}
