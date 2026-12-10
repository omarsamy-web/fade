# fade — mobile app (Flutter)

Android / iOS client for the **fade** barber-booking platform (`../fade`, Next.js). It covers everything the
website does: customer booking, owner dashboard and platform admin. It is Arabic-first (RTL) with English,
prices in EGP, and all times in Africa/Cairo.

## Get the code

This app lives on the `mobile-app` branch of the same GitHub repository as the web platform; the backend changes it
needs are on the `mobile-api` branch. Clone both side by side:

```bash
git clone -b mobile-api https://github.com/omarsamy-web/fade.git fade
git clone -b mobile-app https://github.com/omarsamy-web/fade.git fade_app
```

On a Mac, for iOS: install Xcode and CocoaPods, then `cd fade_app && flutter pub get && flutter run`
(use `--dart-define=API_BASE_URL=http://localhost:3000` for the iOS simulator).

## Run

```bash
flutter pub get
# Android emulator → web backend running on the host at :3000
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
# real device on the same Wi-Fi
flutter run --dart-define=API_BASE_URL=http://192.168.x.x:3000
# production
flutter build appbundle --dart-define=API_BASE_URL=https://api.your-domain.com
```

Demo accounts come from the web seed (`npx prisma db seed`). The password is `Password123!` for `customer@fade.test`,
`owner1@fade.test` and `admin@fade.test`.

## Backend requirements

The app talks to the same `/api/*` as the website, plus the mobile additions in `../fade`:

| What | Where |
|---|---|
| Bearer-token sessions (`Authorization: Bearer`, `x-client: mobile` makes login/register/OTP return `token`) | `src/server/http.ts`, `src/app/api/auth/*` |
| Read endpoints (the website reads these in server components) | `GET /api/catalog/home`, `/api/catalog/meta`, `/api/businesses` (search), `/api/businesses/{slug}`, `/api/account`, `POST /api/account/notifications` (mark read) |
| Dashboard reads | `GET /api/dashboard/{overview,appointments,services,barbers,business,analytics}` |
| Admin reads | `GET /api/admin/{stats,users,businesses,reviews,complaints,coupons,transactions,audit}` |

## Push notifications (Firebase Cloud Messaging)

Push is optional: without Firebase settings the app runs normally and simply doesn't register for push.
Every in-app notification on the server (booking created/confirmed/cancelled/rescheduled…, new booking for the
owner, business approval) is also pushed. Tapping it opens Bookings or the Dashboard.

1. Create a Firebase project and add an **Android app** (`com.fade.fade_app`) and an **iOS app** (`com.fade.fadeApp`).
2. Put the values from Project settings → Your apps in a `firebase.json` (don't commit it):
   ```json
   {
     "FIREBASE_API_KEY": "...",
     "FIREBASE_PROJECT_ID": "...",
     "FIREBASE_SENDER_ID": "...",
     "FIREBASE_ANDROID_APP_ID": "1:...:android:...",
     "FIREBASE_IOS_APP_ID": "1:...:ios:..."
   }
   ```
   and run `flutter run --dart-define-from-file=firebase.json --dart-define=API_BASE_URL=...`.
   No `google-services.json` / Gradle plugin is needed: options are passed in code (`lib/core/push.dart`).
3. **iOS only**: in Xcode, add the *Push Notifications* capability to Runner (background mode
   *Remote notifications* is already in Info.plist). Then upload an APNs auth key under Firebase → Project settings → Cloud Messaging.
4. **Server**: `PUSH_PROVIDER=fcm` and `FCM_SERVICE_ACCOUNT=<service-account JSON or base64>`
   (Project settings → Service accounts → Generate new private key). See `../fade/docs/ENVIRONMENT.md`.

How it works: after sign-in the app asks for notification permission and sends its FCM token to
`POST /api/account/devices`. The token is bound to that login session, so signing out, an admin suspension or a
password reset stops pushes to the device. Tokens FCM reports as unregistered are deleted automatically.

## Structure

```
lib/
  core/        config, API client (Dio), auth (secure-storage token), i18n, Cairo-time formatting, phone, theme
  widgets/     shared UI (cards, async states, pills) and FormSheet (Flutter twin of the web's JsonForm)
  features/
    home/ explore/ business/ booking/ account/ auth/   customer app (bottom navigation)
    dashboard/                                        owner dashboard (overview, appointments, services, team, settings, analytics)
    admin/                                            platform admin
assets/i18n/   ar.json / en.json copied from the web (keep in sync) + app_*.json for mobile-only strings
```

State: Riverpod. Routing: go_router (guards for dashboard/admin). Translations: the web's own catalogs,
so wording stays identical on both clients.
