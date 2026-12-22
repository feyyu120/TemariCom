import React, { memo, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LostFoundItem } from '@/features/lostfound/types';
import { resolveMediaUrl } from '@/services/storage/imageUploadService';
import { useAuth } from '@/features/auth/context/AuthContext';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useTheme } from '@/theme';

interface ItemDetailModalProps {
  item: LostFoundItem | null;
  visible: boolean;
  onClose: () => void;
  isSaved?: boolean;
  onToggleSave?: (item: LostFoundItem) => void;
  onStatusChange?: (itemId: string, newStatus: 'active' | 'resolved' | 'closed') => Promise<void>;
  onDeleteItem?: (itemId: string) => Promise<void>;
  onOpenChat?: (reporter: { id: string; username?: string; full_name?: string; avatar_url?: string }) => void;
}

const ItemDetailModalContent = memo(function ItemDetailModalContent({
  item,
  visible,
  onClose,
  isSaved = false,
  onToggleSave,
  onStatusChange,
  onDeleteItem,
  onOpenChat,
}: ItemDetailModalProps) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (!item) return null;

  const isOwner = Boolean(user?.id && item.user_id === user.id);
  const isLost = item.type === 'lost';
  const isResolved = item.status === 'resolved';
  const displayImage = resolveMediaUrl(item.image_url || item.image_key);
  const phoneNumber = item.phone_number || item.reporter?.phone;

  const reporterName =
    item.reporter?.full_name?.trim() ||
    item.reporter?.username?.trim() ||
    'Campus Student';

  const handleShare = async () => {
    try {
      await Share.share({
        title: item.title,
        message: `${isLost ? '[LOST]' : '[FOUND]'} ${item.title} - ${item.location || 'Campus'}\nContact: ${phoneNumber || reporterName}`,
      });
    } catch {
      // Ignored
    }
  };

  const handleCall = () => {
    if (!phoneNumber) return;
    Linking.openURL(`tel:${phoneNumber}`).catch(() => {
      Alert.alert('Unable to call', 'Could not open phone dialer on this device.');
    });
  };

  const handleOpenDM = () => {
    const targetUserId = item.user_id || item.reporter?.id;
    if (!targetUserId) {
      Alert.alert('Notice', 'Cannot contact reporter directly.');
      return;
    }

    onClose();
    onOpenChat?.({
      id: targetUserId,
      username: item.reporter?.username,
      full_name: reporterName,
      avatar_url: item.reporter?.avatar_url,
    });
  };

  const handleToggleResolved = async () => {
    if (!onStatusChange) return;
    setIsUpdating(true);
    const targetStatus = isResolved ? 'active' : 'resolved';
    try {
      await onStatusChange(item.id, targetStatus);
    } catch {
      Alert.alert('Error', 'Failed to update item status');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Post',
      'Are you sure you want to delete this lost & found post? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!onDeleteItem) return;
            setIsDeleting(true);
            try {
              await onDeleteItem(item.id);
              onClose();
            } catch {
              Alert.alert('Error', 'Failed to delete post');
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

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
        {/* Header Bar */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="flex-row items-center justify-between px-4 py-3 border-b"
        >
          <View className="flex-row items-center gap-2">
            <View
              style={{
                backgroundColor: isResolved
                  ? isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'
                  : isLost
                  ? 'rgba(229,57,53,0.12)'
                  : colors.active,
              }}
              className="px-2.5 py-0.5 rounded-full"
            >
              <Text
                style={{
                  color: isResolved
                    ? colors.textTertiary
                    : isLost
                    ? colors.danger
                    : colors.activeText,
                }}
                className="text-sm font-bold uppercase tracking-wider"
              >
                {isResolved ? 'Resolved' : item.type}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-3">
            <Pressable hitSlop={8} onPress={handleShare}>
              <Ionicons name="share-outline" size={21} color={colors.iconSecondary} />
            </Pressable>

            <Pressable
              hitSlop={8}
              onPress={() => onToggleSave?.(item)}
            >
              <Ionicons
                name={isSaved ? 'bookmark' : 'bookmark-outline'}
                size={21}
                color={isSaved ? colors.activeText : colors.iconSecondary}
              />
            </Pressable>

            <Pressable hitSlop={8} onPress={onClose} className="ml-1">
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Main Photo Banner or Category Banner */}
          {displayImage ? (
            <View
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
              className="w-full h-64 rounded-2xl overflow-hidden mb-4 border"
            >
              <Image
                source={{ uri: displayImage }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
              />
            </View>
          ) : (
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="w-full h-36 rounded-2xl items-center justify-center mb-4 border"
            >
              <Ionicons
                name={isLost ? 'help-circle-outline' : 'search-outline'}
                size={48}
                color={colors.textSecondary}
              />
              <Text style={{ color: colors.textSecondary }} className="text-sm mt-2 font-medium">
                No photo provided for this item
              </Text>
            </View>
          )}

          {/* Title */}
          <Text
            style={{ color: colors.textPrimary }}
            className="text-2xl font-bold mb-2.5 leading-snug"
          >
            {item.title}
          </Text>

          {/* Metadata Cards */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl p-3.5 mb-4 border flex-row flex-wrap gap-3"
          >
            {item.location ? (
              <View className="flex-row items-center mr-4">
                <Ionicons name="location-outline" size={18} color={colors.iconSecondary} />
                <Text style={{ color: colors.textSecondary }} className="text-sm ml-1.5 font-medium">
                  {item.location}
                </Text>
              </View>
            ) : null}

            {item.event_date ? (
              <View className="flex-row items-center mr-4">
                <Ionicons name="calendar-outline" size={18} color={colors.iconSecondary} />
                <Text style={{ color: colors.textSecondary }} className="text-sm ml-1.5 font-medium">
                  {item.event_date}
                </Text>
              </View>
            ) : null}

            {item.category ? (
              <View className="flex-row items-center">
                <Ionicons name="pricetag-outline" size={18} color={colors.iconSecondary} />
                <Text style={{ color: colors.textSecondary }} className="text-sm ml-1.5 font-medium capitalize">
                  {item.category.replace('_', ' ')}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Description */}
          {item.description ? (
            <View className="mb-5">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-2"
              >
                Description
              </Text>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base leading-relaxed"
              >
                {item.description}
              </Text>
            </View>
          ) : null}

          {/* Reporter Information Card */}
          <View className="mb-6">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm uppercase font-bold tracking-wider mb-2"
            >
              Reported By
            </Text>
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="rounded-2xl p-4 border flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <UserAvatar
                  url={item.reporter?.avatar_url}
                  size={46}
                />
                <View className="ml-3 flex-1">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-base font-bold"
                    numberOfLines={1}
                  >
                    {reporterName}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-sm mt-0.5"
                    numberOfLines={1}
                  >
                    {item.reporter?.username ? `@${item.reporter.username}` : 'Campus Student'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Contact Action Buttons (Hidden on user's own post) */}
          {!isOwner ? (
            <View className="flex-row gap-3 mb-6">
              {phoneNumber ? (
                <Pressable
                  onPress={handleCall}
                  style={{ backgroundColor: colors.active }}
                  className="flex-1 py-3.5 rounded-xl flex-row items-center justify-center gap-2 active:opacity-90"
                >
                  <Ionicons name="call" size={18} color={colors.activeText} />
                  <Text style={{ color: colors.activeText }} className="font-bold text-base">Call</Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={handleOpenDM}
                style={{
                  backgroundColor: phoneNumber ? colors.surface : colors.active,
                  borderColor: colors.border,
                }}
                className={`flex-1 py-3.5 rounded-xl ${phoneNumber ? 'border' : ''} flex-row items-center justify-center gap-2 active:opacity-90`}
              >
                <Ionicons
                  name="chatbubbles-outline"
                  size={19}
                  color={phoneNumber ? colors.textPrimary : colors.activeText}
                />
                <Text
                  style={{ color: phoneNumber ? colors.textPrimary : colors.activeText }}
                  className="font-bold text-base"
                >
                  DM
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Owner Actions */}
          {isOwner ? (
            <View
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
              className="rounded-2xl p-4 border mb-6"
            >
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm uppercase font-bold tracking-wider mb-3"
              >
                Owner Controls
              </Text>

              <View className="flex-row gap-3">
                <Pressable
                  disabled={isUpdating}
                  onPress={handleToggleResolved}
                  style={{
                    backgroundColor: isResolved ? colors.active : (colors.surfaceElevated || '#171A20'),
                    borderColor: colors.border,
                  }}
                  className="flex-1 py-3 rounded-xl border items-center justify-center active:opacity-90"
                >
                  <Text
                    style={{ color: isResolved ? colors.activeText : colors.textPrimary }}
                    className="text-sm font-bold"
                  >
                    {isResolved ? '✓ Marked Resolved' : 'Mark as Resolved'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isDeleting}
                  onPress={handleDelete}
                  style={{ backgroundColor: 'rgba(229,57,53,0.12)' }}
                  className="px-4 py-3 rounded-xl items-center justify-center active:opacity-90"
                >
                  <Text style={{ color: colors.danger }} className="text-sm font-bold">
                    Delete Post
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
});

export const ItemDetailModal = memo(function ItemDetailModal(props: ItemDetailModalProps) {
  if (!props.visible || !props.item) return null;
  return <ItemDetailModalContent {...props} />;
});
