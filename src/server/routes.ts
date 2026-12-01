import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, getDatabaseSource, isDatabaseConfigured, pool } from '../db/index.ts';
import { shouldAutoSeed } from '../domain/deployment.ts';
import {
  adCampaigns,
  adEvents,
  advertisements,
  auditLogs,
  episodes,
  eventReminders,
  licenses,
  liveEvents,
  movies,
  notifications,
  payments,
  paymentTransactions,
  planChannelInclusions,
  platformSettings,
  profiles,
  seasons,
  series,
  subscriptionPlans,
  subscriptions,
  users,
  watchHistory,
  watchlists,
  youtubeChannels,
  youtubeLiveEvents,
  youtubeVideos,
} from '../db/schema.ts';
import {
  computeCtrPercent,
  selectEligibleAds,
  type AdPlacement,
} from '../domain/advertising.ts';
import {
  resolveChannelAccess,
  resolveLiveEventAccess,
  resolveMovieOrSeriesAccess,
  type PlanRecord,
  type UserSubscriptionRecord,
} from '../domain/entitlements.ts';
import {
  signPlaybackToken,
  signWebhookPayload,
  verifyPlaybackToken,
  verifyWebhookSignature,
  type AdminRole,
} from '../domain/security.ts';
import {
  optionalAuth,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { seedDevelopmentCatalogIfEmpty } from './seed.ts';
import { buildOfficialYouTubeEmbedUrl, syncYouTubeChannelMetadata } from './youtube.ts';

const MEDIA_SIGNING_SECRET =
  process.env.MEDIA_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

let seedOncePromise: Promise<void> | null = null;
async function ensureSeeded() {
  if (!shouldAutoSeed(process.env)) {
    return;
  }
  if (!seedOncePromise) {
    seedOncePromise = seedDevelopmentCatalogIfEmpty().catch((err) => {
      seedOncePromise = null;
      throw err;
    });
  }
  await seedOncePromise;
}

async function getHydratedPlans(): Promise<PlanRecord[]> {
  const [plans, inclusions] = await Promise.all([
    db.select().from(subscriptionPlans),
    db.select().from(planChannelInclusions),
  ]);
  const map = new Map<string, string[]>();
  for (const inc of inclusions) {
    const arr = map.get(inc.planId) ?? [];
    arr.push(inc.channelId);
    map.set(inc.planId, arr);
  }
  return plans.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    planType: p.planType,
    price: p.price,
    promoPrice: p.promoPrice,
    currency: p.currency,
    billingPeriod: p.billingPeriod,
    durationDays: p.durationDays,
    maxProfiles: p.maxProfiles,
    freeTrialDays: p.freeTrialDays,
    targetChannelId: p.targetChannelId,
    targetEventId: p.targetEventId,
    includesMovies: p.includesMovies,
    includesSeries: p.includesSeries,
    includesLiveEvents: p.includesLiveEvents,
    includesAllChannels: p.includesAllChannels,
    includedChannelIds: map.get(p.id) ?? [],
    maxQuality: p.maxQuality,
    isActive: p.isActive,
  }));
}

async function getUserSubscriptions(userId?: string): Promise<UserSubscriptionRecord[]> {
  if (!userId) return [];
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  return rows.map((s) => ({
    id: s.id,
    planId: s.planId,
    channelId: s.channelId,
    liveEventId: s.liveEventId,
    status: s.status,
    startsAt: s.startsAt,
    expiresAt: s.expiresAt,
  }));
}

async function recordAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
}) {
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    detailsJson: params.details,
  });
}

