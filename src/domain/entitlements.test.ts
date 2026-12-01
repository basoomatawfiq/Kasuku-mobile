import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveChannelAccess,
  resolveLiveEventAccess,
  resolveMovieOrSeriesAccess,
  type PlanRecord,
  type UserSubscriptionRecord,
} from './entitlements.ts';

const now = new Date('2026-12-01T12:00:00Z');
const future = new Date('2026-12-31T12:00:00Z');
const past = new Date('2026-11-01T12:00:00Z');

const plans: PlanRecord[] = [
  {
    id: 'plan-basic',
    name: 'KASUKU Basic',
    planType: 'PACKAGE',
    price: 0,
    currency: 'UGX',
    includesMovies: false,
    includesSeries: false,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: [],
    maxQuality: '480p',
    isActive: true,
  },
  {
    id: 'plan-premium',
    name: 'KASUKU Premium',
    planType: 'PACKAGE',
    price: 25000,
    currency: 'UGX',
    includesMovies: true,
    includesSeries: true,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: [],
    maxQuality: '1080p',
    isActive: true,
  },
  {
    id: 'plan-channel-a',
    name: 'Channel A Pass',
    planType: 'CHANNEL',
    price: 12000,
    currency: 'UGX',
    targetChannelId: 'ch-a',
    includesMovies: false,
    includesSeries: false,
    includesLiveEvents: false,
    includesAllChannels: false,
    includedChannelIds: [],
    maxQuality: '1080p',
    isActive: true,
  },
  {
    id: 'plan-complete',
    name: 'KASUKU Complete',
    planType: 'PACKAGE',
    price: 45000,
    currency: 'UGX',
    includesMovies: true,
    includesSeries: true,
    includesLiveEvents: true,
    includesAllChannels: true,
    includedChannelIds: [],
    maxQuality: '1080p',
    isActive: true,
  },
];

test('subscribing to Channel A grants access to Channel A but denies Channel B', () => {
  const subs: UserSubscriptionRecord[] = [
    {
      id: 'sub-1',
      planId: 'plan-channel-a',
      channelId: 'ch-a',
      status: 'ACTIVE',
      startsAt: past,
      expiresAt: future,
    },
  ];

  const chAResult = resolveChannelAccess({
    channel: {
      id: 'ch-a',
      name: 'Channel A',
      channelTier: 'PARTNER',
      approvalStatus: 'APPROVED',
      isVisible: true,
      isFree: false,
    },
    userSubscriptions: subs,
    allPlans: plans,
    now,
  });

  const chBResult = resolveChannelAccess({
    channel: {
      id: 'ch-b',
      name: 'Channel B',
      channelTier: 'PARTNER',
      approvalStatus: 'APPROVED',
      isVisible: true,
      isFree: false,
    },
    userSubscriptions: subs,
    allPlans: plans,
    now,
  });

  assert.equal(chAResult.allowed, true);
  assert.equal(chBResult.allowed, false);
  assert.equal(chBResult.reasonCode, 'SUBSCRIPTION_REQUIRED');
});

test('KASUKU Complete unlocks all approved partner channels', () => {
  const subs: UserSubscriptionRecord[] = [
    {
      id: 'sub-comp',
      planId: 'plan-complete',
      status: 'ACTIVE',
      startsAt: past,
      expiresAt: future,
    },
  ];

  const res = resolveChannelAccess({
    channel: {
      id: 'ch-b',
      name: 'Channel B',
      channelTier: 'PARTNER',
      approvalStatus: 'APPROVED',
      isVisible: true,
      isFree: false,
    },
    userSubscriptions: subs,
    allPlans: plans,
    now,
  });

  assert.equal(res.allowed, true);
  assert.equal(res.reasonCode, 'AUTHORIZED_SUBSCRIPTION');
});

test('suspended or pending partner channel is denied even for Complete subscribers', () => {
  const subs: UserSubscriptionRecord[] = [
    {
      id: 'sub-comp',
      planId: 'plan-complete',
      status: 'ACTIVE',
      startsAt: past,
      expiresAt: future,
    },
  ];

  const suspended = resolveChannelAccess({
    channel: {
      id: 'ch-c',
      name: 'Channel C',
      channelTier: 'PARTNER',
      approvalStatus: 'SUSPENDED',
      isVisible: true,
      isFree: false,
    },
    userSubscriptions: subs,
    allPlans: plans,
    now,
  });

  assert.equal(suspended.allowed, false);
  assert.equal(suspended.reasonCode, 'CHANNEL_NOT_APPROVED');
});

test('expired subscriptions are denied for premium movies', () => {
  const expiredSubs: UserSubscriptionRecord[] = [
    {
      id: 'sub-exp',
      planId: 'plan-premium',
      status: 'ACTIVE',
      startsAt: new Date('2026-10-01T00:00:00Z'),
      expiresAt: past,
    },
  ];

  const result = resolveMovieOrSeriesAccess({
    mediaKind: 'MOVIE',
    accessType: 'PACKAGE',
    userSubscriptions: expiredSubs,
    allPlans: plans,
    now,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reasonCode, 'SUBSCRIPTION_EXPIRED');
});

test('expired content license denies access even with active Complete subscription', () => {
  const subs: UserSubscriptionRecord[] = [
    {
      id: 'sub-comp',
      planId: 'plan-complete',
      status: 'ACTIVE',
      startsAt: past,
      expiresAt: future,
    },
  ];

  const result = resolveMovieOrSeriesAccess({
    mediaKind: 'MOVIE',
    accessType: 'PACKAGE',
    license: {
      id: 'lic-1',
      status: 'EXPIRED',
      distributionAllowed: true,
      monetizationAllowed: true,
      licenseStart: new Date('2025-01-01T00:00:00Z'),
      licenseExpiry: past,
    },
    userSubscriptions: subs,
    allPlans: plans,
    now,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reasonCode, 'LICENSE_EXPIRED');
});

test('paid live event allows free events and gates paid events properly', () => {
  const freeEvent = resolveLiveEventAccess({
    event: { id: 'ev-1', title: 'Townhall', isPaid: false },
    userSubscriptions: [],
    allPlans: plans,
    now,
  });
  assert.equal(freeEvent.allowed, true);

  const paidDenied = resolveLiveEventAccess({
    event: { id: 'ev-2', title: 'Championship', isPaid: true },
    userSubscriptions: [],
    allPlans: plans,
    now,
  });
  assert.equal(paidDenied.allowed, false);
});
