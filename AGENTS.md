# AGENTS.md — Watch Later Home

> Operating manual for every agent working in this workspace. Read it before changing code.
>
> `PLAN.md` defines what we are building and in what order. `PROGRESS.md` records where we
> are. `notes/` holds the evidence. This file defines how we work.
>
> **Status:** Phase 0 (scaffold + MVP implementation) complete and `web-ext lint` passes with
> 0 errors / 1 warning; Phase 1 (in-Firefox verification) in progress.

---

## 1. Mission

**Watch Later Home** is a small Firefox Manifest V3 extension that makes YouTube's homepage
open the user's Watch Later playlist and hides recommended videos.

It exists to deliver a concrete capability:

- Visiting `https://www.youtube.com/` (or clicking the YouTube logo / Home inside the SPA)
  lands on `https://www.youtube.com/playlist?list=WL`.
- The Watch Later playlist page shows only the playlist, with the secondary (right) column
  hidden.
- Video pages do not show recommended videos (`#related`), while the Watch Later playlist
  panel stays visible when watching with `?list=WL`.
- No backend, no data collection, no external requests; YouTube's own logged-in session
  loads the playlist.

Success means a fresh checkout can run:

```bash
npm install
npm run lint
npm start
```

and produce a Firefox window with the extension loaded by `web-ext run`; navigating to
`https://www.youtube.com/` while logged in opens the Watch Later playlist with no
recommendations shown. (Being logged in to YouTube is a user prerequisite, not a manual
step the extension can remove.)

**Non-goals**

- Injecting/synthesizing Watch Later cards into YouTube's native home grid (LaterFeed-style
  background fetching). The chosen design is a redirect to the Watch Later playlist page.
- Reading Watch Later through the YouTube Data API, OAuth, or background network scraping.
- Replacing YouTube's playlist UI with a custom grid, sorting, filtering, or shuffle.
- Hiding comments, Shorts elsewhere, subscriptions, or other YouTube surfaces unless
  explicitly requested.
- Chrome/Edge support, `m.youtube.com`, or YouTube Music.
- Any accounts, telemetry, sync, or storage.

---

## 2. Active workspace

| Path | Role | Rule |
|---|---|---|
| `manifest.json` | Extension manifest (MV3, Firefox) | Only place extension metadata, permissions, and content-script registration live |
| `content.js` | Content script: home redirect, SPA navigation, state classes | Only place navigation logic changes |
| `content.css` | Hides recommendations/home feed/secondary column | Only place hiding rules change |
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

The workspace root **is a git repository** (initialized 2026-12-17, branch `main`, no remote,
no commits yet). Never add a remote, commit, or push without explicit user instruction.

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
        │ content.js + content.css installed at document_start
        ▼
┌──────────────────────────────────────────────────────────────┐
│ path is "/"                                                  │
│   → html.wlh-home (CSS hides home browse view)               │
│   → location.replace("/playlist?list=WL")                    │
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
│ popstate, hashchange, 250 ms poll → sync()                   │
└──────────────────────────────────────────────────────────────┘
```

1. **Browser-side only.** No background script, no server, no external network calls, no
   permissions beyond the content-script host matches. Everything runs in the YouTube tab.
2. **One navigation mechanism.** Home is redirected with `location.replace()` to the Watch
   Later playlist URL. Do not add a parallel `declarativeNetRequest` / webRequest redirect
   unless it replaces this path and the old one is removed.
3. **Use YouTube's own session.** Watch Later is loaded by YouTube with the user's existing
   login. Never call the YouTube Data API (it cannot read `WL` anyway), never read/export
   cookies or credentials.
4. **CSS hides, JS routes.** UI suppression belongs in `content.css`; `content.js` only
   tracks path/state and navigates.
5. **No flash of recommendations.** The home view stays hidden (`.wlh-home`) while the
   redirect is in flight, and the redirect is retried on SPA navigation and a poll.
6. **Least privilege.** Keep manifest permissions empty unless a feature provably requires
   one; any new permission is a decision-log entry.
7. **Test every boundary.** A selector or navigation change is not done until it is verified
   in Firefox (see §9), not merely linted.

If a task cannot fit these principles, stop and raise it. Do not add a parallel path to
avoid fixing the current one.

---

## 7. Domain rules

- **Home identity.** Home means `location.pathname === '/'` (or empty). Do not redirect
  `/feed/subscriptions`, `/feed/library`, `/watch`, `/results`, or other paths unless the
  user explicitly requests it and `PLAN.md` is updated.
- **Watch Later identity.** The Watch Later playlist is `/playlist?list=WL`
  (`pathname === '/playlist'` and query param `list === 'WL'`). `WL` is a per-user list
  resolved by YouTube; it requires an authenticated session and must never be treated as a
  public playlist ID.
- **Watch Later page.** Only the playlist column should be visible; the right-hand
  `#secondary` column is hidden. Do not hide the playlist header or video list.
