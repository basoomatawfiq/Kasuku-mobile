import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { youtubeChannels, youtubeLiveEvents, youtubeVideos } from '../db/schema.ts';

interface YouTubeSyncResult {
  synced: boolean;
  source: 'YOUTUBE_DATA_API' | 'CACHED_CATALOG';
  message: string;
  quotaUsed: number;
}

export async function syncYouTubeChannelMetadata(channelDbId: string): Promise<YouTubeSyncResult> {
  const rows = await db
    .select()
    .from(youtubeChannels)
    .where(eq(youtubeChannels.id, channelDbId));

  if (rows.length === 0) {
    throw new Error('YouTube channel not found.');
  }

  const channel = rows[0];
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (!apiKey) {
    await db
      .update(youtubeChannels)
      .set({ lastSyncedAt: new Date() })
      .where(eq(youtubeChannels.id, channelDbId));

    return {
      synced: true,
      source: 'CACHED_CATALOG',
      message:
        'YOUTUBE_API_KEY is not configured; refreshed local cached sync timestamp cleanly without external API calls.',
      quotaUsed: 0,
    };
  }

  try {
    const channelResp = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(
        channel.youtubeChannelId
      )}&key=${encodeURIComponent(apiKey)}`
    );

    if (!channelResp.ok) {
      throw new Error(`YouTube Data API returned ${channelResp.status}`);
    }

    const data = (await channelResp.json()) as {
      items?: Array<{
        snippet?: { title?: string; description?: string; thumbnails?: { high?: { url?: string } } };
        statistics?: { subscriberCount?: string };
      }>;
    };

    const item = data.items?.[0];
    if (item) {
      await db
        .update(youtubeChannels)
        .set({
          name: item.snippet?.title || channel.name,
          description: item.snippet?.description || channel.description,
          subscriberCount: item.statistics?.subscriberCount
            ? Number(item.statistics.subscriberCount)
            : channel.subscriberCount,
          lastSyncedAt: new Date(),
        })
        .where(eq(youtubeChannels.id, channelDbId));
    }

    return {
      synced: true,
      source: 'YOUTUBE_DATA_API',
      message: 'Synchronized channel metadata from YouTube Data API v3.',
      quotaUsed: 1,
    };
  } catch (error) {
    console.error('YouTube sync warning:', error);
    return {
      synced: false,
      source: 'CACHED_CATALOG',
      message: 'YouTube API sync fell back to cached catalog metadata.',
      quotaUsed: 0,
    };
  }
}

export function buildOfficialYouTubeEmbedUrl(youtubeVideoId: string): string {
  const cleanId = youtubeVideoId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1&playsinline=1`;
}

export async function getYouTubeChannelContent(channelId: string) {
  const [videos, lives] = await Promise.all([
    db.select().from(youtubeVideos).where(eq(youtubeVideos.channelId, channelId)),
    db.select().from(youtubeLiveEvents).where(eq(youtubeLiveEvents.channelId, channelId)),
  ]);
  return { videos, lives };
}
