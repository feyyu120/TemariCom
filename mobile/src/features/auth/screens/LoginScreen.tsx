import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  Image,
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
  const { colors, isDark } = useTheme();
  const { requestLogin } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [helpModalVisible, setHelpModalVisible] = useState(false);

  const isFormValid = identifier.trim().length > 0;

  const handleSubmit = async () => {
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

          {/* Hero Header */}
          <View className="items-center mb-6">
            <View className="w-16 h-16 rounded-2xl bg-black border border-[#232B3A] items-center justify-center mb-4 shadow-sm overflow-hidden">
              <Image
                source={require('@assets/logo.png')}
                className="w-11 h-11"
                resizeMode="contain"
              />
            </View>

            <Text className="text-2xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary text-center">
              Login to TemariCom
            </Text>


            <Text className="text-sm text-textSecondary-light dark:text-[#9EA4B0] text-center mt-2 px-2 leading-relaxed">
              Enter your email, username, or phone number to sign in.
            </Text>
          </View>

          {/* Form Card Container */}
          <View className="p-5 rounded-3xl bg-surface-light dark:bg-surface border border-border-light dark:border-border shadow-sm">
            {/* Field Label */}
            <Text className="text-[11px] font-bold uppercase tracking-wider text-textSecondary-light dark:text-[#8E95A3] mb-2.5">
              EMAIL, USERNAME, OR PHONE
            </Text>

            {/* Input Field */}
            <View className="flex-row items-center bg-background-light dark:bg-background border border-border-light dark:border-border rounded-xl px-3.5 py-3.5 mb-3">
              <Ionicons
                name="person-outline"
                size={20}
                color="#8E95A3"
                style={{ marginRight: 10 }}
              />
              <TextInput
                value={identifier}
                onChangeText={(text) => {
                  setIdentifier(text);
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
              {identifier.length > 0 && (
                <Pressable
                  onPress={() => setIdentifier('')}
                  className="p-1 active:opacity-70"
                >
                  <Ionicons name="close-circle" size={18} color="#6B7280" />
                </Pressable>
              )}
            </View>

            {/* Error Message Box */}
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

            {/* Continue Action Button */}
            <Pressable
              onPress={isFormValid && !loading ? handleSubmit : undefined}
              disabled={!isFormValid || loading}
              className={`w-full py-3.5 rounded-xl items-center justify-center ${
                isFormValid
                  ? 'bg-[#2A354A] dark:bg-[#253043] border border-transparent active:opacity-80'
                  : 'bg-[#1C2230] dark:bg-[#1A212E] border border-transparent opacity-60'
              }`}
              accessibilityRole="button"
              accessibilityLabel="Continue to sign in"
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
                  Continue
                </Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* Footer: Switch to Register */}
        <View className="flex-row items-center justify-center py-4">
          <Text className="text-sm text-textSecondary-light dark:text-[#9EA4B0]">
            Don't have an account?{' '}
          </Text>
          <Pressable
            onPress={onSwitchToRegister}
            className="py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Create account"
          >
            <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary underline">
              Create one
            </Text>
          </Pressable>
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
