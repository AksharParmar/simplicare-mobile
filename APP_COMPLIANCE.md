# SimpliCare — App Store & Play Store compliance

Working checklist for the legal/privacy side of both store submissions. Not legal
advice — for a health-related app, have a lawyer review the policy and terms once.
Play-specific form answers live in [`PLAY_STORE_LISTING.md`](PLAY_STORE_LISTING.md).

## 1. Legal documents

| Document | In-app (source of truth) | Hostable copy | In-app entry points |
|---|---|---|---|
| Privacy policy | `src/content/privacy.ts` | `privacy-policy.md` → live at `https://simplicare-landing-site.vercel.app/privacy` | Splash / sign-in footers, sign-up + guest-setup consent line, You → Privacy policy, Help |
| Terms of service | `src/content/terms.ts` | `terms-of-service.md` → **not hosted yet** (publish at `/terms`) | Same as above, You → Terms of service, Help |
| Medical disclaimer | Terms §1 and §2, privacy §10 | — | Help → Medical disclaimer |

Keep each in-app copy and its `.md` copy in sync when either changes.

**Still to do:** host `terms-of-service.md` on the landing site next to the privacy page.
Neither store strictly requires a Terms URL (Apple only needs a privacy-policy URL, and
gives you its standard EULA by default), but linking it from the listing is good practice.

## 2. Apple App Store

- **Privacy policy URL** (App Store Connect → App Information): the live `/privacy` URL.
- **Terms / EULA:** Apple's standard EULA applies by default. To use the custom Terms
  instead, paste `terms-of-service.md` in App Store Connect → EULA. Apple's custom-EULA
  rules want a developer name **and address**; the policy currently omits an address
  (none yet), so add one first if you go custom.
- **App Privacy ("nutrition label")** — conservative answers, all *linked to the user*,
  **not used for tracking**, purpose *App Functionality*:
  - Contact Info → Email Address, Name
  - Health & Fitness → Health (medications, schedules, adherence)
  - User Content → Photos (profile photo), Other User Content (AI assistant messages and
    label-scan photos, sent to the AI provider and not stored on our servers)
  - Identifiers → User ID
  - **Tracking: No.** No third-party advertising or analytics.
- **Account deletion (5.1.1(v)):** met — In-app *You → Account & security → Delete account*.
- **Health data (5.1.3):** met — no ads, no analytics, no sale or sharing for marketing.
- **Medical-app disclosures (1.4.1):** the not-medical-advice text is in Terms §1 and the
  Help screen. Put one line in the App Review notes: "Informational medication reminder
  tracker; does not diagnose or prescribe." Give the reviewer a demo account.
- **Sign in with Apple:** not required, since the app has no third-party/social login.
  (If Google/Apple sign-in is added later, revisit.)
- **Permission strings** (camera, photos): present in `app.json`. Notifications use the
  system prompt.
- **Age rating:** answer the questionnaire honestly for medication/treatment information
  and "Unrestricted web access: No". Terms require users to be 18+.

### Two items that need your decision (not changed in code)

1. **Export compliance — `ITSAppUsesNonExemptEncryption` is `false` in `app.json`.** Since
   2026-12-18 the app encrypts local data with its own XChaCha20-Poly1305 (`@noble/ciphers`,
   `src/utils/storage.ts`), which is encryption beyond what the OS provides for HTTPS.
   That probably means the answer should be `true`, followed by the mass-market
   self-classification Apple/BIS ask about. Worth confirming before submission.
2. **Consent before sharing data with third-party AI (Guideline 5.1.2(i)).** Done: before
   the first chat message or label scan, a one-time sheet (`AiConsentSheet`) says what is
   sent (question and chat, medication/supplement list with doses and schedule, label
   photos), to whom (Claude by Anthropic, via our Appwrite backend), that it isn't used for
   training, and that it's optional. "Not now" sends nothing. The choice is stored encrypted
   and versioned (`src/utils/ai-consent.ts`, bump `AI_CONSENT_VERSION` to re-ask) and can be
   turned off in You → AI data sharing.

## 3. Google Play

- **Privacy policy URL, Data safety, account-deletion URL, target audience 18+, content
  rating:** all covered in `PLAY_STORE_LISTING.md` §3–4.
- **Health apps declaration** (Policy → App content → Health apps): select that it's a
  medication-management/wellness app, not a regulated medical device.
- **Medical disclaimer:** include "not medical advice" in the store description.
- **AI-generated content policy:** Play expects apps with generative AI to give users a way
  to report offensive output in-app. The assistant has none today — consider a "report this
  response" action before launch.
- **Account deletion:** met in-app, plus the web deletion link in the privacy page.

## 4. Quick pre-submission list

- [ ] Host `terms-of-service.md`; add its URL to both store listings.
- [ ] Redeploy the landing site if `privacy-policy.md` changes.
- [ ] Decide the encryption-export answer (§2.1).
- [x] AI-consent step (§2.2). Still decide on an AI "report response" action (§3).
- [ ] Fill App Privacy / Data safety using the tables above.
- [ ] Add a mailing address to the policy and terms if a store asks for one.