export function registerApiRoutes(app: Express) {
  // Simple rate limiting map for sensitive endpoints
  const requestBuckets = new Map<string, { count: number; resetAt: number }>();
  app.use('/api', (req, res, next) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const bucket = requestBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      requestBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > 300) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please try again shortly.' });
    }
    return next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    const autoSeedEnabled = shouldAutoSeed(process.env);
    if (!isDatabaseConfigured() || !pool) {
      return res.status(503).json({
        status: 'degraded',
        service: 'KASUKU MOBILE API',
        database: 'unconfigured',
        code: 'DATABASE_NOT_CONFIGURED',
        tablesReady: false,
        autoSeedEnabled,
        timestamp: new Date().toISOString(),
      });
    }

    try {
      await pool.query('SELECT 1');
      const requiredTables = ['movies', 'subscription_plans', 'youtube_channels'];
      const tableCheck = await pool.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [requiredTables]
      );
      const present = new Set(tableCheck.rows.map((r) => r.table_name));
      const missingTables = requiredTables.filter((t) => !present.has(t));
      const tablesReady = missingTables.length === 0;

      return res.status(tablesReady ? 200 : 503).json({
        status: tablesReady ? 'ok' : 'degraded',
        service: 'KASUKU MOBILE API',
        database: 'connected',
        databaseSource: getDatabaseSource(),
        tablesReady,
        missingTables,
        autoSeedEnabled,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Health check database query failed:', error);
      return res.status(503).json({
        status: 'error',
        service: 'KASUKU MOBILE API',
        database: 'unreachable',
        code: 'DATABASE_ERROR',
        tablesReady: false,
        autoSeedEnabled,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Public Catalog & Storefront
  app.get('/api/catalog', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const [
        allMovies,
        allSeries,
        allSeasons,
        allEpisodes,
        allChannels,
        allYtVideos,
        allYtLives,
        allLiveEvents,
        allLicenses,
        allPlans,
        allAds,
        allCampaigns,
        hydratedPlans,
        userSubs,
      ] = await Promise.all([
        db.select().from(movies).where(isNull(movies.deletedAt)),
        db.select().from(series).where(isNull(series.deletedAt)),
        db.select().from(seasons),
        db.select().from(episodes),
        db.select().from(youtubeChannels),
        db.select().from(youtubeVideos),
        db.select().from(youtubeLiveEvents),
        db.select().from(liveEvents),
        db.select().from(licenses),
        db.select().from(subscriptionPlans),
        db.select().from(advertisements),
        db.select().from(adCampaigns),
        getHydratedPlans(),
        getUserSubscriptions(req.dbUser?.id),
      ]);

      const licenseMap = new Map(allLicenses.map((l) => [l.id, l]));

      const enrichedMovies = allMovies.map((m) => {
        const lic = m.licenseId ? licenseMap.get(m.licenseId) : undefined;
        const access = resolveMovieOrSeriesAccess({
          mediaKind: 'MOVIE',
          accessType: m.accessType,
          license: lic,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });
        return { ...m, entitlement: access, licenseStatus: lic?.status ?? 'ACTIVE' };
      });

      const enrichedSeries = allSeries.map((s) => {
        const lic = s.licenseId ? licenseMap.get(s.licenseId) : undefined;
        const access = resolveMovieOrSeriesAccess({
          mediaKind: 'SERIES',
          accessType: s.accessType,
          license: lic,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });
        const seriesSeasons = allSeasons
          .filter((sn) => sn.seriesId === s.id)
          .sort((a, b) => a.seasonNumber - b.seasonNumber)
          .map((sn) => ({
            ...sn,
            episodes: allEpisodes
              .filter((ep) => ep.seasonId === sn.id)
              .sort((a, b) => a.episodeNumber - b.episodeNumber),
          }));
        return { ...s, seasons: seriesSeasons, entitlement: access };
      });

      const visibleChannels = allChannels.filter(
        (c) => c.isVisible && (c.channelTier === 'PRIMARY' || c.approvalStatus === 'APPROVED')
      );

      const enrichedChannels = visibleChannels.map((ch) => {
        const entitlement = resolveChannelAccess({
          channel: ch,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });
        const videos = allYtVideos.filter((v) => v.channelId === ch.id);
        const lives = allYtLives.filter((l) => l.channelId === ch.id);
        return { ...ch, entitlement, videos, liveEvents: lives };
      });

      const enrichedLives = allLiveEvents.map((ev) => {
        const lic = ev.licenseId ? licenseMap.get(ev.licenseId) : undefined;
        const entitlement = resolveLiveEventAccess({
          event: ev,
          license: lic,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });
        return { ...ev, entitlement };
      });

      const activePromoAds = selectEligibleAds({
        placement: 'HOME_PROMO',
        campaigns: allCampaigns,
        creatives: allAds.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
        userImpressionsByCampaign: {},
      });

      const dividerAds = selectEligibleAds({
        placement: 'CATALOG_DIVIDER',
        campaigns: allCampaigns,
        creatives: allAds.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
        userImpressionsByCampaign: {},
      });

      const subPromoAds = selectEligibleAds({
        placement: 'SUBSCRIPTION_PROMO',
        campaigns: allCampaigns,
        creatives: allAds.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
        userImpressionsByCampaign: {},
      });

      res.json({
        primaryChannel: enrichedChannels.find((c) => c.channelTier === 'PRIMARY') ?? null,
        partnerChannels: enrichedChannels.filter((c) => c.channelTier === 'PARTNER'),
        movies: enrichedMovies,
        series: enrichedSeries,
        liveEvents: enrichedLives,
        youtubeLiveEvents: allYtLives.map((yl) => {
          const ch = enrichedChannels.find((c) => c.id === yl.channelId);
          return {
            ...yl,
            channelName: ch?.name ?? 'Channel',
            channelTier: ch?.channelTier ?? 'PARTNER',
            entitlement: ch?.entitlement ?? { allowed: false, reasonCode: 'CHANNEL_NOT_APPROVED', message: 'Channel unavailable', qualifyingPlans: [] },
          };
        }),
        plans: allPlans.filter((p) => p.isActive),
        hydratedPlans,
        ads: {
          homePromo: activePromoAds[0] ?? null,
          catalogDivider: dividerAds[0] ?? null,
          subscriptionPromo: subPromoAds[0] ?? null,
        },
      });
    } catch (error) {
      console.error('Failed to load catalog:', error);
      const isUnconfigured =
        error instanceof Error && error.message.includes('DATABASE_NOT_CONFIGURED');
      res.status(isUnconfigured ? 503 : 500).json({
        error: isUnconfigured
          ? 'Database connection is not configured.'
          : 'Unable to load catalog.',
      });
    }
  });

  app.get('/api/plans', async (_req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const hydrated = await getHydratedPlans();
      const fullRows = await db.select().from(subscriptionPlans);
      const fullMap = new Map(fullRows.map((r) => [r.id, r]));
      res.json(
        hydrated
          .filter((p) => p.isActive)
          .map((h) => ({ ...fullMap.get(h.id), includedChannelIds: h.includedChannelIds }))
      );
    } catch (error) {
      console.error('Failed to load plans:', error);
      res.status(500).json({ error: 'Failed to load subscription plans.' });
    }
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const q = String(req.query.q ?? '').trim();
      if (!q) return res.json({ movies: [], series: [], channels: [], liveEvents: [] });
      const pattern = `%${q}%`;

      const [matchedMovies, matchedSeries, matchedChannels, matchedLives] = await Promise.all([
        db
          .select()
          .from(movies)
          .where(and(isNull(movies.deletedAt), or(ilike(movies.title, pattern), ilike(movies.genre, pattern)))),
        db
          .select()
          .from(series)
          .where(and(isNull(series.deletedAt), or(ilike(series.title, pattern), ilike(series.genre, pattern)))),
        db
          .select()
          .from(youtubeChannels)
          .where(and(eq(youtubeChannels.isVisible, true), or(ilike(youtubeChannels.name, pattern), ilike(youtubeChannels.category, pattern)))),
        db.select().from(liveEvents).where(ilike(liveEvents.title, pattern)),
      ]);

      res.json({
        movies: matchedMovies,
        series: matchedSeries,
        channels: matchedChannels.filter((c) => c.channelTier === 'PRIMARY' || c.approvalStatus === 'APPROVED'),
        liveEvents: matchedLives,
      });
    } catch (error) {
      console.error('Search failed:', error);
      res.status(500).json({ error: 'Search failed.' });
    }
  });

  // Advertising Serve & Track
  app.get('/api/ads/serve', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const placement = String(req.query.placement ?? 'HOME_PROMO') as AdPlacement;
      const [campaigns, creatives] = await Promise.all([
        db.select().from(adCampaigns),
        db.select().from(advertisements),
      ]);

      const userImpressions: Record<string, number> = {};
      if (req.dbUser) {
        const events = await db
          .select()
          .from(adEvents)
          .where(and(eq(adEvents.userId, req.dbUser.id), eq(adEvents.eventType, 'IMPRESSION')));
        for (const ev of events) {
          userImpressions[ev.campaignId] = (userImpressions[ev.campaignId] ?? 0) + 1;
        }
      }

      const eligible = selectEligibleAds({
        placement,
        campaigns,
        creatives: creatives.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
        userImpressionsByCampaign: userImpressions,
      });

      res.json({ ad: eligible[0] ?? null });
    } catch (error) {
      console.error('Ad serve failed:', error);
      res.status(500).json({ error: 'Unable to load advertisement.' });
    }
  });

  const trackAdSchema = z.object({
    adId: z.string().uuid(),
    eventType: z.enum(['IMPRESSION', 'CLICK']),
    placement: z.string().min(1),
  });

  app.post('/api/ads/track', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = trackAdSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid ad event payload.' });

      const adRows = await db
        .select()
        .from(advertisements)
        .where(eq(advertisements.id, parsed.data.adId));
      if (adRows.length === 0) return res.status(404).json({ error: 'Advertisement not found.' });
      const ad = adRows[0];

      await db.insert(adEvents).values({
        adId: ad.id,
        campaignId: ad.campaignId,
        userId: req.dbUser?.id ?? null,
        eventType: parsed.data.eventType,
        placement: parsed.data.placement,
      });

      if (parsed.data.eventType === 'IMPRESSION') {
        await db
          .update(advertisements)
          .set({ impressionsCount: sql`${advertisements.impressionsCount} + 1` })
          .where(eq(advertisements.id, ad.id));
      } else {
        await db
          .update(advertisements)
          .set({ clicksCount: sql`${advertisements.clicksCount} + 1` })
          .where(eq(advertisements.id, ad.id));
      }

      res.json({ tracked: true });
    } catch (error) {
      console.error('Ad tracking failed:', error);
      res.status(500).json({ error: 'Failed to track ad interaction.' });
    }
  });

  // Playback Authorization & Signed Media Tokens
  const playbackAuthSchema = z.object({
    mediaType: z.enum(['MOVIE', 'EPISODE', 'LIVE_EVENT', 'YOUTUBE_VIDEO', 'YOUTUBE_LIVE']),
    mediaId: z.string().min(1),
    quality: z.enum(['360p', '480p', '720p', '1080p']).default('720p'),
  });

  app.post('/api/playback/authorize', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const parsed = playbackAuthSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid playback request.' });

      const { mediaType, mediaId, quality } = parsed.data;
      const [hydratedPlans, userSubs, campaigns, creatives] = await Promise.all([
        getHydratedPlans(),
        getUserSubscriptions(req.dbUser?.id),
        db.select().from(adCampaigns),
        db.select().from(advertisements),
      ]);

      if (mediaType === 'YOUTUBE_VIDEO' || mediaType === 'YOUTUBE_LIVE') {
        const ytVideoRows =
          mediaType === 'YOUTUBE_VIDEO'
            ? await db.select().from(youtubeVideos).where(eq(youtubeVideos.id, mediaId))
            : await db.select().from(youtubeLiveEvents).where(eq(youtubeLiveEvents.id, mediaId));

        if (ytVideoRows.length === 0) {
          return res.status(404).json({ error: 'YouTube stream not found.' });
        }
        const item = ytVideoRows[0];
        if (item.availability !== 'AVAILABLE') {
          return res.status(410).json({
            authorized: false,
            reasonCode: 'YOUTUBE_UNAVAILABLE',
            message: `This YouTube video is currently marked ${item.availability.toLowerCase()} by the channel owner.`,
          });
        }

        const chRows = await db
          .select()
          .from(youtubeChannels)
          .where(eq(youtubeChannels.id, item.channelId));
        if (chRows.length === 0) return res.status(404).json({ error: 'Channel not found.' });
        const channel = chRows[0];

        const entitlement = resolveChannelAccess({
          channel,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });

        if (!entitlement.allowed) {
          return res.status(403).json({
            authorized: false,
            entitlement,
          });
        }

        // Strict policy compliance: ZERO KASUKU pre-roll/mid-roll ads on YouTube streams
        return res.json({
          authorized: true,
          sourceType: mediaType,
          embedUrl: buildOfficialYouTubeEmbedUrl(item.youtubeVideoId),
          youtubeVideoId: item.youtubeVideoId,
          title: item.title,
          channelName: channel.name,
          channelTier: channel.channelTier,
          prerollAd: null,
          entitlement,
        });
      }

      if (mediaType === 'MOVIE') {
        const rows = await db
          .select()
          .from(movies)
          .where(and(eq(movies.id, mediaId), isNull(movies.deletedAt)));
        if (rows.length === 0) return res.status(404).json({ error: 'Movie not found.' });
        const movie = rows[0];
        const licRows = movie.licenseId
          ? await db.select().from(licenses).where(eq(licenses.id, movie.licenseId))
          : [];
        const lic = licRows[0];

        const entitlement = resolveMovieOrSeriesAccess({
          mediaKind: 'MOVIE',
          accessType: movie.accessType,
          license: lic,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });

        if (!entitlement.allowed) {
          return res.status(403).json({ authorized: false, entitlement });
        }

        const token = signPlaybackToken(
          {
            userId: req.dbUser?.id ?? 'guest',
            mediaType: 'MOVIE',
            mediaId: movie.id,
            quality,
            exp: Date.now() + 15 * 60_000,
          },
          MEDIA_SIGNING_SECRET
        );

        const prerollAds = selectEligibleAds({
          placement: 'PREROLL',
          isVideoPlayback: true,
          sourceType: 'KASUKU_MOVIE',
          monetizationAllowed: lic?.monetizationAllowed ?? true,
          campaigns,
          creatives: creatives.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
          userImpressionsByCampaign: {},
        });

        await db
          .update(movies)
          .set({ viewCount: sql`${movies.viewCount} + 1` })
          .where(eq(movies.id, movie.id));

        return res.json({
          authorized: true,
          sourceType: 'KASUKU_MOVIE',
          title: movie.title,
          posterUrl: movie.backdropUrl,
          quality,
          availableResolutions: movie.resolutions,
          durationSeconds: movie.durationSeconds,
          signedStreamUrl: `/api/media/stream/${encodeURIComponent(token)}`,
          prerollAd: prerollAds[0] ?? null,
          entitlement,
        });
      }

      if (mediaType === 'EPISODE') {
        const epRows = await db.select().from(episodes).where(eq(episodes.id, mediaId));
        if (epRows.length === 0) return res.status(404).json({ error: 'Episode not found.' });
        const ep = epRows[0];
        const sRows = await db.select().from(series).where(eq(series.id, ep.seriesId));
        if (sRows.length === 0) return res.status(404).json({ error: 'Series not found.' });
        const parentSeries = sRows[0];
        const licRows = parentSeries.licenseId
          ? await db.select().from(licenses).where(eq(licenses.id, parentSeries.licenseId))
          : [];
        const lic = licRows[0];

        const entitlement = resolveMovieOrSeriesAccess({
          mediaKind: 'SERIES',
          accessType: parentSeries.accessType,
          license: lic,
          userSubscriptions: userSubs,
          allPlans: hydratedPlans,
        });

        if (!entitlement.allowed) {
          return res.status(403).json({ authorized: false, entitlement });
        }

        const token = signPlaybackToken(
          {
            userId: req.dbUser?.id ?? 'guest',
            mediaType: 'EPISODE',
            mediaId: ep.id,
            quality,
            exp: Date.now() + 15 * 60_000,
          },
          MEDIA_SIGNING_SECRET
        );

        const prerollAds = selectEligibleAds({
          placement: 'PREROLL',
          isVideoPlayback: true,
          sourceType: 'KASUKU_EPISODE',
          monetizationAllowed: lic?.monetizationAllowed ?? true,
          campaigns,
          creatives: creatives.map((a) => ({ ...a, mediaType: a.mediaType as 'IMAGE' | 'VIDEO' })),
          userImpressionsByCampaign: {},
        });

        return res.json({
          authorized: true,
          sourceType: 'KASUKU_EPISODE',
          title: `${parentSeries.title} — ${ep.title}`,
          posterUrl: ep.thumbnailUrl,
          quality,
          availableResolutions: ep.resolutions,
          durationSeconds: ep.durationSeconds,
          signedStreamUrl: `/api/media/stream/${encodeURIComponent(token)}`,
          prerollAd: prerollAds[0] ?? null,
          entitlement,
        });
      }

      // LIVE_EVENT
      const liveRows = await db.select().from(liveEvents).where(eq(liveEvents.id, mediaId));
      if (liveRows.length === 0) return res.status(404).json({ error: 'Live event not found.' });
      const ev = liveRows[0];
      const licRows = ev.licenseId
        ? await db.select().from(licenses).where(eq(licenses.id, ev.licenseId))
        : [];
      const lic = licRows[0];

      const entitlement = resolveLiveEventAccess({
        event: ev,
        license: lic,
        userSubscriptions: userSubs,
        allPlans: hydratedPlans,
      });

      if (!entitlement.allowed) {
        return res.status(403).json({ authorized: false, entitlement });
      }

      const token = signPlaybackToken(
        {
          userId: req.dbUser?.id ?? 'guest',
          mediaType: 'LIVE_EVENT',
          mediaId: ev.id,
          quality,
          exp: Date.now() + 15 * 60_000,
        },
        MEDIA_SIGNING_SECRET
      );

      return res.json({
        authorized: true,
        sourceType: 'KASUKU_LIVE',
        title: ev.title,
        posterUrl: ev.thumbnailUrl,
        quality,
        availableResolutions: ['360p', '480p', '720p', '1080p'],
        signedStreamUrl: `/api/media/stream/${encodeURIComponent(token)}`,
        prerollAd: null,
        entitlement,
      });
    } catch (error) {
      console.error('Playback authorization failed:', error);
      res.status(500).json({ error: 'Failed to authorize playback.' });
    }
  });

  app.get('/api/media/stream/:token', (req: Request, res: Response) => {
    const token = String(req.params.token ?? '');
    const verified = verifyPlaybackToken(token, MEDIA_SIGNING_SECRET);
    if (!verified.valid) {
      return res.status(403).json({ error: `Playback access denied (${verified.reason}).` });
    }
    res.json({
      verified: true,
      streamManifest: {
        protocol: 'HLS',
        quality: verified.payload?.quality,
        expiresAt: verified.payload?.exp,
        adaptiveBitrates: [
          { label: '360p (Data Saver)', kbps: 650 },
          { label: '480p (Standard)', kbps: 1200 },
          { label: '720p (HD)', kbps: 2800 },
          { label: '1080p (Full HD)', kbps: 5200 },
        ],
      },
    });
  });

  // Authenticated User Profile, My List, History, Reminders
  app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.dbUser!.id;
      const [userProfiles, userSubs, userPayments, userWatchlist, userHistory, userNotifications, userReminders] =
        await Promise.all([
          db.select().from(profiles).where(eq(profiles.userId, userId)),
          db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
          db
            .select()
            .from(payments)
            .where(eq(payments.userId, userId))
            .orderBy(desc(payments.createdAt)),
          db.select().from(watchlists).where(eq(watchlists.userId, userId)),
          db
            .select()
            .from(watchHistory)
            .where(eq(watchHistory.userId, userId))
            .orderBy(desc(watchHistory.updatedAt)),
          db
            .select()
            .from(notifications)
            .where(or(eq(notifications.userId, userId), isNull(notifications.userId)))
            .orderBy(desc(notifications.createdAt)),
          db.select().from(eventReminders).where(eq(eventReminders.userId, userId)),
        ]);

      res.json({
        user: req.dbUser,
        profiles: userProfiles,
        subscriptions: userSubs,
        payments: userPayments,
        watchlist: userWatchlist,
        watchHistory: userHistory,
        notifications: userNotifications,
        reminders: userReminders,
      });
    } catch (error) {
      console.error('Failed to load user workspace:', error);
      res.status(500).json({ error: 'Unable to load user profile.' });
    }
  });

  app.post('/api/me/profiles', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        name: z.string().min(1).max(32),
        isKids: z.boolean().default(false),
        language: z.string().default('en'),
        avatarColor: z.string().default('#D99B26'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid profile details.' });

      const [created] = await db
        .insert(profiles)
        .values({
          userId: req.dbUser!.id,
          ...parsed.data,
        })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Create profile failed:', error);
      res.status(500).json({ error: 'Failed to create profile.' });
    }
  });

  app.delete('/api/me/profiles/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profileId = String(req.params.id);
      await db
        .delete(profiles)
        .where(and(eq(profiles.id, profileId), eq(profiles.userId, req.dbUser!.id)));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete profile failed:', error);
      res.status(500).json({ error: 'Failed to remove profile.' });
    }
  });

  app.patch('/api/me/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        preferredCurrency: z.enum(['UGX', 'KES', 'USD']),
        displayName: z.string().min(1).max(60).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid preference values.' });

      const [updated] = await db
        .update(users)
        .set({
          preferredCurrency: parsed.data.preferredCurrency,
          ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, req.dbUser!.id))
        .returning();
      res.json(updated);
    } catch (error) {
      console.error('Preferences update failed:', error);
      res.status(500).json({ error: 'Failed to update preferences.' });
    }
  });

  app.delete('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.dbUser!.id;
      await db
        .update(users)
        .set({
          status: 'DELETED',
          deletedAt: new Date(),
          displayName: 'Deleted Account',
          avatarUrl: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
      await db
        .update(subscriptions)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), autoRenew: false })
        .where(eq(subscriptions.userId, userId));

      await recordAuditLog({
        actorUid: req.dbUser!.uid,
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SELF_DELETE_ACCOUNT',
        entityType: 'USER',
        entityId: userId,
        details: { softDeleted: true },
      });
      res.json({ deleted: true });
    } catch (error) {
      console.error('Account deletion failed:', error);
      res.status(500).json({ error: 'Failed to delete account.' });
    }
  });

  app.post('/api/watchlist/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        mediaType: z.enum(['MOVIE', 'SERIES', 'CHANNEL']),
        mediaId: z.string().min(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid watchlist payload.' });

      const userId = req.dbUser!.id;
      const existing = await db
        .select()
        .from(watchlists)
        .where(
          and(
            eq(watchlists.userId, userId),
            eq(watchlists.mediaType, parsed.data.mediaType),
            eq(watchlists.mediaId, parsed.data.mediaId)
          )
        );

      if (existing.length > 0) {
        await db.delete(watchlists).where(eq(watchlists.id, existing[0].id));
        return res.json({ saved: false });
      }
      await db.insert(watchlists).values({
        userId,
        mediaType: parsed.data.mediaType,
        mediaId: parsed.data.mediaId,
      });
      return res.json({ saved: true });
    } catch (error) {
      console.error('Watchlist toggle failed:', error);
      res.status(500).json({ error: 'Failed to update My List.' });
    }
  });

  app.post('/api/watch-history', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        mediaType: z.enum(['MOVIE', 'EPISODE', 'LIVE']),
        mediaId: z.string().min(1),
        title: z.string().min(1),
        thumbnailUrl: z.string().min(1),
        positionSeconds: z.number().int().min(0),
        durationSeconds: z.number().int().min(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid watch progress.' });

      const userId = req.dbUser!.id;
      await db
        .insert(watchHistory)
        .values({
          userId,
          ...parsed.data,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [watchHistory.userId, watchHistory.mediaType, watchHistory.mediaId],
          set: {
            positionSeconds: parsed.data.positionSeconds,
            durationSeconds: parsed.data.durationSeconds,
            updatedAt: new Date(),
          },
        });
      res.json({ recorded: true });
    } catch (error) {
      console.error('Watch history failed:', error);
      res.status(500).json({ error: 'Failed to save watch progress.' });
    }
  });

  app.post('/api/reminders/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({ liveEventId: z.string().uuid() });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid event ID.' });
      const userId = req.dbUser!.id;
      const existing = await db
        .select()
        .from(eventReminders)
        .where(
          and(
            eq(eventReminders.userId, userId),
            eq(eventReminders.liveEventId, parsed.data.liveEventId)
          )
        );
      if (existing.length > 0) {
        await db.delete(eventReminders).where(eq(eventReminders.id, existing[0].id));
        return res.json({ reminded: false });
      }
      await db.insert(eventReminders).values({
        userId,
        liveEventId: parsed.data.liveEventId,
      });
      return res.json({ reminded: true });
    } catch (error) {
      console.error('Reminder toggle failed:', error);
      res.status(500).json({ error: 'Failed to update event reminder.' });
    }
  });

  // Payments & Subscriptions (Server-Verified Checkout + Idempotent Webhook)
  const checkoutSchema = z.object({
    planId: z.string().uuid(),
    provider: z.enum([
      'MTN_MOMO',
      'AIRTEL_MONEY',
      'MPESA',
      'CARD',
      'BANK',
      'GOOGLE_PLAY',
      'APPLE_IAP',
    ]),
    accountHint: z.string().min(3).max(40),
    idempotencyKey: z.string().min(8).max(128),
  });

  app.post('/api/payments/checkout', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = checkoutSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid checkout details.' });

      const existing = await db
        .select()
        .from(payments)
        .where(eq(payments.idempotencyKey, parsed.data.idempotencyKey));
      if (existing.length > 0) {
        return res.json({ payment: existing[0], deduplicated: true });
      }

      const planRows = await db
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.id, parsed.data.planId));
      if (planRows.length === 0) return res.status(404).json({ error: 'Subscription plan not found.' });
      const plan = planRows[0];

      const effectivePrice = plan.promoPrice ?? plan.price;
      const providerRef = `KSK-${parsed.data.provider}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const [payment] = await db
        .insert(payments)
        .values({
          userId: req.dbUser!.id,
          planId: plan.id,
          provider: parsed.data.provider,
          amount: effectivePrice,
          currency: plan.currency,
          status: effectivePrice === 0 ? 'VERIFIED' : 'PENDING',
          idempotencyKey: parsed.data.idempotencyKey,
          providerRef,
          accountHint: parsed.data.accountHint,
          webhookVerified: effectivePrice === 0,
        })
        .returning();

      await db.insert(paymentTransactions).values({
        paymentId: payment.id,
        eventType: effectivePrice === 0 ? 'FREE_TIER_ACTIVATED' : 'CHECKOUT_INITIATED',
        payloadJson: { provider: parsed.data.provider, amount: effectivePrice, currency: plan.currency },
        signatureVerified: effectivePrice === 0,
      });

      if (effectivePrice === 0) {
        const expiresAt = new Date(Date.now() + plan.durationDays * 86400_000);
        await db.insert(subscriptions).values({
          userId: req.dbUser!.id,
          planId: plan.id,
          channelId: plan.targetChannelId,
          liveEventId: plan.targetEventId,
          status: 'ACTIVE',
          startsAt: new Date(),
          expiresAt,
          autoRenew: false,
        });
      }

      res.status(201).json({ payment, deduplicated: false });
    } catch (error) {
      console.error('Checkout initiation failed:', error);
      res.status(500).json({ error: 'Unable to initiate payment checkout.' });
    }
  });

  async function processVerifiedWebhook(paymentId: string, eventType: string, rawPayload: string, signatureVerified: boolean) {
    const payRows = await db.select().from(payments).where(eq(payments.id, paymentId));
    if (payRows.length === 0) throw new Error('PAYMENT_NOT_FOUND');
    const pay = payRows[0];

    if (pay.status === 'VERIFIED') {
      return { payment: pay, alreadyProcessed: true };
    }

    const planRows = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, pay.planId));
    const plan = planRows[0];

    const [updatedPayment] = await db
      .update(payments)
      .set({ status: 'VERIFIED', webhookVerified: signatureVerified })
      .where(eq(payments.id, pay.id))
      .returning();

    await db.insert(paymentTransactions).values({
      paymentId: pay.id,
      eventType,
      payloadJson: JSON.parse(rawPayload),
      signatureVerified,
    });

    const expiresAt = new Date(Date.now() + (plan?.durationDays ?? 30) * 86400_000);
    await db.insert(subscriptions).values({
      userId: pay.userId,
      planId: pay.planId,
      channelId: plan?.targetChannelId ?? null,
      liveEventId: plan?.targetEventId ?? null,
      status: 'ACTIVE',
      startsAt: new Date(),
      expiresAt,
      autoRenew: plan?.billingPeriod !== 'ONE_TIME',
    });

    return { payment: updatedPayment, alreadyProcessed: false };
  }

  app.post('/api/payments/webhook/:provider', async (req: Request, res: Response) => {
    try {
      const signature = String(req.headers['x-kasuku-signature'] ?? '');
      const rawBody = JSON.stringify(req.body);
      if (!verifyWebhookSignature(rawBody, signature, PAYMENT_WEBHOOK_SECRET)) {
        return res.status(401).json({ error: 'Invalid webhook signature.' });
      }
      const schema = z.object({ paymentId: z.string().uuid(), status: z.enum(['VERIFIED', 'FAILED']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid webhook payload.' });

      if (parsed.data.status === 'FAILED') {
        const [updated] = await db
          .update(payments)
          .set({ status: 'FAILED', webhookVerified: true })
          .where(eq(payments.id, parsed.data.paymentId))
          .returning();
        await db.insert(paymentTransactions).values({
          paymentId: parsed.data.paymentId,
          eventType: 'WEBHOOK_FAILED',
          payloadJson: req.body,
          signatureVerified: true,
        });
        return res.json({ payment: updated });
      }

      const result = await processVerifiedWebhook(
        parsed.data.paymentId,
        `WEBHOOK_${String(req.params.provider).toUpperCase()}_VERIFIED`,
        rawBody,
        true
      );
      res.json(result);
    } catch (error) {
      console.error('Webhook handling failed:', error);
      res.status(500).json({ error: 'Webhook verification failed.' });
    }
  });

  // Sandbox/Preview Server-Side Verification Trigger (signs & verifies HMAC internally)
  app.post('/api/payments/verify-preview/:paymentId', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const paymentId = String(req.params.paymentId);
      const rows = await db
        .select()
        .from(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.userId, req.dbUser!.id)));
      if (rows.length === 0) return res.status(404).json({ error: 'Payment not found.' });

      const payload = JSON.stringify({ paymentId, status: 'VERIFIED', sandbox: true });
      const sig = signWebhookPayload(payload, PAYMENT_WEBHOOK_SECRET);
      const valid = verifyWebhookSignature(payload, sig, PAYMENT_WEBHOOK_SECRET);
      if (!valid) return res.status(500).json({ error: 'Internal signature failure.' });

      const result = await processVerifiedWebhook(
        paymentId,
        'SANDBOX_HMAC_VERIFIED',
        payload,
        true
      );
      res.json(result);
    } catch (error) {
      console.error('Preview verification failed:', error);
      res.status(500).json({ error: 'Unable to verify payment.' });
    }
  });

  app.post('/api/subscriptions/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const subId = String(req.params.id);
      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'CANCELLED', autoRenew: false, cancelledAt: new Date() })
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, req.dbUser!.id)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Subscription not found.' });
      res.json(updated);
    } catch (error) {
      console.error('Cancel subscription failed:', error);
      res.status(500).json({ error: 'Failed to cancel subscription.' });
    }
  });

  app.post('/api/subscriptions/:id/renew', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const subId = String(req.params.id);
      const existing = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, req.dbUser!.id)));
      if (existing.length === 0) return res.status(404).json({ error: 'Subscription not found.' });

      const [updated] = await db
        .update(subscriptions)
        .set({
          status: 'ACTIVE',
          autoRenew: true,
          cancelledAt: null,
          expiresAt: new Date(Date.now() + 30 * 86400_000),
        })
        .where(eq(subscriptions.id, subId))
        .returning();
      res.json(updated);
    } catch (error) {
      console.error('Renew subscription failed:', error);
      res.status(500).json({ error: 'Failed to renew subscription.' });
    }
  });

  // =========================================================================
  // ADMIN DASHBOARD ROUTES (22 SECTIONS + RBAC + AUDIT LOGS)
  // =========================================================================

  app.get(
    '/api/admin/overview',
    requireAuth,
    requirePermission('VIEW_OVERVIEW'),
    async (_req: AuthRequest, res: Response) => {
      try {
        const [
          allUsers,
          allSubs,
          allPayments,
          allChannels,
          allMovies,
          allSeries,
          allSeasons,
          allEpisodes,
          allLives,
          allPlans,
          allInclusions,
          allCampaigns,
          allAds,
          allLicenses,
          allAudits,
          allSettings,
          allYtVideos,
          allWatchHistory,
        ] = await Promise.all([
          db.select().from(users),
          db.select().from(subscriptions),
          db.select().from(payments).orderBy(desc(payments.createdAt)),
          db.select().from(youtubeChannels),
          db.select().from(movies),
          db.select().from(series),
          db.select().from(seasons),
          db.select().from(episodes),
          db.select().from(liveEvents),
          db.select().from(subscriptionPlans),
          db.select().from(planChannelInclusions),
          db.select().from(adCampaigns),
          db.select().from(advertisements),
          db.select().from(licenses),
          db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
          db.select().from(platformSettings),
          db.select().from(youtubeVideos),
          db.select().from(watchHistory),
        ]);

        const verifiedPayments = allPayments.filter((p) => p.status === 'VERIFIED');
        const totalRevenueUgx = verifiedPayments.reduce((acc, p) => acc + p.amount, 0);
        const totalImpressions = allAds.reduce((acc, a) => acc + a.impressionsCount, 0);
        const totalClicks = allAds.reduce((acc, a) => acc + a.clicksCount, 0);

        const revenueByPlan: Record<string, number> = {};
        for (const pay of verifiedPayments) {
          const plan = allPlans.find((pl) => pl.id === pay.planId);
          const name = plan?.name ?? 'Other';
          revenueByPlan[name] = (revenueByPlan[name] ?? 0) + pay.amount;
        }

        const totalViewingMinutes = Math.round(
          allWatchHistory.reduce((acc, h) => acc + h.positionSeconds, 0) / 60
        );

        res.json({
          kpis: {
            totalUsers: allUsers.length,
            activeUsers: allUsers.filter((u) => u.status === 'ACTIVE').length,
            activeSubscribers: allSubs.filter((s) => s.status === 'ACTIVE').length,
            expiredSubscribers: allSubs.filter((s) => s.status === 'EXPIRED').length,
            totalRevenueUgx,
            paymentFailures: allPayments.filter((p) => p.status === 'FAILED').length,
            hostedPartnerChannels: allChannels.filter((c) => c.channelTier === 'PARTNER').length,
            liveViewers: allLives
              .filter((l) => l.status === 'LIVE')
              .reduce((acc, l) => acc + l.viewerCount, 0),
            adImpressions: totalImpressions,
            adClicks: totalClicks,
            adCtrPercent: computeCtrPercent(totalImpressions, totalClicks),
            totalViewingMinutes,
          },
          revenueByPlan,
          users: allUsers,
          channels: allChannels,
          youtubeVideos: allYtVideos,
          movies: allMovies,
          series: allSeries,
          seasons: allSeasons,
          episodes: allEpisodes,
          liveEvents: allLives,
          plans: allPlans,
          planChannelInclusions: allInclusions,
          payments: allPayments,
          campaigns: allCampaigns,
          ads: allAds,
          licenses: allLicenses,
          auditLogs: allAudits,
          settings: allSettings,
        });
      } catch (error) {
        console.error('Admin overview failed:', error);
        res.status(500).json({ error: 'Unable to load admin overview.' });
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/role',
    requireAuth,
    requirePermission('MANAGE_ROLES'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          role: z.enum(['SUPER_ADMIN', 'ADMIN', 'CONTENT_MANAGER', 'FINANCE_MANAGER', 'SUPPORT', 'USER']),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid role.' });
        const targetId = String(req.params.id);

        const [updated] = await db
          .update(users)
          .set({ role: parsed.data.role as AdminRole, updatedAt: new Date() })
          .where(eq(users.id, targetId))
          .returning();
        if (!updated) return res.status(404).json({ error: 'User not found.' });

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_USER_ROLE',
          entityType: 'USER',
          entityId: targetId,
          details: { role: parsed.data.role },
        });
        res.json(updated);
      } catch (error) {
        console.error('Role update failed:', error);
        res.status(500).json({ error: 'Failed to update role.' });
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/status',
    requireAuth,
    requirePermission('MANAGE_USERS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid account status.' });
        const targetId = String(req.params.id);

        const [updated] = await db
          .update(users)
          .set({ status: parsed.data.status, updatedAt: new Date() })
          .where(eq(users.id, targetId))
          .returning();
        if (!updated) return res.status(404).json({ error: 'User not found.' });

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_USER_STATUS',
          entityType: 'USER',
          entityId: targetId,
          details: { status: parsed.data.status },
        });
        res.json(updated);
      } catch (error) {
        console.error('Status update failed:', error);
        res.status(500).json({ error: 'Failed to update status.' });
      }
    }
  );

  // Primary & Partner YouTube Channels
  app.put(
    '/api/admin/youtube/primary',
    requireAuth,
    requirePermission('MANAGE_PRIMARY_YOUTUBE'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          name: z.string().min(2),
          youtubeChannelId: z.string().min(3),
          handle: z.string().min(2),
          description: z.string().min(5),
          isVisible: z.boolean(),
          isFeatured: z.boolean(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid primary channel settings.' });

        const existing = await db
          .select()
          .from(youtubeChannels)
          .where(eq(youtubeChannels.channelTier, 'PRIMARY'));
        if (existing.length === 0) return res.status(404).json({ error: 'Primary channel missing.' });

        const [updated] = await db
          .update(youtubeChannels)
          .set({ ...parsed.data, lastSyncedAt: new Date() })
          .where(eq(youtubeChannels.id, existing[0].id))
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_PRIMARY_YOUTUBE_CHANNEL',
          entityType: 'YOUTUBE_CHANNEL',
          entityId: updated.id,
          details: parsed.data,
        });
        res.json(updated);
      } catch (error) {
        console.error('Primary channel update failed:', error);
        res.status(500).json({ error: 'Failed to update primary YouTube channel.' });
      }
    }
  );

  app.post(
    '/api/admin/youtube/:id/sync',
    requireAuth,
    requirePermission('MANAGE_PRIMARY_YOUTUBE'),
    async (req: AuthRequest, res: Response) => {
      try {
        const result = await syncYouTubeChannelMetadata(String(req.params.id));
        res.json(result);
      } catch (error) {
        console.error('YouTube sync failed:', error);
        res.status(500).json({ error: 'Failed to synchronize channel.' });
      }
    }
  );

  app.post(
    '/api/admin/youtube/partners',
    requireAuth,
    requirePermission('MANAGE_PARTNER_CHANNELS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          name: z.string().min(2),
          youtubeChannelId: z.string().min(3),
          handle: z.string().min(2),
          description: z.string().min(5),
          category: z.string().min(2),
          ownerName: z.string().min(2),
          ownerEmail: z.string().email(),
          channelUrl: z.string().url(),
          isFree: z.boolean().default(false),
          standalonePrice: z.number().int().min(0).default(12000),
          currency: z.enum(['UGX', 'KES', 'USD']).default('UGX'),
          approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).default('PENDING'),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid partner channel payload.' });

        const [created] = await db
          .insert(youtubeChannels)
          .values({
            ...parsed.data,
            channelTier: 'PARTNER',
            logoUrl: '/assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg',
            bannerUrl: '/src/assets/images/hero_kasuku_flagship_1796110116581.jpg',
          })
          .returning();

        // Auto-create standalone channel pass if paid
        if (!parsed.data.isFree && parsed.data.standalonePrice > 0) {
          const slug = `channel-${created.id.slice(0, 8)}`;
          const [plan] = await db
            .insert(subscriptionPlans)
            .values({
              name: `${created.name} Pass`,
              slug,
              description: `Dedicated monthly access to ${created.name}.`,
              planType: 'CHANNEL',
              price: parsed.data.standalonePrice,
              currency: parsed.data.currency,
              billingPeriod: 'MONTHLY',
              durationDays: 30,
              maxProfiles: 2,
              maxQuality: '1080p',
              targetChannelId: created.id,
              isActive: true,
            })
            .returning();
          await db.insert(planChannelInclusions).values({ planId: plan.id, channelId: created.id });
        }

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'ADD_PARTNER_CHANNEL',
          entityType: 'YOUTUBE_CHANNEL',
          entityId: created.id,
          details: { name: created.name, approvalStatus: created.approvalStatus },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Add partner channel failed:', error);
        res.status(500).json({ error: 'Failed to add partner channel.' });
      }
    }
  );

  app.patch(
    '/api/admin/youtube/partners/:id',
    requireAuth,
    requirePermission('MANAGE_PARTNER_CHANNELS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).optional(),
          isFeatured: z.boolean().optional(),
          isVisible: z.boolean().optional(),
          isFree: z.boolean().optional(),
          standalonePrice: z.number().int().min(0).optional(),
          revenueSharePercent: z.number().int().min(10).max(100).optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid channel update.' });

        const targetId = String(req.params.id);
        const [updated] = await db
          .update(youtubeChannels)
          .set(parsed.data)
          .where(eq(youtubeChannels.id, targetId))
          .returning();
        if (!updated) return res.status(404).json({ error: 'Channel not found.' });

        if (parsed.data.standalonePrice !== undefined) {
          await db
            .update(subscriptionPlans)
            .set({ price: parsed.data.standalonePrice })
            .where(eq(subscriptionPlans.targetChannelId, targetId));
        }

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_PARTNER_CHANNEL',
          entityType: 'YOUTUBE_CHANNEL',
          entityId: targetId,
          details: parsed.data,
        });
        res.json(updated);
      } catch (error) {
        console.error('Partner update failed:', error);
        res.status(500).json({ error: 'Failed to update partner channel.' });
      }
    }
  );

  // Movies & Series & Live Events
  app.post(
    '/api/admin/movies',
    requireAuth,
    requirePermission('MANAGE_CATALOG'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          title: z.string().min(2),
          description: z.string().min(5),
          genre: z.string().min(2),
          director: z.string().min(2),
          castList: z.string().min(2),
          releaseYear: z.number().int().min(1950).max(2035),
          durationSeconds: z.number().int().min(60),
          accessType: z.enum(['FREE', 'PACKAGE']).default('PACKAGE'),
          isFeatured: z.boolean().default(false),
          licenseId: z.string().uuid().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid movie fields.' });

        const slug = `${parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
        const [created] = await db
          .insert(movies)
          .values({
            ...parsed.data,
            slug,
            posterUrl: '/src/assets/images/movie_kampala_nights_1796110116269.jpg',
            backdropUrl: '/src/assets/images/movie_savanna_horizon_1796110117328.jpg',
            streamUrl: `/api/media/sample/${slug}`,
            processingStatus: 'READY',
            resolutions: ['360p', '480p', '720p', '1080p'],
          })
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'CREATE_MOVIE',
          entityType: 'MOVIE',
          entityId: created.id,
          details: { title: created.title },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Create movie failed:', error);
        res.status(500).json({ error: 'Failed to create movie.' });
      }
    }
  );

  app.post(
    '/api/admin/live-events',
    requireAuth,
    requirePermission('MANAGE_LIVE_EVENTS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          title: z.string().min(2),
          description: z.string().min(5),
          status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).default('SCHEDULED'),
          isPaid: z.boolean().default(false),
          ticketPrice: z.number().int().min(0).default(0),
          currency: z.enum(['UGX', 'KES', 'USD']).default('UGX'),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid live event payload.' });

        const start = new Date();
        const end = new Date(start.getTime() + 7200_000);
        const [created] = await db
          .insert(liveEvents)
          .values({
            ...parsed.data,
            thumbnailUrl: '/src/assets/images/live_concert_stage_1796110117747.jpg',
            ingestEndpoint: `rtmps://ingest.kasukumobile.example/live/${crypto.randomBytes(4).toString('hex')}`,
            hlsPlaybackUrl: '/api/media/sample/live-custom',
            scheduledStart: start,
            scheduledEnd: end,
          })
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'CREATE_LIVE_EVENT',
          entityType: 'LIVE_EVENT',
          entityId: created.id,
          details: { title: created.title, status: created.status },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Create live event failed:', error);
        res.status(500).json({ error: 'Failed to create live event.' });
      }
    }
  );

  // Subscription Plans & Dynamic Package-Channel Matrix
  app.post(
    '/api/admin/plans',
    requireAuth,
    requirePermission('MANAGE_SUBSCRIPTIONS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          name: z.string().min(2),
          description: z.string().min(4),
          planType: z.enum(['PACKAGE', 'CHANNEL', 'EVENT']),
          price: z.number().int().min(0),
          currency: z.enum(['UGX', 'KES', 'USD']).default('UGX'),
          billingPeriod: z.enum(['MONTHLY', 'ANNUAL', 'ONE_TIME']).default('MONTHLY'),
          durationDays: z.number().int().min(1).default(30),
          maxProfiles: z.number().int().min(1).max(10).default(3),
          maxQuality: z.enum(['480p', '720p', '1080p']).default('1080p'),
          includesMovies: z.boolean().default(false),
          includesSeries: z.boolean().default(false),
          includesLiveEvents: z.boolean().default(false),
          includesAllChannels: z.boolean().default(false),
          targetChannelId: z.string().uuid().optional().nullable(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid subscription plan payload.' });

        const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
        const [created] = await db
          .insert(subscriptionPlans)
          .values({
            ...parsed.data,
            slug,
            targetChannelId: parsed.data.targetChannelId ?? null,
          })
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'CREATE_SUBSCRIPTION_PLAN',
          entityType: 'SUBSCRIPTION_PLAN',
          entityId: created.id,
          details: { name: created.name, price: created.price, currency: created.currency },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Create plan failed:', error);
        res.status(500).json({ error: 'Failed to create subscription plan.' });
      }
    }
  );

  app.patch(
    '/api/admin/plans/:id',
    requireAuth,
    requirePermission('MANAGE_SUBSCRIPTIONS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          name: z.string().min(2).optional(),
          price: z.number().int().min(0).optional(),
          promoPrice: z.number().int().min(0).nullable().optional(),
          isActive: z.boolean().optional(),
          includesMovies: z.boolean().optional(),
          includesSeries: z.boolean().optional(),
          includesLiveEvents: z.boolean().optional(),
          includesAllChannels: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid plan update.' });

        const planId = String(req.params.id);
        const [updated] = await db
          .update(subscriptionPlans)
          .set(parsed.data)
          .where(eq(subscriptionPlans.id, planId))
          .returning();
        if (!updated) return res.status(404).json({ error: 'Plan not found.' });

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_SUBSCRIPTION_PLAN',
          entityType: 'SUBSCRIPTION_PLAN',
          entityId: planId,
          details: parsed.data,
        });
        res.json(updated);
      } catch (error) {
        console.error('Plan update failed:', error);
        res.status(500).json({ error: 'Failed to update subscription plan.' });
      }
    }
  );

  app.put(
    '/api/admin/plans/:id/channels',
    requireAuth,
    requirePermission('MANAGE_SUBSCRIPTIONS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({ channelIds: z.array(z.string().uuid()) });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid channel list.' });

        const planId = String(req.params.id);
        await db.delete(planChannelInclusions).where(eq(planChannelInclusions.planId, planId));
        if (parsed.data.channelIds.length > 0) {
          await db.insert(planChannelInclusions).values(
            parsed.data.channelIds.map((channelId) => ({ planId, channelId }))
          );
        }

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_PLAN_CHANNEL_INCLUSIONS',
          entityType: 'SUBSCRIPTION_PLAN',
          entityId: planId,
          details: { channelIds: parsed.data.channelIds },
        });
        res.json({ updated: true, channelIds: parsed.data.channelIds });
      } catch (error) {
        console.error('Plan inclusions failed:', error);
        res.status(500).json({ error: 'Failed to update plan channels.' });
      }
    }
  );

  // Advertising Campaigns & Creatives
  app.post(
    '/api/admin/campaigns',
    requireAuth,
    requirePermission('MANAGE_ADS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          name: z.string().min(2),
          advertiserName: z.string().min(2),
          description: z.string().min(4),
          budgetAmount: z.number().int().min(0),
          currency: z.enum(['UGX', 'KES', 'USD']).default('UGX'),
          frequencyCapPerUser: z.number().int().min(1).max(100).default(5),
          status: z.enum(['ACTIVE', 'PAUSED', 'EXPIRED', 'DRAFT']).default('ACTIVE'),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid campaign fields.' });

        const now = new Date();
        const [created] = await db
          .insert(adCampaigns)
          .values({
            ...parsed.data,
            startsAt: now,
            endsAt: new Date(now.getTime() + 90 * 86400_000),
          })
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'CREATE_AD_CAMPAIGN',
          entityType: 'AD_CAMPAIGN',
          entityId: created.id,
          details: { name: created.name, advertiser: created.advertiserName },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Create campaign failed:', error);
        res.status(500).json({ error: 'Failed to create campaign.' });
      }
    }
  );

  app.patch(
    '/api/admin/campaigns/:id',
    requireAuth,
    requirePermission('MANAGE_ADS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          status: z.enum(['ACTIVE', 'PAUSED', 'EXPIRED', 'DRAFT']).optional(),
          frequencyCapPerUser: z.number().int().min(1).optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid campaign update.' });

        const id = String(req.params.id);
        const [updated] = await db
          .update(adCampaigns)
          .set(parsed.data)
          .where(eq(adCampaigns.id, id))
          .returning();
        if (!updated) return res.status(404).json({ error: 'Campaign not found.' });

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_AD_CAMPAIGN',
          entityType: 'AD_CAMPAIGN',
          entityId: id,
          details: parsed.data,
        });
        res.json(updated);
      } catch (error) {
        console.error('Update campaign failed:', error);
        res.status(500).json({ error: 'Failed to update campaign.' });
      }
    }
  );

  app.post(
    '/api/admin/ads',
    requireAuth,
    requirePermission('MANAGE_ADS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          campaignId: z.string().uuid(),
          title: z.string().min(2),
          description: z.string().min(4),
          placement: z.enum([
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
          ]),
          mediaType: z.enum(['IMAGE', 'VIDEO']).default('IMAGE'),
          mediaUrl: z.string().min(1),
          destinationUrl: z.string().min(1),
          durationSeconds: z.number().int().min(3).max(60).default(10),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid advertisement payload.' });

        const [created] = await db.insert(advertisements).values(parsed.data).returning();
        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'CREATE_ADVERTISEMENT',
          entityType: 'ADVERTISEMENT',
          entityId: created.id,
          details: { title: created.title, placement: created.placement },
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Create ad failed:', error);
        res.status(500).json({ error: 'Failed to create advertisement.' });
      }
    }
  );

  // Licensing Governance
  app.patch(
    '/api/admin/licenses/:id',
    requireAuth,
    requirePermission('MANAGE_LICENSING'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          status: z.enum(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'REVOKED']).optional(),
          distributionAllowed: z.boolean().optional(),
          monetizationAllowed: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid license update.' });

        const id = String(req.params.id);
        const [updated] = await db
          .update(licenses)
          .set(parsed.data)
          .where(eq(licenses.id, id))
          .returning();
        if (!updated) return res.status(404).json({ error: 'License not found.' });

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_CONTENT_LICENSE',
          entityType: 'LICENSE',
          entityId: id,
          details: parsed.data,
        });
        res.json(updated);
      } catch (error) {
        console.error('Update license failed:', error);
        res.status(500).json({ error: 'Failed to update license.' });
      }
    }
  );

  // Notifications & Platform Settings
  app.post(
    '/api/admin/notifications',
    requireAuth,
    requirePermission('MANAGE_USERS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          title: z.string().min(2),
          body: z.string().min(4),
          category: z.string().default('PLATFORM'),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid notification.' });

        const [created] = await db.insert(notifications).values(parsed.data).returning();
        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'BROADCAST_NOTIFICATION',
          entityType: 'NOTIFICATION',
          entityId: created.id,
          details: parsed.data,
        });
        res.status(201).json(created);
      } catch (error) {
        console.error('Broadcast notification failed:', error);
        res.status(500).json({ error: 'Failed to send notification.' });
      }
    }
  );

  app.put(
    '/api/admin/settings',
    requireAuth,
    requirePermission('MANAGE_SETTINGS'),
    async (req: AuthRequest, res: Response) => {
      try {
        const schema = z.object({
          key: z.string().min(2),
          valueJson: z.record(z.string(), z.unknown()),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Invalid settings payload.' });

        const [saved] = await db
          .insert(platformSettings)
          .values({
            key: parsed.data.key,
            valueJson: parsed.data.valueJson,
            updatedByUid: req.dbUser!.uid,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: {
              valueJson: parsed.data.valueJson,
              updatedByUid: req.dbUser!.uid,
              updatedAt: new Date(),
            },
          })
          .returning();

        await recordAuditLog({
          actorUid: req.dbUser!.uid,
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'UPDATE_PLATFORM_SETTINGS',
          entityType: 'SETTING',
          entityId: parsed.data.key,
          details: parsed.data.valueJson,
        });
        res.json(saved);
      } catch (error) {
        console.error('Update settings failed:', error);
        res.status(500).json({ error: 'Failed to save platform settings.' });
      }
    }
  );
}
