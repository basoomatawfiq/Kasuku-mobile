export type CurrencyCode = 'UGX' | 'KES' | 'USD';

export interface PlanSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  planType: 'PACKAGE' | 'CHANNEL' | 'EVENT';
  price: number;
  promoPrice?: number | null;
  currency: string;
  billingPeriod: 'MONTHLY' | 'ANNUAL' | 'ONE_TIME';
  durationDays: number;
  maxProfiles: number;
  maxQuality: string;
  freeTrialDays: number;
  targetChannelId?: string | null;
  targetEventId?: string | null;
  includesMovies: boolean;
  includesSeries: boolean;
  includesLiveEvents: boolean;
  includesAllChannels: boolean;
  includedChannelIds: string[];
  isActive: boolean;
}

export interface EntitlementInfo {
  allowed: boolean;
  reasonCode: string;
  message: string;
  qualifyingPlans: PlanSummary[];
}

export interface MovieItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  genre: string;
  castList: string;
  director: string;
  releaseYear: number;
  language: string;
  country: string;
  ageRating: string;
  durationSeconds: number;
  processingStatus: string;
  resolutions: string[];
  accessType: 'FREE' | 'PACKAGE' | 'CHANNEL' | 'EVENT';
  isFeatured: boolean;
  isPopular: boolean;
  isNewRelease: boolean;
  viewCount: number;
  licenseStatus: string;
  entitlement: EntitlementInfo;
}

export interface EpisodeItem {
  id: string;
  seriesId: string;
  seasonId: string;
  episodeNumber: number;
  title: string;
  description: string;
  thumbnailUrl: string;
  durationSeconds: number;
  resolutions: string[];
  viewCount: number;
}

export interface SeasonItem {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  releaseYear: number;
  description: string;
  episodes: EpisodeItem[];
}

export interface SeriesItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  genre: string;
  castList: string;
  releaseYear: number;
  language: string;
  country: string;
  ageRating: string;
  accessType: 'FREE' | 'PACKAGE' | 'CHANNEL' | 'EVENT';
  isFeatured: boolean;
  isPopular: boolean;
  seasons: SeasonItem[];
  entitlement: EntitlementInfo;
}

export interface YouTubeVideoItem {
  id: string;
  channelId: string;
  youtubeVideoId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  category: string;
  durationText: string;
  isFeatured: boolean;
  isPremium: boolean;
  availability: 'AVAILABLE' | 'PRIVATE' | 'DELETED' | 'UNAVAILABLE';
  viewCount: number;
}

export interface YouTubeLiveItem {
  id: string;
  channelId: string;
  youtubeVideoId: string;
  title: string;
  thumbnailUrl: string;
  status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
  scheduledStart: string;
  viewerCount: number;
  availability: 'AVAILABLE' | 'PRIVATE' | 'DELETED' | 'UNAVAILABLE';
  channelName?: string;
  channelTier?: 'PRIMARY' | 'PARTNER';
  entitlement?: EntitlementInfo;
}

export interface YouTubeChannelItem {
  id: string;
  youtubeChannelId: string;
  channelTier: 'PRIMARY' | 'PARTNER';
  name: string;
  handle: string;
  logoUrl: string;
  bannerUrl: string;
  description: string;
  category: string;
  ownerName: string;
  ownerEmail: string;
  channelUrl: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  isFeatured: boolean;
  isVisible: boolean;
  isFree: boolean;
  standalonePrice: number;
  currency: string;
  billingPeriod: 'MONTHLY' | 'ANNUAL' | 'ONE_TIME';
  revenueSharePercent: number;
  subscriberCount: number;
  videos: YouTubeVideoItem[];
  liveEvents: YouTubeLiveItem[];
  entitlement: EntitlementInfo;
}

export interface LiveEventItem {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
  isPaid: boolean;
  ticketPrice: number;
  currency: string;
  viewerCount: number;
  entitlement: EntitlementInfo;
}

export interface AdCreativeItem {
  id: string;
  campaignId: string;
  title: string;
  description: string;
  placement: string;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl: string;
  destinationUrl: string;
  durationSeconds: number;
  isActive: boolean;
  impressionsCount: number;
  clicksCount: number;
}

export interface CatalogResponse {
  primaryChannel: YouTubeChannelItem | null;
  partnerChannels: YouTubeChannelItem[];
  movies: MovieItem[];
  series: SeriesItem[];
  liveEvents: LiveEventItem[];
  youtubeLiveEvents: YouTubeLiveItem[];
  plans: PlanSummary[];
  hydratedPlans: PlanSummary[];
  ads: {
    homePromo: AdCreativeItem | null;
    catalogDivider: AdCreativeItem | null;
    subscriptionPromo: AdCreativeItem | null;
  };
}

export interface UserMeResponse {
  user: {
    id: string;
    uid: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    role: string;
    status: string;
    preferredCurrency: CurrencyCode;
  };
  profiles: Array<{
    id: string;
    name: string;
    avatarColor: string;
    isKids: boolean;
    language: string;
  }>;
  subscriptions: Array<{
    id: string;
    planId: string;
    channelId: string | null;
    liveEventId: string | null;
    status: string;
    startsAt: string;
    expiresAt: string;
    autoRenew: boolean;
  }>;
  payments: Array<{
    id: string;
    planId: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    providerRef: string;
    accountHint: string | null;
    webhookVerified: boolean;
    createdAt: string;
  }>;
  watchlist: Array<{
    id: string;
    mediaType: 'MOVIE' | 'SERIES' | 'CHANNEL';
    mediaId: string;
  }>;
  watchHistory: Array<{
    id: string;
    mediaType: string;
    mediaId: string;
    title: string;
    thumbnailUrl: string;
    positionSeconds: number;
    durationSeconds: number;
    updatedAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    category: string;
    isRead: boolean;
    createdAt: string;
  }>;
  reminders: Array<{
    id: string;
    liveEventId: string;
  }>;
}
