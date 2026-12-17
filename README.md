# Watch Later Home

A tiny Firefox-based browser extension that makes YouTube open your **Watch Later**
playlist instead of the recommendation feed, and hides recommended videos elsewhere.
Works in Firefox and other Firefox-based browsers such as Zen Browser.

## What it does

- Visiting `youtube.com` (or clicking the YouTube logo / Home) redirects to
  `https://www.youtube.com/playlist?list=WL`.
- The Watch Later playlist page keeps only the playlist: the right-hand
  secondary column is hidden.
- On video pages, the recommended-videos column (`#related`) is hidden. The
  Watch Later playlist panel stays visible while watching with `?list=WL`.
- Works with YouTube's single-page navigation (home → video → back → home),
  not just on a fresh page load.

It does not use any external servers or APIs, and it does not collect or send
any data. Watch Later is loaded by YouTube itself using your existing login.

## Install (development / temporary)

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` inside this folder.
4. Open a new tab and go to `https://www.youtube.com/`. You must be logged in
   to see your Watch Later playlist.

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

Logged out, YouTube opens `/playlist?list=WL` but shows "The playlist does not
exist." because Watch Later is tied to an account.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Firefox Manifest V3 definition, content script registration |
| `content.js` | Redirects home to Watch Later, handles SPA navigation, toggles page state classes |
| `content.css` | Hides the home feed while redirecting and hides recommendation columns |
| `icons/` | Extension icons |
| `README.md` | This file |

## How it works

- `content.js` runs at `document_start` on `youtube.com`.
- When the path is `/`, it calls `location.replace()` to go to the Watch
  Later playlist (`list=WL`). If the user reaches `/` through YouTube's
  in-app navigation, the same check runs on `yt-navigate-*` events and a
  250 ms interval.
- On `/playlist?list=WL`, `html.wlh-on-wl` is set so CSS can hide the
  secondary column.
- Recommendation videos on watch pages are hidden purely with CSS.

## Limitations

- Requires being logged in to YouTube; logged out, Watch Later shows "The playlist
  does not exist." or a sign-in prompt.
- YouTube changes its DOM occasionally; the CSS selectors (`#related`,
  `ytd-watch-next-secondary-results-renderer`, `ytd-browse[page-subtype=...]`)
  may need updating if YouTube redesigns those parts.
- `m.youtube.com` (mobile site) is not covered.
