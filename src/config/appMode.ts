export type ViewerSectionId =
  | 'home'
  | 'movies'
  | 'series'
  | 'channels'
  | 'live'
  | 'mylist'
  | 'subscriptions'
  | 'profile'
  | 'admin';

/**
 * Single reversible toggle controlling API-dependent tabs and network calls.
 * Set VITE_ENABLE_APIS=true when connecting live backend, auth, and payment APIs.
 */
export const API_FEATURES_ENABLED =
  import.meta.env?.VITE_ENABLE_APIS === 'true';

export const API_REQUIRED_SECTIONS: ReadonlySet<ViewerSectionId> = new Set([
  'mylist',
  'subscriptions',
  'profile',
  'admin',
]);

export function isSectionAvailable(
  section: ViewerSectionId,
  apiEnabled: boolean = API_FEATURES_ENABLED
): boolean {
  if (apiEnabled) {
    return true;
  }
  return !API_REQUIRED_SECTIONS.has(section);
}

export function resolveAssetPath(assetPath: string): string {
  if (!assetPath) {
    return '';
  }
  if (/^(https?:|data:|blob:|\.\/)/i.test(assetPath)) {
    return assetPath;
  }
  if (assetPath.startsWith('/')) {
    return `.${assetPath}`;
  }
  return `./${assetPath}`;
}
