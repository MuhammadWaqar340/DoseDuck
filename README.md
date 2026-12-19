# DoseDuck 🦆

A medication reminder app with a duck named **Dosey** who looks after your medicines,
reminds you out loud when a dose is due, and cheers when you take it.

Built with **Expo (React Native, SDK 58)**, **Expo Router** and **Supabase**.
Android first; iOS uses the same code.

## What works in this first milestone

- Email sign-up, sign-in and password reset (Supabase Auth, email confirmation links open the app).
- Add, edit, pause and delete medicines: name, strength, dose, form, instructions, pill count, colour,
  and an optional last day for a course. Pill counts go down by the dose ("2" tablets count 2).
- Several reminder times per medicine, every day or chosen weekdays.
- Reminders scheduled on the phone (work offline, with the app closed). On Android they use
  exact alarm-clock delivery and a high-priority channel.
- Notification buttons: **Taken**, **Snooze**, **Skip**.
- Full-screen reminder with Dosey, spoken aloud in English, Urdu, Hindi, Arabic or Spanish
  (text-to-speech), or **your own recorded voice** for each medicine.
- Today screen with Dosey's mood, due / late / missed / taken doses, one-tap Taken, refill warnings.
- Settings: duck name, language, tone (Cheerful, Calm, Strict coach), voice mode, snooze length,
  test reminder, trial status.

Milestone 2 adds the **full-screen Dosey alarm** (Android): at dose time Dosey turns on the screen,
appears over the lock screen and speaks, even with the app closed (local native module in
`modules/dosey-alarm`). Taken / Snooze / Skip work on the lock screen.

Milestone 3 adds the **family flock** with missed-dose alerts:

