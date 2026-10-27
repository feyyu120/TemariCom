export type MarketplaceCategory =
  | 'all'
  | 'textbooks'
  | 'electronics'
  | 'stationery'
  | 'dorm'
  | 'fashion'
  | 'other';

export type ItemCondition = 'Brand New' | 'Like New' | 'Good' | 'Fair';

export interface MarketplaceSeller {
  id: string;
  fullName: string;
  username: string;
  avatarUrl?: string;
  department?: string;
  institution?: string;
  phone?: string;
  rating?: number;
  isVerified?: boolean;
}

export interface MarketplaceItem {
  id: string;
  title: string;
  price: number;
  currency: string;
  category: MarketplaceCategory;
  condition: ItemCondition;
  description: string;
  imageUrl: string;
  location: string;
  seller: MarketplaceSeller;
  isNegotiable?: boolean;
  createdAt: string;
  isLiked?: boolean;
  likesCount?: number;
}
