import React from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export interface AuthHelpModalProps {
  visible: boolean;
  type?: 'register' | 'login';
  onClose: () => void;
}

interface FAQItem {
  question: string;
  answer: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const AUTH_FAQS: FAQItem[] = [
  {
    question: '1. How do I sign in or register?',
    answer:
      'Tap "Continue with Google" to pick your personal or university Google account.\nNew student accounts are created automatically with your Google profile.',
    icon: 'logo-google',
  },
  {
    question: '2. Can I use multiple Google accounts?',
    answer:
      'Yes! Each time you tap "Continue with Google", the account chooser lets you pick or add a different Google account.\nYou can also manage connected accounts in Profile Settings.',
    icon: 'people-outline',
  },
  {
    question: '3. What happens after signing in?',
    answer:
      'You will be directed to Profile Setup where you can choose your username, campus, department, and phone number.\nYou can also update these details anytime later in your profile.',
    icon: 'sparkles-outline',
  },
  {
    question: '4. How do institutions or campus partners sign in?',
    answer:
      'Tap "Login as Institution" below the Google button to access the Institution Portal using your verified campus or organizational email.',
    icon: 'business-outline',
  },
  {
    question: '5. Is TemariCom free and secure?',
    answer:
      'Yes! TemariCom is 100% free for students across Ethiopia. Your identity is verified through Google OpenID Connect and your session token is stored securely on your device.',
    icon: 'shield-checkmark-outline',
  },
];

const AuthHelpModalContent: React.FC<AuthHelpModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors } = useTheme();

  const faqs = AUTH_FAQS;
  const title = 'Sign In Help & FAQ';
  const iconColor = colors.iconPrimary;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView className="flex-1 bg-background-light dark:bg-background">
        {/* Modal Top Bar */}
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-border-light dark:border-border">
          {/* Return Back Button */}
          <Pressable
            onPress={onClose}
            className="p-1 -ml-1 flex-row items-center active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={iconColor} />
            <Text className="ml-2 text-base font-bold text-textPrimary-light dark:text-textPrimary">
              {title}
            </Text>
          </Pressable>

          {/* Close Icon Button */}
          <Pressable
            onPress={onClose}
            className="p-1.5 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Close FAQ"
          >
            <Ionicons name="close" size={22} color={iconColor} />
          </Pressable>
        </View>

        {/* FAQ Content List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          className="flex-1"
        >
          {/* Subtitle intro */}
          <Text className="text-xs font-semibold text-textSecondary-light dark:text-textSecondary uppercase tracking-wider mb-4">
            Frequently Asked Questions
          </Text>

          {/* FAQ Cards */}
          <View className="gap-3.5">
            {faqs.map((faq, index) => (
              <View
                key={`faq-${index}`}
                className="p-4 rounded-2xl bg-surface-light dark:bg-surface border border-border-light dark:border-border"
              >
                {/* Question Header */}
                <View className="flex-row items-center mb-2.5">
                  <View className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 items-center justify-center mr-2.5">
                    <Ionicons name={faq.icon} size={16} color={colors.iconPrimary} />
                  </View>
                  <Text className="flex-1 text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                    {faq.question}
                  </Text>
                </View>

                {/* Answer (Formatted with newlines) */}
                <Text className="text-xs leading-relaxed text-textSecondary-light dark:text-textSecondary pl-9">
                  {faq.answer}
                </Text>
              </View>
            ))}
          </View>

          {/* Help Contact Card */}
          <View className="mt-6 p-4 rounded-2xl bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border items-center">
            <Ionicons
              name="chatbubbles-outline"
              size={24}
              color={colors.iconPrimary}
              style={{ marginBottom: 6 }}
            />
            <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary mb-1">
              Still need help?
            </Text>
            <Text className="text-xs text-textSecondary-light dark:text-textSecondary text-center leading-relaxed">
              Contact our student support team anytime at{'\n'}
              <Text
                onPress={() => {
                  Linking.openURL('mailto:contact@temaricom.tech').catch(() => {});
                }}
                accessibilityRole="link"
                accessibilityLabel="Email contact@temaricom.tech"
                className="font-semibold text-textPrimary-light dark:text-textPrimary underline"
              >
                contact@temaricom.tech
              </Text>
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

export const AuthHelpModal: React.FC<AuthHelpModalProps> = (props) => {
  if (!props.visible) return null;
  return <AuthHelpModalContent {...props} />;
};

export default AuthHelpModal;

