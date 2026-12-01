import type { CatalogResponse, EntitlementInfo, PlanSummary } from '../types/kasuku';
import type { PlaybackTarget } from '../components/PlayerModal';

const DEMO_PLANS: PlanSummary[] = [
  {
    id: 'demo-plan-basic',
    name: 'KASUKU Basic',
    slug: 'kasuku-basic',
    description: 'Selected free movies, Flagship YouTube channel, and free partner channels.',
    planType: 'PACKAGE',
    price: 0,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    durationDays: 30,
    maxProfiles: 1,
    maxQuality: '480p',
    freeTrialDays: 0,
    includesMovies: false,
    includesSeries: false,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: [],
    isActive: true,
  },
  {
    id: 'demo-plan-premium',
    name: 'KASUKU Premium',
    slug: 'kasuku-premium',
    description: 'Full licensed Movie & TV Series catalog in 1080p HD across 3 profiles.',
    planType: 'PACKAGE',
    price: 25000,
    promoPrice: 20000,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    durationDays: 30,
    maxProfiles: 3,
    maxQuality: '1080p',
    freeTrialDays: 7,
    includesMovies: true,
    includesSeries: true,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: [],
    isActive: true,
  },
  {
    id: 'demo-plan-channel-a',
    name: 'Channel A Pass',
    slug: 'channel-a-pass',
    description: 'Exclusive access to Channel A: Kampala Cinema Collective.',
    planType: 'CHANNEL',
    price: 12000,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    durationDays: 30,
    maxProfiles: 2,
    maxQuality: '1080p',
    freeTrialDays: 0,
    targetChannelId: 'demo-channel-a',
    includesMovies: false,
    includesSeries: false,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: ['demo-channel-a'],
    isActive: true,
  },
  {
    id: 'demo-plan-channel-b',
    name: 'Channel B Pass',
    slug: 'channel-b-pass',
    description: 'Exclusive access to Channel B: Nairobi Soundstage.',
    planType: 'CHANNEL',
    price: 15000,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    durationDays: 30,
    maxProfiles: 2,
    maxQuality: '1080p',
    freeTrialDays: 0,
    targetChannelId: 'demo-channel-b',
    includesMovies: false,
    includesSeries: false,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: ['demo-channel-b'],
    isActive: true,
  },
  {
    id: 'demo-plan-complete',
    name: 'KASUKU Complete',
    slug: 'kasuku-complete',
    description: 'Every movie, TV series, paid live event, and ALL approved partner channels.',
    planType: 'PACKAGE',
    price: 45000,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    durationDays: 30,
    maxProfiles: 5,
    maxQuality: '1080p',
    freeTrialDays: 7,
    includesMovies: true,
    includesSeries: true,
    includesLiveEvents: true,
    includesAllChannels: true,
    includedChannelIds: ['demo-channel-a', 'demo-channel-b'],
    isActive: true,
  },
];

const FREE_ENTITLEMENT: EntitlementInfo = {
  allowed: true,
  reasonCode: 'FREE_ACCESS',
  message: 'Available for demonstration playback.',
  qualifyingPlans: [],
};

const PACKAGE_LOCKED: EntitlementInfo = {
  allowed: false,
  reasonCode: 'SUBSCRIPTION_REQUIRED',
  message: 'Premium demonstration preview. Subscription APIs are deactivated until final release.',
  qualifyingPlans: [DEMO_PLANS[1], DEMO_PLANS[4]],
};

const CHANNEL_A_LOCKED: EntitlementInfo = {
  allowed: false,
  reasonCode: 'CHANNEL_PASS_REQUIRED',
  message: 'Partner Channel A showcase. Channel subscription APIs are deactivated for this demo.',
  qualifyingPlans: [DEMO_PLANS[2], DEMO_PLANS[4]],
};

const CHANNEL_B_LOCKED: EntitlementInfo = {
  allowed: false,
  reasonCode: 'CHANNEL_PASS_REQUIRED',
  message: 'Partner Channel B showcase. Channel subscription APIs are deactivated for this demo.',
  qualifyingPlans: [DEMO_PLANS[3], DEMO_PLANS[4]],
};

