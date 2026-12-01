export type AccessType = 'FREE' | 'PACKAGE' | 'CHANNEL' | 'EVENT';
export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE';
export type LicenseStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'REVOKED';
export type ChannelTier = 'PRIMARY' | 'PARTNER';
export type ChannelApproval = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface LicenseRecord {
  id: string;
  status: LicenseStatus;
  distributionAllowed: boolean;
  monetizationAllowed: boolean;
  licenseStart: Date;
  licenseExpiry: Date;
}

export interface PlanRecord {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  planType: 'PACKAGE' | 'CHANNEL' | 'EVENT';
  price: number;
  promoPrice?: number | null;
  currency: string;
  billingPeriod?: 'MONTHLY' | 'ANNUAL' | 'ONE_TIME';
  durationDays?: number;
  maxProfiles?: number;
  freeTrialDays?: number;
  targetChannelId?: string | null;
  targetEventId?: string | null;
  includesMovies: boolean;
  includesSeries: boolean;
  includesLiveEvents: boolean;
  includesAllChannels: boolean;
  includedChannelIds: string[];
  maxQuality: string;
  isActive: boolean;
}

export interface UserSubscriptionRecord {
  id: string;
  planId: string;
  channelId?: string | null;
  liveEventId?: string | null;
  status: SubscriptionStatus;
  startsAt: Date;
  expiresAt: Date;
}

export interface EntitlementResult {
  allowed: boolean;
  reasonCode:
    | 'AUTHORIZED_FREE'
    | 'AUTHORIZED_SUBSCRIPTION'
    | 'AUTHORIZED_PRIMARY_CHANNEL'
    | 'LICENSE_EXPIRED'
    | 'LICENSE_REVOKED'
    | 'CHANNEL_NOT_APPROVED'
    | 'CHANNEL_HIDDEN'
    | 'SUBSCRIPTION_REQUIRED'
    | 'SUBSCRIPTION_EXPIRED';
  message: string;
  qualifyingPlans: PlanRecord[];
}

export function isLicenseValid(license: LicenseRecord | null | undefined, now = new Date()): { valid: boolean; reason?: 'LICENSE_EXPIRED' | 'LICENSE_REVOKED' } {
  if (!license) return { valid: true };
  if (!license.distributionAllowed || license.status === 'REVOKED') {
    return { valid: false, reason: 'LICENSE_REVOKED' };
  }
  if (license.status === 'EXPIRED' || now < license.licenseStart || now > license.licenseExpiry) {
    return { valid: false, reason: 'LICENSE_EXPIRED' };
  }
  return { valid: true };
}

export function getActiveSubscriptions(
  subs: UserSubscriptionRecord[],
  now = new Date()
): { active: UserSubscriptionRecord[]; hasExpiredOnly: boolean } {
  const active = subs.filter(
    (s) => s.status === 'ACTIVE' && s.startsAt <= now && s.expiresAt > now
  );
  const hasExpiredOnly = active.length === 0 && subs.length > 0;
  return { active, hasExpiredOnly };
}

export function resolveMovieOrSeriesAccess(params: {
  mediaKind: 'MOVIE' | 'SERIES';
  accessType: AccessType;
  license?: LicenseRecord | null;
  userSubscriptions: UserSubscriptionRecord[];
  allPlans: PlanRecord[];
  now?: Date;
}): EntitlementResult {
  const now = params.now ?? new Date();
  const licenseCheck = isLicenseValid(params.license, now);
  if (!licenseCheck.valid) {
    return {
      allowed: false,
      reasonCode: licenseCheck.reason!,
      message:
        licenseCheck.reason === 'LICENSE_EXPIRED'
          ? 'Distribution rights for this title have expired.'
          : 'This title is currently unavailable due to licensing restrictions.',
      qualifyingPlans: [],
    };
  }

  if (params.accessType === 'FREE') {
    return {
      allowed: true,
      reasonCode: 'AUTHORIZED_FREE',
      message: 'Included in free catalog access.',
      qualifyingPlans: [],
    };
  }

  const qualifyingPlans = params.allPlans.filter(
    (p) =>
      p.isActive &&
      p.planType === 'PACKAGE' &&
      (params.mediaKind === 'MOVIE' ? p.includesMovies : p.includesSeries)
  );
  const qualifyingPlanIds = new Set(qualifyingPlans.map((p) => p.id));

  const { active, hasExpiredOnly } = getActiveSubscriptions(params.userSubscriptions, now);
  const matching = active.find((s) => qualifyingPlanIds.has(s.planId));

  if (matching) {
    return {
      allowed: true,
      reasonCode: 'AUTHORIZED_SUBSCRIPTION',
      message: 'Unlocked via active package subscription.',
      qualifyingPlans,
    };
  }

  return {
    allowed: false,
    reasonCode: hasExpiredOnly ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_REQUIRED',
    message: hasExpiredOnly
      ? 'Your subscription has expired. Renew a qualifying package to resume streaming.'
      : `This ${params.mediaKind === 'MOVIE' ? 'movie' : 'series'} requires an active KASUKU package subscription.`,
    qualifyingPlans,
  };
}

