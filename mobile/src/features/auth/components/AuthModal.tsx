import React from 'react';
import { Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { GoogleLoginScreen } from '@/features/auth/screens/GoogleLoginScreen';
import { AuthSessionResponse } from '@/features/auth/types';

export interface AuthModalProps {
  visible: boolean;
  initialStep?: string; // Kept optional for backward compatibility
  onClose: () => void;
  onSuccess?: (session?: AuthSessionResponse, isRegistration?: boolean) => void;
}

function AuthModalContent({
  visible,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const router = useRouter();

  const handleAuthComplete = (session: AuthSessionResponse) => {
    const needsProfileSetup = !session?.user?.username?.trim();
    onClose();
    if (onSuccess) {
      onSuccess(session, needsProfileSetup);
    }
    if (needsProfileSetup) {
      setTimeout(() => {
        router.push('/(tabs)/profile?setup=true');
      }, 150);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <GoogleLoginScreen
        onSuccess={handleAuthComplete}
        onClose={onClose}
      />
    </Modal>
  );
}

export function AuthModal(props: AuthModalProps) {
  if (!props.visible) return null;
  return <AuthModalContent {...props} />;
}
