# Phase 0 — Research and scaffold (2026-12-17)

Task checklist:

- [x] Research prior art and existing extensions
- [x] Scaffold extension files (manifest, content script, CSS, icons)
- [x] Install `web-ext` dev tooling and run lint
- [x] Adapt working docs (`AGENTS.md`, `PLAN.md`, `PROGRESS.md`, `notes/`)

---

### Research prior art and existing extensions

**What it is** — A survey of existing Firefox add-ons, userscripts, and GitHub projects that
filter YouTube's feed or open Watch Later, plus how they work and their pitfalls, to choose
a simple design for this extension.

**Why we did it** — The user asked to first check whether projects like this exist before
building. It also informed the design decision to redirect to `/playlist?list=WL` instead
of building a custom feed injector.

**What we implemented** — No files changed; research was delivered in chat. Key findings:

- Firefox add-ons (AMO): Watch Later Feed (`addons.mozilla.org/firefox/addon/watch-later-feed/`),
  LaterFeed (`addons.mozilla.org/firefox/addon/laterfeed-youtube/`, GPL-3.0, source
  `github.com/xolera3/laterfeed`), Unhook, Simple YouTube, Kanso, YT Focus, DF YouTube.
- Open source / userscripts: Better YouTube Watch Later (Greasy Fork 586860; redirects home
  via `location.replace` to `/playlist?list=WL`), `gabrielgustavoandrade/intentional-youtube`,
  `NikoboiNFTB/YouTube-Tweaks`, `SysAdminDoc/Astra-Deck`, `remonilo/kempt-yt`.
- Techniques: redirect home to Watch Later; DOM/CSS hiding of renderers; SPA event hooks
  (`yt-navigate-start` / `yt-navigate-finish` / `popstate` + polling).
- Pitfalls: YouTube Data API cannot read `WL` (empty since 2016), DOM renderer names drift,
  SPA navigation misses naive load checks, Firefox MV3 uses `background.scripts` and needs
  `browser_specific_settings.gecko.id`.

### Scaffold extension files

**What it is** — The runnable extension: a Firefox MV3 manifest, a content script that
redirects the homepage and tracks SPA navigation, CSS that hides the home feed /
recommendations, and clock icons.

**Why we did it** — Minimal, dependency-free implementation of "show only Watch Later on the
homepage and no recommendations." Chose redirect to the Watch Later playlist over injecting
native cards; rejected background Innertube fetching as much larger and session-dependent.

**What we implemented** —

- `manifest.json` — MV3; `gecko.id: watch-later-home@local`; `strict_min_version: 140.0`;
  `data_collection_permissions.required: ["none"]`; content script at `document_start` for
  `https://www.youtube.com/*` and `https://youtube.com/*`; no permissions key.
- `content.js` — `isHome()`, `isWatchLaterPage()`, `redirectToWatchLater()` (guarded
  `location.replace`), `sync()` toggling `html.wlh-home` / `html.wlh-on-wl`; hooks
  `yt-navigate-start`, `yt-navigate-finish`, `yt-page-data-updated`, `popstate`,
  `hashchange`, and a 250 ms interval.
- `content.css` — hides `#related` and `ytd-watch-next-secondary-results-renderer`, hides
  `ytd-browse[page-subtype="home"]` while `html.wlh-home`, hides
  `ytd-browse[page-subtype="playlist"] #secondary` while `html.wlh-on-wl`.
- `icons/` — generated with ImageMagick:
  `convert -size 128x128 xc:none -fill '#e62117' -draw 'roundrectangle 4,4 124,124 28,28' -fill none -stroke white -strokewidth 9 -draw 'circle 64,64 64,25' -draw 'line 64,64 64,41' -draw 'line 64,64 83,76' icon-128.png`,
  then resized to 96 and 48 px.
- `README.md` — install/use/limitations.

Verification so far:

```text
$ node --check content.js            # exit 0, no output
$ node -e "const m=require('./manifest.json'); ..." 
manifest valid: Watch Later Home 0.1.0 https://www.youtube.com/*, https://youtube.com/*
```

### Install `web-ext` dev tooling and run lint

**What it is** — `web-ext ^10.10.0` as the only devDependency, wired into npm scripts for
lint, run, and build.

**Why we did it** — Official Mozilla CLI for manifest/source validation, launching a
development Firefox with the extension, and packaging. Avoided adding a test framework or
bundler.

**What we implemented** — `package.json`, `package-lock.json`; scripts `lint`, `start`,
`build`. The npm registry was slow (~7 KB/s); the install took 3 minutes, an earlier
`npx web-ext lint` attempt was killed.

```text
$ npm install --save-dev --no-audit --no-fund web-ext
added 330 packages in 3m          # exit 0

$ npm run lint
Validation Summary:
errors          0
notices         0
warnings        1
WARNINGS:
KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION
  "strict_min_version" requires Firefox for Android 140, which was released before
  version 142 introduced support for "browser_specific_settings.gecko.data_collection_permissions".
# exit 0
```

Warning triage recorded in `PROGRESS.md`.

### Adapt working docs

**What it is** — `AGENTS.md` adapted from `AGENTS.template.md` for this project, plus the
companion `PLAN.md`, `PROGRESS.md`, and `notes/` set the template relies on.

**Why we did it** — The user asked to turn the template into this project's agent manual.
The template's load-bearing sections reference `PLAN.md`, `PROGRESS.md`, and `notes/`, so
minimal versions were created to keep the manual coherent.

**What we implemented** —

- `AGENTS.md` — mission, workspace map, non-git note, source-of-truth order, release policy,
  target architecture for this extension, YouTube/domain rules, vanilla JS/CSS conventions,
  testing/evidence rules, security, notes protocol, command contract, definition of done,
  change control, agent behavior, deliverable documentation.
- `PLAN.md` — scope, version pins, architecture diagram, phases 0–2 with exit gates.
- `PROGRESS.md` — status table, decisions log, lint warning triage, risks, next action.
- `notes/README.md` + this note.
- Dropped template sections that do not apply: Baseline facts (greenfield, no inherited
  state) and Data and recovery (no stored data/stateful system).
