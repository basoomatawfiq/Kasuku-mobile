import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCtrPercent,
  isPlaybackMonetizableByKasuku,
  selectEligibleAds,
} from './advertising.ts';
import {
  hasPermission,
  signPlaybackToken,
  signWebhookPayload,
  verifyPlaybackToken,
  verifyWebhookSignature,
} from './security.ts';

const now = new Date('2026-12-01T12:00:00Z');

test('YouTube streams never receive KASUKU pre-roll or mid-roll ads', () => {
  assert.equal(isPlaybackMonetizableByKasuku('YOUTUBE_VIDEO', true), false);
  assert.equal(isPlaybackMonetizableByKasuku('YOUTUBE_LIVE', true), false);
  assert.equal(isPlaybackMonetizableByKasuku('KASUKU_MOVIE', true), true);
  assert.equal(isPlaybackMonetizableByKasuku('KASUKU_MOVIE', false), false);

  const adsForYoutube = selectEligibleAds({
    placement: 'PREROLL',
    isVideoPlayback: true,
    sourceType: 'YOUTUBE_VIDEO',
    monetizationAllowed: true,
    campaigns: [
      {
        id: 'c1',
        name: 'Launch',
        advertiserName: 'Sponsor',
        startsAt: new Date('2026-11-01T00:00:00Z'),
        endsAt: new Date('2026-12-31T00:00:00Z'),
        frequencyCapPerUser: 5,
        status: 'ACTIVE',
      },
    ],
    creatives: [
      {
        id: 'a1',
        campaignId: 'c1',
        title: 'Pre-roll Spot',
        description: 'Demo',
        placement: 'PREROLL',
        mediaType: 'VIDEO',
        mediaUrl: '/ad.mp4',
        destinationUrl: 'https://example.com',
        durationSeconds: 15,
        isActive: true,
        impressionsCount: 0,
        clicksCount: 0,
      },
    ],
    userImpressionsByCampaign: {},
    now,
  });

  assert.equal(adsForYoutube.length, 0);
});

test('Ad engine enforces date windows and frequency caps', () => {
  const eligible = selectEligibleAds({
    placement: 'HOME_PROMO',
    campaigns: [
      {
        id: 'c1',
        name: 'Active Cap Reached',
        advertiserName: 'Brand A',
        startsAt: new Date('2026-11-01T00:00:00Z'),
        endsAt: new Date('2026-12-31T00:00:00Z'),
        frequencyCapPerUser: 2,
        status: 'ACTIVE',
      },
      {
        id: 'c2',
        name: 'Active Available',
        advertiserName: 'Brand B',
        startsAt: new Date('2026-11-01T00:00:00Z'),
        endsAt: new Date('2026-12-31T00:00:00Z'),
        frequencyCapPerUser: 3,
        status: 'ACTIVE',
      },
    ],
    creatives: [
      {
        id: 'ad1',
        campaignId: 'c1',
        title: 'Capped Ad',
        description: 'Capped',
        placement: 'HOME_PROMO',
        mediaType: 'IMAGE',
        mediaUrl: '/1.jpg',
        destinationUrl: 'https://example.com',
        durationSeconds: 10,
        isActive: true,
        impressionsCount: 10,
        clicksCount: 1,
      },
      {
        id: 'ad2',
        campaignId: 'c2',
        title: 'Fresh Ad',
        description: 'Fresh',
        placement: 'HOME_PROMO',
        mediaType: 'IMAGE',
        mediaUrl: '/2.jpg',
        destinationUrl: 'https://example.com',
        durationSeconds: 10,
        isActive: true,
        impressionsCount: 20,
        clicksCount: 2,
      },
    ],
    userImpressionsByCampaign: { c1: 2, c2: 1 },
    now,
  });

  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].id, 'ad2');
  assert.equal(computeCtrPercent(200, 5), 2.5);
  assert.equal(computeCtrPercent(0, 0), 0);
});

test('RBAC separates CONTENT_MANAGER from financial permissions while SUPER_ADMIN has all', () => {
  assert.equal(hasPermission('CONTENT_MANAGER', 'MANAGE_CATALOG'), true);
  assert.equal(hasPermission('CONTENT_MANAGER', 'MANAGE_PAYMENTS'), false);
  assert.equal(hasPermission('CONTENT_MANAGER', 'MANAGE_ROLES'), false);
  assert.equal(hasPermission('FINANCE_MANAGER', 'MANAGE_PAYMENTS'), true);
  assert.equal(hasPermission('FINANCE_MANAGER', 'MANAGE_CATALOG'), false);
  assert.equal(hasPermission('SUPER_ADMIN', 'MANAGE_ROLES'), true);
  assert.equal(hasPermission('SUPER_ADMIN', 'MANAGE_PAYMENTS'), true);
});

test('Signed playback tokens reject tampering and expiration', () => {
  const secret = 'test-signing-secret-32-bytes-long!';
  const token = signPlaybackToken(
    {
      userId: 'u-1',
      mediaType: 'MOVIE',
      mediaId: 'm-1',
      quality: '720p',
      exp: 2000000000000,
    },
    secret
  );

  const valid = verifyPlaybackToken(token, secret, 1900000000000);
  assert.equal(valid.valid, true);
  assert.equal(valid.payload?.mediaId, 'm-1');

  const expired = verifyPlaybackToken(token, secret, 2000000005000);
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'TOKEN_EXPIRED');

  const tampered = verifyPlaybackToken(`${token}x`, secret, 1900000000000);
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'INVALID_SIGNATURE');
});

test('Payment webhook HMAC verification rejects forged signatures', () => {
  const secret = 'webhook-secret-123';
  const body = JSON.stringify({ paymentId: 'pay-1', status: 'VERIFIED' });
  const sig = signWebhookPayload(body, secret);

  assert.equal(verifyWebhookSignature(body, sig, secret), true);
  assert.equal(verifyWebhookSignature(body, 'forged-sig', secret), false);
});
