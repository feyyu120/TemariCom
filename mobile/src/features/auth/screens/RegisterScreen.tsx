import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card } from '@/components';
import { useTheme } from '@/theme';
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
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedEmail && !trimmedPhone) {
      setErrorMessage('Please enter your university email or phone number');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await requestRegister(
        trimmedEmail ? trimmedEmail : undefined,
        trimmedPhone ? trimmedPhone : undefined
      );
      onSuccess(res, {
        email: trimmedEmail || undefined,
        phone: trimmedPhone || undefined,
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send registration code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const iconColor = isDark ? colors.textPrimary : colors.textPrimary;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Close Button */}
        {onClose && (
          <Pressable
            onPress={onClose}
            className="self-end p-2 -mr-2 mb-2 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={24} color={iconColor} />
          </Pressable>
        )}

        {/* Brand Header */}
        <View className="items-center mb-8">
          <View className="w-16 h-16 rounded-2xl bg-active items-center justify-center mb-4 border border-border-light dark:border-border">
            <Text className="text-2xl font-bold text-active-text">TC</Text>
          </View>
          <Text className="text-2xl font-bold text-textPrimary-light dark:text-textPrimary tracking-tight">
            Join TemariCom
          </Text>
          <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center mt-1.5 px-4">
            Connect with students, tutors, marketplace, and campus life across Ethiopia.
          </Text>
        </View>

        {/* Form Card */}
        <Card className="mb-6">
          {/* Email Field */}
          <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary-light dark:text-textSecondary mb-2">
            University Email
          </Text>

          <View className="flex-row items-center bg-background-light dark:bg-background border border-border-light dark:border-border rounded-medium px-3.5 py-3 mb-4">
            <Ionicons
              name="school-outline"
              size={20}
              color={colors.textTertiary}
              style={{ marginRight: 10 }}
            />
            <TextInput
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="e.g. student@astu.edu.et"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
              className="flex-1 text-base text-textPrimary-light dark:text-textPrimary"
              cursorColor={colors.active}
            />
          </View>

          {/* Optional Phone Field */}
          <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary-light dark:text-textSecondary mb-2">
            Phone Number (Optional)
          </Text>

          <View className="flex-row items-center bg-background-light dark:bg-background border border-border-light dark:border-border rounded-medium px-3.5 py-3">
            <Ionicons
              name="call-outline"
              size={20}
              color={colors.textTertiary}
              style={{ marginRight: 10 }}
            />
            <TextInput
              value={phone}
              onChangeText={(text) => {
                setPhone(text);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="e.g. +251911223344"
              placeholderTextColor={colors.textTertiary}
              keyboardType="phone-pad"
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
              className="flex-1 text-base text-textPrimary-light dark:text-textPrimary"
              cursorColor={colors.active}
            />
          </View>

          {/* Error Message Box */}
          {errorMessage && (
            <View className="flex-row items-center mt-3 p-2.5 rounded-medium bg-danger/10 border border-danger/20">
              <Ionicons
                name="alert-circle"
                size={18}
                color={colors.danger}
                style={{ marginRight: 6 }}
              />
              <Text className="flex-1 text-xs font-medium text-danger">
                {errorMessage}
              </Text>
            </View>
          )}

          {/* Submit Button */}
          <Button
            title="Create Account"
            variant="primary"
            size="lg"
            loading={loading}
            onPress={handleSubmit}
            className="mt-5"
          />
        </Card>

        {/* Switch to Login */}
        <View className="flex-row items-center justify-center py-3">
          <Text className="text-sm text-textSecondary-light dark:text-textSecondary">
            Already have an account?{' '}
          </Text>
          <Pressable onPress={onSwitchToLogin} className="active:opacity-70">
            <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary underline">
              Sign in
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

