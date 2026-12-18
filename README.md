# SimpliCare

**Your health, simplified.** — a calm, private medication reminder & tracking
app for iOS and Android, with an optional AI assistant and prescription-label
scanning.

> Product/marketing brief: [`LANDING_CONTEXT.md`](LANDING_CONTEXT.md) ·
> Privacy policy: [`privacy-policy.md`](privacy-policy.md) (hostable copy) &
> in-app copy in [`src/content/privacy.ts`](src/content/privacy.ts) ·
> Terms of service: [`terms-of-service.md`](terms-of-service.md) & in-app copy in
> [`src/content/terms.ts`](src/content/terms.ts) ·
> Store compliance checklist: [`APP_COMPLIANCE.md`](APP_COMPLIANCE.md).

---

## What it is

Add your medications once, get gentle local reminders, check each dose off, and
track your adherence. Use it **with no account** (data stays on the device) or
**with a free account** (cloud backup + sync, and it unlocks the AI assistant and
label scanner). Built with Expo / React Native + Appwrite, with Anthropic Claude
powering the AI features.

---

## Tech stack

| Layer | Choice |
|---|---|
| App | Expo (SDK 54) · React Native 0.81 · expo-router (file-based routing) · TypeScript |
| State/data | React Context + a Store abstraction (local ↔ cloud), `@tanstack/react-query` |
| Backend | Appwrite (auth, database, storage, functions) — **NYC / US region** |
| AI | Anthropic Claude — proxied through Appwrite Functions (no AI key ships in the app) |
| Notifications | `expo-notifications` (local reminders) |
| UI | custom components, `react-native-svg`, `react-native-reanimated`, Instrument Serif + Inter fonts |

---

## Project structure

Routing is **file-based** (expo-router): every file under `app/` is a screen.
Route groups: `(auth)` = signed-out/onboarding flow, `(app)` = the signed-in app.

```
app/
  _layout.tsx              Root layout + NavGate (auth-based route redirection)
  index.tsx                Entry redirect (→ home or splash based on session)
  quick-add.tsx            "+" quick-add modal (choose scan vs manual)
  delete-medication.tsx    Delete-confirmation modal

  (auth)/                  — signed-out / onboarding —
    splash.tsx             Landing screen (Get started / sign in / use without account)
    onboarding/[step].tsx  3-slide intro; last slide requests notification permission
    onboarding-complete.tsx Post-signup "you're all set" → home
    local-setup.tsx        Guest name entry → creates a local profile → home
    sign-up.tsx            Create account (email + strong password + confirm; sends verification)
    sign-in.tsx            Email/password sign-in
    forgot-password.tsx    Request a password-reset email
    reset-password.tsx     Deep-link handler that completes a password reset
    verify-email.tsx       Deep-link handler that confirms email verification

  (app)/                   — signed-in app —
    home.tsx               Today's doses, "This week" adherence strip
    medications.tsx        Full medication list
    medication/[id]/       Medication detail + edit
    calendar.tsx           Schedule (agenda / grid / hybrid views)
    stats.tsx              Adherence statistics
    ai-chat.tsx            AI assistant (cloud only; gated for guests; 7-day local history)
    scan/index.tsx         Camera to scan a label (cloud only; gated for guests)
    scan/result.tsx        Parsed-label review → prefilled add-medication
    reminders.tsx          Notification settings
    profile.tsx            "You" tab: profile, settings menu, app-icon picker
    account-security.tsx   Email, change password, sign out, delete account
    privacy.tsx, terms.tsx In-app privacy policy / terms viewers (signed-in; (auth)/ has copies for signed-out)
    help.tsx               Contact / privacy / terms / disclaimer

lib/                       — app logic / data layer —
  appwrite.ts              Appwrite client, config, meds & adherence data APIs
  auth-context.tsx         Auth provider: local vs cloud user, sign-up/in/out, delete, verification
  store/                   Store abstraction: same interface over local (device) and cloud
    index.tsx              StoreProvider + useStore() (picks local/cloud by session)
    local.ts               AsyncStorage-backed store (guest mode)
    cloud.ts               Appwrite-backed store (account mode)
    types.ts               Shared Store/RawMed/RawAdherence types
  api/
    medications.ts         UI-facing Medication model + dose expansion helpers
    chat.ts                Calls the `chat` Appwrite Function (AI assistant)
    scan.ts                Compresses an image + calls the `scan-label` Function
  chat-history.ts          Per-account AI chat history (device-local, 7-day rolling expiry)
  migration.ts             Moves local data into the cloud on sign-up
  notifications.ts         Local reminder scheduling + the weekly "beta" notice
  photo-service.ts         Profile photo (local file or Appwrite Storage)

src/
  components/
    primitives/            Buttons, Field, GlassCard, Pill, Icon, Toggle, Wordmark, AppIcon…
    feature/               AdherenceStrip, MedCalendar, MedRow, FrequencyPicker, CloudGate…
    layout/                Backgrounds, NavHeader, ScreenScroll
    navigation/            FloatingTabBar
  content/privacy.ts       In-app privacy-policy text
  content/terms.ts         In-app terms-of-service text
  theme/                   tokens.ts (colors/radius/shadow), fonts.ts
  utils/                   time.ts, storage.ts, profile-prefs.ts
  hooks/                   useProfilePhoto.ts

functions/                 — Appwrite Functions (server-side, Node) —
  chat/                    Claude proxy for the assistant + folded-in account deletion + rate limiting
  scan-label/              Claude vision proxy that extracts fields from a label image
```

