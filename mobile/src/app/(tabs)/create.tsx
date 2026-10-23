import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { UserAvatar } from '@/components/common/UserAvatar';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { LostFoundItem, PostItemModal } from '@/features/lostfound';
import { CreateMaterialModal, learningApiService } from '@/features/learning';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';

type PictureMode = 'with_picture' | 'without_picture';
type CreateMode = 'post' | 'lost_item' | 'materials' | 'promote';

interface ModeOption {
  id: CreateMode;
  label: string;
}

const MODES: ModeOption[] = [
  { id: 'post', label: 'Post' },
  { id: 'lost_item', label: 'Lost Item' },
  { id: 'materials', label: 'Learning Materials' },
  { id: 'promote', label: 'Promote Product' },
];

export default function CreateScreen() {
  const { colors, isDark } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { showSystemToast } = useInAppToast();

  const [pictureMode, setPictureMode] = useState<PictureMode>('with_picture');
  const [selectedMode, setSelectedMode] = useState<CreateMode>('post');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');

  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [postItemModalVisible, setPostItemModalVisible] = useState(false);
  const [createMaterialModalVisible, setCreateMaterialModalVisible] = useState(false);

  const handlePickImage = useCallback(async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showSystemToast({
          title: 'Permission Needed',
          message: 'Please allow access to your photo gallery to select a picture.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedImage(result.assets[0].uri);
        Haptics.selectionAsync().catch(() => {});
      }
    } catch (e) {
      console.error('[CreateScreen] Failed to pick image:', e);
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

      if (mode === 'materials') {
        if (!isAuthenticated) {
          setAuthModalVisible(true);
          return;
        }
        setCreateMaterialModalVisible(true);
        return;
      }

      if (mode === 'promote') {
        showSystemToast({
          title: 'Coming Soon',
          message: 'Promote Product in marketplace is coming soon!',
        });
        return;
      }

      setSelectedMode('post');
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
      router.push('/(tabs)/lostfound' as any);
    },
    [showSystemToast]
  );

  const handleMaterialCreated = useCallback(
    async (payload: any) => {
      await learningApiService.createMaterial(payload);
      setCreateMaterialModalVisible(false);
      showSystemToast({
        title: 'Material Published',
        message: 'Your study material has been shared successfully!',
      });
      router.push('/(tabs)/learn');
    },
    [showSystemToast]
  );

  const handleSharePost = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    showSystemToast({
      title: 'Coming Soon',
      message: 'Campus feed post publishing is coming soon!',
    });
  }, [showSystemToast]);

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

          {/* Top Options: With picture & Without pictures */}
          <View
            style={{
              backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
            }}
            className="flex-row p-1 rounded-full items-center"
          >
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setPictureMode('with_picture');
                if (!selectedImage) {
                  handlePickImage();
                }
              }}
              style={{
                backgroundColor:
                  pictureMode === 'with_picture'
                    ? isDark
                      ? colors.surfaceElevated
                      : '#FFFFFF'
                    : 'transparent',
              }}
              className="px-3.5 py-1.5 rounded-full"
            >
              <Text
                style={{
                  color:
                    pictureMode === 'with_picture'
                      ? colors.textPrimary
                      : colors.textSecondary,
                }}
                className={`text-xs ${
                  pictureMode === 'with_picture' ? 'font-bold' : 'font-medium'
                }`}
              >
                With picture
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setPictureMode('without_picture');
              }}
              style={{
                backgroundColor:
                  pictureMode === 'without_picture'
                    ? isDark
                      ? colors.surfaceElevated
                      : '#FFFFFF'
                    : 'transparent',
              }}
              className="px-3.5 py-1.5 rounded-full"
            >
              <Text
                style={{
                  color:
                    pictureMode === 'without_picture'
                      ? colors.textPrimary
                      : colors.textSecondary,
                }}
                className={`text-xs ${
                  pictureMode === 'without_picture' ? 'font-bold' : 'font-medium'
                }`}
              >
                Without pictures
              </Text>
            </Pressable>
          </View>

          {/* Share Button */}
          <Pressable
            onPress={handleSharePost}
            style={{
              backgroundColor: colors.active,
            }}
            className="px-4 py-1.5 rounded-full active:opacity-80"
          >
            <Text style={{ color: colors.activeText }} className="text-xs font-bold">
              Share
            </Text>
          </Pressable>
        </View>

        {/* Content Area */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
          {pictureMode === 'with_picture' ? (
            /* Mode 1: With Picture */
            <ScrollView
              className="flex-1 px-4 pt-3"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {selectedImage ? (
                /* Selected Image Preview */
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="w-full h-80 rounded-2xl overflow-hidden border relative"
                >
                  <Image
                    source={{ uri: selectedImage }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />

                  {/* Top Overlay Buttons */}
                  <View className="absolute top-3 right-3 flex-row gap-2">
                    <Pressable
                      onPress={handlePickImage}
                      className="px-3 py-1.5 rounded-full bg-black/60 flex-row items-center gap-1 active:opacity-80"
                    >
                      <Ionicons name="images" size={14} color="#FFFFFF" />
                      <Text className="text-white text-xs font-medium">Change</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setSelectedImage(null)}
                      className="w-8 h-8 rounded-full bg-black/60 items-center justify-center active:opacity-80"
                    >
                      <Ionicons name="trash" size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              ) : (
                /* Gallery Picker Prompt Card */
                <Pressable
                  onPress={handlePickImage}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="w-full h-80 rounded-2xl border-2 border-dashed items-center justify-center active:opacity-90"
                >
                  <View
                    style={{ backgroundColor: isDark ? '#272E3F' : '#E0E7FF' }}
                    className="w-16 h-16 rounded-full items-center justify-center mb-3"
                  >
                    <Ionicons
                      name="images-outline"
                      size={32}
                      color={isDark ? '#93C5FD' : '#3B82F6'}
                    />
                  </View>
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-base font-bold text-center"
                  >
                    Open Gallery
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs text-center mt-1 max-w-[220px] leading-relaxed"
                  >
                    Tap to select a photo from your device to share with campus
                  </Text>

                  <View
                    style={{ backgroundColor: colors.active }}
                    className="mt-4 px-4 py-2 rounded-full flex-row items-center gap-1.5"
                  >
                    <Ionicons name="image" size={16} color={colors.activeText} />
                    <Text style={{ color: colors.activeText }} className="text-xs font-bold">
                      Choose Photo
                    </Text>
                  </View>
                </Pressable>
              )}

              {/* Caption / Description Input */}
              <View className="mt-3.5 mb-6">
                <TextInput
                  value={caption}
                  onChangeText={setCaption}
                  placeholder="Write a caption or description for your post..."
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  style={{
                    color: colors.textPrimary,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    minHeight: 80,
                    textAlignVertical: 'top',
                  }}
                  className="p-3.5 rounded-xl border text-sm"
                />
              </View>
            </ScrollView>
          ) : (
            /* Mode 2: Without Pictures (Text Only) */
            <ScrollView
              className="flex-1 px-4 pt-4"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Author Row */}
              <View className="flex-row items-center mb-4">
                <UserAvatar url={user?.avatar_url} size={42} />
                <View className="ml-3">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-sm font-bold"
                  >
                    {user?.full_name || 'Student'}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs mt-0.5"
                  >
                    Campus Text Post
                  </Text>
                </View>
              </View>

              {/* Text Input */}
              <TextInput
                multiline
                autoFocus
                value={caption}
                onChangeText={setCaption}
                placeholder="What's on your mind? Share campus updates, questions, or ideas..."
                placeholderTextColor={colors.textSecondary}
                style={{
                  color: colors.textPrimary,
                  minHeight: 180,
                  textAlignVertical: 'top',
                }}
                className="text-base leading-relaxed px-1"
              />
            </ScrollView>
          )}
        </KeyboardAvoidingView>

        {/* Bottom Horizontal Mode Selector (TikTok / Instagram Style) */}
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

        {/* Modals */}
        <PostItemModal
          visible={postItemModalVisible}
          onClose={() => setPostItemModalVisible(false)}
          onItemCreated={handleItemCreated}
        />

        <CreateMaterialModal
          visible={createMaterialModalVisible}
          onClose={() => setCreateMaterialModalVisible(false)}
          onSubmit={handleMaterialCreated}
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
