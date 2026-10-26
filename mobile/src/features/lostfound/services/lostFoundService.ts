import { apiClient } from '@/services/api/apiClient';
import { tokenStorage } from '@/services/api/tokenStorage';
import { ENDPOINTS } from '@/services/api/endpoints';
import { ENV } from '@/config/env';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  detectImageMetadata,
  uploadToPresignedUrl,
  resolveMediaUrl,
} from '@/services/storage/imageUploadService';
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

/**
 * Ensures relative storage keys are resolved to full CDN URLs on the client.
 */
function normalizeLostFoundItem(item: any): LostFoundItem {
  if (!item || typeof item !== 'object') return item;
  return {
    ...item,
    image_url: resolveMediaUrl(item.image_url || item.image_key) || undefined,
    reporter: item.reporter
      ? {
          ...item.reporter,
          avatar_url: resolveMediaUrl(item.reporter.avatar_url) || undefined,
        }
      : undefined,
  };
}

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
          items = resData.data.map(normalizeLostFoundItem);
          if (resData.pagination) pagination = resData.pagination;
        } else if (Array.isArray(resData.items)) {
          items = resData.items.map(normalizeLostFoundItem);
          if (resData.pagination) pagination = resData.pagination;
        } else if (Array.isArray(resData)) {
          items = resData.map(normalizeLostFoundItem);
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
    return normalizeLostFoundItem(res.data);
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
    const raw = res.data?.data || res.data;
    return normalizeLostFoundItem(raw);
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
    const raw = res.data?.data || res.data;
    return normalizeLostFoundItem(raw);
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
   * Uploads an image file for a Lost & Found item directly to Cloudflare R2 using a presigned PUT URL.
   * Completely bypasses FormData / Blob polyfill issues and "Unsupported FormDataPart implementation" errors.
   */
  async uploadPhoto(fileUri: string, mimeType?: string): Promise<{ key: string; public_url: string }> {
    const meta = detectImageMetadata(fileUri, mimeType);

    // 1. Request presigned upload URL from backend
    const presignRes = await apiClient.post<any>(
      ENDPOINTS.LOST_FOUND.UPLOAD_URL,
      {
        extension: meta.extension,
        content_type: meta.contentType,
      },
      { requiresAuth: true }
    );

    const presign = presignRes.data?.data || presignRes.data;
    if (!presign?.upload_url || !presign?.key) {
      throw new Error(presignRes.data?.error || 'Failed to authorize photo upload');
    }

    // 2. Stream binary directly to Cloudflare R2
    await uploadToPresignedUrl(presign.upload_url, fileUri, meta.contentType, meta.filename);

    const publicUrl = presign.public_url || resolveMediaUrl(presign.key) || '';
    return {
      key: presign.key,
      public_url: publicUrl,
    };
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

