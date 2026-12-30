# Coconut

<p align="center">
  <a href="https://seedworkslab.de/apps/coconut/">
    <img src="https://seedworkslab.de/assets/readme/download-coconut.svg" alt="Download Coconut" width="340">
  </a>
</p>

<p align="center">
  <img src="assets/coconut-banner.webp" alt="Coconut — a private, offline-first budget tracking app" width="640">
</p>

<p align="center">
  A private, offline-first Android budget app built around a monthly allowance and a savings reserve.<br>
  Everything stays on your device by default — no account, no network, no tracking. Optional shared expenses with trusted users.
</p>

---

## About

Coconut models a single person's personal financial system, not a banking or
accounting tool. Every month you get a monthly allowance, plan fixed expenses
and flexible budgets against it, and any amount left over automatically flows
into your savings reserve.

All data lives in a local SQLite database on the device — the single source of
truth. The app works fully offline and makes **zero network requests** by default. There is
no backend, no account system, no advertising, and no analytics unless you opt in.

Optional shared expenses: two or more authenticated Coconut users (typically a couple)
can connect in a Shared Space and track shared expenses within a Shared Period — each
expense carries explicit per-person split amounts. When a period is closed, Coconut
auto-generates a permanent closing report (who paid, each share, each member's paid
total, and the net who-owes-whom settlement). A shared expense automatically generates
each participant's linked personal transaction — its amount is always derived from that
person's split, so the shared record and the personal budgets never drift apart.

## Key features

- **Monthly allowance** — set how much is available each month; past months keep their own allowance.
- **Fixed expenses** — recurring bills, with four estimation strategies (manual, last month, recent average, full history) for variable bills.
- **Flexible budgets** — discretionary spending categories planned per month, with actual-versus-planned tracking per budget.
- **One-off income** — a bonus or gift is added to the month's available money; whatever is unused stays in the reserve.
- **Yearly subscriptions** — spread a once-a-year charge across the year as a flat monthly amount, optionally deducted from each month's available funds, with a renewal-month reminder.
- **Savings reserve** — start/end balance per month and a month-end surplus that moves into savings automatically when the month is closed. A positive adjustment means you saved; a negative one means spending drew from the reserve.
- **Transactions** — unlimited entries tagged to a budget (with merchant-based budget suggestions) and optional photo attachments.
- **Statistics** — spending trends, averages, reserve development, and per-category performance over time.
- **Shared expenses** — create a Shared Space with one or more trusted users and track expenses with arbitrary per-person splits inside a Shared Period. Closing a period auto-generates a permanent report (who paid, who owes whom); each participant gets an automatically-maintained linked personal transaction.
- **Overview home screen** — reserve balance, allowance/income/spent/remaining at a glance, and cards for fixed expenses, flexible budgets, income and yearly subscriptions.
- **Theme** — Material Design 3 with light, dark and system appearances.
- **Backup & restore** — export your whole database to a portable file, or restore from one.

## Data & privacy

- Single-user, local-first: the database never leaves your device unless you opt in.
- Money is stored as integer cents — no floating point anywhere.
- The only optional external service is SeedWorks Cloud (the shared SeedWorks Supabase backend), or your own Supabase project when self-hosting: opt-in row-level sync of your personal data across your devices, and opt-in Shared Expenses with other authenticated users (sync disabled by default). Only a public publishable key ships in the app; service-role secrets never leave the server. Row Level Security separates each user's personal rows from shared-space rows.
- The cloud schema lives in the central `SeedWorks/Supabase` repository under the `coconut` schema. Self-hosted projects apply those migrations before connecting.
- No analytics, advertising, or third parties.

## Tech stack

- React Native via **Expo SDK**
- **TypeScript** (strict mode)
- **expo-sqlite** for local storage
- **Expo Router** for file-based navigation
- **React Native Paper** (Material Design 3) for UI
- **dayjs** for date handling
- **Jest** + jest-expo for unit tests
- **@supabase/supabase-js** (optional — personal-data sync and Shared Expenses via Supabase Auth + RLS)
- **react-native-web** for the desktop/web build

## Getting started

Prerequisites:

- Node.js 22+
- JDK 21 for Android native builds, with `JAVA_HOME` pointing to that installation
- Android SDK (API 29 / Android 10 or newer) and an emulator

