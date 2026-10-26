import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { AuthHelpModal } from '../components/AuthHelpModal';
import { useAuth } from '../context/AuthContext';
import { SendOTPResponse } from '../types';

export interface RegisterScreenProps {
  onSuccess: (details: SendOTPResponse, meta?: { email?: string; phone?: string }) => void;
  onSwitchToLogin: () => void;
  onClose?: () => void;
}

export function RegisterScreen({
  onSuccess,
  onSwitchToLogin,
  onClose,
}: RegisterScreenProps) {
  const { colors } = useTheme();
  const { requestRegister } = useAuth();

  const [email, setEmail] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [helpModalVisible, setHelpModalVisible] = useState(false);

  // Email format validation
  const isValidEmail = (val: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(val.trim());
  };

  const isFormValid = agreedToTerms && isValidEmail(email);

  const handleSubmit = async () => {
    if (loading) return;
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setErrorMessage('Please enter your email address');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address (e.g. student@gmail.com)');
      return;
    }

    if (!agreedToTerms) {
      setErrorMessage('Please agree to the Terms of Service and Privacy Policy');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await requestRegister(trimmedEmail);
      onSuccess(res, {
        email: trimmedEmail,
      });
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Failed to send verification code. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ backgroundColor: colors.background }}
      className="flex-1"
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingVertical: 16,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar: Close (Left) + FAQ Help (Right) */}
        <View className="flex-row items-center justify-between mb-4">
          {onClose ? (
            <Pressable
              onPress={onClose}
              className="p-2 -ml-2 rounded-full active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={24} color={colors.iconPrimary} />
            </Pressable>
          ) : (
            <View className="w-8" />
          )}

          <Pressable
            onPress={() => setHelpModalVisible(true)}
            className="p-2 -mr-2 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Help and FAQ"
          >
            <Ionicons
              name="help-circle-outline"
              size={24}
              color={colors.iconPrimary}
            />
          </Pressable>
        </View>

        {/* Upper Centered Content */}
        <View className="pt-4">
          {/* Hero Header */}
          <View className="items-center mb-6">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-2xl font-bold tracking-tight text-center"
            >
              Register to TemariCom
            </Text>

            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm text-center mt-2 px-2 leading-relaxed"
            >
              Connect with students, tutors and campus life across Ethiopia.
            </Text>
          </View>

          {/* Form Card Container */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="p-5 rounded-3xl border shadow-sm"
          >
            {/* Field Label */}
            <Text
              style={{ color: colors.textSecondary }}
              className="text-[11px] font-bold uppercase tracking-wider mb-2.5"
            >
              EMAIL ADDRESS
            </Text>

            {/* Email Input Field */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-row items-center border rounded-xl px-3.5 py-3.5 mb-3"
            >
              <Ionicons
                name="mail-outline"
                size={20}
                color={colors.iconSecondary}
                style={{ marginRight: 10 }}
              />
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="e.g. student@gmail.com"
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="done"
                onSubmitEditing={() => Keyboard.dismiss()}
                style={{ color: colors.textPrimary }}
                className="flex-1 text-base"
                cursorColor={colors.textPrimary}
              />
              {email.length > 0 && (
                <Pressable
                  onPress={() => setEmail('')}
                  className="p-1 active:opacity-70"
                >
                  <Ionicons name="close-circle" size={18} color={colors.iconSecondary} />
                </Pressable>
              )}
            </View>

            {/* Error Message Alert Box */}
            {errorMessage && (
              <View className="flex-row items-center mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={colors.danger}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{ color: colors.danger }}
                  className="flex-1 text-xs font-medium leading-relaxed"
                >
                  {errorMessage}
                </Text>
              </View>
            )}

            {/* Create Account Action Button */}
            <Pressable
              onPress={isFormValid && !loading ? handleSubmit : undefined}
              disabled={!isFormValid || loading}
              style={{
                backgroundColor: colors.active,
                opacity: isFormValid ? 1 : 0.5,
              }}
              className="w-full py-3.5 rounded-xl items-center justify-center active:opacity-80"
              accessibilityRole="button"
              accessibilityLabel="Create Account"
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.activeText} />
              ) : (
                <Text
                  style={{ color: colors.activeText }}
                  className="text-sm font-bold"
                >
                  Create Account
                </Text>
              )}
            </Pressable>

            {/* Terms of Service & Privacy Policy Checkbox Row */}
            <Pressable
              onPress={() => setAgreedToTerms((prev) => !prev)}
              className="flex-row items-start mt-4 pt-1 active:opacity-75"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreedToTerms }}
              accessibilityLabel="Agree to Terms of Service and Privacy Policy"
            >
              {/* Checkbox Square */}
              <View
                style={{
                  backgroundColor: agreedToTerms ? colors.active : 'transparent',
                  borderColor: agreedToTerms ? colors.active : colors.border,
                }}
                className="w-5 h-5 rounded-md items-center justify-center mr-3 mt-0.5 border"
              >
                {agreedToTerms && (
                  <Ionicons name="checkmark" size={15} color={colors.activeText} />
                )}
              </View>

              {/* Terms Text */}
              <Text
                style={{ color: colors.textSecondary }}
                className="flex-1 text-sm leading-5"
              >
                I agree to the{' '}
                <Text
                  style={{ color: colors.textPrimary }}
                  className="underline font-semibold"
                >
                  Terms of Service
                </Text>{' '}
                and{' '}
                <Text
                  style={{ color: colors.textPrimary }}
                  className="underline font-semibold"
                >
                  Privacy Policy
                </Text>
                .
              </Text>
            </Pressable>
          </View>

          {/* Footer: Switch to Sign In */}
          <View className="flex-row items-center justify-center mt-6">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm"
            >
              Already have an account?{' '}
            </Text>
            <Pressable
              onPress={onSwitchToLogin}
              className="py-1 active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Sign in"
            >
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold underline"
              >
                Sign in
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Help / FAQ Modal */}
      <AuthHelpModal
        visible={helpModalVisible}
        type="register"
        onClose={() => setHelpModalVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

export default RegisterScreen;
