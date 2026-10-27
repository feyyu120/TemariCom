import React from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { MarketplaceItem } from '../types';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';

interface MarketplaceItemDetailModalProps {
  item: MarketplaceItem | null;
  visible: boolean;
  onClose: () => void;
  onChatWithSeller?: (sellerId: string, sellerName: string) => void;
  onToggleLike?: (item: MarketplaceItem) => void;
}

export function MarketplaceItemDetailModal({
  item,
  visible,
  onClose,
  onChatWithSeller,
  onToggleLike,
}: MarketplaceItemDetailModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  if (!item) return null;

  const handleCallSeller = () => {
    if (item.seller.phone) {
      Linking.openURL(`tel:${item.seller.phone}`).catch(() => {
        Alert.alert('Phone Call', `Contact number: ${item.seller.phone}`);
      });
    } else {
      Alert.alert('Contact', 'This seller prefers communication via campus in-app chat.');
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        title: item.title,
        message: `Check out "${item.title}" for ${item.price} ${item.currency} on TemariCom Student Marketplace!`,
      });
    } catch {
      // Ignored
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Floating Top Action Bar */}
        <View
          style={{
            paddingTop: Math.max(insets.top, 14),
            backgroundColor: isDark ? 'rgba(15, 17, 21, 0.85)' : 'rgba(255, 255, 255, 0.85)',
            borderBottomColor: colors.borderSubtle,
          }}
          className="flex-row items-center justify-between px-4 pb-3 border-b z-20"
        >
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-9 h-9 rounded-full items-center justify-center bg-gray-100 dark:bg-gray-800"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </TouchableOpacity>

          <View className="flex-row items-center space-x-2">
            <TouchableOpacity
              onPress={handleShare}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="w-9 h-9 rounded-full items-center justify-center bg-gray-100 dark:bg-gray-800 mr-2"
            >
              <Ionicons name="share-outline" size={20} color={colors.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onToggleLike?.(item)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="w-9 h-9 rounded-full items-center justify-center bg-gray-100 dark:bg-gray-800"
            >
              <Ionicons
                name={item.isLiked ? 'heart' : 'heart-outline'}
                size={20}
                color={item.isLiked ? '#EF4444' : colors.textPrimary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        >
          {/* Main Hero Product Image */}
          <View className="w-full aspect-[4/3] bg-gray-100 dark:bg-gray-800 relative">
            <Image
              source={{ uri: item.imageUrl }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              transition={300}
            />

            {/* Condition Pill */}
            <View
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.75)',
              }}
              className="absolute bottom-3 left-4 px-3 py-1 rounded-full"
            >
              <Text className="text-xs font-bold text-white tracking-wide">
                {item.condition}
              </Text>
            </View>
          </View>

          {/* Details Body */}
          <View className="px-5 pt-4">
            {/* Price & Title */}
            <View className="flex-row items-baseline mb-2">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-3xl font-extrabold tracking-tight"
              >
                {item.price.toLocaleString()}
              </Text>
              <Text
                style={{ color: colors.activeText }}
                className="text-base font-bold ml-1.5"
              >
                {item.currency}
              </Text>

              {item.isNegotiable && (
                <View
                  style={{
                    backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : 'rgba(59, 130, 246, 0.1)',
                    borderColor: isDark ? 'rgba(59, 130, 246, 0.3)' : 'rgba(59, 130, 246, 0.2)',
                  }}
                  className="ml-3 px-2.5 py-0.5 rounded-full border"
                >
                  <Text style={{ color: colors.activeText }} className="text-[11px] font-bold">
                    Negotiable
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={{ color: colors.textPrimary }}
              className="text-xl font-bold leading-snug mb-3"
            >
              {item.title}
            </Text>

            {/* Location Tag */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-row items-center p-3 rounded-xl border mb-5"
            >
              <View className="w-8 h-8 rounded-full bg-blue-500/10 items-center justify-center mr-3">
                <Ionicons name="location" size={18} color="#3B82F6" />
              </View>
              <View className="flex-1">
                <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium">
                  Pickup Campus Location
                </Text>
                <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold">
                  {item.location}
                </Text>
              </View>
            </View>

            {/* Description Section */}
            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold mb-2"
            >
              Description
            </Text>
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm leading-relaxed mb-6"
            >
              {item.description}
            </Text>

            {/* Seller Information Card */}
            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold mb-3"
            >
              Student Seller
            </Text>
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="p-4 rounded-2xl border mb-6"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center flex-1">
                  <Image
                    source={{ uri: item.seller.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' }}
                    style={{ width: 48, height: 48, borderRadius: 24 }}
                    contentFit="cover"
                  />
                  <View className="ml-3 flex-1">
                    <View className="flex-row items-center">
                      <Text
                        numberOfLines={1}
                        style={{ color: colors.textPrimary }}
                        className="text-base font-bold mr-1.5"
                      >
                        {item.seller.fullName}
                      </Text>
                      {item.seller.isVerified && <VerificationBadge size={14} />}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textSecondary }}
                      className="text-xs"
                    >
                      {item.seller.department || 'Student'} • {item.seller.institution || 'Campus'}
                    </Text>
                  </View>
                </View>

                {item.seller.rating && (
                  <View className="flex-row items-center px-2 py-1 rounded-lg bg-amber-500/10">
                    <Ionicons name="star" size={13} color="#F59E0B" style={{ marginRight: 3 }} />
                    <Text className="text-xs font-bold text-amber-500">
                      {item.seller.rating.toFixed(1)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Campus Safety Notice */}
            <View
              style={{
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.05)',
                borderColor: isDark ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.15)',
              }}
              className="p-3.5 rounded-xl border flex-row items-start mb-6"
            >
              <Ionicons name="shield-checkmark" size={18} color="#10B981" style={{ marginRight: 8, marginTop: 1 }} />
              <Text style={{ color: colors.textSecondary }} className="text-xs leading-normal flex-1">
                Always meet in a well-lit campus area (e.g. library lobby, student lounge) when inspecting and buying items.
              </Text>
            </View>
          </View>
        </ScrollView>

        {/* Sticky Bottom Actions */}
        <View
          style={{
            paddingBottom: Math.max(insets.bottom, 14),
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          }}
          className="absolute bottom-0 left-0 right-0 p-4 border-t flex-row items-center space-x-3 shadow-lg"
        >
          {/* Call / SMS Icon Button */}
          <TouchableOpacity
            onPress={handleCallSeller}
            style={{
              borderColor: colors.border,
              backgroundColor: isDark ? '#1F2430' : '#F1F4F8',
            }}
            className="w-12 h-12 rounded-2xl items-center justify-center border mr-2"
          >
            <Ionicons name="call-outline" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          {/* Primary: Chat with Seller */}
          <TouchableOpacity
            onPress={() => {
              onClose();
              onChatWithSeller?.(item.seller.id, item.seller.fullName);
            }}
            style={{
              backgroundColor: colors.textPrimary,
            }}
            className="flex-1 h-12 rounded-2xl flex-row items-center justify-center shadow-sm active:opacity-90"
          >
            <Ionicons name="chatbubble-ellipses" size={18} color={colors.background} style={{ marginRight: 8 }} />
            <Text
              style={{ color: colors.background }}
              className="text-base font-bold text-center"
            >
              Chat with Seller
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

