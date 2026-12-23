# habit

A retro habit and expense tracker built with MongoDB, Express, React and Node.js. The dashboard combines a pixel checklist and a landscape drawn with ASCII characters. The guided coach runs locally using a reviewed tip library.

![Today on desktop](docs/today.png)

[Dark theme](docs/night.png) · [Mobile checklist](docs/mobile.png) · [Expenses](docs/expenses.png) · [Progress](docs/progress.png) · [History editor](docs/history.png)

## Try it locally

Install Node 22.14 or later and npm. From the project directory run `npm ci`, then choose one mode.

- **Full MERN on your computer** — Run `npm run local`. This builds the client, starts a loopback-only MongoDB instance and serves the app with local email and password accounts. The first launch downloads MongoDB 8.0.12 if needed. Open the user icon, choose Register and use a test email and a unique test password of at least 10 characters. This mode has no email verification, Google sign-in or password recovery. Credentials are hashed with scrypt. An opaque session token is scoped to the tab and expires after 12 hours or on server restart. Sign in again before account deletion if more than five minutes have passed. Each new account starts empty.
- **Demo and development** — Run `npm run dev` for browser-only storage, or configure Firebase and MongoDB below for the cloud mode.

Keep the ignored `.local/data` and `.local/db-password` together for local accounts. Losing the database password prevents access to those files. Treat both as private and keep backups in a protected location. Only run local mode on a trusted development machine. Do not expose the server through a public tunnel.

 Open [localhost:5173](http://127.0.0.1:5173). For a production bundle run `npm run build` then `npm start`. Use PORT to select a different port.

The default local demo uses synthetic data. It writes to local storage for this browser and origin, separate from cloud accounts. Anyone sharing the browser can see demo entries. Use sample data. Settings includes JSON export, Start empty and Reset sample data. Choose currency before recording money. INR is the default. Switching currencies after creating a budget, bill or expense is disabled.

## Two-minute walkthrough

1. In Today open **Read 10 pages** and log the minimum. Open the same habit again and log the target. The second action adds only the difference in XP.
2. Open Progress and inspect weekly completion, target attainment, the 28-day history, streaks, levels and earned scenes. Switch the landscape in Settings.
3. In Expenses, create a bill due today. Compare Remaining budget and After bills. Confirm a payment with a different amount. A linked expense appears exactly once. Removing that expense reopens the occurrence.
4. In AI Coach choose **I missed a habit**, pick a habit and an obstacle, and review a change. Only Apply writes to the habit. Remember this stores a structured preference. Inspect or delete it in Settings.
5. Toggle dark mode and collapse the sidebar. On a phone, open navigation from the menu button.

## More ways to use the app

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
- **server.ts** serves the production bundle and same-origin JSON API. GET /api/config reports demo mode, a local mode flag or Firebase web configuration. GET /api/state loads the verified account. POST /api/state accepts a revision and a validated command. DELETE /api/state requires recent sign-in. The client then deletes the Firebase login. Test both steps with a disposable account before launch.
- **storage.ts** stores one bounded MongoDB document per account ID. A conditional write on UID and revision updates all dependent values together. Conflicts return 409. Refresh and review changes before retrying. This replaces the initial multi-collection design for the portfolio build. Writes are capped at 4 MB per account and reads return the complete state. Large histories would need partitioning and pagination. Account data refreshes on tab focus, reconnect and roughly once per active minute. Demo writes are local and do not migrate to a new account.
- **Reminders** run while the site is open. Browser notifications require permission and compatible browser support. Quiet hours suppress desktop alerts. If a tab sleeps, due items appear on return. No cron, email reminders or background push server runs. Open the bell to see unpaid and overdue items.
- **Coaching** uses structured choices, local history, optional notes and a suggestion library. Financial data never goes to a model. Memory matches notes containing a habit name and recognized obstacle tags. There is no automatic transcript retention, live chat model or API cost for visitors.

## Connect private accounts

1. Create a free MongoDB Atlas cluster or use a local MongoDB instance. Set up a dedicated database user with access only to the app database. Restrict network access to the relevant client or hosting addresses. Use a connection string containing the database name.
2. Create a Firebase Spark project and register a web app. Enable Google and email/password providers. Add the local and deployed domains to the authorized list. Configure verification and password reset emails. The server uses Firebase Admin ID token verification with the project ID.
3. Copy `.env.example` to `.env`. Fill MONGODB_URI and all four FIREBASE values from the Firebase web configuration. Never commit private credentials. Restart the app. Incomplete settings leave the site in local demo mode.
4. Verify registration, email confirmation, recovery, Google linking, logout and deletion using test accounts. Confirm a second account cannot access the first account’s records. Use a second browser to test synchronization. Cloud authentication requires live provider configuration and has not been validated against a production project.

## Prepare Gemini suggestions

The included suggestions were drafted with Gemini using fictional scenarios, then reviewed and edited. The app fills in each habit’s minimum on the device. The optional owner tool is the only code that calls Gemini. Use a verified free, unbilled development project and an eligible free text model. Configure GEMINI_API_KEY and GEMINI_MODEL only on the authoring computer. Run `npm run suggestions`. The tool makes one request with fixed fictional examples and writes to `.local/review.json`. Review each suggestion, copy approved text into `src/coaching.json` and rebuild. Keep the current library if generation fails. No personal records, credentials or real conversations belong in prompts. Do not put Gemini keys on Render.

## Verification

- `npm test` runs rule tests. To include integration tests on Windows PowerShell run `$env:RUN_MONGO='1'; $env:MONGOMS_DOWNLOAD_DIR="$PWD\.local\mongo"; npm test`. The test runner downloads a temporary MongoDB binary on first use. It uses isolated database instances and stub Firebase identities.
- For browser tests start a demo server on port 4173 with `$env:PORT='4173'; npm start` after a build. Run `npm run e2e` in a second terminal with Chrome installed. TEST_URL overrides the address. These tests use separate browser profiles. They cover three viewport widths and simulated missed days.
- With a local account server on port 5173, use PowerShell to run `$env:LOCAL_E2E="1"; $env:TEST_URL="http://127.0.0.1:5173"; npm run e2e -- browser/extras.spec.ts`. This exercises a disposable account, including deletion.
- Before release, check native notification support on the target device, screen reader labels, keyboard focus, account linking, database recovery, cold start and current free plan limits.

## Free deployment

Use a Git repository connected to a Render Free Node web service. Build with `npm ci --include=dev && npm run build` and start with `npm start`. The Render environment sets PORT and RENDER. Configure the five account variables together in the service environment. Add the service host to Firebase authorized domains and the service outbound ranges to the MongoDB network configuration.

Set the Render health check path to `/healthz`. It reports the storage mode and database connection readiness without credentials. No account variables selects demo mode. Partial settings on Render prevent startup. After setup, verify that the mode is `cloud`, that unauthenticated requests to `/api/state` return 401, and that a Google sign-in can save a habit and load it again after a refresh. The health check alone cannot verify OAuth consent, provider settings or database write permissions.

Keep billing off. Free service quotas, cold starts and storage limits apply. Use a synthetic account to smoke-test the preview before sharing a public link. Keep encrypted exports before changes to the document format. Roll back to the prior build if needed. This project is designed for a portfolio demonstration and has not been audited for sensitive financial data.
