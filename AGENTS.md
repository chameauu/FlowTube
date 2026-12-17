# AGENTS.md — FlowTube

> Operating manual for every agent working in this workspace. Read it before changing code.
>
> `PLAN.md` defines what we are building and in what order. `PROGRESS.md` records where we
> are. `notes/` holds the evidence. This file defines how we work.
>
> **Status:** Branch `experiment/watch-later-home-grid` implements Phase 3 home-feed
> injection: unit tests and lint pass; Firefox/Zen headless checks pass with seeded cache;
> signed-in live Watch Later verification pending.

---

## 1. Mission

**FlowTube** is a small Firefox Manifest V3 extension that shows the user's
Watch Later videos in YouTube's native homepage grid in place of the recommendation feed,
hides recommended videos, and falls back to the Watch Later playlist page when Watch Later
cannot be loaded.

It exists to deliver a concrete capability:

- Visiting `https://www.youtube.com/` (or returning to home through the SPA) shows cards
  built from the user's Watch Later list in the home grid, with no native recommendations.
- Cards are native `lockupViewModel` items (thumbnail, duration, progress, title, channel,
  stats, click-through).
- If Watch Later cannot be loaded (logged out, fetch/parse failure, no cache), home
  redirects to `https://www.youtube.com/playlist?list=WL`.
- The Watch Later playlist page shows only the playlist, with the secondary (right) column
  hidden.
- Video pages do not show recommended videos (`#related`), while the Watch Later playlist
  panel stays visible when watching with `?list=WL`.
- No backend, no third-party requests, no data collection, no manifest permissions, no
  background script; YouTube's own logged-in session supplies the playlist and the
  same-origin Innertube request runs from the page.

Success means a fresh checkout can run:

```bash
npm install
npm test
npm run lint
npm start
```

and produce a Firefox window with the extension loaded by `web-ext run`; navigating to
`https://www.youtube.com/` while logged in shows only Watch Later cards in the home grid
with no recommendations, while a logged-out session falls back to the Watch Later playlist
URL. (Being logged in to YouTube is a user prerequisite, not a manual step the extension
can remove.)

**Non-goals**

- Background scripts/event pages, a backend, or server-side fetching.
- Reading Watch Later through the YouTube Data API, OAuth, cookie export, or any
  third-party network request.
- Replacing YouTube's playlist UI with a custom grid, sorting, filtering, or shuffle.
- Infinite-scroll continuation or full hover/menu/action parity for injected home cards
  (current cap: 500 Watch Later videos, finite grid).
- Hiding comments, Shorts elsewhere, subscriptions, or other YouTube surfaces unless
  explicitly requested.
- Chrome/Edge support, `m.youtube.com`, or YouTube Music.
- Any accounts, telemetry, sync, or remote storage.

---

## 2. Active workspace

| Path | Role | Rule |
|---|---|---|
| `manifest.json` | Extension manifest (MV3, Firefox) | Only place extension metadata, permissions, and content-script registration live |
| `content.js` | Isolated content script: page state classes, SPA sync, fallback redirect | Only place route/fallback logic changes |
| `content.css` | Hides home until ready, recommendations, and WL-page secondary column | Only place hiding rules change |
| `feed.js` | MAIN-world content script: Watch Later fetch, cache, feed-data hooks, card injection | Only place home grid injection/network logic changes |
| `feed-core.js` | Pure UMD helpers: parsing, card building, grid replacement, cache, hash | Keep deterministic and Node-testable; no DOM/page globals |
| `tests/` | Node unit tests (`tests/unit/*.test.js`) | Deterministic, no network, small fixtures only |
| `icons/` | Extension icons (48, 96, 128 px PNG) | Static assets |
| `package.json`, `package-lock.json` | Dev tooling (`web-ext`) scripts and pins | Not shipped in the extension package |
| `README.md` | User-facing deliverable documentation | Follow §17; no internal status/plan references |
| `PLAN.md` | Scope, architecture, pins, phases, exit gates | Source of truth for *what* and *why* |
| `PROGRESS.md` | Current phase, decisions, debt, risks, next action | Source of truth for *where* |
| `notes/` | Evidence log: commands, outputs, debugging | Append-only; never rewrite old notes |
| `understanding/` | Explanatory notes, tool rationale, walkthroughs (when present) | Explanatory only; defer to `PLAN.md` and `PROGRESS.md` |
| `AGENTS.md` | Working rules | This file |
| `AGENTS.template.md` | Upstream template this file was adapted from | Read-only source; do not edit |
| `node_modules/`, `web-ext-artifacts/` | Generated tooling/build output | Never commit; never ship |

