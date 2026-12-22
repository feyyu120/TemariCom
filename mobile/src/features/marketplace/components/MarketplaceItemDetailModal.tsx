import { Image } from 'expo-image';
import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { UserAvatar, VerificationBadge } from '@/components/common';
import { resolveMediaUrl } from '@/services/storage/imageUploadService';
import { useTheme } from '@/theme';
import { MarketplaceItem } from '../types';

interface MarketplaceItemDetailModalProps {
  item: MarketplaceItem | null;
  visible: boolean;
  onClose: () => void;
  currentUserId?: string;
  onMessageSeller?: (item: MarketplaceItem) => void;
  onToggleSold?: (item: MarketplaceItem) => Promise<void>;
  onDeleteItem?: (item: MarketplaceItem) => Promise<void>;
}

function formatRelativeDate(isoDate?: string): string {
  if (!isoDate) return 'Recently';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Recently';

  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return new Date(ts).toLocaleDateString();
}

const MarketplaceItemDetailModalContent = memo(function MarketplaceItemDetailModalContent({
  item,
  onClose,
  currentUserId,
  onMessageSeller,
  onToggleSold,
  onDeleteItem,
}: Omit<MarketplaceItemDetailModalProps, 'visible'> & { item: MarketplaceItem }) {
  const { colors, isDark } = useTheme();
  const [imageError, setImageError] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const imageUrl = resolveMediaUrl(item.image_url || item.image_key);
  const isOwner = Boolean(currentUserId && item.user_id === currentUserId);
  const isSold = item.status === 'sold';
  const phoneDisplay = item.phone?.trim() || '';
  const sellerName = item.seller?.full_name || 'Student Seller';
  const sellerMeta = [
    item.seller?.username ? `@${item.seller.username}` : null,
    item.seller?.department,
    item.seller?.institution,
  ]
    .filter(Boolean)
    .join(' • ');

  const handleCall = async () => {
    if (!phoneDisplay) {
      Alert.alert('No Phone Number', 'This seller did not provide a valid phone number.');
      return;
    }

    const dialable = phoneDisplay.replace(/[^+\d]/g, '');
    if (!dialable) {
      Alert.alert('Invalid Phone Number', 'Cannot dial the provided phone number.');
      return;
    }

    const telUrl = `tel:${dialable}`;
    try {
      const canOpen = await Linking.canOpenURL(telUrl);
      if (!canOpen) {
        Alert.alert('Call Seller', `Phone number: ${phoneDisplay}`);
        return;
      }
      await Linking.openURL(telUrl);
    } catch {
      Alert.alert('Call Failed', `Unable to open phone dialer for ${phoneDisplay}.`);
    }
  };

  const handleDM = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onMessageSeller?.(item);
  };

  const handleToggleSoldPress = async () => {
    if (!onToggleSold || isUpdating || isDeleting) return;
    setIsUpdating(true);
    try {
      await onToggleSold(item);
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update listing status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeletePress = () => {
    if (!onDeleteItem || isUpdating || isDeleting) return;
    Alert.alert(
      'Delete Listing',
      'Are you sure you want to remove this product from Marketplace?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await onDeleteItem(item);
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete listing.');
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
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{ flex: 1, backgroundColor: colors.background }}
      >
        {/* Top Navigation Bar */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="px-4 py-3.5 border-b flex-row items-center justify-between"
        >
          <View className="flex-row items-center gap-2.5">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold">
              Product Details
            </Text>
            <View
              style={{
                backgroundColor: isSold
                  ? isDark
                    ? 'rgba(255,255,255,0.1)'
                    : 'rgba(0,0,0,0.06)'
                  : colors.active,
              }}
              className="px-2.5 py-0.5 rounded-full"
            >
              <Text
                style={{
                  color: isSold ? colors.textSecondary : colors.activeText,
                }}
                className="text-xs font-bold uppercase tracking-wider"
              >
                {isSold ? 'Sold' : 'Available'}
              </Text>
            </View>
          </View>

          <Pressable
            hitSlop={8}
            onPress={onClose}
            accessibilityLabel="Close details"
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Product Photo */}
          <View
            style={{
              backgroundColor: isDark ? '#1A1E26' : '#F3F4F6',
              borderColor: colors.border,
            }}
            className="w-full h-72 rounded-2xl border overflow-hidden mb-5 items-center justify-center"
          >
            {imageUrl && !imageError ? (
              <Image
                source={{ uri: imageUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
                onError={() => setImageError(true)}
              />
            ) : (
              <View className="items-center justify-center px-6">
                <Ionicons
                  name="image-outline"
                  size={44}
                  color={colors.textTertiary}
                />
                <Text
                  style={{ color: colors.textTertiary }}
                  className="text-xs mt-2 font-medium"
                >
                  Product photo unavailable
                </Text>
              </View>
            )}
          </View>

          {/* Price & Title */}
          <View className="mb-5">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-2xl font-extrabold"
            >
              {item.price.toLocaleString()} {item.currency || 'ETB'}
            </Text>

            <Text
              style={{ color: colors.textPrimary }}
              className="text-xl font-bold mt-1.5 leading-snug"
            >
              {item.title}
            </Text>
          </View>

          {/* Listing Info Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border p-4 mb-5 gap-3.5"
          >
            <View className="flex-row items-center gap-3">
              <View
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(29,43,83,0.06)',
                }}
                className="w-9 h-9 rounded-full items-center justify-center"
              >
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={colors.textPrimary}
                />
              </View>
              <View className="flex-1">
                <Text
                  style={{ color: colors.textTertiary }}
                  className="text-xs font-semibold uppercase tracking-wider"
                >
                  Pickup Location
                </Text>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold mt-0.5"
                >
                  {item.location}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={handleCall}
              className="flex-row items-center gap-3 active:opacity-80"
            >
              <View
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(29,43,83,0.06)',
                }}
                className="w-9 h-9 rounded-full items-center justify-center"
              >
                <Ionicons
                  name="call-outline"
                  size={18}
                  color={colors.textPrimary}
                />
              </View>
              <View className="flex-1">
                <Text
                  style={{ color: colors.textTertiary }}
                  className="text-xs font-semibold uppercase tracking-wider"
                >
                  Contact Phone
                </Text>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold mt-0.5"
                >
                  {phoneDisplay || 'Not provided'}
                </Text>
              </View>
              {phoneDisplay ? (
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.textTertiary}
                />
              ) : null}
            </Pressable>

            <View className="flex-row items-center gap-3">
              <View
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(29,43,83,0.06)',
                }}
                className="w-9 h-9 rounded-full items-center justify-center"
              >
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={colors.textPrimary}
                />
              </View>
              <View className="flex-1">
                <Text
                  style={{ color: colors.textTertiary }}
                  className="text-xs font-semibold uppercase tracking-wider"
                >
                  Posted
                </Text>
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-semibold mt-0.5"
                >
                  {formatRelativeDate(item.created_at)}
                </Text>
              </View>
            </View>
          </View>

          {/* Seller Profile Card */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-2"
          >
            Seller
          </Text>
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border p-4 flex-row items-center mb-5"
          >
            <UserAvatar url={item.seller?.avatar_url} size={46} />
            <View className="ml-3 flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold"
                  numberOfLines={1}
                >
                  {sellerName}
                </Text>
                {item.seller?.is_verified ? <VerificationBadge size={15} /> : null}
              </View>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs mt-0.5"
                numberOfLines={2}
              >
                {sellerMeta || 'TemariCom Campus Student'}
              </Text>
            </View>
          </View>

          {/* Owner Controls */}
          {isOwner ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="rounded-2xl border p-4 mb-4"
            >
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider mb-3"
              >
                Manage Listing
              </Text>

              <View className="flex-row gap-3">
                <Pressable
                  onPress={handleToggleSoldPress}
                  disabled={isUpdating || isDeleting}
                  style={{
                    backgroundColor: isSold
                      ? colors.active
                      : colors.surfaceElevated || colors.background,
                    borderColor: colors.border,
                  }}
                  className="flex-1 py-3 rounded-xl border items-center justify-center active:opacity-85"
                >
                  {isUpdating ? (
                    <ActivityIndicator
                      size="small"
                      color={isSold ? colors.activeText : colors.textPrimary}
                    />
                  ) : (
                    <Text
                      style={{
                        color: isSold ? colors.activeText : colors.textPrimary,
                      }}
                      className="text-sm font-bold"
                    >
                      {isSold ? 'Mark Available' : 'Mark as Sold'}
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleDeletePress}
                  disabled={isUpdating || isDeleting}
                  style={{
                    backgroundColor: 'rgba(229, 57, 53, 0.1)',
                    borderColor: 'rgba(229, 57, 53, 0.3)',
                  }}
                  className="px-4 py-3 rounded-xl border items-center justify-center active:opacity-85"
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Text
                      style={{ color: colors.danger }}
                      className="text-sm font-bold"
                    >
                      Delete
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Contact Actions (Hidden for seller's own listing) */}
        {!isOwner ? (
          <View
            style={{
              backgroundColor: colors.background,
              borderTopColor: colors.border,
            }}
            className="px-4 py-3 border-t flex-row gap-3"
          >
            {phoneDisplay ? (
              <Pressable
                onPress={handleCall}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="flex-1 py-3.5 rounded-xl border flex-row items-center justify-center gap-2 active:opacity-85"
              >
                <Ionicons name="call-outline" size={19} color={colors.textPrimary} />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-base font-bold"
                >
                  Call
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleDM}
              style={{ backgroundColor: colors.active }}
              className="flex-1 py-3.5 rounded-xl flex-row items-center justify-center gap-2 active:opacity-90"
            >
              <Ionicons
                name="chatbubbles-outline"
                size={19}
                color={colors.activeText}
              />
              <Text
                style={{ color: colors.activeText }}
                className="text-base font-bold"
              >
                DM Seller
              </Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
});

export function MarketplaceItemDetailModal(props: MarketplaceItemDetailModalProps) {
  if (!props.visible || !props.item) return null;
  return (
    <MarketplaceItemDetailModalContent
      item={props.item}
      onClose={props.onClose}
      currentUserId={props.currentUserId}
      onMessageSeller={props.onMessageSeller}
      onToggleSold={props.onToggleSold}
      onDeleteItem={props.onDeleteItem}
    />
  );
}
