export type AdPlacement =
  | 'HERO_BANNER'
  | 'HOME_PROMO'
  | 'MOVIE_SERIES_PROMO'
  | 'CATALOG_DIVIDER'
  | 'PREROLL'
  | 'MIDROLL'
  | 'POSTROLL'
  | 'SPONSORED_CHANNEL'
  | 'LIVE_BANNER'
  | 'SUBSCRIPTION_PROMO';

export interface AdCampaignCandidate {
  id: string;
  name: string;
  advertiserName: string;
  startsAt: Date;
  endsAt: Date;
  frequencyCapPerUser: number;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'DRAFT';
}

export interface AdCreativeCandidate {
  id: string;
  campaignId: string;
  title: string;
  description: string;
  placement: AdPlacement;
  mediaType: 'IMAGE' | 'VIDEO';
  mediaUrl: string;
  destinationUrl: string;
  durationSeconds: number;
  isActive: boolean;
  impressionsCount: number;
  clicksCount: number;
}

export function isPlaybackMonetizableByKasuku(
  sourceType: 'KASUKU_MOVIE' | 'KASUKU_EPISODE' | 'KASUKU_LIVE' | 'YOUTUBE_VIDEO' | 'YOUTUBE_LIVE',
  monetizationAllowed: boolean
): boolean {
  if (sourceType === 'YOUTUBE_VIDEO' || sourceType === 'YOUTUBE_LIVE') {
    // YouTube policy compliance: never inject or overlay KASUKU ads on YouTube streams
    return false;
  }
  return monetizationAllowed;
}

export function selectEligibleAds(params: {
  placement: AdPlacement;
  campaigns: AdCampaignCandidate[];
  creatives: AdCreativeCandidate[];
  userImpressionsByCampaign: Record<string, number>;
  isVideoPlayback?: boolean;
  sourceType?: 'KASUKU_MOVIE' | 'KASUKU_EPISODE' | 'KASUKU_LIVE' | 'YOUTUBE_VIDEO' | 'YOUTUBE_LIVE';
  monetizationAllowed?: boolean;
  now?: Date;
}): AdCreativeCandidate[] {
  const now = params.now ?? new Date();

  if (
    params.isVideoPlayback &&
    params.sourceType &&
    !isPlaybackMonetizableByKasuku(params.sourceType, Boolean(params.monetizationAllowed))
  ) {
    return [];
  }

  const activeCampaignMap = new Map<string, AdCampaignCandidate>();
  for (const c of params.campaigns) {
    if (c.status !== 'ACTIVE') continue;
    if (now < c.startsAt || now > c.endsAt) continue;
    const seen = params.userImpressionsByCampaign[c.id] ?? 0;
    if (seen >= c.frequencyCapPerUser) continue;
    activeCampaignMap.set(c.id, c);
  }

  return params.creatives.filter(
    (ad) => ad.isActive && ad.placement === params.placement && activeCampaignMap.has(ad.campaignId)
  );
}

export function computeCtrPercent(impressions: number, clicks: number): number {
  if (impressions <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}
