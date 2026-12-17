# PLAN.md — Watch Later Home

## 1. Purpose

Make YouTube's homepage show only the user's Watch Later playlist, with recommendations
removed, via a lightweight Firefox extension.

- Home (`https://www.youtube.com/`) redirects to `https://www.youtube.com/playlist?list=WL`.
- The Watch Later playlist page hides its right-hand secondary column.
- Video pages hide recommended videos (`#related` /
  `ytd-watch-next-secondary-results-renderer`) while preserving the Watch Later playlist
  panel when watching with `?list=WL`.
- No backend, no network APIs, no data collection; YouTube's own logged-in session provides
  the playlist.

## 2. Scope

In scope:

- Firefox desktop (Manifest V3), content script + CSS at `document_start`.
- Redirect logic for full loads and YouTube SPA navigation.
- CSS hiding of the home feed while redirecting and of recommendation surfaces.
- Dev tooling: `web-ext lint` / `run` / `build`.

Out of scope (see `AGENTS.md` §1):

- Native-card injection into the home grid, Data API/OAuth, custom playlist UI, other
  browsers/surfaces, storage, telemetry, configuration UI.

## 3. Version pins

| Component | Pin | Declared in |
|---|---|---|
| Firefox desktop | `>= 140.0` (verified target `140.16.0esr`) | `manifest.json` → `browser_specific_settings.gecko.strict_min_version` |
| Manifest | V3 | `manifest.json` |
| Extension version | `0.1.0` | `manifest.json`, `package.json` |
| web-ext | `^10.10.0` | `package.json` devDependencies, `package-lock.json` |
| Node.js | `v24.21.0` (dev environment) | not pinned in repo |

Extension ID: `watch-later-home@local` (self-distributed/temporary testing; change before
AMO submission if signing is ever requested).

## 4. Architecture

```text
manifest.json (MV3, no permissions, content_scripts run_at document_start)
   │ injects on https://www.youtube.com/* and https://youtube.com/*
   ├── content.css
   │     ├── #related, ytd-watch-next-secondary-results-renderer → display:none
   │     ├── html.wlh-home ytd-browse[page-subtype="home"] → display:none
   │     └── html.wlh-on-wl ytd-browse[page-subtype="playlist"] #secondary → display:none
   └── content.js
         ├── isHome(): pathname / or empty
         ├── isWatchLaterPage(): pathname /playlist + query list=WL
         ├── redirectToWatchLater(): location.replace(WATCH_LATER_URL), guarded + retry
         ├── sync(): toggles html.wlh-home / html.wlh-on-wl, redirects on home
         └── triggers: document_start, yt-navigate-start/finish,
             yt-page-data-updated, popstate, hashchange, 250 ms poll
```

Canonical constants:

- `WATCH_LATER_URL = 'https://www.youtube.com/playlist?list=WL'`
- Home paths: `/` (and empty pathname) only.
- Recommendations selectors: `#related`, `ytd-watch-next-secondary-results-renderer`.
- WL playlist selectors: `ytd-browse[page-subtype="playlist"] #secondary`.

## 5. Phases and exit gates

### Phase 0 — Research and scaffold (complete)

- Research prior art and implementation techniques.
- Create extension files and icons.
- Install `web-ext`, add npm scripts, lint.
- Adapt working docs (this file, `PROGRESS.md`, `notes/`, `AGENTS.md`).

**Exit gate:** manifest valid; `npm run lint` reports 0 errors (warnings triaged in
`PROGRESS.md`); all extension files present. **Status: met.**

### Phase 1 — In-Firefox verification (in progress)

- Confirm redirect behavior in Firefox with the extension loaded.
- Confirm CSS hiding on Watch Later playlist page and watch pages.
- Confirm SPA navigation back to `/` redirects again.
- Record commands/output and manual results in `notes/`.

**Exit gate (from a clean state):**

1. With the extension loaded, opening `https://www.youtube.com/` ends on
   `https://www.youtube.com/playlist?list=WL` (logged out: YouTube sign-in/empty playlist
   page is acceptable; logged in: playlist videos visible).
2. On the Watch Later playlist page, the secondary column is not displayed and the
   playlist list is displayed.
3. On a watch page, `#related` computes to `display: none`; if opened with `?list=WL`, the
   playlist panel is still visible.
4. Navigating to `/` via in-app navigation (logo/Home click or `yt-navigate-finish`)
   redirects to the Watch Later URL again.
5. Evidence recorded in `notes/`.

### Phase 2 — Packaging and documentation (pending)

- `npm run build` produces a package containing only `manifest.json`, `content.js`,
  `content.css`, and `icons/*`.
- README install/use/limitations match actual behavior.
- No internal docs (`PLAN.md`, `PROGRESS.md`, `notes/`, `AGENTS*.md`) in the package.

**Exit gate:** build artifact inspected; temporary load from the unpacked extension works;
README reviewed against §17 of `AGENTS.md`.

## 6. Acceptance criteria summary

- `npm install && npm run lint` succeeds with 0 errors.
- Firefox loads the extension as a temporary add-on without manifest errors.
- All Phase 1 checks pass and are evidenced in `notes/`.
- No external requests, storage, or permissions are introduced.
