import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card } from '@/components/common';
import { useTheme } from '@/theme';
import { OTPInput } from '../components/OTPInput';
import { useAuth } from '../context/AuthContext';
import { AuthPurpose, AuthSessionResponse } from '../types';

export interface OTPScreenProps {
  identifier: string;
  purpose: AuthPurpose;
  channel?: 'app' | 'email';
  hasActiveSessions?: boolean;
  expiresIn?: number;
  registrationMeta?: { email?: string; phone?: string };
  onSuccess: (session: AuthSessionResponse) => void;
  onBack: () => void;
}

export function OTPScreen({
  identifier,
  purpose,
  channel = 'email',
  hasActiveSessions = false,
  expiresIn = 300,
  registrationMeta,
  onSuccess,
  onBack,
}: OTPScreenProps) {
  const { colors, isDark } = useTheme();
  const { verifyOTP, requestLogin, requestRegister } = useAuth();

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(expiresIn);

  // Synchronize timer whenever server expiresIn changes
  useEffect(() => {
    if (expiresIn && expiresIn > 0) {
      setTimeLeft(expiresIn);
    }
  }, [expiresIn]);

  // Countdown timer
  useEffect(() => {
    if (timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleVerify = async (codeToVerify: string = code) => {
    if (codeToVerify.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit code');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      const session = await verifyOTP(identifier, codeToVerify, purpose, registrationMeta);
      onSuccess(session);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid or expired code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    if (errorMessage) setErrorMessage(null);

    // Auto-submit when user finishes entering all 6 digits
    if (newCode.length === 6) {
      handleVerify(newCode);
    }
  };

  const handleResend = async () => {
    if (timeLeft > 0 || resending) return;

    try {
      setResending(true);
      setErrorMessage(null);
      let res;
      if (purpose === 'registration') {
        res = await requestRegister(identifier);
      } else {
        res = await requestLogin(identifier);
      }
      setTimeLeft(res?.expires_in || expiresIn || 300);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to resend code. Please try again later.');
    } finally {
      setResending(false);
    }
  };

  const isAppChannel = channel === 'app';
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
        {/* Back Button */}
        <Pressable
          onPress={onBack}
          className="self-start p-2 -ml-2 mb-4 rounded-full active:opacity-70 flex-row items-center"
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={24} color={iconColor} />
          <Text className="ml-1 text-sm font-medium text-textSecondary-light dark:text-textSecondary">
            Back
          </Text>
        </Pressable>

        {/* Brand Header */}
        <View className="items-center mb-6">
          <View className="w-16 h-16 rounded-2xl bg-active items-center justify-center mb-4 border border-border-light dark:border-border">
            <Ionicons
              name={isAppChannel ? 'phone-portrait-outline' : 'mail-open-outline'}
              size={30}
              color={colors.activeText}
            />
          </View>

          <Text className="text-2xl font-bold text-textPrimary-light dark:text-textPrimary tracking-tight">
            Verification Code
          </Text>

          {/* Dynamic Instructions based on Channel */}
          {isAppChannel ? (
            <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center mt-2 px-2 leading-relaxed">
              We detected an active session on your other device. Please check your{' '}
              <Text className="font-semibold text-textPrimary-light dark:text-textPrimary">
                TemariCom app
              </Text>{' '}
              for the 6-digit verification code.
            </Text>
          ) : (
            <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center mt-2 px-2 leading-relaxed">
              We sent a 6-digit code to{' '}
              <Text className="font-semibold text-textPrimary-light dark:text-textPrimary">
                {identifier}
              </Text>
            </Text>
          )}
        </View>

        {/* OTP Input Card */}
        <Card className="mb-6">
          <OTPInput
            length={6}
            value={code}
            onChange={handleCodeChange}
            error={!!errorMessage}
            disabled={loading}
          />

          {/* Error Message Box */}
          {errorMessage && (
            <View className="flex-row items-center mt-1 p-2.5 rounded-medium bg-danger/10 border border-danger/20">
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

          {/* Submit / Verify Button */}
          <Button
            title="Verify & Continue"
            variant="primary"
            size="lg"
            loading={loading}
            disabled={code.length !== 6}
            onPress={() => handleVerify()}
            className="mt-4"
          />

          {/* Resend Section */}
          <View className="items-center mt-5 pt-3 border-t border-border-light dark:border-border">
            {timeLeft > 0 ? (
              <Text className="text-xs text-textSecondary-light dark:text-textSecondary">
                Resend code in{' '}
                <Text className="font-bold text-textPrimary-light dark:text-textPrimary">
                  {formatTimer(timeLeft)}
                </Text>
              </Text>
            ) : (
              <Pressable
                onPress={handleResend}
                disabled={resending}
                className="py-1 px-3 rounded-small active:opacity-70"
              >
                <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary underline">
                  {resending ? 'Sending...' : 'Resend Code'}
                </Text>
              </Pressable>
            )}
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

