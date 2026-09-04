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

export interface LoginScreenProps {
  onSuccess: (details: SendOTPResponse) => void;
  onSwitchToRegister: () => void;
  onClose?: () => void;
}

export function LoginScreen({
  onSuccess,
  onSwitchToRegister,
  onClose,
}: LoginScreenProps) {
  const { colors, isDark } = useTheme();
  const { requestLogin } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    const trimmed = identifier.trim();
    if (!trimmed) {
      setErrorMessage('Please enter your email or phone number');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await requestLogin(trimmed);
      onSuccess(res);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send login code. Please try again.');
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
        {/* Close Button if in modal */}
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
            Welcome Back
          </Text>
          <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center mt-1.5 px-4">
            Enter your  email or phone number to access your account.
          </Text>
        </View>

        {/* Input Card Container */}
        <Card className="mb-6">
          <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary-light dark:text-textSecondary mb-2">
            Email or Phone
          </Text>

          <View className="flex-row items-center bg-background-light dark:bg-background border border-border-light dark:border-border rounded-medium px-3.5 py-3">
            <Ionicons
              name="mail-outline"
              size={20}
              color={colors.textTertiary}
              style={{ marginRight: 10 }}
            />
            <TextInput
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="e.g. student@astu.edu.et"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
              className="flex-1 text-base text-textPrimary-light dark:text-textPrimary"
              cursorColor={colors.active}
            />
            {identifier.length > 0 && (
              <Pressable
                onPress={() => setIdentifier('')}
                className="p-1 active:opacity-70"
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={colors.textTertiary}
                />
              </Pressable>
            )}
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
            title="Continue"
            variant="primary"
            size="lg"
            loading={loading}
            onPress={handleSubmit}
            className="mt-5"
          />
        </Card>

        {/* Switch to Register */}
        <View className="flex-row items-center justify-center py-3">
          <Text className="text-sm text-textSecondary-light dark:text-textSecondary">
            Don't have an account?{' '}
          </Text>
          <Pressable onPress={onSwitchToRegister} className="active:opacity-70">
            <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary underline">
              Create one
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

