import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export interface PremiumModalProps {
  visible: boolean;
  onClose: () => void;
  currentCount?: number;
}

export function PremiumModal({
  visible,
  onClose,
  currentCount = 2,
}: PremiumModalProps) {
  const { colors, isDark } = useTheme();

  const handleSubscribe = () => {
    // Premium checkout / waitlist action
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <Pressable
          className="flex-1"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss modal"
        />

        <View className="w-full max-h-[88%] rounded-t-3xl bg-surface-light dark:bg-[#12161F] border-t border-border-light dark:border-[#212836] p-6 pb-8 shadow-2xl">
          {/* Header pill handle */}
          <View className="items-center -mt-2 mb-4">
            <View className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-700" />
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Top Star/Crown Badge */}
            <View className="items-center mb-5">
              <View className="w-20 h-20 rounded-3xl bg-[#F59E0B]/15 dark:bg-[#F59E0B]/20 items-center justify-center mb-3.5 border border-[#F59E0B]/30 shadow-lg shadow-amber-500/20">
                <Ionicons name="star" size={38} color="#F59E0B" />
              </View>

              <View className="px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 mb-2">
                <Text className="text-[11px] font-bold tracking-wider text-[#F59E0B] uppercase">
                  TEMARICOM PREMIUM
                </Text>
              </View>

              <Text className="text-2xl font-bold tracking-tight text-textPrimary-light dark:text-textPrimary text-center">
                Unlimited Accounts
              </Text>

              <Text className="text-sm text-textSecondary-light dark:text-[#9EA4B0] text-center mt-2 px-3 leading-relaxed">
                You currently have{' '}
                <Text className="font-bold text-textPrimary-light dark:text-textPrimary">
                  {currentCount} of 2 free accounts
                </Text>{' '}
                connected. Subscribe to TemariCom Premium to unlock unlimited
                student accounts.
              </Text>
            </View>

            {/* Feature Perks List */}
            <View className="p-4 rounded-2xl bg-background-light dark:bg-[#0B0E14] border border-border-light dark:border-[#1E2534] mb-6 gap-3.5">
              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-xl bg-[#3B82F6]/15 items-center justify-center mr-3 border border-[#3B82F6]/25">
                  <Ionicons name="people" size={18} color="#3B82F6" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                    Unlimited Active Accounts
                  </Text>
                  <Text className="text-xs text-textSecondary-light dark:text-[#8E95A3]">
                    Switch between all your university & departmental profiles
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-xl bg-[#10B981]/15 items-center justify-center mr-3 border border-[#10B981]/25">
                  <Ionicons name="school" size={18} color="#10B981" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                    Cross-Campus Network
                  </Text>
                  <Text className="text-xs text-textSecondary-light dark:text-[#8E95A3]">
                    Join study groups & chats across multiple campuses
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 items-center justify-center mr-3 border border-[#8B5CF6]/25">
                  <Ionicons name="shield-checkmark" size={18} color="#8B5CF6" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                    Verified Gold Star Badge
                  </Text>
                  <Text className="text-xs text-textSecondary-light dark:text-[#8E95A3]">
                    Stand out in tutor searches and campus delivery
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-xl bg-[#EC4899]/15 items-center justify-center mr-3 border border-[#EC4899]/25">
                  <Ionicons name="flash" size={18} color="#EC4899" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary">
                    Priority Support & Delivery
                  </Text>
                  <Text className="text-xs text-textSecondary-light dark:text-[#8E95A3]">
                    Direct assistance and zero fees on campus delivery
                  </Text>
                </View>
              </View>
            </View>

            {/* Action Buttons */}
            <Pressable
              onPress={handleSubscribe}
              className="w-full py-4 rounded-2xl bg-[#F59E0B] active:opacity-90 items-center justify-center mb-3 shadow-md shadow-amber-500/25"
              accessibilityRole="button"
              accessibilityLabel="Subscribe to TemariCom Premium"
            >
              <Text className="text-base font-bold text-black tracking-tight">
                Subscribe to Premium
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              className="w-full py-3 rounded-2xl items-center justify-center active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Maybe later"
            >
              <Text className="text-sm font-semibold text-textSecondary-light dark:text-[#8E95A3]">
                Maybe Later
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default PremiumModal;
