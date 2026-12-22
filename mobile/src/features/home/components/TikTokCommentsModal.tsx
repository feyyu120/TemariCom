import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { UserAvatar } from '@/components/common/UserAvatar';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useTheme } from '@/theme';
import { homeService } from '../services/homeService';
import { PostCommentItem } from '../types';

interface TikTokCommentsModalProps {
  visible: boolean;
  onClose: () => void;
  postId: string | null;
  postTitleOrAuthor?: string;
  totalCommentsCount?: number;
  onCommentAdded?: (postId: string) => void;
  onAuthRequired?: () => void;
}

const TikTokCommentsModalContent: React.FC<TikTokCommentsModalProps> = memo(
  function TikTokCommentsModalContent({
    visible,
    onClose,
    postId,
    postTitleOrAuthor,
    totalCommentsCount = 0,
    onCommentAdded,
    onAuthRequired,
  }) {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const { height: screenHeight } = useWindowDimensions();
    const { user, isAuthenticated } = useAuth();
    const inputRef = useRef<any>(null);

    const [comments, setComments] = useState<PostCommentItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [inputText, setInputText] = useState('');
    const [replyingTo, setReplyingTo] = useState<PostCommentItem | null>(null);
    const [commentsCount, setCommentsCount] = useState(totalCommentsCount);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

    // Track keyboard visibility for optimal layout adjustments
    useEffect(() => {
      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

      const showSub = Keyboard.addListener(showEvent, () => {
        setIsKeyboardVisible(true);
      });
      const hideSub = Keyboard.addListener(hideEvent, () => {
        setIsKeyboardVisible(false);
      });

      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }, []);

    // Load comments whenever modal opens with a valid postId
    useEffect(() => {
      if (!visible || !postId) {
        setComments([]);
        setReplyingTo(null);
        setInputText('');
        return;
      }

      setCommentsCount(totalCommentsCount);
      let isMounted = true;

      const load = async () => {
        try {
          setIsLoading(true);
          const data = await homeService.fetchComments(postId);
          if (isMounted) {
            setComments(data.items);
            setCommentsCount(Math.max(data.items.length, totalCommentsCount));
          }
        } catch (err) {
          console.error('[TikTokCommentsModal] Load comments error:', err);
        } finally {
          if (isMounted) setIsLoading(false);
        }
      };

      load();

      return () => {
        isMounted = false;
      };
    }, [visible, postId, totalCommentsCount]);

    const handleSendComment = useCallback(async () => {
      const text = inputText.trim();
      if (!text || !postId || isSubmitting) return;

      if (!isAuthenticated || !user) {
        onAuthRequired?.();
        return;
      }

      try {
        setIsSubmitting(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

        const authorUser = {
          id: user.id,
          fullName: (user as any).full_name || (user as any).fullName || user.username || user.email?.split('@')[0] || 'Student',
          username: user.username || user.email?.split('@')[0] || 'student',
          avatarUrl: (user as any).avatar_url || (user as any).avatarUrl,
        };

        const newComment = await homeService.createComment(
          postId,
          text,
          replyingTo ? replyingTo.id : undefined,
          authorUser
        );

        setComments((prev) => [newComment, ...prev]);
        setCommentsCount((prev) => prev + 1);
        setInputText('');
        setReplyingTo(null);
        onCommentAdded?.(postId);
      } catch (err: any) {
        console.error('[TikTokCommentsModal] Failed to send comment:', err);
        const errorMsg = err?.message || 'Failed to post comment. Please try again.';
        Alert.alert('Comment Failed', errorMsg);
      } finally {
        setIsSubmitting(false);
      }
    }, [inputText, postId, isSubmitting, isAuthenticated, user, replyingTo, onAuthRequired, onCommentAdded]);

    const handleToggleCommentLike = useCallback(
      async (commentId: string, currentLiked: boolean) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

        // Optimistic toggle
        setComments((prev) =>
          prev.map((c) =>
            c.id === commentId
              ? {
                  ...c,
                  isLiked: !currentLiked,
                  likesCount: Math.max(0, c.likesCount + (!currentLiked ? 1 : -1)),
                }
              : c
          )
        );

        try {
          await homeService.toggleCommentLike(commentId);
        } catch {
          // Rollback on failure
          setComments((prev) =>
            prev.map((c) =>
              c.id === commentId
                ? {
                    ...c,
                    isLiked: currentLiked,
                    likesCount: Math.max(0, c.likesCount + (currentLiked ? 1 : -1)),
                  }
                : c
            )
          );
        }
      },
      []
    );

    const handleReplyPress = useCallback((comment: PostCommentItem) => {
      setReplyingTo(comment);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }, []);

    const renderCommentRow = useCallback(
      ({ item }: { item: PostCommentItem }) => {
        const isReply = !!item.parentId;

        return (
          <View
            className={`flex-row py-3 px-4 ${
              isReply ? 'pl-14 bg-surface-elevated/20 dark:bg-surface-elevated/10' : ''
            }`}
          >
            {/* Avatar */}
            <UserAvatar
              url={item.author.avatarUrl}
              size={isReply ? 32 : 38}
            />

            {/* Comment Body */}
            <View className="flex-1 ml-3 pr-2">
              <View className="flex-row items-center flex-wrap">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="font-semibold text-[14px] mr-1"
                >
                  {item.author.name}
                </Text>
                {item.author.isVerified && (
                  <View className="mr-1.5">
                    <VerificationBadge size={13} />
                  </View>
                )}
                {Boolean(item.author.username) && (
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[12px] mr-2"
                  >
                    @{item.author.username}
                  </Text>
                )}
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[12px]"
                >
                  • {item.createdAt}
                </Text>
              </View>

              <Text
                style={{ color: colors.textPrimary }}
                className="text-[14px] leading-5 mt-1"
              >
                {item.content}
              </Text>

              {/* Reply trigger button */}
              <View className="flex-row items-center mt-2">
                <Pressable
                  onPress={() => handleReplyPress(item)}
                  hitSlop={8}
                  className="mr-4 active:opacity-60"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[12px] font-semibold"
                  >
                    Reply
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Heart Like Button */}
            <Pressable
              onPress={() => handleToggleCommentLike(item.id, item.isLiked)}
              hitSlop={10}
              className="items-center justify-start pt-1 pl-1 active:opacity-60"
            >
              <MaterialCommunityIcons
                name={item.isLiked ? 'heart' : 'heart-outline'}
                size={16}
                color={item.isLiked ? '#EF4444' : colors.textSecondary}
              />
              {item.likesCount > 0 && (
                <Text
                  style={{
                    color: item.isLiked ? '#EF4444' : colors.textSecondary,
                  }}
                  className="text-[10px] font-medium mt-0.5"
                >
                  {item.likesCount}
                </Text>
              )}
            </Pressable>
          </View>
        );
      },
      [colors, handleReplyPress, handleToggleCommentLike]
    );

    const footerBottomPadding = isKeyboardVisible ? 8 : Math.max(insets.bottom, 12) + 6;

    return (
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={onClose}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.keyboardAvoidingView}
        >
          {/* Dimmed backdrop area (tappable to dismiss) */}
          <Pressable
            style={styles.backdrop}
            onPress={() => {
              if (isKeyboardVisible) {
                Keyboard.dismiss();
              } else {
                onClose();
              }
            }}
          />

          {/* Bottom Sheet Container */}
          <View
            style={[
              styles.sheetContainer,
              {
                backgroundColor: colors.surface,
                height: isKeyboardVisible ? undefined : Math.round(screenHeight * 0.72),
                maxHeight: isKeyboardVisible ? '88%' : '75%',
              },
            ]}
          >
            {/* Grab Handle */}
            <View className="items-center pt-2.5 pb-1">
              <View
                style={{
                  backgroundColor: isDark ? '#374151' : '#E5E7EB',
                }}
                className="w-10 h-1.5 rounded-full"
              />
            </View>

            {/* Header Title & Close Button */}
            <View
              style={{ borderColor: colors.border }}
              className="py-2 px-4 flex-row items-center justify-between border-b"
            >
              <View className="w-8" />
              <View className="items-center">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="font-bold text-sm"
                >
                  {commentsCount} {commentsCount === 1 ? 'Comment' : 'Comments'}
                </Text>
                {Boolean(postTitleOrAuthor) && (
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.textSecondary }}
                    className="text-[11px] max-w-[240px] text-center"
                  >
                    {postTitleOrAuthor}
                  </Text>
                )}
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                style={{ backgroundColor: colors.surfaceElevated }}
                className="w-8 h-8 rounded-full items-center justify-center"
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* Comments List Body (Flex-1 ensures comments scroll and never push footer out) */}
            <View style={styles.listContainer}>
              {isLoading ? (
                <View style={styles.centerContainer}>
                  <ActivityIndicator size="small" color={colors.active} />
                  <Text
                    style={{ color: colors.textSecondary, marginTop: 12, fontSize: 12 }}
                  >
                    Loading comments...
                  </Text>
                </View>
              ) : comments.length === 0 ? (
                <View style={[styles.centerContainer, { paddingHorizontal: 24 }]}>
                  <Ionicons
                    name="chatbubbles-outline"
                    size={42}
                    color={colors.textSecondary}
                  />
                  <Text
                    style={{
                      color: colors.textPrimary,
                      fontSize: 16,
                      fontWeight: '600',
                      marginTop: 12,
                      textAlign: 'center',
                    }}
                  >
                    No comments yet
                  </Text>
                  <Text
                    style={{
                      color: colors.textSecondary,
                      fontSize: 12,
                      textAlign: 'center',
                      marginTop: 4,
                    }}
                  >
                    Be the first to share your thoughts on this post!
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={comments}
                  keyExtractor={(item) => item.id}
                  renderItem={renderCommentRow}
                  contentContainerStyle={styles.listContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                />
              )}
            </View>

            {/* Footer: Grouped Replying Banner + Input Bar */}
            <View
              style={[
                styles.footer,
                {
                  backgroundColor: colors.surface,
                  borderTopColor: colors.border,
                  paddingBottom: footerBottomPadding,
                },
              ]}
            >
              {/* Replying banner */}
              {replyingTo && (
                <View
                  style={[
                    styles.replyBanner,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{ color: colors.textSecondary, fontSize: 12, flex: 1, marginRight: 8 }}
                    numberOfLines={1}
                  >
                    Replying to{' '}
                    <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>
                      @{replyingTo.author.username || replyingTo.author.name}
                    </Text>
                  </Text>
                  <Pressable
                    onPress={() => setReplyingTo(null)}
                    hitSlop={8}
                    className="p-1 active:opacity-60"
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                  </Pressable>
                </View>
              )}

              {/* Input Row */}
              <View style={styles.inputRow}>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <TextInput
                    ref={inputRef}
                    value={inputText}
                    onChangeText={setInputText}
                    placeholder={
                      replyingTo
                        ? `Reply to @${replyingTo.author.username || replyingTo.author.name}...`
                        : 'Add a comment...'
                    }
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.textInput, { color: colors.textPrimary }]}
                    multiline
                    returnKeyType="send"
                    onSubmitEditing={handleSendComment}
                  />
                </View>

                {/* Send Button */}
                <Pressable
                  onPress={handleSendComment}
                  disabled={!inputText.trim() || isSubmitting}
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor:
                        inputText.trim() && !isSubmitting ? colors.active : colors.surfaceElevated,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Send comment"
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color={colors.activeText} />
                  ) : (
                    <Ionicons
                      name="arrow-up"
                      size={20}
                      color={inputText.trim() && !isSubmitting ? colors.activeText : colors.textSecondary}
                    />
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  }
);

export const TikTokCommentsModal: React.FC<TikTokCommentsModalProps> = memo(
  function TikTokCommentsModal(props) {
    if (!props.visible) return null;
    return <TikTokCommentsModalContent {...props} />;
  }
);

const styles = StyleSheet.create({
  keyboardAvoidingView: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    width: '100%',
  },
  listContainer: {
    flex: 1,
    minHeight: 80,
  },
  listContent: {
    paddingVertical: 6,
    flexGrow: 1,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  footer: {
    borderTopWidth: 1,
    width: '100%',
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    maxHeight: 96,
    paddingVertical: 4,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});

export default TikTokCommentsModal;
