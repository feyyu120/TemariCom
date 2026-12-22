import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useInAppToast } from '@/context';
import { feedbackService } from '@/features/feedback/services/feedbackService';

const MIN_FEEDBACK_LENGTH = 3;
const MAX_FEEDBACK_LENGTH = 2000;

export interface FeedbackModalProps {
  visible: boolean;
  onClose: () => void;
}

export function FeedbackModal({ visible, onClose }: FeedbackModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useInAppToast();

  const [text, setText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
    }
  }, [visible]);

  const handleClose = useCallback(() => {
    if (submittingRef.current) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
      setIsSubmitting(false);
    }
    setErrorMessage(null);
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleChangeText = useCallback((value: string) => {
    setText(value);
    setErrorMessage((prev) => (prev ? null : prev));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (submittingRef.current) {
      return;
    }

    const trimmed = text.trim();
    if (trimmed.length < MIN_FEEDBACK_LENGTH) {
      setErrorMessage(`Please enter at least ${MIN_FEEDBACK_LENGTH} characters of feedback.`);
      return;
    }
    if (trimmed.length > MAX_FEEDBACK_LENGTH) {
      setErrorMessage(`Feedback must be at most ${MAX_FEEDBACK_LENGTH} characters.`);
      return;
    }

    Keyboard.dismiss();
    setErrorMessage(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await feedbackService.submitFeedback(
        { text: trimmed },
        { signal: controller.signal }
      );

      if (!isMountedRef.current || controller.signal.aborted) {
        return;
      }

      setText('');
      setErrorMessage(null);
      onClose();
      showToast({
        title: 'Feedback Sent',
        message: 'Thank you for sharing your feedback with TemariCom.',
        type: 'success',
        iconName: 'checkmark-circle',
        iconColor: '#10B981',
      });
    } catch (error: unknown) {
      if (!isMountedRef.current || controller.signal.aborted) {
        return;
      }
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Could not send feedback. Please try again.';
      setErrorMessage(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [onClose, showToast, text]);

  const trimmedLength = text.trim().length;
  const canSubmit = !isSubmitting && trimmedLength >= MIN_FEEDBACK_LENGTH && trimmedLength <= MAX_FEEDBACK_LENGTH;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 justify-end bg-black/60"
      >
        <Pressable
          className="flex-1"
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Close feedback modal"
        />

        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            paddingBottom: insets.bottom > 0 ? insets.bottom + 8 : 20,
          }}
          className="w-full rounded-t-3xl border-t px-5 pt-3 shadow-2xl"
        >
          {/* Sheet handle */}
          <View className="items-center mb-3">
            <View
              style={{ backgroundColor: colors.border }}
              className="w-10 h-1 rounded-full"
            />
          </View>

          {/* Header */}
          <View
            style={{ borderColor: colors.borderSubtle }}
            className="flex-row items-center justify-between pb-3 mb-4 border-b"
          >
            <View className="flex-1 pr-3">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold"
              >
                Send Feedback
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs mt-0.5"
              >
                Share suggestions, issues, or ideas to improve TemariCom
              </Text>
            </View>

            <Pressable
              onPress={handleClose}
              className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Dismiss feedback dialog"
            >
              <Ionicons name="close" size={22} color={colors.iconSecondary} />
            </Pressable>
          </View>

          {/* Single feedback text area */}
          <View className="mb-3">
            <TextInput
              value={text}
              onChangeText={handleChangeText}
              multiline
              maxLength={MAX_FEEDBACK_LENGTH}
              textAlignVertical="top"
              editable={!isSubmitting}
              placeholder="Write your feedback about the app..."
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel="App feedback message"
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: errorMessage ? colors.danger : colors.border,
                color: colors.textPrimary,
                minHeight: 130,
                maxHeight: 220,
              }}
              className="p-3.5 rounded-xl border text-sm leading-5"
            />

            <View className="flex-row items-center justify-between mt-1.5 px-0.5">
              <Text
                style={{ color: colors.textTertiary }}
                className="text-[11px]"
              >
                Minimum {MIN_FEEDBACK_LENGTH} characters
              </Text>
              <Text
                style={{
                  color:
                    text.length >= MAX_FEEDBACK_LENGTH
                      ? colors.danger
                      : colors.textTertiary,
                }}
                className="text-[11px] font-medium"
              >
                {text.length}/{MAX_FEEDBACK_LENGTH}
              </Text>
            </View>
          </View>

          {/* Recoverable error banner */}
          {errorMessage ? (
            <View
              style={{
                backgroundColor: 'rgba(229, 57, 53, 0.1)',
                borderColor: 'rgba(229, 57, 53, 0.35)',
              }}
              className="flex-row items-center px-3 py-2.5 rounded-xl border mb-3"
              accessibilityLiveRegion="polite"
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={colors.danger}
                style={{ marginRight: 8 }}
              />
              <Text
                style={{ color: colors.danger }}
                className="text-xs font-medium flex-1"
              >
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {/* Submit button */}
          <Pressable
            onPress={handleSubmit}
            disabled={!canSubmit}
            style={{
              backgroundColor: colors.active,
              opacity: canSubmit ? 1 : 0.55,
            }}
            className="w-full py-3.5 rounded-xl items-center justify-center flex-row active:opacity-85"
            accessibilityRole="button"
            accessibilityLabel="Submit feedback"
            accessibilityState={{ disabled: !canSubmit, busy: isSubmitting }}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={colors.activeText} />
            ) : (
              <>
                <Ionicons
                  name="send"
                  size={16}
                  color={colors.activeText}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{ color: colors.activeText }}
                  className="text-sm font-bold"
                >
                  Submit Feedback
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default FeedbackModal;
