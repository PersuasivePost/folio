# Folio · a personal learning library

**[Open Folio](https://folio-reviewers.skillfulcivet64.chatgpt.site)** · Nine resources · No sign-in

Select **for reviewers** on the welcome page to start the demo. Try searching for React, marking a resource Finished and changing the weekly goal. **Reset demo** restores the original nine links. The demo uses the same React components and validation as Folio. All changes stay in tab memory, with no requests to the personal library API. To test authentication and MongoDB persistence, run the full application below.

Turn open tabs into a weekly reading plan. Save an article, video or repository, add a note about why it matters and move it from Queue to Reading to Finished.

[Watch the 36-second walkthrough](Folio-Demo.mp4) · [Mobile screenshot](mobile.png)

![Folio desktop library with sample resources and progress](library.png)
## First visit and weekly goals

| New personal library | Weekly activity |
| --- | --- |
| ![Empty library with the Add first link button](screenshots/empty-library.png) | ![Weekly activity with zero completions and a target of five](screenshots/weekly-activity.png) |


## Run locally

Install Node.js 24, npm and MongoDB 8. Start MongoDB locally or configure an accessible MongoDB database in .env. The database user needs permission to create collections and indexes.

```sh
git clone https://github.com/PersuasivePost/folio.git
cd folio
npm ci
cp .env.example .env
npm run build
npm start
```

Open http://127.0.0.1:3000. Rebuild after frontend changes. Keep .env private. Set SECURE_COOKIE=true behind HTTPS. For local HTTP use the example defaults.

1. Create an account. Each library starts empty. Use 3–32 ASCII letters, numbers, underscores or hyphens and a 10–128 character password.
2. Select **Add first link** or use **Backup and import** to restore your own JSON. Screenshots use isolated test records imported during browser testing.
3. Save a title, URL and topic. Check the suggested type, add notes and favorite important links. Search titles, topics, URLs or notes. Combine filters, change sort order and switch between grid and list.
4. Use Focus to work through the current page. Set a weekly goal of 1–100 items. Weekly activity starts Monday UTC and reflects current Finished items. Reopening removes a completion from the count.
5. Adjust theme, contrast, text size and motion on this browser. Use Tab to reach controls and Escape to dismiss dialogs.
6. Export JSON for restoration or CSV for spreadsheets. Import JSON arrays in batches of up to 500 records per request. Matching URLs are skipped. Undo can restore the last deletion while available.

## Architecture

```mermaid
flowchart LR
  A[React 19] --> B[client.js]
  B -->|JSON and cookie| C[Express 5 on Node 24]
  C --> D[auth.js]
  D --> E[(MongoDB users and sessions)]
  C --> F[storage.js]
  F --> G[(MongoDB resources)]
  A --> H[model.js]
  C --> H
```

Vite builds the UI. server.js connects to MongoDB and serves the app through Express. main.jsx manages navigation and library state, components.jsx renders reusable controls and style.css handles responsive layouts. client.js delays searches and ignores stale responses. model.js provides URL heuristics and validation. The server validates every write. storage.js defines collection constraints, indexes and aggregation.

## API contract

All routes below start with /api. Send JSON and X-Folio: 1 on mutations. Keep the session cookie between calls. GET /me returns null when signed out.

| Method | Path | Purpose |
|---|---|---|
| POST | /auth/register, /auth/login, /logout | Send name and password for registration or login |
| GET | /links | q, status, kind, favorite=1, sort, page. Nine results per page and X-Total count |
| POST | /links | Create with title, url, topic and status |
| PUT, PATCH, DELETE | /links/:id | Replace, change selected fields or remove an owned record |
| GET | /stats, /export | Library totals and weekly activity, or JSON data |
| PATCH | /goal | Set an integer goal |
| POST | /import | Insert validated JSON records |

Title and topic limits are 120 and 32 characters after trimming. Notes allow 3,000. HTTP(S) URLs cannot contain credentials. Errors include 400 invalid input, 401 no session, 404 missing or inaccessible record, 409 conflict, 413 oversized body and 429 throttling.

## Verify

```sh
npm test
npm run coverage
CHROME_PATH=/usr/bin/chromium npm run demo
```

Build first. Set CHROME_PATH to your Chrome or Chromium executable. Tests start an isolated MongoDB 8.0.12 process. Allow the initial binary download or set MONGOMS_SYSTEM_BINARY to a compatible mongod. The browser script refreshes library.png and mobile.png.

Local verification passed 12 Node checks including nested tests, duplicate races, invalid writes, ownership, session handling, imports and pagination. Playwright covered keyboard focus, edits, progress, backup controls and undo. Axe reported zero violations in the five scanned states. Manual screen reader and broader browser testing remain.

## Design limits and deployment

- Salted scrypt passwords, hashed session tokens, HttpOnly SameSite cookies, Helmet, request limits and owner filters protect data. Use HTTPS, configure proxy trust for the actual deployment and replace in-process rate limiting for multiple servers. No password recovery or email verification.
- Registered sessions last seven days. Old shared data stays separate. Import a trusted private JSON copy into the intended account.
- A unique owner and normalized URL index catches tracking variants and common YouTube forms. Different timestamps of the same video count as one. Type suggestions can be wrong.
- Literal search and offset pagination suit small libraries. Bulk import is not transactional. A database failure can leave partial results. Retry skips existing keys. Concurrent writes have a server-side timestamp check, but stale tabs can still overwrite changes.
- Weekly totals are a snapshot. There is no historical event log or offline synchronization.

## AI development experience

Codex helped develop the React interface and Express API, diagnose the inherited request.filter conflict, and write the database and browser checks. The original fix separated create and update selectors. The new API scopes updates by owner and ID. The regression checks exercise both creation and editing.

### Four Code0-assisted reviews

Codex operated [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) 2.3.5 in VS Code during the final review. Its local Files view and Toggle Inline Blame command helped trace implementation and test history. The local VS Code session later connected to OpenRouter and started a Folio review. No completed AI recommendations were available for verification. Codex wrote the changes and ran the independent checks below.

| Task | How Code0 helped | Verification and result |
| --- | --- | --- |
| Check input boundaries | Opened api.js and api.test.js through Files. Inline Blame linked title trimming to the original implementation. The tests covered oversized values but missed the exact limits. | Confirmed the original lines with git blame. Supertest accepted padded values of 120 title and 32 topic characters after trimming. One extra character returned 400 and MongoDB still held only one record. |
| Check replacement safety | Followed the shared save handler to replaceOne in api.js and checked its line history against the existing update tests. | A status-only PUT returned 400 and a fresh GET showed all original fields intact. Two identical full replacements returned 200 with the same ID and only one stored record. |
| Restore keyboard focus | Compared onCancel in main.jsx with the later Escape test in demo.js. Inline Blame distinguished the original handler from the test added in 3ab05b2. That test checked the discarded title only. | Playwright revealed that focus went to the page body. The form now remembers its opener and restores focus after closing when controls are enabled. Browser checks cover creation, Escape and a saved rename. |
| Separate sample libraries | Used Files and Inline Blame to inspect the original samples.js global URL constraint and seed upserts. | Moved writes to storage.js with an owner and URL key. Verified isolation across accounts and repeat imports without replacing edits. |

These four activities used local extension features.

## Reviewer mode

The public site opens on a welcome page. Only the **for reviewers** link loads examples. Back to Folio returns to the welcome page. In the MERN app the **for reviewers** link opens `/?review` in a new tab. reviewer.js uses test/resources.js to initialize a fresh library. client.js routes reviewer requests to memory and skips saved preferences. Personal accounts still start empty. Playwright checks that deleting and resetting a reviewer item makes no API calls and leaves the signed-in library unchanged.

Run `npm run review` to rebuild the app and regenerate docs/index.html for standalone static hosting. Publish the updated standalone file separately after future UI changes.