Anything else at the workspace root is **out of scope and read-only** unless the user says
otherwise.

The workspace root **is a git repository** (initialized 2026-12-17; `main` holds the
redirect MVP, current experiment on `experiment/watch-later-home-grid`; no remote).
Never add a remote, commit, or push without explicit user instruction.

---

## 3. Source-of-truth order

1. **`PLAN.md`** — target architecture, version pins, phase order, acceptance gates.
2. **`PROGRESS.md`** — current state, decisions taken, open risks, next action.
3. **`notes/`** — evidence for claims made in the two documents above.
4. **This file** — conventions and guardrails.

Rules:

- If code and `PLAN.md` disagree, the code is wrong until the plan is formally changed.
- If `PLAN.md` and `PROGRESS.md` disagree, stop and record the conflict in `PROGRESS.md`;
  do not guess.
- Do not duplicate large sections between documents. Link instead.
- Never claim a command passed without pasting the command and its result into a note.

---

## 4. Repository and release policy

This project is an **original implementation**. It was informed by public prior art
(Better YouTube Watch Later userscript, LaterFeed, Watch Later Feed, Unhook), but no code
was copied from them and there is no upstream repository or remote.

**Do not push to a remote you do not control.** No remote is configured; do not add one
without explicit user instruction.

Before any public release, choose one path and record it in `PROGRESS.md`:

1. **Original release** — publish under this project's own history with no upstream code.
2. **Fork with attribution** — only if later derived from another repository; keep upstream
   history and state clearly what we changed.

Commit rules:

- Do not commit, amend, tag, or push unless the user explicitly asks.
- Keep commits atomic: one logical change per commit.
- Never commit `node_modules/`, `web-ext-artifacts/`, `.env`, credentials, build output,
  caches, or data.
- Never rewrite `main` or force-push.
- If a commit fails a hook or test, fix the cause in a new commit; do not bypass the check.

---

## 6. Target architecture — principles

```text
YouTube tab (https://www.youtube.com/*)
        │
        │ two content_scripts entries installed at document_start:
        │   isolated: content.css + content.js
        │   MAIN:     feed-core.js + feed.js
        ▼
┌──────────────────────────────────────────────────────────────┐
│ path is "/"                                                  │
│   → MAIN hooks ytInitialData / yt-page-data-fetched          │
│   → reads localStorage cache, splices richGridRenderer with  │
│     native lockupViewModel cards; marks html.wlh-ready       │
│   → refreshes via same-origin /youtubei/v1/browse (VLWL)     │
│   → CSS hides home until ready (html.wlh-home:not(.wlh-ready))│
│   → on failure/no cache/timeout: html.wlh-fallback            │
│     → content.js location.replace("/playlist?list=WL")       │
├──────────────────────────────────────────────────────────────┤
│ path is "/playlist" with ?list=WL                            │
│   → html.wlh-on-wl (CSS hides #secondary right column)       │
├──────────────────────────────────────────────────────────────┤
│ all other pages (watch, etc.)                                │
│   → CSS hides #related and                                      │
│     ytd-watch-next-secondary-results-renderer                 │
│   → playlist panel (ytd-playlist-panel-renderer) stays shown  │
├──────────────────────────────────────────────────────────────┤
│ SPA navigation: yt-navigate-start/finish, yt-page-data-updated│
│ popstate, hashchange, 250 ms/500 ms polls → sync/route        │
└──────────────────────────────────────────────────────────────┘
```

