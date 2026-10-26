export interface Institution {
  id: string | number;
  name: string;
  shortName: string;
  slug: string;
  city: string;
  region?: string;
  countryCode: string;
  institutionType: 'university' | 'college' | 'school' | 'other';
  logoUrl?: string;
  description?: string;
  websiteUrl?: string;
  latitude?: number;
  longitude?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  departmentCount?: number;
}

export interface CampusPlace {
  id: string;
  name: string;
  category: 'academic' | 'library' | 'dining' | 'recreation' | 'admin' | 'services';
  tags: string; // e.g. "Study · Books · Computers"
  walkTime: string; // e.g. "2 min walk"
  imageUrl: string;
  description: string;
  buildingCode?: string;
  openingHours?: string;
  mapX: number; // percentage (0-100) for pinpoint positioning on styled campus map
  mapY: number; // percentage (0-100) for pinpoint positioning
  iconName: string;
}

export interface QuickAccessAction {
  id: string;
  title: string;
  subtitle: string;
  iconName: string;
  badge?: string;
  actionType: 'navigate' | 'modal' | 'toast';
  route?: string;
}

export interface CampusServiceItem {
  id: string;
  title: string;
  subtitle: string;
  iconName: string;
  iconColor?: string;
  iconBgColor?: string;
  badge?: string;
  route?: string;
}