- **Watch pages.** `#related` and `ytd-watch-next-secondary-results-renderer` are hidden
  everywhere. The playlist panel (`ytd-playlist-panel-renderer` / `#playlist`) must remain
  visible when it exists, so users can continue through Watch Later.
- **SPA navigation.** YouTube does not reload the document when navigating in-app. Any new
  route check must run from `sync()` and be triggered by `yt-navigate-start`,
  `yt-navigate-finish`, `yt-page-data-updated`, `popstate`, `hashchange`, and the 250 ms
  poll. A fresh `document_start` check alone is not sufficient.
- **Login and consent pages.** The extension does not attempt to bypass sign-in or consent
  screens; if YouTube presents one, the page is outside the extension's control.
- **No data.** There is no storage, no network request from the extension, no telemetry,
  and `data_collection_permissions.required` stays `["none"]`.
- **Selector changes.** CSS selectors are tied to YouTube renderer names that can change
  without notice. When changing one, update the comments in `content.css`, verify in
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
- Unit tests (when pure logic is added, e.g. URL/path helpers): `tests/unit/` using Node's
  built-in `node --test`; deterministic, no network.
- End-to-end verification: Firefox with the extension loaded (temporary add-on via
  `about:debugging` or `npm start`, or a scripted temporary profile). Manual/browser checks
  are the current E2E layer; no automated E2E suite is installed yet.
- Packaging: `npm run build` must produce a package containing only `manifest.json`,
  `content.js`, `content.css`, and `icons/`.
- Small committed fixtures only. Never download test data at runtime.

### 8.3 Configuration

- Configuration is limited to `manifest.json` and constants at the top of `content.js`
  (`WATCH_LATER_URL`, timers). No `.env` file is needed; secrets must never appear in
  committed files.
- The extension must run with no user configuration.

---

## 9. Testing and evidence

**TDD is mandatory for pure logic** (URL classification, path/query checks, message/state
helpers): write the failing test first, record the failure, implement the smallest change
that passes, then record the final command and result in the phase note.

**DOM/browser behavior** is verified in Firefox; every CSS selector or redirect change must
be checked against a live page (logged-in Watch Later, plus logged-out redirect) and the
evidence recorded in `notes/`.

| Layer | Location | Requirements |
|---|---|---|
| Lint | `npm run lint` | 0 errors; warnings triaged |
| Unit | `tests/unit/` (when added) | `node --test`, no network, deterministic |
| End-to-end | Firefox (`about:debugging` / `npm start` / scripted profile) | Home redirects to `list=WL`; watch page `#related` hidden; playlist panel stays; SPA home click redirects again |
| Package | `npm run build` | Output contains only manifest, JS, CSS, icons |

Rules:

- Every bug fix starts with a regression test (or, for DOM-only selectors, a documented
  reproduction in `notes/`) that fails for the right reason.
- No skipped tests, weakened assertions, or deleted tests to make a build pass.
- A claim of "working" requires a command and output in `notes/`.
- A gate passes from a clean state, not from the developer's current state.

---

## 11. Security

- Never commit credentials, private keys, tokens, or connection strings.
- Do not print secrets in logs, test output, or notes.
- The extension must never read, copy, or transmit YouTube cookies, session tokens, or
  account data; it relies only on YouTube's own page session.
- The extension makes no network requests and stores no data. Adding either requires
  explicit approval and a `PLAN.md` / `PROGRESS.md` update.
- Manifest host matches stay limited to `https://www.youtube.com/*` and
  `https://youtube.com/*`; do not widen matches to all sites.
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
| `npm run lint` | Validate manifest and sources with `web-ext lint` |
| `npm start` | Launch Firefox with the extension loaded via `web-ext run` |
| `npm run build` | Package the extension into `web-ext-artifacts/` |
| `about:debugging` → Load Temporary Add-on → `manifest.json` | Manual dev install in Firefox (no tooling needed) |

Direct commands invoked by tooling:

```bash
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
- [ ] End-to-end check in Firefox passes for the touched behavior (redirect, playlist page,
      watch page, SPA navigation as applicable).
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
