import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Crown,
  Film,
  Home,
  Lock,
  LogOut,
  Play,
  Radio,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  Tv,
  User as UserIcon,
  Youtube,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CheckoutModal } from './components/CheckoutModal';
import { MediaCard } from './components/MediaCard';
import { PlayerModal, type PlaybackTarget } from './components/PlayerModal';
import { auth, googleAuthProvider } from './lib/firebase';
import type {
  CatalogResponse,
  CurrencyCode,
  PlanSummary,
  SeriesItem,
  UserMeResponse,
} from './types/kasuku';
import { formatCompactNumber, formatCurrency, formatDuration, sanitizeExternalUrl } from './utils/format';

type SectionId =
  | 'home'
  | 'movies'
  | 'series'
  | 'channels'
  | 'live'
  | 'mylist'
  | 'subscriptions'
  | 'profile'
  | 'admin';

export default function App() {
  const [section, setSection] = useState<SectionId>('home');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [me, setMe] = useState<UserMeResponse | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('UGX');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedSeries, setSelectedSeries] = useState<SeriesItem | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);

  const [playerTarget, setPlayerTarget] = useState<PlaybackTarget | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<PlanSummary | null>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchCatalog = useCallback(async (token: string | null) => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch('/api/catalog', { headers });
      if (!resp.ok) throw new Error('Unable to load streaming catalog.');
      const data = (await resp.json()) as CatalogResponse;
      setCatalog(data);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const fetchMe = useCallback(async (token: string | null) => {
    if (!token) {
      setMe(null);
      return;
    }
    try {
      const resp = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as UserMeResponse;
        setMe(data);
        if (data.user.preferredCurrency) {
          setCurrency(data.user.preferredCurrency);
        }
      }
    } catch {
      // Keep session graceful
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const token = await user.getIdToken();
        setAuthToken(token);
        await Promise.all([fetchCatalog(token), fetchMe(token)]);
      } else {
        setAuthToken(null);
        setMe(null);
        await fetchCatalog(null);
      }
    });
    return () => unsub();
  }, [fetchCatalog, fetchMe]);

  async function handleSignIn() {
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setAuthToken(token);
      await Promise.all([fetchCatalog(token), fetchMe(token)]);
      showToast(`Signed in as ${cred.user.displayName || cred.user.email}`);
    } catch {
      showToast('Google sign-in was cancelled or blocked.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setAuthToken(null);
    setMe(null);
    setSection('home');
    await fetchCatalog(null);
    showToast('Signed out.');
  }

  async function handleToggleWatchlist(mediaType: 'MOVIE' | 'SERIES' | 'CHANNEL', mediaId: string) {
    if (!authToken) {
      showToast('Sign in with Google to save titles to My List.');
      return;
    }
    const resp = await fetch('/api/watchlist/toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ mediaType, mediaId }),
    });
    if (resp.ok) {
      const data = await resp.json();
      await fetchMe(authToken);
      showToast(data.saved ? 'Saved to My List.' : 'Removed from My List.');
    }
  }

  async function handleToggleReminder(liveEventId: string) {
    if (!authToken) {
      showToast('Sign in to set live broadcast reminders.');
      return;
    }
    const resp = await fetch('/api/reminders/toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ liveEventId }),
    });
    if (resp.ok) {
      const data = await resp.json();
      await fetchMe(authToken);
      showToast(data.reminded ? 'Live reminder set.' : 'Reminder removed.');
    }
  }

  const handleTrackProgress = useCallback(
    async (
      mediaType: string,
      mediaId: string,
      title: string,
      thumbnailUrl: string,
      positionSeconds: number,
      durationSeconds: number
    ) => {
      if (!authToken) return;
      await fetch('/api/watch-history', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          mediaType,
          mediaId,
          title,
          thumbnailUrl,
          positionSeconds,
          durationSeconds,
        }),
      }).catch(() => {});
    },
    [authToken]
  );

  const savedSet = useMemo(() => {
    const s = new Set<string>();
    for (const item of me?.watchlist ?? []) {
      s.add(`${item.mediaType}:${item.mediaId}`);
    }
    return s;
  }, [me]);

  const reminderSet = useMemo(() => {
    return new Set((me?.reminders ?? []).map((r) => r.liveEventId));
  }, [me]);

  const filteredMovies = useMemo(() => {
    const list = catalog?.movies ?? [];
    return list.filter((m) => {
      const matchesGenre = selectedGenre === 'All' || m.genre === selectedGenre;
      const matchesQuery =
        !searchQuery.trim() ||
        m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.genre.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesGenre && matchesQuery;
    });
  }, [catalog, selectedGenre, searchQuery]);

  const filteredSeries = useMemo(() => {
    const list = catalog?.series ?? [];
    return list.filter((s) => {
      const matchesGenre = selectedGenre === 'All' || s.genre === selectedGenre;
      const matchesQuery =
        !searchQuery.trim() ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.genre.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesGenre && matchesQuery;
    });
  }, [catalog, selectedGenre, searchQuery]);

  const filteredPartners = useMemo(() => {
    const list = catalog?.partnerChannels ?? [];
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [catalog, searchQuery]);

  if (section === 'admin') {
    return (
      <AdminDashboard
        authToken={authToken}
        userRole={me?.user.role ?? 'USER'}
        userEmail={me?.user.email ?? firebaseUser?.email ?? 'Guest'}
        displayCurrency={currency}
        onBackToViewer={() => setSection('home')}
        onRequireSignIn={handleSignIn}
        onCatalogChanged={() => fetchCatalog(authToken)}
      />
    );
  }

  const activeLiveYoutube = catalog?.youtubeLiveEvents.find((l) => l.status === 'LIVE');
  const activeOwnedLive = catalog?.liveEvents.find((l) => l.status === 'LIVE');

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] pb-20 md:pb-8">
      {/* Sticky Top Bar Contract: 3 Zones (Wordmark — 5 Links — 1 Primary Action) */}
      <header className="sticky top-0 z-40 bg-[#09090B]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setSection('home')}
            className="flex items-center gap-2.5 font-display font-bold text-base sm:text-lg tracking-tight text-amber-400 whitespace-nowrap shrink-0"
          >
            <span className="h-9 w-9 rounded-full overflow-hidden bg-black border border-amber-500/40 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg"
                alt="KASUKU MOBILE logo"
                className="h-full w-full object-cover scale-[1.24]"
              />
            </span>
            <span>KASUKU MOBILE</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400" aria-label="Primary navigation">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'movies', label: 'Movies' },
                { id: 'series', label: 'TV Series' },
                { id: 'channels', label: 'Channels' },
                { id: 'live', label: 'Live' },
              ] as const
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setSection(nav.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  section === nav.id
                    ? 'text-zinc-100 border-amber-500'
                    : 'border-transparent hover:text-zinc-100'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => setSection('profile')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#14171F] border border-white/15 hover:border-amber-500/50 text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0"
              >
                {me?.user.displayName?.split(' ')[0] || 'Account'}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignIn}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Workspace Bar (Search + My List + Plans + Currency + Admin) */}
      <div className="border-b border-white/[0.06] bg-[#0E1015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search movies, series, and channels"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, series, YouTube channels..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSection('mylist')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                section === 'mylist'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              My List
            </button>
            <button
              type="button"
              onClick={() => setSection('subscriptions')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                section === 'subscriptions'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              Subscriptions
            </button>
            <button
              type="button"
              onClick={() => setSection('profile')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                section === 'profile'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              Profile
            </button>
            <label htmlFor="currency-switcher" className="sr-only">
              Currency
            </label>
            <select
              id="currency-switcher"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="min-h-[38px] px-2.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-200 font-mono-tabular"
            >
              <option value="UGX">UGX</option>
              <option value="KES">KES</option>
              <option value="USD">USD</option>
            </select>
            <button
              type="button"
              onClick={() => setSection('admin')}
              className="min-h-[38px] px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 bg-[#14171F] border border-amber-500/40 text-zinc-100 px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl"
        >
          {toast}
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-12">
        {loadingCatalog ? (
          <div className="space-y-6">
            <div className="h-[340px] rounded-2xl bg-[#14171F] animate-pulse" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-[3/4] rounded-xl bg-[#14171F] animate-pulse" />
              ))}
            </div>
          </div>
        ) : catalogError ? (
          <div className="p-8 rounded-2xl bg-[#14171F] border border-red-500/30 text-center space-y-3">
            <p className="text-sm text-red-300">{catalogError}</p>
            <button
              type="button"
              onClick={() => fetchCatalog(authToken)}
              className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : !catalog ? null : (
          <>
            {/* HOME VIEW */}
            {section === 'home' && (
              <>
                {/* Hero Banner */}
                <section className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#14171F] min-h-[380px] md:min-h-[440px] flex items-end">
                  <img
                    src="/src/assets/images/hero_kasuku_flagship_1796110116581.jpg"
                    alt="KASUKU MOBILE Flagship Broadcast Studio"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/65 to-black/20" />
                  <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-4">
                    <div className="text-xs font-medium text-amber-400 tracking-wide">
                      KASUKU Originals · Flagship Network · East Africa
                    </div>
                    <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-50 text-balance leading-[1.1]">
                      Cinema, Flagship Broadcasts & Partner Channels
                    </h1>
                    <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
                      Stream KASUKU TV live, unlock curated East African films and multi-season series, or subscribe directly to independent partner YouTube channels.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {activeOwnedLive ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPlayerTarget({
                              mediaType: 'LIVE_EVENT',
                              mediaId: activeOwnedLive.id,
                              title: activeOwnedLive.title,
                              thumbnailUrl: activeOwnedLive.thumbnailUrl,
                            })
                          }
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Play className="h-4 w-4" fill="currentColor" />
                          <span>Watch Live Gala</span>
                        </button>
                      ) : (
                        catalog.movies[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              setPlayerTarget({
                                mediaType: 'MOVIE',
                                mediaId: catalog.movies[0].id,
                                title: catalog.movies[0].title,
                                thumbnailUrl: catalog.movies[0].backdropUrl,
                              })
                            }
                            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold flex items-center gap-2 transition-colors"
                          >
                            <Play className="h-4 w-4" fill="currentColor" />
                            <span>Stream {catalog.movies[0].title}</span>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => setSection('subscriptions')}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 text-zinc-100 text-sm font-medium transition-colors"
                      >
                        Explore Packages
                      </button>
                    </div>
                  </div>
                </section>

                {/* Flagship YouTube Channel Showcase */}
                {catalog.primaryChannel && (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-amber-400">Flagship YouTube Channel</p>
                        <h2 className="font-display text-2xl font-bold text-zinc-100">
                          {catalog.primaryChannel.name}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection('channels')}
                        className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <span>All Channels</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
                      <div className="flex items-center gap-4">
                        <span className="h-16 w-16 rounded-full overflow-hidden bg-black border border-amber-500/35 shrink-0 flex items-center justify-center">
                          <img
                            src={catalog.primaryChannel.logoUrl}
                            alt={catalog.primaryChannel.name}
                            className="h-full w-full object-cover scale-[1.24]"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-semibold text-base text-zinc-100 line-clamp-1">
                            {catalog.primaryChannel.name}
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {catalog.primaryChannel.handle} ·{' '}
                            {formatCompactNumber(catalog.primaryChannel.subscriberCount)} subscribers · Free Flagship
                          </p>
                          <p className="text-xs text-zinc-300 mt-2 line-clamp-2">
                            {catalog.primaryChannel.description}
                          </p>
                        </div>
                      </div>

                      <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {catalog.primaryChannel.videos
                          .filter((v) => v.availability === 'AVAILABLE')
                          .slice(0, 2)
                          .map((video) => (
                            <button
                              key={video.id}
                              type="button"
                              onClick={() =>
                                setPlayerTarget({
                                  mediaType: 'YOUTUBE_VIDEO',
                                  mediaId: video.id,
                                  title: video.title,
                                  thumbnailUrl: video.thumbnailUrl,
                                })
                              }
                              className="w-full flex items-center gap-3 p-3 rounded-xl bg-zinc-950/70 hover:bg-zinc-900 border border-white/[0.06] text-left transition-colors"
                            >
                              <img
                                src={video.thumbnailUrl}
                                alt={video.title}
                                className="h-14 w-24 rounded-lg object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-zinc-100 line-clamp-2">
                                  {video.title}
                                </div>
                                <div className="text-[11px] text-zinc-400 mt-1">
                                  {video.category} · {video.durationText}
                                </div>
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>
                  </section>
                )}

                {/* Continue Watching (Authenticated) */}
                {me && me.watchHistory.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-display text-xl font-bold text-zinc-100">Continue Watching</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {me.watchHistory.slice(0, 4).map((item) => {
                        const pct = Math.min(
                          100,
                          Math.round((item.positionSeconds / Math.max(1, item.durationSeconds)) * 100)
                        );
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              setPlayerTarget({
                                mediaType: item.mediaType as PlaybackTarget['mediaType'],
                                mediaId: item.mediaId,
                                title: item.title,
                                thumbnailUrl: item.thumbnailUrl,
                              })
                            }
                            className="text-left rounded-xl bg-[#14171F] border border-white/[0.08] overflow-hidden hover:border-amber-500/40 transition-colors"
                          >
                            <div className="aspect-video relative">
                              <img src={item.thumbnailUrl} alt={item.title} className="h-full w-full object-cover" />
                              <div className="absolute inset-x-0 bottom-0 h-1 bg-zinc-800">
                                <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                            <div className="p-3">
                              <div className="text-sm font-semibold text-zinc-100 truncate">{item.title}</div>
                              <div className="text-xs text-zinc-400 mt-0.5">{pct}% watched</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Live Now (Owned + Authorized YouTube Lives) */}
                <section className="space-y-4">
                  <div className="flex items-end justify-between">
                    <h2 className="font-display text-xl font-bold text-zinc-100">Live Now & Upcoming</h2>
                    <button
                      type="button"
                      onClick={() => setSection('live')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      All Live Events
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {catalog.liveEvents.map((ev) => (
                      <MediaCard
                        key={ev.id}
                        aspect="landscape"
                        title={ev.title}
                        imageUrl={ev.thumbnailUrl}
                        isLive={ev.status === 'LIVE'}
                        isLocked={!ev.entitlement.allowed}
                        metadataLine={
                          ev.status === 'LIVE'
                            ? `${ev.viewerCount.toLocaleString()} watching · ${ev.isPaid ? formatCurrency(ev.ticketPrice, currency) : 'Free Broadcast'}`
                            : `Scheduled · ${ev.isPaid ? formatCurrency(ev.ticketPrice, currency) : 'Free'}`
                        }
                        onPlay={() =>
                          setPlayerTarget({
                            mediaType: 'LIVE_EVENT',
                            mediaId: ev.id,
                            title: ev.title,
                            thumbnailUrl: ev.thumbnailUrl,
                          })
                        }
                      />
                    ))}
                    {activeLiveYoutube && (
                      <MediaCard
                        aspect="landscape"
                        title={activeLiveYoutube.title}
                        imageUrl={activeLiveYoutube.thumbnailUrl}
                        isLive={true}
                        isLocked={!activeLiveYoutube.entitlement?.allowed}
                        metadataLine={`${activeLiveYoutube.channelName} · YouTube Live`}
                        onPlay={() =>
                          setPlayerTarget({
                            mediaType: 'YOUTUBE_LIVE',
                            mediaId: activeLiveYoutube.id,
                            title: activeLiveYoutube.title,
                            thumbnailUrl: activeLiveYoutube.thumbnailUrl,
                          })
                        }
                      />
                    )}
                  </div>
                </section>

                {/* Independent Sponsored Promo Banner (Non-YouTube Placement) */}
                {catalog.ads.homePromo && (
                  <section className="rounded-2xl bg-[#14171F] border border-amber-500/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0 w-full flex-1">
                      <img
                        src={catalog.ads.homePromo.mediaUrl}
                        alt={catalog.ads.homePromo.title}
                        className="h-28 w-full sm:h-16 sm:w-28 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-medium text-amber-400">Sponsored Placement</span>
                        <h3 className="font-display font-semibold text-base text-zinc-100 sm:truncate leading-snug">
                          {catalog.ads.homePromo.title}
                        </h3>
                        <p className="text-xs text-zinc-400 line-clamp-2 sm:line-clamp-1 mt-0.5">
                          {catalog.ads.homePromo.description}
                        </p>
                      </div>
                    </div>
                    <a
                      href={sanitizeExternalUrl(catalog.ads.homePromo.destinationUrl)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        fetch('/api/ads/track', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            adId: catalog.ads.homePromo!.id,
                            eventType: 'CLICK',
                            placement: 'HOME_PROMO',
                          }),
                        }).catch(() => {});
                      }}
                      className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0 flex items-center justify-center"
                    >
                      Learn More
                    </a>
                  </section>
                )}

                {/* Featured Movies */}
                <section className="space-y-4">
                  <div className="flex items-end justify-between">
                    <h2 className="font-display text-xl font-bold text-zinc-100">Featured Movies</h2>
                    <button
                      type="button"
                      onClick={() => setSection('movies')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      Browse Movies
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {filteredMovies.map((movie) => (
                      <MediaCard
                        key={movie.id}
                        title={movie.title}
                        imageUrl={movie.posterUrl}
                        isLocked={!movie.entitlement.allowed}
                        isSaved={savedSet.has(`MOVIE:${movie.id}`)}
                        metadataLine={`${movie.genre} · ${movie.releaseYear} · ${formatDuration(movie.durationSeconds)} · ${
                          movie.accessType === 'FREE' ? 'Free' : 'Premium'
                        }`}
                        onPlay={() =>
                          setPlayerTarget({
                            mediaType: 'MOVIE',
                            mediaId: movie.id,
                            title: movie.title,
                            thumbnailUrl: movie.backdropUrl,
                          })
                        }
                        onToggleSave={() => handleToggleWatchlist('MOVIE', movie.id)}
                      />
                    ))}
                  </div>
                </section>

                {/* Partner YouTube Channels */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="font-display text-xl font-bold text-zinc-100">
                        Featured Partner YouTube Channels
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Subscribe to individual channels or unlock every approved partner with KASUKU Complete.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('channels')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 shrink-0"
                    >
                      Explore Channels
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {filteredPartners.map((ch) => (
                      <div
                        key={ch.id}
                        className="p-4 rounded-xl bg-[#14171F] border border-white/[0.08] flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={ch.logoUrl}
                            alt={ch.name}
                            className="h-12 w-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="font-display font-semibold text-sm text-zinc-100 truncate">
                              {ch.name}
                            </h3>
                            <p className="text-xs text-zinc-400">
                              {ch.category} · {ch.isFree ? 'Free Channel' : `${formatCurrency(ch.standalonePrice, currency)}/mo`}
                            </p>
                          </div>
                        </div>
                        <p className="text-xs text-zinc-300 line-clamp-2">{ch.description}</p>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <span className="text-xs text-zinc-400">
                            {ch.entitlement.allowed ? 'Authorized' : 'Subscription Locked'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (ch.videos[0]) {
                                setPlayerTarget({
                                  mediaType: 'YOUTUBE_VIDEO',
                                  mediaId: ch.videos[0].id,
                                  title: `${ch.name} — ${ch.videos[0].title}`,
                                  thumbnailUrl: ch.videos[0].thumbnailUrl,
                                });
                              } else {
                                setSection('channels');
                              }
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold"
                          >
                            {ch.entitlement.allowed ? 'Open Channel' : 'Unlock Channel'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* MOVIES SECTION */}
            {section === 'movies' && (
              <section className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h1 className="font-display text-2xl font-bold text-zinc-100">Movies Catalog</h1>
                  <div className="flex flex-wrap gap-1.5">
                    {['All', 'Thriller', 'Drama', 'Documentary'].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setSelectedGenre(g)}
                        className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors ${
                          selectedGenre === g
                            ? 'bg-amber-500 text-zinc-950 font-semibold'
                            : 'bg-[#14171F] text-zinc-300 border border-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {filteredMovies.map((movie) => (
                    <MediaCard
                      key={movie.id}
                      title={movie.title}
                      imageUrl={movie.posterUrl}
                      isLocked={!movie.entitlement.allowed}
                      isSaved={savedSet.has(`MOVIE:${movie.id}`)}
                      metadataLine={`${movie.genre} · ${movie.releaseYear} · ${formatDuration(movie.durationSeconds)} · ${movie.ageRating}`}
                      onPlay={() =>
                        setPlayerTarget({
                          mediaType: 'MOVIE',
                          mediaId: movie.id,
                          title: movie.title,
                          thumbnailUrl: movie.backdropUrl,
                        })
                      }
                      onToggleSave={() => handleToggleWatchlist('MOVIE', movie.id)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* TV SERIES SECTION */}
            {section === 'series' && (
              <section className="space-y-6">
                <h1 className="font-display text-2xl font-bold text-zinc-100">TV Series</h1>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {filteredSeries.map((s) => {
                    const activeSeasonId =
                      selectedSeries?.id === s.id && selectedSeasonId
                        ? selectedSeasonId
                        : s.seasons[0]?.id;
                    const activeSeason =
                      s.seasons.find((sn) => sn.id === activeSeasonId) ?? s.seasons[0];

                    return (
                      <div
                        key={s.id}
                        className="rounded-2xl bg-[#14171F] border border-white/[0.08] overflow-hidden"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3">
                          <img
                            src={s.posterUrl}
                            alt={s.title}
                            className="h-56 sm:h-full w-full object-cover"
                          />
                          <div className="sm:col-span-2 p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h2 className="font-display text-xl font-bold text-zinc-100">
                                  {s.title}
                                </h2>
                                <p className="text-xs text-zinc-400">
                                  {s.genre} · {s.releaseYear} · {s.seasons.length} Seasons · {s.ageRating}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleWatchlist('SERIES', s.id)}
                                aria-label={`Save ${s.title} to My List`}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-zinc-900 border border-white/10 text-zinc-200"
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  fill={savedSet.has(`SERIES:${s.id}`) ? 'currentColor' : 'none'}
                                />
                              </button>
                            </div>
                            <p className="text-xs text-zinc-300 leading-relaxed">{s.description}</p>

                            <div className="flex gap-2 pt-1">
                              {s.seasons.map((sn) => (
                                <button
                                  key={sn.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedSeries(s);
                                    setSelectedSeasonId(sn.id);
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                                    activeSeason?.id === sn.id
                                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                                      : 'bg-zinc-900 text-zinc-300'
                                  }`}
                                >
                                  Season {sn.seasonNumber}
                                </button>
                              ))}
                            </div>

                            <div className="space-y-2 pt-2">
                              {activeSeason?.episodes.map((ep, idx) => {
                                const nextEp = activeSeason.episodes[idx + 1];
                                return (
                                  <button
                                    key={ep.id}
                                    type="button"
                                    onClick={() =>
                                      setPlayerTarget({
                                        mediaType: 'EPISODE',
                                        mediaId: ep.id,
                                        title: `${s.title} · S${activeSeason.seasonNumber}E${ep.episodeNumber}: ${ep.title}`,
                                        thumbnailUrl: ep.thumbnailUrl,
                                        nextEpisode: nextEp
                                          ? {
                                              mediaId: nextEp.id,
                                              title: `${s.title} · S${activeSeason.seasonNumber}E${nextEp.episodeNumber}: ${nextEp.title}`,
                                              thumbnailUrl: nextEp.thumbnailUrl,
                                            }
                                          : null,
                                      })
                                    }
                                    className="w-full p-2.5 rounded-xl bg-zinc-950/70 hover:bg-zinc-900 border border-white/[0.06] flex items-center justify-between gap-3 text-left"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-zinc-100 truncate">
                                        {ep.episodeNumber}. {ep.title}
                                      </div>
                                      <div className="text-[11px] text-zinc-400">
                                        {formatDuration(ep.durationSeconds)}
                                      </div>
                                    </div>
                                    <Play className="h-4 w-4 text-amber-400 shrink-0" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* YOUTUBE CHANNELS SECTION (Flagship vs Partner Isolation) */}
            {section === 'channels' && (
              <section className="space-y-8">
                {catalog.primaryChannel && (
                  <div className="space-y-4">
                    <div>
                      <span className="text-xs font-medium text-amber-400">
                        Primary Flagship Channel
                      </span>
                      <h1 className="font-display text-2xl font-bold text-zinc-100">
                        {catalog.primaryChannel.name}
                      </h1>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {catalog.primaryChannel.videos.map((v) => (
                        <MediaCard
                          key={v.id}
                          aspect="landscape"
                          title={v.title}
                          imageUrl={v.thumbnailUrl}
                          actionLabel={v.availability === 'AVAILABLE' ? 'Play on YouTube' : 'Unavailable'}
                          metadataLine={`${v.category} · ${v.durationText} · ${
                            v.availability === 'AVAILABLE' ? 'Available' : v.availability
                          }`}
                          onPlay={() =>
                            setPlayerTarget({
                              mediaType: 'YOUTUBE_VIDEO',
                              mediaId: v.id,
                              title: v.title,
                              thumbnailUrl: v.thumbnailUrl,
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <span className="text-xs font-medium text-zinc-400">
                      Approved Commercial Partner Channels
                    </span>
                    <h2 className="font-display text-2xl font-bold text-zinc-100">
                      Partner YouTube Network
                    </h2>
                  </div>

                  <div className="space-y-6">
                    {filteredPartners.map((ch) => (
                      <div
                        key={ch.id}
                        className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5">
                            <img
                              src={ch.logoUrl}
                              alt={ch.name}
                              className="h-14 w-14 rounded-xl object-cover"
                            />
                            <div>
                              <h3 className="font-display text-lg font-bold text-zinc-100">
                                {ch.name}
                              </h3>
                              <p className="text-xs text-zinc-400">
                                {ch.handle} · {ch.category} ·{' '}
                                {ch.isFree
                                  ? 'Free Access'
                                  : `Standalone ${formatCurrency(ch.standalonePrice, currency)}/mo`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {!ch.entitlement.allowed && ch.entitlement.qualifyingPlans[0] && (
                              <button
                                type="button"
                                onClick={() => setCheckoutPlan(ch.entitlement.qualifyingPlans[0])}
                                className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold"
                              >
                                Subscribe to {ch.name.split(':')[0]}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleWatchlist('CHANNEL', ch.id)}
                              className="min-h-[40px] px-3 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200"
                            >
                              {savedSet.has(`CHANNEL:${ch.id}`) ? 'Saved' : 'Save Channel'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {ch.videos.map((v) => (
                            <MediaCard
                              key={v.id}
                              aspect="landscape"
                              title={v.title}
                              imageUrl={v.thumbnailUrl}
                              isLocked={!ch.entitlement.allowed}
                              metadataLine={`${v.category} · ${v.durationText}`}
                              onPlay={() =>
                                setPlayerTarget({
                                  mediaType: 'YOUTUBE_VIDEO',
                                  mediaId: v.id,
                                  title: `${ch.name} — ${v.title}`,
                                  thumbnailUrl: v.thumbnailUrl,
                                })
                              }
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* LIVE STREAMING SECTION */}
            {section === 'live' && (
              <section className="space-y-8">
                <div className="space-y-4">
                  <h1 className="font-display text-2xl font-bold text-zinc-100">
                    KASUKU Live Events & Broadcasts
                  </h1>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {catalog.liveEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl bg-[#14171F] border border-white/[0.08] overflow-hidden flex flex-col justify-between"
                      >
                        <div className="relative aspect-video">
                          <img src={ev.thumbnailUrl} alt={ev.title} className="h-full w-full object-cover" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                          {ev.status === 'LIVE' && (
                            <span className="absolute top-3 left-3 bg-red-600 text-white text-[11px] font-semibold px-2.5 py-1 rounded">
                              LIVE NOW
                            </span>
                          )}
                        </div>
                        <div className="p-5 space-y-3">
                          <h2 className="font-display text-lg font-bold text-zinc-100">{ev.title}</h2>
                          <p className="text-xs text-zinc-400">{ev.description}</p>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                            <span className="text-xs text-amber-400 font-mono-tabular">
                              {ev.isPaid ? formatCurrency(ev.ticketPrice, currency) : 'Free Broadcast'}
                            </span>
                            <div className="flex gap-2">
                              {ev.status === 'SCHEDULED' && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleReminder(ev.id)}
                                  className="min-h-[40px] px-3.5 rounded-lg bg-zinc-900 border border-white/15 text-xs text-zinc-200 flex items-center gap-1.5"
                                >
                                  <Bell className="h-3.5 w-3.5" />
                                  <span>{reminderSet.has(ev.id) ? 'Reminder On' : 'Remind Me'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerTarget({
                                    mediaType: 'LIVE_EVENT',
                                    mediaId: ev.id,
                                    title: ev.title,
                                    thumbnailUrl: ev.thumbnailUrl,
                                  })
                                }
                                className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold"
                              >
                                {ev.entitlement.allowed ? 'Watch Broadcast' : 'Get Event Pass'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="font-display text-xl font-bold text-zinc-100">
                    YouTube Live Discovery
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {catalog.youtubeLiveEvents.map((yl) => (
                      <MediaCard
                        key={yl.id}
                        aspect="landscape"
                        title={yl.title}
                        imageUrl={yl.thumbnailUrl}
                        isLive={yl.status === 'LIVE'}
                        isLocked={!yl.entitlement?.allowed}
                        metadataLine={`${yl.channelName} · ${yl.status}`}
                        onPlay={() =>
                          setPlayerTarget({
                            mediaType: 'YOUTUBE_LIVE',
                            mediaId: yl.id,
                            title: yl.title,
                            thumbnailUrl: yl.thumbnailUrl,
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* MY LIST SECTION */}
            {section === 'mylist' && (
              <section className="space-y-6">
                <h1 className="font-display text-2xl font-bold text-zinc-100">My List</h1>
                {!authToken ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center space-y-3">
                    <p className="text-sm text-zinc-300">Sign in with Google to save movies, series, and channels to your personal watchlist.</p>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="min-h-[42px] px-5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold"
                    >
                      Sign In with Google
                    </button>
                  </div>
                ) : (me?.watchlist.length ?? 0) === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                    Your list is empty. Tap the bookmark icon on any movie, series, or channel to save it here.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {catalog.movies
                      .filter((m) => savedSet.has(`MOVIE:${m.id}`))
                      .map((m) => (
                        <MediaCard
                          key={m.id}
                          title={m.title}
                          imageUrl={m.posterUrl}
                          isSaved={true}
                          isLocked={!m.entitlement.allowed}
                          metadataLine={`${m.genre} · ${m.releaseYear}`}
                          onPlay={() =>
                            setPlayerTarget({
                              mediaType: 'MOVIE',
                              mediaId: m.id,
                              title: m.title,
                              thumbnailUrl: m.backdropUrl,
                            })
                          }
                          onToggleSave={() => handleToggleWatchlist('MOVIE', m.id)}
                        />
                      ))}
                  </div>
                )}
              </section>
            )}

            {/* SUBSCRIPTIONS & PACKAGES SECTION */}
            {section === 'subscriptions' && (
              <section className="space-y-8">
                <div className="space-y-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-100">
                    Packages & Individual Channel Subscriptions
                  </h1>
                  <p className="text-sm text-zinc-400 max-w-2xl">
                    Choose a full KASUKU package or subscribe directly to an individual partner YouTube channel. Pay securely with MTN Mobile Money, Airtel Money, M-Pesa, or Card.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {catalog.hydratedPlans.map((plan) => {
                    const isOwned = me?.subscriptions.some(
                      (s) => s.planId === plan.id && s.status === 'ACTIVE'
                    );
                    return (
                      <div
                        key={plan.id}
                        className={`p-5 rounded-2xl border flex flex-col justify-between gap-5 ${
                          plan.slug === 'kasuku-complete'
                            ? 'bg-[#171A24] border-amber-500/50'
                            : 'bg-[#14171F] border-white/[0.08]'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-amber-400">
                              {plan.planType === 'CHANNEL'
                                ? 'Single Channel Pass'
                                : plan.planType === 'EVENT'
                                ? 'Live Event Pass'
                                : 'Platform Package'}
                            </span>
                            {isOwned && (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                Active Plan
                              </span>
                            )}
                          </div>
                          <h2 className="font-display text-xl font-bold text-zinc-100">{plan.name}</h2>
                          <div className="font-mono-tabular text-2xl font-bold text-zinc-50">
                            {formatCurrency(plan.promoPrice ?? plan.price, currency)}
                            <span className="text-xs font-normal text-zinc-400">
                              {' '}
                              / {(plan.billingPeriod ?? 'MONTHLY').toLowerCase().replace('_', '-')}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{plan.description}</p>
                          <ul className="pt-2 space-y-1 text-xs text-zinc-300">
                            <li>Max Video Quality: {plan.maxQuality}</li>
                            <li>Profiles: Up to {plan.maxProfiles}</li>
                            <li>
                              Movies & Series: {plan.includesMovies || plan.includesSeries ? 'Included' : 'Not Included'}
                            </li>
                            <li>
                              Partner Channels:{' '}
                              {plan.includesAllChannels
                                ? 'All Approved Channels'
                                : plan.includedChannelIds.length > 0
                                ? `${plan.includedChannelIds.length} Specific Channel`
                                : 'Free Channels Only'}
                            </li>
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCheckoutPlan(plan)}
                          className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                            plan.slug === 'kasuku-complete'
                              ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                              : 'bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-100'
                          }`}
                        >
                          {isOwned ? 'Extend / Manage' : plan.price === 0 ? 'Activate Basic' : 'Subscribe Now'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* PROFILE & ACCOUNT SECTION */}
            {section === 'profile' && (
              <section className="space-y-6 max-w-4xl">
                <h1 className="font-display text-2xl font-bold text-zinc-100">Account & Profiles</h1>
                {!firebaseUser ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] space-y-4">
                    <h2 className="font-display text-lg font-semibold text-zinc-100">
                      Sign in to KASUKU MOBILE
                    </h2>
                    <p className="text-sm text-zinc-400">
                      Access your viewer profiles, active channel and package subscriptions, Mobile Money payment history, and account controls.
                    </p>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold"
                    >
                      Continue with Google
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="font-display text-lg font-bold text-zinc-100">
                          {me?.user.displayName ?? firebaseUser.displayName}
                        </div>
                        <div className="text-xs text-zinc-400">
                          {me?.user.email ?? firebaseUser.email} · Role: {me?.user.role ?? 'USER'}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {me?.user.role !== 'USER' && (
                          <button
                            type="button"
                            onClick={() => setSection('admin')}
                            className="min-h-[40px] px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Crown className="h-4 w-4" />
                            <span>Open Admin Console</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="min-h-[40px] px-4 rounded-lg bg-zinc-900 border border-white/15 text-xs text-zinc-200 flex items-center gap-1.5"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>

                    {/* Viewer Profiles */}
                    <div className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] space-y-4">
                      <h2 className="font-display text-base font-semibold text-zinc-100">
                        Viewer Profiles
                      </h2>
                      <div className="flex flex-wrap gap-3">
                        {(me?.profiles ?? []).map((pr) => (
                          <div
                            key={pr.id}
                            className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-white/10 flex items-center gap-3 text-xs"
                          >
                            <span
                              className="h-6 w-6 rounded-full flex items-center justify-center text-zinc-950 font-bold"
                              style={{ backgroundColor: pr.avatarColor }}
                            >
                              {pr.name[0]}
                            </span>
                            <span>{pr.name}</span>
                          </div>
                        ))}
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!authToken || !newProfileName.trim()) return;
                          await fetch('/api/me/profiles', {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${authToken}`,
                            },
                            body: JSON.stringify({ name: newProfileName.trim() }),
                          });
                          setNewProfileName('');
                          await fetchMe(authToken);
                        }}
                        className="flex gap-2 max-w-sm"
                      >
                        <input
                          type="text"
                          value={newProfileName}
                          onChange={(e) => setNewProfileName(e.target.value)}
                          placeholder="Add profile name"
                          className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold"
                        >
                          Add
                        </button>
                      </form>
                    </div>

                    {/* Active Subscriptions & Payment History */}
                    <div className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] space-y-3">
                      <h2 className="font-display text-base font-semibold text-zinc-100">
                        My Subscriptions & Payment History
                      </h2>
                      {(me?.subscriptions ?? []).length === 0 ? (
                        <p className="text-xs text-zinc-400">No active paid subscriptions yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {me!.subscriptions.map((sub) => {
                            const plan = catalog.hydratedPlans.find((p) => p.id === sub.planId);
                            return (
                              <div
                                key={sub.id}
                                className="p-3 rounded-xl bg-zinc-950 border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
                              >
                                <div>
                                  <div className="font-semibold text-zinc-100">
                                    {plan?.name ?? 'Subscription'} · {sub.status}
                                  </div>
                                  <div className="text-zinc-400 font-mono-tabular">
                                    Expires {new Date(sub.expiresAt).toLocaleDateString()}
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  {sub.status === 'ACTIVE' ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await fetch(`/api/subscriptions/${sub.id}/cancel`, {
                                          method: 'POST',
                                          headers: { Authorization: `Bearer ${authToken}` },
                                        });
                                        await Promise.all([fetchMe(authToken), fetchCatalog(authToken)]);
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300"
                                    >
                                      Cancel
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await fetch(`/api/subscriptions/${sub.id}/renew`, {
                                          method: 'POST',
                                          headers: { Authorization: `Bearer ${authToken}` },
                                        });
                                        await Promise.all([fetchMe(authToken), fetchCatalog(authToken)]);
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold"
                                    >
                                      Renew
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Account Deletion */}
                    <div className="p-5 rounded-2xl bg-[#14171F] border border-red-500/20 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-red-300">
                          Delete Account
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Deactivate your profile, cancel active renewals, and anonymize personal records.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!authToken) return;
                          await fetch('/api/me', {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${authToken}` },
                          });
                          await handleSignOut();
                        }}
                        className="min-h-[40px] px-4 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-xs font-semibold text-red-300 flex items-center gap-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Account</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (<= 15% sticky cap with top bar, >= 44px touch targets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#09090B]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'movies', label: 'Movies', icon: Film },
            { id: 'channels', label: 'Channels', icon: Youtube },
            { id: 'live', label: 'Live', icon: Radio },
            { id: 'profile', label: 'Profile', icon: UserIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-amber-400' : 'text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <PlayerModal
        target={playerTarget}
        authToken={authToken}
        displayCurrency={currency}
        onClose={() => setPlayerTarget(null)}
        onSelectPlan={(plan) => {
          setPlayerTarget(null);
          setCheckoutPlan(plan);
        }}
        onSelectTarget={(next) => setPlayerTarget(next)}
        onTrackProgress={handleTrackProgress}
      />

      <CheckoutModal
        plan={checkoutPlan}
        authToken={authToken}
        displayCurrency={currency}
        onClose={() => setCheckoutPlan(null)}
        onRequireSignIn={handleSignIn}
        onCompleted={() => Promise.all([fetchCatalog(authToken), fetchMe(authToken)])}
      />
    </div>
  );
}
