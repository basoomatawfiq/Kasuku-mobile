import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { DevicePlatform, InstallMethod } from '../domain/pwa';

interface DownloadAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  platform: DevicePlatform;
  installing: boolean;
  installMethod: InstallMethod;
  apkDownloadUrl: string | null;
  onInstall: () => Promise<boolean>;
}

export const DownloadAppModal: React.FC<DownloadAppModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  platform,
  installing,
  installMethod,
  apkDownloadUrl,
  onInstall,
}) => {
  const [selectedGuide, setSelectedGuide] = useState<'android' | 'ios' | 'desktop'>(platform);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  if (!open) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleInstallClick = async () => {
    setInstallFeedback(null);
    const accepted = await onInstall();
    if (accepted) {
      setInstallFeedback('KASUKU MOBILE has been added to your device.');
    } else {
      setInstallFeedback('Installation was dismissed. You can install anytime from this menu.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-app-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#11131A] ring-1 ring-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <img
              src="./pwa-192x192.png"
              alt="KASUKU MOBILE App Icon"
              className="h-10 w-10 rounded-xl ring-1 ring-amber-500/40 object-cover shrink-0"
            />
            <div>
              <h2 id="download-app-title" className="font-display text-base sm:text-lg font-bold text-zinc-50">
                Download KASUKU MOBILE
              </h2>
              <p className="text-xs text-zinc-400">
                Install directly on Android, iOS, or Desktop with offline caching
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="h-9 w-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-300 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {isInstalled || installMethod === 'installed' ? (
            <div className="rounded-xl bg-emerald-500/10 ring-1 ring-emerald-500/30 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-emerald-300">App Already Installed</p>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  You are currently running KASUKU MOBILE in standalone app mode.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white/[0.03] ring-1 ring-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs uppercase tracking-wider font-semibold text-amber-400">
                    Direct Web App Install (PWA)
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Launches full-screen with home screen icon and cached assets.
                  </p>
                </div>
              </div>

              {isInstallable ? (
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleInstallClick}
                  className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/15"
                >
                  <Download className="h-4 w-4" />
                  <span>{installing ? 'Preparing Install...' : 'Install KASUKU MOBILE Now'}</span>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 rounded-lg bg-[#0B0C10] p-1 ring-1 ring-white/[0.06]">
                    {(
                      [
                        { id: 'android', label: 'Android', icon: Smartphone },
                        { id: 'ios', label: 'iPhone / iPad', icon: Share },
                        { id: 'desktop', label: 'Desktop', icon: Monitor },
                      ] as const
                    ).map((tab) => {
                      const TabIcon = tab.icon;
                      const active = selectedGuide === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSelectedGuide(tab.id)}
                          className={`flex-1 min-h-[34px] rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-amber-500 text-zinc-950 font-semibold'
                              : 'text-zinc-400 hover:text-zinc-100'
                          }`}
                        >
                          <TabIcon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedGuide === 'android' && (
                    <ol className="text-xs text-zinc-300 space-y-1.5 pl-4 list-decimal leading-relaxed">
                      <li>Open this website in Chrome or Edge on your Android device.</li>
                      <li>
                        Tap the browser menu (<strong className="text-zinc-100">⋮</strong>) and choose{' '}
                        <strong className="text-amber-400">Install app</strong> or{' '}
                        <strong className="text-amber-400">Add to Home screen</strong>.
                      </li>
                      <li>Confirm <strong className="text-zinc-100">Install</strong> to launch KASUKU MOBILE like a native app.</li>
                    </ol>
                  )}

                  {selectedGuide === 'ios' && (
                    <ol className="text-xs text-zinc-300 space-y-1.5 pl-4 list-decimal leading-relaxed">
                      <li>Open this page in <strong className="text-zinc-100">Safari</strong> on your iPhone or iPad.</li>
                      <li>
                        Tap the <strong className="text-amber-400">Share</strong> button in the Safari toolbar.
                      </li>
                      <li>
                        Scroll down and tap <strong className="text-amber-400">Add to Home Screen</strong>, then tap{' '}
                        <strong className="text-zinc-100">Add</strong>.
                      </li>
                    </ol>
                  )}

                  {selectedGuide === 'desktop' && (
                    <ol className="text-xs text-zinc-300 space-y-1.5 pl-4 list-decimal leading-relaxed">
                      <li>Open this site in Chrome or Microsoft Edge.</li>
                      <li>
                        Click the <strong className="text-amber-400">Install icon</strong> on the right side of the address bar (or open Browser Menu →{' '}
                        <strong className="text-amber-400">Save and share → Install KASUKU MOBILE</strong>).
                      </li>
                    </ol>
                  )}

                  {isInIframe && (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : './'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.1] ring-1 ring-white/12 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-2 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-amber-400" />
                      <span>Open Full Window to Trigger Browser Install</span>
                    </a>
                  )}
                </div>
              )}

              {installFeedback && (
                <p className="text-xs text-amber-300 font-medium">{installFeedback}</p>
              )}
            </div>
          )}

          {/* Direct Android APK Download Slot */}
          <div className="rounded-xl bg-white/[0.03] ring-1 ring-white/[0.08] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-amber-400" />
                <p className="text-sm font-semibold text-zinc-100">Android APK Package</p>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                {apkDownloadUrl ? 'Ready' : 'Optional'}
              </span>
            </div>

            {apkDownloadUrl ? (
              <>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Download the signed Android APK installer directly for sideloading or offline demo installation.
                </p>
                <a
                  href={apkDownloadUrl}
                  download="kasuku-mobile.apk"
                  className="w-full min-h-[42px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-amber-500/40 text-amber-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Android APK (.apk)</span>
                </a>
              </>
            ) : (
              <p className="text-xs text-zinc-400 leading-relaxed">
                Install immediately using the direct Web App installer above, or attach your compiled{' '}
                <span className="text-zinc-200 font-mono">.apk</span> release URL in{' '}
                <span className="text-zinc-200 font-mono">VITE_APK_DOWNLOAD_URL</span> to enable one-click APK file downloads.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-xl"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline Mode — Cached app assets are active</span>
    </div>
  );
};
