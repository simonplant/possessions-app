'use client';

import React, { useCallback, useState, useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import type { SpeechRecognitionErrorType } from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';

export interface VoiceTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  /** Current textarea value */
  value: string;
  /** Callback when value changes */
  onChange: (value: string) => void;
  /** Callback when voice input error occurs */
  onVoiceError?: (errorType: SpeechRecognitionErrorType, message: string) => void;
  /** Whether to show the voice input button (defaults to true if supported) */
  showVoiceButton?: boolean;
  /** Additional classes for the container */
  containerClassName?: string;
}

/**
 * Textarea component with integrated voice input button.
 * Combines a textarea with a microphone button for speech-to-text.
 *
 * Features:
 * - Shows interim results as user speaks
 * - Appends final results to existing text
 * - Handles permission denial gracefully
 * - 10-second timeout for silence
 *
 * @example
 * ```tsx
 * const [description, setDescription] = useState('');
 * <VoiceTextarea
 *   value={description}
 *   onChange={setDescription}
 *   placeholder="Description"
 *   rows={3}
 * />
 * ```
 */
export const VoiceTextarea = React.memo(function VoiceTextarea({
  value,
  onChange,
  onVoiceError,
  showVoiceButton = true,
  containerClassName,
  className,
  disabled,
  ...textareaProps
}: VoiceTextareaProps) {
  const [isListening, setIsListening] = useState(false);
  const preVoiceValueRef = useRef('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleTextareaChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      onChange(e.target.value);
    },
    [onChange]
  );

  const handleListeningChange = useCallback(
    (listening: boolean) => {
      if (listening) {
        // Store current value before voice input starts
        preVoiceValueRef.current = value;
      }
      setIsListening(listening);
    },
    [value]
  );

  const handleInterimResult = useCallback(
    (transcript: string) => {
      // Show interim results in the field
      // Append to pre-voice value with a space separator
      const preValue = preVoiceValueRef.current;
      const separator = preValue && !preValue.endsWith(' ') && !preValue.endsWith('\n') ? ' ' : '';
      onChange(preValue + separator + transcript);
    },
    [onChange]
  );

  const handleFinalResult = useCallback(
    (transcript: string) => {
      // Append final result to pre-voice value
      const preValue = preVoiceValueRef.current;
      const separator = preValue && !preValue.endsWith(' ') && !preValue.endsWith('\n') ? ' ' : '';
      const newValue = preValue + separator + transcript;
      onChange(newValue);
      preVoiceValueRef.current = newValue; // Update for potential continued speech
      // Focus textarea after voice capture
      textareaRef.current?.focus();
    },
    [onChange]
  );

  return (
    <div className={cn('relative', containerClassName)}>
      <Textarea
        ref={textareaRef}
        value={value}
        onChange={handleTextareaChange}
        disabled={disabled}
        className={cn(showVoiceButton && 'pr-10', className)}
        {...textareaProps}
      />
      {showVoiceButton && (
        <VoiceInputButton
          onInterimResult={handleInterimResult}
          onFinalResult={handleFinalResult}
          onError={onVoiceError}
          onListeningChange={handleListeningChange}
          disabled={disabled}
          className="absolute right-1 top-1 h-8 w-8"
          aria-label={
            isListening
              ? 'Stop voice input'
              : `Voice input for ${textareaProps['aria-label'] || textareaProps.placeholder || 'text area'}`
          }
        />
      )}
    </div>
  );
});

VoiceTextarea.displayName = 'VoiceTextarea';
