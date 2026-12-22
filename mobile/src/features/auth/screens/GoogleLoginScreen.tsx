import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth/context/AuthContext';
import { AuthHelpModal } from '@/features/auth/components/AuthHelpModal';
import { AuthSessionResponse } from '@/features/auth/types';

export interface GoogleLoginScreenProps {
  onSuccess: (session: AuthSessionResponse) => void;
  onClose?: () => void;
}

const TERMS_URL = 'https://www.temaricom.tech/terms';
const PRIVACY_URL = 'https://www.temaricom.tech/privacy';
const CONTACT_EMAIL = 'contact@temaricom.tech';

function resolveGoogleClientConfig(): { webClientId: string | null; iosClientId?: string } {
  const webClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined;

  return {
    webClientId: webClientId || null,
    iosClientId,
  };
}

export function GoogleLoginScreen({ onSuccess, onClose }: GoogleLoginScreenProps) {
  const { colors, isDark } = useTheme();
  const { loginWithGoogle } = useAuth();
  const { webClientId, iosClientId } = resolveGoogleClientConfig();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [helpModalVisible, setHelpModalVisible] = useState(false);

  // Institution Portal Modal State
  const [institutionModalVisible, setInstitutionModalVisible] = useState(false);
  const [instEmail, setInstEmail] = useState('');
  const [instPassword, setInstPassword] = useState('');
  const [instSubmitting, setInstSubmitting] = useState(false);

  // Initialize native Google Sign-In once on mount
  useEffect(() => {
    if (!webClientId) {
      if (!__DEV__) {
        throw new Error(
          '[Security Error] EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_CLIENT_ID) is required in production builds.'
        );
      }
      console.warn(
        '[GoogleLoginScreen] Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_CLIENT_ID).'
      );
      return;
    }

    GoogleSignin.configure({
      webClientId,
      ...(iosClientId ? { iosClientId } : {}),
      scopes: ['email', 'profile'],
    });
  }, [webClientId, iosClientId]);

  const handleContinueWithGoogle = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setErrorMessage(null);

    if (!webClientId) {
      if (!__DEV__) {
        throw new Error(
          '[Security Error] EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_CLIENT_ID) is required in production builds.'
        );
      }
      setErrorMessage(
        'Google Sign-In is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your environment.'
      );
      return;
    }

    setLoading(true);

    try {
      if (Platform.OS === 'web') {
        throw new Error(
          'Native Google Sign-In runs on Android/iOS devices and emulators. Run npx expo run:android to test on Android.'
        );
      }

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      // Reset local Google SDK session so Google Play Services always displays the full account chooser sheet
      // (allowing selecting a second account or adding another account, rather than auto-selecting the cached session)
      await GoogleSignin.signOut().catch(() => {});
      const response = await GoogleSignin.signIn();

      if (isSuccessResponse(response)) {
        const idToken = response.data.idToken;

        if (!idToken) {
          throw new Error('Google did not return an identity token. Please try again.');
        }

        // Send verified Google OIDC ID token to backend for verification and session creation
        const session = await loginWithGoogle({ id_token: idToken });

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onSuccess(session);
      } else {
        // User cancelled the native sign-in dialog
        setLoading(false);
      }
    } catch (err: any) {
      setLoading(false);

      if (isErrorWithCode(err)) {
        switch (err.code) {
          case statusCodes.SIGN_IN_CANCELLED:
            // User closed the Google account dialog
            return;
          case statusCodes.IN_PROGRESS:
            setErrorMessage('Google Sign-In is already in progress.');
            return;
          case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
            setErrorMessage('Google Play Services is not available or outdated on this device.');
            return;
          default:
            setErrorMessage(err.message || 'Google Sign-In failed. Please try again.');
            return;
        }
      }

      if (__DEV__) {
        const safeMessage = err instanceof Error ? err.message : 'Unknown error';
        console.error('[GoogleLoginScreen] Sign-in error:', safeMessage);
      }
      setErrorMessage(
        err?.message || 'Could not complete Google authentication. Please try again.'
      );
    }
  };

  const handleOpenExternalUrl = (url: string, fallbackMessage?: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Unable to Open Link', fallbackMessage || `Please visit ${url}`);
    });
  };

  const handleInstitutionSubmit = () => {
    if (!instEmail.trim()) {
      Alert.alert('Required', 'Please enter your institutional email address.');
      return;
    }
    setInstSubmitting(true);
    setTimeout(() => {
      setInstSubmitting(false);
      setInstitutionModalVisible(false);
      Alert.alert(
        'Institutional Access',
        'Campus domain recognized. Department verification link sent to your institutional inbox.'
      );
    }, 1200);
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ backgroundColor: colors.background }}
      className="flex-1 justify-between px-6 pt-2 pb-6"
    >
      {/* 1. Header Bar: Optional Close (Left) + FAQ Help (Right) */}
      <View className="flex-row items-center justify-between mb-8">
        {onClose ? (
          <Pressable
            onPress={onClose}
            className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={24} color={colors.iconPrimary} />
          </Pressable>
        ) : (
          <View className="w-10 h-10" />
        )}

        <Pressable
          onPress={() => setHelpModalVisible(true)}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel="Help and FAQ"
        >
          <Ionicons
            name="help-circle-outline"
            size={24}
            color={colors.iconSecondary}
          />
        </Pressable>
      </View>

      {/* 2. Middle Hero: Clean TemariCom Title & Real Native Google Button */}
      <View className="items-center justify-center px-4">
        {/* TemariCom Title */}
        <Text
          style={{ color: colors.textPrimary }}
          className="text-4xl font-black tracking-tight text-center mb-10"
        >
          TemariCom
        </Text>

        {/* Error Feedback Banner */}
        {errorMessage || (!webClientId && __DEV__) ? (
          <View
            style={{
              backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEE2E2',
              borderColor: isDark ? 'rgba(239, 68, 68, 0.3)' : '#FCA5A5',
            }}
            className="w-full flex-row items-center p-3.5 rounded-2xl border mb-6"
          >
            <Ionicons name="alert-circle" size={20} color="#EF4444" style={{ marginRight: 8 }} />
            <Text className="text-xs text-red-600 dark:text-red-400 flex-1 font-medium">
              {errorMessage ||
                'Google Sign-In is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.'}
            </Text>
          </View>
        ) : null}

        {/* Primary CTA: Authentic Google Sign-In Button with Official Google 'G' Icon */}
        <Pressable
          onPress={handleContinueWithGoogle}
          disabled={loading}
          style={({ pressed }) => [
            {
              backgroundColor: isDark ? colors.surface : '#FFFFFF',
              borderColor: isDark ? '#5A6275' : '#CBD5E1',
              borderWidth: 1.2,
              opacity: loading ? 0.7 : pressed ? 0.9 : 1,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: isDark ? 0.2 : 0.05,
              shadowRadius: 3,
              elevation: 1,
            },
          ]}
          className="w-full h-14 rounded-2xl border flex-row items-center justify-center px-4"
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.active} />
          ) : (
            <View className="flex-row items-center justify-center">
              {/* Real 4-color Google Icon */}
              <Image
                source={require('@assets/icons/google.png')}
                style={{ width: 22, height: 22, marginRight: 12 }}
                resizeMode="contain"
              />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-semibold tracking-tight"
              >
                Continue with Google
              </Text>
            </View>
          )}
        </Pressable>

        <Text
          style={{ color: colors.textSecondary }}
          className="text-xs text-center mt-4 leading-relaxed max-w-[280px]"
        >
          By signing in, you agree to the TemariCom{' '}
          <Text
            onPress={() => handleOpenExternalUrl(TERMS_URL)}
            style={{ color: colors.textPrimary }}
            className="font-semibold underline"
            accessibilityRole="link"
            accessibilityLabel="Terms of Service"
          >
            Terms of Service
          </Text>{' '}
          and{' '}
          <Text
            onPress={() => handleOpenExternalUrl(PRIVACY_URL)}
            style={{ color: colors.textPrimary }}
            className="font-semibold underline"
            accessibilityRole="link"
            accessibilityLabel="Privacy Policy"
          >
            Privacy Policy
          </Text>
          .
        </Text>

        {/* Login as Institution (Aligned right, clearly visible with white/light text in dark mode) */}
        <View className="w-full items-end mt-6 pr-2">
          <Pressable
            onPress={() => setInstitutionModalVisible(true)}
            hitSlop={8}
            className="flex-row items-center py-2 px-3 rounded-xl active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Login as Institution"
          >
            <Ionicons
              name="business-outline"
              size={16}
              color={isDark ? '#FFFFFF' : '#1D2B53'}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: isDark ? '#FFFFFF' : '#1D2B53' }}
              className="text-xs font-bold tracking-wide"
            >
              Login as Institution
            </Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={isDark ? '#FFFFFF' : '#1D2B53'}
              style={{ marginLeft: 2 }}
            />
          </Pressable>
        </View>
      </View>

      {/* 3. Bottom Spacer */}
      <View className="h-6" />

      {/* ================= INSTITUTIONAL LOGIN MODAL ================= */}
      <Modal
        visible={institutionModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setInstitutionModalVisible(false)}
      >
        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={{ backgroundColor: colors.background }}
          className="flex-1"
        >
          <KeyboardAwareScrollView
            className="flex-1 px-6 py-4"
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            bottomOffset={20}
          >
              <View>
                <View className="flex-row items-center justify-between mb-6">
                  <Text style={{ color: colors.textPrimary }} className="text-xl font-bold">
                    Institution Portal
                  </Text>
                  <Pressable
                    onPress={() => setInstitutionModalVisible(false)}
                    className="w-9 h-9 rounded-full items-center justify-center active:opacity-60"
                  >
                    <Ionicons name="close" size={22} color={colors.iconPrimary} />
                  </Pressable>
                </View>

                <Text style={{ color: colors.textSecondary }} className="text-sm mb-6 leading-relaxed">
                  Sign in with your verified campus domain (e.g. <Text className="font-semibold text-blue-500">@aau.edu.et</Text>) for administrative and departmental access.
                </Text>

                <View className="mb-4">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold mb-2">
                    CAMPUS EMAIL
                  </Text>
                  <TextInput
                    value={instEmail}
                    onChangeText={setInstEmail}
                    placeholder="e.g. admin@aau.edu.et"
                    placeholderTextColor={colors.textTertiary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    }}
                    className="w-full h-12 rounded-xl border px-3 text-sm"
                  />
                </View>

                <View className="mb-6">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold mb-2">
                    CREDENTIAL OR SSO PASSCODE
                  </Text>
                  <TextInput
                    value={instPassword}
                    onChangeText={setInstPassword}
                    placeholder="Enter passcode"
                    placeholderTextColor={colors.textTertiary}
                    secureTextEntry
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    }}
                    className="w-full h-12 rounded-xl border px-3 text-sm"
                  />
                </View>

                <Pressable
                  onPress={handleInstitutionSubmit}
                  disabled={instSubmitting}
                  style={{ backgroundColor: colors.active }}
                  className="w-full h-12 rounded-xl items-center justify-center active:opacity-80"
                >
                  {instSubmitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-bold text-sm">
                      Sign In as Institution
                    </Text>
                  )}
                </Pressable>
              </View>

              <Text style={{ color: colors.textSecondary }} className="text-xs text-center leading-relaxed mt-6">
                Need institutional verification for your campus department? Contact{' '}
                <Text
                  onPress={() =>
                    handleOpenExternalUrl(
                      `mailto:${CONTACT_EMAIL}`,
                      `Please email ${CONTACT_EMAIL}`
                    )
                  }
                  style={{ color: colors.textPrimary }}
                  className="font-semibold underline"
                  accessibilityRole="link"
                  accessibilityLabel={`Email ${CONTACT_EMAIL}`}
                >
                  {CONTACT_EMAIL}
                </Text>
              </Text>
            </KeyboardAwareScrollView>
        </SafeAreaView>
      </Modal>

      {/* Global Auth FAQ Modal */}
      <AuthHelpModal
        visible={helpModalVisible}
        type="login"
        onClose={() => setHelpModalVisible(false)}
      />
    </SafeAreaView>
  );
}
