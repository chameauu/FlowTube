<div align="center">
  <img src="icons/icon-128.png" alt="FlowTube icon" width="96" height="96" />
</div>

# FlowTube

> Your Watch Later videos on YouTube's homepage — without the recommendations.

[![CI](https://img.shields.io/github/actions/workflow/status/chameauu/FlowTube/ci.yml?branch=main&style=flat-square)](https://github.com/chameauu/FlowTube/actions/workflows/ci.yml)
![Manifest version](https://img.shields.io/badge/manifest-0.1.2-blue?style=flat-square)
![Firefox](https://img.shields.io/badge/Firefox-140%2B-FF7139?style=flat-square)
![Zen Browser](https://img.shields.io/badge/Zen%20Browser-compatible-FF7139?style=flat-square)
![Permissions](https://img.shields.io/badge/permissions-none-brightgreen?style=flat-square)
[![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat-square)](./LICENSE)

FlowTube is a Firefox Manifest V3 extension for Firefox and Firefox-based browsers such as Zen Browser. It replaces YouTube's homepage recommendation grid with cards from your Watch Later playlist and hides recommendations across the site.

**The purpose of FlowTube** is to help you get away from the YouTube algorithm and clickbait — so you stop getting pulled from video to video and save your time and focus for what is better for you and your life.

## Features

- **Watch Later first** — the homepage shows only your Watch Later videos as native YouTube cards, with thumbnails, duration, watch progress, titles, channels, and metadata.
- **No recommendation rabbit holes** — related videos on watch pages and the secondary column on the Watch Later playlist page are hidden.
- **Graceful fallback** — if Watch Later cannot be loaded, the homepage redirects to the Watch Later playlist instead of showing recommendations.
- **SPA-aware** — keeps working through YouTube's in-app navigation, including returning to Home through the YouTube logo.
- **Private by design** — no background script, server, manifest permissions, or telemetry. Watch Later is requested from YouTube's own same-origin endpoint using the page's existing session, and only video metadata is cached locally.

## Quick Start

Requirements: Node.js 24, npm, Firefox 140+ (or Zen Browser), and a YouTube account signed in to the browser.

```bash
git clone https://github.com/chameauu/FlowTube.git
cd FlowTube
npm install
npm start
```

`npm start` opens Firefox with FlowTube loaded. Sign in to YouTube and visit [youtube.com](https://www.youtube.com/).

> [!NOTE]
> `npm start` loads FlowTube temporarily. For manual loading in Firefox or Zen, or for a permanent install, see [Installation](#installation).

## Installation

### Load manually (Firefox and Zen Browser)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` from the FlowTube repository.
4. Sign in to YouTube and open `https://www.youtube.com/`.

Temporary add-ons are removed when Firefox or Zen exits. In Zen Browser, repeat these steps after a restart.

### Install permanently

Firefox and Zen require a signed add-on for permanent installation. Sign FlowTube through [addons.mozilla.org](https://addons.mozilla.org/developers/) using an unlisted, self-distributed channel, then install the signed `.xpi` from the Add-ons Manager with **Install Add-on From File…**.

## Usage

Once installed, FlowTube works automatically on `youtube.com`:

| Page | Behavior |
| --- | --- |
| Home (`https://www.youtube.com/`) | Your Watch Later videos fill the home grid in place of the recommendation feed. |
| Video (`/watch?v=…`) | The related-videos column is hidden. The Watch Later playlist panel stays visible when watching with `?list=WL`. |
| Watch Later (`/playlist?list=WL`) | Only the playlist is shown; the right-hand secondary column is hidden. |
| Home via the YouTube logo | The Watch Later grid is injected again without a full page reload. |
| Watch Later unavailable or logged out | The page redirects to `https://www.youtube.com/playlist?list=WL`. |

Clicking a Watch Later card opens the video. Changes made to Watch Later elsewhere appear after the next homepage refresh.

## How It Works

FlowTube runs entirely in the YouTube tab. There is no background script, backend, options page, or configuration file.

- **Two content-script worlds at `document_start`:** `content.js` and `content.css` run in the isolated world to track navigation and hide recommendation surfaces. `feed-core.js` and `feed.js` run in the page's MAIN world to patch home feed data.
- **Same-origin Watch Later fetch:** `feed.js` reads a `localStorage` cache so cards can be injected before YouTube renders, then refreshes from YouTube's `/youtubei/v1/browse` endpoint for playlist `VLWL` and its continuation pages. It uses the page's existing session and a transient `SAPISIDHASH` header derived in-page; cookies and tokens are never exported or cached. The request follows the signed-in Google account and brand channel the YouTube tab is currently using, the same way YouTube's own web client does (`X-Goog-AuthUser` from the page's `SESSION_INDEX`, `X-Goog-PageId` and `onBehalfOfUser` for a brand channel).
- **Native cards, no recommendation flash:** `feed.js` hooks `window.ytInitialData` and `yt-page-data-fetched`, then replaces `richGridRenderer.contents` with native `lockupViewModel` cards before the grid renders. The homepage stays hidden until `html.wlh-ready` is set.
- **Fallback:** if Watch Later cannot be supplied, or the grid is not ready within 20 seconds, `content.js` redirects to `https://www.youtube.com/playlist?list=WL`.
- **Recommendations hidden:** CSS hides `#related` and the watch-next secondary renderer on watch pages, and the secondary column on the Watch Later playlist page. The playlist panel remains visible.

Fixed limits: up to 10 pages / 500 videos per sync, with cached data stored under `wlh:watch-later:v1` in page-local `localStorage` as video metadata and progress only. The cache keeps a separate list per signed-in account and brand channel (up to 4), so two accounts in the same browser do not see each other's cards.

## Development

```bash
npm install     # Install the single dev dependency (web-ext)
npm test        # Run deterministic Node unit tests
npm run lint    # Validate the manifest and sources
npm run build   # Package the extension into web-ext-artifacts/
npm start       # Launch Firefox with FlowTube loaded
```

`npm run build` produces `web-ext-artifacts/flowtube-0.1.2.zip` containing only the extension files. GitHub Actions runs the tests, lint, and build on pushes to `main` and on pull requests; see [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Firefox Manifest V3 definition and content-script registration |
| `content.js` | Page state classes, SPA navigation, and fallback redirect to Watch Later |
| `content.css` | Hides the home feed until ready and hides recommendation surfaces |
| `feed.js` | MAIN-world script: fetches Watch Later, hooks feed data, injects native cards |
| `feed-core.js` | Pure helpers for parsing Watch Later responses, building cards, caching, and hashing |
| `tests/unit/feed-core.test.js` | Deterministic Node unit tests for the pure helpers |
| `icons/` | Extension icons (48, 96, and 128 px) |
| `.github/workflows/ci.yml` | GitHub Actions test, lint, and build workflow |
| `package.json` | Development scripts and the `web-ext` dependency |
| `README.md` | Project documentation |
| `LICENSE` | MIT License |

## Limitations

- **Login required** — Watch Later belongs to a YouTube account. When logged out, the fallback page shows YouTube's playlist error or a sign-in prompt.
- **Internal YouTube formats** — FlowTube depends on YouTube's internal browse response shape and renderer names such as `lockupViewModel`, `richGridRenderer`, `#related`, and `ytd-watch-next-secondary-results-renderer`. These can change without notice.
- **Finite home grid** — up to 500 Watch Later videos are injected. Infinite-scroll continuation is not implemented, and injected cards do not include every native home-feed menu or hover action.
- **Refresh delay** — changes to Watch Later appear after the next homepage refresh or navigation.
- **Supported sites** — `m.youtube.com`, YouTube Music, Chrome, and Edge are not covered.
- **Permanent install needs signing** — Firefox and Zen require a signed XPI for a non-temporary install.

## License

FlowTube is licensed under the [MIT License](./LICENSE).
