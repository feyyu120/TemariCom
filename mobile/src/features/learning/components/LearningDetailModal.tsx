import React, { useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/context/AuthContext';
import { profileQueryKeys } from '@/features/profiles';
import { useTheme } from '@/theme';
import { LearningMaterial } from '../types';
import { learningApiService } from '../services/learningApiService';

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
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isFollowing, setIsFollowing] = useState(Boolean(material?.isFollowingAuthor));
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);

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
        } else {
          Alert.alert('Download', 'Could not open download link on this device.');
        }
      } catch {
        Alert.alert('Download', 'Could not start download for this resource.');
      }
    } else {
      Alert.alert('Download', 'No downloadable file attached to this resource.');
    }
  };

  const authorName =
    material.author?.fullName?.trim() ||
    (material.author?.username?.trim() ? `@${material.author.username.trim()}` : '');
  const authorInitial = authorName ? authorName.replace(/^@/, '').charAt(0).toUpperCase() : 'U';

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
    return 'Download';
  };

  const getActionIcon = () => {
    if (isVideo) return 'play';
    if (isPdf) return 'book-outline';
    return 'download-outline';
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
        {/* Top Navigation Bar with ZERO empty top space */}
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
          contentContainerStyle={{ paddingBottom: 40 }}
          className="flex-1"
        >
          {/* Media Header Preview */}
          <TouchableOpacity
            activeOpacity={!isVideo && material.mediaUrl ? 0.85 : 1}
            onPress={() => {
              if (!isVideo && material.mediaUrl && material.mediaUrl.startsWith('http')) {
                setIsImageViewerOpen(true);
              }
            }}
            className="relative w-full h-64 bg-slate-900 justify-center items-center overflow-hidden"
          >
            {material.mediaUrl && material.mediaUrl.startsWith('http') ? (
              <Image
                source={{ uri: material.mediaUrl }}
                className="w-full h-full"
                resizeMode="contain"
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

            {isVideo && <View className="absolute inset-0 bg-black/40" />}

            {isVideo && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleOpenResource}
                className="w-16 h-16 rounded-full bg-black/70 items-center justify-center border border-white/30"
              >
                <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            )}

            {/* In-app Full Image expansion badge */}
            {!isVideo && material.mediaUrl && material.mediaUrl.startsWith('http') && (
              <View className="absolute bottom-3 right-4 bg-black/75 px-2.5 py-1 rounded-md flex-row items-center border border-white/10">
                <Ionicons name="scan-outline" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text className="text-xs font-semibold text-white">Tap to view full</Text>
              </View>
            )}

            {material.pageCount && (
              <View className="absolute bottom-3 right-4 bg-black/80 px-2.5 py-1 rounded-md flex-row items-center">
                <Ionicons name="reader-outline" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text className="text-xs font-semibold text-white">
                  {material.pageCount} Pages
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Details Content */}
          <View className="p-4">
            {/* Meta Category & Study Level */}
            <View className="flex-row items-center flex-wrap gap-2 mb-3">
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
              className="text-xl font-bold leading-tight mb-3"
            >
              {material.title}
            </Text>

            {/* Author Card with Follow Button */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="flex-row items-center justify-between p-3 rounded-xl border mb-4"
            >
              <View className="flex-row items-center flex-1 mr-2">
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
                  className="px-3.5 py-1.5 rounded-full border items-center justify-center"
                >
                  <Text
                    style={{
                      color: isFollowing ? colors.textPrimary : colors.activeText,
                    }}
                    className="text-xs font-semibold"
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Description Card with Compact, Clean Spacing */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
              className="p-3.5 rounded-xl border mb-4"
            >
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold uppercase tracking-wider mb-2"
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

            {/* Action Buttons: Like + View/Read Resource (Located directly below description, NOT overlapped by gestures) */}
            <View className="flex-row items-center gap-3 pt-2 mb-6">
              {/* Like Button */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={onToggleLike}
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.borderSubtle,
                }}
                className="w-16 h-12 rounded-xl border items-center justify-center flex-row"
              >
                <Ionicons
                  name={material.isLikedByCaller ? 'heart' : 'heart-outline'}
                  size={20}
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
                  style={{ marginRight: 8 }}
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
        </ScrollView>
      </SafeAreaView>

      {/* Full-Screen In-App Image Viewer Modal */}
      {Boolean(material.mediaUrl) && (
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
                {material.title}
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
                source={{ uri: material.mediaUrl }}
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
