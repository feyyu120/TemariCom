import React, { useState } from 'react';
import { Image, Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/context/AuthContext';
import { profileQueryKeys } from '@/features/profiles';
import { useTheme } from '@/theme';
import { LearningMaterial } from '../types';
import { learningApiService } from '../services/learningApiService';

interface LearningMaterialCardProps {
  material: LearningMaterial;
  onPress: () => void;
  onAuthorPress?: (authorId: string) => void;
  onLikePress?: () => void;
  onBookmarkPress?: () => void;
  onCommentsPress?: () => void;
  onSharePress?: () => void;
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
  commentsCount,
}: LearningMaterialCardProps) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();

  const [isFollowing, setIsFollowing] = useState(Boolean(material.isFollowingAuthor));
  const [isFollowLoading, setIsFollowLoading] = useState(false);

  const isVideo = material.postType === 'video';
  const isPdf = material.postType === 'pdf' || material.postType === 'document';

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

  // Format category badge text
  const getCategoryLabel = () => {
    switch (material.materialCategory) {
      case 'lecture_note':
        return 'Lecture Note';
      case 'past_exam':
        return 'Past Exam';
      case 'textbook':
        return 'Textbook';
      case 'video_lecture':
        return 'Video Lecture';
      case 'summary':
        return 'Summary';
      default:
        return material.postType.toUpperCase();
    }
  };

  // Author details
  const authorName =
    material.author?.fullName?.trim() ||
    (material.author?.username?.trim() ? `@${material.author.username.trim()}` : '');
  const authorInitial = authorName ? authorName.replace(/^@/, '').charAt(0).toUpperCase() : 'U';

  const queryClient = useQueryClient();
  const authorId = material.author?.id || material.userId;
  const isOwnPost = Boolean(user && user.id && (user.id === authorId || user.id === material.userId));
  const showFollowButton = !isOwnPost && Boolean(authorId);

  const handleFollowPress = async () => {
    if (!authorId || isFollowLoading) return;
    try {
      setIsFollowLoading(true);
      const nextState = !isFollowing;
      setIsFollowing(nextState);
      const res = await learningApiService.toggleFollowUser(authorId);
      setIsFollowing(res.following);
      queryClient.invalidateQueries({ queryKey: profileQueryKeys.me() });
    } catch {
      setIsFollowing(!isFollowing);
    } finally {
      setIsFollowLoading(false);
    }
  };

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
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="mx-4 mb-4 rounded-2xl border overflow-hidden shadow-xs"
    >
      {/* 1. Upper Content: Media, Title, Tags, Description (Tapping opens resource detail) */}
      <TouchableOpacity activeOpacity={0.92} onPress={onPress}>
        {/* Media Thumbnail / Banner Header */}
        <View className="relative w-full h-44 bg-slate-900 overflow-hidden">
          {material.mediaUrl && material.mediaUrl.startsWith('http') ? (
            <Image
              source={{ uri: material.mediaUrl }}
              className="absolute inset-0 w-full h-full"
              resizeMode="cover"
            />
          ) : (
            <View className="absolute inset-0 items-center justify-center bg-slate-800">
              <Ionicons
                name={isVideo ? 'videocam' : isPdf ? 'document-text' : 'school'}
                size={52}
                color="#64748B"
              />
            </View>
          )}

          {/* Category Badge (Top-Left) */}
          <View className="absolute top-3 left-3 bg-black/60 px-2.5 py-1 rounded-full flex-row items-center">
            <Ionicons
              name={
                isVideo
                  ? 'videocam-outline'
                  : isPdf
                  ? 'document-text-outline'
                  : 'bookmark-outline'
              }
              size={12}
              color="#FFFFFF"
              style={{ marginRight: 4 }}
            />
            <Text className="text-[11px] font-semibold text-white">
              {getCategoryLabel()}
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

        {/* Card Content Body */}
        <View className="p-3.5 pb-1">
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

          {/* Description snippet: 1 line with ...more button */}
          {material.description ? (
            <View className="flex-row items-center mb-1 flex-wrap">
              <Text
                numberOfLines={1}
                style={{ color: colors.textSecondary }}
                className="text-xs leading-relaxed flex-1 mr-1"
              >
                {material.description}
              </Text>
              <View className="px-1 py-0.5">
                <Text style={{ color: isDark ? '#D1D5DB' : '#64748B' }} className="text-xs font-bold">
                  ...more
                </Text>
              </View>
            </View>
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

          {/* Follow Button */}
          {showFollowButton && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleFollowPress}
              disabled={isFollowLoading}
              style={{
                backgroundColor: isFollowing ? colors.surfaceElevated : colors.active,
                borderColor: isFollowing ? colors.border : 'transparent',
              }}
              className="px-3 py-1 rounded-full border items-center justify-center ml-2"
            >
              <Text
                style={{
                  color: isFollowing ? colors.textPrimary : colors.activeText,
                }}
                className="text-[11px] font-semibold"
              >
                {isFollowing ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>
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
  );
}
