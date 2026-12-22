import React, { memo } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export const HELP_SUPPORT_EMAIL = 'contact@temaricom.tech';

interface HelpSupportModalProps {
  visible: boolean;
  onClose: () => void;
}

const HelpSupportModalContent = memo(function HelpSupportModalContent({
  onClose,
}: Omit<HelpSupportModalProps, 'visible'>) {
  const { colors, isDark } = useTheme();
  const iconBg = isDark ? '#1F2430' : '#F1F3F6';

  const handleEmailSupport = () => {
    Linking.openURL(`mailto:${HELP_SUPPORT_EMAIL}`).catch(() => {
      Alert.alert('Unable to Open Link', `Please email ${HELP_SUPPORT_EMAIL}`);
    });
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 items-center justify-center bg-black/75 px-5">
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
          className="w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden"
        >
          <View
            style={{ borderBottomColor: colors.border }}
            className="flex-row items-center justify-between px-4 py-3.5 border-b"
          >
            <View className="flex-row items-center flex-1 mr-2">
              <View
                style={{ backgroundColor: iconBg }}
                className="w-8 h-8 rounded-lg items-center justify-center mr-2.5"
              >
                <Ionicons
                  name="help-circle-outline"
                  size={17}
                  color={colors.iconPrimary}
                />
              </View>
              <Text
                numberOfLines={1}
                style={{ color: colors.textPrimary }}
                className="text-base font-bold flex-1"
              >
                Help & Support
              </Text>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="p-1 active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="Close Help and Support"
            >
              <Ionicons name="close" size={20} color={colors.iconPrimary} />
            </Pressable>
          </View>

          <View className="p-4">
            <Pressable
              onPress={handleEmailSupport}
              style={{
                backgroundColor: isDark ? '#171A20' : '#F8FAFC',
                borderColor: colors.border,
              }}
              className="flex-row items-center justify-between px-4 py-3.5 rounded-2xl border mb-4 active:opacity-75"
              accessibilityRole="link"
              accessibilityLabel={`Email ${HELP_SUPPORT_EMAIL}`}
            >
              <View className="flex-row items-center flex-1 mr-2">
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={colors.iconPrimary}
                  style={{ marginRight: 10 }}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold underline"
                >
                  {HELP_SUPPORT_EMAIL}
                </Text>
              </View>
              <Ionicons
                name="open-outline"
                size={16}
                color={colors.iconSecondary}
              />
            </Pressable>

            <Pressable
              onPress={onClose}
              style={{ backgroundColor: colors.active }}
              className="w-full py-2.5 rounded-xl items-center justify-center active:opacity-85 shadow-sm"
            >
              <Text
                style={{ color: colors.activeText }}
                className="font-bold text-xs"
              >
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
});

export function HelpSupportModal(props: HelpSupportModalProps) {
  if (!props.visible) return null;
  return <HelpSupportModalContent onClose={props.onClose} />;
}

export default HelpSupportModal;
