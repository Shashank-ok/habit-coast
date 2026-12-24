# Habit Coast

[![Build and tests](https://github.com/Shashank-ok/habit-coast/actions/workflows/ci.yml/badge.svg)](https://github.com/Shashank-ok/habit-coast/actions/workflows/ci.yml)

**[Open the live website](https://habit-coast.onrender.com/)** · [Screenshots](#screenshots) · [Run locally](#try-it-locally) · [Architecture](#architecture)

Track habits, see how often you show up, and plan what you can spend after bills. Habit Coast is a retro MERN app with pixel typography, an ASCII coastline and a guided habit coach.

**Try the demo without signing in.** The free Render service may take a moment to wake up. Demo changes stay in your browser. Sign in with Google or a verified email address to start a separate, synced account.

[![Habit Coast in light mode with two of four daily habits complete and a penguin landscape](docs/today.png)](https://habit-coast.onrender.com/)

## Screenshots

These screenshots use sample data from the live demo. Select any image to enlarge it.

| Weekly completion, streaks and achievements | Monthly budget, spending and unpaid bills |
| --- | --- |
| [![Progress charts and 28-day check-in history](docs/progress.png)](docs/progress.png) | [![Expense categories, monthly trend and upcoming bills](docs/expenses.png)](docs/expenses.png) |
| **Guided coaching** | **Correcting a past check-in** |
| [![A coach suggestion to change the timing of a walk](docs/coach.png)](docs/coach.png) | [![Check-in editor with minimum, target and stretch goals](docs/history.png)](docs/history.png) |

<p align="center">
  <a href="docs/night.png"><img src="docs/night.png" width="74%" alt="Daily checklist in dark mode"></a>
  <a href="docs/mobile.png"><img src="docs/mobile.png" width="21%" alt="Mobile checklist with collapsed navigation"></a>
</p>

## Two-minute walkthrough

1. Open **Read 10 pages** in Today and log the minimum. Even one page keeps your streak. Upgrade to the target to earn the difference in XP.
2. Open **Progress** and set a weekly completion goal. See how many more check-ins you need, compare the same weekdays last week, and plan a focus for next week. Two automatic freezes each month protect at-risk streaks for an entire day. Streaks and levels unlock new landscapes.
3. In **Expenses**, add a recurring bill. Compare **Remaining budget** and **After bills**. Confirm the actual amount when you pay. Removing the linked expense reopens that payment.
4. In **AI Coach**, choose **I missed a habit**, select a habit and explain what got in the way. Review the proposed change before applying it. You can inspect and delete saved preferences in Settings.

The coach matches habit history and optional notes to reviewed suggestions drafted with Gemini. It runs in the browser. The app sends no personal or financial records to Gemini and makes no live model calls.

## Try it locally

For the demo, use Node.js 26 and npm 11, the versions used in CI. Dependencies require Node.js 24.12 or later. No accounts or API keys are required.

```sh
git clone https://github.com/Shashank-ok/habit-coast.git
cd habit-coast
npm ci
npm run dev
```

Open [localhost:5173](http://127.0.0.1:5173). To serve a production build, run `npm run build` then `npm start`. Use `PORT` to select a different port.

<details>
<summary>Run local MongoDB accounts without Firebase</summary>

Stop the demo server and run `npm run local`. This builds the client, starts a loopback-only MongoDB instance and serves the app with local email and password accounts. The first launch downloads MongoDB 8.0.40 if needed. Open the user icon, choose Register and use a test email and a unique test password of at least 10 characters. This mode has no email verification, Google sign-in or password recovery. Passwords are hashed with scrypt. A session token is scoped to the tab and expires after 12 hours or on server restart. Sign in again before account deletion if more than five minutes have passed. Each new account starts empty.

Keep the ignored `.local/data` and `.local/db-password` together for local accounts. Losing the database password prevents access to those files. Treat both as private and keep backups in a protected location. Only run local mode on a trusted development machine. Do not expose the server through a public tunnel.

</details>

The default local demo uses synthetic data. It writes to local storage for this browser and origin, separate from cloud accounts. Anyone sharing the browser can see demo entries. Use sample data. Settings includes JSON export, Start empty and Reset sample data. Choose currency before recording money. INR is the default. Switching currencies after creating a budget, bill or expense is disabled.

## More ways to use the app

### Import expenses

In **Expenses → Import CSV**, download the example, then select a file to preview it. The browser reads up to 500 rows and 512 KB. Use an ISO date, a positive amount with up to two decimal places and your account currency.

```csv
Date,Name,Category,Amount,Currency
2026-01-05,"Lunch, campus",Food,125.50,INR
```

The preview flags invalid rows, linked bill payments and duplicates. A duplicate has the same date, amount, name and category, ignoring letter case. Add a genuine identical purchase manually. Only confirmed rows go to the server, which revalidates the batch and writes it in one revision. An outdated revision rejects the whole batch. Refresh and preview again to reconcile a concurrent edit.

### Daily use

- **Today** lets you start from a walking, reading, focus or journal template. Expand a habit to enter the actual amount. A focus timer for minute-based habits supports pause and resume. Keep the habit open for the session. When time runs out, choose whether to add those minutes. Nothing is logged automatically.
- **Progress** lets you select a day in the heatmap or use Edit history for older dates. Corrections use that date’s schedule and thresholds, preview XP and freeze changes, and replay your streaks. Previously unlocked scenery stays available. Archived habits can be copied into a new streak in Settings.
- **Expenses** lets you reuse last month’s budget, inspect monthly totals, search and sort, and export the filtered results as CSV. The daily estimate divides the balance after unpaid bills by the days remaining including today. It uses only the selected month. Older unpaid bills remain accessible separately from the bell.
- **AI Coach** compares the last seven full days to the seven before them and looks for recurring weekday patterns across 28 days. A weekly pattern needs at least three examples of each weekday being compared. The UI explains the local coaching method. No habit changes happen until you approve them.
- **Settings** lets you export and restore a JSON snapshot. To move demo data into an account, export the demo first, sign in and select Import JSON. Review the record counts. Confirming requests a download of your previous data and replaces the entire destination. Backups contain unencrypted personal and financial records. Browser alerts reset to off. Protect backups like private files.

## Architecture

```mermaid
flowchart LR
  UI[React and TypeScript] -->|local demo| Local[Browser storage]
  UI -->|Google or email| Auth[Firebase Authentication]
  UI -->|ID token and revision| API[Express on Node.js]
  API -->|Mongoose| DB[(MongoDB)]
  Author[Owner only authoring tool] -->|fictional cases| Gemini
  Gemini --> Review[Manual review]
  Review --> Library[Static suggestion library]
  Library --> UI
```

- **src/engine.ts** validates commands with Zod. All modes use the same pure rules. Habit versions preserve historical schedules. Computed streaks replay scheduled days in the account time zone. The monthly bank protects all at-risk streaks on two dates. Frozen days earn zero XP. Rest days stay outside completion denominators. Minimum, target and stretch earn 5, 10 and 15 XP. Seven and thirty consecutive completions add milestone bonuses. Levels advance every 100 XP.
- **src/Art.tsx** draws four landscapes on a responsive text grid. **Reports.tsx** loads Recharts on demand. Theme and sidebar styles are in **src/style.css**.
- **server.ts** serves the production bundle and same-origin JSON API. `GET /api/config` reports demo mode, a local mode flag or public Firebase web configuration. Cloud requests to `/api/state` require a verified identity. The server derives the account ID from the token. Updates require the current revision and a validated command. Deleting account data requires a sign-in within the last five minutes. The client then deletes the Firebase login.
- **storage.ts** stores one bounded MongoDB document per account ID. A conditional write on UID and revision updates all dependent values together. Conflicts return 409. Refresh and review changes before retrying. This replaces the initial multi-collection design for the portfolio build. Writes are capped at 4 MB per account and reads return the complete state. Large histories would need partitioning and pagination. Account data refreshes on tab focus, reconnect and roughly once per active minute. Demo writes are local and do not migrate to a new account.
- **Reminders** run while the site is open. Browser notifications require permission and compatible browser support. Quiet hours suppress desktop alerts. If a tab sleeps, due items appear on return. No cron, email reminders or background push server runs. Open the bell to see unpaid and overdue items.
- **Coaching** uses structured choices, local history, optional notes and a suggestion library. Financial data never goes to a model. Memory matches notes containing a habit name and recognized obstacle tags. There is no automatic transcript retention, live chat model or API cost for visitors.

## Connect private accounts

1. Create a free MongoDB Atlas cluster or use a local MongoDB instance. Set up a dedicated database user with access only to the app database. Restrict network access to the relevant client or hosting addresses. Use a connection string containing the database name.
2. Create a Firebase Spark project and register a web app. Enable Google and email/password providers. Add the local and deployed domains to the authorized list. Configure verification and password reset emails. The server uses Firebase Admin ID token verification with the project ID.
3. Copy `.env.example` to `.env`. Fill MONGODB_URI and all four FIREBASE values from the Firebase web configuration. Never commit private credentials. Restart the app. Incomplete settings leave the site in local demo mode.
4. Verify registration, email confirmation, recovery, Google linking, logout and deletion using disposable accounts on your own deployment. Use a second browser to test synchronization.

Keep the database URI server-side. Only the four [Firebase web settings](https://firebase.google.com/docs/projects/api-keys) are returned to browsers in cloud mode. Keep provider credentials, database backups, browser traces and personal exports out of Git.

## Prepare Gemini suggestions

The included suggestions were drafted with Gemini using fictional scenarios, then reviewed and edited. The app fills in each habit’s minimum on the device. The optional owner tool is the only code that calls Gemini. Use a verified free, unbilled development project and an eligible free text model. Configure GEMINI_API_KEY and GEMINI_MODEL only on the authoring computer. Run `npm run suggestions`. The tool makes one request with fixed fictional examples and writes to `.local/review.json`. Review each suggestion, copy approved text into `src/coaching.json` and rebuild. Keep the current library if generation fails. No personal records, credentials or real conversations belong in prompts. Do not put Gemini keys on Render.

## Verification

- `npm test` runs rule tests. To include integration tests on Windows PowerShell run `$env:RUN_MONGO='1'; $env:MONGOMS_DOWNLOAD_DIR="$PWD\.local\mongo"; npm test`. The test runner downloads a temporary MongoDB binary on first use. It uses isolated database instances and stub Firebase identities.
- With Chrome installed, run `npm run build` then `npm run e2e`. Playwright starts a server on port 4173 unless you supply `TEST_URL`. Tests cover three viewport widths, simulated missed days, weekly goals and CSV import retries.
- GitHub Actions runs the build, rule tests, isolated MongoDB integration tests and Chrome demo flows on pushes and pull requests to main. These checks use synthetic data and require no production secrets.
- With a local account server on port 5173, use PowerShell to run `$env:LOCAL_E2E="1"; $env:TEST_URL="http://127.0.0.1:5173"; npm run e2e -- browser/extras.spec.ts`. This exercises a disposable account, including deletion.
- Before release, check native notification support on the target device, screen reader labels, keyboard focus, account linking, database recovery, cold start and current free plan limits.

## Free deployment

Use a Git repository connected to a Render Free Node web service. Build with `npm ci --include=dev && npm run build` and start with `npm start`. The Render environment sets PORT and RENDER. Configure the five account variables together in the service environment. Add the service host to Firebase authorized domains and the service outbound ranges to the MongoDB network configuration.

Set the Render health check path to `/healthz`. It reports the storage mode and database connection readiness without credentials. No account variables selects demo mode. Partial settings on Render prevent startup. After setup, verify that the mode is `cloud`, that unauthenticated requests to `/api/state` return 401, and that a Google sign-in can save a habit and load it again after a refresh. The health check alone cannot verify OAuth consent, provider settings or database write permissions.

Keep billing off. Free service quotas, cold starts and storage limits apply. Use a synthetic account to smoke-test the preview before sharing a public link. Keep encrypted exports before changes to the document format. Roll back to the prior build if needed. This project is designed for a portfolio demonstration and has not been audited for sensitive financial data.
