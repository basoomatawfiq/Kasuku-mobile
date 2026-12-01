import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatform,
  getRecommendedInstallMethod,
  resolveApkDownloadUrl,
} from './pwa';

test('detectPlatform identifies iOS, Android, and Desktop user agents', () => {
  assert.equal(
    detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'),
    'ios',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'),
    'android',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0'),
    'desktop',
  );
});

test('resolveApkDownloadUrl accepts safe relative or http(s) URLs and rejects unsafe schemes', () => {
  assert.equal(resolveApkDownloadUrl(''), null);
  assert.equal(resolveApkDownloadUrl('   '), null);
  assert.equal(resolveApkDownloadUrl('./downloads/kasuku-mobile.apk'), './downloads/kasuku-mobile.apk');
  assert.equal(
    resolveApkDownloadUrl('https://github.com/org/kasuku/releases/download/v1.0/kasuku.apk'),
    'https://github.com/org/kasuku/releases/download/v1.0/kasuku.apk',
  );
  assert.equal(resolveApkDownloadUrl('javascript:alert(1)'), null);
});

test('getRecommendedInstallMethod selects native prompt when available and platform fallback otherwise', () => {
  assert.equal(
    getRecommendedInstallMethod({ isInstalled: true, hasDeferredPrompt: true, platform: 'android' }),
    'installed',
  );
  assert.equal(
    getRecommendedInstallMethod({ isInstalled: false, hasDeferredPrompt: true, platform: 'android' }),
    'native_prompt',
  );
  assert.equal(
    getRecommendedInstallMethod({ isInstalled: false, hasDeferredPrompt: false, platform: 'ios' }),
    'ios_guide',
  );
  assert.equal(
    getRecommendedInstallMethod({ isInstalled: false, hasDeferredPrompt: false, platform: 'desktop' }),
    'browser_menu',
  );
});