const EVENT_LOCKED: EntitlementInfo = {
  allowed: false,
  reasonCode: 'EVENT_PASS_REQUIRED',
  message: 'Pay-per-view broadcast preview. Ticketing APIs are deactivated for this demo.',
  qualifyingPlans: [DEMO_PLANS[4]],
};

export const DEMO_CATALOG: CatalogResponse = {
  primaryChannel: {
    id: 'demo-channel-primary',
    youtubeChannelId: 'UC_KASUKU_FLAGSHIP_001',
    channelTier: 'PRIMARY',
    name: 'KASUKU TV Flagship',
    handle: '@kasukutv',
    logoUrl: './assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg',
    bannerUrl: './assets/aistudio/photo-output-2-edited-scaled_4b0d928d.webp',
    description:
      'The official flagship channel of KASUKU MOBILE featuring studio conversations, East African cinema spotlights, and live cultural broadcasts.',
    category: 'Flagship Studio',
    ownerName: 'KASUKU Studio',
    ownerEmail: 'studio@kasukumobile.example',
    channelUrl: 'https://www.youtube.com/@YouTube',
    approvalStatus: 'APPROVED',
    isFeatured: true,
    isVisible: true,
    isFree: true,
    standalonePrice: 0,
    currency: 'UGX',
    billingPeriod: 'MONTHLY',
    revenueSharePercent: 100,
    subscriberCount: 428000,
    entitlement: FREE_ENTITLEMENT,
    videos: [
      {
        id: 'demo-yt-primary-1',
        channelId: 'demo-channel-primary',
        youtubeVideoId: 'aqz-KE-bpKQ',
        title: 'KASUKU Studio Keynote: Building East African Streaming',
        description: 'Flagship broadcast on independent African cinema distribution and creator economics.',
        thumbnailUrl: './src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
        category: 'Flagship Spotlight',
        durationText: '18:24',
        isFeatured: true,
        isPremium: false,
        availability: 'AVAILABLE',
        viewCount: 84200,
      },
      {
        id: 'demo-yt-primary-2',
        channelId: 'demo-channel-primary',
        youtubeVideoId: 'YE7VzlLtp-4',
        title: 'Behind the Lens: Kampala Nocturne Cinematography',
        description: 'Color grading and low-light anamorphic techniques from the KASUKU studio crew.',
        thumbnailUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
        category: 'Production Craft',
        durationText: '12:10',
        isFeatured: true,
        isPremium: false,
        availability: 'AVAILABLE',
        viewCount: 51900,
      },
    ],
    liveEvents: [],
  },
  partnerChannels: [
    {
      id: 'demo-channel-a',
      youtubeChannelId: 'UC_PARTNER_CHANNEL_A',
      channelTier: 'PARTNER',
      name: 'Channel A: Kampala Cinema Collective',
      handle: '@kampalacinema',
      logoUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
      bannerUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
      description:
        'Independent Ugandan filmmaking, director commentaries, and exclusive premiere breakdowns.',
      category: 'Indie Cinema',
      ownerName: 'Sarah Namukasa',
      ownerEmail: 'sarah@kampalacinema.example',
      channelUrl: 'https://www.youtube.com/@GoogleDevelopers',
      approvalStatus: 'APPROVED',
      isFeatured: true,
      isVisible: true,
      isFree: false,
      standalonePrice: 12000,
      currency: 'UGX',
      billingPeriod: 'MONTHLY',
      revenueSharePercent: 70,
      subscriberCount: 96500,
      entitlement: CHANNEL_A_LOCKED,
      videos: [
        {
          id: 'demo-yt-a-1',
          channelId: 'demo-channel-a',
          youtubeVideoId: 'M7lc1UVf-VE',
          title: 'Channel A Exclusive: Rainy Season Director Cut',
          description: 'Premium partner screening available to Channel A Pass and KASUKU Complete subscribers.',
          thumbnailUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
          category: 'Indie Cinema',
          durationText: '24:15',
          isFeatured: true,
          isPremium: true,
          availability: 'AVAILABLE',
          viewCount: 29400,
        },
      ],
      liveEvents: [],
    },
    {
      id: 'demo-channel-b',
      youtubeChannelId: 'UC_PARTNER_CHANNEL_B',
      channelTier: 'PARTNER',
      name: 'Channel B: Nairobi Soundstage',
      handle: '@nairobisoundstage',
      logoUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
      bannerUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
      description:
        'Unplugged live music sessions, studio documentaries, and East African acoustic showcases.',
      category: 'Music & Culture',
      ownerName: 'Daniel Ochieng',
      ownerEmail: 'daniel@nairobisound.example',
      channelUrl: 'https://www.youtube.com/@ChromeDevs',
      approvalStatus: 'APPROVED',
      isFeatured: true,
      isVisible: true,
      isFree: false,
      standalonePrice: 15000,
      currency: 'UGX',
      billingPeriod: 'MONTHLY',
      revenueSharePercent: 70,
      subscriberCount: 152000,
      entitlement: CHANNEL_B_LOCKED,
      videos: [
        {
          id: 'demo-yt-b-1',
          channelId: 'demo-channel-b',
          youtubeVideoId: 'LXb3EKWsInQ',
          title: 'Channel B Exclusive: Nairobi Acoustic Roof Session',
          description: 'Full 4K concert film exclusive to Channel B Pass and KASUKU Complete subscribers.',
          thumbnailUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
          category: 'Music & Culture',
          durationText: '31:05',
          isFeatured: true,
          isPremium: true,
          availability: 'AVAILABLE',
          viewCount: 64100,
        },
      ],
      liveEvents: [],
    },
    {
      id: 'demo-channel-c',
      youtubeChannelId: 'UC_PARTNER_CHANNEL_C',
      channelTier: 'PARTNER',
      name: 'Rift Valley Docs (Free Partner)',
      handle: '@riftvalleydocs',
      logoUrl: './src/assets/images/movie_savanna_horizon_1796110117328.jpg',
      bannerUrl: './src/assets/images/movie_savanna_horizon_1796110117328.jpg',
      description:
        'Free-to-stream nature, heritage, and conservation storytelling from the Great Rift Valley.',
      category: 'Documentary',
      ownerName: 'Grace Wanjiku',
      ownerEmail: 'grace@riftdocs.example',
      channelUrl: 'https://www.youtube.com/@AndroidDevelopers',
      approvalStatus: 'APPROVED',
      isFeatured: false,
      isVisible: true,
      isFree: true,
      standalonePrice: 0,
      currency: 'UGX',
      billingPeriod: 'MONTHLY',
      revenueSharePercent: 65,
      subscriberCount: 64200,
      entitlement: FREE_ENTITLEMENT,
      videos: [
        {
          id: 'demo-yt-c-1',
          channelId: 'demo-channel-c',
          youtubeVideoId: 'ysz5S6PUM-U',
          title: 'Escarpment Dawn: Rift Valley Conservation Story',
          description: 'Free partner documentary stream open to all viewers.',
          thumbnailUrl: './src/assets/images/movie_savanna_horizon_1796110117328.jpg',
          category: 'Documentary',
          durationText: '16:48',
          isFeatured: false,
          isPremium: false,
          availability: 'AVAILABLE',
          viewCount: 19800,
        },
      ],
      liveEvents: [],
    },
  ],
  movies: [
    {
      id: 'demo-movie-kampala-midnight',
      title: 'Kampala Midnight',
      slug: 'kampala-midnight',
      description:
        'When a courier uncovers an encrypted ledger across rain-swept Kampala, one night decides who controls the city freight corridor.',
      posterUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
      backdropUrl: './src/assets/images/movie_kampala_nights_1796110116269.jpg',
      genre: 'Thriller',
      castList: 'Moses Kato, Amina Namutebi, Trevor Ssemakula',
      director: 'Kagwa Ronald',
      releaseYear: 2026,
      language: 'English / Luganda',
      country: 'Uganda',
      ageRating: '16+',
      durationSeconds: 6480,
      processingStatus: 'READY',
      resolutions: ['360p', '480p', '720p', '1080p'],
      accessType: 'FREE',
      isFeatured: true,
      isPopular: true,
      isNewRelease: true,
      viewCount: 14200,
      licenseStatus: 'ACTIVE',
      entitlement: FREE_ENTITLEMENT,
    },
    {
      id: 'demo-movie-savanna-horizon',
      title: 'Savanna Horizon',
      slug: 'savanna-horizon',
      description:
        'A surveyor and a village elder navigate ancestral land charters and oncoming storms across the highland escarpment.',
      posterUrl: './src/assets/images/movie_savanna_horizon_1796110117328.jpg',
      backdropUrl: './src/assets/images/movie_savanna_horizon_1796110117328.jpg',
      genre: 'Drama',
      castList: 'Wanjiru Kamau, Peter Kiptoo, Esther Mutesi',
      director: 'Zainab Njoroge',
      releaseYear: 2026,
      language: 'English / Swahili',
      country: 'Kenya',
      ageRating: 'PG-13',
      durationSeconds: 7920,
      processingStatus: 'READY',
      resolutions: ['360p', '480p', '720p', '1080p'],
      accessType: 'PACKAGE',
      isFeatured: true,
      isPopular: true,
      isNewRelease: true,
      viewCount: 21800,
      licenseStatus: 'ACTIVE',
      entitlement: PACKAGE_LOCKED,
    },
    {
      id: 'demo-movie-studio-zero',
      title: 'Studio Zero: The Broadcast',
      slug: 'studio-zero-broadcast',
      description:
        'Inside the inaugural 48-hour live cultural broadcast uniting filmmakers and musicians across Kampala, Nairobi, and Kigali.',
      posterUrl: './src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
      backdropUrl: './src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
      genre: 'Documentary',
      castList: 'KASUKU Ensemble, DJ Marv, Linda Atieno',
      director: 'Tawfiq Studio Unit',
      releaseYear: 2026,
      language: 'English',
      country: 'Uganda',
      ageRating: 'PG',
      durationSeconds: 5640,
      processingStatus: 'READY',
      resolutions: ['360p', '480p', '720p', '1080p'],
      accessType: 'PACKAGE',
      isFeatured: false,
      isPopular: true,
      isNewRelease: false,
      viewCount: 9400,
      licenseStatus: 'ACTIVE',
      entitlement: PACKAGE_LOCKED,
    },
  ],
  series: [
    {
      id: 'demo-series-nairobi-syndicate',
      title: 'Nairobi Syndicate',
      slug: 'nairobi-syndicate',
      description:
        'Inside a high-stakes East African infrastructure consortium where boardroom alliances fracture overnight.',
      posterUrl: './src/assets/images/series_nairobi_syndicate_1796110117179.jpg',
      backdropUrl: './src/assets/images/series_nairobi_syndicate_1796110117179.jpg',
      genre: 'Drama',
      castList: 'Aisha Mwangi, David Oduya, Claire Mutoni',
      releaseYear: 2026,
      language: 'English / Swahili',
      country: 'Kenya',
      ageRating: 'TV-14',
      accessType: 'FREE',
      isFeatured: true,
      isPopular: true,
      entitlement: FREE_ENTITLEMENT,
      seasons: [
        {
          id: 'demo-season-1',
          seriesId: 'demo-series-nairobi-syndicate',
          seasonNumber: 1,
          title: 'Season 1: The Concession',
          releaseYear: 2025,
          description: 'The consortium bids for the coastal rail corridor.',
          episodes: [
            {
              id: 'demo-ep-s1e1',
              seriesId: 'demo-series-nairobi-syndicate',
              seasonId: 'demo-season-1',
              episodeNumber: 1,
              title: 'Glass Tower Protocol',
              description: 'A midnight board vote overturns the founding charter.',
              thumbnailUrl: './src/assets/images/series_nairobi_syndicate_1796110117179.jpg',
              durationSeconds: 2880,
              resolutions: ['360p', '480p', '720p', '1080p'],
              viewCount: 15200,
            },
            {
              id: 'demo-ep-s1e2',
              seriesId: 'demo-series-nairobi-syndicate',
              seasonId: 'demo-season-1',
              episodeNumber: 2,
              title: 'Mombasa Manifest',
              description: 'Port customs flags three unregistered containers.',
              thumbnailUrl: './src/assets/images/series_nairobi_syndicate_1796110117179.jpg',
              durationSeconds: 3020,
              resolutions: ['360p', '480p', '720p', '1080p'],
              viewCount: 12100,
            },
          ],
        },
        {
          id: 'demo-season-2',
          seriesId: 'demo-series-nairobi-syndicate',
          seasonNumber: 2,
          title: 'Season 2: Night Audit',
          releaseYear: 2026,
          description: 'Whistleblowers expose hidden offshore guarantees.',
          episodes: [
            {
              id: 'demo-ep-s2e1',
              seriesId: 'demo-series-nairobi-syndicate',
              seasonId: 'demo-season-2',
              episodeNumber: 1,
              title: 'The Auditor Arrives',
              description: 'Forensic accountants trace the missing bond.',
              thumbnailUrl: './src/assets/images/series_nairobi_syndicate_1796110117179.jpg',
              durationSeconds: 3150,
              resolutions: ['360p', '480p', '720p', '1080p'],
              viewCount: 9800,
            },
          ],
        },
      ],
    },
  ],
  liveEvents: [
    {
      id: 'demo-live-gala',
      title: 'KASUKU Music & Cinema Gala Live',
      description:
        'Owned live broadcast from the main Kampala arena featuring live performances and awards.',
      thumbnailUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
      scheduledStart: '2026-12-01T18:00:00.000Z',
      scheduledEnd: '2026-12-01T21:00:00.000Z',
      status: 'LIVE',
      isPaid: false,
      ticketPrice: 0,
      currency: 'UGX',
      viewerCount: 3420,
      entitlement: FREE_ENTITLEMENT,
    },
    {
      id: 'demo-live-summit',
      title: 'East Africa Showrunners Summit (Pay-Per-View)',
      description:
        'Exclusive closed-door masterclass with East African film financiers and directors.',
      thumbnailUrl: './src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
      scheduledStart: '2026-12-02T16:00:00.000Z',
      scheduledEnd: '2026-12-02T18:00:00.000Z',
      status: 'SCHEDULED',
      isPaid: true,
      ticketPrice: 8000,
      currency: 'UGX',
      viewerCount: 0,
      entitlement: EVENT_LOCKED,
    },
  ],
  youtubeLiveEvents: [
    {
      id: 'demo-yt-live-1',
      channelId: 'demo-channel-primary',
      youtubeVideoId: 'jfKfPfyJRdk',
      title: 'KASUKU TV Live: Evening Culture & Cinema Desk',
      thumbnailUrl: './src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
      status: 'LIVE',
      scheduledStart: '2026-12-01T17:00:00.000Z',
      viewerCount: 1840,
      availability: 'AVAILABLE',
      channelName: 'KASUKU TV Flagship',
      channelTier: 'PRIMARY',
      entitlement: FREE_ENTITLEMENT,
    },
    {
      id: 'demo-yt-live-2',
      channelId: 'demo-channel-b',
      youtubeVideoId: '5qap5aO4i9A',
      title: 'Nairobi Soundstage Live: Late Night Vinyl Set',
      thumbnailUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
      status: 'SCHEDULED',
      scheduledStart: '2026-12-01T21:00:00.000Z',
      viewerCount: 0,
      availability: 'AVAILABLE',
      channelName: 'Channel B: Nairobi Soundstage',
      channelTier: 'PARTNER',
      entitlement: CHANNEL_B_LOCKED,
    },
  ],
  plans: DEMO_PLANS,
  hydratedPlans: DEMO_PLANS,
  ads: {
    homePromo: {
      id: 'demo-ad-home',
      campaignId: 'demo-campaign-1',
      title: 'Stream 1080p HD on EastLink 5G Bundles',
      description: 'Activate 10GB Weekend Cinema Pass via MTN MoMo or Airtel Money.',
      placement: 'HOME_PROMO',
      mediaType: 'IMAGE',
      mediaUrl: './src/assets/images/live_concert_stage_1796110117747.jpg',
      destinationUrl: '#demo-promo',
      durationSeconds: 10,
      isActive: true,
      impressionsCount: 4120,
      clicksCount: 318,
    },
    catalogDivider: null,
    subscriptionPromo: null,
  },
};

