'use client';

import React, { useCallback, useState, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import type { SpeechRecognitionErrorType } from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';

export interface VoiceInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  /** Current input value */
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
 * Input component with integrated voice input button.
 * Combines a text input with a microphone button for speech-to-text.
 *
 * Features:
 * - Shows interim results as user speaks
 * - Appends final results to existing text
 * - Handles permission denial gracefully
 * - 10-second timeout for silence
 *
 * @example
 * ```tsx
 * const [name, setName] = useState('');
 * <VoiceInput
 *   value={name}
 *   onChange={setName}
 *   placeholder="Item name"
 * />
 * ```
 */
export const VoiceInput = React.memo(function VoiceInput({
  value,
  onChange,
  onVoiceError,
  showVoiceButton = true,
  containerClassName,
  className,
  disabled,
  ...inputProps
}: VoiceInputProps) {
  const [isListening, setIsListening] = useState(false);
  const preVoiceValueRef = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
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
      const separator = preValue && !preValue.endsWith(' ') ? ' ' : '';
      onChange(preValue + separator + transcript);
    },
    [onChange]
  );

  const handleFinalResult = useCallback(
    (transcript: string) => {
      // Append final result to pre-voice value
      const preValue = preVoiceValueRef.current;
      const separator = preValue && !preValue.endsWith(' ') ? ' ' : '';
      const newValue = preValue + separator + transcript;
      onChange(newValue);
      preVoiceValueRef.current = newValue; // Update for potential continued speech
      // Focus input after voice capture
      inputRef.current?.focus();
    },
    [onChange]
  );

  return (
    <div className={cn('relative', containerClassName)}>
      <Input
        ref={inputRef}
        value={value}
        onChange={handleInputChange}
        disabled={disabled}
        className={cn(showVoiceButton && 'pr-10', className)}
        {...inputProps}
      />
      {showVoiceButton && (
        <VoiceInputButton
          onInterimResult={handleInterimResult}
          onFinalResult={handleFinalResult}
          onError={onVoiceError}
          onListeningChange={handleListeningChange}
          disabled={disabled}
          className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
          aria-label={
            isListening
              ? 'Stop voice input'
              : `Voice input for ${inputProps['aria-label'] || inputProps.placeholder || 'text field'}`
          }
        />
      )}
    </div>
  );
});

VoiceInput.displayName = 'VoiceInput';
