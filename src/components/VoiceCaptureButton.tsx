'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useSpeechRecognition,
  type SpeechRecognitionErrorType,
} from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';

export interface VoiceCaptureButtonProps {
  /** Callback when a voice input is captured */
  onCapture: (transcript: string) => void;
  /** Callback when an error occurs */
  onError?: (errorType: SpeechRecognitionErrorType, message: string) => void;
  /** Callback when listening state changes */
  onListeningChange?: (isListening: boolean) => void;
  /** Whether the button is disabled */
  disabled?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Size of the button */
  size?: 'default' | 'sm' | 'lg' | 'icon';
  /** Whether to show the interim transcript */
  showTranscript?: boolean;
}

/**
 * Voice capture button component that uses the Web Speech API
 * to capture voice input and convert it to text.
 *
 * Shows visual feedback while listening and handles error states.
 *
 * @example
 * ```tsx
 * <VoiceCaptureButton
 *   onCapture={(text) => console.log('Captured:', text)}
 *   onError={(type, msg) => toast.error(msg)}
 * />
 * ```
 */
export const VoiceCaptureButton = React.memo(function VoiceCaptureButton({
  onCapture,
  onError,
  onListeningChange,
  disabled = false,
  className,
  size = 'default',
  showTranscript = true,
}: VoiceCaptureButtonProps) {
  const [hasPermissionError, setHasPermissionError] = useState(false);

  const handleResult = useCallback(
    (transcript: string) => {
      if (transcript.trim()) {
        onCapture(transcript);
      }
    },
    [onCapture]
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
  });

  // Notify parent of listening state changes
  useEffect(() => {
    onListeningChange?.(isListening);
  }, [isListening, onListeningChange]);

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
    if (hasError || hasPermissionError) return 'destructive';
    if (isListening) return 'default';
    return 'outline';
  };

  // Determine button label for accessibility
  const getAriaLabel = () => {
    if (hasPermissionError) return 'Microphone access denied. Click to try again.';
    if (hasError) return `Voice input error: ${errorMessage}. Click to try again.`;
    if (isListening) return 'Stop listening';
    return 'Start voice input';
  };

  return (
    <div className={cn('relative inline-flex flex-col items-center gap-2', className)}>
      <Button
        type="button"
        variant={getButtonVariant()}
        size={size}
        onClick={handleClick}
        disabled={buttonDisabled}
        aria-label={getAriaLabel()}
        className={cn(
          'transition-all',
          isListening && 'animate-pulse ring-2 ring-primary ring-offset-2'
        )}
      >
        {isProcessing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : hasPermissionError ? (
          <MicOff className="h-4 w-4" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
        {size !== 'icon' && (
          <span>
            {hasPermissionError
              ? 'Mic Denied'
              : isListening
                ? 'Listening...'
                : 'Voice Input'}
          </span>
        )}
      </Button>

      {/* Show interim transcript while listening */}
      {showTranscript && isListening && interimTranscript && (
        <div
          className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-muted px-2 py-1 text-sm text-muted-foreground"
          aria-live="polite"
        >
          {interimTranscript}
        </div>
      )}

      {/* Show error message */}
      {hasError && errorMessage && (
        <p className="text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      )}

      {/* Show permission denied help text */}
      {hasPermissionError && (
        <p className="max-w-xs text-center text-sm text-muted-foreground">
          To use voice input, allow microphone access in your browser settings, then click
          the button to try again.
        </p>
      )}
    </div>
  );
});

VoiceCaptureButton.displayName = 'VoiceCaptureButton';
