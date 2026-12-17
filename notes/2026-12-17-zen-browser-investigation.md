# Zen Browser investigation (2026-12-17)

Reported symptom: extension works on Firefox (`140.16.0esr`) but "didn't work on Zen
browser; it didn't load YouTube."

## Documentation searched (Context7 HTTP + web)

Context7 API used: `https://context7.com/api/v2/search?query=...`,
`https://context7.com/api/v1/zen-browser/docs?...`, `.../zen-browser/desktop?...`.

- Zen docs (`docs.zen-browser.app/user-manual/extensions`): Zen is Firefox-based and gets
  extensions from addons.mozilla.org; managed through Settings Hub / Add-ons Manager.
  No documented sideload / local-extension flow.
- Zen codebase docs (`/zen-browser/desktop`): no documented extension-runtime divergence
  from Firefox.
- GitHub `zen-browser/desktop` issue **#16125** (open, created 2026-10-24, updated
  2026-12-01, label `platform: windows`): signed XPIs **sideloaded** by placing them in
  `<profile>/extensions/` are registered in `about:addons`/`about:debugging` but never
  start; background pages fail with `NS_ERROR_NOT_AVAILABLE`; installing the same XPIs
  through the normal AMO flow works.
- GitHub discussion **#8961**: unsigned XPI installation is blocked by default in Zen
  (`xpinstall.signatures.required` true in default config); changing prefs may not help,
  inherited from Gecko/Firefox.
- Related issues found: #12658 (install prompt hidden in Compact Mode), #11667/#11827
  (can't install extensions in compact mode sidebar), #138 (allow unsigned extensions,
  open feature request).

## Local environment audit

- Installed Zen: `/home/jmal/.local/bin/zen` → `/home/jmal/Download/zen/zen`,
  `Mozilla Zen 1.26b`, Gecko `162.0` (BuildID 20261210081844).
- Profiles under `~/.config/zen/`; active profile `iaq4l8mk.Default (release)` has a
  running Zen process (PID 5115 at audit time).
- **`watch-later-home` is not present in any Zen profile**: no matching file in
  `extensions/`, no match in `extensions.json` / `prefs.js` / `addonStartup.json.lz4`.
  Existing YouTube-related add-on in the active profile: `Youtube-shorts block`
  (`{34daeb50-c2d2-4f14-886a-7160b24d66a4}`).

## Reproduction on Zen with a clean temporary profile

Setup:

- `/tmp/opencode/zen-profile` with the current extension copied to
  `extensions/watch-later-home@local.xpi` (same zip used for Firefox verification) and
  `user.js` setting `xpinstall.signatures.required=false`,
  `extensions.autoDisableScopes=0`, `extensions.enabledScopes=15`,
  `browser.startup.homepage_override.mstone=ignore`, `intl.accept_languages=en-US, en`.
- Drove Zen with the same Marionette script adapted for Zen
  (`/tmp/opencode/wlh-test/zen_test.py`): `zen --no-remote --headless --marionette
  --profile /tmp/opencode/zen-profile`.

Result (`/tmp/opencode/wlh-test/zen-run.log`, exit 0):

```text
greeting: {'applicationType': 'gecko', 'marionetteProtocol': 3}
session: {'sessionId': '6ff4456a-8f14-466b-b7f9-89a21bfb497e', ... 'browserName': 'zen ...}
HOME_FINAL_URL: https://www.youtube.com/playlist?list=WL
STATE_HOME: {'value': {'href': 'https://www.youtube.com/playlist?list=WL',
  'classes': 'wlh-on-wl', 'title': 'YouTube', 'hasPlaylistBrowse': True,
  'secondaryDisplay': 'none', 'primaryDisplay': 'block'}}
WATCH_URL: https://www.youtube.com/watch?v=dQw4w9WgXcQ
STATE_WATCH: {'value': {'href': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'classes': '', 'title': 'Rick Astley - Never Gonna Give You Up ...', 
  'related': 'none', 'secondary': 'none', 'playlistPanel': 'none'}}
LOGO_CLICK: {'value': 'clicked /'}
SPA_FINAL_URL: https://www.youtube.com/playlist?list=WL
STATE_SPA: {'value': {'href': 'https://www.youtube.com/playlist?list=WL',
  'classes': 'wlh-on-wl', 'title': ''}}
SCRIPT_EXIT:0
```

**Conclusion:** the extension code works on Zen 1.26b when loaded (logged-out redirect,
WL page `#secondary` hidden, watch-page `#related` hidden, SPA redirect). The user's
failure is therefore most likely a loading/session issue, not a code incompatibility.

## Hypotheses (ranked)

1. **Unsigned extension was never loaded in Zen.** Installing the `web-ext-artifacts` zip
   via Add-ons Manager "Install Add-on From File" or copying the unsigned XPI into the
   real profile's `extensions/` is rejected/blocked (discussion #8961), and sideloaded
   extensions have open bug #16125. The extension is absent from all Zen profiles.
   Expected fix: load temporarily via `about:debugging#/runtime/this-firefox` →
   **Load Temporary Add-on…** → select `manifest.json`, or sign via AMO.
2. **Not logged into YouTube in Zen.** The redirect works but `/playlist?list=WL` logged
   out shows YouTube's "The playlist does not exist." red banner (or a blank/loading page
   depending on network), which could look like "YouTube didn't load." Check login state
   in Zen.
3. **Temporary add-on disappeared after Zen restart.** Temporary add-ons are removed when
   the browser closes; the user needs to reload it each session unless signed.
4. **Profile-specific conflict** (`Youtube-shorts block`, uBlock Origin, Zen Mods/Compact
   Mode install prompt issue #12658).

## Next step

Ask the user: how they loaded the extension in Zen, what they see exactly (normal
YouTube home with no redirect / blank page / "playlist does not exist" / stuck loading),
whether they are logged in to YouTube in Zen, and whether the extension appears in
`about:debugging` / `about:addons`. No extension code changes made.
