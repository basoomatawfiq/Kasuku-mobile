import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTENT_MANAGER',
  'FINANCE_MANAGER',
  'SUPPORT',
  'USER',
]);

export const accountStatusEnum = pgEnum('account_status', [
  'ACTIVE',
  'SUSPENDED',
  'DELETED',
]);

export const channelTierEnum = pgEnum('channel_tier', [
  'PRIMARY',
  'PARTNER',
]);

export const channelApprovalEnum = pgEnum('channel_approval', [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
]);

export const videoAvailabilityEnum = pgEnum('video_availability', [
  'AVAILABLE',
  'PRIVATE',
  'DELETED',
  'UNAVAILABLE',
]);

export const processingStatusEnum = pgEnum('processing_status', [
  'UPLOADED',
  'PROCESSING',
  'READY',
  'FAILED',
  'ARCHIVED',
]);

export const accessTypeEnum = pgEnum('access_type', [
  'FREE',
  'PACKAGE',
  'CHANNEL',
  'EVENT',
]);

export const planTypeEnum = pgEnum('plan_type', [
  'PACKAGE',
  'CHANNEL',
  'EVENT',
]);

export const billingPeriodEnum = pgEnum('billing_period', [
  'MONTHLY',
  'ANNUAL',
  'ONE_TIME',
]);

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'ACTIVE',
  'CANCELLED',
  'EXPIRED',
  'PAST_DUE',
]);

export const paymentProviderEnum = pgEnum('payment_provider', [
  'MTN_MOMO',
  'AIRTEL_MONEY',
  'MPESA',
  'CARD',
  'BANK',
  'GOOGLE_PLAY',
  'APPLE_IAP',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'PENDING',
  'VERIFIED',
  'FAILED',
  'REFUNDED',
]);

export const adPlacementEnum = pgEnum('ad_placement', [
  'HERO_BANNER',
  'HOME_PROMO',
  'MOVIE_SERIES_PROMO',
  'CATALOG_DIVIDER',
  'PREROLL',
  'MIDROLL',
  'POSTROLL',
  'SPONSORED_CHANNEL',
  'LIVE_BANNER',
  'SUBSCRIPTION_PROMO',
]);

export const campaignStatusEnum = pgEnum('campaign_status', [
  'ACTIVE',
  'PAUSED',
  'EXPIRED',
  'DRAFT',
]);

export const ownershipTypeEnum = pgEnum('ownership_type', [
  'OWNED',
  'LICENSED',
  'YOUTUBE_AUTHORIZED',
]);

export const licenseStatusEnum = pgEnum('license_status', [
  'ACTIVE',
  'EXPIRING_SOON',
  'EXPIRED',
  'REVOKED',
]);

export const liveStatusEnum = pgEnum('live_status', [
  'SCHEDULED',
  'LIVE',
  'ENDED',
  'CANCELLED',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    role: userRoleEnum('role').notNull().default('USER'),
    status: accountStatusEnum('status').notNull().default('ACTIVE'),
    preferredCurrency: text('preferred_currency').notNull().default('UGX'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email), index('users_role_idx').on(table.role)]
);

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  avatarColor: text('avatar_color').notNull().default('#D99B26'),
  isKids: boolean('is_kids').notNull().default(false),
  language: text('language').notNull().default('en'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const devices = pgTable('devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  deviceName: text('device_name').notNull(),
  platform: text('platform').notNull(),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
});

