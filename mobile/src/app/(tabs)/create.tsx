import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { LostFoundItem, PostItemModal } from '@/features/lostfound';
import { CreateMarketplaceItemModal, MarketplaceItem } from '@/features/marketplace';
import {
  postApiService,
  PostCategory,
  PostType,
  useCreatePost,
} from '@/features/post';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';

type CreateMode = 'posts' | 'notes' | 'lost_item' | 'promote';

interface ModeOption {
  id: CreateMode;
  label: string;
}

const MODES: ModeOption[] = [
  { id: 'posts', label: 'Posts' },
  { id: 'notes', label: 'Notes' },
  { id: 'lost_item', label: 'Lost Item' },
  { id: 'promote', label: 'Promote Product' },
];

interface SelectedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  isImage?: boolean;
}

export default function CreateScreen() {
  const { colors, isDark } = useTheme();
  const { isAuthenticated } = useAuth();
  const { showSystemToast } = useInAppToast();
  const createPostMutation = useCreatePost();

  const [selectedMode, setSelectedMode] = useState<CreateMode>('posts');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [postType, setPostType] = useState<PostType>('other');
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Modals
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [postItemModalVisible, setPostItemModalVisible] = useState(false);
  const [marketplaceModalVisible, setMarketplaceModalVisible] = useState(false);

  // Pick Document / PDF
  const handlePickDocument = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
        ],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const isPdf = asset.name.toLowerCase().endsWith('.pdf');
        setSelectedFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/pdf',
          size: asset.size,
          isImage: false,
        });
        setPostType(isPdf ? 'pdf' : 'document');
        Haptics.selectionAsync().catch(() => {});
      }
    } catch {
      Alert.alert('Error', 'Unable to pick document. Please try again.');
    }
  }, []);

  // Pick Photo or Video from device gallery
  const handlePickMedia = useCallback(async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showSystemToast({
          title: 'Permission Needed',
          message: 'Please allow access to your photo gallery to select photos or videos.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const isVid = asset.type === 'video';
        setSelectedFile({
          uri: asset.uri,
          name: asset.fileName || (isVid ? `video_${Date.now()}.mp4` : `photo_${Date.now()}.jpg`),
          mimeType: asset.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
          size: asset.fileSize,
          isImage: !isVid,
        });
        setPostType(isVid ? 'video' : 'photo');
        Haptics.selectionAsync().catch(() => {});
      }
    } catch (e) {
      console.error('[CreateScreen] Failed to pick media:', e);
      Alert.alert('Error', 'Unable to pick media. Please try again.');
    }
  }, [showSystemToast]);

  const handleSelectMode = useCallback(
    (mode: CreateMode) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

      if (mode === 'lost_item') {
        if (!isAuthenticated) {
          setAuthModalVisible(true);
          return;
        }
        setPostItemModalVisible(true);
        return;
      }

      if (mode === 'promote') {
        if (!isAuthenticated) {
          setAuthModalVisible(true);
          return;
        }
        setMarketplaceModalVisible(true);
        return;
      }

      setSelectedMode(mode);
    },
    [isAuthenticated, showSystemToast]
  );

  const handleItemCreated = useCallback(
    (_newItem: LostFoundItem) => {
      setPostItemModalVisible(false);
      showSystemToast({
        title: 'Item Published',
        message: 'Your lost & found item is now live!',
      });
      router.push('/lostfound' as any);
    },
    [showSystemToast]
  );

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handlePublish = useCallback(async () => {
    if (!isAuthenticated) {
      setAuthModalVisible(true);
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showSystemToast({
        title: 'Title Required',
        message: 'Please provide a title for your post.',
      });
      return;
    }

    try {
      setIsPublishing(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

      let mediaKey: string | undefined;
      let mediaUrl: string | undefined;
      let mediaName: string | undefined;
      let mediaType: string | undefined;
      let mediaSize: number | undefined;

      // Upload file to Cloudflare storage if present in posts mode
      if (selectedMode === 'posts' && selectedFile) {
        try {
          const uploadResult = await postApiService.uploadFile(
            selectedFile.uri,
            selectedFile.name,
            selectedFile.mimeType,
            selectedFile.size
          );
          mediaKey = uploadResult.mediaKey;
          mediaUrl = uploadResult.publicUrl;
          mediaName = selectedFile.name;
          mediaType = selectedFile.mimeType;
          mediaSize = selectedFile.size;
        } catch {
          showSystemToast({
            title: 'Upload Failed',
            message: 'Could not upload the selected file. Try again or remove it to publish as a note.',
          });
          return;
        }
      }

      const hasMedia = selectedMode === 'posts' && Boolean(mediaKey);
      const resolvedPostType: PostType = hasMedia ? postType : 'other';
      const resolvedCategory: PostCategory =
        selectedMode === 'notes' || !hasMedia ? 'lecture_note' : 'other';

      const payload: Record<string, unknown> = {
        title: trimmedTitle,
        description: description.trim() || undefined,
        post_type: resolvedPostType,
        category: resolvedCategory,
        is_public: true,
      };

      if (hasMedia) {
        payload.media_key = mediaKey;
        payload.media_url = mediaUrl;
        payload.media_name = mediaName;
        payload.media_type = mediaType;
        payload.media_size = mediaSize;
      }

      await createPostMutation.mutateAsync(payload);

      showSystemToast({
        title: selectedMode === 'notes' || !hasMedia ? 'Note Published' : 'Post Published',
        message: 'Your publication is now live on the feed!',
      });

      setTitle('');
      setDescription('');
      setSelectedFile(null);
      setPostType('other');
      router.replace('/(tabs)');
    } catch (err: any) {
      console.error('[CreateScreen] Failed to publish:', err);
      showSystemToast({
        title: 'Publish Error',
        message: err?.message || 'Failed to publish post. Please try again.',
      });
    } finally {
      setIsPublishing(false);
    }
  }, [
    isAuthenticated,
    title,
    description,
    selectedMode,
    selectedFile,
    postType,
    createPostMutation,
    showSystemToast,
  ]);

  return (
    <ScreenContainer activeItem="Create">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Top Header Bar */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="w-full h-14 flex-row items-center justify-between px-4 border-b"
        >
          {/* Close button */}
          <Pressable
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)');
              }
            }}
            hitSlop={8}
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>

          {/* Screen Title */}
          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-bold"
          >
            {selectedMode === 'notes' ? 'New Note' : 'New Post'}
          </Text>

          {/* Share / Publish Button */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handlePublish}
            disabled={isPublishing}
            style={{
              backgroundColor: colors.active,
              opacity: isPublishing ? 0.6 : 1,
            }}
            className="px-4 py-1.5 rounded-full flex-row items-center gap-1.5"
            accessibilityRole="button"
            accessibilityLabel="Share post"
          >
            {isPublishing ? (
              <ActivityIndicator size="small" color={colors.activeText} />
            ) : (
              <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                Share
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Content Area */}
        <KeyboardAwareScrollView
          className="flex-1 px-4 pt-3"
          contentContainerStyle={{ paddingBottom: 60 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bottomOffset={20}
        >
            {/* Mode 1: Posts (Upload Files, Photos, or Videos) */}
            {selectedMode === 'posts' && (
              <View className="mb-4">
                {selectedFile ? (
                  /* Selected File / Media Preview Card */
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    }}
                    className="w-full rounded-2xl overflow-hidden border p-3.5 relative"
                  >
                    {selectedFile.isImage ? (
                      /* Image Preview */
                      <View className="w-full h-56 rounded-xl overflow-hidden mb-3 bg-black/10">
                        <Image
                          source={{ uri: selectedFile.uri }}
                          style={{ width: '100%', height: '100%' }}
                          contentFit="cover"
                        />
                      </View>
                    ) : (
                      /* Document or Video Preview Box */
                      <View
                        style={{
                          backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
                        }}
                        className="w-full h-32 rounded-xl items-center justify-center mb-3"
                      >
                        <Ionicons
                          name={postType === 'video' ? 'videocam' : 'document-text'}
                          size={44}
                          color={colors.activeText}
                        />
                        <Text
                          style={{ color: colors.textSecondary }}
                          className="text-xs font-bold uppercase tracking-wider mt-2"
                        >
                          {postType === 'video' ? 'Video File' : 'Document File'}
                        </Text>
                      </View>
                    )}

                    {/* File Meta details */}
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1 mr-3">
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-bold"
                        >
                          {selectedFile.name}
                        </Text>
                        <Text
                          style={{ color: colors.textSecondary }}
                          className="text-xs mt-0.5"
                        >
                          {formatFileSize(selectedFile.size)}
                        </Text>
                      </View>

                      {/* Action buttons */}
                      <View className="flex-row items-center gap-2">
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={handlePickMedia}
                          className="p-2 rounded-full bg-black/10 dark:bg-white/10"
                        >
                          <Ionicons name="images-outline" size={18} color={colors.textPrimary} />
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={handlePickDocument}
                          className="p-2 rounded-full bg-black/10 dark:bg-white/10"
                        >
                          <Ionicons name="document-text-outline" size={18} color={colors.textPrimary} />
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            setSelectedFile(null);
                            setPostType('other');
                          }}
                          className="p-2 rounded-full bg-red-500/10"
                        >
                          <Ionicons name="trash-outline" size={18} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ) : (
                  /* Tap to Upload Card (Files, Photos, or Videos) */
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    }}
                    className="w-full rounded-2xl border-2 border-dashed p-6 items-center justify-center"
                  >
                    <View
                      style={{ backgroundColor: isDark ? '#272E3F' : '#E0E7FF' }}
                      className="w-14 h-14 rounded-full items-center justify-center mb-3"
                    >
                      <Ionicons
                        name="cloud-upload-outline"
                        size={28}
                        color={isDark ? '#93C5FD' : '#3B82F6'}
                      />
                    </View>

                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-base font-bold text-center"
                    >
                      Add a file, photo, or video (optional)
                    </Text>

                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-xs text-center mt-1 mb-4 leading-relaxed max-w-[260px]"
                    >
                      Attach slides, PDFs, photos, or videos — or leave empty to publish as a note
                    </Text>

                    {/* Dual upload buttons */}
                    <View className="flex-row items-center gap-2.5">
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={handlePickDocument}
                        style={{
                          backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
                          borderColor: colors.border,
                        }}
                        className="px-3.5 py-2 rounded-xl border flex-row items-center gap-1.5"
                      >
                        <Ionicons name="document-text-outline" size={16} color={colors.textPrimary} />
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                          Upload Document
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={handlePickMedia}
                        style={{
                          backgroundColor: colors.active,
                        }}
                        className="px-3.5 py-2 rounded-xl flex-row items-center gap-1.5"
                      >
                        <Ionicons name="images" size={16} color={colors.activeText} />
                        <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                          Photos / Videos
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Mode 2: Notes (Text-only without picture or files) */}
            {selectedMode === 'notes' && (
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.05)',
                  borderColor: isDark ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.15)',
                }}
                className="p-3 rounded-xl border mb-4 flex-row items-center"
              >
                <Ionicons name="document-text-outline" size={20} color={colors.activeText} style={{ marginRight: 8 }} />
                <Text style={{ color: colors.textPrimary }} className="text-xs font-medium flex-1">
                  Text-only note: No files or pictures needed. Only title and description are required.
                </Text>
              </View>
            )}

            {/* Title Input (Required) */}
            <View className="mb-3.5">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider mb-1.5"
              >
                Title *
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={selectedMode === 'notes' ? 'Note title...' : 'Give your post a title...'}
                placeholderTextColor={colors.textTertiary}
                style={{
                  color: colors.textPrimary,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="p-3.5 rounded-xl border text-sm font-semibold"
              />
            </View>

            {/* Description Input */}
            <View className="mb-8">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider mb-1.5"
              >
                Description
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={
                  selectedMode === 'notes'
                    ? 'Write your note, summary, or thoughts here...'
                    : 'Write a description for your post...'
                }
                placeholderTextColor={colors.textTertiary}
                multiline
                style={{
                  color: colors.textPrimary,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  minHeight: selectedMode === 'notes' ? 180 : 110,
                  textAlignVertical: 'top',
                }}
                className="p-3.5 rounded-xl border text-sm"
              />
            </View>
          </KeyboardAwareScrollView>

        {/* Bottom Horizontal Mode Selector */}
        {!isKeyboardVisible && (
        <View
          style={{
            backgroundColor: isDark ? '#14171E' : '#FFFFFF',
            borderTopColor: colors.border,
          }}
          className="w-full py-3.5 border-t"
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 20,
              alignItems: 'center',
              gap: 12,
            }}
            className="flex-row"
          >
            {MODES.map((item) => {
              const isSelected = selectedMode === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleSelectMode(item.id)}
                  style={{
                    backgroundColor: isSelected
                      ? isDark
                        ? '#1F2430'
                        : '#E2E8F0'
                      : 'transparent',
                  }}
                  className="items-center py-2 px-3.5 rounded-full"
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <Text
                    style={{
                      color: isSelected ? colors.textPrimary : colors.textSecondary,
                    }}
                    className={`text-xs tracking-wider uppercase ${
                      isSelected ? 'font-black' : 'font-semibold'
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        )}

        {/* Modals */}
        <PostItemModal
          visible={postItemModalVisible}
          onClose={() => setPostItemModalVisible(false)}
          onItemCreated={handleItemCreated}
        />

        <CreateMarketplaceItemModal
          visible={marketplaceModalVisible}
          onClose={() => setMarketplaceModalVisible(false)}
          onItemCreated={(item: MarketplaceItem) => {
            showSystemToast({
              title: 'Listing Posted',
              message: `"${item.title}" is now live in Marketplace.`,
            });
            router.push('/marketplace' as any);
          }}
        />

        <AuthModal
          visible={authModalVisible}
          onClose={() => setAuthModalVisible(false)}
          initialStep="login"
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
