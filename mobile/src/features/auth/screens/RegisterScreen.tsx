import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  const { colors, isDark } = useTheme();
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

  const iconColor = isDark ? colors.textPrimary : colors.textPrimary;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-background-light dark:bg-background"
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingVertical: 16,
          justifyContent: 'space-between',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
          {/* Top Bar: Close (Left) + FAQ Help (Right) */}
          <View className="flex-row items-center justify-between mb-4">
            {onClose ? (
              <Pressable
                onPress={onClose}
                className="p-2 -ml-2 rounded-full active:opacity-70"
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={24} color={iconColor} />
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
                color={iconColor}
              />
            </Pressable>
          </View>

          {/* Hero Header: Stylized TC Logo Badge + Title + Subtitle */}
          <View className="items-center mb-6">
            <View className="w-16 h-16 rounded-2xl bg-black border border-[#232B3A] items-center justify-center mb-4 shadow-sm overflow-hidden">
              <Image
                source={require('@assets/logo.png')}
                className="w-11 h-11"
                resizeMode="contain"
              />
            </View>

            <Text className="text-2xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary text-center">
              Join TemariCom
            </Text>


            <Text className="text-sm text-textSecondary-light dark:text-[#9EA4B0] text-center mt-2 px-2 leading-relaxed">
              Connect with students, tutors and campus life across Ethiopia.
            </Text>
          </View>

          {/* Form Card Container */}
          <View className="p-5 rounded-3xl bg-surface-light dark:bg-surface border border-border-light dark:border-border shadow-sm">
            {/* Field Label */}
            <Text className="text-[11px] font-bold uppercase tracking-wider text-textSecondary-light dark:text-[#8E95A3] mb-2.5">
              EMAIL ADDRESS
            </Text>

            {/* Email Input Field */}
            <View className="flex-row items-center bg-background-light dark:bg-background border border-border-light dark:border-border rounded-xl px-3.5 py-3.5 mb-3">
              <Ionicons
                name="mail-outline"
                size={20}
                color="#8E95A3"
                style={{ marginRight: 10 }}
              />
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="e.g. student@gmail.com"
                placeholderTextColor="#6B7280"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="done"
                onSubmitEditing={isFormValid ? handleSubmit : undefined}
                className="flex-1 text-base text-textPrimary-light dark:text-textPrimary"
                cursorColor={isDark ? '#E6E9EE' : '#1A1D24'}
              />
              {email.length > 0 && (
                <Pressable
                  onPress={() => setEmail('')}
                  className="p-1 active:opacity-70"
                >
                  <Ionicons name="close-circle" size={18} color="#6B7280" />
                </Pressable>
              )}
            </View>

            {/* Error Message Alert Box */}
            {errorMessage && (
              <View className="flex-row items-center mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color="#EF4444"
                  style={{ marginRight: 8 }}
                />
                <Text className="flex-1 text-xs font-medium text-red-500 leading-relaxed">
                  {errorMessage}
                </Text>
              </View>
            )}

            {/* Create Account Action Button */}
            <Pressable
              onPress={isFormValid && !loading ? handleSubmit : undefined}
              disabled={!isFormValid || loading}
              className={`w-full py-3.5 rounded-xl items-center justify-center ${
                isFormValid
                  ? 'bg-[#2A354A] dark:bg-[#253043] border border-transparent active:opacity-80'
                  : 'bg-[#1C2230] dark:bg-[#1A212E] border border-transparent opacity-60'
              }`}
              accessibilityRole="button"
              accessibilityLabel="Create Account"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#E6E9EE" />
              ) : (
                <Text
                  className={`text-sm font-bold ${
                    isFormValid
                      ? 'text-activeText'
                      : 'text-textSecondary-light dark:text-[#6D7787]'
                  }`}
                >
                  Create Account
                </Text>
              )}
            </Pressable>

            {/* Terms of Service & Privacy Policy Radio Row */}
            <Pressable
              onPress={() => setAgreedToTerms((prev) => !prev)}
              className="flex-row items-start mt-4 pt-1 active:opacity-75"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreedToTerms }}
              accessibilityLabel="Agree to Terms of Service and Privacy Policy"
            >
              {/* Radio Circle */}
              <View
                className={`w-5 h-5 rounded-full items-center justify-center mr-3 mt-0.5 border ${
                  agreedToTerms
                    ? 'bg-active border-active'
                    : 'bg-transparent border-gray-400 dark:border-[#4B5565]'
                }`}
              >
                {agreedToTerms && (
                  <Ionicons name="checkmark" size={13} color={colors.activeText} />
                )}
              </View>

              {/* Terms Text */}
              <Text className="flex-1 text-xs leading-5 text-textSecondary-light dark:text-[#9EA4B0]">
                I agree to the{' '}
                <Text className="underline font-semibold text-textPrimary-light dark:text-textPrimary">
                  Terms of Service
                </Text>{' '}
                and{' '}
                <Text className="underline font-semibold text-textPrimary-light dark:text-textPrimary">
                  Privacy Policy
                </Text>
                .
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Footer: Switch to Sign In */}
        <View className="flex-row items-center justify-center py-4">
          <Text className="text-sm text-textSecondary-light dark:text-[#9EA4B0]">
            Already have an account?{' '}
          </Text>
          <Pressable
            onPress={onSwitchToLogin}
            className="py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Sign in"
          >
            <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary underline">
              Sign in
            </Text>
          </Pressable>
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
