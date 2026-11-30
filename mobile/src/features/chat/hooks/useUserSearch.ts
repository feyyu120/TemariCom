import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { chatApiService, chatQueryKeys } from '../services/chatApiService';
import { Conversation, UserSearchResult } from '../types';

export function useUserSearch() {
  const queryClient = useQueryClient();
  const [query, setQueryState] = useState<string>('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isCreatingChat, setIsCreatingChat] = useState<boolean>(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTrimmedRef = useRef<string>('');

  const setQuery = useCallback((nextQuery: string) => {
    setQueryState(nextQuery);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const trimmed = nextQuery.trim();
    latestTrimmedRef.current = trimmed;
    if (!trimmed) {
      setResults([]);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const users = await chatApiService.searchUsers(trimmed, 15);
        if (latestTrimmedRef.current === trimmed) {
          setResults(users);
        }
      } catch (err: any) {
        if (latestTrimmedRef.current === trimmed) {
          setSearchError(err?.message || 'Failed to search students');
          setResults([]);
        }
      } finally {
        if (latestTrimmedRef.current === trimmed) {
          setIsSearching(false);
        }
      }
    }, 300);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const clearSearch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    latestTrimmedRef.current = '';
    setQueryState('');
    setResults([]);
    setIsSearching(false);
    setSearchError(null);
  }, []);

  const createOrOpenChat = useCallback(
    async (targetUserId: string): Promise<Conversation | null> => {
      setIsCreatingChat(true);
      try {
        const conv = await chatApiService.createDirectConversation(targetUserId);
        if (conv) {
          queryClient.setQueryData<Conversation[]>(
            chatQueryKeys.conversations(),
            (prev) => {
              const list = Array.isArray(prev) ? prev : [];
              const exists = list.some((c) => c.id === conv.id);
              if (exists) return list;
              return [conv, ...list];
            }
          );
        }
        return conv;
      } catch (err) {
        console.warn('[useUserSearch] Failed to create or open conversation:', err);
        return null;
      } finally {
        setIsCreatingChat(false);
      }
    },
    [queryClient]
  );

  return {
    query,
    setQuery,
    results,
    isSearching,
    searchError,
    isCreatingChat,
    clearSearch,
    createOrOpenChat,
  };
}