1. **Browser-side only.** No background script, no server, no third-party requests, no
   manifest permissions beyond the content-script host matches. Everything runs in the
   YouTube tab.
2. **Native grid first, redirect as fallback.** Home injects Watch Later cards into
   `richGridRenderer.contents`; only when data is unavailable does `content.js` fall back
   to `location.replace()` to the Watch Later playlist URL. Do not add a parallel
   `declarativeNetRequest` / webRequest path.
3. **Use YouTube's own session.** Watch Later is loaded in-page from the same-origin
   `/youtubei/v1/browse` endpoint with the page's `ytcfg` context and a transient
   `SAPISIDHASH` header derived from `SAPISID`. Never call the YouTube Data API (it cannot
   read `WL`), export cookies/tokens, or send session material anywhere else.
4. **CSS hides, JS routes/replaces.** UI suppression belongs in `content.css`; `content.js`
   tracks path/state and redirects; `feed.js` patches page data and injects cards.
5. **No flash of recommendations.** The home view stays hidden (`html.wlh-home` without
   `wlh-ready`) while cache/fetch/injection is in flight; fallback redirect is retried on
   SPA navigation and a poll.
6. **Least privilege.** Keep manifest permissions empty unless a feature provably requires
   one; any new permission is a decision-log entry. Cache is `localStorage` metadata only.
7. **Test every boundary.** A selector, data hook, or fetch change is not done until it is
   verified in Firefox (and Zen where applicable; see §9), not merely linted.

If a task cannot fit these principles, stop and raise it. Do not add a parallel path to
avoid fixing the current one.

---

## 7. Domain rules

- **Home identity.** Home means `location.pathname === '/'` (or empty). Do not redirect
  or inject on `/feed/subscriptions`, `/feed/library`, `/watch`, `/results`, or other paths
  unless the user explicitly requests it and `PLAN.md` is updated.
- **Watch Later identity.** The Watch Later playlist is `/playlist?list=WL`
  (`pathname === '/playlist'` and query param `list === 'WL'`). `WL` is a per-user list
  resolved by YouTube; it requires an authenticated session and must never be treated as a
  public playlist ID.
- **Home feed injection.** On home, MAIN-world `feed.js` hooks `window.ytInitialData` and
  captures `yt-page-data-fetched`, then replaces `richGridRenderer.contents` with
  `richItemRenderer` cards wrapping `lockupViewModel` (`LOCKUP_CONTENT_TYPE_VIDEO`) via
  `feed-core.js`. Keep the `html.wlh-ready` marker tied to successful replacement; never
  reveal native home recommendations while waiting. The grid is finite (cap 500 videos).
- **Cache and reload.** Cache only video metadata/progress in `localStorage` under
  `wlh:watch-later:v1` with a version check. Refresh from the page's Innertube browse
  endpoint (`VLWL` + continuations) on home; use the hash/reload guard to avoid reload
  loops. Never store cookies, tokens, or session headers in cache.
- **Fallback.** When Watch Later cannot be loaded and no cache is available, or when home
  is not ready in time, `content.js` marks `wlh-fallback` and calls
  `location.replace('https://www.youtube.com/playlist?list=WL')` (guarded, retry reset).
- **Watch Later page.** Only the playlist column should be visible; the right-hand
  `#secondary` column is hidden. Do not hide the playlist header or video list.
- **Watch pages.** `#related` and `ytd-watch-next-secondary-results-renderer` are hidden
  everywhere. The playlist panel (`ytd-playlist-panel-renderer` / `#playlist`) must remain
  visible when it exists, so users can continue through Watch Later.
