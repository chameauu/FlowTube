# Phase 1 — In-Firefox verification (2026-12-17)

Task checklist:

- [x] Redirect `youtube.com/` → `youtube.com/playlist?list=WL` in headless Firefox
- [x] Watch Later playlist page: secondary column hidden, primary column visible
- [x] Watch page: recommendation surfaces hidden
- [x] SPA navigation (logo click to `/`) redirects to Watch Later
- [ ] Logged-in check: playlist videos visible + playlist panel preserved when watching with `?list=WL` (pending user's YouTube session)

---

### Redirect `youtube.com/` → `youtube.com/playlist?list=WL` in headless Firefox

**What it is** — End-to-end check that loading the YouTube homepage with the extension
installed redirects the tab to the Watch Later playlist URL and sets the page state class.

**Why we did it** — `web-ext lint` validates the manifest but cannot prove the redirect
runs in a real browser; this is the Phase 1 gate in `PLAN.md`.

**What we implemented** — No extension code changes. Ad-hoc test harness (not committed):

- Packed current extension files into `/tmp/opencode/wlh-test/watch-later-home.xpi` with
  `zip`.
- Created `/tmp/opencode/wlh-profile` (with extension in `extensions/watch-later-home@local.xpi`,
  `user.js` setting `xpinstall.signatures.required=false`, `extensions.autoDisableScopes=0`,
  `intl.accept_languages=en-US,en`).
- Launched `/usr/bin/firefox --headless --marionette --profile /tmp/opencode/wlh-profile`
  and drove it with a small Marionette script (`/tmp/opencode/wlh-test/marionette_test.py`):
  `WebDriver:NewSession` → `WebDriver:Navigate` to `https://www.youtube.com/` →
  poll `WebDriver:GetCurrentURL` → `WebDriver:ExecuteScript` to read `location.href`,
  `documentElement.className`, and computed styles.

Result (from `/tmp/opencode/wlh-test/marionette-run.log`):

```text
HOME_FINAL_URL: https://www.youtube.com/playlist?list=WL
STATE_HOME: {'value': {'href': 'https://www.youtube.com/playlist?list=WL',
  'classes': 'wlh-on-wl', 'title': 'YouTube', 'hasPlaylistBrowse': True,
  'secondaryDisplay': 'none', 'primaryDisplay': 'block'}}
```

An earlier run of the same check also reported `hasPlaylistBrowse: True`,
`secondaryDisplay: 'none'`, `primaryDisplay: 'block'` (the third run polled only for URL,
so its `STATE_HOME` was read before YouTube finished rendering; the ready-poll was added for
the final run above). Screenshot of the logged-out result
(`/tmp/opencode/wlh-test/shot-wl-page.png`) shows YouTube's "The playlist does not exist."
banner and no right-hand column, as expected without login.

### Watch Later playlist page: secondary column hidden, primary column visible

**What it is** — Check that `html.wlh-on-wl` causes `content.css` to hide the right-hand
`#secondary` column of `ytd-browse[page-subtype="playlist"]` while leaving `#primary`
displayed.

**Why we did it** — The Watch Later page must show only the playlist, not recommendations
or ads in the secondary column.

**What we implemented** — Verified in the same Marionette run via computed styles:
`secondaryDisplay: 'none'`, `primaryDisplay: 'block'`, with class `wlh-on-wl` on `<html>`
(see output above). No code changes.

### Watch page: recommendation surfaces hidden

**What it is** — Check that visiting a normal watch page keeps `#related` and
`ytd-watch-next-secondary-results-renderer` at `display: none` and that page state classes
are cleared (so the playlist-page `#secondary` rule no longer applies).

**Why we did it** — This is the "don't show the recommendation of YouTube" requirement.

**What we implemented** — Navigated to `https://www.youtube.com/watch?v=dQw4w9WgXcQ`, waited
8 s, read computed styles:

```text
WATCH_URL: https://www.youtube.com/watch?v=dQw4w9WgXcQ
STATE_WATCH: {'value': {'href': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'classes': '', 'title': 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster) - YouTube',
  'related': 'none', 'secondary': 'none', 'playlistPanel': 'none'}}
```

Screenshot `/tmp/opencode/wlh-test/shot-watch.png` confirms the video, title, channel,
description, and comments render with no right-hand recommendation column (blank area).
`playlistPanel: 'none'` here is expected because the page was opened without `?list=WL` and
logged out; no CSS rule targets `ytd-playlist-panel-renderer`, and `classes` is empty on
watch pages so the playlist-page `#secondary` rule is inactive — logged-in check still
pending.

### SPA navigation (logo click to `/`) redirects to Watch Later

**What it is** — Check that an in-app navigation to the homepage (no full page load) is
still redirected by `sync()` running on YouTube navigation events / the 250 ms poll.

**Why we did it** — YouTube is a single-page app; a `document_start`-only check would miss
clicks on the logo or Home link.

**What we implemented** — From the watch page, executed
`document.querySelector('a#logo, #logo a, a#logo').click()`; the script reported
`clicked /`. Result:

```text
SPA_FINAL_URL: https://www.youtube.com/playlist?list=WL
STATE_SPA: {'value': {'href': 'https://www.youtube.com/playlist?list=WL',
  'classes': 'wlh-on-wl', 'title': 'undefined - YouTube'}}
```

The final URL and `wlh-on-wl` class confirm the SPA navigation was intercepted and
redirected. No code changes.

### Logged-in check: playlist videos visible + playlist panel preserved when watching with `?list=WL`

**What it is** — Manual verification with a real YouTube login that (a) Watch Later videos
render in `#primary` on the redirected page and (b) watching one of them with `?list=WL`
shows `ytd-playlist-panel-renderer` while `#related` stays hidden.

**Why we did it** — The headless test profile is logged out, so YouTube shows "The playlist
does not exist." and there is no playlist data or playlist panel to inspect.

**What we implemented** — Not yet verified; requires the user's browser session. Steps are
in `PLAN.md` Phase 1 gate items 1–3. No code changes.
