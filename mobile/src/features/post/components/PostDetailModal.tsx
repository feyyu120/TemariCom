import React, { useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useTheme } from '@/theme';
import { Post } from '../types';
import { getPostMediaPresentation } from '../utils/postMedia';
import { AuthorConnectionButton } from './AuthorConnectionButton';

interface PostDetailModalProps {
  visible: boolean;
  post: Post | null;
  onClose: () => void;
  onToggleLike?: () => void;
  onToggleBookmark?: () => void;
  onPlayVideo?: (post: Post) => void;
  onAuthRequired?: () => void;
}

function PostDetailModalContent({
  visible,
  post,
  onClose,
  onToggleLike,
  onToggleBookmark,
  onPlayVideo,
  onAuthRequired,
}: PostDetailModalProps) {
  const { colors } = useTheme();
  const { user } = useAuth();

  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);

  if (!post) return null;

  const {
    hasAttachedFile,
    isVideo,
    isPdf,
    isImageMedia,
    imagePreviewUrl,
    badgeLabel,
  } = getPostMediaPresentation(post);

  const handleOpenResource = async () => {
    if (isVideo && onPlayVideo) {
      onPlayVideo(post);
      return;
    }
    const targetUrl = post.externalUrl || post.mediaUrl;
    if (targetUrl) {
      try {
        const canOpen = await Linking.canOpenURL(targetUrl);
        if (canOpen) {
          await Linking.openURL(targetUrl);
        } else {
          Alert.alert('Unavailable', 'Could not open this resource link on this device.');
        }
      } catch {
        Alert.alert('Error', 'Could not open this resource.');
      }
    } else {
      Alert.alert('Unavailable', 'No file attached to this post.');
    }
  };

  const authorName =
    post.author?.fullName?.trim() ||
    (post.author?.username?.trim() ? `@${post.author.username.trim()}` : '');
  const authorInitial = authorName ? authorName.replace(/^@/, '').charAt(0).toUpperCase() : 'U';

  const authorId = post.author?.id || post.userId;
  const isOwnPost = Boolean(user && user.id && (user.id === authorId || user.id === post.userId));
  const showConnectButton = !isOwnPost && Boolean(authorId);

  const institution = post.institutionName?.trim() || '';
  const department = post.departmentName?.trim() || '';
  const institutionSubline = institution
    ? department
      ? `${institution} • ${department}`
      : institution
    : department || '';

  const getResourceLabel = () => {
    if (isVideo) return 'Watch Video';
    if (isPdf) return 'Read Document';
    if (post.postType === 'link') return 'Open Link';
    return 'Open File';
  };

  const getResourceIcon = (): keyof typeof Ionicons.glyphMap => {
    if (isVideo) return 'play';
    if (isPdf) return 'book-outline';
    if (post.postType === 'link') return 'open-outline';
    return 'document-outline';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{
          flex: 1,
          backgroundColor: colors.background,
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
          <Pressable
            onPress={onClose}
            hitSlop={10}
            className="w-10 h-10 items-center justify-center rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </Pressable>
          <Text
            numberOfLines={1}
            style={{ color: colors.textPrimary }}
            className="text-base font-bold flex-1 text-center mx-2"
          >
            Post Details
          </Text>
          <View className="w-10" />
        </View>

        {/* Modal Scroll Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          className="flex-1"
        >
          {/* Single Unified Post Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="rounded-2xl border overflow-hidden"
          >
            {/* 1. Poster / Author Row */}
            <View
              style={{ borderBottomColor: colors.borderSubtle }}
              className="flex-row items-center justify-between px-4 py-3.5 border-b"
            >
              <View className="flex-row items-center flex-1 mr-2">
                {post.author?.avatarUrl ? (
                  <Image
                    source={{ uri: post.author.avatarUrl }}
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
                    {post.isVerified && (
                      <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                    )}
                  </View>
                  {Boolean(institutionSubline) && (
                    <Text
                      style={{ color: colors.textTertiary }}
                      className="text-xs mt-0.5"
                    >
                      {institutionSubline}
                    </Text>
                  )}
                </View>
              </View>

              {showConnectButton && (
                <AuthorConnectionButton
                  authorId={authorId}
                  authorName={authorName}
                  status={post.connectionStatus}
                  onAuthRequired={onAuthRequired}
                  compact={false}
                />
              )}
            </View>

            {/* 2. Content: Badges, Title, Description, Tags & Media */}
            <View className="p-4">
              {/* Type Label (shown on details page), Study Level & Institution */}
              <View className="flex-row items-center flex-wrap gap-2 mb-3">
                <View
                  style={{ backgroundColor: colors.active }}
                  className="px-2.5 py-1 rounded-md"
                >
                  <Text style={{ color: colors.activeText }} className="text-xs font-bold uppercase">
                    {badgeLabel}
                  </Text>
                </View>

                {post.studyLevel ? (
                  <View
                    style={{
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.borderSubtle,
                    }}
                    className="px-2.5 py-1 rounded-md border"
                  >
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-medium capitalize">
                      {post.studyLevel}
                    </Text>
                  </View>
                ) : null}

                {Boolean(post.institutionName?.trim()) && (
                  <View
                    style={{
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.borderSubtle,
                    }}
                    className="px-2.5 py-1 rounded-md border"
                  >
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-medium">
                      {post.institutionName}
                    </Text>
                  </View>
                )}
              </View>

              {/* Title */}
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xl font-bold leading-tight mb-2.5"
              >
                {post.title}
              </Text>

              {/* Description */}
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm leading-relaxed mb-3"
              >
                {post.description || 'No description provided for this post.'}
              </Text>

              {/* Tags */}
              {post.tags && post.tags.length > 0 ? (
                <View className="flex-row flex-wrap gap-2 mb-3">
                  {post.tags.map((tag, idx) => (
                    <View
                      key={idx}
                      style={{
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.borderSubtle,
                      }}
                      className="px-2.5 py-1 rounded-full border"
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
              ) : null}

              {/* Media Preview inside the same card */}
              {hasAttachedFile ? (
                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={() => {
                    if (isImageMedia && imagePreviewUrl) {
                      setIsImageViewerOpen(true);
                    } else {
                      handleOpenResource();
                    }
                  }}
                  style={{ borderColor: colors.borderSubtle }}
                  className="relative w-full h-64 bg-slate-900 rounded-xl border justify-center items-center overflow-hidden mt-1"
                >
                  {isImageMedia ? (
                    <Image
                      source={{ uri: imagePreviewUrl }}
                      className="w-full h-full"
                      resizeMode="contain"
                    />
                  ) : (
                    <View
                      style={{ backgroundColor: colors.surfaceElevated }}
                      className="absolute inset-0 w-full h-full items-center justify-center px-6"
                    >
                      <Ionicons
                        name={isVideo ? 'play-circle-outline' : isPdf ? 'document-text-outline' : 'link-outline'}
                        size={56}
                        color={colors.textTertiary}
                      />
                      {Boolean(post.mediaName) && (
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textSecondary }}
                          className="text-xs font-semibold mt-2 text-center"
                        >
                          {post.mediaName}
                        </Text>
                      )}
                    </View>
                  )}

                  {isVideo && <View className="absolute inset-0 bg-black/40" />}

                  {isVideo && (
                    <View className="w-16 h-16 rounded-full bg-black/70 items-center justify-center border border-white/30">
                      <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 4 }} />
                    </View>
                  )}

                  {/* Image tap-to-view-full hint (Download is shown only inside full viewer) */}
                  {!isVideo && isImageMedia && (
                    <View className="absolute bottom-3 right-3 bg-black/75 px-2.5 py-1 rounded-md flex-row items-center border border-white/10">
                      <Ionicons name="scan-outline" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                      <Text className="text-xs font-semibold text-white">Tap to view full</Text>
                    </View>
                  )}

                  {isPdf && post.pageCount ? (
                    <View className="absolute bottom-3 right-3 bg-black/80 px-2.5 py-1 rounded-md flex-row items-center">
                      <Ionicons name="reader-outline" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                      <Text className="text-xs font-semibold text-white">
                        {post.pageCount} Pages
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              ) : null}

              {/* Resource CTA only for non-image attachments (Video / PDF / Link) */}
              {hasAttachedFile && !isImageMedia ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleOpenResource}
                  style={{ backgroundColor: colors.active }}
                  className="w-full h-11 rounded-xl items-center justify-center flex-row mt-3"
                >
                  <Ionicons
                    name={getResourceIcon()}
                    size={17}
                    color={colors.activeText}
                    style={{ marginRight: 8 }}
                  />
                  <Text style={{ color: colors.activeText }} className="text-sm font-bold">
                    {getResourceLabel()}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* 3. Card Footer: Like & Save Icons on the same card */}
            <View
              style={{ borderTopColor: colors.borderSubtle }}
              className="flex-row items-center justify-between px-4 py-3 border-t"
            >
              <Pressable
                onPress={onToggleLike}
                hitSlop={8}
                className="flex-row items-center py-1 px-2 active:opacity-70"
                accessibilityRole="button"
                accessibilityLabel={post.isLikedByCaller ? 'Unlike post' : 'Like post'}
              >
                <Ionicons
                  name={post.isLikedByCaller ? 'heart' : 'heart-outline'}
                  size={21}
                  color={post.isLikedByCaller ? colors.danger : colors.textSecondary}
                />
                <Text
                  style={{
                    color: post.isLikedByCaller ? colors.danger : colors.textSecondary,
                  }}
                  className="text-sm font-semibold ml-1.5"
                >
                  {post.likeCount} {post.likeCount === 1 ? 'Like' : 'Likes'}
                </Text>
              </Pressable>

              <Pressable
                onPress={onToggleBookmark}
                hitSlop={8}
                className="flex-row items-center py-1 px-2 active:opacity-70"
                accessibilityRole="button"
                accessibilityLabel={post.isBookmarkedByMe ? 'Remove from saved' : 'Save post'}
              >
                <Ionicons
                  name={post.isBookmarkedByMe ? 'bookmark' : 'bookmark-outline'}
                  size={20}
                  color={post.isBookmarkedByMe ? colors.textPrimary : colors.textSecondary}
                />
                <Text
                  style={{
                    color: post.isBookmarkedByMe ? colors.textPrimary : colors.textSecondary,
                  }}
                  className="text-sm font-semibold ml-1.5"
                >
                  {post.isBookmarkedByMe ? 'Saved' : 'Save'}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Full-Screen In-App Image Viewer Modal (Download shown here only after tapping to view full) */}
      {isImageMedia && Boolean(imagePreviewUrl) && (
        <Modal
          visible={isImageViewerOpen}
          transparent={false}
          animationType="fade"
          onRequestClose={() => setIsImageViewerOpen(false)}
        >
          <SafeAreaView
            edges={['top', 'bottom']}
            style={{ backgroundColor: '#000000', flex: 1, justifyContent: 'space-between' }}
          >
            {/* Top Close Bar */}
            <View className="flex-row items-center justify-between px-4 py-3 z-10">
              <Text numberOfLines={1} className="text-white text-sm font-semibold flex-1 mr-4">
                {post.title}
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setIsImageViewerOpen(false)}
                className="w-10 h-10 rounded-full bg-white/20 items-center justify-center"
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* In-App Full Image Display */}
            <View className="flex-1 justify-center items-center px-2">
              <Image
                source={{ uri: imagePreviewUrl }}
                className="w-full h-full"
                resizeMode="contain"
              />
            </View>

            {/* Bottom Download CTA Bar */}
            <View className="p-4 flex-row justify-center">
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleOpenResource}
                className="flex-row items-center bg-white/15 px-6 py-3 rounded-full border border-white/25"
              >
                <Ionicons name="download-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text className="text-white text-sm font-bold">Download Image</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </Modal>
  );
}

export function PostDetailModal(props: PostDetailModalProps) {
  if (!props.visible || !props.post) return null;
  return <PostDetailModalContent {...props} />;
}