- **SPA navigation.** YouTube does not reload the document when navigating in-app. Any new
  route check must run from `sync()`/route handlers and be triggered by `yt-navigate-start`,
  `yt-navigate-finish`, `yt-page-data-updated`, `popstate`, `hashchange`, and the poll. A
  fresh `document_start` check alone is not sufficient; home injection must therefore also
  handle `ytInitialData` hooks and `yt-page-data-fetched` on SPA re-entry.
- **Login and consent pages.** The extension does not attempt to bypass sign-in or consent
  screens; if YouTube presents one, the page is outside the extension's control.
- **Data and network.** The extension stores only local Watch Later metadata/progress and
  makes only same-origin YouTube `/youtubei/v1/browse` requests with the page's own session
  (transient `SAPISIDHASH` header). No third-party requests, telemetry, or account data;
  `data_collection_permissions.required` stays `["none"]`.
- **Schema and selector changes.** CSS selectors, `lockupViewModel` fields, continuation
  wrappers (`continuationItemViewModel`), and home data event payloads are tied to YouTube
  internals that can change without notice. When changing one, update comments, verify in
  Firefox, and record the evidence in `notes/`.

---

## 8. Engineering conventions

### 8.1 Language and tooling

- **Runtime:** Firefox 140+ (Manifest V3 content script; verified target `140.16.0esr`),
  JavaScript ES2022 in a browser content script, plain CSS, JSON manifest.
- **No build step, no bundler, no framework, no runtime dependencies.** Files in the root
  are loaded directly by Firefox.
- **Dev tooling:** Node.js 24 (`v24.21.0` at setup) + npm, with a single devDependency:
  `web-ext ^10.10.0`. Managed exclusively with npm; `package.json` and `package-lock.json`
  are the only dependency definition. Do not add a second dependency path.
- **Package layout:** extension files stay at the repository root because Firefox loads
  `manifest.json` from there. New extension code goes into the existing files unless a new
  file is registered in `manifest.json` and `PLAN.md` is updated.
- **Lint/format:** `npm run lint` runs `web-ext lint`. JS formatting: 2-space indent,
  semicolons, single quotes, trailing commas in multiline literals, max line length ~100.
- **JSON:** valid, 2-space indent; keep `browser_specific_settings.gecko.id`,
  `strict_min_version`, and `data_collection_permissions` intact unless a decision log
  entry says otherwise.
- **Icons:** regenerate with ImageMagick `convert` (commands recorded in `notes/`); keep
  48/96/128 px PNGs in `icons/`.

### 8.2 Tests

- Lint: `npm run lint` (manifest + source validation). Must report 0 errors; warnings must
  be triaged in `PROGRESS.md`.
- Unit tests: `npm test` runs `node --test tests/unit/*.test.js` (deterministic, no
  network) covering `feed-core.js` parsing/card/grid/cache helpers.
- End-to-end verification: Firefox and Zen with the extension loaded (temporary add-on via
  `about:debugging`, `npm start`, or scripted headless profiles). Automated common-path
  checks use seeded `localStorage` cache with logged-out sessions so far; signed-in live
  Watch Later fetch is a manual/browser check until verified.
- Packaging: `npm run build` must produce a package containing only `manifest.json`,
  `content.js`, `feed-core.js`, `feed.js`, `content.css`, and `icons/`.
- Small committed fixtures only. Never download test data at runtime.

### 8.3 Configuration

- Configuration is limited to `manifest.json` and constants at the top of `content.js`
  (`WATCH_LATER_URL`, timers), `feed-core.js` (`CACHE_KEY`, limits), and `feed.js`
  (headers/timeouts). No `.env` file is needed; secrets must never appear in committed
  files.
- The extension must run with no user configuration.

---

## 9. Testing and evidence

**TDD is mandatory for pure logic** (URL classification, path/query checks, message/state
helpers): write the failing test first, record the failure, implement the smallest change
that passes, then record the final command and result in the phase note.

**DOM/browser behavior** is verified in Firefox (and Zen where applicable); every CSS
selector, home data hook, or fetch/injection change must be checked against a live page
(logged-out fallback and seeded-cache home injection; signed-in Watch Later when available)
and the evidence recorded in `notes/`.

