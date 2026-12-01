import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Crown,
  Download,
  Film,
  Home,
  Lock,
  LogOut,
  Play,
  Radio,
  Search,
  Shield,
  Trash2,
  Tv,
  User as UserIcon,
  Youtube,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CheckoutModal } from './components/CheckoutModal';
import { DownloadAppModal, OfflineIndicator } from './components/DownloadAppModal';
import { MediaCard } from './components/MediaCard';
import { PlayerModal, type PlaybackTarget } from './components/PlayerModal';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  API_FEATURES_ENABLED,
  isSectionAvailable,
  resolveAssetPath,
  type ViewerSectionId,
} from './config/appMode';
import { DEMO_CATALOG } from './data/demoCatalog';
import { apiUrl } from './lib/api';
import { auth, googleAuthProvider } from './lib/firebase';
import type {
  CatalogResponse,
  CurrencyCode,
  PlanSummary,
  SeriesItem,
  UserMeResponse,
} from './types/kasuku';
import { formatCompactNumber, formatCurrency, formatDuration, sanitizeExternalUrl } from './utils/format';

type SectionId = ViewerSectionId;

export default function App() {
  const [section, setSection] = useState<SectionId>('home');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(
    API_FEATURES_ENABLED ? null : DEMO_CATALOG
  );
  const [loadingCatalog, setLoadingCatalog] = useState(API_FEATURES_ENABLED);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const navigateSection = useCallback((next: SectionId) => {
    if (!isSectionAvailable(next, API_FEATURES_ENABLED)) {
      return;
    }
    setSection(next);
  }, []);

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
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();
  const showDownloadCta = !pwa.isInstalled || Boolean(pwa.apkDownloadUrl);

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
      const resp = await fetch(apiUrl('/api/catalog'), { headers });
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
      const resp = await fetch(apiUrl('/api/me'), {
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
    if (!API_FEATURES_ENABLED) {
      setCatalog(DEMO_CATALOG);
      setLoadingCatalog(false);
      setCatalogError(null);
      return;
    }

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
    if (!API_FEATURES_ENABLED) return;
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
    const resp = await fetch(apiUrl('/api/watchlist/toggle'), {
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
    const resp = await fetch(apiUrl('/api/reminders/toggle'), {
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
      await fetch(apiUrl('/api/watch-history'), {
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

  if (API_FEATURES_ENABLED && section === 'admin') {
    return (
      <AdminDashboard
        authToken={authToken}
        userRole={me?.user.role ?? 'USER'}
        userEmail={me?.user.email ?? firebaseUser?.email ?? 'Guest'}
        displayCurrency={currency}
        onBackToViewer={() => navigateSection('home')}
        onRequireSignIn={handleSignIn}
        onCatalogChanged={() => fetchCatalog(authToken)}
      />
    );
  }

  const activeLiveYoutube = catalog?.youtubeLiveEvents.find((l) => l.status === 'LIVE');
  const activeOwnedLive = catalog?.liveEvents.find((l) => l.status === 'LIVE');

  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#F4F4F5] pb-20 md:pb-8">
      {/* Atmospheric Interface Background Image */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src="./assets/aistudio/photo-output-2-edited-scaled_4b0d928d.webp"
          alt=""
          className="h-full w-full object-cover object-[50%_5%] opacity-[0.15] scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#09090B]/75 via-[#09090B]/88 to-[#09090B]" />
      </div>

      {/* Sticky Top Bar Contract: 3 Zones (Logo+Title — 5 Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-40 bg-[#09090B]/80 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => navigateSection('home')}
            className="flex items-center gap-2 sm:gap-2.5 font-display font-bold text-sm sm:text-lg tracking-tight text-amber-400 whitespace-nowrap shrink-0"
          >
            <span className="h-8 w-8 sm:h-9 sm:w-9 rounded-full overflow-hidden bg-black ring-1 ring-amber-500/45 shrink-0 flex items-center justify-center shadow-sm">
              <img
                src="./assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg"
                alt="KASUKU MOBILE logo"
                className="h-full w-full object-cover scale-[1.24]"
              />
            </span>
            <span>KASUKU MOBILE</span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400" aria-label="Primary navigation">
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
                onClick={() => navigateSection(nav.id)}
                className={`whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                  section === nav.id
                    ? 'text-zinc-50 border-amber-500'
                    : 'border-transparent hover:text-zinc-100'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
            {showDownloadCta && (
              <button
                type="button"
                onClick={() => setDownloadModalOpen(true)}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-amber-500/15 hover:bg-amber-500/25 ring-1 ring-amber-500/40 text-[11px] sm:text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 transition-colors flex items-center gap-1 sm:gap-1.5"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Download App</span>
                <span className="sm:hidden">Get App</span>
              </button>
            )}
            {firebaseUser && API_FEATURES_ENABLED ? (
              <button
                type="button"
                onClick={() => navigateSection('profile')}
                className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] ring-1 ring-white/15 text-[11px] sm:text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0 transition-colors"
              >
                {me?.user.displayName?.split(' ')[0] || 'Account'}
              </button>
            ) : (
              <button
                type="button"
                disabled={!API_FEATURES_ENABLED || authBusy}
                aria-disabled={!API_FEATURES_ENABLED}
                title={!API_FEATURES_ENABLED ? 'Sign In deactivated for demo APK' : undefined}
                onClick={handleSignIn}
                className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors shadow-sm flex items-center gap-1 sm:gap-1.5 ${
                  API_FEATURES_ENABLED
                    ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                    : 'bg-white/[0.06] ring-1 ring-white/10 text-zinc-500 opacity-55 cursor-not-allowed'
                }`}
              >
                {!API_FEATURES_ENABLED && <Lock className="h-3 w-3" aria-hidden="true" />}
                <span>{authBusy ? 'Signing In...' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 bg-[#14171F]/95 backdrop-blur-md ring-1 ring-amber-500/40 text-zinc-100 px-4 py-2.5 rounded-xl text-xs font-medium shadow-2xl"
        >
          {toast}
        </div>
      )}

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-0 sm:pt-6 pb-8 space-y-10 sm:space-y-12">
        {/* Discovery & Quick-Access Strip for non-home views */}
        {section !== 'home' && (
          <div className="pt-4 sm:pt-0">
            <div className="rounded-2xl bg-[#11131A]/90 ring-1 ring-white/[0.08] p-2 sm:px-3 sm:py-2 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-0 md:max-w-md">
                <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search movies, series, and channels"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies, series, YouTube channels..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-zinc-950/90 border border-white/[0.07] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5">
                <button
                  type="button"
                  disabled={!API_FEATURES_ENABLED}
                  aria-disabled={!API_FEATURES_ENABLED}
                  title={!API_FEATURES_ENABLED ? 'My List deactivated for demo APK' : undefined}
                  onClick={() => navigateSection('mylist')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 transition-colors ${
                    !API_FEATURES_ENABLED
                      ? 'text-zinc-500 bg-white/[0.02] opacity-45 cursor-not-allowed'
                      : section === 'mylist'
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                      : 'text-zinc-300 bg-white/[0.03] sm:bg-transparent hover:bg-white/[0.05]'
                  }`}
                >
                  {!API_FEATURES_ENABLED && <Lock className="h-3 w-3" aria-hidden="true" />}
                  <span>My List</span>
                </button>
                <button
                  type="button"
                  disabled={!API_FEATURES_ENABLED}
                  aria-disabled={!API_FEATURES_ENABLED}
                  title={!API_FEATURES_ENABLED ? 'Subscriptions deactivated for demo APK' : undefined}
                  onClick={() => navigateSection('subscriptions')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 transition-colors ${
                    !API_FEATURES_ENABLED
                      ? 'text-zinc-500 bg-white/[0.02] opacity-45 cursor-not-allowed'
                      : section === 'subscriptions'
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                      : 'text-zinc-300 bg-white/[0.03] sm:bg-transparent hover:bg-white/[0.05]'
                  }`}
                >
                  {!API_FEATURES_ENABLED && <Lock className="h-3 w-3" aria-hidden="true" />}
                  <span>Subscriptions</span>
                </button>
                <label htmlFor="currency-switcher-sub" className="sr-only">
                  Currency
                </label>
                <select
                  id="currency-switcher-sub"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-zinc-950/90 border border-white/[0.07] text-xs text-zinc-200 font-mono-tabular"
                >
                  <option value="UGX">UGX</option>
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                </select>
                <button
                  type="button"
                  disabled={!API_FEATURES_ENABLED}
                  aria-disabled={!API_FEATURES_ENABLED}
                  title={!API_FEATURES_ENABLED ? 'Admin Console deactivated for demo APK' : undefined}
                  onClick={() => navigateSection('admin')}
                  className={`min-h-[38px] px-3 rounded-xl ring-1 ring-white/10 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    API_FEATURES_ENABLED
                      ? 'bg-white/[0.05] hover:bg-white/[0.1] text-amber-300'
                      : 'bg-white/[0.02] text-zinc-500 opacity-45 cursor-not-allowed'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {loadingCatalog ? (
          <div className="space-y-6 pt-4 sm:pt-0">
            <div className="h-[420px] rounded-3xl bg-[#14171F] animate-pulse" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-[3/4] rounded-2xl bg-[#14171F] animate-pulse" />
              ))}
            </div>
          </div>
        ) : catalogError ? (
          <div className="p-8 rounded-3xl bg-[#14171F] border border-red-500/30 text-center space-y-3">
            <p className="text-sm text-red-300">{catalogError}</p>
            <button
              type="button"
              onClick={() => fetchCatalog(authToken)}
              className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : !catalog ? null : (
          <>
            {/* HOME VIEW */}
            {section === 'home' && (
              <>
                {/* Hero Cinema Showcase — Edge-to-Edge on Mobile, Framed Stage on Desktop */}
                <section className="relative -mx-4 sm:mx-0 sm:rounded-3xl overflow-hidden sm:ring-1 sm:ring-white/[0.08] bg-[#11131A] min-h-[450px] sm:min-h-[500px] flex items-end">
                  <img
                    src="./assets/aistudio/photo-output-2-edited-scaled_4b0d928d.webp"
                    alt="KASUKU MOBILE Featured Broadcast"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover object-[50%_5%]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/75 to-black/25" />
                  <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#09090B]/90 via-[#09090B]/45 to-transparent" />
                  <div className="relative z-10 p-6 sm:p-10 md:p-12 max-w-2xl space-y-4">
                    <p className="text-xs font-medium text-amber-400 tracking-wide">
                      KASUKU Originals · Flagship Network · East Africa
                    </p>
                    <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-50 text-balance leading-[1.08]">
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
                          className="min-h-[46px] px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-amber-500/15"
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
                            className="min-h-[46px] px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-amber-500/15"
                          >
                            <Play className="h-4 w-4" fill="currentColor" />
                            <span>Stream {catalog.movies[0].title}</span>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={!API_FEATURES_ENABLED}
                        aria-disabled={!API_FEATURES_ENABLED}
                        title={!API_FEATURES_ENABLED ? 'Packages deactivated for demo APK' : undefined}
                        onClick={() => navigateSection('subscriptions')}
                        className={`min-h-[46px] px-6 py-2.5 rounded-full backdrop-blur-md ring-1 text-sm font-medium transition-colors flex items-center gap-2 ${
                          API_FEATURES_ENABLED
                            ? 'bg-white/[0.1] hover:bg-white/[0.16] ring-white/20 text-zinc-100'
                            : 'bg-white/[0.04] ring-white/10 text-zinc-500 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        {!API_FEATURES_ENABLED && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>Explore Packages</span>
                      </button>
                      {showDownloadCta && (
                        <button
                          type="button"
                          onClick={() => setDownloadModalOpen(true)}
                          className="min-h-[46px] px-6 py-2.5 rounded-full bg-white/[0.1] hover:bg-white/[0.16] backdrop-blur-md ring-1 ring-amber-400/40 text-amber-200 text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Download className="h-4 w-4 text-amber-400" aria-hidden="true" />
                          <span>Download App</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* Integrated Discovery, Watchlist, Currency & Admin Utility Strip */}
                <section aria-label="Catalog search and quick controls">
                  <div className="rounded-2xl bg-[#11131A]/95 ring-1 ring-white/[0.08] p-2.5 sm:px-3.5 sm:py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="relative flex-1 min-w-0 md:max-w-md">
                      <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search movies, series, and channels"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search movies, series, YouTube channels..."
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-zinc-950/90 border border-white/[0.07] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!API_FEATURES_ENABLED}
                        aria-disabled={!API_FEATURES_ENABLED}
                        title={!API_FEATURES_ENABLED ? 'My List deactivated for demo APK' : undefined}
                        onClick={() => navigateSection('mylist')}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          API_FEATURES_ENABLED
                            ? 'text-zinc-300 bg-white/[0.03] sm:bg-transparent hover:text-zinc-100 hover:bg-white/[0.05]'
                            : 'text-zinc-500 bg-white/[0.02] opacity-45 cursor-not-allowed'
                        }`}
                      >
                        {API_FEATURES_ENABLED ? (
                          <Bookmark className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>My List</span>
                      </button>
                      <button
                        type="button"
                        disabled={!API_FEATURES_ENABLED}
                        aria-disabled={!API_FEATURES_ENABLED}
                        title={!API_FEATURES_ENABLED ? 'Subscriptions deactivated for demo APK' : undefined}
                        onClick={() => navigateSection('subscriptions')}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          API_FEATURES_ENABLED
                            ? 'text-zinc-300 bg-white/[0.03] sm:bg-transparent hover:text-zinc-100 hover:bg-white/[0.05]'
                            : 'text-zinc-500 bg-white/[0.02] opacity-45 cursor-not-allowed'
                        }`}
                      >
                        {API_FEATURES_ENABLED ? (
                          <Crown className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Subscriptions</span>
                      </button>
                      <label htmlFor="currency-switcher" className="sr-only">
                        Currency
                      </label>
                      <select
                        id="currency-switcher"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                        className="min-h-[40px] px-3 rounded-xl bg-zinc-950/90 border border-white/[0.07] text-xs text-zinc-200 font-mono-tabular shrink-0"
                      >
                        <option value="UGX">UGX</option>
                        <option value="KES">KES</option>
                        <option value="USD">USD</option>
                      </select>
                      <button
                        type="button"
                        disabled={!API_FEATURES_ENABLED}
                        aria-disabled={!API_FEATURES_ENABLED}
                        title={!API_FEATURES_ENABLED ? 'Admin Console deactivated for demo APK' : undefined}
                        onClick={() => navigateSection('admin')}
                        className={`min-h-[40px] px-3.5 rounded-xl ring-1 ring-white/10 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          API_FEATURES_ENABLED
                            ? 'bg-white/[0.05] hover:bg-white/[0.1] text-amber-300'
                            : 'bg-white/[0.02] text-zinc-500 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Admin</span>
                      </button>
                    </div>
                  </div>
                  {searchQuery.trim() && (
                    <div className="mt-2.5 px-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                      <span>
                        Matching &ldquo;{searchQuery.trim()}&rdquo;: {filteredMovies.length} movies ·{' '}
                        {filteredSeries.length} series · {filteredPartners.length} partner channels
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="text-amber-400 hover:text-amber-300 font-medium"
                      >
                        Clear search
                      </button>
                    </div>
                  )}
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

                    <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#141721] to-[#0E1016] ring-1 ring-white/[0.08] grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
                      <div className="flex items-center gap-4">
                        <span className="h-16 w-16 rounded-full overflow-hidden bg-black ring-2 ring-amber-500/40 shrink-0 flex items-center justify-center shadow-lg shadow-amber-500/10">
                          <img
                            src={resolveAssetPath(catalog.primaryChannel.logoUrl)}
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
                              className="group w-full flex items-center gap-3.5 p-3 rounded-2xl bg-black/35 hover:bg-black/55 ring-1 ring-white/[0.07] hover:ring-amber-500/35 text-left transition-all"
                            >
                              <div className="relative h-14 w-24 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                                <img
                                  src={resolveAssetPath(video.thumbnailUrl)}
                                  alt={video.title}
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                  <span className="h-7 w-7 rounded-full bg-black/65 backdrop-blur-sm flex items-center justify-center text-white group-hover:bg-amber-500 group-hover:text-zinc-950 transition-colors">
                                    <Play className="h-3.5 w-3.5 translate-x-[0.5px]" fill="currentColor" />
                                  </span>
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-zinc-100 line-clamp-2 group-hover:text-amber-400 transition-colors">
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

                {/* Live Now (Owned + Authorized YouTube Lives) — Horizontal Snap Rail on Mobile */}
                <section className="space-y-4">
                  <div className="flex items-end justify-between">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-100">Live Now & Upcoming</h2>
                    <button
                      type="button"
                      onClick={() => setSection('live')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <span>All Live Events</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  {catalog.liveEvents.length === 0 && !activeLiveYoutube ? (
                    <div className="p-6 rounded-2xl bg-[#11131A] ring-1 ring-white/[0.08] text-sm text-zinc-400">
                      No live broadcasts are currently scheduled. Check back soon or browse channels.
                    </div>
                  ) : (
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-5 no-scrollbar">
                      {catalog.liveEvents.map((ev) => (
                        <MediaCard
                          key={ev.id}
                          className="snap-start shrink-0 w-[80vw] sm:w-[300px] md:w-auto"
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
                          className="snap-start shrink-0 w-[80vw] sm:w-[300px] md:w-auto"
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
                  )}
                </section>

                {/* Independent Sponsored Promo Banner (Non-YouTube Placement) */}
                {catalog.ads.homePromo && (
                  <section className="rounded-3xl bg-[#11131A] ring-1 ring-amber-500/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0 w-full flex-1">
                      <img
                        src={resolveAssetPath(catalog.ads.homePromo.mediaUrl)}
                        alt={catalog.ads.homePromo.title}
                        className="h-28 w-full sm:h-16 sm:w-28 rounded-2xl object-cover shrink-0"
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
                      target={catalog.ads.homePromo.destinationUrl.startsWith('#') ? undefined : '_blank'}
                      rel="noreferrer"
                      onClick={() => {
                        if (!API_FEATURES_ENABLED) return;
                        fetch(apiUrl('/api/ads/track'), {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            adId: catalog.ads.homePromo!.id,
                            eventType: 'CLICK',
                            placement: 'HOME_PROMO',
                          }),
                        }).catch(() => {});
                      }}
                      className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] ring-1 ring-white/15 text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0 flex items-center justify-center transition-colors"
                    >
                      Learn More
                    </a>
                  </section>
                )}

                {/* Featured Movies — Horizontal Poster Rail on Mobile, 4-Up Showcase on Desktop */}
                <section className="space-y-4">
                  <div className="flex items-end justify-between">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-100">Featured Movies</h2>
                    <button
                      type="button"
                      onClick={() => setSection('movies')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <span>Browse Movies</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  {filteredMovies.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#11131A] ring-1 ring-white/[0.08] text-sm text-zinc-400">
                      {searchQuery.trim()
                        ? 'No movies match your search.'
                        : 'No movies have been published to the catalog yet.'}
                    </div>
                  ) : (
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4 md:gap-5 no-scrollbar">
                      {filteredMovies.map((movie) => (
                        <MediaCard
                          key={movie.id}
                          className="snap-start shrink-0 w-[46vw] sm:w-[210px] md:w-auto"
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
                          onToggleSave={
                            API_FEATURES_ENABLED
                              ? () => handleToggleWatchlist('MOVIE', movie.id)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Partner YouTube Channels — Horizontal Peek on Mobile, 3-Column Grid on Desktop */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-100">
                        Featured Partner YouTube Channels
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Subscribe to individual channels or unlock every approved partner with KASUKU Complete.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateSection('channels')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 shrink-0 flex items-center gap-1"
                    >
                      <span>Explore Channels</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {filteredPartners.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#11131A] ring-1 ring-white/[0.08] text-sm text-zinc-400">
                      {searchQuery.trim()
                        ? 'No partner channels match your search.'
                        : 'No partner channels have been approved yet.'}
                    </div>
                  ) : (
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-5 no-scrollbar">
                      {filteredPartners.map((ch) => (
                        <div
                          key={ch.id}
                          className="snap-start shrink-0 w-[82vw] sm:w-[320px] md:w-auto p-5 rounded-2xl bg-[#11131A] ring-1 ring-white/[0.08] hover:ring-amber-500/35 transition-all flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-start gap-3.5">
                            <img
                              src={resolveAssetPath(ch.logoUrl)}
                              alt={ch.name}
                              className="h-12 w-12 rounded-2xl object-cover ring-1 ring-white/10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <h3 className="font-display font-semibold text-[15px] text-zinc-100 line-clamp-1">
                                {ch.name}
                              </h3>
                              <p className="text-xs text-zinc-400 mt-0.5">
                                {ch.category} · {ch.isFree ? 'Free Channel' : `${formatCurrency(ch.standalonePrice, currency)}/mo`}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">{ch.description}</p>
                          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                            <span className="text-xs text-zinc-400 flex items-center gap-1.5">
                              {!ch.entitlement.allowed && <Lock className="h-3 w-3 text-amber-400" aria-hidden="true" />}
                              <span>{ch.entitlement.allowed ? 'Authorized' : 'Channel Pass'}</span>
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
                              className="min-h-[38px] px-4 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors"
                            >
                              {ch.entitlement.allowed ? 'Open Channel' : 'Unlock Channel'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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

                {filteredMovies.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                    {searchQuery.trim() || selectedGenre !== 'All'
                      ? 'No movies match the selected filter.'
                      : 'No movies have been published yet. Administrators can upload movies from the Admin Console.'}
                  </div>
                ) : (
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
                        onToggleSave={
                          API_FEATURES_ENABLED
                            ? () => handleToggleWatchlist('MOVIE', movie.id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TV SERIES SECTION */}
            {section === 'series' && (
              <section className="space-y-6">
                <h1 className="font-display text-2xl font-bold text-zinc-100">TV Series</h1>
                {filteredSeries.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                    {searchQuery.trim()
                      ? 'No TV series match your search.'
                      : 'No TV series have been published yet.'}
                  </div>
                ) : (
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
                            src={resolveAssetPath(s.posterUrl)}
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
                              {API_FEATURES_ENABLED && (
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
                              )}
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
                )}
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

                  {filteredPartners.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                      {searchQuery.trim()
                        ? 'No partner YouTube channels match your search.'
                        : 'No approved partner YouTube channels have been published yet.'}
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {filteredPartners.map((ch) => (
                        <div
                          key={ch.id}
                          className="p-5 rounded-2xl bg-[#14171F] border border-white/[0.08] space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                              <img
                                src={resolveAssetPath(ch.logoUrl)}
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
                                  disabled={!API_FEATURES_ENABLED}
                                  aria-disabled={!API_FEATURES_ENABLED}
                                  onClick={() =>
                                    API_FEATURES_ENABLED &&
                                    setCheckoutPlan(ch.entitlement.qualifyingPlans[0])
                                  }
                                  className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold ${
                                    API_FEATURES_ENABLED
                                      ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                                      : 'bg-zinc-800 text-zinc-400 opacity-50 cursor-not-allowed'
                                  }`}
                                >
                                  Subscribe to {ch.name.split(':')[0]}
                                </button>
                              )}
                              {API_FEATURES_ENABLED && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleWatchlist('CHANNEL', ch.id)}
                                  className="min-h-[40px] px-3 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200"
                                >
                                  {savedSet.has(`CHANNEL:${ch.id}`) ? 'Saved' : 'Save Channel'}
                                </button>
                              )}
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
                  )}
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
                  {catalog.liveEvents.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                      No KASUKU live events are currently scheduled.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {catalog.liveEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-2xl bg-[#14171F] border border-white/[0.08] overflow-hidden flex flex-col justify-between"
                        >
                          <div className="relative aspect-video">
                            <img src={resolveAssetPath(ev.thumbnailUrl)} alt={ev.title} className="h-full w-full object-cover" />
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
                                {ev.status === 'SCHEDULED' && API_FEATURES_ENABLED && (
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
                  )}
                </div>

                <div className="space-y-4">
                  <h2 className="font-display text-xl font-bold text-zinc-100">
                    YouTube Live Discovery
                  </h2>
                  {catalog.youtubeLiveEvents.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                      No YouTube live streams are currently active.
                    </div>
                  ) : (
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
                  )}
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

                {catalog.hydratedPlans.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#14171F] border border-white/[0.08] text-center text-sm text-zinc-400">
                    No subscription packages have been configured yet.
                  </div>
                ) : (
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
                )}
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
                          await fetch(apiUrl('/api/me/profiles'), {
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
                                        await fetch(apiUrl(`/api/subscriptions/${sub.id}/cancel`), {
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
                                        await fetch(apiUrl(`/api/subscriptions/${sub.id}/renew`), {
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
                          await fetch(apiUrl('/api/me'), {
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

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
        <div className="flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-full overflow-hidden bg-black ring-1 ring-white/15 shrink-0 flex items-center justify-center">
            <img
              src="./assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg"
              alt="KASUKU MOBILE"
              className="h-full w-full object-cover scale-[1.24]"
            />
          </span>
          <span>KASUKU MOBILE · Flagship Broadcasts, Licensed Cinema & Partner Channels</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-zinc-400">
          <button
            type="button"
            disabled={!API_FEATURES_ENABLED}
            aria-disabled={!API_FEATURES_ENABLED}
            onClick={() => navigateSection('subscriptions')}
            className={`transition-colors flex items-center gap-1 ${
              API_FEATURES_ENABLED
                ? 'hover:text-zinc-100'
                : 'text-zinc-600 opacity-50 cursor-not-allowed'
            }`}
          >
            {!API_FEATURES_ENABLED && <Lock className="h-3 w-3" aria-hidden="true" />}
            <span>Packages</span>
          </button>
          <button type="button" onClick={() => navigateSection('channels')} className="hover:text-zinc-100 transition-colors">
            Channels
          </button>
          <button type="button" onClick={() => navigateSection('live')} className="hover:text-zinc-100 transition-colors">
            Live
          </button>
          {showDownloadCta && (
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="text-amber-400 hover:text-amber-300 transition-colors flex items-center gap-1"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Download App</span>
            </button>
          )}
          <button
            type="button"
            disabled={!API_FEATURES_ENABLED}
            aria-disabled={!API_FEATURES_ENABLED}
            onClick={() => navigateSection('admin')}
            className={`transition-colors flex items-center gap-1 ${
              API_FEATURES_ENABLED
                ? 'hover:text-amber-400'
                : 'text-zinc-600 opacity-50 cursor-not-allowed'
            }`}
          >
            {!API_FEATURES_ENABLED && <Lock className="h-3 w-3" aria-hidden="true" />}
            <span>Admin Console</span>
          </button>
        </div>
      </footer>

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
          const disabled = !isSectionAvailable(tab.id, API_FEATURES_ENABLED);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              aria-disabled={disabled}
              title={disabled ? `${tab.label} deactivated for demo APK` : undefined}
              onClick={() => navigateSection(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                disabled
                  ? 'text-zinc-600 opacity-45 cursor-not-allowed'
                  : active
                  ? 'text-amber-400'
                  : 'text-zinc-400'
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
          if (!API_FEATURES_ENABLED) return;
          setPlayerTarget(null);
          setCheckoutPlan(plan);
        }}
        onSelectTarget={(next) => setPlayerTarget(next)}
        onTrackProgress={API_FEATURES_ENABLED ? handleTrackProgress : undefined}
      />

      {API_FEATURES_ENABLED && (
        <CheckoutModal
          plan={checkoutPlan}
          authToken={authToken}
          displayCurrency={currency}
          onClose={() => setCheckoutPlan(null)}
          onRequireSignIn={handleSignIn}
          onCompleted={() => Promise.all([fetchCatalog(authToken), fetchMe(authToken)])}
        />
      )}

      <DownloadAppModal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        platform={pwa.platform}
        installing={pwa.installing}
        installMethod={pwa.installMethod}
        apkDownloadUrl={pwa.apkDownloadUrl}
        onInstall={pwa.install}
      />

      <OfflineIndicator isOnline={isOnline} />
    </div>
  );
}