- A patient invites family from the **Flock** tab with a 6-letter code (valid 3 days) and chooses
  what each person sees: only missed doses, or everything (medicines and today's doses).
- If a dose is still not taken 30, 45, 60 or 90 minutes after its time (the patient picks), the
  family gets a push notification in their own Dosey language: "Ammi hasn't taken a dose".
  If it's taken later, they get "Ammi took the dose". Skipped doses never alert anyone.
- Caregivers see each person's missed doses for the week, can mute alerts or rename the person
  ("Ammi"), and can leave. Patients can remove a caregiver at any time.

How an alert travels, kept cheap on purpose (no Edge Functions, cron jobs or SMS):

1. The patient's phone already knows whether Taken was tapped. The native alarm arms a check for
   the alert time; if the dose is still open it calls the `device_report` database function with
   a per-phone device key (stored only as a hash), even with the app closed. Taken and Skip from
   the lock screen are sent the same way right away. Reports wait on the phone while offline.
2. The database records the alert and sends one request to the free Expo push service via `pg_net`.

So Supabase only does work when a dose is actually missed. The limit: if the patient's phone is
off or offline, the alert goes out when it is back online. When the app opens, it also reports any
overdue doses as a safety net (this is also how iPhones report until the iOS alarm exists).

### Family alerts need Firebase (one-time setup)

Push notifications on Android go through Firebase Cloud Messaging, so the caregiver's phone needs
a build that includes Firebase:

1. In the [Firebase console](https://console.firebase.google.com) create a project, add an Android
   app with package `com.doseduck.app`, and download `google-services.json` into the project root
   (it holds public identifiers and can be committed).
2. In Firebase **Project settings > Service accounts**, generate a private key and upload it to EAS:
   `npx eas-cli@latest credentials` > Android > Google Service Account > *Push Notifications (FCM V1)*.
   Keep that key file out of git.
3. Make a new build. `app.config.ts` picks up `google-services.json` automatically.

Without this the app still works: caregivers see missed doses in the Flock tab, but no push arrives.

### Free trial and the one-time unlock

Everyone gets 14 days of everything. After that, one Google Play payment unlocks DoseDuck for life
(no subscription, no ads). Without it, medicine reminders keep working as ordinary notifications;
only the extras pause: the full-screen alarm, Dosey's voice and family alerts. People who only look
after someone never pay.

How it works: the app buys through Google Play billing (`expo-iap`, no third-party service), then
sends the purchase token to the `verify-purchase` Edge Function. The function asks Google whether
the purchase is real and records it with the `record_purchase` database function, which only the
server can call. The app never sets `purchased_at` itself. The function runs only when someone
buys or restores, so it costs nothing day to day.

One-time setup:

1. **Play Console > Monetize > Products > In-app products**: create a product with the ID
   `doseduck_lifetime`, set its price and activate it. (Play Console needs an uploaded build that
   includes billing before it lets you create products.)
2. **Google Cloud**: create a service account and a JSON key for it, and enable the
   *Google Play Android Developer API*. In **Play Console > Users and permissions**, invite the
   service account's email with *View financial data* and *Manage orders* for DoseDuck.
3. **Supabase > Edge Functions > Secrets**: add `GOOGLE_PLAY_SERVICE_ACCOUNT` with the whole JSON
   key as its value. Keep the key file out of git.
4. Deploy the function with JWT checks off (it checks the session itself):
   `npx supabase functions deploy verify-purchase --no-verify-jwt`.
5. Make a new build (billing is native code). To test without paying, add your Google account under
   **Play Console > Settings > License testing**; tester purchases unlock and are marked as tests.

Until the secret is set, purchases are not confirmed and Google refunds them after 3 days.

## Offline

DoseDuck saves what it last loaded on the phone (per account, in AsyncStorage), so it opens and
works with no connection:

- Today's doses, medicines and schedules, the streak, settings and the flock show the last saved
  copy, with a "You're offline" banner and the time it was saved.
- Taken, Skip and Undo (from the app, a notification or the lock-screen alarm) are saved in an
  outbox on the phone, shown at once, and sent to Supabase when the connection is back. Sending is
  safe to repeat (`log_dose` upserts by medicine and time), so nothing is counted twice. Snooze is
  local and needs no sync.
- The app checks again when it comes to the foreground and every 30 seconds while it is open and
  offline. The native alarm keeps its own queue and reports in the background as before.

Limits: adding, editing or deleting medicines, changing settings and flock changes still need a
connection. History months that were never opened online can't be shown offline. The first
sign-in needs a connection. The web build keeps no offline copy of the session.

History, streaks and Dosey's pond are in the app (History opens from the streak on the Today screen).
Settings also has Change password, Delete account (removes the account and all its data),
the running version and Check for updates.

## Tests

`.github/workflows/ci.yml` runs type-check, lint, unit tests and an Android bundle on every pull request.
The unit tests in `tests/` cover the pure logic in `src/lib` and run with Node 22, no extra packages:

```bash
node --experimental-strip-types --no-warnings --import ./tests/register.mjs --test "tests/**/*.test.mjs"
```

Coming next: iOS AlarmKit alarm and iPhone purchases.

## Run it

```bash
cp .env.example .env
npm install
npx expo run:android      # builds a development build on a connected phone or emulator
```

Expo Go is not enough: notifications with exact alarms, voice recording and the date picker need a
development build. Build one in the cloud with `npx eas-cli@latest build --profile development --platform android`.

## Supabase

The schema lives in `supabase/migrations`. It creates `profiles`, `medicines`, `schedules` and
`dose_logs`, all with Row Level Security so each user only sees their own data, plus a `log_dose`
function that records a dose and counts down the pill supply. Milestone 3 adds `flock_links`,
`missed_dose_alerts` and `push_tokens`; caregivers with "full" sharing can read (never change)
the patient's medicines and doses. Milestone 4 adds `private.purchases` and `record_purchase`
for the one-time unlock.

Auth settings to set in the Supabase dashboard (Authentication > URL Configuration):

- Add `doseduck://**` to **Redirect URLs** (and `exp+doseduck://**` for development builds).

## Builds

| How | When |
| --- | --- |
| `npx eas-cli@latest build -p android --profile preview` | Normal path, uses the free EAS quota |
| GitHub Actions > **Android build (GitHub fallback)** > Run workflow | When the EAS quota is used up. Runs `eas build --local` on a GitHub runner and uploads the APK/AAB as an artifact |

### Over-the-air updates (no new APK)

Builds include `expo-updates` and listen on a channel named after their profile (`preview`, `production`).
JavaScript-only changes reach installed phones as an update, downloaded the next time the app opens:

```bash
npx eas-cli@latest update --channel preview --message "What changed"
# or run the EAS workflow .eas/workflows/preview-update.yml from expo.dev
```

`runtimeVersion` uses the `fingerprint` policy, so an update only goes to builds with the same native
code. Native changes (anything in `modules/`, new native packages, `app.json` plugins or permissions)
still need a new build.

The fallback needs an `EXPO_TOKEN` repository secret. Run `npx eas-cli@latest init` once to link the
project to your Expo account before the first build.

## Checks

```bash
npm run typecheck
npm run lint
```