| Command            | Description                                   |
| ------------------ | --------------------------------------------- |
| `npm install`      | Install dependencies                          |
| `npm run start`    | Start the Expo dev server                     |
| `npm run android`  | Run in the Android emulator                   |
| `npm run web`      | Run the desktop/web build                     |
| `npm test`         | Run unit tests                                |
| `npm run typecheck`| TypeScript check (`tsc --noEmit`)             |
| `npm run lint`     | Lint the code (`expo lint`)                   |

### Android build Java version

Use JDK 21 for Expo prebuild and Gradle, even if your system defaults to a newer
Java version. Java 25 emits a native-access warning from Prefab's bundled JNA;
the Android Gradle plugin treats that warning as an error during native CMake
configuration. This can appear as a `react-native-worklets` failure rather than
a Java compatibility error.

For example, on Fedora with OpenJDK 21 installed:

```sh
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk
export PATH="$JAVA_HOME/bin:$PATH"
java -version
npx expo run:android
```

Use your own JDK 21 installation path on other systems. Android Studio's Gradle
JDK setting should also point to JDK 21. Updating the installed app must preserve
its data; never uninstall it or clear its storage to resolve a build problem.

## Native dependency compatibility

Worklets and Reanimated are pinned to the installed Expo SDK's supported
versions, rather than accepting whichever optional peer versions npm selects.
See [distribution size and packaging](docs/package-size.md) for smaller Android
APKs, desktop dependency isolation and required device acceptance checks.

Run `npm run check:native-deps` after dependency changes; release builds also run
this check before Android prebuild. When upgrading Expo, update these pins
together with `expo/bundledNativeModules.json`'s recommendations and rebuild the
native application, not just its JavaScript bundle. Test the release APK on an
ARM64 phone as well as the emulator; emulator startup alone is not sufficient.

## Hosted web build

Use `npm run export:web` for the account-optional local web export; Electron
uses the same command. It explicitly disables hosted mode and clears Metro's
cached environment flags, so building a hosted ZIP first cannot change desktop
login behavior.

`npm run export:hosted-web` builds an account-required version for
`https://coconut.seedworkslab.de/` and creates `build/coconut-web.zip`, including
root-relative assets, a deep-link `404.html`, `CNAME` and `.nojekyll`.
`seed release coconut` builds this archive alongside Android and Electron.
Publishing a stable GitHub release deploys its exact `coconut-web-<version>.zip`
through `.github/workflows/deploy-web.yml` to Coconut's own GitHub Pages site.
Drafts, prereleases and local-only builds do not deploy. No deployment branch,
cross-repository push, personal token or website staging is needed.
See [the domain setup guide](docs/hosted-web.md) before the first publication.

The hosted version uses the same Seed account credentials, but its subdomain
has a separate browser login session and SQLite cache per signed-in user.
“Sign in with SeedWorks” uses central authorization at `seedworkslab.de` and
authorization-code PKCE; an existing central session avoids entering a password
again. App tokens refresh through Supabase's OAuth endpoint. There are no shared
domain cookies or browser client secrets. Sign-out is local to Coconut; revoke
app access from the central account page. Deploy the backend client-isolation
migration before enabling this flow (see the setup guide).
First use requires an online
pull; later visits can use the cached dataset offline while their session remains valid. Signing out locks the
interface, but GitHub Pages cannot erase or encrypt browser storage: do not
use an untrusted or shared browser for sensitive financial data. Browser
storage can be cleared; sync status should be checked before relying on
another device to hold the latest edits.

## Project structure

```
src/
├── app/           # Expo Router screens (file-based routing: (tabs), planning, income, subscription, ...)
├── components/    # Reusable UI components (React Native Paper based)
├── config/        # App metadata and What's New entries
├── data/          # DataProvider (React context that owns app state)
├── database/      # SQLite schema, migrations, repositories and queries
├── models/        # TypeScript domain models
├── services/      # Pure business logic (allowance, reserve, forecast, statistics, shared expenses)
├── sync/          # Optional Supabase sync engine (personal data + Shared Expenses)
├── theme/         # Material 3 theming
└── utils/         # Generic helpers (date, currency, formatting)
tests/             # Jest unit tests
assets/            # App icons, logo and banner
```

## Documentation

- [`idea.txt`](idea.txt) — full product and architecture specification
- [`AGENTS.md`](AGENTS.md) — coding conventions for AI agents

## License

AGPL-3.0 — see [LICENSE](LICENSE).