export const licenses = pgTable('licenses', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  rightsOwner: text('rights_owner').notNull(),
  ownershipType: ownershipTypeEnum('ownership_type').notNull().default('LICENSED'),
  territory: text('territory').notNull().default('East Africa & Global Diaspora'),
  licenseStart: timestamp('license_start').notNull(),
  licenseExpiry: timestamp('license_expiry').notNull(),
  distributionAllowed: boolean('distribution_allowed').notNull().default(true),
  monetizationAllowed: boolean('monetization_allowed').notNull().default(true),
  status: licenseStatusEnum('status').notNull().default('ACTIVE'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const genres = pgTable('genres', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
});

export const movies = pgTable(
  'movies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    posterUrl: text('poster_url').notNull(),
    backdropUrl: text('backdrop_url').notNull(),
    trailerUrl: text('trailer_url'),
    streamUrl: text('stream_url').notNull(),
    genre: text('genre').notNull(),
    castList: text('cast_list').notNull(),
    director: text('director').notNull(),
    releaseYear: integer('release_year').notNull(),
    language: text('language').notNull().default('English / Luganda'),
    country: text('country').notNull().default('Uganda'),
    ageRating: text('age_rating').notNull().default('PG-13'),
    durationSeconds: integer('duration_seconds').notNull(),
    processingStatus: processingStatusEnum('processing_status').notNull().default('READY'),
    resolutions: jsonb('resolutions').$type<string[]>().notNull().default(['360p', '480p', '720p', '1080p']),
    accessType: accessTypeEnum('access_type').notNull().default('PACKAGE'),
    isFeatured: boolean('is_featured').notNull().default(false),
    isPopular: boolean('is_popular').notNull().default(false),
    isNewRelease: boolean('is_new_release').notNull().default(false),
    licenseId: uuid('license_id').references(() => licenses.id),
    viewCount: integer('view_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('movies_featured_idx').on(table.isFeatured)]
);

export const series = pgTable('series', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  posterUrl: text('poster_url').notNull(),
  backdropUrl: text('backdrop_url').notNull(),
  genre: text('genre').notNull(),
  castList: text('cast_list').notNull(),
  releaseYear: integer('release_year').notNull(),
  language: text('language').notNull().default('English / Swahili'),
  country: text('country').notNull().default('Kenya'),
  ageRating: text('age_rating').notNull().default('TV-14'),
  accessType: accessTypeEnum('access_type').notNull().default('PACKAGE'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isPopular: boolean('is_popular').notNull().default(false),
  licenseId: uuid('license_id').references(() => licenses.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  deletedAt: timestamp('deleted_at'),
});

export const seasons = pgTable('seasons', {
  id: uuid('id').defaultRandom().primaryKey(),
  seriesId: uuid('series_id')
    .references(() => series.id, { onDelete: 'cascade' })
    .notNull(),
  seasonNumber: integer('season_number').notNull(),
  title: text('title').notNull(),
  releaseYear: integer('release_year').notNull(),
  description: text('description').notNull(),
});

export const episodes = pgTable('episodes', {
  id: uuid('id').defaultRandom().primaryKey(),
  seriesId: uuid('series_id')
    .references(() => series.id, { onDelete: 'cascade' })
    .notNull(),
  seasonId: uuid('season_id')
    .references(() => seasons.id, { onDelete: 'cascade' })
    .notNull(),
  episodeNumber: integer('episode_number').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  streamUrl: text('stream_url').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  processingStatus: processingStatusEnum('processing_status').notNull().default('READY'),
  resolutions: jsonb('resolutions').$type<string[]>().notNull().default(['360p', '480p', '720p', '1080p']),
  releaseDate: timestamp('release_date').defaultNow().notNull(),
  viewCount: integer('view_count').notNull().default(0),
});

export const youtubeChannels = pgTable(
  'youtube_channels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    youtubeChannelId: text('youtube_channel_id').notNull().unique(),
    channelTier: channelTierEnum('channel_tier').notNull().default('PARTNER'),
    name: text('name').notNull(),
    handle: text('handle').notNull(),
    logoUrl: text('logo_url').notNull(),
    bannerUrl: text('banner_url').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    ownerName: text('owner_name').notNull(),
    ownerEmail: text('owner_email').notNull(),
    channelUrl: text('channel_url').notNull(),
    approvalStatus: channelApprovalEnum('approval_status').notNull().default('PENDING'),
    isFeatured: boolean('is_featured').notNull().default(false),
    isVisible: boolean('is_visible').notNull().default(true),
    isFree: boolean('is_free').notNull().default(false),
    standalonePrice: integer('standalone_price').notNull().default(0),
    currency: text('currency').notNull().default('UGX'),
    billingPeriod: billingPeriodEnum('billing_period').notNull().default('MONTHLY'),
    revenueSharePercent: integer('revenue_share_percent').notNull().default(70),
    subscriberCount: integer('subscriber_count').notNull().default(0),
    lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('yt_channels_tier_idx').on(table.channelTier),
    index('yt_channels_approval_idx').on(table.approvalStatus),
  ]
);

export const youtubeVideos = pgTable('youtube_videos', {
  id: uuid('id').defaultRandom().primaryKey(),
  channelId: uuid('channel_id')
    .references(() => youtubeChannels.id, { onDelete: 'cascade' })
    .notNull(),
  youtubeVideoId: text('youtube_video_id').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  category: text('category').notNull(),
  durationText: text('duration_text').notNull(),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  isFeatured: boolean('is_featured').notNull().default(false),
  isPremium: boolean('is_premium').notNull().default(false),
  availability: videoAvailabilityEnum('availability').notNull().default('AVAILABLE'),
  viewCount: integer('view_count').notNull().default(0),
});

export const youtubeLiveEvents = pgTable('youtube_live_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  channelId: uuid('channel_id')
    .references(() => youtubeChannels.id, { onDelete: 'cascade' })
    .notNull(),
  youtubeVideoId: text('youtube_video_id').notNull().unique(),
  title: text('title').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  status: liveStatusEnum('status').notNull().default('LIVE'),
  scheduledStart: timestamp('scheduled_start').defaultNow().notNull(),
  viewerCount: integer('viewer_count').notNull().default(0),
  availability: videoAvailabilityEnum('availability').notNull().default('AVAILABLE'),
});

export const liveEvents = pgTable('live_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  ingestEndpoint: text('ingest_endpoint').notNull(),
  hlsPlaybackUrl: text('hls_playback_url').notNull(),
  scheduledStart: timestamp('scheduled_start').notNull(),
  scheduledEnd: timestamp('scheduled_end').notNull(),
  status: liveStatusEnum('status').notNull().default('SCHEDULED'),
  isPaid: boolean('is_paid').notNull().default(false),
  ticketPrice: integer('ticket_price').notNull().default(0),
  currency: text('currency').notNull().default('UGX'),
  viewerCount: integer('viewer_count').notNull().default(0),
  archiveRecording: boolean('archive_recording').notNull().default(true),
  licenseId: uuid('license_id').references(() => licenses.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const eventReminders = pgTable(
  'event_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    liveEventId: uuid('live_event_id')
      .references(() => liveEvents.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('event_reminders_unique_idx').on(table.userId, table.liveEventId)]
);

export const subscriptionPlans = pgTable('subscription_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  planType: planTypeEnum('plan_type').notNull().default('PACKAGE'),
  price: integer('price').notNull(),
  promoPrice: integer('promo_price'),
  currency: text('currency').notNull().default('UGX'),
  billingPeriod: billingPeriodEnum('billing_period').notNull().default('MONTHLY'),
  durationDays: integer('duration_days').notNull().default(30),
  maxProfiles: integer('max_profiles').notNull().default(2),
  maxQuality: text('max_quality').notNull().default('1080p'),
  freeTrialDays: integer('free_trial_days').notNull().default(0),
  targetChannelId: uuid('target_channel_id').references(() => youtubeChannels.id, { onDelete: 'set null' }),
  targetEventId: uuid('target_event_id').references(() => liveEvents.id, { onDelete: 'set null' }),
  includesMovies: boolean('includes_movies').notNull().default(false),
  includesSeries: boolean('includes_series').notNull().default(false),
  includesLiveEvents: boolean('includes_live_events').notNull().default(false),
  includesAllChannels: boolean('includes_all_channels').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const planChannelInclusions = pgTable(
  'plan_channel_inclusions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    planId: uuid('plan_id')
      .references(() => subscriptionPlans.id, { onDelete: 'cascade' })
      .notNull(),
    channelId: uuid('channel_id')
      .references(() => youtubeChannels.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('plan_channel_unique_idx').on(table.planId, table.channelId)]
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planId: uuid('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    channelId: uuid('channel_id').references(() => youtubeChannels.id),
    liveEventId: uuid('live_event_id').references(() => liveEvents.id),
    status: subscriptionStatusEnum('status').notNull().default('ACTIVE'),
    startsAt: timestamp('starts_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    autoRenew: boolean('auto_renew').notNull().default(true),
    cancelledAt: timestamp('cancelled_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_idx').on(table.userId)]
);

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: uuid('plan_id')
    .references(() => subscriptionPlans.id)
    .notNull(),
  provider: paymentProviderEnum('provider').notNull(),
  amount: integer('amount').notNull(),
  currency: text('currency').notNull().default('UGX'),
  status: paymentStatusEnum('status').notNull().default('PENDING'),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  providerRef: text('provider_ref').notNull(),
  accountHint: text('account_hint'),
  webhookVerified: boolean('webhook_verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentTransactions = pgTable('payment_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  paymentId: uuid('payment_id')
    .references(() => payments.id, { onDelete: 'cascade' })
    .notNull(),
  eventType: text('event_type').notNull(),
  payloadJson: jsonb('payload_json').notNull(),
  signatureVerified: boolean('signature_verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const watchHistory = pgTable(
  'watch_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    mediaType: text('media_type').notNull(),
    mediaId: text('media_id').notNull(),
    title: text('title').notNull(),
    thumbnailUrl: text('thumbnail_url').notNull(),
    positionSeconds: integer('position_seconds').notNull().default(0),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watch_history_user_media_idx').on(table.userId, table.mediaType, table.mediaId)]
);

export const watchlists = pgTable(
  'watchlists',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mediaType: text('media_type').notNull(),
    mediaId: text('media_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watchlists_user_media_idx').on(table.userId, table.mediaType, table.mediaId)]
);

export const ratings = pgTable('ratings', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  mediaType: text('media_type').notNull(),
  mediaId: text('media_id').notNull(),
  score: integer('score').notNull(),
  review: text('review'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adCampaigns = pgTable('ad_campaigns', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  advertiserName: text('advertiser_name').notNull(),
  description: text('description').notNull(),
  startsAt: timestamp('starts_at').notNull(),
  endsAt: timestamp('ends_at').notNull(),
  budgetAmount: integer('budget_amount').notNull().default(0),
  currency: text('currency').notNull().default('UGX'),
  frequencyCapPerUser: integer('frequency_cap_per_user').notNull().default(5),
  status: campaignStatusEnum('status').notNull().default('ACTIVE'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const advertisements = pgTable('advertisements', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id')
    .references(() => adCampaigns.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  placement: adPlacementEnum('placement').notNull(),
  mediaType: text('media_type').notNull().default('IMAGE'),
  mediaUrl: text('media_url').notNull(),
  destinationUrl: text('destination_url').notNull(),
  durationSeconds: integer('duration_seconds').notNull().default(10),
  isActive: boolean('is_active').notNull().default(true),
  impressionsCount: integer('impressions_count').notNull().default(0),
  clicksCount: integer('clicks_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adEvents = pgTable('ad_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  adId: uuid('ad_id')
    .references(() => advertisements.id, { onDelete: 'cascade' })
    .notNull(),
  campaignId: uuid('campaign_id')
    .references(() => adCampaigns.id, { onDelete: 'cascade' })
    .notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  placement: text('placement').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull().default('PLATFORM'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: text('key').notNull().unique(),
  valueJson: jsonb('value_json').notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  detailsJson: jsonb('details_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  profiles: many(profiles),
  subscriptions: many(subscriptions),
  payments: many(payments),
}));

export const seriesRelations = relations(series, ({ many, one }) => ({
  seasons: many(seasons),
  episodes: many(episodes),
  license: one(licenses, { fields: [series.licenseId], references: [licenses.id] }),
}));

export const seasonsRelations = relations(seasons, ({ one, many }) => ({
  series: one(series, { fields: [seasons.seriesId], references: [series.id] }),
  episodes: many(episodes),
}));

export const episodesRelations = relations(episodes, ({ one }) => ({
  series: one(series, { fields: [episodes.seriesId], references: [series.id] }),
  season: one(seasons, { fields: [episodes.seasonId], references: [seasons.id] }),
}));

export const youtubeChannelsRelations = relations(youtubeChannels, ({ many }) => ({
  videos: many(youtubeVideos),
  liveEvents: many(youtubeLiveEvents),
  planInclusions: many(planChannelInclusions),
}));

export const subscriptionPlansRelations = relations(subscriptionPlans, ({ many }) => ({
  channelInclusions: many(planChannelInclusions),
}));

export const planChannelInclusionsRelations = relations(planChannelInclusions, ({ one }) => ({
  plan: one(subscriptionPlans, { fields: [planChannelInclusions.planId], references: [subscriptionPlans.id] }),
  channel: one(youtubeChannels, { fields: [planChannelInclusions.channelId], references: [youtubeChannels.id] }),
}));

export const adCampaignsRelations = relations(adCampaigns, ({ many }) => ({
  advertisements: many(advertisements),
}));
