import React, { memo } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LostFoundItem } from '@/features/lostfound/types';
import { LostFoundCard } from '@/features/lostfound/components/LostFoundCard';
import { useTheme } from '@/theme';

interface YourPostsModalProps {
  visible: boolean;
  items: LostFoundItem[];
  onClose: () => void;
  onSelectItem: (item: LostFoundItem) => void;
  onToggleSave?: (item: LostFoundItem) => void;
  savedItemIds: string[];
}

const YourPostsModalContent = memo(function YourPostsModalContent({
  visible,
  items,
  onClose,
  onSelectItem,
  onToggleSave,
  savedItemIds,
}: YourPostsModalProps) {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={{ backgroundColor: colors.background }}
        className="flex-1"
        edges={['top', 'bottom']}
      >
        {/* Header */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="flex-row items-center justify-between px-4 py-3 border-b"
        >
          <View className="flex-row items-center gap-2">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold"
            >
              Your Posts ({items.length})
            </Text>
          </View>

          <Pressable hitSlop={8} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>
        </View>

        {items.length === 0 ? (
          <View className="flex-1 items-center justify-center p-6">
            <Ionicons name="file-tray-outline" size={48} color={colors.textSecondary} />
            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold mt-3"
            >
              No Posts Yet
            </Text>
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm text-center mt-1.5 max-w-xs"
            >
              You haven&apos;t posted any lost or found items yet. Tap &quot;+ Post Item&quot; on the main screen to create one.
            </Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 16 }}
            renderItem={({ item }) => (
              <LostFoundCard
                item={item}
                isSaved={savedItemIds.includes(item.id)}
                onToggleSave={onToggleSave}
                onPress={() => {
                  onClose();
                  onSelectItem(item);
                }}
              />
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
});

export const YourPostsModal = memo(function YourPostsModal(props: YourPostsModalProps) {
  if (!props.visible) return null;
  return <YourPostsModalContent {...props} />;
});

