import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface ChatFABsProps {
  onCameraPress?: () => void;
  onComposePress?: () => void;
}

export const ChatFABs: React.FC<ChatFABsProps> = ({ onCameraPress, onComposePress }) => {
  const { isDark } = useTheme();

  return (
    <View className="absolute bottom-6 right-5 items-center gap-y-3 z-30">
      {/* Camera FAB */}
      <TouchableOpacity
        onPress={onCameraPress}
        activeOpacity={0.85}
        className="w-12 h-12 rounded-full bg-gray-100 dark:bg-[#1E2228] items-center justify-center shadow-lg shadow-black/30 border border-gray-200 dark:border-gray-800"
      >
        <Ionicons
          name="camera-outline"
          size={22}
          color={isDark ? '#F2F3F5' : '#17191D'}
        />
      </TouchableOpacity>

      {/* Compose / Pencil FAB */}
      <TouchableOpacity
        onPress={onComposePress}
        activeOpacity={0.85}
        className="w-14 h-14 rounded-full bg-primary items-center justify-center shadow-xl shadow-red-500/30"
      >
        <Ionicons
          name="pencil"
          size={24}
          color="#FFFFFF"
        />
      </TouchableOpacity>
    </View>
  );
};

