# PROGRESS.md — Watch Later Home

Updated: 2026-12-17

## Current status

| Phase | Status | Evidence |
|---|---|---|
| Phase 0 — Research and scaffold | Complete | `notes/2026-12-17-phase-0-research-and-scaffold.md` |
| Phase 1 — In-Firefox verification | In progress — logged-out headless checks pass; logged-in manual check pending | `notes/2026-12-17-phase-1-firefox-verification.md` |
| Phase 2 — Packaging and documentation | In progress | Build package verified clean (`notes/2026-12-17-git-init-and-package-check.md`); README review pending |

Current artifacts in workspace root:

- `manifest.json` (MV3, content script on `www.youtube.com` + `youtube.com`, no permissions)
- `content.js` (home redirect + SPA sync)
- `content.css` (hides `#related`, home feed, WL-page `#secondary`)
- `icons/icon-48.png`, `icon-96.png`, `icon-128.png`
- `package.json` / `package-lock.json` (`web-ext ^10.10.0` devDependency)
- `README.md`, `AGENTS.md`, `AGENTS.template.md`, `PLAN.md`, `PROGRESS.md`, `notes/`

## Decisions log

| Date | Decision | Alternatives considered | Reason | Affected phase |
|---|---|---|---|---|
| 2026-12-17 | Redirect home to `/playlist?list=WL` with `location.replace()` | Inject WL cards into the home grid (LaterFeed-style Innertube/background fetch) | No background script, no API key, no session scraping; uses YouTube's own logged-in playlist page; far less code to maintain | Phase 0, Phase 1 |
| 2026-12-17 | Hide recommendations with CSS only | DOM removal via MutationObserver; request blocking | Declarative, no interference with YouTube's scripts; playlist panel (`ytd-playlist-panel-renderer`) stays intact when hiding `#related` | Phase 0 |
| 2026-12-17 | Firefox Manifest V3 content-script-only extension | MV2 with persistent background script | No background needed; current Firefox platform; no extra permissions | Phase 0 |
| 2026-12-17 | Use `web-ext ^10.10.0` as sole devDependency | No tooling; Selenium/Playwright test stack | Official Mozilla lint/run/build; keeps project dependency-free at runtime; test stack not required to ship | Phase 0 |
| 2026-12-17 | Keep `strict_min_version: 140.0` despite Android lint warning | Raise min version to 142.0 to silence warning | Installed target is Firefox 140.16.0esr (desktop); Android is a non-goal; raising to 142 would prevent loading on the current test browser | Phase 0 |

## Lint warning triage

`npm run lint` → errors 0, notices 0, warnings 1:

- `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION` — `data_collection_permissions`
  requires Firefox for Android 142, while `strict_min_version` is 140.0. Accepted: desktop
  Firefox 140+ is the target, Android is a non-goal. Revisit only if Android support is ever
  requested.

## Open risks / debt

- **Browser verification not yet complete.** `web-ext lint` passes, but redirect and CSS
  hiding have not yet been observed in Firefox. Automated smoke test attempts were slowed
  by a slow npm registry; no result recorded yet.
- **YouTube DOM/selector drift.** `#related`, `ytd-watch-next-secondary-results-renderer`,
  `ytd-browse[page-subtype=...]`, `#secondary` depend on YouTube's renderer names and may
  change without notice.
- **Watch Later requires login.** Logged out, `/playlist?list=WL` shows YouTube's sign-in
  prompt rather than videos; accepted and documented in README.
- **User reports failure in Zen Browser.** Extension works in Firefox 140.16esr and in a
  fresh Zen 1.26b temp profile (headless test), but user reports it "didn't work on Zen,
  didn't load YouTube". Extension is absent from all Zen profiles. Likely unsigned/local
  install not loaded, or YouTube logged out. See
  `notes/2026-12-17-zen-browser-investigation.md`.
- **No toggle/options UI.** Behavior is always on; the extension's entire purpose is this
  redirection/hiding.
- **Temporary install only.** No AMO signing, no permanent install path configured.
- `AGENTS.md` was created by adapting `AGENTS.template.md`; `AGENTS.template.md` is kept
  read-only.

## Next action

1. Await user's answer on how the extension was loaded in Zen, exact symptom, and Zen
   YouTube login state (see `notes/2026-12-17-zen-browser-investigation.md`).
2. Manual logged-in check in the user's own Firefox (load temporary add-on via
   `about:debugging`): open `youtube.com` → confirm Watch Later videos render with no
   recommendations; open one video from the playlist → confirm playlist panel remains and
   `#related` is hidden. Record the result in a new note under `notes/`, then update this
   file and close Phase 1. After that: review README for Phase 2.

## Phase task log history

- Phase 0 task log: `notes/2026-12-17-phase-0-research-and-scaffold.md`
