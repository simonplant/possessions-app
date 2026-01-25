'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useSpeechRecognition,
  type SpeechRecognitionErrorType,
} from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';

/**
 * Voice input timeout in milliseconds (10 seconds)
 * A11-004: Speech recognition timeout after 10 seconds of silence
 */
const VOICE_INPUT_TIMEOUT_MS = 10000;

export interface VoiceInputButtonProps {
  /** Callback to update the input value with interim results */
  onInterimResult?: (transcript: string) => void;
  /** Callback when speech recognition produces a final result */
  onFinalResult: (transcript: string) => void;
  /** Callback when an error occurs */
  onError?: (errorType: SpeechRecognitionErrorType, message: string) => void;
  /** Callback when listening state changes */
  onListeningChange?: (isListening: boolean) => void;
  /** Whether the button is disabled */
  disabled?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Size of the button - defaults to 'icon' for inline use */
  size?: 'default' | 'sm' | 'lg' | 'icon';
  /** Variant of the button */
  variant?: 'default' | 'outline' | 'ghost' | 'secondary';
  /** aria-label for accessibility */
  'aria-label'?: string;
}

/**
 * Inline voice input button for text fields.
 * Uses Web Speech API to capture voice and populate text fields.
 *
 * Features:
 * - Visual feedback during listening (pulsing animation)
 * - Real-time interim results
 * - 10-second timeout for silence
 * - Permission denial handling
 * - Works with Chrome 90+, Safari 15+, Edge 90+
 *
 * @example
 * ```tsx
 * <div className="relative">
 *   <Input
 *     value={value}
 *     onChange={(e) => setValue(e.target.value)}
 *   />
 *   <VoiceInputButton
 *     onInterimResult={(text) => setValue(text)}
 *     onFinalResult={(text) => setValue(text)}
 *     className="absolute right-2 top-1/2 -translate-y-1/2"
 *   />
 * </div>
 * ```
 */
export const VoiceInputButton = React.memo(function VoiceInputButton({
  onInterimResult,
  onFinalResult,
  onError,
  onListeningChange,
  disabled = false,
  className,
  size = 'icon',
  variant = 'ghost',
  'aria-label': ariaLabel,
}: VoiceInputButtonProps) {
  const [hasPermissionError, setHasPermissionError] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(0);

  // Clear timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleResult = useCallback(
    (transcript: string) => {
      // Reset activity timer on result
      lastActivityRef.current = Date.now();
      if (transcript.trim()) {
        onFinalResult(transcript);
      }
    },
    [onFinalResult]
  );

  const handleError = useCallback(
    (errorType: SpeechRecognitionErrorType, message: string) => {
      if (errorType === 'not-allowed') {
        setHasPermissionError(true);
      }
      onError?.(errorType, message);
    },
    [onError]
  );

  const {
    interimTranscript,
    status,
    isListening,
    isSupported,
    errorMessage,
    startListening,
    stopListening,
    reset,
  } = useSpeechRecognition({
    onResult: handleResult,
    onError: handleError,
    interimResults: true,
  });

  // Pass interim results to parent
  useEffect(() => {
    if (isListening && interimTranscript) {
      lastActivityRef.current = Date.now();
      onInterimResult?.(interimTranscript);
    }
  }, [isListening, interimTranscript, onInterimResult]);

  // Notify parent of listening state changes
  useEffect(() => {
    onListeningChange?.(isListening);
  }, [isListening, onListeningChange]);

  // A11-004: 10-second timeout for silence
  useEffect(() => {
    if (!isListening) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return;
    }

    // Set up timeout check
    const checkTimeout = () => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= VOICE_INPUT_TIMEOUT_MS) {
        // Timeout - stop listening
        stopListening();
      } else {
        // Check again after remaining time
        const remaining = VOICE_INPUT_TIMEOUT_MS - elapsed;
        timeoutRef.current = setTimeout(checkTimeout, Math.min(remaining, 1000));
      }
    };

    lastActivityRef.current = Date.now();
    timeoutRef.current = setTimeout(checkTimeout, 1000);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [isListening, stopListening]);

  const handleClick = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      // Reset permission error state when trying again
      setHasPermissionError(false);
      reset();
      startListening();
    }
  }, [isListening, startListening, stopListening, reset]);

  // Don't render if speech recognition is not supported
  if (!isSupported && status === 'unsupported') {
    return null;
  }

  const isProcessing = status === 'processing';
  const hasError = status === 'error';
  const buttonDisabled = disabled || isProcessing;

  // Determine button variant based on state
  const getButtonVariant = () => {
    if (hasError || hasPermissionError) return 'destructive' as const;
    if (isListening) return 'default' as const;
    return variant;
  };

  // Determine button label for accessibility
  const getAriaLabel = () => {
    if (ariaLabel) return ariaLabel;
    if (hasPermissionError) return 'Microphone access denied. Click to try again.';
    if (hasError) return `Voice input error: ${errorMessage}. Click to try again.`;
    if (isListening) return 'Stop listening';
    return 'Voice input';
  };

  return (
    <Button
      type="button"
      variant={getButtonVariant()}
      size={size}
      onClick={handleClick}
      disabled={buttonDisabled}
      aria-label={getAriaLabel()}
      aria-pressed={isListening}
      className={cn(
        'transition-all',
        isListening && 'animate-pulse ring-2 ring-primary ring-offset-2',
        hasPermissionError && 'text-destructive',
        className
      )}
      data-testid="voice-input-button"
    >
      {isProcessing ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : hasPermissionError ? (
        <MicOff className="h-4 w-4" />
      ) : (
        <Mic className="h-4 w-4" />
      )}
    </Button>
  );
});

VoiceInputButton.displayName = 'VoiceInputButton';
