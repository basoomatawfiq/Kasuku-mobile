import { useState } from 'react';
import { Bookmark, Film, Lock, Play } from 'lucide-react';
import { resolveAssetPath } from '../config/appMode';

interface MediaCardProps {
  title: string;
  imageUrl: string;
  metadataLine: string;
  aspect?: 'poster' | 'landscape';
  isLocked?: boolean;
  isLive?: boolean;
  isSaved?: boolean;
  actionLabel?: string;
  onPlay: () => void;
  onToggleSave?: () => void;
  className?: string;
}

export function MediaCard({
  title,
  imageUrl,
  metadataLine,
  aspect = 'poster',
  isLocked = false,
  isLive = false,
  isSaved = false,
  actionLabel,
  onPlay,
  onToggleSave,
  className = '',
}: MediaCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className={`group flex flex-col gap-2.5 ${className}`}>
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-[#14171F] ring-1 ring-white/[0.08] transition-all duration-300 ease-cinema group-hover:ring-amber-500/45 group-hover:shadow-xl group-hover:shadow-black/60 ${
          aspect === 'poster' ? 'aspect-[3/4]' : 'aspect-video'
        }`}
      >
        <button
          type="button"
          onClick={onPlay}
          aria-label={`${actionLabel ?? (isLocked ? 'Unlock' : 'Watch')} ${title}`}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {!imgError && imageUrl ? (
            <img
              src={resolveAssetPath(imageUrl)}
              alt={title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-cinema group-hover:scale-[1.04]"
            />
          ) : (
            <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-black p-4 text-center">
              <Film className="h-7 w-7 text-amber-500/70 mb-2" aria-hidden="true" />
              <span className="text-xs text-zinc-400 font-medium line-clamp-2">{title}</span>
            </div>
          )}

          {/* Subtle cinematic vignette scrim — preserves artwork clarity */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20 opacity-85 group-hover:opacity-100 transition-opacity duration-300" />

          {/* Live broadcast indicator strictly for live streams */}
          {isLive && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600/95 backdrop-blur-sm px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide text-white shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
              <span>LIVE</span>
            </div>
          )}

          {/* Subtle glass play / unlock trigger in bottom corner */}
          <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
            {aspect === 'landscape' ? (
              <span className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/15 group-hover:bg-amber-500 group-hover:border-amber-400 group-hover:text-zinc-950 text-xs font-semibold text-zinc-100 transition-colors duration-200">
                {isLocked ? (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                )}
                <span>{actionLabel ?? (isLocked ? 'Unlock' : 'Watch')}</span>
              </span>
            ) : (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 backdrop-blur-md border border-white/20 group-hover:bg-amber-500 group-hover:border-amber-400 group-hover:text-zinc-950 text-zinc-100 transition-all duration-200">
                {isLocked ? (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" aria-hidden="true" />
                )}
              </span>
            )}
          </div>
        </button>

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            aria-label={isSaved ? `Remove ${title} from My List` : `Save ${title} to My List`}
            className={`absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
              isSaved
                ? 'bg-amber-500 border-amber-400 text-zinc-950'
                : 'bg-black/55 border-white/15 text-zinc-100 hover:bg-black/80 hover:border-white/30'
            }`}
          >
            <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      {/* Editorial unboxed metadata below poster */}
      <div className="px-0.5 flex flex-col gap-0.5">
        <button
          type="button"
          onClick={onPlay}
          className="text-left font-display font-semibold text-[15px] leading-snug text-zinc-100 group-hover:text-amber-400 transition-colors line-clamp-1"
        >
          {title}
        </button>
        <p className="text-xs text-zinc-400 line-clamp-1 flex items-center gap-1.5">
          {isLocked && <Lock className="h-3 w-3 text-amber-400 shrink-0" aria-hidden="true" />}
          <span className="truncate">{metadataLine}</span>
        </p>
      </div>
    </article>
  );
}
