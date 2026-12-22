export type MarketplaceItemStatus = 'active' | 'sold' | 'closed';

export interface MarketplaceSeller {
  id: string;
  full_name: string;
  username: string;
  avatar_url?: string;
  department?: string;
  institution?: string;
  is_verified: boolean;
}

export interface MarketplaceItem {
  id: string;
  user_id: string;
  title: string;
  price: number;
  currency: string;
  location: string;
  phone: string;
  image_key: string;
  image_url: string;
  status: MarketplaceItemStatus;
  created_at: string;
  updated_at: string;
  seller: MarketplaceSeller;
}

export interface CreateMarketplaceItemPayload {
  title: string;
  location: string;
  price: number;
  phone: string;
  image_key: string;
  currency?: string;
}

export interface UpdateMarketplaceItemPayload {
  title?: string;
  location?: string;
  price?: number;
  phone?: string;
  status?: MarketplaceItemStatus;
  image_key?: string;
}

export interface MarketplaceFilterQuery {
  status?: MarketplaceItemStatus | 'all';
  search?: string;
  user_id?: string;
  page?: number;
  limit?: number;
}

export interface MarketplacePaginationMeta {
  total: number;
  page: number;
  limit: number;
  has_more: boolean;
}

export interface MarketplaceListResponse {
  items: MarketplaceItem[];
  pagination: MarketplacePaginationMeta;
}
