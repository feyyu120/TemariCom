import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { LearningMaterial } from '../types';

interface LearningMaterialCardProps {
  material: LearningMaterial;
  onPress: () => void;
  onLikePress?: () => void;
  onBookmarkPress?: () => void;
  onDownloadPress?: () => void;
}

export function LearningMaterialCard({
  material,
  onPress,
  onLikePress,
  onBookmarkPress,
  onDownloadPress,
}: LearningMaterialCardProps) {
  const { colors } = useTheme();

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

  // Dynamic button label & icon based on format
  const getActionLabel = () => {
    if (isVideo) return 'Watch';
    if (isPdf) return 'Read';
    return 'View';
  };

  const getActionIcon = () => {
    if (isVideo) return 'play';
    if (isPdf) return 'book-outline';
    return 'eye-outline';
  };

  // Author details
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

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="mx-4 mb-4 rounded-2xl border overflow-hidden shadow-xs"
    >
      {/* Media Thumbnail / Banner Header */}
      <View className="relative w-full h-44 bg-slate-900 overflow-hidden">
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
              name={isVideo ? 'videocam-outline' : 'document-text-outline'}
              size={48}
              color={colors.textTertiary}
            />
          </View>
        )}

        {/* Dark subtle overlay for contrast */}
        <View className="absolute inset-0 bg-black/30" />

        {/* Category Pill Top Left */}
        <View className="absolute top-3 left-3 bg-black/65 px-2.5 py-1 rounded-full flex-row items-center z-10">
          <Ionicons
            name={isVideo ? 'videocam' : 'document-text'}
            size={12}
            color="#FFFFFF"
            style={{ marginRight: 4 }}
          />
          <Text className="text-[11px] font-semibold text-white">
            {getCategoryLabel()}
          </Text>
        </View>

        {/* Centered Video Play Button */}
        {isVideo && (
          <View className="absolute inset-0 items-center justify-center pointer-events-none">
            <View className="w-13 h-13 rounded-full bg-black/60 items-center justify-center border border-white/25 shadow-lg">
              <Ionicons name="play" size={26} color="#FFFFFF" style={{ marginLeft: 3 }} />
            </View>
          </View>
        )}

        {/* Video Duration Badge Bottom Right */}
        {isVideo && material.durationSeconds && (
          <View className="absolute bottom-2.5 right-3 bg-black/80 px-2 py-0.5 rounded-md flex-row items-center">
            <Text className="text-[11px] font-medium text-white">
              {formatDuration(material.durationSeconds)}
            </Text>
          </View>
        )}

        {/* PDF Page Count Badge Bottom Right */}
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
      <View className="p-3.5">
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

        {/* Description snippet */}
        {material.description && (
          <Text
            numberOfLines={2}
            style={{ color: colors.textSecondary }}
            className="text-xs leading-relaxed mb-3"
          >
            {material.description}
          </Text>
        )}

        {/* Author row (No blindly assigned "Student" or "University") */}
        <View className="flex-row items-center justify-between mb-3 pt-1 border-t border-dashed" style={{ borderColor: colors.borderSubtle }}>
          <View className="flex-row items-center flex-1 mr-2">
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
            <View className="flex-1">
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
          </View>
        </View>

        {/* Footer Actions: Like, Bookmark, and Watch/Read */}
        <View className="flex-row items-center justify-between pt-2 border-t" style={{ borderColor: colors.borderSubtle }}>
          <View className="flex-row items-center gap-3">
            {/* Like Button */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={onLikePress}
              className="flex-row items-center py-1 px-1.5"
            >
              <Ionicons
                name={material.isLikedByCaller ? 'heart' : 'heart-outline'}
                size={18}
                color={material.isLikedByCaller ? colors.danger : colors.textSecondary}
              />
              <Text
                style={{
                  color: material.isLikedByCaller ? colors.danger : colors.textSecondary,
                }}
                className="text-xs font-medium ml-1"
              >
                {material.likeCount}
              </Text>
            </TouchableOpacity>

            {/* Bookmark Button */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={onBookmarkPress}
              className="flex-row items-center py-1 px-1.5"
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
                className="text-xs font-medium ml-1"
              >
                {material.bookmarkCount}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Action Button: "Watch" if video, "Read" if pdf/doc, "View" otherwise */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onDownloadPress || onPress}
            style={{
              backgroundColor: colors.active,
            }}
            className="flex-row items-center px-3.5 py-1.5 rounded-lg"
          >
            <Ionicons
              name={getActionIcon() as any}
              size={15}
              color={colors.activeText}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{ color: colors.activeText }}
              className="text-xs font-bold"
            >
              {getActionLabel()}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}
