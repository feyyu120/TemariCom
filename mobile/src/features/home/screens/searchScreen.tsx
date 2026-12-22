import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';
import {
  getPostMediaPresentation,
  Post,
  postApiService,
} from '@/features/post';

export interface SearchScreenProps {
  visible: boolean;
  onClose: () => void;
  onSelectPost?: (postId: string) => void;
  onSelectFeedPost?: (post: Post) => void;
  posts?: any[];
  stories?: any[];
}

const DEFAULT_RECENT_SEARCHES: string[] = [];

const TRENDING_TOPICS = [
  '#FinalExams',
  '#ComputerScience',
  '#Marketplace',
  '#Internships',
  '#CampusLife',
  '#StudyTips',
  '#LostAndFound',
];

interface SearchScreenContentProps extends SearchScreenProps {
  recentSearches: string[];
  setRecentSearches: React.Dispatch<React.SetStateAction<string[]>>;
}

const SearchScreenContent = memo(function SearchScreenContent({
  visible,
  onClose,
  onSelectPost,
  onSelectFeedPost,
  recentSearches,
  setRecentSearches,
}: SearchScreenContentProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<any>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus input when opened and reset query
  useEffect(() => {
    if (visible) {
      const timeout = setTimeout(() => {
        inputRef.current?.focus?.();
      }, 100);
      return () => clearTimeout(timeout);
    } else {
      setQuery('');
      setSearchResults([]);
      setIsLoading(false);
      Keyboard.dismiss();
    }
  }, [visible]);

  // Debounced search against backend
  const handleQueryChange = (text: string) => {
    setQuery(text);

    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const data = await postApiService.getPosts({ query: trimmed });
        setSearchResults(data);
      } catch (err) {
        console.warn('[SearchScreen] Search error:', err);
        setSearchResults([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);
  };

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleSelectResult = useCallback(
    (post: Post, textToSave?: string) => {
      const term = textToSave || post.title;
      if (term && term.trim().length > 0) {
        setRecentSearches((prev) => {
          const filtered = prev.filter((s) => s.toLowerCase() !== term.toLowerCase());
          return [term.trim(), ...filtered].slice(0, 10);
        });
      }
      Keyboard.dismiss();
      onClose();

      if (onSelectFeedPost) {
        onSelectFeedPost(post);
      } else if (onSelectPost) {
        onSelectPost(post.id);
      }
    },
    [onSelectFeedPost, onSelectPost, onClose, setRecentSearches]
  );

  const handleRemoveRecent = useCallback((itemToRemove: string) => {
    setRecentSearches((prev) => prev.filter((item) => item !== itemToRemove));
  }, [setRecentSearches]);

  // Highlight matching query text
  const renderHighlightedText = useCallback(
    (text: string, highlight: string) => {
      if (!highlight.trim()) {
        return (
          <Text
            numberOfLines={2}
            className="text-sm leading-snug text-textPrimary-light dark:text-textPrimary"
          >
            {text}
          </Text>
        );
      }

      const escaped = highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parts = text.split(new RegExp(`(${escaped})`, 'gi'));

      return (
        <Text
          numberOfLines={2}
          className="text-sm leading-snug text-textPrimary-light dark:text-textPrimary"
        >
          {parts.map((part, index) => {
            const isMatch = part.toLowerCase() === highlight.trim().toLowerCase();
            return (
              <Text
                key={index}
                className={
                  isMatch
                    ? 'font-bold text-sky-500 dark:text-sky-400 bg-sky-500/10'
                    : 'text-textPrimary-light dark:text-textPrimary'
                }
              >
                {part}
              </Text>
            );
          })}
        </Text>
      );
    },
    []
  );

  const iconColor = colors.iconPrimary;
  const placeholderColor = isDark ? '#636366' : '#8E8E93';
  const pillBg = isDark ? '#22252B' : '#EDF0F4';
  const dividerColor = isDark ? '#1F232B' : '#E6E9EE';

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: isDark ? colors.background : colors.surface,
            paddingTop: Math.max(insets.top, 16),
          },
        ]}
      >
        {/* ================= YOUTUBE-STYLE SEARCH HEADER ================= */}
        <View
          style={[styles.header, { borderBottomColor: dividerColor }]}
          className="flex-row items-center px-3 pb-3 border-b"
        >
          {/* Back Button */}
          <Pressable
            onPress={handleClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="w-10 h-10 items-center justify-center rounded-full mr-1 active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Back to feed"
          >
            <Ionicons name="arrow-back" size={24} color={iconColor} />
          </Pressable>

          {/* YouTube Search Pill Input */}
          <View
            style={[styles.searchPill, { backgroundColor: pillBg }]}
            className="flex-1 flex-row items-center h-10 px-3 rounded-full mr-2"
          >
            <Ionicons
              name="search"
              size={17}
              color={placeholderColor}
              style={{ marginRight: 8 }}
            />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={handleQueryChange}
              placeholder="Search TemariCom"
              placeholderTextColor={placeholderColor}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
              style={[
                styles.textInput,
                { color: isDark ? '#F2F3F5' : '#17191D' },
              ]}
            />
            {query.length > 0 && (
              <Pressable
                onPress={() => handleQueryChange('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="p-1 active:opacity-60"
                accessibilityRole="button"
                accessibilityLabel="Clear query"
              >
                <Ionicons name="close" size={18} color={placeholderColor} />
              </Pressable>
            )}
          </View>

          {/* YouTube Microphone Action Icon */}
          <Pressable
            onPress={() => {}}
            className="w-10 h-10 items-center justify-center rounded-full active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Voice search"
          >
            <Ionicons name="mic-outline" size={22} color={iconColor} />
          </Pressable>
        </View>

        {/* ================= SEARCH BODY ================= */}
        {query.trim().length === 0 ? (
          /* Empty query: Recent searches & Trending Topics */
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            className="flex-1"
          >
            {/* Trending campus tags carousel */}
            <View className="pt-3 pb-2 px-4">
              <Text className="text-xs font-semibold tracking-wider uppercase mb-2.5 text-textSecondary-light dark:text-textSecondary">
                Trending on Campus
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="flex-row"
              >
                {TRENDING_TOPICS.map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => handleQueryChange(tag.replace('#', ''))}
                    className="mr-2 px-3 py-1.5 rounded-full border border-border-light dark:border-border bg-surfaceElevated-light dark:bg-surfaceElevated active:opacity-70"
                  >
                    <Text className="text-xs font-medium text-sky-600 dark:text-sky-400">
                      {tag}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* Recent Searches Header */}
            {recentSearches.length > 0 && (
              <View className="mt-4 px-4">
                <View className="flex-row items-center justify-between mb-1">
                  <Text className="text-xs font-semibold tracking-wider uppercase text-textSecondary-light dark:text-textSecondary">
                    Recent Searches
                  </Text>
                  <Pressable
                    onPress={() => setRecentSearches([])}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text className="text-xs font-medium text-sky-500">
                      Clear all
                    </Text>
                  </Pressable>
                </View>

                {recentSearches.map((item, idx) => (
                  <View
                    key={`${item}-${idx}`}
                    className="flex-row items-center justify-between py-3 border-b border-borderSubtle-light dark:border-borderSubtle"
                  >
                    <Pressable
                      onPress={() => handleQueryChange(item)}
                      className="flex-row items-center flex-1 mr-2 active:opacity-70"
                    >
                      <Ionicons
                        name="time-outline"
                        size={19}
                        color={placeholderColor}
                        style={{ marginRight: 14 }}
                      />
                      <Text
                        numberOfLines={1}
                        className="text-[15px] font-medium text-textPrimary-light dark:text-textPrimary flex-1"
                      >
                        {item}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleRemoveRecent(item)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      className="p-1 active:opacity-60"
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item}`}
                    >
                      <Ionicons name="close-outline" size={18} color={placeholderColor} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        ) : (
          /* Live Search Results */
          <View className="flex-1">
            {/* Header with match count */}
            <View className="px-4 py-2 flex-row items-center justify-between bg-surfaceElevated-light dark:bg-surfaceElevated">
              <Text className="text-xs font-semibold text-textSecondary-light dark:text-textSecondary">
                {isLoading ? 'Searching...' : `${searchResults.length} ${searchResults.length === 1 ? 'result' : 'results'} for "${query}"`}
              </Text>
            </View>

            {/* If no results match */}
            {!isLoading && searchResults.length === 0 ? (
              <View className="flex-1 items-center justify-center px-8">
                <View className="w-16 h-16 rounded-full items-center justify-center bg-sky-500/10 mb-4">
                  <Ionicons name="search" size={30} color="#3B82F6" />
                </View>
                <Text className="text-base font-bold text-center text-textPrimary-light dark:text-textPrimary mb-1.5">
                  No results found
                </Text>
                <Text className="text-xs text-center text-textSecondary-light dark:text-textSecondary leading-relaxed">
                  We couldn&apos;t find any posts matching &quot;{query}&quot;. Try checking your spelling or searching for a different keyword.
                </Text>
              </View>
            ) : (
              <FlatList
                data={searchResults}
                extraData={isDark}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                renderItem={({ item: postItem }) => {
                  const authorName = postItem.author?.fullName || postItem.author?.username || 'Student';
                  const campusInfo = postItem.institutionName || postItem.departmentName || postItem.subject || 'Campus Post';
                  const { hasAttachedFile, isVideo, badgeLabel } = getPostMediaPresentation(postItem);

                  return (
                    <Pressable
                      onPress={() => handleSelectResult(postItem, query)}
                      style={({ pressed }) => [
                        styles.resultItem,
                        {
                          backgroundColor: pressed
                            ? isDark
                              ? 'rgba(255,255,255,0.06)'
                              : 'rgba(0,0,0,0.04)'
                            : 'transparent',
                          borderBottomColor: dividerColor,
                        },
                      ]}
                      className="px-4 py-3.5 border-b"
                    >
                      <View className="flex-row items-start justify-between">
                        {/* Left: Author avatar & snippet */}
                        <View className="flex-row flex-1 mr-3">
                          {/* Avatar */}
                          {postItem.author?.avatarUrl ? (
                            <Image
                              source={{ uri: postItem.author.avatarUrl }}
                              className="w-10 h-10 rounded-full mr-3 mt-0.5 shadow-sm"
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={{ backgroundColor: isDark ? '#1F2430' : '#E2E8F0' }}
                              className="w-10 h-10 rounded-full items-center justify-center mr-3 mt-0.5 shadow-sm"
                            >
                              <Ionicons
                                name="person"
                                size={20}
                                color={isDark ? '#9CA3AF' : '#64748B'}
                              />
                            </View>
                          )}

                          {/* Text details */}
                          <View className="flex-1">
                            <View className="flex-row items-center mb-0.5">
                              <Text
                                numberOfLines={1}
                                className="text-[13px] font-bold text-textPrimary-light dark:text-textPrimary mr-1.5"
                              >
                                {authorName}
                              </Text>
                              {postItem.isVerified && (
                                <VerificationBadge size={13} className="ml-0.5" />
                              )}
                              <Text className="text-[11px] text-textTertiary-light dark:text-textTertiary ml-1.5">
                                · {badgeLabel}
                              </Text>
                            </View>

                            <Text
                              numberOfLines={1}
                              className="text-[11px] text-textSecondary-light dark:text-textSecondary mb-1.5 font-medium"
                            >
                              {campusInfo}
                            </Text>

                            {/* Highlighted snippet */}
                            {renderHighlightedText(postItem.title, query)}
                          </View>
                        </View>

                        {/* Right: Thumbnail image/icon if attached, or clean tap arrow */}
                        {hasAttachedFile ? (
                          <View className="w-14 h-14 rounded-lg bg-surfaceElevated-light dark:bg-surfaceElevated overflow-hidden items-center justify-center border border-border-light dark:border-border">
                            <Ionicons
                              name={isVideo ? 'videocam-outline' : 'document-text-outline'}
                              size={22}
                              color={placeholderColor}
                            />
                          </View>
                        ) : (
                          <View className="w-8 h-8 items-center justify-center rounded-full mt-1">
                            <Ionicons
                              name="arrow-forward"
                              size={18}
                              color={placeholderColor}
                            />
                          </View>
                        )}
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        )}
      </View>
    </Modal>
  );
});

export const SearchScreen = memo(function SearchScreen(props: SearchScreenProps) {
  const [recentSearches, setRecentSearches] = useState<string[]>(DEFAULT_RECENT_SEARCHES);
  if (!props.visible) return null;
  return (
    <SearchScreenContent
      {...props}
      recentSearches={recentSearches}
      setRecentSearches={setRecentSearches}
    />
  );
});

export default SearchScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    minHeight: 52,
    marginTop: 20,
  },
  searchPill: {
    borderRadius: 24,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: Platform.OS === 'ios' ? 0 : 4,
    includeFontPadding: false,
  },
  resultItem: {},
});
