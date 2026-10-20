import { apiClient } from '@/services/api/apiClient';
import { tokenStorage } from '@/services/api/tokenStorage';
import { ENDPOINTS } from '@/services/api/endpoints';
import { ENV } from '@/config/env';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  LostFoundItem,
  ItemListResponse,
  CreateItemPayload,
  UpdateItemPayload,
  ItemFilterQuery,
  PaginationMeta,
} from '@/features/lostfound/types';

const SAVED_BOOKMARKS_KEY = 'temaricom_saved_lostfound_ids';
let memoryBookmarks: string[] = [];

export const lostFoundService = {
  /**
   * Retrieves lost and found items from backend with optional filters and pagination.
   */
  async getItems(filter: ItemFilterQuery = {}): Promise<ItemListResponse> {
    const queryParams: Record<string, string | number> = {};
    if (filter.type && filter.type !== 'all') queryParams.type = filter.type;
    if (filter.status && filter.status !== 'all') queryParams.status = filter.status;
    if (filter.category && filter.category !== 'all') queryParams.category = filter.category;
    if (filter.search) queryParams.search = filter.search;
    if (filter.page !== undefined) queryParams.page = filter.page;
    if (filter.limit !== undefined) queryParams.limit = filter.limit;

    try {
      const res = await apiClient.get<any>(ENDPOINTS.LOST_FOUND.ITEMS, {
        params: queryParams,
        requiresAuth: false,
      });

      let items: LostFoundItem[] = [];
      let pagination: PaginationMeta = {
        total: 0,
        page: filter.page || 0,
        limit: filter.limit || 20,
        has_more: false,
      };

      const resData = res.data;
      if (resData) {
        if (Array.isArray(resData.data)) {
          items = resData.data;
          if (resData.pagination) pagination = resData.pagination;
        } else if (Array.isArray(resData.items)) {
          items = resData.items;
          if (resData.pagination) pagination = resData.pagination;
        } else if (Array.isArray(resData)) {
          items = resData;
          pagination.total = items.length;
        }
      }

      return { items, pagination };
    } catch (err) {
      if (__DEV__) {
        console.warn('[LostFoundService] Failed to fetch items from backend:', err);
      }
      return {
        items: [],
        pagination: {
          total: 0,
          page: filter.page || 0,
          limit: filter.limit || 20,
          has_more: false,
        },
      };
    }
  },

  /**
   * Retrieves a single item by ID from the backend.
   */
  async getItemById(id: string): Promise<LostFoundItem> {
    const res = await apiClient.get<LostFoundItem>(ENDPOINTS.LOST_FOUND.ITEM_BY_ID(id), {
      requiresAuth: false,
    });
    return res.data;
  },

  /**
   * Creates a new lost or found post in the backend.
   */
  async createItem(payload: CreateItemPayload): Promise<LostFoundItem> {
    const res = await apiClient.post<any>(
      ENDPOINTS.LOST_FOUND.ITEMS,
      payload,
      { requiresAuth: true }
    );
    return res.data?.data || res.data;
  },

  /**
   * Updates an existing item (e.g. resolve status or edit details).
   */
  async updateItem(id: string, payload: UpdateItemPayload): Promise<LostFoundItem> {
    const res = await apiClient.patch<any>(
      ENDPOINTS.LOST_FOUND.ITEM_BY_ID(id),
      payload,
      { requiresAuth: true }
    );
    return res.data?.data || res.data;
  },

  /**
   * Deletes a lost or found item.
   */
  async deleteItem(id: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.LOST_FOUND.ITEM_BY_ID(id), {
      requiresAuth: true,
    });
  },

  /**
   * Uploads an image file to the backend multipart upload endpoint.
   */
  async uploadPhoto(fileUri: string): Promise<{ key: string; public_url: string }> {
    const token = await tokenStorage.getSessionToken();
    const cleanUri = Platform.OS === 'ios' ? fileUri.replace('file://', '') : fileUri;
    const filename = fileUri.split('/').pop() || 'photo.jpg';
    const match = /\.(\w+)$/.exec(filename);
    const ext = match ? match[1].toLowerCase() : 'jpg';
    const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const formData = new FormData();
    formData.append('image', {
      uri: cleanUri,
      name: filename,
      type: mimeType,
    } as any);

    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const cleanBaseUrl = ENV.API_BASE_URL.replace(/\/+$/, '');
    const res = await fetch(`${cleanBaseUrl}${ENDPOINTS.LOST_FOUND.UPLOAD}`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to upload photo (${res.status}): ${errText}`);
    }

    const json = await res.json();
    if (json.success && json.data) {
      return {
        key: json.data.key,
        public_url: json.data.public_url || json.data.url,
      };
    }

    throw new Error('Unexpected response from upload endpoint');
  },

  /**
   * Bookmarks / Saved IDs storage
   */
  async getSavedItemIds(): Promise<string[]> {
    if (Platform.OS === 'web') {
      return memoryBookmarks;
    }
    try {
      const raw = await SecureStore.getItemAsync(SAVED_BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return memoryBookmarks;
    }
  },

  async toggleSaveItem(id: string): Promise<string[]> {
    const current = await this.getSavedItemIds();
    let updated: string[];
    if (current.includes(id)) {
      updated = current.filter((item) => item !== id);
    } else {
      updated = [...current, id];
    }
    memoryBookmarks = updated;

    if (Platform.OS !== 'web') {
      try {
        await SecureStore.setItemAsync(SAVED_BOOKMARKS_KEY, JSON.stringify(updated));
      } catch (e) {
        if (__DEV__) console.warn('Failed to save bookmark in SecureStore', e);
      }
    }
    return updated;
  },
};

