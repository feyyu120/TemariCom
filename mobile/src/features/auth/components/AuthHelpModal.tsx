import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export interface AuthHelpModalProps {
  visible: boolean;
  type: 'register' | 'login';
  onClose: () => void;
}

interface FAQItem {
  question: string;
  answer: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const AuthHelpModal: React.FC<AuthHelpModalProps> = ({
  visible,
  type,
  onClose,
}) => {
  const { colors, isDark } = useTheme();

  const registerFAQs: FAQItem[] = [
    {
      question: '1. How can I register?',
      answer:
        'Enter your valid email address (personal or university email).\nWe will send a 6-digit verification code to confirm your email.',
      icon: 'person-add-outline',
    },
    {
      question: '2. How can I get my OTP code?',
      answer:
        'We will send the 6-digit verification code directly to your email.\nPlease check your Inbox (and your Spam or Promotions folder if not found within a few seconds).',
      icon: 'mail-outline',
    },
    {
      question: '3. What happens after email verification?',
      answer:
        'You will be redirected to the Profile Setup screen where you can choose your username, campus, department, and phone number.\nYou can also skip setup and complete it anytime later in your profile!',
      icon: 'sparkles-outline',
    },
    {
      question: '4. Is registration completely free?',
      answer:
        'Yes! TemariCom is 100% free for all university students, tutors, and academic communities across Ethiopia.',
      icon: 'shield-checkmark-outline',
    },
  ];

  const loginFAQs: FAQItem[] = [
    {
      question: '1. How can I sign in?',
      answer:
        'Enter your registered email address, username, or phone number (if you have already added your phone in your profile).',
      icon: 'log-in-outline',
    },
    {
      question: '2. How can I get my login OTP code?',
      answer:
        '• If you have an active session on another device, we will send an in-app verification code to your TemariCom app.\n• If you do not have an active session, we will send the verification code directly to your email.',
      icon: 'key-outline',
    },
    {
      question: '3. What if I do not receive the code?',
      answer:
        'Make sure your email address was typed correctly and check your Spam folder.\nYou can request a new code once the 60-second resend countdown expires.',
      icon: 'refresh-outline',
    },
    {
      question: '4. Is Two-Step Verification available?',
      answer:
        'Yes! You can enable Two-Step Verification with a custom password inside your Account & Security settings at any time.',
      icon: 'lock-closed-outline',
    },
  ];

  const faqs = type === 'register' ? registerFAQs : loginFAQs;
  const title = type === 'register' ? 'Registration FAQ' : 'Sign In FAQ';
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
              <Text className="font-semibold text-textPrimary-light dark:text-textPrimary underline">
                contact@temaricom.com
              </Text>
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

export default AuthHelpModal;

