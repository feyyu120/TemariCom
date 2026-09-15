import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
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
  onOptionsPress?: (postId: string) => void;
  isHighlighted?: boolean;
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  onLike,
  onBookmark,
  onComment,
  onRepost,
  onShare,
  onOptionsPress,
  isHighlighted = false,
}) => {
  const { colors, isDark } = useTheme();

  const handleLike = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onLike(post.id);
  }, [onLike, post.id]);

  const handleBookmark = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onBookmark(post.id);
  }, [onBookmark, post.id]);

  // Format hashtags with sky blue accent
  const renderFormattedContent = (content: string) => {
    const parts = content.split(/(#[a-zA-Z0-9_]+)/g);
    return (
      <Text className="text-sm leading-relaxed text-textPrimary-light dark:text-textPrimary">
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
          return <Text key={i}>{part}</Text>;
        })}
      </Text>
    );
  };

  const iconSecondaryColor = isDark ? colors.textSecondary : colors.textSecondary;

  return (
    <View
      style={
        isHighlighted
          ? {
              borderColor: '#0284C7',
              borderWidth: 2,
              shadowColor: '#0284C7',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.35,
              shadowRadius: 8,
              elevation: 4,
            }
          : undefined
      }
      className="p-4 mx-4 mb-3 rounded-2xl bg-surface-light dark:bg-surface border border-border-light dark:border-border"
    >
      {/* Post Author Header */}
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center flex-1 mr-2">
          {/* Avatar / Initials */}
          <View
            style={{ backgroundColor: post.author.avatarBg || '#3B82F6' }}
            className="w-10 h-10 rounded-full items-center justify-center mr-3 shadow-sm"
          >
            <Text className="text-sm font-bold text-white">
              {post.author.initials}
            </Text>
          </View>

          {/* Author Details */}
          <View className="flex-1">
            <View className="flex-row items-center">
              <Text className="text-sm font-bold text-textPrimary-light dark:text-textPrimary mr-1.5">
                {post.author.name}
              </Text>
              {post.author.isVerified && (
                <Ionicons name="checkmark-circle" size={15} color="#3B82F6" />
              )}
            </View>

            <Text
              numberOfLines={1}
              className="text-xs text-textSecondary-light dark:text-textSecondary"
            >
              {post.author.campus} · {post.author.department}
            </Text>

            <Text className="text-[11px] text-textTertiary-light dark:text-textTertiary">
              {post.timestamp}
            </Text>
          </View>
        </View>

        {/* Options Button */}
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

      {/* Post Actions Footer: Like, Comment, Repost, Share, Bookmark */}
      <View className="flex-row items-center justify-between pt-2 mt-1 border-t border-border-light/60 dark:border-border/60">
        <View className="flex-row items-center space-x-5">
          {/* Like */}
          <Pressable
            onPress={handleLike}
            className="flex-row items-center mr-4 py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Like post, ${post.likesCount} likes`}
          >
            <Ionicons
              name={post.isLiked ? 'heart' : 'heart-outline'}
              size={18}
              color={post.isLiked ? '#EF4444' : iconSecondaryColor}
            />
            <Text
              className={`ml-1.5 text-xs font-medium ${
                post.isLiked
                  ? 'text-red-500 font-semibold'
                  : 'text-textSecondary-light dark:text-textSecondary'
              }`}
            >
              {post.likesCount}
            </Text>
          </Pressable>

          {/* Comment */}
          <Pressable
            onPress={() => onComment?.(post.id)}
            className="flex-row items-center mr-4 py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Comment on post, ${post.commentsCount} comments`}
          >
            <Ionicons
              name="chatbubble-outline"
              size={17}
              color={iconSecondaryColor}
            />
            <Text className="ml-1.5 text-xs font-medium text-textSecondary-light dark:text-textSecondary">
              {post.commentsCount}
            </Text>
          </Pressable>

          {/* Repost */}
          <Pressable
            onPress={() => onRepost?.(post.id)}
            className="flex-row items-center mr-4 py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Repost, ${post.repostsCount} reposts`}
          >
            <Ionicons
              name="repeat-outline"
              size={18}
              color={iconSecondaryColor}
            />
            <Text className="ml-1.5 text-xs font-medium text-textSecondary-light dark:text-textSecondary">
              {post.repostsCount}
            </Text>
          </Pressable>

          {/* Share */}
          <Pressable
            onPress={() => onShare?.(post.id)}
            className="flex-row items-center py-1 active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel={`Share, ${post.sharesCount} shares`}
          >
            <Ionicons
              name="paper-plane-outline"
              size={17}
              color={iconSecondaryColor}
            />
            <Text className="ml-1.5 text-xs font-medium text-textSecondary-light dark:text-textSecondary">
              {post.sharesCount}
            </Text>
          </Pressable>
        </View>

        {/* Bookmark */}
        <Pressable
          onPress={handleBookmark}
          className="py-1 pl-2 active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="Bookmark post"
        >
          <Ionicons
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
  );
};

export default React.memo(FeedPostCard);

