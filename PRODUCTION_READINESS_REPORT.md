# KASUKU MOBILE — Production-Readiness & Architecture Report

## 1. Project Overview
KASUKU MOBILE is a commercial streaming and channel-hosting platform engineered for owner-controlled content distribution, flagship and partner YouTube channel curation, licensed VOD/live streaming, independent ad campaign monetization, and flexible East African Mobile Money (UGX/KES) + Card subscriptions.

## 2. Live Runtime vs. Exportable Production Bundle
- **Live Verified Runtime (Port 3000)**: Express + TypeScript backend, Drizzle ORM connected to Cloud SQL PostgreSQL (`europe-west2`), Firebase Authentication (Google Sign-In + Admin ID Token verification), and React 19 + Tailwind CSS v4 Obsidian Cinema Dark UI + 22-section Admin Console.
- **Exportable Multi-Service Artifacts (`/export/`)**: Flutter Android/iOS project (`export/mobile-flutter/`), Docker production image (`export/Dockerfile`), and Docker Compose stack (`export/docker-compose.yml`).

## 3. Core Architectural Guarantees Verified
1. **Primary vs. Partner Channel Isolation**: `KASUKU TV Flagship` (`PRIMARY`) is open and featured; third-party channels (`PARTNER`) require explicit admin admission (`APPROVED`) and enforce strict subscription isolation (Channel A Pass unlocks only Channel A, never Channel B; `KASUKU Complete` unlocks all approved channels).
2. **Independent Advertising Engine**: Pre-roll, mid-roll, post-roll, hero, catalog, and subscription ads run across KASUKU-owned inventory and licensed VOD only. YouTube embeds (`youtube-nocookie.com`) never receive KASUKU overlay or pre-roll ad injection.
3. **Server-Verified Security & Licensing**:
   - Playback tokens signed with HMAC-SHA256 and verified before issuing stream manifests (`/api/media/stream/:token`).
   - Expired content licenses (`status = EXPIRED`) and expired user subscriptions are denied server-side.
   - Payment webhooks enforce HMAC-SHA256 signatures (`timingSafeEqual`), idempotency keys, and immutable transaction logs.
   - RBAC (`SUPER_ADMIN`, `ADMIN`, `CONTENT_MANAGER`, `FINANCE_MANAGER`, `SUPPORT`) restricts sensitive mutations and writes immutable `audit_logs`.

## 4. Environment Variables Required for Production
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (Cloud SQL PostgreSQL)
- `YOUTUBE_API_KEY` (YouTube Data API v3 live metadata synchronization)
- `PAYMENT_WEBHOOK_SECRET` (HMAC secret for MTN MoMo, Airtel Money, M-Pesa, and Card gateway webhooks)
- `MEDIA_SIGNING_SECRET` (HMAC secret for short-lived HLS playback authorization tokens)

## 5. Android & iOS Store Release Instructions
1. Update `export/mobile-flutter/android/app/build.gradle` with applicationId `com.kasukumobile.app` and release signing keystore.
2. Build Android App Bundle: `flutter build appbundle --release --dart-define=KASUKU_API_BASE_URL=https://api.yourdomain.com`.
3. Configure iOS Bundle Identifier `com.kasukumobile.app` in Xcode, enable Universal Links & Push Notifications, and archive via `flutter build ipa --release`.
4. Ensure Google Play Billing / Apple IAP rules are enabled for digital subscriptions inside mobile stores, and expose the Account Deletion action inside Profile settings (already implemented at `DELETE /api/me`).

## 6. Remaining External Service Dependencies
- Live YouTube Data API v3 quota key (`YOUTUBE_API_KEY`) for automated channel polling.
- Merchant production credentials for MTN Mobile Money, Airtel Money, Safaricom M-Pesa, and Card gateway (Flutterwave/Paystack/Stripe).
- Object storage + FFmpeg HLS transcoding pipeline + CDN signing keys for production 360p–1080p video assets.
- Native Flutter SDK & Xcode/Android SDK on build runners (not installed in the cloud preview container).