| Layer | Location | Requirements |
|---|---|---|
| Lint | `npm run lint` | 0 errors; warnings triaged |
| Unit | `tests/unit/*.test.js` via `npm test` | `node --test`, no network, deterministic |
| End-to-end | Firefox/Zen (`about:debugging` / `npm start` / scripted profile) | Home renders Watch Later cards or redirects to `list=WL`; home has no native recommendations; watch page `#related` hidden; playlist panel stays; SPA home click renders cards; card click opens video |
| Package | `npm run build` | Output contains only manifest, JS, CSS, icons |

Rules:

- Every bug fix starts with a regression test (or, for DOM-only selectors/events, a
  documented reproduction in `notes/`) that fails for the right reason.
- No skipped tests, weakened assertions, or deleted tests to make a build pass.
- A claim of "working" requires a command and output in `notes/`.
- A gate passes from a clean state, not from the developer's current state.
- Live signed-in fetch is not claimed until verified with an authenticated session; seeded
  cache checks prove rendering/injection only.

---

## 11. Security

- Never commit credentials, private keys, tokens, or connection strings.
- Do not print secrets in logs, test output, or notes.
- The extension must never export, persist, log, or transmit YouTube cookies, session
  tokens, or account data. The only cookie value read is `SAPISID` (or
  `__Secure-3PAPISID`/`__Secure-1PAPISID`) in-page to compute a transient `SAPISIDHASH`
  Authorization header for the same-origin YouTube request; do not message or cache it.
- Network access is limited to same-origin YouTube `/youtubei/v1/browse` requests from the
  page with its existing session. No third-party services, analytics, or telemetry.
  `localStorage` cache (`wlh:watch-later:v1`) holds only video metadata/progress.
- Any new network endpoint, storage, or permission requires explicit approval and a
  `PLAN.md` / `PROGRESS.md` update.
- Manifest host matches stay limited to `https://www.youtube.com/*` and
  `https://youtube.com/*`; do not widen matches to all sites or add permissions.
- If a committed secret is found anywhere in the workspace, stop and report it. Do not copy
  it, and do not rewrite history to remove it without explicit approval.

---

## 12. Notes and progress protocol

After every meaningful unit of work:

1. Write `notes/YYYY-MM-DD-<topic>.md` with the exact commands, exit codes, key output, and
   links to changed files.
2. Redact secrets and irrelevant personal paths.
3. Update the index in `notes/README.md`.
4. Update `PROGRESS.md` in the same turn: phase status, decisions, risks, next action.

Debugging gets its own note when an investigation takes more than one attempt: symptom,
hypotheses, checks, root cause, fix, regression test, prevention. Keep failed attempts; they
are evidence.

Never rewrite or delete an old note. Supersede it and link back.

### 12.1 Phase task log

Every phase keeps a written task log, and the log outlives the phase.

- **Keep the list.** The checklist you use to track work during a phase is part of the phase
  record. Do not discard it when the phase closes.
- **Store it in the phase note.** The checklist lives at the top of
  `notes/YYYY-MM-DD-<phase>-<slug>.md`, one line per task with its final state.
- **Explain every task.** Each task gets its own subsection below the checklist, with exactly
  these three parts:

  ```markdown
  ### <task name>

  **What it is** — the mechanism or artifact, in one or two sentences, without assuming the
  reader already knows why it exists.

  **Why we did it** — the problem it solves, and what we rejected instead.

  **What we implemented** — the files added or changed, the command that proves it, and the
  result. Link paths; do not paste whole files.
  ```

- **Explain tasks that failed or changed.** If a task was dropped, replaced, or turned out to
  be the wrong approach, keep it in the list and say so. The reasoning is the value.
- **Do not rewrite history.** When a later phase changes a decision recorded here, append a
  correction and link forward to the superseding note.
