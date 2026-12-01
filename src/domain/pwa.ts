export type DevicePlatform = 'ios' | 'android' | 'desktop';

export function detectPlatform(userAgent: string): DevicePlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function resolveApkDownloadUrl(rawUrl: string | undefined | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('./') || trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export type InstallMethod = 'installed' | 'native_prompt' | 'ios_guide' | 'browser_menu';

export function getRecommendedInstallMethod(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  platform: DevicePlatform;
}): InstallMethod {
  if (params.isInstalled) {
    return 'installed';
  }
  if (params.hasDeferredPrompt) {
    return 'native_prompt';
  }
  if (params.platform === 'ios') {
    return 'ios_guide';
  }
  return 'browser_menu';
}
