import React from 'react';
import { Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { GoogleLoginScreen } from '../screens/GoogleLoginScreen';

export interface AuthModalProps {
  visible: boolean;
  initialStep?: any; // Kept optional for backward compatibility
  onClose: () => void;
  onSuccess?: (session?: any, isRegistration?: boolean) => void;
}

export function AuthModal({
  visible,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const router = useRouter();

  const handleAuthComplete = () => {
    onClose();
    if (onSuccess) {
      onSuccess(undefined, true);
    }
    // As requested: user chooses email, authenticates, and is directed to profile edit/setup page!
    setTimeout(() => {
      router.push('/(tabs)/profile?setup=true');
    }, 150);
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
