import React, { Fragment, useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatListSkeleton, ScreenContainer } from '@/components';
import { useTheme } from '@/theme';
import {
  ChatFABs,
  ChatHeader,
  ChatSearchBar,
  Conversation,
  ConversationItem,
  DirectChatModal,
  StoriesCarousel,
  UserSearchResult,
  UserSearchResults,
  useConversations,
  useChatUnread,
  useUserSearch,
} from '@/features/chat';
import { Ionicons } from '@expo/vector-icons';

export default function ChatScreen() {
  const { isDark } = useTheme();
  const { setActiveConversationId, markConversationRead } = useChatUnread();

  // Real database conversations & WebSocket subscriptions
  const {
    conversations,
    isLoading,
    isRefreshing,
    refresh,
    updateConversationPreview,
    typingUsers,
    totalUnreadCount,
  } = useConversations();

  // Real database student user search
  const {
    query,
    setQuery,
    results,
    isSearching,
    isCreatingChat,
    clearSearch,
    createOrOpenChat,
  } = useUserSearch();

  // Active chat modal
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [isChatModalVisible, setIsChatModalVisible] = useState<boolean>(false);

  const handleOpenConversation = useCallback((conv: Conversation) => {
    setActiveConversationId(conv.id);
    setActiveConversation({ ...conv, unread_count: 0 });
    setIsChatModalVisible(true);
    if ((conv.unread_count || 0) > 0) {
      markConversationRead(conv.id);
    }
  }, [setActiveConversationId, markConversationRead]);

  const handleSelectSearchedUser = useCallback(
    async (user: UserSearchResult) => {
      const conv = await createOrOpenChat(user.id);
      if (conv) {
        clearSearch();
        setActiveConversationId(conv.id);
        setActiveConversation({ ...conv, unread_count: 0 });
        setIsChatModalVisible(true);
        if ((conv.unread_count || 0) > 0) {
          markConversationRead(conv.id);
        }
      }
    },
    [createOrOpenChat, clearSearch, setActiveConversationId, markConversationRead]
  );

  const handleCloseChatModal = useCallback(() => {
    setActiveConversationId(null);
    setIsChatModalVisible(false);
    setActiveConversation(null);
  }, [setActiveConversationId]);

  const isSearchActive = query.trim().length > 0;
  const matchingConversations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase().replace(/^@/, '');
    if (!normalizedQuery) return [];

    return conversations.filter((conversation) => {
      const searchableValues = [
        conversation.title,
        conversation.peer?.username,
        conversation.peer?.full_name,
        conversation.last_message_preview,
      ];
      return searchableValues.some((value) =>
        value?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [conversations, query]);

  return (
    <ScreenContainer activeItem="Chat">
      <SafeAreaView
        edges={['top']}
        className="flex-1 bg-background-light dark:bg-background"
      >
        {/* Bespoke Chat Header (replaces generic TopBar) */}
        <ChatHeader
          onMenuPress={() => {
            // Can open options or filter modal
          }}
        />

        {/* Stories / Active Contacts Carousel */}
        <StoriesCarousel
          onAddStoryPress={() => {
            // Add story action
          }}
        />

        {/* Search Bar */}
        <ChatSearchBar
          value={query}
          onChangeText={setQuery}
          onClear={clearSearch}
          isLoading={isSearching}
          placeholder="Search conversations or @username"
        />

        {/* Main Content Area */}
        {isSearchActive ? (
          /* Live Database User Search Results */
          <FlatList
            data={[]}
            renderItem={null}
            ListHeaderComponent={
              <Fragment>
                {matchingConversations.length > 0 && (
                  <View className="px-5 pt-3">
                    <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary-light dark:text-textSecondary mb-2">
                      Conversations
                    </Text>
                    {matchingConversations.map((conversation) => (
                      <ConversationItem
                        key={conversation.id}
                        conversation={conversation}
                        isTyping={Boolean(typingUsers[conversation.id])}
                        typingUser={typingUsers[conversation.id]}
                        onPress={handleOpenConversation}
                      />
                    ))}
                  </View>
                )}
                <UserSearchResults
                  results={results}
                  isSearching={isSearching}
                  query={query}
                  isCreatingChat={isCreatingChat}
                  onSelectUser={handleSelectSearchedUser}
                />
              </Fragment>
            }
            keyboardShouldPersistTaps="handled"
            className="flex-1"
          />
        ) : isLoading ? (
          /* Loading Skeleton */
          <ChatListSkeleton />
        ) : (
          /* Real Database Conversation Inbox List */
          <FlatList
            data={Array.isArray(conversations) ? conversations : []}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <ConversationItem
                conversation={item}
                isTyping={Boolean(typingUsers[item.id])}
                typingUser={typingUsers[item.id]}
                onPress={handleOpenConversation}
              />
            )}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 100 }}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refresh}
                tintColor={isDark ? '#F2F3F5' : '#17191D'}
                colors={['#EF4444', '#3B82F6']}
              />
            }
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center px-8 py-20">
                <View className="w-16 h-16 rounded-full bg-gray-100 dark:bg-[#1A1C20] items-center justify-center mb-4 border border-gray-200 dark:border-gray-800">
                  <Ionicons
                    name="chatbubbles-outline"
                    size={32}
                    color={isDark ? '#8A8F9B' : '#6B7280'}
                  />
                </View>
                <Text className="text-lg font-bold text-textPrimary-light dark:text-textPrimary mb-1.5 text-center">
                  No conversations yet
                </Text>
                <Text className="text-sm text-textSecondary-light dark:text-textSecondary text-center leading-relaxed">
                  Type any classmate&apos;s username in the search bar above or tap the compose button to start chatting.
                </Text>
              </View>
            }
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Floating Action Buttons */}
        <ChatFABs
          onCameraPress={() => {
            // Camera action
          }}
          onComposePress={() => {
            // Focus on search bar to search student
          }}
        />

        {/* Interactive Direct Chat View */}
        <DirectChatModal
          isVisible={isChatModalVisible}
          conversation={activeConversation}
          onClose={handleCloseChatModal}
          onConversationRead={markConversationRead}
          onMessageSent={updateConversationPreview}
        />
      </SafeAreaView>
    </ScreenContainer>
  );
}
