import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { API_FEATURES_ENABLED, resolveAssetPath } from '../config/appMode';
import { resolveDemoPlayback } from '../data/demoCatalog';
import { apiUrl } from '../lib/api';
import type { AdCreativeItem, CurrencyCode, EntitlementInfo, PlanSummary } from '../types/kasuku';
import { formatCurrency, sanitizeExternalUrl } from '../utils/format';

export interface PlaybackTarget {
  mediaType: 'MOVIE' | 'EPISODE' | 'LIVE_EVENT' | 'YOUTUBE_VIDEO' | 'YOUTUBE_LIVE';
  mediaId: string;
  title: string;
  thumbnailUrl: string;
  nextEpisode?: {
    mediaId: string;
    title: string;
    thumbnailUrl: string;
  } | null;
}

interface PlayerModalProps {
  target: PlaybackTarget | null;
  authToken: string | null;
  displayCurrency: CurrencyCode;
  onClose: () => void;
  onSelectPlan: (plan: PlanSummary) => void;
  onSelectTarget: (next: PlaybackTarget) => void;
  onTrackProgress?: (
    mediaType: string,
    mediaId: string,
    title: string,
    thumbnailUrl: string,
    positionSeconds: number,
    durationSeconds: number
  ) => void;
}

interface AuthResponse {
  authorized: boolean;
  sourceType?: string;
  title?: string;
  posterUrl?: string;
  embedUrl?: string;
  signedStreamUrl?: string;
  quality?: string;
  availableResolutions?: string[];
  durationSeconds?: number;
  channelName?: string;
  channelTier?: string;
  prerollAd?: AdCreativeItem | null;
  entitlement?: EntitlementInfo;
  reasonCode?: string;
  message?: string;
}

