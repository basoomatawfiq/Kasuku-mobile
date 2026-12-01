import { useState } from 'react';
import { Bookmark, Film, Lock, Play } from 'lucide-react';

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
}: MediaCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="group flex flex-col gap-2.5 bg-[#14171F] border border-white/[0.08] rounded-xl overflow-hidden transition-colors hover:border-amber-500/40">
      <div
        className={`relative w-full overflow-hidden bg-zinc-900 ${
          aspect === 'poster' ? 'aspect-[3/4]' : 'aspect-video'
        }`}
      >
        {!imgError && imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-black p-4 text-center">
            <Film className="h-7 w-7 text-amber-500/70 mb-2" aria-hidden="true" />
            <span className="text-xs text-zinc-400 font-medium line-clamp-2">{title}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

        {isLive && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600 px-2.5 py-1 rounded text-[11px] font-semibold tracking-wide text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
            <span>LIVE</span>
          </div>
        )}

        {isLocked && !isLive && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-black/75 backdrop-blur-sm border border-amber-500/30 px-2.5 py-1 rounded text-[11px] font-medium text-amber-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>Subscription</span>
          </div>
        )}

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            aria-label={isSaved ? `Remove ${title} from My List` : `Save ${title} to My List`}
            className={`absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border transition-colors ${
              isSaved
                ? 'bg-amber-500 border-amber-400 text-zinc-950'
                : 'bg-black/65 border-white/15 text-zinc-200 hover:bg-black/85'
            }`}
          >
            <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        )}

        <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
          <button
            type="button"
            onClick={onPlay}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
            <span>{actionLabel ?? (isLocked ? 'Unlock' : 'Watch')}</span>
          </button>
        </div>
      </div>

      <div className="px-3.5 pb-3.5 flex flex-col gap-1">
        <button
          type="button"
          onClick={onPlay}
          className="text-left font-display font-semibold text-[15px] leading-snug text-zinc-100 hover:text-amber-400 transition-colors line-clamp-1"
        >
          {title}
        </button>
        <p className="text-xs text-zinc-400 line-clamp-1">{metadataLine}</p>
      </div>
    </article>
  );
}
