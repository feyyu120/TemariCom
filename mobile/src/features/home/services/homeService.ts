import { apiClient } from '@/services/api';
import { FeedPost, HomeFeedData, Opportunity, QuickAccessStory } from '../types';

/**
 * Initial mock data matching TemariCom design specifications.
 * When backend endpoints are live, homeService will swap to direct apiClient calls.
 */
const MOCK_STORIES: QuickAccessStory[] = [
  {
    id: 'create',
    title: 'Create',
    icon: 'add',
    isCreate: true,
  },
  {
    id: 'announcements',
    title: 'Announcements',
    icon: 'megaphone-outline',
    hasUnread: true,
    gradientColors: ['#FF007A', '#7928CA'],
  },
  {
    id: 'scholarships',
    title: 'Scholarships',
    icon: 'school-outline',
    hasUnread: true,
    gradientColors: ['#00DFD8', '#007CF0'],
  },
  {
    id: 'internships',
    title: 'Internships',
    icon: 'briefcase-outline',
    hasUnread: true,
    gradientColors: ['#FF4D4D', '#F9CB28'],
  },
  {
    id: 'lost_found',
    title: 'Lost & Found',
    icon: 'key-outline',
    hasUnread: true,
    gradientColors: ['#7928CA', '#FF0080'],
  },
  {
    id: 'events',
    title: 'Events',
    icon: 'calendar-outline',
    hasUnread: true,
    gradientColors: ['#F9CB28', '#FF4D4D'],
  },
];

const MOCK_OPPORTUNITIES: Opportunity[] = [
  {
    id: 'opp-1',
    type: 'official',
    badgeLabel: 'OFFICIAL',
    organization: 'ASTU Administration',
    orgInitials: 'ASTU',
    orgLogoBg: '#1D3557',
    title: 'ASTU Announcement',
    subtitle: 'Mid-Semester Examination Schedule (2025)',
    description:
      'The Mid-Semester exams for all programs will start on May 27, 2025, Check your department portal for details.',
    footerText: '2 hours ago · ASTU Admin',
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'opp-2',
    type: 'scholarship',
    badgeLabel: 'SCHOLARSHIP',
    badgeIcon: 'school',
    badgeColor: '#10B981',
    organization: 'Ethio Telecom',
    orgInitials: 'ET',
    orgLogoBg: '#059669',
    title: 'Ethio Telecom STEM Scholarship 2025',
    description:
      'Merit-based full scholarship program for top-ranking engineering and technology university students in Ethiopia.',
    deadline: 'Deadline: May 31, 2025',
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'opp-3',
    type: 'internship',
    badgeLabel: 'INTERNSHIP',
    badgeIcon: 'briefcase',
    badgeColor: '#F59E0B',
    organization: 'Ministry of Innovation and Tech',
    orgInitials: 'MInT',
    orgLogoBg: '#D97706',
    title: 'Ministry of Innovation Internship Program',
    description:
      'Summer 2025 practical engineering internships on national digital infrastructure and software projects.',
    deadline: 'Deadline: June 10, 2025',
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'opp-4',
    type: 'sponsored',
    badgeLabel: 'SPONSORED',
    organization: 'Feyyu Tech Academy',
    orgInitials: 'FTA',
    orgLogoBg: '#4F46E5',
    title: 'Feyyu Tech Academy',
    subtitle: 'Master Backend Development',
    description:
      'Learn Go-Fiber, PostgreSQL, Docker & cloud architecture with hands-on real-world production projects.',
    actionText: 'Enroll Now',
    actionVariant: 'primary',
  },
];

const MOCK_POSTS: FeedPost[] = [
  {
    id: 'post-1',
    author: {
      id: 'user-feysel',
      name: 'Feysel Yassin',
      initials: 'FY',
      avatarBg: '#3B82F6',
      isVerified: true,
      campus: 'ASTU',
      department: 'Software Engineering',
    },
    timestamp: '2h ago',
    content:
      'Just completed a mini project using Go Fiber 🚀\nThe performance is insane! Loving the simplicity of Go + the power of Fiber.\n#GoFiber #Backend #ASTU #SoftwareEngineering',
    codeSnippet: {
      language: 'go',
      code: `app := fiber.New()
app.Get("/api/hello", func(c *fiber.Ctx) error {
    return c.JSON(fiber.Map{"message": "Hello TemariCom!"})
})
app.Listen(":8080")`,
    },
    likesCount: 128,
    commentsCount: 32,
    repostsCount: 21,
    sharesCount: 15,
    isLiked: true,
    isBookmarked: false,
  },
  {
    id: 'post-2',
    author: {
      id: 'user-nebiyu',
      name: 'Nebiyu Tadesse',
      initials: 'NT',
      avatarBg: '#8B5CF6',
      isVerified: true,
      campus: 'ASTU',
      department: 'Computer Science',
    },
    timestamp: '3h ago',
    content:
      'Sharing my React + Tailwind UI kit I built for our course project. Focused on clean minimalism, accessibility, and high performance.',
    images: [
      {
        id: 'img-1',
        url: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'img-2',
        url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'img-3',
        url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=600&q=80',
      },
    ],
    likesCount: 96,
    commentsCount: 18,
    repostsCount: 12,
    sharesCount: 9,
    isLiked: false,
    isBookmarked: true,
  },
];

export const homeService = {
  /**
   * Fetch home feed data (Stories, Opportunities, and Student Posts)
   * Ready for backend endpoint: GET /api/v1/feed
   */
  async fetchHomeFeed(): Promise<HomeFeedData> {
    // Simulated network delay for realistic refresh UX
    await new Promise((resolve) => setTimeout(resolve, 600));

    // When backend endpoint is ready:
    // try {
    //   const res = await apiClient.get<HomeFeedData>('/feed');
    //   return res.data;
    // } catch (err) { ... }

    return {
      stories: MOCK_STORIES,
      opportunities: MOCK_OPPORTUNITIES,
      posts: MOCK_POSTS,
    };
  },

  /**
   * Toggle like state on a post
   * Ready for backend endpoint: POST /api/v1/feed/posts/:id/like
   */
  async toggleLikePost(postId: string, currentLiked: boolean): Promise<{ isLiked: boolean; newCountDelta: number }> {
    // Optimistic return
    return {
      isLiked: !currentLiked,
      newCountDelta: currentLiked ? -1 : 1,
    };
  },

  /**
   * Toggle bookmark state on a post
   * Ready for backend endpoint: POST /api/v1/feed/posts/:id/bookmark
   */
  async toggleBookmarkPost(postId: string, currentBookmarked: boolean): Promise<{ isBookmarked: boolean }> {
    return {
      isBookmarked: !currentBookmarked,
    };
  },
};

export default homeService;

