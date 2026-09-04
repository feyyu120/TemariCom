import React, { useEffect, useRef } from 'react';
import {
  NativeSyntheticEvent,
  TextInput,
  TextInputKeyPressEventData,
  View,
} from 'react-native';
import { useTheme } from '@/theme';

export interface OTPInputProps {
  length?: number;
  value: string;
  onChange: (code: string) => void;
  error?: boolean;
  disabled?: boolean;
}

export function OTPInput({
  length = 6,
  value,
  onChange,
  error = false,
  disabled = false,
}: OTPInputProps) {
  const { colors } = useTheme();
  const inputRefs = useRef<(TextInput | null)[]>([]);

  // Array of digits
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    // Focus first empty input on mount
    const firstEmptyIndex = value.length < length ? value.length : length - 1;
    inputRefs.current[firstEmptyIndex]?.focus();
  }, []);

  const handleChangeText = (text: string, index: number) => {
    if (disabled) return;

    // Handle multi-character paste
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned.length > 1) {
      const newCode = cleaned.slice(0, length);
      onChange(newCode);
      const focusIndex = Math.min(newCode.length, length - 1);
      inputRefs.current[focusIndex]?.focus();
      return;
    }

    const singleDigit = cleaned.slice(-1);
    const newDigits = [...digits];
    newDigits[index] = singleDigit;
    const newCode = newDigits.join('').slice(0, length);
    onChange(newCode);

    // Auto-advance to next input if digit entered
    if (singleDigit && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (
    e: NativeSyntheticEvent<TextInputKeyPressEventData>,
    index: number
  ) => {
    if (e.nativeEvent.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        // Move back and clear previous digit
        const newDigits = [...digits];
        newDigits[index - 1] = '';
        onChange(newDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  return (
    <View className="flex-row justify-between items-center w-full my-4 px-1">
      {Array.from({ length }).map((_, index) => {
        const isFocused = value.length === index;
        const hasValue = !!digits[index];

        return (
          <View
            key={index}
            className={`w-12 h-14 rounded-medium items-center justify-center border-2 ${
              error
                ? 'border-danger bg-danger/10'
                : isFocused
                ? 'border-active bg-surface-elevated-light dark:bg-surface-elevated'
                : hasValue
                ? 'border-textPrimary-light dark:border-textPrimary bg-surface-light dark:bg-surface'
                : 'border-border-light dark:border-border bg-surface-light dark:bg-surface'
            }`}
          >
            <TextInput
              ref={(ref) => {
                inputRefs.current[index] = ref;
              }}
              value={digits[index]}
              onChangeText={(text) => handleChangeText(text, index)}
              onKeyPress={(e) => handleKeyPress(e, index)}
              keyboardType="number-pad"
              maxLength={length} // Allow paste into any box
              editable={!disabled}
              selectTextOnFocus
              className="text-2xl font-bold text-center w-full h-full text-textPrimary-light dark:text-textPrimary"
              textAlign="center"
              cursorColor={colors.active}
            />
          </View>
        );
      })}
    </View>
  );
}

