# FlowTube

> Your Watch Later videos on YouTube's homepage — without the recommendations.

[![CI](https://img.shields.io/github/actions/workflow/status/chameauu/FlowTube/ci.yml?branch=main&style=flat-square)](https://github.com/chameauu/FlowTube/actions/workflows/ci.yml)
![Manifest version](https://img.shields.io/badge/manifest-0.1.0-blue?style=flat-square)
![Firefox](https://img.shields.io/badge/Firefox-140%2B-FF7139?style=flat-square)
![Zen Browser](https://img.shields.io/badge/Zen%20Browser-compatible-FF7139?style=flat-square)
![Permissions](https://img.shields.io/badge/permissions-none-brightgreen?style=flat-square)

FlowTube is a Firefox Manifest V3 extension for Firefox and Firefox-based browsers such as Zen Browser. It replaces YouTube's homepage recommendation grid with cards from your Watch Later playlist and hides recommendations across the site.

The purpose of FlowTube is to help you get away from the YouTube algorithm and clickbait — so you stop getting pulled from video to video and save your time and focus for what is better for you and your life.

## Table of Contents

- [Features](#features)
- [Quick Start](#quick-start)
- [Installation](#installation)
- [Usage](#usage)
- [Configuration](#configuration)
- [How It Works](#how-it-works)
- [Development](#development)
- [Files](#files)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Watch Later first** — your homepage shows only Watch Later videos, rendered as native YouTube cards with thumbnails, duration, progress, titles, channels, and metadata.
- **No recommendation rabbit holes** — related videos on watch pages and the secondary column on the Watch Later playlist page are hidden.
- **Graceful fallback** — if Watch Later cannot be loaded, the homepage redirects to `https://www.youtube.com/playlist?list=WL` instead of showing recommendations.
- **SPA-aware** — keeps working through YouTube's in-app navigation, including returning to Home via the YouTube logo.
- **Private by design** — no background script, no external servers, no manifest permissions, and no telemetry. Watch Later is requested from YouTube's own web endpoint using the page's existing session, and only video metadata is cached locally.

## Quick Start

Requirements: Node.js 24, npm, Firefox 140+ (or Zen Browser), and a YouTube account logged in to the browser.

```bash
git clone https://github.com/chameauu/FlowTube.git
cd FlowTube
npm install
npm start
```

`npm start` launches Firefox with FlowTube loaded. Sign in to YouTube, then open `https://www.youtube.com/`. Temporary loads are removed when the browser restarts.

## Installation

### Load manually (Firefox and Zen Browser)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` in this repository.
4. Open `https://www.youtube.com/` in a tab and sign in to YouTube.

Temporary add-ons are removed when Firefox or Zen quits. In Zen Browser, repeat these steps after a restart.

### Permanent install

Firefox and Zen require a signed add-on for permanent installation. Sign the extension through [addons.mozilla.org](https://addons.mozilla.org/developers/) — an unlisted, self-distributed build is enough for personal use — then install the signed `.xpi` from the Add-ons Manager using **Install Add-on From File…**.

## Usage

Once installed, FlowTube works automatically on `youtube.com`:

| Page | Behavior |
| --- | --- |
| Home (`https://www.youtube.com/`) | Your Watch Later list fills the home grid in place of the recommendation feed. |
| Video (`/watch?v=…`) | The related-videos column is hidden. The Watch Later playlist panel remains visible when watching with `?list=WL`. |
| Watch Later playlist (`/playlist?list=WL`) | Only the playlist is shown; the right-hand secondary column is hidden. |
| Home returned to through YouTube's logo | The Watch Later grid is injected again without a full page reload. |
| Watch Later unavailable or logged out | The page redirects to `https://www.youtube.com/playlist?list=WL`. |

Clicking a card opens the video. Changes made to Watch Later elsewhere appear after the next homepage refresh.

## Configuration

FlowTube requires no setup: there is no options page, configuration file, or environment variable. These fixed values describe its local behavior:

| Setting | Value | Description |
| --- | --- | --- |
| Cache key | `wlh:watch-later:v1` | Page-local `localStorage` snapshot of Watch Later video metadata and progress. |
| Maximum videos | `500` | Up to 10 pages of Watch Later results are fetched per sync. |
| Home readiness timeout | `20 seconds` | If the grid is not ready in time, FlowTube falls back to the Watch Later playlist URL. |
| Data endpoint | `/youtubei/v1/browse` | Same-origin YouTube request for playlist `VLWL` and its continuation pages. |

## How It Works

- At `document_start`, `content.js` and `content.css` run in an isolated content-script world, while `feed-core.js` and `feed.js` run in YouTube's MAIN world. Both registrations are limited to `youtube.com`.
- On the homepage, `feed.js` reads a cached Watch Later snapshot from `localStorage` so cards can be injected before YouTube renders the feed. It then refreshes the list from YouTube's `/youtubei/v1/browse` endpoint using the page's existing session and a transient `SAPISIDHASH` header derived in-page.
- Watch Later entries are converted into the same `lockupViewModel` cards YouTube uses for home videos. `feed.js` hooks `window.ytInitialData` and `yt-page-data-fetched` to replace `richGridRenderer.contents` before the grid renders.
- The homepage stays hidden until the replacement is ready (`html.wlh-ready`), so native recommendations do not flash. If cards cannot be supplied within 20 seconds, `content.js` redirects to the Watch Later playlist URL.
- On `/playlist?list=WL`, the `html.wlh-on-wl` class hides the secondary column. CSS also hides recommendation surfaces on watch pages.
- The cache stores only video metadata and progress — never cookies, tokens, or credentials. No requests go to third-party services.

## Development

```bash
# Install the single dev dependency (web-ext)
npm install

# Run the unit tests
npm test

# Validate the manifest and sources
npm run lint

# Build the extension package into web-ext-artifacts/
npm run build

# Launch Firefox with the extension loaded
npm start
```

The build produces `web-ext-artifacts/flowtube-0.1.0.zip` containing only the extension files.

GitHub Actions runs the test, lint, and build steps on pushes to `main` and on pull requests. See [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Firefox Manifest V3 definition and content-script registration |
| `content.js` | Page state classes, SPA navigation, and fallback redirect to Watch Later |
| `content.css` | Hides the home feed until ready and hides recommendation columns |
| `feed.js` | MAIN-world script: fetches Watch Later, hooks home feed data, injects native cards |
| `feed-core.js` | Pure helpers for parsing Watch Later responses, building cards, caching, and hashing |
| `tests/unit/feed-core.test.js` | Deterministic Node unit tests for the pure helpers |
| `icons/` | Extension icons (48, 96, and 128 px) |
| `.github/workflows/ci.yml` | GitHub Actions test, lint, and build workflow |
| `package.json` | Development scripts and `web-ext` dependency |
| `README.md` | Project documentation |

## Limitations

- **Login required** — Watch Later is tied to a YouTube account. When logged out, the fallback URL shows YouTube's "The playlist does not exist." or a sign-in prompt.
- **Internal YouTube formats** — FlowTube depends on YouTube's internal `/youtubei/v1/browse` response shape and renderer names such as `lockupViewModel`, `richGridRenderer`, `#related`, and `ytd-watch-next-secondary-results-renderer`. These can change without notice.
- **Finite home grid** — up to 500 Watch Later videos are injected. Infinite-scroll continuation is not implemented, and injected cards do not include every home-feed menu or hover action.
- **Refresh delay** — changes to Watch Later appear after the next homepage refresh or navigation.
- **Supported sites** — `m.youtube.com` (mobile site), YouTube Music, Chrome, and Edge are not covered.
- **Unsigned builds** — Firefox and Zen require a signed XPI for permanent installation; temporary loads disappear on restart.

## Contributing

Issues and pull requests are welcome. To work on FlowTube locally:

```bash
git clone https://github.com/chameauu/FlowTube.git
cd FlowTube
npm install
npm test && npm run lint && npm run build
```

Please keep changes focused and make sure tests, lint, and the build pass before opening a pull request.

## License

No license file is currently included in this repository. All rights reserved by the author unless a license is added.
