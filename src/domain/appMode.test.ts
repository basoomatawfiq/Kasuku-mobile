import test from 'node:test';
import assert from 'node:assert/strict';
import { isSectionAvailable, resolveAssetPath } from '../config/appMode';
import { DEMO_CATALOG, resolveDemoPlayback } from '../data/demoCatalog';

test('isSectionAvailable deactivates API-dependent tabs when APIs are disabled and restores them when enabled', () => {
  // Non-API viewer showcase tabs remain active for GitHub/APK demo
  assert.equal(isSectionAvailable('home', false), true);
  assert.equal(isSectionAvailable('movies', false), true);
  assert.equal(isSectionAvailable('series', false), true);
  assert.equal(isSectionAvailable('channels', false), true);
  assert.equal(isSectionAvailable('live', false), true);

  // API-dependent tabs are deactivated in demo mode
  assert.equal(isSectionAvailable('mylist', false), false);
  assert.equal(isSectionAvailable('subscriptions', false), false);
  assert.equal(isSectionAvailable('profile', false), false);
  assert.equal(isSectionAvailable('admin', false), false);

  // All tabs are active once APIs are re-enabled
  assert.equal(isSectionAvailable('mylist', true), true);
  assert.equal(isSectionAvailable('subscriptions', true), true);
  assert.equal(isSectionAvailable('profile', true), true);
  assert.equal(isSectionAvailable('admin', true), true);
});

test('resolveDemoPlayback resolves free and locked demo items cleanly without backend APIs', () => {
  const freeMovie = DEMO_CATALOG.movies[0];
  const freePlayback = resolveDemoPlayback(
    {
      mediaType: 'MOVIE',
      mediaId: freeMovie.id,
      title: freeMovie.title,
      thumbnailUrl: freeMovie.posterUrl,
    },
    '720p'
  );
  assert.equal(freePlayback.authorized, true);
  assert.equal(freePlayback.sourceType, 'KASUKU_MOVIE');

  const lockedMovie = DEMO_CATALOG.movies[1];
  const lockedPlayback = resolveDemoPlayback(
    {
      mediaType: 'MOVIE',
      mediaId: lockedMovie.id,
      title: lockedMovie.title,
      thumbnailUrl: lockedMovie.posterUrl,
    },
    '720p'
  );
  assert.equal(lockedPlayback.authorized, false);
  assert.ok((lockedPlayback.entitlement?.qualifyingPlans.length ?? 0) > 0);
});

test('resolveAssetPath converts root-relative local assets to portable relative paths', () => {
  assert.equal(
    resolveAssetPath('/assets/aistudio/logo.jpg'),
    './assets/aistudio/logo.jpg'
  );
  assert.equal(
    resolveAssetPath('https://cdn.example.com/poster.jpg'),
    'https://cdn.example.com/poster.jpg'
  );
});
