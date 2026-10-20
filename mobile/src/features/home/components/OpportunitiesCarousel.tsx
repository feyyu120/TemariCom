import React from 'react';
import AnnouncementsCarousel from './AnnouncementsCarousel';
import { Announcement } from '../types';

interface OpportunitiesCarouselProps {
  opportunities?: Announcement[];
  announcements?: Announcement[];
  onOpportunityPress?: (opp: Announcement) => void;
  onAnnouncementPress?: (opp: Announcement) => void;
  onSeeAllPress?: () => void;
}

export const OpportunitiesCarousel: React.FC<OpportunitiesCarouselProps> = ({
  opportunities,
  announcements,
  onOpportunityPress,
  onAnnouncementPress,
  onSeeAllPress,
}) => {
  return (
    <AnnouncementsCarousel
      announcements={announcements || opportunities || []}
      onAnnouncementPress={onAnnouncementPress || onOpportunityPress}
      onSeeAllPress={onSeeAllPress}
    />
  );
};

export default React.memo(OpportunitiesCarousel);
