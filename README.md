# FlowTube

A small Firefox-based browser extension that puts your **Watch Later** videos on
YouTube's homepage in place of the recommendation feed, and hides recommended videos
elsewhere. Works in Firefox and other Firefox-based browsers such as Zen Browser.

## What it does

- On `youtube.com`, the home recommendation grid is replaced with native-looking
  cards built from your Watch Later list: thumbnail, duration, progress bar, title,
  channel, and view/age metadata. Clicking a card opens the video.
- If Watch Later cannot be loaded (for example, you are logged out or the request
  fails), the homepage falls back to redirecting to
  `https://www.youtube.com/playlist?list=WL`.
- The Watch Later playlist page keeps only the playlist: the right-hand secondary
  column is hidden.
- On video pages, the recommended-videos column (`#related`) and the watch-next
  secondary renderer are hidden. The Watch Later playlist panel stays visible while
  watching with `?list=WL`.
- Works with YouTube's single-page navigation (home → video → Home/logo → home), not
  just on a fresh page load.

It does not use any external servers or third-party APIs, and it does not collect
or send any data. The Watch Later list is requested from YouTube's own web endpoint
using your existing logged-in session in the page. There are no extra extension
permissions and no background script.

## Install (development / temporary)

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` inside this folder.
4. Open a new tab and go to `https://www.youtube.com/`. You must be logged in
   to load your Watch Later videos.

Temporary add-ons are removed when Firefox restarts. For a permanent install
the extension has to be signed through
[addons.mozilla.org](https://addons.mozilla.org/developers/) (or loaded in
Firefox Developer Edition / ESR with signature enforcement disabled).

## Zen Browser

Zen Browser is Firefox-based and runs the same extension, but like Firefox it
blocks installing unsigned add-ons permanently. To use it in Zen:

1. Open `about:debugging#/runtime/this-firefox` in Zen.
2. Click **Load Temporary Add-on…** and select `manifest.json` in this folder.
3. Make sure you are logged in to YouTube in Zen, then open
   `https://www.youtube.com/`.

Temporary add-ons are removed when Zen quits, so they must be reloaded after a
restart. For a permanent install, sign the extension through addons.mozilla.org
(an unlisted/self-distributed add-on is enough for personal use) and install the
signed `.xpi` from Zen's Add-ons Manager with **Install Add-on From File…**.

Logged out, Watch Later cannot be loaded; the extension falls back to
`/playlist?list=WL`, where YouTube shows "The playlist does not exist." because
Watch Later is tied to an account.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Firefox Manifest V3 definition, content script registration |
| `content.js` | Page state classes, SPA navigation, fallback redirect to Watch Later |
| `content.css` | Hides the home feed until Watch Later cards are ready, and hides recommendation columns |
| `feed.js` | MAIN-world script: loads Watch Later using YouTube's session, hooks home feed data, injects native cards |
| `feed-core.js` | Pure helpers for parsing Watch Later responses, building cards, cache, and hashing |
| `icons/` | Extension icons |
| `README.md` | This file |

## How it works

- At `document_start`, `content.js` runs in the normal isolated content-script
  world and `feed.js` (with `feed-core.js`) runs in the page's MAIN world. Both run
  only on `youtube.com`.
- On the homepage, `feed.js` reads a cached Watch Later snapshot from the page's
  `localStorage` (`wlh:watch-later:v1`) so cards can be ready before YouTube renders,
  and refreshes the list in the background from YouTube's `/youtubei/v1/browse`
  endpoint (the `VLWL` playlist plus continuation pages, up to 500 videos). It
  authenticates to that same-origin endpoint with a short-lived `SAPISIDHASH`
  header derived in-page from the existing YouTube session.
- The Watch Later videos are converted into the same `lockupViewModel` cards
  YouTube uses for home videos. `feed.js` hooks `window.ytInitialData` and
  `yt-page-data-fetched` to replace the home `richGridRenderer` contents before
  they render. The page stays hidden until the replacement is ready
  (`html.wlh-ready`), so native recommendations do not flash.
- If the homepage is not ready within 20 seconds, or Watch Later cannot be loaded
  and no cache is available, `content.js` redirects to
  `https://www.youtube.com/playlist?list=WL`.
- On `/playlist?list=WL`, `html.wlh-on-wl` lets CSS hide the secondary column.
  Recommendation videos on watch pages are hidden purely with CSS.

## Limitations

- Requires being logged in to YouTube. Logged out, the extension falls back to the
  Watch Later playlist URL, which shows "The playlist does not exist." or a sign-in
  prompt.
- YouTube's internal web endpoint and renderer data formats are not a stable public
  API. The Watch Later response shape (`lockupViewModel`, continuation items) and
  the DOM selectors (`#related`, `ytd-watch-next-secondary-results-renderer`,
  `ytd-browse[page-subtype=...]`) can change without notice.
- The injected home grid is finite (up to 500 Watch Later videos); it does not
  implement YouTube's infinite-scroll continuation. Cards link to videos and show
  progress/duration, but do not include every home-feed menu or hover action.
- Watch Later changes made elsewhere appear after the next homepage refresh.
- `m.youtube.com` (mobile site) is not covered.
