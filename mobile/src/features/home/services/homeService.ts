import { apiClient } from '@/services/api';
import { Announcement, FeedPost, HomeFeedData, QuickAccessStory } from '../types';

/**
 * Backend API Endpoints Configuration
 * When backend REST endpoints are live, simply set USE_MOCK = false.
 */
export const HOME_ENDPOINTS = {
  FEED: '/feed',
  ANNOUNCEMENTS: '/announcements',
  POSTS: '/posts',
  LIKE_POST: (id: string) => `/posts/${id}/like`,
  BOOKMARK_POST: (id: string) => `/posts/${id}/bookmark`,
  REPOST_POST: (id: string) => `/posts/${id}/repost`,
  SHARE_POST: (id: string) => `/posts/${id}/share`,
  COMMENTS: (id: string) => `/posts/${id}/comments`,
};

// Toggle for offline/development mock vs live backend integration
const USE_MOCK = true;

/**
 * High-fidelity Announcements mock data matching TemariCom design specifications
 */
const MOCK_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    category: 'Official',
    badgeLabel: 'OFFICIAL',
    organization: 'Addis Ababa University',
    orgInitials: 'AAU',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#1D3557',
    title: 'Academic Registration Extension',
    subtitle:
      'Undergraduate and postgraduate students can complete their semester registration before the final deadline...',
    description:
      'Undergraduate and postgraduate students can complete their semester registration before the final deadline...',
    date: 'May 25, 2025',
    isOfficial: true,
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'ann-2',
    category: 'Official',
    badgeLabel: 'OFFICIAL',
    organization: 'Ethiopian Ministry of Education',
    orgInitials: 'MOE',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#059669',
    title: 'New Scholarship Opportunities for 2025',
    subtitle:
      'Fully funded higher education scholarship programs open for graduating high-school and college seniors...',
    description:
      'Fully funded higher education scholarship programs open for graduating high-school and college seniors...',
    date: 'May 20, 2025',
    isOfficial: true,
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'ann-3',
    category: 'Official',
    badgeLabel: 'OFFICIAL',
    organization: 'Zenith Bank Ethiopia',
    orgInitials: 'ZBE',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1565372195458-9de0b320ef04?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#D97706',
    title: 'Financial Support for Students',
    subtitle:
      'Low-interest educational tuition loans and student laptop financing packages now available...',
    description:
      'Low-interest educational tuition loans and student laptop financing packages now available...',
    date: 'May 18, 2025',
    isOfficial: true,
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
  {
    id: 'ann-4',
    category: 'Scholarship',
    badgeLabel: 'SCHOLARSHIP',
    organization: 'Ethio Telecom',
    orgInitials: 'ET',
    orgLogoUrl:
      'https://images.unsplash.com/photo-1573164713988-8665fc963095?w=100&auto=format&fit=crop&q=80',
    orgLogoBg: '#059669',
    title: 'Ethio Telecom STEM Scholarship 2025',
    subtitle:
      'Annual technology and engineering educational grant for outstanding university students across Ethiopia...',
    description:
      'Annual technology and engineering educational grant for outstanding university students across Ethiopia...',
    date: 'May 31, 2025',
    deadline: 'Deadline: May 31, 2025',
    isOfficial: true,
    actionText: 'View Details',
    actionVariant: 'secondary',
  },
];

/**
 * High-fidelity Posts mock data matching UI screenshots and hackathon specifications
 */