export interface DemoPlaybackResult {
  authorized: boolean;
  sourceType?: string;
  title?: string;
  posterUrl?: string;
  embedUrl?: string;
  quality?: string;
  availableResolutions?: string[];
  durationSeconds?: number;
  channelName?: string;
  channelTier?: string;
  prerollAd: null;
  entitlement?: EntitlementInfo;
  message?: string;
}

export function resolveDemoPlayback(
  target: PlaybackTarget,
  quality: string,
  catalog: CatalogResponse = DEMO_CATALOG
): DemoPlaybackResult {
  if (target.mediaType === 'MOVIE') {
    const movie = catalog.movies.find((m) => m.id === target.mediaId);
    if (!movie) {
      return { authorized: false, prerollAd: null, message: 'Movie not found in demo catalog.' };
    }
    if (!movie.entitlement.allowed) {
      return { authorized: false, prerollAd: null, entitlement: movie.entitlement };
    }
    return {
      authorized: true,
      sourceType: 'KASUKU_MOVIE',
      title: movie.title,
      posterUrl: movie.backdropUrl,
      quality,
      availableResolutions: movie.resolutions,
      durationSeconds: movie.durationSeconds,
      prerollAd: null,
      entitlement: movie.entitlement,
    };
  }

  if (target.mediaType === 'EPISODE') {
    for (const s of catalog.series) {
      for (const sn of s.seasons) {
        const ep = sn.episodes.find((e) => e.id === target.mediaId);
        if (ep) {
          if (!s.entitlement.allowed) {
            return { authorized: false, prerollAd: null, entitlement: s.entitlement };
          }
          return {
            authorized: true,
            sourceType: 'KASUKU_EPISODE',
            title: `${s.title} — ${ep.title}`,
            posterUrl: ep.thumbnailUrl,
            quality,
            availableResolutions: ep.resolutions,
            durationSeconds: ep.durationSeconds,
            prerollAd: null,
            entitlement: s.entitlement,
          };
        }
      }
    }
    return { authorized: false, prerollAd: null, message: 'Episode not found in demo catalog.' };
  }

  if (target.mediaType === 'LIVE_EVENT') {
    const ev = catalog.liveEvents.find((e) => e.id === target.mediaId);
    if (!ev) {
      return { authorized: false, prerollAd: null, message: 'Live event not found.' };
    }
    if (!ev.entitlement.allowed) {
      return { authorized: false, prerollAd: null, entitlement: ev.entitlement };
    }
    return {
      authorized: true,
      sourceType: 'KASUKU_LIVE',
      title: ev.title,
      posterUrl: ev.thumbnailUrl,
      quality,
      availableResolutions: ['360p', '480p', '720p', '1080p'],
      prerollAd: null,
      entitlement: ev.entitlement,
    };
  }

  if (target.mediaType === 'YOUTUBE_LIVE') {
    const yl = catalog.youtubeLiveEvents.find((y) => y.id === target.mediaId);
    if (!yl) {
      return { authorized: false, prerollAd: null, message: 'YouTube live stream not found.' };
    }
    if (yl.entitlement && !yl.entitlement.allowed) {
      return { authorized: false, prerollAd: null, entitlement: yl.entitlement };
    }
    return {
      authorized: true,
      sourceType: 'YOUTUBE_LIVE',
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yl.youtubeVideoId)}?rel=0&modestbranding=1`,
      title: yl.title,
      channelName: yl.channelName,
      channelTier: yl.channelTier,
      prerollAd: null,
      entitlement: yl.entitlement,
    };
  }

  const allChannels = [
    ...(catalog.primaryChannel ? [catalog.primaryChannel] : []),
    ...catalog.partnerChannels,
  ];
  for (const ch of allChannels) {
    const video = ch.videos.find((v) => v.id === target.mediaId);
    if (video) {
      if (!ch.entitlement.allowed) {
        return { authorized: false, prerollAd: null, entitlement: ch.entitlement };
      }
      return {
        authorized: true,
        sourceType: 'YOUTUBE_VIDEO',
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.youtubeVideoId)}?rel=0&modestbranding=1`,
        title: video.title,
        channelName: ch.name,
        channelTier: ch.channelTier,
        prerollAd: null,
        entitlement: ch.entitlement,
      };
    }
  }

  return { authorized: false, prerollAd: null, message: 'Stream not found in demo catalog.' };
}
