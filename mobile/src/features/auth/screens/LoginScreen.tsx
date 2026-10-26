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
  const { colors } = useTheme();
  const { requestLogin } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [helpModalVisible, setHelpModalVisible] = useState(false);

  const isFormValid = identifier.trim().length > 0;

  const handleSubmit = async () => {
    if (loading) return;
    Keyboard.dismiss();

    const trimmed = identifier.trim().toLowerCase();
    if (!trimmed) {
      setErrorMessage('Please enter your email, username, or phone');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await requestLogin(trimmed);
      onSuccess(res);
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Failed to send login code. Please try again.'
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
              Login to TemariCom
            </Text>

            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm text-center mt-2 px-2 leading-relaxed"
            >
              Enter your email, username, or phone number to sign in.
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
              EMAIL, USERNAME, OR PHONE
            </Text>

            {/* Input Field */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-row items-center border rounded-xl px-3.5 py-3.5 mb-3"
            >
              <Ionicons
                name="person-outline"
                size={20}
                color={colors.iconSecondary}
                style={{ marginRight: 10 }}
              />
              <TextInput
                value={identifier}
                onChangeText={(text) => {
                  setIdentifier(text);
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
              {identifier.length > 0 && (
                <Pressable
                  onPress={() => setIdentifier('')}
                  className="p-1 active:opacity-70"
                >
                  <Ionicons name="close-circle" size={18} color={colors.iconSecondary} />
                </Pressable>
              )}
            </View>

            {/* Error Message Box */}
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

            {/* Continue Action Button */}
            <Pressable
              onPress={isFormValid && !loading ? handleSubmit : undefined}
              disabled={!isFormValid || loading}
              style={{
                backgroundColor: colors.active,
                opacity: isFormValid ? 1 : 0.5,
              }}
              className="w-full py-3.5 rounded-xl items-center justify-center active:opacity-80"
              accessibilityRole="button"
              accessibilityLabel="Continue to sign in"
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.activeText} />
              ) : (
                <Text
                  style={{ color: colors.activeText }}
                  className="text-sm font-bold"
                >
                  Continue
                </Text>
              )}
            </Pressable>
          </View>

          {/* Footer: Switch to Register */}
          <View className="flex-row items-center justify-center mt-6">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm"
            >
              Don't have an account?{' '}
            </Text>
            <Pressable
              onPress={onSwitchToRegister}
              className="py-1 active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Create account"
            >
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold underline"
              >
                Create one
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Help / FAQ Modal */}
      <AuthHelpModal
        visible={helpModalVisible}
        type="login"
        onClose={() => setHelpModalVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

export default LoginScreen;
