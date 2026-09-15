import React, { useState } from 'react';
import { Modal, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LoginScreen } from '../screens/LoginScreen';
import { OTPScreen } from '../screens/OTPScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { AuthPurpose, AuthSessionResponse, SendOTPResponse } from '../types';

export type AuthFlowStep = 'login' | 'register' | 'otp';

export interface AuthModalProps {
  visible: boolean;
  initialStep?: 'login' | 'register';
  onClose: () => void;
  onSuccess?: (session: AuthSessionResponse, isRegistration?: boolean) => void;
}

export function AuthModal({
  visible,
  initialStep = 'login',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<AuthFlowStep>(initialStep);
  const [identifier, setIdentifier] = useState<string>('');
  const [purpose, setPurpose] = useState<AuthPurpose>('login');
  const [channel, setChannel] = useState<'app' | 'email'>('email');
  const [hasActiveSessions, setHasActiveSessions] = useState<boolean>(false);
  const [expiresIn, setExpiresIn] = useState<number>(300);
  const [registrationMeta, setRegistrationMeta] = useState<{ email?: string; phone?: string }>({});

  // Reset state on close or re-open
  const handleClose = () => {
    setStep(initialStep);
    setIdentifier('');
    setRegistrationMeta({});
    onClose();
  };

  const handleOTPSent = (
    details: SendOTPResponse,
    flowPurpose: AuthPurpose,
    meta?: { email?: string; phone?: string }
  ) => {
    setIdentifier(details.identifier);
    setPurpose(flowPurpose);
    setChannel(details.channel || 'email');
    setHasActiveSessions(details.has_active_sessions || false);
    setExpiresIn(details.expires_in || 300);
    if (meta) {
      setRegistrationMeta(meta);
    }
    setStep('otp');
  };

  const handleAuthComplete = (session: AuthSessionResponse) => {
    const isRegistration = purpose === 'registration';
    handleClose();
    if (onSuccess) {
      onSuccess(session, isRegistration);
    }
    if (isRegistration) {
      router.push('/(tabs)/profile?setup=true');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView className="flex-1 bg-background-light dark:bg-background">
        <View className="flex-1">
          {step === 'login' && (
            <LoginScreen
              onSuccess={(details) => handleOTPSent(details, 'login')}
              onSwitchToRegister={() => setStep('register')}
              onClose={handleClose}
            />
          )}

          {step === 'register' && (
            <RegisterScreen
              onSuccess={(details, meta) => handleOTPSent(details, 'registration', meta)}
              onSwitchToLogin={() => setStep('login')}
              onClose={handleClose}
            />
          )}

          {step === 'otp' && (
            <OTPScreen
              identifier={identifier}
              purpose={purpose}
              channel={channel}
              hasActiveSessions={hasActiveSessions}
              expiresIn={expiresIn}
              registrationMeta={registrationMeta}
              onSuccess={handleAuthComplete}
              onBack={() => setStep(purpose === 'registration' ? 'register' : 'login')}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

