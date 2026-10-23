import React from 'react';
import {
  Image,
  Linking,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { LearningMaterial } from '../types';

interface LearningDetailModalProps {
  visible: boolean;
  material: LearningMaterial | null;
  onClose: () => void;
  onToggleLike?: () => void;
  onToggleBookmark?: () => void;
  onPlayVideo?: (material: LearningMaterial) => void;
}

export function LearningDetailModal({
  visible,
  material,
  onClose,
  onToggleLike,
  onToggleBookmark,
  onPlayVideo,
}: LearningDetailModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  if (!material) return null;

  const isVideo = material.postType === 'video';
  const isPdf = material.postType === 'pdf' || material.postType === 'document';

  const handleOpenResource = async () => {
    if (isVideo && onPlayVideo) {
      onPlayVideo(material);
      return;
    }
    const targetUrl = material.externalUrl || material.mediaUrl;
    if (targetUrl) {
      try {
        const canOpen = await Linking.canOpenURL(targetUrl);
        if (canOpen) {
          await Linking.openURL(targetUrl);
        }
      } catch {
        // Fallback
      }
    }
  };

  const authorName =
    material.author?.fullName?.trim() ||
    (material.author?.username?.trim() ? `@${material.author.username.trim()}` : '');
  const authorInitial = authorName ? authorName.replace(/^@/, '').charAt(0).toUpperCase() : 'U';

  const institution = material.institutionName?.trim() || '';
  const department = material.departmentName?.trim() || '';
  const institutionSubline = institution
    ? department
      ? `${institution} • ${department}`
      : institution
    : department || '';

  const getActionLabel = () => {
    if (isVideo) return 'Watch Lecture';
    if (isPdf) return 'Read Document';
    return 'View Resource';
  };

  const getActionIcon = () => {
    if (isVideo) return 'play';
    if (isPdf) return 'book-outline';
    return 'eye-outline';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingTop: insets.top,
        }}
      >
        {/* Top Navigation Bar */}
        <View
          style={{
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
          className="flex-row items-center justify-between px-4 h-14 border-b"
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onClose}
            className="w-10 h-10 items-center justify-center rounded-full"
          >
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text
            numberOfLines={1}
            style={{ color: colors.textPrimary }}
            className="text-base font-bold flex-1 text-center mx-2"
          >
            Resource Details
          </Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onToggleBookmark}
            className="w-10 h-10 items-center justify-center rounded-full"
          >
            <Ionicons
              name={material.isBookmarkedByMe ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={material.isBookmarkedByMe ? colors.textPrimary : colors.textSecondary}
            />
          </TouchableOpacity>
        </View>

        {/* Modal Scroll Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
          className="flex-1"
        >
          {/* Media Header Preview */}
          <View className="relative w-full h-56 bg-slate-900 justify-center items-center overflow-hidden">
            {material.mediaUrl && material.mediaUrl.startsWith('http') ? (
              <Image
                source={{ uri: material.mediaUrl }}
                className="absolute inset-0 w-full h-full"
                resizeMode="cover"
              />
            ) : (
              <View
                style={{ backgroundColor: colors.surfaceElevated }}
                className="absolute inset-0 w-full h-full items-center justify-center"
              >
                <Ionicons
                  name={isVideo ? 'play-circle-outline' : 'document-text-outline'}
                  size={64}
                  color={colors.textTertiary}
                />
              </View>
            )}

            <View className="absolute inset-0 bg-black/40" />

            {isVideo && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleOpenResource}
                className="w-16 h-16 rounded-full bg-black/70 items-center justify-center border border-white/30"
              >
                <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            )}

            {material.pageCount && (
              <View className="absolute bottom-3 right-4 bg-black/80 px-2.5 py-1 rounded-md flex-row items-center">
                <Ionicons name="reader-outline" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text className="text-xs font-semibold text-white">
                  {material.pageCount} Pages
                </Text>
              </View>
            )}
          </View>

          {/* Details Content */}
          <View className="p-4">
            {/* Meta Category & Study Level */}
            <View className="flex-row items-center flex-wrap gap-2 mb-2">
              <View
                style={{ backgroundColor: colors.active }}
                className="px-2.5 py-1 rounded-md"
              >
                <Text style={{ color: colors.activeText }} className="text-xs font-bold uppercase">
                  {material.materialCategory.replace('_', ' ')}
                </Text>
              </View>

              {material.studyLevel && (
                <View
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.borderSubtle,
                  }}
                  className="px-2.5 py-1 rounded-md border"
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-medium capitalize">
                    {material.studyLevel}
                  </Text>
                </View>
              )}

              {Boolean(material.institutionName?.trim()) && (
                <View
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.borderSubtle,
                  }}
                  className="px-2.5 py-1 rounded-md border"
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-medium">
                    {material.institutionName}
                  </Text>
                </View>
              )}
            </View>

            {/* Title */}
            <Text
              style={{ color: colors.textPrimary }}
              className="text-xl font-bold leading-tight mb-2"
            >
              {material.title}
            </Text>

            {/* Author Card */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-row items-center p-3 rounded-xl border mb-4"
            >
              {material.author?.avatarUrl ? (
                <Image
                  source={{ uri: material.author.avatarUrl }}
                  className="w-10 h-10 rounded-full mr-3"
                />
              ) : (
                <View
                  style={{ backgroundColor: colors.active }}
                  className="w-10 h-10 rounded-full mr-3 items-center justify-center"
                >
                  <Text style={{ color: colors.activeText }} className="text-sm font-bold">
                    {authorInitial}
                  </Text>
                </View>
              )}
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold mr-1"
                  >
                    {authorName}
                  </Text>
                  {material.isVerified && (
                    <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                  )}
                </View>
                {Boolean(institutionSubline) && (
                  <Text
                    style={{ color: colors.textTertiary }}
                    className="text-xs"
                  >
                    {institutionSubline}
                  </Text>
                )}
              </View>
            </View>

            {/* Description */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-1.5"
              >
                Description
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm leading-relaxed"
              >
                {material.description || 'No description provided for this resource.'}
              </Text>
            </View>

            {/* Tags */}
            {material.tags && material.tags.length > 0 && (
              <View className="mb-4">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold mb-2"
                >
                  Tags
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {material.tags.map((tag, idx) => (
                    <View
                      key={idx}
                      style={{
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.borderSubtle,
                      }}
                      className="px-3 py-1 rounded-full border"
                    >
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-xs font-medium"
                      >
                        #{tag}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        </ScrollView>

        {/* Sticky Bottom Actions Bar */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          }}
          className="absolute bottom-0 left-0 right-0 p-4 border-t flex-row items-center gap-3"
        >
          {/* Like Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onToggleLike}
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.borderSubtle,
            }}
            className="w-12 h-12 rounded-xl border items-center justify-center"
          >
            <Ionicons
              name={material.isLikedByCaller ? 'heart' : 'heart-outline'}
              size={22}
              color={material.isLikedByCaller ? colors.danger : colors.textSecondary}
            />
          </TouchableOpacity>

          {/* Action Button: Watch Lecture / Read Document / View Resource */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleOpenResource}
            style={{
              backgroundColor: colors.active,
            }}
            className="flex-1 h-12 rounded-xl items-center justify-center flex-row shadow-sm"
          >
            <Ionicons
              name={getActionIcon() as any}
              size={18}
              color={colors.activeText}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: colors.activeText }}
              className="text-sm font-bold"
            >
              {getActionLabel()}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
