import React from 'react';
import { Image, Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useTheme } from '@/theme';
import { LearningMaterial } from '../types';
import { getMaterialMediaPresentation } from '../utils/materialMedia';
import { AuthorConnectionButton } from './AuthorConnectionButton';

interface LearningMaterialCardProps {
  material: LearningMaterial;
  onPress: () => void;
  onAuthorPress?: (authorId: string) => void;
  onLikePress?: () => void;
  onBookmarkPress?: () => void;
  onCommentsPress?: () => void;
  onSharePress?: () => void;
  onAuthRequired?: () => void;
  commentsCount?: number;
}

export function LearningMaterialCard({
  material,
  onPress,
  onAuthorPress,
  onLikePress,
  onBookmarkPress,
  onCommentsPress,
  onSharePress,
  onAuthRequired,
  commentsCount,
}: LearningMaterialCardProps) {
  const { colors, shadows } = useTheme();
  const { user } = useAuth();

  const {
    hasAttachedFile,
    isNote,
    isVideo,
    isPdf,
    isImageMedia,
    imagePreviewUrl,
    badgeLabel,
  } = getMaterialMediaPresentation(material);

  // Format duration into hh:mm:ss or mm:ss
  const formatDuration = (seconds?: number) => {
    if (!seconds) return '0:00';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const badgeIconName: keyof typeof Ionicons.glyphMap = isVideo
    ? 'videocam-outline'
    : isPdf || isNote
    ? 'document-text-outline'
    : isImageMedia
    ? 'image-outline'
    : 'bookmark-outline';

  // Author details
  const authorName =
    material.author?.fullName?.trim() ||
    (material.author?.username?.trim() ? `@${material.author.username.trim()}` : '');
  const authorInitial = authorName ? authorName.replace(/^@/, '').charAt(0).toUpperCase() : 'U';

  const authorId = material.author?.id || material.userId;
  const isOwnPost = Boolean(user && user.id && (user.id === authorId || user.id === material.userId));
  const showConnectButton = !isOwnPost && Boolean(authorId);

  const handleAuthorPress = () => {
    if (authorId && onAuthorPress) {
      onAuthorPress(authorId);
    }
  };

  const institution = material.institutionName?.trim() || '';
  const department = material.departmentName?.trim() || '';
  const institutionSubline = institution
    ? department
      ? `${institution} • ${department}`
      : institution
    : department || '';

  const handleSharePress = async () => {
    if (onSharePress) {
      onSharePress();
      return;
    }
    try {
      await Share.share({
        message: `${material.title} — Check out this study material on TemariCom!`,
      });
    } catch (err) {
      console.warn('[LearningMaterialCard] Share failed:', err);
    }
  };

  return (
    <View
      style={[
        shadows.card,
        {
          backgroundColor: colors.surface,
        },
      ]}
      className="mx-4 mb-4 rounded-2xl"
    >
      <View className="rounded-2xl overflow-hidden">
      {/* 1. Upper Content: Media, Title, Tags, Description (Tapping opens resource detail) */}
      <TouchableOpacity activeOpacity={0.92} onPress={onPress}>
        {/* Media Thumbnail / Banner Header (Only shown when a file, photo, video, or link is attached) */}
        {hasAttachedFile && (
          <View className="relative w-full h-44 bg-slate-900 overflow-hidden">
            {isImageMedia ? (
              <Image
                source={{ uri: imagePreviewUrl }}
                className="absolute inset-0 w-full h-full"
                resizeMode="cover"
              />
            ) : (
              <View className="absolute inset-0 items-center justify-center bg-slate-800 px-6">
                <Ionicons
                  name={isVideo ? 'videocam' : isPdf ? 'document-text' : 'link'}
                  size={48}
                  color="#94A3B8"
                />
                {Boolean(material.mediaName) && (
                  <Text
                    numberOfLines={1}
                    className="text-xs font-medium text-slate-300 mt-2 text-center"
                  >
                    {material.mediaName}
                  </Text>
                )}
              </View>
            )}

            {/* Category Badge (Top-Left) */}
            <View className="absolute top-3 left-3 bg-black/60 px-2.5 py-1 rounded-full flex-row items-center">
              <Ionicons
                name={badgeIconName}
                size={12}
                color="#FFFFFF"
                style={{ marginRight: 4 }}
              />
              <Text className="text-[11px] font-semibold text-white">
                {badgeLabel}
              </Text>
            </View>

            {/* Duration Badge (Video) */}
            {isVideo && material.durationSeconds && (
              <View className="absolute bottom-2.5 right-3 bg-black/80 px-2 py-0.5 rounded-md flex-row items-center">
                <Ionicons
                  name="time-outline"
                  size={12}
                  color="#FFFFFF"
                  style={{ marginRight: 4 }}
                />
                <Text className="text-[11px] font-medium text-white">
                  {formatDuration(material.durationSeconds)}
                </Text>
              </View>
            )}

            {/* Page Count Badge (PDF) */}
            {isPdf && material.pageCount && (
              <View className="absolute bottom-2.5 right-3 bg-black/80 px-2 py-0.5 rounded-md flex-row items-center">
                <Ionicons
                  name="reader-outline"
                  size={12}
                  color="#FFFFFF"
                  style={{ marginRight: 4 }}
                />
                <Text className="text-[11px] font-medium text-white">
                  {material.pageCount} Pages
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Card Content Body */}
        <View className={`p-3.5 pb-1 ${!hasAttachedFile ? 'pt-3.5' : ''}`}>
          {/* Compact Note Badge when post has no attached file/photo */}
          {!hasAttachedFile && (
            <View className="flex-row items-center mb-2">
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.borderSubtle,
                }}
                className="px-2.5 py-1 rounded-full border flex-row items-center"
              >
                <Ionicons
                  name={badgeIconName}
                  size={12}
                  color={colors.textSecondary}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[11px] font-semibold"
                >
                  {badgeLabel}
                </Text>
              </View>
            </View>
          )}

          {/* Tags / Subject */}
          {material.tags && material.tags.length > 0 && (
            <View className="flex-row flex-wrap gap-1.5 mb-1.5">
              {material.tags.slice(0, 3).map((tag, idx) => (
                <View
                  key={idx}
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.borderSubtle,
                  }}
                  className="px-2 py-0.5 rounded-md border"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[10px] font-medium"
                  >
                    #{tag}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Title */}
          <Text
            numberOfLines={2}
            style={{ color: colors.textPrimary }}
            className="text-base font-bold leading-tight mb-1"
          >
            {material.title}
          </Text>

          {/* Description snippet: fuller preview for text notes, compact 1-line for media cards */}
          {material.description ? (
            <Text
              numberOfLines={hasAttachedFile ? 1 : 3}
              style={{ color: colors.textSecondary }}
              className="text-xs leading-relaxed mb-1.5"
            >
              {material.description}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>

      {/* 2. Middle & Footer Row: Separate Author profile touch + Actions */}
      <View className="px-3.5 pb-3">
        {/* Author row with Follow button (Tapping author opens their profile) */}
        <View
          className="flex-row items-center justify-between mb-2 pt-2 border-t border-dashed"
          style={{ borderColor: colors.borderSubtle }}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleAuthorPress}
            className="flex-row items-center flex-1 mr-2"
          >
            {material.author?.avatarUrl ? (
              <Image
                source={{ uri: material.author.avatarUrl }}
                className="w-7 h-7 rounded-full mr-2"
              />
            ) : (
              <View
                style={{ backgroundColor: colors.active }}
                className="w-7 h-7 rounded-full mr-2 items-center justify-center"
              >
                <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                  {authorInitial}
                </Text>
              </View>
            )}
            <View className="flex-1 mr-2">
              <View className="flex-row items-center">
                <Text
                  numberOfLines={1}
                  style={{ color: colors.textPrimary }}
                  className="text-xs font-semibold mr-1"
                >
                  {authorName}
                </Text>
                {material.isVerified && (
                  <Ionicons name="checkmark-circle" size={13} color="#10B981" />
                )}
              </View>
              {Boolean(institutionSubline) && (
                <Text
                  numberOfLines={1}
                  style={{ color: colors.textTertiary }}
                  className="text-[10px]"
                >
                  {institutionSubline}
                </Text>
              )}
            </View>
          </TouchableOpacity>

          {/* Mutual Connect / Friends Button */}
          {showConnectButton && (
            <AuthorConnectionButton
              authorId={authorId}
              authorName={authorName}
              status={material.connectionStatus}
              onAuthRequired={onAuthRequired}
              compact
            />
          )}
        </View>

        {/* 3. Footer Actions: Like, Comments, Views, Bookmark, Share (Repost removed) */}
        <View
          className="flex-row items-center justify-between pt-2.5 mt-1 border-t px-1"
          style={{ borderColor: colors.borderSubtle }}
        >
          {/* Like Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onLikePress}
            className="flex-row items-center py-1 px-2"
          >
            <Ionicons
              name={material.isLikedByCaller ? 'heart' : 'heart-outline'}
              size={19}
              color={material.isLikedByCaller ? colors.danger : colors.textSecondary}
            />
            <Text
              style={{
                color: material.isLikedByCaller ? colors.danger : colors.textSecondary,
              }}
              className="text-xs font-semibold ml-1.5"
            >
              {material.likeCount}
            </Text>
          </TouchableOpacity>

          {/* Comments Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onCommentsPress}
            className="flex-row items-center py-1 px-2"
          >
            <Ionicons
              name="chatbubble-outline"
              size={18}
              color={colors.textSecondary}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-semibold ml-1.5"
            >
              {commentsCount !== undefined ? commentsCount : (material.commentCount || 0)}
            </Text>
          </TouchableOpacity>

          {/* View Count Display */}
          <View className="flex-row items-center py-1 px-2">
            <Ionicons
              name="eye-outline"
              size={18}
              color={colors.textSecondary}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-semibold ml-1.5"
            >
              {material.viewCount || 0}
            </Text>
          </View>

          {/* Bookmark Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onBookmarkPress}
            className="flex-row items-center py-1 px-2"
          >
            <Ionicons
              name={material.isBookmarkedByMe ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={material.isBookmarkedByMe ? colors.textPrimary : colors.textSecondary}
            />
            <Text
              style={{
                color: material.isBookmarkedByMe ? colors.textPrimary : colors.textSecondary,
              }}
              className="text-xs font-semibold ml-1.5"
            >
              {material.bookmarkCount}
            </Text>
          </TouchableOpacity>

          {/* Share Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleSharePress}
            className="flex-row items-center py-1 px-2"
          >
            <Ionicons
              name="paper-plane-outline"
              size={18}
              color={colors.textSecondary}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-semibold ml-1.5"
            >
              Share
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      </View>
    </View>
  );
}