const MOCK_POSTS: FeedPost[] = [
  {
    id: 'post-1',
    author: {
      id: 'author-tikivah',
      name: 'TikivahUniversity',
      username: 'TikivahUniversity',
      avatarUrl:
        'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=150&auto=format&fit=crop&q=80',
      initials: 'TU',
      avatarBg: '#0F172A',
      isVerified: true,
      isFollowing: false,
      campus: 'Tikivah University',
      department: 'Official News',
      institution: 'Tikivah University',
    },
    timestamp: '10h',
    content:
      "Exciting opportunity for all Tikivah University students!\n\nThe university is now accepting applications for the 2025/26 academic year scholarship program. Don't miss this chance to build your future!",
    likesCount: 4800,
    commentsCount: 342,
    repostsCount: 1200,
    viewsCount: '128K',
    sharesCount: 86,
    isLiked: false,
    isBookmarked: false,
    isReposted: false,
  },
  {
    id: 'post-2',
    author: {
      id: 'user-feysel',
      name: 'Feysel Yassin',
      username: 'feysel_y',
      initials: 'FY',
      avatarBg: '#3B82F6',
      isVerified: true,
      isFollowing: false,
      campus: 'ASTU',
      department: 'Software Engineering',
    },
    timestamp: '2h',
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
    viewsCount: '4.2K',
    sharesCount: 15,
    isLiked: true,
    isBookmarked: false,
    isReposted: false,
  },
  {
    id: 'post-3',
    author: {
      id: 'user-selamawit',
      name: 'Selamawit Girma',
      username: 'selamawit_g',
      avatarUrl:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      initials: 'SG',
      avatarBg: '#EC4899',
      isVerified: false,
      isFollowing: true,
      campus: 'AAU',
      department: 'Software Engineering',
    },
    timestamp: '7h',
    content:
      "Finally finished the Software Engineering past exam solutions for AAU 🎓\nIt was tough but really helpful. If anyone needs it, I'm happy to share.\n\n#AAU #PastExams #SoftwareEngineering",
    likesCount: 412,
    commentsCount: 24,
    repostsCount: 63,
    viewsCount: '15K',
    sharesCount: 18,
    isLiked: true,
    isBookmarked: true,
    isReposted: false,
  },
  {
    id: 'post-4',
    author: {
      id: 'user-nebiyu',
      name: 'Nebiyu Tadesse',
      username: 'nebiyu_t',
      initials: 'NT',
      avatarBg: '#8B5CF6',
      isVerified: true,
      isFollowing: false,
      campus: 'ASTU',
      department: 'Computer Science',
    },
    timestamp: '3h',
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
        url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80',
      },
    ],
    likesCount: 96,
    commentsCount: 18,
    repostsCount: 12,
    viewsCount: '1.9K',
    sharesCount: 9,
    isLiked: false,
    isBookmarked: true,
    isReposted: false,
  },
];

export const homeService = {
  /**
   * Fetch home feed data (Announcements and Student Posts)
   * Ready for backend endpoint: GET /api/v1/feed
   */
  async fetchHomeFeed(): Promise<HomeFeedData> {
    if (!USE_MOCK) {
      const res = await apiClient.get<HomeFeedData>(HOME_ENDPOINTS.FEED);
      return res.data;
    }

    // Simulated network delay for realistic refresh UX
    await new Promise((resolve) => setTimeout(resolve, 350));

    return {
      announcements: MOCK_ANNOUNCEMENTS,
      opportunities: MOCK_ANNOUNCEMENTS, // backward-compatibility alias
      posts: MOCK_POSTS,
      stories: [],
    };
  },

  /**
   * Toggle like state on a post
   * Ready for backend endpoint: POST /api/v1/feed/posts/:id/like
   */
  async toggleLikePost(postId: string, currentLiked: boolean): Promise<{ isLiked: boolean; newCountDelta: number }> {
    if (!USE_MOCK) {
      const res = await apiClient.post<{ isLiked: boolean }>(HOME_ENDPOINTS.LIKE_POST(postId), {
        liked: !currentLiked,
      });
      return {
        isLiked: res.data.isLiked,
        newCountDelta: res.data.isLiked ? 1 : -1,
      };
    }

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
    if (!USE_MOCK) {
      const res = await apiClient.post<{ isBookmarked: boolean }>(HOME_ENDPOINTS.BOOKMARK_POST(postId), {
        bookmarked: !currentBookmarked,
      });
      return {
        isBookmarked: res.data.isBookmarked,
      };
    }

    return {
      isBookmarked: !currentBookmarked,
    };
  },

  /**
   * Toggle repost state on a post
   * Ready for backend endpoint: POST /api/v1/feed/posts/:id/repost
   */
  async toggleRepostPost(postId: string, currentReposted: boolean): Promise<{ isReposted: boolean; newCountDelta: number }> {
    if (!USE_MOCK) {
      const res = await apiClient.post<{ isReposted: boolean }>(HOME_ENDPOINTS.REPOST_POST(postId), {
        reposted: !currentReposted,
      });
      return {
        isReposted: res.data.isReposted,
        newCountDelta: res.data.isReposted ? 1 : -1,
      };
    }

    return {
      isReposted: !currentReposted,
      newCountDelta: currentReposted ? -1 : 1,
    };
  },

  /**
   * Share post link
   * Ready for backend endpoint: POST /api/v1/feed/posts/:id/share
   */
  async sharePost(postId: string): Promise<{ success: boolean }> {
    if (!USE_MOCK) {
      await apiClient.post(HOME_ENDPOINTS.SHARE_POST(postId));
    }
    return { success: true };
  },
};

export default homeService;
