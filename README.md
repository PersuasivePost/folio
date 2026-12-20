# Folio

Folio helps readers keep useful articles out of crowded browser tabs. Save a title, URL and topic, move each link from Queue to Reading to Finished, and search across titles, addresses and topics. Open an article in a new tab, edit its details or confirm deletion.

![Folio library with six articles and three videos](library.png)

[Watch or download the 40-second captioned walkthrough](Folio-Demo.mp4) · [View the mobile Reading tab](mobile.png)

## Run locally

Use Node.js 24, npm and a running MongoDB 8 server. From the repository root run

```sh
npm ci
npm run build
npm run seed
npm start
```

Open http://127.0.0.1:3000. The optional `npm run seed` command adds six articles and three videos, with one video and two articles in each tab. It skips existing URLs and preserves their titles and progress. Skip this command for an empty new library. Rebuild after frontend changes and restart after backend changes. The default connection is `mongodb://127.0.0.1:27017/folio`. To use Atlas, export MONGODB_URI with a database name and allow your IP in Atlas. Keep credentials out of Git. PORT overrides 3000.

## How it works

React in main.jsx owns the list, current filters and modal form. Search and counts derive from the same list. The UI changes saved records only after successful API responses. Vite builds the frontend into dist. Node runs server.js, connects to MongoDB and serves both the build and Express API on one origin.

| Route | Result |
| --- | --- |
| GET /api/links | 200 with newest IDs first |
| POST /api/links | 201 with saved document |
| PUT /api/links/:id | 200 with full replacement |
| DELETE /api/links/:id | 204 without a body |

Example POST or PUT body

```json
{"title":"Thinking in React","topic":"React","url":"https://react.dev/learn/thinking-in-react","status":"Queue"}
```

api.js trims title and topic (120 and 32 characters maximum), checks status and accepts HTTP(S) URLs without credentials. MongoDB generates _id. A unique index on the normalized URL prevents simultaneous requests from creating duplicates. Different fragments and tracking parameters remain distinct. Errors include an error string for invalid input (400), missing records (404), duplicates (409), oversized bodies (413) and unexpected failures (500).

## Verification

- Run `npm test` for Supertest integration tests. A temporary MongoDB process isolates test data. The first run downloads MongoDB 8.0.12. Set MONGOMS_SYSTEM_BINARY to an existing compatible mongod executable to skip the download.
- After building, run `npm run demo` with Chromium installed. Set CHROME_PATH if it lives outside /usr/bin/chromium. Playwright saves nine links in a temporary database, changes statuses, reloads, regenerates library.png and mobile.png and checks mobile width, search, editing and deletion.
- Manually select Reading, verify the count, then move a visible item to Finished. It should disappear from Reading and appear under Finished.

During testing, an inherited request.filter method caused POST to take the update branch. The route parameter middleware now stores an explicit linkSelector. The concurrent insert test verifies one creation and one conflict.

### What the checks prove

The integration suite checks invalid and oversized requests, duplicate submissions, conflicting edits, missing records, and repeat imports. A failed edit must leave both documents unchanged. Browser checks cover every tab after a reload, search, cancelling an edit with Escape, saving a change and deleting it. The walkthrough uses screenshots from an isolated database. It contains only public examples.

## Scope

This is a local single-user app without authentication. Keep it on loopback. All records load at once, so large collections would need server-side filtering and pagination. Concurrent edits use last-write-wins. Refresh to see changes from another tab.

## AI development experience

Codex helped develop the React interface and Express API, diagnose the inherited request.filter conflict, and write the database and browser checks. The fix uses a dedicated linkSelector only on routes with an ID. The regression checks exercise both creation and editing.

### Three Code0-assisted reviews

Codex operated [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) 2.3.5 in VS Code during the final review. Its local Files view and Toggle Inline Blame command helped trace implementation and test history. Frigga account setup succeeded, but the browser could not complete the editor sign-in. Code0 chat and AI-generated recommendations were unavailable. Codex wrote the changes and ran the independent checks below.

| Task | How Code0 helped | Verification and result |
| --- | --- | --- |
| Check input boundaries | Opened api.js and api.test.js through Files. Inline Blame linked title trimming to the original implementation. The tests covered oversized values but missed the exact limits. | Confirmed the original lines with git blame. Supertest accepted padded values of 120 title and 32 topic characters after trimming. One extra character returned 400 and MongoDB still held only one record. |
| Check replacement safety | Followed the shared save handler to replaceOne in api.js and checked its line history against the existing update tests. | A status-only PUT returned 400 and a fresh GET showed all original fields intact. Two identical full replacements returned 200 with the same ID and only one stored record. |
| Restore keyboard focus | Compared onCancel in main.jsx with the later Escape test in demo.js. Inline Blame distinguished the original handler from the test added in 3ab05b2. That test checked the discarded title only. | Playwright revealed that focus went to the page body. The form now remembers its opener and restores focus after closing when controls are enabled. Browser checks cover creation, Escape and a saved rename. |

Run `npm test` and `npm run demo` after the build to reproduce the checks. The test database is separate from the local reading library.