---

## Key architecture notes

- **Two user modes.** `auth-context` exposes `user` as either `{kind:"local"}`
  (guest, device-only) or `{kind:"cloud"}` (Appwrite account). The **Store
  abstraction** (`lib/store`) exposes one interface backed by either AsyncStorage
  (local) or Appwrite (cloud), so screens don't care which mode they're in.
- **NavGate** (`app/_layout.tsx`) redirects based on session: no user → auth
  flow; cloud user inside `(auth)` → home (except the recovery / verify /
  onboarding-complete screens). Local users may enter `(auth)` to upgrade to cloud.
- **AI + scanning are cloud-only** (they run through authenticated Appwrite
  Functions). Guests see a "sign in" gate (`CloudGate`).
- **AI keys never ship in the app.** The `chat` and `scan-label` Functions hold
  `ANTHROPIC_API_KEY` server-side and proxy to Claude. They also enforce
  **per-user rate limits + a daily token budget** (see `functions/*/rateLimit.js`).
- **Account deletion** is folded into the `chat` Function
  (`{action:"delete-account"}`) to fit the free plan's 2-function cap.
- **Data isolation:** the `medications` / `adherence` tables use document-level
  permissions so each account only accesses its own rows.
- **Personalization lives on each item.** Every entry has a `kind`
  (`medication` | `supplement`), an optional `asNeeded`, `endDate`, `weekdays`
  and `followUp`. The user's focus (`src/utils/profile-prefs.ts`: supplements /
  medications / both) only sets defaults and wording; it never hides or quiets
  a medication.
- **Reminders are planned all at once** (`lib/reminder-plan.ts`, pure and
  tested by `npm test`). Any add, edit or delete calls
  `rescheduleAllReminders(list)`, which combines supplements due at the same
  time into one notification, keeps the total under iOS's 64-notification limit
  (medications first), applies quiet hours (supplements silent, follow-ups
  skipped, medications unchanged) and the "keep home time" travel setting.
  Reminders carry **Mark taken / Snooze** buttons, handled in `app/_layout.tsx`.
- **AI consent:** the assistant and scanner ask once before sending anything
  (`src/utils/ai-consent.ts`, versioned; revoke in You → AI data sharing).

---

## Backend (Appwrite)

- Project region: **NYC** (`https://nyc.cloud.appwrite.io/v1`).
- Database tables: `medications`, `adherence`, and `rate_limits` (per-user
  request/token counters for the AI functions). All document/row-level scoped.
- Storage bucket `photos` (profile photos): file security on, bucket-level
  `create("users")`, files owner-only. The `chat` function's
  `PHOTOS_BUCKET_ID` variable lets account deletion remove the photo.
- `medications` personalization attributes (`kind`, `asNeeded`, `endDate`,
  `weekdays`, `followUp`, `notify`; `dosage` optional) are added by
  `scripts/appwrite/personalization-v1.sh`. Run it before shipping any build
  that sends them: Appwrite rejects unknown attributes.
- Functions: `chat` (assistant + delete-account) and `scan-label` (vision).
  Both need the `users.read` scope (email-verification check) and the
  `RL_DB_ID` variable (rate limiter — without it they return 503). Optional
  limit overrides: `RL_CHAT_*`, `RL_SCAN_*`, `RL_CHAT_GLOBAL_TOKENS_DAY`
  (default 2M), `RL_SCAN_GLOBAL_TOKENS_DAY` (default 1M).
  Deploy via the Appwrite console (Git integration) or CLI.
