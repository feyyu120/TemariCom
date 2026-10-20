import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { FeedPost, QuickAccessStory } from '../types';

export interface SearchScreenProps {
  visible: boolean;
  onClose: () => void;
  onSelectPost: (postId: string) => void;
  posts?: FeedPost[];
  stories?: QuickAccessStory[];
}

const DEFAULT_RECENT_SEARCHES: string[] = [];

const TRENDING_TOPICS = [
  '#FinalExams',
  '#ComputerScience',
  '#CampusDelivery',
  '#Internships',
  '#CampusLife',
  '#StudyTips',
  '#LostAndFound',
];

export const SearchScreen = memo(function SearchScreen({
  visible,
  onClose,
  onSelectPost,
  posts = [],
  stories = [],
}: SearchScreenProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(DEFAULT_RECENT_SEARCHES);
  const inputRef = useRef<TextInput>(null);

  // Focus input when opened and reset query
  useEffect(() => {
    if (visible) {
      const timeout = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timeout);
    } else {
      setQuery('');
      Keyboard.dismiss();
    }
  }, [visible]);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleSelectPostItem = useCallback(
    (postId: string, textToSave?: string) => {
      if (textToSave && textToSave.trim().length > 0) {
        setRecentSearches((prev) => {
          const filtered = prev.filter((s) => s.toLowerCase() !== textToSave.toLowerCase());
          return [textToSave.trim(), ...filtered].slice(0, 10);
        });
      }
      Keyboard.dismiss();
      onSelectPost(postId);
    },
    [onSelectPost]
  );

  const handleRemoveRecent = useCallback((itemToRemove: string) => {
    setRecentSearches((prev) => prev.filter((item) => item !== itemToRemove));
  }, []);

  // Live filter posts & stories based on query
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    return posts.filter((post) => {
      const contentMatch = post.content.toLowerCase().includes(q);
      const authorMatch = (post.author?.name ?? '').toLowerCase().includes(q);
      const campusMatch = (post.author?.campus ?? '').toLowerCase().includes(q);
      const deptMatch = (post.author?.department ?? '').toLowerCase().includes(q);
      return contentMatch || authorMatch || campusMatch || deptMatch;
    });
  }, [query, posts]);

  const matchingStories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return stories.filter((story) => story.title.toLowerCase().includes(q));
  }, [query, stories]);

  // Highlight matching query text in post content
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
              onChangeText={setQuery}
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
                onPress={() => setQuery('')}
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
                    onPress={() => setQuery(tag.replace('#', ''))}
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
                      onPress={() => setQuery(item)}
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
                {searchResults.length + matchingStories.length}{' '}
                {searchResults.length + matchingStories.length === 1 ? 'result' : 'results'}{' '}
                for "{query}"
              </Text>
            </View>

            {/* If no results match */}
            {searchResults.length === 0 && matchingStories.length === 0 ? (
              <View className="flex-1 items-center justify-center px-8">
                <View className="w-16 h-16 rounded-full items-center justify-center bg-sky-500/10 mb-4">
                  <Ionicons name="search" size={30} color="#3B82F6" />
                </View>
                <Text className="text-base font-bold text-center text-textPrimary-light dark:text-textPrimary mb-1.5">
                  No results found
                </Text>
                <Text className="text-xs text-center text-textSecondary-light dark:text-textSecondary leading-relaxed">
                  We couldn't find any posts matching "{query}". Try checking your spelling or searching for a different keyword.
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
                renderItem={({ item: post }) => (
                  <Pressable
                    onPress={() => handleSelectPostItem(post.id, query)}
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
                        {post.author.avatarUrl ? (
                          <Image
                            source={{ uri: post.author.avatarUrl }}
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
                              {post.author.name}
                            </Text>
                            {post.author.isVerified && (
                              <VerificationBadge size={13} className="ml-0.5" />
                            )}
                            <Text className="text-[11px] text-textTertiary-light dark:text-textTertiary ml-1.5">
                              · {post.timestamp}
                            </Text>
                          </View>

                          <Text
                            numberOfLines={1}
                            className="text-[11px] text-textSecondary-light dark:text-textSecondary mb-1.5 font-medium"
                          >
                            {post.author.campus} · {post.author.department}
                          </Text>

                          {/* Highlighted snippet */}
                          {renderHighlightedText(post.content, query)}
                        </View>
                      </View>

                      {/* Right: Thumbnail image if present, or YouTube-style tap arrow */}
                      {post.images && post.images.length > 0 ? (
                        <View className="w-14 h-14 rounded-lg bg-surfaceElevated-light dark:bg-surfaceElevated overflow-hidden items-center justify-center border border-border-light dark:border-border">
                          <Ionicons name="image-outline" size={22} color={placeholderColor} />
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
                )}
              />
            )}
          </View>
        )}
      </View>
    </Modal>
  );
});

export default SearchScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    minHeight: 52,
    marginTop:20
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