export function PlayerModal({
  target,
  authToken,
  displayCurrency,
  onClose,
  onSelectPlan,
  onSelectTarget,
  onTrackProgress,
}: PlayerModalProps) {
  const [quality, setQuality] = useState<'360p' | '480p' | '720p' | '1080p'>('720p');
  const [loading, setLoading] = useState(false);
  const [authData, setAuthData] = useState<AuthResponse | null>(null);
  const [streamVerified, setStreamVerified] = useState<{
    protocol: string;
    adaptiveBitrates: Array<{ label: string; kbps: number }>;
  } | null>(null);
  const [adRemaining, setAdRemaining] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [positionSec, setPositionSec] = useState(0);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setLoading(true);
    setAuthData(null);
    setStreamVerified(null);
    setPositionSec(0);

    if (!API_FEATURES_ENABLED) {
      const demoAuth = resolveDemoPlayback(target, quality);
      setAuthData(demoAuth);
      setAdRemaining(0);
      if (demoAuth.authorized) {
        setStreamVerified({
          protocol: 'HLS Demo',
          adaptiveBitrates: [
            { label: '360p (Data Saver)', kbps: 650 },
            { label: '480p (Standard)', kbps: 1200 },
            { label: '720p (HD)', kbps: 2800 },
            { label: '1080p (Full HD)', kbps: 5200 },
          ],
        });
      }
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    fetch(apiUrl('/api/playback/authorize'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mediaType: target.mediaType,
        mediaId: target.mediaId,
        quality,
      }),
    })
      .then(async (r) => {
        const data = (await r.json()) as AuthResponse;
        if (!active) return;
        setAuthData(data);

        if (data.authorized && data.prerollAd) {
          setAdRemaining(Math.min(5, data.prerollAd.durationSeconds || 5));
          fetch(apiUrl('/api/ads/track'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
            body: JSON.stringify({
              adId: data.prerollAd.id,
              eventType: 'IMPRESSION',
              placement: 'PREROLL',
            }),
          }).catch(() => {});
        } else {
          setAdRemaining(0);
        }

        if (data.authorized && data.signedStreamUrl) {
          const manifestResp = await fetch(apiUrl(data.signedStreamUrl));
          if (manifestResp.ok) {
            const m = await manifestResp.json();
            if (active) setStreamVerified(m.streamManifest);
          }
        }
      })
      .catch(() => {
        if (active) {
          setAuthData({
            authorized: false,
            message: 'Network error while verifying playback authorization.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target, authToken, quality]);

  useEffect(() => {
    if (adRemaining <= 0) return;
    const t = setTimeout(() => setAdRemaining((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [adRemaining]);

  useEffect(() => {
    if (!target || !authData?.authorized || adRemaining > 0 || !playing) return;
    if (authData.sourceType === 'YOUTUBE_VIDEO' || authData.sourceType === 'YOUTUBE_LIVE') return;

    const interval = setInterval(() => {
      setPositionSec((prev) => {
        const next = prev + 1;
        const duration = authData.durationSeconds || 3600;
        if (next % 10 === 0 && onTrackProgress) {
          onTrackProgress(
            target.mediaType,
            target.mediaId,
            target.title,
            target.thumbnailUrl,
            next,
            duration
          );
        }
        return Math.min(next, duration);
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [target, authData, adRemaining, playing, onTrackProgress]);

  if (!target) return null;

  const isYoutube =
    authData?.sourceType === 'YOUTUBE_VIDEO' || authData?.sourceType === 'YOUTUBE_LIVE';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Player: ${target.title}`}
    >
      <div className="w-full max-w-5xl bg-[#11131A] ring-1 ring-white/10 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[94vh] flex flex-col">
        <div className="sm:hidden w-10 h-1 bg-zinc-700 rounded-full mx-auto mt-2.5 shrink-0" aria-hidden="true" />
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-base sm:text-lg text-zinc-100 truncate">
              {target.title}
            </h2>
            {authData?.channelName && (
              <p className="text-xs text-zinc-400">
                {authData.channelTier === 'PRIMARY' ? 'Flagship YouTube Channel' : 'Partner YouTube Channel'} ·{' '}
                {authData.channelName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 text-zinc-300 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {loading ? (
            <div className="aspect-video w-full bg-zinc-950 flex flex-col items-center justify-center gap-3 p-6">
              <div className="h-8 w-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
              <p className="text-sm text-zinc-400">Verifying license, entitlement & signed stream token...</p>
            </div>
          ) : !authData?.authorized ? (
            <div className="p-6 sm:p-10 bg-zinc-950 flex flex-col items-center text-center gap-5">
              <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                {authData?.reasonCode === 'YOUTUBE_UNAVAILABLE' ||
                authData?.entitlement?.reasonCode === 'LICENSE_EXPIRED' ? (
                  <AlertTriangle className="h-7 w-7" />
                ) : (
                  <Lock className="h-7 w-7" />
                )}
              </div>
              <div className="max-w-xl space-y-2">
                <h3 className="font-display text-xl font-semibold text-zinc-100">
                  {authData?.reasonCode === 'YOUTUBE_UNAVAILABLE'
                    ? 'YouTube Stream Unavailable'
                    : authData?.entitlement?.reasonCode === 'LICENSE_EXPIRED'
                    ? 'Distribution License Expired'
                    : 'Subscription Required to Stream'}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {authData?.message ||
                    authData?.entitlement?.message ||
                    'Your current plan does not cover this content.'}
                </p>
              </div>

              {authData?.entitlement?.qualifyingPlans &&
                authData.entitlement.qualifyingPlans.length > 0 && (
                  <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2 text-left">
                    {authData.entitlement.qualifyingPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="p-4 rounded-xl bg-[#14171F] border border-white/10 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-semibold text-zinc-100">
                              {plan.name}
                            </span>
                            <span className="font-mono-tabular text-sm font-semibold text-amber-400">
                              {formatCurrency(plan.promoPrice ?? plan.price, displayCurrency)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 mt-1">{plan.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!API_FEATURES_ENABLED}
                          onClick={() => API_FEATURES_ENABLED && onSelectPlan(plan)}
                          className={`w-full min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                            API_FEATURES_ENABLED
                              ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-400 cursor-not-allowed opacity-70'
                          }`}
                        >
                          {API_FEATURES_ENABLED
                            ? 'Subscribe with Mobile Money or Card'
                            : 'Subscriptions Disabled (Demo Mode)'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ) : isYoutube && authData.embedUrl ? (
            <div className="bg-black">
              <div className="aspect-video w-full">
                <iframe
                  src={authData.embedUrl}
                  title={target.title}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div className="px-5 py-3 bg-[#14171F] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Official YouTube Playback · Zero third-party overlays or ad modification</span>
                <span>Authorized via KASUKU Channel Entitlement</span>
              </div>
            </div>
          ) : (
            <div className="bg-black">
              {adRemaining > 0 && authData.prerollAd ? (
                <div className="relative aspect-video w-full bg-zinc-950 flex flex-col justify-between p-6 overflow-hidden">
                  <img
                    src={target.thumbnailUrl}
                    alt={authData.prerollAd.title}
                    className="absolute inset-0 h-full w-full object-cover opacity-35"
                  />
                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-amber-300 bg-black/70 px-3 py-1 rounded">
                      Sponsored Pre-Roll (KASUKU Licensed Media Only) · {adRemaining}s
                    </span>
                    <button
                      type="button"
                      onClick={() => setAdRemaining(0)}
                      className="min-h-[36px] px-3 rounded-lg bg-zinc-900/90 border border-white/15 text-xs text-zinc-200 hover:bg-zinc-800 flex items-center gap-1.5"
                    >
                      <span>Skip Ad</span>
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="relative z-10 max-w-lg bg-black/75 backdrop-blur-md border border-white/10 rounded-xl p-4 space-y-2">
                    <h4 className="font-display font-semibold text-zinc-100">
                      {authData.prerollAd.title}
                    </h4>
                    <p className="text-xs text-zinc-300">{authData.prerollAd.description}</p>
                    <a
                      href={sanitizeExternalUrl(authData.prerollAd.destinationUrl)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        fetch(apiUrl('/api/ads/track'), {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            adId: authData.prerollAd!.id,
                            eventType: 'CLICK',
                            placement: 'PREROLL',
                          }),
                        }).catch(() => {});
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      <span>Learn more</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="relative aspect-video w-full bg-zinc-950 overflow-hidden flex flex-col justify-end">
                  <img
                    src={resolveAssetPath(authData.posterUrl || target.thumbnailUrl)}
                    alt={target.title}
                    className="absolute inset-0 h-full w-full object-cover opacity-75"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/40" />

                  <div className="relative z-10 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-emerald-400">
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          Signed HLS Stream Verified · {streamVerified?.protocol ?? 'HLS'} ({quality})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
                        <label htmlFor="quality-select" className="sr-only">
                          Video Quality
                        </label>
                        <select
                          id="quality-select"
                          value={quality}
                          onChange={(e) =>
                            setQuality(e.target.value as '360p' | '480p' | '720p' | '1080p')
                          }
                          className="bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="360p">360p (Data Saver)</option>
                          <option value="480p">480p (Standard)</option>
                          <option value="720p">720p (HD)</option>
                          <option value="1080p">1080p (Full HD)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <input
                        type="range"
                        aria-label="Playback position"
                        min={0}
                        max={authData.durationSeconds || 3600}
                        value={positionSec}
                        onChange={(e) => setPositionSec(Number(e.target.value))}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setPlaying((p) => !p)}
                            className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
                          >
                            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                            <span>{playing ? 'Pause' : 'Resume'}</span>
                          </button>
                          <span className="font-mono-tabular text-xs text-zinc-300">
                            {Math.floor(positionSec / 60)}:
                            {String(positionSec % 60).padStart(2, '0')} /{' '}
                            {Math.floor((authData.durationSeconds || 3600) / 60)}:00
                          </span>
                        </div>

                        {target.nextEpisode && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectTarget({
                                mediaType: 'EPISODE',
                                mediaId: target.nextEpisode!.mediaId,
                                title: target.nextEpisode!.title,
                                thumbnailUrl: target.nextEpisode!.thumbnailUrl,
                                nextEpisode: null,
                              })
                            }
                            className="min-h-[40px] px-3.5 rounded-lg bg-zinc-900 border border-white/15 hover:border-amber-500/40 text-xs font-medium text-zinc-100 flex items-center gap-1.5"
                          >
                            <SkipForward className="h-3.5 w-3.5 text-amber-400" />
                            <span>Next Episode</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