export function resolveChannelAccess(params: {
  channel: {
    id: string;
    name: string;
    channelTier: ChannelTier;
    approvalStatus: ChannelApproval;
    isVisible: boolean;
    isFree: boolean;
  };
  userSubscriptions: UserSubscriptionRecord[];
  allPlans: PlanRecord[];
  now?: Date;
}): EntitlementResult {
  const now = params.now ?? new Date();
  const { channel } = params;

  if (!channel.isVisible) {
    return {
      allowed: false,
      reasonCode: 'CHANNEL_HIDDEN',
      message: 'This channel is currently hidden by platform administration.',
      qualifyingPlans: [],
    };
  }

  if (channel.channelTier === 'PARTNER' && channel.approvalStatus !== 'APPROVED') {
    return {
      allowed: false,
      reasonCode: 'CHANNEL_NOT_APPROVED',
      message: `${channel.name} is currently ${channel.approvalStatus.toLowerCase()} and unavailable for streaming.`,
      qualifyingPlans: [],
    };
  }

  if (channel.isFree) {
    return {
      allowed: true,
      reasonCode:
        channel.channelTier === 'PRIMARY'
          ? 'AUTHORIZED_PRIMARY_CHANNEL'
          : 'AUTHORIZED_FREE',
      message:
        channel.channelTier === 'PRIMARY'
          ? 'Flagship channel open to all viewers.'
          : 'Free partner channel.',
      qualifyingPlans: [],
    };
  }

  const qualifyingPlans = params.allPlans.filter(
    (p) =>
      p.isActive &&
      ((p.planType === 'CHANNEL' && p.targetChannelId === channel.id) ||
        (p.planType === 'PACKAGE' &&
          (p.includesAllChannels || p.includedChannelIds.includes(channel.id))))
  );
  const qualifyingPlanIds = new Set(qualifyingPlans.map((p) => p.id));

  const { active, hasExpiredOnly } = getActiveSubscriptions(params.userSubscriptions, now);
  const matching = active.find(
    (s) => s.channelId === channel.id || qualifyingPlanIds.has(s.planId)
  );

  if (matching) {
    return {
      allowed: true,
      reasonCode: 'AUTHORIZED_SUBSCRIPTION',
      message: `Access authorized for ${channel.name}.`,
      qualifyingPlans,
    };
  }

  return {
    allowed: false,
    reasonCode: hasExpiredOnly ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_REQUIRED',
    message: `Subscribe directly to ${channel.name} or upgrade to an included KASUKU package to watch premium streams from this channel.`,
    qualifyingPlans,
  };
}

export function resolveLiveEventAccess(params: {
  event: {
    id: string;
    title: string;
    isPaid: boolean;
  };
  license?: LicenseRecord | null;
  userSubscriptions: UserSubscriptionRecord[];
  allPlans: PlanRecord[];
  now?: Date;
}): EntitlementResult {
  const now = params.now ?? new Date();
  const licenseCheck = isLicenseValid(params.license, now);
  if (!licenseCheck.valid) {
    return {
      allowed: false,
      reasonCode: licenseCheck.reason!,
      message: 'Live broadcast rights have expired or been revoked.',
      qualifyingPlans: [],
    };
  }

  if (!params.event.isPaid) {
    return {
      allowed: true,
      reasonCode: 'AUTHORIZED_FREE',
      message: 'Free live broadcast.',
      qualifyingPlans: [],
    };
  }

  const qualifyingPlans = params.allPlans.filter(
    (p) =>
      p.isActive &&
      ((p.planType === 'EVENT' && p.targetEventId === params.event.id) ||
        (p.planType === 'PACKAGE' && p.includesLiveEvents))
  );
  const qualifyingPlanIds = new Set(qualifyingPlans.map((p) => p.id));

  const { active, hasExpiredOnly } = getActiveSubscriptions(params.userSubscriptions, now);
  const matching = active.find(
    (s) => s.liveEventId === params.event.id || qualifyingPlanIds.has(s.planId)
  );

  if (matching) {
    return {
      allowed: true,
      reasonCode: 'AUTHORIZED_SUBSCRIPTION',
      message: 'Live event pass active.',
      qualifyingPlans,
    };
  }

  return {
    allowed: false,
    reasonCode: hasExpiredOnly ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_REQUIRED',
    message: `Purchase an event pass for ${params.event.title} or an eligible package to watch live.`,
    qualifyingPlans,
  };
}