- **Auth email links** (verification, password reset) point at the landing site
  (`https://simplicare-landing-site.vercel.app/verify-email` and `/reset-password`),
  which completes them over Appwrite's REST API. Appwrite rejects the app's
  `simplicaremobile://` scheme as a redirect URL, so that host must be registered
  as a **Web platform** in the Appwrite project. Base URL: `AUTH_LINK_BASE` in
  `lib/auth-context.tsx`.
- Deploy note: `appwrite --force push function --function-id chat --activate true`
  runs non-interactively. Otherwise the CLI's `push functions` is interactive; for CI/automation use
  `appwrite functions create-deployment --code <dir> --activate true`.
  Setting `--scopes` via `functions update` **wipes `execute`** unless you also
  pass `--execute users`.

## Environment variables

Client vars live in `.env.local` (gitignored) and are inlined at build time.
They're all `EXPO_PUBLIC_*` (public by design — safe in the bundle). For **EAS
cloud builds** the same values are set in `eas.json` (since `.env.local` isn't
uploaded).

```
EXPO_PUBLIC_APPWRITE_ENDPOINT              https://nyc.cloud.appwrite.io/v1
EXPO_PUBLIC_APPWRITE_PROJECT_ID
EXPO_PUBLIC_APPWRITE_PLATFORM
EXPO_PUBLIC_APPWRITE_DB_ID
EXPO_PUBLIC_APPWRITE_MEDS_COLLECTION_ID
EXPO_PUBLIC_APPWRITE_ADHERENCE_COLLECTION_ID
EXPO_PUBLIC_APPWRITE_PHOTOS_BUCKET_ID      (optional; profile photos)
```

`ANTHROPIC_API_KEY` is **not** here — it lives only in the Appwrite Functions'
environment (project-global variable).

---

## Getting started (development)

```bash
npm install
npx expo start            # Metro dev server; press i / a for simulators
```

- **iOS Simulator:** `npx expo start` → press `i`.
- **Android:** an emulator is set up locally (`Pixel_API_34`). Start Metro, then
  `npx expo run:android` for a dev build with hot reload.
- react-native-appwrite is a native module, so the app needs a **dev build**
  (not Expo Go) to run auth/data features.

## Building for the stores

```bash
eas build -p android --profile preview       # installable APK for testing
eas build -p android --profile production     # AAB for Google Play
```

`eas.json` defines `preview` (APK) and `production` (AAB) profiles and carries
the public Appwrite env for cloud builds.

---

## Conventions

- **Where logic lives:** data/session/notifications in `lib/`; presentational
  and feature components in `src/components/`; design tokens in `src/theme`.
- **Colors/spacing** come from `src/theme/tokens.ts` (brand: forest `#04342C`,
  teal `#1D9E75`). Don't hardcode brand colors in screens.
- **Frequency** is stored on the med's `frequency` field: `once|twice|thrice` or
  `every:N` for interval meds (see `src/utils/time.ts`).
- **Adherence identity** is per dose: `` `${medId}@${timeHHmm}` `` (see
  `lib/api/medications.ts`).

## Security & privacy highlights

- Per-user data isolation (document-level permissions); verified no cross-account
  access.
- AI functions (`chat`, `scan-label`) only serve **verified-email** accounts,
  allow one in-flight call per user, and are rate-limited + token-budgeted per
  user, plus a global daily token cap per function. The limiter fails closed.
- Client-supplied AI context and model output are length-capped and sanitized;
  label contents are never logged.
- On-device data (guest meds/adherence, AI chat history, prefs) is encrypted at
  rest (XChaCha20-Poly1305, key in iOS Keychain / Android Keystore via
  `expo-secure-store`; see `src/utils/storage.ts`). Android backups are off.
- Profile photos are owner-only and re-encoded on upload (strips EXIF/GPS).
- Reminders don't name the medication on the lock screen unless the user opts in.
- In-app account deletion removes account + meds + adherence + photo + limiter
  records; sign-out/deletion also clears device chat history and reminders.
- AI chat history is device-local and auto-expires after 7 days.
- No hardcoded secrets; `.env.local` gitignored; AI key server-side only.
