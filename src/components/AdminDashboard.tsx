import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  CheckCircle2,
  CreditCard,
  FileText,
  Film,
  LayoutDashboard,
  Megaphone,
  Package,
  Radio,
  RefreshCw,
  Scale,
  Settings,
  ShieldAlert,
  Tv,
  Users,
  Youtube,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import { formatCurrency } from '../utils/format';
import type { CurrencyCode } from '../types/kasuku';

type AdminSection =
  | 'overview'
  | 'users'
  | 'primary_youtube'
  | 'partner_channels'
  | 'channel_approvals'
  | 'movies'
  | 'series'
  | 'seasons'
  | 'episodes'
  | 'live_events'
  | 'packages'
  | 'channel_subscriptions'
  | 'payments'
  | 'advertisements'
  | 'campaigns'
  | 'banners'
  | 'notifications'
  | 'analytics'
  | 'reports'
  | 'licensing'
  | 'audit_logs'
  | 'settings';

const NAV_SECTIONS: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: '01. Overview', icon: LayoutDashboard },
  { id: 'users', label: '02. Users & Roles', icon: Users },
  { id: 'primary_youtube', label: '03. Primary YouTube', icon: Youtube },
  { id: 'partner_channels', label: '04. Partner Channels', icon: Youtube },
  { id: 'channel_approvals', label: '05. Channel Approvals', icon: CheckCircle2 },
  { id: 'movies', label: '06. Movies', icon: Film },
  { id: 'series', label: '07. Series', icon: Tv },
  { id: 'seasons', label: '08. Seasons', icon: Tv },
  { id: 'episodes', label: '09. Episodes', icon: Tv },
  { id: 'live_events', label: '10. Live Events', icon: Radio },
  { id: 'packages', label: '11. Subscription Packages', icon: Package },
  { id: 'channel_subscriptions', label: '12. Channel Subscriptions', icon: Package },
  { id: 'payments', label: '13. Payments', icon: CreditCard },
  { id: 'advertisements', label: '14. Advertisements', icon: Megaphone },
  { id: 'campaigns', label: '15. Ad Campaigns', icon: Megaphone },
  { id: 'banners', label: '16. Banners', icon: Megaphone },
  { id: 'notifications', label: '17. Notifications', icon: Bell },
  { id: 'analytics', label: '18. Analytics', icon: Activity },
  { id: 'reports', label: '19. Reports', icon: FileText },
  { id: 'licensing', label: '20. Licensing', icon: Scale },
  { id: 'audit_logs', label: '21. Audit Logs', icon: ShieldAlert },
  { id: 'settings', label: '22. Settings & Export', icon: Settings },
];

interface AdminDashboardProps {
  authToken: string | null;
  userRole: string;
  userEmail: string;
  displayCurrency: CurrencyCode;
  onBackToViewer: () => void;
  onRequireSignIn: () => void;
  onCatalogChanged: () => void;
}

interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    activeSubscribers: number;
    expiredSubscribers: number;
    totalRevenueUgx: number;
    paymentFailures: number;
    hostedPartnerChannels: number;
    liveViewers: number;
    adImpressions: number;
    adClicks: number;
    adCtrPercent: number;
    totalViewingMinutes: number;
  };
  revenueByPlan: Record<string, number>;
  users: Array<{ id: string; email: string; displayName: string; role: string; status: string }>;
  channels: Array<{
    id: string;
    youtubeChannelId: string;
    channelTier: string;
    name: string;
    handle: string;
    description: string;
    category: string;
    ownerName: string;
    approvalStatus: string;
    isFeatured: boolean;
    isVisible: boolean;
    isFree: boolean;
    standalonePrice: number;
    revenueSharePercent: number;
    subscriberCount: number;
  }>;
  movies: Array<{
    id: string;
    title: string;
    genre: string;
    releaseYear: number;
    accessType: string;
    processingStatus: string;
    viewCount: number;
  }>;
  series: Array<{ id: string; title: string; genre: string; releaseYear: number; accessType: string }>;
  seasons: Array<{ id: string; seriesId: string; seasonNumber: number; title: string }>;
  episodes: Array<{ id: string; seasonId: string; episodeNumber: number; title: string; viewCount: number }>;
  liveEvents: Array<{
    id: string;
    title: string;
    status: string;
    isPaid: boolean;
    ticketPrice: number;
    viewerCount: number;
  }>;
  plans: Array<{
    id: string;
    name: string;
    description: string;
    planType: string;
    price: number;
    currency: string;
    billingPeriod: string;
    includesMovies: boolean;
    includesSeries: boolean;
    includesLiveEvents: boolean;
    includesAllChannels: boolean;
    targetChannelId: string | null;
    isActive: boolean;
  }>;
  planChannelInclusions: Array<{ id: string; planId: string; channelId: string }>;
  payments: Array<{
    id: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    providerRef: string;
    webhookVerified: boolean;
    createdAt: string;
  }>;
  campaigns: Array<{
    id: string;
    name: string;
    advertiserName: string;
    budgetAmount: number;
    frequencyCapPerUser: number;
    status: string;
  }>;
  ads: Array<{
    id: string;
    campaignId: string;
    title: string;
    placement: string;
    mediaType: string;
    isActive: boolean;
    impressionsCount: number;
    clicksCount: number;
  }>;
  licenses: Array<{
    id: string;
    title: string;
    rightsOwner: string;
    ownershipType: string;
    territory: string;
    licenseExpiry: string;
    monetizationAllowed: boolean;
    status: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

export function AdminDashboard({
  authToken,
  userRole,
  userEmail,
  displayCurrency,
  onBackToViewer,
  onRequireSignIn,
  onCatalogChanged,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Forms state
  const [partnerForm, setPartnerForm] = useState({
    name: '',
    youtubeChannelId: '',
    handle: '',
    description: '',
    category: 'Music & Culture',
    ownerName: '',
    ownerEmail: '',
    channelUrl: 'https://www.youtube.com/@YouTube',
    standalonePrice: 12000,
    isFree: false,
  });

  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    genre: 'Drama',
    director: '',
    castList: '',
    releaseYear: 2026,
    durationSeconds: 5400,
    accessType: 'PACKAGE' as 'FREE' | 'PACKAGE',
  });

  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    price: 30000,
    includesMovies: true,
    includesSeries: true,
    includesLiveEvents: false,
    includesAllChannels: false,
  });

  const [campaignForm, setCampaignForm] = useState({
    name: '',
    advertiserName: '',
    description: '',
    budgetAmount: 5000000,
    frequencyCapPerUser: 5,
  });

  const [notifForm, setNotifForm] = useState({ title: '', body: '', category: 'PLATFORM' });

  const loadOverview = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(apiUrl('/api/admin/overview'), {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Access denied');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function mutate(url: string, method: string, body?: unknown, successMsg = 'Saved.') {
    if (!authToken) return;
    setFeedback(null);
    setError(null);
    try {
      const resp = await fetch(apiUrl(url), {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Action failed');
      setFeedback(successMsg);
      await loadOverview();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mutation failed');
    }
  }

  if (!authToken) {
    return (
      <div className="min-h-screen bg-[#09090B] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#14171F] border border-white/10 rounded-2xl p-6 text-center space-y-4">
          <span className="h-16 w-16 rounded-full overflow-hidden bg-black border border-amber-500/40 mx-auto flex items-center justify-center">
            <img
              src="/assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg"
              alt="KASUKU MOBILE logo"
              className="h-full w-full object-cover scale-[1.24]"
            />
          </span>
          <h1 className="font-display text-xl font-semibold text-zinc-100">
            Admin Console Authentication
          </h1>
          <p className="text-sm text-zinc-400">
            Sign in with your authorized Google Admin account to manage channels, pricing, ads, and licensing.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={onRequireSignIn}
              className="flex-1 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm"
            >
              Sign In with Google
            </button>
            <button
              type="button"
              onClick={onBackToViewer}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-zinc-200 text-sm"
            >
              Return to Viewer
            </button>
          </div>
        </div>
      </div>
    );
  }

  const primaryChannel = data?.channels.find((c) => c.channelTier === 'PRIMARY');
  const partnerChannels = data?.channels.filter((c) => c.channelTier === 'PARTNER') ?? [];
  const activeNav = NAV_SECTIONS.find((n) => n.id === section);

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col lg:flex-row">
      {/* 240px Sidebar */}
      <aside className="w-full lg:w-[252px] shrink-0 bg-[#0E1015] border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col">
        <div className="px-4 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-8 w-8 rounded-full overflow-hidden bg-black border border-amber-500/40 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/_C347F7B0-91CB-4E22-A866-72CF13353AB4_.png_fcbafb37.jpg"
                alt="KASUKU MOBILE"
                className="h-full w-full object-cover scale-[1.24]"
              />
            </span>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm tracking-tight text-amber-400">
                KASUKU ADMIN
              </div>
              <div className="text-[11px] text-zinc-400 truncate max-w-[130px]">
                {userRole} · {userEmail}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToViewer}
            aria-label="Back to viewer storefront"
            className="min-h-[36px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs text-zinc-200 flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>App</span>
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1 p-2 overflow-x-auto lg:overflow-y-auto no-scrollbar">
          {NAV_SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 bg-[#0E1015]">
          <div className="text-sm text-zinc-400">
            <span>KASUKU Console</span>
            <span className="mx-2">/</span>
            <span className="text-zinc-100 font-semibold">{activeNav?.label}</span>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="min-h-[38px] px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </header>

        <main className="p-6 space-y-6 max-w-7xl">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}
          {feedback && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {feedback}
            </div>
          )}

          {loading && !data ? (
            <div className="py-16 text-center text-sm text-zinc-400">Loading administration telemetry...</div>
          ) : !data ? (
            <div className="p-6 rounded-xl bg-[#14171F] border border-white/[0.08] text-sm text-zinc-300">
              Your current role ({userRole}) does not have administrative access to this console. Sign in as the platform owner (`SUPER_ADMIN`) or request staff role assignment.
            </div>
          ) : (
            <>
              {(section === 'overview' || section === 'analytics' || section === 'reports') && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Revenue', value: formatCurrency(data.kpis.totalRevenueUgx, displayCurrency) },
                      { label: 'Active Subscribers', value: String(data.kpis.activeSubscribers) },
                      { label: 'Registered Users', value: String(data.kpis.totalUsers) },
                      { label: 'Hosted Partners', value: String(data.kpis.hostedPartnerChannels) },
                      { label: 'Ad Impressions', value: data.kpis.adImpressions.toLocaleString() },
                      { label: 'Ad Clicks', value: data.kpis.adClicks.toLocaleString() },
                      { label: 'Ad CTR', value: `${data.kpis.adCtrPercent}%` },
                      { label: 'Live Viewers', value: data.kpis.liveViewers.toLocaleString() },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="p-4 rounded-xl bg-[#14171F] border border-white/[0.08]"
                      >
                        <div className="text-xs text-zinc-400">{stat.label}</div>
                        <div className="font-mono-tabular text-xl font-bold text-zinc-100 mt-1">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-3">
                      <h3 className="font-display font-semibold text-base text-zinc-100">
                        Revenue by Subscription Package
                      </h3>
                      {Object.keys(data.revenueByPlan).length === 0 ? (
                        <p className="text-xs text-zinc-400">
                          No verified checkouts recorded yet. Complete a test Mobile Money checkout in the Subscriptions tab to see live package revenue here.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(data.revenueByPlan).map(([planName, amt]) => (
                            <div key={planName} className="flex justify-between text-xs py-1.5 border-b border-white/[0.06]">
                              <span className="text-zinc-300">{planName}</span>
                              <span className="font-mono-tabular font-semibold text-amber-400">
                                {formatCurrency(amt, displayCurrency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-3">
                      <h3 className="font-display font-semibold text-base text-zinc-100">
                        Viewing & Failure Telemetry
                      </h3>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                          <span className="text-zinc-400">Total Viewing Time Logged</span>
                          <span className="font-mono-tabular text-zinc-100">{data.kpis.totalViewingMinutes} mins</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                          <span className="text-zinc-400">Expired Subscriptions</span>
                          <span className="font-mono-tabular text-zinc-100">{data.kpis.expiredSubscribers}</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-zinc-400">Failed Payments</span>
                          <span className="font-mono-tabular text-red-400">{data.kpis.paymentFailures}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {section === 'users' && (
                <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-zinc-400">
                      <tr>
                        <th className="p-3.5">User</th>
                        <th className="p-3.5">Email</th>
                        <th className="p-3.5">Role</th>
                        <th className="p-3.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.users.map((u) => (
                        <tr key={u.id}>
                          <td className="p-3.5 font-medium text-zinc-100">{u.displayName}</td>
                          <td className="p-3.5 text-zinc-400">{u.email}</td>
                          <td className="p-3.5">
                            <select
                              aria-label={`Role for ${u.email}`}
                              value={u.role}
                              onChange={(e) =>
                                mutate(`/api/admin/users/${u.id}/role`, 'PATCH', { role: e.target.value }, 'Role updated.')
                              }
                              className="bg-zinc-900 border border-white/15 rounded px-2 py-1 text-xs text-zinc-100"
                            >
                              {['SUPER_ADMIN', 'ADMIN', 'CONTENT_MANAGER', 'FINANCE_MANAGER', 'SUPPORT', 'USER'].map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                          </td>
                          <td className="p-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                mutate(
                                  `/api/admin/users/${u.id}/status`,
                                  'PATCH',
                                  { status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' },
                                  'User account status updated.'
                                )
                              }
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                                u.status === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-red-500/15 text-red-300'
                              }`}
                            >
                              {u.status}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section === 'primary_youtube' && primaryChannel && (
                <div className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display font-semibold text-lg text-zinc-100">
                        {primaryChannel.name} ({primaryChannel.handle})
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Flagship Channel ID: {primaryChannel.youtubeChannelId} · {primaryChannel.subscriberCount.toLocaleString()} subscribers
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        mutate(
                          `/api/admin/youtube/${primaryChannel.id}/sync`,
                          'POST',
                          {},
                          'Primary channel metadata synchronized.'
                        )
                      }
                      className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold"
                    >
                      Sync Channel Metadata
                    </button>
                  </div>
                  <p className="text-xs text-zinc-300">{primaryChannel.description}</p>
                </div>
              )}

              {(section === 'partner_channels' || section === 'channel_approvals') && (
                <div className="space-y-6">
                  {section === 'partner_channels' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        mutate('/api/admin/youtube/partners', 'POST', partnerForm, 'Partner YouTube channel added.');
                      }}
                      className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3"
                    >
                      <h3 className="sm:col-span-3 font-display font-semibold text-base text-zinc-100">
                        Onboard New Partner YouTube Channel
                      </h3>
                      <input
                        type="text"
                        required
                        placeholder="Channel Name"
                        value={partnerForm.name}
                        onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="YouTube Channel ID (e.g. UC...)"
                        value={partnerForm.youtubeChannelId}
                        onChange={(e) => setPartnerForm({ ...partnerForm, youtubeChannelId: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Handle (@channel)"
                        value={partnerForm.handle}
                        onChange={(e) => setPartnerForm({ ...partnerForm, handle: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Owner Name"
                        value={partnerForm.ownerName}
                        onChange={(e) => setPartnerForm({ ...partnerForm, ownerName: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Owner Email"
                        value={partnerForm.ownerEmail}
                        onChange={(e) => setPartnerForm({ ...partnerForm, ownerEmail: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Monthly Price (UGX)"
                        value={partnerForm.standalonePrice}
                        onChange={(e) => setPartnerForm({ ...partnerForm, standalonePrice: Number(e.target.value) })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Channel Description"
                        value={partnerForm.description}
                        onChange={(e) => setPartnerForm({ ...partnerForm, description: e.target.value })}
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <button
                        type="submit"
                        className="min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold"
                      >
                        Add Partner Channel
                      </button>
                    </form>
                  )}

                  <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-zinc-400">
                        <tr>
                          <th className="p-3.5">Channel</th>
                          <th className="p-3.5">Owner</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5">Monthly Price</th>
                          <th className="p-3.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {partnerChannels.map((ch) => (
                          <tr key={ch.id}>
                            <td className="p-3.5 font-medium text-zinc-100">
                              {ch.name} <span className="text-zinc-500">({ch.handle})</span>
                            </td>
                            <td className="p-3.5 text-zinc-400">{ch.ownerName}</td>
                            <td className="p-3.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  ch.approvalStatus === 'APPROVED'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : ch.approvalStatus === 'PENDING'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-red-500/15 text-red-300'
                                }`}
                              >
                                {ch.approvalStatus}
                              </span>
                            </td>
                            <td className="p-3.5 font-mono-tabular text-zinc-200">
                              {ch.isFree ? 'Free' : formatCurrency(ch.standalonePrice, displayCurrency)}
                            </td>
                            <td className="p-3.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  mutate(`/api/admin/youtube/partners/${ch.id}`, 'PATCH', { approvalStatus: 'APPROVED' }, `${ch.name} approved.`)
                                }
                                className="px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  mutate(`/api/admin/youtube/partners/${ch.id}`, 'PATCH', { approvalStatus: 'SUSPENDED' }, `${ch.name} suspended.`)
                                }
                                className="px-2.5 py-1 rounded bg-red-600/20 text-red-300 hover:bg-red-600/30"
                              >
                                Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  mutate(`/api/admin/youtube/partners/${ch.id}`, 'PATCH', { isFeatured: !ch.isFeatured }, 'Featured flag updated.')
                                }
                                className="px-2.5 py-1 rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                              >
                                {ch.isFeatured ? 'Unfeature' : 'Feature'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {(section === 'movies' || section === 'series' || section === 'seasons' || section === 'episodes') && (
                <div className="space-y-6">
                  {section === 'movies' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        mutate('/api/admin/movies', 'POST', movieForm, 'Movie added to catalog.');
                      }}
                      className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3"
                    >
                      <h3 className="sm:col-span-3 font-display font-semibold text-base text-zinc-100">
                        Add Licensed Movie
                      </h3>
                      <input
                        type="text"
                        required
                        placeholder="Movie Title"
                        value={movieForm.title}
                        onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Director"
                        value={movieForm.director}
                        onChange={(e) => setMovieForm({ ...movieForm, director: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Cast (comma separated)"
                        value={movieForm.castList}
                        onChange={(e) => setMovieForm({ ...movieForm, castList: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <select
                        value={movieForm.accessType}
                        onChange={(e) => setMovieForm({ ...movieForm, accessType: e.target.value as 'FREE' | 'PACKAGE' })}
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      >
                        <option value="PACKAGE">Premium Package</option>
                        <option value="FREE">Free Access</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Description"
                        value={movieForm.description}
                        onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })}
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                      />
                      <button type="submit" className="min-h-[38px] rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold">
                        Publish Movie
                      </button>
                    </form>
                  )}

                  <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-zinc-400">
                        <tr>
                          <th className="p-3.5">Title</th>
                          <th className="p-3.5">Genre / Meta</th>
                          <th className="p-3.5">Access</th>
                          <th className="p-3.5">Views</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {section === 'movies' &&
                          data.movies.map((m) => (
                            <tr key={m.id}>
                              <td className="p-3.5 font-medium text-zinc-100">{m.title}</td>
                              <td className="p-3.5 text-zinc-400">{m.genre} · {m.releaseYear} · {m.processingStatus}</td>
                              <td className="p-3.5 text-amber-300">{m.accessType}</td>
                              <td className="p-3.5 font-mono-tabular text-zinc-200">{m.viewCount.toLocaleString()}</td>
                            </tr>
                          ))}
                        {section === 'series' &&
                          data.series.map((s) => (
                            <tr key={s.id}>
                              <td className="p-3.5 font-medium text-zinc-100">{s.title}</td>
                              <td className="p-3.5 text-zinc-400">{s.genre} · {s.releaseYear}</td>
                              <td className="p-3.5 text-amber-300">{s.accessType}</td>
                              <td className="p-3.5 font-mono-tabular text-zinc-400">—</td>
                            </tr>
                          ))}
                        {section === 'seasons' &&
                          data.seasons.map((sn) => (
                            <tr key={sn.id}>
                              <td className="p-3.5 font-medium text-zinc-100">{sn.title}</td>
                              <td className="p-3.5 text-zinc-400">Season {sn.seasonNumber}</td>
                              <td className="p-3.5 text-zinc-400">—</td>
                              <td className="p-3.5 text-zinc-400">—</td>
                            </tr>
                          ))}
                        {section === 'episodes' &&
                          data.episodes.map((ep) => (
                            <tr key={ep.id}>
                              <td className="p-3.5 font-medium text-zinc-100">Ep {ep.episodeNumber}: {ep.title}</td>
                              <td className="p-3.5 text-zinc-400">HLS Ready (360p–1080p)</td>
                              <td className="p-3.5 text-amber-300">PACKAGE</td>
                              <td className="p-3.5 font-mono-tabular text-zinc-200">{ep.viewCount.toLocaleString()}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {section === 'live_events' && (
                <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-zinc-400">
                      <tr>
                        <th className="p-3.5">Event</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Ticket Price</th>
                        <th className="p-3.5">Live Viewers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.liveEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="p-3.5 font-medium text-zinc-100">{ev.title}</td>
                          <td className="p-3.5">{ev.status}</td>
                          <td className="p-3.5 font-mono-tabular">{ev.isPaid ? formatCurrency(ev.ticketPrice, displayCurrency) : 'Free'}</td>
                          <td className="p-3.5 font-mono-tabular">{ev.viewerCount.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(section === 'packages' || section === 'channel_subscriptions') && (
                <div className="space-y-6">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      mutate('/api/admin/plans', 'POST', { ...planForm, planType: 'PACKAGE' }, 'Subscription package created.');
                    }}
                    className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <h3 className="sm:col-span-3 font-display font-semibold text-base text-zinc-100">
                      Create Configurable Subscription Package
                    </h3>
                    <input
                      type="text"
                      required
                      placeholder="Package Name"
                      value={planForm.name}
                      onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      placeholder="Price (UGX)"
                      value={planForm.price}
                      onChange={(e) => setPlanForm({ ...planForm, price: Number(e.target.value) })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Description"
                      value={planForm.description}
                      onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <div className="sm:col-span-2 flex flex-wrap gap-4 text-xs text-zinc-300 items-center">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={planForm.includesMovies}
                          onChange={(e) => setPlanForm({ ...planForm, includesMovies: e.target.checked })}
                        />
                        Movies
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={planForm.includesSeries}
                          onChange={(e) => setPlanForm({ ...planForm, includesSeries: e.target.checked })}
                        />
                        Series
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={planForm.includesLiveEvents}
                          onChange={(e) => setPlanForm({ ...planForm, includesLiveEvents: e.target.checked })}
                        />
                        Paid Live Events
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={planForm.includesAllChannels}
                          onChange={(e) => setPlanForm({ ...planForm, includesAllChannels: e.target.checked })}
                        />
                        All Approved Channels
                      </label>
                    </div>
                    <button type="submit" className="min-h-[38px] rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold">
                      Create Plan
                    </button>
                  </form>

                  <div className="space-y-3">
                    {data.plans
                      .filter((p) =>
                        section === 'channel_subscriptions'
                          ? p.planType === 'CHANNEL'
                          : p.planType !== 'CHANNEL'
                      )
                      .map((plan) => {
                        const includedIds = data.planChannelInclusions
                          .filter((inc) => inc.planId === plan.id)
                          .map((inc) => inc.channelId);
                        return (
                          <div
                            key={plan.id}
                            className="p-4 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="font-display font-semibold text-zinc-100">{plan.name}</div>
                                <div className="text-xs text-zinc-400">{plan.description}</div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular text-sm font-bold text-amber-400">
                                  {formatCurrency(plan.price, displayCurrency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextPrice = plan.price + 2000;
                                    mutate(`/api/admin/plans/${plan.id}`, 'PATCH', { price: nextPrice }, `Updated ${plan.name} price.`);
                                  }}
                                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
                                >
                                  +2,000 UGX
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    mutate(`/api/admin/plans/${plan.id}`, 'PATCH', { isActive: !plan.isActive }, 'Plan status updated.')
                                  }
                                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
                                >
                                  {plan.isActive ? 'Disable' : 'Enable'}
                                </button>
                              </div>
                            </div>

                            {plan.planType === 'PACKAGE' && (
                              <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                                <span className="text-zinc-400">Included Partner Channels:</span>
                                {partnerChannels.map((ch) => {
                                  const checked = plan.includesAllChannels || includedIds.includes(ch.id);
                                  return (
                                    <label key={ch.id} className="flex items-center gap-1.5">
                                      <input
                                        type="checkbox"
                                        disabled={plan.includesAllChannels}
                                        checked={checked}
                                        onChange={(e) => {
                                          const next = e.target.checked
                                            ? [...includedIds, ch.id]
                                            : includedIds.filter((id) => id !== ch.id);
                                          mutate(`/api/admin/plans/${plan.id}/channels`, 'PUT', { channelIds: next }, 'Package channels updated.');
                                        }}
                                      />
                                      <span>{ch.name}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {section === 'payments' && (
                <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-zinc-400">
                      <tr>
                        <th className="p-3.5">Reference</th>
                        <th className="p-3.5">Provider</th>
                        <th className="p-3.5">Amount</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Webhook</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="p-3.5 font-mono-tabular text-zinc-100">{p.providerRef}</td>
                          <td className="p-3.5 text-zinc-300">{p.provider}</td>
                          <td className="p-3.5 font-mono-tabular text-amber-400">
                            {formatCurrency(p.amount, displayCurrency)}
                          </td>
                          <td className="p-3.5">{p.status}</td>
                          <td className="p-3.5">{p.webhookVerified ? 'HMAC Verified' : 'Pending'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(section === 'advertisements' || section === 'campaigns' || section === 'banners') && (
                <div className="space-y-6">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      mutate('/api/admin/campaigns', 'POST', campaignForm, 'Advertising campaign created.');
                    }}
                    className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <h3 className="sm:col-span-3 font-display font-semibold text-base text-zinc-100">
                      New Independent Ad Campaign (Non-YouTube Inventory)
                    </h3>
                    <input
                      type="text"
                      required
                      placeholder="Campaign Name"
                      value={campaignForm.name}
                      onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Advertiser Name"
                      value={campaignForm.advertiserName}
                      onChange={(e) => setCampaignForm({ ...campaignForm, advertiserName: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Freq Cap / User"
                      value={campaignForm.frequencyCapPerUser}
                      onChange={(e) => setCampaignForm({ ...campaignForm, frequencyCapPerUser: Number(e.target.value) })}
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Campaign Description"
                      value={campaignForm.description}
                      onChange={(e) => setCampaignForm({ ...campaignForm, description: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                    />
                    <button type="submit" className="min-h-[38px] rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold">
                      Launch Campaign
                    </button>
                  </form>

                  <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-zinc-400">
                        <tr>
                          <th className="p-3.5">Creative</th>
                          <th className="p-3.5">Placement</th>
                          <th className="p-3.5">Impressions</th>
                          <th className="p-3.5">Clicks</th>
                          <th className="p-3.5">CTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {data.ads.map((ad) => {
                          const ctr = ad.impressionsCount > 0 ? ((ad.clicksCount / ad.impressionsCount) * 100).toFixed(2) : '0.00';
                          return (
                            <tr key={ad.id}>
                              <td className="p-3.5 font-medium text-zinc-100">{ad.title}</td>
                              <td className="p-3.5 text-zinc-400">{ad.placement}</td>
                              <td className="p-3.5 font-mono-tabular">{ad.impressionsCount.toLocaleString()}</td>
                              <td className="p-3.5 font-mono-tabular">{ad.clicksCount.toLocaleString()}</td>
                              <td className="p-3.5 font-mono-tabular text-amber-400">{ctr}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/[0.08] text-zinc-400">
                        <tr>
                          <th className="p-3.5">Campaign</th>
                          <th className="p-3.5">Advertiser</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {data.campaigns.map((c) => (
                          <tr key={c.id}>
                            <td className="p-3.5 font-medium text-zinc-100">{c.name}</td>
                            <td className="p-3.5 text-zinc-400">{c.advertiserName}</td>
                            <td className="p-3.5">{c.status}</td>
                            <td className="p-3.5">
                              <button
                                type="button"
                                onClick={() =>
                                  mutate(
                                    `/api/admin/campaigns/${c.id}`,
                                    'PATCH',
                                    { status: c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' },
                                    'Campaign status updated.'
                                  )
                                }
                                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                              >
                                {c.status === 'ACTIVE' ? 'Pause' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {section === 'notifications' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutate('/api/admin/notifications', 'POST', notifForm, 'Broadcast notification sent.');
                    setNotifForm({ title: '', body: '', category: 'PLATFORM' });
                  }}
                  className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-3 max-w-xl"
                >
                  <h3 className="font-display font-semibold text-base text-zinc-100">
                    Send Subscriber Notification
                  </h3>
                  <input
                    type="text"
                    required
                    placeholder="Notification Title"
                    value={notifForm.title}
                    onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                  />
                  <textarea
                    required
                    rows={3}
                    placeholder="Message body"
                    value={notifForm.body}
                    onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/15 text-xs text-zinc-100"
                  />
                  <button type="submit" className="min-h-[40px] px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold">
                    Send Broadcast
                  </button>
                </form>
              )}

              {section === 'licensing' && (
                <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-zinc-400">
                      <tr>
                        <th className="p-3.5">License</th>
                        <th className="p-3.5">Rights Owner</th>
                        <th className="p-3.5">Type</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.licenses.map((l) => (
                        <tr key={l.id}>
                          <td className="p-3.5 font-medium text-zinc-100">{l.title}</td>
                          <td className="p-3.5 text-zinc-400">{l.rightsOwner}</td>
                          <td className="p-3.5 text-zinc-300">{l.ownershipType}</td>
                          <td className="p-3.5">{l.status}</td>
                          <td className="p-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                mutate(
                                  `/api/admin/licenses/${l.id}`,
                                  'PATCH',
                                  { status: l.status === 'ACTIVE' ? 'EXPIRED' : 'ACTIVE' },
                                  'License status updated.'
                                )
                              }
                              className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                            >
                              {l.status === 'ACTIVE' ? 'Mark Expired' : 'Reactivate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section === 'audit_logs' && (
                <div className="bg-[#14171F] border border-white/[0.08] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-zinc-400">
                      <tr>
                        <th className="p-3.5">Actor</th>
                        <th className="p-3.5">Role</th>
                        <th className="p-3.5">Action</th>
                        <th className="p-3.5">Entity</th>
                        <th className="p-3.5">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="p-3.5 text-zinc-100">{log.actorEmail}</td>
                          <td className="p-3.5 text-amber-300">{log.actorRole}</td>
                          <td className="p-3.5 font-mono-tabular text-zinc-200">{log.action}</td>
                          <td className="p-3.5 text-zinc-400">{log.entityType}</td>
                          <td className="p-3.5 font-mono-tabular text-zinc-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section === 'settings' && (
                <div className="p-5 rounded-xl bg-[#14171F] border border-white/[0.08] space-y-4">
                  <h3 className="font-display font-semibold text-base text-zinc-100">
                    Platform Configuration & Export Artifacts
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Exportable multi-service production blueprints (Flutter mobile client with Riverpod & GoRouter, NestJS + Prisma backend, Next.js admin template, Docker Compose stack, Android/iOS store checklists, and PRODUCTION_READINESS_REPORT.md) are generated in the workspace alongside this live Cloud SQL PostgreSQL runtime.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      mutate(
                        '/api/admin/settings',
                        'PUT',
                        { key: 'platform_branding', valueJson: { platformName: 'KASUKU MOBILE', updatedAt: new Date().toISOString() } },
                        'Platform settings saved.'
                      )
                    }
                    className="min-h-[40px] px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold"
                  >
                    Save Branding Configuration
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
