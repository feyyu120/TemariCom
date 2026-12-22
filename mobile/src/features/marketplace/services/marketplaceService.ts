import { del, get, patch, post } from '@/services/api/apiClient';
import { ENDPOINTS } from '@/services/api/endpoints';
import {
  detectImageMetadata,
  resolveMediaUrl,
  uploadToPresignedUrl,
} from '@/services/storage/imageUploadService';
import {
  CreateMarketplaceItemPayload,
  MarketplaceFilterQuery,
  MarketplaceItem,
  UpdateMarketplaceItemPayload,
} from '../types';

function mapMarketplaceItem(item: MarketplaceItem): MarketplaceItem {
  return {
    ...item,
    price: Number(item.price) || 0,
    currency: item.currency || 'ETB',
    image_url: resolveMediaUrl(item.image_url || item.image_key) || '',
    seller: {
      ...item.seller,
      full_name: item.seller?.full_name || 'Student Seller',
      username: item.seller?.username || '',
      avatar_url: resolveMediaUrl(item.seller?.avatar_url) || undefined,
      is_verified: Boolean(item.seller?.is_verified),
    },
  };
}

export const marketplaceService = {
  /**
   * Fetch marketplace listings with optional filters.
   */
  async getItems(filter: MarketplaceFilterQuery = {}): Promise<MarketplaceItem[]> {
    const params: Record<string, string | number> = {};
    if (filter.status) params.status = filter.status;
    if (filter.search?.trim()) params.search = filter.search.trim();
    if (filter.user_id) params.user_id = filter.user_id;
    if (typeof filter.page === 'number') params.page = filter.page;
    if (typeof filter.limit === 'number') params.limit = filter.limit;

    const response = await get<MarketplaceItem[]>(ENDPOINTS.MARKETPLACE.ITEMS, {
      params,
      requiresAuth: false,
    });

    const raw = response.data as unknown;
    let items: MarketplaceItem[] = [];
    if (Array.isArray(raw)) {
      items = raw as MarketplaceItem[];
    } else if (raw && typeof raw === 'object') {
      const obj = raw as { items?: MarketplaceItem[]; data?: MarketplaceItem[] };
      if (Array.isArray(obj.items)) items = obj.items;
      else if (Array.isArray(obj.data)) items = obj.data;
    }

    return items.map(mapMarketplaceItem);
  },

  /**
   * Fetch single marketplace item details by ID.
   */
  async getItemById(id: string): Promise<MarketplaceItem> {
    const response = await get<MarketplaceItem>(ENDPOINTS.MARKETPLACE.ITEM_BY_ID(id), {
      requiresAuth: false,
    });
    return mapMarketplaceItem(response.data);
  },

  /**
   * Create a new marketplace listing.
   */
  async createItem(payload: CreateMarketplaceItemPayload): Promise<MarketplaceItem> {
    const strictPayload: CreateMarketplaceItemPayload = {
      title: payload.title.trim(),
      location: payload.location.trim(),
      price: payload.price,
      phone: payload.phone.trim(),
      image_key: payload.image_key.trim(),
      ...(payload.currency ? { currency: payload.currency.trim().toUpperCase() } : {}),
    };

    const response = await post<MarketplaceItem>(
      ENDPOINTS.MARKETPLACE.ITEMS,
      strictPayload
    );
    return mapMarketplaceItem(response.data);
  },

  /**
   * Update an existing marketplace listing (owner only).
   */
  async updateItem(
    id: string,
    payload: UpdateMarketplaceItemPayload
  ): Promise<MarketplaceItem> {
    const strictPayload: UpdateMarketplaceItemPayload = {};
    if (payload.title !== undefined) strictPayload.title = payload.title.trim();
    if (payload.location !== undefined) strictPayload.location = payload.location.trim();
    if (payload.price !== undefined) strictPayload.price = payload.price;
    if (payload.phone !== undefined) strictPayload.phone = payload.phone.trim();
    if (payload.status !== undefined) strictPayload.status = payload.status;
    if (payload.image_key !== undefined) strictPayload.image_key = payload.image_key.trim();

    const response = await patch<MarketplaceItem>(
      ENDPOINTS.MARKETPLACE.ITEM_BY_ID(id),
      strictPayload
    );
    return mapMarketplaceItem(response.data);
  },

  /**
   * Delete a marketplace listing (owner only).
   */
  async deleteItem(id: string): Promise<void> {
    await del(ENDPOINTS.MARKETPLACE.ITEM_BY_ID(id));
  },

  /**
   * Upload a product photo to Cloudflare R2 via presigned PUT URL and return its storage key and CDN URL.
   */
  async uploadPhoto(
    localUri: string,
    customMime?: string,
    customExt?: string
  ): Promise<{ key: string; publicUrl: string }> {
    const meta = detectImageMetadata(localUri, customMime, customExt);

    const presignRes = await post<{
      upload_url?: string;
      key: string;
      public_url: string;
    }>(ENDPOINTS.MARKETPLACE.UPLOAD_URL, {
      extension: meta.extension,
      content_type: meta.contentType,
    });

    const uploadUrl = presignRes.data?.upload_url;
    const key = presignRes.data?.key;
    const rawPublicUrl = presignRes.data?.public_url;

    if (!uploadUrl || !key) {
      throw new Error('Image upload URL could not be generated. Please try again.');
    }

    await uploadToPresignedUrl(uploadUrl, localUri, meta.contentType, meta.filename);

    return {
      key,
      publicUrl: resolveMediaUrl(rawPublicUrl || key) || '',
    };
  },
};
