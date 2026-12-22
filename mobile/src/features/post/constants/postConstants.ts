import { CategoryPillFilter, QuickActionItem } from '@/features/post/types';

export const CATEGORY_PILLS: CategoryPillFilter[] = [
  'All',
  'PDF',
  'Videos',
  'Notes',
  'Books',
  'Past Exams',
];

export const QUICK_ACCESS_ITEMS: QuickActionItem[] = [
  {
    id: 'create',
    title: 'Create',
    icon: 'add',
    action: 'create',
  },
  {
    id: 'tutor',
    title: 'Find Tutor',
    icon: 'person-outline',
    action: 'tutor',
  },
  {
    id: 'tech_tutor',
    title: 'Tech Tutor',
    icon: 'code-slash-outline',
    action: 'tech_tutor',
  },
  {
    id: 'saved',
    title: 'Saved',
    icon: 'bookmark-outline',
    action: 'saved',
  },
  {
    id: 'downloads',
    title: 'Downloads',
    icon: 'download-outline',
    action: 'downloads',
  },
  {
    id: 'more',
    title: 'More',
    icon: 'ellipsis-horizontal',
    action: 'more',
  },
];
