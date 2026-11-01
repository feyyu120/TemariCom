import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';
import { FeedPost } from '../types';
import CodeSnippetBlock from './CodeSnippetBlock';
import PostImageGallery from './PostImageGallery';

interface FeedPostCardProps {
  post: FeedPost;
  onLike: (postId: string) => void;
  onBookmark: (postId: string) => void;
  onComment?: (postId: string) => void;
  onRepost?: (postId: string) => void;
  onShare?: (postId: string) => void;
  onFollow?: (authorId: string) => void;
  onOptionsPress?: (postId: string) => void;
  isHighlighted?: boolean;
}

/**
 * Format metric counts for X/Twitter style action counts (e.g. 342, 1.2K, 4.8K, 128K)
 */
function formatMetricCount(count?: number | string): string {
  if (count === undefined || count === null) return '0';
  if (typeof count === 'string') return count;
  if (count < 1000) return count.toString();
  if (count < 1000000) {
    const k = count / 1000;
    return (k >= 10 ? Math.round(k) : Math.round(k * 10) / 10) + 'K';
  }
  const m = count / 1000000;
  return (m >= 10 ? Math.round(m) : Math.round(m * 10) / 10) + 'M';
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  onLike,
  onBookmark,
  onComment,
  onRepost,
  onShare,
  onFollow,
  onOptionsPress,
  isHighlighted = false,
}) => {
  const { colors, isDark } = useTheme();
  const [isFollowing, setIsFollowing] = useState(post.author.isFollowing ?? false);

  const handleLike = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onLike(post.id);
  }, [onLike, post.id]);

  const handleBookmark = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onBookmark(post.id);
  }, [onBookmark, post.id]);

  const handleRepost = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onRepost?.(post.id);
  }, [onRepost, post.id]);

  const handleShare = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onShare?.(post.id);
  }, [onShare, post.id]);

  const handleFollow = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIsFollowing((prev) => !prev);
    onFollow?.(post.author.id);
  }, [onFollow, post.author.id]);

  // Format hashtags with sky blue accent
  const renderFormattedContent = (content: string) => {
    const parts = content.split(/(#[a-zA-Z0-9_]+)/g);
    return (
      <Text
        style={{ color: colors.textPrimary }}
        className="text-[16px] leading-relaxed text-textPrimary-light dark:text-textPrimary"
      >
        {parts.map((part, i) => {
          if (part.startsWith('#')) {
            return (
              <Text
                key={i}
                className="font-medium text-sky-600 dark:text-sky-400"
              >
                {part}
              </Text>
            );
          }
          return <Text key={i} style={{ color: colors.textPrimary }}>{part}</Text>;
        })}
      </Text>
    );
  };

  const iconSecondaryColor = colors.textSecondary;
  const authorHandle = post.author.username
    ? `@${post.author.username}`
    : post.author.campus
    ? `@${post.author.name.toLowerCase().replace(/\s+/g, '')}`
    : `@${post.author.name.toLowerCase()}`;

  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        isHighlighted && {
          borderColor: '#0284C7',
          borderWidth: 2,
          shadowColor: '#0284C7',
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.35,
          shadowRadius: 8,
          elevation: 4,
        },
      ]}
      className="p-4 mx-4 mb-3 rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border"
    >
      {/* Post Author Header: Avatar, Name + Verified check, Handle · Time, and Options menu */}
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center flex-1 mr-2">
          {/* Avatar / Photo or Initials */}
          {post.author.avatarUrl ? (
            <Image
              source={{ uri: post.author.avatarUrl }}
              className="w-10 h-10 rounded-full mr-3 shadow-sm"
              contentFit="cover"
            />
          ) : (
            <View
              style={{ backgroundColor: isDark ? '#1F2430' : '#E2E8F0' }}
              className="w-10 h-10 rounded-full items-center justify-center mr-3 shadow-sm"
            >
              <Ionicons
                name="person"
                size={20}
                color={isDark ? '#9CA3AF' : '#64748B'}
              />
            </View>
          )}

          {/* Author Details */}
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center flex-wrap">
              <Text
                numberOfLines={1}
                style={{ color: colors.textPrimary }}
                className="text-[16px] font-bold text-textPrimary-light dark:text-textPrimary shrink"
              >
                {post.author.name}
              </Text>
              {post.author.isVerified && (
                <VerificationBadge size={16} className="ml-1 shrink-0" />
              )}
              <Pressable
                onPress={handleFollow}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={
                  isFollowing
                    ? `Following ${post.author.name}`
                    : `Follow ${post.author.name}`
                }
                className="ml-3.5 active:opacity-60 py-0.5 shrink-0"
              >
                <Text
                  style={{
                    color: isFollowing ? colors.textSecondary : colors.textPrimary,
                  }}
                  className={`text-sm ${isFollowing ? 'font-medium' : 'font-bold'}`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>

            <Text
              numberOfLines={1}
              style={{ color: colors.textSecondary }}
              className="text-[13px] text-textSecondary-light dark:text-textSecondary mt-0.5"
            >
              {authorHandle} · {post.timestamp}
            </Text>
          </View>
        </View>

        {/* Options Button: Three dots */}
        <Pressable
          onPress={() => onOptionsPress?.(post.id)}
          className="p-1 -mr-1 rounded-full active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="Post options"
        >
          <Ionicons
            name="ellipsis-horizontal"
            size={18}
            color={iconSecondaryColor}
          />
        </Pressable>
      </View>

      {/* Post Text Content */}
      <View className="mb-2">
        {renderFormattedContent(post.content)}
      </View>

      {/* Code Snippet Attachment */}
      {post.codeSnippet && <CodeSnippetBlock snippet={post.codeSnippet} />}

      {/* Image Gallery Attachment */}
      {post.images && post.images.length > 0 && (
        <PostImageGallery images={post.images} />
      )}

      {/* Video or PDF File Badges/Attachments */}
      {post.media && post.media.some((m) => m.mediaType === 'pdf' || m.mediaType === 'video' || m.mediaType === 'file') && (
        <View className="my-2.5 gap-2">
          {post.media
            .filter((m) => m.mediaType === 'pdf' || m.mediaType === 'video' || m.mediaType === 'file')
            .map((item) => (
              <View
                key={item.id}
                style={{
                  backgroundColor: isDark ? '#1C2128' : '#F6F8FA',
                  borderColor: colors.border,
                }}
                className="flex-row items-center p-3 rounded-xl border"
              >
                <View
                  style={{
                    backgroundColor:
                      item.mediaType === 'pdf'
                        ? '#EF444415'
                        : item.mediaType === 'video'
                        ? '#3B82F615'
                        : '#10B98115',
                  }}
                  className="w-10 h-10 rounded-lg items-center justify-center mr-3"
                >
                  <Ionicons
                    name={
                      item.mediaType === 'pdf'
                        ? 'document-text'
                        : item.mediaType === 'video'
                        ? 'videocam'
                        : 'folder'
                    }
                    size={22}
                    color={
                      item.mediaType === 'pdf'
                        ? '#EF4444'
                        : item.mediaType === 'video'
                        ? '#3B82F6'
                        : '#10B981'
                    }
                  />
                </View>
                <View className="flex-1 mr-2">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-[13px] font-semibold text-textPrimary-light dark:text-textPrimary"
                    numberOfLines={1}
                  >
                    {item.fileName || (item.mediaType === 'pdf' ? 'PDF Document' : 'Media File')}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[11px] mt-0.5"
                  >
                    {item.mediaType.toUpperCase()}
                    {item.fileSize ? ` • ${(item.fileSize / (1024 * 1024)).toFixed(1)} MB` : ''}
                  </Text>
                </View>
                <Ionicons
                  name="arrow-down-circle-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              </View>
            ))}
        </View>
      )}

      {/* Post Actions Footer: Like, Comment, Repost, Views (left) and Share, Bookmark (right) */}
      <View
        style={{ borderTopColor: colors.border }}
        className="flex-row items-center justify-between pt-3 mt-1 border-t"
      >
        {/* Left Side: Like, Comment, Repost, Views */}
        <View className="flex-row items-center justify-between flex-1 mr-4">
          {/* 1. Like */}
          <Pressable
            onPress={handleLike}
            className="flex-row items-center py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Like post, ${post.likesCount} likes`}
          >
            <MaterialCommunityIcons
              name={post.isLiked ? 'heart' : 'heart-outline'}
              size={18}
              color={post.isLiked ? '#EF4444' : iconSecondaryColor}
            />
            <Text
              style={{
                color: post.isLiked ? '#EF4444' : colors.textSecondary,
              }}
              className={`ml-1.5 text-[13px] font-medium ${
                post.isLiked ? 'font-semibold' : ''
              }`}
            >
              {formatMetricCount(post.likesCount)}
            </Text>
          </Pressable>

          {/* 2. Comment */}
          <Pressable
            onPress={() => onComment?.(post.id)}
            className="flex-row items-center py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Comment on post, ${post.commentsCount} comments`}
          >
            <MaterialCommunityIcons
              name="comment-outline"
              size={18}
              color={iconSecondaryColor}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="ml-1.5 text-[13px] font-medium"
            >
              {formatMetricCount(post.commentsCount)}
            </Text>
          </Pressable>

          {/* 3. Repost */}
          <Pressable
            onPress={handleRepost}
            className="flex-row items-center py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Repost, ${post.repostsCount} reposts`}
          >
            <MaterialCommunityIcons
              name="repeat"
              size={18}
              color={post.isReposted ? '#10B981' : iconSecondaryColor}
            />
            <Text
              style={{
                color: post.isReposted ? '#10B981' : colors.textSecondary,
              }}
              className={`ml-1.5 text-[13px] font-medium ${
                post.isReposted ? 'font-semibold' : ''
              }`}
            >
              {formatMetricCount(post.repostsCount)}
            </Text>
          </Pressable>

          {/* 4. Views / Impressions (eye-outline) */}
          <View className="flex-row items-center py-1">
            <MaterialCommunityIcons
              name="eye-outline"
              size={18}
              color={iconSecondaryColor}
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="ml-1.5 text-[13px] font-medium"
            >
              {formatMetricCount(post.viewsCount || 0)}
            </Text>
          </View>
        </View>

        {/* Right Side: Share (no count) and Save / Bookmark */}
        <View className="flex-row items-center gap-3">
          {/* 5. Share */}
          <Pressable
            onPress={handleShare}
            className="p-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Share post"
          >
            <MaterialCommunityIcons
              name="share-variant"
              size={18}
              color={iconSecondaryColor}
            />
          </Pressable>

          {/* 6. Bookmark */}
          <Pressable
            onPress={handleBookmark}
            className="p-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Bookmark post"
          >
            <MaterialCommunityIcons
              name={post.isBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={
                post.isBookmarked
                  ? isDark
                    ? '#F2F3F5'
                    : '#17191D'
                  : iconSecondaryColor
              }
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

export default React.memo(FeedPostCard);
