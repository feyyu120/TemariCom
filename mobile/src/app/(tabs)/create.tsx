import React, { useCallback, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ScreenContainer } from '@/components/common';
import { UserAvatar } from '@/components/common/UserAvatar';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';

type PostCategory = 'Discussion' | 'Question' | 'Resource' | 'Event';

const CATEGORIES: PostCategory[] = ['Discussion', 'Question', 'Resource', 'Event'];

export default function CreateScreen() {
  const { colors, isDark } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const { showSystemToast } = useInAppToast();

  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [content, setContent] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<PostCategory>('Discussion');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('typescript');
  const [codeContent, setCodeContent] = useState('');

  const handlePublish = useCallback(async () => {
    if (!content.trim()) return;

    if (!isAuthenticated) {
      setAuthModalVisible(true);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsSubmitting(true);

    try {
      // Simulate post submission / API dispatch
      await new Promise((resolve) => setTimeout(resolve, 600));
      setContent('');
      setCodeContent('');
      setShowCodeInput(false);
      showSystemToast({
        title: 'Post Published',
        message: 'Your post is now live on campus feed!',
      });
      router.replace('/(tabs)');
    } catch {
      showSystemToast({
        title: 'Error',
        message: 'Failed to publish post. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [content, isAuthenticated, showSystemToast]);

  return (
    <ScreenContainer activeItem="Create">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* Header Bar */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="w-full h-14 flex-row items-center justify-between px-4 border-b"
        >
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            className="p-1 -ml-1 rounded-full active:opacity-70"
            accessibilityRole="button"
            accessibilityLabel="Cancel post"
          >
            <Ionicons
              name="close"
              size={24}
              color={colors.textPrimary}
            />
          </Pressable>

          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-bold tracking-tight"
          >
            Create Post
          </Text>

          <Pressable
            onPress={handlePublish}
            disabled={!content.trim() || isSubmitting}
            style={{
              backgroundColor: content.trim() ? (isDark ? '#F2F3F5' : '#17191D') : (isDark ? '#1F2430' : '#E2E8F0'),
              opacity: content.trim() && !isSubmitting ? 1 : 0.5,
            }}
            className="px-4 py-1.5 rounded-full items-center justify-center active:opacity-80"
            accessibilityRole="button"
            accessibilityLabel="Publish post"
          >
            <Text
              style={{
                color: content.trim() ? (isDark ? '#17191D' : '#F2F3F5') : (isDark ? '#6B7280' : '#94A3B8'),
              }}
              className="text-xs font-bold"
            >
              {isSubmitting ? 'Posting...' : 'Publish'}
            </Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
          <ScrollView
            className="flex-1 px-4 pt-4"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Category Filter Pills */}
            <View className="flex-row items-center mb-4">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="flex-row"
              >
                {CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedCategory(cat);
                      }}
                      style={{
                        backgroundColor: isSelected
                          ? isDark
                            ? '#272E3F'
                            : '#E0E7FF'
                          : isDark
                          ? '#181C24'
                          : '#F1F5F9',
                        borderColor: isSelected
                          ? isDark
                            ? '#3B82F6'
                            : '#6366F1'
                          : colors.border,
                      }}
                      className="px-3.5 py-1.5 rounded-full mr-2 border active:opacity-75"
                    >
                      <Text
                        style={{
                          color: isSelected
                            ? isDark
                              ? '#93C5FD'
                              : '#3B82F6'
                            : colors.textSecondary,
                        }}
                        className={`text-xs ${isSelected ? 'font-bold' : 'font-medium'}`}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Author Row */}
            <View className="flex-row items-center mb-4">
              <UserAvatar
                url={user?.avatar_url}
                size={40}
              />
              <View className="ml-3 flex-1">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold"
                >
                  {user?.full_name || (isAuthenticated ? 'Student' : 'Guest Student')}
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs mt-0.5"
                >
                  {isAuthenticated ? 'Posting to Campus Feed' : 'Sign in to sync your posts'}
                </Text>
              </View>
            </View>

            {/* Post Content Input */}
            <TextInput
              multiline
              autoFocus
              value={content}
              onChangeText={setContent}
              placeholder="What's on your mind? Share questions, project updates, or notes with peers..."
              placeholderTextColor={isDark ? '#6B7280' : '#94A3B8'}
              style={{
                color: colors.textPrimary,
                minHeight: 140,
                textAlignVertical: 'top',
              }}
              className="text-base leading-relaxed px-1"
            />

            {/* Code Snippet Input if active */}
            {showCodeInput && (
              <View
                style={{
                  backgroundColor: isDark ? '#0D1117' : '#F6F8FA',
                  borderColor: colors.border,
                }}
                className="p-3 my-3 rounded-xl border"
              >
                <View className="flex-row items-center justify-between pb-2 mb-2 border-b border-border-light dark:border-border">
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs font-semibold uppercase tracking-wider"
                  >
                    Code Snippet ({codeLanguage})
                  </Text>
                  <Pressable
                    onPress={() => setShowCodeInput(false)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color="#EF4444"
                    />
                  </Pressable>
                </View>
                <TextInput
                  multiline
                  value={codeContent}
                  onChangeText={setCodeContent}
                  placeholder="// Paste or write code snippet here..."
                  placeholderTextColor={isDark ? '#4B5563' : '#9CA3AF'}
                  style={{
                    color: isDark ? '#E6EDF3' : '#1F2328',
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    minHeight: 90,
                    textAlignVertical: 'top',
                  }}
                  className="text-xs"
                />
              </View>
            )}

            {/* Attachment Actions Bar */}
            <View
              style={{
                borderTopColor: colors.border,
                backgroundColor: isDark ? '#111419' : '#FFFFFF',
              }}
              className="flex-row items-center justify-between py-3 px-2 mt-4 rounded-xl border"
            >
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-semibold ml-1"
              >
                Attach:
              </Text>

              <View className="flex-row items-center gap-3">
                {/* Code Snippet Toggle */}
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    setShowCodeInput((prev) => !prev);
                  }}
                  className={`p-2 rounded-lg active:opacity-70 ${
                    showCodeInput ? 'bg-sky-500/15' : ''
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel="Attach code snippet"
                >
                  <Ionicons
                    name="code-slash-outline"
                    size={20}
                    color={showCodeInput ? '#38BDF8' : colors.iconSecondary}
                  />
                </Pressable>

                {/* Images Attachment (Mock feedback) */}
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    showSystemToast({
                      title: 'Coming Soon',
                      message: 'Image upload will be available in next update',
                    });
                  }}
                  className="p-2 rounded-lg active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Attach image"
                >
                  <Ionicons
                    name="image-outline"
                    size={20}
                    color={colors.iconSecondary}
                  />
                </Pressable>

                {/* Campus tag */}
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    showSystemToast({
                      title: 'Campus Tag',
                      message: 'Tagging campus communities enabled',
                    });
                  }}
                  className="p-2 rounded-lg active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Tag campus"
                >
                  <Ionicons
                    name="school-outline"
                    size={20}
                    color={colors.iconSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {/* Guest Notice if not authenticated */}
            {!isAuthenticated && (
              <View
                style={{
                  backgroundColor: isDark ? '#171A21' : '#F8FAFC',
                  borderColor: colors.border,
                }}
                className="p-4 mt-5 rounded-2xl border items-center text-center"
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={24}
                  color={colors.iconSecondary}
                  style={{ marginBottom: 6 }}
                />
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold text-center mb-1"
                >
                  Sign in to interact
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs text-center leading-relaxed mb-3"
                >
                  Log in with your university account to post, vote, and connect with fellow students.
                </Text>
                <Pressable
                  onPress={() => setAuthModalVisible(true)}
                  style={{ backgroundColor: isDark ? '#F2F3F5' : '#17191D' }}
                  className="px-5 py-2 rounded-full active:opacity-80"
                >
                  <Text
                    style={{ color: isDark ? '#17191D' : '#F2F3F5' }}
                    className="text-xs font-bold"
                  >
                    Sign In / Register
                  </Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        <AuthModal
          visible={authModalVisible}
          onClose={() => setAuthModalVisible(false)}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