- **Keep the shape consistent.** Same headings, same order as the checklist, so a phase can
  be read as a sequence of decisions rather than a pile of commands.

---

## 13. Command contract

These commands are the supported interface. Keep them working and keep them documented.

| Command | Purpose |
|---|---|
| `npm install` | Install dev tooling (`web-ext`) |
| `npm test` | Run deterministic Node unit tests (`node --test`) |
| `npm run lint` | Validate manifest and sources with `web-ext lint` |
| `npm start` | Launch Firefox with the extension loaded via `web-ext run` |
| `npm run build` | Package the extension into `web-ext-artifacts/` |
| `about:debugging` → Load Temporary Add-on → `manifest.json` | Manual dev install in Firefox (no tooling needed) |

Direct commands invoked by tooling:

```bash
npm test
npm run lint
npm run build
```

Signing/publishing to addons.mozilla.org is not configured; it requires AMO credentials and
explicit user instruction.

---

## 14. Definition of done

A change is done only when all of these are true:

- [ ] For pure logic, the failing test was written first and now passes; for DOM/selector
      changes, the live Firefox check is recorded in `notes/`.
- [ ] Lint passes locally (`npm run lint`, 0 errors).
- [ ] Manifest/config validation passes (permissions, matches, `data_collection_permissions`).
- [ ] End-to-end check in Firefox (and Zen where applicable) passes for the touched
      behavior (home injection/fallback, playlist page, watch page, SPA navigation,
      card click as applicable).
- [ ] No secret, generated artifact (`node_modules/`, `web-ext-artifacts/`, `.xpi`/`.zip`),
      cache, or downloaded dataset is staged.
- [ ] `PLAN.md` and `PROGRESS.md` reflect reality.
- [ ] A note records the commands and evidence.
- [ ] No unrelated refactor was mixed into the change.

A phase is done only when its exit gate in `PLAN.md` passes from a clean environment.

---

## 15. Decisions and change control

- Every architectural decision gets a row in `PROGRESS.md` (decision log): date, decision,
  alternatives, reason, affected phase.
- Changing a version pin requires a decision-log entry and re-running the gate that depends
  on it.
- Adding a dependency requires a stated need and a check that the standard library or an
  existing dependency cannot do the job.
- Adding a second way to ingest, store, transform, or serve data is a scope change, not a
  refactor. It requires explicit approval.
- When a fix fails twice, stop and write a debug note before trying a third approach.

---

## 16. Agent behavior

- Read `PLAN.md` and `PROGRESS.md` before touching code. If either is missing, stop and ask;
  do not invent scope.
- Inspect the actual files before proposing changes. READMEs, diagrams, and comments may be
  stale.
- Plan multi-step work before editing. Mark progress in `PROGRESS.md`, not in chat alone.
- Make the smallest change that satisfies the phase. Do not mix cleanup, renames, and
  features in one step.
- Use Context7 or official documentation for library and version questions. Do not rely on
  memory for API details.
- Prefer deletion of dead code over keeping two paths "just in case".
- Do not create a second pipeline, storage layout, or orchestration path to avoid fixing the
  first.
- Do not run destructive git commands, delete volumes, or rewrite history without explicit
  approval.
- Do not start implementation merely because a plan exists. Wait for the user's go-ahead.
- When blocked, ask one precise question with a recommended default. Do not guess silently.
- Never fabricate test results, query outputs, or version compatibility. Verify or say it is
  unverified.
- Report failures plainly, including what was attempted and what remains broken.

---

## 17. Deliverable documentation

Delivered artifacts must stand on their own. In the project README, user-facing docs, code
comments, commit messages, and pull-request text:

- Do not mention project status, phase progress, or roadmap state.
- Do not link or refer to `PLAN.md`, `PROGRESS.md`, or `understanding/`.

Those files are internal working records. Keep them updated per §12 and §15, but never cite
them in what ships. Describe the system as it is: what it does, how to run it, and what it
guarantees. Future work belongs in the internal documents, not in the deliverable.
